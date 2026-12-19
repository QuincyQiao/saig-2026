import test from 'node:test'
import assert from 'node:assert/strict'
import {crc32} from 'node:zlib'
import {negotiate,decide,seed} from '../engine.mjs'
import {entries,people,tasks,notice,friends,owner,when,points,stamp,term,outcome,limits} from '../public/model.mjs'
import {portrait,card,label} from '../public/art.mjs'
import {markedPNG} from '../public/png.mjs'

const start=Date.parse('2026-12-30T23:59:07+08:00')
const roles=['sun','care','save']
const rules={
 sun:/^冲呀！(咱们抓紧|太棒啦|稳啦)！.*积分！.*！$/,
 care:/^我.*(核对|确认).*。① 时间：.+。② 预算：.+积分。③ .+，请放心。$/,
 save:/^嘿嘿，(先算算账|算盘一拨|对好这笔账)～.*积分，.*。.+～$/
}
function checkVoice(m,key){
 assert.equal(m.voice,key)
 assert.match(m.text,rules[key])
 for(const other of roles.filter(k=>k!==key))assert.doesNotMatch(m.text,rules[other])
 assert.doesNotMatch(m.text,/？，|支付|元钱|微信|支付宝/)
}
test('三种性格在双方、全部任务、时限和边界积分下，逐句验证口癖及选择策略',()=>{
 assert.deepEqual(Object.keys(people),roles)
 for(const persona of roles)for(const peer of roles)for(const task of Object.keys(tasks))
 for(const minutes of limits)for(const budget of [1,2,4,18,50]){
  const d=negotiate('test',persona,{peer,task,minutes,budget},start)
  const expected=k=>({at:d.due-[10,5,0][roles.indexOf(k)]*60000,cost:Math.max(1,budget-roles.indexOf(k)*2)})
  assert.equal(d.rounds.length,3)
  assert.deepEqual(d.chosen,expected(persona))
  assert.deepEqual(d.rounds[0].offer,expected(peer))
  for(const key of roles){
   const o=expected(key)
   assert.ok(o.at>start && o.at<=d.due && o.cost>0 && o.cost<=budget)
   assert.deepEqual(d.rounds[0].options[key],o)
   assert.ok(d.rounds[0].messages[1].text.includes(when(d,o.at)))
   assert.ok(d.rounds[0].messages[1].text.includes(points(o.cost)))
  }
  for(const [i,r] of d.rounds.entries()){
   const [a,b]=r.messages
   assert.equal(a.from,owner);assert.equal(b.from,friends[peer])
   checkVoice(a,persona);checkVoice(b,peer)
   if(i)assert.deepEqual(r.offer,d.chosen)
   for(const m of i?r.messages:[b]){
    assert.ok(m.text.includes(when(d,r.offer.at)))
    assert.ok(m.text.includes(points(r.offer.cost)))
   }
  }
 }
})
test('三份样例时间有序，日记逐轮映射六条原文，选择结果与决策精确一致',()=>{
 const {diaries}=seed()
 assert.deepEqual(diaries.map(d=>d.persona),roles)
 assert.equal(new Set(diaries.map(d=>d.id)).size,3)
 for(const d of diaries){
  const rows=entries(d)
  assert.equal(rows.length,5)
  assert.equal(rows[0].at,d.start)
  assert.equal(rows[4].at,d.decision.at)
  assert.ok(rows[0].line.includes(when(d,d.due)))
  assert.ok(rows[0].story.includes(friends[d.peer]))
  const messages=rows.flatMap(r=>r.round?.messages||[])
  assert.equal(messages.length,6)
  assert.deepEqual(messages,d.rounds.flatMap(r=>r.messages))
  assert.deepEqual(messages.map(m=>m.at),messages.map(m=>m.at).sort((a,b)=>a-b))
  assert.ok(messages.at(-1).at<d.decision.at)
  for(const [i,r] of d.rounds.entries()){
   const row=rows[i+1]
   assert.equal(row.at,r.messages[1].at)
   assert.equal(row.round,r)
   assert.ok(row.line.includes(term(d,r.offer)))
   assert.ok(row.story.includes(points(r.offer.cost)) && row.story.includes(when(d,r.offer.at)))
  }
  assert.ok(rows.at(-1).story.includes(term(d,d.chosen)))
  assert.ok(outcome(d).includes(points(d.budget-d.chosen.cost)))
  assert.doesNotMatch(JSON.stringify(rows),/已送达|已付款|已扣|已收货/)
 }
})
test('跨午夜显示次日，待拍板不虚构结果，拒绝后不生成约定，过期不可确认',()=>{
 const d=negotiate('test','care',{peer:'sun',task:'car',minutes:90,budget:50},start)
 assert.equal(stamp(d.start).date,'2026-12-30')
 assert.equal(when(d,d.chosen.at),'12月31日 01:24')
 assert.equal(entries(d).length,4)
 assert.match(outcome(d),/尚未约定/)
 assert.throws(()=>decide(d,{yes:true},d.chosen.at+1),{status:409})
 decide(d,{yes:false},start+70000)
 assert.match(entries(d).at(-1).story,/先不约/)
 assert.match(outcome(d),/未使用积分/)
 assert.match(card(d),/决定暂不互助/)
 assert.throws(()=>decide(d,{yes:true},start+71000),{status:409})
})
test('三款独立 SVG 形象与分享卡均有底部可见完整非商用声明、AI 标识和真实摘要',()=>{
 assert.equal(notice,'武汉市青年卡·豚豚竞赛非商用示意形象 · 仅限 SAIG #16 演示')
 assert.equal(new Set(roles.map(portrait)).size,3)
 for(const d of seed().diaries){
  const svg=card(d)
  for(const img of [portrait(d.persona),svg]){
   assert.match(img,/^<svg .*<\/svg>$/s)
   assert.ok(img.includes('>'+notice+'</text>'))
   assert.ok(img.slice(-500).includes(notice))
   assert.ok(img.slice(-550).includes('AI 生成示意图'))
   assert.ok(img.includes(label))
   assert.doesNotMatch(img,/<image|<script|<foreignObject|href=|@import/)
  }
  assert.match(svg,/虚拟同学 · 仅虚拟积分/)
  assert.ok(svg.includes(outcome(d)))
  const plain=svg.replace(/<[^>]*>/g,'')
  for(const row of entries(d)){
   assert.ok(plain.includes(row.title))
   assert.ok(plain.includes(row.line))
  }
 }
})
test('PNG 保留源图像字节并写入可验 CRC 的 AIGC 标记',async()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')
 const out=Buffer.from(await (await markedPNG(new Blob([png]),label)).arrayBuffer())
 const len=out.readUInt32BE(33)
 assert.equal(out.toString('ascii',37,45),'iTXtAIGC')
 assert.equal(out.toString('utf8',50,41+len),label)
 assert.equal(out.readUInt32BE(41+len),crc32(out.subarray(37,41+len)))
 assert.deepEqual(Buffer.concat([out.subarray(0,33),out.subarray(45+len)]),png)
})
