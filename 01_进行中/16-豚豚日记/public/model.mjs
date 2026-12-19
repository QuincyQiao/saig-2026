export const notice = '武汉市青年卡·豚豚竞赛非商用示意形象 · 仅限 SAIG #16 演示'
export const ai = 'AI 生成示意图'
export const people = {sun:'元气小太阳',care:'细腻管家派',save:'机灵省钱通'}
export const styles = {
  sun:{tag:'说干就干，马上出发！', focus:'优先选最快的方案', pitch:'冲呀！先把时间抢下来！',color:'#ffab36'},
  care:{tag:'别急，我来核对细节。', focus:'留出余量，积分取中档', pitch:'请放心，① 核对时间 ② 检查预算。',color:'#8876ce'},
  save:{tag:'精打细算，省一点点～', focus:'按时就好，优先少用积分',pitch:'嘿嘿，咱们算一算能省几分～',color:'#33b49d'}
}
export const tasks = {
 meal:{label:'带饭',title:'食堂带饭小记',place:'一食堂门口 → 南苑',color:'#ffecd2'},
 rain:{label:'借伞',title:'雨天借伞小记',place:'图书馆东门',color:'#e3edff'},
 box:{label:'拿快递',title:'顺路取件小记',place:'校园驿站 → 北苑',color:'#ffedd8'},
 print:{label:'代取打印',title:'代取打印小记',place:'文印室 → 自习室',color:'#e8e6ff'},
 car:{label:'拼车',title:'同路拼车小记',place:'南门 → 地铁站',color:'#dcf4e9'}
}
export const friends = {care:'小雨',save:'阿栗',sun:'小满'}
export const owner = '小禾'
export const modes = {sun:'快一点',care:'留余量',save:'少用分'}
export const limits = [15,30,45,60,90]
const pad = n => String(n).padStart(2,'0')
export function stamp(ms) {
 const d=new Date(ms+8*3600000)
 return {date:d.toISOString().slice(0,10),day:(d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日',week:'星期'+'日一二三四五六'[d.getUTCDay()],hm:pad(d.getUTCHours())+':'+pad(d.getUTCMinutes()),hms:d.toISOString().slice(11,19)}
}
export function when(d,at){
 const t=stamp(at)
 return (t.date===stamp(d.start).date?'':t.day+' ')+t.hm
}
export const points=n=>n+' 积分'
export function term(d,o){return when(d,o.at)+' · '+points(o.cost)}
export const credit='示意图 · AI辅助生成 · 豚豚形象仅限本题演示，不作商用'
export const declaration='全员虚拟同学 · 仅虚拟积分 · 校园虚拟互助'
export const defaults={warmth:'neutral',detail:'full',catchphrase:true}
export const delivered=task=>task==='car'?'已同行':'已送达'
export const awaitingAuto=d=>Boolean(d?.delegation&&!d.delegation.pausedAt&&!d.decision)
const automaticSummary=d=>d.decision?.by==='mandate'
const actionVerb=d=>({sun:'我立刻记下约定',care:'我核对自动约定',save:'我给这笔账添一行'})[d]
export function status(d){
 if(!d.decision)return awaitingAuto(d)?'即将自动约定':d.delegation?.expired?'方案已过期':'待本人确认'
 if(!d.decision.yes)return '暂不互助'
 if(!d.result)return d.submission?'伙伴已回报，待核对':'已约定，待回报'
 if(d.result.agreed===false)return '有异议，未计完成'
 return d.result.ok?delivered(d.task):'未完成'
}
export function outcome(d){
 if(!d.decision) return status(d)+'，尚未约定'
 if(!d.decision.yes) return '本次没有约定，未使用积分'
 return '约好 '+when(d,d.chosen.at)+' 互助，预算余下 '+points(d.budget-d.chosen.cost)+' · '+(d.result||d.submission?status(d):'待回报')
}

// Distinct idioms survive even with catchphrases disabled.
const voices={
 sun:{
  catch:'冲呀！',warm:'一起加油！',end:'！',sign:'说干就干的小太阳',
  verbs:['我直奔主题','我收到首报','我马上回应','我敲定提案','我立刻记下决定','我第一时间记下回报']
 },
 care:{
  catch:'请放心。',warm:'慢慢来，我陪你。',end:'。',sign:'逐项核对的小管家',
  verbs:['我核对需求','我核对首报','我核对调整','我核对双方意见','我核对你的选择','我核对结果']
 },
 save:{
  catch:'嘿嘿，',warm:'陪你慢慢算～',end:'～',sign:'精打细算的省钱通',
  verbs:['我先算上限','我记下第一笔报价','我再算一遍','我把方案对好账','我再算过，记下你的选择','我补记这笔结果']
 }
}
export function voice(key,tune=defaults){
 const v=voices[key]
 return {...v,catch:tune.catchphrase?v.catch:'',warm:tune.warmth==='warm'?v.warm:'',
  end:tune.warmth==='cool'?'。':v.end,full:tune.detail==='full'}
}
export function signature(d){
 const v=voice(d.persona,d.tune)
 const closing=d.persona==='save'&&v.catch?'嘿嘿，账已记好'+v.end:v.catch
 return closing+v.warm+'——'+v.sign+v.end
}
export function change(d){
 const [a,b]=d.rounds.map(r=>r.offer)
 const delta=(b.at-a.at)/60000, diff=b.cost-a.cost
 return (delta?(delta<0?'提前 ':'推迟 ')+Math.abs(delta)+' 分钟':'时间不变')+'，'+
  (diff?(diff<0?'少 ':'多 ')+points(Math.abs(diff)):'积分不变')
}
export function entries(d){
 const task=tasks[d.task], other=friends[d.peer], v=voice(d.persona,d.tune)
 const [a,b,c]=d.rounds, first=term(d,a.offer), plan=term(d,d.chosen)
 const limit='最迟 '+when(d,d.due)+'，最多 '+points(d.budget)
 const reason={sun:'争取最早的时间',care:'预留 5 分钟',save:'优先省积分'}[d.persona]
 const rows=[]
 const scene=owner+'托我找'+other+'商量'+task.label+(v.full?'（'+task.place+'）':'')
 const choice=plan+'，相比首报'+change(d)
 const vote=automaticSummary(d)?'按预设自动约好 '+plan:d.decision?.yes?owner+'同意了 '+plan:owner+'决定这次先不约，未使用积分'
 const reply=d.submission&&!d.result?other+'报来进展，等'+owner+'本人核对':owner+(d.submission?'核对后记录':'回报本次')+task.label+status(d)
 const wait=d.delegation?'，留了 3 秒可以撤销':'，等'+owner+'确认'
 const story={
  sun:[
   scene+'，我直奔主题，'+limit,
   other+'的豚豚一报价，我就记下了 '+first,
   '我马上提议 '+choice,
   '我和对方迅速确认了 '+plan+wait,
   '我赶紧记下这一刻，'+vote,
   '我第一时间更新了进展，'+reply
  ],
  care:[
   scene+'，我先核对要求，'+limit,
   '我核过第一份报价，'+other+'的豚豚提的是 '+first,
   '我逐项比过，提议 '+choice,
   '我和对方复核了 '+plan+wait,
   '我核对了答复，'+vote,
   '我核对了结果，'+reply
  ],
  save:[
   scene+'，我先算好上限，'+limit,
   '我给首报记了一笔，'+other+'的豚豚提了 '+first,
   '我算了算，提议 '+choice,
   '我和对方把账对好，确认 '+plan+wait,
   '我给这笔账添了注，'+vote,
   '我在账边补了一行，'+reply
  ]
 }[d.persona]
 function add(at,title,summary,round){
  const i=rows.length
  let body=(i===0?v.catch+v.warm:'')+story[i]
  if(v.full&&i===1&&!d.custom)body+='，另有两个选项'
  if(v.full&&i===2&&!d.custom)body+='，'+reason
  rows.push({at,title,line:(i===4&&automaticSummary(d)?actionVerb(d.persona):v.verbs[i])+' · '+summary+v.end,story:body+v.end,...(round?{round}:{})})
 }
 add(d.start,'发起互助',task.label+' · '+limit)
 add(a.messages[1].at,'第 1 轮 · 初次报价',first,a)
 add(b.messages[1].at,'第 2 轮 · 选方案',plan+'，'+change(d),b)
 add(c.messages[1].at,'第 3 轮 · 核对方案',plan+wait,c)
 if(d.decision)add(d.decision.at,automaticSummary(d)?'自动约定':'本人选择',automaticSummary(d)?'按预设约好 '+plan:d.decision.yes?'同意 '+plan:'决定暂不互助，未使用积分')
 if(d.result)add(d.result.at,d.submission?'本人核对':'互助回报',status(d))
 else if(d.submission)add(d.submission.at,'伙伴回报',status(d))
 return rows
}
export function view(d){
 return {...d,entries:entries(d),signature:signature(d),outcome:outcome(d)}
}
// 对方豚豚视角：严格同源（同一份 rounds/chosen/decision/result），不增删或篡改事实。
const peerVerbs={
 sun:['我接下互助','我报出首案','我马上回应','我核对方案','我立刻记下答复','我第一时间记下结果'],
 care:['我核对请求','我核对首报','我核对调整','我复核双方意见','我核对答复','我核对回报'],
 save:['我先算上限','我报出省分首案','我再算一遍','我把账对好','我记下答复','我补记这笔结果']
}
export function peerOutcome(d){
 const other=friends[d.peer]
 if(!d.decision)return status(d)+'，尚未约定'
 if(!d.decision.yes)return owner+'决定暂不互助，本次没有约定，未使用积分'
 return '已和'+owner+'约好 '+when(d,d.chosen.at)+' 互助（'+points(d.chosen.cost)+'） · '+(d.result||d.submission?status(d):'待回报')
}
export function peerSignature(d){
 const v=voice(d.peer,defaults)
 const closing=d.peer==='save'&&v.catch?'嘿嘿，账已记好'+v.end:v.catch
 return closing+'——'+friends[d.peer]+'的'+v.sign+v.end
}
export function peerEntries(d){
 const task=tasks[d.task],other=friends[d.peer],v=voice(d.peer,defaults)
 const [a,b,c]=d.rounds,first=term(d,a.offer),plan=term(d,d.chosen)
 const limit='最迟 '+when(d,d.due)+'，最多 '+points(d.budget)
 const rows=[]
 const scene=other+'接到'+owner+'托付的'+task.label+'（'+task.place+'）'
 const choice=plan+'，相比首报'+change(d)
 const vote=automaticSummary(d)?'按预设自动约好 '+plan:d.decision?.yes?owner+'同意了 '+plan+'，已约定，待回报':owner+'决定这次先不约，未使用积分'
 const reply=(d.submission&&!d.result?'我已回报，等'+owner+'核对':'本次'+task.label+status(d))
 const wait=d.delegation?'，留了 3 秒可以撤销':'，等'+owner+'确认'
 const story={
  sun:[
   scene+'，我直奔主题接单，'+limit,
   '我第一时间替'+other+'报出 '+first,
   owner+'的豚豚提议 '+choice+'，我马上跟进响应',
   '我和'+owner+'的豚豚迅速确认了 '+plan+wait,
   '我赶紧记下这一刻，'+vote,
   '我第一时间记下结果，'+reply
  ],
  care:[
   scene+'，我先核对需求，'+limit,
   '我逐项核对档期后，替'+other+'报出 '+first,
   '看到'+owner+'的豚豚提议 '+choice+'，我核过时间与余量',
   '我和'+owner+'的豚豚复核了 '+plan+wait,
   '我核对了约定结果，'+vote,
   '我核对了最终回报，'+reply
  ],
  save:[
   scene+'，我先算好成本上限，'+limit,
   '我拨算盘算过，替'+other+'先报 '+first,
   owner+'的豚豚提议 '+choice+'，我再算一遍，'+(d.budget>b.offer.cost?'没有超出预算':'刚好用足预算'),
   '我和'+owner+'的豚豚把账对好，确认 '+plan+wait,
   '我给这笔账添了注，'+vote,
   '我在账边补了一行，'+reply
  ]
 }[d.peer]
 const verbs=peerVerbs[d.peer]
 function add(at,title,summary,round){
  const i=rows.length
  const body=(i===0?v.catch:'')+story[i]
  rows.push({at,title,line:(i===4&&automaticSummary(d)?actionVerb(d.peer):verbs[i])+' · '+summary+v.end,story:body+v.end,...(round?{round}:{})})
 }
 add(d.start,'接到互助',task.label+' · '+limit)
 add(a.messages[1].at,'第 1 轮 · 我方首报',first,a)
 add(b.messages[1].at,'第 2 轮 · 响应改约',plan+'，'+change(d),b)
 add(c.messages[1].at,'第 3 轮 · 核对方案',plan+wait,c)
 if(d.decision)add(d.decision.at,automaticSummary(d)?'自动约定':'小禾的答复',automaticSummary(d)?'按预设约好 '+plan:d.decision.yes?owner+'同意 '+plan:owner+'决定暂不互助，未使用积分')
 if(d.result)add(d.result.at,d.submission?'本人核对':'互助回报',status(d))
 else if(d.submission)add(d.submission.at,'伙伴回报',status(d))
 return rows
}
export function peerDiaryView(d){
 return {
  ...d,
  perspective:'peer',
  actor:friends[d.peer],
  actorPersona:d.peer,
  counterpart:owner,
  counterpartPersona:d.persona,
  entries:peerEntries(d),
  signature:peerSignature(d),
  outcome:peerOutcome(d)
 }
}
export function markdown(d,{perspective='owner'}={}){
 const t=stamp(d.start),isPeer=perspective==='peer'
 const list=isPeer?peerEntries(d):entries(d)
 const headPersona=isPeer?d.peer:d.persona
 const pairLabel=isPeer?friends[d.peer]+' × '+owner+'（伙伴视角）':owner+' × '+friends[d.peer]
 return ['# 豚豚日记 · '+tasks[d.task].title,t.date+' · 北京时间 · '+people[headPersona]+' · '+pairLabel,
  ...list.flatMap(r=>['## '+when(d,r.at)+' '+r.title,r.story,...(r.round?.messages||[]).map(m=>'> '+stamp(m.at).hms+' '+m.from+'的豚豚（'+people[m.voice]+'） '+m.text)]),
  isPeer?peerOutcome(d):outcome(d),isPeer?peerSignature(d):signature(d),declaration,credit,notice].join('\n\n')
}
export function exportJSON(d,{perspective='owner'}={}){
 const isPeer=perspective==='peer'
 const payload=isPeer?peerDiaryView(d):view(d)
 return JSON.stringify({...payload,title:tasks[d.task].title,personaName:people[isPeer?d.peer:d.persona],declaration,credit,notice,ai},null,2)
}
