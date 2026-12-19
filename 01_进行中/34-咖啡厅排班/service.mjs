import {createHash} from 'node:crypto'
import {Problem, check, seed, robots, periods, lessons, approved, review, localDate, daysOf, weekOf, weekday,
  periodIndex, explanation, trained, ensure, audit, locked, add, assign, fits, startMs, endMs, midnight,
  LIMITS, VERDICTS, severity, redline, maskText, judgeSchedule, inspect} from './scheduling.mjs'
import {judgeWithAI} from './lib/ai-judge-client.mjs'
import {exportMonth} from './lib/cafe-exports.mjs'

import {centsFor,clockText,hourlyCents} from './public/billing.mjs'

function csv(db) {
  const stamp=ms=>new Date(ms+28800000).toISOString().slice(0,23).replace('T',' ')
  const rows=[['记录号','类型','虚拟演示员工','岗位','签到（北京时间）','签退（北京时间）','有效毫秒','有效时长','时薪（元）','正式金额（元）','模拟试算（元）','结算方式']]
  for(const t of db.sessions) if(t.endedAt){
    const amount=(t.amountCents/100).toFixed(2)
    rows.push([t.id,t.shiftId?'正式':'模拟',find(db.employees,t.employeeId).name,robots[t.robot]??'练习',
      stamp(t.startedAt),stamp(t.endedAt),t.effectiveMs,clockText(t.effectiveMs),(t.hourlyCents/100).toFixed(2),
      t.shiftId?amount:'',t.shiftId?'':amount,t.automatic?'自动':'主动'])
  }
  return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
}
function fields(body, ...allowed) {
  check(body && typeof body==='object' && !Array.isArray(body) && Object.keys(body).every(k=>allowed.includes(k)),
    '仅允许指定字段，不能录入个人资料')
}
function find(items,id) {
  const item=items.find(t=>t.id===id)
  check(item,'记录不存在',404)
  return item
}
function course(id) {
  check(Number.isInteger(id) && id>=0 && id<lessons.length,'课程不存在')
}
export function duration(t,at) {
  let result=0,last=t.startedAt
  for(const [a,b] of t.segments) {
    const until=b??at
    check(Number.isSafeInteger(a) && a>=last && Number.isSafeInteger(until) && until>=a &&
      until<=at && until<=t.limit,'计时异常，无法结算',409)
    result+=until-a
    last=until
  }
  check(at>=t.startedAt && at<=t.limit && result<=10800000 && result>=0,'工时超出班次上限',409)
  return result
}
function transition(t,op,at) {
  check(!t.endedAt && at>=t.updatedAt && at<=t.limit,'已结算或时间戳异常',409)
  const segment=t.segments.at(-1)
  const running=segment[1]===null
  const effectiveMs=duration(t,at)
  if(op==='resume') {
    check(!running,'已在计时',409)
    t.segments.push([at,null])
  } else {
    if(op==='pause') check(running,'已暂停',409)
    if(running) segment[1]=at
    if(op!=='pause') {
      // 60 points / hour, rounded once to the nearest hundredth.
      Object.assign(t,{endedAt:at,effectiveMs,hourlyCents,amountCents:centsFor(effectiveMs),points:Math.round(effectiveMs/600)/100,automatic:op==='expire'})
    }
  }
  t.updatedAt=at
}
function begin(db,b,now) {
  fields(b,'employeeId','shiftId','practice')
  const e=find(db.employees,b.employeeId)
  check(trained(e),'请先完成全部三门岗前培训',409)
  check(!db.sessions.some(t=>t.employeeId===e.id && !t.endedAt),'已有进行中的计时',409)
  let limit=now+10800000,shiftId=null,robot=null
  if(b.practice===true) {
    check(b.shiftId===undefined,'练习不能绑定正式班次')
  } else {
    check(b.practice===undefined||b.practice===false,'请指定有效模式')
    const slots=ensure(db,localDate(now))
    const s=slots.find(t=>t.id===b.shiftId)
    check(s && s.employeeId===e.id && now>=startMs(s) && now<endMs(s) && !locked(db,s) &&
      audit(db,slots).conflicts===0,'不在本人可签到的班次内，或该班次已结算',409)
    shiftId=s.id
    robot=s.robot
    limit=endMs(s)
  }
  const t={id:db.next++,employeeId:e.id,shiftId,robot,startedAt:now,updatedAt:now,limit,segments:[[now,null]],endedAt:null}
  db.sessions.push(t)
  return t
}


