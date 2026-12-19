// Event times on the local invitation always use Wuhan civil time (UTC+8).
export function schedule(value) {
  const text=String(value||'').normalize('NFKC').trim();
  const m=text.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?(?:\s*\((?:星期|周)[一二三四五六日天]\))?(?:[\sT]+|(?<=[日)]))(\d{1,2}):(\d{2})(?:\s*(?:-|~|至|到|—|–)\s*(\d{1,2}):(\d{2}))?$/);
  if(!m)return null;
  const [year,month,day,hour,min,endH,endM]=m.slice(1).map(Number);
  const date=new Date(Date.UTC(year,month-1,day,hour,min));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day||hour>23||min>59)return null;
  const weekday=text.match(/\((?:星期|周)([一二三四五六日天])\)/)?.[1];
  if(weekday && '日一二三四五六'[date.getUTCDay()]!==weekday.replace('天','日'))return null;
  const start=date.getTime()-8*3600000;
  const duration=m[6]?(endH-hour)*60+endM-min:0;
  if(m[6]&&(duration<=0||endH>23||endM>59))return null;
  return {start,duration};
}

export const isOpen=activity=>Boolean(activity)&&activity.publication?.state!=='draft';
export function dueStage(activity,now=Date.now()) {
  if(activity?.publication?.state!=='published')return '';
  const start=schedule(activity.dateText)?.start;
  const remaining=start-now;
  return remaining>0&&remaining<=24*3600000?(remaining<=2*3600000?'before2h':'before24h'):'';
}
export function canJoin(activity,now=Date.now()) {
  return isOpen(activity) && (activity.publication?.state!=='published' || schedule(activity.dateText)?.start>now);
}

export function publicInfo(a) {
  return {
    id:a.id,title:a.title,subtitle:a.subtitle,dateText:a.dateText,location:a.location,capacity:a.capacity,
    host:a.host,posterStyle:a.posterStyle,artUrl:a.artUrl,highlights:a.plan?.positioning?.highlights||[],
    registeredCount:a.stats.registeredCount,remainingSlots:a.stats.remainingSlots,
    sample:Boolean(a.sample),accepting:canJoin(a)&&a.stats.remainingSlots>0,
    privacyNotice:`报名信息仅用于「${a.title}」签到核验与行前通知。联系方式脱敏保存，提醒只在本场电子票中显示。`
  };
}

export function inAppMessage(a) {
  return `「${a.title}」将在 ${a.dateText} 举行。请到${a.location}集合，出示本场电子票签到。如有调整，请以主办方的最新通知为准。本通知仅用于本次活动。`;
}

export function checkPublicText(value){
  if(/\/(?:Users|Volumes)\/|(?:[a-z0-9.+_-]+)@[a-z0-9-]+\.[a-z]+|(?:\+?86[\s-]?)?1[3-9](?:[\s-]?\d){9}(?!\d)|(?:\d{17}[\dX])|(?:https?:\/\/)|sk-[a-z0-9_-]{16,}|\b(?:gpt|deepseek|qwen|codex|astra|gemini|claude|doubao|local-plan-engine)(?:[-_.][a-z\d]+)*\b|\d+\s*ms\b|<[^>]+>/iu.test(value)){
    const error=Error('活动文案请使用公开的活动信息，移除联系方式、网址及内部字段。');
    error.status=422;
    throw error;
  }
}

export function passPublicFields(input){
  for(const k of ['title','subtitle','dateText','location','host','customNotes','audience','budget','summaryNote']){
    if(input[k]!==undefined){
      if(typeof input[k]!=='string' && typeof input[k]!=='number')throw Object.assign(Error('请检查活动字段'),{status:422});
      checkPublicText(String(input[k]));
    }
  }
}

