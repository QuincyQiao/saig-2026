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

test('多项咨询按已核实的指南排序，配置时限生效，不能丢条目、编造答案或派单',async t=>{
  const {chatWithWorkAI}=await import('../lib/work-ai.mjs');
  let delay=1380;
  const calls=[];
  const gateway=createServer(async(req,res)=>{
    let raw='';
    for await(const part of req)raw+=part;
    const body=JSON.parse(raw);
    calls.push(body);
    const ids=body.context.kbEntries.filter(entry=>entry.matched).map(e=>e.id);
    if(delay)await new Promise(r=>setTimeout(r,delay));
    res.end(JSON.stringify({ok:true,data:{matchedIds:delay ? ids.reverse() : ids.slice(1),
      answer:'凭此答复免房费',needHandoff:true,handoffSummary:'已经派单'}}));
  });
  gateway.listen(0,'127.0.0.1');
  await once(gateway,'listening');
  t.after(async()=>{gateway.closeAllConnections();await new Promise(r=>gateway.close(r));});
  const env={SAIG_AI_WORK_URL:'http://127.0.0.1:'+gateway.address().port,SAIG_AI_WORK_TIMEOUT_MS:'3000'};
  const ask=()=>chatWithWorkAI('我叫Zeta，room 718，早餐和行李寄存怎么安排？',{env});
  const result=await ask();
  assert.equal(result.model_source,'gateway');
  const matched=calls[0].context.kbEntries.filter(e=>e.matched).map(e=>e.id);
  assert.equal(matched.length,2);
  assert.deepEqual(result.matchedIds,[...matched].reverse());
  assert.doesNotMatch(JSON.stringify(calls),/Zeta|718|怎么安排/);
  assert.doesNotMatch(result.answer,/免房费|已经派单/);
  assert.equal(result.needHandoff,false);
  delay=0;
  const incomplete=await ask();
  assert.deepEqual(incomplete.matchedIds,matched);
  assert.equal(incomplete.model_source,'local-kb-engine');
});
