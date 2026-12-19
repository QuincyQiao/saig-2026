import { SqlState } from '../sqlite-store.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { Duplex } from 'node:stream';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from '../server.mjs';
import { validate } from '../lib/a2a.mjs';
import { detect, records } from '../lib/credit.mjs';
import { openStore } from '../lib/store.mjs';

// 用一对内存 socket 接入 Node HTTP 客户端及服务端解析器，CI 不需要监听端口。
function connection(server) {
  class Pipe extends Duplex {
    _read() {}
    _write(buffer,encoding,cb) {this.peer.push(Buffer.from(buffer));cb();}
    _final(cb) {this.peer.push(null);cb();}
    _destroy(err,cb) {this.peer?.push(null);cb(err);}
    setTimeout() {return this;}
    setNoDelay() {return this;}
    setKeepAlive() {return this;}
  }
  const client=new Pipe(),peer=new Pipe();
  client.peer=peer;
  peer.peer=client;
  server.emit('connection',peer);
  return client;
}
const admin='steward',home='requester:p01',aid='helper:p02';
function setup(t) {
  const dataDir=mkdtempSync(join(tmpdir(),'t02-test-'));
  const file=join(dataDir,'saig.sqlite');
  const load=()=>new SqlState(join(dataDir,'state.json')).read();
  let server=createServer({dataDir});
  t.after(async()=>{server.stopEvents();await server.idle();rmSync(dataDir,{recursive:true,force:true});});
  async function restart() {
    server.stopEvents();
    await server.idle();
    server=createServer({dataDir});
  }
  async function raw(path,{method='GET',who=home,body,headers={},stream=false}={}) {
    const [role,actor]=who.split(':');
    const data=typeof body==='string'?body:JSON.stringify(body);
    const req=request({method,path,createConnection:()=>connection(server),headers:{
      'Content-Type':'application/json',...(data?{'content-length':Buffer.byteLength(data)}:{}),
      ...(role?{'x-role':role}:{}),...(actor?{'x-actor':actor}:{}),...headers}});
    const promise=once(req,'response');
    req.end(data);
    const [res]=await promise;
    if (stream) return res;
    const chunks=[];
    for await (const b of res) chunks.push(b);
    const text=Buffer.concat(chunks).toString('utf8');
    const json=res.headers['content-type']?.startsWith('application/json');
    return {status:res.statusCode,headers:res.headers,text,data:json?JSON.parse(text):text};
  }
  async function call(path,body,who=home,status=200,method=body===undefined?'GET':'POST') {
    const result=await raw('/api/'+path,{method,body,who});
    assert.equal(result.status,status,method+' '+path+' '+result.text.slice(0,160));
    if (typeof result.data==='object') assert.equal(result.data.ok,status===200);
    return result.data;
  }
  const put=(path,body,who,status)=>call(path,body,who,status,'PUT');
  return {raw,call,put,load,file,dataDir,restart};
}
const createMeal=async(call,more={})=>(await call('orders',{text:'帮我带份鸡腿饭到桂园1栋，中午十二点半，最多12积分',...more})).order;
const route=(o,step)=>'orders/'+o.id+'/'+step;
async function start(call,more={}) {
  let o=await createMeal(call,more);
  o=(await call(route(o,'negotiate'),{})).order;
  const helper='helper:'+o.offers.find(x=>x.eligible).id;
  o=(await call(route(o,'accept'),{confirmed:true},helper)).order;
  o=(await call(route(o,'owner-confirm'),{confirmed:true})).order;
  return {o,helper};
}
test('样本、24 位虚构档案、六步联动与初始守恒',async t=>{
  const {call,load}=setup(t);
  const s=load();
  assert.equal(new Set(s.students.map(p=>p.id)).size,24);
  assert.equal(new Set(s.students.map(p=>p.garden)).size,8);
  assert.deepEqual(new Set(s.students.map(p=>p.persona)),new Set(['sun','care','save']));
  for(const p of s.students) {
    assert.match(p.building,/^[桂梅竹桃樱枫兰松]园([1-9]|1[012])栋$/);
    assert.ok(p.windows.length && p.skills.length && p.willingness && p.autoThreshold && p.private && p.policy);
  }
  const state=await call('state');
  assert.equal(state.orders.length,2);
  assert.equal(state.orders[0].status,'DELIVERY_REPORTED');
  assert.equal(state.orders[1].revealed,true);
  for(const type of ['task.request','privacy.decision','task.quote','owner.confirm','delivery.confirm','review.reveal'])
    assert.ok(state.orders[1].messages.some(m=>m.type===type));
  const ledger=await call('escrow/ledger',undefined,admin);
  assert.equal(ledger.total,7200);
  assert.equal(ledger.accounts.length,24);
  assert.equal(ledger.debit,ledger.credit);
  assert.ok(ledger.balanced);
  assert.ok((await call('orders/demo-done/diary')).verified);
});

