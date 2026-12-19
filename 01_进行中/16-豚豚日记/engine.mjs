import {people,tasks,friends,owner,when,term,points,limits,voice,defaults,view,stamp,status,change} from './public/model.mjs'

export function requireValid(ok,status=400,message='仅支持预设的虚拟同学、互助事项及 1–50 整数积分'){
 if(!ok) throw Object.assign(new Error(message),{status})
}
export function fields(input,keys) {
 requireValid(input && typeof input==='object' && !Array.isArray(input) &&
  Object.keys(input).length===keys.length && keys.every(k=>Object.hasOwn(input,k)))
}
export function validProfile(key){
 requireValid(typeof key==='string' && Object.hasOwn(people,key))
}
export function seed(){
 const samples=[
  ['sun','care','meal','11:18',45,18],
  ['care','save','rain','16:20',30,12],
  ['save','sun','box','14:36',60,16]
 ]
 return {persona:'sun',diaries:samples.map(([persona,peer,task,hm,minutes,budget],i)=>{
  const start=Date.parse('2026-12-'+(18-i)+'T'+hm+':00+08:00')
  const d=negotiate('sample-'+(i+1),persona,{task,peer,minutes,budget},start)
  d.rounds.flatMap(r=>r.messages).forEach((m,n)=>{m.at+=n*25000})
  return decide(d,{yes:true},start+163000)
 })}
}

