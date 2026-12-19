// AI 自由创意海报与小红书图文动态生成引擎（#20 陶仙居鱼籽炸酱面）
// 在线优先通过 saig-work-ai.mjs 调共享网关 POST /work/20 (deepseek-flash) 实时生成文案、动态配色、版式与定制安全 SVG 纹样；
// 离线/单测平滑回退至基于输入主题语义 + 哈希的多样化参数与程序化矢量生成引擎；
// 生成结果必须经过严格 SVG 白名单净化与 checkDeep() 广告法合规强校验后方可落盘渲染。
import { createHash } from 'node:crypto';
import { callWorkAI } from './saig-work-ai.mjs';
import { sanitizeSvgFragment, sanitizeHexColor } from './svg-sanitizer.mjs';
import { checkText, ComplianceError } from './compliance.mjs';
import { DEFAULT_COPY, saveCopy, assertCopy } from './copy.mjs';
import {copyMenu, inStock, storeClaims, sensitive} from './store-facts.mjs';


export const LAYOUT_STYLES = ['classic_frame', 'editorial_split', 'modern_poster', 'warm_card'];

export const LAYOUT_LABELS = {
  classic_frame: '经典国潮框景',
  editorial_split: '杂志分栏编辑风',
  modern_poster: '现代几何海报',
  warm_card: '温润手账画卡',
};

export const DEFAULT_PALETTE = {
  bg: '#BF4B33',
  bg2: '#7A2519',
  accent: '#C95A3C',
  gold: '#F2B84B',
  ink: '#2B1D16',
  paper: '#FAF1DF',
  band: '#3A140C',
};

const PALETTE_PRESETS = [
  {
    key: 'winter_gold',
    match: /冬至|热汤|暖冬|饺|汤面|暖金|国潮|红金|年味|新春|腊月/,
    layoutStyle: 'classic_frame',
    promoBadge: '冬至限定',
    palette: { bg: '#9F2B21', bg2: '#5B1410', accent: '#C8522E', gold: '#F2C15A', ink: '#2A1812', paper: '#FBF2DF', band: '#3D130D' },
    motifKind: 'winter_dumpling',
    motifName: '冬至热汤团圆纹',
  },
  {
    key: 'summer_journal',
    match: /毕业|学生|校园|夏日|清爽|手账|冰镇|酸梅|青春|暑假|清新/,
    layoutStyle: 'warm_card',
    promoBadge: '夏日限定',
    palette: { bg: '#2B6E68', bg2: '#1C4B4C', accent: '#489B8B', gold: '#F2C65E', ink: '#1D2F2D', paper: '#F4F8F2', band: '#163839' },
    motifKind: 'summer_breeze',
    motifName: '清爽夏日波浪手账纹',
  },
  {
    key: 'sakura_editorial',
    match: /樱花|春日|赏花|春风|汉口|江滩|文艺|杂志|约会|踏青/,
    layoutStyle: 'editorial_split',
    promoBadge: '春日赏味',
    palette: { bg: '#A63D55', bg2: '#6B2135', accent: '#D8758A', gold: '#F1C27D', ink: '#2D1A21', paper: '#FDF4F2', band: '#491524' },
    motifKind: 'sakura_bloom',
    motifName: '江城樱花瓣几何纹',
  },
  {
    key: 'night_market',
    match: /夜宵|深夜|夜市|江湖|红油|麻辣|啤酒|下班|周末|热辣/,
    layoutStyle: 'modern_poster',
    promoBadge: '夜宵热拌',
    palette: { bg: '#25334F', bg2: '#141D30', accent: '#D96B38', gold: '#F3B749', ink: '#1A202E', paper: '#F6F1E6', band: '#101829' },
    motifKind: 'lantern_wave',
    motifName: '江城灯火浪纹徽章',
  },
  {
    key: 'autumn_osmanthus',
    match: /中秋|桂花|秋日|团圆|重阳|金秋|丰收|老味道|双人/,
    layoutStyle: 'editorial_split',
    promoBadge: '金秋上新',
    palette: { bg: '#8C4B1F', bg2: '#55290E', accent: '#C67A34', gold: '#F4CA64', ink: '#2B1B10', paper: '#FBF3E2', band: '#3D1E0B' },
    motifKind: 'osmanthus_moon',
    motifName: '金秋桂月云纹',
  },
  {
    key: 'ink_modern',
    match: /过早|清晨|晨起|极简|现代|青瓷|茶|简约|通勤|工作日/,
    layoutStyle: 'modern_poster',
    promoBadge: '现煮上新',
    palette: { bg: '#2F5468', bg2: '#1C3544', accent: '#5D8A9C', gold: '#E8B85C', ink: '#19262E', paper: '#F4F5F0', band: '#152834' },
    motifKind: 'celadon_lattice',
    motifName: '江城青瓷几何浪纹',
  },
];