// ===== AI 排班护栏裁决：请求校验、线上/本地双通道、自动执行与人工覆写留痕 =====
const JUDGE_MAX=100
function judgeRequest(body,today) {
  fields(body,'mode','day','shiftId','employeeId','swaps','note','auto_execute','override')
  const mode=body.mode??'audit'
  check(['audit','swap','absence'].includes(mode),'评估类型仅支持 audit、swap、absence')
  const day=body.day??today
  midnight(day)
  const id=v=>v===undefined||(Number.isSafeInteger(v)&&v>0)
  check(id(body.shiftId)&&id(body.employeeId),'班次或虚拟员工编号无效')
  check(body.auto_execute===undefined||typeof body.auto_execute==='boolean','auto_execute 须为布尔值')
  check(body.note===undefined||(typeof body.note==='string'&&body.note.length<=120),'备注最多 120 字')
  check(mode==='swap'||body.swaps===undefined,'仅调班评估可提交 swaps')
  let swaps
  if(mode==='swap'){
    swaps=body.swaps??[{shiftId:body.shiftId,employeeId:body.employeeId}]
    check(Array.isArray(swaps)&&swaps.length>=1&&swaps.length<=12&&swaps.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&
      Object.keys(x).every(k=>['shiftId','employeeId'].includes(k))&&Number.isSafeInteger(x.shiftId)&&Number.isSafeInteger(x.employeeId)),
      '请提供待评估的调班：班次编号与接班的虚拟员工编号')
    check(new Set(swaps.map(x=>x.shiftId)).size===swaps.length,'同一班次只能提交一次调班')
    swaps=swaps.map(({shiftId,employeeId})=>({shiftId,employeeId}))
  }
  if(mode==='absence')check(body.employeeId!==undefined||body.shiftId!==undefined,'请指定缺勤的同胞或班次')
  const input={mode,day}
  if(mode!=='swap'&&body.shiftId!==undefined)input.shiftId=body.shiftId
  if(mode!=='swap'&&body.employeeId!==undefined)input.employeeId=body.employeeId
  if(swaps)input.swaps=swaps
  if(body.note?.trim())input.note=body.note.trim()
  return input
}
function overrideEntry(o,from,now) {
  check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>['decision','reason'].includes(k)),'覆写仅允许 decision 与 reason')
  check(Object.hasOwn(VERDICTS,o.decision),'覆写结论无效')
  check(typeof o.reason==='string'&&o.reason.trim().length>=2&&o.reason.length<=120,'请填写 2–120 字的覆写理由')
  check(!redline(o.reason).flags.length,'覆写理由触及隐私或尊重红线，请改用规范表述',422)
  return {at:now,from,to:o.decision,reason:o.reason.trim(),operator:'值班店长（人工覆写）'}
}
function applyOverride(rec,o,now) {
  const entry=overrideEntry(o,rec.final_decision,now)
  rec.overrides=[...(rec.overrides??[]),entry]
  rec.final_decision=entry.to
  rec.final_label='人工覆写：'+VERDICTS[entry.to].replace('AI 裁决：','')
  rec.overridden=true
  rec.needs_human_review=false
  return rec
}
function remoteBrief(db,input,local) {
  const ids=new Set([input.employeeId,...(input.swaps??[]).map(x=>x.employeeId),
    ...local.recommended_swaps.flatMap(x=>[x.from?.id,x.to?.id])].filter(Boolean))
  return {
    input:{...input,findings:{decision:local.decision,risk_flags:local.risk_flags,evidence:local.evidence,
      recommended_swaps:local.recommended_swaps.map(x=>({slot:x.slot,from:x.from?.name??null,to:x.to?.name??null,score:x.score}))}},
    context:{limits:LIMITS,verdicts:Object.keys(VERDICTS),robots,
      rules:['仅能排在本人可工作时段内','三门岗前培训全部打卡且具备岗位认证才能上岗','每班≤3 小时、班间≥60 分钟、单日≤6 小时、单周≤20 小时',
        '统一尊称残疾人同胞，不使用真实员工信息','模型只能收紧本地硬约束结论，不能放宽'],
      roster:db.employees.filter(e=>ids.has(e.id)).map(e=>({name:e.name,trained:trained(e),skills:e.skills.map(i=>robots[i]),
        windows:e.windows.map(w=>({days:w.days,start:w.start,end:w.end})),preference:e.preference}))}
  }
}

function eligible(db,slots,s) {
  return db.employees.filter(e=>e.id!==s.employeeId&&inspect(db,slots,e,s).issues.every(i=>i.kind==='soft'||i.kind==='advice'))
    .map(({id,name})=>({id,name}))
}
// 接班人只需知道班次，无需看到申请人的具体原因、账户或工时。
function requestsFor(db,pid) {
  return db.leaveRequests.filter(r=>!pid||r.employeeId===pid||r.targetEmployeeId===pid).map(r=>{
    const {reason,decidedBy,...record}=r
    if(!pid||pid===r.employeeId)record.reason=reason
    if(!pid)record.decidedBy=decidedBy
    record.applicant=find(db.employees,r.employeeId).name
    if(r.targetEmployeeId)record.target=find(db.employees,r.targetEmployeeId).name
    record.times=ensure(db,r.shiftDate).filter(s=>r.shiftIds.includes(s.id)).map(({start,end,robot})=>({start,end,robot}))
    return record
  })
}
function submitLeave(db,body,now,partnerId) {
  fields(body,'employeeId','shiftDate','type','reason','targetEmployeeId','shiftId')
  const {employeeId,shiftDate,type,targetEmployeeId}=body
  check(!partnerId||employeeId===partnerId,'仅可提交本人的申请',403)
  find(db.employees,employeeId)
  midnight(shiftDate)
  check(['leave','swap'].includes(type),'申请类型无效')
  if(type==='swap')check(Number.isSafeInteger(targetEmployeeId),'换班须指定接班人并由其确认')
  if(targetEmployeeId!==undefined) {
    check(type==='swap'&&targetEmployeeId!==employeeId,'请选择其他接班同胞')
    find(db.employees,targetEmployeeId)
  }
  const reason=typeof body.reason==='string'?body.reason.trim():''
  check(reason&&reason.length<=120&&!redline(reason).flags.length&&!reason.includes('@'),
    '请填写 1–120 字的原因，请勿包含个人信息或不尊重的用语')
  check(!db.leaveRequests.some(r=>r.employeeId===employeeId&&r.shiftDate===shiftDate&&r.status==='pending'),
    '该日已有待审批申请',409)
  const slots=ensure(db,shiftDate)
  const shifts=slots.filter(s=>s.day===shiftDate&&s.employeeId===employeeId&&(body.shiftId===undefined||s.id===body.shiftId))
  if(type==='swap')check(shifts.every(s=>eligible(db,slots,s).some(c=>c.id===targetEmployeeId)),'接班人不符合排班要求，请重新选择',409)
  check(shifts.length&&shifts.every(s=>endMs(s)>now&&!locked(db,s)),'当日无可变更班次、已结束或已有签到记录',409)
  const item={id:db.next++,employeeId,shiftDate,type,reason,targetEmployeeId,
    shiftIds:shifts.map(s=>s.id),status:'pending',single:body.shiftId!==undefined,createdAt:now}
  if(type==='swap')item.acceptance='pending'
  db.leaveRequests.unshift(item)
  return item
}

