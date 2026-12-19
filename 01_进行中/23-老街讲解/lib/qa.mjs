import { describedSite, eventIntent, eventFact, isDate, previousFields, followContext, sourceKey } from './archive-facts.mjs';
import { readFileSync } from 'node:fs';

const archive = JSON.parse(readFileSync(new URL('../data/buildings.json', import.meta.url)));
const buildings = archive.buildings;
export const loadArchive = () => archive;
export const getBuildings = () => buildings;
export const getBuildingById = id => buildings.find(b => b.id === id) ?? null;

export const REFUSAL_ZH = '暂无确切资料。所问细节未在核验资料中写明或证据不足。可核查《武汉旅游产品手册2026》文博、都市漫游、红色旅游篇 [SRC-01] [SRC-02] [SRC-03]、地方志、文物保护名录及馆方公告。';
export const REFUSAL_EN = 'No verified historical record found. Check the museum, city walk and heritage sections of the 2026 Wuhan Tourism Product Handbook [SRC-01] [SRC-02] [SRC-03], local gazetteers, heritage registers and museum notices.';
const suggestions = {
  zh: ['巴公房子是谁建的？','金城银行旧址的建筑师是谁？','坐地铁怎么去江汉关？'],
  en: ['Who built Bagong House?', 'When was Dazhimen Station built?', 'Which buildings are on Yanjiang Avenue?']
};

export function detectLang(text, preferred) {
  if (/[\u3400-\u9fff]/u.test(text)) return 'zh';
  return /[a-z]/i.test(text) || preferred === 'en' ? 'en' : 'zh';
}

function refusal(lang, guardReason = 'not_in_verified_archive') {
  return {
    lang, answer: lang === 'en' ? REFUSAL_EN : REFUSAL_ZH, unverified: true, guardReason,
    matchedBuildings: [], sources: [], checkScope: ['SRC-01', 'SRC-02', 'SRC-03'],
    followUps: suggestions[lang], meta: archive.meta
  };
}

// The full question must match, including every clause. An alias alone never
// licenses a claim about an event, date or person elsewhere in the sentence.
const clean = s => s.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
  .replace(/[（()）“”《》]/g, '').replace(/[-·\s]+/g, ' ').trim()
  .replace(/\s+(?=[\u3400-\u9fff])|(?<=[\u3400-\u9fff])\s+/gu, '');
