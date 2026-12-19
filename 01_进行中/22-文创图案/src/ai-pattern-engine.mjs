// AI 动态文创图案创作引擎（#22 老街文创图案设计助手）
// 线上优先经 saig-work-ai.mjs 调用共享网关 POST /work/22 (deepseek-flash)，动态生成主题名、感官短句、4字印章篆文、5色 HEX 配色、构图结构与 0..200 归一化定制矢量 SVG 母题；
// 离线/无 socket 模式根据自定义主题语义与哈希动态生成差异化几何参数、对称阶数、波形、配色与原创矢量母题，绝不对不同自定义输入输出同一写死图案。
import crypto from 'node:crypto';
import { callWorkAI } from './saig-work-ai.mjs';
import { sanitizeSvgFragment, sanitizeHexColor } from './svg-sanitizer.mjs';
import { buildThemeSpec, resolvePalette, PALETTES } from './presets.mjs';
import { validateThemeRequest } from './compliance.mjs';

export const COMPOSITIONS = ['radial_medallion', 'diamond_lattice', 'arch_scroll', 'wave_tile'];

export const COMPOSITION_LABELS = {
  radial_medallion: '放射团花徽章构图',
  diamond_lattice: '菱格锦纹连续构图',
  arch_scroll: '券拱卷草对称构图',
  wave_tile: '江水叠浪平铺构图',
};

const SEMANTIC_MOTIFS = [
  {
    key: 'porcelain_wave',
    match: /青花|青瓷|陶瓷|瓷|帆|渡|长江|江水|碧波|浪|鱼|鹤|流云/,
    composition: 'wave_tile',
    palette5: ['#294D73', '#19324D', '#C79647', '#F5F7FA', '#1B2533'],
    paletteName: '青花江韵',
    motifName: '云水叠浪青花纹',
    story: '江水拍岸泛起层层涟漪，清风卷云掠过天际。',
    sealHint: '云水江韵',
  },
  {
    key: 'lotus_pond',
    match: /荷|莲|荷塘|荷灯|清池|池塘|夏夜|舟/,
    composition: 'wave_tile',
    palette5: ['#246B64', '#164543', '#D49E48', '#F4F8F5', '#1B2D2B'],
    paletteName: '东湖荷青',
    motifName: '清池莲瓣碧波纹',
    story: '夏风轻拂荷叶，水波摇曳着沿岸的微光。',
    sealHint: '荷风清韵',
  },
  {
    key: 'plum_blossom',
    match: /梅|樱|桂|桃|兰|菊|花瓣|繁花|花卉|芳|春/,
    composition: 'radial_medallion',
    palette5: ['#A8384E', '#6E1F32', '#D8A24A', '#FAF4F0', '#2D1C21'],
    paletteName: '绯梅宣纸',
    motifName: '疏影五瓣梅花团纹',
    story: '暗香浮过疏枝，花影轻落在宣纸窗棂间。',
    sealHint: '花影雅集',
  },
  {
    key: 'tea_fan',
    match: /茶|扇|馆|书|墨|竹|琴|雅|诗|卷/,
    composition: 'diamond_lattice',
    palette5: ['#3C634A', '#234030', '#C49242', '#F7F5EC', '#232A22'],
    paletteName: '竹青茶笺',
    motifName: '折扇竹叶方胜纹',
    story: '一盏清茶伴折扇，慢品巷口悠然的茶烟与书香。',
    sealHint: '茶香墨韵',
  },
  {
    key: 'lantern_street',
    match: /夜|灯|巷|市|桥|火|星|金|阁|楼|塔/,
    composition: 'arch_scroll',
    palette5: ['#9E3A26', '#591F16', '#E0A842', '#FBF5E8', '#2A1E1A'],
    paletteName: '灯火朱砂',
    motifName: '老街华灯券拱纹',
    story: '暮色里暖灯次第亮起，砖影与江风交织成画。',
    sealHint: '江城华灯',
  },
  {
    key: 'heritage_lattice',
    match: /花窗|砖|窗|门|瓦|院|坊|里|街|石|亭/,
    composition: 'diamond_lattice',
    palette5: ['#8E4B28', '#542914', '#C99848', '#FAF3E6', '#2B1F19'],
    paletteName: '暖陶砖雕',
    motifName: '老巷花窗菱格纹',
    story: '日光斜照过木格花窗，在青石板巷口留下温润纹理。',
    sealHint: '老巷花窗',
  },
];

