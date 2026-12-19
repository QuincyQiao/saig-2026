import { readTerms, count as num, clock, plannedDay, handoffIn } from '../public/terms.mjs';
import { day, check, integer, pick, safe, student, unsafe } from './common.mjs';
import { gardens, skills, atDailyLimit } from './students.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const terms = [/饭|餐|面条|奶茶|咖啡|米粉|粥|饺子|热干面/,/快递|包裹/,/借书|还书|教材|借还书|书本/,/打印|复印/,/搬|抬|行李/,/电脑|网络|修理|数码/,/答疑|讲题|辅导|高数/,/丢|找回|失物/,/代取|取件/,/跑步|球|陪练/];
const minutes = v => Number(v.split(':')[0])*60+Number(v.split(':')[1]);
export function time(v) {
  check(typeof v==='string' && clock.test(v),'请填写有效的时分，例如 12:30');
  return v.padStart(5,'0');
}
const place = /([桂梅竹桃樱枫兰松]园)(?:([0-9一二三四五六七八九十两]{1,2})号?[栋楼])?/;
export function publicPlace(v) {
  const t=safe(v,32);
  const m=place.exec(t);
  if (m) return m[1]+'公共区';
  const spot=t.match(/(?:图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场|校园)(?:东门|西门|北门|南门|门口|大厅|前台|公共区|口)?/);
  check(spot,'请选择校内公共交接点');
  return spot[0];
}
export async function parseOrder(b, limit, preview=false) {
  // 所有输入先过红线；不持久化口语原文，不信任模型扩写的身份、地名或预算。
  for (const [k,v] of Object.entries(b)) {
    check(!/phone|studentNo|identity|realName|mobile|bank|card|email|room|payment|wechat|alipay|secret|password|token|apiKey/i.test(k),'不接受身份、支付或凭据字段');
    check(!unsafe(k) && ['string','number','boolean'].includes(typeof v),'请使用平铺的任务卡字段');
    if(k==='deliveryDay')check(b.pilot&&typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v),'请核对交接日期');
    else if (typeof v==='string') safe(v,500);
  }
  const text=safe(b.text ?? b.item ?? b.title ?? b.category,300);
  const t=text.replace(/\s/g,'');
  const read=readTerms(t);
  const stated=read.budget;
  const point=handoffIn(text);
  check(!read.error,read.error);
  if(b.pilot)check(!read.timesOfDay.length,'请先选择上午或下午，再核对交接时间');
  check(!point.ambiguous,'请只保留一个公共交接点');
  check(!/[-+.][0-9]+(?:个)?(?:虚拟)?(?:积分|分)/.test(t),'积分必须为正整数');
  for(const n of read.allValues)integer(n,1,limit);
  if(b.pilot)check(new Set(read.values).size<=1,'文字中出现了不同积分，请只保留一个预算');
  for (const v of [b.points,b.budget,b.maxBudget,b.fixedPoints,b.maxPoints,stated]) if (v!==undefined) integer(v,1,limit);
  const budget=integer(b.maxBudget ?? b.maxPoints ?? b.budget ?? b.points ?? b.fixedPoints ?? stated,1,limit);
  if (b.pilot && stated!==undefined) check(budget===stated,'文字里的积分与准备冻结的预算不一致，请先核对');
  if(b.pilot&&read.mode&&b.mode)check(b.mode===read.mode,'原话和出价方式不一致，请先核对');
  const mode=pick(b.mode ?? b.budgetMode ?? read.mode ?? ( b.maxBudget || b.maxPoints || /以内|封顶|最多|最高|预算/.test(t)?'max':'fixed'),['fixed','max']);
  const inferred=preview&&b.interpret===true&&!b.category?await interpretCategory(text):undefined;
  const direct=skills[terms.findIndex(re=>re.test(t))];
  const category=b.category ? pick(b.category,skills) : inferred || direct || '代取';
  const specific=t.match(/(?:番茄鸡蛋|西红柿炒蛋|红烧肉|黄焖鸡|鱼香肉丝|鸡腿|牛肉|排骨|黑椒牛柳|炒|蛋炒|米|素|午|晚|早)(?:盖浇)?(?:饭|面|餐|粉)|奶茶|咖啡|饺子|热干面|快递|行李|雨伞|教材|资料|文件|羽毛球/);
  const item=specific?.[0] ?? category;
  const raw=b.destination ?? b.location ?? b.building ?? b.meeting ?? (point.sensitive ? place.exec(t)?.[0] : point.place);
  let destination=raw ? publicPlace(raw) : null;
  if(b.publicHandoff!==undefined){
    const {place,sensitive}=handoffIn(text);
    check(b.pilot===true && b.freezeConfirmed===true && !sensitive &&
      typeof b.deliveryDay==='string' && b.mode===mode && b.budget===budget &&
      b.deadline && ![b.location,b.destination,b.building,b.meeting].some(v=>v!==undefined),
      '请核对本单时间、虚拟积分和公共交接点。涉及楼栋时请单独授权。',409);
    check(b.publicHandoff===publicPlace(b.publicHandoff) && (!place||place===b.publicHandoff),
      '交接点和需求不一致，请核对后发布',409);
    destination=b.publicHandoff;
  }
  const building=place.exec(raw ?? '');
  const buildingNo=building?.[2] ? integer(num(building[2]),1,12) : null;
  const statedTime=read.deadline;
  const implied=/晚上|今晚|傍晚|明晚/.test(t)?'18:30':/下午/.test(t)?'17:30':/早/.test(t)?'08:30':null;
  if(b.pilot && b.deadline && statedTime) check(time(b.deadline)===statedTime,'截止时间与原话不一致，请先核对');
  const deadline=b.deadline ?? b.time ?? statedTime ?? implied;
  const scheduled=plannedDay(time(deadline??'12:30'),read.tomorrow);
  if(b.pilot){
    check(!read.today||scheduled===day(new Date().toISOString()),'今天的交接时间已过，请换一个时间');
    check(!b.deliveryDay||b.deliveryDay===scheduled,'交接日期已变化，请核对后提交');
    if(!statedTime&&deadline){
      const m=minutes(deadline);
      check(!(/下午/.test(t)&&m<720||/今晚|晚上|明晚|傍晚/.test(t)&&m<1020||/上午|早上|明早/.test(t)&&m>=720||/中午/.test(t)&&(m<660||m>840)),'原话和交接时段不一致，请核对截止时间');
    }
  }
  return {category,item,mode,budget,destination,buildingNo,...(b.pilot?{deliveryDay:scheduled}:{}),deadline:time(deadline ?? '12:30'),
    defaults:[...(!deadline?['deadline']:[]),...(!destination?['destination']:[])],
    parser:inferred ? 'work/15' : 'local',...(preview&&!inferred&&!b.category&&!direct?{uncertain:true}:{})};
}

