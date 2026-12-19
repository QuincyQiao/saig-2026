import test from 'node:test'
import assert from 'node:assert/strict'
import {students,parseTask,filter,comments} from '../campus.mjs'
import {fresh,transition} from '../order.mjs'
import {digest,validate,schema} from '../protocol.mjs'

const text='帮我从北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15前，愿付8积分互助感谢'
function demo(){
  let state=fresh()
  function send(path,body){return state=transition(state,path,{revision:state.revision,...body})}
  function act(action,data){return send('/api/action',{action,...data})}
  function confirm(step,role){return act('confirm',{step,role})}
  function both(step){confirm(step,'requester');return confirm(step,'helper')}
  function start(){send('/api/parse-task',{text});return act('dispatch')}
  function negotiate(){start();act('accept',{id:'p01'});return act('offer',{units:8,arrival:'12:10'})}
  return {send,act,confirm,both,start,negotiate,read:()=>state}
}
test('一句话与中文时刻、虚拟备注',()=>{
 assert.deepEqual(parseTask(text),{pickup:'北苑一食堂',destination:'桂园4栋',meal:'黑椒牛柳饭',deadline:'12:15',budget:8,remarks:[]})
 assert.deepEqual(parseTask('请从东苑二食堂带一份鸡腿饭到梅园二栋，中午十二点半前，十积分，少辣'),{pickup:'东苑二食堂',destination:'梅园2栋',meal:'鸡腿饭',deadline:'12:30',budget:10,remarks:['少辣']})
 assert.equal(parseTask('从南苑食堂帮我带份热干面到竹园3栋，下午六点前送到，愿付6积分，不要葱').deadline,'18:00')
 assert.deepEqual(parseTask('谁能顺路帮我从二食堂带份牛肉面到桂园4栋，今晚7点半前送到，给8积分'),{pickup:'二食堂',destination:'桂园4栋',meal:'牛肉面',deadline:'19:30',budget:8,remarks:[]})
 for(const invalid of [text.replace('12:15','25:30'),text.replace('12:15','12:60'),text.replace('4栋','13栋'),'帮带份饭'])assert.throws(()=>parseTask(invalid))
})
test('红线 · 个人资料、精确房号、任意备注、真实支付及超限均拒绝',()=>{
 for(const extra of ['姓名某某','学号000000','电话00000000000','0 0 0 0 0 0','某某同学','-000室','房间三零三','A座','备注私信我','微信','支付宝','银行卡','现金','转账','红包','付款码','8元','￥8','PayPal','<img>'])
   assert.throws(()=>parseTask(text+extra),extra)
 for(const v of ['0','-1','1.9','51','五十一','９９９','9999','8元'])assert.throws(()=>parseTask(text.replace('8',v)),v)
 assert.equal(parseTask(text.replace('8','五十')).budget,50)
 const d=demo()
 assert.throws(()=>d.send('/api/parse-task',{text,phone:'000'}))
 d.start()
 assert.throws(()=>d.act('payment'))
 assert.throws(()=>d.act('accept',{id:'p01',payment:'现金'}))
})
test('72 位全虚拟同学，档案及规则齐备，覆盖距离、时间、积分和重物',()=>{
 assert.equal(new Set(students.map(p=>p.id)).size,72)
 for(const p of students){
  assert.equal(p.kind,'虚拟同学')
  assert.ok(p.trait&&p.building&&p.free.length===2&&p.willingness&&p.credit&&p.rules.min)
 }
 const reasons=filter(students[1],{meters:1100,deadline:'10:00',earliest:'11:40',budget:1,heavy:true})
 assert.deepEqual(reasons,['超出顺路距离','空闲时间不符','低于积分预设','不接重物'])
})
test('先筛后问，仅通过者可接单，拒绝不可反悔，未授权不发送位置',()=>{
 const d=demo(),s=d.start()
 const proposals=s.messages.filter(m=>m.msg_type==='TaskProposal')
 assert.equal(new Set(proposals.map(m=>m.to_agent)).size,72)
 assert.doesNotMatch(JSON.stringify(s.messages),/北苑|桂园|长椅|雨棚/)
 for(const m of s.matches){
  const result=s.messages.findIndex(x=>x.msg_type==='RuleFilterResult'&&x.from_agent===m.id)
  const ask=s.messages.findIndex(x=>x.msg_type==='OwnerConsentRequest'&&x.to_agent===m.id)
  assert.ok(result>=0)
  assert.ok(m.pass?ask>result:ask===-1&&m.reasons.length>0)
 }
 assert.throws(()=>d.act('accept',{id:s.matches.find(x=>!x.pass).id}))
 d.act('decline',{id:'p01'})
 assert.throws(()=>d.act('accept',{id:'p01'}))
 d.act('accept',{id:'p02'})
 assert.throws(()=>d.act('accept',{id:'p06'}))
 for(const offer of [{units:4,arrival:'12:00'},{units:9,arrival:'12:00'},{units:51,arrival:'12:00'},{units:7,arrival:'13:00'},{units:7,arrival:'09:00'},{units:8.2,arrival:'12:00'}])
  assert.throws(()=>d.act('offer',offer))
})
test('改约清空同意，带饭方送达、发单方确认收餐即结算，防跳步与重放',()=>{
 const d=demo(),initial=d.negotiate()
 assert.throws(()=>d.confirm('freeze','helper'))
 d.confirm('share','requester')
 assert.throws(()=>d.confirm('share','requester'))
 assert.throws(()=>d.send('/api/action',{revision:initial.revision,action:'confirm',step:'share',role:'helper'}))
 d.act('offer',{arrival:'12:12',units:7})
 let s=d.confirm('share','helper')
 assert.equal(s.route,null)
 assert.doesNotMatch(JSON.stringify(s.messages),/北苑|桂园|长椅|雨棚/)
 s=d.confirm('share','requester')
 assert.equal(s.route.destination,'桂园4栋')
 assert.equal(s.messages.at(-1).to_agent,s.helper)
 assert.throws(()=>d.act('offer',{arrival:'12:15',units:8}))
 assert.throws(()=>d.act('picked',{role:'helper'}))
 s=d.confirm('freeze','helper')
 assert.deepEqual(s.wallet,{available:100,frozen:0,received:0})
 assert.throws(()=>d.confirm('freeze','helper'))
 s=d.confirm('freeze','requester')
 assert.deepEqual(s.wallet,{available:93,frozen:7,received:0})
 assert.throws(()=>d.act('delivered',{role:'helper'}))
 assert.throws(()=>d.act('picked',{role:'requester'}))
 assert.throws(()=>d.confirm('settle','requester'))
 d.act('picked',{role:'helper'})
 d.act('delivered',{role:'helper'})
 assert.throws(()=>d.act('review',{role:'helper',stars:5,comment:comments[0]}))
 assert.throws(()=>d.confirm('settle','helper'))
 assert.deepEqual(d.confirm('settle','requester').wallet,{available:93,frozen:0,received:7})
 assert.throws(()=>d.confirm('settle','requester'))
 assert.throws(()=>d.confirm('settle','helper'))
})
test('完整闭环、双向互评仅一次、消息全类型与追踪字段校验',()=>{
 const d=demo()
 d.negotiate()
 d.both('share');d.both('freeze')
 d.act('picked',{role:'helper'});d.act('delivered',{role:'helper'})
 d.confirm('settle','requester')
 const review={role:'helper',stars:5,comment:comments[0]}
 assert.throws(()=>d.act('review',{...review,comment:'地址'}))
 assert.throws(()=>d.act('review',{...review,stars:6}))
 d.act('review',review)
 assert.throws(()=>d.act('review',review))
 const s=d.act('review',{...review,role:'requester'})
 assert.equal(s.stage,'done')
 assert.throws(()=>d.act('review',review))
 for(const k of ['message_id','nonce'])assert.equal(new Set(s.messages.map(m=>m[k])).size,s.messages.length)
 assert.equal(new Set(s.messages.map(m=>m.msg_type)).size,schema.oneOf.length)
 for(const m of s.messages){assert.equal(m.trace_id,s.trace);assert.ok(validate(m))}
 const reset=d.send('/api/reset',{})
 assert.equal(reset.stage,'idle')
 assert.notEqual(reset.trace,s.trace)
 assert.equal(reset.messages.length,0)
})
test('协议拒绝篡改摘要、非法字段、缺失 nonce、伪造类型和超额载荷',()=>{
 const m=demo().start().messages[0]
 assert.throws(()=>validate({...m,payload:{...m.payload,budget:7}}))
 for(const change of [{nonce:null},{protocol_version:'2'},{to_agent:'home'},{msg_type:'Payment'},{payload:{...m.payload,destination:'桂园4栋'}},{payload:{...m.payload,budget:51}},{phone:'000'}]){
  const bad={...m,...change}
  bad.signature=digest(bad)
  assert.throws(()=>validate(bad))
 }
})

import {readFileSync} from 'node:fs'
test('交付 Schema 与服务一致，文档示例通过结构与摘要校验',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
 assert.deepEqual(JSON.parse(read('A2A.schema.json')),schema)
 const sample=read('A2A互助消息协议.md').split('```json')[1].split('```')[0]
 assert.ok(validate(JSON.parse(sample)))
})
