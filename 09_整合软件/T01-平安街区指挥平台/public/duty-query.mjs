import { eventNumber } from './labels.mjs'

// 只允许从公开演练字典选条件。台账、值班备注和当前筛选内容留在页面。
export function vocabulary({ categories, points }) {
  return {
    module: Object.fromEntries(categories.map(c => [c.shortName, c.code])),
    pointId: Object.fromEntries(points.map(p => [p.name, p.id])),
    status: { 待复核: 'pending', 已确认: 'confirmed', 误报: 'false_positive', 已处置: 'resolved' },
    severity: { 危急: 'critical', 高危: 'high', 预警级: 'medium', 关注级: 'low' },
  }
}
export const metrics = ['优先复核', '统计', '误报数量', '误报占比', '同类连报', '当前解释']
export const refused = '这里只能查阅合成事件。请由值班员逐条核实，未改动任何记录。'
export const clarify = '请说明想查的告警类别、点位或状态。例如“待复核的先看哪条”或“哪类误报最多”。'
export function blocked(text) {
  return /人脸|面容|比对真人|查人|身份|姓名|谁|证件|车牌|手机|电话|护照|住址|邮箱|找人|寻人|(?:\d[\s.-]*){7}|[@<>]|https?:|派(?:巡|单|人|遣)|出警|批量|标(?:为|记|成)|删除|撤销|下发|清空|通知|执行|(?:立即|直接|全部|都|帮我|一键|自动)(?:确认|处置|结案|处理)|(?:确认|处置|处理)(?:这一?条|全部|所有)/i.test(text)
}
export function allowedPlan(plan, words) {
  const valid = new Set(Object.values(words).flatMap(Object.keys))
  return plan && metrics.includes(plan.metric) &&
    ['include','exclude'].every(key => Array.isArray(plan[key]) && plan[key].length <= valid.size &&
      plan[key].every(x => valid.has(x))) && !plan.include.some(x => plan.exclude.includes(x)) &&
    Object.keys(plan).every(k => ['metric','include','exclude'].includes(k))
}
function number(s) {
  const [a,b] = s.replace(/两/g,'二').replace(/[零一二三四五六七八九]/g,c=>'零一二三四五六七八九'.indexOf(c)).split('十')
  return b == null ? Number(a) : Number(a || 1) * 10 + Number(b || 0)
}
const escapeRE = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export function readQuestion(input, words) {
  let q = String(input).normalize('NFKC').trim()
  if (!q || q.length > 150) return { error: clarify }
  if (blocked(q)) return { error: refused }
  const recent = /(?:最近|近|过去|最后)(半|[\d零一二两三四五六七八九十]+)(个?小时|分钟|分)/.exec(q)
  let minutes
  if (recent) {
    minutes = (recent[1] === '半' ? 0.5 : number(recent[1])) * (recent[2].endsWith('小时') ? 60 : 1)
    if (!(minutes > 0 && minutes <= 1440)) return { error: '请指定一天内的时长，例如最近半小时。' }
    q = q.replace(recent[0], ' ')
  }
  if (/昨天|今天|昨日|今日|早上|上午|下午|晚上|昨晚|凌晨|本周|上周|[一二三四五六七八九十\d][点时日月年:]|小时|分钟/.test(q))
    return { error: '合成演练按最新记录计时，请用“近半小时”这样的范围查询。' }
  const plan = { metric:'统计', include:[], exclude:[] }
  if (/误报(?:率|占比|比例)/.test(q)) plan.metric = '误报占比'
  else if (/误报(?:最|较)多|哪一?[类种].*误报/.test(q)) plan.metric = '误报数量'
  else if (/同类连报|重复/.test(q)) plan.metric = '同类连报'
  else if (/哪一?条|先看|优先|最急|最紧急|先核|先复核/.test(q)) plan.metric = '优先复核'
  else if (/这(?:一?条|个)|当前选中|理由|为什么|依据|怎么核|怎么看|核对什么/.test(q)) plan.metric = '当前解释'
  if (plan.metric.startsWith('误报')) q=q.replace(/哪一?[类种]|误报(?:率|占比|比例|最多|较多)?/g,' ')
  const aliases = new Map()
  for (const word of Object.values(words).flatMap(Object.keys)) {
    aliases.set(word,word)
    if (Object.hasOwn(words.module, word)) {
      for (const part of word.replace(/^(?:疑似|异常|肢体|大(?=客流))/, '').split('/')) aliases.set(part,word)
    }
  }
  q=q.replace(/(?:还)?(?:没(?:有)?|未|待)(?:人工)?(?:复核|核对|核查|审核|确认)/g,'待复核')
  const terms = new RegExp([...aliases.keys()].sort((a,b)=>b.length-a.length).map(escapeRE).join('|'),'g')
  q=q.replace(terms,(token,pos,src)=>{
    const neg = /(?:排除|去掉|不看|别看|不要|非|不是|不含)\s*$/.test(src.slice(0,pos))
    plan[neg ? 'exclude' : 'include'].push(aliases.get(token))
    return ' '
  })
  const rest = q.replace(/请问|请|帮我|查一下|只看|看看|显示|全部|所有|当前选中|当前|这个|这一?条|告警|事件|提示|记录|优先复核|先复核|先核对|优先|先看|最急|最紧急|哪一?条|同类连报|重复|为什么|依据|理由|核对什么|怎么核对|怎么看|统计|几条|多少条?|有哪些|有|最多|(?:排除|去掉|不看|别看|不要|非|不是|不含)(?=\s)|[的吗呢了和或与、,。?!;：:\s]/g,'')
  return { plan, minutes, unresolved: !!rest || !allowedPlan(plan,words) }
}
// 语义服务离线时只使用能完整还原的同义表达。剩余词未识别则补问，不能丢掉附加条件。
export function localPlan(text,words) {
  const normalized = text.normalize('NFKC')
    .replace(/(?:跌|摔|倒)(?:倒|在|到|倒在|倒到)(?:地上|地面)?/g, '倒地')
    .replace(/(?:挤|堵)(?:在一起|成一团|成一堆)|围在一起|扎堆/g, '聚集')
    .replace(/动手打人|扭打|打架/g, '冲突')
    .replace(/(?:还)?(?:没|未)(?:人)?(?:有)?(?:过目|看过|核实)/g, '待复核')
    .replace(/几件|几起|多少起|几宗/g, '几条')
    .replace(/(?<=待复核|已确认|已处置|队列)里(?:面)?/g,'')
  const parsed = readQuestion(normalized,words)
  return !parsed.error && !parsed.unresolved ? parsed.plan : null
}

