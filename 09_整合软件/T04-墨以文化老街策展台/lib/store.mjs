import fs from 'node:fs';
import os from 'node:os';
import { publishedCatalog } from './editions.mjs';
import { initialFlow } from './workflow.mjs';
import { catalog, customBuilding } from './heritage.mjs';
import path from 'node:path';
import { check, find, id, now, root, sha } from './common.mjs';

function writable(dir) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const probe=path.join(dir,id('.probe'));
  fs.writeFileSync(probe,'',{flag:'wx',mode:0o600});
  fs.unlinkSync(probe);
  return dir;
}
function storage(dir) {
  try {return writable(dir);} catch(e) {
    if(!['EROFS','EACCES','EPERM'].includes(e.code))throw e;
    return writable(path.join(os.tmpdir(),'t04-'+sha(path.resolve(dir)).slice(0,24)));
  }
}
const files={flow:'workflow.json',customBuildings:'custom-buildings.json',workspace:'workspace.json',projects:'craft-projects.json',activities:'activities.json',
  ledger:'compliance-ledger.jsonl',qa:'qa-log.jsonl',audits:'judge-audit.jsonl'};
const logs=['ledger','qa','audits'];
export const defaultDir=()=>process.env.T04_DATA_DIR||process.env.DATA_DIR||path.join(root,'data','runtime');
export function openStore(dir=defaultDir(),heartbeatMs=15000) {
  const base=storage(dir), file=name=>path.join(base,name);
  for(const sub of ['vault','registrations','craft-art'])fs.mkdirSync(file(sub),{recursive:true,mode:0o700});
  const live=new Map();
  const read=name=>fs.readFileSync(file(name),'utf8');
  function write(name,value) {
    const dest=file(name),temp=dest+'.tmp';
    fs.writeFileSync(temp,typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value),{mode:0o600});
    fs.renameSync(temp,dest);
  }
  const data={};
  for(const [k,name] of Object.entries(files)){
    if(fs.existsSync(file(name)))data[k]=logs.includes(k)?read(name).split('\n').filter(Boolean).map(s=>JSON.parse(s)):JSON.parse(read(name));
    else data[k]=k==='workspace'?null:k==='flow'?initialFlow():[];
  }
  // 工作区焦点缺失时保留既有档案，不能按首次启动清空登记。
  if(!data.workspace && (data.activities.length||data.projects.length||data.ledger.length||data.qa.length)){
    const focus=data.activities[0];
    save('workspace',{revision:1,updatedAt:now(),activityId:focus?.id??null,
      buildingId:focus?.buildingIds[0]??null,craftProjectId:data.projects[0]?.id??null,
      assetId:data.ledger.at(-1)?.id??null});
  }
  function save(key,value) {
    write(files[key],value);
    data[key]=value;
  }
  function append(key,entry) {
    fs.appendFileSync(file(files[key]),JSON.stringify(entry)+'\n',{mode:0o600});
    data[key].push(entry);
  }
  const regFile=key=>`registrations/${find(data.activities,key).id}.json`;
  function registrations(key){return JSON.parse(read(regFile(key)));}
  function saveRegistrations(key,record){write(regFile(key),record);}
  function vault(row,bytes) {
    check(/^asset-[\da-f-]+$/.test(row.id));
    const name='vault/'+row.id;
    if(bytes)write(name,bytes);
    else {
      const buf=fs.readFileSync(file(name));
      check(sha(buf)===row.sha256,'存档校验失败，暂停使用',409);
      return buf;
    }
  }
  function craftArt(name,bytes) {
    check(typeof name==='string'&&/^[a-zA-Z0-9._-]{4,120}\.(?:png|jpe?g)$/.test(name),'图稿名称无效',400);
    const rel='craft-art/'+name;
    if(bytes) {
      write(rel,bytes);
      return rel;
    }
    const full=file(rel);
    return fs.existsSync(full)?fs.readFileSync(full):null;
  }
  function ticket(row) {
    return {activityId:row.activityId,ticketCode:row.ticketCode,checkedIn:row.checkedIn,
      checkedInAt:row.checkedInAt,status:row.checkedIn?'已核销入场':'待核销'};
  }
  function workspace(visitor) {
    const {revision,buildingId,activityId,updatedAt}=data.workspace;
    return visitor?{revision,buildingId,activityId,updatedAt}:data.workspace;
  }
  function send(res,type,payload) {
    if(res.destroyed||res.writableEnded)return;
    if(res.writableLength>128*1024)return res.destroy();
    res.write(`event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`);
  }
  function stream(res,isVisitor) {
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform',
      'X-Accel-Buffering':'no','Connection':'keep-alive'});
    live.set(res,isVisitor);
    send(res,'connected',workspace(isVisitor()));
    const timer=setInterval(()=>send(res,'heartbeat',{revision:data.workspace.revision,at:now()}),heartbeatMs);
    timer.unref();
    res.once('close',()=>{clearInterval(timer);live.delete(res);});
  }
  function change(type,detail={},patch={}) {
    const revision=data.workspace.revision+1;
    save('workspace',{...data.workspace,...patch,revision,updatedAt:now()});
    for(const [res,isVisitor] of live){
      const visitor=isVisitor();
      if(type!=='workspace_updated'){
        if(!visitor)send(res,type,{revision,...detail});
        else if(type==='catalog_published')send(res,type,{revision,buildingId:detail.buildingId});
        else if(['activity_updated','registration_created','checkin_updated'].includes(type)){
          const {activityId,remaining}=detail;
          send(res,type,{revision,activityId,remaining});
        }
      }
      send(res,'workspace_updated',workspace(visitor));
    }
  }
  function reset() {
    const revision=data.workspace?.revision||0;
    // 只清本工作区创建的登记和缓存，审计记录在演示重置后仍保留。
    for(const row of data.ledger)if(/^asset-[\da-f-]+$/.test(row.id))fs.rmSync(file('vault/'+row.id),{force:true});
    for(const a of data.activities)fs.rmSync(file(regFile(a.id)),{force:true});
    if(fs.existsSync(file('craft-art'))){
      for(const f of fs.readdirSync(file('craft-art')))fs.rmSync(file('craft-art/'+f),{force:true});
    }
    for(const key of ['ledger','qa']){write(files[key],'');data[key]=[];}
    if(!fs.existsSync(file(files.audits)))write(files.audits,'');
    save('flow',{...data.flow,actions:[]});
    save('projects',[]);save('activities',[]);
    data.workspace={revision,buildingId:null,activityId:null,craftProjectId:null,assetId:null};
  }
  function backup() {
    return {...data,
      registrations:Object.fromEntries(data.activities.map(a=>[a.id,registrations(a.id)])),
      vault:Object.fromEntries(data.ledger.map(r=>[r.id,vault(r).toString('base64')]))};
  }
  function goLive({keepCatalog}) {
    reset();
    if(!keepCatalog){save('customBuildings',[]);save('flow',{...data.flow,editions:[]});}
    write(files.audits,'');data.audits=[];
    change('workspace_updated');
  }
  function restore(snapshot) {
    // 在替换任何文件之前，检查文件标识、报名归属、原件摘要及展陈出处。
    const valid=condition=>check(condition,'备份业务数据不完整或不匹配',422);
    valid(snapshot?.workspace&&Number.isSafeInteger(snapshot.workspace.revision));
    for(const key of Object.keys(files))if(!['workspace','flow'].includes(key))valid(Array.isArray(snapshot[key]));
    const flow=snapshot.flow??initialFlow();
    valid(Array.isArray(flow.actions)&&Array.isArray(flow.editions)&&typeof flow.requireApproval==='boolean');
    for(const e of flow.editions)for(const v of [e.draft,e.published].filter(Boolean)){
      valid(Array.isArray(v.keys)&&v.keys.length>0&&v.keys.every(k=>typeof k==='string')&&new Set(v.keys).size===v.keys.length);
    }
    const custom=snapshot.customBuildings.map(b=>{
      valid(b?.id);
      return customBuilding(b,b.id);
    });
    valid(new Set(custom.map(b=>b.id)).size===custom.length);
    for(const a of snapshot.activities){
      valid(typeof a?.id==='string'&&/^event-[a-f0-9-]+$/.test(a.id)&&Array.isArray(a.buildingIds)&&Array.isArray(a.approvedAssetIds));
      const record=snapshot.registrations?.[a.id];
      valid(record?.activityId===a.id&&Array.isArray(record.registrations)&&Array.isArray(record.reminders));
      valid(record.registrations.every(r=>r?.activityId===a.id&&typeof r.ticketCode==='string'));
      valid(record.reminders.every(r=>r?.activityId===a.id&&Array.isArray(r.codes)));
    }
    const assets=new Map();
    for(const row of snapshot.ledger){
      valid(typeof row?.id==='string'&&/^asset-[a-f0-9-]+$/.test(row.id)&&typeof snapshot.vault?.[row.id]==='string');
      const bytes=Buffer.from(snapshot.vault[row.id],'base64');
      valid(sha(bytes)===row.sha256);
      assets.set(row.id,bytes);
    }
    valid(snapshot.activities.every(a=>a.approvedAssetIds.every(k=>assets.has(k))));
    const oldActivities=data.activities,oldLedger=data.ledger;
    for(const row of snapshot.ledger)vault(row,assets.get(row.id));
    for(const a of snapshot.activities)write('registrations/'+a.id+'.json',snapshot.registrations[a.id]);
    save('customBuildings',custom);save('flow',flow);
    for(const key of ['projects','activities'])save(key,snapshot[key]);
    for(const key of logs){
      write(files[key],snapshot[key].map(row=>JSON.stringify(row)+'\n').join(''));
      data[key]=snapshot[key];
    }
    data.workspace={...snapshot.workspace,revision:Math.max(data.workspace.revision,snapshot.workspace.revision)};
    change('workspace_updated');
    for(const row of oldLedger)if(!assets.has(row.id))fs.rmSync(file('vault/'+row.id),{force:true});
    for(const a of oldActivities)if(!data.activities.some(x=>x.id===a.id))fs.rmSync(file('registrations/'+a.id+'.json'),{force:true});
  }
  return {data,get buildings(){return publishedCatalog(catalog(data.customBuildings), data.flow.editions);},
    save,append,registrations,saveRegistrations,ticket,vault,craftArt,workspace,stream,change,reset,backup,goLive,restore};
}