function hashBytes(seedText) {
  return createHash('sha256').update(String(seedText || 'taoxianju')).digest();
}

function stripNonPrintChars(s) {
  return String(s ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateChars(s, maxLen) {
  const arr = [...String(s ?? '')];
  return arr.length <= maxLen ? arr.join('') : arr.slice(0, maxLen).join('');
}

function buildProceduralMotifSvg(kind, palette, seedBuf) {
  const g1 = palette.gold;
  const a1 = palette.accent;
  const p1 = palette.paper;
  const b1 = palette.bg;
  const phase = (seedBuf[0] % 7) - 3;
  const nPetals = 5 + (seedBuf[1] % 4);
  const ringR = 76 + (seedBuf[2] % 10);

  if (kind === 'winter_dumpling') {
    const rays = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i * 30 * Math.PI) / 180;
      const x1 = (100 + Math.cos(ang) * 76).toFixed(1);
      const y1 = (100 + Math.sin(ang) * 76).toFixed(1);
      const x2 = (100 + Math.cos(ang) * 90).toFixed(1);
      const y2 = (100 + Math.sin(ang) * 90).toFixed(1);
      rays.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${g1}" stroke-width="2" stroke-linecap="round" opacity="0.65"/>`);
    }
    return `<g>
      <circle cx="100" cy="100" r="${ringR}" fill="none" stroke="${g1}" stroke-width="2.2" stroke-dasharray="6 4" opacity="0.72"/>
      <circle cx="100" cy="100" r="64" fill="${a1}" fill-opacity="0.22" stroke="${g1}" stroke-width="1.5"/>
      ${rays.join('')}
      <path d="M50 116 Q100 58 150 116 Q100 132 50 116 Z" fill="${p1}" fill-opacity="0.92" stroke="${g1}" stroke-width="2.4"/>
      <path d="M58 112 Q78 88 100 84 Q122 88 142 112" fill="none" stroke="${b1}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M74 68 C68 54 80 46 74 34" fill="none" stroke="${g1}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M100 62 C94 46 106 38 100 24" fill="none" stroke="${p1}" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M126 68 C120 54 132 46 126 34" fill="none" stroke="${g1}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M44 142 Q72 130 100 142 T156 142" fill="none" stroke="${g1}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M56 156 Q80 146 100 156 T144 156" fill="none" stroke="${p1}" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>
    </g>`;
  }

  if (kind === 'summer_breeze') {
    const stars = [];
    for (let i = 0; i < 6; i++) {
      const a = ((i * 60 + phase * 6) * Math.PI) / 180;
      const cx = (100 + Math.cos(a) * 74).toFixed(1);
      const cy = (100 + Math.sin(a) * 74).toFixed(1);
      stars.push(`<circle cx="${cx}" cy="${cy}" r="${3.5 + (i % 2) * 2}" fill="${g1}" opacity="0.85"/>`);
    }
    return `<g>
      <rect x="24" y="24" width="152" height="152" rx="28" fill="${a1}" fill-opacity="0.18" stroke="${g1}" stroke-width="2" stroke-dasharray="8 5"/>
      <circle cx="100" cy="86" r="38" fill="${g1}" fill-opacity="0.32" stroke="${g1}" stroke-width="2"/>
      <polygon points="100,40 109,64 135,64 114,79 122,104 100,89 78,104 86,79 65,64 91,64" fill="${p1}" fill-opacity="0.88" stroke="${g1}" stroke-width="1.8"/>
      <path d="M34 132 Q67 116 100 132 T166 132" fill="none" stroke="${p1}" stroke-width="3" stroke-linecap="round"/>
      <path d="M42 150 Q71 136 100 150 T158 150" fill="none" stroke="${g1}" stroke-width="2.4" stroke-linecap="round"/>
      ${stars.join('')}
    </g>`;
  }

  if (kind === 'sakura_bloom') {
    const petals = [];
    for (let i = 0; i < nPetals; i++) {
      const deg = (i * (360 / nPetals) + phase * 4).toFixed(1);
      petals.push(`<path d="M100 100 C84 74 86 42 100 30 C114 42 116 74 100 100 Z" fill="${p1}" fill-opacity="0.82" stroke="${g1}" stroke-width="1.8" transform="rotate(${deg} 100 100)"/>`);
    }
    return `<g>
      <circle cx="100" cy="100" r="84" fill="none" stroke="${g1}" stroke-width="1.6" stroke-dasharray="4 5" opacity="0.7"/>
      <circle cx="100" cy="100" r="70" fill="${a1}" fill-opacity="0.22"/>
      ${petals.join('')}
      <circle cx="100" cy="100" r="14" fill="${g1}" stroke="${b1}" stroke-width="2"/>
      <circle cx="100" cy="100" r="6" fill="${p1}"/>
    </g>`;
  }

  if (kind === 'lantern_wave') {
    return `<g>
      <polygon points="100,14 176,56 176,144 100,186 24,144 24,56" fill="${a1}" fill-opacity="0.18" stroke="${g1}" stroke-width="2"/>
      <rect x="84" y="28" width="32" height="10" rx="3" fill="${g1}"/>
      <ellipse cx="100" cy="92" rx="44" ry="52" fill="${a1}" fill-opacity="0.68" stroke="${g1}" stroke-width="2.4"/>
      <ellipse cx="100" cy="92" rx="24" ry="52" fill="none" stroke="${g1}" stroke-width="1.6"/>
      <line x1="100" y1="40" x2="100" y2="144" stroke="${p1}" stroke-width="1.5" opacity="0.8"/>
      <rect x="86" y="144" width="28" height="9" rx="3" fill="${g1}"/>
      <line x1="92" y1="153" x2="90" y2="174" stroke="${g1}" stroke-width="2" stroke-linecap="round"/>
      <line x1="100" y1="153" x2="100" y2="178" stroke="${p1}" stroke-width="2" stroke-linecap="round"/>
      <line x1="108" y1="153" x2="110" y2="174" stroke="${g1}" stroke-width="2" stroke-linecap="round"/>
      <path d="M30 162 Q65 148 100 162 T170 162" fill="none" stroke="${p1}" stroke-width="2" opacity="0.65"/>
    </g>`;
  }

  if (kind === 'osmanthus_moon') {
    const blossoms = [];
    for (let i = 0; i < 6; i++) {
      const a = ((i * 60 + 20) * Math.PI) / 180;
      const cx = (100 + Math.cos(a) * 66).toFixed(1);
      const cy = (100 + Math.sin(a) * 66).toFixed(1);
      blossoms.push(`<circle cx="${cx}" cy="${cy}" r="6" fill="${g1}" opacity="0.9"/><circle cx="${cx}" cy="${cy}" r="2.2" fill="${b1}"/>`);
    }
    return `<g>
      <circle cx="100" cy="100" r="82" fill="none" stroke="${g1}" stroke-width="1.8" opacity="0.6"/>
      <circle cx="100" cy="94" r="46" fill="${g1}" fill-opacity="0.78" stroke="${p1}" stroke-width="2"/>
      <path d="M36 132 Q68 112 100 128 Q132 144 164 124" fill="none" stroke="${p1}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M48 148 Q78 134 106 146 Q134 158 156 144" fill="none" stroke="${g1}" stroke-width="2.2" stroke-linecap="round"/>
      ${blossoms.join('')}
    </g>`;
  }

  // celadon_lattice / 默认程序化江城几何纹
  const diamonds = [];
  for (let i = 0; i < 4; i++) {
    const deg = i * 45 + phase * 3;
    diamonds.push(`<rect x="52" y="52" width="96" height="96" rx="10" fill="none" stroke="${i % 2 === 0 ? g1 : p1}" stroke-width="${i % 2 === 0 ? 2.2 : 1.4}" opacity="${i % 2 === 0 ? 0.8 : 0.55}" transform="rotate(${deg} 100 100)"/>`);
  }
  return `<g>
    <circle cx="100" cy="100" r="${ringR}" fill="${a1}" fill-opacity="0.2" stroke="${g1}" stroke-width="1.8"/>
    ${diamonds.join('')}
    <circle cx="100" cy="100" r="24" fill="${g1}" fill-opacity="0.82"/>
    <path d="M40 144 Q70 126 100 144 T160 144" fill="none" stroke="${p1}" stroke-width="2.4" stroke-linecap="round"/>
  </g>`;
}

