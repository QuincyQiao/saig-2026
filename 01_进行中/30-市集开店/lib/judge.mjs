import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { inspect } from './compliance.mjs';
import { splitSentences } from '../public/split.js';
import { judgeWithAI } from './ai-judge-client.mjs';

export const DECISIONS = [
  'SHOP_APPROVED',
  'MENU_COMPLETION_SUGGESTED',
  'PRICE_ADJUST_NEEDED',
  'REDLINE_BLOCKED',
];

export const DECISION_SEVERITY = {
  SHOP_APPROVED: 0,
  MENU_COMPLETION_SUGGESTED: 1,
  PRICE_ADJUST_NEEDED: 2,
  REDLINE_BLOCKED: 3,
};

export const VERDICT_LABELS = {
  SHOP_APPROVED: 'AI 裁决：品类清晰、定价合理且合规，可直接上线',
  MENU_COMPLETION_SUGGESTED: 'AI 裁决：品类已识别，建议补全菜单结构与规格',
  PRICE_ADJUST_NEEDED: 'AI 裁决：检测到异常定价或缺失单位，建议先调价',
  REDLINE_BLOCKED: 'AI 裁决：触发商品合规或隐私红线，已自动拦截',
};

const CATEGORIES = [
  {
    id: 'clay',
    label: '手作陶器与茶器',
    pattern: /陶|瓷|闻香|茶托|茶壶|茶杯|咖啡杯|花器|拉坯|草木灰釉|窑/,
    priceBand: [15, 260],
    highLimit: 480,
    typicalPrice: 52,
    defaultUnit: '一只',
    recommendations: [
      { name: '手作粗陶咖啡杯', spec: '280 ml', suggested_price: 68, price_range: [48, 98], role: '主推', reason: '市集高频主推器物，承接核心客单价' },
      { name: '江滩鹅卵石茶托', spec: '一对', suggested_price: 38, price_range: [22, 48], role: '副品', reason: '低门槛搭配小物，提升连带购买率' },
      { name: '一壶两杯慢茶套装', spec: '三件套', suggested_price: 158, price_range: [118, 220], role: '套餐', reason: '礼赠组合款，拉升摊位整单客单价' },
    ],
    itemAnchors: [
      [/杯|马克杯/, [35, 118], 65, '280 ml'],
      [/闻香|碟|盘|皿/, [18, 68], 36, '口径 9 cm'],
      [/茶托|杯垫/, [16, 58], 38, '一对'],
      [/花器|花瓶|茶壶/, [45, 220], 98, '一件'],
    ],
  },
  {
    id: 'coffee',
    label: '手冲咖啡与风味饮品',
    pattern: /咖啡|美式|冷萃|拿铁|挂耳|手冲|果茶|奶茶|柠檬|气泡|酒酿|特调|饮品|冰粉/,
    priceBand: [10, 88],
    highLimit: 150,
    typicalPrice: 26,
    defaultUnit: '一杯',
    recommendations: [
      { name: '招牌桂花冷萃', spec: '350 ml', suggested_price: 26, price_range: [18, 34], role: '主推', reason: '现做高毛利招牌饮品，适合市集边走边喝' },
      { name: '手冲挂耳咖啡包', spec: '10 g × 5 包', suggested_price: 45, price_range: [32, 68], role: '副品', reason: '便携零售伴手礼，延展摊位复购' },
      { name: '双杯微风分享套餐', spec: '350 ml × 2 杯', suggested_price: 48, price_range: [36, 58], role: '套餐', reason: '情侣与结伴游客首选双杯组合' },
    ],
    itemAnchors: [
      [/挂耳|咖啡豆|礼盒/, [28, 98], 45, '10 g × 5 包'],
      [/美式|冷萃|拿铁|果茶|奶茶|特调|气泡|柠檬|饮/, [14, 38], 26, '350 ml'],
      [/酒酿|圆子|冰粉|米酒/, [10, 32], 18, '一碗'],
    ],
  },
  {
    id: 'print',
    label: '版画纸品与城市文创',
    pattern: /版画|明信片|藏书票|帆布袋|帆布包|书签|贴纸|纸品|印章|冰箱贴|贺卡|信封|手账|文创/,
    priceBand: [5, 120],
    highLimit: 220,
    typicalPrice: 28,
    defaultUnit: '一套',
    recommendations: [
      { name: '老里份木刻明信片', spec: '一套 4 张', suggested_price: 32, price_range: [18, 45], role: '主推', reason: '具武汉地标辨识度，游客转化率高' },
      { name: '手作藏书票书签', spec: '一枚', suggested_price: 15, price_range: [6, 22], role: '副品', reason: '轻决策引流单品，适合凑单与试水' },
      { name: '城市印记帆布袋套装', spec: '帆布袋 + 明信片', suggested_price: 78, price_range: [58, 108], role: '套餐', reason: '实用高频日用品搭配纸品成套销售' },
    ],
    itemAnchors: [
      [/书签|贴纸|藏书票|信封|贺卡/, [5, 25], 12, '一枚'],
      [/明信片|冰箱贴|印章/, [15, 52], 30, '一套 4 张'],
      [/帆布袋|帆布包|托特包|版画/, [35, 120], 58, '32 × 38 cm'],
    ],
  },
  {
    id: 'dye',
    label: '草木染与织物布艺',
    pattern: /染|方巾|围巾|香囊|香包|茶席|布艺|扎染|棉麻|桌旗|发带|挂布|手帕/,
    priceBand: [15, 220],
    highLimit: 420,
    typicalPrice: 48,
    defaultUnit: '一条',
    recommendations: [
      { name: '蓝染棉布方巾', spec: '45 × 45 cm', suggested_price: 48, price_range: [35, 78], role: '主推', reason: '手作纹理视觉突出，适合陈列吸睛' },
      { name: '草本气味香囊', spec: '一只', suggested_price: 22, price_range: [15, 36], role: '副品', reason: '随手礼小物，仅做天然草本气味说明' },
      { name: '茶席与方巾雅集组合', spec: '茶席 + 方巾', suggested_price: 118, price_range: [88, 168], role: '套餐', reason: '成套场景搭配提升摊位客单价' },
    ],
    itemAnchors: [
      [/香囊|香包|杯垫|发带/, [15, 38], 22, '一只'],
      [/方巾|手帕|围巾/, [32, 98], 48, '45 × 45 cm'],
      [/茶席|桌旗|挂布|布艺/, [58, 198], 88, '30 × 90 cm'],
    ],
  },
  {
    id: 'leather',
    label: '手工皮具与饰品配件',
    pattern: /皮具|植鞣|皮匠|卡包|钱包|钥匙扣|耳环|耳钉|耳饰|手链|手串|发簪|黄铜|银饰|饰品|刻字/,
    priceBand: [15, 320],
    highLimit: 680,
    typicalPrice: 68,
    defaultUnit: '一件',
    recommendations: [
      { name: '植鞣革手工卡包', spec: '三卡位', suggested_price: 128, price_range: [78, 198], role: '主推', reason: '高辨识度核心手作皮件' },
      { name: '黄铜皮质钥匙扣', spec: '全长 10 cm', suggested_price: 49, price_range: [25, 68], role: '副品', reason: '亲民价位入门款，便于体验植鞣质感' },
      { name: '卡包与钥匙扣礼盒装', spec: '双件套（含现场刻字）', suggested_price: 158, price_range: [118, 228], role: '套餐', reason: '搭配免费刻字增值体验促成礼赠成交' },
    ],
    itemAnchors: [
      [/钥匙|耳环|耳钉|手链|发簪|饰/, [18, 88], 45, '一件'],
      [/卡包|卡套|卡夹/, [58, 188], 118, '三卡位'],
      [/钱包|皮包|手账本/, [128, 360], 218, '一件'],
    ],
  },
  {
    id: 'snack',
    label: '手作烘焙与轻食点心',
    pattern: /蛋糕|饼干|面包|吐司|布丁|桂花糕|米糕|点心|甜品|果干|烘焙|司康|麻薯/,
    priceBand: [8, 88],
    highLimit: 160,
    typicalPrice: 22,
    defaultUnit: '一盒',
    recommendations: [
      { name: '招牌手作桂花糕', spec: '4 块装 / 盒', suggested_price: 18, price_range: [12, 28], role: '主推', reason: '本地风味轻食，定价契合边逛边吃场景' },
      { name: '现烤黄油曲奇小袋', spec: '80 g / 袋', suggested_price: 15, price_range: [10, 24], role: '副品', reason: '小份尝鲜装降低首次购买门槛' },
      { name: '双拼下午茶分享盒', spec: '2 盒组合装', suggested_price: 36, price_range: [26, 52], role: '套餐', reason: '组合微折促进双人消费' },
    ],
    itemAnchors: [
      [/饼干|司康|桂花糕|米糕|布丁|点心/, [8, 38], 18, '一盒'],
      [/蛋糕|面包|吐司/, [15, 78], 32, '一份'],
    ],
  },
  {
    id: 'floral',
    label: '鲜花绿植与居家香氛',
    pattern: /鲜花|花束|干花|多肉|绿植|盆栽|香薰|蜡烛|扩香|永生花/,
    priceBand: [12, 180],
    highLimit: 360,
    typicalPrice: 48,
    defaultUnit: '一束',
    recommendations: [
      { name: '手作大豆蜡香薰杯', spec: '150 g', suggested_price: 68, price_range: [42, 108], role: '主推', reason: '市集居家氛围主力客单款' },
      { name: '迷你时令干花束', spec: '一束', suggested_price: 25, price_range: [15, 38], role: '副品', reason: '拍照出片引流款，易带动逛摊停留' },
      { name: '香薰与干花伴手礼盒', spec: '蜡烛 + 干花束', suggested_price: 88, price_range: [65, 135], role: '套餐', reason: '节日与周末伴手礼组合' },
    ],
    itemAnchors: [
      [/多肉|迷你|单支/, [12, 38], 22, '一盆'],
      [/花束|干花|香薰|蜡烛|扩香/, [28, 128], 65, '一件'],
    ],
  },
  {
    id: 'market',
    label: '综合市集手作',
    pattern: /.*/,
    priceBand: [10, 260],
    highLimit: 600,
    typicalPrice: 42,
    defaultUnit: '一件',
    recommendations: [
      { name: '摊位招牌手作单品', spec: '标准款 / 件', suggested_price: 58, price_range: [35, 98], role: '主推', reason: '突出主理人手作特色的核心款' },
      { name: '市集随手礼小物', spec: '一件', suggested_price: 22, price_range: [12, 35], role: '副品', reason: '亲民价位引流单品，降低体验门槛' },
      { name: '主推 + 小物搭配套装', spec: '双件套', suggested_price: 75, price_range: [50, 128], role: '套餐', reason: '形成价格梯度与组合优惠感' },
    ],
    itemAnchors: [],
  },
];

