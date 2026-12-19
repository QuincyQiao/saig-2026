import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startServer} from '../server.mjs';

async function room(t){
  const dir=mkdtempSync(join(tmpdir(),'campus-treasury-')),dataFile=join(dir,'ledger.json');
  const start=()=>startServer({port:0,dataFile,persist:true});
  let app=await start();
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true})});
  const call=key=>async(path,body,extra={})=>{
    const r=await fetch(app.url+'/saig26/run/13/~test-W2/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-room-key':key.repeat(40),...extra},body:body?JSON.stringify(body):undefined});
    const data=await r.json();return {...data,http:r.status};
  };
  const desk=call('d'),req=call('r'),helper=call('h');
  assert.equal((await desk('link',{action:'open'})).role,'desk');
  const {tickets}=await desk('link',{action:'issue',seats:[{role:'requester',target:'S01'},{role:'runner',target:'S02'}]});
  assert.equal((await req('link',{action:'join',ticket:tickets.requester})).target,'S01');
  assert.equal((await helper('link',{action:'join',ticket:tickets.runner})).target,'S02');
  assert.equal((await call('z')('link',{action:'join',ticket:tickets.runner})).http,403);
  assert.equal(JSON.stringify(new SqlState(dataFile+'.relay').read()).includes(tickets.runner),false);
  const make={requesterId:'S01',title:'图书交接',amount:'8.01',idempotencyKey:'join-escrow'};
  assert.equal((await desk('orders',make)).http,403);
  assert.equal((await helper('orders',make,{'x-demo-role':'requester:S01'})).http,403);
  const {order}=await req('orders',make);
  const path='orders/'+order.id+'/';
  assert.equal((await helper(path+'accept',{runnerId:'S02',idempotencyKey:'take'})).ok,true);
  return {desk,req,helper,path,id:order.id,restart:async()=>{await app.close();app=await start()}};
}

test('扫码操作隔离、重启、凭证变更、重复确认与账本守恒',async t=>{
  const {desk,req,helper,path,restart}=await room(t);
  assert.equal((await helper('ledger')).http,403);
  assert.equal((await helper('state')).accounts.find(x=>x.id==='S01').available,undefined);
  const confirm={actorId:'S01',idempotencyKey:'receive-one'};
  assert.equal((await helper(path+'release',confirm)).http,403);
  assert.equal((await req(path+'release',confirm)).http,409);
  assert.equal((await helper(path+'deliver',{actorId:'S02',note:' '})).http,422);
  const delivered=await helper(path+'deliver',{actorId:'S02',note:'东门到达'});
  assert.equal(delivered.reconciliation,undefined);
  const old=delivered.order.caseVersion;
  await restart();
  assert.equal((await req('state')).orders[0].caseVersion,old);
  await helper(path+'deliver',{actorId:'S02',note:'南门交接'});
  assert.equal((await req(path+'release',confirm,{'x-confirm-case':old})).http,409);
  const version=(await req('state')).orders[0].caseVersion;
  const results=await Promise.all([1,2].map(()=>req(path+'release',confirm,{'x-confirm-case':version})));
  assert.deepEqual(results.map(r=>r.replayed).sort(),[false,true]);
  const state=await desk('state');
  assert.equal(state.reconciliation.ok,true);
  assert.equal(state.orders[0].settlement.releasedCents,801);
  assert.equal(state.ledger.length,22);
  await desk('link',{action:'end'});
  assert.equal((await helper('state')).http,403);
});

test('争议中建议不能代签，补证使旧决定失效，双方余额精确到分',async t=>{
 const {desk,helper,req,path,id}=await room(t);
 await req(path+'dispute',{actorId:'S01',reason:'部分完成'});
 assert.equal((await desk('ai/judge',{orderId:id,auto_execute:true})).http,403);
 const first=(await desk('state')).orders[0].caseVersion;
 const settle={decision:'SPLIT',runnerAmount:'4.00',arbitrator:'管理员',opinion:'双方确认交接一半',idempotencyKey:'split-reviewed'};
 const header={'x-confirm-case':first};
 assert.equal((await req(path+'resolve',settle,header)).http,403);
 assert.equal((await desk(path+'resolve',{...settle,arbitrator:''},header)).http,403);
 await helper(path+'evidence',{actorId:'S02',reason:'还有第二批未送'});
 assert.equal((await desk(path+'resolve',settle,header)).http,409);
 const latest=(await desk('state')).orders[0].caseVersion;
 const out=await desk(path+'resolve',settle,{'x-confirm-case':latest});
 assert.equal(out.order.settlement.refundedCents,401);
 assert.equal(out.order.settlement.releasedCents,400);
 assert.equal(out.reconciliation.ok,true);
});