function pickPresetAndLayout(prompt, style, mood) {
  const text = `${prompt || ''} ${style || ''} ${mood || ''}`;
  const seedBuf = hashBytes(`${prompt}|${style}|${mood}`);
  const matched = PALETTE_PRESETS.find((p) => p.match.test(text));
  const preset = matched || PALETTE_PRESETS[seedBuf[0] % PALETTE_PRESETS.length];

  // 根据 style 显式偏好映射构图版式
  let layoutStyle = preset.layoutStyle;
  if (/editorial|杂志|分栏/.test(text)) layoutStyle = 'editorial_split';
  else if (/modern|现代|几何/.test(text)) layoutStyle = 'modern_poster';
  else if (/journal|手账|画卡|清新|温暖/.test(text)) layoutStyle = 'warm_card';
  else if (/guochao|国潮|经典|框景/.test(text)) layoutStyle = 'classic_frame';
  else if (!matched) layoutStyle = LAYOUT_STYLES[seedBuf[3] % LAYOUT_STYLES.length];

  // 对未命中固定预设的不同输入，基于哈希微调主色与点缀色，确保视觉真正随主题变化
  const palette = { ...preset.palette };
  if (!matched && seedBuf[4] % 2 === 1) {
    const alt = PALETTE_PRESETS[(seedBuf[0] + 2) % PALETTE_PRESETS.length].palette;
    palette.accent = alt.accent;
    palette.gold = alt.gold;
  }

  return { preset, layoutStyle, palette, seedBuf };
}