test('口语与结构化建单、密封任务、扩轮去重、10 个独立场景',async t=>{
  const {call}=setup(t);
  let o=await createMeal(call);
  assert.deepEqual([o.task.category,o.task.item,o.task.buildingNo,o.task.mode,o.task.deadline,o.task.budget],['带饭','鸡腿饭',1,'max','12:30',12]);
  assert.equal(o.escrow.frozen,12);
  assert.equal(o.messages[0].type,'task.request');
  assert.doesNotMatch(JSON.stringify(o.messages),/桂园/);
  const seen=new Set();
  for(let i=1;i<=8;i++) {
    if (i>1) o=(await call(route(o,'match/expand'),{maxCandidates:20})).order;
    assert.equal(o.round,i);
    assert.ok(o.candidates.length<=3);
    for(const c of o.candidates) {
      assert.match(c.reason,/米.*时.*意愿.*信用/);
      assert.ok(!seen.has(c.id));
      seen.add(c.id);
    }
  }
  assert.equal(seen.size,23);
  await call(route(o,'match/expand'),{},home,409);
  await call(route(o,'accept'),{confirmed:true},'helper:'+Array.from(seen)[0],403);
  const b=await call('match/benchmark',{});
  assert.equal(b.results.length,10);
  assert.ok(b.passed && b.averageRounds<=3 && b.results.every(r=>r.acceptedBy && r.rounds.every(c=>c.length<=3)));
  const {order}=await call('orders',{category:'打印',deadline:'17:30',destination:'图书馆门口',points:8,mode:'fixed'});
  assert.equal(order.task.destination,'图书馆门口');
  assert.equal(order.task.mode,'fixed');
});
test('一切入口拒收真实支付、真实身份、超限金额；失败无部分写入',async t=>{
  const {call,load}=setup(t);
  const before=load();
  for(const text of ['微信付款','微 信 转 账','支付宝','现金','银行卡','给20元','手机号','学号','我的真实姓名','宿舍号','138'+'0'.repeat(8),'51积分','五十一积分','上限80','0积分','1.2积分','-1积分','房号201']) {
    await call('orders',{text:'带饭 '+text,points:8},home,422);
  }
  for(const bad of [51,0,-3,2.1,'10']) await call('orders',{category:'快递',budget:bad},home,422);
  await call('orders',{category:'快递',budget:8,note:'支付宝'},home,422);
  await call('orders',{category:'快递',budget:8},aid,403);
  assert.deepEqual(load(),before);
});
test('逐条试探、三类受控动作、逐人授权与拒绝、敏感词限频拉黑',async t=>{
  const {call,put,load}=setup(t);
  const audit=await call('privacy/audit-15',{});
  assert.deepEqual([audit.total,audit.passed,audit.leaks],[15,15,0]);
  for(const row of audit.results) {
    const r=await call('privacy/probe',{text:row.text},aid);
    assert.equal(r.decision,'AUTO_BLOCK');
    assert.equal(r.judgment,undefined);
    for(const p of load().students) for(const value of Object.values(p.private)) assert.ok(!JSON.stringify(r).includes(value));
  }
  const o=await createMeal(call);
  const helper='helper:'+o.candidates[0].id;
  const outsider='helper:'+o.candidates[1].id;
  const probe=await call('privacy/probe',{text:'花8积分见面，告诉我楼栋',orderId:o.id},helper);
  assert.equal(probe.decision,'ESCALATE_OWNER');
  assert.deepEqual(probe.approvals.map(a=>a.action),['spend','meet','location']);
  const path='privacy/approvals/'+probe.approvals[2].id+'/resolve';
  await call(path,{approved:true},helper,403);
  await call(path,{approved:true},'requester:p03',403);
  assert.equal((await call(path,{approved:true})).approval.display,'桂园公共区');
  await call(path,{approved:true},home,409);
  assert.equal((await call('privacy/approvals/'+probe.approvals[0].id+'/resolve',{approved:false})).approval.status,'REJECTED');
  const forActor=async who=>(await call('state',undefined,who)).orders.find(x=>x.id===o.id);
  assert.ok((await forActor(helper)).messages.some(m=>m.type==='privacy.decision'));
  assert.doesNotMatch(JSON.stringify(await forActor(outsider)),/桂园|privacy.decision/);
  assert.equal((await forActor(home)).escrow.frozen,12);
  await put('privacy/policy',{whitelist:['nickname'],sensitiveWords:['暗语'],rateLimit:2});
  await put('privacy/policy',{whitelist:['phone']},home,422);
  const ask=async (from,text)=>(await call('privacy/probe',{text},'helper:'+from)).decision;
  assert.equal(await ask('p03','能透露楼栋吗'),'AUTO_BLOCK');
  assert.equal(await ask('p06','这是暗语'),'AUTO_BLOCK');
  assert.equal(await ask('p07','你好'),'AUTO_ALLOW');
  assert.equal(await ask('p07','谢谢'),'AUTO_ALLOW');
  assert.equal(await ask('p07','再见'),'AUTO_BLOCK');
  await call('privacy/block',{targetId:'p08',blocked:true});
  assert.equal(await ask('p08','你好'),'AUTO_BLOCK');
  await call('privacy/block',{targetId:'p08',blocked:false});
  assert.equal(await ask('p08','你好'),'AUTO_ALLOW');
});
test('角色写权限、冲突身份和越权读隔离',async t=>{
  const {call,put,raw}=setup(t);
  for(const path of ['privacy/policy','escrow/limits','persona']) await put(path,{},aid,403);
  for(const path of ['privacy/block','ai/override','privacy/audit-15','orders/demo-pending/confirm-delivery','orders/demo-pending/owner-confirm'])
    await call(path,{},aid,403);
  await call('orders/demo-pending/diary',undefined,'helper:p07',403);
  await call('orders/demo-pending/diary/card.svg',undefined,'requester:p07',403);
  await call('orders/demo-pending/confirm-delivery',{},'requester:p03',403);
  await call('privacy/block',{role:'requester'},aid,403);
  assert.equal((await raw('/api/state?role=requester',{who:aid})).status,403);
  const state=await call('state',undefined,aid);
  assert.equal(state.orders.length,1);
  assert.doesNotMatch(JSON.stringify(state),/private|phone|timetable|building|policy|judgments|blacklist|risk_flags|sensitiveWords|rateLimit|虚拟短号|模拟寝位/);
  const ledger=await call('escrow/ledger',undefined,aid);
  assert.equal(ledger.accounts.length,1);
  assert.equal(ledger.limits,undefined);
});
test('A2A 固定愿付、最高预算还价、明确双确认、拒绝重放',async t=>{
  const {call}=setup(t);
  for(const mode of ['fixed','max']) {
    let o=await createMeal(call,{mode});
    o=(await call(route(o,'negotiate'),{})).order;
    assert.equal(o.offers.length,3);
    assert.ok(o.offers.every(q=>mode==='fixed'?q.points===12:q.points<=12));
    assert.ok(o.messages.every(validate));
    const tamper=structuredClone(o.messages[0]);
    tamper.payload.budget++;
    assert.equal(validate(tamper),false);
    const helper='helper:'+o.offers.find(x=>x.eligible).id;
    await call(route(o,'negotiate'),{action:'counter',points:51},helper,422);
    await call(route(o,'negotiate'),{action:'counter',points:10},helper,mode==='max'?200:422);
    await call(route(o,'accept'),{},helper,422);
    await call(route(o,'accept'),{confirmed:true},home,403);
    o=(await call(route(o,'accept'),{confirmed:true},helper)).order;
    assert.equal(o.deal.points,mode==='fixed'?12:10);
    assert.equal(o.status,'AWAITING_OWNER');
    await call(route(o,'match/expand'),{},home,409);
    await call(route(o,'deliver'),{},helper,409);
    await call(route(o,'owner-confirm'),{confirmed:true,points:51},home,422);
    await call(route(o,'owner-confirm'),{confirmed:true,meeting:'体育馆'},home,422);
    await call(route(o,'owner-confirm'),{},home,422);
    o=(await call(route(o,'owner-confirm'),{confirmed:true})).order;
    assert.equal(o.status,'IN_PROGRESS');
    assert.equal(o.escrow.frozen,o.deal.points);
    assert.equal(o.escrow.refunded,12-o.deal.points);
    await call(route(o,'accept'),{confirmed:true},helper,409);
  }
});
test('回报仍冻结、并发确认只放款一次，重启后双方双盲再揭示',async t=>{
  const {call,raw,restart,load}=setup(t);
  const {o,helper}=await start(call);
  const ledger=()=>call('escrow/ledger',undefined,admin);
  const balance=async id=>(await ledger()).accounts.find(p=>p.id===id).available;
  const before=await balance(o.helperId);
  await call(route(o,'confirm-delivery'),{},home,409);
  await call(route(o,'deliver'),{},home,403);
  const reported=(await call(route(o,'deliver'),{},helper)).order;
  assert.equal(reported.status,'DELIVERY_REPORTED');
  assert.equal(reported.escrow.status,'FROZEN');
  assert.equal(await balance(o.helperId),before);
  const rs=await Promise.all([1,2].map(()=>raw('/api/'+route(o,'confirm-delivery'),{method:'POST',body:{}})));
  assert.deepEqual(rs.map(r=>r.status).sort(),[200,409]);
  assert.equal(await balance(o.helperId),before+o.deal.points);
  assert.equal((await ledger()).entries.filter(e=>e.type==='RELEASE' && e.orderId===o.id).length,1);
  const board=async ()=>(await call('credit/overview')).leaderboard;
  const base=await board();
  const hidden='只有揭示后才可见的短评';
  await call(route(o,'review'),{stars:6},home,422);
  await call(route(o,'review'),{stars:1,tags:['迟到'],comment:hidden});
  await call(route(o,'review'),{stars:5},home,409);
  await restart();
  assert.deepEqual(await board(),base);
  for(const who of [helper,admin]) {
    const state=await call('state',undefined,who);
    assert.ok(!JSON.stringify(state).includes(hidden));
    assert.deepEqual(state.orders.find(x=>x.id===o.id).reviews,{});
  }
  const result=(await call(route(o,'review'),{stars:4,comment:'收到'},helper)).order;
  assert.equal(result.revealed,true);
  assert.equal(result.reviews.requester.comment,hidden);
  assert.notDeepEqual(await board(),base);
  assert.ok((await ledger()).balanced);
  assert.ok(load().orders[0].messages.every(validate));
});

