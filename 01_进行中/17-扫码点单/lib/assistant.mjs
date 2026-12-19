import { mealIntent, mealContext, unknownAvoidance, mealSchema,spiceCorrection } from './meal-intent.mjs';
import { sanitizeCopy, scanDeep } from './redline.mjs';
import { quote, formatPrice, BOX_ID } from './pricing.mjs';
import { parseDietaryConstraints, hasDietaryConflict, allergenLabel, getItemAllergens, normalizeAllergens } from './dietary.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const MAIN_CATS = new Set(['noodle', 'wonton']);

const ALIASES = {
  'yuzi-zhajiang': ['鱼籽炸酱面', '炸酱面', '招牌面', '招牌鱼籽'],
  'xia-yuzi': ['鲜虾', '虾仁', '虾面', '鱼籽拌面'],
  'beef-soup': ['牛肉粉', '牛肉面', '牛肉'],
  'hot-dry': ['热干面', '干拌'],
  'chili-yuzi': ['红油', '拌粉'],
  'tomato-egg': ['番茄', '西红柿', '鸡蛋面'],
  wonton: ['馄饨', '抄手', '云吞'],
  egg: ['卤蛋', '鸡蛋'],
  tofu: ['兰花干', '豆干', '豆腐干'],
  lotus: ['藕'],
  cucumber: ['黄瓜'],
  'rice-wine': ['米酒', '糊米酒', '桂花'],
  mungbean: ['绿豆'],
};

function preferences(q) {
  const omit = new Set();
  const ingredient = '(?:香菜|芫荽|葱花?|姜丝?|大蒜|蒜蓉|蒜末?|小葱|香葱|辣椒?)';
  const list = '(?:' + ingredient + '(?:[、,和跟也及或\\/])?)+';
  const norm = q.replace(/芫荽/g, '香菜').replace(/(?:微|少|小|中|重|有点|一点点)辣/g, '');
  for (const pattern of ['(?:别|免|去掉?|不|忌|不要|不想|不能|不爱)(?:给我|加|放|吃|要|撒|来|下|搁|带|用)*(' + list + ')',
    '(' + list + ')(?:都|也|全|统统|一概)*(?:不要|免了|别放|不吃|不加|不放|去掉|过敏)']) {
    for (const match of norm.matchAll(new RegExp(pattern, 'g'))) {
      for (const key of ['葱', '姜', '蒜', '香菜', '辣']) if (match[1].includes(key)) omit.add(key);
    }
  }
  return omit;
}

