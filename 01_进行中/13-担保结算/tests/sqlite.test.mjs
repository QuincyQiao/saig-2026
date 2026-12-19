import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.mjs';
import { batch } from '../sqlite-store.mjs';
import { LedgerDB } from '../lib/ledger-db.mjs';

function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'escrow-db-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dataFile=path.join(dir,'ledger.json');
  const open=()=>{const app=createApp({dataFile}); t.after(app.closeSse); return app.engine};
  return {dataFile, open, db:new LedgerDB(dataFile)};
}
const buy={requesterId:'S01',amount:'3.25',idempotencyKey:'test-350'};

test('只迁移一次，经旧账本重开、重放和对账，原文件不改写',t=>{
  const {open,db,dataFile}=fixture(t);
  const app=createApp({persist:false,dataFile});
  t.after(app.closeSse);
  app.engine.createOrder(buy);
  const raw=JSON.stringify(app.engine.state);
  fs.writeFileSync(dataFile,raw);
  const engine=open();
  assert.equal(fs.readFileSync(dataFile,'utf8'),raw);
  assert.equal(engine.createOrder(buy).replayed,true);
  engine.acceptOrder(engine.state.orders[0].id,{runnerId:'S02'});
  assert.equal(open().state.orders[0].status,'IN_PROGRESS');
  assert.equal(db.read().ledger.length,21);
  assert.equal(open().reconcile().ok,true);
});

test('两个引擎抢同一笔冻结和放款，过期写入不能覆盖已提交结果', t=>{
  const {open,db}=fixture(t);
  const first=open(), second=open();
  const id=first.createOrder(buy).order.id;
  assert.throws(()=>second.createOrder(buy),{code:'STORE_CONFLICT'});
  first.acceptOrder(id,{runnerId:'S02'});
  const competitor=open();
  first.releaseOrder(id,{actorId:'S01',idempotencyKey:'finish-once'});
  assert.throws(()=>competitor.disputeOrder(id,{actorId:'S01',reason:'待核对'}),{code:'STORE_CONFLICT'});
  const final=open();
  assert.equal(final.reconcile().ok,true);
  assert.equal(final.state.escrow.balance,0);
  assert.equal(final.releaseOrder(id,{actorId:'S01',idempotencyKey:'finish-once'}).replayed,true);
  const [entries]=batch(db.path,[{sql:'SELECT action,cents FROM journal WHERE order_id=? ORDER BY seq',args:[id],read:true}]);
  assert.deepEqual(entries.map(x=>[x.action,x.cents]),[['FREEZE',325],['RELEASE',325]]);
});

test('写最后一条审计时失败，明细、账户余额和幂等键一起回滚',t=>{
  const {open,db}=fixture(t);
  const engine=open();
  const before=db.read();
  batch(db.path,[{sql:"CREATE TRIGGER stop_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'test'); END"}],{write:true});
  assert.throws(()=>engine.createOrder(buy));
  assert.deepEqual(db.read(),before);
  batch(db.path,[{sql:'DROP TRIGGER stop_audit'}],{write:true});
  assert.equal(open().createOrder(buy).replayed,false);
  assert.equal(open().reconcile().ok,true);
});
