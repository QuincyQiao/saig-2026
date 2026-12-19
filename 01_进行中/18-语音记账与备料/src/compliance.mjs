// Red-line content compliance guard for 陶仙居鱼籽炸酱面 (#18)
// Blocks extreme superlatives, medical/health/efficacy claims, and fake-review wording.

export const PROHIBITED_RULES = [
  {
    category: 'extreme_superlative',
    label: '极限宣传词',
    terms: [
      '最正宗',
      '全网第一',
      '武汉第一',
      '行业第一',
      '销量第一',
      '第一名',
      '第一品牌',
      '第一家',
      '第一',
      '顶级',
      '独家配方',
      '绝无仅有',
      '史上最',
      '最好吃',
      '唯一正宗',
      '天花板级',
      '国家级',
      '极品'
    ]
  },
  {
    category: 'medical_efficacy',
    label: '医疗与养生功效词',
    terms: [
      '养生',
      '功效',
      '治病',
      '疗效',
      '药用',
      '食疗',
      '健脾',
      '养胃',
      '补肾',
      '排毒',
      '降血压',
      '降血脂',
      '降血糖',
      '增强免疫',
      '延年益寿',
      '抗衰老',
      '抗癌',
      '防癌',
      '美容养颜',
      '强身健体',
      '保健作用',
      '调理肠胃',
      '去湿气'
    ]
  },
  {
    category: 'fake_review',
    label: '虚假评价与刷单词',
    terms: [
      '刷好评',
      '假评价',
      '虚假评价',
      '好评返现',
      '水军刷单',
      '代写好评'
    ]
  }
];

/**
 * Scan arbitrary text for prohibited terms.
 * Returns { ok: boolean, hits: Array<{ category, label, term }> }.
 */
export function checkComplianceText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: true, hits: [] };
  }
  const hits = [];
  for (const rule of PROHIBITED_RULES) {
    for (const term of rule.terms) {
      if (text.includes(term)) {
        // Avoid double-counting overlapping shorter term if longer one already matched
        if (!hits.some((h) => h.term.includes(term))) {
          hits.push({
            category: rule.category,
            label: rule.label,
            term
          });
        }
      }
    }
  }
  return {
    ok: hits.length === 0,
    hits
  };
}

/**
 * Recursively scan a JSON-serializable payload for prohibited terms.
 */
export function checkCompliancePayload(payload, pathPrefix = '') {
  const violations = [];
  const walk = (value, currentPath) => {
    if (typeof value === 'string') {
      const res = checkComplianceText(value);
      if (!res.ok) {
        for (const hit of res.hits) {
          violations.push({
            field: currentPath || 'text',
            ...hit
          });
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, idx) => walk(item, `${currentPath}[${idx}]`));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, val] of Object.entries(value)) {
        walk(val, currentPath ? `${currentPath}.${key}` : key);
      }
    }
  };
  walk(payload, pathPrefix);
  return {
    ok: violations.length === 0,
    violations
  };
}

export function assertCompliant(payload, contextLabel = '提交内容') {
  const result = checkCompliancePayload(payload);
  if (!result.ok) {
    const terms = [...new Set(result.violations.map((v) => `「${v.term}」(${v.label})`))].join('、');
    const error = new Error(`${contextLabel}触发合规红线拦截，禁止包含：${terms}`);
    error.statusCode = 422;
    error.code = 'COMPLIANCE_VIOLATION';
    error.violations = result.violations;
    throw error;
  }
  return true;
}
