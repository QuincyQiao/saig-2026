// 陶仙居忌口与过敏原映射引擎：菜单元数据 + 菜名/配料/描述自动推理双重兜底，确保忌口硬过滤零违背。

export const DIETARY_CATALOG = {
  egg: { label: '蛋类', chip: '忌蛋' },
  peanut: { label: '花生/坚果', chip: '忌花生' },
  spicy: { label: '辛辣', chip: '免辣' },
  cilantro: { label: '香菜', chip: '免香菜' },
  scallion: { label: '葱', chip: '免葱' },
  garlic: { label: '蒜', chip: '免蒜' },
  ginger: { label: '姜', chip: '免姜' },
  seafood: { label: '海鲜/水产', chip: '忌海鲜' },
  shrimp: { label: '虾类', chip: '忌虾' },
  fish: { label: '鱼/鱼籽', chip: '忌鱼' },
  alcohol: { label: '酒精', chip: '忌酒' },
  dairy: { label: '乳制品', chip: '忌乳制品' },
  pork: { label: '猪肉', chip: '忌猪肉' },
  beef: { label: '牛肉', chip: '忌牛肉' },
  sesame: { label: '芝麻', chip: '忌芝麻' },
  soy: { label: '豆制品', chip: '忌豆制品' },
};

export const KNOWN_ALLERGENS = new Set(Object.keys(DIETARY_CATALOG));

const DISH_PATTERNS = [
  ['egg', /鸡蛋|鸭蛋|鹅蛋|鹌鹑蛋|皮蛋|松花蛋|咸蛋|卤蛋|茶叶蛋|荷包蛋|煎蛋|炒蛋|蛋炒饭|蛋羹|蒸蛋|水波蛋|温泉蛋|溏心蛋|蛋花|蛋液|蛋皮|蛋卷|蛋饺|蛋糕|蛋挞|西红柿炒蛋|番茄炒蛋|蛋白(?!质)|蛋黄|(?<![完混脸鹅])蛋(?![白质])/],
  ['peanut', /花生|花生碎|花生酱|坚果|核桃|腰果|杏仁|巴旦木|开心果|榛子/],
  ['spicy', /红油|辣椒|麻辣|香辣|剁椒|泡椒|油泼辣子|藤椒|花椒|辣度/],
  ['cilantro', /香菜|芫荽/],
  ['scallion', /葱花|小葱|香葱|大葱|洋葱|青葱|葱/],
  ['garlic', /蒜香|蒜蓉|蒜末|大蒜|蒜泥|蒜苗|蒜/],
  ['ginger', /姜丝|生姜|姜末|老姜|子姜|姜/],
  ['shrimp', /鲜虾|虾仁|虾滑|小龙虾|基围虾|明虾|龙虾|虾/],
  ['fish', /鱼籽|鱼子|鱼片|鱼丸|鱼肉|草鱼|鲫鱼|鲈鱼|三文鱼|鳗鱼|金枪鱼|鱼/],
  ['seafood', /海鲜|水产|海味|蟹|螃蟹|贝|蛤|花甲|牡蛎|生蚝|鱿鱼|章鱼|墨鱼|海带|紫菜|干贝|瑶柱|鲍鱼|扇贝|田螺/],
  ['alcohol', /酒精|米酒|酒酿|醪糟|黄酒|啤酒|白酒|红酒|花雕|料酒|含酒/],
  ['dairy', /牛奶|鲜奶|奶酪|芝士|黄油|奶油|炼乳|酸奶|乳制品|乳清|拿铁|奶茶|奶粉|乳糖/],
  ['pork', /猪肉|五花肉|排骨|肉末|鲜肉|腊肉|培根|火腿|香肠|肥肠|猪蹄|猪肝|猪骨|大排|扣肉|红烧肉|炸酱|猪/],
  ['beef', /牛肉|牛骨|牛腩|牛杂|肥牛|牛肚|牛筋/],
  ['sesame', /芝麻|麻酱/],
  ['soy', /豆干|豆腐|豆皮|腐竹|豆浆|黄豆|大豆/],
];

