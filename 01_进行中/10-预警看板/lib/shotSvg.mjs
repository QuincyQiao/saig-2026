import { cameraLabel, eventNo, sceneLabel } from '../public/labels.mjs';
import { STATUS_LABELS, formatDisplayTime } from './store.mjs';

const WATERMARK_TEXT = '模拟示意抓拍 · 非真实监控 · AI/模拟生成 · 仅作人工复核提示';

const CATEGORY_COLORS = {
  '#01': '#c52b42',
  '#02': '#a84413',
  '#03': '#be2846',
  '#04': '#be1a4d',
  '#05': '#a25803',
  '#06': '#793ccc',
  '#07': '#255dc5',
  '#08': '#007887',
  '#09': '#087a5b',
};

const STATUS_BADGE_COLORS = {
  pending: { bg: '#92400e', border: '#a25803', text: '#fef3c7' },
  confirmed: { bg: '#1e3a8a', border: '#60a5fa', text: '#dbeafe' },
  false_positive: { bg: '#374151', border: '#9ca3af', text: '#f3f4f6' },
  resolved: { bg: '#065f46', border: '#34d399', text: '#d1fae5' },
};

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hashSeed(id) {
  let h = 2166136261;
  for (const ch of String(id || 'SIM')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function renderAbstractFigure(cx, cy, scale = 1, fill = '#5a7493', accent = '#68819e') {
  // Abstract stylized pedestrian silhouette (purely geometric, zero facial features)
  const r = 7 * scale;
  const bw = 16 * scale;
  const bh = 24 * scale;
  return `
    <g transform="translate(${cx},${cy})">
      <ellipse cx="0" cy="${bh + 8 * scale}" rx="${10 * scale}" ry="${3.5 * scale}" fill="#020617" opacity="0.45"/>
      <circle cx="0" cy="${-r - 2 * scale}" r="${r}" fill="${fill}" opacity="0.9"/>
      <rect x="${-bw / 2}" y="0" width="${bw}" height="${bh}" rx="${6 * scale}" fill="${accent}" opacity="0.92"/>
    </g>`;
}

function renderCategoryScene(alert, accent, seed) {
  const shiftX = (seed % 41) - 20;
  const shiftY = ((seed >> 3) % 21) - 10;

  switch (alert.categoryCode) {
    case '#01': {
      // Crowd density heat zones & abstract figures
      const crowd = [
        [235, 220], [262, 232], [285, 215], [312, 228], [335, 218],
        [360, 235], [385, 222], [248, 255], [278, 260], [305, 250],
        [334, 258], [366, 252], [394, 258], [420, 240],
      ];
      const figs = crowd
        .map(([x, y], i) => renderAbstractFigure(x + shiftX, y + shiftY, 0.78 + (i % 3) * 0.06, '#536985', i % 2 === 0 ? '#64748b' : '#475569'))
        .join('');
      return `
        <ellipse cx="${330 + shiftX}" cy="${245 + shiftY}" rx="150" ry="68" fill="${accent}" opacity="0.22"/>
        <ellipse cx="${320 + shiftX}" cy="${245 + shiftY}" rx="95" ry="42" fill="${accent}" opacity="0.28"/>
        ${figs}
        <rect x="${185 + shiftX}" y="${165 + shiftY}" width="290" height="145" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="8 5"/>
        <rect x="${185 + shiftX}" y="${143 + shiftY}" width="218" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${193 + shiftX}" y="${158 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟热区：局部客流密度参考框</text>
        <path d="M510 250 L565 250 M555 242 L565 250 L555 258" stroke="#fbbf24" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <text x="505" y="274" fill="#704b02" font-size="11">建议人工核实分流方向</text>
      `;
    }
    case '#02': {
      // Vehicle crossing pedestrian lane
      return `
        <path d="M120 310 L600 185" stroke="#fb923c" stroke-width="3" stroke-dasharray="10 6" opacity="0.85"/>
        <polygon points="596,178 614,181 601,194" fill="#fb923c"/>
        <g transform="translate(${325 + shiftX}, ${212 + shiftY}) rotate(-14)">
          <rect x="-56" y="-22" width="112" height="44" rx="12" fill="#334155" stroke="${accent}" stroke-width="2.4"/>
          <rect x="-34" y="-14" width="52" height="28" rx="6" fill="#1e293b"/>
          <circle cx="-36" cy="22" r="8" fill="#0f172a" stroke="#68819e" stroke-width="2"/>
          <circle cx="36" cy="22" r="8" fill="#0f172a" stroke="#68819e" stroke-width="2"/>
          <circle cx="52" cy="-10" r="3.5" fill="#fde047"/>
          <circle cx="52" cy="10" r="3.5" fill="#fde047"/>
        </g>
        ${renderAbstractFigure(200, 260, 0.9, '#536985', '#64748b')}
        ${renderAbstractFigure(495, 250, 0.9, '#536985', '#64748b')}
        <rect x="${245 + shiftX}" y="${162 + shiftY}" width="175" height="106" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="7 5"/>
        <rect x="${245 + shiftX}" y="${140 + shiftY}" width="192" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${253 + shiftX}" y="${155 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟车流轨迹：慢行区穿行提示</text>
      `;
    }
    case '#03': {
      // Suspected fall / low posture silhouette
      return `
        <ellipse cx="${360 + shiftX}" cy="${265 + shiftY}" rx="74" ry="28" fill="${accent}" opacity="0.22"/>
        <ellipse cx="${360 + shiftX}" cy="${265 + shiftY}" rx="48" ry="18" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="5 4"/>
        <g transform="translate(${355 + shiftX}, ${262 + shiftY})">
          <rect x="-38" y="-9" width="56" height="18" rx="8" fill="#68819e"/>
          <circle cx="28" cy="-2" r="9" fill="#536985"/>
          <line x1="-38" y1="2" x2="-58" y2="11" stroke="#5a7493" stroke-width="6" stroke-linecap="round"/>
        </g>
        <rect x="${268 + shiftX}" y="${208 + shiftY}" width="184" height="96" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="8 5"/>
        <rect x="${268 + shiftX}" y="${186 + shiftY}" width="196" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${276 + shiftX}" y="${201 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟姿态框：低姿停留待复核</text>
      `;
    }
    case '#04': {
      // Suspected physical altercation / rapid motion vectors
      return `
        <circle cx="${358 + shiftX}" cy="${236 + shiftY}" r="74" fill="${accent}" opacity="0.18"/>
        ${renderAbstractFigure(325 + shiftX, 218 + shiftY, 1.05, '#536985', '#64748b')}
        ${renderAbstractFigure(392 + shiftX, 218 + shiftY, 1.05, '#536985', '#475569')}
        <path d="M342 ${224 + shiftY} Q358 ${205 + shiftY} 375 ${224 + shiftY}" stroke="#fda4af" stroke-width="3" fill="none"/>
        <path d="M344 ${240 + shiftY} Q358 ${256 + shiftY} 373 ${240 + shiftY}" stroke="#fda4af" stroke-width="3" fill="none"/>
        <rect x="${274 + shiftX}" y="${168 + shiftY}" width="170" height="132" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="7 5"/>
        <rect x="${274 + shiftX}" y="${146 + shiftY}" width="196" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${282 + shiftX}" y="${161 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟动作框：剧烈幅度提示区</text>
      `;
    }
    case '#05': {
      // Abnormal gathering radial cluster
      const ringPts = [
        [360, 195], [408, 212], [418, 252], [385, 282], [332, 280], [302, 248], [315, 210],
      ];
      const figs = ringPts
        .map(([x, y]) => renderAbstractFigure(x + shiftX, y + shiftY, 0.85, '#536985', '#64748b'))
        .join('');
      return `
        <circle cx="${360 + shiftX}" cy="${246 + shiftY}" r="96" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="2.2" stroke-dasharray="9 5"/>
        <circle cx="${360 + shiftX}" cy="${246 + shiftY}" r="54" fill="${accent}" opacity="0.14"/>
        ${figs}
        <rect x="${252 + shiftX}" y="${138 + shiftY}" width="214" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${260 + shiftX}" y="${153 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟聚集区：短时围聚轮廓提示</text>
      `;
    }
    case '#06': {
      // Suspected elongated object outline
      return `
        ${renderAbstractFigure(330 + shiftX, 222 + shiftY, 1.05, '#536985', '#64748b')}
        <line x1="${344 + shiftX}" y1="${242 + shiftY}" x2="${438 + shiftX}" y2="${188 + shiftY}" stroke="#d8b4fe" stroke-width="7" stroke-linecap="round"/>
        <rect x="${332 + shiftX}" y="${174 + shiftY}" width="124" height="86" rx="8" fill="none" stroke="${accent}" stroke-width="2.3" stroke-dasharray="7 5"/>
        <rect x="${332 + shiftX}" y="${152 + shiftY}" width="206" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${340 + shiftX}" y="${167 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟物品框：长条状轮廓待甄别</text>
      `;
    }
    case '#07': {
      // Appearance trajectory (clothing color & silhouette only, zero biometrics)
      return `
        <path d="M165 292 Q275 260 362 232 T560 198" stroke="${accent}" stroke-width="3.5" stroke-dasharray="10 6" fill="none"/>
        <circle cx="165" cy="292" r="8" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/>
        <circle cx="362" cy="232" r="9" fill="#2563eb" stroke="#bfdbfe" stroke-width="2.5"/>
        <circle cx="560" cy="198" r="8" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/>
        <text x="148" y="316" fill="#194eb9" font-size="11">此前节点</text>
        <text x="336" y="294" fill="#194eb9" font-size="11">当前参考位置</text>
        <text x="536" y="182" fill="#194eb9" font-size="11">可能方向</text>
        ${renderAbstractFigure(362, 222, 1.05, '#536985', '#eab308')}
        <rect x="318" y="186" width="88" height="86" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="6 4"/>
        <rect x="235" y="142" width="272" height="22" rx="4" fill="${accent}" opacity="0.92"/>
        <text x="243" y="157" fill="#ffffff" font-size="11.5" font-weight="600">外观轨迹提示（仅衣着/箱包轮廓 · 无生物识别）</text>
      `;
    }
    case '#08': {
      // Special headgear / oversized luggage outline
      return `
        ${renderAbstractFigure(318 + shiftX, 220 + shiftY, 1.05, '#5a7493', '#475569')}
        <path d="M${307 + shiftX} ${213 + shiftY} A11 11 0 0 1 ${329 + shiftX} ${213 + shiftY} Z" fill="#007887"/>
        <rect x="${346 + shiftX}" y="${208 + shiftY}" width="84" height="58" rx="6" fill="#1e293b" stroke="#22d3ee" stroke-width="2.5"/>
        <line x1="${346 + shiftX}" y1="${237 + shiftY}" x2="${430 + shiftX}" y2="${237 + shiftY}" stroke="#22d3ee" stroke-width="1.5" stroke-dasharray="4 3"/>
        <circle cx="${362 + shiftX}" cy="${270 + shiftY}" r="5" fill="#68819e"/>
        <circle cx="${414 + shiftX}" cy="${270 + shiftY}" r="5" fill="#68819e"/>
        <rect x="${288 + shiftX}" y="${182 + shiftY}" width="162" height="106" rx="8" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="7 5"/>
        <rect x="${288 + shiftX}" y="${160 + shiftY}" width="212" height="22" rx="4" fill="${accent}" opacity="0.9"/>
        <text x="${296 + shiftX}" y="${175 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">模拟轮廓框：遮挡/大件物参考区</text>
      `;
    }
    case '#09':
    default: {
      // Text-image semantic search match hint
      return `
        <g opacity="0.35">
          <rect x="190" y="170" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="280" y="170" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="370" y="170" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="460" y="170" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="190" y="235" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="280" y="235" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="370" y="235" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
          <rect x="460" y="235" width="90" height="65" fill="none" stroke="#64748b" stroke-width="1"/>
        </g>
        <rect x="${318 + shiftX}" y="${214 + shiftY}" width="108" height="72" rx="8" fill="${accent}" opacity="0.22" stroke="${accent}" stroke-width="2.5"/>
        <rect x="${342 + shiftX}" y="${234 + shiftY}" width="58" height="36" rx="6" fill="#0f766e" stroke="#6ee7b7" stroke-width="2"/>
        <circle cx="${354 + shiftX}" cy="${274 + shiftY}" r="5" fill="#a7f3d0"/>
        <circle cx="${388 + shiftX}" cy="${274 + shiftY}" r="5" fill="#a7f3d0"/>
        <rect x="${268 + shiftX}" y="${182 + shiftY}" width="212" height="24" rx="4" fill="${accent}" opacity="0.92"/>
        <text x="${278 + shiftX}" y="${198 + shiftY}" fill="#ffffff" font-size="11.5" font-weight="600">图文语义命中区：待人工核对实物</text>
      `;
    }
  }
}

export function renderShotSvg(alert, point) {
  const accent = CATEGORY_COLORS[alert.categoryCode] || '#38bdf8';
  const badge = STATUS_BADGE_COLORS[alert.status] || STATUS_BADGE_COLORS.pending;
  const statusLabel = STATUS_LABELS[alert.status] || alert.status;
  const seed = hashSeed(alert.id);
  const hasSnapshot =
    typeof alert.snapshotDataUrl === 'string' &&
    /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(alert.snapshotDataUrl);
  const receiptOnly = alert.source === 'ingest' && !alert.syntheticScene && !hasSnapshot;
  const short = (text, limit) => {
    const value = sceneLabel(text);
    return escapeXml(value.length > limit ? value.slice(0, limit - 1) + '…' : value);
  };
  const lines = sceneLabel(alert.summary).match(/.{1,27}/gu) || [];
  const sceneMarkup = receiptOnly ? `
      <rect width="720" height="278" y="48" fill="#f1f6fb"/>
      <rect x="26" y="65" width="668" height="249" rx="14" fill="#fff" stroke="#cad9e9"/>
      <path d="M57 92H81L90 101V127H57Z M80 92V102H90 M64 110H82 M64 118H77" fill="none" stroke="#2c5cc4" stroke-width="2.6"/>
      <text x="108" y="118" fill="#14376b" font-size="24" font-weight="600">仅收到上游摘要，未附图</text>
      <text x="55" y="158" fill="#425c79" font-size="18">${short(alert.sourceModule, 12)} · ${short(alert.pointName, 16)}</text>
      ${lines.slice(0,3).map((line,i) => `<text x="55" y="${201 + 34*i}" fill="#162d44" font-size="20">${escapeXml(line)}${i===2&&lines.length>3?'…':''}</text>`).join('')}
    ` : hasSnapshot
    ? `<rect x="20" y="52" width="680" height="272" rx="8" fill="#020617" stroke="${accent}" stroke-width="2"/>
       <image href="${escapeXml(alert.snapshotDataUrl)}" x="24" y="56" width="672" height="264" preserveAspectRatio="xMidYMid meet"/>
       <rect x="28" y="58" width="216" height="22" rx="4" fill="${accent}" opacity="0.9"/>
       <text x="36" y="73" fill="#ffffff" font-size="11.5" font-weight="600">上游 ${escapeXml(alert.sourceModule || alert.categoryCode)} 样例抓拍</text>`
    : renderCategoryScene(alert, accent, seed);

  const safeId = escapeXml(eventNo(alert.id));
  const safeCat = escapeXml(`${alert.categoryCode} ${alert.categoryName}`);
  const safePoint = short(alert.pointName, 14);
  const safeCam = short(cameraLabel(alert), 11);
  const safeTime = escapeXml(formatDisplayTime(alert.createdAt));
  const safeRegion = short(alert.cueMetrics?.regionLabel || point?.zone || '模拟街区点位', 36);
  const safeConf = !alert.source || alert.syntheticScene || alert.source === 'simulated'
    ? '演练示意 · 待复核' : short(alert.cueMetrics?.confidenceHint || '未提供参考值', 13);
  const safeWatermark = escapeXml(WATERMARK_TEXT);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 420" width="720" height="420" role="img" aria-label="${safeId} ${safeCat} 模拟示意抓拍">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#d7e3f0"/>
      <stop offset="55%" stop-color="#e6edf6"/>
      <stop offset="100%" stop-color="#f5f8fc"/>
    </linearGradient>
    <linearGradient id="groundGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#e6edf6" stop-opacity="0.2"/>
      <stop offset="100%" stop-color="#d7e3f0" stop-opacity="0.95"/>
    </linearGradient>
    <pattern id="wmPattern" width="380" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
      <text x="10" y="62" fill="#19344e" fill-opacity="0.10" font-size="16" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">${safeWatermark}</text>
    </pattern>
  </defs>

  <!-- Background & perspective street wireframe -->
  <rect width="720" height="420" fill="url(#bgGrad)"/>
  <polygon points="0,350 180,150 540,150 720,350" fill="url(#groundGrad)"/>
  <g stroke="#a3bbd1" stroke-width="1" opacity="0.55">
    <line x1="0" y1="150" x2="720" y2="150"/>
    <line x1="0" y1="200" x2="720" y2="200"/>
    <line x1="0" y1="255" x2="720" y2="255"/>
    <line x1="0" y1="315" x2="720" y2="315"/>
    <line x1="180" y1="150" x2="20" y2="365"/>
    <line x1="270" y1="150" x2="180" y2="365"/>
    <line x1="360" y1="150" x2="360" y2="365"/>
    <line x1="450" y1="150" x2="540" y2="365"/>
    <line x1="540" y1="150" x2="700" y2="365"/>
  </g>

  <!-- Stylized historic facade silhouettes on horizon -->
  <g fill="#d7e3f0" stroke="#a3bbd1" stroke-width="1" opacity="0.85">
    <rect x="28" y="88" width="112" height="62"/>
    <polygon points="28,88 84,66 140,88"/>
    <rect x="152" y="96" width="136" height="54"/>
    <rect x="440" y="92" width="128" height="58"/>
    <rect x="580" y="84" width="112" height="66"/>
    <polygon points="580,84 636,64 692,84"/>
  </g>

  <!-- Viewfinder corners -->
  <g stroke="#64748b" stroke-width="2" fill="none" opacity="0.7">
    <path d="M22 76 L22 58 L40 58"/>
    <path d="M698 76 L698 58 L680 58"/>
    <path d="M22 332 L22 350 L40 350"/>
    <path d="M698 332 L698 350 L680 350"/>
  </g>

  <!-- Category-specific vector schematic scene -->
  <g font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">
    ${sceneMarkup}
  </g>

  <!-- Repeating semi-transparent diagonal watermark -->
  <rect x="0" y="46" width="720" height="328" fill="url(#wmPattern)" pointer-events="none"/>

  <!-- Top HUD bar -->
  <rect x="0" y="0" width="720" height="46" fill="#ffffff" fill-opacity="0.88"/>
  <rect x="14" y="10" width="128" height="26" rx="5" fill="${accent}"/>
  <text x="24" y="27" fill="#ffffff" font-size="13" font-weight="700" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">${safeCat}</text>
  <text x="154" y="22" fill="#19344e" font-size="17" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">${safePoint} · ${safeCam}</text>
  <text x="154" y="40" fill="#486079" font-size="13" font-family="SF Mono, Menlo, Consolas, monospace">${safeId}  ·  ${safeTime}  ·  ${safeConf}</text>
  <rect x="614" y="11" width="92" height="24" rx="12" fill="${badge.bg}" stroke="${badge.border}" stroke-width="1.2"/>
  <text x="660" y="27" text-anchor="middle" fill="${badge.text}" font-size="14" font-weight="600" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">${escapeXml(statusLabel)}</text>

  <!-- Prominent horizontal watermark ribbon -->
  <rect x="46" y="330" width="628" height="32" rx="6" fill="#ffffff" fill-opacity="0.96" stroke="#f59e0b" stroke-opacity="0.75" stroke-width="1.2"/>
  <text x="360" y="351" text-anchor="middle" fill="#784803" font-size="16" font-weight="700" letter-spacing="0.5" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">${safeWatermark}</text>

  <!-- Bottom compliance strip -->
  <rect x="0" y="374" width="720" height="46" fill="#ffffff" fill-opacity="0.92"/>
  <text x="16" y="394" fill="#243f5c" font-size="14" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">参考区域  ${safeRegion}</text>
  <text x="16" y="411" fill="#486079" font-size="14" font-family="-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif">合规声明：不做人脸识别与身份比对 · 系统不自动定性/处置 · 公开模拟版 · 仅使用合成样例</text>
</svg>`;
}

export { WATERMARK_TEXT };
