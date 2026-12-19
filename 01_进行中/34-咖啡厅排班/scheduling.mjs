export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export function check(ok, message, status = 422) {
  if (!ok) throw new Problem(status, message)
}

export const robots = ['迎宾接待号', '吧台递送号', '巡场导览号']
export const periods = ['早班','午班','晚班']
export const lessons = [
  ['基础操控','登录后先确认画面与网络，低速试行。转向前停稳，靠近客人时留出安全距离。','起步时应怎么做？','先确认环境，再低速试行','直接加速'],
  ['应急处理','遇到障碍或画面中断，立即按下急停，联系现场伙伴。确认安全后再恢复。','画面突然中断时怎么办？','急停并联系现场伙伴','继续前进'],
  ['礼貌服务','先问候，再询问对方需要什么帮助。尊重每个人的选择，给对方充足的回应时间。','如何开始接待？','先问候并倾听需求','替客人决定']
]
export const approved = {
  note:['偏好静默操作','偏好低强度班次','偏好轮椅操控','可协助交接','可参加培训','希望调班','需要休息','可接受替补','可使用文字沟通'],
  announcement:['本周排班已更新','请确认今日班次','请提前检查网络','请按时休息','欢迎残疾人同胞参加培训','如需调班请联系值班伙伴','今日营业时间有调整','感谢大家的配合'],
  lesson:['请先确认网络连接','请先检查设备','请低速试行','请保持安全距离','遇到异常请立即急停','请联系现场伙伴','请耐心倾听','请尊重每个人的选择']
}
// Allow practical handover messages. Times, shifts and posts can vary, but the
// accepted text has no free-form slot for a name, address, phone or medical detail.
function shiftMessage(kind,text) {
  const parts=text.match(/^(今天|今日|明天|明日|本周[一二三四五六日]|下周[一二三四五六日]|周[一二三四五六日])?(早班|午班|晚班)?(?:(\d{1,2}):([0-5]\d)(?:[-至](\d{1,2}):([0-5]\d))?)?(迎宾接待号|吧台递送号|巡场导览号)?(.+)$/u)
  if(!parts)return false
  const [,day,period,h,m,end,mm,post,task]=parts
  if(h&&(Number(h)>23||end&&(Number(end)>23||Number(h)*60+Number(m)>=Number(end)*60+Number(mm))))return false
  if(kind==='note')return Boolean(day||period||h||post)&&/^(?:有空|可以上岗|可上岗|仅可上岗|可替班|可协助交接|希望调班|需要休息|可参加培训|可使用文字沟通)$/u.test(task)
  if(kind!=='announcement')return false
  return /^(?:需要替班|暂停使用|恢复使用|设备维护|安排培训|开始交接|开放补班|排班已更新|营业时间有调整|请确认班次|请按时休息)$/u.test(task)||
    /^请(?:提前(?:[1-9]|[1-5]\d|60)分钟)?(?:检查网络|检查设备|登录|参加培训|完成交接|确认班次)$/u.test(task)
}
export function review(kind, input) {
  check(typeof input === 'string' && input.length <= 120, '请填写 120 字以内的排班内容')
  const value = input.normalize('NFKC').replace(/[\p{Z}\p{Cf}\s]/gu,'')
  check(!/\u6b8b\u5e9f|\u7638\u5b50|\u53ef\u601c|\u65bd\u820d|\u7d2f\u8d58|\u5e9f\u7269|\u5f31\u8005|\u6b8b疾人(?!同胞)/u.test(value.replace(/\p{P}/gu,'')), '请使用尊重每一位残疾人同胞的表达')
  const parts = value.replace(/。$/,'').split(/[。,]/)
  check(parts.length <= 3 && parts.every(p=>approved[kind].includes(p)||shiftMessage(kind,p)), '请按示例填写班次、时间或岗位，勿含个人信息')
  return parts.join('。')+'。'
}