// 显式标签归一化（支持英文 key 与常见中文别名）
const EXPLICIT_ALIAS = {
  egg: ['egg'], 蛋: ['egg'], 鸡蛋: ['egg'], 蛋类: ['egg'],
  peanut: ['peanut'], 花生: ['peanut'], 坚果: ['peanut'],
  spicy: ['spicy'], 辣: ['spicy'], 辣椒: ['spicy'],
  cilantro: ['cilantro'], 香菜: ['cilantro'], 芫荽: ['cilantro'],
  allium: ['scallion', 'garlic'], 葱蒜: ['scallion', 'garlic'],
  scallion: ['scallion'], 葱: ['scallion'],
  garlic: ['garlic'], 蒜: ['garlic'],
  ginger: ['ginger'], 姜: ['ginger'],
  seafood: ['seafood'], 海鲜: ['seafood'], 水产: ['seafood'],
  shrimp: ['shrimp'], 虾: ['shrimp'],
  fish: ['fish'], 鱼: ['fish'], 鱼籽: ['fish'],
  alcohol: ['alcohol'], 酒: ['alcohol'], 酒精: ['alcohol'], 米酒: ['alcohol'],
  dairy: ['dairy'], 奶: ['dairy'], 牛奶: ['dairy'], 乳制品: ['dairy'],
  pork: ['pork'], 猪肉: ['pork'], 猪: ['pork'],
  halal: ['pork', 'alcohol'], 清真: ['pork', 'alcohol'],
  beef: ['beef'], 牛肉: ['beef'],
  sesame: ['sesame'], 芝麻: ['sesame'],
  soy: ['soy'], 豆制品: ['soy'], 大豆: ['soy'],
};

const QUERY_TOKENS = [
  ['蛋制品', ['egg']], ['鸡蛋', ['egg']], ['鸭蛋', ['egg']], ['鹅蛋', ['egg']], ['鹌鹑蛋', ['egg']],
  ['皮蛋', ['egg']], ['松花蛋', ['egg']], ['咸蛋', ['egg']], ['卤蛋', ['egg']], ['茶叶蛋', ['egg']],
  ['荷包蛋', ['egg']], ['蛋类', ['egg']], ['蛋花', ['egg']], ['蛋白', ['egg']], ['蛋黄', ['egg']], ['蛋', ['egg']],
  ['花生酱', ['peanut']], ['花生碎', ['peanut']], ['花生', ['peanut']], ['坚果', ['peanut']], ['果仁', ['peanut']],
  ['辣椒', ['spicy']], ['红油', ['spicy']], ['辣油', ['spicy']], ['麻辣', ['spicy']], ['花椒', ['spicy']], ['藤椒', ['spicy']], ['辣', ['spicy']],
  ['香菜', ['cilantro']], ['芫荽', ['cilantro']],
  ['葱姜蒜', ['scallion', 'ginger', 'garlic']], ['葱蒜', ['scallion', 'garlic']],
  ['葱花', ['scallion']], ['小葱', ['scallion']], ['香葱', ['scallion']], ['大葱', ['scallion']], ['洋葱', ['scallion']], ['青葱', ['scallion']], ['葱', ['scallion']],
  ['蒜蓉', ['garlic']], ['蒜末', ['garlic']], ['大蒜', ['garlic']], ['蒜香', ['garlic']], ['蒜泥', ['garlic']], ['蒜苗', ['garlic']], ['蒜', ['garlic']],
  ['姜丝', ['ginger']], ['生姜', ['ginger']], ['姜末', ['ginger']], ['姜', ['ginger']],
  ['海产品', ['seafood']], ['海鲜', ['seafood']], ['水产', ['seafood']], ['鱼虾', ['seafood']], ['海味', ['seafood']], ['贝类', ['seafood']], ['甲壳', ['seafood']],
  ['小龙虾', ['shrimp']], ['鲜虾', ['shrimp']], ['虾仁', ['shrimp']], ['虾类', ['shrimp']], ['虾', ['shrimp']],
  ['鱼籽', ['fish']], ['鱼子', ['fish']], ['鱼类', ['fish']], ['鱼', ['fish']],
  ['酒精', ['alcohol']], ['米酒', ['alcohol']], ['酒酿', ['alcohol']], ['含酒', ['alcohol']], ['酒', ['alcohol']],
  ['乳制品', ['dairy']], ['奶制品', ['dairy']], ['牛奶', ['dairy']], ['鲜奶', ['dairy']], ['奶酪', ['dairy']], ['芝士', ['dairy']], ['黄油', ['dairy']], ['奶油', ['dairy']], ['酸奶', ['dairy']], ['乳糖', ['dairy']], ['奶', ['dairy']],
  ['五花肉', ['pork']], ['猪肉', ['pork']], ['大肉', ['pork']], ['肥肉', ['pork']], ['猪', ['pork']],
  ['牛肉', ['beef']], ['牛骨', ['beef']], ['牛腩', ['beef']], ['牛', ['beef']],
  ['芝麻', ['sesame']], ['麻酱', ['sesame']],
  ['豆制品', ['soy']], ['豆腐', ['soy']], ['豆干', ['soy']], ['大豆', ['soy']], ['黄豆', ['soy']],
];