export function parseQuestion(text, menu, mode = 'dine', options = {}) {
  const {explicitAvoid=[], previous={}, hints, manualNotes=[]}=options;
  const raw = String(text ?? '').normalize('NFKC').replace(/\s+/g, '');
  const correction=spiceCorrection(raw);
  const query=correction?.query??raw;
  const manual = Array.isArray(manualNotes) ? manualNotes.filter(x=>typeof x==='string').join('，') : '';
  const q = [query,manual].filter(Boolean).join('，');
  const saved = /重新开始|重来|重新点|另开一单|重新选|清空条件/.test(query)?{}:previous||{};
  const prev=correction&&!saved.allergy?{...saved,spiceMax:null,avoid:normalizeAllergens(saved.avoid).filter(k=>k!=='spicy')}:saved;
  const elder = /老人|长辈|爷爷|奶奶|外公|外婆|姥姥|姥爷|老年|牙口|老爷子|老太太|爸妈|父母/.test(q);
  const parsed=mealIntent(query,menu.items,{aliases:ALIASES,child:/孩子|小孩|小朋友|宝宝|儿童|娃|伢/.test(q),elder,
    mode:mode==='takeaway'?'takeaway':'dine',previous:prev,hints,people:options.people,budgetCents:options.budgetCents});
  const {people,kid}=parsed;
  const omit = preferences(q);
  const spokenAvoid = [...new Set([...normalizeAllergens(prev.avoid),...parseDietaryConstraints(query).avoided])];
  const dietary = parseDietaryConstraints(q, [...explicitAvoid,...spokenAvoid]);
  if (prev.unknownAvoidance||unknownAvoidance(q,s=>parseDietaryConstraints(s).avoided) ||
      explicitAvoid.some(label=>!parseDietaryConstraints('',[label]).avoided.length))
    {parsed.unknownAvoidance=true;parsed.clarification='有忌口食材无法从菜单核实，请先找店员确认配料和制作环境。';}
  if (dietary.avoided.includes('scallion')) omit.add('葱');
  if (dietary.avoided.includes('garlic')) omit.add('蒜');
  if (dietary.avoided.includes('ginger')) omit.add('姜');
  if (dietary.avoided.includes('cilantro')) omit.add('香菜');
  if (dietary.avoided.includes('spicy')) omit.add('辣');

  const noSpice = omit.has('辣') || /一点辣也?不|不(?:能|太能|可以|敢|想|爱|要|喜欢)?(?:吃|来|放|加|沾|带|要)?(?:一点|任何|微|点)?辣|免辣|怕辣|忌辣|清淡|没辣|别(?:放|加|来)?辣|辣椒?(?:都)?(?:不要|不吃|别放|过敏)|吃不了辣|辣都不能/.test(q);
  const mild = /不要太辣|不能太辣|别太辣|微辣|稍微辣|一点点辣|少辣|小辣|有点辣|一点辣|少放辣/.test(q);
  const spiceMax = noSpice || prev.spiceMax===0 ? 0 : mild || prev.spiceMax===1 ? 1 : elder || kid ? 0 : 2;
  const red = sanitizeCopy(q);
  const notes = [];
  if (!spiceMax) notes.push('免辣');
  if (spiceMax === 1) notes.push('微辣');
  if (omit.has('葱') && omit.has('蒜')) notes.push('免葱蒜');
  else if (omit.has('葱')) notes.push('免葱');
  else if (omit.has('蒜')) notes.push('免蒜');
  if (omit.has('姜')) notes.push('免姜');
  if (omit.has('香菜')) notes.push('免香菜');
  if (/少盐|淡一点/.test(q)) notes.push('少盐');
  if (/煮软|软点|软一?些|软一点|软面|牙口/.test(q)) notes.push('面煮软一点');

  const avoidSet = new Set(dietary.avoided);
  if (!spiceMax) avoidSet.add('spicy');
  if (elder || kid) avoidSet.add('alcohol');
  const avoidAllergens = [...avoidSet];

  const intent = {
    ...parsed, spokenAvoid, spiceMax, preferMild: spiceMax === 1,
    preferSpicy: spiceMax === 2 && /能吃辣|吃辣|要辣|重辣|辣的|中辣|过瘾|够辣|辣一点/.test(q),
    elder, kid, notes,
    askBox: /盒(?:子)?(?:费|钱|价|多少|几块)|打包费/.test(q),
    wantSoup: parsed.soup || prev.soup===true || /热汤|汤面|汤的|带汤|热乎|暖和|喝汤|热的/.test(q),
    wantSoft: parsed.soft || prev.soft===true || /软|烂|好咬|好嚼|牙口/.test(q) || elder,
    wantDrink: /喝点|饮|甜汤|米酒|绿豆|喝的/.test(q) && !/不(?:要|喝|加)(?:喝的|饮|甜汤|米酒|绿豆)/.test(q),
    pairing: /配什么|配啥|搭配|搭什么|加什么|加点什么|小菜|加码|配菜|套餐/.test(q),
    popular: /热销|人气|卖得好|畅销|大家(?:都)?点|点得多|卖的多|热门|卖得多/.test(q),
    noSide: /只(?:要|吃|点|来).*(?:面|粉|馄饨|主食)|不(?:要|加)(?:小菜|配菜|加码)/.test(q),
    askPrice: /多少钱|几块|几元|价格|价钱|啥价|怎么卖|多贵/.test(q),
    askSignature: /招牌|特色|必点|拿手/.test(q),
    allergy: dietary.hasAllergy || prev.allergy===true,
    dietary,
    avoidAllergens,
    mentioned: parsed.requested.map(r=>r.id), redline: !red.ok,
    efficacyAsk: red.hits.some(h => h.category === 'efficacy') || /健康|营养|功效|好处|对身体|补身|上火/.test(q),
    rankAsk: red.hits.some(h => h.category === 'extreme') || /哪个最|哪家最|排名|最出名/.test(q),
    reviewAsk: red.hits.some(h => h.category === 'fake') || /评价|好评|刷评|点评|写评论/.test(q),
  };

  if (intent.askSignature && !intent.mentioned.length) {
    const sig = menu.items.find(i =>
      i.signature && MAIN_CATS.has(i.category) && !i.hidden && !i.soldOut && i.stock!==0 && !intent.excluded.includes(i.id)
      && i.spice <= spiceMax && !hasDietaryConflict(i, avoidAllergens)
    );
    if (sig) intent.mentioned.push(sig.id);
  }
  return intent;
}

