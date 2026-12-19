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

