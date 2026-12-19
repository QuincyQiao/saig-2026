import {copyMenu,storeClaims,validHours} from './store-facts.mjs';
// 文案与菜单数据（自拟菜品素材，价格为本方案拟定，上线前与店家逐项确认，可在页面现场改价/改字）
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDeep, ComplianceError } from './compliance.mjs';
import { sanitizeSvgFragment, sanitizeHexColor } from './svg-sanitizer.mjs';
import { sanitizeHeroArtRef } from './artpack.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const dataDir = () => process.env.DATA_DIR || join(ROOT, 'data');

export const DEFAULT_COPY = {
  store: {
    name: '陶仙居鱼籽炸酱面',
    hours: '',
    short: '陶仙居',
    style: '老汉口风味面馆',
    service: '现点现煮 · 堂食 / 打包',
    spice: '辣度可选：不辣 / 微辣 / 中辣',
    note: '图片为 AI 辅助生成示意，实物以门店出品为准；价格以门店公示为准',
  },
  poster1: {
    kicker: '陶仙居 · 老汉口风味面馆',
    titleA: '一碗滚烫的',
    titleB: '江城老味道',
    dish: '招牌鱼籽炸酱面',
    dishEn: 'FISH ROE ZHAJIANG NOODLES · WUHAN',
    priceItem: 'yz-classic',
    slogan: '热面趁热拌，鱼籽粒粒香',
    chips: ['现煮碱水面', '手炒肉丁炸酱', '金黄鱼籽', '葱花黄瓜丝'],
    chipsSub: ['过水一烫就上桌', '甜面酱慢火炒香', '入口轻轻爆开', '颜色口感都清爽'],
  },
  poster2: {
    kicker: '过早时间 · 陶仙居',
    titleA: '晨起一碗热干面',
    titleB: '鲜卤配酸梅汤',
    intro: '芝麻酱现调，碱水面过热水一烫就拌；配几片鲜卤藕、一杯冰镇酸梅汤，江城的早晨从这一桌开始。',
    items: ['hot-dry', 'lu-lotus', 'plum'],
    combo: 'combo-morning',
    slogan: '过早 · 现拌现吃',
  },
  menu: {
    title: '陶仙居 · 新菜单',
    subtitle: '鱼籽炸酱面 · 老汉口风味面馆',
    sections: [
      {
        id: 'noodles', name: '招牌拌面', en: 'SIGNATURE NOODLES', icon: 'bowl',
        items: [
          { id: 'yz-classic', name: '招牌鱼籽炸酱面', desc: '碱水面 · 手炒炸酱 · 金黄鱼籽', price: 18, unit: '碗' },
          { id: 'yz-double', name: '双份鱼籽炸酱面', desc: '鱼籽加一份，酱香更足', price: 25, unit: '碗' },
          { id: 'yz-beef', name: '卤牛肉鱼籽炸酱面', desc: '加鲜卤牛肉片', price: 26, unit: '碗' },
          { id: 'hot-dry', name: '麻酱热干面', desc: '芝麻酱 · 萝卜丁 · 葱花', price: 10, unit: '碗' },
          { id: 'yz-hotdry', name: '鱼籽热干面', desc: '热干面加一勺鱼籽', price: 15, unit: '碗' },
        ],
      },
      {
        id: 'snacks', name: '武汉特色小吃', en: 'WUHAN SNACKS', icon: 'snack',
        items: [
          { id: 'doupi', name: '三鲜豆皮', desc: '糯米 · 香干 · 鲜肉丁', price: 12, unit: '份' },
          { id: 'mianwo', name: '面窝', desc: '外脆里软，现炸', price: 3, unit: '个' },
          { id: 'lu-lotus', name: '鲜卤藕片', desc: '粉藕切片，卤香入味', price: 12, unit: '份' },
          { id: 'lu-egg', name: '卤蛋', desc: '每日现卤', price: 3, unit: '个' },
          { id: 'lu-qianzhang', name: '卤千张', desc: '豆香软韧', price: 8, unit: '份' },
        ],
      },
      {
        id: 'drinks', name: '冰镇饮品', en: 'ICED DRINKS', icon: 'cup',
        items: [
          { id: 'plum', name: '冰镇酸梅汤', desc: '乌梅 · 山楂 · 桂花', price: 6, unit: '杯' },
          { id: 'plum-jug', name: '酸梅汤（1L 扎）', desc: '两三人分着喝', price: 18, unit: '扎' },
          { id: 'soy', name: '冰豆浆', desc: '现磨黄豆', price: 4, unit: '杯' },
        ],
      },
    ],
    combos: [
      { id: 'combo-yz', name: '鱼籽双人餐', parts: [['yz-classic', 2], ['lu-lotus', 1], ['plum', 2]], price: 49 },
      { id: 'combo-morning', name: '晨起双人餐', parts: [['hot-dry', 2], ['mianwo', 2], ['soy', 2]], price: 29 },
      { id: 'combo-feast', name: '江城双人桌', parts: [['yz-classic', 1], ['hot-dry', 1], ['doupi', 1], ['lu-lotus', 1], ['plum-jug', 1]], price: 59 },
    ],
    notes: ['价格单位：元，以门店公示为准', '辣度可选：不辣 / 微辣 / 中辣', '对芝麻、鱼籽等食材过敏请点单时告知店员'],
  },
  xhs: {
    cards: [
      { kicker: '陶仙居 · 店主手记', title: '一碗鱼籽炸酱面\n是怎么拌出来的', subtitle: '老汉口风味 · 现点现煮 · 18 元一碗', points: [] },
      {
        kicker: '这一碗里有什么', title: '一碗面，四样东西', subtitle: '图中序号对应下方说明',
        points: ['碱水面：现煮现捞，过一道热水就上桌', '炸酱：肉丁和甜面酱慢火炒香', '鱼籽：金黄小颗粒，入口轻轻爆开', '配菜：葱花和黄瓜丝，颜色口感都提一提'],
      },
      {
        kicker: '店里的吃法', title: '拌面四步走', subtitle: '热面要趁热拌，凉了酱就挂不住',
        points: ['先别急：面一上桌，先把酱和鱼籽看一眼', '翻到底：筷子从碗底往上翻，十来下', '挂上酱：每根面都裹上酱和鱼籽再开吃', '配一口：吃到一半，喝口冰镇酸梅汤'],
      },
      {
        kicker: '过早推荐', title: '晨起一碗热干面', subtitle: '鲜卤配酸梅汤，武汉人的早晨',
        points: ['麻酱热干面：芝麻酱现调，萝卜丁葱花', '鲜卤藕片：粉藕切片，卤香入味', '冰镇酸梅汤：乌梅山楂熬煮，加一点桂花'],
      },
      { kicker: '价格速览', title: '两个人来更划算', subtitle: '套餐价已含所列菜品，以门店公示为准', points: [] },
      {
        kicker: '到店小贴士', title: '来之前看一眼', subtitle: '江城的早晨，从一碗热面开始',
        points: ['辣度：不辣 / 微辣 / 中辣，点单时说', '打包：面和酱分开装，到家再拌', '过敏：对芝麻、鱼籽过敏请提前告知', '说明：图为 AI 辅助生成示意，以实物为准'],
      },
    ],
    post: {
      title: '江城老味道｜一碗鱼籽炸酱面的拌法',
      body: [
        '我们是武汉的陶仙居，一家做鱼籽炸酱面的小面馆。',
        '',
        '这碗面由四样东西组成：现煮的碱水面、慢火炒香的肉丁炸酱、一勺金黄的鱼籽，再撒上葱花和黄瓜丝。',
        '',
        '店里的吃法👇',
        '1️⃣ 面上桌先别急，看一眼酱和鱼籽',
        '2️⃣ 筷子从碗底往上翻十来下',
        '3️⃣ 每根面都挂上酱再开吃',
        '4️⃣ 吃到一半喝口冰镇酸梅汤',
        '',
        '早上来的话，可以试试麻酱热干面配鲜卤藕片，两个人点「晨起双人餐」29 元（热干面×2、面窝×2、冰豆浆×2）。',
        '',
        '辣度可选不辣 / 微辣 / 中辣，打包时面和酱分开装。对芝麻、鱼籽过敏的朋友请点单时告诉我们。',
        '',
        '📍 陶仙居鱼籽炸酱面（武汉）',
        '💰 招牌鱼籽炸酱面 18 元一碗，价格以门店公示为准',
        '',
        '⚠️ 本笔记图片为 AI 辅助生成的示意图（已在图片角落与文件元数据中标注），实物以门店出品为准。',
      ].join('\n'),
      tags: ['#武汉美食', '#武汉过早', '#鱼籽炸酱面', '#热干面', '#酸梅汤', '#江城老味道', '#陶仙居', '#武汉小吃', '#面馆日常'],
    },
  },
};

