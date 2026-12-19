import { buffer } from 'node:stream/consumers'
import { createHash } from 'node:crypto'

import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { setup, pair } from './http.mjs'
import { INPUT_SIZE, letterboxMeta, planTiles, selectBoxes, mergeTiles, smoothBoxes } from '../public/street/measure.mjs'

test('多尺度切片与 Letterbox 比例计算合法无畸变',()=>{
  const fast=planTiles(1280,720,'fast')
  const balanced=planTiles(1280,720,'balanced')
  const fine=planTiles(1280,720,'fine')
  assert.equal(fast.length,1)
  assert.equal(balanced.length,4)
  assert.equal(fine.length,6)
  for(const list of [fast,balanced,fine,planTiles(720,960,'balanced')]){
    assert.deepEqual(list[0],[0,0,1,1])
    for(const [x,y,w,h] of list){
      assert.ok(x>=0 && y>=0 && w>0 && h>0 && x+w<=1.001 && y+h<=1.001)
    }
  }
  const lb=letterboxMeta(1280,720,INPUT_SIZE)
  assert.equal(lb.nw,640)
  assert.equal(lb.nh,360)
  assert.equal(lb.pw,0)
  assert.equal(lb.ph,140)
})

test('街景接口不接收媒体、自由文本或未确认的请求，离线不生成',async t=>{
  const {post}=await setup(t)
  const route='/api/street/generate'
  const choice={scene:'crowd',place:'bagong',light:'day',density:'medium',consent:true}
  for(const other of [{imageBase64:'abc'},{other:{file:'reject'}},{prompt:'任意文字'},{consent:false},{place:'未知'}]){
    await post(route,{...choice,...other},400)
  }
  await post(route,choice,503)
})

test('重叠分区合并同一个目标，保留同位置的不同类物品，排除边缘残片',()=>{
  const score=new Float32Array(10*3)
  score[0]=.9;score[10+6]=.8;score[20]=.12
  const raw=selectBoxes(score,new Float32Array([.1,.2,.2,.8,.1,.2,.2,.8,.1,.4,.7,.9]))
  const half=raw.map(b=>({...b,x:b.x*2,w:b.w*2}))
  const edge={...raw[0],x:0}
  const r=mergeTiles([raw,half,[edge]],[[0,0,1,1],[0,0,.5,1],[.5,0,.5,1]])
  assert.deepEqual(r.map(x=>x.label),['行人','双肩包'])
})

test('匿名帧间平滑抑制抖动并单帧缓冲稳定目标，不保留跨帧残影',()=>{
  const f1=smoothBoxes([],[{kind:'person',label:'行人',score:.8,x:.2,y:.3,w:.05,h:.15}])
  const f2=smoothBoxes(f1,[{kind:'person',label:'行人',score:.82,x:.21,y:.3,w:.05,h:.15}])
  assert.equal(f2.length,1)
  assert.equal(f2[0].hits,2)
  assert.ok(f2[0].x>.2 && f2[0].x<.21)
  // 稳定出现 2 帧后单帧漏检允许 1 帧衰减缓冲，再漏 1 帧立即清除
  const f3=smoothBoxes(f2,[])
  assert.equal(f3.length,1)
  assert.equal(f3[0].missed,1)
  const f4=smoothBoxes(f3,[])
  assert.equal(f4.length,0)
})

test('剔除包裹多人的巨型群体误框与同一人的局部嵌套重框',()=>{
  const boxes=[
    {kind:'person',label:'行人',score:.42,x:.05,y:.20,w:.82,h:.58},
    {kind:'person',label:'行人',score:.85,x:.20,y:.40,w:.08,h:.22},
    {kind:'person',label:'行人',score:.78,x:.45,y:.42,w:.08,h:.21},
    {kind:'person',label:'行人',score:.51,x:.205,y:.41,w:.07,h:.10},
    {kind:'item',label:'双肩包',score:.62,x:.21,y:.44,w:.05,h:.08},
  ]
  const kept=mergeTiles([boxes],[[0,0,1,1]])
  assert.equal(kept.filter(b=>b.kind==='person').length,2)
  assert.equal(kept.filter(b=>b.kind==='item').length,1)
})

test('合成演练清单与四个视频内容一致',async t=>{
  const {get,request}=await setup(t)
  const manifest=await get('/street/clips/manifest.json')
  assert.equal(manifest.version,1)
  assert.equal(manifest.syntheticOnly,true)
  assert.equal(manifest.aigcLabel,'AI 生成 · 合成演练')
  assert.deepEqual(manifest.clips.map(c=>c.scene).sort(),['crowd','fall','tie_shoe','traffic'])
  for(const clip of manifest.clips){
    assert.match(clip.file,/^\.\/street\/clips\/[\w-]+\.mp4$/)
    const res=await request('GET',clip.file.slice(1))
    assert.equal(res.statusCode,200)
    const bytes=await buffer(res)
    assert.ok(bytes.length<=3*1024*1024 && bytes.subarray(0,32).includes('ftyp'))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),clip.sha256)
  }
})