const DAY = 86400000
export const localDate = ms => new Date(ms + 8*3600000).toISOString().slice(0,10)
export function midnight(day) {
  check(typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day),'日期无效')
  const ms = Date.parse(day+'T00:00:00+08:00')
  check(Number.isFinite(ms) && localDate(ms)===day,'日期无效')
  return ms
}
export const weekday = day => (new Date(midnight(day)+8*3600000).getUTCDay()+6)%7
export const weekOf = day => localDate(midnight(day) - weekday(day)*DAY)
export const daysOf = day => Array.from({length:7},(_,i)=>localDate(midnight(weekOf(day))+i*DAY))
export const startMs = s => midnight(s.day) + s.start*60000
export const endMs = s => midnight(s.day) + s.end*60000
export const trained = e => lessons.every((_,i)=>Number.isSafeInteger(e.training[i]))
export function seed(now) {
  const names = '小星 阿岚 小满 栗子 青禾 云朵 阿松 小溪 晨光 柚子 麦穗 南风 小鹿 海盐 橙子 雨点 木棉 岩岩 春芽 小舟'.split(' ')
  const employees = names.map((name,i)=>{
    const group = i%3, n = Math.floor(i/3), start = 540+group*240
    const days = [0,1,2,3,4,5,6].filter(d => ![n,(n+3)%7].includes(d))
    const windows = [{days,start:start-(n%2?0:60),end:start+180+(n%2?60:0),period:group}]
    if (i<18) {
      const other=(group+1)%3
      windows.push({days:n%2===0||n===3?[n,(n+3)%7]:[n],start:480+other*240,end:720+other*240,period:other})
    }
    return {id:i+1,name:'同胞'+String(i+1).padStart(2,'0')+'-'+name, label:'虚拟演示员工',
      windows, skills:robots.map((_,r)=>r).filter(r=>n%2===0||r!==(n+group)%3),
      preference:approved.note[(n+group)%3],note:'',
      training:lessons.map((_,k)=>i<18?now-7*DAY+k*60000:null)}
  })
  return {employees, weeks:{}, sessions:[], announcement:'本周排班已更新。', tips:lessons.map(()=>''), next:1}
}
export function validSlot(s) {
  midnight(s.day)
  return [s.robot,s.start,s.end].every(Number.isInteger) && s.robot>=0 && s.robot<3 &&
    s.start>=480 && s.end<=1260 && s.end>s.start && s.end-s.start<=LIMITS.shift
}
const overlap = (a,b,gap=0) => a.day===b.day && a.start<b.end+gap && b.start<a.end+gap
export function fits(e,s,others) {
  return trained(e) && !s.excluded.includes(e.id) && e.skills.includes(s.robot)
    && e.windows.some(w=>w.days.includes(weekday(s.day)) && w.start<=s.start && s.end<=w.end)
    && !others.some(t=> t!==s && t.employeeId===e.id && overlap(t,s,LIMITS.gap))
    && others.reduce((sum,t)=>sum+(t!==s && t.employeeId===e.id && t.day===s.day?t.end-t.start:0),0)+s.end-s.start<=LIMITS.daily
}
export function audit(db,slots) {
  let conflicts=0
  for (const s of slots) {
    const e = db.employees.find(p=>p.id===s.employeeId)
    if (!validSlot(s) || (s.employeeId!==null && (!e||!fits(e,s,slots))) ||
      slots.some(t=>s!==t && s.robot===t.robot && overlap(s,t))) conflicts++
  }
  return {conflicts,vacant:slots.filter(s=>s.employeeId===null).length,total:slots.length}
}
export function locked(db,s) {return db.sessions.some(t=>t.shiftId===s.id)}
export function assign(db,slots,targets) {
  for (const s of targets) s.employeeId=null
  const load = id=>slots.reduce((sum,t)=>sum+(t.employeeId===id?t.end-t.start:0),0)
  // Solve overlapping jobs together. Try lighter workloads first, backtrack on scarce skills.
  const pending = [...targets].sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot)
  while (pending.length) {
    const group = [pending.shift()]
    while (pending.length && group.some(s=>overlap(s,pending[0]))) group.push(pending.shift())
    let best=[], tries=0
    function match(k,count) {
      if (++tries>2000) return false
      if(k===group.length) {
        if(count>best.filter(Boolean).length) best=group.map(s=>s.employeeId)
        return count===group.length
      }
      const s=group[k]
      const choices=db.employees.filter(e=>fits(e,s,slots) && load(e.id)+s.end-s.start<=LIMITS.weekly &&
        streakOf(db,e,s,slots)<LIMITS.streakHard).sort((a,b)=>load(a.id)-load(b.id)||a.id-b.id)
      for(const e of choices){
        s.employeeId=e.id
        if(match(k+1,count+1)) return true
      }
      s.employeeId=null
      return match(k+1,count)
    }
    if(!match(0,0)) group.forEach((s,k)=>s.employeeId=best[k]??null)
  }
  check(audit(db,slots).conflicts===0,'排班校验失败',409)
}
export function ensure(db,day) {
  const key = weekOf(day)
  if(!db.weeks[key]) {
    const slots=[]
    for(const date of daysOf(day)) for(const start of [540,780,1020]) for(let robot=0;robot<3;robot++)
      slots.push({id:db.next++,day:date,robot,start,end:start+180,excluded:[],employeeId:null})
    assign(db,slots,slots)
    db.weeks[key]=slots
  }
  return db.weeks[key]
}
export function add(db,slots,{day,start,end,robot}) {
  const excluded=(db.leaveRequests??[]).filter(r=>r.type==='leave'&&r.status==='approved'&&r.shiftDate===day)
    .map(r=>r.employeeId)
  const s={id:db.next++,day,start,end,robot,excluded,employeeId:null}
  check(validSlot(s),'班次限 08:00 至 21:00，时长须在 1 至 180 分钟内')
  check(!slots.some(t=>s.robot===t.robot && overlap(s,t)),'该机器人已有班次',409)
  slots.push(s)
  assign(db,slots,[s])
  check(s.employeeId,'无人满足时段、资质与休息要求',409)
  return s
}

