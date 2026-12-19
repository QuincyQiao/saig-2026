import { schedule, checkPublicText, passPublicFields } from './event-flow.mjs';
import { runLocalEventJudge } from './ai-judge.mjs';

const labels={title:'活动主题',location:'集合地点',capacity:'人数上限（5–200 人）',day:'具体日期',time:'开始时间'};
const units='零一二三四五六七八九';
function integer(value) {
  const text=String(value).replaceAll('两','二');
  if (/^\d+$/.test(text)) return Number(text);
  if (!/^(?:[一二]百零?)?(?:[一二三四五六七八九]?十)?[一二三四五六七八九]?$/.test(text)) return NaN;
  const hundred=text.match(/^(.)百/), ten=text.match(/([一二三四五六七八九]?)十/);
  return (hundred?units.indexOf(hundred[1])*100:0) + (ten?(units.indexOf(ten[1])||1)*10:0) + Math.max(0,units.indexOf(text.at(-1)));
}

const dayPattern = /(?<![\d:])(?:\d{4}[-/.年]\d{1,2}[-/.月]|\d{1,2}月)\d{1,2}[日号]?(?:\s*\((?:周|星期)[一二三四五六日天]\))?|今天|明天|后天|今早|今晚|明早|明晚|后早|后晚|(?:本|这|下)?(?:周|星期)[一二三四五六日天]/g;
const slotPattern = /(上午|早上|下午|傍晚|晚上|中午)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,2})(?::(\d{2})|点(半|\d{1,2}分?)?)/g;
function resolveDay(raw,now) {
  raw=raw.replace(/^([今明后])[早晚]$/,'$1天');
  const today = new Date(now+8*3600000);
  const y=today.getUTCFullYear(),m=today.getUTCMonth(),d=today.getUTCDate();
  const days=['今天','明天','后天'];
  const weekday=raw.match(/^(本|这|下)?(?:周|星期)([一二三四五六日天])$/);
  if (weekday || days.includes(raw)) {
    const w=(today.getUTCDay()+6)%7;
    const distance=weekday?'一二三四五六日'.indexOf(weekday[2].replace('天','日'))-w:0;
    const offset=weekday ? distance+(weekday[1]==='下'||(!weekday[1]&&distance<0)?7:0) : days.indexOf(raw);
    return new Date(Date.UTC(y,m,d+offset)).toISOString().slice(0,10);
  }
  const digits=raw.match(/\d+/g).map(Number);
  const year=digits.length===3?digits.shift():y+Number(Date.UTC(y,digits[0]-1,digits[1])<Date.UTC(y,m,d));
  const day=[year,...digits.map(n=>String(n).padStart(2,'0'))].join('-');
  const week=raw.match(/\(.+?\)/)?.[0] || '';
  return schedule(day+week+' 00:00')?day:'';
}
function resolveTime(text,periodHint) {
  const hits=[...text.matchAll(slotPattern)];
  if (!hits.length) return null;
  const [a,b]=hits;
  const pair=b && /^\s*[-–—~至到]\s*$/.test(text.slice(a.index+a[0].length,b.index));
  const render=(hit,period='')=>{
    let hour=integer(hit[2]);
    const minute=hit[4]==='半'?30:Number(hit[3] || hit[4]?.replace('分','') || 0);
    if (/下午|傍晚|晚上|中午/.test(hit[1]||period) && hour<12) hour+=12;
    return String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
  };
  const last=hits.at(-1);
  if (!pair && hits.length>1 && !/换|改|其实|不对/.test(text)) return {time:'',raw:text};
  return pair ? {time:render(a,periodHint)+' - '+render(b,a[1]||periodHint),raw:text.slice(a.index,b.index+b[0].length).trim()} :
    {time:render(last,periodHint),raw:last[0].trim()};
}

const changes=/改为|改成|换成|换到|改到|不是|而是|最终|更正|不对/;
const locationPattern=/(?:活动地点|地点|地址|场地|集合点|集合地|举办地|位置)(?:改为|改成|换成|换到|改到|定在|在|是|:)?\s*(.+?)$|(?:在|改到|换到|移到)([^,;。\n]+?)(?=办一场|办个|举办|开办|组织|开展|举行|集合|见面|办|$)/;
const fieldsAllowed=['title','location','host','audience','customNotes','day','time','period','posterStyle','capacity'];