function hashBytes(str) {
  return crypto.createHash('sha256').update(String(str || 'jiangan')).digest();
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hexToRgb(hex) {
  const h = sanitizeHexColor(hex, '#9B3B2B').slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mixHex(hexA, hexB, ratio) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const out = a.map((v, i) => Math.round(v * (1 - ratio) + b[i] * ratio));
  return `#${out.map((x) => clamp(x, 0, 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function buildPaletteFromFive(fiveColors, basePalette, name = 'AI 定制配色') {
  const raw = Array.isArray(fiveColors) ? fiveColors : [];
  const primary = sanitizeHexColor(raw[0], basePalette.primary);
  const secondary = sanitizeHexColor(raw[1], basePalette.secondary);
  const accent = sanitizeHexColor(raw[2], basePalette.accent);
  // 第4色为浅底纸色；若模型返回了过深色则自动柔化提亮保证印刷可读性
  let bg = sanitizeHexColor(raw[3], basePalette.bg);
  if (luminance(bg) < 200) bg = mixHex(bg, '#FAF7F2', 0.78);
  // 第5色为深墨字色；若模型返回过浅色则压深保证高对比度
  let ink = sanitizeHexColor(raw[4], basePalette.ink);
  if (luminance(ink) > 95) ink = mixHex(ink, '#1E1D1A', 0.72);

  const paper = mixHex(bg, accent, 0.12);
  const sky = mixHex(bg, primary, 0.1);
  const light = mixHex(bg, '#FFFFFF', 0.45);
  const muted = mixHex(ink, bg, 0.42);
  const foliage = mixHex(primary, secondary, 0.45);

  return {
    ...basePalette,
    id: basePalette.id || 'ai_custom',
    name: String(name || 'AI 定制配色').slice(0, 22),
    primary,
    secondary,
    accent,
    bg,
    ink,
    paper,
    sky,
    light,
    muted,
    foliage,
    colors5: [primary, secondary, accent, bg, ink],
  };
}

function deriveSealText(theme, fallback = '江岸印记') {
  const cn = Array.from(String(theme || '').replace(/[^\u4e00-\u9fa5]/g, ''));
  if (cn.length >= 4) return cn.slice(0, 4).join('');
  if (cn.length === 3) return `${cn.join('')}印`;
  if (cn.length === 2) return `${cn.join('')}雅韵`;
  if (cn.length === 1) return `${cn[0]}韵印记`;
  return fallback;
}

function buildProceduralMotifSvg(kind, colors5, seedBuf) {
  const [c1, c2, c3, c4, c5] = colors5;
  const order = [5, 6, 8, 10][seedBuf[0] % 4];
  const innerR = 16 + (seedBuf[1] % 10);
  const outerR = 72 + (seedBuf[2] % 12);
  const waveAmp = 10 + (seedBuf[3] % 9);
  const rotOffset = (seedBuf[4] % 30) - 15;

  if (kind === 'plum_blossom') {
    const petals = [];
    for (let i = 0; i < order; i++) {
      const deg = ((i * 360) / order + rotOffset).toFixed(1);
      petals.push(`<path d="M 100 100 C 82 68 84 32 100 22 C 116 32 118 68 100 100 Z" fill="${i % 2 === 0 ? c1 : c3}" fill-opacity="0.86" stroke="${c5}" stroke-width="1.6" transform="rotate(${deg} 100 100)"/>`);
    }
    const stamens = [];
    for (let i = 0; i < order; i++) {
      const a = (((i * 360) / order + 180 / order + rotOffset) * Math.PI) / 180;
      const x2 = (100 + Math.cos(a) * 38).toFixed(1);
      const y2 = (100 + Math.sin(a) * 38).toFixed(1);
      stamens.push(`<line x1="100" y1="100" x2="${x2}" y2="${y2}" stroke="${c3}" stroke-width="1.4"/><circle cx="${x2}" cy="${y2}" r="3.2" fill="${c4}" stroke="${c2}" stroke-width="1"/>`);
    }
    return `<g>
      <circle cx="100" cy="100" r="${outerR}" fill="${c4}" fill-opacity="0.55" stroke="${c3}" stroke-width="1.6" stroke-dasharray="5 3"/>
      ${petals.join('')}
      ${stamens.join('')}
      <circle cx="100" cy="100" r="${innerR * 0.65}" fill="${c2}" stroke="${c3}" stroke-width="2"/>
      <circle cx="100" cy="100" r="5" fill="${c4}"/>
    </g>`;
  }

  if (kind === 'lotus_pond') {
    const petals = [];
    const n = 5 + (seedBuf[0] % 3);
    for (let i = 0; i < n; i++) {
      const deg = ((i - (n - 1) / 2) * 26).toFixed(1);
      petals.push(`<path d="M 100 132 C 78 96 82 54 100 32 C 118 54 122 96 100 132 Z" fill="${i % 2 === 0 ? c1 : c3}" fill-opacity="0.84" stroke="${c5}" stroke-width="1.5" transform="rotate(${deg} 100 132)"/>`);
    }
    return `<g>
      <circle cx="100" cy="96" r="${outerR}" fill="${c4}" fill-opacity="0.5" stroke="${c1}" stroke-width="1.8"/>
      ${petals.join('')}
      <ellipse cx="100" cy="136" rx="58" ry="14" fill="${c2}" fill-opacity="0.72" stroke="${c5}" stroke-width="1.4"/>
      <path d="M 28 156 Q 64 ${156 - waveAmp} 100 156 T 172 156" fill="none" stroke="${c1}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M 42 170 Q 71 ${170 - waveAmp * 0.7} 100 170 T 158 170" fill="none" stroke="${c3}" stroke-width="2" stroke-linecap="round"/>
    </g>`;
  }

  if (kind === 'tea_fan') {
    const ribs = [];
    for (let i = -3; i <= 3; i++) {
      const ang = ((i * 19 - 90) * Math.PI) / 180;
      const x2 = (100 + Math.cos(ang) * 74).toFixed(1);
      const y2 = (144 + Math.sin(ang) * 74).toFixed(1);
      ribs.push(`<line x1="100" y1="144" x2="${x2}" y2="${y2}" stroke="${c3}" stroke-width="1.5"/>`);
    }
    return `<g>
      <polygon points="100,16 184,100 100,184 16,100" fill="${c4}" fill-opacity="0.6" stroke="${c1}" stroke-width="2"/>
      <path d="M 32 118 Q 100 32 168 118 L 100 144 Z" fill="${c1}" fill-opacity="0.82" stroke="${c5}" stroke-width="1.8"/>
      <path d="M 48 114 Q 100 54 152 114" fill="none" stroke="${c4}" stroke-width="1.6" stroke-dasharray="4 3"/>
      ${ribs.join('')}
      <circle cx="100" cy="144" r="9" fill="${c3}" stroke="${c5}" stroke-width="1.6"/>
      <path d="M 64 162 Q 100 148 136 162" fill="none" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/>
    </g>`;
  }

  if (kind === 'lantern_street') {
    return `<g>
      <path d="M 38 176 V 86 C 38 38 162 38 162 86 V 176 Z" fill="${c4}" fill-opacity="0.6" stroke="${c1}" stroke-width="2"/>
      <rect x="82" y="42" width="36" height="9" rx="3" fill="${c3}" stroke="${c5}" stroke-width="1.4"/>
      <ellipse cx="100" cy="96" rx="40" ry="44" fill="${c1}" fill-opacity="0.88" stroke="${c5}" stroke-width="1.8"/>
      <ellipse cx="100" cy="96" rx="22" ry="44" fill="none" stroke="${c3}" stroke-width="1.5"/>
      <line x1="100" y1="52" x2="100" y2="140" stroke="${c4}" stroke-width="1.4"/>
      <rect x="84" y="140" width="32" height="8" rx="2" fill="${c3}" stroke="${c5}" stroke-width="1.3"/>
      <line x1="92" y1="148" x2="90" y2="170" stroke="${c3}" stroke-width="2"/>
      <line x1="100" y1="148" x2="100" y2="174" stroke="${c1}" stroke-width="2.2"/>
      <line x1="108" y1="148" x2="110" y2="170" stroke="${c3}" stroke-width="2"/>
    </g>`;
  }

  if (kind === 'porcelain_wave') {
    const arcs = [];
    for (let row = 0; row < 4; row++) {
      const y = 66 + row * 28;
      arcs.push(`<path d="M 24 ${y} Q 62 ${y - waveAmp * 1.4} 100 ${y} T 176 ${y}" fill="none" stroke="${row % 2 === 0 ? c1 : c3}" stroke-width="${3.2 - row * 0.3}" stroke-linecap="round"/>`);
    }
    return `<g>
      <circle cx="100" cy="100" r="${outerR}" fill="${c4}" fill-opacity="0.65" stroke="${c1}" stroke-width="2.2"/>
      <circle cx="100" cy="64" r="${innerR}" fill="${c3}" fill-opacity="0.88" stroke="${c5}" stroke-width="1.5"/>
      ${arcs.join('')}
      <polygon points="100,22 110,36 100,50 90,36" fill="${c2}"/>
    </g>`;
  }

  // heritage_lattice / 哈希参数化几何花窗纹
  const layers = [];
  const count = 3 + (seedBuf[5] % 3);
  for (let i = 0; i < count; i++) {
    const deg = (i * (90 / count) + rotOffset).toFixed(1);
    const sz = 110 - i * 16;
    const off = (200 - sz) / 2;
    layers.push(`<rect x="${off}" y="${off}" width="${sz}" height="${sz}" rx="${6 + i * 3}" fill="${i === count - 1 ? c3 : 'none'}" fill-opacity="${i === count - 1 ? 0.25 : 0}" stroke="${i % 2 === 0 ? c1 : c3}" stroke-width="${2.2 - i * 0.2}" transform="rotate(${deg} 100 100)"/>`);
  }
  const dots = [];
  for (let i = 0; i < order; i++) {
    const a = ((i * 360) / order * Math.PI) / 180;
    dots.push(`<circle cx="${(100 + Math.cos(a) * 66).toFixed(1)}" cy="${(100 + Math.sin(a) * 66).toFixed(1)}" r="4" fill="${c2}"/>`);
  }
  return `<g>
    <circle cx="100" cy="100" r="${outerR}" fill="${c4}" fill-opacity="0.6" stroke="${c2}" stroke-width="1.8"/>
    ${layers.join('')}
    ${dots.join('')}
    <polygon points="100,72 128,100 100,128 72,100" fill="${c1}" fill-opacity="0.85" stroke="${c5}" stroke-width="1.6"/>
    <circle cx="100" cy="100" r="11" fill="${c4}" stroke="${c3}" stroke-width="2"/>
  </g>`;
}

/**
 * 离线/兜底动态文创参数与程序化矢量生成引擎（绝不对不同自定义主题返回同一套图案）
 */
export function buildProceduralCustomDesign({ theme = '', customStory = '', basePalette = PALETTES.jiangtan_cyan } = {}) {
  const seedText = `${theme}|${customStory}`;
  const seedBuf = hashBytes(seedText);
  const semantic = SEMANTIC_MOTIFS.find((m) => m.match.test(seedText)) || SEMANTIC_MOTIFS[seedBuf[0] % SEMANTIC_MOTIFS.length];

  // 对未命中关键词的不同主题，按哈希动态挑选构图与配色组合，保证每个主题视觉独特
  const composition = SEMANTIC_MOTIFS.some((m) => m.match.test(seedText))
    ? semantic.composition
    : COMPOSITIONS[seedBuf[1] % COMPOSITIONS.length];

  let colors5 = [...semantic.palette5];
  if (!SEMANTIC_MOTIFS.some((m) => m.match.test(seedText)) && seedBuf[2] % 2 === 1) {
    const alt = SEMANTIC_MOTIFS[(seedBuf[0] + 2) % SEMANTIC_MOTIFS.length];
    colors5 = [colors5[0], colors5[1], alt.palette5[2], colors5[3], colors5[4]];
  }

  const symmetryOrder = [4, 6, 8, 12][seedBuf[3] % 4];
  const waveAmp = 7 + (seedBuf[4] % 9);
  const sealText = deriveSealText(theme, semantic.sealHint);
  const cleanName = String(theme || '').trim() || '江岸原创意象';
  const motifName = `${Array.from(cleanName).slice(0, 4).join('')} · ${semantic.motifName}`;
  const rawSvg = buildProceduralMotifSvg(semantic.key, colors5, seedBuf);
  const sanitized = sanitizeSvgFragment(rawSvg);

  return {
    themeName: cleanName,
    story: customStory.trim() || semantic.story,
    sealText,
    palette5: colors5,
    paletteName: semantic.paletteName,
    composition,
    compositionLabel: COMPOSITION_LABELS[composition],
    symmetryOrder,
    waveAmp,
    motifName,
    motifSvg: sanitized.svg,
    modelSource: 'local-dynamic-pattern-engine',
    fallbackUsed: true,
    svgSanitizer: {
      elementCount: sanitized.elementCount,
      strippedCount: sanitized.strippedCount,
      usedFallback: sanitized.usedFallback,
    },
  };
}

const PATTERN_SCHEMA = JSON.stringify({
  themeName: '精炼优雅的中文主题名（4-14字）',
  story: '20-48字原创感官短句（描写风物、光影、器物或街巷氛围，严禁杜撰年份/人物/历史事件）',
  sealText: '恰好4个汉字的传统印章篆文',
  palette: ['#主色HEX', '#深副色HEX', '#点缀色HEX', '#浅纸底色HEX', '#深墨字色HEX'],
  paletteName: '4-8字中式雅致配色名',
  composition: 'radial_medallion | diamond_lattice | arch_scroll | wave_tile',
  motifName: '4-14字原创核心纹样名称',
  motifSvg: '<g>...在 0 0 200 200 坐标系内创作该主题的核心矢量图案（6-18个精细几何元素），仅可使用 g/path/circle/ellipse/rect/line/polyline/polygon 与 HEX fill/stroke/opacity/transform，严禁 script/text/image/use/style/foreignObject/href/on*...</g>',
});

/**
 * 为项目构建完整 themeSpec + palette + aiDesign（在线优先调 POST /work/22，离线走动态参数引擎）
 */
export async function generateAiPatternDesign(
  { presetId = '', theme = '', customStory = '', paletteId = '', customColors = null } = {},
  { env = process.env, skipAi = false } = {},
) {
  const t0 = Date.now();
  const baseSpec = buildThemeSpec({ presetId, theme, customStory });
  const chosenPaletteId = paletteId || baseSpec.defaultPalette || 'vintage_red_brick';
  const basePalette = resolvePalette(chosenPaletteId, customColors);

  const localDesign = buildProceduralCustomDesign({
    theme: theme || baseSpec.name,
    customStory: customStory || '',
    basePalette,
  });

  // 决定是否调用共享 AI 网关：当用户传入自由主题或故事且未禁用 skipAi 时优先调用 /work/22
  const shouldCallAi = !skipAi && Boolean(String(theme || customStory || '').trim());
  let aiRes = { ok: false, reason: 'skipped' };

  if (shouldCallAi) {
    aiRes = await callWorkAI('22', {
      action: 'design_cultural_pattern',
      input: {
        theme: String(theme || baseSpec.name).trim(),
        customStory: String(customStory || '').trim(),
        matchedLandmark: baseSpec.matched ? baseSpec.shortName : null,
        palettePreference: paletteId || 'auto',
      },
      context: {
        role: '东方文创图案首席设计师与传统纹样矢量师',
        redlines: '1) 只用原创几何/自然/建筑意象，严禁第三方品牌/商标/明星肖像/外链；2) 尊重历史建筑原貌，绝不恶搞戏谑；3) 未匹配历史地标时绝不杜撰年份与史实，只写优雅的原创感官短句；4) 保留法定 SAIG-AIGC 标识。',
        svgRules: 'motifSvg 必须严格在 0 0 200 200 坐标系中居中绘制主题核心纹样，仅使用 g/path/circle/ellipse/rect/line/polyline/polygon 标签与合法 HEX fill/stroke，严禁任何 script/foreignObject/image/use/iframe/style/text/href/on*。',
      },
      schema: PATTERN_SCHEMA,
      env,
    });
  }

  let finalDesign = { ...localDesign };
  let finalThemeSpec = { ...baseSpec };
  let finalPalette = { ...basePalette };

  if (aiRes.ok && aiRes.data && typeof aiRes.data === 'object') {
    const d = aiRes.data;
    const rawThemeName = typeof d.themeName === 'string' ? d.themeName.trim().slice(0, 32) : '';
    const rawStory = typeof d.story === 'string' ? d.story.trim().slice(0, 80) : '';
    const rawSeal = typeof d.sealText === 'string' ? Array.from(d.sealText.replace(/[^\u4e00-\u9fa5]/g, '')).slice(0, 4).join('') : '';
    const rawMotifName = typeof d.motifName === 'string' ? d.motifName.trim().slice(0, 24) : '';
    const composition = COMPOSITIONS.includes(d.composition) ? d.composition : localDesign.composition;

    // 对 AI 生成文案做二次合规复核（绝不允许模型返回违禁/侵权/篡改文案）
    const claim=/(?:\d{3,4}\s*年|始建|建成于|落成于|旧址|列入|开埠|国保|省保|文保|[一二三四五六七八九十百千]+年前|全国首|中国首|世界首|据史|创建于|相传|传说|清朝|民国|光绪|宣统|(?:gpt|deepseek|gemini|astra|claude|codex|qwen|kimi)\b|\d+\s*ms\b|[a-z]+_[a-z]+|https?:|\/Users\/|\/Volumes\/)/i;
    const aiTextSafe = !claim.test([rawThemeName,rawStory,rawMotifName,d.paletteName].join(' ')) && validateThemeRequest({
      theme: rawThemeName || baseSpec.name,
      customStory: rawStory || '',
    }).ok;

    const sanitizedSvg = sanitizeSvgFragment(d.motifSvg || '', { fallbackSvg: localDesign.motifSvg });

    const aiColors5 = Array.isArray(d.palette) && d.palette.length >= 3
      ? [
          sanitizeHexColor(d.palette[0], localDesign.palette5[0]),
          sanitizeHexColor(d.palette[1], localDesign.palette5[1]),
          sanitizeHexColor(d.palette[2], localDesign.palette5[2]),
          sanitizeHexColor(d.palette[3], localDesign.palette5[3]),
          sanitizeHexColor(d.palette[4], localDesign.palette5[4]),
        ]
      : localDesign.palette5;

    finalDesign = {
      ...localDesign,
      themeName: aiTextSafe && rawThemeName ? rawThemeName : localDesign.themeName,
      story: customStory.trim() ? customStory.trim() : (aiTextSafe && rawStory ? rawStory : localDesign.story),
      sealText: rawSeal.length === 4 ? rawSeal : localDesign.sealText,
      palette5: aiColors5,
      paletteName: (aiTextSafe && typeof d.paletteName === 'string' && d.paletteName.trim().slice(0, 18)) || 'AI 定制配色',
      composition,
      compositionLabel: COMPOSITION_LABELS[composition],
      motifName: aiTextSafe && rawMotifName ? rawMotifName : localDesign.motifName,
      motifSvg: sanitizedSvg.svg,
      modelSource: aiRes.model || 'deepseek-flash',
      fallbackUsed: false,
      svgSanitizer: {
        elementCount: sanitizedSvg.elementCount,
        strippedCount: sanitizedSvg.strippedCount,
        strippedReasons: sanitizedSvg.strippedReasons,
        usedFallback: sanitizedSvg.usedFallback,
      },
    };

    // 针对非内置地标的自由主题，全面采纳 AI 生成的感官短句、4字印章与动态配色（不编造史实）
    if (!baseSpec.matched) {
      finalThemeSpec = {
        ...baseSpec,
        name: finalDesign.themeName || baseSpec.name,
        shortName: Array.from(finalDesign.themeName || baseSpec.name).slice(0, 6).join('') || baseSpec.shortName,
        sealText: finalDesign.sealText,
        postcardStory: finalDesign.story,
        architecturalNote: `AI 原创矢量母题「${finalDesign.motifName}」· ${finalDesign.compositionLabel}（不编造史实，原创视觉纹样）`,
      };
    }

    // 若用户未手动锁死自定色，且是自由主题或未指定固定配色，采用 AI 专属 5 色配色
    if (!customColors && !paletteId) {
      finalPalette = buildPaletteFromFive(finalDesign.palette5, basePalette, finalDesign.paletteName);
    }
  } else if (!baseSpec.matched) {
    // 离线自由主题：同样使用动态参数引擎的差异化印章、感官短句、专属 5 色配色（若未手动指定色板/自定色）与程序矢量母题
    finalThemeSpec = {
      ...baseSpec,
      shortName: Array.from(baseSpec.name).slice(0, 6).join('') || baseSpec.shortName,
      sealText: localDesign.sealText,
      postcardStory: customStory.trim() || localDesign.story,
      architecturalNote: `动态参数矢量母题「${localDesign.motifName}」· ${localDesign.compositionLabel}（原创纹样，不编造史实）`,
    };
    if (!customColors && !paletteId) {
      finalPalette = buildPaletteFromFive(localDesign.palette5, basePalette, localDesign.paletteName);
    }
  }

  // 把已净化的 aiDesign 挂入 themeSpec，供 svg-patterns.mjs / print-layout.mjs / pdf-generator.mjs 统一渲染
  const aiDesignSummary = {
    model_source: finalDesign.modelSource,
    fallback_used: finalDesign.fallbackUsed,
    latency_ms: Date.now() - t0,
    composition: finalDesign.composition,
    compositionLabel: finalDesign.compositionLabel,
    symmetryOrder: finalDesign.symmetryOrder,
    waveAmp: finalDesign.waveAmp,
    motifName: finalDesign.motifName,
    motifSvg: finalDesign.motifSvg,
    sealText: finalThemeSpec.sealText,
    palette5: [finalPalette.primary, finalPalette.secondary, finalPalette.accent, finalPalette.bg, finalPalette.ink],
    paletteName: finalPalette.name,
    svgSanitizer: finalDesign.svgSanitizer,
  };

  finalThemeSpec.aiDesign = aiDesignSummary;

  return {
    themeSpec: finalThemeSpec,
    palette: finalPalette,
    aiDesign: aiDesignSummary,
  };
}