function approveLeave(db,item,now) {
  const {shiftDate,employeeId,targetEmployeeId,shiftIds,type}=item
  const slots=ensure(db,shiftDate)
  const day=slots.filter(s=>s.day===shiftDate)
  if(type==='swap') check(item.acceptance==='accepted'&&targetEmployeeId,'须先由接班人确认',409)
  const shifts=day.filter(s=>s.employeeId===employeeId&&(!item.single||shiftIds.includes(s.id)))
  check(shifts.length===shiftIds.length&&shifts.every(s=>shiftIds.includes(s.id)&&endMs(s)>now&&!locked(db,s)),
    '班次已调整、已结束或已签到，请核对后驳回',409)
  // 按日申请。请假获批后，该日重排也不能把申请人排回其他岗位。
  for(const s of type==='leave'&&!item.single?day:shifts) if(!s.excluded.includes(employeeId)) s.excluded.push(employeeId)
  for(const s of shifts) {
    delete s.confirmed
    s.employeeId=null
    const candidates=db.employees.filter(e=>!targetEmployeeId||e.id===targetEmployeeId)
      .map(e=>({id:e.id,...inspect(db,slots,e,s)}))
      .filter(c=>c.issues.every(i=>i.kind==='soft'||i.kind==='advice'))
      .sort((a,b)=>a.weekly-b.weekly||a.id-b.id)
    check(type==='leave'||candidates.length,'接班人不符合排班要求或暂无可用人选',409)
    s.employeeId=candidates[0]?.id??null
    if(type==='swap'){s.confirmed=true;s.approvedSwap=item.id}
  }
  check(!audit(db,slots).conflicts,'班次调整冲突',409)
  item.assignments=shifts.map(s=>({shiftId:s.id,employeeId:s.employeeId}))
}

