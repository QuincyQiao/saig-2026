import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {review} from '../src/review.mjs';

test('工艺复核接收两版网关结论，未注明来源的旧评分不展示',async t=>{
  const tmp=await mkdtemp(join(tmpdir(),'saig22-'));
  const saved={...process.env};
  t.after(async()=>{
    for(const key of ['SAIG_AI_SOCKET','SAIG_AI_OFFLINE','SAIG_AI_TIMEOUT_MS']){
      if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
    }
    await rm(tmp,{recursive:true,force:true});
  });
  const calls=[];
  let decision='BLOCK_RISK', delay=1360;
  const gateway=createServer(async(req,res)=>{
    let raw='';
    for await(const piece of req)raw+=piece;
    calls.push(JSON.parse(raw));
    await new Promise(r=>setTimeout(r,delay));
    res.end(JSON.stringify({decision,confidence:.85,reasoning:'请复核线条可印性'}));
  });
  const socket=join(tmp,'r.sock');
  gateway.listen(socket);
  await once(gateway,'listening');
  t.after(async()=>{gateway.closeAllConnections();await new Promise(r=>gateway.close(r));});
  Object.assign(process.env,{SAIG_AI_SOCKET:socket,SAIG_AI_OFFLINE:'0',SAIG_AI_TIMEOUT_MS:'3000'});
  const check=(matched=true)=>review({
    themeSpec:{matched,shortName:'钟楼',architecturalNote:'拱窗'},
    palette:{primary:'#222222',bg:'#ffffff'}
  },{id:'postcard',name:'明信片',material:'纸',safeNote:'印前打样'},{styleName:'几何'});
  const v=await check();
  assert.deepEqual(calls[0].context.choices,['PROOF','REVIEW']);
  assert.equal(v.decision,'REVIEW');
  assert.equal(v.confidence_available,false);
  assert.equal(v.needs_human_review,true);
  delay=0;
  decision='APPROVE_DESIGN';
  assert.equal((await check()).decision,'PROOF');
  assert.equal((await check(false)).decision,'REVIEW');
  assert.equal(calls.length,2);
  decision='UNKNOWN';
  assert.equal((await check()).model_source,'local-reasoning-engine');
});
