import { requireThat, str, strings, number, cents, lookup, oneOf, maskPII } from './compliance.mjs';
import { mealIntent,mealContext,unknownAvoidance,mealSchema,spiceCorrection } from './meal-intent.mjs';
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
  ['spicy', /辣|红油|辣椒|麻辣|香辣|剁椒|泡椒|油泼辣子|藤椒|花椒|辣度/],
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

const tokens = new RegExp(TOKEN_ALT, 'gu');
export function normalizeAllergens(list) {
  const keys = new Set();
  for (const label of strings(list)) {
    const key = label.normalize('NFKC').toLowerCase();
    const found = Object.hasOwn(EXPLICIT_ALIAS, key) ? EXPLICIT_ALIAS[key] :
      [...key.matchAll(tokens)].flatMap(m => TOKEN_MAP.get(m[0]));
    requireThat(found.length, '有未识别的忌口，请向店员核实', 422);
    found.forEach(k => keys.add(k));
  }
  return [...keys];
}
export function getItemAllergens(item) {
  const set = new Set(normalizeAllergens(item.allergens));
  const text = [item.name, item.desc, ...item.ingredients || []].join('').normalize('NFKC');
  for (const [key, re] of DISH_PATTERNS) if (re.test(text)) set.add(key);
  if (item.spice > 0) set.add('spicy');
  if (item.alcohol) set.add('alcohol');
  if (set.has('shrimp') || set.has('fish')) set.add('seafood');
  return [...set];
}

export function parseDietaryConstraints(query, explicit = []) {
  const keys = new Set(normalizeAllergens(explicit));
  const q = query.normalize('NFKC').replace(/\s/g, '');
  // 合并连续枚举，避免把“不要蛋，来份牛肉面”中的牛肉误判为忌口。
  const groups = [];
  for (const m of q.matchAll(tokens)) {
    let group = groups.at(-1);
    if (!group || !/^[,、和或及与跟/]*$/.test(q.slice(group.end, m.index))) {
      group = { start: m.index, keys: [] };
      groups.push(group);
    }
    group.keys.push(...TOKEN_MAP.get(m[0]));
    group.end = m.index + m[0].length;
  }
  for (const group of groups) {
    const before = q.slice(0, group.start), after = q.slice(group.end);
    if (/(?:忌口?|不能|不要|不想|不爱|不喜欢|不敢|不|别|拒绝|避开|免|去掉?|禁止?|无|过敏原?)(?:吃|喝|放|带|含|碰|有|加|撒|给我|任何|含有|一点|用|:)*$/.test(before) ||
        /^(?:类|制品|都|也|全|严重|一点|绝对)*(?:过敏|不耐|不行|不能|不吃|不要|吃不了|别放|忌口|免了|不放|不加)/.test(after))
      group.keys.forEach(k => keys.add(k));
  }
  if (/清真|回民|halal/i.test(q)) { keys.add('pork'); keys.add('alcohol'); }
  if (/开车|司机|孕妇|哺乳|戒酒|不沾酒|酒不能喝/.test(q)) keys.add('alcohol');
  if (/素食|吃素|全素|纯素|不吃肉/.test(q)) ['pork','beef','seafood'].forEach(k => keys.add(k));
  if (/纯素|全素/.test(q)) { keys.add('egg'); keys.add('dairy'); }
  if (/清淡|不放辣|吃不了辣|一点辣都不|不能吃辣|不辣|免辣|不要辣|零辣|怕辣|不吃辣|辣的不要/.test(q)) keys.add('spicy');
  return [...keys];
}

