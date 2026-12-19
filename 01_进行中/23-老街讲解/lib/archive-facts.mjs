// A year in a dossier is not necessarily a construction date. Require both
// the event and its date in a source belonging to the same site.
const roles = {
  started: [/始建/, /始建|建于/],
  completed: [/建成|落成/, /建成|落成|建造/],
  opened: [/开放|投用/, /开放|投入使用/],
  reopened: [/重开/, /重开/],
  closed: [/停用/, /停用/],
  moved: [/迁入/, /迁入/],
  meeting: [/召开会议/, /召开会议/]
};
const dateKeys = new Set(Object.keys(roles));
export const isDate = key => dateKeys.has(key);
export const sourceKey = (buildingId,s) => [buildingId,s.id,s.page||0].join(':');

export function eventFact(site, key, lang) {
  if (!isDate(key) || site.custom) return;
  const [role, evidence] = roles[key];
  const phrase = site.year?.zh?.split('，').find(s=>role.test(s));
  const year = phrase?.match(/(\d{4})年/)?.[1];
  if (!year || !site.year.en || !Array.isArray(site.sources)) return;
  const refs=site.sources.filter(s=>s.id && s.doc && s.factSummary?.split(/[。，、；]/).some(part=>
    part.includes(year+'年') && evidence.test(part)) && s.factSummaryEn?.includes(year));
  const en=site.year.en.split(/, |: /).find(part=>part.includes(year));
  if (!refs.length || !en) return;
  return {year, text:lang==='en' ? en[0].toUpperCase()+en.slice(1) : phrase, refs};
}

// Consume a complete clause. A word about a second event, a proper name,
// a date claim or a narrative qualifier cannot disappear in normalization.
const eventTerms = [
  ['meeting', /召开(?:了)?(?:会议)?|举行(?:了)?(?:会议)?|\b(?:held|take place)\b/g],
  ['moved', /迁入|搬进来|\b(?:move in|move here|relocate)\b/g],
  ['reopened', /重新开放|重新开门|重开|\breopen(?:ed)?\b/g],
  ['opened', /建成开放|对外开放|正式开放|开放|开馆|启用|投入使用|投用|通车|\b(?:open(?:ed)?(?: to the public)?|start operating|opening date|opening year)\b/g],
  ['closed', /停用|停运|停止客运|\b(?:close(?:d)?|stop operating)\b/g],
  ['started', /始建|开工|动工|开建|开始(?:动工|修建|兴建|建设|建造|建|施工)|\b(?:began|begin|started?|start|commence[ds]?|break ground|broke ground)\b/g],
  ['completed', /建造完成|建成|落成|竣工|完工|告竣|建好|修好|盖好|修完|建完|造完|盖完|建造完毕|完建|造好|施工完成|\b(?:complet(?:ion|ed?|ing)|finish(?:ed|ing)?|end(?:ed)?|conclude[d]?|come to an end|came to an end|wrapped up|wrap up|done)\b/g],
  ['year', /修建|建造|兴建|建设|建起(?:来)?|盖起来|修筑|建于|建的|建|造|盖|\b(?:built|constructed|construction|erected|put up|dates? back to)\b/g]
];
const fillerZh = /究竟|到底|具体|大致|请告诉我|介绍一下|想请问|知道吗|能告诉我|能说说|能查到|说一下|能否说下|可不可以|能不能帮忙|大概|大约|正式|最早|最初|当时|当年|最终|才|这个地方|这栋|这幢|这座|那栋|那座|该栋|该座|这所|这个|这里|它|其|该|此|大楼|老楼|楼房|房子|老建筑|建筑物?|楼|工程|施工|年代|年份|年头|时间|日期|时(?:间|候)|哪一?年|哪一?个年份|几几年|哪一?天|何年|什么|何时|几时|啥|哪|多少|是|在|于|的|了|呢|呀|啊|吗|请问|请教|麻烦|告诉我|能否|能不能|可以|一下|我想知道|我想了解|帮我查查|查一下/g;
const fillerEn = /\b(?:in|on|of|for|at|by|a|an|the|to|was|were|did|does|is|has|been|it|its|this|that|they|their|there|can|could|would|you|me|we|know|tell|say|please|i|want|like|find out|when|what|which|how|year|date|time|exact(?:ly)?|actual|actually|officially|finally|first|originally|building|structure|house|site|construction|works?|building work|project|during|original|historic|fully|anyone|any idea|happen)\b|'s/g;
export function eventIntent(clause, site) {
  const text=clause.trim().replace(/^what's /,'what is ').replace(/^when's /,'when is ');
  if (/^(?:when|what time) (?:does|is) (?:it )?(?:open|close|closed)$/.test(text)) return;
  if (/开放时间|开馆时间|几点|几时开放|什么时候开放|开放时段|opening (?:hours|times?)|what time/.test(text) && !/年份|哪一?年|year/.test(text)) return;
  const asks=/哪|何时|何年|几年|几时|年代|时间|日期|年份|时候|年头|何年|\b(?:when|which|what|year|date|how old)\b/.test(text);
  for (const [key,terms] of eventTerms) {
    let rest=text.replace(terms,' ');
    if (rest===text) continue;
    if (!asks && !/^(?:竣工|完工|落成|始建|建成|开工|开馆|开放|completion|construction)(?:呢)?$/.test(text)) return;
    if (['opened','moved','reopened'].includes(key)) rest=rest.replace(/作为|纪念馆|博物馆|美术馆|\b(?:museum|memorial|hall)\b/g,' ');
    if (key==='meeting') rest=rest.replace(/会议|\bconference\b/g,' ');
    if (['completed','started'].includes(key)) rest=rest.replace(/修建|兴建|建设|建造|\b(?:being built|building it)\b/g,' ');
    if (!rest.replace(fillerEn,' ').replace(fillerZh,'').replace(/\s/g,'')) return key;
    return;
  }
}