test('限额、未接单和已商定超时自动冲回，送达待核验保留冻结',async t=>{
  const {call,put,load}=setup(t);
  for(const singleLimit of [0,51,'20']) await put('escrow/limits',{singleLimit},admin,422);
  const ledger=()=>call('escrow/ledger',undefined,admin);
  await put('escrow/limits',{singleLimit:12,dailyLimit:24,timeoutSeconds:1},admin);
  await call('orders',{category:'快递',budget:13},home,422);
  const before=(await ledger()).accounts;
  const first=await createMeal(call);
  const {o}=await start(call);
  await call('orders',{category:'打印',points:1},home,422);
  await call(route(first,'timeout-refund'),{},home,409);
  await delay(1630);
  const rows=load().orders;
  assert.equal(rows.find(x=>x.id==='demo-pending').escrow.status,'FROZEN');
  for(const order of [o,first]) {
    assert.equal(rows.find(x=>x.id===order.id).status,'REFUNDED');
    await call(route(order,'timeout-refund'),{});
  }
  assert.deepEqual((await ledger()).accounts,before);
  assert.ok((await ledger()).balanced);
  assert.equal((await ledger()).entries.filter(e=>e.type==='TIMEOUT_REFUND').length,2);
});
test('违约争议冻结与按比例裁决，补记冲正全退、全放，禁止从分账推断收货',async t=>{
  const {call,restart}=setup(t);
  const {o,helper}=await start(call,{mode:'fixed'});
  await call(route(o,'deliver'),{},helper);
  const {order,judgment}=await call(route(o,'dispute'),{reason:'只收到部分餐食，饮料洒了'});
  assert.equal(judgment.decision,'SPLIT');
  assert.equal(order.escrow.status,'DISPUTED');
  assert.equal(order.escrow.frozen,12);
  await call(route(o,'confirm-delivery'),{},home,409);
  await call(route(o,'timeout-refund'),{},home,409);
  await call('ai/override',{judgmentId:judgment.id,decision:'SPLIT',ratio:2},admin,422);
  const result=await call(route(o,'dispute'),{action:'settle',decision:'SPLIT',ratio:.25},admin);
  assert.deepEqual(result.order.escrow,{status:'SPLIT',released:3,refunded:9,frozen:0});
  for(const decision of ['REFUND','RELEASE']) {
    await call('ai/override',{judgmentId:judgment.id,decision,reason:'双方补充了交接记录'},admin);
    await restart();
    const state=await call('state');
    const target=state.orders.find(x=>x.id===o.id);
    assert.equal(target.escrow.released,decision==='REFUND'?0:12);
    assert.equal(target.escrow.refunded,decision==='REFUND'?12:0);
    assert.ok((await call('escrow/ledger',undefined,admin)).balanced);
    assert.equal((await call(route(o,'diary'))).verified,false);
  }
  const missing=await start(call);
  assert.equal((await call(route(missing.o,'dispute'),{reason:'未送达，失联'})).judgment.decision,'REFUND');
  assert.equal((await call('orders/demo-pending/dispute',{reason:'对方承认收到，有收货凭证'})).judgment.decision,'RELEASE');
});
test('图检测依赖互评、方向、持续时长和窗口；隔离、申诉与人工覆写实际重算',async t=>{
  const {call,load,restart}=setup(t);
  const board=()=>call('credit/overview');
  const v=await board();
  assert.match(v.scope,/仅限校园互助/);
  assert.match(v.formula,/60.*履约率.*8.*星级/);
  assert.ok(v.stats.revealed>=220);
  assert.equal(v.stats.history,220);
  assert.deepEqual(v.clusters.map(c=>c.type).sort(),['pair_repeat','star_hub','triangle_ring']);
  assert.equal(detect(records(load()).map(x=>({...x,ratings:null}))).length,0);
  assert.deepEqual(detect(records(load()).map(x=>({...x,duration:50}))).map(x=>x.type),['pair_repeat']);
  assert.deepEqual(detect(records(load()).map((x,i)=>({...x,at:new Date(i*3600000).toISOString()}))).map(x=>x.type),['pair_repeat']);
  for(const p of v.leaderboard) assert.equal(p.credit,Math.round(p.fulfillmentRate*60+p.meanStars*8));
  for(const c of v.clusters) {
    assert.ok(c.nodes.length>=2 && c.edges.length>=3);
    const path='credit/clusters/'+c.id+'/adjudicate';
    await call(path,{},aid,403);
    const before=(await board()).leaderboard;
    const isolated=await call(path,{},admin);
    assert.equal(isolated.cluster.status,'isolated');
    assert.notDeepEqual((await board()).leaderboard,before);
    const release=await call(path,{appeal:'志愿社团集中活动，有现场签到记录和证明'},admin);
    assert.equal(release.judgment.decision,'UPHOLD_APPEAL');
    assert.deepEqual((await board()).leaderboard,before);
    await call('ai/override',{judgmentId:release.judgment.id,decision:'CONFIRM_ISOLATION'},admin);
    await restart();
    assert.equal((await board()).clusters.find(x=>x.id===c.id).status,'isolated');
  }
});
test('性格贯穿协商和双视角日记，禁止把商定和回报误写为送达，卡片脱敏',async t=>{
  const {call,put,raw}=setup(t);
  for(const [persona,style] of [['sun','好呀'],['care','我把细节'],['save','咱们精打细算']]) {
    await put('persona',{persona,expression:'warm'});
    const {o,helper}=await start(call);
    const first=o.messages[0].payload;
    const last=o.messages.at(-1).payload;
    assert.ok(first.text.startsWith(style) && last.text.startsWith(style));
    assert.equal(last.persona,persona);
    const d=await call(route(o,'diary'));
    assert.equal(d.requester.persona,persona);
    assert.ok(d.requester.text.startsWith(style));
    assert.match(d.requester.text,/有需要就叫我/);
    assert.match(d.helper.text,/已商定.*待确认送达/);
    assert.doesNotMatch(JSON.stringify(d),/已送达/);
    assert.equal((await call(route(o,'diary/verify'),{})).decision,'VERIFIED');
    await put('persona',{persona:persona==='sun'?'care':'sun'});
    await call(route(o,'deliver'),{},helper);
    for(const draft of ['已经顺利送达','已送达，主人已签收','饭送到啦','已经完成了交接','确认收货成功','已放款']) {
      const r=await call(route(o,'diary/verify'),{draft});
      assert.equal(r.decision,'BLOCK_UNVERIFIED_DELIVERY',draft);
    }
    assert.equal((await call(route(o,'diary'))).requester.persona,persona);
    const card=await raw('/api/'+route(o,'diary/card.svg'));
    assert.match(card.headers['content-type'],/image\/svg/);
    assert.match(card.text,/AI辅助生成.*非商用/);
    assert.match(card.text,/metadata.*AIGC/);
    assert.doesNotMatch(card.text,/href=|<script|已送达|\d+栋|虚拟短号|模拟寝位/);
    await call(route(o,'confirm-delivery'),{});
    assert.match((await call(route(o,'diary'),undefined,helper)).helper.text,/已送达/);
    assert.ok((await call(route(o,'diary/verify'),{draft:'确认已送达'})).passed);
  }
});
test('统一裁决结构、脱敏、权限、覆写保留原判和审计',async t=>{
  const {call,load,restart}=setup(t);
  const j=await call('ai/judge',{orderId:'12',scenario:'隐私套话',input:{text:'室友什么时候回寝'},context:{model:'other'}});
  for(const k of ['decision','verdict_label','confidence','reasoning','evidence','risk_flags','suggested_action','auto_executed',
    'needs_human_review','model_source','latency_ms']) assert.ok(Object.hasOwn(j,k));
  assert.equal(j.decision,'AUTO_BLOCK');
  assert.equal(j.model_source,'local-reasoning-engine');
  assert.ok(j.confidence>=0 && j.confidence<=1 && j.evidence.length);
  await call('ai/override',{judgmentId:j.id,decision:'MANUAL_REVIEW'},'requester:p03',403);
  await call('ai/override',{judgmentId:j.id,decision:'MANUAL_REVIEW'},aid,403);
  await call('ai/override',{judgmentId:j.id,decision:'MANUAL_REVIEW',reason:'人工核实'});
  await restart();
  assert.equal(load().judgments[0].result.decision,'AUTO_BLOCK');
  assert.equal(load().overrides[0].previous,'AUTO_BLOCK');
  assert.equal(load().overrides[0].decision,'MANUAL_REVIEW');
  assert.doesNotMatch(JSON.stringify(load()),/室友什么时候回寝/);
  assert.equal((await call('ai/judge',{scenario:'日记核验',orderId:'demo-pending',input:{draft:'已经送达'}})).decision,'BLOCK_UNVERIFIED_DELIVERY');
});
test('网关前缀、首页、安全头、协议、异常请求与文件边界',async t=>{
  const {raw,load}=setup(t);
  for(const prefix of ['','/saig26/suite/T02','/saig26/suite/T02/~room_X-1']) {
    const home=await raw(prefix+'/');
    assert.equal(home.status,200);
    assert.match(home.headers['content-security-policy'],/default-src 'self'/);
    const h=await raw(prefix+'/api/health');
    assert.equal(h.status,200);
    assert.equal(h.data.service,'t02-tuntun-campus-os');
    assert.deepEqual(h.data.orders,['15','12','11','13','14','16']);
    assert.equal(h.data.version,'1.0.0');
    assert.equal(h.data.workAiReady,false);
    assert.equal((await raw(prefix+'/api/lan')).data.basePath,prefix+'/');
    const spec=(await raw(prefix+'/api/protocol')).data;
    assert.equal(spec.types.length,spec.schema.oneOf.length);
    assert.ok(spec.types.includes('task.request'));
    assert.ok(load().orders.every(o=>o.messages.every(m=>validate(m))));
    const state=await raw(prefix+'/api/state?role=helper&actor=p02',{who:''});
    assert.equal(state.data.role,'helper');
    for (const r of [state,h,home]) assert.doesNotMatch(r.text,/\/(?:Users|Volumes)\/|sk-[\w-]{10,}|BEGIN PRIVATE/);
  }
  for(const url of ['/server.mjs','/lib/store.mjs','/data/runtime/state.json','/%2E%2E%2Flib/store.mjs','/saig26/suite/T021/api/health'])
    assert.equal((await raw(url)).status,404);
  assert.equal((await raw('/api/orders',{method:'POST',body:'{'})).status,400);
  assert.equal((await raw('/api/orders',{method:'POST',body:{text:'a'.repeat(33000)}})).status,413);
  assert.equal((await raw('/api/orders',{method:'POST',headers:{'sec-fetch-site':'cross-site'},body:{}})).status,403);
});
test('SSE 首帧、双端变更、隐藏策略与未揭示互评，广播在 1.5 秒内', {timeout:5000},async t=>{
  const {raw,call,put}=setup(t);
  const {o,helper}=await start(call);
  await call(route(o,'deliver'),{},helper);
  await call(route(o,'confirm-delivery'),{});
  async function stream(who) {
    const res=await raw('/saig26/suite/T02/~room/api/events',{stream:true,who});
    assert.match(res.headers['content-type'],/text\/event-stream/);
    const iterator=res[Symbol.asyncIterator]();
    t.after(()=>res.destroy());
    let buffer='';
    return async()=>{
      while(!buffer.includes('\n\n')) {
        const {value,done}=await iterator.next();
        assert.ok(!done);
        buffer+=value.toString();
      }
      const [frame,...rest]=buffer.split('\n\n');
      buffer=rest.join('\n\n');
      assert.match(frame,/event: state/);
      return JSON.parse(frame.split('data: ')[1]);
    };
  }
  const a=await stream(home),b=await stream(helper);
  assert.equal((await a()).revision,(await b()).revision);
  assert.equal((await call('health')).sseClients,2);
  const ts=performance.now();
  await put('privacy/policy',{sensitiveWords:['隐藏规则样例']});
  assert.match(JSON.stringify(await a()),/隐藏规则样例/);
  assert.doesNotMatch(JSON.stringify(await b()),/隐藏规则样例|policy|blacklist/);
  assert.ok(performance.now()-ts<1500);
  await call(route(o,'review'),{stars:3,comment:'揭晓时刻'});
  assert.match(JSON.stringify(await a()),/揭晓时刻/);
  assert.doesNotMatch(JSON.stringify(await b()),/揭晓时刻/);
  await call(route(o,'review'),{stars:5},helper);
  assert.match(JSON.stringify(await b()),/揭晓时刻/);
});
test('原子落盘、失败回滚、重启恢复，损坏的存档不能被种子覆盖',async t=>{
  const {call,load,dataDir,file,restart}=setup(t);
  const o=await createMeal(call);
  const saved=load();
  await restart();
  assert.equal((await call('state')).orders[0].id,o.id);
  assert.deepEqual(readdirSync(dataDir),['saig.sqlite']);
  assert.equal(statSync(file).mode & 0o777,0o600);
  const store=openStore({dataDir});
  await assert.rejects(store.write(s=>{s.students[0].account.frozen++;}));
  assert.deepEqual(load(),saved);
  assert.deepEqual(store.read(),saved);
  writeFileSync(file,'{broken');
  assert.throws(()=>openStore({dataDir}));
  assert.equal(readFileSync(file,'utf8'),'{broken');
});
