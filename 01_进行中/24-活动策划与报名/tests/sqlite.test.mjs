import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ActivityStore} from '../src/store.mjs';
import {batch,dbPath} from '../sqlite-store.mjs';

async function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'event-sql-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=new ActivityStore(dir);
  const activity=await store.createActivity({
    title:'模拟手作体验',dateText:'周六下午三点',location:'模拟工作室',capacity:5,preferLocal:true,
  },{draft:false,env:{}});
  return {dir,store,id:activity.id};
}

test('三个独立进程争抢五个名额，新进程重开后票号、名单和审计一一对应',async t=>{
  const {dir,id}=await fixture(t);
  const worker=`
    import {ActivityStore} from './src/store.mjs';
    const [dir,id,group]=process.argv.slice(1), store=new ActivityStore(dir);
    const ok=[];
    for(let n=1;n<=4;n++){
      for(let tries=0;tries<10;tries++) {
        try {
          const row=await store.submitRegistration(id,{name:'虚拟来宾'+group+n,contact:'test-'+group+n,consentCurrentActivityOnly:true});
          ok.push(row.registration.ticketCode);
          break;
        } catch(e) {
          if(e.code==='CAPACITY_FULL')break;
          if(e.code!=='STORE_CONFLICT'||tries===9)throw e;
        }
      }
    }
    console.log(JSON.stringify(ok));
  `;
  const results=await Promise.all(['A','B','C'].map(group=>
    promisify(execFile)(process.execPath,['--input-type=module','-e',worker,dir,id,group],{cwd:new URL('../',import.meta.url)})));
  const receipts=results.flatMap(r=>JSON.parse(r.stdout));
  const restarted=new ActivityStore(dir);
  const {registrations}=await restarted.getScopedBucket(id);
  assert.equal(receipts.length,5);
  assert.equal(new Set(receipts).size,5);
  assert.deepEqual(registrations.map(r=>r.ticketCode).sort(),receipts.sort());
  assert.equal((await restarted.listAuditLogs(id)).filter(x=>x.code==='REGISTRATION_ACCEPTED').length,5);
});

test('登记审计中断时不占用名额，不生成孤立电子票',async t=>{
  const {dir,store,id}=await fixture(t);
  batch(dbPath(dir),[{sql:"CREATE TRIGGER stop_audit BEFORE UPDATE ON documents WHEN NEW.name='audit.json' BEGIN SELECT RAISE(ABORT,'test'); END"}],{write:true});
  await assert.rejects(()=>store.submitRegistration(id,{name:'虚拟来宾',contact:'test-rollback',consentCurrentActivityOnly:true}));
  assert.equal((await new ActivityStore(dir).getScopedBucket(id)).registrations.length,0);
});

test('独立工单实例共用审批、在途保护与回执，失败重试不会重复执行',async t=>{
  const {workOrders}=await import('../src/work-order.mjs');
  const {dir}=await fixture(t);
  const a=workOrders(dir), b=workOrders(dir);
  await a.policy({method:'POST'},async()=>({requireApproval:true}));
  assert.equal(b.requiresApproval(),true);
  let release,executions=0;
  const req={headers:{'idempotency-key':'isolated-unit'}};
  const input={count:1};
  const action={run:async()=>{executions++;await new Promise(r=>{release=r});return {ref:'receipt',data:'stored'}},restore:id=>id};
  const approval=await b.once(req,'operation',input,action);
  assert.equal(approval.pending,true);
  req.headers['x-approval-id']=approval.approvalId;
  const saved=a.once(req,'operation',input,action);
  await assert.rejects(b.once(req,'operation',input,action),{status:409});
  release();assert.equal(await saved,'stored');
  assert.equal(await workOrders(dir).once(req,'operation',input,action),'receipt');
  await assert.rejects(b.once(req,'operation',{count:2},action),{status:409});
  assert.equal(executions,1);
  req.headers['idempotency-key']='retry-unit';
  await assert.rejects(a.once(req,'operation',input,{routine:false,run:async()=>{throw Error('失败')}}),/失败/);
  assert.equal(await b.once(req,'operation',input,{routine:false,run:async()=>({data:'retry',ref:'next'})}),'retry');
});
