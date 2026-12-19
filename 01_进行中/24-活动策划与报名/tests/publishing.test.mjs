import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ActivityStore} from '../src/store.mjs';
import {canJoin,schedule} from '../src/event-flow.mjs';
import {draftEdition,productionCalendar} from '../src/plan-copy.mjs';

function workspace(t) {
  const dir=fs.mkdtempSync(join(tmpdir(),'moyi-publish-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {store:new ActivityStore(dir),dir};
}
const day=new Date(Date.now()+10*86400000).toISOString().slice(0,10);
const plan={title:'汉口红砖与拱窗走读',dateText:day+' 14:00-15:30',location:'江岸街角',capacity:18};
const offline={env:{SAIG_AI_OFFLINE:'1'}};

test('排期按武汉时间核验真实日期和星期，短期计划不会要求回到七天前准备',()=>{
  const slot=schedule('2027年01月09日（周六）14:00 - 15:30');
  assert.equal(slot.start,Date.UTC(2027,0,9,6));
  assert.equal(schedule('2027年01月09日（周五）14:00'),null);
  assert.equal(schedule('2027年02月29日 10:00'),null);
  const draft=draftEdition(plan);
  assert.equal(draft.kind,'街区研读');
  assert.equal(draft.routeAndRoles.reduce((n,r)=>n+Number(r.zone.match(/(\d+) 分钟/)[1]),0),90);
  const short=productionCalendar(plan,draft,slot,slot.start-3600000);
  assert.equal(short.length,6);
  assert.ok(short.every(r=>!r.stage.includes('T-')));
  assert.ok(productionCalendar(plan,draft,slot,slot.start-10*86400000)[0].stage.includes('T-7'));
});

test('草稿不可报名，错版不可发布，已发布的同地点时段不能重叠',async t=>{
  const {store}=workspace(t);
  const a=await store.createActivity(plan,offline);
  await assert.rejects(store.submitRegistration(a.id,{}),{code:'NOT_PUBLISHED'});
  await assert.rejects(store.publish(a.id,'old-version'),{code:'VERSION_CHANGED'});
  const published=await store.publish(a.id,a.updatedAt);
  const slot=schedule(plan.dateText);
  assert.equal(canJoin(published,slot.start-1),true);
  assert.equal(canJoin(published,slot.start),false);
  const b=await store.createActivity({...plan,title:'江岸摄影沙龙',dateText:day+' 15:00-17:00'},offline);
  await assert.rejects(store.publish(b.id,b.updatedAt),{code:'VENUE_CONFLICT'});
  assert.equal((await store.getActivity(b.id)).publication.state,'draft');
});

test('自动提醒逐票去重、重启可读且跳过已签到者，不允许跨场核销和移用名单',async t=>{
  const {store,dir}=workspace(t);
  const a=await store.createActivity(plan,offline);
  await store.publish(a.id,a.updatedAt);
  const b=await store.createActivity({...plan,title:'江岸音乐会',location:'室内集合点'},offline);
  await store.publish(b.id,b.updatedAt);
  const signup=(id,name,contact)=>store.submitRegistration(id,{name,contact,consentCurrentActivityOnly:true});
  const {registration:r}=await signup(a.id,'来客甲','00000000001');
  const {registration:r2}=await signup(a.id,'来客乙','00000000002');
  const {registration:r3}=await signup(b.id,'来客甲','00000000001');
  assert.notEqual(r.contactHash,r3.contactHash);
  assert.doesNotMatch(JSON.stringify(r),/00000000001/);
  await assert.rejects(store.toggleCheckIn(b.id,{ticketCode:r.ticketCode}),{status:404});
  await assert.rejects(store.recordReminderBatch(b.id,{registrationIds:[r.id],message:'集合'}),{status:403});
  const {start}=schedule(plan.dateText);
  await Promise.all([1,2,3].map(()=>store.dispatchDue(a.id,start-23*3600000)));
  await store.toggleCheckIn(a.id,{ticketCode:r.ticketCode});
  const fresh=new ActivityStore(dir);
  await fresh.dispatchDue(a.id,start-60000);
  const signed=await fresh.getPublicTicketStatus(a.id,r.ticketCode);
  const expected=await fresh.getPublicTicketStatus(a.id,r2.ticketCode);
  assert.equal(signed.reminders.length,1);
  assert.equal(expected.reminders.length,2);
  assert.equal((await fresh.getScopedBucket(b.id)).reminders.length,0);
  assert.ok(!JSON.stringify(signed).includes('receipts'));
  await assert.rejects(fresh.updateActivity(a.id,{location:'新场地'}),{code:'ALREADY_REGISTERED'});
});


test('同号换写法不能重复占位，满员后再报的已报名者被告知用已有电子票',async t=>{
  const {store}=workspace(t);
  const a=await store.createActivity({...plan,capacity:5},offline);
  await store.publish(a.id,a.updatedAt);
  const go=(name,contact)=>store.submitRegistration(a.id,{name,contact,consentCurrentActivityOnly:true});
  await go('来客甲','13800000000');
  for(const c of ['138-0000-0000','+86 13800000000','0086 138 0000 0000','（１３８）００００－００００'])
    await assert.rejects(go('来客甲',c),{code:'DUPLICATE_REGISTRATION'});
  for(const i of [2,3,4,5])await go('来客'+i,'0000000000'+i);
  assert.equal((await store.getScopedBucket(a.id)).registrations.length,5);
  await assert.rejects(go('来客二','000 0000 0002'),{code:'DUPLICATE_REGISTRATION'});
  await assert.rejects(go('新来客','00000000009'),{code:'CAPACITY_FULL'});
});
