import { inspectPrivacyText } from './privacy.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_KB_PATH = path.resolve(__dirname, '../data/kb.json');

let cachedKb = null;

export function loadKnowledgeBase(kbPath = DEFAULT_KB_PATH) {
  if (!cachedKb || kbPath !== DEFAULT_KB_PATH) {
    const raw = fs.readFileSync(kbPath, 'utf8');
    if (kbPath !== DEFAULT_KB_PATH) return JSON.parse(raw);
    cachedKb = JSON.parse(raw);
  }
  return cachedKb;
}

/**
 * 自动识别中英文，同时支持顶部手动语言锁定 ('zh' | 'en' | 'auto')
 */
export function detectLanguage(text, preferredLang = 'auto') {
  if (preferredLang === 'zh' || preferredLang === 'en') {
    return preferredLang;
  }
  const str = String(text ?? '').trim();
  if (!str) return 'zh';
  const cjkMatches = str.match(/[\u4e00-\u9fff]/g) || [];
  const latinWords = str.match(/[A-Za-z]{2,}/g) || [];
  const latinChars = str.match(/[A-Za-z]/g) || [];

  if (latinWords.length >= 4 && latinChars.length > cjkMatches.length * 2) return 'en';
  if (cjkMatches.length >= 2) return 'zh';
  if (cjkMatches.length === 1 && latinWords.length <= 2) return 'zh';
  if (latinChars.length >= 2 && cjkMatches.length === 0) return 'en';
  if (cjkMatches.length && latinChars.length > cjkMatches.length * 5) return 'en';
  return 'zh';
}

// 超出官方手册核准范围的生僻史实/未记载细节探测器（严守不编造红线）
const OBSCURE_HISTORY_ZH_RE =
  /(?:造价|耗资|花了多少(?:钱|银元|白银|大洋|两|卢布)|多少块(?:红)?砖|用砖量|总砖数|砖瓦厂|哪个窑口|地基多深|地下室(?:几层|有几层|密道|暗道|藏了)|密道|暗道|宝藏|风水|闹鬼|灵异|租金多少|月租多少|房租多少|住客名单|租客名单|哪位(?:名流|军阀|领事|官员|买办|格格|皇帝|总统|夫人)住过|\d{3}室住过谁|设计师(?:是谁|叫什么|曾祖父|祖父|父亲|家谱|生卒|夫人)|建筑师是谁|雇了多少工匠|工匠人数|买主是谁|哪一年卖给|房契|产权转让|秘密谈判|间谍|乾隆|康熙|慈禧|拿破仑|列宁|沙皇亲自|张之洞在巴公|李鸿章在巴公|孙中山住过巴公)/i;

