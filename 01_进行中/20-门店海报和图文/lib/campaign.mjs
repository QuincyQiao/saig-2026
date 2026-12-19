// AI 自由创意海报与小红书图文动态生成引擎（#20 陶仙居鱼籽炸酱面）
// 在线优先通过 saig-work-ai.mjs 调共享网关 POST /work/20 (deepseek-flash) 实时生成文案、动态配色、版式与定制安全 SVG 纹样；
// 离线/单测平滑回退至基于输入主题语义 + 哈希的多样化参数与程序化矢量生成引擎；
// 生成结果必须经过严格 SVG 白名单净化与 checkDeep() 广告法合规强校验后方可落盘渲染。
import { createHash } from 'node:crypto';
import { callWorkAI } from './saig-work-ai.mjs';
import { sanitizeSvgFragment, sanitizeHexColor } from './svg-sanitizer.mjs';
import { checkDeep, checkText, ComplianceError } from './compliance.mjs';
import { DEFAULT_COPY, saveCopy, assertCopy } from './copy.mjs';
import { rewriteToCompliantCopy, hasAiLabelDeclaration } from './judge.mjs';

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

function extractThemeHeadline(cleanPrompt) {
  const core = cleanPrompt
    .replace(/[·•|｜/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const segs = core.split(/[，,。！？!\s]+/).filter(Boolean);
  const first = segs[0] || '江城鲜面季';
  const second = segs[1] || '';
  return { first, second, core };
}

export function generateLocalCampaign({ prompt, style = 'auto', mood = 'warm', currentCopy = DEFAULT_COPY } = {}) {
  const safePromptRaw = stripNonPrintChars(prompt || '江城老味道 · 鱼籽炸酱面季节上新');
  const cleanPrompt = rewriteToCompliantCopy(safePromptRaw, { channel: 'poster', requireAiLabel: false });
  const { preset, layoutStyle, palette, seedBuf } = pickPresetAndLayout(cleanPrompt, style, mood);
  const { first, second } = extractThemeHeadline(cleanPrompt);

  const shortTag = truncateChars(first.replace(/(?:陶仙居|鱼籽炸酱面|海报|图文|风格|风)/g, '').trim() || preset.promoBadge, 6) || preset.promoBadge;
  const titleA = truncateChars(first.length <= 8 ? first : first.slice(0, 7), 10) || '一碗滚烫的';
  const titleB = truncateChars(second && second.length >= 2 ? second : (first.length > 7 ? first.slice(7, 15) : '江城热面香'), 10) || '江城热面香';
  const promoBadge = truncateChars(shortTag, 6);
  const dish = /热汤|汤面/.test(cleanPrompt)
    ? '热汤鱼籽炸酱面'
    : /热干面/.test(cleanPrompt)
      ? '招牌麻酱热干面'
      : /双人|学生|套餐/.test(cleanPrompt)
        ? '招牌鱼籽双人餐'
        : '招牌鱼籽炸酱面';

  const motifSvg = buildProceduralMotifSvg(preset.motifKind, palette, seedBuf);
  const xhsTitle = truncateChars(`${promoBadge}｜${titleA}${titleB}`, 20);
  const tag1 = `#${truncateChars(promoBadge.replace(/\s+/g, ''), 8) || '陶仙居上新'}`;

  const next = JSON.parse(JSON.stringify(currentCopy || DEFAULT_COPY));
  next.poster1 = {
    ...next.poster1,
    kicker: `陶仙居 · ${promoBadge}主题季`,
    titleA,
    titleB,
    dish,
    dishEn: `TAOXIANJU · ${layoutStyle.toUpperCase().replace(/_/g, ' ')} · WUHAN`,
    slogan: `${promoBadge}现点现煮，鱼籽粒粒香`,
    chips: [
      `${promoBadge}现煮`,
      '手炒肉丁炸酱',
      '金黄鱼籽加量',
      '现拌热乎上桌',
    ],
    chipsSub: [
      '碱水面过水现捞',
      '甜面酱慢火炒香',
      '入口轻轻爆开',
      '门店明码标价',
    ],
  };
  next.poster2 = {
    ...next.poster2,
    kicker: `${promoBadge} · 陶仙居双人搭`,
    titleA: `${promoBadge}一桌鲜`,
    titleB: '拌面配鲜卤酸梅汤',
    intro: `围绕「${truncateChars(cleanPrompt, 24)}」推出门店组合：现煮拌面配鲜卤藕片与冰镇酸梅汤，堂食打包皆宜，价格以门店公示为准。`,
    slogan: `${promoBadge} · 现拌现吃`,
  };
  next.xhs = {
    ...next.xhs,
    cards: [
      { kicker: `陶仙居 · ${promoBadge}`, title: `${titleA}\n${titleB}`, subtitle: `${dish} · 现点现煮 · 价格以门店公示为准`, points: [] },
      {
        kicker: '主题亮点拆解',
        title: `${promoBadge}四重风味`,
        subtitle: '现点现煮，每一口都能吃出热乎香气',
        points: [
          '碱水面：现煮现捞，过水弹韧不坨',
          '肉丁炸酱：甜面酱与肉丁慢火现炒',
          '金黄鱼籽：粒粒分明，入口轻轻爆开',
          '清爽配菜：葱花黄瓜丝点缀提香',
        ],
      },
      {
        kicker: '门店吃法建议',
        title: '趁热拌面四步走',
        subtitle: '热面趁热翻拌，每根面都挂上酱香',
        points: [
          '先看料：面上桌先看金黄鱼籽与炸酱',
          '深翻底：筷子从碗底往上翻拌十来下',
          '裹匀酱：让面条均匀沾满肉丁与鱼籽',
          '配一杯：搭配门店冰镇酸梅汤更爽口',
        ],
      },
      {
        kicker: '搭餐推荐',
        title: `${promoBadge}配菜组合`,
        subtitle: '热面、鲜卤与酸梅汤一次配齐',
        points: [
          '麻酱热干面：现调芝麻酱配萝卜丁葱花',
          '鲜卤藕片：粉藕切片，卤香浓郁入味',
          '冰镇酸梅汤：乌梅山楂熬煮，带淡淡桂花香',
        ],
      },
      { kicker: '透明价目速览', title: '双人套餐更实惠', subtitle: '明细与价格均以门店现场公示为准', points: [] },
      {
        kicker: '到店温馨提示',
        title: `${promoBadge}到店指南`,
        subtitle: `陶仙居 · ${titleA}${titleB}`,
        points: [
          '辣度可选：不辣 / 微辣 / 中辣，点单告知即可',
          '贴心打包：面条与炸酱分开装，到家拌匀依旧筋道',
          '食材提示：对芝麻、鱼籽过敏的朋友请提前告知店员',
          '合规说明：本图文含 AI 辅助生成示意，以门店实物为准',
        ],
      },
    ],
    post: {
      title: xhsTitle,
      body: [
        `武汉陶仙居「${truncateChars(cleanPrompt, 32)}」主题上新来啦！`,
        '',
        `本次主打「${dish}」，延续老汉口现点现煮做法：现捞碱水面、慢火手炒肉丁炸酱、金黄鱼籽，再配清爽葱花黄瓜丝，趁热翻拌香气十足。`,
        '',
        '到店推荐搭配：',
        '1. 单人解馋：招牌鱼籽炸酱面配一杯冰镇酸梅汤',
        '2. 结伴分享：鱼籽双人餐或江城双人桌，套餐较单点更实惠',
        '3. 辣度任选：不辣 / 微辣 / 中辣，打包面酱分装',
        '',
        '门店地址：武汉陶仙居鱼籽炸酱面（价格与活动细则以门店公示为准）',
        '注：本笔记配图与版式为 AI辅助生成 创意示意（已在图角与文件元数据中标注），实物以门店出品为准。',
      ].join('\n'),
      tags: Array.from(new Set([tag1, '#陶仙居', '#武汉美食', '#鱼籽炸酱面', '#热干面', '#江城老味道', '#门店上新'])).slice(0, 8),
    },
  };

  next.visualTheme = {
    prompt: truncateChars(cleanPrompt, 60),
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

function mergeAiCampaignData(aiData, localBase) {
  const next = JSON.parse(JSON.stringify(localBase));
  if (!aiData || typeof aiData !== 'object') return next;

  const pickStr = (v, fb, maxLen = 80) => {
    if (typeof v !== 'string') return fb;
    const clean = stripNonPrintChars(v);
    return clean ? truncateChars(clean, maxLen) : fb;
  };

  // Poster 1（支持平铺或嵌套 poster1）
  const p1 = aiData.poster1 && typeof aiData.poster1 === 'object' ? aiData.poster1 : aiData;
  next.poster1.kicker = pickStr(p1.kicker, next.poster1.kicker, 28);
  next.poster1.titleA = pickStr(p1.titleA, next.poster1.titleA, 14);
  next.poster1.titleB = pickStr(p1.titleB, next.poster1.titleB, 14);
  next.poster1.dish = pickStr(p1.dish, next.poster1.dish, 18);
  next.poster1.dishEn = pickStr(p1.dishEn, next.poster1.dishEn, 48);
  next.poster1.slogan = pickStr(p1.slogan || p1.tagline, next.poster1.slogan, 24);

  const highlights = Array.isArray(p1.highlights) ? p1.highlights : (Array.isArray(p1.chips) ? p1.chips : null);
  if (highlights && highlights.length >= 2) {
    const chips = [];
    const chipsSub = [];
    for (let i = 0; i < 4; i++) {
      const h = highlights[i];
      if (typeof h === 'string') {
        const idx = h.indexOf('：');
        chips.push(truncateChars(stripNonPrintChars(idx > 0 ? h.slice(0, idx) : h), 10) || next.poster1.chips[i]);
        chipsSub.push(truncateChars(stripNonPrintChars(idx > 0 ? h.slice(idx + 1) : (Array.isArray(p1.chipsSub) ? p1.chipsSub[i] : next.poster1.chipsSub[i])), 14) || next.poster1.chipsSub[i]);
      } else if (h && typeof h === 'object') {
        chips.push(pickStr(h.title || h.label, next.poster1.chips[i], 10));
        chipsSub.push(pickStr(h.desc || h.sub, next.poster1.chipsSub[i], 14));
      } else {
        chips.push(next.poster1.chips[i]);
        chipsSub.push(next.poster1.chipsSub[i]);
      }
    }
    next.poster1.chips = chips;
    next.poster1.chipsSub = chipsSub;
  }

  // Poster 2
  const p2 = aiData.poster2 && typeof aiData.poster2 === 'object' ? aiData.poster2 : {};
  next.poster2.kicker = pickStr(p2.kicker, next.poster2.kicker, 28);
  next.poster2.titleA = pickStr(p2.titleA, next.poster2.titleA, 14);
  next.poster2.titleB = pickStr(p2.titleB, next.poster2.titleB, 14);
  next.poster2.intro = pickStr(p2.intro, next.poster2.intro, 90);
  next.poster2.slogan = pickStr(p2.slogan, next.poster2.slogan, 20);

  // XHS cards (必须恰好 6 张)
  const rawCards = Array.isArray(aiData.xhs?.cards) ? aiData.xhs.cards : (Array.isArray(aiData.xhsCards) ? aiData.xhsCards : null);
  if (rawCards && rawCards.length) {
    next.xhs.cards = next.xhs.cards.map((fbCard, i) => {
      const c = rawCards[i];
      if (!c || typeof c !== 'object') return fbCard;
      const pts = Array.isArray(c.points)
        ? c.points.map((x) => truncateChars(stripNonPrintChars(x), 42)).filter(Boolean).slice(0, 4)
        : fbCard.points;
      const rawTitle = typeof c.title === 'string'
        ? c.title.split('\n').map((ln) => truncateChars(stripNonPrintChars(ln), 14)).filter(Boolean).slice(0, 2).join('\n')
        : '';
      return {
        kicker: pickStr(c.kicker, fbCard.kicker, 18),
        title: rawTitle || fbCard.title,
        subtitle: pickStr(c.subtitle, fbCard.subtitle, 36),
        points: i === 0 || i === 4 ? [] : (pts.length ? pts : fbCard.points),
      };
    });
  }

  // XHS post
  const rawPost = aiData.xhs?.post && typeof aiData.xhs.post === 'object'
    ? aiData.xhs.post
    : (aiData.xhsPost && typeof aiData.xhsPost === 'object' ? aiData.xhsPost : null);
  if (rawPost) {
    if (typeof rawPost.title === 'string' && rawPost.title.trim()) {
      next.xhs.post.title = truncateChars(stripNonPrintChars(rawPost.title), 20);
    }
    if (typeof rawPost.body === 'string' && rawPost.body.trim()) {
      let body = rawPost.body.trim().slice(0, 880);
      if (!hasAiLabelDeclaration(body)) {
        body += '\n\n注：本笔记配图含 AI辅助生成 创意示意（已在图角与文件元数据中标注），实物与价格以门店公示为准。';
      }
      next.xhs.post.body = truncateChars(body, 990);
    }
    if (Array.isArray(rawPost.tags) && rawPost.tags.length) {
      const cleanTags = rawPost.tags
        .map((t) => stripNonPrintChars(t).replace(/\s+/g, ''))
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .filter((t) => /^#\S+$/.test(t));
      if (cleanTags.length) next.xhs.post.tags = [...new Set(cleanTags)].slice(0, 9);
    }
  }

  return next;
}

function purifyCampaignStrings(copyObj) {
  const cleanStr = (val, { isBody = false, isTitle = false, isTag = false } = {}) => {
    const raw = String(val ?? '');
    if (!checkText(raw).length) return raw;
    let fixed = rewriteToCompliantCopy(raw, { channel: isBody ? 'xhs' : 'poster', requireAiLabel: isBody });
    if (!isBody) fixed = fixed.replace(/\n+/g, ' ').trim();
    if (isTitle) fixed = truncateChars(fixed, 20);
    if (isTag) {
      fixed = fixed.replace(/\s+/g, '');
      if (!fixed.startsWith('#')) fixed = '#' + fixed;
    }
    return fixed;
  };

  for (const k of ['kicker', 'titleA', 'titleB', 'dish', 'dishEn', 'slogan']) {
    if (typeof copyObj.poster1?.[k] === 'string') copyObj.poster1[k] = cleanStr(copyObj.poster1[k]);
  }
  if (Array.isArray(copyObj.poster1?.chips)) copyObj.poster1.chips = copyObj.poster1.chips.map((x) => truncateChars(cleanStr(x), 12));
  if (Array.isArray(copyObj.poster1?.chipsSub)) copyObj.poster1.chipsSub = copyObj.poster1.chipsSub.map((x) => truncateChars(cleanStr(x), 16));

  for (const k of ['kicker', 'titleA', 'titleB', 'intro', 'slogan']) {
    if (typeof copyObj.poster2?.[k] === 'string') copyObj.poster2[k] = cleanStr(copyObj.poster2[k]);
  }

  if (Array.isArray(copyObj.xhs?.cards)) {
    copyObj.xhs.cards = copyObj.xhs.cards.map((c) => ({
      ...c,
      kicker: cleanStr(c.kicker),
      title: String(c.title || '').split('\n').map((ln) => cleanStr(ln)).join('\n'),
      subtitle: cleanStr(c.subtitle),
      points: (c.points || []).map((p) => cleanStr(p)),
    }));
  }
  if (copyObj.xhs?.post) {
    copyObj.xhs.post.title = cleanStr(copyObj.xhs.post.title, { isTitle: true });
    copyObj.xhs.post.body = truncateChars(cleanStr(copyObj.xhs.post.body, { isBody: true }), 990);
    if (Array.isArray(copyObj.xhs.post.tags)) {
      copyObj.xhs.post.tags = [...new Set(copyObj.xhs.post.tags.map((t) => cleanStr(t, { isTag: true })).filter((t) => /^#\S+$/.test(t)))].slice(0, 9);
    }
  }
  if (copyObj.visualTheme) {
    for (const k of ['prompt', 'promoBadge', 'motifName']) {
      if (typeof copyObj.visualTheme[k] === 'string') copyObj.visualTheme[k] = cleanStr(copyObj.visualTheme[k]);
    }
  }
  return copyObj;
}

const CAMPAIGN_SCHEMA = JSON.stringify({
  poster1: {
    kicker: '短眉题(8-14字)',
    titleA: '主标题第一行(4-8字)',
    titleB: '主标题第二行(4-8字)',
    dish: '主打菜名或套餐名(4-10字)',
    dishEn: '简短英文副标',
    slogan: '竖排短句(8-14字)',
    highlights: ['卖点1：简短说明', '卖点2：简短说明', '卖点3：简短说明', '卖点4：简短说明'],
  },
  poster2: {
    kicker: '短眉题',
    titleA: '副海报主标题(4-8字)',
    titleB: '副海报副标题(4-8字)',
    intro: '30-55字客观菜品与搭配介绍',
    slogan: '右上标语(6-10字)',
  },
  xhs: {
    cards: [
      { kicker: '标签', title: '封面主标(可含1个换行)', subtitle: '副标题', points: [] },
      { kicker: '标签', title: '第2张标题', subtitle: '副标题', points: ['点1：说明', '点2：说明', '点3：说明', '点4：说明'] },
      { kicker: '标签', title: '第3张标题', subtitle: '副标题', points: ['步骤1：说明', '步骤2：说明', '步骤3：说明', '步骤4：说明'] },
      { kicker: '标签', title: '第4张标题', subtitle: '副标题', points: ['菜1：说明', '菜2：说明', '菜3：说明'] },
      { kicker: '价格速览', title: '第5张标题', subtitle: '副标题', points: [] },
      { kicker: '到店提示', title: '第6张标题', subtitle: '底部结语', points: ['提示1：说明', '提示2：说明', '提示3：说明', '提示4：含AI辅助生成说明'] },
    ],
    post: {
      title: '小红书标题(严禁超过20字)',
      body: '120-260字商家口吻种草正文，必须包含「AI辅助生成」声明与「价格以门店公示为准」',
      tags: ['#主题标签1', '#陶仙居', '#武汉美食', '#鱼籽炸酱面'],
    },
  },
  visualTheme: {
    palette: {
      bg: '#HEX主背景色',
      bg2: '#HEX深背景色',
      accent: '#HEX点缀高亮色',
      gold: '#HEX金属或徽章点缀色',
      ink: '#HEX浅底深字色',
      paper: '#HEX纸张浅底色',
      band: '#HEX菜名深色底带',
    },
    layoutStyle: 'classic_frame | editorial_split | modern_poster | warm_card',
    promoBadge: '2-6字活动角标(如冬至限定/夏日上新)',
    motifName: '定制装饰纹样名称(4-12字)',
    motifSvg: '<g>...在 0 0 200 200 坐标系中创作的该主题定制矢量插画，仅用 g/path/circle/ellipse/rect/line/polyline/polygon 和 HEX fill/stroke，禁止 script/text/image/use/href/style...</g>',
  },
});

export async function generateCampaign(
  { prompt = '', style = 'auto', mood = 'warm', strictCompliance = false, dryRun = false } = {},
  { currentCopy = DEFAULT_COPY, env = process.env } = {},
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

  const localBase = generateLocalCampaign({ prompt: trimmedPrompt, style, mood, currentCopy });
  const t0 = Date.now();

  const aiRes = await callWorkAI('20', {
    action: 'generate_campaign',
    input: {
      prompt: trimmedPrompt,
      style: String(style || 'auto'),
      mood: String(mood || 'warm'),
      store: currentCopy?.store?.name || '陶仙居鱼籽炸酱面',
      signatureDishes: (currentCopy?.menu?.sections || [])
        .flatMap((s) => (s.items || []).map((it) => `${it.name}(¥${it.price}/${it.unit})`))
        .slice(0, 10),
    },
    context: {
      role: '资深平面视觉设计师与餐饮合规文案总监',
      redlines: '严禁任何广告法极限词（最X/第一/顶级/正宗/独家/秘方/老字号/必吃等）、医疗养生功效词（暖胃/养胃/消暑/解暑/健康/营养/降脂等）、假评价（好评/五星/返现/口碑爆棚等）、明星同款；小红书标题必须 ≤20 字；小红书正文必须带「AI辅助生成」显式说明。',
      svgRules: 'visualTheme.motifSvg 必须是针对本主题原创绘制的矢量装饰图形（坐标 0..200），包含 5-16 个精细几何元素（仅限 g/path/circle/ellipse/rect/line/polyline/polygon），严禁 text/script/foreignObject/image/use/style/href/on*。',
    },
    schema: CAMPAIGN_SCHEMA,
    env,
  });

  const modelSource = aiRes.ok ? (aiRes.model || 'deepseek-flash') : 'local-dynamic-theme-engine';
  const merged = aiRes.ok ? mergeAiCampaignData(aiRes.data, localBase) : localBase;

  const rawVt = aiRes.ok && aiRes.data?.visualTheme
    ? {
        ...aiRes.data.visualTheme,
        promoBadge: aiRes.data.visualTheme.promoBadge || aiRes.data.promoBadge,
      }
    : localBase.visualTheme;

  const { visualTheme, svgSanitizer } = normalizeVisualTheme(rawVt, localBase.visualTheme, modelSource);
  if (currentCopy?.visualTheme?.heroArt && !visualTheme.heroArt) {
    visualTheme.heroArt = currentCopy.visualTheme.heroArt;
  }
  merged.visualTheme = visualTheme;

  // 合规强校验（checkDeep）
  const preHits = checkDeep(merged);
  const purifiedWords = [...new Set([...promptHits, ...preHits].map((h) => h.word))];
  if (preHits.length) {
    if (strictCompliance) {
      throw new ComplianceError(preHits);
    }
    purifyCampaignStrings(merged);
  }

  // 最终不可绕过红线门禁（若仍有任何违禁词或结构错误则直接抛 422/400，不落盘）
  assertCopy(merged);

  const rec = dryRun
    ? { rev: 0, updatedAt: new Date().toISOString(), copy: merged }
    : saveCopy(merged);

  return {
    ok: true,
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
