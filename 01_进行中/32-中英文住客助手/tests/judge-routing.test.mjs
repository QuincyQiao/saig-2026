import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {withServer} from './http.mjs';

test('旧网关只能建议分派，不能自动送单、放宽紧急等级或连带传出房号',async t=>{
  const tmp=await mkdtemp(join(tmpdir(),'saig32-'));
  const saved={...process.env};
  t.after(async()=>{
    for(const key of ['SAIG_AI_SOCKET','SAIG_AI_OFFLINE','SAIG_AI_TIMEOUT_MS']){
      if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
    }
    await rm(tmp,{recursive:true,force:true});
  });
  let decision='CREATE_TICKET', delay=1380;
  const calls=[];
  const gateway=createServer(async(req,res)=>{
    let raw='';
    for await(const part of req)raw+=part;
    calls.push(JSON.parse(raw));
    await new Promise(r=>setTimeout(r,delay));
    res.end(JSON.stringify({decision,confidence:0.85,reasoning:'请前台核对'}));
  });
  const socket=join(tmp,'r.sock');
  gateway.listen(socket);
  await once(gateway,'listening');
  t.after(async()=>{gateway.closeAllConnections();await new Promise(r=>gateway.close(r));});
  Object.assign(process.env,{SAIG_AI_SOCKET:socket,SAIG_AI_OFFLINE:'0',SAIG_AI_TIMEOUT_MS:'3000'});
  await withServer(async(url,get)=>{
    async function check(message){
      const r=await get(url+'/api/ai/judge',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message,auto_execute:false})});
      assert.equal(r.status,200);
      return r.json();
    }
    const preview=await check('room 305 help');
    assert.ok(calls[0].context.choices.includes('DISPATCH_URGENT'));
    assert.doesNotMatch(JSON.stringify(calls),/305|room 305 help/);
    assert.equal(preview.model_source,'gateway');
    assert.equal(preview.decision,'DISPATCH_FRONT_DESK');
    assert.equal(preview.confidence_available,false);
    assert.equal(preview.auto_executed,false);
    assert.ok(!preview.ticket);
    delay=0;
    decision='AUTO_FAQ';
    assert.equal((await check('有人昏迷了')).ticket_priority,'P1');
    decision='BLOCK_PII';
    assert.equal((await check('帮我联系前台')).decision,'REDLINE_BLOCKED');
    decision='UNKNOWN';
    assert.equal((await check('早餐时间')).model_source,'local-reasoning-engine');
  });
});