export function parseQuery(body,menu=[],hints) {
  const raw=str(body.query,500,true).normalize('NFKC').replace(/\s/g,'');
  const correction=spiceCorrection(raw);
  const q=correction?.query??raw;
  const manual=strings(body.notes,12,80).join('，');
  const saved=/重新开始|重来|重新点|另开一单|重新选|清空条件/.test(q)?{}:body.context||body.previous||{};
  const prev=correction&&!saved.allergy?{...saved,spiceMax:null,avoid:normalizeAllergens(saved.avoid).filter(k=>k!=='spicy')}:saved;
  const elderly=body.elderlyMode===true||/老人|长辈|爷爷|奶奶|父母|老年/.test(q);
  const intent=mealIntent(q,menu,{previous:prev,hints,people:body.diners,
    child:/孩子|小孩|小朋友|宝宝|儿童|娃|伢/.test(q),elder:elderly,
    mode:oneOf(body.diningType??'dine_in',['takeout','dine_in'])==='takeout'?'takeaway':'dine',
    budgetCents:body.budgetYuan==null?null:cents(body.budgetYuan)});
  const diners=intent.clarification?intent.people:number(intent.people,1,50);
  const budgetYuan=intent.budgetCents==null?null:intent.budgetCents/100;
  const diningType=intent.mode==='takeaway'?'takeout':'dine_in';
  const spokenAvoid=parseDietaryConstraints(q,prev.avoid);
  const known=[];
  let unknownLabel=false;
  for(const label of strings(body.avoid)){
    try{known.push(...normalizeAllergens([label]));}
    catch(e){if(e.status!==422)throw e;unknownLabel=true;}
  }
  const keys=new Set([...spokenAvoid,...parseDietaryConstraints(manual,known)]);
  if(intent.kid || elderly)keys.add('alcohol');
  if(body.spice==='none'||prev.spiceMax===0||intent.kid)keys.add('spicy');
  const avoided=[...keys];
  const spice=keys.has('spicy')?'none':body.spice==='mild'||prev.spiceMax===1||/微辣|小辣|少辣|别太辣|不要太辣/.test(q+manual)?
    'mild':oneOf(body.spice??'medium',['none','mild','medium']);
  const softPreferred=elderly||prev.soft===true||intent.soft||/软|好嚼|牙口/.test(q);
  const soup=prev.soup===true||intent.soup||/想喝汤|汤面|热汤|汤的|要汤/.test(q);
  const allergy=/过敏|不耐受/.test([q,manual,...strings(body.avoid)].join(',').replace(/(?:没有|没|无|不存在|不)(?:任何|什么)?(?:过敏史?|不耐受)(?=$|[，,。;!?])/g,''))||prev.allergy===true;
  if(unknownLabel||prev.unknownAvoidance||unknownAvoidance(q+'，'+manual,parseDietaryConstraints)){
    intent.unknownAvoidance=true;
    intent.clarification='有食材无法从菜单核实，请向店员确认配料和制作环境。';
  }
  if (Array.isArray(body.manualFields) && body.manualFields.some(k=>Object.hasOwn({diners,budgetYuan,diningType},k)&&
    body[k]!=null&&body[k]!==({diners,budgetYuan,diningType})[k]))intent.clarification='口述与手填条件不同，请确认人数、预算和用餐方式。';
  const context=mealContext({...intent,spiceMax:['none','mild','medium'].indexOf(spice),spokenAvoid,wantSoft:softPreferred,wantSoup:soup,allergy});
  return {diners,mainCount:intent.mainCount,budgetYuan,perPersonYuan:intent.perPersonCents==null?null:intent.perPersonCents/100,
    avoided,avoidedLabels:avoided.map(k=>DIETARY_CATALOG[k].label),spice,diningType,softPreferred,soup,
    allergy,kid:intent.kid,children:intent.children,groups:intent.groups,requested:intent.requested,excluded:intent.excluded,
    clarification:intent.clarification,spoken:intent.spoken,usedHints:intent.usedHints,context};
}