export const periodIndex = s => s.start<780 ? 0 : s.start<1020 ? 1 : 2
export function explanation(db,slots,s) {
  const e=db.employees.find(p=>p.id===s.employeeId)
  if(!e) return '暂无同时满足可工作时段、培训、岗位技能、请假和休息要求的人选，保留空位。'
  const w=e.windows.find(w=>w.days.includes(weekday(s.day)) && w.start<=s.start && w.end>=s.end)
  const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  const minutes=slots.filter(t=>t.employeeId===e.id&&t.day===s.day).reduce((n,t)=>n+t.end-t.start,0)
  return e.name+' 可在 '+time(w.start)+'–'+time(w.end)+' 工作，已完成培训并具备'+robots[s.robot]+'技能。当天共 '+minutes+' 分钟，符合班间至少休息 60 分钟的要求。'
}

// ===== AI 排班护栏：本地多因子推理引擎（离线/单测兜底，线上模型只能收紧、不能放宽硬红线） =====
export const LIMITS = {shift:180, gap:60, daily:360, weekly:1200, weeklySoft:960, streak:6, streakHard:7}
export const VERDICTS = {
  SCHEDULE_APPROVED:'AI 裁决：排班通过，零冲突可上岗',
  REBALANCE_REQUIRED:'AI 裁决：需按推荐方案重排',
  FATIGUE_GUARD_BLOCKED:'AI 裁决：疲劳护栏已拦截',
  REDLINE_BLOCKED:'AI 裁决：隐私与尊重红线已拦截'
}
const RANK = Object.keys(VERDICTS)
export const severity = d => RANK.indexOf(d)
const hm = m => String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
const hours = m => Math.round(m/6)/10
export const slotLabel = s => Number(s.day.slice(5,7))+'月'+Number(s.day.slice(8))+'日周'+'一二三四五六日'[weekday(s.day)]+' '+hm(s.start)+'–'+hm(s.end)+' '+robots[s.robot]

