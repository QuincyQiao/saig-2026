/**
 * 多维情绪与议题分类器（陶仙居鱼籽炸酱面外卖场景）
 * 支持：好/中/差评三分类、反讽识别、多议题标注、菜品与细节提取、高风险预警分级
 */

export const TOPIC_CATALOG = [
  {
    id: 'delivery_time',
    label: '配送时长',
    keywords: ['等了一小时', '等了一个小时', '等了快一小时', '等了很久', '太慢', '超时', '迟到', '送得慢', '配送慢', '半天不送', '等得花都谢了', '准时', '很快', '送得快', '神速', '出餐快', '十几分钟', '二十分钟', '还没到', '晚了', '等了五十', '等了四十', '午高峰']
  },
  {
    id: 'noodle_texture',
    label: '面条口感',
    keywords: ['坨成一团', '坨成', '坨了', '成坨', '粘在一起', '结块', '像面饼', '面饼', '夹不散', '偏软', '有点软', '软趴趴', '太软', '太硬', '发硬', '夹生', '没煮熟', '筋道', '弹牙', '爽滑', '不坨', '根根分明', '口感好', '劲道', '软硬适中', '煮过头']
  },
  {
    id: 'packaging_spill',
    label: '包装洒漏',
    keywords: ['洒了', '洒得', '漏了', '漏汤', '漏油', '撒了', '撒了一袋', '满袋子', '袋子破', '盒子压扁', '盒盖开了', '没盖紧', '封口', '包装严实', '面酱分装', '分装', '汤面分离', '包装精致', '防漏', '洒了一半', '裹满酱']
  },
  {
    id: 'portion_taste',
    label: '份量口味',
    keywords: ['太咸', '偏咸', '齁咸', '咸得', '咸了', '偏淡', '没味道', '淡了', '太油', '油腻', '偏油', '太辣', '不够辣', '辣度刚好', '分量足', '份量足', '量很大', '管饱', '吃不完', '分量少', '份量少', '太少', '吃不饱', '缩水', '腥味', '有点腥', '发酸', '变味', '味道香', '香味', '好吃', '地道', '够味', '中规中矩', '一般般', '偏甜', '太甜']
  },
  {
    id: 'fish_roe_sauce',
    label: '鱼籽炸酱',
    keywords: ['鱼籽', '炸酱', '肉酱', '酱料', '爆珠', '颗颗分明', '咯吱', '脆脆的', '拌面酱', '酱给得多', '酱太少', '没几粒', '数得清', '肉沫', '酱香']
  },
  {
    id: 'missing_item',
    label: '少配菜/错漏',
    keywords: ['少放', '少给', '漏放', '没放', '没给', '忘了放', '忘放', '少了', '送错', '发错', '不对', '没配', '没筷子', '没餐具', '少一份', '少一个', '压根没放', '加钱.*没']
  },
  {
    id: 'food_temp',
    label: '餐品温度',
    keywords: ['凉透', '冰凉', '全凉了', '冷了', '不热', '温吞', '不够烫', '热乎', '滚烫', '热腾腾', '还烫嘴', '不够冰', '常温']
  },
  {
    id: 'service_packing',
    label: '出餐与服务',
    keywords: ['备注', '看备注', '不看备注', '无视备注', '出餐快', '出餐慢', '态度', '贴心', '细心', '小纸条', '纸巾', '餐具', '卡单']
  },
  {
    id: 'value_price',
    label: '性价比',
    keywords: ['性价比', '实惠', '划算', '便宜', '贵', '偏贵', '有点贵', '值这个价', '不值', '物有所值', '满减', '优惠券']
  },
  {
    id: 'hygiene_foreign',
    label: '食安卫生',
    keywords: ['头发', '异物', '虫', '拉肚子', '肚子疼', '不新鲜', '馊了', '发馊', '干净', '卫生', '塑料片', '蛋壳']
  }
];

const DISH_CATALOG = [
  '双倍鱼籽炸酱面',
  '招牌鱼籽炸酱面',
  '清汤鱼籽拌面',
  '鱼籽炸酱面',
  '老武汉炸酱热干面',
  '炸酱面',
  '热干面',
  '五香卤蛋',
  '卤蛋',
  '武汉糊米酒',
  '糊米酒',
  '冰镇酸梅汤',
  '酸梅汤',
  '爽口泡萝卜',
  '酸萝卜',
  '泡萝卜',
  '凉拌海带丝',
  '海带丝',
  '油泼辣子',
  '煎蛋',
  '卤豆干',
  '绿豆汤',
  '脆骨丸子汤',
  '紫菜蛋花汤'
];

