import { mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, openSync, closeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import { profiles, opening } from './students.mjs';
import { check, integer, safe } from './common.mjs';
import { recalculate, review, seedHistory } from './credit.mjs';
import { create, quote, accept, confirm, deliver } from './orders.mjs';
import { confirmReceipt, due, refund, ledger } from './escrow.mjs';
import { validate, emit } from './a2a.mjs';

export const replayed=Symbol('replayed');
function upgrade(s) {
  s.limits.dailyAcceptLimit ??= 10;
  s.limits.welcomePoints ??= opening;
  s.openingPoints ??= opening;
  s.inviteCodes ??= [];
  s.freezeLog ??= [];
  s.disputes ??= s.orders.filter(o=>o.dispute).map(o=>({
    id:o.dispute.judgmentId,orderId:o.id,reason:'历史争议',createdAt:o.dispute.at,
    status:o.status==='DISPUTED'?'open':'resolved'
  }));
  return s;
}
function initial(limits) {
  const students=profiles();
  const s=upgrade({version:1,revision:1,students,history:[],orders:[],ledger:[],
    limits:limits ?? {singleLimit:50,dailyLimit:200,timeoutSeconds:1800},rulings:{},approvals:[],probes:[],judgments:[],overrides:[]});
  if (limits) {
    s.openingPoints=limits.welcomePoints;
    for (const p of students) p.account.available=s.openingPoints;
    return s;
  }
  s.history=seedHistory(students);
  recalculate(s);
  for (const done of [true,false]) {
    const task=done?{category:'带饭',item:'鸡腿饭',destination:'桂园公共区',buildingNo:1,budget:8,mode:'fixed'}:
      {category:'快递',item:'快递',destination:'梅园公共区',buildingNo:2,budget:10,mode:'max'};
    const o=create(s,'p01',{...task,deadline:'12:30',defaults:[],parser:'sample'},done?'demo-done':'demo-pending');
    const requester={role:'requester',actor:o.requesterId};
    const helper={role:'helper',actor:o.rounds[0].candidates[0].id};
    const display=task.destination;
    o.locations[helper.actor]=display;
    const approval={id:'A-'+o.id,ownerId:'p01',orderId:o.id,from:helper.actor,action:'location',at:o.createdAt,
      status:'APPROVED',display,resolvedAt:o.createdAt};
    s.approvals.push(approval);
    emit(o,'privacy.decision','p01',helper.actor,{action:'location',approved:true,display});
    quote(s,o);
    accept(s,o,helper,{confirmed:true});
    confirm(s,o,requester,{confirmed:true});
    deliver(o,helper);
    if (done) {
      confirmReceipt(s,o);
      review(o,'requester',{stars:5,tags:['准时'],comment:'交接很顺利'});
      review(o,'helper',{stars:4,tags:['好沟通']});
    }
  }
  recalculate(s);
  return s;
}
function valid(s,checkMessages=false) {
  integer(s.limits.singleLimit,1,50);
  integer(s.limits.dailyLimit,1,10000);
  integer(s.limits.timeoutSeconds,1,604800);
  integer(s.limits.dailyAcceptLimit,1,1000);
  integer(s.limits.welcomePoints,0,10000);
  integer(s.openingPoints,0,10000);
  if (checkMessages) {
    for(const field of ['orders','students','history','ledger','approvals','probes','judgments','overrides','disputes','inviteCodes','freezeLog'])
      check(Array.isArray(s[field]),'存档缺少记录');
    for(const code of s.inviteCodes) {
      safe(code.orgName,80);
      integer(code.uses,0,integer(code.maxUses,1,100000));
    }
    for(const d of s.disputes) {
      safe(d.reason,300);
      if (d.note) safe(d.note,300);
      if (d.status==='open') check(s.orders.some(o=>o.id===d.orderId && o.status==='DISPUTED' && o.dispute.judgmentId===d.id),'争议状态无效');
    }
    for(const entry of s.freezeLog) safe(entry.reason,160);
  }
  if (s.version!==1 || s.students.length!==24 || s.students.some((p,i)=>p.id!=='p'+String(i+1).padStart(2,'0')) ||
    !ledger(s).balanced || s.orders.some(o=>
      !Number.isInteger(o.task.budget) || o.task.budget<1 || o.task.budget>50 ||
      (o.deal && (!Number.isInteger(o.deal.points) || o.deal.points<1 || o.deal.points>o.task.budget)) ||
      ![o.escrow.frozen,o.escrow.released,o.escrow.refunded].every(n=>Number.isInteger(n) && n>=0) ||
      o.escrow.frozen+o.escrow.released+o.escrow.refunded!==o.task.budget ||
      (checkMessages && !o.messages.every((m,i)=>validate(m) && m.seq===i+1 && m.trace_id===o.traceId && m.order_id===o.id))))
    throw new Error('存档或账本校验失败');
}
function writable(dir) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const probe=join(dir,'.write-'+randomUUID());
  closeSync(openSync(probe,'wx',0o600));
  unlinkSync(probe);
  return dir;
}
function storage(dir) {
  try {return writable(dir);}
  catch (err) {
    if (!['EROFS','EPERM','EACCES','ENOTDIR','EEXIST'].includes(err.code)) throw err;
    const hash=createHash('sha256').update(dir).digest('hex').slice(0,20);
    return writable(join(tmpdir(),'t02-'+hash));
  }
}
function commit(file,state) {
  const tmp=file+'.'+randomUUID()+'.tmp';
  try {
    writeFileSync(tmp,JSON.stringify(state),{flag:'wx',mode:0o600,flush:true});
    renameSync(tmp,file);
  } finally {
    try {unlinkSync(tmp);} catch(err) { if (err.code!=='ENOENT') throw err; }
  }
}
export const defaultDataDir=()=>process.env.T02_DATA_DIR || process.env.DATA_DIR || fileURLToPath(new URL('../data/runtime/',import.meta.url));
export function openStore({dataDir=defaultDataDir(),onChange=()=>{}}={}) {
  const file=join(storage(resolve(dataDir)),'state.json');
  let state;
  try {
    state=upgrade(JSON.parse(readFileSync(file,'utf8')));
    valid(state,true);
    recalculate(state);
  } catch(err) {
    if (err.code!=='ENOENT') throw err;
    state=initial();
    valid(state,true);
    commit(file,state);
  }
  let tail=Promise.resolve();
  function save(draft) {
    draft.revision++;
    valid(draft);
    commit(file,draft);
    state=draft;
    onChange(state);
  }
  function expire() {
    if (!state.orders.some(due)) return;
    const draft=structuredClone(state);
    for(const o of draft.orders.filter(due)) refund(draft,o);
    recalculate(draft);
    save(draft);
  }
  expire();
  function write(action,replace) {
    const next=tail.then(async()=>{
      expire();
      if (!action && !replace) return;
      const draft=replace?replace(state):structuredClone(state);
      draft.revision=state.revision;
      const result=await action?.(draft);
      if(result?.[replayed])return {...result[replayed],revision:state.revision,replayed:true};
      recalculate(draft);
      save(draft);
      return {...result,revision:draft.revision};
    });
    tail=next.catch(()=>{});
    return next;
  }
  function restore(data) {
    return write(null,()=>{
      try {
        const restored=upgrade(structuredClone(data));
        delete restored.relay;
        delete restored.receipts;
        valid(restored,true);
        recalculate(restored);
        return restored;
      } catch { check(false,'存档或账本校验失败'); }
    });
  }
  function reset({keepCatalog}) {
    return write(null,s=>{
      const next=initial({...s.limits});
      if (keepCatalog) next.inviteCodes=s.inviteCodes;
      return next;
    });
  }
  return {read:()=>state,write,restore,reset,sweep:()=>state.orders.some(due)?write():Promise.resolve(),idle:()=>tail};
}
