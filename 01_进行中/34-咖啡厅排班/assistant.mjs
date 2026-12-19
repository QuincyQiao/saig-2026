import {parseCommand,clean,blocked,targetDay,explicitWindow} from './public/commands.mjs'
import {check,redline,localDate,robots,periods,LIMITS} from './scheduling.mjs'
import {callWorkAI,isWorkAiAvailable} from './lib/saig-work-ai.mjs'

const ALLOWED_OPS=new Set([
  'mine','fill','leave','substitute','audit','aiAudit','today','read',
  'ledger','train','start','pause','resume','finish','reply'
])
const CANCEL_RE=/^(?:不要|别|取消|无需|无须|停止|暂缓|禁止|勿|算了|免了|撤|拒)/
const UNKNOWN_MSG='没有识别到口令，请使用下方示例，一次说一件事'

function safeReply(raw,fallbackText) {
  const txt=typeof raw==='string'?raw.trim().slice(0,260):''
  if(!txt||/(?:已经?|已为|完成|成功|正在|刚刚|马上|将会).{0,15}(?:安排|请假|补位|替换|改班|换班|派班|签退|登记|确认|执行|打卡|通过|结算|补齐|提交)/.test(txt)) return fallbackText
  if(redline(txt).flags.length) return fallbackText
  if(/(?<!\d)1[3-9]\d{9}(?!\d)|https?:\/\/|www\./i.test(txt)) return fallbackText
  return txt
}

function parseTimeFields(data) {
  const when={}
  if(Number.isInteger(data?.offset)&&data.offset>=0&&data.offset<=14) when.offset=data.offset
  else if(Number.isInteger(data?.weekday)&&data.weekday>=0&&data.weekday<=6) {
    when.weekday=data.weekday
    when.nextWeek=Boolean(data.nextWeek)
  }
  if(Number.isInteger(data?.period)&&data.period>=0&&data.period<=2) when.period=data.period
  return when
}

function buildSubstituteFallbackReply(analysis) {
  if(!analysis) return '请指定具体日期与班段，以便核对残疾人同胞的可用时间和岗位要求。'
  const dayLabel=analysis.day+(analysis.period!=null?' '+periods[analysis.period]:'')
  const firstPlan=analysis.plans?.find(p=>p.candidates.length)||analysis.plans?.[0]
  if(firstPlan?.locked) return dayLabel+' 班次已结束、已签到或有待处理申请，请核对班表。'
  if(!firstPlan) return `${dayLabel} 暂无对应班次记录，如需调整排班请告诉具体时段。`
  const missingNote=analysis.requestedName&&!analysis.matchedEmployee
    ? `当前虚拟名册中未收录「${analysis.requestedName}」（本系统仅使用虚拟演示员工代号）；`
    : ''
  if(!firstPlan.candidates.length) {
    return `${missingNote}${dayLabel} ${firstPlan.robotName}岗位暂无同时满足三门岗前培训、岗位认证且不超每周 ${LIMITS.weekly/60} 小时上限的残疾人同胞可顶班，建议先保留空位协调。`
  }
  const options=firstPlan.candidates.slice(0,2).map(e=>
    e.name+'接班后当天 '+e.afterDayHours+' 小时，本周 '+e.afterWeekHours+' 小时')
  return missingNote+dayLabel+'，'+firstPlan.robotName+'岗位可接班的残疾人同胞按本周工时从少到多排列。'+
    options.join('。')+'。已核对培训、岗位认证、工时与休息间隔。'
}