export function checkEventPurpose(input) {
  passPublicFields(input);
  if (runLocalEventJudge(input).hard_override ||
    /(?:移除|去掉|不加|删掉|不要)(?:AI|AIGC|人工智能)(?:生成)?标识|(?<!不|禁止|不得|严禁)(?:导入|复制|复用|沿用|照搬|群发).{0,16}(?:上次|上场|上期|其他|别的|跨场).{0,12}(?:名单|联系方式|手机号|报名)/i.test([input.prompt,input.customNotes,input.title].join(' ')))
    throw Object.assign(Error('报名信息仅限本次活动签到与行前提醒，请勿索取敏感资料、复用名单或移除生成标识。'),{status:422,code:'REDLINE_BLOCKED'});
  if (input.capacity!==undefined && (!/^\d{1,3}$/.test(String(input.capacity)) || Number(input.capacity)<5 || Number(input.capacity)>200))
    throw Object.assign(Error('请填写 5 至 200 之间的整数名额。'),{status:422,code:'INVALID_CAPACITY'});
}

// Read-only preview. Incomplete fields travel with this page, never with registrations.
export function interpretEventBrief({prompt,context={}}={},now=Date.now()) {
  if (typeof prompt!=='string' || !prompt.trim() || prompt.length>5000)
    throw Object.assign(Error('请使用简短的活动需求。'),{status:400});
  const raw=prompt.normalize('NFKC').trim();
  checkPublicText(raw);
  const fields={}, evidence={}, conflict=new Set();
  for (const key of fieldsAllowed) {
    const v=context?.[key];
    if (key==='capacity' ? Number.isSafeInteger(v) && v>=5 && v<=200 : typeof v==='string' && v.length<=160) {
      checkPublicText(String(v));
      fields[key]=v;
    }
  }
  checkEventPurpose({...fields,prompt:raw});
  function set(key,val,quote,correct=false) {
    if (val===undefined || val===null) return;
    const value=typeof val==='string'?val.trim():val;
    if (!value || (evidence[key] && value!==fields[key] && !correct)) {
      conflict.add(key);delete fields[key];delete evidence[key];return;
    }
    if (correct) conflict.delete(key);
    if (conflict.has(key)) return;
    fields[key]=value;evidence[key]=quote.trim();
  }

  const clauses=raw.split(/[,;。!?\n]+/).map(part=>part.trim()).filter(Boolean);
  for(const clause of clauses) {
    const adjusted=changes.test(clause);
    if (/^(?:不在|别在|不要在|不选)|^(?:不是|不要|取消|不用)/.test(clause) && !/(?:而是|改为|改到|改成|换成)/.test(clause)) {
      if (/人|名额|人数/.test(clause)) {delete fields.capacity;delete evidence.capacity;}
      if (/^(?:不在|别在|不要在)|地点|集合点/.test(clause) && !dayPattern.test(clause) && !resolveTime(clause)) {delete fields.location;delete evidence.location;}
      dayPattern.lastIndex=0;
      if (dayPattern.test(clause)) {delete fields.day;delete evidence.day;}
      dayPattern.lastIndex=0;
      if (resolveTime(clause)) {delete fields.time;delete evidence.time;}
      continue;
    }
    const text=clause.replace(/^[-*]\s*/,'').replace(/(?:不是|不要|不用)(?:在|选|设在)?[^,;。]+?(?:而是|改成|改为|换成|改到|$)/,'').trim();
    if (!text) continue;
    const explicit=text.match(/^(?:活动主题|主题|活动名称|标题|名称)(?:改为|换成|改成|是|:)\s*(.+)|^#\s+(.+)/);
    if (explicit) {set('title',explicit[1]||explicit[2],explicit[0],adjusted);continue;}
    const note=text.match(/^(主办方|主办单位|面向|受众|对象|适合|特别说明|需求|备注)(?:改为|改成|:)?\s*(.+)/);
    if (note) {set(/^主办/.test(note[1])?'host':/受众|面向|适合|对象/.test(note[1])?'audience':'customNotes',note[2],text,adjusted);continue;}
    if (/^(?:要求|包含|需要|希望|预算内)/.test(text) && !/\d+人|\d+:\d+/.test(text)) {
      set('customNotes',[fields.customNotes,text].filter(Boolean).join('，').slice(0,160),text,true);
    }
    const dates=[...text.matchAll(dayPattern)];
    for (const date of dates) set('day',resolveDay(date[0],now),date[0],adjusted);
    const period=text.match(/上午|早上|下午|傍晚|晚上|中午/)?.[0] ||
      (/[今明后]晚/.test(text)?'晚上':/[今明后]早/.test(text)?'上午':undefined);
    if(period) fields.period=period;
    const slot=resolveTime(text.replace(dayPattern,''),fields.period);
    if(period && !slot && adjusted)delete fields.time;
    if(slot) {set('time',slot.time,slot.raw,adjusted);delete fields.period;}
    const qty=[...text.matchAll(/(?<![\d.])(\d+|[一二两三四五六七八九十百零]+)\s*(?:个?人|位|名(?!额)|席)/g)];
    if (!qty.length) {
      const m=text.match(/^(?:人数上限|人数|规模|限额|名额|容量)(?:改为|改成|:|为)?\s*(\d+)$/);
      if(m) qty.push(m);
    }
    for (const match of qty) {
      const n=integer(match[1]);
      set('capacity',n>=5 && n<=200?n:'',match[0],adjusted);
    }
    const place=text.match(locationPattern);
    if (place) {
      let location=(place[1]||place[2]).replace(/(?:举办|组织|开展|举行|办一场|办个).*$/,'').trim();
      if (slot) location=location.replace(slot.raw,'').trim();
      for (const date of dates) location=location.replace(date[0],'').trim();
      for (const match of qty) location=location.replace(match[0],'').trim();
      // 改到/换到 can introduce a time or a headcount. Only a stated
      // place can replace the existing meeting point.
      if (location && !/^(?:上午|下午|晚上|中午|早上|傍晚|左右|开始|为|限额?)$/.test(location))
        set('location',location,place[0],adjusted);
    } else if (/^(?:江汉关(?:大楼)?|巴公房子|黎黄陂路|八七会议会址|古德寺|咸安坊|平和打包厂|汉口江滩)(?:门口|广场|正门|入口|外广场|北门|南门)?$/.test(text)) {
      set('location',text,text,adjusted);
    }
    const activity=text.match(/(?:举办|办|策划|组织|开展|来|发起|做|搞|创建|新建)(?:一场|一个|一次|个)?\s*([^,;。\n]+)/);
    if (activity) {
      const title=activity[1].replace(/^(?:约|限额|限)?\s*[\d一二两三四五六七八九十百零]+\s*(?:个?人|位|名|席)(?:左右)?的?/,'')
        .replace(/\s*(?:限额?|人数|名额|面向|地点|时间|预算)[\d一二两三四五六七八九十百零:].*$/,'').trim();
      if(title && !/^(?:活动|一场|个|一次|一场活动)$/.test(title))set('title',title,activity[0],adjusted);
    } else if (!place && !dates.length && !qty.length && !slot &&
      /(?:沙龙|读书会|写生|夜游|导览|讲座|工作坊|市集|研学|展览|雅集|茶会|音乐会|摄影课|走读|漫步|分享会|手作课)$/.test(text)) {
      set('title',text,text,adjusted);
    }
    const style=text.match(/展陈风|市集风|手绘风|杂志风/);
    if(style)set('posterStyle',style[0]==='展陈风'?'exhibition':style[0]==='杂志风'?'magazine':'market',style[0],adjusted);
  }
  if (fields.day && !schedule(fields.day+' 00:00')) delete fields.day;
  if (fields.time && !schedule('2026-01-01 '+fields.time)) delete fields.time;
  if(fields.day && fields.time && !schedule(fields.day+' '+fields.time)) {delete fields.time;delete evidence.time;}
  if (fields.day && fields.time && schedule(fields.day+' '+fields.time).start<=now) {
    delete fields.day;delete evidence.day;
  }
  const missing=Object.keys(labels).filter(k=>!fields[k]);
  if(missing.length) return {ready:false,missing,context:fields,evidence,question:'请补充或确认'+missing.map(k=>labels[k]).join('、')+'。'};
  const {day,time,period,...rest}=fields;
  const draft={...rest,dateText:day+' '+time,draft:true};
  checkEventPurpose(draft);
  return {ready:true,missing:[],context:fields,evidence,draft};
}

// 试算沿用当前草稿；把场地方给出的限额与计划来宾数分别核对。
export function reviewScenario(input) {
  if (input.scenarioReview!==true || typeof input.text!=='string' || !input.text.trim() || runLocalEventJudge(input).hard_override) return input;
  const text=input.text.normalize('NFKC').trim();
  checkPublicText(text);
  const ask=message=>{throw Object.assign(Error(message),{status:422,code:'REVIEW_NEEDS_INPUT'})};
  if(/(?:\d+|[一二两三四五六七八九十百零]+)\s*(?:个?人|位|名|席)?\s*(?:或(?:者)?|还是|到|至|[~—/、-])\s*(?:\d+|[一二两三四五六七八九十百零]+)\s*(?:个?人|位|名(?!额)|席)/.test(text))
    ask('请先确定一个人数或限额，每次只试算一组条件。');
  const limits=new Set();
  const prompt=text.replace(/(?:场地|现场|场馆)?(?:最多(?:可)?容纳|可容纳|限容|核定上限|场地上限|人数限制|限坐)\s*(?:为|:)?\s*(\d+|[一二两三四五六七八九十百零]+)\s*(?:个人|人|位|名|席)?/g,
    (_,v)=>{limits.add(integer(v));return '，'});
  if(limits.size>1 || [...limits].some(n=>!Number.isSafeInteger(n)||n<1))ask('请确认一个有效的场地限额。');
  const next={...input};
  if(limits.size)next.venueMaxCapacity=[...limits][0];
  if(!prompt.replace(/[，。！？,.!?\s]/g,''))return next;
  const clean=prompt.replace(/(?:不改|别改|不要改|不调整)(?:变)?(?:原)?(?:人数|名额|时段|时间|场地|地点|计划|活动|方案)/g,'')
    .replace(/(?:人数|名额|来宾|规模|计划|预计)?(?:从|原来|原定)\s*(?:\d+|[一二两三四五六七八九十百零]+)\s*(?:人|名|位|席)?\s*(?:提高到|降到|增至|减至|调整为|变成|变为|改[成为到])/g,'人数改为')
    .replace(/(?:场地|地点)(?:换成|改为|改到|移到)/g,'地点改为').trim();
  if(!clean)return next;
  if(/(?:加|增加|减少|再来|少|多)(?:了)?\s*(?:\d+|[一二两三四五六七八九十百零]+)\s*(?:个?人|位|名|席)/.test(clean))
    ask('请给出调整后的总人数，避免把增减人数当作名额。');
  const parsed=interpretEventBrief({prompt:clean});
  const f=parsed.context;
  if(/(?:\d+|[一二两三四五六七八九十百零]+)\s*(?:个?人|位|名(?!额)|席)/.test(clean) && !f.capacity)
    ask('请明确本场的人数上限，使用 5 至 200 之间的一个整数。');
  if(f.capacity)next.capacity=f.capacity;
  if(f.location)next.location=f.location;
  if(f.audience)next.audience=f.audience;
  const timeMentioned=new RegExp(slotPattern.source).test(clean);
  if(new RegExp(dayPattern.source).test(clean)&&!f.day) ask('请核对活动日期，使用一个有效的日期。');
  if(timeMentioned&&!f.time)ask('请核对本场的起止时间。');
  if(f.day||f.time){
    const day=f.day||String(input.dateText||'').match(/\d{4}(?:年|-)\d{1,2}(?:月|-)\d{1,2}日?/)?.[0];
    const time=f.time||String(input.dateText||'').match(/\d{1,2}[:：]\d{2}(?:\s*[-~—至]\s*\d{1,2}[:：]\d{2})?/)?.[0];
    if(!day||!time||!schedule(day+' '+time))ask('请提供一个有效的日期和时间段。');
    next.dateText=day+' '+time;
  }
  return next;
}