// 只让风格与版式自由变化。商品、服务和价格由门店记录生成，原始输入不进视觉任务。
function campaignFacts(prompt,copy) {
  const menu=copyMenu(copy),text=String(prompt||'').normalize('NFKC');
  const {mentions,hits}=storeClaims(text,menu,copy.store);
  const excluded=new Set();
  let chosen;
  for(const {dish,at} of mentions){
    if(/(?:别|不要|不推|不放|先去掉|取消|不用|去掉|不选|换掉)(?:再|推荐|主推|宣传|写|放|选|用)*\s*$/.test(text.slice(0,at))){
      excluded.add(dish.id);
      if(chosen?.id===dish.id)chosen=null;
    }else{
      excluded.delete(dish.id);chosen=dish;
    }
  }
  const available=d=>d&&inStock(d)&&!excluded.has(d.id);
  if(chosen&&!available(chosen))throw new ComplianceError(hits);
  chosen??=menu.find(d=>d.id===copy.poster1.priceItem&&available(d))||menu.find(d=>!d.parts&&available(d));
  if(!chosen)throw new ComplianceError([{category:'stock',label:'请先核实可售菜品',word:'菜单'}]);
  const theme=text.match(/冬至|春分|立春|元宵|中秋|春节|端午|毕业季?|开学季?|劳动节|国庆|元旦|七夕|樱花季?|夏日|初夏|秋日|初冬|周末|团圆|早春|盛夏|初秋|新年|江城|过早/g)?.at(-1)||'江城';
  const styleHints=text.match(/暖金|暖红|陶红|青绿|清爽|冷色|暖色|手账|国潮|水墨|杂志|分栏|现代|几何|清新|复古|极简|插画|温暖|简约|留白|明快/g)||[];
  const promptSummary=[theme,...new Set(styleHints.slice(-6))].join(' · ');
  const warnings=new Set(hits.map(h=>h.label));
  if(!copy.store.hours)warnings.add('未登记营业时间，已省略时段');
  if(/限定|折扣|优惠|赠送|限量|学生套餐|特价|上新/.test(text))warnings.add('未核实的促销或新套餐未写入');
  return {chosen,theme,promptSummary,warnings:[...warnings]};
}

