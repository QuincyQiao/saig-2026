import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {createAppServer} from '../server.mjs';

const room='/saig26/run/33/~w2_33';
const credential='暮色未央的橘子画刊';
const nonpublic='写给那年收集纸飞机的我，午后我在书页里留下紫色铃兰。';
const draft={ownerOnly:true,ownerConfirmed:true,passphrase:credential,letterText:nonpublic,
  title:'旧城灯影',authorAlias:'蓝色的小靴子',answers:{step1_moment:'远处吹来燕子般的风'}};
async function start(t){
  const dataDir=mkdtempSync(join(tmpdir(),'capsule-private-'));
  let server,base;
  const stop=async()=>{if(!server)return;server.closeAllConnections();await new Promise(resolve=>server.close(resolve));};
  const restart=async()=>{await stop();({server}=createAppServer({dataDir,seedDemo:false}));server.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port+room;};
  t.after(async()=>{await stop();rmSync(dataDir,{force:true,recursive:true});});
  await restart();
  async function api(path,body=null,code=200,headers={}){
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
    assert.equal(r.status,code,path);return r.headers.get('content-type').includes('json')?r.json():r.text();
  }
  const file=join(dataDir,'capsules.json');
  return {api,file,records:()=>new SqlState(file).read(),restart};
}
test('本人明确确认才封存，拒绝夹带敏感内容或借本人令牌放开私信',async t=>{
  const {api,file,records}=await start(t);
  await api('/api/capsules',{...draft,ownerConfirmed:'true'},403);
  await api('/api/capsules',{...draft,answers:{step2_smallThing:'联系方式 13800000000'}},403);
  assert.deepEqual(records(),[]);
  const {capsule,ownerToken,nfcUrl}=await api('/api/capsules',{...draft,visibility:'public',publicConsent:true},201);
  const path='/api/capsules/'+capsule.id;
  assert.ok(nfcUrl.endsWith(room+'/capsule/'+capsule.id));
  assert.equal(capsule.ownerOnly,true);
  assert.equal(capsule.sealDigest,createHash('sha256').update([capsule.id,capsule.createdAt,nonpublic].join('|')).digest('hex'));
  assert.equal(capsule.sealHash,capsule.sealDigest.slice(0,16));
  await api(path+'/visibility',{ownerToken,visibility:'public',publicConsent:true},403);
  await api(path,null,403);
  const log=[JSON.stringify(new SqlState(file).read())];
  for (const endpoint of ['/api/admin/ledger','/api/audit','/api/public/capsules','/capsule/'+capsule.id,path+'/svg',path+'/nfc']){
    log.push(JSON.stringify(await api(endpoint)));
  }
  for(const secret of [nonpublic,draft.title,draft.authorAlias,credential,draft.answers.step1_moment,ownerToken]){
    assert.ok(!log.join('\\n').includes(secret));
  }
  assert.equal((await api(path,null,200,{'x-capsule-token':ownerToken})).capsule.letterText,nonpublic);
});
test('并发重试与重启后同一凭据只封存一次，内容改变须重新确认，封套篡改时不显示原文',async t=>{
  const {api,file,records,restart}=await start(t);
  const header={'Idempotency-Key':'w2-33-20261219-abc'};
  const send=()=>api('/api/capsules',draft,201,header);
  const [a,b]=await Promise.all([send(),send()]);
  assert.equal(a.capsule.id,b.capsule.id);
  assert.equal(a.ownerToken,b.ownerToken);
  assert.equal(records().length,1);
  await restart();assert.equal((await send()).ownerToken,b.ownerToken);
  await api('/api/capsules',{...draft,letterText:nonpublic+'再加一句。'},409,header);
  const path='/api/capsules/'+a.capsule.id+'/unlock';
  assert.equal((await api(path,{passphrase:credential})).capsule.answers.step1_moment,draft.answers.step1_moment);
  const rows=records();
  rows[0].envelope.content=Buffer.from('damaged').toString('base64');
  const doc=new SqlState(file);doc.read();doc.write(rows);
  const r=await api(path,{passphrase:credential},409);
  assert.ok(!JSON.stringify(r).includes(nonpublic));
});
test('正常启动时客户端漏传或伪造 ownerOnly 都不能取得公开权，旧展览记录也不公开',async t=>{
  const dataDir=mkdtempSync(join(tmpdir(),'capsule-exhibit-'));
  let app;
  const stop=async()=>{if(!app)return;app.server.closeAllConnections();await new Promise(done=>app.server.close(done));};
  const open=async opts=>{
    await stop();
    app=createAppServer({dataDir,...opts});
    app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
    const base='http://127.0.0.1:'+app.server.address().port+room;
    return async(path,body=null,status=200,headers={})=>{
      const res=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
      const raw=await res.text();assert.equal(res.status,status,path);
      return res.headers.get('content-type').includes('json')?JSON.parse(raw):raw;
    };
  };
  t.after(async()=>{await stop();rmSync(dataDir,{force:true,recursive:true});});
  const legacy=await open({seedDemo:true});
  const request={...draft,ownerOnly:undefined,visibility:'public',publicConsent:true};
  const grant={visibility:'public',publicConsent:true,consentStatement:'同意公开虚拟样例'};
  const prev=await legacy('/api/capsules',request,201);
  const oldId=prev.capsule.id;
  await legacy('/api/capsules/'+oldId+'/visibility',grant,200,{'x-capsule-token':prev.ownerToken});
  const api=await open({ownerOnly:true});
  assert.equal((await api('/api/public/capsules')).capsules.length,0);
  await api('/api/public/capsules/'+oldId,null,403);
  await api('/api/capsules/'+oldId+'/preview',null,403);
  await api('/api/capsules/'+oldId,null,403);
  assert.ok(!(await api('/capsule/'+oldId)).includes(nonpublic));
  assert.equal((await api('/api/capsules/'+oldId,null,200,{'x-capsule-token':prev.ownerToken})).capsule.letterText,nonpublic);
  for(const ownerOnly of [undefined,false]){
    const {ownerToken,capsule}=await api('/api/capsules',{...request,ownerOnly},201);
    assert.equal(capsule.ownerOnly,true);
    const path='/api/capsules/'+capsule.id;
    await api(path+'/visibility',grant,403,{'x-capsule-token':ownerToken});
    await api(path,null,403);await api(path+'/preview',null,403);
  }
});