const OBSCURE_HISTORY_EN_RE =
  /\b(?:how\s+many\s+(?:red\s+)?bricks|construction\s+cost|how much (?:did|was) (?:it|the construction|bagong house|the building) (?:cost|paid)|cost\s+how\s+much|how\s+much\s+(?:silver|rubles|money\s+to\s+build)|exact\s+(?:square\s+meters|floor\s+area|number\s+of\s+bricks)|secret\s+tunnel|hidden\s+treasure|haunted|ghost|tenant\s+list|who\s+lived\s+in\s+(?:room|apartment|unit|suite)|monthly\s+rent\s+in\s+19\d\d|sold\s+for\s+how\s+much|who\s+was\s+the\s+architect|architect'?s\s+(?:name|father|grandfather|wife)|how\s+many\s+workers|secret\s+negotiation|spy|napoleon|emperor\s+qianlong|tsar\s+nicholas\s+visited)\b/i;

// Specific intents take precedence over incidental place names, greetings and generic nouns.
const intents = {
  service_first_aid:
    /急救|救命|救护车|晕倒|昏迷|昏倒|呼吸困难|不舒服|胸痛|受伤|药箱|\b(?:first aid|ambulance|emergency|medical|unconscious|can't breathe|breathing trouble|passed out|heart attack|hurt|fainted)\b/,
  service_id_policy:
    /证件|身份证|通行证|护照|台胞证|回乡证|实名|\b(?:passports?|id|identification|documents?|travel permit)\b/,
  stay_late_checkout:
    /(?:晚点|延后|推迟|延迟|延时|晚些|晚一?点|晚|延期|迟|下午|两点|2点).{0,6}(?:退|离店|走|checkout)|(?:退房|checkout).{0,8}(?:晚点|延|推迟|晚一|下午|late|later|after|2 ?pm)|早到|早点到|提前到店|延迟离开|晚退|晚些退|晚些走|提前.{0,5}(?:入住|住进|拿房|进房|进屋|checkin)|早(?:点|些|一点)?(?:入住|checkin)|\b(?:late checkout|early checkin|checkin (?:a (?:little|bit) )?early|checkout (?:a (?:little|bit) )?late|later checkout|early arrival|earlier checkin|arriv\w* early|extend my stay|stay (?:a bit longer|past noon)|late departure)\b/,
  stay_front_desk_24h:
    /前台.{0,5}(?:几点|几楼|怎么|在哪|电话|联系|有人)|凌晨|夜里到|半夜|晚到|内线|人工|转前台|找前台|联系前台|真人|\b(?:front desk|receptionist|late checkin|checkin late|midnight|human|live agent|real person|talk to staff|speak to someone)\b/,
  stay_checkin_checkout:
    /入住|退房|离店|退宿|退店|开房|拿房|拿房卡|取房|几点.{0,4}(?:进房|住进|走|退|交房)|最晚.{0,4}退|\b(?:checkin|checkout|checking out|arrival and departure|when (?:is|will) my room|room (?:be )?ready|get (?:my|the) (?:room|key)|vacate|leave (?:my|the) room)\b/,
  stay_luggage:
    /行李|寄存|存包|寄包|存放|放.{0,3}(?:箱子|背包)|箱子.{0,5}(?:放|存|寄)|\b(?:suitcases?|bags?|baggage|luggage|bag drop)\b/,
  stay_wifi:
    /无线|上网|连网|网络|网密|网的密码|连不上|连网|有网吗|怎么连网|房卡套|网怎么|网连|网速|联网|连不上网|房间密码|\b(?:wifi|wlan|wireless|internet|ssid|network|online access|get online|connect to the net)\b/,
  stay_breakfast:
    /早餐|早饭|早点(?!退|来|入住|走|到|进)|早茶|早膳|早上.{0,5}吃|餐厅|含早|素食|清真|麸质|过敏|\b(?:breakfast|brekkie|brekky|breaky|morning buffet|halal|vegetarian|gluten free|vegan)\b/,
  stay_children_extrabed:
    /加.{0,4}(?:张床|个床|床位|床垫)|加床|多.{0,4}床|婴儿床|宝宝床|儿童床|\b(?:roll ?away|extra (?:single )?beds?|add (?:a|another|one more|an extra) bed|additional bed|spare bed|cribs?|cots?)\b/,
  stay_accessibility:
    /无障碍|无台阶|轮椅|残疾|腿脚|拐杖|残障|爬楼|升降梯|手推车|推车|\b(?:step free|barrier free|wheel ?chairs?|mobility|disabled|accessible|lifts?|elevators?|stairs|steps|pushchair|pram|ramps?)\b/,
  stay_quiet_hours:
    /静音|安静|免打扰|勿扰|肃静|保持安静|小声|耳塞|不让吵|\b(?:quiet|silence|silent|noise policy|noise restrictions|keep (?:it|the noise) down|earplugs?)\b/,
  stay_laundry: /洗衣|洗.{0,3}衣服|烘衣|熨|\b(?:wash\w* (?:my )?clothes|laundromat|iron\w*|laundry)\b/,
  stay_nonsmoking: /烟味|吸烟|抽烟|\b(?:vaping|smok\w*|vapes?)\b/,
  stay_pet_policy:/带.{0,3}(?:狗|猫|犬)|宠物|小狗|小猫|犬只|\b(?:puppy|kitten|dog|dogs|pets?|cats?|service animal)\b/,
  stay_payment:/万事达|万事通卡|维萨卡|银联卡|境外卡|\b(?:master ?card|union ?pay|credit cards?|visa card|(?:which|what) (?:payment )?cards? (?:do|can) (?:you accept|i use))\b/,
  nearby_hankou_jiangtan:/汉口江滩|\b(?:hankou )?(?:river[ -]?beach|riverside park|riverfront park)\b/,
  stay_taxi_concierge: /叫.{0,4}车|\b(?:cab|book a ride)\b/,
  nearby_jiqing_shanhaiguan:
    /吃点|吃啥|去哪吃|哪.{0,4}吃|小吃|美食|好吃|本地菜|餐馆|馆子|下馆|宵夜|夜宵|附近.{0,8}(?:早餐|早点|早饭|热干面|吃|餐厅)|周边.{0,5}吃|\b(?:where (?:can|should) (?:i|we) (?:eat|grab|try|find food)|local (?:food|snacks|cuisine|specialties)|restaurants?|street food|food nearby|places? to eat|dinner|lunch|bite to eat|eat nearby|breakfast (?:nearby|outside))\b/,
  nearby_citywalk_route:
    /周边.{0,5}(?:玩|逛|游|景)|附近.{0,5}(?:玩|逛|看|游|景点|去处|推荐)|景点|值得去|散步|\b(?:city walk|walk around|attractions|what (?:can|should) (?:i|we) (?:visit|see|do)|places to visit)\b/,
  nearby_pinghe_packing:
    /数命|线下赛|主赛场|比赛地点|主会场|赛场|会场|\b(?:ping he|competition hall|finals venue|saig)\b/,
  nearby_ferry: /坐船|渡江|过江船|\b(?:boat to wuchang|river crossing|cross the river|ferries)\b/,
  transport_metro:
    /轻轨|轨道交通|地铁|大智路|黄浦路|\b(?:tube|mtr|metro|subway|underground|rail transit|dazhilu)\b/,
  transport_airport: /赶航班|坐飞机|天河|送机|接机|\b(?:fly out|flights?|airport|wuh)\b/,
  transport_wuhan_station: /武汉高铁站|\bwuhan (?:high speed )?(?:railway |train |rail )?station\b/,
  transport_hankou_station: /汉口高铁站|\bhankou (?:railway |train |rail )?station\b/,
  transport_wuchang_station: /武昌高铁站|\bwuchang (?:railway |train |rail )?station\b/,
  bagong_location:
    /(?:巴公房子|酒店|你们|这里|旅馆)(?:的|具体|到底|是)?(?:在哪|位置|地址|坐落)|\bwhere (?:exactly )?(?:is (?:the hotel|bagong)|are you)|\blocated\b/,
  bagong_hotel_transformation:
    /改成|(?:原来|从前|以前|之前|最初).{0,4}(?:干|做|用途|用来)|现在.{0,5}(?:什么酒店|用途)|\b(?:used to be|used for before|what (?:is it now|was (?:bagong house|it|this (?:building|house|place)) (?:originally |first |once )?(?:used for|used as|before))|what did (?:it|this (?:building|house|place)) used to be|original purpose|converted)\b/,
  bagong_architecture: /像.{0,4}船|楔形|三角|建筑特点|建筑样式|\b(?:wedge|shape|architectural|facade)\b/,
  bagong_overview:
    /^(?:巴公房子|bagong house)[?？!。 ]*$|哪年|哪一?年建|什么时候盖|啥时候盖|哪年盖|谁出资|何时.{0,4}(?:建|盖)|兴建|建于|建成|建造|落成|哪位建|什么年代|什么时候修建|何年建|年头|名字的由来|谁.{0,6}(?:建|盖)|谁的房子|多少年|多久了|历史|来头|由来|典故|故事|出处|资料来源|史料|参考文献|巴公是|1910|\b(?:history|backstory|historical|built|founded|how old|year was|russian tea merchants?|who (?:commissioned|paid for|financed|funded|sponsored)|construction (?:of (?:the )?(?:bagong house|building) )?(?:start|begin|end|finish)|when (?:did|was) (?:the )?(?:house|building|bagong house) (?:start|completed|finished)|sources?|citation|references?|where did .* information|panov|panoff|banov|story of)\b/,
};

function normalize(raw) {
  return String(raw).normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[‐‑‒–—−-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/wi *fi/g, 'wifi').replace(/check(?:ing|ed)? *(in|out)\b/g, 'check$1')
    .replace(/xian[' ]*an[' ]*fang/g, 'xiananfang').replace(/ba gong/g, 'bagong')
    .replace(/([\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])/g, '$1').trim();
}

const genericHistory = /巴公房子|巴公邸|巴诺夫|bagong|panoff|1910/i;
const unsupported =
  /免费(?:接机|送机)|接机费|接送机价格|浴缸|房型价格|都市传说|闹鬼|幽灵|\b(?:free airport transfer|free pickup|bathtub|ghosts?|haunted)\b|酒店电话|入住率|电话是多少|客服电话号码|有没有房|房间价格|每晚多少钱|哪年翻修|哪国设计|wifi.{0,6}几兆|网速多少|多少兆|带宽|mbps|wifi speed|how fast|房东|业主|谁住过|谁设计|谁画|门票多少钱.*巴公|几扇窗|多少扇|共有多少|多高|多大面积|占地|建造费用|哪年开业|开业时间|什么时候开业|修缮年份|有多少套|加床费|停车费|早餐费|游客能进|预约电话|外线电话|独立卫浴|无障碍客房|无障碍卫生间|盲文|走廊宽|门宽|游泳|泳池|健身|桑拿|温泉|房价|押金|取消预订|空房|房间数量|多少间|几间房|多少层|几层楼|占地|面积|建筑师|设计者|谁设计|产权|老板|投资额|成本|砖块数|多少.{0,4}砖|建了多久|历时|三阳路|充电桩|接驳车|班车|实时|天气预报|明天.{0,4}天气|\b(?:who owns|owner|phone number|how much per night|room price|designer|ownership|built by aliens|how tall|how high|windows|opened as|open to the public|room size|accessible rooms?|accessible bathrooms?|door width|pool|gym|spa|sauna|room rates?|deposits?|cancellation|vacancy|rooms available|shuttle|architect|designed|how many (?:rooms|floors|bricks|windows)|square (?:feet|metres|meters)|floor area|construction time|weather forecast|live traffic|opening date)\b/;
const unpriced =
  /早餐(?:是|要|需要|是否|有|能|可以|要不要)?(?:收费|免费|价位|包含在|包括在)|(?:房费|房价).{0,6}含早|免费(?:停车|早餐)|(?:free|complimentary) (?:parking|breakfast)|(?:早餐|含早|加床|停车|儿童|房费).{0,12}(?:多少钱|几元|几块|价格|怎么收费|收费标准|价钱|免费吗|包不包)|(?:含早吗|含早餐|包括早餐|包早|含不含早)|\b(?:cost|price|how much|included|free of charge|free breakfast|free parking)\b[^,?!.]{0,30}\b(?:breakfast|parking|extra bed|room)\b|\b(?:breakfast|parking|extra bed)\b(?: is| are| it| a| for| of| an| extra| additional| the| at| per| room| what| does| to| have| pay){0,6} (?:included|free|price|cost|fee|charge)\b/;

const patterns = new WeakMap();
const phrase = text => normalize(text).replace(/[?!。！？.]+$/, '').trim();
function scoreEntry(text, entry) {
  if (!patterns.has(entry)) {
    const terms = [entry.keywordsZh, entry.keywordsEn, entry.aliasesZh, entry.aliasesEn].flat().filter(
      Boolean,
    );
    if (entry.sourceType === 'desk') terms.push(...[entry.titleZh, entry.titleEn].map(phrase).filter(Boolean));
    patterns.set(
      entry,
      [...new Set(terms.map(normalize))].map((term) => {
        const escaped = term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
        return new RegExp(/^[a-z0-9]/.test(term) ? '\\b' + escaped + '\\b' : escaped);
      }),
    );
  }
  const hits = patterns.get(entry).filter((re) => re.test(text));
  const intent = intents[entry.id]?.test(text);
  if (!intent && !hits.length) return 0;
  return (intent ? 20 : 0) + Math.min(15, hits.length * 3) +
    Math.max(0, ...hits.map((r) => Math.min(8, r.source.length)));
}

function buildOutOfKbResponse(lang, reason = 'out_of_kb') {
  const answerZh = '这个细节暂无确切资料。您可以点击「转前台人工」，请工作人员核实。';
  const answerEn =
    'I have no verified documentation for that detail. Select “Contact front desk” to ask a member of staff to check.';
  const source = {
    type: 'honest_boundary',
    zh: '知识库未收录 · 请前台核实',
    en: 'Not in the guest guide · Please check with reception',
  };
  return {
    matched: false,
    fallbackReason: reason,
    lang,
    entryId: null,
    matchedIds: [],
    category: 'unknown',
    confidence: 0,
    answer: lang === 'en' ? answerEn : answerZh,
    answerZh,
    answerEn,
    sourceType: source.type,
    source: source[lang],
    sources: [source],
    handoffRecommended: true,
    handoffCategory: 'out_of_kb',
    handoffPrompt: lang === 'en' ? 'Ask the front desk to check' : '请前台核实',
  };
}

export function answerQuestion(query, options = {}) {
  const kb = options.kb ?? loadKnowledgeBase(options.kbPath);
  const rawQuery = String(query ?? '').trim();
  const lang = detectLanguage(rawQuery, options.lang);
  const privacy = inspectPrivacyText(rawQuery);
  if (privacy.blocked) {
    return {
      ...buildOutOfKbResponse(lang, 'privacy'),
      blocked: true,
      alert: privacy.alert,
      handoffRecommended: false,
      answerZh: privacy.alert.zh,
      answerEn: privacy.alert.en,
      answer: privacy.alert[lang],
      sourceType: 'privacy',
    };
  }
  const text = normalize(rawQuery);
  if (!text) return buildOutOfKbResponse(lang, 'empty_query');
  const scores = new Map();
  for (const entry of kb.entries) {
    const score = scoreEntry(text, entry);
    if (score) scores.set(entry.id, { entry, score });
  }
  const has = (...ids) => ids.some((id) => scores.has(id));
  const drop = (...ids) => ids.forEach((id) => scores.delete(id));
  const prefer = (id) => {
    if (scores.has(id)) scores.get(id).score += 45;
  };
  const emergency = has('service_first_aid');
  // A desk FAQ can supply a previously missing detail. Only an exact question
  // can override the unverified-detail guard, never emergency or ID guidance.
  const custom = [...scores.values()].filter(({ entry }) => entry.sourceType === 'desk');
  const exact = custom.find(({ entry }) =>
    [entry.titleZh, entry.titleEn].some(title => phrase(title) === phrase(text)));
  if (!emergency) {
    const unknownYear = genericHistory.test(text) && /(?:18|19|20)\d\d/.test(text.replaceAll('1910', '').replaceAll('1901',''));
    if (
      unknownYear || OBSCURE_HISTORY_ZH_RE.test(text) || OBSCURE_HISTORY_EN_RE.test(text) ||
      (!exact && (unsupported.test(text) || unpriced.test(text)))
    ) return buildOutOfKbResponse(lang, 'unverified_detail');
    if (
      scores.size > 1 ||
      !/^(?:你好|您好|嗨|hello|hi|早上好|晚上好|good (?:morning|evening)|.*能做什么|有什么功能|帮助|介绍一下你自己|what can you do|how can you help|help me)[！!?.。？ ]*$/i
        .test(text)
    ) drop('service_greeting_help');
    if (
      has(
        'service_id_policy',
        'stay_late_checkout',
        'stay_luggage',
        'stay_pet_policy',
        'stay_front_desk_24h',
      ) &&
      !/几点|时间|what time|when (?:is|can)|checkin and checkout|入住和退房/.test(text)
    ) drop('stay_checkin_checkout');
    if (has('stay_luggage') && /(?:after|before)\s*check(?:in|out)|(?:入住前|退房后)寄存/i.test(text) &&
      !/(?:what time|when) (?:can (?:i|we) |is )?check(?:in|out)|入住时间|退房时间|几点(?:入住|退房)/i.test(text)) drop('stay_checkin_checkout');
    if (has('service_id_policy')) prefer('service_id_policy');
    if (has('stay_late_checkout')) prefer('stay_late_checkout');
    if (has('stay_luggage') && !/提前入住|延迟退|early checkin|late checkout/.test(text)) {
      drop('stay_late_checkout');
    }
    if (has('stay_children_extrabed') && /婴儿床|crib|cot\b/.test(text)) drop('service_housekeeping_request');
    if (has('stay_wifi')) prefer('stay_wifi');
    if (
      has(
        'stay_breakfast',
        'stay_laundry',
        'stay_front_desk_24h',
        'transport_metro',
        'stay_parking_adapters',
      ) &&
      !/酒店地址|巴公房子地址|hotel address/.test(text)
    ) drop('bagong_location');
    if (
      has('stay_front_desk_24h') &&
      has('stay_breakfast', 'stay_currency_invoice_parcel', 'stay_luggage', 'stay_taxi_concierge') &&
      !/几时|几点下班|hours|24.hour/.test(text)
    ) drop('stay_front_desk_24h');
    if (
      has('nearby_jiqing_shanhaiguan') &&
      /周边|附近|街|outside|nearby|local food|street food|restaurants?/.test(text) &&
      !/酒店早餐|酒店的早餐|早餐几点|breakfast (?:time|served|at the hotel)/.test(text)
    ) {
      drop('stay_breakfast');
      prefer('nearby_jiqing_shanhaiguan');
    } else if (has('stay_breakfast')) drop('nearby_jiqing_shanhaiguan');
    if (has('stay_quiet_hours') && !/投诉|太吵|disturb|noisy/.test(text)) drop('service_complaint_emergency');
    if (
      has(
        'transport_airport',
        'transport_hankou_station',
        'transport_wuhan_station',
        'transport_wuchang_station',
      )
    ) {
      drop('transport_metro', 'transport_all_hubs_overview');
      if (!/预约|帮我叫|book|hail/.test(text)) drop('stay_taxi_concierge');
    }
    if (has('transport_metro') && !/步行街|博物馆|customs/.test(text)) drop('nearby_jianghanguan');
    if (has('nearby_pinghe_packing') && !/巴公房子.{0,5}地址/.test(text)) drop('bagong_location');
    if (
      has('bagong_hotel_transformation') && scores.size > 1 &&
      !/改造|建成后|前身|改成|修缮|曾是|公寓|从前|最初|converted|apartment|formerly|used for|before it/.test(text)
    ) drop('bagong_hotel_transformation');
    if (
      has('bagong_architecture', 'bagong_hotel_transformation', 'bagong_tea_road', 'bagong_photo_tips') &&
      !/1910|谁建|历史|who built|history|何时/.test(text)
    ) drop('bagong_overview');
    if (has('bagong_overview') && !/展|博物馆|万里茶道|exhibit|tea road|museum/.test(text)) {
      drop('bagong_tea_road');
    }
    if (has('bagong_photo_tips')) prefer('bagong_photo_tips');
    if (
      has('nearby_jianghanguan', 'nearby_yellow_crane_donghu_museum', 'nearby_lihuangpi') &&
      !/茶道|酒店内|展厅/.test(text)
    ) drop('bagong_tea_road');
    if (has('service_urgent_maintenance', 'service_complaint_emergency', 'service_housekeeping_request')) {
      drop('stay_front_desk_24h');
    }
    if (has('stay_wifi') && /连不上|断网|not working|won.t connect/.test(text)) {
      drop('service_urgent_maintenance');
    }
    if (has('stay_late_checkout', 'stay_checkin_checkout') && /早点(?:入住|退|走|进|来|到)/.test(text)) {
      drop('stay_breakfast');
    }
    if (has('stay_front_desk_24h') && /前台.{0,8}(?:开票|发票|代收|寄存|轮椅)/.test(text)) {
      drop('stay_front_desk_24h');
    }
    if (scores.size > 1) drop('nearby_citywalk_route');
    if (
      [...scores.keys()].some((id) => id.startsWith('nearby_')) &&
      !/巴公|1910|bagong|panoff/.test(text)
    ) drop('bagong_overview');
  }
  const deskMatch = !emergency && !has('service_id_policy', 'service_urgent_maintenance', 'service_complaint_emergency') &&
    (exact || custom.sort((a, b) => b.score - a.score)[0]);
  const chosen = deskMatch ? [deskMatch] : emergency
    ? [scores.get('service_first_aid')]
    : [...scores.values()].sort((a, b) => b.score - a.score).slice(0, 4);
  if (!chosen.length) return buildOutOfKbResponse(lang);
  const directHandoffHit = has('stay_front_desk_24h', 'service_complaint_emergency') ||
    /连不上|断网|won.t connect|can.t connect|not working|人工|转前台|联系前台|speak to|talk to/.test(text);
  return answerFromEntries(chosen.map(c => c.entry), lang, directHandoffHit, chosen[0].score);
}

// Recompose only from current guide entries, including when a follow-up supplied no title.
export function answerFromEntries(entries, lang, directHandoffHit = false, score = 0) {
  if (!entries.length) return buildOutOfKbResponse(lang);
  const chosen = entries.map(entry => ({ entry, score }));
  const primary = chosen[0];
  const answerZh = chosen.map((c) => c.entry.answerZh).join('\n\n---\n\n');
  const answerEn = chosen.map((c) => c.entry.answerEn).join('\n\n---\n\n');

  const sources = [];
  const seenSources = new Set();
  for (const c of chosen) {
    const key = `${c.entry.sourceType}:${c.entry.sourceZh}`;
    if (!seenSources.has(key)) {
      seenSources.add(key);
      sources.push({
        type: c.entry.sourceType,
        zh: c.entry.sourceZh,
        en: c.entry.sourceEn,
      });
    }
  }

  const handoffRecommended = directHandoffHit || chosen.some((c) => Boolean(c.entry.handoffRecommended));
  const handoffEntry = chosen.find((c) => c.entry.handoffRecommended)?.entry || primary.entry;

  return {
    matched: true,
    fallbackReason: null,
    lang,
    entryId: primary.entry.id,
    matchedIds: chosen.map((c) => c.entry.id),
    category: primary.entry.category,
    title: lang === 'en' ? primary.entry.titleEn : primary.entry.titleZh,
    confidence: Number(Math.min(0.99, 0.72 + primary.score / 40).toFixed(2)),
    answer: lang === 'en' ? answerEn : answerZh,
    answerZh,
    answerEn,
    sourceType: primary.entry.sourceType,
    source: sources.map((s) => (lang === 'en' ? s.en : s.zh)).join(' ｜ '),
    sources,
    handoffRecommended,
    handoffCategory: handoffEntry.handoffCategory || (handoffRecommended ? 'general' : null),
    handoffPrompt: lang === 'en'
      ? handoffEntry.handoffReasonEn || 'Connect with 1F Front Desk for personalized assistance'
      : handoffEntry.handoffReasonZh || '一键转接一楼前台人工服务',
  };
}

const CORE_FALLBACK_IDS = [
  'stay_checkin_checkout',
  'stay_breakfast',
  'stay_wifi',
  'stay_luggage',
  'stay_front_desk_24h',
  'bagong_overview',
  'nearby_citywalk_route',
  'nearby_jiqing_shanhaiguan',
];

/**
 * 为自由口语提问检索 Top-K 最相关知识库条目；若精确命中不足则补齐核心酒店政策摘要，
 * 供大模型基于真实酒店知识库自由推理作答，消除死 FAQ 感。
 */
export function retrieveRelevantEntries(query, { kbPath, kb = loadKnowledgeBase(kbPath), limit = 6 } = {}) {
  const text = normalize(String(query ?? '').trim());
  const words = text.split(/[^a-z0-9\u4e00-\u9fff]+/u).filter((w) => w.length >= 2);
  const cjkBigrams = [];
  const cjkOnly = text.replace(/[^\u4e00-\u9fff]/g, '');
  for (let i = 0; i < cjkOnly.length - 1; i++) {
    cjkBigrams.push(cjkOnly.slice(i, i + 2));
  }

  const scored = kb.entries.map((entry) => {
    let score = scoreEntry(text, entry);
    const haystack = normalize(
      [entry.titleZh, entry.titleEn, entry.answerZh, entry.answerEn].filter(Boolean).join(' ')
    );
    for (const w of words) {
      if (haystack.includes(w)) score += /^[a-z]/.test(w) ? 3 : 4;
    }
    let bigramHits = 0;
    for (const bg of cjkBigrams) {
      if (haystack.includes(bg)) bigramHits++;
    }
    score += Math.min(12, bigramHits * 2);
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  const seen = new Set();
  for (const row of scored) {
    if (row.score <= 0) break;
    if (row.entry.id === 'service_greeting_help' && picked.length > 0) continue;
    picked.push(row.entry);
    seen.add(row.entry.id);
    if (picked.length >= limit) break;
  }

  if (picked.length < limit) {
    const byId = new Map(kb.entries.map((e) => [e.id, e]));
    for (const coreId of CORE_FALLBACK_IDS) {
      if (picked.length >= limit) break;
      const e = byId.get(coreId);
      if (e && !seen.has(e.id)) {
        seen.add(e.id);
        picked.push(e);
      }
    }
  }
  return picked.slice(0, limit);
}

export function getKnowledgeBaseStats(kb = loadKnowledgeBase()) {
  if (typeof kb === 'string') kb = loadKnowledgeBase(kb);
  const byCategory = {};
  let officialCount = 0;
  let samplePolicyCount = 0;
  let transportGuideCount = 0;
  const distinctOfficialSources = new Set();

  for (const entry of kb.entries) {
    byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
    if (entry.sourceType === 'official') {
      officialCount += 1;
      distinctOfficialSources.add(entry.sourceZh);
    } else if (entry.sourceType === 'sample_policy') {
      samplePolicyCount += 1;
    } else if (entry.sourceType !== 'desk') {
      transportGuideCount += 1;
    }
  }

  return {
    meta: kb.meta,
    totalEntries: kb.entries.length,
    categories: byCategory,
    officialSourcesCount: officialCount,
    samplePoliciesCount: samplePolicyCount,
    transportGuidesCount: transportGuideCount,
    officialSourceCitations: [...distinctOfficialSources],
  };
}

// Keep policy questions, service requests and active hazards distinct, even in a mixed query.
const symptoms = /救命|救护车|不舒服|摔倒|跌倒|摔伤|流血|心脏不适|喘不过气|叫医生|晕(?:倒|厥)|昏(?:迷|倒)|呼吸困难|喘不上气|胸(?:口)?痛|心脏病|大出血|受伤|急救(?!箱)|医疗急|ambulance|unconscious|(?:can'?t|cannot|not|difficulty|trouble) breath|chest pain|heart attack|bleeding|faint(?:ed|ing)?|passed out|medical emergency|injured|choking|collapsed|seizure|(?:need|call|get).{0,12}doctor|medical help|can.?t wake|feel(?:ing)? (?:ill|sick)/i;
const safety = /着火|失火|起火|火灾|火警|冒烟|浓烟|有烟|砸门|强行开门|有人撬门|焦[糊味]|煤气|燃气泄漏|漏电|触电|被困|困在|闯入|袭击|威胁|不安全|有人跟踪|盗窃|打架|\b(?:fire(?! (?:exit|drill|escape|policy|extinguisher))|smoke(?! free)|gas leak|smell gas|trapped|stuck in|break.in|intruder|assault|unsafe|attack|threat|police|robbery)\b/i;
const failure = /断电|停电|没电了|停水|断水|漏水|爆管|水管爆|淹水|被淹|跳闸|门锁坏|锁在门外|power (?:out|failure|cut)|blackout|no (?:power|electricity|water)|flood|leaking|water leak|a leak|overflowing|burst pipe|locked out/i;
const equipment = /空调|电梯|门锁|暖气|热水|马桶|淋浴|水管|air[ -]?con|\ba\/?c\b|elevator|\blift\b|door lock|heater|hot water|toilet|shower|pipe/i;
const fault = /坏了?|故障|失灵|不能用|不工作|不制冷|不凉|不出水|卡住|stuck|not running|won.t start|没有热水|没热水|报修|漏|broken|doesn'?t work|isn'?t working|not (?:working|cooling)|repair needed|won'?t (?:work|open)|no hot water|out of order|malfunction/i;
const urgent = /紧急|马上|立刻|赶紧|急需|求救|\b(?:asap|urgent(?:ly)?|emergency|immediately|right now|sos)\b/i;
const direct = /转.{0,3}(?:人工|前台)|人工服务|找前台|真人|请派|来人|请人|帮我(?:叫|订|安排|处理|联系)|投诉|太吵|隔壁吵|换房|退费|\b(?:human|real person|live agent|speak to|talk to|contact reception|call the front desk|complain\w*|too noisy|noisy neighbou?r|refund|change rooms?)\b/i;
const service = /帮我(?:送|开|换)|请送|送.{0,4}(?:来|到)|加送|多给|打扫|清扫|换一下|安排|预约|代叫|帮忙叫|叫.{0,3}车|帮我延|\b(?:bring|deliver|send|arrange|reserve|book (?:me|a)|call (?:me )?a (?:taxi|cab)|clean my|fix|repair)\b/i;
const supplies = /毛巾|浴巾|牙刷|拖鞋|枕头|被子|床单|矿泉水|瓶水|房务|保洁|客房服务|towels?|pillows?|blankets?|toothbrush|slippers?|housekeeping|room cleaning|needs? cleaning|clean (?:my|the) room|bottled water|room service/i;
const teams = {
  medical: '前台与急救联络组 / Emergency liaison', safety: '安保值班组 / Security',
  maintenance: '工程维修组 / Engineering', housekeeping: '客房服务组 / Housekeeping',
  complaint: '前台值班经理 / Duty manager', general: '一楼前台 / Front desk',
};

export function routing(decision, category) {
  if (decision === 'AUTO_ANSWER') return {
    verdict_label: '自助答复 / Self-service', ticket_priority: null, assigned_team: null,
    sla: '即时 / Immediate', suggested_action: '查看指南与出处 / See the guide and sources',
  };
  const p1 = decision === 'DISPATCH_URGENT';
  return {
    verdict_label: p1 ? '紧急分派 / Urgent dispatch' : '前台跟进 / Front desk follow-up',
    ticket_priority: p1 ? 'P1' : 'P2',
    assigned_team: teams[category] || teams.general,
    sla: p1 ? '目标 1 分钟内响应 / Target response within 1 min' : '目标 10 分钟内响应 / Target response within 10 min',
    suggested_action: p1
      ? '请立即联系现场人员，遇险直接求救，切勿等待工单。 / Seek immediate help on site. In an emergency, do not wait for a ticket.'
      : '请前台确认需求与进度 / Ask reception to confirm the request and timing.',
  };
}

export function inferIntent(message, qa) {
  const text = message.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/不是紧急情况|不紧急|非紧急|not (?:an )?(?:urgent|emergency)|no (?:fire|smoke|emergency)\b/g, '');
  const medical = symptoms.test(text);
  const danger = safety.test(text);
  const broken = (equipment.test(text) && fault.test(text)) || qa.pendingRepair;
  const repair = broken || failure.test(text) || qa.handoffCategory === 'maintenance';
  const house = supplies.test(text) || qa.handoffCategory === 'housekeeping';
  const complaint = qa.handoffCategory === 'complaint' || /投诉|complain|noisy/i.test(text);
  const booking = /(?:想|需要|帮我|申请|安排|please|i.d like|i need).{0,12}(?:延迟退房|提前入住|late check[ -]?out|early check[ -]?in)|(?:延迟退房|late check[ -]?out)\s*please/i.test(text);
  const request = booking || direct.test(text) || service.test(text.replace(/怎么安排|如何安排|怎么预约/g, "")) || house || complaint || repair || qa.requiresDesk ||
    /连不上|断网|can'?t connect|not working|需要.{0,4}协助|need (?:help|assistance)/i.test(text);
  const immediate = urgent.test(text.replace(/emergency (?:exits?|stairs?|routes?|procedures?)/g, ''));
  const p1 = medical || danger || failure.test(text) || broken ||
    (immediate && (repair || !qa.matched || qa.handoffCategory === 'emergency' || /安全|security/.test(text)));
  const category = medical ? 'medical' : danger ? 'safety' : repair ? 'maintenance'
    : complaint ? 'complaint' : house ? 'housekeeping' : 'general';
  const decision = p1 ? 'DISPATCH_URGENT' : request || !qa.matched ? 'DISPATCH_FRONT_DESK' : 'AUTO_ANSWER';
  const evidence = [
    medical && '医疗求助 / Medical distress', danger && '安全威胁 / Safety hazard',
    repair && '设施故障 / Facility fault', immediate && '要求立即处理 / Time-sensitive',
    house && '客房需求 / Room service', complaint && '投诉 / Complaint',
    booking && '房态确认 / Availability check', qa.partial && '部分内容待核实 / Unverified detail',
    direct.test(text) && '要求人工 / Staff requested', service.test(text) && '现场服务 / On-site service',
    qa.matched ? '指南 / Guide · ' + qa.title : '指南无确切答案 / No verified answer',
  ].filter(Boolean);
  const uncertain = (!qa.matched && !request || qa.partial) && !p1;
  const confidence = p1 ? (medical || danger || broken ? 0.98 : 0.92)
    : uncertain ? 0.6 : request ? Math.min(0.97, 0.83 + evidence.length * 0.04) : qa.confidence;
  return {
    decision, category, confidence, evidence,
    reasoning: p1 ? '存在紧急风险，优先处理 / Immediate attention required'
      : request ? '需要工作人员处理 / Staff action needed'
      : uncertain ? '信息不足，请前台核实 / Reception needs to verify'
      : '指南可直接解答 / Covered by the guest guide',
    risk_flags: p1 ? ['urgent', category] : uncertain ? ['unverified'] : [],
    needs_human_review: uncertain, auto_executed: false, ...routing(decision, category),
  };
}
