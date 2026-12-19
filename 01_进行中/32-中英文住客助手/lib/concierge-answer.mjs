// Compose only from guide sentences. A repeat can foreground a different relevant detail.
const occurrences = (re,text) => Array.from(text.matchAll(re), m => m[0].toLowerCase());
const words = s => new Set(occurrences(/[a-z]{3,}|(?=([\p{Script=Han}]{2}))/giu,s.replace(/\*/g,'')).filter(Boolean)
  .concat(Array.from(s.matchAll(/(?=([\p{Script=Han}]{2}))/gu),m=>m[1])));
const cues = [
  [/time|when|几点|多久|多少|minutes?/i, /\d(?:[:：]\d|[分点时]| mins?)|noon|daily/i],
  [/where|location|地址|哪[儿里层]|怎么走/i, /floor|street|road|楼|层|街|路|号/i],
  [/breakfast|吃|早餐|热干面|noodle/i, /breakfast|noodle|早餐|热干面|豆皮/i],
  [/when|建[造成]|历史|who|built/i, /\b(?:19|20)\d{2}|兄弟|brothers/i],
  [/fee|cost|free|收费|费用|免费/i, /免费|收费|free|charge|complimentary/i]
];
function compose(message, data, lang, repeat) {
  const answer = (lang==='en' ? data.answerEn : data.answerZh) || data.answer;
  if (!answer || !data.matched || data.category==='service') return answer;
  const segments = new Intl.Segmenter(lang,{granularity:'sentence'});
  const seen = new Set(), q=words(message), notes = [], paragraphs=[];
  for (const para of answer.split(/\n\s*---\s*\n/)) {
    let rows=[];
    const lines=para.trim().split(/\n+/).filter(line=>{
      if (!/^(?:\*\*)?(?:示例|住宿须知|Sample policy)/i.test(line)) return true;
      if (!seen.has(line)) { notes.push(line);seen.add(line); }
      return false;
    });
    if (!lines.length) continue;
    // Keep directions, numbered stops and compound facts together, including
    // qualifying lines such as weekly closures and the source of each date.
    if (lines.length>1) {
      const metro = /地铁|轨交|subway|metro/i, car = /打车|的士|出租车|taxi|\bcab\b/i;
      if (metro.test(message) && !car.test(message) && car.test(lines[0]) && metro.test(lines[1]))
        lines.unshift(...lines.splice(1,1));
      const value = lines.join('\n');
      if (!seen.has(value)) { paragraphs.push(value); seen.add(value); }
      continue;
    }
    for (const {segment} of segments.segment(lines[0])) {
      const value=segment.trim();
      if (!value || seen.has(value)) continue;
      seen.add(value);
      const score = [...words(value)].filter(x=>q.has(x)).length * 2 +
        cues.filter(([ask,match])=>ask.test(message)&&match.test(value)).length * 3;
      rows.push({value,score});
    }
    if (!rows.length) continue;
    // Keep references and dependent clauses next to their antecedent.
    const best = rows.reduce((i,r,j) => r.score>rows[i].score?j:i,0);
    if (best>0 && !rows.some(({value})=>(value.match(/\*\*/g)||[]).length%2) && !/^(?:它|这里|该|其|此外|若|如|还|This |It |They |These |If |There |For |And |Also |You can also )/i.test(rows[best].value))
      rows.unshift(...rows.splice(best,1));
    const count=repeat%2===1 && !rows.some(({value})=>(value.match(/\*\*/g)||[]).length%2)
      ? Math.min(2,rows.length) : rows.length;
    paragraphs.push(rows.slice(0,count).map(r=>r.value).join(lang==='en'?' ':''));
  }
  const text = [...notes,...paragraphs].join('\n\n');
  if (!text) return answer;
  if (repeat>0 && data.title && data.lang===lang && (repeat%3===1 || paragraphs.length===1 && text===answer))
    return data.title + (lang==='en'?' — ':' · ') + text;
  return text;
}
export function guestAnswer(message,qa,repeat=0) {
  if (!qa || qa.blocked || !qa.matched || !Number.isSafeInteger(repeat) ||
      (qa.model_source && qa.model_source!=='local-kb-engine')) return qa;
  const answerZh=compose(message,qa,'zh',repeat), answerEn=compose(message,qa,'en',repeat);
  const bilingual=/中英(?:双语|文)|bilingual|both (?:english|chinese)/i.test(message);
  return {...qa,answerZh,answerEn,answer:bilingual ? [answerZh,answerEn].join('\n\n') :
    qa.lang==='en' ? answerEn : answerZh};
}