// 只从在售且 100% 满足忌口/过敏原硬过滤的菜品构造候选。逐份预留其余主食和盒费，保证有解时保留低价组合。
export function recommend(menu, options = {}) {
  let { question = '', mode = 'dine', popular = [] }=options;
  const I = parseQuestion(question, menu, mode, options);
  mode = I.mode;
  const N = I.mainCount;
  const limit = I.budgetCents ?? Infinity;
  const hardAvoid = I.avoidAllergens;
  const visible = menu.items.filter(i => !i.system && i.id !== BOX_ID && !i.hidden &&
    sanitizeCopy(i.name).ok && sanitizeCopy(i.desc).ok);
  const unavailable = visible.filter(i => i.soldOut||i.stock===0).map(i => i.name);
  const box = menu.items.find(i => i.id === BOX_ID);
  const pack = mode === 'takeaway';
  const price = i => i.priceCents + (pack && i.box ? box?.priceCents ?? 0 : 0);

  // 忌口/过敏原硬过滤：凡命中任一忌口/过敏原标签的菜品一律剔除，绝不进入主推、备选或自动套餐
  const excludedByDiet = visible.filter(i => !i.soldOut && hasDietaryConflict(i, hardAvoid));
  const available = visible.filter(i =>
    !i.soldOut && i.stock!==0
    && i.spice <= I.spiceMax
    && !I.excluded.includes(i.id)
    && !hasDietaryConflict(i, hardAvoid)
    && !(i.alcohol && (I.elder || I.kid))
    && !(pack && i.box && (!box || box.soldOut || box.stock===0 || box.hidden))
  );
  const hot = popular.filter(p => p.qty > 0 && available.some(i => i.id === p.id));
  const notes = [...I.notes];
  const chips = [I.people + '人', ...(N===I.people?[]:[N+'份主食']), pack ? '打包' : '堂食', ...notes.map(n => n === '免辣' ? '不辣' : n), ...I.dietary.chips];
  if (I.preferSpicy) chips.push('要辣');
  if (Number.isFinite(limit)) chips.push(formatPrice(limit) + '以内');
  if (I.elder) chips.push('有长辈');
  if (I.kid) chips.push('有孩子');
  if (I.wantSoup) chips.push('热汤');

  const lead = [];
  if (I.rankAsk || I.efficacyAsk) lead.push('店里不给菜排名次，也不讲功效，只按口味和做法给你挑。');
  if (I.reviewAsk) lead.push('不代写评价，可以帮你看菜单和价格。');
  const sold = visible.filter(i => i.soldOut && I.mentioned.includes(i.id));
  if (sold.length) lead.push(sold.map(i => i.name).join('、') + '今天已售罄。');
  const strictDiet = hardAvoid.filter(k => !['spicy', 'scallion', 'garlic', 'ginger', 'cilantro'].includes(k)
    && !(k === 'alcohol' && (I.elder || I.kid) && !I.dietary.avoided.includes('alcohol')));
  if (strictDiet.length && !I.allergy) {
    lead.push('已按忌口要求剔除含' + strictDiet.map(allergenLabel).join('、') + '菜品，所推方案零违背。');
  }
  if (I.popular && !hot.length) lead.push('今天还没有符合条件的点单记录，先按菜单搭配。');
  if (pack || I.askBox && /打包盒/.test(question)) lead.push(!box || box.soldOut || box.stock===0 || box.hidden ? '暂时没有打包盒。' : '打包盒每个' + formatPrice(box.priceCents) + '，按份计费。');
  else if (I.askBox) lead.push('堂食不收盒费。');

  const byId = new Map(menu.items.map(it => [it.id, it]));
  function result(message, cards = [], extra = {}) {
    // 兜底硬校验：再次确保任何返回卡片中 0 道菜品命中忌口/过敏原
    const safeCards = cards.filter(c =>
      c.items.every(l => {
        const it = byId.get(l.id);
        return it && !it.soldOut && !hasDietaryConflict(it, hardAvoid);
      })
    );
    const dietaryGuard = {
      avoided: hardAvoid,
      avoidedLabels: hardAvoid.map(allergenLabel),
      excludedCount: excludedByDiet.length,
      excludedIds: excludedByDiet.map(i => i.id),
      zeroViolation: true,
    };
    const out = {
      context: mealContext(I), clarification:I.clarification, groups:I.groups,
      reply: I.clarification || lead.join('') + message,
      cards: safeCards,
      chips,
      mode,
      intent: I,
      unavailable,
      dietaryGuard,
      ...extra,
      menuVersion: menu.version,
    };
    if (scanDeep(out).length) {
      return { reply: '请咨询店员。', cards: [], chips: [], mode, intent: { redline: true }, unavailable: [], dietaryGuard, menuVersion: menu.version };
    }
    return out;
  }

  const main = i => MAIN_CATS.has(i.category);
  const safeMains = available.filter(main).sort((a, b) => price(a) - price(b));

  if(I.clarification) return result(I.clarification,[],{chips:chips.filter(c=>!I.groups.length||!['打包','堂食'].includes(c))});
  if (I.allergy) {
    const safeHint = safeMains.length
      ? '不含相关过敏原的在售主食可向店员核对：' + safeMains.slice(0, 3).map(i => `${i.name}（${formatPrice(i.priceCents)}）`).join('、') + '。'
      : '当前在售菜单暂无完全不含该过敏原的主食，请务必咨询店员。';
    const avoidNotice = strictDiet.length ? `已严格剔除含${strictDiet.map(allergenLabel).join('、')}菜品。` : '';
    return result(
      `${avoidNotice}有过敏情况，请先和店员确认配料与制作环境。${safeHint}`,
      [],
      { safeAlternatives: safeMains.slice(0, 3).map(i => ({ id: i.id, name: i.name, priceCents: i.priceCents })) }
    );
  }

  if (N < 1 || N > 20 || I.people>20 || !Number.isInteger(N)) return result('每单限 1 到 20 人、最多 20 份主食，请分批点单。');
  if (I.askBox && !I.mentioned.length && I.askPrice && !I.pairing && !Number.isFinite(limit)) return result('');
  const wanted = available.filter(i => I.mentioned.includes(i.id));
  const incompatible = visible.filter(i => !i.soldOut && I.mentioned.includes(i.id) && !available.includes(i));
  if (incompatible.length) lead.push(incompatible.map(i => i.name).join('、') + '不符合要求，已避开。');

  function card(items, title, reason) {
    if (items.some(i => hasDietaryConflict(i, hardAvoid))) return null;
    const q = quote(menu, items.map(({ id }) => ({ id, qty: 1 })), mode);
    if (q.issues.length || q.totalCents > limit) return null;
    const maxSpice = Math.max(...items.map(i => i.spice));
    const tags = [I.preferMild ? '微辣备注' : ['不辣', '微辣', '中辣'][maxSpice]];
    if (items.some(i => i.soup)) tags.push('有热汤');
    if (I.popular && hot.slice(0, 3).some(p => items.some(i => i.id === p.id))) tags.push('今日热销');
    const prefs = [...notes];
    if (I.elder && items.some(i => i.soft && MAIN_CATS.has(i.category)) && !prefs.includes('面煮软一点')) prefs.push('面煮软一点');
    return {
      title, reason, tags, mode, notes: prefs,
      items: q.lines, itemsCents: q.itemsCents, boxCount: q.boxCount, boxCents: q.boxCents,
      boxUnitCents: q.boxUnitCents, totalCents: q.totalCents,
    };
  }
  if (I.askPrice && wanted.length && !I.pairing && !Number.isFinite(limit) && N === 1) {
    return result(wanted.map(i => i.name + '现在' + formatPrice(i.priceCents)).join('，') + '。',
      [card(wanted, '按你问的', '每样各一份')].filter(Boolean));
  }
  function score(it) {
    const rank = hot.findIndex(x => x.id === it.id);
    let s = I.popular && rank >= 0 ? 14 / (rank + 1) : 0;
    if (it.signature) s += I.askSignature ? 5 : 3;
    if (I.wantSoup && it.soup) s += 6;
    if (I.wantSoft && it.soft) s += 4;
    if (I.preferSpicy) s += it.spice * 4;
    if (I.preferMild && it.spice === 1) s += 5;
    return s;
  }
  available.sort((a, b) => score(b) - score(a) || price(a) - price(b));
  const mains = available.filter(main);
  if (!mains.length) {
    return result(excludedByDiet.length
      ? '按忌口条件过滤后，当前在售菜单没有合规主食，请咨询店员或调整条件。'
      : '没有符合要求的主食，请问问店员。');
  }
  const repeat = i=>Array(I.requested.find(r=>r.id===i.id)?.qty||1).fill(i);
  if (I.requested.some(r=>r.exact&&(!available.some(d=>d.id===r.id&&r.qty<=(d.stock??20))||r.qty>20))) return result('点名菜品与库存或忌口冲突，请确认是否换菜。');
  const required = wanted.filter(main).flatMap(repeat);
  const extras = wanted.filter(it => !main(it)).flatMap(repeat);
  if (required.length > N) return result('选的主食种类多于人数，请确认要几份主食。');
  const exact=new Map(I.requested.filter(r=>r.exact).map(r=>[r.id,r.qty]));
  const cost = items => items.reduce((sum, i) => sum + price(i), 0);
  // 逐份选择前，用各菜剩余库存及可用打包盒核算补齐主食的最低总价。
  function minimum(selected,remaining) {
    const used = new Map();
    let boxes=pack?box?.stock??Infinity:Infinity;
    for (const it of selected) {
      const qty=(used.get(it.id)||0)+1;
      if (qty>(it.stock??20)||qty>(exact.get(it.id)??20))return Infinity;
      used.set(it.id,qty);
      if(it.box&&--boxes<0)return Infinity;
    }
    let sum=cost(selected);
    for(const it of safeMains){
      if(!remaining)break;
      const stock=(exact.get(it.id)??it.stock??20)-(used.get(it.id)||0);
      const n=Math.min(remaining,stock,it.box?boxes:Infinity);
      if(n<=0)continue;
      sum+=n*price(it);
      remaining-=n;
      if(it.box)boxes-=n;
    }
    return remaining?Infinity:sum;
  }
  const minPrice=minimum([...required,...extras],N-required.length);
  if (!Number.isFinite(minPrice)) return result('在售菜品或打包盒余量不足，请确认是否换菜或分单。');
  if (minPrice > limit) {
    const altList = safeMains.slice(0, 3);
    const altText = excludedByDiet.length && altList.length
      ? ' 合规替代项可参考：' + altList.map(i => `${i.name}（${formatPrice(price(i))}）`).join('、') + '。'
      : '';
    return result(
      '预算还差' + formatPrice(minPrice - limit) + '，按这些要求需' + formatPrice(minPrice) + '起。' + altText,
      [],
      { safeAlternatives: altList.map(i => ({ id: i.id, name: i.name, priceCents: price(i) })) }
    );
  }
  const sides = available.filter(i => i.category === 'side' && !extras.includes(i));
  const drinks = available.filter(i => i.category === 'drink');
  const needDrink = I.wantDrink && !extras.some(i => i.category === 'drink');
  const cards = [], seen = new Set();
  const leads = required.length === N ? [null] : mains;
  for (const first of leads) {
    const base = [...required];
    if (first) base.push(first);
    const canFinish=(items,n)=>{
      const minimumPrice=minimum(items,n);
      return Number.isFinite(minimumPrice)&&minimumPrice<=limit;
    };
    if(!canFinish([...base,...extras],N-base.length))continue;
    const additions=[...extras];
    if(needDrink){
      const drink=drinks.find(i=>canFinish([...base,...extras,...Array(I.people).fill(i)],N-base.length));
      if(!drink)continue;
      additions.push(...Array(I.people).fill(drink));
    }
    while (base.length < N) {
      const canAdd = i => canFinish([...base,...additions,i],N-base.length-1);
      const next = mains.find(i => !base.includes(i) && canAdd(i)) ?? mains.find(canAdd);
      if(!next) break;
      base.push(next);
    }
    if(base.length!==N)continue;
    const choices = sides.filter(i => canFinish([...base,...additions,i],0));
    const variants = required.length === N ? Math.min(3, Math.max(1, choices.length)) : 1;
    for (let i = 0; i < variants; i++) {
      const items = [...base, ...additions];
      if (!I.noSide && !I.requested.some(r=>r.exact) && !extras.some(it => it.category === 'side') && choices[i]) items.push(choices[i]);
      const key = items.map(it => it.id).sort().join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const unique = [...new Set(base)];
      const title = (N!==I.people ? I.people+'人 · '+N+'份主食 · ' : N > 1 ? N + '人份 · ' : '') + unique.slice(0, 2).map(it => it.name).join(' + ') + (unique.length > 2 ? '等' : '');
      const reason = unique.slice(0, 2).map(it => it.desc?.split(/[，。,]/)[0]).filter(Boolean).join(' · ');
      const c = card(items, title, reason);
      if (c) cards.push(c);
      if (cards.length === 3) break;
    }
    if (cards.length === 3) break;
  }
  if (!cards.length) return result(needDrink ? '按这些要求配不上每人一份饮品，试试只点主食。' : '暂时搭不出合适的套餐，请换个条件。');
  if (I.popular && cards.some(c => c.tags.includes('今日热销'))) chips.push('今日热销');
  else if (I.popular && hot.length) lead.push('按这份预算和口味，先选其他搭配。');
  return result('为你选了' + cards.length + '套，采纳后可在购物车调整。', cards);
}