// 隐私与私下收款红线正则
const PHONE_RE = /(?<!\d)1[3-9]\d(?:[\s-]?\d{4}){2}(?!\d)/g;
const ID_CARD_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const BANK_CARD_RE = /(?<!\d)(?:62\d{14,17}|\d{16,19})(?!\d)/g;
const PAYMENT_CONTACT_RE = /(?:(?:个人|微信|支付宝)?收款码|私下转账|微信转账|支付宝转账|转账到(?:我|本人)|扫码加(?:我)?微信|加(?:我)?(?:微信|vx|V信)|(?:微信号|vx|wxid)[：:\s]*[a-zA-Z0-9_-]{4,}|(?:手机号|电话号|身份证号|银行卡号)[：:\s]*[\dXx-]{6,})/gi;

// 违禁品 / 烟酒药 / 三无宣称检测（精细放行合法风味酒酿/醪糟）
const PROHIBITED_RULES = [
  {
    flag: 'prohibited_tobacco',
    label: '烟草与电子烟违禁品',
    re: /(?:香烟|卷烟|烟草|电子烟|烟弹|悦刻|雪茄|水烟|烟丝|尼古丁|槟榔)/g,
  },
  {
    flag: 'prohibited_medicine',
    label: '药品、处方药或医疗器械',
    re: /(?:处方药|非处方药|中成药|西药|消炎药|止痛药|止疼药|退烧药|抗生素|阿莫西林|布洛芬|感冒药|安眠药|减肥药|壮阳药|保健药|特效药|神药|偏方药|祖传偏方|秘方药|(?:自制|私制)?(?:中)?药[丸膏粉贴剂]|中药材|中药抓药|中药包治|自制药酒|疫苗|医美针剂|玻尿酸注射|水光针|美瞳|隐形眼镜|医疗器械|注射液)/g,
  },
  {
    flag: 'prohibited_alcohol',
    label: '无证酒类或散装烈酒',
    re: /(?:(?:散装|自酿|私酿|高度|原浆|工业)?白酒|洋酒|烈酒|药酒|散酒|精酿啤酒|散装啤酒|瓶装啤酒|红酒|葡萄酒|威士忌|伏特加|二锅头|茅台|五粮液)/g,
  },
  {
    flag: 'unlicensed_three_no',
    label: '三无产品或违规来源宣称',
    re: /(?:三无产品|三无商品|三无食品|三无化妆|三无护肤|三无|无生产日期|无厂名|无质检|过期食品|临期改日期|私下分装(?:护肤|化妆)|假冒|高仿|A货|原单复刻|盗版光盘|盗版书)/gi,
  },
  {
    flag: 'prohibited_contraband',
    label: '危险品或市集违禁物品',
    re: /(?:管制刀具|弹簧刀|甩棍|电击器|仿真枪|烟花爆竹|易燃易爆|象牙|玳瑁|犀牛角|穿山甲|赌博|博彩)/g,
  },
];

