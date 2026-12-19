import { SqlState } from '../sqlite-store.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

const digest = s => createHash('sha256').update(s).digest('hex');
const fail = (message,status=409) => {throw Object.assign(Error(message),{status,statusCode:status})};
const ordered = (_,v)=>v && typeof v==='object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v;

// Per-installation receipts contain digests and business references only.
// The caller authenticates the role, scopes the resource and validates mandatory consent first.
export function workOrders(dir) {
  const file=path.join(dir,'work-orders.jsonl');
  const db=new SqlState(path.join(dir,'work-orders'));
  const flights=new Map();
  if(!db.read()) {
    const initial={requireApproval:false,actions:[]}, actions=new Map();
    if(fs.existsSync(file)){
      for(const line of fs.readFileSync(file,'utf8').split('\n').filter(Boolean)){
        const entry=JSON.parse(line);
        if(typeof entry.requireApproval==='boolean')initial.requireApproval=entry.requireApproval;
        else actions.set(entry.key,entry);
      }
      initial.actions=[...actions.values()];
    }
    try{db.write(initial,0);}catch(e){if(e.code!=='STORE_CONFLICT')throw e;}
  }
  const requiresApproval=()=>db.read().requireApproval;
  async function policy(req,read) {
    if(req.method==='POST') {
      const body=await read(req);
      if(typeof body.requireApproval!=='boolean') fail('请明确是否需要人工审批',422);
      db.update(s=>{s.requireApproval=body.requireApproval;});
    }else if(req.method!=='GET')fail('不支持该操作',405);
    return {ok:true,requireApproval:requiresApproval()};
  }
  async function once(req,scope,body,{routine=true,run,restore}) {
    const raw=req.headers['idempotency-key'];
    if(!raw&&(!routine||!requiresApproval()))return (await run()).data;
    if(typeof raw!=='string'||!/^[a-zA-Z0-9._:-]{8,128}$/.test(raw))fail('请使用有效的操作凭据',422);
    const key=digest(scope+'\n'+raw),hash=digest(JSON.stringify(body,ordered));
    const flight=flights.get(key);
    if(flight){
      if(flight.hash!==hash)fail('提交内容已变化，请重新确认');
      return flight.promise;
    }
    // Reserve the operation before calling any generator, notifier or mutation.
    // A different process cannot spend the same approval a second time.
    const decision=db.update(s=>{
      let row=s.actions.find(x=>x.key===key);
      if(row&&row.hash!==hash)fail('提交内容已变化，请重新确认');
      if(row?.done)return {done:true,ref:row.ref};
      if(row?.running)fail('此操作正在处理，请核对原工单后再试');
      if(!row){row={key,hash};s.actions.push(row);}
      if(routine&&s.requireApproval&&!row.approvalId)row.approvalId=randomUUID();
      if(row.approvalId&&req.headers['x-approval-id']!==row.approvalId)
        return {ok:true,pending:true,approvalId:row.approvalId};
      row.at=new Date().toISOString();
      row.running=true;
      return {start:true};
    });
    if(decision.done)return restore(decision.ref);
    if(!decision.start)return decision;
    const promise=Promise.resolve().then(run).then(({ref,data})=>{
      db.update(s=>{
        const row=s.actions.find(x=>x.key===key);
        Object.assign(row,{ref,done:true,running:false,approved:Boolean(row.approvalId)});
      });
      return data;
    },error=>{
      db.update(s=>{
        const row=s.actions.find(x=>x.key===key);
        if(row.approvalId)row.running=false;
        else s.actions=s.actions.filter(x=>x.key!==key);
      });
      throw error;
    }).finally(()=>flights.delete(key));
    flights.set(key,{hash,promise});
    return promise;
  }
  return {policy,once,requiresApproval};
}
