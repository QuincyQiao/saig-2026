import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openStore} from '../lib/store.mjs';
import {editor,saveEdition} from '../lib/editions.mjs';
import {once,policy} from '../lib/workflow.mjs';
import {dueReminders,register,seedEvent,lookup,validateSession} from '../lib/events.mjs';
import {audit,override} from '../lib/judge.mjs';
import {schedule} from '../lib/event-clock.mjs';

function workspace(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moyi-editorial-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const db=openStore(dir);
  db.reset();
  db.change('workspace_updated');
  return {db,dir};
}

test('同版次双语引文须经本人发布，过期草稿无法覆盖现版，重启后可读',t=>{
  const {db,dir}=workspace(t);
  const buildingId='bagong';
  const items=editor(db,buildingId).passages;
  const before=db.buildings.find(b=>b.id===buildingId).summary;
  const body={buildingId,keys:[items[1].key,items[0].key]};
  const first=saveEdition(db,body,false).draft;
  assert.deepEqual(db.buildings.find(b=>b.id===buildingId).summary,before);
  assert.throws(()=>saveEdition(db,{buildingId,draftId:first.id},true),{status:422});
  assert.throws(()=>saveEdition(db,{...body,keys:['unknown']},false));
  const revised=saveEdition(db,{...body,previousId:first.id,keys:[items[0].key]},false);
  assert.throws(()=>saveEdition(db,{buildingId,draftId:first.id,confirmed:true},true),{status:409});
  saveEdition(db,{buildingId,draftId:revised.draft.id,confirmed:true},true);
  const site=openStore(dir).buildings.find(b=>b.id===buildingId);
  assert.deepEqual(site.summary,{zh:items[0].zh,en:items[0].en});
  assert.equal(site.edition.version,1);
  assert.deepEqual(site.audio,{zh:[],en:[]});
});

test('人工审批只能加严，同一凭据并发、重试和重启不重复执行',async t=>{
  const {db,dir}=workspace(t);
  policy(db,{requireApproval:true});
  const req={headers:{'idempotency-key':'studio-approval-1'}};
  const body={buildingId:'bagong',product:'postcard'};
  let count=0;
  const opts={routine:true,run:async()=>({ref:++count,result:count}),restore:result=>({result})};
  const pending=await once(db,req,'prepare',body,opts);
  assert(pending.pending);
  assert.equal(count,0);
  policy(db,{requireApproval:false});
  const fresh=openStore(dir);
  assert.deepEqual(await once(fresh,req,'prepare',body,opts),pending);
  req.headers['x-approval-id']=pending.approvalId;
  const [a,b]=await Promise.all([1,2].map(()=>once(fresh,req,'prepare',body,opts)));
  assert.deepEqual(a,b);
  assert.deepEqual(await once(openStore(dir),req,'prepare',body,opts),{result:1});
  await assert.rejects(once(fresh,req,'prepare',{...body,product:'tote'},opts),{status:409});
  assert.equal(count,1);
});

test('武汉时间排期拒绝不存在的日期、错误星期和倒置时段，开场时停止报名',()=>{
  for(const dateText of ['2027-02-29 15:30','2027年1月9日（周一）14:30','2027/01/09 17:30-15:30','2027/01/09 24:30']){
    assert.equal(schedule(dateText),null);
  }
  const a={dateText:'2027年01月09日（周六）14:30 - 16:00'};
  const start=Date.UTC(2027,0,9,6,30);
  assert.deepEqual(schedule(a.dateText),{start,duration:90});
  validateSession(a,start-1);
  assert.throws(()=>validateSession(a,start),{status:409});
});

test('同一场次按票去重提醒，人工审批时暂停，已签到不再收到下一次提醒',t=>{
  const {db,dir}=workspace(t);
  const a=seedEvent(db,{title:'老街建筑走读',dateText:'2031-03-04 14:30-16:00',location:'北侧集合点',capacity:12});
  const start=schedule(a.dateText).start;
  const arrive=register(db,a,{name:'来客甲',consent:true});
  const later=register(db,a,{name:'来客乙',consent:true});
  const early=start-20*3600000;
  policy(db,{requireApproval:true});
  dueReminders(db,early);
  assert.equal(db.registrations(a.id).reminders.length,0);
  policy(db,{requireApproval:false});
  dueReminders(db,early);
  dueReminders(db,early+100);
  lookup(db,a,arrive.ticketCode,true);
  const fresh=openStore(dir);
  dueReminders(fresh,start-60000);
  dueReminders(fresh,start-20000);
  assert.equal(lookup(fresh,a,arrive.ticketCode).reminders.length,1);
  assert.equal(lookup(fresh,a,later.ticketCode).reminders.length,2);
  assert.throws(()=>seedEvent(fresh,{title:'红砖摄影会',dateText:'2031年3月4日 15:30',location:a.location}),{status:409});
});


test('人工意见保留原裁决，不能将拦截登记为放行',t=>{
  const {db,dir}=workspace(t);
  const {audit_id}=audit(db,{type:'judge',stage:'compliance',decision:'AUTO_BLOCK'});
  const count=db.data.audits.length;
  for (const decision of ['AUTO_ALLOW','MANUAL_ALLOW','REVIEW_ALLOW','放行']) {
    assert.throws(()=>override(db,audit_id,{decision}),{status:403});
  }
  assert.equal(db.data.audits.length,count);
  const review=override(db,audit_id,{decision:'MANUAL_REVIEW',reason:'等待许可材料'});
  assert.equal(review.original_decision,'AUTO_BLOCK');
  assert.equal(openStore(dir).data.audits.find(r=>r.audit_id===audit_id).decision,'AUTO_BLOCK');
});