// 红线词以 Unicode 转义书写，源码中不出现不尊重称谓本身。
const SLUR = new RegExp('\u6b8b\u5e9f|\u7638\u5b50|\u778e\u5b50|\u804b\u5b50|\u54d1\u5df4|\u667a\u969c|\u5f31\u667a|\u50bb\u5b50|\u4f4e\u80fd|\u53ef\u601c|\u65bd\u820d|\u7d2f\u8d58|\u5e9f\u7269|\u5f31\u8005|\u62d6\u540e\u817f','u')
const NON_HONORIFIC = new RegExp('\u6b8b\u75be\u4eba(?!\u540c\u80de)|\u6b8b\u969c|\u6b8b\u53cb','u')
const PERSONAL_KEY = /name|phone|mobile|tel|idcard|id_?no|identity|address|wechat|email|姓名|真名|电话|手机|身份证|住址|微信|邮箱/i
const PERSONAL_WORD = /身份证|手机号|电话号|联系方式|家庭住址|真实姓名|真名|实名/
const ID_CARD = /(?<!\d)\d{17}[\dXx](?!\d)/
const PHONE = /(?<!\d)(?:86)?1[3-9]\d{9}(?!\d)/
export function maskText(value) {
  if (typeof value!=='string') return undefined
  return value.normalize('NFKC').slice(0,120).replace(/\d[\d\s\-–—.]{4,}[\dXx]/g,'＊＊＊')
    .replace(new RegExp(SLUR.source+'|'+NON_HONORIFIC.source,'gu'),'＊＊')
}
export function redline(value) {
  const flags = new Set(), evidence = []
  const hit = (flag,text) => { flags.add(flag); if(!evidence.includes(text)) evidence.push(text) }
  const walk = (v,key,depth) => {
    if (depth>4) return
    if (key && PERSONAL_KEY.test(key)) hit('PERSONAL_FIELD','请求携带个人资料字段「'+String(key).slice(0,20)+'」，演示仅允许虚拟员工编号')
    if (typeof v==='string') {
      const text = v.normalize('NFKC'), digits = text.replace(/[\s\p{Z}\p{Cf}\-–—.()（）+]/gu,'')
      const words = text.replace(/[\s\p{Z}\p{Cf}\p{P}\p{S}]/gu,'')
      if (ID_CARD.test(digits)) hit('ID_NUMBER','检测到疑似真实身份证号，已拦截且不落盘原文')
      else if (PHONE.test(digits)) hit('PHONE_NUMBER','检测到疑似真实手机号，已拦截且不落盘原文')
      else if (key!=='day' && /\d{10,}/.test(digits)) hit('PERSONAL_NUMBER','检测到长串个人号码，已拦截且不落盘原文')
      if (PERSONAL_WORD.test(words)) hit('PERSONAL_INFO_REQUEST','文本涉及真实身份或联系方式，违反「不使用真实员工信息」红线')
      if (SLUR.test(words)) hit('DISRESPECTFUL_TERM','检测到不尊重的称谓或表达，请尊重每一位残疾人同胞')
      else if (NON_HONORIFIC.test(words)) hit('NON_HONORIFIC_TERM','称谓未使用统一尊称「残疾人同胞」')
    } else if (Array.isArray(v)) v.slice(0,20).forEach(x=>walk(x,'',depth+1))
    else if (v && typeof v==='object') Object.entries(v).slice(0,20).forEach(([k,x])=>walk(x,k,depth+1))
  }
  walk(value,'',0)
  return {flags:[...flags], evidence}
}

