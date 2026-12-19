import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {handler,persistent} from '../server.mjs'
import {once} from 'node:events'
import {randomInt,randomUUID} from 'node:crypto'

async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'cafe-test-'))
  let now=Date.parse('2026-12-14T07:00:00+08:00'),server
  async function start(){
    if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}
    server=createServer(handler(persistent(dir,()=>now)))
    server.listen(0,'127.0.0.1');await once(server,'listening')
  }
  await start()
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  async function call(path,body,token,status=200,key=randomUUID()){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method:body===undefined?'GET':'POST',body:JSON.stringify(body),
      headers:{'Content-Type':'application/json','Idempotency-Key':key,...(token?{Authorization:'Bearer '+token}:{})}})
    const text=await res.text()
    assert.equal(res.status,status,path+' '+text.slice(0,96))
    return /json/.test(res.headers.get('content-type'))?JSON.parse(text):text
  }
  const pin=String(randomInt(100000,999999))
  const login=async id=>(await call('enterprise/login',{id,pin})).token
  await call('enterprise/lock-mode',{enabled:true,adminPin:pin})
  const admin=await login()
  async function member(id) {
    await call('enterprise/staff',{id:String(id),name:'虚拟同胞'+id,role:'partner',pin},admin)
    return login(String(id))
  }
  return {call,login,admin,member,start,advance:ms=>now+=ms}
}
test('换班须本人发起、接班人答复、店长审批，角色隔离，重启重放不二次排班',async t=>{
  const {call,login,admin,member,start}=await fixture(t)
  await call('state?role=manager',undefined,null,401)
  const a=await member(1)
  const mine=await call('state?role=manager',undefined,a)
  assert.deepEqual(mine.employees.map(e=>e.id),[1])
  await call('state?role=partner&emp=2',undefined,a,403)
  await call('export/payroll.csv',undefined,a,403)
  await call('export/schedule.ics?employeeId=2',undefined,a,403)
  await call('command',{text:'执行请假',execute:true},a,403)
  const slot=mine.slots.find(s=>mine.alternatives[s.id]?.length)
  assert.ok(slot)
  const to=mine.alternatives[slot.id][0].id,b=await member(to)
  const body={type:'swap',employeeId:1,shiftId:slot.id,shiftDate:slot.day,targetEmployeeId:to,reason:'个人安排'}
  await call('leave-requests',body,b,403)
  await call('leave-requests',body,admin,403)
  const idem=randomUUID()
  const request=await call('leave-requests',body,a,200,idem)
  assert.deepEqual(await call('leave-requests',body,a,200,idem),request)
  await call('leave-requests',{...body,reason:'需要休息'},a,409,idem)
  const path='leave-requests/'+request.id
  assert.equal((await call('leave-requests',undefined,b)).requests[0].reason,undefined)
  await call(path+'/respond',{accept:true},a,403)
  await call(path+'/decide',{decision:'approved'},admin,409)
  await call(path+'/respond',{accept:true},b)
  await call(path+'/decide',{decision:'approved'},a,403)
  const key=randomUUID()
  const ok=await call(path+'/decide',{decision:'approved'},admin,200,key)
  assert.deepEqual(ok.assignments,[{shiftId:slot.id,employeeId:to}])
  const state=await call('state',undefined,admin)
  assert.equal(state.stats.conflicts,0)
  await start()
  const again=await login()
  assert.equal((await call(path+'/decide',{decision:'approved'},again,200,key)).id,ok.id)
  const loaded=await call('state',undefined,again)
  assert.equal(loaded.revision,state.revision)
  assert.equal(loaded.slots.find(s=>s.id===slot.id).employeeId,to)
  assert.equal(loaded.slots.find(s=>s.id===slot.id).confirmed,true)
  const cal=await call('export/schedule.ics',undefined,await login(String(to)))
  assert.match(cal,/BEGIN:VCALENDAR\r\n/)
  assert.ok(cal.includes('UID:cafe34-'+slot.day+'-'+slot.id+'@'))
  assert.ok(cal.split('\r\n').every(x=>Buffer.byteLength(x)<=75))
})
test('婉拒和驳回保持原班表，审批请假只调整所选班次，已结束班次不可补确认',async t=>{
  const {call,admin,member,advance}=await fixture(t)
  const a=await member(1),mine=await call('state',undefined,a)
  const s=mine.slots.find(s=>mine.alternatives[s.id]?.length)
  const to=mine.alternatives[s.id][0].id,b=await member(to)
  const leave={type:'leave',employeeId:1,shiftId:s.id,shiftDate:s.day,reason:'需要休息'}
  const swap=await call('leave-requests',{...leave,type:'swap',targetEmployeeId:to},a)
  await call('leave-requests/'+swap.id+'/respond',{accept:false},b)
  await call('leave-requests/'+swap.id+'/decide',{decision:'approved'},admin,409)
  const declined=await call('leave-requests',leave,a)
  await call('leave-requests/'+declined.id+'/decide',{decision:'rejected'},admin)
  const unchanged=await call('state',undefined,a)
  assert.deepEqual(unchanged.slots,mine.slots)
  const pending=await call('leave-requests',leave,a)
  const done=await call('leave-requests/'+pending.id+'/decide',{decision:'approved'},admin)
  assert.equal(done.assignments.length,1)
  assert.notEqual(done.assignments[0].employeeId,1)
  const after=await call('state',undefined,admin)
  assert.equal(after.stats.conflicts,0)
  const past=mine.slots.find(x=>x.id!==s.id)
  advance(8*86400000)
  await call('shifts/'+past.id+'/confirm',{day:past.day,employeeId:1},a,409)
})
test('正式工时扣除暂停，工资按分结算，重放签退只记一笔，试算不入账',async t=>{
  const {call,advance,admin,member}=await fixture(t)
  const first=(await call('state',undefined,admin)).slots.find(s=>s.start===540&&s.day==='2026-12-14')
  const employeeId=first.employeeId,a=await member(employeeId)
  advance(7200000)
  const session=await call('sessions',{employeeId,shiftId:first.id},a)
  advance(960000)
  const path='sessions/'+session.id
  await call(path+'/pause',{},a)
  advance(300000)
  await call(path+'/resume',{},a)
  advance(840000)
  const key=randomUUID(),end=await call(path+'/finish',{},a,200,key)
  assert.equal(end.effectiveMs,1800000)
  assert.equal(end.amountCents,3000)
  assert.deepEqual(await call(path+'/finish',{},a,200,key),end)
  const csv=await call('export/payroll.csv?month=2026-12',undefined,admin)
  assert.match(csv,/30\.00/)
  assert.equal((await call('state',undefined,admin)).sessions.length,1)
})