export function mealWork(menu,body,result) {
  const input={question:maskPII(str(body.query,500,true))};
  const context={constraints:{...result.parsed.context,avoid:result.parsed.avoided},
    menu:menu.filter(d=>!d.hidden).map(d=>({id:d.id,name:d.name,category:d.category,priceCents:d.priceCents,
      soldOut:d.soldOut||d.stock===0,spice:d.spice,soft:!!d.soft,soup:!!d.soup,needsBox:!!d.box,allergens:getItemAllergens(d)}))};
  return {input,context,action:'recommend_menu',schema:mealSchema,
    resolve:d=>recommend(menu,body,d.fields)};
}
function line(d, qty, reason) {
  return { itemId:d.id, name:d.name, qty, unitPriceCents:d.priceCents, subtotalCents:d.priceCents*qty, reason };
}
function packaging(menu, diningType, items) {
  const boxQty = diningType === 'takeout' ? items.reduce((n, i) => n + (lookup(menu, i.itemId).box ? i.qty : 0), 0) : 0;
  const box = lookup(menu, 'box');
  requireThat(!boxQty || (!box.soldOut && (box.stock==null || boxQty<=box.stock)), '打包盒已售罄', 409);
  const boxTotalCents = boxQty * box.priceCents;
  return { boxQty, boxTotalCents, totalCents: items.reduce((n,i) => n+i.subtotalCents, boxTotalCents) };
}
export function recommend(menu, body, hints) {
  const parsed = parseQuery(body,menu,hints);
  const {diners,avoided,budgetYuan,diningType,spice,softPreferred}=parsed;
  const box=lookup(menu,'box'), excludedItems=[], candidates=[];
  const limit=budgetYuan===null||parsed.clarification?Infinity:cents(budgetYuan);
  const notes=[];
  if(softPreferred)notes.push('面煮软一点');
  if(spice!=='medium')notes.push(spice==='none'?'免辣':'微辣');
  if(avoided.length)notes.push('避开'+parsed.avoidedLabels.join('、'));
  if(parsed.kid)notes.push('有儿童，主食统一按免辣筛选');
  if(parsed.allergy)notes.push('有过敏情况，先向店员核实配料和交叉接触风险，再手动选菜。');
  const isMain=d=>['noodle','wonton'].includes(d.category);
  const requests=new Map(parsed.requested.map(r=>[r.id,r]));
  for(const d of menu) {
    if(d.system||d.hidden)continue;
    const reasons=getItemAllergens(d).filter(k=>avoided.includes(k)).map(k=>'含'+DIETARY_CATALOG[k].label);
    const req=requests.get(d.id);
    if(d.soldOut || d.stock===0)reasons.push('已售罄');
    if(d.stock!=null&&req?.qty>d.stock)reasons.push('库存不足');
    if(parsed.excluded.includes(d.id))reasons.push('已明确排除');
    if(d.spice>['none','mild','medium'].indexOf(spice))reasons.push('辣度超限');
    const pack=diningType==='takeout' && !!d.box;
    if(pack&&(box.soldOut||box.stock===0))reasons.push('打包盒已售罄');
    if(reasons.length) {
      excludedItems.push({id:d.id,name:d.name,reasons});
      if(req?.exact)parsed.clarification='点名的菜品与库存或忌口有冲突，请确认是否换菜。';
      else if(req)notes.push(d.name+'不符合条件，已另选替代。');
      continue;
    }
    const cost=d.priceCents+(pack?box.priceCents:0);
    const score=10+4*!!d.signature+12*(softPreferred&&!!d.soft)+3*(spice==='mild'&&d.spice===1)+6*(parsed.soup&&!!d.soup);
    candidates.push({d,pack,cost,score,req,reason:req?'符合点名偏好':softPreferred&&d.soft?'口感偏软，方便咀嚼':
      parsed.soup&&d.soup?'带汤主食':d.signature?'门店招牌，符合所选条件':'符合口味与预算'});
  }
  const finish=(plan,minimumCents=null)=>{
    const items=plan?[...new Set(plan)].map(c=>line(c.d,plan.filter(i=>i===c).length,c.reason)):[];
    const totals=packaging(menu,diningType,items);
    return {ok:true,parsed,context:parsed.context,minimumCents,recommendation:{items,...totals,budgetFit:!!plan,
      notes,excludedItems,groups:parsed.groups,clarification:parsed.clarification,requiresConfirmation:!!(parsed.allergy||parsed.clarification)}};
  };
  if(parsed.clarification){notes.push(parsed.clarification);return finish(null);}
  // 固定点名份数。每次挑选前按真实库存预留其余主食及其包装，避免高分菜挤掉唯一可行的低价组合。
  const selected=candidates.filter(c=>c.req).flatMap(c=>Array(c.req.qty).fill(c));
  const mains=candidates.filter(c=>isMain(c.d)).sort((a,b)=>a.cost-b.cost);
  const remaining=parsed.mainCount-selected.filter(c=>isMain(c.d)).length;
  const maxBoxes=box.stock??Infinity;
  const cost=list=>list.reduce((sum,c)=>sum+c.cost,0);
  function cheapest(list,n) {
    let freeBoxes=maxBoxes-list.filter(c=>c.pack).length, amount=cost(list);
    if(freeBoxes<0||n<0)return Infinity;
    for(const c of mains){
      if(!n)break;
      const stock=(c.req?.exact?c.req.qty:c.d.stock??parsed.mainCount)-list.filter(x=>x===c).length;
      const count=Math.min(n,stock,c.pack?freeBoxes:Infinity);
      if(count<1)continue;
      n-=count;
      amount+=c.cost*count;
      if(c.pack)freeBoxes-=count;
    }
    return n?Infinity:amount;
  }
  const minimum=cheapest(selected,remaining);
  if(!Number.isFinite(minimum)||minimum>limit) {
    notes.push(Number.isFinite(minimum)?'按所选条件至少需要'+minimum/100+'元，请调整预算。':'在售菜品、打包盒或合适的主食不足，请与店员核对。');
    return finish(null,Number.isFinite(minimum)?minimum:null);
  }
  for(let i=remaining;i>0;i--){
    const rank=c=>c.score+(selected.includes(c)?0:3);
    const next=[...mains].sort((a,b)=>rank(b)-rank(a)||a.cost-b.cost).find(c=>
      selected.filter(x=>x===c).length<(c.req?.exact?c.req.qty:c.d.stock??parsed.mainCount) &&
      cheapest([...selected,c],i-1)<=limit);
    if(!next){notes.push('所选份数超过余量，请确认是否换菜。');return finish(null);}
    selected.push(next);
  }
  const query=(body.query||'').replace(/(?:不能|不要|不想|不|别|免)(?:喝|吃)?(?:酒精|米酒|酒|饮料|卤蛋|小菜|套餐)/g,'');
  for(const [cat,wants] of [['side',/小菜|配菜|套餐/],['drink',/饮料|饮品|想喝|套餐/]]) {
    if(!wants.test(query)||selected.some(c=>c.d.category===cat))continue;
    const extra=candidates.filter(c=>c.d.category===cat).sort((a,b)=>b.score-a.score||a.cost-b.cost).find(c=>cheapest([...selected,c],0)<=limit);
    if(extra)selected.push(extra);
  }
  return finish(selected,minimum);
}