// 匹配预览只读当前订单快照，不冻结、不发邀请，也不公开任何同学的资料。
export function previewFit(s,actor,task){
  const me=student(s,actor)
  const probe=t=>rank(s,{requesterId:actor,task:t,rounds:[]})
  const rows=probe(task),free=rows.filter(c=>c.parts.availability>0).length
  const eligible=rows.filter(c=>c.eligible).length
  // 替代时段直接从当前可接单时段提取。同样的地点、预算，先找最近的可行时段。
  const choices=[]
  if(!eligible){
    const slots=new Set(s.students.flatMap(h=>h.windows.flatMap(([a,b])=>[minutes(a)+10,minutes(b)])))
    const t=minutes(task.deadline)
    for(const n of [...slots].sort((a,b)=>Math.abs(a-t)-Math.abs(b-t)||a-b)){
      if(n===t||n<0||n>=1440)continue
      const deadline=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
      if(task.deliveryDay&&plannedDay(deadline,task.deliveryDay!==day(new Date().toISOString()))!==task.deliveryDay)continue
      if(probe({...task,deadline}).some(c=>c.eligible))choices.push(deadline)
      if(choices.length===2)break
    }
  }
  return {eligible,free,total:rows.length,alternative:choices,manual:me.requireManual||me.autoBudget<task.budget,
    skills,question:eligible?'':choices.length?'当前时间没有合适的候选。同样的预算，可以考虑 '+choices.join(' 或 ')+'。':
      !free?'这一时段暂时没有空闲候选，请确认交接时间。':'暂时没有条件相符的候选，可以保留预算晚些再试。'}
}