test('锁定门店后店长能看培训进度与工时，不能代确认出勤、答题或操作员工计时',async t=>{
  const {call,admin,member,advance}=await fixture(t)
  const before=await call('state',undefined,admin)
  const first=before.slots.find(s=>s.start===540&&s.day==='2026-12-14')
  const employeeId=first.employeeId, a=await member(employeeId)
  const body={day:first.day,employeeId}
  const training={employeeId,courseId:0,answer:before.lessons[0][3]}
  await call('training',training,admin,403)
  await call('shifts/'+first.id+'/confirm?role=partner&emp='+employeeId,body,admin,403)
  const mine=await call('shifts/'+first.id+'/confirm',body,a)
  assert.equal(mine.confirmed,true)
  advance(7200000)
  const start={employeeId,shiftId:first.id}
  await call('sessions',start,admin,403)
  const session=await call('sessions',start,a)
  const path='sessions/'+session.id
  for(const op of ['pause','resume','finish'])await call(path+'/'+op,{},admin,403)
  const check=await call('state',undefined,admin)
  assert.equal(check.sessions.length,1)
  assert.ok(!check.sessions[0].endedAt)
  assert.equal(check.sessions[0].id,session.id)
  advance(60000)
  assert.equal((await call(path+'/finish',{},a)).effectiveMs,60000)
})

