import test from 'node:test'
import assert from 'node:assert/strict'
import {negotiate,advanceAutomatic,diaryText,diaryStatus,recordFromDiary,decide,revision} from '../engine.mjs'
const start=Date.parse('2026-12-19T09:00:00+08:00')
const input={peer:'sun',task:'car',minutes:90,budget:18,automatic:true}
const sample=(p='care',value=input)=>negotiate('auto-example',p,value,start)
const session=d=>({state:{diaries:[structuredClone(d)]},save(s){this.last=structuredClone(s)}})
for(const persona of ['sun','care','save'])test('自主约定仅记录真实进度 · '+persona,()=>{
 const d=sample(persona)
 assert.throws(()=>decide(d,{yes:true},start+100))
 const s=session(d)
 assert.deepEqual(advanceAutomatic(s,start+2999),[])
 assert.equal(diaryStatus(s.state.diaries[0]),'pending')
 const [a]=advanceAutomatic(s,start+3000)
 assert.equal(a.decision.by,'mandate')
 assert.equal(a.decision.at,start+3000)
 assert.equal(diaryStatus(a),'agreed')
 assert.equal(a.submission,undefined)
 assert.ok(!a.result)
 assert.match(diaryText(a),/预设/)
 assert.doesNotMatch(diaryText(a),/主人|小禾同意|本人确认了|已经送达/)
 assert.equal(recordFromDiary(a).automatic,true)
 assert.deepEqual(advanceAutomatic(session(s.last.diaries[0]),start+60000),[])
 assert.throws(()=>decide(a,{yes:false},start+8000))
})
test('主动暂停、撤销、旧接口均不自动续签',()=>{
 const d=sample()
 const paused=decide(d,{pause:true},start+1200)
 assert.notEqual(revision(paused),revision(d))
 assert.deepEqual(advanceAutomatic(session(paused),start+3000),[])
 assert.equal(diaryStatus(decide(paused,{yes:true},start+3500)),'agreed')
 const withdrawn=decide(sample(),{yes:false},start+1800)
 assert.equal(diaryStatus(withdrawn),'declined')
 assert.deepEqual(advanceAutomatic(session(withdrawn),start+4500),[])
 const {automatic,...legacy}=input
 for(const i of [legacy,{...input,automatic:false}])assert.deepEqual(advanceAutomatic(session(sample('save',i)),start+4500),[])
 assert.throws(()=>sample('sun',{...input,automatic:'true'}))
})
test('不追认过期约定或被改变的积分',()=>{
 const d=sample()
 const [expired]=advanceAutomatic(session(d),d.chosen.at+1)
 assert.equal(expired.delegation.expired,true)
 assert.ok(!expired.decision)
 const altered=JSON.parse(JSON.stringify(d))
 altered.chosen.cost=51
 const [blocked]=advanceAutomatic(session(altered),start+4000)
 assert.ok(!blocked.decision)
 assert.equal(blocked.delegation.expired,true)
})