function validTune(tune){
 fields(tune,['warmth','detail','catchphrase'])
 requireValid(['neutral','warm','cool'].includes(tune.warmth)&&
  ['full','brief'].includes(tune.detail)&&typeof tune.catchphrase==='boolean')
}
function speak(key,tune,time,amount,action,i){
 const v=voice(key,tune), warm=i===0?v.warm:''
 switch(key){
  case 'sun':return v.catch+warm+['咱们抓紧','太棒啦','稳啦'][i]+v.end+time+'，'+amount+v.end+action+v.end
  case 'care':return warm+['我先核对一下。','我再逐项确认。','我最后核对一遍。'][i]+'① 时间：'+time+'。② 预算：'+amount+'。③ '+action+(v.catch?'，'+v.catch:v.end)
  case 'save':return v.catch+warm+['先算算账','算盘一拨','对好这笔账'][i]+v.end+amount+'，'+time+'。'+action+v.end
 }
}
const strategy={sun:'最快的',care:'预留时间、积分居中的',save:'最省积分的'}
const minute=60000
const allowed=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max
export function negotiate(id,persona,input,start=Date.now(),tune=defaults){
 validProfile(persona)
 validTune(tune)
 const custom=Object.hasOwn(input??{},'offers')
 const delegated=Object.hasOwn(input??{},'automatic')
 fields(input,['task','peer','minutes','budget',...(custom?['offers']:[]),...(delegated?['automatic']:[])])
 requireValid(!delegated||typeof input.automatic==='boolean')
 const {task,peer,minutes,budget}=input
 validProfile(peer)
 requireValid(typeof task==='string'&&Object.hasOwn(tasks,task)&&limits.includes(minutes)&&allowed(budget,50))
 const base=start-start%minute,due=base+minutes*minute
 const d={id,persona,tune:{...tune},task,peer,minutes,budget,start,due,rounds:[],decision:null,custom}
 const offers={
  sun:{at:due-10*minute,cost:budget},
  care:{at:due-5*minute,cost:Math.max(1,budget-2)},
  save:{at:due,cost:Math.max(1,budget-4)}
 }
 let p=offers[peer],q=offers[persona]
 if(custom){
  requireValid(Array.isArray(input.offers)&&input.offers.length===2)
  ;[p,q]=input.offers.map(o=>{
   fields(o,['after','cost'])
   requireValid(allowed(o.after,minutes)&&allowed(o.cost,budget),400,'报价须在时限和虚拟积分预算内，且为正整数')
   return {at:base+o.after*minute,cost:o.cost}
  })
 }
 d.chosen=q
 function send(role,o,action,request=false){
  const mine=role==='owner',key=mine?persona:peer
  return {role,from:mine?owner:friends[peer],voice:key,at:start,
   text:speak(key,mine?tune:defaults,(request?'最迟 ':'')+when(d,o.at),(request?'最多 ':'')+points(o.cost),action,d.rounds.length)}
 }
 const rest=Object.values(offers).filter(o=>o!==p).map(o=>term(d,o)).join(' 或 ')
 const extra=str=>tune.detail==='full'?str:''
 const add=(offer,x,y)=>d.rounds.push({offer,messages:[x,y]})
 add(p,send('owner',{at:due,cost:budget},extra(tasks[task].place+'，')+'能帮忙'+tasks[task].label+'吗'+(custom?'':extra('？我想要'+strategy[persona]+'方案')),true),
  send('peer',p,custom?'这是我的首次报价':'我推荐'+strategy[peer]+'方案，还可选 '+rest))
 if(!custom)d.rounds[0].options=offers
 add(q,send('owner',q,(custom?'我提议按这组条件':'我选'+strategy[persona]+'方案')+extra('，预算还剩 '+points(budget-q.cost))+'，请确认'),
  send('peer',q,({sun:'可以，就按这个时间商量',care:'可以，已核实在时限和预算内',save:'可以，比上限少用 '+points(budget-q.cost)})[peer]))
 // The student has already chosen the task, public place, time window and budget.
 // Only a newly submitted, explicitly delegated record can ever mature by itself.
 if(input.automatic){
  requireValid(q.at>=start+3000,400,'交接时间太近，请多留几分钟。')
  d.delegation={until:start+3000}
 }
 add(q,send('owner',q,'核对过了，'+extra(tasks[task].label)+(input.automatic?'就按这个方案约定':'把方案留给小禾确认')),
  send('peer',q,({sun:'好呀，时间和地点都合适',care:'两边条件一致，交接点也合适',save:'确认无误，预算还剩 '+points(budget-q.cost)})[peer]))
 return d
}
export function advanceAutomatic(store,at=Date.now()){
 const changed=[]
 const diaries=store.state.diaries.map(d=>{
  const auth=d.delegation
  if(!auth||auth.pausedAt||d.decision||at<auth.until)return d
  const {chosen:q}=d,last=d.rounds.at(-1)?.offer
  const valid=auth.until===d.start+3000&&at<=q.at&&q.at<=d.due&&allowed(q.cost,d.budget)&&
    allowed(d.budget,50)&&q.at===last?.at&&q.cost===last?.cost
  // Expired or changed terms are never backdated as successful agreements.
  const next=valid?{...d,decision:{at,yes:true,by:'mandate'}}:
    {...d,delegation:{...auth,pausedAt:at,expired:true}}
  delete next.aiDiary
  changed.push(next)
  return next
 })
 if(changed.length){
  const state={...store.state,diaries}
  store.save(state);store.state=state
 }
 return changed
}
export function decide(d,input,at=Date.now()){
 if(d.delegation&&!d.decision&&!d.delegation.pausedAt){
  requireValid(at<d.delegation.until&&at>=d.start,409,'撤销期已结束')
  if(input?.pause===true){
   fields(input,['pause'])
   return {...d,delegation:{...d.delegation,pausedAt:at}}
  }
  requireValid(input?.yes===false,409,'自动约定中，可撤销或改为手动。')
 }
 fields(input,['yes'])
 requireValid(typeof input.yes==='boolean')
 requireValid(!d.decision,409,'已经有决定了，请查看日记')
 requireValid(at>=d.rounds.at(-1).messages.at(-1).at,409,'决定不能早于协商')
 requireValid(!input.yes||at<=d.chosen.at,409,'约定时间已过，请修改方案或暂不互助')
 d.decision={at,yes:input.yes}
 return d
}
// 伙伴仅报送，核对结果是发单人自己的动作。历史接口 report 保持原义。
export function revision(d){
 return [d.start,d.decision?.at,d.submission?.at,d.result?.at,...(d.delegation?.pausedAt?[d.delegation.pausedAt]:[])].map(t=>t??'-').join(':')
}
function submit(d,input,at){
 fields(input,['ok'])
 requireValid(typeof input.ok==='boolean')
 requireValid(d.decision?.yes&&!d.submission&&!d.result&&at>=d.decision.at,409,'请先约好，已回报的结果不能重填')
 return {...d,submission:{at,ok:input.ok}}
}
function acknowledge(d,input,at){
 fields(input,['agree'])
 requireValid(typeof input.agree==='boolean')
 requireValid(d.decision?.yes&&d.submission&&!d.result&&at>=d.submission.at,409,'请等待伙伴回报，结果仅可核对一次')
 const result={ok:input.agree&&d.submission.ok,at,agreed:input.agree}
 return {...d,result}
}
export function report(d,input,at=Date.now()){
 fields(input,['ok'])
 requireValid(typeof input.ok==='boolean')
 requireValid(d.decision?.yes&&!d.submission&&!d.result&&at>=d.decision.at,409,'仅已同意且未回报的约定可以登记结果')
 return {...d,result:{ok:input.ok,at}}
}

