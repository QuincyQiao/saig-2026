import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {withServer} from './http.mjs';

const channel='application/x-ndjson';
const session='c'.repeat(32);
function client(base,http){
  return (route,body,headers={})=>http(base+'/saig26/run/32/~guest/api/'+route,{
    headers:{'Content-Type':'application/json','X-Guest-Session':session,...headers},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
  });
}

test('设施维修仍优先处理，遇险中英混合提问同时返回两种语言的安全提示',async()=>{
  await withServer(async(base,http)=>{
    const call=client(base,http);
    const ask=async message=>(await call('ai/judge',{message,auto_execute:false})).json();
    for(const message of ['空调坏了，能修吗？','Air conditioning is not cooling.']) {
      const v=await ask(message);
      assert.equal(v.ticket_priority,'P1');
      assert.equal(v.category,'maintenance');
      assert.match(v.answer,/维修|engineering visit/);
      assert.doesNotMatch(v.answer,/求救|Seek immediate help/);
    }
    const danger=await ask('我被困在电梯里，someone is trapped');
    assert.equal(danger.category,'safety');
    assert.match(danger.answer,/切勿等待[\s\S]*do not wait/);
    assert.equal((await (await call('tickets')).json()).total,0);
  });
});

test('逐句播报保留地铁换乘次序，隐私命中时不进入播报流',async()=>{
  await withServer(async(base,http)=>{
    const ask=message=>client(base,http)('ai/judge',{message,auto_execute:false},{Accept:channel});
    const response=await ask('怎样坐地铁去机场？');
    assert.match(response.headers.get('content-type'),/x-ndjson/);
    const chunks=(await response.text()).trim().split('\n').map(s=>JSON.parse(s));
    const last=chunks.pop();
    assert.equal(last.type,'result');
    assert.ok(chunks.length>1&&chunks.every(c=>c.type==='sentence'));
    assert.equal(chunks.map(s=>s.text).join(''),last.data.answer);
    assert.match(last.data.answer,/6 号线[\s\S]+江汉路[\s\S]+2 号线/);
    const blocked=await ask('Can I upload my passport photo?');
    assert.doesNotMatch(blocked.headers.get('content-type'),/x-ndjson/);
    assert.equal((await blocked.json()).blocked,true);
  });
});

test('转接回执在重启后仍幂等，凭据不能改写诉求，其他住客看不到工单',async t=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'bagong-receipt-'));
  t.after(()=>fs.rmSync(dataDir,{recursive:true,force:true}));
  const opts={dataDir,env:{SAIG_AI_OFFLINE:'1',ENTERPRISE_LOCK:'1'}};
  const body={guestNote:'Please bring fresh towels.',lang:'en'};
  const key={'Idempotency-Key':'guest-order-01'};
  let ticket;
  await withServer(async(base,http)=>{
    ticket=(await (await client(base,http)('handoff',body,key)).json()).ticket;
    assert.equal(ticket.status,'pending');
  },opts);
  await withServer(async(base,http)=>{
    const call=client(base,http);
    const retry=await (await call('handoff',body,key)).json();
    assert.equal(retry.replayed,true);
    assert.equal(retry.ticket.id,ticket.id);
    assert.equal((await call('handoff',{...body,room:'402'},key)).status,409);
    const other=await (await call('tickets',null,{'X-Guest-Session':'d'.repeat(32)})).json();
    assert.equal(other.total,0);
    assert.equal((await (await call('tickets')).json()).total,1);
  },opts);
});

