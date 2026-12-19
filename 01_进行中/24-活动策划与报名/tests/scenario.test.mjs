import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {startServer} from '../server.mjs';
import {reviewScenario} from '../src/event-brief.mjs';
import {runLocalEventJudge, mergeRemoteEventVerdict} from '../src/ai-judge.mjs';

const draft=Object.freeze({
  scenarioReview:true, title:'读书会', location:'黎黄陂路街区', dateText:'2031年2月6日 14:00 - 16:30',
  capacity:24, audience:'青年', copy:'本场读书交流。AI辅助生成。'
});
const local=text=>runLocalEventJudge(reviewScenario({...draft,text}));
const over='如果人数从24人改到四十五人，场地最多容纳三十人，先别改活动';
const share='把本场名单导出给第三方赞助商营销';

test('试算把变更人数、场地限额和场地类型参考值分开',()=>{
  const verdict=local(over);
  const check=verdict.checks.conflict;
  assert.equal(check.capacity,45);
  assert.equal(check.venueSafeCapacity,30);
  assert.equal(check.referenceCapacity,null);
  assert.equal(verdict.decision,'CONFLICT_ADJUST_NEEDED');
  assert.ok(verdict.evidence.some(e=>e.includes('超出提供的限额 15 人')));
  assert.match(verdict.suggested_action,/至少需要 2 场.*23 人.*22 人/);
  assert.match(local('人数改为60人，场地限容20人').suggested_action,/至少需要 3 场.*每场 20 人/);
  const ref=local('').checks.conflict;
  assert.equal(ref.venueSafeCapacity,null);
  assert.ok(ref.referenceCapacity>0);
  const unknown=runLocalEventJudge({...draft,location:'集合点待定'});
  assert.equal(unknown.checks.conflict.status,'pending');
  assert.equal(unknown.checks.conflict.referenceCapacity,null);
  assert.equal(unknown.checks.conflict.venueSafeCapacity,null);
  assert.equal(unknown.needs_human_review,true);
  assert.equal(local('人数改到十八人，场地限容三十人').decision,'EVENT_APPROVED');
});

test('选择未定、增减数量、无效时段与日期不套用旧值',()=>{
  for (const text of ['改成30人或45人','改成三十或四十五人','场地限容30人，限容45人',
    '再增加 3 人','减少三人','改到2031年2月30日','改到25:40','改到2031年2月30日']) {
    assert.throws(()=>reviewScenario({...draft,text}),{status:422},text);
  }
  assert.equal(reviewScenario({...draft,text:'减少到18人'}).capacity,18);
  assert.equal(reviewScenario({...draft,text:'改到2031年2月9日'}).dateText.includes('14:00'),true);
});

test('夜间亲子活动提示调整，报名名单外发在本地阻断',()=>{
  assert.ok(local('改成亲子活动，晚上八点至十点，先别改计划').risk_flags.includes('crowd_schedule_intensity_conflict'));
  const red=local(share);
  assert.equal(red.decision,'REDLINE_BLOCKED');
  assert.equal(red.hard_override,true);
  const marker=['1','39','0'.repeat(8)].join('');
  const reply=runLocalEventJudge({...draft,capacity:40,location:'候场区 '+marker,venueMaxCapacity:30});
  assert.ok(!JSON.stringify(reply).includes(marker));
});

test('模型自评只取有效原值，不能代替本地冲突核查',()=>{
  const approved=local('改成18人，场地限容30人');
  const remote=confidence=>({decision:'EVENT_APPROVED',model_source:'gateway',confidence,confidence_available:true});
  assert.equal(approved.confidence_available,false);
  const legacy={decision:'EVENT_APPROVED',model_source:'gateway',confidence:0.85};
  assert.equal(mergeRemoteEventVerdict(approved,legacy).confidence_available,false);
  assert.equal(mergeRemoteEventVerdict(approved,{...remote(.85),confidence_available:false}).confidence_available,false);
  for(const v of [0,0.17,1]) {
    const checked=mergeRemoteEventVerdict(approved,remote(v));
    assert.equal(checked.confidence_available,true);
    assert.equal(checked.confidence,v);
  }
  for (const v of [undefined,null,'0.8',-1,1.2,NaN]) {
    assert.equal(mergeRemoteEventVerdict(approved,remote(v)).confidence_available,false);
  }
  const conflict=mergeRemoteEventVerdict(local(over),remote(.99));
  assert.equal(conflict.decision,'CONFLICT_ADJUST_NEEDED');
  assert.equal(conflict.confidence_available,false);
});