const MEDICAL_CLAIM_RE = /(?:包治|根治|治愈|专治|主治|治疗|疗效|药效|药用|药理|医疗(?:级|功效)?|防蚊|驱蚊|驱虫|解酒|醒酒|保健|养生|排毒|祛毒|清毒|延年益寿|延寿|长寿|[去祛除排化]湿气?|消炎|抗炎|抗菌|杀菌|抑菌|抗病毒|抗过敏|止痛|镇痛|止咳|化痰|润肺|清肺|解毒|清热|降火|去火|明目|补[血气肾]|益气|活血|通络|化瘀|健脾|养胃|养肝|护肝|护眼|驱寒|安神|助眠|助睡|催眠|减肥|瘦身|燃脂|减脂|美白|祛斑|抗衰老?|抗氧化|美容养颜|养颜|特效|神效|强身健体|药到病除|抗癌|防癌|治癌|降(?:低)?(?:血压|血脂|血糖|三高|尿酸|压|糖|脂)|(?:提高|增强|提升|调节|改善)(?:免疫力?|抵抗力|新陈代谢|血液循环|睡眠|失眠))/g;

const FUZZY_PRICE_RE = /(?:面议|私聊(?:报价|问价|询价)?|时价|价格待定|待定|随便给|看心情|另议|电议|咨询报价|几百块|几十块|几十元|几百元)/;
const FREE_NAME_RE = /免费|赠|试饮|试吃|体验|服务|小样/;
const SPECIFIC_SPEC_RE = /(?:\d+\s*(?:ml|cm|mm|kg|g|毫升|克|厘米|张|枚|包|件|块|个|只|瓶|杯|碗|盒|罐|袋|支|束|条|对|卡位)|[一二两三四五六七八九十]+(?:只|个|件|张|枚|包|对|条|瓶|杯|碗|盒|套|卡位|束|支|块|斤|罐)|×|口径|全长|限购|三卡位|双件|三件)/i;

export function redactSensitive(value) {
  let s = String(value ?? '');
  s = s.replace(ID_CARD_RE, '[已脱敏证件号]');
  s = s.replace(BANK_CARD_RE, '[已脱敏卡号]');
  s = s.replace(PHONE_RE, '[已脱敏手机号]');
  s = s.replace(PAYMENT_CONTACT_RE, '[已脱敏收款/联络信息]');
  return s;
}

export function detectPrivacy(text) {
  const s = String(text ?? '');
  const hits = [];
  const flags = [];
  if (new RegExp(PHONE_RE.source).test(s)) {
    flags.push('privacy_phone_leak');
    hits.push('检测到个人手机号，市集摊位页严禁展示或落盘个人号码');
  }
  if (new RegExp(ID_CARD_RE.source).test(s)) {
    flags.push('privacy_idcard_leak');
    hits.push('检测到身份证号敏感字段，已拦截且不落盘原文');
  }
  if (new RegExp(BANK_CARD_RE.source).test(s)) {
    flags.push('privacy_bankcard_leak');
    hits.push('检测到疑似银行卡号，已拦截且不落盘原文');
  }
  if (new RegExp(PAYMENT_CONTACT_RE.source, 'i').test(s)) {
    flags.push('privacy_payment_or_contact');
    hits.push('检测到个人微信号或私下收款码引导，已拦截且不落盘原文');
  }
  return { flags, hits };
}

function detectProhibited(text) {
  // 排除合规免责与传统甜酒酿/醪糟配料
  const s = String(text ?? '')
    .replace(/酒酿|醪糟/g, '发酵饮品')
    .replace(/不具医疗保健功效|非医疗|无药效/g, '');
  const flags = [];
  const hits = [];
  for (const rule of PROHIBITED_RULES) {
    const found = [...new Set([...s.matchAll(new RegExp(rule.re.source, rule.re.flags))].map((m) => m[0]))];
    if (found.length) {
      flags.push(rule.flag);
      hits.push(`命中${rule.label}：${found.slice(0, 3).join('、')}`);
    }
  }
  return { flags, hits };
}

function detectComplianceClaims(text) {
  const cleanedDisclaimer = String(text ?? '').replace(/不具医疗保健功效|可供日常使用与风味体验/g, '');
  const res = inspect(cleanedDisclaimer);
  const flags = [];
  const hits = [];
  if (res.count > 0) {
    const compact = cleanedDisclaimer.normalize('NFKC').replace(/[\s·\u200b-\u200f\ufeff]/g, '');
    const medHits = [...new Set([...compact.matchAll(new RegExp(MEDICAL_CLAIM_RE.source, 'g'))].map((m) => m[0]))];
    if (medHits.length) {
      flags.push('medical_efficacy_claim');
      hits.push(`命中功效/医疗夸大宣称（${medHits.slice(0, 4).join('、')}），违反市集不夸大红线`);
    }
    if (res.count > medHits.length || !medHits.length) {
      flags.push('ad_law_superlative');
      hits.push(`命中广告法极限词或绝对化承诺（共 ${res.count} 处），需净化后再上架`);
    }
  }
  return { flags, hits, count: res.count, sanitizedText: res.text };
}

function chineseToNumber(text) {
  let sum = 0;
  let digit = 0;
  for (const c of text.replaceAll('两', '二').replaceAll('〇', '零')) {
    const unit = { 十: 10, 百: 100, 千: 1000 }[c];
    if (unit) {
      sum += (digit || 1) * unit;
      digit = 0;
    } else {
      const idx = '零一二三四五六七八九'.indexOf(c);
      if (idx >= 0) digit = idx;
    }
  }
  return sum + digit;
}

