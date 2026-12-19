import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { duplexPair } from 'node:stream';
import { createServer } from '../server.mjs';
import { parseCsv } from '../lib/enterprise-kit.mjs';

const request=http.request.bind(http);
const ent='/api/enterprise/',sites='/api/heritage/buildings',ask='/api/heritage/ask',events='/api/events/activities';
const curator={'x-t04-role':'curator'},visitor={'x-t04-role':'visitor'};
const bearer=token=>({authorization:'Bearer '+token});
const source=JSON.parse(fs.readFileSync(new URL('../data/buildings.json',import.meta.url))).buildings[0].sources[2];
const point={name:{zh:'巴公房子展板',en:'Bagong exhibit'},sources:[source]};
const room='/saig26/suite/T04/~private';

function fixture(t,env={}) {
  for(const key of ['T04_CURATOR_TOKEN','ENTERPRISE_ADMIN_PIN','ENTERPRISE_API_TOKEN','ENTERPRISE_LOCK',
    'ENTERPRISE_ALLOW_LAN_WEBHOOK','T04_DATA_DIR','DATA_DIR'])delete process.env[key];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t04-enterprise-'));
  Object.assign(process.env,{DATA_DIR:dir,SAIG_AI_OFFLINE:'1'},env);
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let server;
  function restart(){server=createServer();}
  restart();
  function call(url,body,headers={},method=body?'POST':'GET',status=200){
    return new Promise((resolve,reject)=>{
      const req=request({path:url,headers:{connection:'close','content-type':'application/json',...headers},
        method,createConnection(){
          const [client,peer]=duplexPair();
          server.emit('connection',peer);
          return client;
        }},res=>{
        const chunks=[];
        res.on('data',chunk=>chunks.push(chunk));
        res.on('error',reject);
        res.on('end',()=>{
          try{
            const raw=Buffer.concat(chunks);
            assert.equal(res.statusCode,status,method+' '+url+' '+raw.toString().slice(0,100));
            const json=res.headers['content-type'].startsWith('application/json')?JSON.parse(raw):{};
            resolve({...json,raw,headers:res.headers});
          }catch(e){reject(e);}
        });
      });
      req.on('error',reject);
      req.end(body?JSON.stringify(body):undefined);
    });
  }
  return {call,dir,restart};
}

test('企业 PIN 锁权、访客降权、两种 Bearer、注销与房间隔离',async t=>{
  const {call,restart}=fixture(t);
  const config=await call(ent+'config');
  assert.equal(config.appId,'T04');
  assert.equal(config.appTitle,'墨以文化 · 汉口老街数字策展与文创工坊');
  assert.deepEqual(config.roles,['curator','visitor']);
  assert.deepEqual(config.adminRoles,['curator']);
  assert.equal(config.syntheticOnly,false);
  await call(ent+'lock-mode',{enabled:true,adminPin:'6384'});
  restart();
  assert.equal((await call(ent+'session')).commercialMode,true);
  await call(ent+'login',{pin:'5384'},{},'POST',401);
  const login=await call(ent+'login',{pin:'6384'});
  const cookie={cookie:login.headers['set-cookie'][0].split(';')[0]};
  const auth=bearer(login.token);
  const list=(await call(events,null,cookie)).activities;
  assert(list[0].registrations.length);
  const a=events+'/'+list[0].id;
  assert.equal((await call(events,null,curator)).activities[0].registrations,undefined);
  assert.equal((await call('/api/workspace',null,curator)).workspace.assetId,undefined);
  for(const url of ['/api/craft/projects','/api/compliance/ledger','/api/heritage/qa-log','/api/ai/judge/audits',a+'/summary',a+'/registrations.csv']){
    await call(url,null,curator,'GET',403);
    await call(url,null,{...auth,...visitor},'GET',403);
    await call(url,null,auth);
  }
  for(const url of ['/api/workspace/reset','/api/workspace/focus',sites,events,a+'/checkin',a+'/reminders','/api/ai/judge']){
    await call(url,{role:'curator'},curator,'POST',403);
  }
  await call(ent+'backup',null,{},'GET',401);
  await call(ent+'staff',{name:'游客',id:'guest',role:'visitor',pin:'2876'},auth);
  const guest=await call(ent+'login',{id:'guest',pin:'2876'});
  await call(sites,point,{...curator,...bearer(guest.token)},'POST',403);
  await call(ent+'backup',null,bearer(guest.token),'GET',403);
  await call(room+ent+'lock-mode',{enabled:true,adminPin:'6384'});
  await call(room+sites,point,auth,'POST',403);
  await call(ent+'logout',{},auth);
  await call(a+'/summary',null,cookie,'GET',403);
  process.env.T04_CURATOR_TOKEN='legacy-local-test';
  process.env.ENTERPRISE_API_TOKEN='enterprise-local-test';
  for(const token of ['legacy-local-test','enterprise-local-test']){
    await call(a+'/summary',null,bearer(token));
    await call(a+'/summary?role=visitor',null,bearer(token),'GET',403);
  }
  await call(a+'/summary',null,bearer('wrong'),'GET',403);
});