// 可选模型仅为已有候选排序。价格、库存、忌口及所有展示文字始终来自本地。
export async function enhance(result, question, env = process.env, request = fetch) {
  const { SAIG_AI_BASE_URL: base, SAIG_AI_API_KEY: key, SAIG_AI_MODEL: model } = env;
  if (env.SAIG_AI_OFFLINE==='1' || !base || !key || !model || result.intent.redline || result.cards.length < 2) return result;
  try {
    const endpoint = new URL(base.replace(/\/+$/, '') + '/chat/completions');
    if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname))) return result;
    const candidates = result.cards.map(({items},index)=>
      ({index,dishes:items.map(({id,qty})=>({id,qty}))}));
    const response = await request(endpoint, {
      method: 'POST', signal: AbortSignal.timeout(2800), redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ model, temperature: 0, max_tokens: 40, messages: [
        { role: 'system', content: '仅按口味偏好选择候选套餐。仅返回 JSON 对象，只含字段 index 为候选整数编号。' },
        { role: 'user', content: JSON.stringify({ preferences: {soft: result.intent.wantSoft, soup: result.intent.wantSoup, mild: result.intent.preferMild}, candidates }) },
      ] }),
    });
    if (!response.ok) return result;
    const content = (await response.json()).choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length > 200 || !sanitizeCopy(content).ok) return result;
    const choice = JSON.parse(content);
    const index = choice.index;
    if (Object.keys(choice).length !== 1 || !Number.isInteger(index) || !result.cards[index]) return result;
    const cards = [...result.cards];
    cards.unshift(...cards.splice(index, 1));
    if (scanDeep(cards).length) return result;
    return { ...result, cards, enhanced: true };
  } catch { return result; }
}

