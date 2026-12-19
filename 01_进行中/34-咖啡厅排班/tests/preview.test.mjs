import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {createService} from '../service.mjs'
import {resolveCommand,personalCommand} from '../assistant.mjs'
import {assign,seed} from '../scheduling.mjs'

const clock=()=>Date.parse('2026-12-16T08:45:00+08:00'),day='2026-12-16'
async function model(t,data){
  const seen=[]
  const s=createServer(async(req,res)=>{
    let raw='';for await(const chunk of req)raw+=chunk
    seen.push(JSON.parse(raw))
    res.end(JSON.stringify({ok:true,data}))
  })
  s.listen(0,'127.0.0.1');await once(s,'listening')
  t.after(()=>{s.closeAllConnections();s.close()})
  return {seen,env:{SAIG_AI_WORK_URL:'http://127.0.0.1:'+s.address().port}}
}

test('模型声称已执行、用户说先别改、日期说错或未指明对象都不能代替授权',async t=>{
  const service=createService({clock}),runtime={role:'manager',service}
  const original=service.commandContext(day)
  const slot=original.slots.find(s=>s.day===day&&s.period===1&&s.employeeId)
  const data={op:'substitute',weekday:2,period:1,employeeId:slot.employeeId,employeeName:slot.employeeName,execute:true,reply:'已为您安排并执行替班。'}
  const {env}=await model(t,data)
  const text='周三下午'+slot.employeeName+'临时有事请假，请安排替补'
  for(const args of [{text},{text:text+'，先别改',execute:true},{text:'周三下午的伙伴临时有事请假，请安排替补',execute:true},{text:text.replace('周三','周四'),execute:true}]){
    const res=await resolveCommand(args,env,fetch,runtime)
    assert.equal(res.executed,false)
    assert.match(res.reply,/班表未改/)
    assert.doesNotMatch(res.reply,/已为您安排/)
    assert.deepEqual(service.commandContext(day).slots,original.slots)
  }
  data.op='fill'
  const r=await resolveCommand({text:'如果周三下午人手不够，可以先补齐吗？',execute:true},env,fetch,runtime)
  assert.equal(r.executed,false)
  assert.deepEqual(service.commandContext(day).slots,original.slots)
  const offline=await resolveCommand({text},{SAIG_AI_OFFLINE:'1'},fetch,runtime)
  assert.equal(offline.source,'local');assert.equal(offline.targetShiftId,slot.id)
  assert.equal(offline.executed,false)
})

test('补岗预览不改班，提交时核对相同人选；过期建议不能覆盖别人的操作',()=>{
  const s=createService({clock})
  const slot=s('GET','/api/state').slots.find(s=>s.day===day&&s.start===780&&s.employeeId)
  const leave='/api/shifts/'+slot.id+'/leave'
  assert.throws(()=>s('POST',leave,{day,employeeId:slot.employeeId,expectedReplacement:-1}),/已变化/)
  s('POST',leave,{day,employeeId:slot.employeeId,autoFill:false})
  const before=s('GET','/api/state'),opts={day,period:1}
  const plan=s('POST','/api/fill/preview',opts)
  assert.equal(plan.changes.length,1)
  assert.equal(s('GET','/api/state').revision,before.revision)
  const expected=plan.changes.map(r=>[r.shiftId,r.employeeId])
  const result=s('POST','/api/fill',{...opts,expected})
  assert.equal(result.filled,1)
  assert.deepEqual(result.changes,plan.changes)
  assert.throws(()=>s('POST','/api/fill',{...opts,expected}),/已变化/)
  assert.throws(()=>s('POST','/api/fill/preview?role=partner&emp=3',opts),/同胞端/)
})

test('个人口语按本人范围解释，不传班表、不接受全店动作和模型自作主张签退',async t=>{
  const data={op:'mine',employeeId:8,offset:5,execute:true}
  const {env,seen}=await model(t,data)
  const res=await personalCommand({text:'明天什么时候轮到我呀'},env)
  assert.equal(res.offset,1)
  assert.equal(res.employeeId,undefined)
  assert.doesNotMatch(JSON.stringify(seen),/employees|slots|employeeId/)
  data.op='fill'
  await assert.rejects(personalCommand({text:'安排一下这周大家的班'},env),/本人/)
  data.op='finish'
  assert.equal((await personalCommand({text:'如果现在签退会怎样'},env)).op,'reply')
  assert.equal((await personalCommand({text:'我可以结束这次计时啦'},env)).requiresConfirmation,true)
})

test('周工时上限和连续工作天数既用于评估也用于自动补位',()=>{
  const db=seed(clock()),e=db.employees[0]
  db.employees=[e]
  e.skills=[0,1,2];e.windows=[{days:[0,1,2,3,4,5,6],start:480,end:1260}]
  const slots=Array.from({length:7},(_,i)=>({id:i+1,day:'2026-12-'+(14+i),start:540,end:720,employeeId:i===6?null:e.id,excluded:[],robot:0}))
  assign(db,slots,[slots[6]])
  assert.equal(slots[6].employeeId,null)
  slots[0].employeeId=null
  slots.push({...slots[1],start:780,end:960,id:8})
  assign(db,slots,[slots[6]])
  assert.equal(slots[6].employeeId,null)
})

test('店长可以选择非首位候选人，校验不合格或被替换的不能落盘',()=>{
  const s=createService({clock}),db=s('GET','/api/state')
  const options=db.slots.filter(v=>v.day===day&&v.start===780&&v.employeeId)
    .map(v=>s.analyzeSubstitute({day,period:1,employeeId:v.employeeId}).plans[0])
  const plan=options.find(v=>v?.candidates?.length>1)
  assert.ok(plan)
  const employeeId=plan.currentEmployee.id, url='/api/shifts/'+plan.shiftId+'/leave'
  assert.throws(()=>s('POST',url,{day,employeeId,expectedReplacement:employeeId}),/已变化/)
  const picked=plan.candidates[1].id
  const res=s('POST',url,{day,employeeId,expectedReplacement:picked})
  assert.equal(res.employeeId,picked)
  assert.throws(()=>s('POST',url,{day,employeeId,expectedReplacement:plan.candidates[0].id}),/已调整/)
})

test('询问明天下午谁能替班，即使推理返回看班表也应比较实际候选且不执行',async t=>{
  const service=createService({clock}),runtime={role:'manager',service}
  const original=service.commandContext(day).slots
  const data={op:'today',robot:2,offset:0,employeeId:10,execute:true}
  const {env}=await model(t,data)
  const text='如果明天下午缺人谁能替班，先别改'
  const expected=service.analyzeSubstitute({day:'2026-12-17',period:1})
  for(const op of ['today','reply','fill','substitute']){
    data.op=op
    const r=await resolveCommand({text,execute:true},env,fetch,runtime)
    assert.equal(r.executed,false)
    assert.equal(r.op,'substitute')
    assert.deepEqual(r.plans,expected.plans)
    assert.match(r.reply,/班表未改/)
    const plan=r.plans.find(p=>p.candidates.length)
    assert.ok(plan)
    for(const e of plan.candidates.slice(0,2))assert.ok(r.reply.includes(e.name+'接班后当天 '+e.afterDayHours+' 小时'))
    assert.deepEqual(service.commandContext(day).slots,original)
  }
})