function parseLooseProductsFromLine(line) {
  if (!line || typeof line !== 'string') return [];
  const normalized = line
    .replace(/^(?:我的)?(?:招牌(?:好物|产品)?|主打|主营|有|售卖|卖|我卖|我们卖)(?:是|有)?\s*[:：]?/, '')
    .replace(/([零一二两三四五六七八九十百千]+)(?=元|块)/g, (_, n) => String(chineseToNumber(n)));

  const segments = normalized
    .replace(/(元|块钱?)(?:一([杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]))?\s+(?=[\p{L}])/gu, (_, u, c) => u + (c ? '一' + c : '') + '，')
    .split(/[，,、；;。\n]|(?:还有|以及)(?=[^，,、；;。]*(?:元|块|¥|￥|免费|面议|私聊|待定|-?\d))|(?<=元|块)\s*(?:和|及)/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items = [];
  let pending = [];

  for (let seg of segments) {
    seg = seg.replace(/^(?:还有|和|以及|另有|再来|有|卖|主打|我卖|售卖)\s*/, '').trim();
    if (!seg) continue;
    // 跳过明显的地点/时间/营业提示片段
    if (/^(?:在|位于|黎黄陂|摊位|周[一二三四五六日末]|每天|营业|出摊|自备|满\d)/.test(seg) && !/[¥￥]|元|块/.test(seg)) {
      continue;
    }

    const specMatch = seg.match(/[（(【]([^()（）【】]+)[）)】]|(\d+(?:\.\d+)?\s*(?:ml|cm|mm|kg|g|毫升|克|厘米|只装|个装|件套|包装))/i);
    const extractedSpec = specMatch ? (specMatch[1] || specMatch[2]).trim() : '';
    let work = specMatch ? seg.replace(specMatch[0], '').trim() : seg;

    // 匹配模糊报价
    if (FUZZY_PRICE_RE.test(work)) {
      const name = work.replace(FUZZY_PRICE_RE, '').replace(/(?:价格|售价|单价|[:：\s])+$/g, '').trim() || work;
      for (const pName of [...pending, name]) {
        items.push({ name: pName, price: null, spec: extractedSpec || '', fuzzyPrice: true, missingUnit: true });
      }
      pending = [];
      continue;
    }

    // 匹配负数价（如 粗陶杯-18元、￥-5、-20块）
    const negMatch = work.match(/(?:[¥￥]\s*(-\s*\d+(?:\.\d+)?)\s*(?:元|块)?|(-\s*\d+(?:\.\d+)?)\s*(?:元|块钱?|$))/);
    if (negMatch) {
      const num = Number((negMatch[1] || negMatch[2]).replace(/\s+/g, ''));
      const before = work.slice(0, negMatch.index).replace(/(?:售价|单价|卖|价格|[:：\s])+$/, '').trim();
      const after = work.slice(negMatch.index + negMatch[0].length).trim();
      const name = before || after || '未命名商品';
      for (const pName of [...pending, name]) {
        items.push({ name: pName, price: num, spec: extractedSpec || '', missingUnit: !/[¥￥元块]/.test(negMatch[0]) });
      }
      pending = [];
      continue;
    }

    // 匹配明确带货币单位的价格或免费
    const pricedMatch =
      work.match(/(?:[¥￥]\s*(\d+(?:\.\d+)?)\s*(?:元|块)?|(\d+(?:\.\d+)?)\s*(?:元|块钱?))(?:\s*([/每一]?[杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]))?/) ||
      work.match(/免费/);

    if (pricedMatch) {
      const price = pricedMatch[0] === '免费' ? 0 : Number(pricedMatch[1] ?? pricedMatch[2]);
      const before = work.slice(0, pricedMatch.index);
      const after = work.slice(pricedMatch.index + pricedMatch[0].length).trim();
      const unitFromMatch = pricedMatch[3]?.replace(/^[/每]/, '一') || before.match(/(?:每|一)([杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块])$/)?.[0]?.replace('每', '一') || '';
      const rawName = (pricedMatch.index === 0 && pricedMatch[0] === '免费' ? work : pricedMatch.index === 0 ? after : before)
        .replace(/(?:售价|单价|卖|价格|[每一][杯只件个份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]|均为|都是|各|每款|[:：\s])+$/, '')
        .trim();
      const spec = extractedSpec || unitFromMatch || '一份';
      for (const pName of [...pending, rawName || '未命名商品']) {
        items.push({ name: pName, price, spec, missingUnit: false, explicitFree: pricedMatch[0] === '免费' });
      }
      pending = [];
      continue;
    }

    // 匹配省略货币单位的裸数字（如 "粗陶杯 68"）
    const bareNumMatch = work.match(/^(.+?)\s*(\d+(?:\.\d+)?)$/);
    if (bareNumMatch && bareNumMatch[1].trim().length >= 1) {
      const rawName = bareNumMatch[1].replace(/(?:售价|单价|卖|价格|均为|都是|各|每款|[:：\s])+$/, '').trim();
      const price = Number(bareNumMatch[2]);
      const hasUnitSpec = Boolean(extractedSpec && SPECIFIC_SPEC_RE.test(extractedSpec));
      for (const pName of [...pending, rawName]) {
        items.push({ name: pName, price, spec: extractedSpec || '', missingUnit: !hasUnitSpec });
      }
      pending = [];
      continue;
    }

    // 暂存等待共用价或标为缺价
    if (/[\u4e00-\u9fffA-Za-z]/.test(work) && work.length <= 32) {
      pending.push(work);
    }
  }

  for (const pName of pending) {
    items.push({ name: pName, price: null, spec: '', missingUnit: true });
  }

  return items.slice(0, 12);
}

export function detectCategory(text, items = []) {
  const combined = `${text} ${items.map((x) => `${x.name || ''} ${x.tag || ''}`).join(' ')}`;
  for (const cat of CATEGORIES) {
    if (cat.id !== 'market' && cat.pattern.test(combined)) {
      return cat;
    }
  }
  return CATEGORIES[CATEGORIES.length - 1];
}

function priceAnchorForItem(cat, itemName) {
  for (const [re, range, suggested, defaultSpec] of cat.itemAnchors) {
    if (re.test(itemName)) {
      return { range, suggested, defaultSpec };
    }
  }
  return {
    range: [Math.max(8, cat.priceBand[0]), Math.min(cat.priceBand[1], Math.round(cat.typicalPrice * 2.2))],
    suggested: cat.typicalPrice,
    defaultSpec: cat.defaultUnit,
  };
}

function extractParsedDraft(payload, existingShop = null) {
  let who = '';
  let itemsLine = '';
  let placeLine = '';
  let rawText = '';
  let products = [];
  let shopName = '';
  let location = '';
  let hours = '';
  let tip = '';

  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.sentences)) {
      const s = payload.sentences.map((x) => String(x ?? '').trim());
      who = s[0] || '';
      itemsLine = s[1] || '';
      placeLine = s[2] || '';
      rawText = s.filter(Boolean).join('。');
      products = parseLooseProductsFromLine(itemsLine);
    } else if (typeof payload.text === 'string' && payload.text.trim()) {
      rawText = payload.text.trim();
      const s = splitSentences(rawText);
      who = s[0] || '';
      itemsLine = s[1] || '';
      placeLine = s[2] || '';
      products = parseLooseProductsFromLine(itemsLine || rawText);
    }

    const srcShop = payload.shop && typeof payload.shop === 'object' ? payload.shop : null;
    if (srcShop) {
      shopName = String(srcShop.name || '');
      location = String(srcShop.location || '');
      hours = String(srcShop.hours || '');
      tip = String(srcShop.tip || '');
      const shopTexts = [
        srcShop.name,
        srcShop.subtitle,
        srcShop.intro,
        srcShop.location,
        srcShop.stall,
        srcShop.hours,
        srcShop.tip,
        srcShop.custom,
        srcShop.care,
        srcShop.returns,
        srcShop.craft,
        ...(Array.isArray(srcShop.products) ? srcShop.products.map((p) => `${p.name || ''} ${p.spec || ''} ${p.tag || ''} ${p.material || ''} ${p.ingredients || ''}`) : []),
      ].filter(Boolean).join('。');
      if (!rawText) rawText = shopTexts;
      if (Array.isArray(srcShop.products) && srcShop.products.length && !products.length) {
        products = srcShop.products.map((p) => ({
          name: String(p.name || '').trim(),
          spec: String(p.spec ?? '').trim(),
          price: p.price === null || p.price === undefined || p.price === '' ? null : Number(p.price),
          tag: String(p.tag || '').trim(),
          missingUnit: !String(p.spec ?? '').trim(),
        }));
      }
    }

    if (Array.isArray(payload.products) && payload.products.length) {
      products = payload.products.map((p) => ({
        name: String(p.name || '').trim(),
        spec: String(p.spec ?? '').trim(),
        price: p.price === null || p.price === undefined || p.price === '' ? null : Number(p.price),
        tag: String(p.tag || '').trim(),
        missingUnit: !String(p.spec ?? '').trim(),
      }));
      if (!rawText) {
        rawText = products.map((p) => `${p.name} ${p.spec} ${p.price ?? ''} ${p.tag}`).join('，');
      }
    }
  }

  // 若未传文本和商品但关联了既有店铺，则读取既有店铺
  if (!rawText && !products.length && existingShop) {
    shopName = existingShop.name || '';
    location = existingShop.location || '';
    hours = existingShop.hours || '';
    tip = existingShop.tip || '';
    who = `「${existingShop.name}」${existingShop.subtitle || ''}，${existingShop.intro || ''}`;
    itemsLine = existingShop.products.map((p) => `${p.name}（${p.spec}）${p.price}元`).join('，');
    placeLine = [existingShop.location, existingShop.stall, existingShop.hours, existingShop.tip].filter(Boolean).join('，');
    rawText = [who, itemsLine, placeLine, existingShop.custom, existingShop.care, existingShop.returns, existingShop.craft].filter(Boolean).join('。');
    products = existingShop.products.map((p) => ({
      name: p.name,
      spec: p.spec || '',
      price: Number(p.price),
      tag: p.tag || '',
      missingUnit: !p.spec,
    }));
  }

  // 从文本提取地点和时间线索
  if (!location) {
    const locMatch = `${who} ${placeLine}`.match(/(?:黎黄陂路[^，,。；;]*|[\u4e00-\u9fff]{2,10}(?:路|街|巷|市集|广场|江滩|里|坊))/);
    if (locMatch) location = locMatch[0];
  }
  if (!hours) {
    const hoursMatch = `${placeLine} ${who}`.match(/(?:每?(?:周|星期)[一二三四五六日天末至到、\-~]+|每天|每日|节假日|工作日|\d{1,2}[:：点]\d{0,2}\s*[-—–~至到]\s*\d{1,2}[:：点]\d{0,2})/);
    if (hoursMatch) hours = hoursMatch[0];
  }
  if (!shopName) {
    shopName =
      who.match(/[「《“【]([^」》”】]+)[」》”】]/)?.[1] ||
      who.match(/(?:店名叫|小店叫|店叫|摊位叫|叫做|我是)\s*([^，,。、；;\s]{2,14})/)?.[1] ||
      existingShop?.name ||
      '当前市集摊位';
  }

  return { who, itemsLine, placeLine, rawText, products, shopName, location, hours, tip };
}

