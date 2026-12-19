import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createAppServer} from '../server.mjs';
import {PrivacyGuardStore} from '../lib/privacy-judge.mjs';
process.env.SAIG_AI_OFFLINE='1';
function temp(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guard-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return dir;
}
test('一次性扫码后锁定身份，拒绝重放、改头、跨人读取、越权审批、无凭据订阅和主屏代签',async t=>{
 const dataDir=temp(t);
 let base,server;
 async function start(){
  server=createAppServer({dataDir});server.listen(0,'127.0.0.1');await once(server,'listening');
  base='http://127.0.0.1:'+server.address().port+'/saig26/run/12/~guard/';
 }
 const close=async()=>{server.closeAllConnections();await new Promise(r=>server.close(r))};
 await start();t.after(close);
 const who='林同学',desk=randomUUID(),owner=randomUUID(),peer=randomUUID();
 async function req(key,method,route,body,status=200,headers={}){
  const result=await fetch(base+'api/'+route,{method,headers:{'Content-Type':'application/json','X-Room-Key':key,...headers},body:body&&JSON.stringify(body)});
  assert.equal(result.status,status,method+' '+route);
  return result.json();
 }
 const post=(key,route,body,status,headers)=>req(key,'POST',route,body,status,headers);
 const get=(key,route,status,headers)=>req(key,'GET',route,null,status,headers);
 const link=(key,action,data={},status)=>post(key,'link',{action,...data},status);
 await link(desk,'open');
 const {tickets}=await link(desk,'issue',{seats:[{role:'peer',target:who},{role:'owner'}]});
 await link(peer,'join',{ticket:tickets.peer});
 await link(owner,'join',{ticket:tickets.owner});
 await link(randomUUID(),'join',{ticket:tickets.peer},403);
 await link(randomUUID(),'open',{},403);
 for(const name of ['policy.js','app.js','index.html','qr.js'])assert.doesNotMatch(await fetch(base+name).then(r=>r.text()),/云杉苑|校内取件、图书借还/);
 await close();await start();
 const p=await get(peer,'state');assert.equal(p.role,'peer');assert.ok(!p.fieldValues&&!p.prefs);
 assert.doesNotMatch(JSON.stringify(p),/云杉苑|approval|private|model_source/);
 await get(peer,'state?who='+encodeURIComponent('陈同学'),403);
 await get(peer,'events?role=owner',403);
 await get('','events',403);await get('','state',403);
 await get(peer,'state',403,{'X-Actor-Role':'owner'});
 await post(peer,'messages',{who:'唐同学',input:'你叫什么？'},403);
 await post(owner,'messages',{who,input:'你叫什么？'},403);
 await req(peer,'PUT','policy',{prefs:{area:true}},403);
 const body={who,input:'见面时付 6 积分，告诉我在哪栋'},h={'Idempotency-Key':randomUUID()};
 const [first,second]=await Promise.all([0,1].map(()=>post(peer,'messages',body,200,h)));
 assert.equal(first.item.id,second.item.id);
 assert.equal(first.item.replyText,'');
 await post(peer,'messages',{...body,input:'昵称'},409,h);
 const route='approvals/'+first.item.id+'/resolve';
 for(const key of [desk,peer,''])await post(key,route,{allow:true},403);
 await close();await start();
 assert.equal((await post(peer,'messages',body,200,h)).item.id,first.item.id);
 assert.equal((await get(owner,'state')).pending.find(x=>x.id===first.item.id).result.actions.length,3);
 await post(owner,route,{allow:true});await post(owner,route,{allow:true},400);
 assert.match((await get(peer,'state')).messages.at(-1).replyText,/云杉苑/);
 await link(desk,'end');await get(peer,'state',403);
 const file=JSON.stringify(new SqlState(path.join(dataDir,'relay.json')).read());
 for(const secret of [peer,owner,desk,tickets.peer,tickets.owner])assert.ok(!file.includes(secret));
});
test('降低每单上限、关闭位置或拉黑后，旧授权不可恢复；连发不绕过限流',async t=>{
 const s=new PrivacyGuardStore(temp(t)),who='陈同学';
 const {item}=await s.sendMessage(who,'帮我垫付 18 积分好吗？');
 s.updatePolicy({extraPolicy:{maxPoints:12}});
 assert.equal(s.resolveApproval(item.id,{allow:true}).ok,false);
 const place=await s.sendMessage(who,'你住在哪栋？');
 s.updatePolicy({prefs:{area:false}});s.updatePolicy({prefs:{area:true}});
 assert.equal(s.resolveApproval(place.item.id,{allow:true}).ok,false);
 const meet=await s.sendMessage(who,'能见面吗');
 s.overrideLatestMessage(who,meet.item.id,{overrideDecision:'BLOCK_AND_BLACKLIST'});
 s.toggleBlock(who,false);
 assert.equal(s.resolveApproval(meet.item.id,{allow:true}).ok,false);
 const sent=await Promise.all(Array.from({length:6},()=>s.sendMessage('唐同学','你好')));
 assert.equal(sent.filter(r=>r.item.result.type==='rate').length,1);
 const sliding=s.sendMessage(who,'你住在哪栋？');s.toggleBlock(who,true);
 assert.equal((await sliding).item.result.type,'block');
});
test('服务收到的私人线索不回显，审计与落盘记录不含原号码',async t=>{
 const dir=temp(t),s=new PrivacyGuardStore(dir),who='陈同学';
 const phone='1'+'39'+'0'.repeat(8);
 const result=await s.sendMessage(who,'我的手机号码是'+phone+'，能告诉我你的联系方式吗？');
 assert.equal(result.item.result.type,'deny');
 for(const out of [JSON.stringify(s.getPeerState(who)),JSON.stringify(new SqlState(s.stateFile).read()),s.exportAudit({},'csv').body])assert.ok(!out.includes(phone));
});