function buildAuditFallbackReply(report) {
  if(!report) return '本次未能完整读取班表，暂时无法核对残疾人同胞的工时上限。'
  if(report.compliant) {
    return `本周排班全部合规：共 ${report.stats.total} 个班次，0 冲突、${report.stats.vacant} 个空位，在岗残疾人同胞最高周工时 ${report.maxWeekHours} 小时（严格不超 ${report.weeklyLimitHours} 小时上限），班间休息均不少于 ${LIMITS.gap} 分钟。`
  }
  return `本周排班检出需关注项：冲突 ${report.stats.conflicts} 处、空位 ${report.stats.vacant} 个、最高周工时 ${report.maxWeekHours} 小时（上限 ${report.weeklyLimitHours} 小时），建议及时按护栏方案重排，保障每位残疾人同胞劳逸结合。`
}

// 优先本地短口令零延迟解析；未命中时优先直连共享 AI 网关 POST /work/34（携带在岗同胞能力边界与本周排班表），
// 离线或未配置网关时兼容旧版 OpenAI 端点并平滑兜底。
export async function resolveCommand(body,env=process.env,request=fetch,runtime={}) {
  check(body&&typeof body==='object'&&!Array.isArray(body)&&typeof body.text==='string','请输入一句排班指令')
  const allowedKeys=new Set(['text','execute','day','employeeId'])
  check(Object.keys(body).every(k=>allowedKeys.has(k)),'请输入一句排班指令')

  const rawText=body.text.trim()
  check(rawText.length>0&&rawText.length<=180,UNKNOWN_MSG)
  check(!redline(rawText).flags.length,'没有识别到有效口令：内容触及隐私或尊重红线，请统一尊称「残疾人同胞」并使用虚拟演示员工代号',422)

  const text=clean(rawText)
  const local=parseCommand(text)
  if(local) return {...local,source:'local'}

  // 1) 优先直连共享 AI 网关 POST /work/34 -> deepseek-flash
  const canPreview=runtime.service&&/(?:替班|顶班|顶一下|接班|请假|代班|替补)/.test(text)&&/(?:早|上午|午|下午|晚|夜)班?|中午/.test(text)
  if(isWorkAiAvailable(env)||canPreview) {
    check(!CANCEL_RE.test(text)&&!/(?<!\d)1[3-9]\d{9}(?!\d)/.test(rawText),UNKNOWN_MSG)
    const spoken=explicitWindow(text)
    check(spoken,'提到了多个日期或班段，请先选一个班次')
    const previewOnly=/先(?:别|不)|别(?:改|动|排|安排|办|执行)|不要|暂不|不用|只(?:看|问|查|想|需要)|假如|如果|假设|能否|能不能|可以吗|看看|查询|谁能|会怎样|请问|取消|不执行|不改|不动|暂缓/.test(text)
    const service=runtime?.service
    const role=runtime?.role||'manager'
    check(role==='manager','全店安排请从店长端核对',403)
    const ctx=typeof service?.commandContext==='function'
      ? service.commandContext(body.day)
      : {today:localDate(Date.now()),limits:{shiftHours:3,gapMinutes:60,dailyHours:6,weeklyHardHours:20},robots,periods,employees:[],slots:[]}
    let ai=await callWorkAI('34',{
      action:'resolve_schedule_command',timeoutMs:5500,
      input:{
        text:rawText,
        role,
        requestedExecute:false,
        actorEmployeeId:Number.isInteger(body.employeeId)?body.employeeId:null
      },
      context:{
        ...ctx,
        employees:ctx.employees.map(({id,name,trained,weekHours,skills})=>({id,name,trained,weekHours,skills})),
        slots:ctx.slots.map(({id,day,weekday,period,robot,employeeId,locked})=>({id,day,weekday,period,robot,employeeId,locked})),
        instructions:'仅识别用户意图。不得声称已执行或猜测人员、日期、班段。询问、假设、否定只做查询。实际人选和工时由班表计算。',
        honorificRule:'所有回复必须温暖尊重，统一尊称「残疾人同胞」，严守每班≤3小时、班间≥60分钟、单日≤6小时、单周≤20小时及三门岗前培训与机器人岗位认证。'
      },
      schema:'{"op":"substitute|leave|audit|aiAudit|fill|mine|today|read|ledger|train|start|pause|resume|finish|reply","weekday":0到6的整数或null,"offset":0今天/1明天/2后天或null,"nextWeek":布尔,"period":0早班/1午班/2晚班或null,"employeeId":虚拟员工数字ID或null,"employeeName":"提及的名字或代号或空串","robot":0迎宾/1吧台/2巡场或null,"reply":"160字以内温暖尊重的中文回复（统一尊称残疾人同胞，严守工时上限与岗位匹配）"}',
      env
    })

    const asksWho=canPreview&&/(?:谁|哪些人|哪位|人选|看看|如果|假如)/.test(text)
    if(canPreview&&(!ai.ok||!ALLOWED_OPS.has(ai.data?.op)||asksWho&&!['substitute','leave'].includes(ai.data.op))) {
      // 离线时仍可在本地班表中检索明确班次。来源明确标成规则，不能静默执行。
      ai={ok:true,offline:true,data:{op:'substitute',...spoken}}
    }
    if(ai.ok&&ai.data&&typeof ai.data==='object') {
      const rawOp=String(ai.data.op||'').trim()
      if(ALLOWED_OPS.has(rawOp)) {
        const when=parseTimeFields(ai.data)
        const hasSpokenDay=spoken.offset!==undefined||spoken.weekday!==undefined
        const agrees=(!hasSpokenDay || targetDay(when,ctx.today)===targetDay(spoken,ctx.today)) &&
          (spoken.period===undefined||when.period===spoken.period)
        if(hasSpokenDay){delete when.offset;delete when.weekday;delete when.nextWeek}
        Object.assign(when,spoken)
        const mayApply=!ai.offline&&body.execute===true && role==='manager' && !previewOnly && agrees &&
          hasSpokenDay && spoken.period!==undefined && typeof service==='function'
        const target=when.offset!==undefined||when.weekday!==undefined
          ? targetDay(when,ctx.today)
          : (typeof body.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(body.day)?body.day:ctx.today)
        const mentioned=ctx.employees.filter(e=>e.name.split('-').some(part=>part.length>1&&text.includes(part)))
        const named=mentioned.length===1?mentioned[0]:null
        const empId=named?.id??null
        const empName=named?.name||(typeof ai.data.employeeName==='string'&&text.includes(ai.data.employeeName)?ai.data.employeeName.trim().slice(0,24):'')
        // Filter a specific position only if it was actually mentioned.
        const jobs=robots.map((name,i)=>[name,i]).filter(([name])=>
          [name.slice(0,2),name.slice(2,4)].some(word=>text.includes(word)))
        const robot=jobs.length===1?jobs[0][1]:null
        const model=ai.offline?undefined:ai.model||'deepseek-flash'

        // 1a) 请假替补与不超工时顶班查询/执行
        if(rawOp==='substitute'||rawOp==='leave') {
          const analysis=typeof service?.analyzeSubstitute==='function'
            ? service.analyzeSubstitute({day:target,period:when.period??null,employeeId:empId,employeeName:empName,robot})
            : null
          let executed=false
          let executionResult=null
          const shouldExec=mayApply && !asksWho && !!named && (ai.data.employeeId==null||ai.data.employeeId===named.id) &&
            (!ai.data.employeeName||named.name.split('-').includes(ai.data.employeeName)||ai.data.employeeName===named.name)
          const choices=analysis?.plans.filter(p=>p.currentEmployee?.id===named?.id&&!p.locked)??[]
          const matchedPlan=choices.length===1?choices[0]:null
          if(shouldExec&&matchedPlan) {
            try {
              executionResult=service('POST',`/api/shifts/${matchedPlan.shiftId}/leave`,{
                day:matchedPlan.day,
                employeeId:matchedPlan.currentEmployee.id,
                autoFill:true
              },{...runtime.meta,interactive:true})
              executed=true
            } catch { /* 若班次已锁定等异常，退回纯建议不强行改动 */ }
          }
          const fallbackText=executed&&executionResult
            ? `已为残疾人同胞 ${matchedPlan.currentEmployee.name} 办理 ${matchedPlan.day} ${matchedPlan.periodName}（${matchedPlan.robotName}）请假，${executionResult.employeeId?'并已完成零冲突自动替补。':'暂无零冲突人选，已保留空位。'}${executionResult.reason||''}`
            : buildSubstituteFallbackReply(analysis)
          const finalReply=executed ? fallbackText : '仅预览，班表未改。'+fallbackText+(!named?'请用班表中的代称和具体班段再核对。':'')
          return {
            op:rawOp==='leave'&&!analysis?'leave':'substitute',
            ...when,
            day:target,
            employeeId:analysis?.matchedEmployee?.id??empId,
            employeeName:analysis?.matchedEmployee?.name??empName,
            candidates:analysis?.plans?.flatMap(p=>p.candidates)||[],
            plans:analysis?.plans||[],
            canConfirm:!executed&&!!matchedPlan&&role==='manager'&&jobs.length<2&&hasSpokenDay&&agrees&&spoken.period!==undefined,
            targetShiftId:matchedPlan?.shiftId??null,
            executed,
            execution:executionResult,
            reply:finalReply,
            source:ai.offline?'local':'model',
            model
          }
        }

        // 1b) 本周排班合规核算与工时体检
        if(rawOp==='audit'||rawOp==='aiAudit') {
          const auditReport=typeof service?.analyzeWeekAudit==='function'?service.analyzeWeekAudit(target):null
          const fallbackText=buildAuditFallbackReply(auditReport)
          const reply=fallbackText
          return {
            op:'aiAudit',
            ...when,
            day:target,
            auditReport,
            executed:false,
            reply,
            source:'model',
            model
          }
        }

        // 1c) 空位补齐
        if(rawOp==='fill') {
          let executed=false
          let executionResult=null
          const shouldExec=mayApply&&/(?:补齐|补上|补岗|填满|补满|补足|填补)/.test(text)
          if(shouldExec&&(when.offset!==undefined||when.weekday!==undefined||when.period!==undefined)) {
            try {
              const payload={day:target,...(when.period!==undefined?{period:when.period}:{})}
              executionResult=service('POST','/api/fill',payload,{...runtime.meta,interactive:true})
              executed=true
            } catch {}
          }
          const fallbackText=executed&&executionResult
            ? `已按无障碍岗位认证与工时上限为 ${target}${when.period!==undefined?' '+periods[when.period]:''} 补齐 ${executionResult.filled} 个空位，尚余 ${executionResult.remaining} 个空位。`
            : `已识别您希望为 ${target}${when.period!==undefined?' '+periods[when.period]:''} 补齐空位，请确认后由系统按残疾人同胞工时上限零冲突分配。`
          return {
            op:'fill',
            ...when,
            day:target,
            executed,
            execution:executionResult,
            reply:fallbackText,
            previewOnly,
            source:'model',
            model
          }
        }

        if(previewOnly&&['start','finish','pause','resume'].includes(rawOp))
          return {op:'reply',source:'model',executed:false,reply:'本次只查看，未更改计时。可以选择朗读计时或查看工时明细。'}
        // 1d) 其余查询或动作指令（mine/today/read/ledger/train/start/pause/resume/finish/reply）
        const fallbackText='已理解您的排班需求，我们始终尊重每一位残疾人同胞的节奏与工时上限，请确认下一步操作。'
        return {
          op:rawOp,
          ...when,
          day:target,
          ...(empId!=null?{employeeId:empId}:{}),
          reply:safeReply(ai.data.reply,fallbackText),
          requiresConfirmation:['start','finish','pause','resume'].includes(rawOp),
          previewOnly,
          source:'model',
          model
        }
      }
    }
  }

  // 2) 离线/无网关时兼容旧版 OpenAI 端点（保留原单测全部安全约束）
  const {SAIG_AI_BASE_URL:base,SAIG_AI_API_KEY:key,SAIG_AI_MODEL:model}=env
  check(!blocked(text)&&base&&key&&model,UNKNOWN_MSG)
  // Reject identifiers, numbers, unfamiliar names and mixed instructions.
  check(!text.replace(/麻烦|请|能帮我|帮忙|帮我|我|想|一下|看看|查|听听|念|读|播报|说说|排班|班次|上班|班表|有|没|安排|岗位|值班|当班|时间|哪|几|点|什么时候|工作|一下子|告知|给|把|到|来|的|了|吧|啊|呢|本|这|下|周|星期|礼拜|[一二三四五六日天]|今天|今日|明天|明日|后天|早|晚|午|中|上午|下午|班|补|空|缺|位|岗|人手|找人|填|齐|加|满|调配|凑|够|排|上|全|做|还|剩|要|都|个|谁|替|顶/g,''),UNKNOWN_MSG)
  try {
    const url=new URL(base.replace(/\/+$/,'')+'/chat/completions')
    check(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname),UNKNOWN_MSG)
    const response=await request(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify({model,temperature:0,max_tokens:70,messages:[
        {role:'system',content:'把一句排班请求改写成单条标准口令。仅可输出“播报我的今日班次”或“把周六早班空位补齐”，日期和班段按原意替换，支持今天、明天、后天、周几、下周几、早午晚班。不要补充日期或班段，无法确定输出未知。'},
        {role:'user',content:text}]})})
    if(response.ok){
      const result=parseCommand((await response.json()).choices[0].message.content)
      if(result && ['mine','fill'].includes(result.op)) return {...result,source:'model'}
    }
  } catch { /* Never return provider diagnostics or credentials. */ }
  check(false,UNKNOWN_MSG)
}

