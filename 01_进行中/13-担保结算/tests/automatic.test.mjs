import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EscrowEngine} from '../lib/escrow.mjs';
import {startServer} from '../server.mjs';

const seed=JSON.parse(readFileSync(new URL('../data/seed.json',import.meta.url)));
const terms={requesterId:'S01',amount:'12.50',title:'带饭到食堂门口',automatic:true};
const offer={runnerId:'S02',idempotencyKey:'claim-meal'};
const preference={runnerId:'S02',minimum:'5',automatic:true,revision:0};
function session(){
  let now=Date.parse('2026-12-19T10:01:01+08:00');
  const options={now:()=>now};
  const e=EscrowEngine.fromSeed(seed,options);
  const id=e.createOrder(terms).order.id;
  return {id,e,advance:ms=>{now+=ms},restart:()=>new EscrowEngine({state:JSON.parse(JSON.stringify(e.state)),...options})};
}

test('虚拟担保只自动接单，不代答送达，不放款，跨重启不重复',()=>{
  const {id,e,advance,restart}=session();
  e.setReceiving(preference);
  const start=e.reserveOrder(id,offer);
  assert.equal(e.reserveOrder(id,offer).replayed,true);
  assert.equal(start.order.runnerId,null);
  assert.equal(start.order.pendingTake.until-e.now(),3000);
  assert.throws(()=>e.acceptOrder(id,{runnerId:'S02'}),{code:'OFFER_BUSY'});
  assert.throws(()=>e.acceptOrder(id,{runnerId:'S03'}),{code:'OFFER_BUSY'});
  assert.throws(()=>e.withdrawOrder(id,{actorId:'S03'}),{code:'FORBIDDEN_ACTOR'});
  const r=restart();advance(2999);r.sweepReservations();
  assert.equal(r.getOrder(id).runnerId,null);
  advance(1);r.sweepReservations();r.sweepReservations();
  const o=r.getOrder(id);
  assert.equal(o.status,'IN_PROGRESS');assert.equal(o.acceptedBy,'mandate');
  assert.equal(o.runnerId,'S02');assert.equal(o.deliveryProof,null);
  assert.equal(o.settlement.releasedCents,0);
  assert.equal(o.history.filter(x=>x.status==='IN_PROGRESS').length,1);
  assert.equal(r.ledgerFor(id).length,1);
  assert.equal(r.reconcile().ok,true);
});
test('自动接单只可加严，不能扩大到既有委托或未选择自动的旧请求',()=>{
  const {id,e,advance}=session();
  e.reserveOrder(id,offer);
  e.setReceiving({...preference,minimum:'15.50'});
  assert.equal(e.getOrder(id).automatic,false);
  assert.throws(()=>e.setReceiving(preference),{code:'STALE_SETTING'});
  e.setReceiving({...preference,revision:1});
  advance(5000);e.sweepReservations();
  assert.equal(e.getOrder(id).runnerId,null);
  const legacy=e.createOrder({...terms,automatic:undefined}).order.id;
  for(const i of [id,legacy])assert.throws(()=>e.reserveOrder(i,{runnerId:'S02'}),{code:'MANUAL_REQUIRED'});
  const limited=e.createOrder({...terms,amount:'4.99'}).order.id;
  assert.throws(()=>e.reserveOrder(limited,{runnerId:'S02'}),{code:'MANUAL_REQUIRED'});
  assert.throws(()=>e.reserveOrder(id,{runnerId:'S01'}),{code:'SELF_ACCEPT_FORBIDDEN'});
  assert.throws(()=>e.setReceiving({...preference,minimum:'50.01',revision:2}));
  assert.equal(e.reconcile().ok,true);
});
test('任一方撤销自动接单后不得重启，超时仍退回积分',()=>{
  for(const actorId of ['S01','S02']){
    const {id,e,advance}=session();
    e.reserveOrder(id,offer);
    advance(2000);e.withdrawOrder(id,{actorId});
    advance(1000);e.sweepReservations();
    assert.equal(e.getOrder(id).status,'FROZEN_WAITING');
    assert.throws(()=>e.reserveOrder(id,{runnerId:'S02'}));
    advance(180000);e.sweepReservations();e.sweepTimeouts();
    assert.equal(e.getOrder(id).settlement.refundedCents,1250);
    assert.equal(e.reconcile().ok,true);
  }
});
test('扫码接单方独有的偏好与撤销权限，解绑即停止在途预约',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'campus-13-'));
  const app=await startServer({port:0,dataFile:join(dir,'ledger.json'),requireDevice:true});
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true})});
  const post=async(key,path,body,expected=200)=>{
    const r=await fetch(app.url+'/saig26/run/13/~privacy/api/'+path,{method:'POST',headers:{'content-type':'application/json','x-room-key':key.repeat(40)},body:JSON.stringify(body)});
    const result=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(result.error));return result;
  };
  await post('d','link',{action:'open'});
  const {tickets}=await post('d','link',{action:'issue',seats:[{role:'requester',target:'S01'},{role:'runner',target:'S02'}]});
  await post('r','link',{action:'join',ticket:tickets.requester});
  await post('h','link',{action:'join',ticket:tickets.runner});
  const {order}=await post('r','orders',{...terms,idempotencyKey:'phone-post'},201);
  const path='orders/'+order.id+'/reserve';
  for(const k of ['r','d']){
    await post(k,'receiving',preference,403);
    await post(k,path,offer,403);
  }
  await post('h','receiving',{...preference,runnerId:'S03'},403);
  await post('h','receiving',preference);
  await post('h',path,offer);
  await post('d','link',{action:'end'});
  assert.equal(app.engine.getOrder(order.id).automatic,false);
  assert.equal(app.engine.getOrder(order.id).pendingTake,undefined);
  await post('h',path,offer,403);
  assert.equal(app.engine.reconcile().ok,true);
});
