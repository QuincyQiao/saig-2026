import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAppServer} from '../server.mjs';
import {workOrders} from '../src/work-order.mjs';
import {testClient} from './http-helper.mjs';

function workspace(t) {
  const dir=mkdtempSync(join(tmpdir(),'studio-grant-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('公开选样仅限本人确认的作品，顾客不可借用工作台操作',async t=>{
  const dataDir=workspace(t);
  const server=createAppServer({dataDir,env:{SAIG_AI_OFFLINE:'1'}});
  const fetch=await testClient(server);
  try {
    const prefix='/saig26/run/22/~atelier/api/';
    const call=(route,data,role='curator')=>fetch(prefix+route,{
      headers:{'X-Saig-Role':role,'Content-Type':'application/json'},
      ...(data?{method:'POST',body:JSON.stringify(data)}:{})
    });
    const {projects:[{id}]}=await (await call('projects')).json();
    const path='projects/'+id+'/proof-access';
    const proof='public/proof/'+id;
    assert.equal((await call(proof,null,'proof')).status,404);
    assert.equal((await call(path,{projectId:id,confirmed:false})).status,422);
    assert.equal((await call(path,{projectId:id,confirmed:true},'proof')).status,403);
    assert.equal((await call(path,{projectId:'different',confirmed:true})).status,422);
    assert.equal((await call(path,{projectId:id,confirmed:true})).status,200);
    assert.equal((await call(proof,null,'proof')).status,200);
    assert.equal((await call('projects',null,'proof')).status,403);
  } finally {
    if(server.listening)await new Promise(resolve=>server.close(resolve));
  }
});

test('切换审批策略不会放行待审操作，同一作品重复打样只入账一次',async t=>{
  const dir=workspace(t),orders=workOrders(dir);
  const req={headers:{'idempotency-key':'proof-palette-1'}};
  const body={paletteId:'vintage_red_brick',presetId:'bagong_house'};
  let count=0;
  const op={run:async()=>({ref:++count,data:{id:count}}),restore:id=>({id})};
  const policy=requireApproval=>orders.policy({method:'POST'},async()=>({requireApproval}));
  await policy(true);
  const held=await orders.once(req,'proof',body,op);
  assert.equal(held.pending,true);
  await policy(false);
  const resumed=workOrders(dir);
  assert.deepEqual(await resumed.once(req,'proof',body,op),held);
  req.headers['x-approval-id']=held.approvalId;
  const results=await Promise.all([1,2].map(()=>resumed.once(req,'proof',body,op)));
  assert.deepEqual(results,[{id:1},{id:1}]);
  assert.deepEqual(await workOrders(dir).once(req,'proof',body,op),{id:1});
  await assert.rejects(resumed.once(req,'proof',{...body,paletteId:'another'},op),{status:409});
  assert.equal(count,1);
});

