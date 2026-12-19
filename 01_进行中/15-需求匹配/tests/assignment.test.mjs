import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {parseRequestText} from '../lib/parse.mjs';
import {assignment,candidateRole} from '../lib/assignment.mjs';
const food='12:00-12:40 帮带一份饭到薄荷苑4栋，10积分';
async function room(t){
 const dir=mkdtempSync(join(tmpdir(),'relay-match-'));
 let server,engine;
 const start=async()=>{
  ({server,engine}=createApp({dataDir:dir}));
  server.listen(0,'127.0.0.1');await once(server,'listening');
 };
 const close=async()=>{server.closeAllConnections();await new Promise(r=>server.close(r))};
 await start();
 t.after(async()=>{await close();rmSync(dir,{recursive:true,force:true})});
 const call=k=>async(path,body,headers={})=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/saig26/run/15/~pair/api/'+path,{
    method:body?'POST':'GET',headers:{'content-type':'application/json','x-room-key':k.repeat(48),...headers},body:body&&JSON.stringify(body)});
  return {...await res.json(),http:res.status};
 };
 const desk=call('d'),phone=call('p'),candidate=call('c');
 assert.equal((await desk('link',{action:'open'})).role,'desk');
 return {desk,phone,candidate,dir,restart:async()=>{await close();await start()},get engine(){return engine}};
}
const input={text:food,idempotencyKey:'send-sample-001'};
test('同一求助重试只派一轮，改写同键拒绝，转人工后不得用自动匹配替本人签收',async t=>{
 const s=await room(t),{desk}=s;
 const many=await Promise.all([1,2,3].map(()=>desk('requests',input)));
 assert.equal(new Set(many.map(x=>x.request.id)).size,1);
 assert.equal((await desk('requests',{...input,text:'帮忙取快递'})).http,409);
 const requestId=many[0].request.id;
 assert.equal((await desk('dispatch-round',{requestId})).http,409);
 assert.equal((await desk('pause',{requestId})).request.pilot.manual,true);
 await s.restart();
 assert.equal((await desk('requests',input)).replayed,true);
 for(const path of ['simulate-round','auto-match','reset'])assert.equal((await desk(path,{requestId})).http,403);
 const first=s.engine.getRequest(requestId).rounds[0].candidates;
 assert.equal(first.length,3);
 for(const [i,c] of first.entries()){
   await desk('respond',{requestId,studentId:c.studentId,action:'decline'});
   assert.equal(s.engine.getRequest(requestId).rounds.length,i===2?2:1);
 }
 const second=s.engine.getRequest(requestId).rounds[1].candidates;
 assert.ok(second.length>0&&second.length<=3);
 assert.ok(second.every(x=>!first.some(c=>c.studentId===x.studentId)));
});
test('手机候选只读指定邀请，重复提交不加分，另一人不能代签或撤回',async t=>{
 const s=await room(t),{desk,phone,candidate}=s;
 const link=async(w,role,target)=>{
   const invites=await desk('link',{action:'issue',seats:[{role,target}]});
   const joined=await w('link',{action:'join',ticket:invites.tickets[role]});assert.equal(joined.role,role);
 };
 await link(phone,'requester','VS02');
 const result=await phone('requests',input),requestId=result.request.id;
 assert.equal(result.request.rounds[0].candidates[0].studentId,undefined);
 const r=s.engine.getRequest(requestId);
 const [a,b]=r.rounds[0].candidates;
 await link(candidate,candidateRole(a.studentId),{studentId:a.studentId,requestId});
 assert.equal((await candidate('students')).http,403);
 assert.equal((await candidate('requests/'+requestId+'/cancel',{})).http,403);
 assert.equal((await desk('requests/'+requestId+'/cancel',{})).http,403);
 assert.equal((await phone('candidate-inbox')).http,403);
 const action={requestId,studentId:a.studentId,action:'accept'};
 assert.equal((await desk('respond',action)).http,403);
 assert.equal((await candidate('respond',{...action,studentId:b.studentId})).http,403);
 const out=await candidate('respond',action);
 assert.equal(out.myStatus,'accepted');
 assert.equal(out.round,undefined);
 assert.equal((await candidate('respond',action)).replayed,true);
 assert.equal((await phone('requests')).requests[0].status,'matched');
 assert.equal(b.status,'released');assert.ok(s.engine.state.students.every(x=>x.points===0));
});
test('三秒撤回期以记录时间为准，重启后仍遵守原来的约定',async t=>{
 const s=await room(t);
 const r=(await s.desk('requests',input)).request;
 const tick=(now)=>assignment(s.engine,()=>{},{participants:()=>[]}).tick(s.engine.getRequest(r.id),now);
 tick(r.pilot.until);
 const grace=s.engine.getRequest(r.id).pilot;
 assert.equal(grace.phase,'grace');
 assert.equal(grace.until-r.pilot.until,3000);
 await s.restart();tick(grace.until-1);
 assert.equal(s.engine.getRequest(r.id).status,'open');
 tick(grace.until);tick(grace.until+1000);
 assert.equal(s.engine.getRequest(r.id).status,'matched');
 assert.equal(s.engine.state.students.every(x=>x.points===0),true);
 const other=(await s.desk('requests',{...input,idempotencyKey:'withdraw-order-2'})).request;
 await s.desk('requests/'+other.id+'/cancel',{});
 assignment(s.engine,()=>{},{participants:()=>[]}).tick(s.engine.getRequest(other.id),Date.now()+90000);
 assert.equal(s.engine.getRequest(other.id).status,'cancelled');
});
test('分隔号码、全角支付和积分冲突均不留档，批量报告也不保留拦截内容',async t=>{
 const s=await room(t),{desk}=s;
 const x='请联系１３８-００００-９９９９';
 for(const item of [{text:x},{text:'买单５０元'},{text:'给你1050积分'},{text:food,points:20}]){
   const res=await desk('requests',{...input,...item});
   assert.equal(res.http,400);
 }
 const rep=await desk('stress-test',{lines:[x,food],label:x});
 assert.equal(rep.blocked,1);assert.equal(rep.pass,false);
 for(const src of [JSON.stringify(rep),JSON.stringify(new SqlState(join(s.dir,'state.json')).read())])assert.ok(!src.includes('９９９９'));
});
test('明确地点与晚间不误判，取书、摄影各归其类',()=>{
 assert.equal(parseRequestText('从食堂带到薄荷苑3栋').building,'MH3');
 assert.equal(parseRequestText('晚上八点到九点的英语答疑').window.end,'21:00');
 assert.equal(parseRequestText('晚八点到九点的英语答疑').window.start,'20:00');
 assert.equal(parseRequestText('校门口帮忙拍摄活动').building,'GATE');
 assert.equal(parseRequestText('校门口帮忙拍摄活动').category,'photo');
 assert.equal(parseRequestText('取图书').category,'delivery');
});
