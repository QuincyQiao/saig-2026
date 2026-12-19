import { answerQuestion, answerFromEntries, detectLanguage, inferIntent } from './qa.mjs';
import { inspectPrivacyText, redactNote } from './privacy.mjs';
import { guestAnswer } from './concierge-answer.mjs';

// One server instance, one validated guest capability. No transcript, names or arbitrary slots.
export function guestSessions() {
  const sessions = new Map();
  return {
    get(key) {
      const prior = key && sessions.get(key);
      if (prior && prior.until > Date.now()) return prior.turn;
      sessions.delete(key);
      return {};
    },
    save(key, turn) {
      if (!key) return;
      sessions.delete(key);
      if (turn) sessions.set(key, { turn, until: Date.now() + 30 * 60_000 });
      if (sessions.size > 512) sessions.delete(sessions.keys().next().value);
    },
  };
}

const requests = [
  ['service_housekeeping_request', /毛巾|浴巾|\btowels?\b/i, '毛巾', 'towels'],
  ['service_housekeeping_request', /(?:瓶装?|饮用|矿泉|纯净)水|(?:extra |bottl\w* (?:of )?)water\b/i, '饮用水', 'drinking water'],
  ['service_housekeeping_request', /枕头|枕芯|pillows?/i, '枕头', 'pillows'],
  ['service_housekeeping_request', /毯子?|被子|blankets?|duvets?/i, '被子', 'blankets'],
  ['service_housekeeping_request', /拖鞋|slippers?/i, '拖鞋', 'slippers'],
  ['service_housekeeping_request', /牙刷|toothbrush/i, '牙刷', 'toothbrushes'],
  ['service_housekeeping_request', /床单|bed ?sheets?/i, '床单', 'sheets'],
  ['service_housekeeping_request', /清扫|打扫|保洁|clean (?:my|the) room|room cleaning/i, '客房清扫', 'room cleaning'],
  ['service_urgent_maintenance', /空调|air[ -]?con|\ba\/?c\b/i, '空调', 'AC'],
  ['service_urgent_maintenance', /漏水|water leak|leaking/i, '漏水', 'water leak'],
  ['service_urgent_maintenance', /热水|hot water/i, '热水', 'hot water'],
  ['service_urgent_maintenance', /马桶|toilet/i, '马桶', 'toilet'],
  ['service_urgent_maintenance', /断电|停电|power outage|blackout/i, '停电', 'power outage'],
  ['service_complaint_emergency', /噪音|太吵|隔壁吵|noisy|noise complaint/i, '噪音', 'noise'],
  ['stay_late_checkout', /(?:延[迟时后]|晚点?|推迟)退房|late check[ -]?out|check[ -]?out (?:later|late)/i, '延迟退房', 'late check-out'],
  ['stay_late_checkout', /提前入住|early check[ -]?in/i, '提前入住', 'early check-in'],
  ['stay_children_extrabed', /加床|extra bed/i, '加床', 'extra bed'],
  ['stay_children_extrabed', /婴儿床|\b(?:crib|cot)\b/i, '婴儿床', 'baby cot'],
];
const transfer = /转(?:给|接|到|一下|至|交)?(?:一楼)?(?:前台|人工)|联系前台|人工客服|请帮我处理|帮我发给前台|please send (?:it|them|this)\b|找人工|前台帮我|请前台|(?:contact|ask|speak to|talk to|tell|notify|send (?:it|this) to|transfer me to) (?:the )?(?:front desk|reception|a human|staff)/i;
const status = /(?:工单|请求|报修|前台|服务|申请).{0,12}(?:进度|到哪|处理.{0,3}了|回复|回音|办好|接单|怎么样)|进度|有(?:人处理|回复|回音|消息)了?吗|处理得?怎么样|处理好了吗|到哪一步|办好了?吗|修好了?吗|送来了吗|送到没|送到了?吗|有人接单吗|那单呢|\b(?:status|progress|updates?|any news|heard back|been (?:fixed|resolved|handled)|has .*replied)\b/i;
const prices = /多少钱|要钱|收费|费用|付费|花钱|另收|价格|免费|含早|包含在|\b(?:price|free|cost|pay|fees?|included|charge|how much)\b/i;
const mixed = text => /\p{Script=Han}/u.test(text) && /\b(?!wifi\b|wi-fi\b|usb\b)[a-z]{2,}\b/i.test(text);
const single = s => [...new Set(s)];

