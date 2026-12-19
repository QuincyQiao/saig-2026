import {audit} from './compliance.mjs';

// 同一输入与同一批历史始终给出相同结果。重拟时跳过这家店已经使用的句子。
export function choose(seed,options,used=[]) {
  let n=0;
  for (const c of String(seed)) n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
  const seen=new Set(used.map(s=>String(s).replace(/[\s，。！？、]/g,'')));
  const candidates=[...new Set(options.map(s=>s.trim()))].filter(s=>s&&!audit(s).length);
  for(let i=0;i<candidates.length;i++){
    const s=candidates[(n+i)%candidates.length];
    if(!seen.has(s.replace(/[\s，。！？、]/g,'')))return s;
  }
  return candidates[n%candidates.length]||'';
}
export const weatherName={sunny:'晴天',cloudy:'多云',hot:'高温',cold:'降温',rainy:'雨天'};
export function prepNote(f) {
  const {weather,isWeekend,historyDays,liveOrderQty,voiceQty}=f;
  const lead=[...f.dishes].filter(d=>d.itemId!=='box' && d.expected>0)
    .sort((a,b)=>(b.live+b.voice)-(a.live+a.voice)||b.expected-a.expected)[0];
  const focus=[...f.items].filter(i=>i.todayQty&&i.qty>0).sort((a,b)=>b.todayQty-a.todayQty||b.estimatedCost-a.estimatedCost)[0]
    ||f.items.find(i=>i.qty>0);
  if(!lead)return '暂无可用销量，先盘点原料。有销售记录后再估算用量。';
  if(!focus)return f.historyNotice+'当前没有需要补购的已匹配食材，请核对库存和配方。';
  const delta=lead.expected-lead.dailyAvg;
  const base=historyDays?'过去'+historyDays+'天日均 '+lead.dailyAvg+' 份':'未满一个营业日';
  const time=weatherName[weather]+(isWeekend?'、周末':'、工作日');
  const dish=lead.name+'今日 '+(lead.live+lead.voice)+' 份，'+base;
  const plan=focus.name+'按 '+focus.qty+' '+focus.unit+' 核对'+
    (focus.manual?'（店主指定）':focus.availableQty==null?'，库存未填，请先盘点':'，已扣可用库存 '+focus.availableQty+' '+focus.unit);
  const change=Math.abs(delta)<0.5?'接近日均':delta>0?'高于日均':'低于日均';
  if(!historyDays)return f.historyNotice+time+'情景，'+dish+'。'+plan+'。';
  return f.historyNotice+choose([time,dish,liveOrderQty,voiceQty,focus.qty],[
    '明日按'+time+'估算。'+dish+'，预计明日需求'+change+'。'+plan+'。',
    dish+'。结合明日'+time+'，预计约 '+Math.ceil(lead.expected)+' 份。'+plan+'。',
    '按'+time+'备料，'+plan+'。'+dish+'，建议分批准备。'
  ]);
}
export function marketingNote(key,members,campaigns,base,item='') {
  const start={
    birthday:['生日月快乐！','这一月，祝您生日快乐。','给您送上生日月的问候。'],
    sleeping:['街坊，好久不见。','有些日子没见，近来可好？','路过老街时，欢迎回来坐坐。'],
    regular:['陶仙居给您问个好。','街坊您好，近来可好？','感谢您惦记小店的味道。'],
    new:['欢迎成为陶仙居的街坊。','谢谢您加入陶仙居。','很高兴与您在面馆相识。'],
    vip:['谢谢您对小店的支持。','老街坊，感谢您的陪伴。','陶仙居给老街坊问好。']
  }[key];
  const ends=item?['路过陶仙居，欢迎来尝尝'+item+'。','想吃'+item+'，下单时可以告诉我们您的口味。','来店里坐一会儿，点份'+item+'慢慢吃。']:
    ['路过陶仙居，欢迎进店坐坐。','想换个口味？可以先看看今天的菜单。','下次进店，欢迎告诉我们您喜欢的口味。'];
  const exit=' 会员页可随时退订。';
  return choose([key,members.length,item,members.reduce((n,m)=>n+m.visitCount,0)],start.flatMap(s=>ends.map(e=>s+e+exit)),campaigns.map(c=>c.message))||base+exit;
}
export function suitableCopy(text,existing=[]) {
  return typeof text==='string' && text.trim().length>=6 && text.length<=200 &&
    /[\p{Script=Han}]/u.test(text)&&!audit(text).length &&
    !/[<>¥￥]|\d+\s*[元块]|\*\*\*|https?:|[a-z]{3,}|保证|承诺|已赔|送您|加微信|五星|私信.*号码|\d+\s*ms/i.test(text)&&
    !existing.includes(text.trim());
}
