/**
 * Dynamic high-resolution SVG commemorative artwork generator for Mark印 Time Capsule.
 * Zero external assets. Complies with《人工智能生成合成内容标识办法》with explicit visible label + embedded metadata.
 */

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SEASON_THEMES = {
  spring: {
    name: '春 · 新芽微光',
    skyTop: '#1D3C47',
    skyMid: '#305B66',
    skyLow: '#E7DAC2',
    accent: '#B5894B',
    hillBack: '#264955',
    hillFront: '#1A3440',
    motif: 'willow',
  },
  summer: {
    name: '夏 · 晚风星河',
    skyTop: '#152B3C',
    skyMid: '#244761',
    skyLow: '#DFCCA8',
    accent: '#C49A58',
    hillBack: '#1D3A4F',
    hillFront: '#14293A',
    motif: 'waves',
  },
  autumn: {
    name: '秋 · 东湖落金',
    skyTop: '#1F3A4D',
    skyMid: '#3C5866',
    skyLow: '#EBD9BA',
    accent: '#B5894B',
    hillBack: '#2B4858',
    hillFront: '#1B3140',
    motif: 'ginkgo',
  },
  winter: {
    name: '冬 · 孤灯映雪',
    skyTop: '#1B2F3E',
    skyMid: '#324B5C',
    skyLow: '#EDE5D6',
    accent: '#B5894B',
    hillBack: '#263D4E',
    hillFront: '#182A38',
    motif: 'lantern',
  },
};

const MOOD_LABELS = {
  calm: '心境 · 安静澄澈',
  hopeful: '心境 · 满怀期许',
  nostalgic: '心境 · 温柔回望',
  determined: '心境 · 笃定前行',
  warm: '心境 · 温柔微光',
};

function renderSeasonMotif(motif, accent) {
  if (motif === 'ginkgo') {
    return `
      <g opacity="0.72" fill="${accent}">
        <path d="M980 265 C998 242 1028 248 1022 278 C1004 282 990 278 980 265 Z" />
        <path d="M998 273 L985 294" stroke="${accent}" stroke-width="1.5"/>
        <path d="M1045 315 C1060 298 1084 303 1078 326 C1064 330 1053 326 1045 315 Z" opacity="0.65"/>
        <path d="M185 305 C199 286 223 292 217 314 C202 318 193 314 185 305 Z" opacity="0.55"/>
      </g>`;
  }
  if (motif === 'lantern') {
    return `
      <g opacity="0.88">
        <circle cx="965" cy="465" r="24" fill="#F6DFB0" opacity="0.22"/>
        <circle cx="965" cy="465" r="10" fill="#F9E5B8" opacity="0.85"/>
        <rect x="955" y="476" width="20" height="28" rx="3" fill="#1F3A4D" stroke="${accent}" stroke-width="1.5"/>
        <circle cx="240" cy="240" r="2.2" fill="#FAF7F1" opacity="0.7"/>
        <circle cx="320" cy="290" r="1.8" fill="#FAF7F1" opacity="0.6"/>
        <circle cx="880" cy="250" r="2" fill="#FAF7F1" opacity="0.65"/>
        <circle cx="1010" cy="285" r="2.5" fill="#FAF7F1" opacity="0.5"/>
      </g>`;
  }
  if (motif === 'willow') {
    return `
      <g stroke="${accent}" stroke-width="1.4" fill="none" opacity="0.55">
        <path d="M150 115 Q195 215 170 340"/>
        <path d="M185 115 Q230 225 210 365"/>
        <path d="M1050 115 Q1005 220 1028 345"/>
        <circle cx="176" cy="260" r="3" fill="${accent}"/>
        <circle cx="215" cy="295" r="2.6" fill="${accent}"/>
        <circle cx="1020" cy="272" r="2.8" fill="${accent}"/>
      </g>`;
  }
  // waves / summer starlight
  return `
    <g stroke="#FAF7F1" stroke-width="1.2" fill="none" opacity="0.32">
      <path d="M150 532 Q260 520 370 532 T590 532 T810 532 T1050 532"/>
      <path d="M190 554 Q300 544 410 554 T630 554 T850 554 T1010 554"/>
    </g>`;
}