export function priceOrder(menu, b) {
  const tableNo = str(b.tableNo, 16);
  requireThat(/^[\p{L}\p{N} -]+$/u.test(tableNo) && maskPII(tableNo) === tableNo, '桌号无效');
  const diningType = oneOf(b.diningType, ['dine_in','takeout']);
  const notes = strings(b.notes, 12, 80).map(maskPII);
  const noteText=notes.join('，');
  requireThat(!b.splitRequired&&!b.groups?.length&&!b.requiresConfirmation,'请先确认分单和忌口要求',422);
  requireThat(!/过敏|不耐受/.test([noteText,...strings(b.dietaryAvoid)].join('，'))&&!unknownAvoidance(noteText,parseDietaryConstraints),'请先向店员核实配料',422);
  const dietaryAvoid = parseDietaryConstraints(noteText, b.dietaryAvoid);
  requireThat(Array.isArray(b.items) && b.items.length && b.items.length <= menu.length, '请选择菜品');
  const seen = new Set();
  const items = b.items.map(i => {
    const d = lookup(menu,i?.itemId);
    requireThat(!seen.has(d.id) && !d.system, '不能重复提交菜品或手动添加包装');
    seen.add(d.id);
    requireThat(!d.hidden && !d.soldOut && d.stock!==0, '菜品已售罄',409);
    requireThat(d.stock==null || i.qty<=d.stock, d.name+'仅余 '+d.stock+' 份，请调整份数',409);
    requireThat(!getItemAllergens(d).some(k=>dietaryAvoid.includes(k)), '菜品与忌口冲突',422);
    requireThat(i.unitPriceCents === undefined || i.unitPriceCents === d.priceCents,'菜单价格有变，请重新确认',409);
    return line(d, number(i.qty,1,99));
  });
  return { tableNo,diningType,notes,dietaryAvoid,items,...packaging(menu,diningType,items) };
}