export function generateLocalCampaign({ prompt, style = 'auto', mood = 'warm', currentCopy = DEFAULT_COPY } = {}) {
  const facts=campaignFacts(prompt,currentCopy);
  const {chosen,theme,promptSummary}=facts;
  const {preset,layoutStyle,palette,seedBuf}=pickPresetAndLayout(promptSummary,style,mood);
  const motifSvg=buildProceduralMotifSvg(preset.motifKind,palette,seedBuf);
  const next=structuredClone(currentCopy),{store}=next;
  const promoBadge=theme+'食记';
  const shop=store.short||store.name;
  const price=chosen.name+' '+chosen.price+' 元 / '+(chosen.unit||'套');
  const opening=store.hours?'营业时间 '+store.hours:'';
  const lines=[shop+' · '+promoBadge,price,chosen.desc,store.service,opening,
    '价格以门店公示为准，图片为AI辅助生成示意，以实际出品为准。'];
  // 套餐和没有对应画面的单品只出现在图文正文，保留原有配图的主菜。
  const matchedArt=['yz-classic','hot-dry','plum','lu-lotus'].includes(chosen.id);
  const primary=matchedArt?chosen:copyMenu(next).find(d=>d.id===next.poster1.priceItem);
  if(!inStock(primary))throw new ComplianceError([{category:'stock',word:primary.name,label:'请先更换已售罄的主图菜品'}]);
  const detail=(primary.desc||primary.name).split(/\s*[·，、]\s*/);
  const prefix=shop+' · '+theme;
  Object.assign(next.poster1,{
    kicker:prefix,titleA:theme+'来相聚',titleB:'尝尝店里的味道',
    dish:primary.name,priceItem:primary.id,slogan:primary.desc||store.service,
    dishEn:primary.id===DEFAULT_COPY.poster1.priceItem?DEFAULT_COPY.poster1.dishEn:'',
    chips:['菜品','风味','到店','用餐'],chipsSub:[primary.name,detail.join(' · '),store.hours||'时段请向门店确认',store.service],
  });
  next.poster2.kicker=prefix;
  Object.assign(next.xhs.cards[0],{kicker:prefix,title:theme+'食记\n'+primary.name,subtitle:primary.desc||store.service});
  next.xhs.cards[5].subtitle=[store.service,opening].filter(Boolean).join(' · ');
  next.xhs.post={
    title:truncateChars(theme+'食记｜'+chosen.name,20),
    body:lines.filter(Boolean).join('\n'),
    tags:[shop,chosen.name,theme+'食记','门店菜单','武汉美食'].map(t=>'#'+t.replace(/\s/g,'')),
  };
  next.visualTheme = {
    prompt: promptSummary,
    style: String(style || 'auto').slice(0, 24),
    mood: String(mood || 'warm').slice(0, 24),
    layoutStyle,
    palette,
    promoBadge,
    motifName: preset.motifName,
    motifSvg,
    modelSource: 'local-dynamic-theme-engine',
    generatedAt: new Date().toISOString(),
  };

  return next;
}

