import { SqlState } from '../sqlite-store.mjs';
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Duplex} from 'node:stream'
import {once} from 'node:events'
import {createApp} from '../server.mjs'

// Feed real HTTP/1.1 bytes into Node's HTTP parser without binding a TCP port.
async function request(app,path,body,key){
 const raw=body?JSON.stringify(body):''
 const chunks=[]
 const socket=new Duplex({read(){},write(chunk,enc,cb){chunks.push(chunk);cb()}})
 app.emit('connection',socket)
 const finished=once(socket,'finish')
 socket.push(Buffer.from([
  (body?'POST':'GET')+' '+path+' HTTP/1.1','Host: 127.0.0.1:8811','Connection: close',
  'Content-Type: application/json','Content-Length: '+Buffer.byteLength(raw),
  'X-Requester-Key: '+(key||''),'',raw
 ].join('\r\n')))
 await finished
 const response=Buffer.concat(chunks).toString()
 socket.destroy()
 const [headers,...parts]=response.split('\r\n\r\n')
 let content=parts.join('\r\n\r\n')
 if(/transfer-encoding: chunked/i.test(headers))content=content.slice(content.indexOf('\r\n')+2,-7)
 return {status:Number(headers.split(' ')[1]),data:headers.includes('application/json')?JSON.parse(content):content}
}
test('HTTP 200、红线、私有视图、协议检查器、落盘恢复与重置',async t=>{
 const dir=mkdtempSync(join(process.cwd(),'.test-'))
 t.after(()=>rmSync(dir,{recursive:true}))
 let server=createApp(dir)
 const call=(...args)=>request(server,...args)
 const home=await call('/')
 assert.equal(home.status,200)
 assert.match(home.data,/豚豚互助/)
 assert.match(home.data,/AI 生成/)
 for(const path of ['/style.css','/app.js']){
  const result=await call(path)
  assert.equal(result.status,200)
  assert.doesNotMatch(result.data,/https?:\/\//)
 }
 assert.equal((await call('/api/health')).data.online,73)
 assert.equal((await call('/api/schema')).data.oneOf.length,8)
 assert.equal((await call('/api/campus')).data.students.length,72)
 assert.equal((await call('/data/order.json')).status,404)
 const text='帮我从北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15前，愿付8积分互助感谢'
 for(const extra of ['微信','学号0000','房间号','银行卡']){
  assert.equal((await call('/api/parse-task',{text:text+extra})).status,400)
 }
 assert.equal((await call('/api/preview',{text})).data.budget,8)
 assert.equal((await call('/api/state')).data.stage,'idle')
 const {data:draft}=await call('/api/parse-task',{text})
 assert.equal(draft.task.destination,'桂园4栋')
 const {data:s}=await call('/api/action',{revision:draft.revision,action:'dispatch'})
 assert.equal(s.stage,'matching')
 assert.doesNotMatch(JSON.stringify(s),/桂园|北苑|privateKey|requesterKey/)
 assert.equal((await call('/api/validate',s.messages[0])).data.valid,true)
 assert.equal((await call('/api/validate',{...s.messages[0],nonce:'x'})).status,400)
 assert.equal((await call('/api/action',{revision:draft.revision,action:'dispatch'})).status,400)
 server=createApp(dir)
 assert.deepEqual((await call('/api/state')).data,s)
 assert.equal((await call('/api/state',null,draft.requesterKey)).data.task.destination,'桂园4栋')
 assert.equal((await call('/api/reset',{revision:s.revision})).data.stage,'idle')
 assert.doesNotMatch(JSON.stringify(new SqlState(join(dir,'order.json')).read()),/桂园|北苑|学号/)
})

import vm from 'node:vm'
import {setImmediate as nextTurn} from 'node:timers/promises'

test('页面事件脚本经 HTTP 跑完主人按钮序列和协议抽屉（轻量 DOM 替身）',async t=>{
 const dir=mkdtempSync(join(process.cwd(),'.test-ui-'))
 t.after(()=>rmSync(dir,{recursive:true}))
 const app=createApp(dir),handlers={},store=new Map(),nodes=new Map()
 function get(k){
  if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',insertAdjacentHTML(){},showModal(){this.open=true},close(){this.open=false}})
  return nodes.get(k)
 }
 const document={body:{dataset:{}},querySelector:get,addEventListener(k,f){handlers[k]=f}}
 const context=vm.createContext({document,sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  setTimeout,clearTimeout,fetch:async(path,init)=>{
   const {status,data}=await request(app,path,init.body&&JSON.parse(init.body),init.headers['X-Requester-Key'])
   return {ok:status===200,json:async()=>data}
  }})
 vm.runInContext(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),context)
 await nextTurn()
 const stage=()=>document.body.dataset.stage
 assert.equal(stage(),'idle')
 assert.match(get('#text').value,/黑椒牛柳饭/)
 assert.match(get('#handoff').textContent,/桂园4栋 · 正门长椅/)
 async function click(action,value='',expected=stage()){
  assert.ok(['#sender','#runner','#details','#feed','#pool'].some(k=>get(k).innerHTML.includes('data-do="'+action+'"')),action)
  await handlers.click({target:{closest:()=>({dataset:{do:action,value}})}})
  assert.equal(get('#error').textContent,'')
  assert.equal(stage(),expected)
 }
 await click('parse','','matching')
 assert.match(get('#feed').innerHTML,/人符合/)
 await click('person','p03')
 assert.match(get('#details').innerHTML,/空闲时间不符/)
 await click('protocol')
 assert.match(get('#details').innerHTML,/TaskProposal/)
 await click('message','0')
 assert.match(get('#details pre').textContent,/TaskProposal/)
 await click('validate')
 assert.doesNotMatch(get('#sender').innerHTML,/我愿意接单/)
 assert.doesNotMatch(get('#runner').innerHTML,/北苑一食堂|桂园4栋/)
 const chosen=get('#runner').innerHTML.match(/data-do="accept" data-value="(p\d+)"/)[1]
 await click('accept',chosen,'pickup')
 assert.match(get('#runner').innerHTML,/我已取餐/)
 assert.doesNotMatch(get('#sender').innerHTML,/我已取餐/)
 assert.doesNotMatch(get('#runner').innerHTML,/同意共享位置|确认见面|提交协商方案/)
 await click('picked','','delivery');await click('delivered','','settle')
 assert.equal(get('#sender').innerHTML.match(/data-do="confirm"/g)?.length,1)
 assert.match(get('#sender').innerHTML,/data-value="requester">确认收餐<\/button>/)
 assert.doesNotMatch(get('#runner').innerHTML,/data-do="confirm"/)
 await click('confirm','requester','review')
 assert.match(get('#sender').innerHTML,/已自动结算/)
 assert.doesNotMatch(get('#sender').innerHTML,/data-do="confirm"/)
 for(const r of ['requester','helper']){
  get('#stars-'+r).value='5';get('#comment-'+r).value='沟通很顺畅'
  await click('review',r,r==='helper'?'done':'review')
 }
 assert.match(get('#sender').innerHTML,/已完成/)
 assert.match(get('#balance').innerHTML,/92/)
})