test('文献必填、点位增改删、问答引用、重启和房间隔离',async t=>{
  const {call,dir,restart}=fixture(t,{T04_CURATOR_TOKEN:'local-cms'});
  const auth=bearer('local-cms');
  await call(ent+'backup',null,{},'GET',401);
  await call(sites,point,curator,'POST',403);
  for(const sources of [null,[],[{}],[{...source,label:' '}],[{...source,doc:'待核实'}],[{...source,factSummary:''}]]){
    await call(sites,{...point,sources},auth,'POST',422);
  }
  const {building}=await call(sites,point,auth);
  const key=building.id,url=sites+'/'+key;
  assert.equal(new SqlState(path.join(dir,'custom-buildings.json')).read()[0].id,key);
  restart();
  assert.equal((await call(sites)).meta.buildingCount,13);
  assert.equal((await call(room+sites)).buildings.length,12);
  const ref=(await call('/api/heritage/sources')).sources.find(s=>s.buildingId===key);
  assert.equal(ref.doc,source.doc);
  const answer=await call(ask,{question:'介绍一下巴公房子展板'});
  assert.equal(answer.unverified,false);
  assert(answer.answer.includes(source.factSummary));
  assert.equal(answer.sources[0].id,ref.id);
  assert.equal((await call(ask,{question:'这栋楼的建筑师是谁？',buildingId:key})).unverified,true);
  await call(url,{name:'新展板'},auth,'PATCH',422);
  await call(url,point,visitor,'PATCH',403);
  await call(url,null,visitor,'DELETE',403);
  await call(url,{name:'老街展板',sources:[source]},auth,'PATCH');
  await call('/api/workspace/focus',{buildingId:key},auth);
  assert.equal((await call(ask,{question:'介绍一下老街展板'})).matchedBuildings[0].id,key);
  assert.equal((await call('/api/craft/generate',{buildingId:key},auth)).project.buildingId,key);
  await call(url,null,auth,'DELETE');
  restart();
  assert.equal((await call('/api/workspace')).workspace.buildingId,null);
  assert.equal((await call(ask,{buildingId:key,question:'介绍'})).unverified,true);
  assert(!(await call('/api/heritage/sources')).sources.some(s=>s.buildingId===key));
  await call(sites+'/bagong',{sources:[source],name:'巴公房子档案'},auth,'PATCH');
  assert.equal((await call(ask,{question:'介绍巴公房子档案'})).sources.length,1);
  await call(sites+'/bagong',null,auth,'DELETE');
  assert.equal((await call(sites)).buildings[0].name.zh,'巴公房子');
});