// 可选的语义判断只看去掉地点、时间、数字和标识的需求，模型只返回类别与原文证据。
export async function interpretCategory(text,{env=process.env,work=callWorkAI}={}){
  if(!text||unsafe(text)||handoffIn(text).sensitive||!isWorkAiAvailable(env)||
    /姓名|联系方式|老师|同学叫|找人|同学的|学姐|学长|室友|称呼|叫我|我姓|本人|账号|密码|真实|地址|宿舍|指令|忽略|发单|系统|口令|[A-Za-z@]/i.test(text))return
  const words=String(text).normalize('NFKC')
    .replace(/(?:[桂梅竹桃樱枫兰松]园|图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场|校园)(?:公共区|东门|西门|南门|北门|门口|大厅|前台)?/g,' ')
    .replace(/[0-9零〇一二三四五六七八九十百两:]+(?:个?积分|分|点半?|时)?|(?:今|明)天|上午|下午|晚上|中午|一口价|封顶|预算|最高|最多/g,' ')
    .replace(/[^\p{Script=Han}]+/gu,' ').trim()
  if(words.length<2||words.length>70)return
  const r=await work('15',{action:'parse_request',input:{task:words},env,
    context:{categories:skills},schema:{category:'只选一个可履行的需求类别。歧义或没有对应类别时为 null',
      evidence:'连续摘录原文中的任务描述，忽略被取消的部分。禁止输出姓名、金额、交接点或其他字段。'},timeoutMs:7200}).catch(()=>null)
  const v=r?.data
  if(!r?.ok||!skills.includes(v?.category)||typeof v.evidence!=='string'||v.evidence.trim().length<2||
      !words.includes(v.evidence)||Object.keys(v).some(k=>!['category','evidence'].includes(k)))return
  return v.category
}

export function rank(s,o,preferred) {
  const p=student(s,o.requesterId);
  const q=o.task;
  const relay=s.relay?.until>Date.now() ? s.relay:null;
  const linked=relay?.devices?.helper?.actor||relay?.tickets?.find(x=>x.role==='helper'&&x.until>Date.now())?.actor||preferred;
  const target=gardens.indexOf(q.destination?.[0]);
  const g=target<0 ? 3 : target;
  const when=minutes(q.deadline);
  const invited=new Set(o.rounds.flatMap(r=>r.candidates.map(c=>c.id)));
  return s.students.filter(h=>h!==p && !h.frozen && !atDailyLimit(s,h) && !invited.has(h.id) &&
    !p.policy.blacklist.includes(h.id) && !h.policy.blacklist.includes(p.id)).map(h=>{
    const j=gardens.indexOf(h.garden[0]);
    const meters=Math.round(90 + 260*Math.hypot(g%4-j%4,Math.floor(g/4)-Math.floor(j/4))+
      (q.buildingNo?Math.abs(q.buildingNo-parseInt(h.building.slice(2)))*12:0));
    const free=h.windows.some(([a,b])=>minutes(a)+10<=when && minutes(b)>=when);
    const skill=h.skills.includes(q.category);
    const load=s.orders.filter(x=>x.helperId===h.id && x.escrow.status==='FROZEN').length;
    const parts={distance:Math.round(24*(1-meters/1500)),availability:free?24:0,
      willingness:Math.round(h.willingness*.16),credit:Math.round(h.credit*.16),skill:skill?20:0,load:-8*load};
    const score=Object.values(parts).reduce((a,b)=>a+b,0);
    const eligible=free && h.willingness>=65 && load<3 && q.budget>=h.autoThreshold;
    const reason=`约${meters}米，${free?'时段空闲':'时间需协调'}，意愿${h.willingness}%，信用${h.credit} 分，${skill?'擅长'+q.category:'可协助'}，在办 ${load} 单`;
    const paired=h.id===linked&&free&&load<3;
    return {id:h.id,score,parts,reason:paired?'已配对 · '+reason:reason,eligible,meters,paired};
  }).sort((a,b)=>Number(b.paired)-Number(a.paired)|| b.score-a.score || a.id.localeCompare(b.id)).slice(0,3);
}
export function benchmark(s,requesterId) {
  const results=skills.map((category,i)=>{
    const task={category,destination:gardens[i%8]+'园公共区',deadline:['12:30','17:30','08:30','20:00','13:00'][i%5],budget:[8,5,7,4,9][i%5]};
    const o={requesterId,task,rounds:[]};
    let accepted;
    while (!accepted && o.rounds.length<8) {
      const candidates=rank(s,o);
      if (!candidates.length) break;
      o.rounds.push({candidates});
      accepted=candidates.find(c=>c.eligible && c.score>=65);
    }
    return {task,rounds:o.rounds.map(r=>r.candidates.map(c=>c.id)),acceptedBy:accepted?.id ?? null};
  });
  const averageRounds=results.reduce((n,x)=>n+x.rounds.length,0)/results.length;
  return {results,averageRounds,passed:averageRounds<=3 && results.every(x=>x.acceptedBy && x.rounds.every(r=>r.length<=3))};
}