export function createService({initial,save=()=>{},reload,clock=Date.now,storage='memory'}={}) {
  let db=initial??seed(clock())
  db.judgements??=[]
  db.judgeSeq??=0
  db.revision??=1
  db.events??=[]
  db.eventSeq??=0
  db.leaveRequests??=[]
  for(const t of db.sessions) if(t.endedAt && t.amountCents==null)
    Object.assign(t,{hourlyCents,amountCents:centsFor(t.effectiveMs)})
  if(!initial&&reload)save(db)
  function commit(next) {
    next.revision=(next.revision??db.revision??0)+1
    try{save(next)}catch(e){if(reload)db=reload();throw e}
    db=next
  }
  // 幂等凭证与本次业务结果一并落盘，重复请求不再触发审批或通知。
  function finish(copy,result,meta) {
    if(meta.receipt) {
      copy.receipts=[{...meta.receipt,result:structuredClone(result)},...(copy.receipts??[])].slice(0,200)
    }
    commit(copy)
    return structuredClone(result)
  }
  function pushEvent(copy,type,summary,meta={}) {
    const ev={id:'E'+String(copy.eventSeq=(copy.eventSeq??0)+1).padStart(4,'0'),at:clock(),type,summary,...meta}
    copy.events=[ev,...(copy.events??[])].slice(0,20)
    return ev
  }
  function findSlot(copy,id,day) {
    if(day!==undefined) {
      const slots=ensure(copy,day)
      const s=find(slots,id)
      check(s.day===day,'日期不符或已有签到记录',409)
      return {slots,s}
    }
    for(const slots of Object.values(copy.weeks)) {
      const s=slots.find(t=>t.id===id)
      if(s) return {slots,s}
    }
    const slots=ensure(copy,localDate(clock()))
    return {slots,s:find(slots,id)}
  }
  // 预览与执行共用同一次排班算法。调用方只拿到人选与依据，不能指定未通过校验的人选。
  function planFill(copy,day,period,now,interactive) {
    check(period===undefined||[0,1,2].includes(period),'请选择早班、午班或晚班')
    const slots=ensure(copy,day)
    const targets=slots.filter(s=>s.day===day && (period===undefined||periodIndex(s)===period)
      && s.employeeId===null && !locked(copy,s) && (!interactive||endMs(s)>now))
    assign(copy,slots,targets)
    const changes=targets.map(s=>({shiftId:s.id,day:s.day,start:s.start,end:s.end,robot:s.robot,employeeId:s.employeeId,
      name:copy.employees.find(e=>e.id===s.employeeId)?.name??'',reason:explanation(copy,slots,s)}))
    const filled=changes.filter(s=>s.employeeId).length
    return {filled,remaining:changes.length-filled,changes,reasons:changes.map(s=>s.reason),stats:audit(copy,slots)}
  }
  function request(method,path,body={},meta={}) {
    const url=new URL(path,'http://localhost')
    const route=url.pathname
    const role=url.searchParams.get('role')||''
    const empParam=Number(url.searchParams.get('emp'))
    const empId=Number.isInteger(empParam)&&empParam>=1&&empParam<=db.employees.length?empParam:null
    const isPartner=role==='partner'
    if(isPartner&&!empId&&method!=='GET')throw new Problem(403,'请先选择本人账号')
    const personal=/^\/api\/(?:training|sessions(?:\/\d+\/(?:pause|resume|finish))?|shifts\/\d+\/confirm)$/.test(route)
    if(meta.commercialMode&&method==='POST'&&personal&&!isPartner)
      throw new Problem(403,'培训打卡、确认出勤与上下岗计时须由员工本人操作')
    const now=clock()
    if(method==='GET' && route==='/api/health') return {ok:true,service:'inclusive-cafe-shift',app:'cafe34-voice',
      aiSocket:Boolean(process.env.SAIG_AI_SOCKET),aiMode:process.env.SAIG_AI_OFFLINE==='1'?'offline':(process.env.SAIG_AI_SOCKET||process.env.SAIG_AI_WORK_URL)?'socket':'local',
      judge:'./api/ai/judge',verdicts:Object.keys(VERDICTS),limits:LIMITS,storage,judgements:db.judgements.length,
      overrides:db.judgements.filter(j=>j.overridden).length,employees:db.employees.length,
      revision:db.revision,events:(db.events??[]).slice(0,20),now}
    check(Number.isSafeInteger(now)&&now>0,'服务端时钟异常',409)
    let copy=structuredClone(db)
    let expired=false
    for(const t of copy.sessions) if(!t.endedAt && t.limit<=now) {
      transition(t,'expire',t.limit)
      const emp=copy.employees.find(e=>e.id===t.employeeId)
      if(emp) pushEvent(copy,'expire',`${emp.name} 班次到期自动结算（${clockText(t.effectiveMs)}）`,{employeeId:t.employeeId,shiftId:t.shiftId})
      expired=true
    }
    if(expired) {commit(copy); copy=structuredClone(db)}
    if(method==='GET' && route==='/api/settlement.csv') {
      check(!isPartner,'同胞端不可导出全员工时台账',403)
      return csv(copy)
    }
    const today=localDate(now)
    if(method==='GET'&&['/api/export/payroll.csv','/api/export/schedule.ics'].includes(route)) {
      const payroll=route.endsWith('.csv')
      check(!isPartner||!payroll,'同胞端不可导出薪资汇总',403)
      return exportMonth(copy,now,url.searchParams,payroll,isPartner?(empId??1):null,
        Number(meta.subsidyCents??0))
    }
    if(route==='/api/leave-requests') {
      const partnerId=isPartner?(empId??1):null
      if(method==='GET') return {ok:true,requests:requestsFor(copy,partnerId)}
      if(method==='POST') {
        if(meta.commercialMode)check(isPartner,'须由本人发起申请',403)
        const item=submitLeave(copy,body,now,partnerId)
        pushEvent(copy,'leave_pending',item.shiftDate+' '+(item.type==='swap'?'换班':'请假')+'申请待审批',{employeeId:item.employeeId})
        if(item.targetEmployeeId)pushEvent(copy,'swap_invited',item.shiftDate+' 有换班邀请，等待您确认',{employeeId:item.targetEmployeeId})
        return finish(copy,item,meta)
      }
    }
    const response=route.match(/^\/api\/leave-requests\/(\d+)\/respond$/)
    if(method==='POST'&&response) {
      fields(body,'accept')
      check(typeof body.accept==='boolean','请明确同意或拒绝本次接班')
      const item=find(copy.leaveRequests,Number(response[1]))
      check(isPartner&&item.targetEmployeeId===empId,'仅受邀接班人可答复',403)
      check(item.status==='pending'&&item.acceptance==='pending','该邀请已处理',409)
      if(body.accept) {
        const slots=ensure(copy,item.shiftDate)
        for(const id of item.shiftIds) {
          const s=find(slots,id)
          check(s.employeeId===item.employeeId&&!locked(copy,s)&&endMs(s)>now&&eligible(copy,slots,s).some(c=>c.id===empId),
            '排班已变化，暂时不能接班',409)
        }
      }
      item.acceptance=body.accept?'accepted':'declined'
      item.respondedAt=now
      if(!body.accept) Object.assign(item,{status:'rejected',decidedAt:now})
      pushEvent(copy,'swap_answered',item.shiftDate+(body.accept?' 接班人已同意，待店长审批':' 接班人已婉拒，原班次保留'),{employeeId:item.employeeId,requestId:item.id})
      return finish(copy,{id:item.id,status:item.status,acceptance:item.acceptance},meta)
    }
    const decision=route.match(/^\/api\/leave-requests\/(\d+)\/decide$/)
    if(method==='POST'&&decision) {
      check(!isPartner,'仅店长可审批',403)
      fields(body,'decision','status')
      const status=body.decision??body.status
      check(['approved','rejected'].includes(status)&&Object.keys(body).length===1,'请选择通过或驳回')
      const item=find(copy.leaveRequests,Number(decision[1]))
      check(item.status==='pending','该申请已审批',409)
      if(status==='approved') approveLeave(copy,item,now)
      Object.assign(item,{status,decidedAt:now,decidedBy:meta.staffId??'manager'})
      const action=item.type==='swap'?'换班':'请假'
      pushEvent(copy,'leave_'+status,item.shiftDate+' '+action+'申请已'+(status==='approved'?'通过':'驳回'),
        {employeeId:item.employeeId,requestId:item.id})
      for(const a of item.assignments??[]) if(a.employeeId) {
        pushEvent(copy,'shift_assigned',item.shiftDate+' 有新的接班安排，请核对班次',a)
      }
      return finish(copy,item,meta)
    }
    if(method==='GET' && route==='/api/state') {
      const date=url.searchParams.get('date')??url.searchParams.get('day')??today
      const fresh=!copy.weeks[weekOf(date)]
      const slots=ensure(copy,date)
      if(fresh) commit(copy)
      const {employees,sessions,announcement,tips,revision,events}=copy
      if(isPartner) {
        const pid=empId??1
        const myEmp=employees.filter(e=>e.id===pid)
        const mySlots=slots.filter(s=>s.employeeId===pid)
        const mySessions=sessions.filter(t=>t.employeeId===pid)
        const myEvents=(events??[]).filter(ev=>ev.employeeId===pid||ev.toEmployeeId===pid||ev.fromEmployeeId===pid)
        return structuredClone({now,today,days:daysOf(date),slots:mySlots,
          stats:{conflicts:0,vacant:0,total:mySlots.length,confirmed:mySlots.filter(s=>s.confirmed).length},
          requests:requestsFor(copy,pid),
          alternatives:Object.fromEntries(mySlots.filter(s=>!locked(copy,s)&&endMs(s)>now).map(s=>[s.id,eligible(copy,slots,s)])),
          employees:myEmp,sessions:mySessions,announcement,tips,robots,periods,lessons,approved,
          verdicts:VERDICTS,judgement:null,revision,events:myEvents.slice(0,20)})
      }
      return structuredClone({now,today,days:daysOf(date),slots,stats:audit(copy,slots),employees,sessions,requests:requestsFor(copy,null),
        announcement,tips,robots,periods,lessons,approved,verdicts:VERDICTS,judgement:copy.judgements[0]??null,
        revision,events:(events??[]).slice(0,20)})
    }
    if(method==='GET' && route==='/api/ai/judgements') {
      check(!isPartner,'同胞端无权查看全局裁决记录',403)
      return structuredClone({judgements:copy.judgements.slice(0,50),verdicts:VERDICTS})
    }
    const judged=route.match(/^\/api\/ai\/judgements\/(J\d{1,8})$/)
    if(method==='GET' && judged) {
      check(!isPartner,'同胞端无权查看全局裁决详情',403)
      return structuredClone(find(copy.judgements,judged[1]))
    }
    fields(body,...['employeeId','courseId','answer','day','scope','robot','start','end','text','shiftId','practice','period','autoFill','expected','expectedReplacement'])
    const match=route.match(/^\/api\/(employees|lessons|shifts|sessions)\/(\d+)(?:\/(note|leave|confirm|pause|resume|finish))?$/)
    const id=Number(match?.[2]), op=match?.[3], resource=match?.[1]
    if(isPartner) {
      const allowedPartner=(method==='POST'&&route==='/api/training')||(method==='POST'&&route==='/api/sessions')||
        (method==='POST'&&resource==='sessions'&&['pause','resume','finish'].includes(op))||
        (method==='POST'&&resource==='shifts'&&['confirm','leave'].includes(op))
      check(allowedPartner,'同胞端仅可执行本人培训、出勤确认、请假与上岗打卡操作',403)
    }
    let result={ok:true}
    if(method==='POST' && route==='/api/training') {
      fields(body,'employeeId','courseId','answer')
      if(isPartner && empId) check(body.employeeId===empId,'只能操作本人微课打卡',403)
      const e=find(copy.employees,body.employeeId), k=body.courseId
      course(k)
      check(body.answer===lessons[k][3],'请重新阅读微课后再试')
      e.training[k]??=now
      pushEvent(copy,'training',`${e.name} 已完成「${lessons[k][0]}」微课打卡`,{employeeId:e.id})
      result=e
    } else if(method==='POST' && route==='/api/sessions') {
      if(isPartner && empId) check(body.employeeId===empId,'只能操作本人上岗打卡',403)
      result=begin(copy,body,now)
      const e=find(copy.employees,result.employeeId)
      pushEvent(copy,'checkin',`${e.name} 已${result.shiftId?robots[result.robot]+'正式签到':'开始模拟上岗'}`,{employeeId:e.id,shiftId:result.shiftId})
    } else if(method==='POST' && resource==='sessions' && ['pause','resume','finish'].includes(op)) {
      fields(body)
      result=find(copy.sessions,id)
      if(isPartner && empId) check(result.employeeId===empId,'只能操作本人上岗计时',403)
      transition(result,op,now)
      if(op==='finish') {
        const e=find(copy.employees,result.employeeId)
        pushEvent(copy,'checkout',`${e.name} 已下岗结算（${clockText(result.effectiveMs)}）`,{employeeId:e.id,shiftId:result.shiftId})
      }
    } else if(method==='PUT' && route==='/api/announcement') {
      fields(body,'text')
      copy.announcement=review('announcement',body.text)
      pushEvent(copy,'announcement','店长已更新排班公告')
    } else if(method==='PUT' && resource==='employees' && op==='note') {
      fields(body,'text')
      const e=find(copy.employees,id)
      e.note=review('note',body.text)
    } else if(method==='PUT' && resource==='lessons' && !op) {
      fields(body,'text')
      course(id)
      copy.tips[id]=review('lesson',body.text)
    } else if(method==='POST' && (route==='/api/fill'||route==='/api/fill/preview')) {
      fields(body,'day','period','expected')
      const {day,period}=body
      result=planFill(copy,day,period,now,meta.interactive)
      if(route==='/api/fill/preview')return result
      if(body.expected!==undefined)
        check(JSON.stringify(body.expected)===JSON.stringify(result.changes.map(s=>[s.shiftId,s.employeeId])),
          '班表或候选已变化，请重新预览后补岗',409)
      pushEvent(copy,'fill','已核对 '+day+' '+(period!==undefined?periods[period]:'')+'空位，已补 '+result.filled+' 班，待补 '+result.remaining+' 班')
    } else if(method==='POST' && route==='/api/schedule') {
      fields(body,'day','scope')
      check(['day','week'].includes(body.scope),'请选择周或日')
      const slots=ensure(copy,body.day)
      const targets=slots.filter(s=>(body.scope==='week'||s.day===body.day) && !locked(copy,s) &&
        !s.confirmed&&!copy.leaveRequests.some(r=>r.status==='pending'&&r.shiftIds.includes(s.id))&&(!meta.interactive||endMs(s)>now))
      const prev=new Map(targets.map(s=>[s.id,s.employeeId]))
      assign(copy,slots,targets)
      for(const s of targets) if(s.employeeId!==prev.get(s.id)) delete s.confirmed
      pushEvent(copy,'schedule',`店长已执行${body.scope==='week'?'本周':body.day+' '}智能排班`)
      result=audit(copy,slots)
    } else if(method==='POST' && route==='/api/shifts') {
      fields(body,'day','start','end','robot')
      result=add(copy,ensure(copy,body.day),body)
      check(!meta.interactive||endMs(result)>now,'该班次已结束，请选择其他时间',409)
      const e=find(copy.employees,result.employeeId)
      pushEvent(copy,'add_shift',`已新增 ${result.day} ${robots[result.robot]}班次并匹配 ${e.name}`,{shiftId:result.id,day:result.day,employeeId:e.id})
    } else if(resource==='shifts' && ((method==='DELETE'&&!op)||(method==='POST'&&['leave','confirm'].includes(op)))) {
      if(op==='leave') fields(body,'day','employeeId','autoFill','expectedReplacement')
      else if(op==='confirm') fields(body,'day','employeeId')
      else fields(body,'day')
      const {slots,s}=findSlot(copy,id,body.day)
      check(!locked(copy,s),'日期不符或已有签到记录',409)
      if(meta.interactive) check(endMs(s)>now,'该班次已结束，无法修改',409)
      if(meta.interactive) {
        check(!copy.leaveRequests.some(r=>r.status==='pending'&&r.shiftIds.includes(id)),'请先处理待审批申请',409)
        if(isPartner&&op==='leave')throw new Problem(403,'请先提交请假申请')
      }
      if(op==='confirm') {
        check(s.employeeId,'当前班次待补岗，无法确认出勤',409)
        check(body.employeeId===undefined||body.employeeId===s.employeeId,'班次已调整，请刷新后核对人选',409)
        if(isPartner && empId) check(s.employeeId===empId,'只能确认本人名下的班次',403)
        if(s.confirmed)return structuredClone(s)
        s.confirmed=true
        const emp=find(copy.employees,s.employeeId)
        pushEvent(copy,'confirm',`${emp.name} 已确认 ${s.day} ${periods[periodIndex(s)]} ${robots[s.robot]}出勤`,{shiftId:s.id,day:s.day,employeeId:s.employeeId})
        result=s
      } else if(op==='leave') {
        check(s.employeeId,'当前班次待补岗',409)
        check(body.employeeId===undefined||body.employeeId===s.employeeId,'班次已调整，请刷新后核对人选',409)
        if(isPartner && empId) check(s.employeeId===empId,'只能为本人名下的班次请假',403)
        check(body.autoFill===undefined||typeof body.autoFill==='boolean','替补选项无效')
        const prevEmp=find(copy.employees,s.employeeId)
        delete s.confirmed
        s.excluded.push(s.employeeId)
        s.employeeId=null
        if(body.autoFill!==false&&Number.isInteger(body.expectedReplacement)){
          check(!isPartner,'请由店长选择接班人',403)
          const pick=copy.employees.find(e=>e.id===body.expectedReplacement)
          check(pick&&fits(pick,s,slots)&&inspect(copy,slots,pick,s).issues.every(i=>i.kind==='soft'||i.kind==='advice'),
            '可接班人已变化，请重新核实后再确认',409)
          s.employeeId=pick.id
        }else if(body.autoFill!==false) assign(copy,slots,[s])
        if(body.expectedReplacement!==undefined)
          check(s.employeeId===body.expectedReplacement,'可接班人已变化，请重新核实后再确认',409)
        if(s.employeeId) {
          const nextEmp=find(copy.employees,s.employeeId)
          pushEvent(copy,'leave_filled',`${prevEmp.name} 刚请假（${s.day} ${periods[periodIndex(s)]} ${robots[s.robot]}），AI 已零冲突补位为 ${nextEmp.name}`,
            {shiftId:s.id,day:s.day,fromEmployeeId:prevEmp.id,toEmployeeId:nextEmp.id,employeeId:prevEmp.id})
        } else {
          pushEvent(copy,'leave_vacant',`${prevEmp.name} 请假（${s.day} ${periods[periodIndex(s)]} ${robots[s.robot]}），${body.autoFill===false?'已保留空位待补岗':'暂无零冲突替补，已留空待协调'}`,
            {shiftId:s.id,day:s.day,employeeId:prevEmp.id})
        }
        result={...s,reason:body.autoFill===false?'已保留空位，可随时用排班助手补岗。':explanation(copy,slots,s)}
      } else slots.splice(slots.indexOf(s),1)
    } else if(route==='/api/employees'||resource==='employees') throw new Problem(422,'演示员工身份固定，不能录入个人资料')
    else throw new Problem(404,'接口不存在')
    return finish(copy,result,meta)
  }
  request.receipt=(actor,key,payload)=>{
    if(!key)return {}
    check(typeof key==='string'&&/^[\w.:-]{1,128}$/.test(key),'请求编号无效')
    const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex')
    const id=hash([actor,key]),digest=hash(payload)
    const prior=db.receipts?.find(x=>x.id===id)
    if(prior){
      check(prior.digest===digest,'相同请求编号不能用于新的操作',409)
      return {previous:structuredClone(prior.result)}
    }
    return {receipt:{id,digest}}
  }
  request.snapshot=()=>structuredClone(db)
  request.partnerId=staff=>{
    const match=db.employees.find(e=>String(e.id)===staff.id)??db.employees.find(e=>e.name===staff.name)
    check(match,'请将企业账号编号或名称与虚拟员工匹配',403)
    return match.id
  }
  // POST /api/ai/judge：红线 → 本地多因子护栏 → 线上模型（只可收紧）→ 可选自动执行 → 审计落盘。
  request.judge=async function judge(body,meta={}) {
    check(meta.role!=='partner','同胞端不可调用店长 AI 排班裁决台',403)
    const started=Date.now(), now=clock()
    check(body&&typeof body==='object'&&!Array.isArray(body),'请求格式错误')
    check(Number.isSafeInteger(now)&&now>0,'服务端时钟异常',409)
    const red=redline(body)
    let input,local,plan=[]
    const before=db
    if(red.flags.length){
      input={mode:['audit','swap','absence'].includes(body.mode)?body.mode:'audit',day:typeof body.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(body.day)?body.day:localDate(now)}
      const note=maskText(body.note)
      if(note)input.note=note
      local={decision:'REDLINE_BLOCKED',verdict_label:VERDICTS.REDLINE_BLOCKED,confidence:Number(red.evidence.length>0),
        reasoning:'请求触及「不使用真实员工信息、尊重每一位残疾人同胞」红线，已拦截，未调用线上模型，原文不落盘。',
        evidence:red.evidence.slice(0,6),risk_flags:red.flags.slice(0,6),
        suggested_action:'删除个人信息或改用统一尊称「残疾人同胞」后重新提交；仅使用虚拟演示员工编号',
        recommended_swaps:[],advisories:[],needs_human_review:true,auto_executed:false,hard_override:true}
    } else {
      input=judgeRequest(body,localDate(now))
      ;({result:local,plan}=judgeSchedule(db,input))
    }
    const brief=red.flags.length?{input:{mode:input.mode},context:{}}:remoteBrief(db,input,local)
    const ai=await judgeWithAI({orderId:'34',scenario:'助残咖啡厅远程上岗排班：能力边界匹配、疲劳护栏与重排裁决',
      input:brief.input,context:brief.context,fallbackJudge:()=>local})
    const remote=ai.model_source!=='local-reasoning-engine'
    const tighter=remote&&Object.hasOwn(VERDICTS,ai.decision)&&local.decision!=='REDLINE_BLOCKED'&&severity(ai.decision)>severity(local.decision)
    const final=tighter?ai.decision:local.decision
    const copy=structuredClone(db)
    let executed=false,applied=[],note=''
    if(input.mode==='swap'&&body.auto_execute===true){
      note='换班评估仅供参考，须本人发起、接班人同意并经店长审批。'
    }else if(body.auto_execute===true&&!red.flags.length&&!tighter&&final!=='REDLINE_BLOCKED'){
      if(db!==before){
        const again=judgeSchedule(db,input)
        plan=again.result.decision===local.decision?again.plan:[]
      }
      const slots=ensure(copy,input.day)
      for(const p of plan){
        const s=slots.find(t=>t.id===p.shiftId)
        if(!s||locked(copy,s)||s.confirmed||copy.leaveRequests.some(r=>r.status==='pending'&&r.shiftIds.includes(s.id))||
          (meta.interactive&&endMs(s)<=now))continue
        for(const x of p.exclude)if(!s.excluded.includes(x))s.excluded.push(x)
        if(s.employeeId===p.employeeId)continue
        delete s.confirmed
        applied.push({shiftId:s.id,from:s.employeeId,to:p.employeeId})
        s.employeeId=p.employeeId
      }
      if(audit(copy,slots).conflicts===0)executed=applied.length>0
      else {
        const fresh=structuredClone(db)
        ensure(fresh,input.day)
        Object.assign(copy,{weeks:fresh.weeks,next:fresh.next})
        applied=[]
        note='重排复核未通过，已回滚，未执行任何改动。'
      }
    } else ensure(copy,input.day)
    const rec={
      id:'J'+String(copy.judgeSeq=(copy.judgeSeq??0)+1).padStart(4,'0'),at:now,mode:input.mode,input,
      ok:true,decision:final,
      verdict_label:final===ai.decision&&remote?ai.verdict_label:VERDICTS[final],
      confidence:final===ai.decision?ai.confidence:local.confidence,coverage:local.coverage,
      reasoning:(remote&&final===ai.decision?ai.reasoning:local.reasoning)+(remote&&ai.decision!==local.decision&&!tighter?'（线上模型结论较宽松，已按本地硬约束复核维持。）':'')+note,
      evidence:local.evidence,
      risk_flags:[...new Set([...local.risk_flags,...(remote&&!red.flags.length?ai.risk_flags:[])])].slice(0,8),
      suggested_action:executed?'已按 AI 推荐自动执行，并通知相关同胞核对新班次':(remote&&final===ai.decision&&ai.suggested_action)||local.suggested_action,
      recommended_swaps:local.recommended_swaps,advisories:local.advisories??[],applied,
      auto_executed:executed,needs_human_review:Boolean(local.needs_human_review||tighter||note),
      model_source:ai.model_source,fallback_used:Boolean(ai.fallback_used),latency_ms:Date.now()-started,
      final_decision:final,final_label:VERDICTS[final],overridden:false,overrides:[]
    }
    if(body.override!==undefined&&!red.flags.length)applyOverride(rec,body.override,now)
    if(executed&&applied.length) pushEvent(copy,'ai_rebalance',`AI 护栏已自动执行 ${applied.length} 项零冲突重排`)
    copy.judgements=[rec,...copy.judgements].slice(0,JUDGE_MAX)
    return finish(copy,rec,meta)
  }
  // POST /api/ai/judge/override：人工一键覆写，追加留痕，原子落盘。
  request.override=function override(body,meta={}) {
    check(meta.role!=='partner','同胞端不可覆写 AI 裁决',403)
    check(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>['judgementId','decision','reason'].includes(k)),'仅允许 judgementId、decision、reason')
    const copy=structuredClone(db)
    const rec=find(copy.judgements,body.judgementId)
    applyOverride(rec,{decision:body.decision,reason:body.reason},clock())
    pushEvent(copy,'ai_override',`店长人工覆写裁决 ${rec.id} 为 ${rec.final_label}`)
    return finish(copy,rec,meta)
  }
  // 只读快照：供共享 AI 排班口语助手读取在岗残疾人同胞能力边界、工时上限与本周排班表
  request.commandContext=function commandContext(targetDate) {
    const now=clock(), today=localDate(now)
    const refDay=typeof targetDate==='string'&&/^\d{4}-\d\d-\d\d$/.test(targetDate)?targetDate:today
    const copy=structuredClone(db)
    const slots=ensure(copy,refDay)
    const weekMin=new Map()
    for(const s of slots) if(s.employeeId!=null) weekMin.set(s.employeeId,(weekMin.get(s.employeeId)||0)+(s.end-s.start))
    const empById=new Map(copy.employees.map(e=>[e.id,e]))
    const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
    return {
      today,
      weekDays:daysOf(refDay),
      limits:{shiftHours:LIMITS.shift/60,gapMinutes:LIMITS.gap,dailyHours:LIMITS.daily/60,weeklySoftHours:LIMITS.weeklySoft/60,weeklyHardHours:LIMITS.weekly/60},
      robots,
      periods,
      stats:audit(copy,slots),
      employees:copy.employees.map(e=>({
        id:e.id,
        name:e.name,
        trained:trained(e),
        skills:e.skills.map(r=>robots[r]),
        preference:e.preference,
        weekHours:Number(((weekMin.get(e.id)||0)/60).toFixed(1)),
        windows:e.windows.map(w=>({days:w.days,range:`${hm(w.start)}-${hm(w.end)}`}))
      })),
      slots:slots.map(s=>({
        id:s.id,
        day:s.day,
        weekday:weekday(s.day),
        period:periodIndex(s),
        robot:s.robot,
        employeeId:s.employeeId,
        employeeName:s.employeeId?empById.get(s.employeeId)?.name??null:null,
        locked:locked(copy,s)
      }))
    }
  }
  // 本地确定性替补候选核验：严守三门岗前培训、机器人岗位认证、班间60分钟、单日6小时与单周20小时上限
  request.analyzeSubstitute=function analyzeSubstitute({day,period,employeeId,employeeName,robot}={}) {
    const now=clock(), today=localDate(now)
    const targetDay=typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)?day:today
    const copy=structuredClone(db)
    const slots=ensure(copy,targetDay)
    const weekMin=id=>slots.reduce((n,t)=>n+(t.employeeId===id?t.end-t.start:0),0)
    const dayMin=(id,d)=>slots.reduce((n,t)=>n+(t.employeeId===id&&t.day===d?t.end-t.start:0),0)
    let matchedEmployee=null
    if(Number.isInteger(employeeId)) matchedEmployee=copy.employees.find(e=>e.id===employeeId)||null
    if(!matchedEmployee&&typeof employeeName==='string'&&employeeName.trim()){
      const q=employeeName.trim()
      matchedEmployee=copy.employees.find(e=>e.name===q||e.name.split('-')[1]===q||e.name.split('-')[0]===q)||null
    }
    const daySlots=slots.filter(s=>s.day===targetDay&&(period==null||periodIndex(s)===period)&&(robot==null||s.robot===robot))
    const empSlots=matchedEmployee?daySlots.filter(s=>s.employeeId===matchedEmployee.id):[]
    const targetSlots=matchedEmployee?empSlots:daySlots.filter(s=>s.employeeId===null).length?daySlots.filter(s=>s.employeeId===null):daySlots
    const plans=targetSlots.map(s=>{
      const currentEmp=s.employeeId?copy.employees.find(e=>e.id===s.employeeId):null
      const simSlot={...s,excluded:s.employeeId?[...s.excluded,s.employeeId]:[...s.excluded]}
      const unavailable=locked(copy,s)||endMs(s)<=now||copy.leaveRequests.some(r=>r.status==='pending'&&r.shiftIds.includes(s.id))
      const candidates=(unavailable?[]:copy.employees)
        .filter(e=>fits(e,simSlot,slots)&&inspect(copy,slots,e,simSlot).issues.every(i=>i.kind==='soft'||i.kind==='advice'))
        .sort((a,b)=>weekMin(a.id)-weekMin(b.id)||a.id-b.id)
        .slice(0,4)
        .map(e=>({
          id:e.id,
          name:e.name,
          robot:robots[s.robot],
          preference:e.preference,
          currentWeekHours:Number((weekMin(e.id)/60).toFixed(1)),
          afterWeekHours:Number(((weekMin(e.id)+s.end-s.start)/60).toFixed(1)),
          afterDayHours:Number(((dayMin(e.id,s.day)+s.end-s.start)/60).toFixed(1)),
          withinWeeklyLimit:weekMin(e.id)+(s.end-s.start)<=LIMITS.weekly,
          withinDailyLimit:dayMin(e.id,s.day)+(s.end-s.start)<=LIMITS.daily
        }))
      return {
        shiftId:s.id,
        day:s.day,
        period:periodIndex(s),
        periodName:periods[periodIndex(s)],
        robot:s.robot,
        robotName:robots[s.robot],
        currentEmployee:currentEmp?{id:currentEmp.id,name:currentEmp.name}:null,
        locked:unavailable,start:s.start,end:s.end,
        candidates
      }
    })
    return {
      day:targetDay,
      period:period??null,
      matchedEmployee:matchedEmployee?{id:matchedEmployee.id,name:matchedEmployee.name}:null,
      requestedName:typeof employeeName==='string'?employeeName.trim():'',
      plans
    }
  }
  // 本地确定性本周排班合规体检
  request.analyzeWeekAudit=function analyzeWeekAudit(day) {
    const now=clock(), today=localDate(now)
    const refDay=typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)?day:today
    const copy=structuredClone(db)
    const slots=ensure(copy,refDay)
    const stats=audit(copy,slots)
    const {result:judged}=judgeSchedule(copy,{mode:'audit',day:refDay})
    const weekHours=copy.employees.map(e=>{
      const mins=slots.reduce((n,s)=>n+(s.employeeId===e.id?s.end-s.start:0),0)
      return {id:e.id,name:e.name,trained:trained(e),weekHours:Number((mins/60).toFixed(1)),overSoft:mins>LIMITS.weeklySoft,overHard:mins>LIMITS.weekly}
    })
    const maxWeekHours=Math.max(0,...weekHours.map(x=>x.weekHours))
    const overLimit=weekHours.filter(x=>x.overHard)
    const nearSoft=weekHours.filter(x=>x.overSoft&&!x.overHard)
    const untrained=weekHours.filter(x=>!x.trained)
    return {
      day:refDay,
      weekDays:daysOf(refDay),
      compliant:stats.conflicts===0&&overLimit.length===0&&judged.decision==='SCHEDULE_APPROVED',
      decision:judged.decision,
      verdictLabel:judged.verdict_label,
      stats,
      maxWeekHours,
      weeklyLimitHours:LIMITS.weekly/60,
      overLimit,
      nearSoft,
      untrainedCount:untrained.length,
      evidence:judged.evidence
    }
  }
  return request
}
