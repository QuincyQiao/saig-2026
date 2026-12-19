import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once, EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duplexPair, Readable } from 'node:stream';
import { createServer } from '../server.mjs';
import { parseCsv } from '../lib/enterprise-kit.mjs';

const steward={'x-role':'steward'}, requester={'x-role':'requester','x-actor':'p01'};
const bearer=token=>({authorization:'Bearer '+token});
const meal={text:'中午十二点半带鸡腿饭到桂园1栋，固定12积分'};
const appeal={orderId:'demo-pending',reason:'未收到快递'};
const decision=resolution=>({resolution,note:'已核对双方交接记录'});

function setup(t) {
  const dataDir=mkdtempSync(join(tmpdir(),'t02-enterprise-'));
  let server=createServer({dataDir});
  async function stop() {server.stopEvents();await server.idle();}
  t.after(async()=>{await stop();rmSync(dataDir,{recursive:true,force:true});});
  async function restart() {await stop();server=createServer({dataDir});}
  // 经过真实的 HTTP 解析和路由，不监听网络端口。
  function connect() {
    const [client,peer]=duplexPair();
    client.setTimeout=peer.setTimeout=()=>{};
    server.emit('connection',peer);
    return client;
  }
  async function call(path,body,who=steward,status=200,method=body===undefined?'GET':'POST') {
    const req=request({path:path.startsWith('/')?path:'/api/'+path,method,createConnection:connect,
      headers:{'Content-Type':'application/json',...who}});
    const pending=once(req,'response');
    req.end(JSON.stringify(body));
    const [res]=await pending;
    const text=Buffer.concat(await res.toArray()).toString('utf8');
    assert.equal(res.statusCode,status,method+' '+path+' '+text.slice(0,120));
    assert.doesNotMatch(text,/\/(?:Users|Volumes)\//);
    if (res.headers['content-type'].startsWith('text/csv')) {
      assert.match(res.headers['content-disposition'],/attachment/);
      return text;
    }
    return JSON.parse(text);
  }
  const put=(path,b,who,status)=>call(path,b,who,status,'PUT');
  return {call,put,restart,dataDir};
}

test('前缀、清单、企业角色与部署配置，锁定后拒绝冒充及旧接口越权',async t=>{
  const {call,put,restart}=setup(t);
  const prefix='/saig26/suite/T02/~room_X-1';
  assert.equal((await call(prefix+'/manifest.json')).short_name,'豚豚校园');
  const cfg=await call(prefix+'/api/enterprise/config');
  assert.equal(cfg.appId,'T02');
  assert.equal(cfg.syntheticOnly,false);
  assert.deepEqual(cfg.roles,['steward','requester','helper']);
  assert.deepEqual(cfg.adminRoles,['steward']);
  const deploy=await call('enterprise/deploy-kit');
  assert.equal(deploy.port,8902);
  assert.match(deploy.files['docker-compose.yml'],/tuntun-t02:/);
  for (const name of ['Dockerfile','docker-compose.yml','.env.example','start-enterprise.sh']) {
    const content=readFileSync(new URL('../'+name,import.meta.url),'utf8');
    assert.match(content,/tuntun-t02/);
    assert.match(content,/8902/);
    assert.doesNotMatch(content,/8900/);
  }
  await put('enterprise/config',{config:{paymentQrDataUrl:'data:image/png;base64,YQ=='}},steward,422);
  await call('admin/disputes',undefined,requester,403);
  await call('enterprise/lock-mode',{enabled:true,adminPin:'4316'});
  await restart();
  for (const path of ['state','events','admin/disputes','admin/invite-codes','admin/rules','export/ledger.csv','enterprise/backup'])
    await call(path,undefined,steward,401);
  await put('escrow/limits',{singleLimit:20},requester,401);
  await call('admin/users/p01/freeze',{frozen:true,reason:'异常互评'},steward,401);
  const admin=bearer((await call('enterprise/login',{pin:'4316'})).token);
  await call('enterprise/staff',{id:'assistant',role:'helper',name:'虚拟助手',pin:'5934'},admin);
  const helper=bearer((await call('enterprise/login',{id:'assistant',pin:'5934'})).token);
  await call('admin/rules',undefined,{...helper,...steward},403);
  await call('export/ledger.csv',undefined,helper,403);
  const {dispute}=await call('admin/disputes',appeal,admin);
  await call('orders/demo-pending/dispute',{action:'settle'},requester,401);
  await call('ai/override',{judgmentId:dispute.id,decision:'REFUND'},requester,401);
  await call('admin/disputes/'+dispute.id+'/resolve',decision('refund'),helper,403);
  await call('admin/disputes/'+dispute.id+'/resolve',decision('refund'),admin);
  await call('enterprise/logout',{},admin);
  await call('admin/rules',undefined,admin,401);
});

test('冻结和解冻有记录，既有邀请、每日接单与单笔上限在服务端执行',async t=>{
  const {call,put,restart}=setup(t);
  for (const singleLimit of [0,51,1.5,'50',null]) await put('admin/rules',{singleLimit},steward,422);
  await put('admin/rules',{dailyAcceptLimit:1,singleLimit:12});
  await call('orders',{text:'带饭13积分'},requester,422);
  const freeze='admin/users/p01/freeze';
  await call(freeze,{frozen:true,reason:'存在异常互评'});
  await restart();
  await call('orders',meal,requester,403);
  const {user}=await call(freeze,{frozen:false,reason:'已核实'});
  assert.ok(Date.parse(user.at));
  assert.equal((await call('state')).freezeLog.length,2);
  assert.equal((await call('state',undefined,requester)).freezeLog,undefined);
  const order=async()=>(await call('orders',meal,requester)).order;
  const first=await order(),second=await order();
  const id=first.candidates.find(c=>c.eligible).id;
  const helper={'x-role':'helper','x-actor':id};
  const accept=(o,status)=>call('orders/'+o.id+'/accept',{confirmed:true},helper,status);
  await call('admin/users/'+id+'/freeze',{frozen:true,reason:'重复接单'});
  await accept(first,403);
  assert.ok(!(await order()).candidates.some(c=>c.id===id));
  await call('admin/users/'+id+'/freeze',{frozen:false});
  await accept(first,200);
  await accept(second,409);
  assert.ok(!(await order()).candidates.some(c=>c.id===id));
});

test('邀请码校验不消耗次数，并发核销不超量，机构和敏感字段受限',async t=>{
  const {call,restart}=setup(t);
  const path='admin/invite-codes';
  await call(path,{orgName:'现金收款',maxUses:1},steward,422);
  await call(path,{orgName:'东园校区',maxUses:0},steward,422);
  const {inviteCode:{code}}=await call(path,{orgName:'东园校区',maxUses:1});
  assert.equal((await call(path+'?code='+code)).valid,true);
  await call(path,{code,orgName:'西园校区'},steward,403);
  const results=await Promise.all([call(path,{code}),call(path,{code},steward,409)]);
  assert.ok(results[0].valid);
  await restart();
  assert.equal((await call(path+'?code='+code)).valid,false);
  assert.equal((await call(path)).codes[0].uses,1);
});

for (const resolution of ['release','refund','warn']) test('仲裁 '+resolution+'，并发防重、账本和 Webhook 一致',async t=>{
  const {call,restart}=setup(t);
  const sent=[];
  t.mock.method(https,'request',(_url,options,reply)=>{
    const req=new EventEmitter();
    req.end=body=>{
      sent.push(JSON.parse(body));
      reply(Object.assign(Readable.from(['{}']),{statusCode:200}));
    };
    return req;
  });
  await call('enterprise/webhooks',{url:'https://hooks.example.org/t02',events:['dispute.resolved']});
  const ledger=()=>call('escrow/ledger');
  const before=await ledger();
  await call('admin/disputes',{...appeal,reason:'请现金退款'},steward,422);
  const {dispute,escrow}=await call('admin/disputes',appeal);
  assert.equal(escrow.status,'DISPUTED');
  assert.ok(escrow.frozen>0);
  await call('admin/disputes',appeal,steward,409);
  await call('orders/demo-pending/confirm-delivery',{},requester,409);
  const path='admin/disputes/'+dispute.id+'/resolve';
  await call(path,decision('cash'),steward,422);
  const [result]=await Promise.all([call(path,decision(resolution)),call(path,decision(resolution),steward,409)]);
  assert.equal(result.notifications[0].ok,true);
  assert.equal(sent.length,1);
  assert.equal(sent[0].event,'dispute.resolved');
  assert.equal(sent[0].payload.resolution,resolution);
  assert.ok(!JSON.stringify(sent).includes(appeal.reason));
  await restart();
  assert.equal((await call('enterprise/webhooks/logs')).logs.length,1);
  assert.equal((await call('admin/disputes')).disputes[0].status,'resolved');
  await call('ai/override',{judgmentId:dispute.id,decision:'REFUND'},steward,409);
  const after=await ledger();
  assert.ok(after.balanced);
  assert.equal(after.total,before.total);
  if (resolution==='warn') {
    assert.deepEqual(after.entries,before.entries);
    await call('orders/demo-pending/confirm-delivery',{},requester);
  } else {
    assert.equal(result.escrow.frozen,0);
    assert.equal(after.entries.length,before.entries.length+1);
    const last=after.entries.at(-1);
    assert.equal(last.debit.amount,escrow.frozen);
    assert.equal(last.type,resolution==='refund'?'RETURN':'AWARD');
    assert.equal(last.debit.id===last.credit.id,resolution==='refund');
  }
  const csv=await call('export/ledger.csv');
  assert.equal(csv.charCodeAt(0),0xfeff);
  const {rows}=parseCsv(csv);
  const {entries}=await ledger();
  assert.equal(rows.length,entries.length);
  for (const [i,r] of rows.entries()) {
    assert.equal(r.互助单号,entries[i].orderId);
    assert.equal(+r.借方积分,entries[i].debit.amount);
    assert.equal(+r.贷方积分,entries[i].credit.amount);
    assert.ok(+r.借方积分<=50 && r.借方积分===r.贷方积分);
  }
});

test('参与人原有申诉进入仲裁台，警告后重新申诉不能重用旧裁决',async t=>{
  const {call}=setup(t);
  const open=()=>call('orders/demo-pending/dispute',{reason:'延误'},requester);
  const {judgment}=await open();
  const {disputes}=await call('admin/disputes');
  assert.equal(disputes[0].id,judgment.id);
  await call('admin/disputes/'+judgment.id+'/resolve',decision('warn'));
  await open();
  await call('ai/override',{judgmentId:judgment.id,decision:'RELEASE'},steward,409);
  assert.equal((await call('admin/disputes')).disputes[0].status,'open');
});

test('切换营业按迎新积分初始化，旧账不变，恢复校验失败不覆盖线上数据',async t=>{
  const {call,put,restart,dataDir}=setup(t);
  const limits={dailyAcceptLimit:8,welcomePoints:40,singleLimit:30};
  await put('admin/rules',limits);
  const {inviteCode}=await call('admin/invite-codes',{orgName:'东园校区',maxUses:2});
  await call('admin/users/p03/freeze',{frozen:true,reason:'异常互评'});
  await call('admin/disputes',appeal);
  const backup=await call('enterprise/backup');
  assert.ok(backup.sha256);
  assert.equal((await call('escrow/ledger')).total,7200);
  const live=await call('enterprise/go-live',{confirm:true});
  const pre=JSON.parse(readFileSync(join(dataDir,'backups',live.backup),'utf8'));
  assert.deepEqual(pre.data,backup.data);
  assert.deepEqual((await call('admin/rules')).rules,limits);
  assert.equal((await call('admin/invite-codes')).codes[0].code,inviteCode.code);
  const empty=await call('escrow/ledger');
  assert.ok(empty.balanced && empty.accounts.every(a=>a.available===40));
  assert.equal(empty.entries.length,0);
  assert.equal((await call('state')).stats.totalOrders,0);
  await call('orders',meal,requester);
  const damaged=structuredClone(backup);
  damaged.data.limits.singleLimit=51;
  await call('enterprise/restore',damaged,steward,422);
  delete damaged.sha256;
  await call('enterprise/restore',damaged,steward,422);
  damaged.data.limits.singleLimit=50;
  damaged.data.ledger[0].credit.amount=51;
  await call('enterprise/restore',damaged,steward,422);
  assert.equal((await call('state')).stats.totalOrders,1);
  await call('enterprise/restore',{backup});
  await restart();
  assert.equal((await call('admin/disputes')).disputes[0].reason,appeal.reason);
  assert.ok((await call('state')).students[2].frozen);
  const ledger=await call('escrow/ledger');
  assert.ok(ledger.balanced);
  assert.deepEqual(ledger.entries,backup.data.ledger);
  await call('enterprise/go-live',{confirm:true,keepCatalog:false});
  assert.equal((await call('admin/invite-codes')).codes.length,0);
});