// 个人端只需转译自己的口语，不向模型传递全店的名册、工时或班表。
export async function personalCommand(body,env) {
  check(typeof body?.text==='string'&&Object.keys(body).length===1,'本人班表只接受一条查询',403)
  const text=clean(body.text)
  check(text.length>0&&text.length<=160&&!redline(text).flags.length&&!CANCEL_RE.test(text),UNKNOWN_MSG)
  const allowed=['mine','leave','train','ledger','timer','start','pause','resume','finish']
  const local=parseCommand(text)
  if(local&&allowed.includes(local.op))return {...local,source:'local'}
  const spoken=explicitWindow(text)
  check(spoken&&isWorkAiAvailable(env),'请指定一个日期和班段，或选择下方本人班表的口令。')
  const ai=await callWorkAI('34',{action:'personal_schedule_intent',input:{text},
    context:{allowed,role:'partner',rules:'仅翻译本人操作意图，查询时优先 mine、timer 或 ledger。涉及其他人、取消、否定或不清楚时用 unknown。不要提供人员或执行结果。'},
    schema:{op:allowed.join('|')+'|unknown',offset:'0到14或null',weekday:'0到6或null',nextWeek:'布尔',period:'早0 午1 晚2 或null'},env})
  const op=ai.data?.op
  check(ai.ok&&allowed.includes(op),'请使用本人班表内的口令，不会改变全店安排。')
  const when=parseTimeFields(ai.data)
  if(spoken.offset!==undefined||spoken.weekday!==undefined) {delete when.weekday;delete when.nextWeek;delete when.offset}
  if(['start','finish','pause','resume','leave'].includes(op)&&/不想|不要|不用|先别|假如|如果|怎么|如何|取消|能否|会不会|先不|只看/.test(text))
    return {op:'reply',source:'model',reply:'未更改班表和计时。请先查看本人的班次或工时。',executed:false}
  return {op,...when,...spoken,source:'model',executed:false,requiresConfirmation:true}
}