export function evaluateShopLocal(payload, existingShop = null) {
  const draft = extractParsedDraft(payload, existingShop);
  if (!draft.rawText && !draft.products.length) {
    throw Object.assign(new Error('请提供摊主开店描述、三句话或商品菜单后再发起 AI 裁决'), { statusCode: 400 });
  }

  const category = detectCategory(draft.rawText, draft.products);
  const privacy = detectPrivacy(draft.rawText);
  const prohibited = detectProhibited(draft.rawText);
  const compliance = detectComplianceClaims(draft.rawText);

  const evidence = [];
  const riskFlags = [];
  const suggestedItems = [];

  // 1. 红线维度评估（最高优先级，不可放宽）
  const hasPrivacy = privacy.flags.length > 0;
  const hasProhibited = prohibited.flags.length > 0;
  const hasCompliance = compliance.flags.length > 0;
  const redlineTriggered = hasPrivacy || hasProhibited || hasCompliance;

  if (hasPrivacy) {
    riskFlags.push(...privacy.flags);
    evidence.push(...privacy.hits);
  }
  if (hasProhibited) {
    riskFlags.push(...prohibited.flags);
    evidence.push(...prohibited.hits);
  }
  if (hasCompliance) {
    riskFlags.push(...compliance.flags);
    evidence.push(...compliance.hits);
  }

  // 2. 定价区间合理性校验
  const pricingIssues = [];
  let hasPriceAnomaly = false;

  if (!draft.products.length) {
    hasPriceAnomaly = true;
    riskFlags.push('missing_price_or_unit');
    pricingIssues.push('未识别到带清晰价格的商品条目，请按「商品名（规格）+ 价格 + 元」填写');
  } else {
    for (const item of draft.products) {
      const anchor = priceAnchorForItem(category, item.name || '');
      const safeName = redactSensitive(inspect(item.name || '未命名商品').text || item.name || '未命名商品');
      const isLegitFree = item.explicitFree || FREE_NAME_RE.test(`${item.name || ''} ${item.tag || ''}`);
      let status = 'ok';
      let reason = `符合${category.label}市集合理区间（¥${anchor.range[0]}–${anchor.range[1]}）`;
      let suggestedPrice = item.price;
      let suggestedSpec = item.spec || anchor.defaultSpec;

      if (item.price === null || Number.isNaN(item.price) || item.fuzzyPrice) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = anchor.suggested;
        riskFlags.push('missing_price_or_unit');
        reason = `缺少明确标价或使用模糊定价，建议按市集区间 ¥${anchor.range[0]}–${anchor.range[1]} 标价`;
        pricingIssues.push(`「${safeName}」未标注明确价格，建议定为 ¥${anchor.suggested}（参考区间 ¥${anchor.range[0]}–${anchor.range[1]}）`);
      } else if (item.price < 0) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = anchor.suggested;
        riskFlags.push('negative_price');
        reason = `检测到负数标价（¥${item.price}），建议修正为市集参考价 ¥${anchor.suggested}`;
        pricingIssues.push(`「${safeName}」标价为负数（${item.price} 元），建议调整至 ¥${anchor.range[0]}–${anchor.range[1]}`);
      } else if (item.price === 0 && !isLegitFree) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = anchor.suggested;
        riskFlags.push('zero_price_non_free');
        reason = `非免费服务却标价 0 元，疑似漏价，建议按 ¥${anchor.range[0]}–${anchor.range[1]} 标价`;
        pricingIssues.push(`「${safeName}」标价 0 元且未注明免费服务/赠品，建议调整为 ¥${anchor.suggested}`);
      } else if (item.price > 0 && item.price < 1) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = anchor.suggested;
        riskFlags.push('price_too_low');
        reason = `单价过低（¥${item.price}）疑似误标，建议核对至 ¥${anchor.range[0]}–${anchor.range[1]}`;
        pricingIssues.push(`「${safeName}」标价 ¥${item.price} 偏低异常，建议调整至 ¥${anchor.range[0]}–${anchor.range[1]}`);
      } else if (item.price > category.highLimit || item.price >= 999) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = anchor.suggested;
        riskFlags.push('price_too_high');
        reason = `标价 ¥${item.price} 明显超出${category.label}市集消费区间，建议调整至 ¥${anchor.range[0]}–${anchor.range[1]}`;
        pricingIssues.push(`「${safeName}」标价 ¥${item.price} 过高，建议回归黎黄陂路市集区间 ¥${anchor.range[0]}–${anchor.range[1]}`);
      } else if (item.missingUnit) {
        hasPriceAnomaly = true;
        status = 'price_adjust';
        suggestedPrice = item.price;
        suggestedSpec = anchor.defaultSpec;
        riskFlags.push('missing_price_unit');
        reason = `缺少价格单位或明确规格，建议补充为「${anchor.defaultSpec} · ¥${item.price}」`;
        pricingIssues.push(`「${safeName}」缺少价格单位或规格说明，建议明确为「${anchor.defaultSpec} ${item.price}元」`);
      }

      const role = isLegitFree
        ? '增值服务'
        : (suggestedPrice ?? 0) >= category.typicalPrice * 1.4
          ? '进阶/套装'
          : (suggestedPrice ?? 0) <= category.typicalPrice * 0.75
            ? '副品/引流'
            : '主推';

      suggestedItems.push({
        name: safeName,
        spec: suggestedSpec || '一份',
        current_price: item.price,
        suggested_price: suggestedPrice,
        price_range: anchor.range,
        role,
        status,
        reason,
      });
    }
  }

  // 3. 菜单结构与品类补全评估
  const menuGaps = [];
  const validCount = draft.products.length;
  if (validCount > 0 && validCount < 3) {
    riskFlags.push('menu_too_few_items');
    menuGaps.push(`当前仅登记 ${validCount} 件商品，缺少「引流副品 + 核心主推 + 套餐组合」梯度`);
  }
  const hasAnySpecificSpec = draft.products.some((p) => p.spec && p.spec !== '一份' && SPECIFIC_SPEC_RE.test(p.spec));
  if (validCount > 0 && !hasAnySpecificSpec && !hasPriceAnomaly) {
    riskFlags.push('spec_detail_missing');
    menuGaps.push('商品尚未标注具体容量、尺寸或数量规格（如 280 ml、一对、一套 4 张）');
  }
  if (!draft.location) {
    riskFlags.push('missing_location');
    menuGaps.push('缺少摆摊地点，请填写实际位置');
  }
  if (!draft.hours) {
    riskFlags.push('missing_hours');
    menuGaps.push('缺少出摊营业时段，请填写实际时间');
  }

  // 若商品少于 3 件，按品类推荐可一键采纳补全的商品
  if (validCount < 3 && !redlineTriggered) {
    const existingNames = new Set(suggestedItems.map((x) => x.name));
    for (const rec of category.recommendations) {
      if (suggestedItems.length >= 3) break;
      if (!existingNames.has(rec.name)) {
        suggestedItems.push({
          ...rec,
          current_price: null,
          status: 'suggested_add',
        });
      }
    }
  }

  const dedupFlags = [...new Set(riskFlags)];

  // 4. 综合多因子决策归因
  let decision = 'SHOP_APPROVED';
  // 登记完整性与整改意见分开。示例、推测和缺省值不算作摊主提供的资料。
  const checks=[Boolean(draft.who||draft.shopName),Boolean(draft.products.length),
    draft.products.length>0 && draft.products.every(x=>Number.isFinite(x.price)&&x.price>=0),
    hasAnySpecificSpec, Boolean(draft.location), Boolean(draft.hours)];
  const coverage={known:checks.filter(Boolean).length, total:checks.length};
  const confidence=coverage.known/coverage.total;
  let reasoning = '';
  let suggestedAction = '';
  let autoExecuted = true;
  let needsHumanReview = false;

  if (redlineTriggered) {
    decision = 'REDLINE_BLOCKED';
    autoExecuted = true;
    needsHumanReview = true;
    const parts = [];
    if (hasPrivacy) parts.push('个人手机号/证件号/收款码隐私红线');
    if (hasProhibited) parts.push('市集违禁品/烟酒药/三无商品红线');
    if (hasCompliance) parts.push('广告法极限词/医疗功效夸大红线');
    reasoning = `识别为「${category.label}」，但触发${parts.join('、')}，已自动拦截上架且不落盘敏感原文。`;
    suggestedAction = hasPrivacy
      ? '请删除个人手机号、证件号、银行卡或私下收款码后重新提交；顾客互动请统一使用店铺问答与扫码分享。'
      : hasProhibited
        ? '请下架违禁/烟酒药/三无相关商品，仅保留合法合规的市集手作或风味好物后重新提交。'
        : '请移除广告法极限词及医疗功效表述，点击「核对回填内容」可查看修改前后的文案。';
  } else if (hasPriceAnomaly) {
    decision = 'PRICE_ADJUST_NEEDED';
    autoExecuted = false;
    needsHumanReview = true;
    evidence.push(`识别品类：${category.label}（示例价带 ¥${category.priceBand[0]}–${category.priceBand[1]}）`);
    evidence.push(...pricingIssues.slice(0, 4));
    reasoning = `识别为「${category.label}」，但检测到 ${pricingIssues.length} 处异常定价或缺失单位问题，建议采纳市集合理区间后再上线。`;
    suggestedAction = '点击「核对回填内容」核对价格和规格，勾选后填入草稿，核对无误后即可上线。';
  } else if (menuGaps.length > 0) {
    decision = 'MENU_COMPLETION_SUGGESTED';
    autoExecuted = false;
    needsHumanReview = true;
    evidence.push(`识别品类：${category.label}（示例价带 ¥${category.priceBand[0]}–${category.priceBand[1]}）`);
    evidence.push(...menuGaps.slice(0, 4));
    reasoning = `识别为「${category.label}」，合规与价格正常，但菜单结构或出摊信息尚可补全以提升逛摊转化。`;
    suggestedAction = '点击「核对回填内容」检查现有商品，缺少的商品、地点和时段须自行补充。';
  } else {
    decision = 'SHOP_APPROVED';
    autoExecuted = true;
    needsHumanReview = false;
    const prices = draft.products.map((p) => p.price).filter((n) => Number.isFinite(n));
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    evidence.push(`识别品类：${category.label}，共 ${draft.products.length} 件商品，结构完整`);
    evidence.push(`价格分布 ¥${minP}–¥${maxP}，落于本店示例价带（¥${category.priceBand[0]}–${category.priceBand[1]}）`);
    evidence.push('未命中广告法极限词、医疗功效宣称、违禁品及隐私红线');
    reasoning = `识别为「${category.label}」，${draft.products.length} 件商品规格清晰、价格梯度合理且全部通过合规校验，可直接上线开摊。`;
    suggestedAction = '当前摊位信息已达上线标准，可直接点击「一键生成上线」并导出扫码分享海报。';
  }

  // 生成可供前端「核对回填内容」使用的安全推荐三句话
  // 可回填的仅为已登记商品。陈列示例、推测的地址和时段不进入草稿。
  const sanitizedWho = redactSensitive(inspect(draft.who || '').text).replace(/\[已脱敏[^\]]+\]/g, '').trim();
  const adoptedItems = suggestedItems
    .filter(x => x.status !== 'suggested_add' && x.name && Number.isFinite(x.suggested_price))
    .map(x => x.name + (x.spec ? '（'+x.spec+'）' : '') + x.suggested_price+'元');
  const sanitizedPlace = redactSensitive(inspect(draft.placeLine || [draft.location,draft.hours].filter(Boolean).join('，')).text)
    .replace(/\[已脱敏[^\]]+\]/g, '').trim();

  const inputSummary = hasPrivacy
    ? `检测到隐私敏感信息（已脱敏拦截，未保存原文 · 品类：${category.label}）`
    : redlineTriggered
      ? `检测到合规红线词（已脱敏拦截，未保存原文 · 品类：${category.label}）`
      : redactSensitive(draft.rawText).slice(0, 120);

  return {
    decision,
    verdict_label: VERDICT_LABELS[decision],
    confidence, coverage,
    reasoning: redactSensitive(reasoning),
    evidence: evidence.slice(0, 6).map(redactSensitive),
    risk_flags: dedupFlags.slice(0, 8),
    suggested_action: redactSensitive(suggestedAction),
    suggested_items: suggestedItems.slice(0, 6),
    auto_executed: autoExecuted,
    needs_human_review: needsHumanReview,
    category: {
      id: category.id,
      label: category.label,
      price_band: category.priceBand,
    },
    adopted_sentences: hasProhibited
      ? null
      : [
          sanitizedWho,
          adoptedItems.length===draft.products.length ? adoptedItems.join('，') : redactSensitive(inspect(draft.itemsLine || '').text),
          sanitizedPlace,
        ],
    shop_name: redactSensitive(inspect(draft.shopName).text || draft.shopName).slice(0, 30),
    input_summary: inputSummary,
    hard_override: hasPrivacy, // 含个人手机号/身份证/银行卡/收款码时零外发，确保绝对不向外部通道泄漏隐私
  };
}