// 强差评信号（一票定性或极高负向权重）
const SEVERE_NEGATIVE_PATTERNS = [
  /坨成一团|像一块?面饼|夹起来一坨|整碗粘成|咬不动|夹生|没煮熟/,
  /洒得满袋|满袋子都是|洒了一大半|全洒了|洒了一袋|袋子破了.*洒|盒盖开了.*洒/,
  /压根没放|加了钱.*没(放|给)|少放了|漏放了|少给了一|没放(鱼籽|炸酱|卤蛋|泡萝卜|酸萝卜|面)|送错了|发错了/,
  /等了一小时|等了一个小时|等了快一小时|等了五十多分钟|超时快一小时|凉透了|全凉了|冰凉/,
  /踩大?雷|再也不点|不会再点|拉黑|差评|退钱|退款|难吃死了|实在吃不下|倒掉了|扔垃圾桶|吃了一口就扔/,
  /吃出.*(头发|异物|虫|塑料)|拉肚子|发馊|馊了|变质|有股腥臭/,
  /一个都没有|一份都没有|打电话.{0,6}没人接|看备注很难|明明备注.{0,12}结果/
];

// 反讽/明褒暗贬模式
const SARCASM_PATTERNS = [
  {
    regex: /面是不错.*(等了一小时|坨成|凉透|洒了|难吃|踩雷)/,
    reason: '先扬后抑反讽（前半句夸面，后半句指出严重超时/坨面）'
  },
  {
    regex: /[“"「](贴心|惊喜|感人|大方|不错|绝了|神速|专业|周到|实惠)[”"」]/,
    reason: '引号反话讽刺（正向词加引号配合负向事实）'
  },
  {
    regex: /(真会省|帮我省|帮我拌好了|吃了个寂寞|数得清|数都数得过来|用放大镜找|开盲盒)/,
    reason: '调侃式反讽（以反话抱怨份量不足/洒漏/错漏）'
  },
  {
    regex: /(好评给骑手|五星给骑手|星给骑手|辛苦骑手).*(面|吃不下|难吃|坨|咸|少|洒|凉)/,
    reason: '夸骑手贬餐品（实质是对菜品/出餐的严厉差评）'
  },
  {
    regex: /(谢谢老板|多谢老板|感谢老板).*(提醒我|让我|帮我减肥|省钱|长记性|不放)/,
    reason: '反语致谢（借感谢表达强烈不满）'
  },
  {
    regex: /(厉害了|也是一种本事|也是本事|佩服佩服|服了|真有你的).*(坨|凉|咸|洒|少|慢|腥|没放)|(坨|凉|咸|洒|少|慢|腥|没放).*(厉害了|也是一种本事|也是本事|佩服佩服|真有你的)/,
    reason: '夸张赞叹式反讽（用“厉害/本事”嘲讽出品问题）'
  },
  {
    regex: /(建议改名|改名叫|不如叫)/,
    reason: '改名调侃式反讽（暗指招牌名不副实）'
  },
  {
    regex: /(我数了|数了.{0,2}遍|一共[一二三四五六七八九十\d]{1,2}粒)/,
    reason: '数粒调侃式反讽（暗指用料份量严重不足）'
  }
];