/**
 * Generates a high-resolution (1200x800) commemorative SVG illustration for unlocked / draft preview capsules.
 */
export function generateCommemorativeSvg(params = {}) {
  const seasonKey = Object.hasOwn(SEASON_THEMES, params.seasonTag) ? params.seasonTag : 'autumn';
  const theme = SEASON_THEMES[seasonKey];
  const moodLabel = Object.hasOwn(MOOD_LABELS, params.moodTag) ? MOOD_LABELS[params.moodTag] : MOOD_LABELS.warm;
  const sealYear = Number(params.sealYear || new Date().getFullYear());
  const unlockYear = Number(params.unlockYear || sealYear + 10);
  const authorAlias = escapeXml(params.authorAlias || '此刻的我');
  const title = escapeXml(params.title || `写给 ${unlockYear} 年的自己`);
  const dateLabel = escapeXml(params.dateLabel || `${sealYear} 年封存`);
  const capsuleCode = escapeXml(params.capsuleId || 'DRAFT-PREVIEW');
  const sealMark = !params.capsuleId || /^DRAFT-/.test(params.capsuleId) ? '草稿 · 尚未封存' : '封印尾号 ' + escapeXml(String(params.capsuleId).slice(-6));

  const keywords = (Array.isArray(params.keywords) ? params.keywords : ['从容', '好奇', '留白'])
    .filter(Boolean)
    .slice(0, 3)
    .map((k) => escapeXml(k));

  // 10-year orbit star dots along the arc
  const orbitDots = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    const x = 250 + t * 700;
    const y = 370 - Math.sin(t * Math.PI) * 185;
    const r = i === 0 || i === 10 ? 5.5 : 2.6;
    const fill = i === 0 || i === 10 ? '#F3D9A4' : '#FAF7F1';
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}" opacity="${i === 0 || i === 10 ? '0.96' : '0.72'}"/>`;
  }).join('');

  const kwBadges = keywords
    .map((kw, idx) => {
      const cx = 600 + (idx - (keywords.length - 1) / 2) * 210;
      return `
        <g transform="translate(${cx - 82}, 582)">
          <rect width="164" height="44" rx="22" fill="#FFFDF8" fill-opacity="0.92" stroke="${theme.accent}" stroke-width="1.6"/>
          <text x="82" y="28" text-anchor="middle" font-family="Songti SC, STSong, Noto Serif CJK SC, Georgia, serif" font-size="19" letter-spacing="3" fill="#1F3A4D">${kw}</text>
        </g>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-label="Mark印时间胶囊纪念插画（AI 辅助生成矢量插画）" data-ai-generated="true" data-regulation="人工智能生成合成内容标识办法">
  <title>Mark印时间胶囊 · ${title}（AI 辅助生成矢量插画）</title>
  <metadata>
    <markyin:provenance xmlns:markyin="https://markyin.local/ns/capsule">
      <markyin:aiGenerated>true</markyin:aiGenerated>
      <markyin:label>AI 辅助生成矢量插画 · Mark印时间胶囊</markyin:label>
      <markyin:regulation>人工智能生成合成内容标识办法</markyin:regulation>
      <markyin:capsuleCode>${capsuleCode}</markyin:capsuleCode>
      <markyin:years>${sealYear}-${unlockYear}</markyin:years>
    </markyin:provenance>
  </metadata>
  <defs>
    <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${theme.skyTop}"/>
      <stop offset="56%" stop-color="${theme.skyMid}"/>
      <stop offset="100%" stop-color="${theme.skyLow}"/>
    </linearGradient>
    <radialGradient id="moonGlow" cx="50%" cy="46%" r="36%">
      <stop offset="0%" stop-color="#FFF7E2" stop-opacity="0.92"/>
      <stop offset="42%" stop-color="#EBD19B" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#EBD19B" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="goldLine" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.25"/>
      <stop offset="50%" stop-color="#DFBE80" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0.25"/>
    </linearGradient>
    <pattern id="parchmentGrain" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="6" r="0.6" fill="#B5894B" opacity="0.12"/>
      <circle cx="16" cy="18" r="0.5" fill="#1F3A4D" opacity="0.08"/>
    </pattern>
  </defs>

  <!-- Outer parchment card -->
  <rect width="1200" height="800" fill="#FAF7F1"/>
  <rect width="1200" height="800" fill="url(#parchmentGrain)"/>

  <!-- Double antique gilt frame -->
  <rect x="26" y="26" width="1148" height="748" rx="14" fill="none" stroke="${theme.accent}" stroke-width="1.8" opacity="0.82"/>
  <rect x="38" y="38" width="1124" height="724" rx="10" fill="none" stroke="#1F3A4D" stroke-width="0.9" opacity="0.32"/>

  <!-- Inner artwork canvas -->
  <clipPath id="artClip">
    <rect x="56" y="56" width="1088" height="500" rx="8"/>
  </clipPath>
  <g clip-path="url(#artClip)">
    <rect x="56" y="56" width="1088" height="500" fill="url(#skyGrad)"/>
    <circle cx="600" cy="272" r="245" fill="url(#moonGlow)"/>
    <circle cx="600" cy="252" r="64" fill="#FAF3E3" opacity="0.94"/>
    <circle cx="600" cy="252" r="76" fill="none" stroke="#E7C88B" stroke-width="1.2" stroke-dasharray="4 6" opacity="0.72"/>

    <!-- Ten-year celestial arc -->
    <path d="M 250 370 Q 600 0 950 370" fill="none" stroke="url(#goldLine)" stroke-width="1.8" stroke-dasharray="6 6"/>
    ${orbitDots}

    <!-- Distant hills & calm horizon -->
    <path d="M56 445 Q240 368 425 430 T830 415 T1144 438 L1144 556 L56 556 Z" fill="${theme.hillBack}" opacity="0.72"/>
    <path d="M56 485 Q310 432 585 480 T1144 468 L1144 556 L56 556 Z" fill="${theme.hillFront}" opacity="0.92"/>

    ${renderSeasonMotif(theme.motif, theme.accent)}

    <!-- Subtle year coordinates -->
    <text x="250" y="400" text-anchor="middle" font-family="Georgia, serif" font-size="22" letter-spacing="3" fill="#FAF7F1" opacity="0.92">${sealYear}</text>
    <text x="950" y="400" text-anchor="middle" font-family="Georgia, serif" font-size="22" letter-spacing="3" fill="#F3D9A4" opacity="0.96">${unlockYear}</text>

    <!-- Top-left Mark印 crest -->
    <g transform="translate(88, 86)">
      <rect width="176" height="36" rx="18" fill="#1F3A4D" fill-opacity="0.58" stroke="#E0BE7D" stroke-width="1"/>
      <text x="88" y="23" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="14" letter-spacing="3" fill="#FAF7F1">MARK 印 · 时光信笺</text>
    </g>

    <!-- Top-right mood & season -->
    <g transform="translate(866, 86)">
      <rect width="246" height="36" rx="18" fill="#1F3A4D" fill-opacity="0.52" stroke="#FAF7F1" stroke-opacity="0.35"/>
      <text x="123" y="23" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="13.5" letter-spacing="1.5" fill="#FAF7F1">${theme.name} · ${moodLabel.replace('心境 · ', '')}</text>
    </g>

    <!-- Center wax seal -->
    <g transform="translate(600, 476)">
      <circle r="38" fill="#9B3B33" stroke="#DFBE80" stroke-width="2.4"/>
      <circle r="30" fill="none" stroke="#F6E5C5" stroke-width="1" stroke-dasharray="2 3"/>
      <text x="0" y="-4" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="16" font-weight="600" fill="#FAF7F1" letter-spacing="2">Mark印</text>
      <text x="0" y="16" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#F5DFB3" letter-spacing="1">${unlockYear}</text>
    </g>
  </g>

  <!-- Lower parchment typography section -->
  <text x="600" y="676" text-anchor="middle" font-family="Songti SC, STSong, Noto Serif CJK SC, Georgia, serif" font-size="30" font-weight="600" letter-spacing="5" fill="#1F3A4D">${title}</text>
  <text x="600" y="712" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="15.5" letter-spacing="2" fill="#5D6B75">落款：${authorAlias}  ·  ${dateLabel}  ·  ${sealMark}</text>

  <!-- Keyword gilt stamps -->
  ${kwBadges}

  <!-- Mandatory explicit AI-generated content label per《人工智能生成合成内容标识办法》-->
  <g transform="translate(744, 730)" data-ai-label="true">
    <rect width="400" height="34" rx="6" fill="#FFFDF8" stroke="#1F3A4D" stroke-opacity="0.22"/>
    <text x="200" y="24" text-anchor="middle" font-family="-apple-system, PingFang SC, Microsoft YaHei, sans-serif" font-size="23" font-weight="600" letter-spacing="1" fill="#1F3A4D">AI 辅助生成矢量插画</text>
  </g>
</svg>`;
}

/**
 * Generates a sealed, zero-leakage cover SVG for private capsules prior to passphrase unlock.
 */
export function generateSealedCoverSvg(params = {}) {
  const sealYear = Number(params.sealYear || new Date().getFullYear());
  const unlockYear = Number(params.unlockYear || sealYear + 10);
  const sealMark = params.capsuleId ? '封印尾号 ' + escapeXml(String(params.capsuleId).slice(-6)) + '  ·  ' : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800" role="img" aria-label="Mark印私密时间胶囊封存封面（AI 辅助生成矢量插画）" data-ai-generated="true" data-sealed="true">
  <title>Mark印私密时间胶囊 · 已私密封存（AI 辅助生成矢量插画）</title>
  <metadata>
    <markyin:provenance xmlns:markyin="https://markyin.local/ns/capsule">
      <markyin:aiGenerated>true</markyin:aiGenerated>
      <markyin:label>AI 辅助生成矢量插画 · Mark印时间胶囊</markyin:label>
      <markyin:regulation>人工智能生成合成内容标识办法</markyin:regulation>
      <markyin:sealed>true</markyin:sealed>
    </markyin:provenance>
  </metadata>
  <rect width="1200" height="800" fill="#FAF7F1"/>
  <rect x="28" y="28" width="1144" height="744" rx="14" fill="none" stroke="#B5894B" stroke-width="1.8"/>
  <rect x="42" y="42" width="1116" height="716" rx="10" fill="none" stroke="#1F3A4D" stroke-width="0.9" opacity="0.35"/>

  <!-- Sealed envelope illustration -->
  <g transform="translate(220, 140)">
    <rect width="760" height="440" rx="12" fill="#FFFDF8" stroke="#1F3A4D" stroke-width="2"/>
    <path d="M10 10 L380 245 L750 10" fill="none" stroke="#B5894B" stroke-width="2"/>
    <path d="M10 430 L275 235 M750 430 L485 235" fill="none" stroke="#1F3A4D" stroke-opacity="0.22" stroke-width="1.5"/>
    <circle cx="380" cy="242" r="56" fill="#9B3B33" stroke="#DFBE80" stroke-width="3"/>
    <circle cx="380" cy="242" r="45" fill="none" stroke="#F8E7C8" stroke-width="1.2" stroke-dasharray="3 4"/>
    <text x="380" y="236" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="22" fill="#FAF7F1" letter-spacing="3">私密封存</text>
    <text x="380" y="262" text-anchor="middle" font-family="Georgia, serif" font-size="14" fill="#F4DBAA">${sealYear} → ${unlockYear}</text>
  </g>

  <text x="600" y="646" text-anchor="middle" font-family="Songti SC, STSong, serif" font-size="28" letter-spacing="4" fill="#1F3A4D">此封时间胶囊仅限本人凭口令启封</text>
  <text x="600" y="684" text-anchor="middle" font-family="-apple-system, PingFang SC, sans-serif" font-size="15" letter-spacing="1.5" fill="#5D6B75">${sealMark}仅本人持凭证可读</text>

  <g transform="translate(744, 728)" data-ai-label="true">
    <rect width="400" height="34" rx="6" fill="#FFFDF8" stroke="#1F3A4D" stroke-opacity="0.22"/>
    <text x="200" y="24" text-anchor="middle" font-family="-apple-system, PingFang SC, sans-serif" font-size="23" font-weight="600" letter-spacing="1" fill="#1F3A4D">AI 辅助生成矢量插画</text>
  </g>
</svg>`;
}
