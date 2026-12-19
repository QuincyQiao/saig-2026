import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {Duplex} from 'node:stream'
import {mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {makeServer} from '../server.mjs'
import {simulate,detectedDemo} from '../lib/audit.mjs'

// Exercise Node's HTTP parser and the actual server using an in-memory socket.
function request(path,body,method=body==null?'GET':'POST',options={env:{}},extra='') {
  const server=makeServer(options)
  const text=body==null?'':typeof body==='string'?body:JSON.stringify(body)
  return new Promise((resolve,reject)=>{
    const chunks=[]
    const socket=new Duplex({
      read(){},
      write(chunk,encoding,cb){chunks.push(chunk);cb()}
    })
    socket.on('error',reject)
    socket.on('finish',()=>{
      const raw=Buffer.concat(chunks).toString()
      const header=raw.slice(0,raw.indexOf('\r\n\r\n'))
      const content=raw.slice(header.length+4)
      resolve({status:Number(header.split(' ')[1]),body:content})
      socket.destroy()
    })
    server.emit('connection',socket)
    socket.push(Buffer.from(method+' '+encodeURI(path)+' HTTP/1.0\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\n'+extra+'Connection: close\r\nContent-Length: '+Buffer.byteLength(text)+'\r\n\r\n'+text))
  })
}
test('HTTP 首页、前端模块和本地资源',async()=>{
  for(const path of ['/','/style.css','/app.mjs','/lib/audit.mjs','/lib/calc.mjs','/lib/rmb.mjs','/lib/csv.mjs']){
    const {status,body}=await request(path)
    assert.equal(status,200)
    if(path==='/') assert.match(body,/示例演示数据，不含任何真实客户历史报价，不外传历史报价单/)
    assert.ok(body.length>100)
  }
  assert.equal((await request('/server.mjs')).status,404)
})
test('HTTP health、baseline、audit 可独立核对和返回 5/5',async()=>{
  const health=await request('/api/health')
  assert.equal(health.status,200)
  assert.ok(JSON.parse(health.body).ok)
  const b=await request('/api/baseline')
  assert.equal(b.status,200)
  const base=JSON.parse(b.body)
  const ok=await request('/api/audit',base.quote)
  assert.equal(ok.status,200)
  assert.ok(JSON.parse(ok.body).ok)
  const result=await request('/api/audit',simulate(base))
  assert.equal(result.status,200)
  assert.equal(detectedDemo(JSON.parse(result.body).issues),5)
  assert.equal((await request('/api/baseline')).body,b.body)
})
test('HTTP 无效报价和方法返回 400 / 405',async()=>{
  for(const bad of ['{',{}, {rows:[null]}]) assert.equal((await request('/api/audit',bad)).status,400)
  assert.equal((await request('/api/audit')).status,405)
})
test('自动演示资源、控制节点与修复端点可用，后台模块不公开',async()=>{
  const html=(await request('/?autodemo=1')).body
  for(const id of ['reset','demo','check','audit','repair','reference','prices','close','result','uppercase'])
    assert.ok(html.includes('id="'+id+'"'))
  for(const name of ['demo-autoplay.js','demo-autoplay.css','agent-simple.js','agent-simple.css','lib/assistant.mjs'])
    assert.equal((await request('/'+name)).status,200)
  for(const path of ['/lib/model.mjs','/lib/draft.mjs','/api/draft'])
    assert.equal((await request(path)).status,404)
  const base=JSON.parse((await request('/api/baseline')).body)
  const fixed=JSON.parse((await request('/api/repair',simulate(base))).body)
  assert.equal(fixed.totalCents,1858386)
  assert.ok(JSON.parse((await request('/api/audit',fixed)).body).ok)
})
test('模型仅在明确启用时接收新描述，异常转本地，凭据不返回',async()=>{
  const secret=randomUUID()
  const env={SAIG_AI_MODEL:'demo',SAIG_AI_BASE_URL:'https://example.invalid/v1/',SAIG_AI_API_KEY:secret}
  const calls=[]
  const options={env,provider:async(url,init)=>{
    calls.push({url,init})
    const content=JSON.stringify({rows:[{name:'花篮',qty:3,unitPrice:88}]})
    return {ok:true,json:async()=>({choices:[{message:{content}}]})}
  }}
  const ask=async body=>{
    const res=await request('/api/assistant',body,'POST',options)
    assert.ok(!res.body.includes(secret))
    return JSON.parse(res.body)
  }
  const config=await request('/api/options',null,'GET',options)
  assert.deepEqual(JSON.parse(config.body),{model:true,draft:false})
  const text='立牌八个，每个158元'
  const local=await ask({text})
  assert.equal(local.source,'local')
  assert.equal(local.rows[0].qty,8)
  const diagnosis=await ask({quote:{rows:[],taxRate:6},useAI:true})
  assert.match(diagnosis.explanation,/漏报点位 12/)
  await ask({text:'历史报价单，'+text,useAI:true})
  assert.equal(calls.length,0)
  const fresh='花篮来三份，每份八十八元'
  const result=await ask({text:fresh,useAI:true,rows:[{name:'禁止发送本字段'}]})
  assert.equal(result.source,'model')
  assert.equal(result.rows[0].unitCents,8800)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://example.invalid/v1/chat/completions')
  const payload=JSON.parse(calls[0].init.body)
  assert.equal(payload.messages.at(-1).content,fresh)
  assert.equal(payload.model,'demo')
  assert.ok(!calls[0].init.body.includes('禁止发送本字段'))
  assert.ok(calls[0].init.headers.Authorization.endsWith(secret))
  for(const provider of [async()=>{throw Error(secret)},async()=>({ok:false}),async()=>({ok:true,json:async()=>({choices:[{message:{content:'{}'}}]})})]) {
    options.provider=provider
    const result=await ask({text,useAI:true})
    assert.equal(result.source,'local')
    assert.equal(result.rows[0].unitCents,15800)
    assert.match(result.fallback,/本地/)
  }
  const cross=await request('/api/assistant',{text,useAI:true},'POST',options,'Origin: https://example.invalid\r\n')
  assert.equal(cross.status,403)
})
test('本机草稿原子保存、重启读取、冲突及非法覆盖保护',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'quote-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'draft.json')
  const options={env:{SAIG_QUOTE_FILE:file}}
  const draft=data=>request('/api/draft',data,data?'POST':'GET',options)
  assert.equal((await draft()).body,'null')
  const quote=JSON.parse((await request('/api/baseline')).body).quote
  const saved=await draft({quote,reference:quote})
  assert.equal(saved.status,200)
  assert.equal(statSync(join(dir,'saig.sqlite')).mode&0o777,0o600)
  const {revision}=JSON.parse(saved.body)
  assert.deepEqual(JSON.parse((await draft()).body).quote,quote)
  const db=new SqlState(file)
  const first=db.read()
  assert.equal((await draft({quote})).status,409)
  assert.equal((await draft({quote:{rows:[null]},revision})).status,409)
  assert.deepEqual(db.read(),first)
  assert.equal((await draft({quote:{rows:[],taxRate:0},revision})).status,200)
  assert.deepEqual(readdirSync(dir),['saig.sqlite'])
  db.read();db.write({})
  assert.equal((await draft({quote})).status,409)
  assert.deepEqual(db.read(),{})
})
