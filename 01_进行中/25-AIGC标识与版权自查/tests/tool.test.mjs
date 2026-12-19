import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {duplexPair} from 'node:stream'
import {request} from 'node:http'
import {createHash} from 'node:crypto'
import {deflateSync} from 'node:zlib'
import {samples,generate} from '../generate.mjs'
import {makeServer} from '../server.mjs'
import {inspect,appendMark,Denied,metadata} from '../lib/image.mjs'
import {chunk,pngParts} from '../lib/png.mjs'
import {segment,jpegParts} from '../lib/jpeg.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const sample=i=>readFileSync(join(root,'samples',samples[i].name))
const encode=b=>b.toString('base64')
const insert=(b,at,block)=>Buffer.concat([b.subarray(0,at),block,b.subarray(at)])
const own={owned:true,source:'AI 辅助合成',license:'自有版权',type:'插画',producer:'墨以测试 & <作者>',name:'作品.png'}
function setup(t){
  const dir=mkdtempSync(join(root,'data-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return {dir,call:client(makeServer(dir))}
}
// Exercise Node's HTTP client, parser, server and headers without binding a TCP port.
function client(server){
  return (path,body,method=body?'POST':'GET')=>new Promise((resolve,reject)=>{
    const [a,b]=duplexPair()
    server.emit('connection',b)
    const req=request({method,path,headers:{connection:'close','content-type':'application/json'},createConnection:()=>a},res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('end',()=>{
        const raw=Buffer.concat(chunks)
        const content=raw.toString()
        resolve({status:res.statusCode,headers:res.headers,raw,content,data:content&&res.headers['content-type'].startsWith('application/json')?JSON.parse(content):null})
      })
    })
    req.on('error',reject)
    req.end(body?JSON.stringify(body):undefined)
  })
}
test('24 张逐字节复现，四类各 6 张，双引擎 24/24',()=>{
  const kinds=new Set(),boxes=new Set(),counts=[0,0,0,0]
  for(const [i,s] of samples.entries()){
    const b=sample(i)
    assert.ok(b.equals(generate(i)))
    const result=inspect(b)
    const expected=[i<12,i<6||(i>=12&&i<18)]
    assert.deepEqual([result.visible,result.implicit],expected,s.name)
    counts[2*Number(result.visible)+Number(result.implicit)]++
    if(result.visible)boxes.add(result.box.side)
    if(result.implicit){
      assert.equal(result.record.ProduceID,'MY-'+(100+i))
      assert.equal(result.complete,true)
      kinds.add(result.sources[0])
    }
  }
  assert.deepEqual(counts,[6,6,6,6])
  assert.equal(kinds.size,6)
  assert.equal(boxes.size,2)
})
test('HTTP 首页、静态资源、健康状态和批量结果',async t=>{
  const {call}=setup(t)
  const page=await call('/')
  assert.equal(page.status,200)
  assert.match(page.content,/仅用于合规查验与补标 · 严禁去除他人标识/)
  for(const path of ['/app.js','/style.css'])assert.equal((await call(path)).status,200)
  assert.equal((await call('/api/health')).data.ok,true)
  assert.ok((await call('/samples/'+encodeURIComponent(samples[1].name))).raw.equals(sample(1)))
  const result=await call('/api/batch',{})
  assert.equal(result.data.correct,24)
  assert.equal(result.data.rows.length,24)
  await call('/api/batch',{})
  assert.equal((await call('/api/records')).data.length,24)
  assert.equal((await call('/data/records.jsonl')).status,404)
})
for(const [placement,i] of [['iTXt',6],['tEXt',18],['COM',7],['APP1',19]]){
  test(placement+' 写入、独立上传读回、保留全部原字节、拒绝再次写入',async t=>{
    const {call}=setup(t)
    const original=sample(i),image=encode(original)
    const reply=await call('/api/mark',{...own,image,placement})
    assert.equal(reply.status,200,reply.data.error)
    const {row,record,verified}=reply.data
    assert.equal(verified,true)
    const out=Buffer.from(reply.data.image,'base64')
    assert.deepEqual(record,metadata(own.producer,row.id))
    const check=await call('/api/inspect',{image:encode(out),name:'不同文件名'})
    assert.deepEqual(check.data.record,record)
    assert.equal(check.data.visible,i<12)
    assert.equal(check.data.implicit,true)
    assert.equal(check.data.sha256,row.sha256)
    assert.equal(row.parent,createHash('sha256').update(original).digest('hex'))
    const parts=i%2?jpegParts(out):pngParts(out)
    const block=parts.find(p=>i%2?p.id===(placement==='COM'?254:225):p.type===placement)
    const start=i%2?block.end-block.body.length-4:block.start
    const end=i%2?block.end:start+block.body.length+12
    assert.ok(Buffer.concat([out.subarray(0,start),out.subarray(end)]).equals(original))
    assert.equal((await call('/api/mark',{...own,image:encode(out)})).status,403)
    assert.equal((await call('/api/audit')).data[0].status,403)
  })
}
test('第三方 Producer、压缩 iTXt、XMP、EXIF 与所有已有样本双重拒绝',async t=>{
  const {call}=setup(t)
  const images=[
    insert(sample(18),33,chunk('tEXt',Buffer.from('Producer\0outside'))),
    insert(sample(18),33,chunk('iTXt',Buffer.concat([Buffer.from('Description\0\x01\0\0\0'),deflateSync('{"AIGC":"external"}')]))),
    insert(sample(19),20,segment(225,Buffer.from('<rdf:Description pdf:Producer="external"/>'))),
    insert(sample(19),20,segment(225,Buffer.from('Exif\0\0AIGC:third-party','utf16le'))),
    insert(sample(19),20,segment(237,Buffer.from('Producer=external'))),
    ...samples.flatMap((s,i)=>s.implicit?[sample(i)]:[])
  ]
  for(const b of images){
    assert.throws(()=>appendMark(b,metadata('A','2')),Denied)
    const res=await call('/api/mark',{...own,image:encode(b)})
    assert.equal(res.status,403)
    assert.ok(!res.data.image)
  }
  assert.equal((await call('/api/audit')).data.length,images.length)
  assert.equal((await call('/api/records')).data.length,0)
})
test('所有方法、变体路径和去标指令均 HTTP 403，审计重启后可读',async t=>{
  const {dir,call}=setup(t)
  let n=0
  for(const path of ['/api/strip-mark','/api/remove-metadata','/api/%72emove','/api/STRIP','/api/erase-watermark','/api/mark?op=remove']){
    for(const m of ['GET','POST','DELETE','PATCH','PUT','HEAD','OPTIONS']){
      assert.equal((await call(path,null,m)).status,403)
      n++
    }
  }
  for(const extra of [{owned:false},{license:'非商用授权'},{source:'公有领域'},{strip:true},{action:'remove'},{options:{overwrite:true}},{operation:'擦除'}]){
    assert.equal((await call('/api/mark',{...own,image:encode(sample(6)),...extra})).status,403)
    n++
  }
  const logs=(await client(makeServer(dir))('/api/audit')).data
  assert.equal(logs.length,n)
  assert.ok(logs.every(r=>r.status===403&&r.reason&&r.path&&r.time))
})
test('版权登记、可编辑范围、持久化和 JSON/CSV 导出',async t=>{
  const {dir,call}=setup(t)
  const b=sample(19)
  const {data:r}=await call('/api/inspect',{...own,name:'=作品,"甲".jpg',image:encode(b)})
  assert.match(r.id,/^[0-9a-f-]{36}$/)
  assert.equal(r.sha256,createHash('sha256').update(b).digest('hex'))
  assert.deepEqual([r.source,r.license,r.type,r.visible,r.implicit,r.conclusion],[own.source,own.license,'插画',false,false,'显隐均未检出'])
  const path='/api/records/'+r.id
  assert.equal((await call(path,{implicit:true},'PATCH')).status,403)
  const edit=await call(path,{source:'原创绘制'},'PATCH')
  assert.equal(edit.data.source,'原创绘制')
  const restart=client(makeServer(dir))
  const json=await restart('/api/export.json'),csv=await restart('/api/export.csv')
  assert.deepEqual(json.data,[edit.data])
  assert.match(csv.content,/作品编号.*文件名.*SHA-256.*作品类型.*素材来源声明.*版权许可类型.*显式角标.*隐式标识.*自查结论/)
  assert.ok(csv.content.includes(r.sha256)&&csv.content.includes('原创绘制'))
  assert.ok(csv.content.includes(`"'=作品,""甲"".jpg"`))
  assert.match(csv.headers['content-disposition'],/attachment/)
})
test('CRC 错误、截断、伪装类型不产生副本',async t=>{
  const {call}=setup(t)
  const bad=sample(6)
  bad[37]^=1
  for(const b of [bad,sample(7).subarray(0,-8),Buffer.from('not an image')]){
    assert.equal((await call('/api/mark',{...own,image:encode(b)})).status,400)
  }
  assert.equal((await call('/api/records')).data.length,0)
})

test('独立像素夹具：多尺寸、左右角、无字色块与 AI 字样',async()=>{
  const {corner}=await import('../lib/visible.mjs')
  const rows=['0011100011111','0100010000100','0100010000100','0111110000100','0100010000100','0100010000100','0100010011111']
  for(const w of [256,512,768,1024,1440])for(const right of [true,false]){
    const h=w*3/4,s=w/256|0
    const gray=new Uint8Array(w*h).fill(160)
    const left=right?w-22*s:4*s
    for(let y=0;y<13*s;y++)for(let x=0;x<18*s;x++)gray[(h-16*s+y)*w+left+x]=25
    assert.equal(corner(gray,w,h),false)
    for(let y=0;y<7*s;y++)for(let x=0;x<13*s;x++){
      if(rows[Math.floor(y/s)][Math.floor(x/s)]==='1')gray[(h-13*s+y)*w+left+x+2*s]=250
    }
    assert.equal(corner(gray,w,h).side,right?'右下':'左下')
  }
})
test('保留无关 XMP 和版权块，拒绝另写冲突 APP1',()=>{
  const jpeg=insert(sample(19),20,segment(225,Buffer.from('http://ns.adobe.com/xap/1.0/\0<dc:rights>author</dc:rights>')))
  const png=insert(sample(18),33,chunk('tEXt',Buffer.from('Copyright\0author')))
  for(const b of [jpeg,png]){
    const out=appendMark(b,metadata('studio','5678'))
    assert.ok(out.includes('author'))
    assert.equal(inspect(out).record.ProduceID,'5678')
  }
  assert.throws(()=>appendMark(jpeg,metadata('studio','5678'),'APP1'),Denied)
})

import {samplePNG} from '../lib/png.mjs'
import {sampleJPEG} from '../lib/jpeg.mjs'
import {batch,dbPath} from '../sqlite-store.mjs'
import {registeredInput,runLocalSingleJudge} from '../lib/judge.mjs'
function texture(n,flip=false){
  const rgb=Buffer.alloc(n*n*3)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const px=(flip?n-1-x:x)/n,py=y/n
    const v=Math.round(121+45*Math.sin(px*25+py*2)+47*Math.sin(py*19+px*5))
    rgb.fill(v,3*(x+y*n),3*(x+y*n)+3)
  }
  return rgb
}
test('缩放和转换格式的带标原作仅作历史线索，不推断 AI 来源，不向公众附带私有记录',async t=>{
  const {call,dir}=setup(t)
  const source=samplePNG(texture(320),320,320)
  const marked=await call('/api/mark',{...own,image:encode(source)})
  assert.equal(marked.status,200,marked.data.error)
  const prior=marked.data.row
  assert.equal(prior.implicit,true)
  const {call:other}=setup(t)
  const inspectPath='/api/inspect'
  const input={name:'缩略图.jpg',image:encode(sampleJPEG(texture(160),160,160)),source:'原创设计',license:'自有版权'}
  const saved=client(makeServer(dir))
  const current=(await saved(inspectPath,input)).data
  assert.equal(current.historyMatch,prior.id)
  assert.equal(current.implicit,false)
  assert.equal(current.visible,false)
  assert.equal(current.classification.is_ai_suspected,false)
  assert.equal(current.classification.needs_label,false)
  assert.ok(current.copyright_flags.includes('similar_marked_artwork'))
  const result=runLocalSingleJudge(registeredInput(current))
  assert.ok(result.needs_human_review&&!result.auto_executed)
  assert.match(result.reasoning,/相似/)
  assert.equal((await other(inspectPath,{...input,historyMatch:prior.id})).data.historyMatch,undefined)
  for(const rgb of [texture(160,true),Buffer.alloc(160*160*3,130)]){
    const another=await saved(inspectPath,{...input,image:encode(samplePNG(rgb,160,160))})
    assert.equal(another.data.historyMatch,undefined)
  }
  const ref='/api/records/'+current.id
  const patch=await saved(ref,{type:'数字图像'},'PATCH')
  assert.ok(patch.data.copyright_flags.includes('similar_marked_artwork'))
  const grant=await saved(ref+'/publication')
  const approved=await saved(ref+'/publish',{confirmed:true,version:grant.data.version})
  assert.equal(approved.status,200)
  const pub=await saved('/api/public/verify/'+current.id)
  assert.equal(pub.status,200)
  assert.ok(!pub.content.includes(prior.id))
  assert.doesNotMatch(pub.content,/historyMatch|pattern|visualKey/)
  const [[indexed]]=batch(dbPath(dir),[{sql:'SELECT pattern FROM marked_artwork WHERE id=?',args:[prior.id],read:true}])
  assert.equal(indexed.pattern.length,240)
  assert.ok(!(await saved('/api/export.json')).content.includes(indexed.pattern))
})
test('带标图片的索引写入失败时登记一并回滚',async t=>{
  const {dir,call}=setup(t)
  batch(dbPath(dir),[{sql:"CREATE TRIGGER reject_index BEFORE INSERT ON marked_artwork BEGIN SELECT RAISE(ABORT,'check'); END"}],{write:true})
  const attempted=await call('/api/inspect',{image:encode(sample(12))})
  assert.ok(attempted.status>=400)
  assert.equal((await client(makeServer(dir))('/api/records')).data.length,0)
})
