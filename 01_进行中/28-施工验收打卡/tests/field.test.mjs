import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {startServer,authed,login,MANAGER} from './helpers.mjs'
import {Store} from '../lib/store.mjs'
const image='data:image/png;base64,'+readFileSync(new URL('../public/img/brand-logo.png',import.meta.url)).toString('base64')
const post=body=>({method:'POST',body})
async function create(s){
  const crewCode=randomUUID(),managerCode=randomUUID()
  const data={name:'测试内部项目',site:'现场一',managerCode,crewCode,requestKey:randomUUID(),points:[{name:'主画面',zone:'主会场'},{name:'立牌'}]}
  const issue=async info=>{
    const response=await fetch(s.base+'/saig26/run/28/~room/api/projects',{headers:{'Content-Type':'application/json'},method:'POST',body:JSON.stringify(info)})
    return {status:response.status,...await response.json()}
  }
  const auth=await issue(data)
  assert.equal(auth.status,201)
  assert.equal((await issue(data)).pid,auth.pid)
  assert.equal((await issue({...data,site:'现场二'})).status,409)
  const pid=auth.pid,root='/saig26/run/28/~room/api/projects/'+pid
  const role={projectId:pid,role:'crew',crew:'TB-01'}
  assert.equal((await login(s.base,{...role,sample:true})).status,401)
  assert.equal((await login(s.base,{...role,accessCode:managerCode})).status,401)
  const worker=await login(s.base,{...role,accessCode:crewCode})
  const staff=authed(s.base,auth.token),crew=authed(s.base,worker.token)
  return {pid,root,staff,crew,worker}
}

test('内部项目与练习隔离，照片仅项目内，重复请求与换图、签认、退出及重启',async t=>{
  const s=await startServer();t.after(s.close)
  const {pid,root,staff,crew,worker}=await create(s)
  const sample=authed(s.base,(await login(s.base,MANAGER)).token)
  assert.doesNotMatch(JSON.stringify((await staff('/api/meta')).body),/测试内部项目/)
  const point=root+'/points/A01',c=root+'/checkins'
  assert.equal((await sample(point)).status,403)
  assert.equal((await staff(c,post({pointId:'A01',image}))).status,403)
  assert.equal((await crew(c,post({pointId:'A01',simulate:'ok'}))).status,409)
  assert.equal((await sample('/api/projects/P28-JA/checkins',post({pointId:'S01',image}))).status,409)
  for(const path of ['/progress','/audit','/progress.csv'])assert.equal((await crew(root+path)).status,403)
  for(const path of ['/reference','/review','/signoff'])assert.equal((await crew(point+path,post({image}))).status,403)
  assert.equal((await staff(root+'/reset',post({}))).status,403)
  const request={pointId:'A01',idempotencyKey:randomUUID(),image,selfCheck:{item0:true,item1:true}}
  const [one,two]=await Promise.all([crew(c,post(request)),crew(c,post(request))])
  assert.equal(one.status,201)
  const row=one.body.checkin
  assert.equal(row.id,two.body.checkin.id)
  assert.equal(one.body.status,'missing')
  assert.equal((await staff(point+'/reference',post({image}))).status,409)
  assert.equal((await crew(c,post({...request,remark:'修改'}))).status,409)
  assert.equal((await sample('/api/photos/'+row.photoId)).status,403)
  assert.equal((await staff('/api/photos/'+row.photoId)).status,200)
  assert.equal((await staff(root+'/approval',post({required:true}))).status,200)
  assert.equal((await staff(root+'/approval',post({required:false}))).status,409)
  const confirm={checkinId:row.id,operator:'测试员',note:'仅限测试',confirmed:true}
  assert.equal((await staff(point+'/signoff',post(confirm))).status,409)
  const review=await staff(point+'/review',post({...confirm,action:'approve'}))
  assert.equal(review.status,200)
  assert.equal(review.body.progress.summary.signedOff,0)
  assert.equal((await staff(point+'/signoff',post({...confirm,confirmed:false}))).status,409)
  const sign=await staff(point+'/signoff',post(confirm))
  assert.equal(sign.body.signedOff,true)
  assert.equal((await staff(point+'/signoff',post(confirm))).body.signoff.id,sign.body.signoff.id)
  assert.equal(new Store(s.dataDir).progress(pid).summary.signedOff,1)
  assert.equal((await crew(c,post({...request,idempotencyKey:randomUUID(),previousId:'other'}))).status,409)
  const updated=await crew(c,post({...request,idempotencyKey:randomUUID(),previousId:row.id}))
  assert.equal(updated.body.summary.signedOff,0)
  assert.equal(updated.body.status,'mismatch')
  assert.equal((await staff(point+'/signoff',post(confirm))).status,409)
  assert.equal((await staff(point+'/review',post({...confirm,checkinId:updated.body.checkin.id,action:'approve'}))).status,409)
  const again=new Store(s.dataDir)
  assert.equal(again.progress(pid).summary.signedOff,0)
  assert.ok(again.timeline(pid,'A01').some(x=>x.kind==='signoff'&&!x.current))
  assert.equal(again.db.projects[pid].checkins.length,2)
  assert.equal((await crew('/api/logout',post({}))).status,200)
  assert.equal((await crew(point)).status,403)
  assert.equal(new Store(s.dataDir).verify(worker.token),null)
})

test('作业单导入保留实测值，班组无权复核，现场初审隔离并禁止代签',async t=>{
  const s=await startServer();t.after(s.close)
  const {pid,root,staff,crew}=await create(s)
  const sample=authed(s.base,(await login(s.base,MANAGER)).token)
  const plan={points:[{id:'P01',name:'入口',size:'待测'},{id:'P02',name:'活动墙',size:'长 5 米，宽 2.8 米'}]}
  assert.equal((await staff(root+'/import-plan',post(plan))).status,200)
  const list=(await crew(root+'/points')).body.points
  assert.deepEqual(list.map(v=>v.size),['待测','长 5 米，宽 2.8 米'])
  const path='/api/ai/judge',body={projectId:pid,pointId:'P01',idempotencyKey:randomUUID(),defectDescription:'需要补拍'}
  assert.equal((await crew(path,post(body))).status,403)
  assert.equal((await sample(path,post(body))).status,403)
  const rec=(await staff(path,post(body))).body
  assert.ok(rec.id)
  assert.equal(rec.id,(await staff(path,post(body))).body.id)
  assert.equal((await staff(path+'ments')).body.total,1)
  assert.equal((await sample(path+'ments')).body.total,0)
  assert.equal((await crew(path+'ments')).status,403)
  assert.equal((await staff(path+'/override',post({id:rec.id,operator:'测试员',reason:'尝试替签',override_decision:' HUMAN_SIGNED_APPROVED '}))).status,409)
  assert.equal((await staff(root+'/progress')).body.summary.signedOff,0)
  assert.doesNotMatch((await staff(root+'/progress.csv')).body,/data:image|ph_|[a-f0-9]{64}|undefined/)
})