// 正向词汇
const POSITIVE_TERMS = [
  { w: '超好吃', s: 2.6 }, { w: '太香了', s: 2.5 }, { w: '巨好吃', s: 2.6 },
  { w: '回购', s: 2.4 }, { w: '无限回购', s: 2.8 }, { w: '常客', s: 2.0 },
  { w: '老顾客', s: 2.0 }, { w: '爆赞', s: 2.5 }, { w: '绝绝子', s: 2.4 },
  { w: '推荐', s: 1.8 }, { w: '强烈推荐', s: 2.5 }, { w: '满意', s: 2.0 },
  { w: '非常满意', s: 2.6 }, { w: '很满意', s: 2.3 }, { w: '好吃', s: 2.0 },
  { w: '很香', s: 2.0 }, { w: '真香', s: 2.0 }, { w: '香迷糊', s: 2.4 },
  { w: '颗颗分明', s: 2.2 }, { w: '咯吱', s: 1.8 }, { w: '爆珠', s: 1.8 },
  { w: '筋道', s: 1.9 }, { w: '劲道', s: 1.9 }, { w: '爽滑', s: 1.8 },
  { w: '根根分明', s: 2.0 }, { w: '一点都不坨', s: 2.4 }, { w: '没坨', s: 1.8 },
  { w: '面酱分装', s: 1.8 }, { w: '包装严实', s: 1.8 }, { w: '一点没洒', s: 2.0 },
  { w: '分量足', s: 2.1 }, { w: '份量足', s: 2.1 }, { w: '量很足', s: 2.1 },
  { w: '给得大方', s: 2.2 }, { w: '出餐快', s: 1.8 }, { w: '送得快', s: 1.8 },
  { w: '热乎', s: 1.8 }, { w: '热腾腾', s: 2.0 }, { w: '暖心', s: 2.0 },
  { w: '贴心', s: 1.8 }, { w: '入味', s: 1.8 }, { w: '爽脆', s: 1.8 },
  { w: '解腻', s: 1.7 }, { w: '惊艳', s: 2.3 }, { w: '地道', s: 2.0 },
  { w: '爱吃', s: 2.0 }, { w: '光盘', s: 2.2 }, { w: '还会点', s: 2.2 },
  { w: '下次还点', s: 2.3 }, { w: '五星', s: 2.0 }, { w: '好评', s: 1.6 },
  { w: '不错', s: 1.3 }, { w: '挺好', s: 1.4 }, { w: '很赞', s: 2.1 },
  { w: '满分', s: 2.3 }, { w: '靠谱', s: 1.8 }, { w: '宝藏小店', s: 2.4 },
  { w: '准时', s: 1.5 }, { w: '够味', s: 1.8 }, { w: '不咸不淡', s: 2.0 },
  { w: '刚好', s: 1.5 }, { w: '实惠', s: 1.7 }, { w: '划算', s: 1.7 },
  { w: '满嘴留香', s: 2.2 }, { w: '开胃', s: 1.8 }, { w: '安利', s: 2.0 },
  { w: '脆生生', s: 1.7 }, { w: '鲜香', s: 1.9 }, { w: '香浓', s: 1.9 },
  { w: '酱香浓郁', s: 2.1 }, { w: '浓郁', s: 1.5 }, { w: '过瘾', s: 2.0 },
  { w: '治愈', s: 1.9 }, { w: '闭眼冲', s: 2.3 }, { w: '香得不行', s: 2.2 },
  { w: '放心吃', s: 1.8 }, { w: '品控稳定', s: 2.1 }, { w: '有食欲', s: 1.9 },
  { w: '下饭', s: 1.8 }, { w: '绝了', s: 2.0 }, { w: '量也足', s: 1.8 }, { w: '量足', s: 1.8 },
  { w: '觉得值', s: 1.8 }, { w: '很值', s: 1.8 }, { w: '给得很大方', s: 2.2 }, { w: '干干净净', s: 1.6 },
  { w: '谢谢老板', s: 1.2 }, { w: '挺正', s: 1.2 }, { w: '味道正', s: 1.5 }, { w: '细节到位', s: 2.0 },
  { w: '照做了', s: 1.5 }, { w: '会回购', s: 2.3 }, { w: '再来', s: 1.6 }, { w: '还来', s: 1.6 }
];

// 轻中度负向/改进建议词汇（单独出现时倾向中评，叠加或严重时转差评）
const MILD_NEGATIVE_TERMS = [
  { w: '略微偏咸', s: -1.1 }, { w: '稍微偏咸', s: -1.1 }, { w: '有点偏咸', s: -1.2 },
  { w: '偏咸一点', s: -1.1 }, { w: '略咸', s: -1.1 }, { w: '偏咸', s: -1.4 },
  { w: '略淡', s: -1.1 }, { w: '偏淡', s: -1.3 }, { w: '稍微淡', s: -1.1 },
  { w: '有点软', s: -1.1 }, { w: '偏软', s: -1.2 }, { w: '稍微软', s: -1.0 },
  { w: '略油', s: -1.1 }, { w: '偏油', s: -1.3 }, { w: '有点油', s: -1.2 },
  { w: '不够辣', s: -0.9 }, { w: '不够冰', s: -1.0 }, { w: '不够烫', s: -1.1 },
  { w: '温温的', s: -1.0 }, { w: '微温', s: -1.0 }, { w: '偏甜', s: -1.0 },
  { w: '略慢', s: -1.1 }, { w: '稍微慢', s: -1.0 }, { w: '等了半小时', s: -1.0 },
  { w: '午高峰慢', s: -1.0 }, { w: '有点贵', s: -1.0 }, { w: '偏贵', s: -1.1 },
  { w: '中规中矩', s: -0.6 }, { w: '一般般', s: -1.2 }, { w: '还行吧', s: -0.4 },
  { w: '不算惊艳', s: -0.7 }, { w: '美中不足', s: -1.0 }, { w: '要是能', s: -0.5 },
  { w: '建议', s: -0.5 }, { w: '希望下次', s: -0.6 }, { w: '下次备注', s: -0.4 },
  { w: '少了一点', s: -1.0 }, { w: '不太够吃', s: -1.0 }, { w: '稍微少', s: -1.1 },
  { w: '偏辣', s: -1.0 }, { w: '有点辣', s: -0.9 }, { w: '凑合', s: -0.8 }, { w: '说不上', s: -0.6 },
  { w: '少一点', s: -0.9 }, { w: '有点慢', s: -1.0 }, { w: '费劲', s: -0.9 }
];

