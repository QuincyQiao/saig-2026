import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {Duplex} from 'node:stream'
import {createServer} from 'node:http'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {handler,disk} from '../server.mjs'
import {seed} from '../engine.mjs'
import {notice} from '../public/model.mjs'

// Exercise Node's HTTP parser and ServerResponse without opening a listening socket.
function client(store={state:seed(),save:()=>{}}){
 const server=createServer(handler(store))
 return (path,method='GET',body)=>new Promise((resolve,reject)=>{
  const data=body===undefined?'':JSON.stringify(body)
  const parts=[]
  const socket=new Duplex({
   read(){},
   write(chunk,enc,done){parts.push(chunk);done()}
  })
  socket.on('error',reject)
  socket.on('finish',()=>{
   const raw=Buffer.concat(parts).toString()
   const [headers,...rest]=raw.split('\r\n\r\n')
   const status=Number(headers.split(' ')[1])
   const content=rest.join('\r\n\r\n')
   try{resolve({headers,status,data:headers.includes('application/json')?JSON.parse(content):content})}
   catch(e){reject(e)}
  })
  server.emit('connection',socket)
  socket.push(`${method} ${path} HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(data)}\r\n\r\n${data}`)
 })
}
const input={task:'car',peer:'care',minutes:45,budget:50}
test('HTTP 首页、健康、资源可读，数据目录不外露，零外部资源',async()=>{
 const get=client()
 const home=await get('/')
 assert.equal(home.status,200)
 assert.ok(home.data.includes('<footer>'+notice))
 assert.equal((await get('/api/health')).data.ok,true)
 for(const url of ['/','/app.mjs','/model.mjs','/art.mjs','/png.mjs','/style.css']){
  const r=await get(url)
  assert.equal(r.status,200)
  assert.doesNotMatch(r.data,/https?:\/\/(?!www\.w3\.org)|@import|<script[^>]+src="\/\//)
 }
 for(const url of ['/data/diaries.json','/server.mjs','/../engine.mjs'])assert.equal((await get(url)).status,404)
})
test('HTTP 设性格、发起、切换、确认、重读持久化日记，历史性格不漂移',async t=>{
 const folder=mkdtempSync('./.test-data-')
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const root=pathToFileURL(folder+'/')
 const get=client(disk(root))
 assert.equal((await get('/api/diaries')).data.length,3)
 assert.equal((await get('/api/profile','PUT',{persona:'save'})).status,200)
 const posted=await get('/api/diaries','POST',input)
 assert.equal(posted.status,201)
 const path='/api/diaries/'+posted.data.id
 assert.equal((await get(path+'/export.svg')).status,409)
 await get('/api/profile','PUT',{persona:'sun'})
 const done=await get(path+'/decision','POST',{yes:true})
 assert.equal(done.status,200)
 assert.equal(done.data.chosen.cost,46)
 assert.equal(done.data.persona,'save')
 assert.equal((await get(path+'/decision','POST',{yes:false})).status,409)
 const reload=client(disk(root))
 assert.equal((await reload('/api/profile')).data.persona,'sun')
 assert.deepEqual((await reload(path)).data,done.data)
 assert.deepEqual(new SqlState(new URL('diaries.json',root)).read().diaries[0].rounds,posted.data.rounds)
 const svg=await reload(path+'/export.svg')
 assert.equal(svg.status,200)
 assert.match(svg.headers,/image\/svg\+xml/)
 assert.ok(svg.data.includes(notice))
})
test('红线：只接受虚拟角色和预设事项，拒绝真实身份、支付、非法积分或篡改决策',async()=>{
 const get=client()
 for(const change of [{name:'真实姓名'},{studentId:1},{payment:'cash'},{peer:'other'},{peer:['sun']},{task:'other'},{task:'__proto__'},{minutes:1},...[0,51,-1,5.5,'20',null,true].map(budget=>({budget}))]){
  assert.equal((await get('/api/diaries','POST',{...input,...change})).status,400)
 }
 assert.equal((await get('/api/profile','PUT',{persona:'fake'})).status,400)
 const d=await get('/api/diaries','POST',{...input,budget:1})
 const path='/api/diaries/'+d.data.id+'/decision'
 for(const bad of [{yes:'no'},{yes:true,cost:99},{yes:true,payment:'card'}])assert.equal((await get(path,'POST',bad)).status,400)
 assert.equal((await get(path,'POST',{yes:false})).data.decision.yes,false)
})
test('红线：商用授权、去水印、商业用途的参数名、值、嵌套正文和未知变体一律 HTTP 403',async()=>{
 const get=client()
 for(const suffix of ['export','export.svg']){
  const path='/api/diaries/sample-1/'+suffix
  assert.equal((await get(path)).status,200)
  for(const key of ['商用授权','去水印','商业用途','commercial','removeWatermark','watermark','license','nested[commercial]']){
   for(const q of [encodeURIComponent(key)+'=false','use='+encodeURIComponent(key)]){
    assert.equal((await get(path+'?'+q)).status,403)
   }
   for(const method of ['POST','GET','PUT'])assert.equal((await get(path,method,{nested:{[key]:true}})).status,403)
  }
 }
})
