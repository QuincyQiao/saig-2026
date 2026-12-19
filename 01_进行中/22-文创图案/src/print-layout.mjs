import {
  AIGC_LABEL,
  AIGC_REGULATION,
  PRODUCT_SPECS
} from './presets.mjs';
import { escapeXml, renderPatternInner } from './svg-patterns.mjs';

function renderCropMarks(totalW, totalH, bleed) {
  const gap = Math.min(0.8, bleed * 0.25);
  const len = bleed - gap;
  const x1 = bleed;
  const y1 = bleed;
  const x2 = totalW - bleed;
  const y2 = totalH - bleed;

  return `
  <g class="crop-marks" stroke="#1A1A1A" stroke-width="0.22" fill="none">
    <!-- Top-left -->
    <line x1="0" y1="${y1}" x2="${len.toFixed(2)}" y2="${y1}"/>
    <line x1="${x1}" y1="0" x2="${x1}" y2="${len.toFixed(2)}"/>
    <!-- Top-right -->
    <line x1="${(totalW - len).toFixed(2)}" y1="${y1}" x2="${totalW}" y2="${y1}"/>
    <line x1="${x2}" y1="0" x2="${x2}" y2="${len.toFixed(2)}"/>
    <!-- Bottom-left -->
    <line x1="0" y1="${y2}" x2="${len.toFixed(2)}" y2="${y2}"/>
    <line x1="${x1}" y1="${(totalH - len).toFixed(2)}" x2="${x1}" y2="${totalH}"/>
    <!-- Bottom-right -->
    <line x1="${(totalW - len).toFixed(2)}" y1="${y2}" x2="${totalW}" y2="${y2}"/>
    <line x1="${x2}" y1="${(totalH - len).toFixed(2)}" x2="${x2}" y2="${totalH}"/>
  </g>`;
}

function wrapStoryLines(text, maxCharsPerLine = 18) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  for (let i = 0; i < chars.length; i += maxCharsPerLine) {
    lines.push(chars.slice(i, i + maxCharsPerLine).join(''));
  }
  return lines.slice(0, 5);
}

export function cmyk(hex) {
  const rgb = hex.slice(1).match(/../g).map(v => parseInt(v,16)/255);
  const max = Math.max(...rgb);
  return [...rgb.map(v => max ? 1-v/max : 0), 1-max].map(v => Math.round(v*100));
}