test('演练视频 HEAD、首段、尾段与越界请求',async t=>{
  const {request}=await setup(t)
  const path='/street/clips/fall.mp4'
  const head=await request('HEAD',path)
  assert.equal(head.statusCode,200)
  assert.equal(head.headers['content-type'],'video/mp4')
  assert.equal((await buffer(head)).length,0)
  const size=Number(head.headers['content-length'])
  assert.ok(size>16)
  for(const [range,start,end] of [['0-15',0,15],['-8',size-8,size-1],[size-4+'-',size-4,size-1]]){
    const res=await request('GET',path,undefined,{range:'bytes='+range})
    assert.equal(res.statusCode,206)
    assert.equal(res.headers['accept-ranges'],'bytes')
    assert.equal(res.headers['content-range'],'bytes '+start+'-'+end+'/'+size)
    assert.equal(Number(res.headers['content-length']),end-start+1)
    assert.equal((await buffer(res)).length,end-start+1)
  }
  for(const range of [size+'-','9-1','-0']){
    const res=await request('GET',path,undefined,{range:'bytes='+range})
    assert.equal(res.statusCode,416)
    assert.equal(res.headers['content-range'],'bytes */'+size)
    assert.equal((await buffer(res)).length,0)
  }
})

test('视频生成拒绝缺密钥、自由输入、图片，离线不可用',async t=>{
  const {post,get,request}=await setup(t)
  const route='/api/street/video/generate'
  const body={provider:'ark',place:'river',light:'day',scene:'fall',density:'low',consent:true}
  const headers={'x-byok-key':'offline-test'}
  await post(route,body,401)
  for(const extra of [{prompt:'任意文字'},{imageBase64:'abc'},{scene:'自定义'}])
    await post(route,{...body,...extra},400,headers)
  await post(route,body,503,headers)
  const job='/api/street/video/jobs/'+'a'.repeat(16)
  await get(job,400)
  await get(job+'?token='+'b'.repeat(16),503)
  const head=await request('HEAD',job+'/media',undefined,{'x-byok-token':'c'.repeat(16)})
  assert.equal(head.statusCode,503)
  assert.equal((await buffer(head)).length,0)
})

test('视频任务从 202 到就绪，媒体按令牌支持 GET 分段与 HEAD',async t=>{
  const {post,get,request}=await setup(t)
  const jobId='ab'.repeat(12), accessToken='cd'.repeat(24)
  const gateway=http.createServer(async(req,res)=>{
    const payload=await buffer(req)
    if(req.method==='POST'){
      assert.equal(req.headers['x-byok-key'],'test-only')
      assert.ok(!payload.includes('test-only'))
      res.writeHead(202,{'content-type':'application/json'})
      return res.end(JSON.stringify({ok:true,jobId,accessToken,status:'pending'}))
    }
    assert.equal(req.headers['x-byok-key'],undefined)
    assert.ok(req.url.endsWith('?token='+accessToken))
    if(req.url.includes('/media?')){
      assert.equal(req.headers.range,'bytes=0-1')
      res.writeHead(206,{'content-type':'video/mp4','content-range':'bytes 0-1/32'})
      return res.end(Buffer.alloc(2))
    }
    res.writeHead(200,{'content-type':'application/json'})
    res.end(JSON.stringify({ok:true,jobId,status:'ready'}))
  })
  const original=http.request
  t.mock.method(http,'request',(options,cb)=>{
    if(!options.socketPath)return original(options,cb)
    const {socketPath,...rest}=options
    return original({...rest,createConnection:()=>pair(gateway)},cb)
  })
  const env={...process.env}
  t.after(()=>{
    gateway.closeAllConnections()
    for(const k of ['SAIG_AI_OFFLINE','SAIG_AI_SOCKET']){
      if(env[k]===undefined)delete process.env[k]
      else process.env[k]=env[k]
    }
  })
  Object.assign(process.env,{SAIG_AI_OFFLINE:'0',SAIG_AI_SOCKET:'video-test.sock'})
  const choice={provider:'ark',place:'river',light:'day',scene:'traffic',density:'low',consent:true}
  const job=await post('/api/street/video/generate',choice,202,{'x-byok-key':'test-only'})
  assert.equal(job.accessToken,accessToken)
  const path='/api/street/video/jobs/'+job.jobId
  await get(path+'?token='+accessToken+'&image=abc',400)
  const ready=await get(path+'?token='+accessToken)
  assert.equal(ready.status,'ready')
  for(const method of ['GET','HEAD']){
    const res=await request(method,path+'/media',undefined,{'x-byok-token':accessToken,range:'bytes=0-1'})
    assert.equal(res.statusCode,206)
    assert.equal(res.headers['content-range'],'bytes 0-1/32')
    assert.equal(res.headers['content-length'],'2')
    assert.equal((await buffer(res)).length,method==='GET'?2:0)
  }
})
