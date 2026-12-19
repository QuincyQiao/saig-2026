import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {createApp} from '../server.mjs'
import {parseTask,points} from '../campus.mjs'

process.env.SAIG_AI_OFFLINE='1'
for(const manual of [false,true])test('发单后接单同学再扫码，沿用其本人偏好 · '+(manual?'手动':'自动'),async t=>{
 const dir=mkdtempSync(join(tmpdir(),'meal-student-'))
 let now=Date.now()
 const server=createApp(dir,()=>now)
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true})})
 const api=async(path,body,key='')=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',
   headers:{'Content-Type':'application/json','X-Device-Key':key},body:body&&JSON.stringify(body)})
  const data=await res.json()
  assert.equal(res.status,200,path+' '+(data.error||''))
  return data
 }
 const pair=await api('pair',{revision:(await api('state')).revision})
 const a=(await api('join',{ticket:pair.tickets.requester,conditions:{min:50,manual:!manual,consent:true}})).deviceKey
 const text='北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15 前到，愿付 8 积分。'
 const {meal,pickup,destination,deadline,budget}=parseTask(text)
 const mandate={meal,pickup,destination,deadline,budget,id:randomUUID(),point:points[0],style:'care',cap:8,manual:false,consent:true}
 const sent=await api('send',{revision:pair.revision,text,handoff:'budget',mode:'self',cloud:false,plans:[],mandate},a)
 assert.equal(sent.stage,'matching')
 const b=(await api('join',{ticket:pair.tickets.helper,conditions:{min:1,manual,consent:true}})).deviceKey
 assert.equal((await api('state',null,b)).conditions.manual,manual)
 let s
 for(let i=0;i<50;i++){
  s=await api('state',null,a)
  if(s.talk?.phase===(manual?'approval':'grace'))break
  if(s.talk?.phase==='bargaining')now+=800
  await wait(60)
 }
 assert.equal(s.wallet.frozen,0)
 assert.ok(!s.conditions)
 assert.equal((await api('state',null,b)).route,null)
 assert.equal(s.talk.phase,manual?'approval':'grace')
 now+=3200;await wait(150)
 const end=await api('state',null,a)
 assert.equal(end.stage,manual?'negotiating':'pickup')
 assert.equal(end.wallet.frozen,manual?0:end.offer.units)
})