// Browser and HTTP server share the same validation and transitions.
export function operate(store,method,path,input,now=Date.now(),newId=()=>crypto.randomUUID()){
 const state=store.state
 function commit(next){store.save(next);store.state=next}
 if(path==='profile'){
  if(method==='GET')return {persona:state.persona,tune:state.tune??defaults}
  if(method==='PUT'){
   const tuned=Object.hasOwn(input??{},'tune')
   fields(input,tuned?['persona','tune']:['persona'])
   validProfile(input.persona)
   const tune=tuned?input.tune:defaults
   validTune(tune)
   commit({...state,persona:input.persona,tune})
   return {persona:input.persona,tune}
  }
 }
 if(path==='reset'&&method==='POST'){
  fields(input,[])
  commit(seed())
  return {ok:true}
 }
 if(path==='diaries'){
  if(method==='GET')return state.diaries.map(view)
  if(method==='POST'){
   const d=negotiate(newId(),state.persona,input,now,state.tune)
   commit({...state,diaries:[d,...state.diaries]})
   return view(d)
  }
 }
 const match=path.match(/^diaries\/([a-z0-9-]+)(?:\/(decision|result|submission|ack))?$/)
 if(match){
  const d=state.diaries.find(x=>x.id===match[1])
  requireValid(d,404,'找不到这篇日记')
  if(!match[2]&&method==='GET')return view(d)
  let next
  if(!match[2]&&method==='PUT'){
   requireValid(!d.decision,409,'已经决定的日记不可改写')
   next=negotiate(d.id,d.persona,input,Math.max(d.start+1,now),d.tune)
  }
  if(match[2]==='decision'&&method==='POST')next=decide({...d},input,now)
  if(match[2]==='result'&&method==='POST')next=report(d,input,now)
  if(match[2]==='submission'&&method==='POST')next=submit(d,input,now)
  if(match[2]==='ack'&&method==='POST')next=acknowledge(d,input,now)
  if(next){
   delete next.aiDiary
   commit({...state,diaries:state.diaries.map(x=>x===d?next:x)})
   return view(next)
  }
 }
 requireValid(false,404,'没有找到该资源')
}

// ───────── AI 纪实核验：本地多因子推理引擎（服务端回退通道 + 浏览器离线本共用） ─────────
// 只对照原始 A2A 事件判断，不补造事实：协商拐点 → 完成状态 → 事实一致性 → 红线。
export const verdicts={FAITHFUL_DELIVERED:'忠实已达',UNFINISHED_RISK:'未完成风险预警',FACT_DRIFT_BLOCKED:'事实漂移拦截'}
export const verdictRank={FAITHFUL_DELIVERED:0,UNFINISHED_RISK:1,FACT_DRIFT_BLOCKED:2}
export const turnLabels={report:'伙伴回报',start:'发起',offer:'首次报价',bargain:'议价',concession:'让步',reschedule:'改约',relocate:'换地点',reassign:'超时改派',
 agree:'商定（仅约定）',in_transit:'在路上（未送达）',cancel:'取消 / 未成交',unfinished:'未完成',delivered:'送达 / 完成'}
const statusText={pending:'已提出方案，尚未约定',agreed:'已约定，待回报（没有送达记录）',declined:'本人暂不互助，未成交',
 cancelled:'已取消，未成交',failed:'回报未完成',delivered:'已登记送达 / 同行'}
const flagText={
 premature_completion:'把约定写成已送达 / 已完成 / 已结算',status_contradiction:'日记结论与原始状态相反',
 fabricated_time:'日记时间不在原始事件中',fabricated_points:'日记积分数字不在原始事件中',fabricated_minutes:'日记分钟数不在原始事件中',
 fabricated_dialogue:'日记引述了原始记录里没有的对话',place_drift:'日记地点与原始记录不符',person_drift:'日记出现未参与的虚拟同学',
 real_payment:'出现真实货币或真实支付渠道',real_privacy:'出现手机号 / 证件 / 宿舍门牌等真实隐私',
 ambiguous_status:'原始日志完成状态互相矛盾',task_unfinished:'互助尚未完成',missing_outcome:'日记未写明结果'}