// Narrow focus by jointly matching address and observable features. An
// ambiguous feature (a clock tower alone, for example) is never a unique ID.
const clues = [
  [/威斯敏斯特(?:钟曲|钟声)?|\bwestminster(?: chimes)?\b/g,/威斯敏斯特/],
  [/整点(?:会)?(?:敲钟|报时|响钟|响起钟声|敲|响起|响)|\bchimes? on the hour\b/g,/整点/],
  [/钟楼|\bclock tower\b/g,/钟楼/],
  [/三角形?|三角楼体|\btriangular\b/g,/三角/],
  [/红砖|\bred brick\b/g,/红砖/],
  [/石库门|\bshikumen\b/g,/石库门/],
  [/月亮门|\bmoon gate\b/g,/月亮门/],
  [/黄墙|\byellow walls?\b/g,/黄墙/],
  [/红顶|\bred roofs?\b/g,/红顶/],
  [/钢筋混凝土|\breinforced concrete\b/g,/钢筋混凝土/],
  [/海关(?:办公)?(?:大楼)?|\bcustoms (?:house|building)\b/g,/海关/]
];
export function describedSite(query,sites) {
  let rest=query, matches=sites.filter(b=>!b.custom), count=0;
  const addresses=new Set(matches.flatMap(b=>[b.street?.zh,b.street?.en?.toLowerCase()]).filter(Boolean));
  for(const name of addresses) if(rest.includes(name)){
    matches=matches.filter(b=>[b.address.zh,b.address.en.toLowerCase(),b.street.zh,b.street.en.toLowerCase()].some(v=>v.includes(name)));
    rest=rest.replace(name,'');
  }
  for (const [words,proof] of clues) {
    const next=rest.replace(words,'');
    if (next===rest) continue;
    rest=next;
    count++;
    matches=matches.filter(b=>b.sources.some(s=>proof.test(s.factSummary)));
  }
  if (!count) return;
  rest=rest.replace(/^(?:(?:在|位于|上|的|有|会|那栋|那座|那个|这栋|这座|那幢|这幢|一栋|一座|老房子|老建筑|建筑|房子|大楼|楼|外墙|楼体|街角|老楼|外观|上面|着|,)+)/,'')
    .replace(/\b(?:the|that|with|on|at|a|old|historic|building|house)\b/g,' ').replace(/\s+/g,' ').trim();
  return {matches,rest};
}

// The only carry-over is a catalog key and the previously verified fields.
// No transcript, supplied fact or source ID is trusted as evidence.
const carryFields=new Set([...dateKeys,'year','architect','builder','address','price','hours','duration','booking','metro','travel','near','style','summary','use','photo']);
export function previousFields(context) {
  const keys=context?.intents;
  return Array.isArray(keys)&&keys.length>0&&keys.length<=5&&keys.every(k=>carryFields.has(k)) ? [...new Set(keys)] : [];
}
export function followContext(result) {
  if(result.unverified || result.matchedBuildings.length!==1)return null;
  return {buildingId:result.matchedBuildings[0].id,intents:previousFields(result)};
}