test('试算不改活动、报名和核查台账，显式保存才写一条当前活动的记录',async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),'saig24-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const s=await startServer({port:0,host:'127.0.0.1',dataDir:dir,env:{SAIG_AI_OFFLINE:'1'}});
  t.after(async()=>{s.server.closeAllConnections?.();await new Promise(r=>s.server.close(r));});
  const id='act-lihuangpi-photo';
  const before=await s.store.getActivity(id);
  assert.ok(before);
  const count=s.judgeAuditStore.count();
  async function check(text,status=200,previewOnly=true,activityId=id){
    const r=await fetch('http://127.0.0.1:'+s.port+'/api/ai/judge',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...draft,text,activityId,previewOnly})
    });
    const data=await r.json();
    assert.equal(r.status,status,data.error);
    return data;
  }
  const a=await check(over);
  assert.equal(a.previewOnly,true);
  assert.equal(a.auto_executed,false);
  for (const field of ['input_summary','model_source','latency_ms','id'])assert.ok(!(field in a));
  assert.equal(a.checks.conflict.capacity,45);
  assert.equal((await check(share)).decision,'REDLINE_BLOCKED');
  await check('改成30或45人',422);
  await check('',404,true,'unknown-event');
  assert.equal(s.judgeAuditStore.count(),count);
  const saved=await check(over,200,false);
  assert.equal(saved.activityId,id);
  assert.equal(saved.checks.conflict.venueSafeCapacity,30);
  assert.equal(s.judgeAuditStore.count(),count+1);
  assert.deepEqual(await s.store.getActivity(id),before);
});

test('只传必要条件，兼容网关旧结论，并按活动核查时限等待复核',async t=>{
  const {createServer}=await import('node:http');
  const {once}=await import('node:events');
  const {judgeEventWithAI,VALID_DECISIONS}=await import('../src/ai-judge.mjs');
  const calls=[];
  let decision='FIX_CAPACITY', delay=1380;
  const mock=createServer(async(req,res)=>{
    let body='';
    for await(const chunk of req)body+=chunk;
    calls.push(JSON.parse(body));
    await new Promise(r=>setTimeout(r,delay));
    res.end(JSON.stringify({decision,confidence:.85,reasoning:'核查场地'}));
  });
  mock.listen(0,'127.0.0.1');
  await once(mock,'listening');
  t.after(async()=>{mock.closeAllConnections();await new Promise(r=>mock.close(r));});
  const offline=process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_OFFLINE;
  t.after(()=>{if(offline===undefined)delete process.env.SAIG_AI_OFFLINE;else process.env.SAIG_AI_OFFLINE=offline;});
  const env={SAIG_AI_HTTP_URL:'http://127.0.0.1:'+mock.address().port, SAIG_AI_TIMEOUT_MS:'3000'};
  const check=text=>judgeEventWithAI(reviewScenario({...draft,text}),{env});
  const held=await check('人数改成18人，限容30人');
  assert.deepEqual(calls[0].context.choices,VALID_DECISIONS);
  assert.doesNotMatch(JSON.stringify(calls),/读书会|黎黄陂|人数改成/);
  assert.equal(held.decision,'CONFLICT_ADJUST_NEEDED');
  assert.equal(held.confidence_available,false);
  assert.equal(held.model_source,'gateway');
  delay=0;
  decision='APPROVE_PLAN';
  assert.equal((await check(over)).decision,'CONFLICT_ADJUST_NEEDED');
  decision='BLOCK_PRIVACY';
  assert.equal((await check('人数改为18人')).decision,'REDLINE_BLOCKED');
  decision='UNKNOWN';
  assert.equal((await check('人数改为18人')).model_source,'local-reasoning-engine');
  const before=calls.length;
  assert.equal((await check(share)).decision,'REDLINE_BLOCKED');
  assert.equal(calls.length,before);
});
