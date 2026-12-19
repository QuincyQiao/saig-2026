// 红线守卫：极限词 / 功效说法 / 假评价话术。前后端共用（浏览器经 /lib/redline.mjs 加载）。
// 规则：词与词之间允许夹空格、标点、零宽字符（如「最 正-宗」「第　一」），全角半角都能识别。

const SEP = '[\\s\\p{P}\\p{S}\\u200b-\\u200d\\ufeff]*';

function wordRe(word) {
  const chars = Array.from(word).map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return chars.join(SEP);
}

// 极限词（广告法第九条一类绝对化用语）
const EXTREME = [
  '最正宗', '正宗第一', '全武汉最好吃', '全武汉第一', '全国第一', '全市第一', '第一', '顶级', '绝无仅有',
  '独一无二', '独家秘方', '唯一', '最好吃', '最好', '最佳', '最优', '最强', '最棒', '最地道', '最美味',
  '最受欢迎', '最火', '最便宜', '最低价', '最新鲜', '最高级', '最大', '最香', '最鲜', '天花板', '极品',
  '极致', '首选', '首家', '冠军', '王牌', '国家级', '世界级', '史上', '万能', '百分百', '100%', '无敌',
  '神级', '全网', '销量冠军', '遥遥领先', '老字号',
];
// 功效类说法（普通食品不得宣传保健、治疗功能）
const EFFICACY = [
  '滋补', '养生', '养生治病', '健脾', '养胃', '暖胃', '护胃', '治胃病', '治病', '治愈', '防病', '祛病',
  '降三高', '降血压', '降血糖', '降血脂', '降压', '降糖', '降脂', '降酸',
  '润肺', '祛湿', '去湿', '排毒', '清热解毒', '清热', '去火', '降火', '败火', '消暑', '解暑', '开胃',
  '助消化', '美容', '养颜', '补钙', '补血', '补气', '补肾', '壮阳', '减肥', '瘦身', '刮油', '增强免疫',
  '提高免疫', '免疫力', '抗衰', '抗癌', '防癌', '抗病毒', '消炎', '延年益寿', '长寿', '安神', '助眠',
  '治疗', '根治', '疗效', '药膳', '食疗', '保健', '调理', '活血', '护肝', '养肝', '益气', '强身',
];
// 假评价、刷好评话术
const FAKE_REVIEW = [
  '好评如潮', '五星好评', '好评返现', '晒图返现', '刷单', '刷好评', '万人推荐', '回头客都说', '吃过的都说',
  '人气王', '网红爆款', '爆款', '顾客评价', '食客评价',
];
// 额外形态：第1 / NO.1 / Top1 / 月售1000 / 已售3万份
const EXTRA = [
  { re: '第' + SEP + '[1１壹]', category: 'extreme', word: '第1' },
  { re: 'n' + SEP + 'o' + SEP + '[1１]', category: 'extreme', word: 'NO.1' },
  { re: 't' + SEP + 'o' + SEP + 'p' + SEP + '[1１]', category: 'extreme', word: 'TOP1' },
  { re: '月' + SEP + '售' + SEP + '[0-9０-９一二三四五六七八九十百千万]', category: 'fake', word: '月售' },
  { re: '已' + SEP + '售' + SEP + '[0-9０-９一二三四五六七八九十百千万]', category: 'fake', word: '已售N份' },
];

const CATEGORY_LABEL = { extreme: '极限词', efficacy: '功效说法', fake: '假评价话术' };

function build() {
  const rules = [];
  const add = (list, category) => {
    // 长词优先，避免「全武汉第一」只命中「第一」
    for (const w of [...list].sort((a, b) => b.length - a.length)) rules.push({ word: w, category, re: wordRe(w) });
  };
  add(EXTREME, 'extreme');
  add(EFFICACY, 'efficacy');
  add(FAKE_REVIEW, 'fake');
  for (const r of EXTRA) rules.push(r);
  return rules.map((r) => ({ ...r, regex: new RegExp(r.re, 'giu') }));
}
const RULES = build();

export const REDLINE_WORDS = {
  extreme: [...EXTREME],
  efficacy: [...EFFICACY],
  fake: [...FAKE_REVIEW],
};

function toHalfWidth(s) {
  return String(s ?? '').replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ');
}

/**
 * sanitizeCopy(text) → { ok, text, clean, hits:[{word, match, category, label}], message }
 * ok=false 表示命中红线；clean 为删去违规词后的文案（仅供参考，后台保存仍会被拒，需店主改写）。
 */
export function sanitizeCopy(text) {
  const original = String(text ?? '');
  const norm = toHalfWidth(original);
  const hits = [];
  const ranges = [];
  for (const r of RULES) {
    r.regex.lastIndex = 0;
    let m;
    while ((m = r.regex.exec(norm))) {
      const start = m.index;
      const end = start + m[0].length;
      if (m[0].length === 0) { r.regex.lastIndex++; continue; }
      if (ranges.some(([a, b]) => start < b && end > a)) continue; // 已被更长的词覆盖
      ranges.push([start, end]);
      hits.push({ word: r.word, match: original.slice(start, end), category: r.category, label: CATEGORY_LABEL[r.category] });
    }
  }
  if (!hits.length) return { ok: true, text: original, clean: original, hits: [], message: '' };
  ranges.sort((a, b) => b[0] - a[0]);
  let clean = original;
  for (const [a, b] of ranges) clean = clean.slice(0, a) + clean.slice(b);
  clean = clean.replace(/[，,、]{2,}/g, '，').replace(/\s{2,}/g, ' ').replace(/^[，,、\s]+|[，,、\s]+$/g, '');
  const uniq = [...new Map(hits.map((h) => [h.word, h])).values()];
  const message = '文案含' + uniq.map((h) => `${h.label}「${h.match}」`).join('、') + '，按陶仙居红线不能使用，请改成口味、做法或食材的客观描述。';
  return { ok: false, text: original, clean, hits: uniq, message };
}

/** 递归检查对象里所有字符串，返回全部命中（测试与服务端兜底使用） */
export function scanDeep(value, path = '$') {
  const out = [];
  if (typeof value === 'string') {
    const r = sanitizeCopy(value);
    if (!r.ok) out.push({ path, hits: r.hits });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => out.push(...scanDeep(v, `${path}[${i}]`)));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) out.push(...scanDeep(v, `${path}.${k}`));
  }
  return out;
}