function preference(text, preferred) {
  if (['zh','en'].includes(preferred)) return preferred;
  if (/用英语|用英文|说英文|再说一遍英[文语]|in english|english please/i.test(text)) return 'en';
  if (/用中文|说中文|in chinese|chinese please/i.test(text)) return 'zh';
  return detectLanguage(text);
}

function roomNumber(text) {
  const found = [...text.matchAll(/(?:\broom(?:\s*(?:no\.?|number))?|房号|房间号?|房号改为|房号改成)\s*[#是为:]*\s*(\d{2,4})(?!\d)|(?<!\d)(\d{2,4})\s*(?:号?房|室)/gi)].at(-1);
  return found?.[1] || found?.[2];
}

const numbers = {一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,十一:11,十二:12,a:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const number = raw => numbers[raw?.toLowerCase()] ?? Number(raw);
function clockTime(text) {
  const match = [...text.matchAll(/(早上|上午|下午|晚上|中午)?\s*(?<!\d)(\d{1,2}|十[一二]?|[一二两三四五六七八九])(?:\s*(?:点|时)(半|\d{1,2})?分?|:([0-5]\d)|(?=\s*[ap]\.?m))\s*([ap]\.?m)?/gi)].at(-1);
  if (!match) return '';
  const [, period, digits, mins, colon, ampm] = match;
  let hour = number(digits);
  const minute = mins === '半' ? 30 : Number(colon || mins || 0);
  if (hour > 23 || minute > 59 || (ampm && hour > 12)) return '';
  if (/下午|晚上|中午|p/i.test(period || ampm) && hour < 12) hour += 12;
  if (/早上|上午|a/i.test(period || ampm) && hour === 12) hour = 0;
  if (!period && !ampm && !colon && hour < 12) return digits + '点';
  return String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0');
}

// A quantity belongs to the adjacent noun, never to all later supplies.
function countOf(before) {
  const match=before.match(/(?<![\d点时:])([1-9]\d?|十[一二]?|[一二两三四五六七八九])\s*(?:条|份|个|瓶|床|双|套|把|只|张|支)(?:新|干净的|大|小)?\s*$|\b([1-9]\d?|a|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:more|extra|fresh|clean|bath|bottled)\s+)*$/i);
  return match ? number(match[1] || match[2]) : null;
}

const stayLater=/(?:可不可以|可以|能不能|能|想|那就)?(?:晚(?:一)?点|晚些|延(?:迟|后)|推迟)(?:退房|离开|走|到|些|吗|呢)|(?:check[ -]?out|stay|leave) (?:a little |a bit )?(?:later|late|until|till)/i;
const arriveSooner=/(?:能否|可以|能|想)?(?:早(?:一)?点|早些|提前)(?:入住|到店|到|些|吗|呢)|(?:check[ -]?in|arrive) (?:a little |a bit )?(?:earlier|early|before)/i;
const stayContext=prior=>['stay_checkin_checkout','stay_late_checkout'].includes(prior.focus);
function taskList(text, prior, correcting=false) {
  const items = [];
  const adding = /再(?:给|送|带|加|要|来)|另外|同时|还(?:要|需|有|想)(?!问|了解|咨询)|一起|顺便|also|as well|in addition|and (?:a|some|bring)/i.test(text);
  for (const [id, re, zh, en] of requests) {
    const m = re.exec(text);
    if (!m) continue;
    if (id === 'service_urgent_maintenance' && !/报修|维修|故障|坏|漏|停电|断电|没(?:有)?热水|不(?:太|够)?(?:制冷|凉|工作|冷|热)|repair|not (?:working|cool|cold|hot)|broken|no hot|leak|power outage|blackout|doesn.t work/i.test(text)) continue;
    if (zh === '噪音' && /时段|政策|policy|hours/i.test(text)) continue;
    const before = text.slice(0, m.index + (zh==='饮用水' && /^瓶/.test(m[0]) ? 1 : 0));
    const quantity = id === 'service_housekeeping_request' ? countOf(before.slice(-30)) : null;
    const cooling = zh === '空调' && /制冷|不凉|不冷|cool|cold/i.test(text);
    items.push({id,zh:cooling?'空调制冷问题':zh,en:cooling?'AC cooling issue':en,
      urgent:id==='service_urgent_maintenance' && inferIntent(text,{matched:true}).ticket_priority==='P1',
      count:quantity});
  }
  const when = clockTime(text);
  if (stayContext(prior) && !items.length && (stayLater.test(text) || arriveSooner.test(text))) {
    const early=arriveSooner.test(text);
    items.push({id:'stay_late_checkout',zh:early?'提前入住':'延迟退房',en:early?'early check-in':'late check-out'});
  }
  const change = correcting || /(?:改成|改为|换成|其实是|而是|应该是|actually|instead|make (?:that|it)|i meant)/i.test(text);
  const more = transfer.test(text) || when || roomNumber(text) || change || /申请|办理|麻烦了|就这个|那就|please do|yes please|go ahead/i.test(text);
  const current=items.slice();
  if (adding || change || (!items.length && more)) {
    const retained=[];
    for (const old of prior.items || []) {
      const update=current.find(i=>i.zh===old.zh || i.zh.startsWith('空调') && old.zh.startsWith('空调'));
      if (!update) retained.push({...old});
      else {
        update.count ??= old.count;
        update.when=old.when;
      }
    }
    items.unshift(...retained);
  }
  if (change) {
    const q=text.match(/(?:改[成为到]?|换[成为]?|只要|要|instead |make (?:that|it) |actually[ ,]+|i meant )\s*([1-9]\d?|[一二两三四五六七八九十]|one|two|three|four|five|six|seven|eight|nine|ten)\s*(条|个|瓶|双|支|床|张|套|\b)(?!\s*(?:点|时|:|[ap]\.?m|楼|房|号))/i);
    const supplies=(current.length ? current : items).filter(i=>i.id==='service_housekeeping_request');
    const byUnit={瓶:'饮用水',条:'毛巾',双:'拖鞋',支:'牙刷',个:'枕头',床:'被子',张:'床单'};
    const item=q && (supplies.length===1 ? supplies[0] : supplies.find(i=>i.zh===byUnit[q[2]]));
    if (item) item.count=number(q[1]);
  }
  // If an item is named its time follows that item, not an older booking.
  const timed = current.length===1 ? current[0] : items.find(i=>i.id==='stay_late_checkout') || items.at(-1);
  if (when && timed) timed.when = when;
  return items.slice(0,8);
}

function summary(items, room, lang) {
  if (!items.length) return '';
  const en = lang === 'en';
  const list = items.map(item=> (item.count ? item.count + (en?' ': ({毛巾:'条',饮用水:'瓶',枕头:'个',被子:'床',拖鞋:'双',牙刷:'支',床单:'张'}[item.zh]||'份')) : '') +
    (en ? item.zh==='饮用水' && item.count ? (item.count===1?'bottle of water':'bottles of water') : item.count===1 ? item.en.replace(/s$/,'') : item.en : item.zh) + (item.urgent&&!/漏水|停电/.test(item.zh)?en?' (repair needed)':'（报修）':'') + (item.when ? ' '+item.when : ''));
  if (room) list.unshift(en ? 'Room '+room : room+'房');
  return list.join(en?' · ':'，');
}

const follow = /^(?:(?:请问|那|这个|它|那里|这项|我想知道|请|还有|所以|能否|and|so|then|what about|how about|is it|can i|could i|can you|tell me|please|on|at|in|the)\s*){0,5}(?:在哪[儿里层楼]?吃?|几楼|位置|怎么走|几点(?:钟|开[始门放]|关门|结束|截止|到几点)?|什么时候(?:开始|开放|关门|结束|服务|开门)?|到几点|周末|节假日|明天|早上|要多久|多长时间|多少钱|收费|要钱|费用|免费|包含在房费里|用英文|英语|用中文|中文|weekends?|holidays?|tomorrow|where(?: is it)?|which floor|what floor|when|what time|(?:for )?how long|how much|free|included|english|chinese|say (?:it|that) in (?:english|chinese))(?:也?可以|一样|呢|么|吗|呀|啊|的?[吗嘛]|再说一遍|怎么说|说一遍| also| too| please| does it (?:start|open|close|end|finish)| is it| there)?[ ?!。！？]*$/i;
function followUp(text, focus) {
  if (!focus) return false;
  if (follow.test(text) || /^(?:and |then |so )?(?:how much (?:is it|will it cost|does (?:it|that) cost)|(?:is|will) there (?:be )?(?:an? )?(?:extra )?(?:fee|charge)|(?:is|would) (?:that|it) (?:be )?(?:included|free|complimentary)|where is (?:it|that) (?:located|served)|what time (?:do you|does (?:it|that)) (?:open|close|start|finish|serve it))[?!. ]*$/i.test(text) ||
      /^(?:那|还|这|这个|它)?(?:要|需要|会|得|还有|有|要不要)?(?:额外|另外)?(?:收费|付费|花钱|加钱|多少钱|几块|费用|收费标准|怎么收费)(?:的)?[吗嘛呢么呀啊]?[ ?!。！？]*$/.test(text) || /^(?:那|它)?(?:有没有|是否|是不是|需要|要不要)?(?:收费|付费|花钱|额外收费|免费)(?:的)?[吗嘛呢]?[ ?!。！？]*$|再说一遍(?:英文|英语|中文)/i.test(text)) return true;
  if (focus === 'stay_breakfast') return /(?:能|可以|可不可以).{0,4}(?:打包|带走)|几点还能吃|吃到几点|周末.{0,4}(?:也|几点|呢)|where (?:is it served|do i eat)|take (?:it )?away|to go|what about (?:on )?weekends/i.test(text);
  if (focus === 'stay_luggage') return /(?:能|可以)?(?:寄存?|存|放)(?:到明天|一晚|过夜)|overnight|(?:存|寄)(?:多长时间|多久)|^(?:那|如果|我)?(?:在)?(?:退房后|入住前|离店后|早到|过夜|寄多久|存多久|要收费|需要付费|checkout 后|before check[ -]?in|after check[ -]?out)|(?:leave|store|keep) (?:it|them)|after (?:i )?check[ -]?out/i.test(text) && !/早餐|车站|机场|发票|停车|breakfast|airport|invoice/i.test(text);
  if (focus.startsWith('transport_') || focus.startsWith('nearby_')) return /^(?:那|如果|换成|换|改成|我想|要是|我说的是|and |how about |what about |what if i |by |take )*(?:坐|乘|用|怎么坐|怎么乘)?(?:地铁|出租车|打车|的士|taxi|metro|subway|cab|a taxi)(?:呢|怎么走|要多久|怎么去|的话|过去|需要多久| instead| please)*[ ?!。！？]*$/i.test(text);
  if (focus.startsWith('bagong_')) return /^(?:那|它|这栋楼|这个房子|这楼|and )?(?:是谁建|谁建|谁出资|谁盖|何时建|哪一?年(?:竣工|完工|落成|建成|盖好)?|什么时候(?:竣工|完工|落成|建成)|when was it (?:built|completed|finished)|who built it)(?:的|呢|的呢)?[ ?!。！？]*$/i.test(text);
  return false;
}

const checks = {
  breakfast:['早餐费用及是否含早','breakfast price and whether it is included'],
  pickup:['是否提供接机及费用','airport pickup availability and fees'],
  parking:['停车费用','parking fees'],
  extraBed:['加床费用及余量','extra bed availability and fees'],
  luggage:['行李寄存期限及能否过夜','luggage storage duration and overnight storage'],
  late:['提前入住或延迟退房的具体费用','exact early arrival or late check-out charge'],
  fare:['交通费用','transport fare'],
  facilities:['设施是否可用','facility availability'],
};
function detailCheck(text,focus) {
  if (/接机|airport (?:pickup|pick-up|transfer)|shuttle/i.test(text)) return 'pickup';
  if (/泳池|游泳|健身房|\b(?:pool|gym)\b/i.test(text)) return 'facilities';
  if ((focus==='stay_luggage'||/行李|luggage|bags?/i.test(text)) &&
      /过夜|寄多久|存多久|最长|几天|多长时间|能.{0,3}多久|\bovernight|how long|how many days/i.test(text)) return 'luggage';
  if (!prices.test(text) && !/早餐费|加床费|停车费|几元|几块/.test(text)) return;
  if (/早餐|含早|breakfast/i.test(text)) return 'breakfast';
  if (/加床|extra bed/i.test(text)) return 'extraBed';
  if (/停车|parking/i.test(text)) return 'parking';
  if (/延[迟时后]退房|提前入住|late check[ -]?out|early check[ -]?in/i.test(text)) return 'late';
  if (focus?.startsWith('transport_')) return 'fare';
  return {stay_breakfast:'breakfast',stay_children_extrabed:'extraBed',stay_parking_adapters:'parking',stay_late_checkout:'late'}[focus];
}

// The server supplies only tickets owned by this guest. A named request
// should never fall back to an unrelated, more recent service.
function relevantTicket(text,tickets) {
  const topic=requests.find(([,re,zh])=>re.test(text)||text.includes(zh));
  if (!topic) return tickets[0];
  const [,re,zh]=topic;
  return tickets.find(ticket=>{
    const details=(ticket.contextSummary||'')+' '+(ticket.guestNote||'');
    return details.includes(zh)||re.test(details);
  });
}

function progressReply(lang, ticket) {
  const statusNames = {pending:['等待接单','Pending'],processing:['处理中','In progress'],assigned:['已分派','Assigned'],replied:['前台已回复','Reception has replied'],resolved:['已办结','Resolved']};
  const state = ticket && statusNames[ticket.status];
  const reply = ticket?.replies?.at(-1)?.content;
  const zh = state ? '本次会话的相关工单' + state[0] + '。' + (reply?'前台回复：'+reply:'') : '本次会话没有找到相关工单。';
  const en = state ? 'Request in this session: ' + state[1] + '.' + (reply?' Reception: '+reply:'') : 'No matching request in this session.';
  return {matched:true, matchedIds:[], lang, answer:lang==='en'?en:zh, answerZh:zh,answerEn:en,
    confidence:0,confidence_available:false,category:'service',title:lang==='en'?'Request status':'工单进度', sourceType:'service',
    source:lang==='en'?'Your reception requests':'本次会话前台工单', handoffRecommended:false,
    needHandoff:false, handoffSummary:null, progress:ticket?{id:ticket.id,status:ticket.status}:null};
}

export function resolveGuest(message, {kb, lang:preferred, previous={}, ticket, tickets=ticket?[ticket]:[], repeat=0}) {
  const raw = message.normalize('NFKC').trim().replace(/[’‘]/g,"'");
  const lang = preference(raw, preferred);
  if (inspectPrivacyText(raw).blocked) return {qa:answerQuestion(raw,{kb,lang})};
  const excluded = [];
  const omit = clause => { excluded.push(clause); return ' '; };
  const text = raw.replace(/(?:浴巾|毛巾|枕头|饮用水|瓶水|拖鞋|加床|延迟退房|转前台)\s*(?:不用|不要|不需要|取消)了?|(?:\bno|cancel|skip)\s+(?:the )?(?:towels?|pillows?|water|blankets?|slippers?|late check[ -]?out)\b/gi,omit)
    .replace(/(?:不是(?:要|问|想要)?|不要|不用|取消|不需要|不想要|别送)\s*[^,。!?\n]{1,38}?(?:[,。!?\n]\s*(?:而?是|改成|换成|只要)?|而是|改成|换成|$)/g,omit)
    .replace(/\b(?:not (?:the |a )?|no need (?:for |to )?|(?:i )?don'?t (?:want|need) )(?!(?:working|cooling|available|running|hot|cold)\b)[^,.!?\n]{1,40}(?:[,.!?]\s*(?:but )?|$)/gi,omit)
    .trim();
  const prior = previous.focus && !kb.entries.some(e=>e.id===previous.focus) ? {} : {...previous};
  const removed = excluded.join(' ');
  if (removed) {
    const stripped = requests.filter(([,re])=>re.test(removed));
    prior.items = (prior.items || []).filter(i=>!stripped.some(([, ,zh])=>i.zh.startsWith(zh)));
    if (transfer.test(removed)) prior.items = [];
  }
  const room = roomNumber(text) || prior.room;
  let items = taskList(text,prior,Boolean(removed));
  const emergency = inferIntent(raw, {matched:true}).ticket_priority === 'P1';
  if (!emergency && removed && !text.replace(/[,!.?。\s]|谢谢|thanks|please|actually/ig,'')) {
    const zh = '已从本次待发送事项中移除。已提交的工单如需变更，请联系前台。';
    const en = 'Removed from the draft. Contact reception to change any submitted request.';
    return {readOnly:true, next:{...prior,focus:prior.items[0]?.id},qa:{
      matched:true, matchedIds:[], lang, answerZh:zh,answerEn:en,answer:lang==='en'?en:zh, sourceType:'service',
      title:lang==='en'?'Draft':'待发送事项',source:lang==='en'?'Current session':'本次会话',category:'service',
      handoffRecommended:false,needHandoff:false,handoffSummary:summary(prior.items,room,lang),confidence:0,confidence_available:false}};
  }
  // In a progress question, mentioning the earlier repair does not request another visit.
  const statusOnly = status.test(text) && !/请送|再送|另请|再帮我|请再|bring|deliver (?:more|another)/i.test(text);
  if (statusOnly && (!emergency || inferIntent(text.replace(/报修/g,''),{matched:true}).ticket_priority!=='P1')) {
    return {readOnly:true, qa:progressReply(lang,relevantTicket(text,tickets)), next:prior};
  }
  const applied = (emergency && !text ? raw : text).replace(/改成|换成/g,' ');
  const local = answerQuestion(applied, {kb,lang});
  if (local.blocked) return {qa:local};
  const askDesk = transfer.test(applied) || Boolean(prior.items?.length && /^(?:please do|yes please|go ahead|对的?[, ]?帮我提交|确认转交)[ !?.。]*$/i.test(applied));
  const mode = !['en','zh'].includes(preferred) &&
    (mixed(redactNote(raw)) || /中英(?:双语|文)|bilingual|both (?:english|chinese)/i.test(raw)) ? 'bilingual' : lang;
  let ids = local.matchedIds.slice();
  let pending = local.fallbackReason === 'unverified_detail';
  const clauses = applied.split(/\s*(?:[,;；。!?\n]+|另外|还有|同时|以及|并且|顺便|还想|和(?=行李|早餐|洗衣|退房|入住|房价)|\b(?:and|plus|also)\b)\s*/i).filter(Boolean).slice(0,10);
  const partials = clauses.length > 1 ? clauses.map(part=>answerQuestion(part,{kb,lang})) : [];
  const followTopic=followUp(applied,prior.focus);
  const details=single(clauses.map(part=>detailCheck(part,followTopic ? prior.focus : null)).filter(Boolean));
  if ((askDesk || followTopic) && !items.length) items=prior.items || [];
  if ((askDesk || followTopic && prices.test(applied)) && !details.length && prior.checks) details.push(...prior.checks);
  if (details.includes('luggage') && !askDesk) pending=true;
  if (partials.length && (!pending || partials.some(p=>p.fallbackReason==='unverified_detail'))) {
    const subIds = partials.flatMap(p=>p.matchedIds).filter(id=>id!=='service_greeting_help');
    ids = single([...ids,...subIds]);
    pending ||= partials.some(p=>p.fallbackReason==='unverified_detail');
  }
  if (prior.topics?.length>1) {
    if (prior.topics.includes('stay_luggage') && /寄|存|离店后|退房后|入住前|before check|after check|bags/i.test(applied)) prior.focus='stay_luggage';
    if (prior.topics.includes('stay_breakfast') && /吃|周末|几点结束|weekend|served/i.test(applied)) prior.focus='stay_breakfast';
  }
  const follows = followUp(applied,prior.focus);
  if (follows && !pending && !emergency && (!ids.length || ids.every(id=>['transport_metro','stay_taxi_concierge','nearby_jiqing_shanhaiguan','stay_checkin_checkout',prior.focus].includes(id)))) {
    ids = [prior.focus.startsWith('bagong_') && /谁建|哪年|竣工|完工|built/.test(applied) ? 'bagong_overview' : prior.focus];
  }
  if (!pending && !local.matched && /巴公|bagong/i.test(applied) && /何时|哪年|哪一年|什么时候|when/i.test(applied) && /落成|竣工|完工|建成|built|completed/i.test(applied)) ids = ['bagong_overview'];
  if (!pending && /(?:附近|周边).{0,8}(?:散步|走走|逛逛)|(?:short |nearby )?(?:walk|stroll) (?:nearby|around|in the (?:area|neighbou?rhood))/i.test(applied)) ids.push('nearby_citywalk_route');
  if (!pending && prices.test(applied) && ids.length === 1 && /^(?:stay_breakfast|stay_parking_adapters|stay_children_extrabed|transport_.+)$/.test(ids[0]) &&
      !/转换插头|适配器|充电线|婴儿床|adapte?r|charg(?:ing|er)|crib|baby cot/i.test(applied)) {
    ids = [];
    pending = true;
  }
  if (details.includes('luggage') && !askDesk) ids=ids.filter(id=>id!=='stay_luggage');
  if (!pending || partials.length > 1) ids.push(...items.map(i=>i.id));
  if (askDesk && (items.length || prior.focus)) {
    ids = ids.filter(id=>id!=='stay_front_desk_24h');
    if (!ids.length) ids = [prior.focus];
  }
  const entries = single(ids).map(id=>kb.entries.find(e=>e.id===id)).filter(Boolean).slice(0,6);
  ids = entries.map(e=>e.id);
  const followTask = items.length && (clockTime(applied) || /申请|帮忙|帮我|想要|请|需要|安排|送来|please|can i get|i need|i'd like/i.test(applied));
  let qa = ids.join()===local.matchedIds.join() ? local : answerFromEntries(entries,lang,askDesk);
  const unresolved=details.length && (pending || !qa.matched || askDesk || details.includes('late')) ? details : [];
  const requestText=summary(items,room,lang);
  const checkText=unresolved.length ? (lang==='en'?'Confirm ':'请核实')+unresolved.map(key=>checks[key][Number(lang==='en')]).join(' · ') : '';
  const summaryText=[requestText,checkText].filter(Boolean).join(' · ') ||
    (askDesk && entries.length && ids[0]!=='stay_front_desk_24h' ? entries.map(e=>lang==='en'?e.titleEn:e.titleZh).join(' · ') : '');
  const need = Boolean(askDesk || qa.handoffRecommended || followTask || pending || unresolved.length);
  const category = items.some(i=>i.id==='service_urgent_maintenance') ? 'maintenance' : qa.handoffCategory;
  qa = {...qa, replyLang:mode, partial:pending && qa.matched, requiresDesk:Boolean(pending || followTask || askDesk || unresolved.length),
    pendingRepair:items.some(item=>item.urgent),
    handoffCategory: category, handoffSummary:summaryText || null, needHandoff:need, handoffRecommended:need};
  if (need && !qa.handoffPrompt) qa.handoffPrompt = lang==='en'?'Please check with reception':'请前台确认';
  if (pending && qa.matched) {
    qa.answerZh += '\n\n其余问题在指南中没有确切记录，请向前台核实。';
    qa.answerEn += '\n\nThe guide does not confirm the other details. Please check with reception.';
    qa.answer = lang==='en'?qa.answerEn:qa.answerZh;
  }
  if (!askDesk && unresolved.length && !qa.matched) {
    qa.answerZh = '指南没有写明这一细节。'+unresolved.map(key=>checks[key][0]).join('、')+'需请前台核实。';
    qa.answerEn = 'The guide does not confirm this. Please ask reception about '+unresolved.map(key=>checks[key][1]).join(' and ')+'.';
    qa.answer = lang==='en'?qa.answerEn:qa.answerZh;
  }
  if (askDesk) {
    qa.transferPreview = true;
    qa.answerZh = (summaryText ? '待转前台的事项：'+summaryText+'。' : '请补充需要协助的事项。')+'请核对后提交，当前尚未发送。';
    qa.answerEn = (summaryText ? 'To ask reception: '+summaryText+'. ' : 'Please add your request. ')+'Please review and send. Nothing has been submitted yet.';
    qa.answer = lang==='en'?qa.answerEn:qa.answerZh;
  }
  if (qa.matched && !askDesk && !pending && (repeat || follows || mode==='bilingual')) qa = guestAnswer(applied,qa,repeat);
  if (mode==='bilingual') qa.answer = [qa.answerZh, askDesk?'':entries.map(e=>e.titleEn).join(' · '), qa.answerEn].filter(Boolean).join('\n\n');
  const checkFocus={breakfast:'stay_breakfast',luggage:'stay_luggage',late:'stay_late_checkout',extraBed:'stay_children_extrabed',parking:'stay_parking_adapters'}[unresolved.at(-1)];
  const focus=checkFocus || ids.at(-1) || (follows ? prior.focus : undefined);
  return {qa, text:applied, next:{topics:ids,focus,room,items,checks:unresolved}, room, askDesk};
}