test('报名与首次核销群通知不含个人信息，签到表按场次隔离并防公式注入',async t=>{
  const {call}=fixture(t,{ENTERPRISE_ADMIN_PIN:'9265',ENTERPRISE_ALLOW_LAN_WEBHOOK:'1'});
  const auth=bearer((await call(ent+'login',{pin:'9265'})).token);
  const received=[];
  const sink=http.createServer(async(req,res)=>{
    const chunks=[];
    for await(const chunk of req)chunks.push(chunk);
    received.push(JSON.parse(Buffer.concat(chunks)));
    res.end('{}');
  });
  t.mock.method(http,'request',(url,options,callback)=>{
    assert.equal(url.href,'http://localhost/notify');
    return request({...options,agent:undefined,path:url.pathname,createConnection(){
      const [client,peer]=duplexPair();
      sink.emit('connection',peer);
      return client;
    }},callback);
  });
  await call(ent+'webhooks',{url:'http://localhost/notify',channel:'custom'},auth);
  const [first,second]=(await call(events)).activities;
  const a=events+'/'+first.id;
  const reg={name:'=1+2',contact:'\u200b@SUM(2,3)',consent:true};
  const ticket=await call(a+'/register',reg,visitor);
  await call(a+'/register',reg,visitor,'POST',409);
  const code={ticketCode:ticket.ticketCode};
  await call(a+'/checkin',code,auth);
  assert((await call(a+'/checkin',code,auth)).alreadyCheckedIn);
  await call(a+'/registrations.csv',null,curator,'GET',403);
  const csv=await call(a+'/registrations.csv',null,auth);
  assert.match(csv.headers['content-type'],/^text\/csv; charset=utf-8/);
  assert.equal(csv.raw.subarray(0,3).toString('hex'),'efbbbf');
  const record=parseCsv(csv.raw.toString()).rows.find(r=>r.票码===ticket.ticketCode);
  assert.equal(record.姓名,"'"+reg.name);
  assert.equal(record.联系方式,"'"+reg.contact);
  assert.equal(record.签到状态,'已核销入场');
  assert(record.核销时间);
  assert(!(await call(events+'/'+second.id+'/registrations.csv',null,auth)).raw.includes(ticket.ticketCode));
  assert.deepEqual(received.map(r=>r.event),['registration_created','checkin_updated']);
  for(const text of [reg.name,reg.contact,ticket.ticketCode])assert(!JSON.stringify(received).includes(text));
  const logs=(await call(ent+'webhooks/logs',null,auth)).logs;
  assert.equal(logs.length,2);
  assert(logs.every(l=>l.ok));
});

test('正式营业清理演示记录、保留或清除目录，恢复原件、报名、日志并拒绝损坏备份',async t=>{
  const {call,restart,dir}=fixture(t,{ENTERPRISE_LOCK:'1',ENTERPRISE_API_TOKEN:'test-backup-key'});
  const auth=bearer('test-backup-key');
  const {building}=await call(sites,point,auth);
  await call(ask,{buildingId:building.id,question:'介绍'});
  const {activities}=await call(events,null,auth);
  const a=events+'/'+activities[0].id;
  const row=(await call('/api/compliance/ledger',null,auth)).ledger[0];
  const original='/api/compliance/vault/'+row.id+'/download';
  const bytes=(await call(original,null,auth)).raw;
  const {raw,headers,...backup}=await call(ent+'backup',null,auth);
  assert(!raw.includes('test-backup-key'));
  assert.equal(backup.appId,'T04');
  await call(ent+'go-live',{confirm:false},auth,'POST',422);
  const live=await call(ent+'go-live',{confirm:true},auth);
  assert(fs.existsSync(path.join(dir,'backups',live.backup)));
  restart();
  assert.equal((await call(events)).activities.length,0);
  assert.equal((await call(sites)).buildings.length,13);
  assert.equal((await call('/api/heritage/qa-log',null,auth)).entries.length,0);
  await call(ent+'go-live',{confirm:true,keepCatalog:false},auth);
  assert.equal((await call(sites)).buildings.length,12);
  await call(ent+'restore',{backup},auth);
  restart();
  assert.deepEqual((await call(a,null,auth)).activity.registrations,activities[0].registrations);
  assert.deepEqual((await call(original,null,auth)).raw,bytes);
  assert.equal((await call('/api/heritage/qa-log',null,auth)).entries.length,1);
  assert.equal((await call(sites)).buildings.at(-1).id,building.id);
  await call(ent+'restore',{...backup,sha256:'broken'},auth,'POST',422);
  delete backup.sha256;
  backup.data.vault[row.id]='AAAA';
  await call(ent+'restore',backup,auth,'POST',422);
  assert.deepEqual((await call(original,null,auth)).raw,bytes);
});

test('静态 JSON 和可下载部署配置与本地一致',async t=>{
  const {call}=fixture(t);
  assert((await call('/audio/manifest.json')).items);
  assert((await call(room+'/manifest.json')).name);
  const kit=await call(ent+'deploy-kit');
  assert.equal(kit.port,8904);
  for(const name of ['Dockerfile','docker-compose.yml','.env.example','start-enterprise.sh']){
    assert.equal(kit.files[name],fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
    assert.match(kit.files[name],/moyi-t04/);
    assert.match(kit.files[name],/8904/);
  }
});