function streakOf(db,e,s,slots=[]) {
  const days = new Set([s.day])
  for(const t of slots) if(t!==s&&t.employeeId===e.id)days.add(t.day)
  for (const list of Object.values(db.weeks)) for (const t of list) if (t!==s && t.employeeId===e.id) days.add(t.day)
  let n = 1
  for (const dir of [-1,1]) for (let d=midnight(s.day)+dir*DAY; days.has(localDate(d)); d+=dir*DAY) n++
  return n
}
// 逐项拆解一个「同胞 × 班次」组合：能力边界、时段、疲劳红线、软性疲劳与个人偏好。
export function inspect(db,slots,e,s) {
  const issues = [], len = s.end-s.start
  const add = (code,kind,text) => issues.push({code,kind,text})
  const missing = lessons.filter((_,i)=>!Number.isSafeInteger(e.training[i])).map(l=>l[0])
  if (missing.length) add('TRAINING_INCOMPLETE','capability',e.name+' 尚未完成「'+missing.join('、')+'」培训打卡，未达上岗标准')
  if (!e.skills.includes(s.robot)) add('SKILL_UNCERTIFIED','capability',e.name+' 未取得'+robots[s.robot]+'操控认证')
  if (!e.windows.some(w=>w.days.includes(weekday(s.day)) && w.start<=s.start && s.end<=w.end))
    add('OUTSIDE_AVAILABILITY','capability',slotLabel(s)+' 超出 '+e.name+' 的个人可工作时段')
  if (s.excluded.includes(e.id)) add('ON_LEAVE','capability',e.name+' 已就该班次请假或缺勤')
  if (len>LIMITS.shift) add('SHIFT_TOO_LONG','fatigue',slotLabel(s)+' 单班 '+hours(len)+' 小时，超过 3 小时上限')
  const mine = slots.filter(t=>t!==s && t.employeeId===e.id), sameDay = mine.filter(t=>t.day===s.day)
  for (const t of sameDay) {
    if (overlap(t,s)) add('DOUBLE_BOOKED','fatigue',e.name+' 在 '+hm(t.start)+'–'+hm(t.end)+' 已有'+robots[t.robot]+'班次，时段重叠')
    else {
      const gap = Math.max(t.start-s.end, s.start-t.end)
      if (gap<LIMITS.gap) add('REST_GAP_SHORT','fatigue',e.name+' 与 '+hm(t.start)+'–'+hm(t.end)+' 班次仅间隔 '+gap+' 分钟，低于 60 分钟休息底线')
    }
  }
  const daily = sameDay.reduce((n,t)=>n+t.end-t.start,0)+len
  const weekly = mine.reduce((n,t)=>n+t.end-t.start,0)+len
  if (daily>LIMITS.daily) add('DAILY_HOURS_EXCEEDED','fatigue',e.name+' '+slotLabel(s).split(' ')[0]+' 累计 '+hours(daily)+' 小时，超过单日 6 小时上限')
  if (weekly>LIMITS.weekly) add('WEEKLY_HOURS_EXCEEDED','fatigue',e.name+' 本周累计 '+hours(weekly)+' 小时，超过单周 20 小时上限')
  else if (weekly>LIMITS.weeklySoft) add('WEEKLY_NEAR_CAP','soft',e.name+' 本周累计 '+hours(weekly)+' 小时，已逼近 20 小时上限')
  const streak = streakOf(db,e,s,slots)
  if (streak>=LIMITS.streakHard) add('NO_REST_DAY','fatigue',e.name+' 将连续上岗 '+streak+' 天，没有完整休息日')
  else if (streak>=LIMITS.streak) add('CONSECUTIVE_DAYS','soft',e.name+' 将连续上岗 '+streak+' 天，建议安排轮休')
  if (e.preference.includes('低强度') && daily>len) add('PREF_LOW_INTENSITY','advice',e.name+' 偏好低强度班次，当天已有其他班次')
  if (e.preference.includes('静默') && s.robot===0) add('PREF_QUIET','advice',e.name+' 偏好静默操作，迎宾岗语音交流较多')
  return {issues, daily, weekly, streak}
}
// 多因子匹配分：工时均衡、同日负荷、连续上岗、辅具与远程操作偏好、保留多技能伙伴给稀缺岗位。
export function score(db,slots,e,s) {
  const r = inspect(db,slots,e,s), len = s.end-s.start, reasons = ['培训达标，具备'+robots[s.robot]+'认证，时段吻合']
  let v = 100-Math.round((r.weekly-len)/LIMITS.weekly*45)
  reasons.push('本周已排 '+hours(r.weekly-len)+' 小时')
  if (r.daily>len) { v-=8; reasons.push('当天另有一班，间隔满足 60 分钟') }
  if (r.streak>=4) { v-=6*(r.streak-3); reasons.push('连续上岗 '+r.streak+' 天') }
  if (r.issues.some(i=>i.code==='PREF_LOW_INTENSITY')) { v-=12; reasons.push('偏好低强度班次，降权') }
  if (r.issues.some(i=>i.code==='PREF_QUIET')) { v-=10; reasons.push('偏好静默操作，迎宾岗降权') }
  else if (e.preference.includes('静默')) { v+=4; reasons.push('静默操作偏好与岗位契合') }
  if (e.preference.includes('轮椅') && s.robot===2) { v+=4; reasons.push('轮椅操控习惯与巡场导览契合') }
  v -= (e.skills.length-1)*2
  return {score:Math.max(1,Math.min(99,v)), reasons, inspect:r}
}
const byTime = (a,b) => a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot
const who = e => e ? {id:e.id, name:e.name} : null
// 为每个待处理班次挑选零冲突替代人选，逐个落到工作副本，后续推荐会看到前面的改动。
export function recommend(db,slots,targets) {
  const out = []
  for (const {s,exclude,recheck} of [...targets].sort((a,b)=>byTime(a.s,b.s))) {
    const current = db.employees.find(e=>e.id===s.employeeId)
    if (recheck && current && inspect(db,slots,current,s).issues.every(i=>i.kind==='advice')) continue
    s.employeeId = null
    const ranked = db.employees.filter(e=>!exclude.includes(e.id) && fits(e,s,slots))
      .map(e=>({e,...score(db,slots,e,s)})).filter(c=>c.inspect.issues.every(i=>i.kind==='advice'))
      .sort((a,b)=>b.score-a.score||a.e.id-b.e.id)
    const best = ranked[0]
    s.employeeId = best ? best.e.id : (recheck ? current?.id ?? null : null)
    out.push({shiftId:s.id, day:s.day, robot:s.robot, start:s.start, end:s.end, slot:slotLabel(s), from:who(current),
      to:who(best?.e), score:best?.score??0, zero_conflict:Boolean(best),
      reasons:best?.reasons??['暂无同时满足时段、培训、技能与疲劳红线的人选，保留现状待人工协调'],
      alternatives:ranked.slice(1,3).map(c=>({id:c.e.id,name:c.e.name,score:c.score})), exclude})
  }
  return out
}
// 输入已校验的请求，返回统一裁决字段与可执行计划（计划仅含本地已验证零冲突的改动）。
export function judgeSchedule(source,req) {
  const db = structuredClone(source), slots = ensure(db,req.day)
  const slot = id => { const s=slots.find(t=>t.id===id); check(s,'班次不在所选周内',404); return s }
  const person = id => { const e=db.employees.find(p=>p.id===id); check(e,'虚拟演示员工不存在',404); return e }
  const evidence = [], flags = new Set(), advice = [], targets = [], plan = []
  let level = 'SCHEDULE_APPROVED', checked = 0
  const raise = d => { if (severity(d)>severity(level)) level=d }
  const record = r => {
    const bad = r.issues.filter(i=>i.kind!=='advice')
    for (const i of r.issues) {
      if (i.kind==='advice') { if(!advice.includes(i.text)) advice.push(i.text); continue }
      flags.add(i.code); evidence.push(i.text)
      raise(i.kind==='fatigue'?'FATIGUE_GUARD_BLOCKED':'REBALANCE_REQUIRED')
    }
    return bad
  }
  let summary
  if (req.mode==='audit') {
    const softDone = new Set()
    let lockedCount = 0
    for (const s of [...slots].sort(byTime)) {
      checked++
      const isLocked = locked(db,s)
      if (isLocked) lockedCount++
      if (slots.some(t=>t!==s && t.robot===s.robot && overlap(t,s))) {
        flags.add('ROBOT_DOUBLE_BOOKED'); evidence.push(slotLabel(s)+' 与同一机器人的其他班次重叠'); raise('REBALANCE_REQUIRED')
      }
      if (s.employeeId===null) {
        if (!isLocked) { flags.add('VACANT_SHIFT'); evidence.push(slotLabel(s)+' 待补岗'); raise('REBALANCE_REQUIRED'); targets.push({s,exclude:[]}) }
        continue
      }
      const e = person(s.employeeId), bad = record(inspect(db,slots,e,s))
      if (!bad.length || isLocked) continue
      if (bad.every(i=>i.kind==='soft')) { if (softDone.has(e.id)) continue; softDone.add(e.id) }
      targets.push({s, exclude:[e.id], recheck:bad.every(i=>i.kind!=='capability')})
    }
    if (lockedCount) evidence.push('已签到锁定 '+lockedCount+' 个班次，保持不动')
  } else if (req.mode==='swap') {
    const proposals = req.swaps.map(({shiftId,employeeId}) => {
      const s = slot(shiftId), e = person(employeeId)
      check(!locked(db,s),'该班次已签到锁定，不能调班',409)
      check(s.employeeId!==e.id,'这位同胞已在该班次，无需调班')
      const prev = s.employeeId
      s.employeeId = e.id
      return {s,e,prev}
    })
    for (const {s,e,prev} of proposals) {
      checked++
      const r = inspect(db,slots,e,s), bad = record(r)
      if (bad.length) targets.push({s, exclude:[e.id,prev].filter(Boolean)})
      else {
        evidence.push(slotLabel(s)+'：'+e.name+' 培训达标、具备认证、时段吻合，当天 '+hours(r.daily)+' 小时、本周 '+hours(r.weekly)+' 小时')
        plan.push({shiftId:s.id, employeeId:e.id, exclude:prev?[prev]:[]})
      }
    }
    summary = '评估 '+proposals.length+' 项调班请求：'+proposals.map(p=>slotLabel(p.s)+' 由 '+(p.prev?person(p.prev).name:'空位')+' 改为 '+p.e.name).join('；')
  } else {
    const absent = req.employeeId!==undefined ? person(req.employeeId) : person(slot(req.shiftId).employeeId ?? check(false,'该班次待补岗，无需缺勤处理'))
    const list = req.shiftId!==undefined ? [slot(req.shiftId)] : slots.filter(s=>s.day===req.day && s.employeeId===absent.id)
    check(list.every(s=>s.employeeId===absent.id),'该班次不是这位同胞的班次',409)
    for (const s of list) {
      checked++
      if (locked(db,s)) { evidence.push(slotLabel(s)+' 已签到，由上岗计时自动结算，不做改派'); continue }
      flags.add('ABSENCE_EVENT'); evidence.push(slotLabel(s)+'：'+absent.name+' 突发缺勤，需改派'); raise('REBALANCE_REQUIRED')
      s.excluded.push(absent.id)
      targets.push({s, exclude:[absent.id]})
    }
    summary = absent.name+' 突发缺勤：'+slotLabel({day:req.day,start:0,end:0,robot:0}).split(' ')[0]+' 涉及 '+list.length+' 个班次'
  }
  const swaps = recommend(db,slots,targets)
  for (const x of swaps) {
    if (x.to) plan.push({shiftId:x.shiftId, employeeId:x.to.id, exclude:x.exclude})
    else if (req.mode==='absence') plan.push({shiftId:x.shiftId, employeeId:null, exclude:x.exclude})
  }
  const unresolved = swaps.filter(x=>!x.to).length
  const zero = audit(db,slots).conflicts===0
  if (!zero) flags.add('RESIDUAL_CONFLICT')
  const fatigue = [...flags].filter(f=>/DOUBLE|REST|DAILY|WEEKLY_HOURS|NO_REST|SHIFT_TOO/.test(f))
  const capability = [...flags].filter(f=>/TRAINING|SKILL|AVAILABILITY|ON_LEAVE/.test(f))
  if (req.mode==='audit') summary = '逐一核对本周 '+checked+' 个班次：疲劳红线 '+fatigue.length+' 类、能力越界 '+capability.length+' 类、待补岗 '+slots.filter(s=>s.employeeId===null).length+' 个，每班≤3 小时、班间≥60 分钟、单日≤6 小时、单周≤20 小时'
  const best = swaps.filter(x=>x.to).map(x=>x.slot+' 改派 '+x.to.name).join('；')
  const reasoning = {
    SCHEDULE_APPROVED: req.mode==='swap' ? '调班后接班同胞的培训、技能认证、可工作时段与疲劳红线全部满足，可直接执行。'
      : req.mode==='absence' ? '缺勤同胞当天没有待上班次，无需调整。' : '本周排班满足每位同胞的可工作时段、培训认证与疲劳红线，零冲突。',
    REBALANCE_REQUIRED: capability.length ? '请求触及能力边界（'+capability.join('、')+'），不能直接上岗，已给出零冲突替代人选。'
      : req.mode==='absence' ? '突发缺勤导致班次空缺，已按工时均衡与偏好匹配给出替补。' : '排班存在空缺或软性疲劳风险，建议按推荐方案重排。',
    FATIGUE_GUARD_BLOCKED: '触发疲劳与工时红线（'+fatigue.join('、')+'），已拦截该安排并给出零冲突替代人选，保护同胞休息权。'
  }[level]
  const suggested_action = level==='SCHEDULE_APPROVED' ? (plan.length ? '一键执行调班并通知接班同胞' : '保持当前排班，按时提醒同胞休息')
    : best ? '一键采纳重排：'+best+(unresolved?'；另有 '+unresolved+' 个班次需人工协调':'') : '暂无零冲突人选，请店长人工协调或保留空位'
  // 排班建议只统计可执行性，按实际需要替班的岗位计算人选覆盖。
  const confidence = swaps.length ? (swaps.length-unresolved)/swaps.length : Number(zero)
  return {
    result:{
      decision:level, verdict_label:VERDICTS[level], confidence:Number(confidence.toFixed(2)), coverage:{checked,targets:swaps.length,unresolved}, reasoning,
      evidence:[summary,...[...new Set(evidence)]].slice(0,6), risk_flags:[...flags].slice(0,6), suggested_action,
      recommended_swaps:swaps.map(({exclude,...x})=>x), advisories:advice.slice(0,4),
      needs_human_review:unresolved>0 || !zero, auto_executed:false
    },
    plan
  }
}