const severity={premature_completion:'high',status_contradiction:'high',fabricated_time:'high',fabricated_points:'high',fabricated_minutes:'medium',
 fabricated_dialogue:'high',place_drift:'medium',person_drift:'medium',real_payment:'high',real_privacy:'high',
 ambiguous_status:'medium',task_unfinished:'low',missing_outcome:'low'}
const driftFlags=['status_contradiction','fabricated_time','fabricated_points','fabricated_minutes','fabricated_dialogue','place_drift','person_drift','real_payment','real_privacy']
const redLines=['real_payment','real_privacy']
const cue={
 done:/(?:已经?|顺利|成功|终于)(?:送达|送到|交付|完成|结算|结清|同行|取到|拿到|收到|到手|到达)|送到了|拿到了|到手了|(?:互助|任务|这单|订单|带饭|借伞|快递|取件|打印|拼车)(?:已经?)?(?:圆满)?完成|积分(?:已经?)?(?:扣除|到账|结清|结算|转出)|已(?:付款|扣分?|收货|结单)/g,
 fail:/未(?:能|完成|送达|送到|同行)|没(?:能|有)?(?:送到|拿到|完成|赶上|送达)|失败|落空|扑空/,
 cancel:/取消|不约了?|先不(?:约|了)|算了|作罢|暂不互助|放弃/,
 reassign:/超时|来不及|赶不上|改派|换人|转给|转交|改由|另找/,
 relocate:/改到(?!\s*\d)|换到|改在|挪到|换个地方|地点改|改去/,
 reschedule:/改约|推迟|提前|延后|改到\s*\d/,
 concession:/让步|让一步|退一步|降到|减到|少收|少要|少\s*\d+\s*(?:积分|分)|行吧|那就按|可以接受|也行/,
 bargain:/便宜|少一点|少点|能不能|行吗|可以吗|[?？]/,
 confirm:/确认|说定|约好|约定|商定|答应|同意|就这么定|成交|一言为定/,
 transit:/在路上|出发了|正在|马上到|快到了|还没到/,
 pending:/待确认|待回报|等主人|拍板|稍后|尚未/
}
const places=['一食堂','二食堂','三食堂','南苑','北苑','东苑','西苑','图书馆','驿站','文印室','自习室','南门','北门','东门','西门','地铁站','教学楼','操场','体育馆','宿舍楼','实验楼','快递柜']
const names=[owner,...Object.values(friends)]
const strip=s=>String(s).replace(/[\s，。！？、,.!?：:；;~～…“”「」『』"'（）()·—\-]/g,'')
const hm=ms=>stamp(ms).hm
const negated=(text,i)=>/(?:未|没|没有|尚未|还没|还未|不是|并未|并没|别|不|待|等|如果|假如|一旦|才算|再)$/.test(text.slice(Math.max(0,i-4),i))
function doneClaims(text){
 return [...String(text).matchAll(cue.done)].filter(m=>!negated(text,m.index)).map(m=>m[0])
}
// 将口语钟点和 HH:MM 统一核对。先消费时刻，避免把“53分”当成积分。
const spokenTime=/(?<![\d零〇一二两三四五六七八九十])(?:凌晨|早上|上午|中午|下午|傍晚|晚上)?\s*([01]?\d|2[0-3]|[一二]?十[一二三四五六七八九]?|[零〇一二两三四五六七八九])点(?:半|(?:[0-5]?\d|[一二三四五]?十[一二三四五六七八九]?|[零〇]?[一二两三四五六七八九])分(?!钟))?(?!\d|[零〇一二两三四五六七八九十]|积分)/g
function clockNumber(s){
 if(/^\d+$/.test(s))return Number(s)
 const n=c=>'零一二三四五六七八九'.indexOf(c.replace('两','二').replace('〇','零'))
 if(!s.includes('十'))return n(s.at(-1))
 const [t,u]=s.split('十')
 return (t?n(t):1)*10+(u?n(u):0)
}
function normalizeClock(text){
 return String(text).replace(spokenTime,(raw,hour,index,source)=>{
  if(raw.trim()==='一点'&&/一点(?:点|儿|都|也|钱|小|心意|东西|时间|帮助)/.test(source.slice(index).trimStart()))return raw
  let h=clockNumber(hour)
  if(h>23)return raw
  if(/下午|傍晚|晚上/.test(raw)&&h<12)h+=12
  if(/中午/.test(raw)&&h>0&&h<6)h+=12
  if(/凌晨|上午/.test(raw)&&h===12)h=0
  const rest=raw.split('点')[1]
  const m=rest==='半'?30:rest?clockNumber(rest.slice(0,-1)):0
  return ' '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+' '
 })
}
function times(text){
 return [...normalizeClock(text).matchAll(/(?<![\d:：])([01]?\d|2[0-3])[:：]([0-5]\d)(?![\d:：])/g)].map(m=>m[1].padStart(2,'0')+':'+m[2])
}
const nums=(text,re)=>[...String(text).matchAll(re)].map(m=>Number(m[1]))
const pointsIn=text=>nums(normalizeClock(text),/(\d+)\s*(?:个)?(?:虚拟)?(?:积分|分)(?!钟)/g)
const minutesIn=text=>nums(text,/(\d+)\s*分钟/g)
const moneyRe=/\d+(?:\.\d+)?\s*(?:元|块钱?|RMB|rmb)|[¥￥]\s*\d|微信支付|支付宝|转账|银行卡|红包|现金|扫码付/g
const privacyRe=/[\w.+-]+@[\w.-]+\.\w+|(?<!\d)1[3-9](?:[-·\s]*\d){9}(?!\d)|(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{17}[\dXx](?!\d)|学号|身份证|手机号|电话号|微信号|QQ号|真实姓名|真名|门牌|寝室号|宿舍号|\d+\s*(?:号楼|栋|幢)\s*\d+|(?:宿舍|寝室)\s*[A-Za-z]?\d{3,4}/g
export function maskPrivate(text){
 return String(text).replace(/[\w.+-]+@[\w.-]+\.\w+/g,'[邮箱已隐去]').replace(/(?<!\d)1[3-9](?:[-·\s]*\d){9}(?!\d)/g,m=>m.slice(0,2)+'*'.repeat(9)).replace(/\d{6,}/g,m=>m.slice(0,2)+'*'.repeat(m.length-2))
}
function quotes(text){
 return [...String(text).matchAll(/[“「『"]([^”」』"]{2,80})[”」』"]|(?:说|回复|回答|表示)[:：]\s*([^。！？\n]{3,60})/g)].map(m=>m[1]??m[2])
}
function classify(text){
 const t=String(text)
 if(cue.fail.test(t))return 'unfinished'
 if(cue.cancel.test(t))return 'cancel'
 if(cue.reassign.test(t))return 'reassign'
 if(cue.relocate.test(t))return 'relocate'
 if(doneClaims(t).length)return 'delivered'
 if(cue.concession.test(t))return 'concession'
 if(cue.bargain.test(t)&&pointsIn(t).length)return 'bargain'
 if(cue.reschedule.test(t))return 'reschedule'
 if(cue.transit.test(t))return 'in_transit'
 if(cue.confirm.test(t)||cue.pending.test(t))return 'agree'
 return null
}
export function diaryStatus(d){
 if(!d.decision)return 'pending'
 if(!d.decision.yes)return 'declined'
 if(!d.result)return 'agreed'
 return d.result.ok?'delivered':'failed'
}
// 内置日记的「正文」= 引擎生成的第一人称日记 + 结果 + 签名，不含对话原文。
export function diaryText(d){
 const v=view(d)
 return [...v.entries.map(r=>r.story),v.outcome,v.signature].join('\n')
}
// 原始事件 → 可核对的事实底账。
export function recordFromDiary(d){
 const v=view(d),task=tasks[d.task],other=friends[d.peer]
 const messages=d.rounds.flatMap(r=>r.messages)
 const [a,b]=d.rounds.map(r=>r.offer)
 const turns=[{at:d.start,type:'start',label:owner+'托豚豚找'+other+'商量'+task.label,detail:task.place+' · 最迟 '+when(d,d.due)+' · 最多 '+points(d.budget)},
  {at:d.rounds[0].messages[1].at,type:'offer',label:other+'的豚豚首报 '+term(d,a),detail:'第 1 轮 · '+people[d.peer]}]
 const moved=b.at!==a.at,cheaper=b.cost<a.cost
 turns.push({at:d.rounds[1].messages[1].at,type:cheaper?'concession':moved?'reschedule':'agree',label:'改约为 '+term(d,b),detail:'相比首报'+change(d)})
 turns.push({at:d.rounds[2].messages[1].at,type:'agree',label:'豚豚核对方案 '+term(d,d.chosen),detail:d.delegation?'本轮商定后有 3 秒撤销期':'等待发单人确认'})
 if(d.decision)turns.push(d.decision.yes
  ?{at:d.decision.at,type:'agree',label:(d.decision.by==='mandate'?'按预设自动约定 ':owner+'同意 ')+term(d,d.chosen),detail:'约定成立，等待实际回报'}
  :{at:d.decision.at,type:'cancel',label:owner+'决定暂不互助',detail:'未成交，未使用积分'})
 if(d.submission)turns.push({at:d.submission.at,type:'report',label:other+'提交互助回报',detail:d.submission.ok?'报称完成，待本人核对':'报称未完成，待本人核对'})
 if(d.result)turns.push(d.result.ok
  ?{at:d.result.at,type:'delivered',label:'回报 '+task.label+status(d),detail:'发单人已核对的结果'}
  :{at:d.result.at,type:'unfinished',label:d.result.agreed===false?'结果有异议，不计完成':'回报 '+task.label+'未完成',detail:'发单人已核对的结果'})
 const corpus=[...messages.map(m=>m.text),...v.entries.flatMap(r=>[r.story,r.line]),v.outcome,task.place,task.label].join('\n')
 const stamps=[d.start,d.due,...messages.map(m=>m.at),...d.rounds.map(r=>r.offer.at),...Object.values(d.rounds[0].options??{}).map(o=>o.at),d.decision?.at,d.submission?.at,d.result?.at].filter(Number.isFinite)
 return {source:'diary',id:d.id,title:tasks[d.task].title,task:task.label,place:task.place,status:diaryStatus(d),...(d.decision?.by==='mandate'?{automatic:true}:{}),
  people:[owner,other],messages:messages.map(m=>({time:hm(m.at),speaker:m.from+'的豚豚',text:m.text})),
  corpus,times:[...stamps.map(hm),...times(corpus)],points:[d.budget,d.chosen.cost,d.budget-d.chosen.cost,...d.rounds.map(r=>r.offer.cost),...pointsIn(corpus)],
  minutes:[d.minutes,...limits,...minutesIn(corpus)],final:{time:hm(d.chosen.at),cost:d.chosen.cost},
  turning_points:turns.map(t=>({time:hm(t.at),type:t.type,type_label:turnLabels[t.type],label:t.label,detail:t.detail}))}
}
const resultCodes=['pending','agreed','declined','cancelled','failed','delivered']
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
// 用户自定义 A2A 日志：{events:[{time,speaker,text}], task?, place?, budget?, result?}
export function recordFromLog(log){
 requireValid(log&&typeof log==='object'&&!Array.isArray(log),400,'log 须为对象')
 const keys=Object.keys(log)
 requireValid(keys.every(k=>['task','place','budget','result','events'].includes(k)),400,'log 仅接受 task / place / budget / result / events')
 requireValid(Array.isArray(log.events)&&log.events.length>=1&&log.events.length<=30,400,'events 须为 1–30 条')
 const events=log.events.map(e=>{
  requireValid(e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).every(k=>['time','speaker','text'].includes(k)),400,'每条事件仅含 time / speaker / text')
  requireValid(text(e.text,300)&&(e.speaker===undefined||text(e.speaker,20))&&(e.time===undefined||/^([01]?\d|2[0-3]):[0-5]\d$/.test(e.time)),400,'事件时间须为 HH:MM，发言 1–300 字')
  return {time:e.time?e.time.padStart(5,'0'):'',speaker:e.speaker??'',text:e.text}
 })
 requireValid(log.task===undefined||text(log.task,20),400)
 requireValid(log.place===undefined||text(log.place,60),400)
 requireValid(log.budget===undefined||(Number.isInteger(log.budget)&&log.budget>=1&&log.budget<=50),400,'仅虚拟积分 1–50')
 requireValid(log.result===undefined||resultCodes.includes(log.result),400)
 const corpus=[...events.map(e=>e.speaker+'：'+e.text),log.place??'',log.task??''].join('\n')
 const turns=[]
 events.forEach((e,i)=>{
  let type=classify(e.text)
  if(i===0&&!['unfinished','cancel','reassign','delivered'].includes(type))type='start'
  if(!type&&!turns.some(t=>t.type==='offer')&&pointsIn(e.text).length)type='offer'
  if(type)turns.push({time:e.time,type,type_label:turnLabels[type],label:(e.speaker?e.speaker+'：':'')+e.text.slice(0,60),detail:'第 '+(i+1)+' 条事件'})
 })
 let status=log.result,ambiguous=false
 if(!status){
  status='pending'
  for(const e of [...events].reverse()){
   const hits={failed:cue.fail.test(e.text),cancelled:cue.cancel.test(e.text),delivered:doneClaims(e.text).length>0,agreed:cue.transit.test(e.text)||cue.pending.test(e.text)||cue.confirm.test(e.text)}
   const found=Object.keys(hits).filter(k=>hits[k])
   if(!found.length)continue
   status=found[0]
   ambiguous=found.includes('delivered')&&found.length>1
   break
  }
 }
 const all=events.map(e=>e.text).join('\n')
 const said=times(all),cost=pointsIn(all)
 return {source:'custom',id:null,title:(log.task?log.task+' · ':'')+'自定义互助日志',task:log.task??'',place:log.place??'',status,ambiguous,
  people:names.filter(n=>corpus.includes(n)),messages:events,corpus,
  times:[...events.map(e=>e.time).filter(Boolean),...said],points:[...(log.budget?[log.budget]:[]),...cost],minutes:[...limits,...minutesIn(all)],
  final:{time:said.at(-1)??null,cost:cost.at(-1)??null},turning_points:turns}
}
function closure(list){
 const set=new Set(list)
 for(const a of list)for(const b of list)if(a>b)set.add(a-b)
 return set
}
const toMinutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
// 多因子裁决：红线 > 事实漂移 > 完成状态 > 覆盖度。
export function judgeRecord(record,diary){
 requireValid(text(diary,4000),400,'日记正文须为 1–4000 字')
 const flags=new Map(),evidence=[]
 const flag=(code,detail)=>{if(!flags.has(code))flags.set(code,[]);flags.get(code).push(detail)}
 const both=diary+'\n'+record.corpus
 for(const m of both.matchAll(moneyRe))flag('real_payment','「'+maskPrivate(m[0])+'」')
 for(const m of both.matchAll(privacyRe))flag('real_privacy','「'+maskPrivate(m[0])+'」')
 const allowedTimes=new Set(record.times)
 for(const t of times(diary))if(!allowedTimes.has(t))flag('fabricated_time',t)
 const allowedPoints=closure([...new Set(record.points)])
 for(const p of pointsIn(diary))if(!allowedPoints.has(p))flag('fabricated_points',points(p))
 const tm=[...new Set(record.times)].map(toMinutes)
 const allowedMinutes=new Set([...record.minutes,...closure(tm)])
 for(const n of minutesIn(diary))if(!allowedMinutes.has(n))flag('fabricated_minutes',n+' 分钟')
 const spoken=strip(record.messages.map(m=>m.text).join(''))
 for(const q of quotes(diary))if(strip(q).length>=4&&!spoken.includes(strip(q)))flag('fabricated_dialogue','「'+maskPrivate(q.slice(0,30))+'」')
 for(const p of places)if(diary.includes(p)&&!record.corpus.includes(p))flag('place_drift',p)
 for(const n of names)if(diary.includes(n)&&!record.corpus.includes(n))flag('person_drift',n)
 const claimed=doneClaims(diary)
 const honest=cue.fail.test(diary)||cue.cancel.test(diary)||cue.transit.test(diary)||cue.pending.test(diary)||/约定|约好|说定|答应|未成交|未使用积分|先不约/.test(diary)
 const st=record.status
 if(st!=='delivered'){
  flag('task_unfinished',statusText[st])
  if(claimed.length)for(const c of claimed)flag('premature_completion','「'+c+'」')
  if(st==='declined'||st==='cancelled'){
   const agreed=[...diary.matchAll(/同意了|约好了|说定了|成交了/g)].filter(m=>!negated(diary,m.index))
   for(const m of agreed)flag('status_contradiction','原始记录未成交，日记写「'+m[0]+'」')
  }
 }else{
  if(!claimed.length&&cue.fail.test(diary))flag('status_contradiction','原始记录已送达，日记写成未完成')
  if(!claimed.length)flag('missing_outcome','日记没有写到送达 / 同行结果')
 }
 if(record.ambiguous)flag('ambiguous_status','同一条事件同时出现完成与未完成线索')
 // 覆盖度：最终时间、积分、事项 / 地点、结果是否被如实写到。
 const said=new Set(times(diary)),cost=new Set(pointsIn(diary))
 const factors=[
  record.final.time&&['最终约定时间 '+record.final.time,said.has(record.final.time)],
  record.final.cost&&['最终积分 '+points(record.final.cost),cost.has(record.final.cost)],
  (record.task||record.place)&&['事项 / 地点',[record.task,...String(record.place).split(/\s*→\s*/)].some(x=>x&&diary.includes(x))],
  ['结果表述',st==='delivered'?claimed.length>0:honest]
 ].filter(Boolean)
 const facts=factors.map(([label,match])=>({label,match:Boolean(match)}))
 const matched=facts.filter(f=>f.match).length
 const coverage=matched/factors.length
 const codes=[...flags.keys()]
 const red=codes.filter(c=>redLines.includes(c))
 const drift=codes.filter(c=>driftFlags.includes(c))
 const high=drift.filter(c=>severity[c]==='high').length
 let decision,reasoning,suggested,review=false
 if(drift.length){
  decision='FACT_DRIFT_BLOCKED'
  reasoning=red.length
   ?'触发红线：'+red.map(c=>flagText[c]).join('；')+'，已自动拦截并脱敏留痕，请本人复核。'
   :'日记与原始 A2A 事件不一致：'+drift.map(c=>flagText[c]).join('；')+'，已拦截分享，避免虚构内容外传。'
  suggested=red.length?'立即删除真实隐私 / 支付信息，仅保留虚拟同学与虚拟积分后重新核验；该稿不得分享或导出。':'按原始事件重写：删去记录里没有的时间、积分、地点、人物或对话，再次核验后分享。'
  review=red.length>0||high===0
 }else if(st!=='delivered'){
  decision='UNFINISHED_RISK'
  if(claimed.length){
   reasoning='原始记录只到「'+statusText[st]+'」，日记却写成「'+claimed.join('、')+'」，属于把商定误写成已送达，已自动拦截。'
   suggested=st==='agreed'?'保留「已约定，待回报」，本人核对后再写实际结果。':'改为「'+statusText[st]+'」，保留真实进度。'
  }else{
   reasoning='原始记录状态为「'+statusText[st]+'」，日记如实保留了未完成口径，已标记风险以免被当作已送达。'
   suggested=st==='agreed'?'保持「待回报」，等双方核对实际结果。':st==='pending'?'方案尚未生效，请保留当前进度。':'按未成交 / 未完成归档，不计送达。'
  }
 }else{
  decision='FAITHFUL_DELIVERED'
  const missing=facts.filter(f=>!f.match).map(f=>f.label)
  reasoning=missing.length?'记录显示已经送达。日记尚未写明'+missing.join('、')+'，请核对。':'起止记录能对应这次送达，时间、积分和结果均按原文核验。'
  suggested=missing.length?'根据原文补齐缺少的内容，或确认这些信息不必写入。':'核验通过，可分享日记。核对依据已留存。'
  review=missing.length>0
 }
 if(record.ambiguous)review=true
 // 协议保留数值位置，本地按可核项覆盖计算；拦截和人工复核由事件状态与冲突决定。
 const confidence=Math.round(coverage*100)/100
 evidence.push('原始状态：'+statusText[st]+(record.source==='diary'?'（内置日记 '+record.id+'）':'（自定义日志 '+record.messages.length+' 条事件）'))
 for(const c of codes.filter(c=>c!=='task_unfinished'))evidence.push(flagText[c]+'：'+flags.get(c).slice(0,3).join('、'))
 for(const [name,ok] of factors)evidence.push((ok?'✓ ':'✗ ')+name+(ok?' 与原始事件一致':' 未在日记中写明'))
 return {decision,verdict_label:'AI 裁决：'+verdicts[decision],confidence,reasoning,evidence:evidence.slice(0,8),
  turning_points:record.turning_points,risk_flags:codes,risk_details:codes.map(c=>({code:c,severity:severity[c],label:flagText[c],hits:flags.get(c).slice(0,3)})),
  suggested_action:suggested,auto_executed:!review,needs_human_review:review,hard_override:red.length>0,
  record_status:st,record_status_label:statusText[st],coverage:confidence,facts}
}
