import { check, integer, pick, safe, student, unsafe } from './common.mjs';
import { gardens, skills, atDailyLimit } from './students.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const terms = [/饭|餐|面条|奶茶|咖啡|米粉|粥|饺子|热干面/,/快递|包裹/,/借书|还书|教材|借还书|书本/,/打印|复印/,/搬|抬|行李/,/电脑|网络|修理|数码/,/答疑|讲题|辅导|高数/,/丢|找回|失物/,/代取|取件/,/跑步|球|陪练/];
const num = v => {
  if (/^\d+$/.test(v)) return Number(v);
  const digit = c => '零一二三四五六七八九'.indexOf(c?.replace('两','二'));
  if (v.includes('百') || !/^(?:[一二两三四五六七八九]?十)?[零一二两三四五六七八九]?$/.test(v)) return NaN;
  if (v.includes('十')) {
    const [t,u] = v.split('十');
    return (t ? digit(t) : 1)*10 + (u ? digit(u) : 0);
  }
  return digit(v);
};
const clock = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;
const minutes = v => Number(v.split(':')[0])*60+Number(v.split(':')[1]);
export function time(v) {
  check(typeof v==='string' && clock.test(v),'时间须为 HH:mm');
  return v.padStart(5,'0');
}
function parseTime(t) {
  const m = t.match(/([0-9一二三四五六七八九十两]{1,3})(?::(\d{2})|点(半|一刻|\d{1,2})?)/);
  if (!m) return /晚|傍晚/.test(t)?'18:30':/下午/.test(t)?'16:00':/早/.test(t)?'08:30':null;
  let h=num(m[1]);
  if ((/下午|晚上|今晚|傍晚/.test(t) && h<12) || (/中午/.test(t) && h<=3)) h+=12;
  return time(h+':'+(m[2] ?? ({半:'30',一刻:'15'}[m[3]] ?? m[3] ?? '00')).padStart(2,'0'));
}
const place = /([桂梅竹桃樱枫兰松]园)(?:([0-9一二三四五六七八九十两]{1,2})号?[栋楼])?/;
export function publicPlace(v) {
  const t=safe(v,32);
  const m=place.exec(t);
  if (m) return m[1]+'公共区';
  const spot=t.match(/(?:图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场|校园)(?:东门|西门|北门|南门|门口|大厅|前台|公共区)?/);
  check(spot,'请选择校内公共交接点');
  return spot[0];
}
export async function parseOrder(b, limit) {
  // 所有输入先过红线；不持久化口语原文，不信任模型扩写的身份、地名或预算。
  for (const [k,v] of Object.entries(b)) {
    check(!/phone|studentNo|identity|realName|mobile|bank|card|email|room|payment|wechat|alipay|secret|password|token|apiKey/i.test(k),'不接受身份、支付或凭据字段');
    check(!unsafe(k) && ['string','number','boolean'].includes(typeof v),'请使用平铺的任务卡字段');
    if (typeof v==='string') safe(v,500);
  }
  const text=safe(b.text ?? b.item ?? b.title ?? b.category,300);
  const t=text.replace(/\s/g,'');
  const prices=[...t.matchAll(/(-?[0-9一二三四五六七八九十百两零]+)(?:个)?(?:虚拟)?(?:积分|分(?!钟))/g)]
    .filter(m=> !/[:点]$/.test(t.slice(0,m.index)));
  check(!/[-+.][0-9]+(?:个)?(?:积分|分)/.test(t),'积分必须为正整数');
  for (const m of prices) integer(num(m[1]),1,limit);
  const cap=t.match(/(?:最高|至多|最多|上限|预算|不超|封顶)(?:愿付|给|支付|为|过)?([0-9一二三四五六七八九十百两零]+)/);
  const stated=cap ? num(cap[1]) : prices.length ? num(prices.at(-1)[1]) : undefined;
  for (const v of [b.points,b.budget,b.maxBudget,b.fixedPoints,b.maxPoints,stated]) if (v!==undefined) integer(v,1,limit);
  const budget=integer(b.maxBudget ?? b.maxPoints ?? b.budget ?? b.points ?? b.fixedPoints ?? stated,1,limit);
  const mode=pick(b.mode ?? b.budgetMode ?? (cap || b.maxBudget || b.maxPoints || /以内|封顶|最多|最高|预算/.test(t)?'max':'fixed'),['fixed','max']);
  let parsed;
  if (process.env.SAIG_AI_SOCKET && isWorkAiAvailable()) {
    const r=await callWorkAI('15',{action:'parse_request',input:{text},
      context:{categories:skills},schema:'仅提取原文中的 category、item、deadline(HH:mm)、destination，不补造，缺失时留空。',timeoutMs:3500}).catch(()=>null);
    if (r?.ok) parsed=r.data;
  }
  const category=b.category ? pick(b.category,skills) : skills.includes(parsed?.category) ? parsed.category : skills[terms.findIndex(re=>re.test(t))] ?? '代取';
  const specific=t.match(/(?:番茄鸡蛋|西红柿炒蛋|红烧肉|黄焖鸡|鱼香肉丝|鸡腿|牛肉|排骨|黑椒牛柳|炒|蛋炒|米|素|午|晚|早)(?:盖浇)?(?:饭|面|餐|粉)|奶茶|咖啡|饺子|热干面|快递|行李|雨伞|教材|资料|文件|羽毛球/);
  const item=specific?.[0] ?? category;
  const raw=b.destination ?? b.location ?? b.building ?? b.meeting ?? place.exec(t)?.[0] ?? t.match(/图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场/)?.[0];
  const destination=raw ? publicPlace(raw) : null;
  const building=place.exec(raw ?? '');
  const buildingNo=building?.[2] ? integer(num(building[2]),1,12) : null;
  const deadline=b.deadline ?? b.time ?? parseTime(t) ?? (typeof parsed?.deadline==='string' && clock.test(parsed.deadline) ? parsed.deadline : null);
  return {category,item,mode,budget,destination,buildingNo,deadline:time(deadline ?? '12:30'),
    defaults:[...(!deadline?['deadline']:[]),...(!destination?['destination']:[])],
    parser:parsed ? 'work/15' : 'local'};
}

export function rank(s,o) {
  const p=student(s,o.requesterId);
  const q=o.task;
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
    return {id:h.id,score,parts,reason,eligible,meters};
  }).sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id)).slice(0,3);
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