function indexSites(sites) {
  const aliases = sites.flatMap(b => b.aliases.map(name => [clean(name), b]))
    .filter(([a])=>a).sort(([a],[b]) => b.length - a.length);
  const names = new Map(aliases);
  const pattern = new RegExp([...names.keys()].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
  return {names,pattern};
}

function questionShape(text) {
  return clean(text).replace(/[?？!！。,，、；;.:：]+$/u,'')
    .replace(/^(?:你好[, ]*|麻烦(?:你)?|你能|可以帮我|请问(?:一下)?[, ]*|请(?:你)?|我想(?:问问|知道|了解)|能不能|能否|please |(?:can|could) you (?:please )?(?:tell me )?)+/,'')
    .replace(/\s*([,、;。?!])\s*/g,'$1')
    .replace(/,?(?:可以告诉我吗|知道吗|能告诉我吗|能查到吗|查得到吗|可以吗|麻烦了|多谢|谢谢(?:你|您)?|please|thanks|thank you)$/,'')
    .replace(/^(?:说错了|我说错了|不好意思|更正一下|纠正一下|改一下),?(?:其实)?(?:我问的是|我指的是|是|想问的?是?)?(?=.)/,'换成')
    .replace(/^sorry,?(?:i mean|i meant) /,'i mean ');
}

const themes = [
  [/^(?:(?:江岸区?|武汉|汉口|老街|这里|已核实的|历史|代表性|全部|收录了|有|哪些|哪几栋|多少栋|介绍|列出|的|一共|老建筑|建筑|清单|列表|目录|概览|老街志){1,10}|(?:list |which |how many |what |show me )?(?:all |the |12 |verified |historic |old )*buildings(?: are (?:here|in jiang'?an(?: district)?|verified here)| in jiang'?an(?: district)?)?)$/, null, 'list'],
  [/^(?:江岸区?的?)?(?:里份|里分)(?:老?建筑|街区)?有哪些$|^有哪些(?:里份|里分)(?:建筑)?$|^which (?:buildings are lifen quarters|(?:other )?lifen quarters are in jiang'?an district)$/, [4,8,9,10], 'list'],
  [/^(?:推荐(?:一下|一条)?|规划一条)?(?:江岸区?|汉口)?(?:老街)?(?:步行|漫游|打卡)?(?:路线|怎么逛|一日游|怎么走|如何串联)$|^(?:recommend |suggest )?(?:a )?(?:walking route|itinerary|heritage walk)(?: for jiang'?an historic streets)?$/, [3,2,8,4,6,10,5,9,1,11,12,7], 'route'],
  [/^(?:周一|星期一)(?:去江岸老街)?哪些(?:场馆|博物馆|地方)(?:会)?闭馆$|^哪些(?:场馆|博物馆)?周一闭馆$|^which museums are closed on mondays?$/, [3,6,12], 'hours'],
  [/^哪些(?:场馆|博物馆|地方)(?:需要|要)(?:提前)?预约$|^which museums require (?:advance )?reservations?$/, [3,6], 'price'],
  [/^哪些(?:场馆|景点|地方|建筑)(?:是)?免费(?:开放)?的?$|^which (?:sites|buildings|museums) are free$/, null, 'free'],
  [/^哪(?:栋|座)(?:建筑)?是1905年(?:建的|始建的)钢筋混凝土老?厂房$|^哪(?:里|栋建筑)以前是棉花打包厂$|^which (?:building|factory) was (?:a |the )?cotton packing plant$/, [2], 'summary'],
  [/^哪(?:一)?(?:栋|座|个)(?:建筑|老建筑|地方)?(?:整点)?(?:会)?(?:奏响|播放)威斯敏斯特钟曲$/, [3], 'summary'],
  [/^哪(?:栋|座)(?:建筑|老建筑)?(?:曾经|原来|以前)?是(?:一家)?银行(?:旧址)?$/, [6,12], 'summary'],
  [/^哪(?:栋|座)(?:建筑|老建筑)?(?:是)?(?:由)?詹天佑亲自设计的$/, [5], 'summary'],
  [/^哪(?:里|个地方|栋建筑|些建筑)(?:适合|可以)拍照(?:打卡)?$|^where can i take photos$/, [1,4,7,9], 'photo'],
  [/^宋庆龄在(?:这里|汉口旧居|汉口|此)(?:工作生活|住|居住|生活)(?:了)?多久$|^how long did soong ching ling live(?: and work)? in (?:hankou|the hankou residence)$/, [12], 'summary'],
  [/^保元风云(?:演出)?(?:需要|要)买票吗$/, [10], 'price']
];
const streets = [
  ['沿江大道','yanjiang avenue',[3,12]],['洞庭街','dongting street',[1,5,9]],
  ['鄱阳街','poyang street',[8,11]],['胜利街','shengli street',[4,9]],
  ['中山大道','zhongshan avenue',[6,10]],['青岛路','qingdao road',[2]],
  ['京汉大道','jinghan avenue',[7]],['保华街','baohua street',[6]]
];
for (const [zh,en,ids] of streets) {
  themes.push([new RegExp('^'+zh+'(?:上|沿线|附近)?(?:还有|有|的)(?:哪些|哪栋|两栋)(?:已核实的)?(?:历史|老)?建筑(?:可以一起逛|分别建于哪一年)?$|^(?:what|which) (?:other )?(?:historic )?(?:buildings are|site is) on '+en+'$'),ids,'list']);
}

// Each pattern describes a supported request, not a list of forbidden names.
const intents = [
  ['year', /^建了多少年了?$|^有多少年(?:历史)?了?$|^(?:是|在|于|建于|始建于|建成于|建造于|建成时间是|落成于)?(?:哪一?年(?:代)?|哪个年代|什么年代|什么时间|什么时候|啥时候|何时|几几年|哪一年份)(?:开始)?(?:规划)?(?:修建|始建|建造|建成|兴建|修好|建好|建|造|盖好|盖|修|落成|竣工|建起来|建成开放)?(?:的)?$|^(?:建造|修建|建成|建设|始建|落成|建)?(?:历史)?(?:时间|年代|年份|年头)(?:是|是什么|是多少)?$|^(?:是)?(?:建于|始建于|落成于|建成于)(?:哪一?年|何时|什么时候)$/, /^(?:when|what year|in what year) (?:was|were) (?:it |this building |the building )?(?:built|completed|constructed|finished|first built|opened)$|^when did construction (?:begin|start)$|^(?:year built|construction date|year of construction|date of construction|when built|how old is(?: it)?)$/],
  ['architect', /^出自(?:哪位建筑师|谁)之手$|^谁是(?:这里的)?(?:建筑师|设计师)$|^(?:是|由|是由)?谁(?:亲自)?(?:设计了?|画图)(?:建造)?的?$|^(?:原)?(?:建筑|设计)?(?:设计师|设计者|建筑师|建筑设计师|设计人)(?:是|叫)?(?:谁|哪位|什么名字)?$|^哪位建筑师设计的$/, /^(?:who (?:designed|was (?:the |its )?(?:architect|designer)(?: of| for)?|is (?:the |its )?(?:architect|designer)(?: of| for)?)|(?:the )?(?:architect|designer)|designed by whom)(?: it| this building)?$/],
  ['builder', /^谁(?:出资|投资)的?$|^(?:是|由|是由)?谁(?:出资|投资)?(?:修建|兴建|建造|建|修|盖|造)(?:了|起来)?的?$|^(?:建造者|兴建者|建造人)(?:是谁)?$/, /^(?:who (?:built|constructed|funded|financed)|built by whom|builder)(?: it)?$/],
  ['both', /^(?:是)?哪一?年(?:由)?谁(?:兴建|建造|建|修建)的?$/],
  ['address', /^(?:具体|详细)?(?:地址|门牌号?|位置|地点)(?:是|在|位于|是在哪|是在哪里|在哪儿?|在哪里|是什么|是多少)?$|^(?:位于|坐落在|是?在)?(?:哪儿?|哪里|什么地方|什么位置|哪个位置|哪条(?:路|街)(?:上)?|几号)$/, /^(?:where (?:is|are)(?: it| this building)?(?: located| situated)?|(?:what is |what's )?(?:the |its )?(?:address|location)(?: of)?|where can i find(?: it)?)$/],
  ['metro', /^(?:坐|搭|乘)?地铁在哪站下(?:车)?(?:能到|可以到)$|^地铁坐几号线$|^坐哪条地铁线$|^(?:坐|乘|乘坐|搭)?地铁(?:怎么(?:去|走|到|坐)|在哪(?:一)?站下(?:车)?|坐到哪(?:一)?站|几号线|哪站下|交通|站)?$|^(?:怎么|如何)(?:坐|乘|乘坐|搭)地铁(?:去|到)?$|^坐几号线(?:地铁)?(?:去|到)?$/, /^(?:how (?:do|can) i get (?:there|to)(?: by (?:metro|subway))|which (?:metro|subway) (?:line|station)(?: should i (?:take|use)| is near| for)?|metro|subway)$/],
  ['travel', /^(?:怎么|如何|咋)(?:走|去|到|过去|前往|到达|去打卡)$|^(?:交通|交通指南|交通攻略|出行方式|打卡地址)$/, /^(?:how (?:do|can) i get (?:to|there)|how to get (?:to|there)|directions(?: to)?|transportation)$/],
  ['hours', /^(?:的)?(?:开放|开馆|开门|闭馆|营业|参观|关门)(?:时间|时段)(?:是|是什么|是多少|怎么查)?$|^(?:周一|周五|星期一|星期五|几点钟?|什么时候|哪天|周几|何时)(?:开始|停止)?(?:开|开放|开门|关门|入场|入馆|开馆|闭馆|营业|休息|歇业)(?:吗)?$|^开放到几点$/, /^(?:(?:what are |what's |when are )?(?:the |its )?(?:opening |visiting |business )?hours(?: of| for)?|when (?:is|does) (?:it )?(?:open|close|closed)|what time does (?:it )?(?:open|close)|which day of the week is (?:it )?closed|is (?:it )?(?:open|closed) on mondays?)$/],
  ['booking', /^(?:参观)?(?:是否|要不要|需不需要|需要|要|用|需)?(?:提前)?预约(?:参观|要求)?(?:吗|么|不)?$/, /^(?:is (?:a )?(?:reservation|booking) required(?: for)?|do i need (?:a reservation|to book)(?: for)?|does (?:it )?require (?:a )?reservation|reservation)$/],
  ['price', /^(?:门票|票价|门票价格|收费标准|门票费)(?:是|要|费用)?(?:多少钱|多少|是多少|免费|收费|怎么查)?(?:吗)?$|^(?:要不要|要|需要|用|是否|是)?(?:收?费|免费|买票|门票|钱|免费开放|收门票)(?:的)?(?:吗|么|不)?$|^怎么收费$/, /^(?:is (?:admission to |entry to |it )?free|how much (?:is|are) (?:the )?(?:tickets?|admission)(?: to| for)?|(?:what is the )?(?:ticket price|entry fee|admission fee|admission)(?: for| to)?)$/],
  ['duration', /^(?:建议|需要|大概|一般)?(?:参观|游览|逛)(?:需要|要)?(?:多久|多长时间)$|^游览时长$/, /^(?:how long should i (?:plan for|spend at)|visit duration)$/],
  ['near', /^(?:附近|周边)(?:还有|有)什么(?:好玩的|值得打卡的|可以逛的)$|^(?:附近|周边)(?:有|还能|还可以|步行可以|可以|怎么)?(?:步行)?(?:串联|逛|一起逛)?(?:的)?(?:哪些|哪几栋|什么|哪里|最近的是哪几栋)?(?:历史|老)?(?:建筑|景点|地方)?$/, /^(?:(?:what|which) (?:other )?(?:historic )?(?:sites|buildings) are (?:within walking distance of|near|nearby)|what(?: is|'s) (?:next to|near|nearby)|nearby)$/],
  ['photo', /^(?:有什么|有哪些|哪里|怎么|如何|适合|可以|有啥)?(?:拍照|打卡|拍照打卡|打卡拍照)(?:点|看点|好看|攻略|吗|特色|的地方)?$/, /^(?:what (?:can|should) i photograph(?: here| there| at)?|photo spots|where (?:can|should) i take photos(?: at)?)$/],
  ['summary', /^(?:(?:给我|帮我|能|简单|详细|想|来|能给我|能帮我)?(?:介绍|讲解|说说|讲讲|聊聊|讲一下|讲个|讲一讲|说一下|了解|介绍介绍|介绍下|介绍一下)(?:一下|下|关于)?)?(?:概况|简介|介绍|故事|来历|历史(?:故事|背景|沿革)?|背景|沿革|前世今生|变迁|发展历程|主要看点|看点|有什么故事|是什么地方|是什么|是干嘛的|是做什么的|是个什么地方|有什么(?:历史|看点|故事|特别之处|特色|特点|好玩的)|有啥(?:故事|看点|特色|特别的))?(?:吗)?$/, /^(?:tell me (?:something )?about|introduce|describe|give me (?:a |an )?(?:brief )?(?:overview|history) of|(?:what(?: is|'s) )?(?:the |its )?(?:history|story|background|origin)(?: of| behind)?|what is it|what is|what can i see(?: there| at)?|what is special about)$/],
  ['style', /^(?:建筑)?有什么特点$|^(?:是什么|什么)(?:建筑)?风格的$|^(?:(?:在)?建筑结构上有)?(?:是什么|有什么|有啥|什么|属于什么|采用什么|有何|是啥|是怎样的|有哪些|有)?(?:建筑|外观|设计|建筑风格|建筑结构)?(?:特色|特点|风格|结构|造型|亮点|风格特点|特别之处|建筑特色)(?:是什么|是啥|有什么特点|有什么特色|怎么样|如何)?$|^长什么样(?:子)?$/, /^(?:(?:what(?: is|'s) |what )?(?:the |its )?(?:architectural |architecture |building )?(?:style|features|structure|architecture)(?: of| is| does it have)?|what makes structure notable|what does (?:it )?look like)$/],
  ['use', /^(?:以前|原先|原来|过去|现在|如今|从前|最早)(?:是)?(?:用来)?(?:干嘛|做什么|干什么|做啥|干啥)(?:用)?的?$|^(?:原来|以前|过去)(?:是|的)?(?:用途|功能)(?:是什么)?$|^(?:现在|后来)(?:变|改)(?:成|为)什么(?:了)?$|^有什么历史故事$|^(?:原来|原先|原本|最初|以前|过去|之前|当初|曾经|原址|前身|现在|如今|目前|后来|今天|现在里面|里面)(?:的)?(?:是|有|变成|改成|改做|用来|用作|主要是|做|作|都有哪些|有哪些|干|做什么|是做|是干|是用来|是用来做|有啥|有什么|有什么特色|是用来干)?(?:了)?(?:什么|什么用|什么用途|什么建筑|什么地方|什么银行|什么机构|干什么|干啥|干嘛|做什么|做啥|用来干什么|用来做什么|什么的|啥|啥用|嘛|用途|功能|特色小店|业态|小店|展览|看点|什么业态)?(?:的)?$|^(?:功能演变|功能变迁|用途变化|用途演变|历史用途|原用途|原来的用途|现在的用途|现状|前身|用途|原名|原建筑|原来的建筑)(?:是什么|叫什么|是啥|有哪些|如何|是怎样的)?$|^(?:从前|以前|过去)和现在(?:分别)?(?:是做什么的|有什么不同|有什么变化|的用途)$/, /^(?:(?:what (?:is|was) the (?:original|current) (?:purpose|use|function) of|what was (?:it )?converted into|what is (?:it )?used for today)|what (?:is|was) (?:it |the building )?(?:originally |formerly |now |currently )?(?:used for|used as|inside|there|in|the original name of the building)?(?: today| now| originally)?|what did (?:it )?use to be|what can visitors find in today|how has (?:its |the )?use changed|(?:original|current) (?:use|function))$/]
];

const details = [
  [3, /^(?:大钟|钟楼|钟声|大楼)?(?:整点|每到整点)?(?:钟声|钟楼|大钟)?(?:敲响|奏响|播放|响起|敲|是|响的|奏的|播放的)?(?:什么|哪首|哪一首)(?:钟曲|曲子|乐曲|音乐|钟声|曲目|歌)$|^what (?:chimes|tune|music) does (?:the )?(?:clock tower |clock |it )?play(?: on the hour)?$/, 'summary'],
  [3, /^(?:博物馆)?(?:哪一年|哪年|什么时候|何时)(?:改成博物馆|变成博物馆|入驻|开馆|对外开放)$|^when did (?:the museum )?open$/, 'year'],
  [4, /^(?:有)?多少栋$|^有几栋$/, 'summary'],
  [6, /^(?:美术馆)?(?:哪年|哪一年|什么时候|何时)(?:迁入|搬进来|变成美术馆|改成美术馆)的?$/, 'summary'],
  [7, /^(?:现在|这里|如今)?(?:还能|能不能|还可以|可以|能|还在|还)(?:坐火车|乘车|乘火车|坐车|运营|通车|用|办理客运)(?:吗|么)?$|^(?:什么时候|何时|哪年)(?:停用|停运|停止客运|投入使用|通车)(?:的)?$|^is (?:it )?still (?:in use|operating(?: trains)?)$|^can i (?:still )?(?:take|catch) a train (?:here|there|at)$/, 'summary'],
  [8, /^(?:有)?多长$|^长度是多少$|^how long is(?: it)?$/, 'summary'],
  [9, /^(?:现在)?有什么特色小店$/, 'summary'],
  [10, /^(?:晚上|晚间)?(?:看|观看)?(?:演出|保元风云)(?:需要|要|用)?(?:买票|购票|收费|门票)吗?$/, 'price'],
  [10, /^(?:名字有什么特别之处|为什么叫|名字的由来|名字怎么来的|名字有什么含义|名字由来|怎么得名的)$/, 'summary'],
  [11, /^(?:在哪里|在哪儿|在哪|在什么地方)(?:召开的?|举行的?)$|^where was (?:the conference )?held$/, 'address'],
  [11, /^(?:会议|八七会议)?(?:是)?(?:在)?(?:哪一?年|哪天|什么时候|何时|哪一天)(?:召开|举行|开的|开会)(?:的)?$|^(?:会议)?(?:召开时间|日期)$|^when (?:was|did) (?:the conference )?(?:held|take place)$/, 'summary'],
  [11, /^(?:馆内|馆里|里面)?(?:收藏|收藏了|展出|保存)?(?:有|有哪些|有什么)(?:重要)?文物$|^what artifacts are (?:in|exhibited in)(?: the memorial hall)?$/, 'summary'],
  [12, /^(?:她)?(?:在此|在这里|在那里|在这儿)?(?:工作生活|生活|住|居住)(?:了)?多久$/, 'summary']
];

// Shared slots for construction dates, addresses and openings. Normalize
// only entire supported clauses, and verify any street named in the question.
function phrasing(part,b) {
  const text=part.replace(/^(?:给我|告诉我|帮我查(?:一下)?|能告诉我|可不可以说说)(?=(?:具体|详细)?(?:地址|位置|门牌))/, '')
    .replace(/^(?:进|进入|去|到|进馆|入馆)(?=(?:参观)?(?:要|需|得|是否))/, '')
    .replace(/^((?:详细|具体)?(?:地址|位置|门牌号?))(?:好吗|可以吗|能吗|吗)$/,'$1')
    .replace(/^what(?:'s| is) (?:the )?(?:street|house|building) number(?: of| for)?$/,'street number');
  if(text==='street number')return '门牌号';
  const street=text.match(/^(?:在|位于)?([\u3400-\u9fff]{2,7}(?:街|大道|路))(?:上)?(?:的)?(?:门牌号是)?几号$/);
  if(street && b.address?.zh.includes(street[1]))return '门牌号';
  if(/^(?:开工|动工|修建|开始建造|开始建设|建成|兴建)(?:是)?(?:哪年|哪一年|何时|什么时候)$/.test(text))
    return /开工|动工|开始/.test(text)?'始建于哪年':text.startsWith('建成')?'哪年建成':'哪年建';
  if(/^(?:when|(?:in )?what year) did (?:construction|work|building)(?: work)?(?: on| of)? (?:begin|start|commence)$/.test(text))return 'when did construction start';
  if(/^(?:when|(?:in )?what year) (?:did (?:construction|work)(?: on| of)? (?:finish|end)|was (?:it |the building )?completed)$/.test(text))return 'when was it completed';
  if(/^(?:多早就有(?:了)?|有多久(?:了)?|有多少年(?:了)?|哪年开建的?|几时建的?)$/.test(text))return '哪年建的';
  if(/^(?:何时|(?:在)?哪一?年|什么时候|几时)(?:正式)?(?:动工|开工|开始修建)(?:的)?$/.test(text))return '始建于哪年';
  if(/^(?:何时|哪一?年|什么时候|几时)(?:正式)?(?:建好|完工|竣工|落成)(?:的)?$/.test(text))return '哪年竣工';
  if(/^(?:何时|哪一?年|什么时候|几时)(?:正式)?(?:通车|启用|投入使用|投用)(?:的)?$|^(?:when|(?:in )?what year) did (?:it )?(?:first )?(?:open|start operating)$/.test(text))
    return /投用|开放/.test(b.year?.zh||'')?'when was it opened':text;
  if(/^(?:which|what) bank (?:was|occupied)(?: in hankou)?(?: here)?(?: originally| before)?$/.test(text)&&/银行/.test(b.summary?.zh||''))return '以前是什么银行';
  if(b.order===10 && /^(?:(?:名字|名称)(?:是)?(?:怎么来的|有何来历|从何而来|有什么来历|是怎么取的)|how did (?:it )?get its name)$/.test(text))return '名字的由来';
  return text;
}

// Match a property and consume only language relevant to that property.
// An unknown qualifier, name or number must leave an unmatched remainder.
// Missing fields (including metro, duration and admission) are still rejected
// by the same archive checks used for all other questions.
const fieldRequests=[
  ['architect',/设计师|建筑师|设计|画图|architect|design(?:ed|er)/g,
    /负责|亲自|主持|出自|建筑|大楼|人|师|原|做|图纸|修建|主笔|commissioned|building|by|credited|responsible|for|original(?:ly)?/g],
  ['builder',/出资|投资|兴建者|建造者|捐建|fund(?:ed|ing)|financ(?:e|ed|ing)|paid for/g,
    /最初|最早|共同|开始|建设|建造|兴建|修建|建|盖|造|楼|人|原|主要|construction|building|project|original(?:ly)?|by/g],
  ['metro',/地铁|轻轨|subway|metro|underground/g,
    /哪一?站|哪条线|几号线|哪个站|车站|乘坐|搭乘|下车|有无|附近|周边|附近有没有|沿线|怎么走|出行|到达|最近|较近|停靠|前往|站|坐|下|乘|搭|线|达|station|stop|nearest|nearby|closest|near|close|take|line|get|use|off|access|reach|travel|way|best|by|for|there|around|serves?/g],
  ['duration',/多久|多长时间|时长|多少时间|多少分钟|how long|how much time|duration/g,
    /安排|预留|花费|大概要|大约|大概|预计|建议|通常|合适|时间|一般|左右|一趟|一圈|一次|逛完|参观|游览|看完|游玩|打卡|逛逛|逛|花|留|recommend(?:ed)?|visit(?:ing)?|plan|allow|spend|stay|take|time|budget|for|there|here/g],
  ['address',/地址|门牌号?|具体位置|路线起点|address|location/g,
    /门口|参观|详细|交通|导航|发给我|地图|具体|准确|的确切|exact|postal|street|full|give|find|show|here|there|for/g],
  ['booking',/预约|预订|reservation|booking|book in advance/g,
    /提前|事先|参观|入场|入馆|进入|进|个人|门票|线上|需要|必须|required|require|make|advance|visit|entry|for|before|ticket/g],
  ['price',/门票|收费|免费|票价|入场费|entry fee|admission|tickets?|free entry/g,
    /购买|费用|花费|多少钱|参观|开放|场馆|入馆|入场|单人|成人|有偿|收费|免费|买|钱|price|costs?|pay|free|entry|much|charge|visit|need|for|buy/g],
  ['use',/用途|用来做|用作|干什么|做什么|用途|use(?:d)?|purpose/g,
    /原先|最初|曾经|以前|从前|最早|之前|当时|现在|如今|目前|原来|功能|主要|什么|building|original(?:ly)?|previous(?:ly)?|before|former(?:ly)?|today|now|for|here/g],
  ['summary',/特色|亮点|看点|特点|历史|故事|special|interesting|known for|highlights?|history/g,
    /值得|看看|一看|关注|欣赏|独特|参观|之处|主要|地方|最|背景|建筑|讲讲|介绍|分享|来历|attractions|facts?|about|main|building|see|here|there|makes?|brief|famous|so/g]
];
const connectors=/能不能|有没有|要不要|需不需要|是不是|可不可以|如何|怎么|可以|告诉我|说明|一下|给我|我想|什么|哪个|哪里|哪位|谁|哪些|几时|是否|需要|多少|应该|叫什么|主要|这栋|这个|这里|怎么|哪|的|为|是|在|有|和|或|由|了|请|我|你|个|叫|说|吗|呢|要|去|到|能|来|得|需|可|呀|该|\b(?:how|what|which|when|who|where|could|would|should|can|will|i|we|you|a|an|the|its|it|this|that|was|were|is|are|do|does|did|have|has|there|any|to|from|of|on|at|in|need|please|me|tell)\b/g;
function fieldIntent(value,b){
  const s=value.trim();
  if(!s||/[0-9]/.test(s))return null;
  if(/^(?:在|位于|介于|夹在)?哪两条(?:街道?|路|街巷)(?:中间|之间)$|^which (?:two )?streets (?:is|are) (?:it )?between$/.test(s)&&b.address?.zh.includes('之间'))return 'address';
  const details=[
    [/迁入/,/^(?:when|(?:in )?what year) did (?:the )?(?:museum )?(?:move in|relocate|move here)$/,'summary'],
    [/年.*会议|会议.*年/,/^(?:在)?(?:什么时间|何日|哪一?天|几月几日)(?:举行|召开|开会)(?:的)?$/,'summary'],
    [/店|商业/,/^(?:现在|如今|里面)?(?:有|能逛|可以逛)?(?:什么|哪些)(?:特色|小|特色小)?(?:店铺?|商店|铺子)$|^what (?:kinds? of )?(?:shops|stores) (?:are there|can i find)(?: at| in| here)?$/,'use'],
    [/演出/,/^(?:do i need|must i buy) (?:a )?tickets? (?:to see|for) (?:the )?(?:evening )?(?:show|performance)(?: at)?$/,'price']
  ];
  for(const [fact,ask,key] of details)if(ask.test(s)&&fact.test(b.summary?.zh+' '+b.price?.zh))return key;
  for(const [key,topic,qualifiers] of fieldRequests){
    const rest=s.replace(topic,' ');
    if(rest===s)continue;
    if((key==='builder'||key==='architect')&&!/谁|哪位|什么人|什么名字|\bwho\b|which|name|师$|architect$/.test(s))continue;
    if(!rest.replace(qualifiers,' ').replace(connectors,' ').trim())return key;
  }
  return null;
}

function intent(clause, b) {
  const s = clause.trim().replace(/^(?:它|这里的|这个地方|这栋(?:楼|房子|建筑)?|这座(?:楼|房子|建筑)?|这个建筑|这儿|该建筑|此处|这地方)?(?:的)?/, '')
    .replace(/(?:呀|呢|啊|吧|啦|谢谢)$/,'').trim();
  if (!s) return null;
  for (const [order, re, key] of details) if (b.order === order && re.test(s)) return key;
  for (const [key, zh, en] of intents) {
    if (zh.test(s) || en?.test(s)) return key;
  }
  return fieldIntent(s,b);
}

function parse(q, buildingId, sites, context) {
  for (const [re, ids, key] of themes) {
    if (!re.test(q) || (buildingId && /^(介绍|历史|概览|这里)$/.test(q))) continue;
    const selected = ids ? ids.map(i => sites[i-1]) : sites;
    if (key === 'free') return [selected.filter(b => b.price.raw?.startsWith('免费') && (!q.includes('museums') || ['red','museum'].includes(b.category))), ['price']];
    return [selected,[key]];
  }
  if (q.includes('@')) return;
  // A residence may be referred to by the occupant rather than its full name.
  if(/^(?:宋庆龄(?:何时|什么时候|哪几年)在(?:汉口|这里|汉口旧居|此地)(?:工作和?生活|居住|生活)|when did soong ching ling (?:live|live and work|stay) in (?:her (?:former )?residence in )?hankou)$/.test(q))
    return [[sites.find(x=>x.id==='songqingling-hankou')],['summary']];
  const {names,pattern}=indexSites(sites);
  const found = [];
  let shape = q.replace(pattern, name => { found.push(names.get(name)); return '@'; });
  // An explicit correction replaces only an identified prior site or field.
  // Validate the entire prefix so that an unsupported claim cannot be dropped.
  const last=previousFields(context);
  if(found.length===2 && /^(?:不是|不是说|别讲|不问|不要|不要讲)@,?(?:而是|改成|换成|说的是|是|想问|我要问|问)@|^not (?:the )?@,? *(?:but |i mean |instead )?(?:the )?@/.test(shape)) {
    found.shift();
    shape=shape.slice(shape.lastIndexOf('@'));
    if(shape==='@' && last.length)shape='那@呢';
  }
  if (shape==='@为什么叫@' && found[0]===found[1]) return parse('为什么叫',found[0].id,sites);
  if (found.length > 1) {
    const shared=shape.match(/^@(?:(?:和|与|、|跟|及| and )@){1,3}(?:分别|各自|的)?(.+)$/);
    const key=shared && eventIntent(shared[1],found[0]);
    if (key) return [found,[key]];
    if (found.length === 2 && /^(?:(?:从)?@(?:和|离|到|跟|与)@(?:相距|距离|有|相隔)?(?:有)?多远|how far is @ from @)$/.test(shape)) {
      return [found,['distance']];
    }
    if (!/^@(?:(?:和|与|、|跟|及| and )@){1,3}(?:分别|的|各自)?(?:有什么不同|有什么区别|什么区别|区别|各有什么特点|比较|哪年建的|分别是哪年建的|在哪里|的历史|的建筑风格|的地址)$/.test(shape)) return;
    return [found, [shape.includes('地址') || shape.includes('哪里') ? 'address' : 'summary']];
  }
  if (!found.length) {
    const clue=describedSite(q,sites);
    if (clue) {
      if (clue.matches.length!==1) return;
      found.push(clue.matches[0]);
      shape='@'+clue.rest;
    }
  }
  const b = found[0] || sites.find(b=>b.id===buildingId);
  if (!b) return;
  if (/^(?:那|那么|换成|改成|换到|换作|再问|再看|改问|我说的是|我指的是|说的是|问的是|至于)?@(?:呢|哪|怎么样|也是吗|又如何|又是什么情况)?$|^(?:(?:and |how |what )?about |and |instead |i (?:mean|meant) |how about |what about )(?:the )?@(?: instead)?$/.test(shape) && shape!=='@')
    return [[b],last.length?last:['summary']];
  shape=shape.replace(/^(?:那(?:么)?|还有|请再问一下|再问一下|说到|改问|换成|改成|换到|我指的是|我说的是|说的是|问的是|想问|顺便问一下|接着说|再问|再说|再看|我想问的是|我想问|不过)(?:,)?(?=@|它|这|该|其|地铁|门票|地址|开放|谁|何时|哪|几点|建|竣|落|完|开)/,'')
    .replace(/^(?:and |then |also |so,? |i (?:mean|meant) |what about |how about )(?=the |@|it|its |when |where |who |what |how )/,'')
    .replace(/^(@?)(?:不是问|不是说|不是|不问|别讲|不要|不用说)(?:开馆|开放|建成|落成|竣工|始建|完工|开工|门票|地址|位置|票价|地铁)(?:时间|年份|年代)?,?(?:而是|是|改问|改成|我想问|我问的是|想知道|只问|只看|要|问)/,'$1');
  if (/^(?:它|这里|这个|那|这栋楼)?(?:呢|也一样吗|也是吗)$/.test(shape) && last.length) return [[b],last];
  if (shape==='@') return [[b],['summary']];
  // Check both the date and its role. A construction date cannot confirm
  // a claim about a museum opening, even if the same record contains both.
  const date = shape.match(/^@(?:是|是不是)?(?:在|于)?(\d{4})年(建成|始建|落成|竣工|完工|投用|停用)(?:的)?(?:吗|对吗|吧)?$/);
  if (date) {
    const [,year,verb] = date;
    const key = ({始建:'started',投用:'opened',停用:'closed'})[verb] || 'completed';
    return eventFact(b,key,'zh')?.year===year ? [[b],[key]] : undefined;
  }
  if (found.length) {
    shape = shape.replace(/(?:武汉市?|汉口|江岸区?)?@(?:'s)?/,'@')
      .replace(/\bthe @/,'@').replace(/@的?/,' ').replace(/\s+/g,' ').trim()
      .replace(/^的/,'').replace(/^(?:我想去|去)(?=怎么|坐|乘|地铁|打卡)/,'')
      .replace(/\s+(?=[\u3400-\u9fff])|(?<=[\u3400-\u9fff])\s+/gu,'');
  }
  shape = shape.replace(/^(?:帮我|给我)?(?:讲讲|说说|介绍一下)(?=以前|现在|原来|历史|建筑|前世今生|故事)/, '')
    .replace(/^打卡(?=有什么看点)/,'').replace(/^(?:想问一下|问一下)/,'')
    .replace(/^关于/,'').replace(/^[,、:]/,'').trim()
    .replace(/^(?:那(?:么)?|还有|接下来|再问)(?=它|这|该|其|地铁|门票|地址|开放|谁|何时|哪|几点|建|竣|落|完|开)/,'')
    .replace(/^(?:也)?是(?:什么|啥)时候建造完成的$/, '什么时候建成的');

  if (/^(?:何时|什么时候|哪一?年)?(?:开始修建|开工|始建)(?:和|与|、|到)(?:建成|完工|竣工|落成)(?:分别|各)?(?:是|于|在)?(?:何时|什么时候|哪一?年|的)?$|^when (?:was (?:it )?|did (?:its )?construction )(?:started|begun|start|begin) and (?:finish|end|finished|completed)$/.test(shape))
    return [[b],['started','completed']];
  if (shape === '什么时候建成开放的' && b.order !== 11) return;
  // A difference of calendar years is computed from the two dated roles,
  // never from the current year, a guess, or unrelated numbers on the label.
  if(/^(?:大楼)?建成(?:和|与|到)(?:博物馆)?开放(?:相差|差了?|间隔)多少年(?:,分别是(?:哪一?年|何时))?$/.test(shape)&&
      /(\d{4})年建成.+?(\d{4})年开放/.test(b.year?.zh||''))return [[b],['completed','opened','interval']];
  if(/^(?:博物馆)?(?:何时|什么时候|哪一?年)(?:对外)?开放$|^(?:when|in what year) did (?:the )?museum open$/.test(shape)&&
      (b.year?.zh||'').includes('博物馆')&&(b.year.zh.includes('开放')))return [[b],['opened']];
  const parts = shape.split(/[,;。?!、]+|以及|(?:和|还有|跟|及|与)(?=地址|门票|开放时间|预约|票价|建造年代|现在的用途|谁|建筑师|设计师|始建|开工|竣工|建成|完工|落成|位置|地铁|开馆|博物馆)|\s+and\s+/);
  const keys = new Set();
  for (const clause of parts) {
    const role=eventIntent(clause,b);
    if (role) { keys.add(role); continue; }
    const normalized=phrasing(clause,b);
    if(/^(?:始建于哪年|when did construction start)$/.test(normalized)&&
       !/(?:始建|投资兴建)/.test(b.year?.zh||''))return;
    if(/^(?:哪年竣工|when was it completed)$/.test(normalized)&&
       !/(?:建成|落成)/.test(b.year?.zh||''))return;
    if(normalized==='门牌号'&&!/\d+\s*号/.test(b.address?.zh||''))return;
    const key = intent(normalized,b);
    if (!key) return;
    if (key === 'both') { keys.add('year'); keys.add('builder'); }
    else keys.add(key);
  }
  if (!keys.size) return;
  if (b.custom) return [[b],[...keys]];
  if (keys.has('year') && /建成|建好|修好|盖好/.test(q) && ![1,3,5,6,9,11].includes(b.order)) return;
  if (keys.has('year') && /规划/.test(q) && !b.year?.zh.includes('投资兴建')) return;
  if ((keys.has('style') || keys.has('year')) && b.order === 12) return;
  if (keys.has('year') && /始建|开始建|construction (?:begin|start)/.test(q) && ![1,2,4,6,7,8,10].includes(b.order)) return;
  if (keys.has('year') && /(?:竣工|落成|completed|finished)/.test(q) && ![1,3,5,6,9,11].includes(b.order)) return;
  if (keys.has('year') && /opened/.test(q) && ![3,7,11].includes(b.order)) return;
  if (keys.has('style') && /结构|structure/.test(q) && ![2,4,5,8,9,10].includes(b.order)) return;
  if (keys.has('photo') && b.order === 12) return;
  if (keys.has('duration') && !b.duration) return;
  if (keys.has('address') && /门牌|几号/.test(shape) && [1,9,10].includes(b.order)) return;
  if (keys.has('booking') && !b.price.raw?.includes('预约')) return;



  if (keys.has('use') && /什么机构/.test(q) && ![6,12].includes(b.order)) return;
  if (keys.has('use') && /展览/.test(q) && ![1,3,6,11].includes(b.order)) return;
  if (keys.has('use') && /小店|业态/.test(q) && ![2,4,8,9].includes(b.order)) return;

  if (/原名|原建筑|原来的建筑|original name/.test(q) && ![6,11,12].includes(b.order)) return;
  if (/什么银行/.test(q) && ![6,12].includes(b.order)) return;
  if (/特色小店/.test(q) && ![4,9].includes(b.order)) return;
  if (shape === '今天') return;
  return [[b],[...keys]];
}

function buildAnswer(selected, keys, lang, sites) {
  const en = lang === 'en';
  const lines = [];
  const sources = new Map();
  const atoms = [];
  let unsupported=false;
  function cite(b, refs) {
    return refs.map(s => {
      const code = s.id + (s.page ? (en ? ' p.' : ' 第') + s.page + (en ? '' : '页') : '');
      sources.set(b.id+code, {...s, buildingId:b.id, buildingName:b.name.zh, buildingNameEn:b.name.en,
        factSummary:en ? s.factSummaryEn : s.factSummary});
      return '['+code+']';
    }).join(' ');
  }
  if (keys.includes('distance')) {
    if (selected.some(b=>b.custom)) return refusal(lang);
    const [a,b] = selected;
    const rad = Math.PI / 180;
    const dx = (a.lon-b.lon) * Math.cos((a.lat+b.lat)*rad/2);
    const meters = Math.round(Math.hypot(dx,a.lat-b.lat)*rad*6371000);
    lines.push([a,b].map(site => site.name[lang]+' '+cite(site,[site.sources[0]])).join(' ↔ ') +
      (en ? ' · Straight-line estimate from mapped coordinates, not walking distance: ' : ' · 按档案坐标估算，直线距离约')+meters+' m');
  }
  for (const b of selected) {
    if (keys.includes('distance')) continue;
    if (b.custom) {
      // 只引用策展人提交的文献摘录。未被摘录支持的结构化字段不用于回答。
      const facts=[];
      for (const key of keys) {
        const field=key==='route'?'address':key;
        const overview=field==='summary'||field==='list';
        const value=b[field]?.[lang];
        const refs=b.sources.filter(s=>{
          const excerpt=en?s.factSummaryEn:s.factSummary;
          return excerpt && (overview || (['address','year','hours','price'].includes(field) &&
            b[field].raw!==null && value && excerpt.includes(value)));
        });
        if (!refs.length) return refusal(lang,'missing_field');
        for (const ref of refs) facts.push((en?ref.factSummaryEn:ref.factSummary)+' '+cite(b,[ref]));
      }
      lines.push(b.name[lang]+' · '+[...new Set(facts)].join('\n'));
      continue;
    }
    const base = b.sources[0];
    const history = b.sources.filter(s => s.id !== 'G-14' && s.page !== 185);
    const name = b.name[lang];
    const facts = new Set();
    let field;
    const add = (text, refs = history) => {
      if (!text || !refs.length || refs.some(s=>!s?.id || !s.doc || !s.factSummary || !s.factSummaryEn || !b.sources.includes(s))) {
        unsupported=true;
        return;
      }
      atoms.push({buildingId:b.id,field,value:text,sourceIds:refs.map(s=>s.id),sourceKeys:refs.map(s=>sourceKey(b.id,s))});
      facts.add(text+' '+cite(b,refs));
    };
    for (const key of keys) {
      field=key;
      if (isDate(key)) {
        const event=eventFact(b,key,lang);
        if (!event) return refusal(lang,'missing_field');
        add(event.text,event.refs);
        continue;
      }
      if(key==='interval'){
        const dates=['completed','opened'].map(role=>eventFact(b,role,lang));
        if (dates.some(d=>!d)) return refusal(lang,'missing_field');
        const [built,opened]=dates.map(d=>Number(d.year));
        add(en?`The recorded calendar years are ${opened-built} years apart.`:`按记载的年份计算，相隔${opened-built}年。`,[...new Set(dates.flatMap(d=>d.refs))]);
      } else if (['summary','style','use','photo','year'].includes(key)) {
        if (key === 'year' && !b.yearNum) return refusal(lang,'missing_field');
        if (key === 'photo') add(b.address[lang],[base]);
        if (key === 'year') {
          // A general construction question may span two years. Keep both roles,
          // without mixing in a reopening, tenancy or publication date.
          const dates=['started','completed'].map(role=>eventFact(b,role,lang)).filter(Boolean);
          if (dates.length) {
            const text=dates.map(d=>d.text).join(en?', ':'，');
            add(text,[...new Set(dates.flatMap(d=>d.refs))]);
          } else if (b.year.zh.includes('投资兴建')) {
            const years=b.year.zh.match(/\d{4}/g);
            const refs=years.map(y=>history.find(s=>s.factSummary.includes(y+'年')&&s.factSummaryEn.includes(y)));
            add(b.year[lang],refs);
          } else return refusal(lang,'missing_field');
        } else if (key==='summary' && b.edition?.sourceIndexes) {
          add(b.summary[lang], b.edition.sourceIndexes.map(i=>b.sources[i]));
        } else add((b.edition ? getBuildingById(b.id)?.summary : b.summary)?.[lang] || b.summary[lang]);
      } else if (key === 'list') add(b.year[lang]+' · '+b.address[lang]);
      else if (['route','address'].includes(key)) add(b.address[lang],[base]);
      else if (['price','booking','hours'].includes(key)) {
        const value = key === 'hours' ? b.hours : b.price;
        if (value.raw === null) return refusal(lang, 'missing_field');
        const prefix = key === 'hours' ? (en ? 'Handbook hours · ' : '手册开放时间 · ') : (en ? 'Handbook admission · ' : '手册门票 · ');
        add(prefix+value[lang],[base]);
      } else if (key === 'duration') {
        if (!b.duration) return refusal(lang);
        add(b.duration[lang],b.sources.filter(s => s.page === 185));
      } else if (key === 'near') {
        const near = b.nearby.map(n => sites.find(site=>site.id===n.id));
        const entries = near.map((a,i) => a.name[lang]+' ≈ '+b.nearby[i].distanceM+' m '+cite(a,[a.sources[0]]));
        add((en ? 'Straight-line estimates from mapped coordinates, not walking distances. ' : '按档案坐标估算直线距离，非步行里程。')+entries.join(' · '),[base]);
      } else {
        if (key === 'travel') add(b.address[lang],[base]);
        const value = b[key === 'travel' ? 'metro' : key];
        if (!value && key === 'travel') continue;
        if (!value?.ref) return refusal(lang,'missing_field');
        add(value[lang],b.sources.filter(s => s.id === value.ref));
      }
    }
    lines.push(name+' · '+[...facts].join('\n'));
  }
  if (keys.includes('route')) lines.unshift(en ? 'Suggested stops in order. Check actual walking directions locally.' : '建议依次打卡，实际步行路线请以现场导航为准。');
  if (keys.includes('list')) lines.unshift(en ? selected.length+' entries' : '共 '+selected.length+' 处');
  if (keys.some(k => ['price','booking','hours'].includes(k))) lines.push(en ? 'Check current venue notices before visiting.' : '参观前请以馆方最新公告为准。');
  if (unsupported || !sources.size) return refusal(lang,'missing_field');
  return {lang, intents:keys, facts:atoms, answer:lines.join('\n'), unverified:false, guardReason:null, sources:[...sources.values()],
    matchedBuildings:selected.map(b => ({id:b.id,name:b.name.zh,nameEn:b.name.en,page:b.page})),
    followUps:selected.length === 1 ? selected[0].followUps[lang] : suggestions[lang], meta:archive.meta};
}

export function answerQuestion({question,lang:preferred,buildingId,context,premise=true} = {}, sites=buildings) {
  const raw = typeof question === 'string' ? question.trim() : '';
  const lang = detectLang(raw, preferred);
  if (!raw || raw.length > 240 || /[\u200b-\u200f\u202a-\u202e]/u.test(raw)) return refusal(lang);
  if (buildingId && !sites.some(s=>s.id===buildingId)) return refusal(lang);
  const prior=sites.some(s=>s.id===context?.buildingId) && (!buildingId || context.buildingId===buildingId) ? context : null;
  const parsed = parse(questionShape(raw), buildingId||prior?.buildingId, sites, prior);
  let answer=parsed ? buildAnswer(...parsed,lang,sites) : refusal(lang);
  if (answer.unverified && premise) answer=checkPremise(raw,lang,sites,buildingId) || answer;
  return {...answer,context:followContext(answer)};
}

// A yes/no question that states a year or a person is confirmed only when
// the same sourced answer a plain question gets states exactly that: the
// year must belong to the asked role, the person must be named in the cited
// builder or architect field. Anything else keeps the hard refusal.
const claimVerbs = {建成:['completed','哪年建成'],落成:['completed','哪年建成'],竣工:['completed','哪年建成'],完工:['completed','哪年建成'],
  始建:['started','哪年始建'],投用:['opened','哪年投入使用'],停用:['closed','哪年停用'],开放:['opened','哪年开放'],召开:['meeting','哪年召开']};
const enVerbs = {completed:['completed','completed'],finished:['completed','completed'],started:['started','started'],
  opened:['opened','opened'],closed:['closed','closed'],held:['meeting','held']};
const yesNo = '(?:的)?(?:吗|吧|么|对吗|是吗|对不对|没错吧)?$';
function claimOf(raw) {
  const q=raw.normalize('NFKC').trim().replace(/[?？!！。.]+$/u,'');
  let m=q.match(new RegExp('^(?:请问)?(.+?)(?:是不是|是)?(?:在|于)?(\\d{4})年(建成|落成|竣工|完工|始建|投用|停用|开放|召开)'+yesNo,'u'));
  if (m) { const site=m[1].replace(/(?:是不是|是)$/u,''); return {type:'year',year:m[2],role:claimVerbs[m[3]][0],ask:site+claimVerbs[m[3]][1]}; }
  m=q.match(/^(?:was|is|did) (.+?) (?:get )?(completed|finished|started|opened|closed|held) in (\d{4})$/i);
  if (m) { const [role,verb]=enVerbs[m[2].toLowerCase()]; return {type:'year',year:m[3],role,ask:`When was ${m[1]} ${verb}`}; }
  m=q.match(new RegExp('^(?:请问)?(.+?)(?:是不是|是)(?:由)?([^\\d]{1,8}?)(?:自己|亲自|本人)?(设计|出资兴建|投资兴建|兴建|修建|建造|建)'+yesNo,'u'));
  if (m) return {type:'person',who:m[2],field:m[3]==='设计'?'architect':'builder',ask:m[1]+(m[3]==='设计'?'是谁设计的':'是谁建的')};
  m=q.match(/^(?:was|is) (.+?) (designed|built) by ([a-z][a-z .'-]{1,40})$/i);
  if (m) return {type:'person',who:m[3].replace(/^(?:the|a|an) /i,''),field:m[2].toLowerCase()==='designed'?'architect':'builder',
    ask:m[2].toLowerCase()==='designed'?`Who designed ${m[1]}`:`Who built ${m[1]}`};
}
const verifiedCredits = {
  bagong:['builder','俄国茶商巴诺夫兄弟',['俄国人','俄国茶商','巴诺夫兄弟','俄国茶商巴诺夫兄弟','panoff brothers','russian tea merchants']],
  taixingli:['builder','白俄茶商',['白俄茶商','russian tea merchants']],
  'wb-jhgbwg':['architect','景明',['景明','英国恩九生洋行的景明','jing ming']],
  'wb-ztybwg':['architect','詹天佑',['詹天佑','zhan tianyou']],
  'wb-whmsg-hk':['architect','庄俊',['庄俊','zhuang jun']]
};
function checkPremise(raw,lang,sites,buildingId) {
  const claim=claimOf(raw);
  if (!claim) return;
  const base=answerQuestion({question:claim.ask,lang,buildingId,premise:false},sites);
  if (base.unverified || base.matchedBuildings.length!==1) return;
  const site=sites.find(s=>s.id===base.matchedBuildings[0].id);
  if (claim.type==='year') {
    if (eventFact(site,claim.role,'zh')?.year!==claim.year) return;
  } else {
    const who=claim.who.replace(/先生$/u,'').trim().toLowerCase();
    const field=site[claim.field];
    // Require a full name or a documented group. A substring of a name or
    // a word from the source credit (e.g. 区政府) is not a building credit.
    const credit=verifiedCredits[site.id];
    if (!field?.ref || !credit || credit[0]!==claim.field ||
        !field.zh.includes(credit[1]) || !credit[2].includes(who)) return;
  }
  const verdict=lang==='en'?'Yes, consistent with the verified record:':'是的，与核验资料一致：';
  return {...base,answer:verdict+'\n'+base.answer,premise:{claim:claim.type,consistent:true}};
}