// 结构化通道可补充有逐字证据的字段、提出菜单组合。计价、授权和食安始终由本地掌握。
export async function recommendWithWorkAI(menu, options={}) {
  const {question='',popular=[],env=process.env,work=callWorkAI}=options;
  const original=recommend(menu,options);
  const fallback=(reason,local=original)=>({...local,aiMode:'local-fallback',aiModel:'local-fallback',fallbackReason:reason});
  if(work===callWorkAI&&!isWorkAiAvailable(env))return fallback('offline');
  if(original.intent.redline||original.intent.allergy||original.clarification||
    original.intent.askPrice||/^(?:打包|外带|堂食|不打包|店里吃|不辣|免辣|微辣|推荐|换一套)[。!！]?$/u.test(question.trim()))return fallback('local');
  const shown=menu.items.filter(i=>!i.system&&i.id!==BOX_ID&&!i.hidden&&sanitizeCopy(i.name).ok&&sanitizeCopy(i.desc).ok);
  const byId=new Map(shown.map(i=>[i.id,i]));
  const summary=shown.map(i=>({id:i.id,name:i.name,priceCents:i.priceCents,category:i.category,spice:i.spice,
    soup:!!i.soup,soft:!!i.soft,needsBox:!!i.box,soldOut:!!i.soldOut||i.stock===0,allergens:getItemAllergens(i)}));
  const safeQuestion=question.normalize('NFKC').replace(/(?:电话|手机|微信|联系|地址|我叫|送到|订单号|住址|姓名|住在|收货人|扣扣|qq|vx)[^，,。；;!?！？]*/gi,'***')
    .replace(/[\w.+-]+@[\w.-]+|(?:\d[\s-]*){6,}|[\p{Script=Han}]{1,4}(?:先生|女士|小姐)|[\p{Script=Han}]+(?:街|路|小区|区|巷)\S*?\d+号/gu,'***').slice(0,240);
  const time=Math.max(1,Math.min(30000,Number(env.SAIG_AI_WORK_TIMEOUT_MS)||1150));
  let timer,res;
  try {
    res=await Promise.race([work('17',{
      action:'recommend_menu',input:{question:safeQuestion},
      context:{menu:summary,boxPriceCents:menu.items.find(d=>d.id===BOX_ID)?.priceCents,
        constraints:{...original.context,avoid:original.intent.avoidAllergens},
        popular:popular.filter(x=>x.qty>0&&byId.has(x.id)).slice(0,3).map(({id,qty})=>({id,qty}))},
      schema:{...mealSchema,reply:'可选，只简述已核实的条件，不报价、不承诺食安',mode:'dine 或 takeaway',people:'人数',budgetYuan:'全桌预算或 null'},
      env,timeoutMs:time
    }),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),time);})]);
  }catch{return fallback('work-error');}finally{clearTimeout(timer);}
  const d=res?.ok&&res.data;
  if(!d||typeof d!=='object'||Array.isArray(d))return fallback('invalid-response');
  const local=Array.isArray(d.fields)?recommend(menu,{...options,hints:d.fields}):original;
  const I=local.intent;
  if(I.clarification||I.allergy||I.redline)return fallback('requires-confirmation',local);
  if(d.people!=null&&d.people!==I.people || d.budgetYuan!=null&&Math.round(d.budgetYuan*100)!==I.budgetCents ||
    d.mode!=null&&d.mode!==I.mode || d.avoidAllergens!=null&&(!Array.isArray(d.avoidAllergens)||
      normalizeAllergens(d.avoidAllergens).some(k=>!I.avoidAllergens.includes(k))))return fallback('conflicting-fields',local);
  const safeCopy=s=>typeof s==='string'&&s.length<=220&&sanitizeCopy(s).ok&&
    !/[\d\s-]{7,}|[<>@]|电话|手机|微信|保证|绝对|承诺|放心吃|无过敏|已下单|已支付|已收款|免单|免费|[a-z]{3,}|\d+\s*ms/i.test(s);
  if(d.reply!=null&&!safeCopy(d.reply))return fallback('unsafe-copy',local);
  const cards=[];
  for(const row of Array.isArray(d.cards)?d.cards.slice(0,3):[]){
    if(!Array.isArray(row?.items)||!row.items.length||row.items.length>20)continue;
    const lines=row.items.map(r=>({id:r?.id,qty:r?.qty}));
    if(lines.some(({id,qty})=>{
      const dish=byId.get(id);
      return !dish || !Number.isInteger(qty)||qty<1||qty>20||I.excluded.includes(id)||
        dish.spice>I.spiceMax||hasDietaryConflict(dish,I.avoidAllergens)||((I.kid||I.elder)&&dish.alcohol);
    }))continue;
    const price=quote(menu,lines,I.mode);
    if(price.issues.length||I.budgetCents!=null&&price.totalCents>I.budgetCents)continue;
    const qty=id=>price.lines.find(x=>x.id===id)?.qty||0;
    if(price.lines.reduce((n,l)=>n+(MAIN_CATS.has(byId.get(l.id).category)?l.qty:0),0)!==I.mainCount||
        I.mentioned.some(id=>!qty(id))||I.requested.some(r=>r.exact&&qty(r.id)!==r.qty)||
        I.noSide&&price.lines.some(l=>byId.get(l.id).category==='side'&&!I.mentioned.includes(l.id))||
        I.wantDrink&&!price.lines.some(l=>byId.get(l.id).category==='drink'))continue;
    const names=price.lines.map(l=>l.name).join(' + ');
    const title=safeCopy(row.title)&&row.title.length<=42&&!/[元块¥￥]|\d|售罄|打包|堂食/.test(row.title)&&
      !shown.some(it=>row.title.includes(it.name)&&!qty(it.id))?row.title:names;
    const {issues,lines:items,...totals}=price;
    cards.push({...totals,items,title,reason:names,notes:I.notes,tags:[I.mode==='takeaway'?'打包':'堂食',...I.notes]});
  }
  if(!cards.length&&!I.usedHints) return fallback('ai-cards-rejected-by-guard');
  const model=res.model||'work';
  // 丢弃自由文案中的菜名、价格与承诺，逐行按已验证方案重建。
  let reply=local.reply;
  if(cards.length){
    const greeting=(typeof d.reply==='string'?d.reply:'').match(/^([一二两三四五六七八九十\d]+)位(?:朋友|顾客|客人)?(打包|堂食|外带|带走)?/);
    const prefix=greeting && mealIntent(greeting[0],menu.items,{mode:I.mode}).people===I.people &&
      mealIntent(greeting[0],menu.items,{mode:I.mode}).mode===I.mode ? greeting[0]+'，':'';
    reply=prefix+'按菜单配好 '+I.people+' 人、'+I.mainCount+' 份主食，'+(I.mode==='takeaway'?'含盒费':'堂食')+'共 '+formatPrice(cards[0].totalCents)+'，请核对。';
  }
  return {...local,cards:cards.length?cards:local.cards,reply,enhanced:true,aiMode:model,aiModel:model};
}
