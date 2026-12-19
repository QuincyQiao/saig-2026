// 文案合规自检器：极限词 / 医疗功效词 / 假评价刷好评 / 明星肖像与他人作品
// 所有海报、菜单、小红书图文与正文在「保存」「渲染」「导出」三处强制校验，命中即拦截（HTTP 422）。

export const RULES = [
  {
    category: '极限词',
    law: '《广告法》第九条第三项：不得使用“国家级”“最高级”“最佳”等用语',
    words: [
      '最正宗', '正宗', '最好吃', '最好', '最佳', '最强', '最大', '最高', '最低', '最优', '最便宜', '最新鲜', '最地道', '最受欢迎', '最火',
      '第一', '首家', '首个', '首选', '唯一', '顶级', '顶尖', '极品', '极致', '绝对', '独家秘方', '独家配方', '独家', '秘方', '祖传', '秘制',
      '百年', '老字号', '国家级', '世界级', '全网', '全国', '全城', '全市', '全武汉', '王牌', '冠军', '销冠', '状元', '至尊', '无敌', '天花板', '遥遥领先',
      '史无前例', '前所未有', '万能', '必吃', '必点', '必打卡', 'no.1', 'no1', 'top1', 'top 1', 'number one', '100%', '百分百', '零添加', '纯天然',
    ],
    patterns: [{ re: /最[一-龥]/u, label: '最X（最高级用语）' }],
  },
  {
    category: '医疗/养生/功效词',
    law: '《广告法》第十七条、《食品安全法》第七十三条：普通食品不得宣称疾病预防、治疗功能或保健功效',
    words: [
      '养胃', '护胃', '暖胃', '健胃', '养生', '养颜', '美容', '降脂', '降血脂', '降压', '降血压', '降糖', '降血糖', '降三高', '三高', '抗衰', '抗衰老', '抗老',
      '延年益寿', '长寿', '排毒', '清肠', '减肥', '瘦身', '燃脂', '刮油', '补钙', '补血', '补气', '补肾', '壮阳', '滋补', '滋阴', '进补', '补脑', '益智',
      '提高免疫', '增强免疫', '免疫力', '防癌', '抗癌', '治疗', '治愈', '包治胃病', '包治百病', '治胃病', '治病', '祛病', '防病', '疗效', '药效', '功效', '保健', '调理', '助消化', '促消化', '开胃', '健脾',
      '清热', '去火', '降火', '祛湿', '去湿', '消暑', '解暑', '祛暑', '生津', '润肺', '止咳', '醒酒', '解酒', '安神', '助眠', '健康', '营养', '富含',
      '高蛋白', 'dha', '胶原蛋白', '药膳', '食疗', '偏方',
    ],
  },
  {
    category: '假评价/刷好评',
    law: '《反不正当竞争法》第八条、《电子商务法》第十七条：不得虚构交易、编造用户评价',
    words: [
      '好评', '五星', '5星', '刷单', '刷好评', '晒单返现', '返现', '好评返', '评价返', '顾客评价', '网友评价', '食客评价', '顾客说', '网友说', '食客说',
      '大家都说', '回头客都说', '好评如潮', '口碑爆棚', '万人推荐', '万人好评', '人气王', '人气第一', '销量', '月售', '已售', '评分', '推荐率', '排队王',
      '探店博主', '博主推荐', '亲测', '强烈推荐',
    ],
  },
  {
    category: '明星肖像/他人作品',
    law: '《民法典》第一千零一十九条肖像权、《著作权法》：不得未经许可使用他人肖像与作品',
    words: ['明星同款', '同款', '代言', '明星推荐', '网红同款', '某明星', '影帝', '影后', '歌手推荐', '剧照', '电影截图'],
  },
];

// 归一化：全角转半角、去空白与常见分隔符、小写 —— 防「最 正 宗」「第-一」等绕过
export function normalize(s) {
  return String(s)
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
    .toLowerCase()
    .replace(/[\s·•\-_*~|/\\.,，。、]+/g, (m, off, all) => {
      // 保留 no.1 / top 1 等英文模式所需的点和空格：仅在中文之间时剔除
      const prev = all[off - 1] || '', next = all[off + m.length] || '';
      return /[一-龥]/.test(prev) && /[一-龥]/.test(next) ? '' : m;
    });
}

export function checkText(str, where = '') {
  const hits = [];
  if (str == null) return hits;
  const raw = String(str);
  const norm = normalize(raw);
  const plain = raw.toLowerCase();
  for (const rule of RULES) {
    const seen = new Set();
    for (const w of rule.words) {
      if ((norm.includes(w) || plain.includes(w)) && ![...seen].some((s) => s.includes(w))) {
        seen.add(w);
        hits.push({ category: rule.category, word: w, law: rule.law, where, excerpt: excerpt(raw, w) });
      }
    }
    for (const p of rule.patterns || []) {
      const m = p.re.exec(norm);
      if (m && ![...seen].some((s) => s.includes(m[0]) || m[0].includes(s))) {
        hits.push({ category: rule.category, word: m[0], law: rule.law + `（${p.label}）`, where, excerpt: excerpt(raw, m[0]) });
      }
    }
  }
  return hits;
}
function excerpt(raw, w) {
  const i = raw.toLowerCase().indexOf(w[0]);
  return i < 0 ? raw.slice(0, 40) : raw.slice(Math.max(0, i - 10), i + w.length + 10);
}

// 深度扫描任意对象（文案 JSON），返回所有命中及路径
export function checkDeep(obj, base = '') {
  const hits = [];
  const visit = (v, p) => {
    if (v == null) return;
    if (typeof v === 'string') hits.push(...checkText(v, p));
    else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${p}[${i}]`));
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, p ? `${p}.${k}` : k);
  };
  visit(obj, base);
  return hits;
}

export class ComplianceError extends Error {
  constructor(hits) {
    super(`合规拦截：命中 ${hits.length} 处违禁表述（${[...new Set(hits.map((h) => h.word))].join('、')}）`);
    this.status = 422;
    this.hits = hits;
  }
}
export function assertCompliant(objOrText, base = '') {
  const hits = typeof objOrText === 'string' ? checkText(objOrText, base) : checkDeep(objOrText, base);
  if (hits.length) throw new ComplianceError(hits);
  return true;
}

// 作品原创性：SVG 不得引用外部图片/位图/外链字体
export function checkOriginalSVG(svg) {
  const issues = [];
  if (/<image\b/i.test(svg)) issues.push('含 <image> 位图引用');
  if (/data:image\//i.test(svg)) issues.push('含内嵌位图');
  if (/@import|@font-face|url\(\s*['"]?https?:/i.test(svg)) issues.push('含外链字体/样式');
  const hrefs = svg.match(/(?:xlink:)?href="([^"]+)"/g) || [];
  for (const h of hrefs) if (!/href="#/.test(h)) issues.push('含外部链接 ' + h);
  if (!svg.includes('原创矢量声明')) issues.push('缺少原创矢量声明');
  return issues;
}