const TOKEN_ALT = QUERY_TOKENS.map(([w]) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const TOKEN_MAP = new Map(QUERY_TOKENS);

const PREFIX_NEG_RE = new RegExp(
  '(?:忌口?|忌食|不吃|不要|不能吃|不爱吃|不想吃|不敢吃|不喜欢吃?|拒绝|避开|别放|别加|别撒|别下|别搁|别来|别用|别带|免放|免加|免|去掉?|禁食?|不含|无)' +
  '(?:给我|一点|任何|所有|一切|含|放|加|吃|要|撒|来|带|用)*[：:\\s]*' +
  '((?:' + TOKEN_ALT + ')(?:[、,和跟与及或/\\s]*(?:' + TOKEN_ALT + '))*)',
  'gu'
);

const SUFFIX_ALLERGY_RE = new RegExp(
  '(?:对)?((?:' + TOKEN_ALT + ')(?:[、,和跟与及或/\\s]*(?:' + TOKEN_ALT + '))*)(?:类|制品)?(?:都|也|全|统统|一概|均)*(?:过敏|不耐受)',
  'gu'
);

const SUFFIX_NEG_RE = new RegExp(
  '((?:' + TOKEN_ALT + ')(?:[、,和跟与及或/\\s]*(?:' + TOKEN_ALT + '))*)(?:类|制品)?(?:都|也|全|统统|一概|均)*' +
  '(?:(?:忌口|忌食|免了|不行|不能吃|吃不了|禁食|退散)|(?:不要|不吃|别放|别加|不加|不放|去掉)(?!(?:' + TOKEN_ALT + ')))',
  'gu'
);

const TOKEN_SCAN_RE = new RegExp(TOKEN_ALT, 'gu');

function extractTokens(chunk) {
  const out = [];
  if (!chunk) return out;
  for (const m of chunk.matchAll(TOKEN_SCAN_RE)) {
    const keys = TOKEN_MAP.get(m[0]);
    if (keys) out.push(...keys);
  }
  return out;
}

/** 归一化显式过敏原标签列表 */
export function normalizeAllergens(list) {
  const set = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const key = String(raw ?? '').trim().toLowerCase();
    if (!key) continue;
    const mapped = EXPLICIT_ALIAS[key] ?? EXPLICIT_ALIAS[String(raw).trim()];
    if (mapped) {
      for (const k of mapped) set.add(k);
    } else if (KNOWN_ALLERGENS.has(key)) {
      set.add(key);
    }
  }
  if (set.has('shrimp') || set.has('fish')) set.add('seafood');
  return [...set];
}

/**
 * 综合计算一道菜品的完整过敏原/忌口标签：
 * 1) 菜品显式 allergens / tags / ingredients 字段
 * 2) 结构化标记（spice > 0 -> spicy, alcohol -> alcohol, id 含 egg -> egg）
 * 3) 菜名与介绍文本关键词自动检测（即使店主临时新增含蛋/花生/海鲜菜品也自动命中）
 */
export function getItemAllergens(item) {
  if (!item || typeof item !== 'object') return [];
  const set = new Set(normalizeAllergens(item.allergens));
  if (item.alcohol) set.add('alcohol');
  if (Number(item.spice) > 0) set.add('spicy');
  if (/(?:^|[-_])egg(?:$|[-_])/i.test(String(item.id ?? ''))) set.add('egg');
  const text = [
    item.name,
    item.desc,
    ...(Array.isArray(item.tags) ? item.tags : []),
    ...(Array.isArray(item.ingredients) ? item.ingredients : []),
  ].filter(Boolean).join(' ').normalize('NFKC');
  for (const [key, re] of DISH_PATTERNS) {
    if (re.test(text)) set.add(key);
  }
  if (set.has('shrimp') || set.has('fish')) set.add('seafood');
  return [...set];
}

/**
 * 判断菜品是否命中任一忌口/过敏原（返回命中的 key 列表，空数组代表安全合规）
 */
export function findItemDietaryConflicts(item, avoidedKeys) {
  if (!avoidedKeys || !avoidedKeys.length) return [];
  const itemSet = new Set(getItemAllergens(item));
  const conflicts = [];
  for (const raw of avoidedKeys) {
    const key = String(raw);
    if (key === 'allium') {
      if (itemSet.has('scallion')) conflicts.push('scallion');
      if (itemSet.has('garlic')) conflicts.push('garlic');
    } else if (key === 'seafood') {
      if (itemSet.has('seafood') || itemSet.has('shrimp') || itemSet.has('fish')) conflicts.push('seafood');
    } else if (itemSet.has(key)) {
      conflicts.push(key);
    }
  }
  return [...new Set(conflicts)];
}

