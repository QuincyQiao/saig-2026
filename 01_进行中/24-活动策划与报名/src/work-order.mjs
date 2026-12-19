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
  const actions=new Map(), flights=new Map();
  let requireApproval=false;
  const apply=entry=>{
    if (typeof entry.requireApproval==='boolean') requireApproval=entry.requireApproval;
    else actions.set(entry.key,entry);
  };
  if(fs.existsSync(file))for(const line of fs.readFileSync(file,'utf8').split('\n'))if(line)apply(JSON.parse(line));
  function append(entry) {
    fs.mkdirSync(dir,{recursive:true});
    fs.appendFileSync(file,JSON.stringify({...entry,at:new Date().toISOString()})+'\n',{mode:0o600});
    apply(entry);
  }
  async function policy(req,read) {
    if(req.method==='POST') {
      const body=await read(req);
      if(typeof body.requireApproval!=='boolean') fail('请明确是否需要人工审批',422);
      if(requireApproval!==body.requireApproval)append({requireApproval:body.requireApproval});
    }else if(req.method!=='GET')fail('不支持该操作',405);
    return {ok:true,requireApproval};
  }
  async function once(req,scope,body,{routine=true,run,restore}) {
    const raw=req.headers['idempotency-key'];
    const strict=requireApproval&&routine;
    if(!raw&&!strict)return (await run()).data;
    if(typeof raw!=='string'||!/^[a-zA-Z0-9._:-]{8,128}$/.test(raw))fail('请使用有效的操作凭据',422);
    const key=digest(scope+'\n'+raw),hash=digest(JSON.stringify(body,ordered));
    const prev=actions.get(key),flight=flights.get(key);
    if((prev&&prev.hash!==hash)||(flight&&flight.hash!==hash))fail('提交内容已变化，请重新确认');
    if(prev?.done)return restore(prev.ref);
    if(flight)return flight.promise;
    if(strict||prev?.approvalId) {
      if(!prev)append({key,hash,approvalId:randomUUID()});
      const {approvalId}=actions.get(key);
      if(req.headers['x-approval-id']!==approvalId)return {ok:true,pending:true,approvalId};
    }
    const promise=Promise.resolve().then(run).then(({ref,data})=>{
      append({key,hash,ref,done:true,approved:Boolean(prev?.approvalId)});
      return data;
    }).finally(()=>flights.delete(key));
    flights.set(key,{hash,promise});
    return promise;
  }
  return {policy,once,requiresApproval:()=>requireApproval};
}