export function normalizeVisualTheme(rawTheme, fallbackTheme, modelSource) {
  const src = rawTheme && typeof rawTheme === 'object' ? rawTheme : {};
  const fb = fallbackTheme || {
    prompt: '陶仙居创意主题',
    style: 'auto',
    mood: 'warm',
    layoutStyle: 'classic_frame',
    palette: DEFAULT_PALETTE,
    promoBadge: '招牌上新',
    motifName: '江城几何装饰纹',
    motifSvg: '',
  };
  const srcPal = src.palette && typeof src.palette === 'object' ? src.palette : {};
  const fbPal = fb.palette || DEFAULT_PALETTE;

  const palette = {
    bg: sanitizeHexColor(srcPal.bg, fbPal.bg),
    bg2: sanitizeHexColor(srcPal.bg2, fbPal.bg2),
    accent: sanitizeHexColor(srcPal.accent, fbPal.accent),
    gold: sanitizeHexColor(srcPal.gold, fbPal.gold),
    ink: sanitizeHexColor(srcPal.ink, fbPal.ink),
    paper: sanitizeHexColor(srcPal.paper, fbPal.paper),
    band: sanitizeHexColor(srcPal.band, fbPal.band),
  };

  const layoutStyle = LAYOUT_STYLES.includes(src.layoutStyle) ? src.layoutStyle : fb.layoutStyle;
  const promoBadge = truncateChars(stripNonPrintChars(src.promoBadge || fb.promoBadge || '招牌上新'), 8) || '招牌上新';
  const motifName = truncateChars(stripNonPrintChars(src.motifName || fb.motifName || 'AI 定制矢量纹样'), 20) || 'AI 定制矢量纹样';

  const sanitized = sanitizeSvgFragment(src.motifSvg || '', { fallbackSvg: fb.motifSvg || '' });

  return {
    visualTheme: {
      prompt: truncateChars(stripNonPrintChars(fb.prompt || ''), 60),
      style: fb.style,
      mood: fb.mood,
      layoutStyle,
      palette,
      promoBadge,
      motifName,
      motifSvg: sanitized.svg,
      modelSource: modelSource || fb.modelSource || 'local-dynamic-theme-engine',
      generatedAt: new Date().toISOString(),
    },
    svgSanitizer: {
      elementCount: sanitized.elementCount,
      strippedCount: sanitized.strippedCount,
      strippedReasons: sanitized.strippedReasons,
      usedFallback: sanitized.usedFallback,
    },
  };
}

const CAMPAIGN_SCHEMA = JSON.stringify({
  visualTheme:{
    layoutStyle:LAYOUT_STYLES.join('|'),palette:DEFAULT_PALETTE,
    motifSvg:'200×200 画布内的纯几何矢量纹样，禁止文本、脚本、链接、画像或图片'
  }
});

async function design(work,params,timeoutMs){
  let timer;
  try{
    return await Promise.race([work('20',{...params,timeoutMs}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,reason:'timeout'}),timeoutMs);})]);
  }catch{return {ok:false,reason:'unavailable'};}
  finally{clearTimeout(timer);}
}