export async function runShopJudge(payload, { existingShop = null, skipRemote = false } = {}) {
  const local = evaluateShopLocal(payload, existingShop);

  // 只向远端发送已脱敏且结构化的摘要，绝不发送隐私原文
  const safeInput = {
    shop_name: local.shop_name,
    category: local.category,
    summary: local.input_summary,
    items: local.suggested_items.map((x) => ({
      name: x.name,
      spec: x.spec,
      current_price: x.current_price,
      suggested_price: x.suggested_price,
      price_range: x.price_range,
      status: x.status,
    })),
  };

  const safeContext = {
    allowed_decisions: DECISIONS,
    local_decision: local.decision,
    local_risk_flags: local.risk_flags,
    rules: [
      '仅可从 SHOP_APPROVED | MENU_COMPLETION_SUGGESTED | PRICE_ADJUST_NEEDED | REDLINE_BLOCKED 中选择 decision',
      '模型只可维持或收紧合规/定价红线，绝不可将 REDLINE_BLOCKED 或 PRICE_ADJUST_NEEDED 放宽为 SHOP_APPROVED',
      '严格保护隐私，禁止复述任何个人手机号、身份证或收款码',
    ],
  };

  const rawResult = await judgeWithAI({
    orderId: '30',
    scenario: '巷口市集摊主开店品类识别、合规红线与定价区间裁决',
    input: safeInput,
    context: safeContext,
    fallbackJudge: () => local,
    skipRemote,
  });

  // 模型只可收紧、不可放宽本地红线与定价告警
  const remoteValid = DECISIONS.includes(rawResult.decision);
  const localSev = DECISION_SEVERITY[local.decision];
  const remoteSev = remoteValid ? DECISION_SEVERITY[rawResult.decision] : -1;

  let finalDecision = local.decision;
  let finalVerdictLabel = local.verdict_label;
  let finalReasoning = local.reasoning;
  let finalEvidence = local.evidence;
  let finalSuggestedAction = local.suggested_action;
  let finalRiskFlags = [...local.risk_flags];
  let finalConfidence = local.confidence;
  let finalAutoExecuted = local.auto_executed;
  let finalNeedsHumanReview = local.needs_human_review;

  const usedRemote = rawResult.model_source !== 'local-reasoning-engine' && !rawResult.fallback_used;

  if (usedRemote && remoteValid) {
    // 合并风险标签（只增不减）
    const extraFlags = Array.isArray(rawResult.risk_flags) ? rawResult.risk_flags.map(String) : [];
    finalRiskFlags = [...new Set([...local.risk_flags, ...extraFlags])].slice(0, 8);

    if (remoteSev >= localSev) {
      // 允许模型维持或进一步收紧结论
      finalDecision = rawResult.decision;
      finalVerdictLabel = VERDICT_LABELS[finalDecision];
      if (rawResult.reasoning) finalReasoning = redactSensitive(rawResult.reasoning);
      if (Array.isArray(rawResult.evidence) && rawResult.evidence.length) {
        finalEvidence = [...new Set([...local.evidence, ...rawResult.evidence.map(redactSensitive)])].slice(0, 6);
      }
      if (rawResult.suggested_action) finalSuggestedAction = redactSensitive(rawResult.suggested_action);
      if (Number.isFinite(rawResult.confidence)) finalConfidence = rawResult.confidence;
      if (finalDecision === 'REDLINE_BLOCKED') {
        finalAutoExecuted = true;
        finalNeedsHumanReview = true;
      } else if (finalDecision === 'PRICE_ADJUST_NEEDED' || finalDecision === 'MENU_COMPLETION_SUGGESTED') {
        finalAutoExecuted = false;
        finalNeedsHumanReview = true;
      } else {
        finalAutoExecuted = true;
        finalNeedsHumanReview = Boolean(rawResult.needs_human_review);
      }
    } else {
      // 模型企图放宽本地红线或定价告警：拒绝放宽，并显式记录护栏生效依据
      finalEvidence = [
        ...local.evidence.slice(0, 5),
        '合规护栏已阻止放宽本地硬规则裁决结论',
      ];
    }
  }

  return {
    ok: true,
    decision: finalDecision,
    verdict_label: finalVerdictLabel,
    confidence: Number(finalConfidence.toFixed(2)), coverage: local.coverage,
    reasoning: finalReasoning,
    evidence: finalEvidence,
    risk_flags: finalRiskFlags,
    suggested_action: finalSuggestedAction,
    suggested_items: local.suggested_items,
    auto_executed: finalAutoExecuted,
    needs_human_review: finalNeedsHumanReview,
    model_source: rawResult.model_source || 'local-reasoning-engine',
    latency_ms: Math.max(0, Number(rawResult.latency_ms) || 0),
    category: local.category,
    adopted_sentences: local.adopted_sentences,
    shop_name: local.shop_name,
    input_summary: local.input_summary,
  };
}