// 强烈负向词汇
const STRONG_NEGATIVE_TERMS = [
  { w: '太咸', s: -2.8 }, { w: '齁咸', s: -3.2 }, { w: '咸死', s: -3.2 },
  { w: '难吃', s: -3.5 }, { w: '不好吃', s: -2.8 }, { w: '吃不下', s: -3.5 },
  { w: '坨了', s: -2.8 }, { w: '坨成', s: -3.6 }, { w: '结块', s: -2.8 },
  { w: '夹生', s: -3.4 }, { w: '没煮熟', s: -3.4 }, { w: '洒了', s: -2.9 },
  { w: '漏了', s: -2.6 }, { w: '漏汤', s: -2.8 }, { w: '满袋子', s: -3.4 },
  { w: '凉透', s: -3.4 }, { w: '冰凉', s: -3.0 }, { w: '全凉了', s: -3.2 },
  { w: '等了一小时', s: -3.5 }, { w: '超时', s: -2.5 }, { w: '太慢了', s: -2.6 },
  { w: '少放了', s: -2.9 }, { w: '漏放', s: -3.0 }, { w: '没放', s: -2.9 },
  { w: '没给', s: -2.8 }, { w: '送错', s: -3.4 }, { w: '发错', s: -3.4 },
  { w: '不看备注', s: -2.8 }, { w: '无视备注', s: -3.0 }, { w: '腥味重', s: -3.0 },
  { w: '很腥', s: -2.9 }, { w: '发酸', s: -3.2 }, { w: '馊了', s: -4.0 },
  { w: '头发', s: -4.0 }, { w: '异物', s: -4.0 }, { w: '拉肚子', s: -4.2 },
  { w: '踩雷', s: -3.6 }, { w: '失望', s: -2.5 }, { w: '非常失望', s: -3.4 },
  { w: '差评', s: -3.8 }, { w: '不会再点', s: -3.6 }, { w: '再也不', s: -3.6 },
  { w: '退钱', s: -3.8 }, { w: '敷衍', s: -2.8 }, { w: '缩水', s: -2.7 },
  { w: '太油腻', s: -2.6 }, { w: '吃了个寂寞', s: -3.4 }, { w: '没筷子', s: -2.2 },
  { w: '少给', s: -2.8 }, { w: '压扁', s: -2.6 }, { w: '软烂', s: -2.7 },
  { w: '一个都没有', s: -3.2 }, { w: '一份都没有', s: -3.2 }, { w: '没人接', s: -2.6 },
  { w: '很难吗', s: -2.8 }, { w: '体验很差', s: -3.2 }, { w: '很差', s: -2.8 }, { w: '太差', s: -3.0 },
  { w: '恶心', s: -3.4 }, { w: '肚子疼', s: -4.0 }, { w: '不新鲜', s: -3.4 }, { w: '后悔', s: -2.6 },
  { w: '退款', s: -3.4 }, { w: '坑人', s: -3.4 }, { w: '智商税', s: -3.2 }
];

// 否定词反转保护（如“不咸”“一点不油”“没有洒”“没坨”）
const NEGATED_NEGATIVE_PATTERNS = [
  { regex: /(一点都不|一点不|并不|完全不|不算|毫不|挺不|绝不)?(不咸|不腻|不油|不坨|没坨|没有坨|没洒|没有洒|不慢|不腥|一点不腥|没有腥味|不贵|不硬|不软不硬|不难吃)/g, bonus: 1.8 }
];

const CONTRAST_SPLIT_REGEX = /(?:但是|不过|就是|可惜|只是|唯独|然而|偏偏|结果|美中不足的是|美中不足|唯一缺点是|唯一不足|问题在于|无奈|居然|竟然)/;

const SORTED_STRONG_NEG = [...STRONG_NEGATIVE_TERMS].sort((a, b) => b.w.length - a.w.length);
const SORTED_MILD_NEG = [...MILD_NEGATIVE_TERMS].sort((a, b) => b.w.length - a.w.length);
const SORTED_POS = [...POSITIVE_TERMS].sort((a, b) => b.w.length - a.w.length);

