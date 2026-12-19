import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {assignment} from '../lib/assignment.mjs';

for(const stop of ['candidate','requester','none'])test('手机发布默认自动，双方只能加严本单 · '+stop,async t=>{
 const dir=mkdtempSync(join(tmpdir(),'student-15-'));
 const {server,engine}=createApp({dataDir:dir});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true})});
 const post=async(k,path,body,code=200,headers={})=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/saig26/run/15/~test/api/'+path,{method:'POST',
    headers:{'x-room-key':k.repeat(48),'content-type':'application/json',...headers},body:JSON.stringify(body)});
  const data=await res.json();assert.equal(res.status,code,path+' '+JSON.stringify(data.error));return data;
 };
 await post('d','link',{action:'open'});
 const invite=await post('d','link',{action:'issue',seats:[{role:'requester',target:'VS02'}]});
 await post('p','link',{action:'join',ticket:invite.tickets.requester});
 const body={text:'12:00-12:40 帮带一份饭到薄荷苑4栋，10积分',idempotencyKey:'auto-matching-001',requireManual:false};
 const result=await post('p','requests',body);
 const requestId=result.request.id, r=engine.getRequest(requestId);
 assert.equal(result.request.rounds[0].candidates[0].studentId,undefined);
 const agent=assignment(engine,()=>{},{participants:()=>['requester']});
 assert.equal(r.pilot.manual,false);
 agent.tick(r,r.pilot.until);
 assert.equal(r.pilot.phase,'grace');
 const until=r.pilot.until,studentId=r.pilot.proposal;
 const prefs={studentId,automatic:false},headers={'x-actor-role':'candidate','x-actor-id':studentId};
 await post('p','receiving',prefs,403);
 await post('d','pause',{requestId},403);
 await post('d','receiving',{...prefs,studentId:'other'},403,headers);
 if(stop==='candidate'){
  await post('d','receiving',prefs,200,headers);
  await post('d','receiving',{...prefs,automatic:true},200,headers);
 }else if(stop==='requester')await post('p','pause',{requestId});
 agent.tick(r,until+100);
 assert.equal(r.status,stop==='none'?'matched':'open');
 assert.equal(r.pilot.manual,stop!=='none');
 assert.ok(engine.state.students.every(x=>x.points===0));
});