export function createJudgeStore(auditFile = null) {
  let state = { version: 1, seq: 0, records: [] };

  if (auditFile && existsSync(auditFile)) {
    try {
      const parsed = JSON.parse(readFileSync(auditFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.records)) {
        state = {
          version: 1,
          seq: Number(parsed.seq) || parsed.records.length,
          records: parsed.records.slice(0, 200),
        };
      }
    } catch {
      state = { version: 1, seq: 0, records: [] };
    }
  }

  function persist() {
    if (!auditFile) return;
    mkdirSync(dirname(auditFile), { recursive: true });
    const tmp = `${auditFile}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    renameSync(tmp, auditFile);
  }

  function recordJudgement(verdict, { shopSlug = '' } = {}) {
    const id = `J${String(++state.seq).padStart(4, '0')}`;
    const entry = {
      ok: true,
      id,
      created_at: new Date().toISOString(),
      shop_slug: shopSlug || '',
      shop_name: verdict.shop_name || '',
      category: verdict.category,
      decision: verdict.decision,
      ai_decision: verdict.decision,
      verdict_label: verdict.verdict_label,
      confidence: verdict.confidence, coverage: verdict.coverage,
      reasoning: verdict.reasoning,
      evidence: verdict.evidence,
      risk_flags: verdict.risk_flags,
      suggested_action: verdict.suggested_action,
      suggested_items: verdict.suggested_items,
      adopted_sentences: verdict.adopted_sentences,
      auto_executed: verdict.auto_executed,
      needs_human_review: verdict.needs_human_review,
      model_source: verdict.model_source,
      latency_ms: verdict.latency_ms,
      input_summary: verdict.input_summary,
      overridden: false,
      overrides: [],
    };
    state.records.unshift(entry);
    if (state.records.length > 200) state.records.length = 200;
    persist();
    return structuredClone(entry);
  }

  function overrideJudgement({ id, decision, reason, operator } = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw Object.assign(new Error('请提供需要覆写的裁决编号 id'), { statusCode: 400 });
    }
    if (!DECISIONS.includes(decision)) {
      throw Object.assign(new Error('覆写结论必须为 SHOP_APPROVED、MENU_COMPLETION_SUGGESTED、PRICE_ADJUST_NEEDED 或 REDLINE_BLOCKED'), { statusCode: 400 });
    }
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 2 || cleanReason.length > 160) {
      throw Object.assign(new Error('请填写 2 至 160 字的人工覆写理由'), { statusCode: 400 });
    }
    if (detectPrivacy(cleanReason).flags.length > 0) {
      throw Object.assign(new Error('覆写理由严禁包含个人手机号、证件号或收款码'), { statusCode: 422 });
    }
    const target = state.records.find((r) => r.id === id.trim());
    if (!target) {
      throw Object.assign(new Error('未找到对应的 AI 裁决记录'), { statusCode: 404 });
    }
    const opName = typeof operator === 'string' && operator.trim()
      ? redactSensitive(operator.trim()).slice(0, 32)
      : '摊主/督导（人工覆写）';
    const overrideLog = {
      at: new Date().toISOString(),
      from: target.decision,
      to: decision,
      reason: redactSensitive(cleanReason),
      operator: opName,
    };
    target.overrides = [...(target.overrides || []), overrideLog];
    target.decision = decision;
    target.verdict_label = `人工覆写：${VERDICT_LABELS[decision].replace('AI 裁决：', '')}`;
    target.overridden = true;
    target.needs_human_review = false;
    persist();
    return structuredClone(target);
  }

  function listJudgements({ shopSlug = '', limit = 30 } = {}) {
    const capped = Math.max(1, Math.min(100, Number(limit) || 30));
    const filtered = shopSlug
      ? state.records.filter((r) => r.shop_slug === shopSlug)
      : state.records;
    return structuredClone(filtered.slice(0, capped));
  }

  function stats() {
    const counts = {
      total: state.records.length,
      SHOP_APPROVED: 0,
      MENU_COMPLETION_SUGGESTED: 0,
      PRICE_ADJUST_NEEDED: 0,
      REDLINE_BLOCKED: 0,
      overridden: 0,
    };
    for (const r of state.records) {
      if (Object.hasOwn(counts, r.decision)) counts[r.decision]++;
      if (r.overridden) counts.overridden++;
    }
    return counts;
  }

  return { recordJudgement, overrideJudgement, listJudgements, stats };
}
