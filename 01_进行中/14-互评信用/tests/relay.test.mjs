import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createAppServer} from '../server.mjs';

async function room(t,id=260){
  const dataDir=mkdtempSync(join(tmpdir(),'qingdu-'));
  let server;
  async function start(){
    server=createAppServer({dataDir});server.listen(0,'127.0.0.1');await once(server,'listening');
  }
  async function close(){server.closeAllConnections();await new Promise(r=>server.close(r))}
  await start();
  t.after(async()=>{await close();rmSync(dataDir,{recursive:true,force:true})});
  const call=key=>async(path,body,headers={})=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/saig26/run/14/~secure/api/'+path,{
      method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Room-Key':key.repeat(44),...headers},body:body?JSON.stringify(body):undefined
    });
    return {...await res.json(),http:res.status};
  };
  const desk=call('d'),a=call('a'),b=call('b'),gov=call('g'),other=call('o');
  await desk('link',{action:'open'});
  const {tickets}=await desk('link',{action:'issue',seats:[{role:'a',target:id},{role:'b',target:id},{role:'gov'}]});
  for(const [seat,ticket] of [[a,tickets.a],[b,tickets.b],[gov,tickets.gov]])assert.equal((await seat('link',{action:'join',ticket})).http,200);
  assert.equal((await other('link',{action:'join',ticket:tickets.a})).http,403);
  return {a,b,desk,gov,other,restart:async()=>{await close();await start()}};
}
test('互评两端只看本单，未揭晓星级不进共享快照，刷新与重启不泄露',async t=>{
  const {a,b,desk,gov,other,restart}=await room(t);
  const vote={entry:[260,0,2]};
  for(const w of [b,other,desk,gov])assert.equal((await w('entries',vote)).http,403);
  assert.equal((await a('entries',{entry:[254,15,2]})).http,403);
  assert.equal((await b('state?actorId=0')).http,403);
  assert.equal((await b('report')).http,403);
  const pair=await Promise.all([a('entries',vote),a('entries',vote)]);
  assert.equal(pair.filter(x=>x.replayed).length,1);
  assert.equal((await a('entries',{entry:[260,0,3]})).http,409);
  await restart();
  for(const w of [a,b]){
    const state=await w('state');
    assert.deepEqual(state.order.ratings,{});
    assert.equal(state.order.id,260);
    assert.equal(state.history.length,0);
    assert.equal(state.aiVerdicts,undefined);
    assert.deepEqual(state.sealedStatus[0].submittedBy,[0]);
  }
  for(const w of [desk,gov]){
    const state=await w('state');
    assert.deepEqual(state.history.find(x=>x[0]===260),[260,0,null,{sealed:true}]);
  }
  const end=await b('entries',{entry:[260,1,4]});
  assert.deepEqual(end.state.order.ratings,{0:2,1:4});
  await desk('link',{action:'end'});
  assert.equal((await a('state')).http,403);
});

test('预置未揭晓的第 257 单也按同一规则封存',async t=>{
 const {a,desk}=await room(t,257);
 assert.deepEqual((await a('state')).order.ratings,{});
 assert.equal((await desk('state')).history.some(e=>e[0]===257),false);
 const result=await a('entries',{entry:[257,2,3]});
 assert.deepEqual(result.state.order.ratings,{2:3,3:4});
 assert.deepEqual((await desk('state')).history.filter(e=>e[0]===257),[[257,3,4],[257,2,3]]);
});

test('申诉与人工复核分权，建议不改分，补证后旧确认无效',async t=>{
 const {a,b,desk,gov}=await room(t,241);
 const key='R1:241-242-243-244';
 const input={key,orderId:241,appealText:'同一场志愿活动的四次搬运'};
 const review={key,decision:'release',reason:'已逐笔核对活动出席记录和交接材料',reviewer:'值班导师'};
 const v=(await gov('state')).caseVersions[key];
 assert.equal((await desk('cases/decision',review,{'X-Confirm-Case':v})).http,403);
 assert.equal((await a('cases/appeal',{...input,orderId:242})).http,403);
 assert.equal((await a('cases/appeal',input)).ok,true);
 assert.equal((await a('cases/appeal',input)).replayed,true);
 assert.equal((await b('state')).appeals.length,0);
 assert.equal((await gov('cases/decision',review,{'X-Confirm-Case':v})).http,409);
 assert.equal((await gov('cases/ai-adjudicate',{...input,autoApply:true})).http,403);
 const result=await gov('cases/ai-adjudicate',{...input,skipRemote:true});
 assert.equal(result.verdict.auto_executed,false);
 assert.equal(result.appliedEntry,null);
 assert.equal(result.state.decisions.length,0);
 const h={'X-Confirm-Case':result.state.caseVersions[key]};
 assert.equal((await a('cases/decision',review,h)).http,403);
 const out=await gov('cases/decision',review,h);
 assert.deepEqual(out.entry.impact.map(x=>[x.before.score,x.after.score]),[['95.4','96.2'],['92.7','93.9']]);
 assert.equal((await gov('cases/decision',review,h)).http,409);
 assert.equal((await a('state')).ownScore,'96.2');
 assert.equal((await b('state')).ownScore,'93.9');
});