export async function generateCampaign(
  { prompt = '', style = 'auto', mood = 'warm', strictCompliance = false, dryRun = false } = {},
  { currentCopy = DEFAULT_COPY, env = process.env, work=callWorkAI, timeoutMs=1200 } = {},
) {
  const trimmedPrompt = String(prompt || '').trim();
  if (!trimmedPrompt) {
    const e = new Error('请输入想要生成的海报活动主题或创意描述');
    e.status = 400;
    throw e;
  }
  if (trimmedPrompt.length > 260) {
    const e = new Error('主题描述过长，请控制在 260 字以内');
    e.status = 400;
    throw e;
  }

  const promptHits = checkText(trimmedPrompt, 'prompt');
  if (strictCompliance && promptHits.length) {
    throw new ComplianceError(promptHits);
  }

  style=['auto','guochao','editorial','modern','journal'].includes(style)?style:'auto';
  mood=['warm','fresh','festive','refined'].includes(mood)?mood:'warm';
  const {chosen,promptSummary,warnings}=campaignFacts(trimmedPrompt,currentCopy);
  const localBase = generateLocalCampaign({prompt:trimmedPrompt,style,mood,currentCopy});
  const t0=Date.now();
  const result=await design(work,{
    action:'generate_campaign',
    input:{prompt:promptSummary,style,mood,product:sensitive(chosen.name)?'':chosen.name},
    context:{role:'根据主题和菜品选择版式、配色及抽象纹样。不返回商品、价格、活动或营业信息。'},
    schema:CAMPAIGN_SCHEMA,env,
  },timeoutMs);
  const art=result?.ok&&result.data?.visualTheme;
  const accepted=art&&typeof art==='object'&&
    (LAYOUT_STYLES.includes(art.layoutStyle)||typeof art.motifSvg==='string'||art.palette&&typeof art.palette==='object');
  const aiRes=accepted?result:{ok:false,reason:result?.reason||'invalid-theme'};
  const modelSource=accepted?(result.model||'work-20'):'local-dynamic-theme-engine';
  const merged=localBase;
  const rawVt=accepted?{layoutStyle:art.layoutStyle,palette:art.palette,motifSvg:typeof art.motifSvg==='string'?art.motifSvg:''}:localBase.visualTheme;
  const { visualTheme, svgSanitizer } = normalizeVisualTheme(rawVt, localBase.visualTheme, modelSource);
  if (currentCopy?.visualTheme?.heroArt && !visualTheme.heroArt) {
    visualTheme.heroArt = currentCopy.visualTheme.heroArt;
  }
  merged.visualTheme = visualTheme;

  const purifiedWords=[...new Set(promptHits.map(h=>h.word))];
  const facts={productId:chosen.id,product:chosen.name,price:chosen.price,hours:currentCopy.store.hours||null,warnings};
  if(merged.poster1.priceItem!==chosen.id)warnings.push('本品暂无对应主图，已更新图文正文，海报保留原主图菜品');
  assertCopy(merged);

  const rec = dryRun
    ? { rev: 0, updatedAt: new Date().toISOString(), copy: merged }
    : saveCopy(merged);

  return {
    ok: true,
    facts, previewOnly:dryRun,
    rev: rec.rev,
    updatedAt: rec.updatedAt,
    model_source: modelSource,
    fallback_used: !aiRes.ok,
    fallback_reason: aiRes.ok ? null : (aiRes.reason || 'offline'),
    latency_ms: Date.now() - t0,
    visualTheme: rec.copy.visualTheme,
    copy: rec.copy,
    compliance: {
      passed: true,
      purifiedCount: purifiedWords.length,
      purifiedWords,
      note: purifiedWords.length
        ? `已自动过滤并合规化 ${purifiedWords.length} 处敏感/违禁词（${purifiedWords.join('、')}），最终文案通过 checkDeep() 0 违规校验`
        : '全部生成文案已通过 checkDeep() 广告法合规强校验（0 违规词），并保留「AI辅助生成」显式标识',
    },
    svgSanitizer,
  };
}