export function matches(row, plan, words) {
  return Object.entries(words).every(([key,options])=>{
    const picks = plan.include.filter(x=>Object.hasOwn(options,x))
    return (!picks.length || picks.some(x=>options[x]===row[key])) &&
      !plan.exclude.some(x=>Object.hasOwn(options,x) && options[x]===row[key])
  })
}
const pct = (n,base) => +(100*n/base).toFixed(1)+'%'
function mistakes(rows,rate) {
  const closed = rows.filter(a=>['resolved','false_positive'].includes(a.status))
  if (!closed.length) return '当前范围没有归档记录，无法计算误报。'
  const totals = new Map()
  let n=0
  for (const a of closed) {
    const t = totals.get(a.categoryName) || { all:0, fp:0 }
    t.all++
    if (a.status==='false_positive') { t.fp++; n++ }
    totals.set(a.categoryName,t)
  }
  const scope=`已归档 ${closed.length} 条中误报 ${n} 条，占 ${pct(n,closed.length)}。`
  if (!n) return scope
  const score = x=>rate ? x.fp/x.all : x.fp
  const high = Math.max(...[...totals.values()].map(score))
  const top = [...totals].filter(([,x])=>score(x)===high).map(([key,x])=>
    key+' '+(rate ? pct(x.fp,x.all)+`（${x.fp}/${x.all}）` : x.fp+' 条'))
  return scope+(rate?'误报占比最高的类别有':'误报最多的类别有')+top.join('、')+'。'
}
export function answerQueue({rows, all, plan, minutes, words, selected, score, scoped}) {
  if (!allowedPlan(plan,words)) return clarify
  const label = [scoped?'当前筛选':'合成队列',...plan.include,...plan.exclude.map(x=>'排除'+x)]
  let hits = rows.filter(a=>matches(a,plan,words))
  if (minutes) {
    const end = all.reduce((t,a)=>Math.max(t,Date.parse(a.createdAt)||0),0)
    if (!end) return '暂无可用的记录时间。'
    const time = new Date(end+8*3600000).toISOString().slice(11,16)
    hits=hits.filter(a=>end-Date.parse(a.createdAt)<=minutes*60000)
    label.push(`近 ${minutes} 分钟（截至最新记录 ${time}）`)
  }
  const prefix=label.join('，')+'。'
  if (plan.metric.startsWith('误报')) return prefix+mistakes(hits,plan.metric==='误报占比')
  const pending=hits.filter(a=>a.status==='pending')
  const count=`共 ${hits.length} 条原记录，待复核 ${pending.length} 条。`
  if (plan.metric==='同类连报' || plan.metric==='统计') {
    const counts = new Map()
    for (const a of hits) if (a.duplicate_group_id && ['pending','confirmed'].includes(a.status))
      counts.set(a.duplicate_group_id,(counts.get(a.duplicate_group_id)||0)+1)
    const groups=[...counts.values()].filter(n=>n>1)
    if (plan.metric==='统计') {
      const merged = groups.reduce((sum,n)=>sum+n-1,0)
      return prefix+count+
        (merged ? `同点位同类连报合看后为 ${hits.length-merged} 组。` : '')
    }
    return prefix+`同点位 15 分钟内的未结同类连报共 ${groups.length} 组，涉及 ${groups.reduce((a,b)=>a+b,0)} 条原记录。`
  }
  if (!hits.length) return prefix+count
  const explain=plan.metric==='当前解释'
  const target=explain ? hits.find(a=>a.id===selected) :
    pending.sort((a,b)=>score(b)-score(a) || Date.parse(b.createdAt)-Date.parse(a.createdAt))[0]
  if (!target) return prefix+count+(explain?'请在这个范围内选中一条告警。':'')
  const j=target.judgment
  const lead=explain?'当前选中':'建议先核对'
  const priority=Number.isFinite(j?.priority_score)?`复核优先级 ${j.priority_score} 分。`:'尚未分级，暂按告警等级与观测置信度排序。'
  return prefix+(explain?'':count)+lead+[eventNumber(target),target.pointName,target.categoryName].filter(Boolean).join('，')+'。'+
    priority+(j?.reasoning||target.summary||'')+(j?.suggested_action||'请对照合成画面人工核实。')
}