export function preflight(spec, palette) {
  const colors = Object.entries(palette).filter(([,v]) => /^#[0-9a-f]{6}$/i.test(v))
    .map(([key,hex]) => `${key} ${hex} = ${cmyk(hex).join('/')}`);
  return {
    colors, pixels: [spec.totalWidthMm, spec.totalHeightMm].map(v => Math.ceil(v*300/25.4)),
    note: `成品线 ${spec.trimWidthMm}×${spec.trimHeightMm}mm · 出血线 四边${spec.bleedMm}mm · 安全区 内缩${spec.safeInsetMm}mm · ${spec.safeNote} · 300 DPI · CMYK 推荐色值表（%，按印厂 ICC 校样）`
  };
}

export function printParts(productId, pattern, themeSpec, palette, side = 'front') {
  const spec = PRODUCT_SPECS[productId];
  const {totalWidthMm:W,totalHeightMm:H,bleedMm:B,trimWidthMm:TW,trimHeightMm:TH,safeInsetMm:S} = spec;
  const bag = productId === 'tote_bag';
  const magnet = productId === 'fridge_magnet';
  const back = productId === 'postcard' && side === 'back';
  const title = themeSpec.name.length > 13 ? themeSpec.shortName : themeSpec.name;
  const {note, colors, pixels} = preflight(spec,palette);
  const code = `${pattern.id}-${productId}-${side}`;
  const mark = JSON.stringify({Label:'1',ContentProducer:'SAIG-AIGC',ProduceID:code,
    ReservedCode1:'',ContentPropagator:'',PropagateID:'',ReservedCode2:''});
  const metadata = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:saig="urn:saig2026:jiangan:print">
      <saig:AIGC>${escapeXml(mark)}</saig:AIGC><saig:label>${AIGC_LABEL} · ${AIGC_REGULATION}</saig:label>
      <saig:theme>${escapeXml(themeSpec.name)}</saig:theme><saig:proof>${note} · ${pixels.join('×')} px</saig:proof>
      <saig:CMYK>${escapeXml(colors.join(' | '))}</saig:CMYK>
    </rdf:Description></rdf:RDF></x:xmpmeta>`;
  let art;
  if (back) {
    const storyLines = wrapStoryLines(themeSpec.postcardStory, 18);
    const postalBoxes = Array.from({ length: 6 }, (_, i) => {
      const bx = 11 + i * 7.2;
      return `<rect x="${bx.toFixed(1)}" y="11" width="5.8" height="7.4" fill="none" stroke="${palette.primary}" stroke-width="0.35"/>`;
    }).join('');
    art = `  <!-- Full-bleed paper background -->
  <rect x="0" y="0" width="${W}" height="${H}" fill="${palette.bg}"/>

  <!-- Postal code boxes (top-left) -->
  <g class="postal-codes">
    ${postalBoxes}
    <text x="11" y="23" font-family="'Songti SC','STSong',serif" font-size="2.8" fill="${palette.muted}" letter-spacing="0.5">武汉 · 江岸老街文创明信片 / POSTCARD</text>
  </g>

  <!-- Stamp box (25 x 30 mm, top-right inside safe area) -->
  <g class="stamp-box">
    <rect x="119" y="10" width="25" height="30" fill="${palette.paper}" stroke="${palette.primary}" stroke-width="0.4" stroke-dasharray="1.2 0.8"/>
    <rect x="120.5" y="11.5" width="22" height="27" fill="none" stroke="${palette.accent}" stroke-width="0.25"/>
    <text x="131.5" y="23.5" font-family="'Songti SC','STSong',serif" font-size="3.2" font-weight="700" fill="${palette.primary}" text-anchor="middle">贴邮票处</text>
    <text x="131.5" y="28" font-family="'Georgia',serif" font-size="2.1" fill="${palette.muted}" text-anchor="middle">POSTAGE</text>
    <text x="131.5" y="36.5" font-family="'PingFang SC',sans-serif" font-size="1.8" fill="${palette.muted}" text-anchor="middle">25 × 30 mm</text>
  </g>

  <!-- Center vertical divider -->
  <line x1="77" y1="28" x2="77" y2="94" stroke="${palette.accent}" stroke-width="0.35"/>

  <!-- Left panel: Architectural heritage story short note -->
  <g class="heritage-story">
    <rect x="11" y="30" width="60" height="0.6" fill="${palette.primary}"/>
    <text x="11" y="36.5" font-family="'Songti SC','STSong',serif" font-size="4.4" font-weight="700" fill="${palette.ink}">${escapeXml(title)}</text>
    <text x="11" y="41" font-family="'Georgia',serif" font-size="2.1" fill="${palette.primary}" letter-spacing="0.4">${escapeXml(themeSpec.englishTitle)}</text>
    <text x="11" y="45.5" font-family="'PingFang SC',sans-serif" font-size="2.2" fill="${palette.muted}">${escapeXml(themeSpec.builtYear)} · ${escapeXml(themeSpec.location)}</text>
    <text x="11" y="52" font-family="'Songti SC','STSong',serif" font-size="2.6" font-weight="700" fill="${palette.primary}">【建筑故事短注】</text>
    ${storyLines
      .map(
        (line, idx) =>
          `<text x="11" y="${(57.2 + idx * 4.8).toFixed(1)}" font-family="'Songti SC','STSong','PingFang SC',serif" font-size="2.75" fill="${palette.ink}">${escapeXml(line)}</text>`
      )
      .join('\n    ')}
    <text x="11" y="86.5" font-family="'PingFang SC',sans-serif" font-size="1.95" fill="${palette.muted}">素材声明：选手原创程序矢量绘制</text>
  </g>

  <!-- Right panel: Recipient address lines -->
  <g class="address-lines" stroke="${palette.muted}" stroke-width="0.28">
    <text x="84" y="50" stroke="none" font-family="'Georgia',serif" font-size="2.3" fill="${palette.muted}">TO / 收件人</text>
    <line x1="84" y1="58" x2="144" y2="58"/>
    <line x1="84" y1="67" x2="144" y2="67"/>
    <line x1="84" y1="76" x2="144" y2="76"/>
    <line x1="84" y1="85" x2="144" y2="85"/>
    <text x="144" y="91.5" stroke="none" font-family="'PingFang SC',sans-serif" font-size="1.9" fill="${palette.muted}" text-anchor="end">墨以文化 · 江岸老街记忆系列</text>
  </g>
`;
  } else {
    const inner = renderPatternInner(pattern.styleId,themeSpec,palette,`print-${productId}-${pattern.styleId}`)
      .replace(/<text [^>]*>AI 辅助生成[^<]*<\/text>/g,'');
    const scale = bag ? 0.36 : magnet ? 0.063 : 0.144;
    const top = bag ? 72 : magnet ? 21 : 8;
    art = `<rect width="${W}" height="${H}" fill="${palette.bg}"/>
      <g transform="translate(${(W-800*scale)/2},${top}) scale(${scale})">${inner}</g>`;
    if (magnet || bag) {
      art += `<text x="${W/2}" y="${bag?51:15}" font-size="${bag?7:2.6}" text-anchor="middle" letter-spacing="0.6" fill="${palette.ink}">WUHAN · 江岸</text>
        <path d="M ${W*.32} ${top-3} H ${W*.68}" stroke="${palette.accent}" stroke-width="${bag?1:0.35}"/>
        <text x="${W/2}" y="${bag?318:68}" font-size="${bag?11:3}" text-anchor="middle" letter-spacing="0.5" fill="${palette.ink}">${escapeXml(title)}</text>`;
    }
  }
  const markX = back ? 72 : bag ? 324 : W-B-S-2;
  const markY = back ? 94 : bag ? 352 : H-B-S-1;
  const size = bag ? 4.8 : magnet ? 2.05 : 2.4;
  art += `<g class="aigc-corner"><rect x="${markX-24*size}" y="${markY-size*1.2}" width="${24*size+1}" height="${1.55*size}" fill="#FAF7F2"/>
    <text x="${markX}" y="${markY}" fill="#2B2320" font-size="${size}" text-anchor="end">${AIGC_LABEL}</text></g>`;

  const process = bag ? `<rect id="seam" x="20" y="20" width="310" height="350" stroke="#6A1B9A" stroke-dasharray="3 2"/>
    <path d="M 120 5 V 17 M 230 5 V 17" stroke="#6A1B9A"/>` :
    magnet ? `<rect id="CutContour" x="3" y="3" width="60" height="80" rx="4" ry="4" stroke="#D93025" stroke-width="0.15"/>` : '';
  const legend = magnet ? '成品线 R4模切刀线 · 安全区 / 背磁贴合区 52×72' :
    bag ? '成品线 340×380 · 安全区 5 · 缝份安全线 15 · 提手间距 110' : '成品线 148×100 · 安全区 5 · 直裁';
  const table = ['primary','accent','bg'].map(key=>cmyk(palette[key]).join('/')).join('   ');
  const guides = `<g class="print-guides" fill="none" stroke-width="${bag?0.45:0.18}">
    <rect id="bleed" width="${W}" height="${H}" stroke="#C87E2E" stroke-dasharray="2 1"/>
    ${magnet?'':`<rect id="trim" x="${B}" y="${B}" width="${TW}" height="${TH}" stroke="#D93025" stroke-dasharray="2 1"/>`}
    <rect id="safe" x="${B+S}" y="${B+S}" width="${TW-2*S}" height="${TH-2*S}" stroke="#00897B" stroke-dasharray="1.5 1"/>
    ${process}${renderCropMarks(W,H,B)}
    <g font-size="${bag?3:magnet?1.42:1.85}" fill="#333333" text-anchor="middle">
      <text x="${W/2}" y="${B*0.7}">出血线 +${B}mm · ${legend} · 300 DPI</text>
      <text x="${W/2}" y="${H-B*0.32}">CMYK % 主 / 辅 / 底   ${table}</text>
    </g></g>`;
  return {art, guides, metadata, note, colors};
}

export function generatePrintSvg(productId,pattern,themeSpec,palette,options={}) {
  const {totalWidthMm:W,totalHeightMm:H,bleedMm:B,trimWidthMm:TW,trimHeightMm:TH,name} = PRODUCT_SPECS[productId];
  const side = options.side || 'front';
  const {art,guides,metadata,note} = printParts(productId,pattern,themeSpec,palette,side);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" data-product="${productId}" data-side="${side}" data-trim="${TW}x${TH}mm" data-bleed="${B}mm">
  <title>${escapeXml(themeSpec.name)} · ${name} · ${side}</title>
  <desc>${note} · ${AIGC_LABEL}</desc>
  <metadata>${metadata}</metadata>
  <style>@media print { .print-guides { display:none } }</style>
  <g id="artwork">${art}</g>
  <g id="proof-only"${options.showGuides===false?' display="none"':''}>${guides}</g>
</svg>`;
}

/**
 * Generates an editorial physical product mockup SVG for live studio preview.
 */
export function generateMockupSvg(productId, pattern, themeSpec, palette) {
  const artInner = renderPatternInner(
    pattern.styleId,
    themeSpec,
    palette,
    `mock-${productId}-${pattern.styleId}`
  );

  if (productId === 'postcard') {
    const storyLines = wrapStoryLines(themeSpec.postcardStory, 16);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 460" width="100%" height="100%">
      <defs>
        <filter id="cardShadow" x="-10%" y="-10%" width="130%" height="130%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#2B2320" flood-opacity="0.16"/>
        </filter>
      </defs>
      <rect width="760" height="460" fill="#F2ECE2"/>
      <!-- Subtle warm wood table texture lines -->
      <line x1="0" y1="390" x2="760" y2="390" stroke="#E2D7C6" stroke-width="1"/>
      <!-- Back card peek (tilted slightly right) -->
      <g transform="translate(335, 92) rotate(5)" filter="url(#cardShadow)">
        <rect x="0" y="0" width="356" height="240" rx="2" fill="#FAF7F2" stroke="#D8CEBE" stroke-width="1"/>
        <rect x="278" y="18" width="56" height="68" fill="#F3ECE1" stroke="${palette.primary}" stroke-width="1.2" stroke-dasharray="3 2"/>
        <text x="306" y="54" font-family="'Songti SC',serif" font-size="10" fill="${palette.primary}" text-anchor="middle">贴邮票处</text>
        <line x1="178" y1="32" x2="178" y2="216" stroke="#D8C7AE" stroke-width="1"/>
        <text x="20" y="42" font-family="'Songti SC',serif" font-size="13" font-weight="700" fill="#2B2320">${escapeXml(themeSpec.name.length>13 ? themeSpec.shortName : themeSpec.name)}</text>
        ${storyLines.slice(0, 4).map((l, i) => `<text x="20" y="${66 + i * 16}" font-family="'Songti SC',serif" font-size="9.5" fill="#5A4E46">${escapeXml(l)}</text>`).join('')}
        <line x1="196" y1="128" x2="334" y2="128" stroke="#C7BBA9" stroke-width="1"/>
        <line x1="196" y1="154" x2="334" y2="154" stroke="#C7BBA9" stroke-width="1"/>
        <line x1="196" y1="180" x2="334" y2="180" stroke="#C7BBA9" stroke-width="1"/>
        <text x="20" y="220" font-family="'PingFang SC',sans-serif" font-size="7.5" fill="${palette.primary}">${escapeXml(AIGC_LABEL)}</text>
      </g>
      <!-- Front card hero (tilted slightly left) -->
      <g transform="translate(58, 72) rotate(-3)" filter="url(#cardShadow)">
        <rect x="0" y="0" width="380" height="257" rx="2" fill="${palette.bg}" stroke="#D8CEBE" stroke-width="1"/>
        <g transform="translate(30, 9) scale(0.4)">
          ${artInner}
        </g>
      </g>
      <!-- Dimension pill -->
      <rect x="210" y="410" width="340" height="28" rx="14" fill="#FAF7F2" stroke="#D5C8B5"/>
      <text x="380" y="428" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#5E4D42" text-anchor="middle">明信片实物打样 · 成品 148×100mm（+3mm出血 / 350g特种棉卡）</text>
    </svg>`;
  }

  if (productId === 'tote_bag') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 460" width="100%" height="100%">
      <defs>
        <filter id="bagShadow" x="-10%" y="-10%" width="130%" height="130%">
          <feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#2B2320" flood-opacity="0.16"/>
        </filter>
      </defs>
      <rect width="760" height="460" fill="#F2ECE2"/>
      <!-- Canvas tote handles -->
      <path d="M 314 114 C 314 34, 446 34, 446 114" fill="none" stroke="#E5DBC9" stroke-width="20" stroke-linecap="round"/>
      <path d="M 314 114 C 314 34, 446 34, 446 114" fill="none" stroke="#CBBFA9" stroke-width="1.2" stroke-dasharray="4 3"/>
      <!-- Tote bag body -->
      <g filter="url(#bagShadow)">
        <path d="M 232 104 L 528 104 L 542 400 Q 542 414 526 414 L 234 414 Q 218 414 218 400 Z" fill="#F6F1E6" stroke="#CFC4B2" stroke-width="1.5"/>
        <!-- Top hem seam line -->
        <line x1="230" y1="122" x2="530" y2="122" stroke="#C6B9A3" stroke-width="1.2" stroke-dasharray="4 3"/>
        <!-- Side seam lines -->
        <line x1="242" y1="106" x2="232" y2="410" stroke="#DED4C3" stroke-width="1" stroke-dasharray="3 3"/>
        <line x1="518" y1="106" x2="528" y2="410" stroke="#DED4C3" stroke-width="1" stroke-dasharray="3 3"/>
        <!-- Printed pattern area -->
        <g transform="translate(264, 152) scale(0.29)">
          ${artInner}
        </g>
        <text x="380" y="362" font-family="'Songti SC',serif" font-size="14" font-weight="700" fill="${palette.ink}" text-anchor="middle" letter-spacing="4">${escapeXml(themeSpec.name.length>13 ? themeSpec.shortName : themeSpec.name)}</text>
        <text x="380" y="382" font-family="'PingFang SC',sans-serif" font-size="8.5" fill="${palette.muted}" text-anchor="middle">${escapeXml(AIGC_LABEL)}</text>
      </g>
      <rect x="190" y="424" width="380" height="26" rx="13" fill="#FAF7F2" stroke="#D5C8B5"/>
      <text x="380" y="441" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#5E4D42" text-anchor="middle">帆布袋实物打样 · 印花主区 340×380mm（+5mm出血 / 15mm缝份安全线）</text>
    </svg>`;
  }

  // fridge_magnet physical mockup
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 460" width="100%" height="100%">
    <defs>
      <linearGradient id="metalBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#EAE5DC"/>
        <stop offset="50%" stop-color="#F5F1E9"/>
        <stop offset="100%" stop-color="#E2DCD1"/>
      </linearGradient>
      <linearGradient id="acrylicGloss" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.34"/>
        <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
      <filter id="magShadow" x="-12%" y="-12%" width="130%" height="135%">
        <feDropShadow dx="4" dy="14" stdDeviation="12" flood-color="#2B2320" flood-opacity="0.24"/>
      </filter>
      <clipPath id="magClip">
        <rect x="260" y="42" width="240" height="320" rx="24" ry="24"/>
      </clipPath>
    </defs>
    <rect width="760" height="460" fill="url(#metalBg)"/>
    <!-- 3D Acrylic bevel rim -->
    <g filter="url(#magShadow)">
      <rect x="256" y="38" width="248" height="328" rx="26" ry="26" fill="#FFFFFF" stroke="#CFC5B4" stroke-width="2"/>
      <g clip-path="url(#magClip)">
        <rect x="260" y="42" width="240" height="320" fill="${palette.bg}"/>
        <g transform="translate(248, 30) scale(4)">
          ${printParts(productId,pattern,themeSpec,palette).art}
        </g>
        <rect x="260" y="42" width="240" height="320" fill="url(#acrylicGloss)"/>
      </g>
      <rect x="260" y="42" width="240" height="320" rx="24" ry="24" fill="none" stroke="${palette.accent}" stroke-width="2" opacity="0.7"/>
    </g>
    <!-- Back magnet indicator badge -->
    <g transform="translate(566, 304)">
      <rect x="0" y="0" width="142" height="62" rx="8" fill="#FAF7F2" stroke="#C9BCA8"/>
      <rect x="10" y="10" width="38" height="28" rx="4" fill="#3A3532"/>
      <text x="29" y="28" font-family="'PingFang SC',sans-serif" font-size="8" fill="#FAF7F2" text-anchor="middle">软磁</text>
      <text x="56" y="22" font-family="'PingFang SC',sans-serif" font-size="9.5" font-weight="700" fill="#2B2320">背磁提示</text>
      <text x="56" y="36" font-family="'PingFang SC',sans-serif" font-size="8.5" fill="#6E5D52">52×72mm 强磁</text>
      <text x="10" y="53" font-family="'PingFang SC',sans-serif" font-size="8" fill="#9B3B2B">R4mm 圆角防刮模切</text>
    </g>
    <rect x="195" y="408" width="370" height="28" rx="14" fill="#FAF7F2" stroke="#D5C8B5"/>
    <text x="380" y="426" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#5E4D42" text-anchor="middle">冰箱贴实物打样 · 成品 60×80mm（+3mm出血 / R4mm圆角）</text>
  </svg>`;
}