export function hasDietaryConflict(item, avoidedKeys) {
  return findItemDietaryConflicts(item, avoidedKeys).length > 0;
}

/**
 * 从顾客自然语言提问 + 可选显式忌口列表中解析全部忌口/过敏原约束。
 * 返回：{ avoided: string[], allergies: string[], hasAllergy: boolean, halal: boolean, labels: string[], chips: string[], negativeSpans: [number, number][] }
 */
export function parseDietaryConstraints(text, explicitAvoid = []) {
  const avoided = new Set(normalizeAllergens(explicitAvoid));
  const allergies = new Set();
  const raw = String(text ?? '').normalize('NFKC');
  // 把“不要太辣 / 微辣 / 少辣”替换为等长空格，防止被误判成“完全不吃辣”
  const sanitized = raw.replace(/(?:不要太辣|不能太辣|别太辣|稍微辣|一点点辣|一点辣|有点辣|少放辣|微辣|少辣|小辣|中辣|重辣)/g, (m) => ' '.repeat(m.length));

  let halal = false;
  if (/清真|回民|穆斯林|halal/i.test(raw)) {
    halal = true;
    avoided.add('pork');
    avoided.add('alcohol');
  }
  if (/纯素|全素|严格素食/.test(raw)) {
    for (const k of ['pork', 'beef', 'seafood', 'shrimp', 'fish', 'egg', 'dairy']) avoided.add(k);
  } else if (/素食|吃素|不(?:想|能)?吃肉|不要肉|忌肉/.test(raw)) {
    for (const k of ['pork', 'beef', 'seafood', 'shrimp', 'fish']) avoided.add(k);
  }
  if (/开车|司机|孕妇|哺乳期?|不能喝酒|不喝酒|不含酒精|无酒精|酒精过敏/.test(raw)) {
    avoided.add('alcohol');
    if (/酒精过敏/.test(raw)) allergies.add('alcohol');
  }
  if (/乳糖不耐/.test(raw)) {
    avoided.add('dairy');
    allergies.add('dairy');
  }

  const negativeSpans = [];
  for (const m of sanitized.matchAll(SUFFIX_ALLERGY_RE)) {
    negativeSpans.push([m.index, m.index + m[0].length]);
    for (const k of extractTokens(m[1])) {
      avoided.add(k);
      allergies.add(k);
    }
  }
  for (const m of sanitized.matchAll(PREFIX_NEG_RE)) {
    negativeSpans.push([m.index, m.index + m[0].length]);
    for (const k of extractTokens(m[1])) avoided.add(k);
  }
  for (const m of sanitized.matchAll(SUFFIX_NEG_RE)) {
    negativeSpans.push([m.index, m.index + m[0].length]);
    for (const k of extractTokens(m[1])) avoided.add(k);
  }

  // 处理“对xx过敏”或通用“过敏”
  const hasAllergy = /过敏|不耐受/.test(raw.replace(/(?:没有|没|无|不存在|不)(?:任何|什么)?(?:过敏史?|不耐受)(?=$|[，,。;!?])/g,'')) ||
    allergies.size>0||Array.isArray(explicitAvoid)&&explicitAvoid.some(s=>/过敏|不耐受/.test(String(s)));
  // 若显式传入中文短句到 explicitAvoid（例如 ["忌口蛋", "花生过敏"]）也一并解析
  for (const entry of Array.isArray(explicitAvoid) ? explicitAvoid : []) {
    const s = String(entry ?? '').trim();
    if (!s || EXPLICIT_ALIAS[s.toLowerCase()] || EXPLICIT_ALIAS[s]) continue;
    for (const k of extractTokens(s)) {
      avoided.add(k);
      if (/过敏|不耐受/.test(s)) allergies.add(k);
    }
  }

  const avoidedList = [...avoided];
  const labels = avoidedList.map((k) => DIETARY_CATALOG[k]?.label ?? k);
  const chips = [];
  if (halal) chips.push('清真');
  for (const k of avoidedList) {
    if (halal && (k === 'pork' || k === 'alcohol')) continue;
    if (['spicy', 'scallion', 'garlic', 'ginger', 'cilantro'].includes(k)) continue; // 这些已由口味备注 chips 展示
    const chip = DIETARY_CATALOG[k]?.chip;
    if (chip && !chips.includes(chip)) chips.push(chip);
  }

  return {
    avoided: avoidedList,
    allergies: [...allergies],
    hasAllergy,
    halal,
    labels,
    chips,
    negativeSpans,
  };
}

export function allergenLabel(key) {
  return DIETARY_CATALOG[key]?.label ?? key;
}