function scoreClause(clause) {
  let pos = 0;
  let mildNeg = 0;
  let strongNeg = 0;

  // 先处理否定反转（避免“不咸”“没坨”“没洒”被算成负向）
  let working = clause;
  for (const np of NEGATED_NEGATIVE_PATTERNS) {
    const matches = working.match(np.regex);
    if (matches) {
      pos += matches.length * np.bonus;
      working = working.replace(np.regex, ' ');
    }
  }

  // 按词长从长到短匹配并消费，避免重叠子串（如“略微偏咸一点”同时命中“偏咸”）重复计分
  let negScan = working;
  for (const item of SORTED_STRONG_NEG) {
    if (negScan.includes(item.w)) {
      strongNeg += item.s;
      negScan = negScan.split(item.w).join(' ');
    }
  }
  for (const item of SORTED_MILD_NEG) {
    if (negScan.includes(item.w)) {
      mildNeg += item.s;
      negScan = negScan.split(item.w).join(' ');
    }
  }

  let posScan = working;
  for (const item of SORTED_POS) {
    if (posScan.includes(item.w)) {
      pos += item.s;
      posScan = posScan.split(item.w).join(' ');
    }
  }

  return { pos, mildNeg, strongNeg };
}

export function extractTopics(text) {
  const matched = [];
  for (const topic of TOPIC_CATALOG) {
    const hit = topic.keywords.some((kw) => {
      if (kw.includes('.*')) {
        return new RegExp(kw).test(text);
      }
      return text.includes(kw);
    });
    if (hit) {
      matched.push({ id: topic.id, label: topic.label });
    }
  }
  if (matched.length === 0) {
    matched.push({ id: 'portion_taste', label: '份量口味' });
  }
  return matched;
}

export function extractDishes(text) {
  const dishes = [];
  for (const dish of DISH_CATALOG) {
    if (text.includes(dish)) {
      // 避免子串重复（如已匹配“双倍鱼籽炸酱面”不再加“鱼籽炸酱面”和“炸酱面”）
      const covered = dishes.some((existing) => existing.includes(dish));
      if (!covered) dishes.push(dish);
    }
  }
  return dishes.length > 0 ? dishes : ['招牌鱼籽炸酱面'];
}