const clone = (o) => JSON.parse(JSON.stringify(o));

// 结构与价格校验：返回问题列表
export function validateStructure(c) {
  const errs = [];
  if(c.store?.hours&&!validHours(c.store.hours))errs.push('营业时间请填写 08:00-20:00 格式的起止时间，未确认请留空');
  const items = new Map();
  for (const s of c.menu?.sections || []) {
    if (!s.name) errs.push(`分类缺少名称：${s.id}`);
    for (const it of s.items || []) {
      if (!it.id || !it.name) errs.push('菜品缺少 id 或名称');
      if (typeof it.price !== 'number' || !Number.isFinite(it.price) || it.price <= 0 || it.price > 999) errs.push(`价格非法：${it.name} = ${it.price}`);
      if(it.soldOut!=null&&typeof it.soldOut!=='boolean'||it.stock!=null&&(!Number.isInteger(it.stock)||it.stock<0))
        errs.push('请核对'+it.name+'的售卖状态和库存');
      if(Math.abs(it.price*100-Math.round(it.price*100))>1e-6)errs.push('价格请保留到分');
      if (items.has(it.id)) errs.push(`菜品 id 重复：${it.id}`);
      items.set(it.id, it);
    }
  }
  const comboIds=new Set();
  for (const cb of c.menu?.combos || []) {
    if(!cb.id||!cb.name||items.has(cb.id)||comboIds.has(cb.id))errs.push('请核对套餐编号和名称');
    comboIds.add(cb.id);
    if(!Array.isArray(cb.parts)||!cb.parts.length)errs.push('套餐须有明细');
    let sum = 0;
    for (const [id, q] of cb.parts || []) {
      if(!Number.isSafeInteger(q)||q<1)errs.push("请核对套餐数量");
      const it = items.get(id);
      if (!it) errs.push(`套餐 ${cb.name} 引用了不存在的菜品 ${id}`);
      else sum += it.price * q;
    }
    if (!Number.isFinite(cb.price)||cb.price<=0||Math.abs(cb.price*100-Math.round(cb.price*100))>1e-6) errs.push(`套餐价格非法：${cb.name}`);
    else if (cb.price >= sum) errs.push(`套餐 ${cb.name} 价格 ${cb.price} 不低于单点合计 ${sum}，不能称“实惠”`);
  }
  for (const ref of [c.poster1?.priceItem, ...(c.poster2?.items || [])]) if (ref && !items.has(ref)) errs.push(`海报引用的菜品不存在：${ref}`);
  if (c.poster2?.combo && !(c.menu?.combos || []).some((x) => x.id === c.poster2.combo)) errs.push(`海报引用的套餐不存在：${c.poster2.combo}`);
  const post = c.xhs?.post || {};
  if ([...(post.title || '')].length > 20) errs.push(`小红书标题超过 20 字：${[...post.title].length} 字`);
  if ([...(post.body || '')].length > 1000) errs.push('小红书正文超过 1000 字');
  if ((post.tags || []).length > 10) errs.push('话题标签超过 10 个');
  for (const t of post.tags || []) if (!/^#\S+$/.test(t)) errs.push(`话题标签格式应为 #话题：${t}`);
  if ((c.xhs?.cards || []).length !== 6) errs.push('小红书图文必须为 6 张（1 封面 + 5 正文）');
  return errs;
}

export class ValidationError extends Error {
  constructor(errs) { super('数据校验失败：' + errs.join('；')); this.status = 400; this.errors = errs; }
}

// 只有未编辑的内置句子才跟随菜单。商家写入的金额仍逐项核对。
function refreshPriceReferences(copy, previous) {
  const before=copyMenu(previous),after=copyMenu(copy);
  const bind=(line,template,id)=>{
    const format=menu=>template.replace(/\d+ 元/,()=>menu.find(d=>d.id===id)?.price+' 元');
    return after.some(d=>d.id===id)&&line===format(before)?format(after):line;
  };
  const cover=copy.xhs.cards[0],defaults=DEFAULT_COPY.xhs;
  cover.subtitle=bind(cover.subtitle,defaults.cards[0].subtitle,'yz-classic');
  const lines=defaults.post.body.split('\n');
  const price=lines.find(l=>l.includes('💰')),combo=lines.find(l=>l.includes('晨起双人餐'));
  const generated=(item)=>item.name+' '+item.price+' 元 / '+(item.unit||'套');
  const linked=new Map();
  for(const item of before){
    const current=after.find(d=>d.id===item.id);
    if(current&&previous.xhs.post.body.split('\n').includes(generated(item)))linked.set(generated(item),generated(current));
  }
  copy.xhs.post.body=copy.xhs.post.body.split('\n').map(l=>
    linked.get(l)??bind(bind(l,price,'yz-classic'),combo,'combo-morning')).join('\n');
}

export function assertCopy(c,previous=DEFAULT_COPY) {
  if (c && typeof c === 'object' && c.visualTheme && typeof c.visualTheme === 'object') {
    const vt = c.visualTheme;
    if (typeof vt.motifSvg === 'string') {
      vt.motifSvg = sanitizeSvgFragment(vt.motifSvg).svg;
    }
    if (vt.palette && typeof vt.palette === 'object') {
      const defaults = { bg: '#BF4B33', bg2: '#7A2519', accent: '#C95A3C', gold: '#F2B84B', ink: '#2B1D16', paper: '#FAF1DF', band: '#3A140C' };
      for (const [k, fb] of Object.entries(defaults)) {
        if (vt.palette[k] !== undefined) vt.palette[k] = sanitizeHexColor(vt.palette[k], fb);
      }
    }
    if (vt.heroArt !== undefined) {
      const cleanHero = sanitizeHeroArtRef(vt.heroArt);
      if (cleanHero) vt.heroArt = cleanHero;
      else delete vt.heroArt;
    }
  }
  const hits = checkDeep(c);
  if (hits.length) throw new ComplianceError(hits);
  const errs = validateStructure(c);
  if (errs.length) throw new ValidationError(errs);
  const menu=copyMenu(c);
  const primary=menu.find(d=>d.id===c.poster1?.priceItem);
  if(!primary||c.poster1.dish!==primary.name||!['yz-classic','hot-dry','plum','lu-lotus'].includes(primary.id))throw new ValidationError(['主推菜名称与价签须来自同一份菜单记录。']);
  refreshPriceReferences(c,previous);
  const facts=marketingHits(c);
  if(facts.length)throw new ComplianceError(facts);
  return c;
}

export function marketingHits(c) {
  const menu=copyMenu(c),main=menu.find(d=>d.id===c.poster1.priceItem);
  const problems=[];
  for(const [key,value] of Object.entries({poster1:c.poster1,poster2:c.poster2,xhs:c.xhs,store:{...c.store,hours:undefined}})){
    const collect=(node,where)=>{
      if(typeof node==='string'){
        const selected=key==='poster1'||where.startsWith('xhs.cards.0.')?[main]:[];
        const claims=storeClaims(node,menu,c.store,selected.filter(Boolean));
        for(const h of claims.hits)problems.push({...h,where});
      }else if(node&&typeof node==='object')for(const [k,v] of Object.entries(node))collect(v,where+'.'+k);
    };
    collect(value,key);
  }
  return problems;
}

export function menuIndex(c) {
  const m = new Map();
  for (const s of c.menu.sections) for (const it of s.items) m.set(it.id, it);
  return m;
}
export function comboDetail(c, cb) {
  const idx = menuIndex(c);
  const parts = cb.parts.map(([id, q]) => ({ ...idx.get(id), qty: q }));
  const sum = parts.reduce((a, p) => a + p.price * p.qty, 0);
  return { ...cb, partsDetail: parts, sum, save: sum - cb.price, desc: parts.map((p) => `${p.name.replace(/（.*）/, '')}×${p.qty}`).join(' + ') };
}

// ---------- 持久化 ----------
function file() { return join(dataDir(), 'copy.json'); }
export function loadCopy() {
  if (!existsSync(file())) return clone(DEFAULT_COPY);
  try {
    const d = JSON.parse(readFileSync(file(), 'utf8'));
    return d.copy || clone(DEFAULT_COPY);
  } catch { return clone(DEFAULT_COPY); }
}
export function loadMeta(includeReceipt=false) {
  if (!existsSync(file())) return { rev: 0, updatedAt: null };
  try { const d = JSON.parse(readFileSync(file(), 'utf8')); return { rev: d.rev || 0, updatedAt: d.updatedAt, ...(includeReceipt && d.write ? {write:d.write} : {}) }; } catch { return { rev: 0, updatedAt: null }; }
}
export function saveCopy(c, receipt) {
  assertCopy(c, loadCopy());
  mkdirSync(dataDir(), { recursive: true });
  const meta = loadMeta();
  const rec = { rev: meta.rev + 1, updatedAt: new Date().toISOString(), copy: c };
  const staging=file()+'.writing-'+process.pid;
  writeFileSync(staging, JSON.stringify(receipt ? {...rec,write:receipt} : rec, null, 2));
  renameSync(staging,file());
  return rec;
}
export function resetCopy() { return saveCopy(clone(DEFAULT_COPY)); }

// 深合并补丁（数组整体替换）
export function mergePatch(base, patch) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return clone(patch);
  const out = Array.isArray(base) || typeof base !== 'object' || base === null ? {} : clone(base);
  for (const [k, v] of Object.entries(patch)) {
    if (['__proto__','prototype','constructor'].includes(k)) continue;
    out[k] = mergePatch(out[k], v);
  }
  return out;
}

export function logBlocked(entry) {
  try {
    mkdirSync(dataDir(), { recursive: true });
    appendFileSync(join(dataDir(), 'blocked.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  } catch { /* 记录失败不影响拦截 */ }
}
export function readBlocked(limit = 20) {
  const p = join(dataDir(), 'blocked.jsonl');
  if (!existsSync(p)) return [];
  return readFileSync(p, 'utf8').trim().split('\n').filter(Boolean).slice(-limit).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).reverse();
}