export function extractReviewDetails(text) {
  const details = {
    flavorIssue: null,
    textureIssue: null,
    deliveryIssue: null,
    packagingIssue: null,
    tempIssue: null,
    missingItems: [],
    hygieneIssue: false,
    priceNote: false,
    positiveHighlights: []
  };

  // 口味细节（先避开“不咸/不油/不腥”）
  if (/(?<!不|没)(太咸|偏咸|齁咸|略咸|咸了|咸得|又咸|咸死|很咸)/.test(text)) details.flavorIssue = 'too_salty';
  else if (/(偏淡|略淡|没味道|淡了|不够咸)/.test(text)) details.flavorIssue = 'too_bland';
  else if (/(?<!不|没)(太油|偏油|油腻|略油|有点油)/.test(text)) details.flavorIssue = 'too_oily';
  else if (/(太辣|辣得受不了|偏辣)/.test(text)) details.flavorIssue = 'too_spicy';
  else if (/(不够辣|微辣都不算|辣味不够)/.test(text)) details.flavorIssue = 'not_spicy_enough';
  else if (/(?<!不|没有)(腥味|有点腥|很腥)/.test(text)) details.flavorIssue = 'fishy';
  else if (/(太甜|偏甜)/.test(text)) details.flavorIssue = 'too_sweet';

  // 面条口感细节
  if (/(?<!不|没|没有)(坨成|坨了|坨得|全坨|又坨|成坨|结块|粘在一起|面饼)/.test(text)) details.textureIssue = 'clumpy';
  else if (/(夹生|没煮熟|太硬|发硬)/.test(text)) details.textureIssue = 'too_hard';
  else if (/(偏软|有点软|太软|软趴趴|软烂|煮过头)/.test(text)) details.textureIssue = 'too_soft';

  // 配送时长
  if (/(等了一小时|等了一个小时|等了快一小时|一个半小时|超时|等了五十|等了四十|四十多分钟|太慢|半天不送|卡单)/.test(text)) {
    details.deliveryIssue = 'severe_delay';
  } else if (/(略慢|稍微慢|午高峰|等了半小时|有点慢)/.test(text)) {
    details.deliveryIssue = 'mild_delay';
  }

  // 包装洒漏
  if (/(?<!没|没有)(洒了|洒得|满袋子|漏汤|漏油|袋子破|盒盖开了|洒了一|撒了一|压扁|漏了)/.test(text)) {
    details.packagingIssue = 'spill_or_damaged';
  }

  // 温度
  if (/(凉透|冰凉|全凉了|冷了|又凉|凉了)/.test(text)) details.tempIssue = 'cold';
  else if (/(不够烫|温温的|微温|不热)/.test(text)) details.tempIssue = 'lukewarm';
  else if (/(不够冰|常温)/.test(text)) details.tempIssue = 'not_iced';

  // 少配菜/错漏
  // 只认“少放/漏/没放/忘”等明确缺漏动作，且不跨标点，避免把“比想象中少一点，炸酱…”误判为漏放
  const MISS = '(?:少放了?|少给了?|少了|漏放了?|漏了|没放|没给|没有放|没有给|忘了放|忘放|压根没放|没配)';
  const missingChecks = [
    { item: '五香卤蛋', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}卤蛋|卤蛋[^，。！？,.!?]{0,6}(一个都没有|漏放|没放|没给)`) },
    { item: '爽口泡萝卜', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}(酸萝卜|泡萝卜|萝卜)|(泡萝卜|酸萝卜)[^，。！？,.!?]{0,6}(压根没放|没放|没给)`) },
    { item: '鱼籽炸酱', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}(鱼籽|炸酱|酱料)|(炸酱|鱼籽)[^，。！？,.!?]{0,6}(压根没放|漏放|没放|没给)`) },
    { item: '冰镇酸梅汤', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}酸梅汤|酸梅汤[^，。！？,.!?]{0,4}(没给|没放)`) },
    { item: '武汉糊米酒', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}(糊米酒|米酒)`) },
    { item: '凉拌海带丝', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}海带`) },
    { item: '卤豆干', re: /(卤豆干|豆干)[^，。！？,.!?]{0,4}(忘了放|没放|没给)/ },
    { item: '餐具筷子', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}(筷子|勺子|餐具)|没(给|放)?筷子|筷子也没`) },
    { item: '辣椒油/醋', re: new RegExp(`${MISS}[^，。！？,.!?]{0,6}(辣子|辣椒|醋)`) }
  ];
  for (const mc of missingChecks) {
    if (mc.re.test(text)) details.missingItems.push(mc.item);
  }
  if (/(送错|发错)/.test(text)) details.missingItems.push('错单餐品');

  if (/(头发|异物|拉肚子|馊了|不新鲜|蛋壳|塑料)/.test(text)) {
    details.hygieneIssue = true;
  }

  if (/(偏贵|有点贵|不便宜|性价比)/.test(text)) {
    details.priceNote = true;
  }

  // 正向亮点提取
  if (/(鱼籽.{0,6}(多|足|满|爆|脆|颗颗|大方)|咯吱)/.test(text)) details.positiveHighlights.push('fish_roe_generous');
  if (/(分装|汤面分离|一点没洒|包装严实|防漏)/.test(text)) details.positiveHighlights.push('good_packing');
  if (/(筋道|劲道|爽滑|不坨|没坨|根根分明)/.test(text)) details.positiveHighlights.push('good_texture');
  if (/(出餐快|送得快|准时|神速|很快)/.test(text)) details.positiveHighlights.push('fast_delivery');
  if (/(热乎|热腾腾|烫嘴)/.test(text)) details.positiveHighlights.push('hot_fresh');
  if (/(泡萝卜|酸萝卜|海带丝|卤蛋|糊米酒|酸梅汤).{0,8}(好吃|爽脆|解腻|入味|好喝|绝)/.test(text)) {
    details.positiveHighlights.push('great_sides');
  }
  if (/(分量足|份量足|管饱|量很足|量也足|吃不完)/.test(text)) details.positiveHighlights.push('generous_portion');
  if (/(觉得值|很值|划算|实惠|性价比高)/.test(text)) details.positiveHighlights.push('good_value');
  if (/(回购|常客|老顾客|天天吃|每周都点|办公室)/.test(text)) details.positiveHighlights.push('repeat_customer');

  return details;
}

/**
 * 多维度拆解：把一条评价拆到「菜品口味 / 面条口感 / 配送时效 / 包装 / 错漏 / 服务备注 / 食安 / 价格」各维度，
 * 每个维度给出 positive | negative 与证据短语，供回复引擎逐条回应、供台账复盘统计。
 */
const ASPECT_RULES = [
  { id: 'taste', label: '口味', neg: /(?<!不)(太咸|偏咸|齁咸|咸死|咸得|略咸|又咸|偏淡|略淡|没味道|(?<!不想吃)太油|偏油|油腻|有点油|(?<!没有|不)腥味|很腥|发酸|偏甜|太甜|偏辣|太辣|不够辣|难吃|不好吃)/, pos: /(好吃|很香|真香|香得|酱香|鲜香|够味|地道|入味|不咸不淡|香浓|满嘴留香|下饭|开胃|绝了|味道正|挺正|爽口|爽脆)/ },
  { id: 'noodle', label: '面条', neg: /(?<!不|没|没有)(坨成|坨了|坨得|全坨|又坨|成坨|结块|面饼|夹生|没煮熟|太硬|偏软|有点软|太软|软烂|煮过头|软了点)/, pos: /(筋道|劲道|爽滑|弹牙|根根分明|不坨|没坨|软硬适中|不软不硬)/ },
  { id: 'fish_roe', label: '鱼籽炸酱', neg: /(鱼籽[^，。！]{0,8}(少|没几粒|数得清|(?<!不|没有)腥)|数得清|没几粒|一共[一二三四五六七八九十\d]{1,2}粒|炸酱[^，。！]{0,6}(稀|少|没放|漏放))/, pos: /(鱼籽[^，。！]{0,8}(足|多|大方|脆|爆|厚)|咯吱|爆珠|颗颗分明|一口一个爆)/ },
  { id: 'delivery', label: '配送时效', neg: /(等了一小时|等了一个小时|等了快一小时|一个半小时|超时|太慢|略慢|有点慢|稍微慢|等了半小时|等了四十|等了五十|卡单|下午茶)/, pos: /(送得快|出餐快|准时|神速|很快|十几分钟|十五分钟|二十分钟就)/ },
  { id: 'temperature', label: '温度', neg: /(凉透|冰凉|全凉了|冷了|温温的|微温|不够烫|不够冰|常温|又凉)/, pos: /(热乎|热腾腾|烫嘴|冒热气)/ },
  { id: 'packaging', label: '包装', neg: /(?<!没|没有|一点)(洒了|洒得|满袋子|漏汤|漏油|漏了|袋子破|盒盖开了|没扣紧|没盖紧|压扁|渗了|渗油|泡软)/, pos: /(包装严实|分装|汤面分离|一点没洒|没漏|防漏|包装很用心)/ },
  { id: 'accuracy', label: '错漏', neg: /(少放(?!点|一点|些)|漏放|没放|没给|忘了放|压根没放|送错|发错|一个都没有|没筷子|筷子也没)/, pos: null },
  { id: 'service', label: '备注与服务', neg: /(不看备注|无视备注|看备注很难|明明备注|没人接|态度差|敷衍)/, pos: /((?<!不)看备注(?!很难)|照做了|贴心|小提示|手写|细心|细节到位|老板人也好)/ },
  { id: 'hygiene', label: '食安', neg: /(头发|异物|虫|塑料|拉肚子|肚子疼|不新鲜|馊|变质|蛋壳)/, pos: /(干净卫生|很干净)/ },
  { id: 'price', label: '价格份量', neg: /(偏贵|有点贵|太贵|不值|缩水|分量少|份量少|太少|不太够吃|少了一点|少了点|稍微少)/, pos: /(实惠|划算|性价比高|觉得值|很值|分量足|份量足|管饱|量很足|量足|量也足)/ }
];

function clauseAround(text, regex) {
  const m = text.match(regex);
  if (!m) return '';
  const clauses = text.split(/[，。！？,.!?；;\n]/);
  let offset = 0;
  for (const c of clauses) {
    if (m.index >= offset && m.index < offset + c.length + 1) {
      const clean = c.trim();
      return clean.length > 18 ? `${clean.slice(0, 18)}…` : clean;
    }
    offset += c.length + 1;
  }
  return m[0];
}

export function extractAspects(text) {
  const t = String(text || '');
  // 正向判定前剔除：引号反话（“贴心”）与「一点筋道都没有」式否定，避免把反讽/否定当夸奖
  const posText = t
    .replace(/[“"「『][^”"」』]{1,8}[”"」』]/g, ' ')
    .replace(/[\u4e00-\u9fa5]{0,6}都没有/g, ' ')
    .replace(/说不上多?[\u4e00-\u9fa5]{1,3}/g, ' ')
    .replace(/不(好吃|香|地道|入味|筋道|划算|实惠)/g, ' ');
  const aspects = [];
  for (const rule of ASPECT_RULES) {
    const neg = rule.neg && rule.neg.test(t);
    const pos = rule.pos && rule.pos.test(posText);
    if (!neg && !pos) continue;
    aspects.push({
      id: rule.id,
      label: rule.label,
      polarity: neg && pos ? 'mixed' : neg ? 'negative' : 'positive',
      evidence: neg ? clauseAround(t, rule.neg) : clauseAround(posText, rule.pos)
    });
  }
  return aspects;
}

/**
 * 主分类函数
 */
export function classifyReview(content, rating = null) {
  const text = String(content || '').trim();
  const topics = extractTopics(text);
  const dishes = extractDishes(text);
  const details = extractReviewDetails(text);
  const aspects = extractAspects(text);

  // 1. 反讽检测
  let isSarcasm = false;
  let sarcasmReason = null;
  for (const sp of SARCASM_PATTERNS) {
    if (sp.regex.test(text)) {
      isSarcasm = true;
      sarcasmReason = sp.reason;
      break;
    }
  }

  // 2. 强差评规则检测
  const severeHits = SEVERE_NEGATIVE_PATTERNS.filter((re) => re.test(text)).length;

  // 3. 转折分句加权打分
  const hasContrast = CONTRAST_SPLIT_REGEX.test(text);
  let totalPos = 0;
  let totalMildNeg = 0;
  let totalStrongNeg = 0;

  if (hasContrast) {
    const parts = text.split(CONTRAST_SPLIT_REGEX);
    const before = scoreClause(parts[0] || '');
    const after = scoreClause(parts.slice(1).join(' '));
    // 转折后的语义权重更高
    totalPos = before.pos * 0.75 + after.pos * 1.4;
    totalMildNeg = before.mildNeg * 0.8 + after.mildNeg * 1.6;
    totalStrongNeg = before.strongNeg * 0.9 + after.strongNeg * 2.0;
  } else {
    const full = scoreClause(text);
    totalPos = full.pos;
    totalMildNeg = full.mildNeg;
    totalStrongNeg = full.strongNeg;
  }

  // 特殊中性句式识别（如“整体还行/中规中矩，就是稍微偏咸/有点软/不够冰”）
  const hasBalancedNeutralCue =
    /(整体|总体|味道).{0,6}(还行|可以|不错|一般|中规中矩|还可以|过得去)/.test(text) &&
    (hasContrast || totalMildNeg < 0 || /(建议|希望|美中不足|略|稍微|有点)/.test(text));

  // 如果存在份量极少反讽（如“鱼籽少得可怜/没几粒”）
  const severeScarcity = /(数得清|数都数得过来|没几粒|就几颗|少得可怜|吃了个寂寞)/.test(text);

  let sentiment = 'neutral';
  let score = totalPos + totalMildNeg + totalStrongNeg;
  let confidence = 0.82;

  if (isSarcasm || severeHits > 0 || severeScarcity || details.hygieneIssue) {
    sentiment = 'negative';
    score = Math.min(score, -4.0 - severeHits);
    confidence = Math.min(0.99, 0.9 + severeHits * 0.03 + (isSarcasm ? 0.04 : 0));
  } else if (totalStrongNeg <= -2.6) {
    // 若仅有单一轻微可原谅抱怨且整体肯定明显，归中评；否则归差评
    if (totalPos >= 2.2 && totalStrongNeg > -3.2 && !details.packagingIssue && details.missingItems.length === 0 && details.deliveryIssue !== 'severe_delay') {
      sentiment = 'neutral';
      confidence = 0.84;
    } else {
      sentiment = 'negative';
      confidence = Math.min(0.97, 0.86 + Math.abs(totalStrongNeg) * 0.02);
    }
  } else if (
    hasBalancedNeutralCue ||
    (totalPos > 0 && totalMildNeg <= -0.9) ||
    (totalMildNeg <= -1.0 && totalPos < 2.2) ||
    /(中规中矩|一般般|不算惊艳|还行吧|过得去|无功无过|凑合|说不上多|没有想象中)/.test(text)
  ) {
    sentiment = 'neutral';
    confidence = 0.87;
  } else if (totalPos >= 1.5 && totalMildNeg === 0 && totalStrongNeg === 0) {
    sentiment = 'positive';
    confidence = Math.min(0.98, 0.86 + totalPos * 0.025);
  } else if (score >= 1.2) {
    sentiment = 'positive';
    confidence = Math.min(0.95, 0.8 + score * 0.03);
  } else if (score <= -2.0) {
    sentiment = 'negative';
    confidence = Math.min(0.94, 0.82 + Math.abs(score) * 0.03);
  } else {
    // 若文本极短模糊，参考星级（但反讽/强差评已优先按文本判定）
    if (typeof rating === 'number') {
      if (rating >= 5) {
        sentiment = 'positive';
        confidence = 0.85;
      } else if (rating <= 2) {
        sentiment = 'negative';
        confidence = 0.88;
      } else {
        sentiment = 'neutral';
        confidence = 0.84;
      }
    } else {
      sentiment = score > 0.3 ? 'positive' : score < -0.6 ? 'negative' : 'neutral';
      confidence = 0.78;
    }
  }

  // 风险等级：差评均为高风险；中评若涉及洒漏/错漏/食安/长时间延误则为中风险，需置顶留意
  let riskLevel = 'low';
  if (sentiment === 'negative') {
    riskLevel = 'high';
  } else if (
    sentiment === 'neutral' &&
    (details.packagingIssue || details.missingItems.length > 0 || details.deliveryIssue === 'severe_delay' || details.tempIssue === 'cold')
  ) {
    riskLevel = 'medium';
  }

  const labelMap = {
    positive: '好评',
    neutral: '中评',
    negative: '差评'
  };

  return {
    sentiment,
    sentimentLabel: labelMap[sentiment],
    score: Number(score.toFixed(2)),
    confidence: Number(confidence.toFixed(2)),
    riskLevel,
    isSarcasm,
    sarcasmReason,
    topics,
    dishes,
    details,
    aspects
  };
}
