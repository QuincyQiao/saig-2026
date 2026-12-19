import {
  AIGC_LABEL,
  AIGC_SHORT,
  PATTERN_STYLES
} from './presets.mjs';
import { sanitizeSvgFragment } from './svg-sanitizer.mjs';
import { buildProceduralCustomDesign } from './ai-pattern-engine.mjs';

export function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderTraditionalSeal(x, y, text, color = '#9B3B2B', size = 42) {
  const chars = Array.from(String(text || '江岸印记')).slice(0, 4);
  while (chars.length < 4) chars.push('印');
  // Traditional seal reading order: top-right, bottom-right, top-left, bottom-left
  const half = size / 2;
  const fs = Math.round(size * 0.36);
  return `
  <g class="jiangan-seal" transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${size}" height="${size}" rx="3" fill="${color}" stroke="${color}" stroke-width="1.5"/>
    <rect x="2.5" y="2.5" width="${size - 5}" height="${size - 5}" rx="1.5" fill="none" stroke="#FAF7F2" stroke-width="1.2" opacity="0.9"/>
    <text x="${half + size * 0.2}" y="${half - size * 0.08}" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="${fs}" font-weight="700" fill="#FAF7F2" text-anchor="middle">${escapeXml(chars[0])}</text>
    <text x="${half + size * 0.2}" y="${size - size * 0.14}" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="${fs}" font-weight="700" fill="#FAF7F2" text-anchor="middle">${escapeXml(chars[1])}</text>
    <text x="${half - size * 0.2}" y="${half - size * 0.08}" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="${fs}" font-weight="700" fill="#FAF7F2" text-anchor="middle">${escapeXml(chars[2])}</text>
    <text x="${half - size * 0.2}" y="${size - size * 0.14}" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="${fs}" font-weight="700" fill="#FAF7F2" text-anchor="middle">${escapeXml(chars[3])}</text>
  </g>`;
}

function renderFretCorner(x, y, sx, sy, strokeColor) {
  return `
  <g transform="translate(${x}, ${y}) scale(${sx}, ${sy})" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="square">
    <path d="M 0 0 H 34 V 10 H 10 V 24 H 24 V 16 H 16"/>
    <path d="M 0 0 V 34 H 10"/>
  </g>`;
}

function renderSycamoreBranch(x, y, flip, color, opacity = 0.72) {
  const s = flip ? -1 : 1;
  return `
  <g transform="translate(${x}, ${y}) scale(${s}, 1)" opacity="${opacity}">
    <path d="M 0 0 Q 28 -18 68 -14 Q 95 -10 120 -26" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    <path d="M 38 -15 Q 52 -36 72 -44" fill="none" stroke="${color}" stroke-width="1.3"/>
    <path d="M 76 -16 Q 94 -32 108 -36" fill="none" stroke="${color}" stroke-width="1.2"/>
    <path d="M 32 -14 C 24 -28, 34 -42, 46 -34 C 52 -44, 62 -36, 54 -22 Z" fill="${color}" opacity="0.55"/>
    <path d="M 68 -44 C 60 -58, 76 -66, 84 -52 C 94 -58, 98 -44, 82 -38 Z" fill="${color}" opacity="0.65"/>
    <path d="M 102 -28 C 98 -42, 114 -48, 122 -36 C 132 -40, 134 -24, 116 -22 Z" fill="${color}" opacity="0.5"/>
    <circle cx="56" cy="-6" r="3" fill="${color}" opacity="0.6"/>
    <circle cx="94" cy="-8" r="2.6" fill="${color}" opacity="0.6"/>
  </g>`;
}

/**
 * Bagong House (1910): Iconic triangular red-brick corner building with mansard roof,
 * corner turret cupola, rhythmic arched colonnades, white window trims & brick courses.
 */
function renderBagongArchitecture(palette, mode) {
  const isLine = mode === 'woodcut_engraving';
  const stroke = isLine ? palette.ink : palette.ink;
  const wallLeft = isLine ? palette.paper : palette.primary;
  const wallRight = isLine ? palette.sky : palette.secondary;
  const roofFill = isLine ? palette.ink : palette.secondary;
  const trimFill = isLine ? palette.bg : palette.light;
  const winFill = isLine ? palette.primary : palette.ink;
  const glowFill = isLine ? palette.paper : palette.accent;
  const sw = isLine ? 1.8 : 1.5;

  // Brick course lines on left and right receding wings
  let brickLines = '';
  for (let row = 0; row < 15; row++) {
    const t = row / 14;
    const yCenter = 248 + t * 212;
    const yEdge = 282 + t * 178;
    brickLines += `<line x1="400" y1="${yCenter.toFixed(1)}" x2="146" y2="${yEdge.toFixed(1)}" stroke="${isLine ? palette.primary : '#FAF7F2'}" stroke-width="0.7" opacity="${isLine ? 0.38 : 0.16}"/>`;
    brickLines += `<line x1="400" y1="${yCenter.toFixed(1)}" x2="654" y2="${yEdge.toFixed(1)}" stroke="${isLine ? palette.ink : '#FAF7F2'}" stroke-width="0.7" opacity="${isLine ? 0.34 : 0.12}"/>`;
  }

  // Arched windows along left & right perspective facades (3 floors x 4 bays each side)
  let windows = '';
  const floors = [
    { yc: 266, ye: 296, h: 42, arch: true },
    { yc: 334, ye: 356, h: 44, arch: true },
    { yc: 404, ye: 416, h: 46, arch: true }
  ];
  for (const fl of floors) {
    for (let i = 0; i < 4; i++) {
      const f = (i + 0.55) / 4.2;
      const w = 34 - i * 3.2;
      // Left wing
      const lx = 390 - f * 234;
      const ly = fl.yc + f * (fl.ye - fl.yc);
      const lh = fl.h * (1 - f * 0.18);
      windows += `
        <g>
          <path d="M ${(lx - w / 2 - 3).toFixed(1)} ${(ly + lh).toFixed(1)} V ${(ly + w * 0.42).toFixed(1)} A ${(w / 2 + 3).toFixed(1)} ${(w * 0.46).toFixed(1)} 0 0 1 ${(lx + w / 2 + 3).toFixed(1)} ${(ly + w * 0.42).toFixed(1)} V ${(ly + lh).toFixed(1)} Z" fill="${trimFill}" stroke="${stroke}" stroke-width="1"/>
          <path d="M ${(lx - w / 2).toFixed(1)} ${(ly + lh - 2).toFixed(1)} V ${(ly + w * 0.44).toFixed(1)} A ${(w / 2).toFixed(1)} ${(w * 0.42).toFixed(1)} 0 0 1 ${(lx + w / 2).toFixed(1)} ${(ly + w * 0.44).toFixed(1)} V ${(ly + lh - 2).toFixed(1)} Z" fill="${i % 2 === 0 && !isLine ? glowFill : winFill}" opacity="${isLine ? 0.78 : 0.9}" stroke="${stroke}" stroke-width="0.9"/>
          <line x1="${lx.toFixed(1)}" y1="${(ly + 2).toFixed(1)}" x2="${lx.toFixed(1)}" y2="${(ly + lh - 2).toFixed(1)}" stroke="${trimFill}" stroke-width="1"/>
          <line x1="${(lx - w / 2).toFixed(1)}" y1="${(ly + lh * 0.56).toFixed(1)}" x2="${(lx + w / 2).toFixed(1)}" y2="${(ly + lh * 0.56).toFixed(1)}" stroke="${trimFill}" stroke-width="1"/>
        </g>`;
      // Right wing (mirrored)
      const rx = 410 + f * 234;
      const ry = ly;
      windows += `
        <g>
          <path d="M ${(rx - w / 2 - 3).toFixed(1)} ${(ry + lh).toFixed(1)} V ${(ry + w * 0.42).toFixed(1)} A ${(w / 2 + 3).toFixed(1)} ${(w * 0.46).toFixed(1)} 0 0 1 ${(rx + w / 2 + 3).toFixed(1)} ${(ry + w * 0.42).toFixed(1)} V ${(ry + lh).toFixed(1)} Z" fill="${trimFill}" stroke="${stroke}" stroke-width="1"/>
          <path d="M ${(rx - w / 2).toFixed(1)} ${(ry + lh - 2).toFixed(1)} V ${(ry + w * 0.44).toFixed(1)} A ${(w / 2).toFixed(1)} ${(w * 0.42).toFixed(1)} 0 0 1 ${(rx + w / 2).toFixed(1)} ${(ry + w * 0.44).toFixed(1)} V ${(ry + lh - 2).toFixed(1)} Z" fill="${winFill}" opacity="${isLine ? 0.85 : 0.88}" stroke="${stroke}" stroke-width="0.9"/>
          <line x1="${rx.toFixed(1)}" y1="${(ry + 2).toFixed(1)}" x2="${rx.toFixed(1)}" y2="${(ry + lh - 2).toFixed(1)}" stroke="${trimFill}" stroke-width="1"/>
          <line x1="${(rx - w / 2).toFixed(1)}" y1="${(ry + lh * 0.56).toFixed(1)}" x2="${(rx + w / 2).toFixed(1)}" y2="${(ry + lh * 0.56).toFixed(1)}" stroke="${trimFill}" stroke-width="1"/>
        </g>`;
    }
  }

  return `
  <g class="architecture-bagong">
    <!-- Ground plinth & perspective street curb -->
    <polygon points="116,466 400,486 684,466 684,484 400,502 116,484" fill="${isLine ? palette.paper : palette.muted}" opacity="0.45" stroke="${stroke}" stroke-width="1.2"/>
    <line x1="94" y1="484" x2="706" y2="484" stroke="${stroke}" stroke-width="1.6"/>

    <polygon points="144,276 400,238 656,276 656,259 400,212 144,259" fill="${roofFill}" stroke="${stroke}" stroke-width="2"/>
    <!-- Left & Right main red-brick facades forming iconic acute prow -->
    <polygon points="400,238 144,276 144,468 400,484" fill="${wallLeft}" stroke="${stroke}" stroke-width="${sw}"/>
    <polygon points="400,238 656,276 656,468 400,484" fill="${wallRight}" stroke="${stroke}" stroke-width="${sw}"/>

    <!-- Brick courses -->
    ${brickLines}

    <!-- Horizontal white stone belt courses -->
    <polygon points="400,234 138,272 138,282 400,246 662,282 662,272" fill="${trimFill}" stroke="${stroke}" stroke-width="1.3"/>
    <polygon points="400,316 142,344 142,352 400,325 658,352 658,344" fill="${trimFill}" stroke="${stroke}" stroke-width="1.1"/>
    <polygon points="400,388 142,404 142,412 400,396 658,412 658,404" fill="${trimFill}" stroke="${stroke}" stroke-width="1.1"/>

    <!-- Rhythmic arched windows -->
    ${windows}

    <!-- Central acute prow tower & ornate corner entrance + spire -->
    <polygon points="376,228 400,218 424,228 424,484 400,490 376,484" fill="${isLine ? palette.bg : palette.primary}" stroke="${stroke}" stroke-width="${sw}"/>
    <polygon points="400,218 424,228 424,484 400,490" fill="${isLine ? palette.paper : palette.secondary}" opacity="0.65"/>
    <path d="M 359 222 C 361 158 439 158 441 222 Z" fill="${trimFill}" stroke="${stroke}" stroke-width="2"/>
    <path d="M 384 220 Q 386 140 416 220 M 400 174 V 152" fill="none" stroke="${stroke}" stroke-width="2"/>
    <rect x="356" y="220" width="88" height="12" fill="${palette.accent}" stroke="${stroke}"/>
    <rect x="388" y="254" width="24" height="44" rx="12" fill="${trimFill}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="392" y="259" width="16" height="35" rx="8" fill="${winFill}"/>
    <rect x="388" y="330" width="24" height="44" rx="12" fill="${trimFill}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="392" y="335" width="16" height="35" rx="8" fill="${glowFill}" stroke="${stroke}" stroke-width="0.9"/>
    <!-- Ground corner archway portal -->
    <path d="M 382 486 V 426 A 18 18 0 0 1 418 426 V 486 Z" fill="${trimFill}" stroke="${stroke}" stroke-width="1.4"/>
    <path d="M 387 486 V 429 A 13 13 0 0 1 413 429 V 486 Z" fill="${winFill}"/>
    <!-- Prow vertical edge highlight -->
    <line x1="400" y1="218" x2="400" y2="490" stroke="${stroke}" stroke-width="1.4" opacity="0.55"/>
  </g>`;
}

/**
 * Jianghan Customs House (1924): Classical granite facade, Corinthian portico,
 * tall 4-faced clock tower, octagonal dome cupola & weathervane, Yangtze ripples.
 */
function renderJianghanArchitecture(palette, mode) {
  const isLine = mode === 'woodcut_engraving';
  const stroke = palette.ink;
  const stoneMain = isLine ? palette.bg : palette.light;
  const stoneShade = isLine ? palette.paper : palette.sky;
  const domeFill = isLine ? palette.primary : palette.primary;
  const darkFill = isLine ? palette.ink : palette.secondary;
  const accent = palette.accent;
  const sw = isLine ? 1.8 : 1.5;

  // Rusticated granite masonry courses on main building
  let stoneCourses = '';
  for (let y = 326; y <= 466; y += 14) {
    stoneCourses += `<line x1="154" y1="${y}" x2="646" y2="${y}" stroke="${stroke}" stroke-width="0.6" opacity="${isLine ? 0.34 : 0.16}"/>`;
  }

  // Side wing classical windows (2 floors x 3 bays on left and right)
  let sideWindows = '';
  for (const xPos of [184, 232, 280, 520, 568, 616]) {
    // Upper arched window
    sideWindows += `
      <path d="M ${xPos - 13} 392 V 356 A 13 13 0 0 1 ${xPos + 13} 356 V 392 Z" fill="${darkFill}" stroke="${stroke}" stroke-width="1.1"/>
      <line x1="${xPos}" y1="344" x2="${xPos}" y2="392" stroke="${stoneMain}" stroke-width="1"/>
      <line x1="${xPos - 13}" y1="368" x2="${xPos + 13}" y2="368" stroke="${stoneMain}" stroke-width="1"/>
      <!-- Ground arched window -->
      <path d="M ${xPos - 12} 458 V 426 A 12 12 0 0 1 ${xPos + 12} 426 V 458 Z" fill="${isLine ? palette.primary : darkFill}" opacity="0.88" stroke="${stroke}" stroke-width="1.1"/>`;
  }

  // Clock ticks (12 hours)
  let clockTicks = '';
  for (let i = 0; i < 12; i++) {
    const rad = (i * 30 * Math.PI) / 180;
    const x1 = 400 + Math.cos(rad) * 21;
    const y1 = 230 + Math.sin(rad) * 21;
    const x2 = 400 + Math.cos(rad) * 26;
    const y2 = 230 + Math.sin(rad) * 26;
    clockTicks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${i % 3 === 0 ? 1.8 : 1}"/>`;
  }

  // Corinthian columns on portico
  let columns = '';
  for (const cx of [324, 360, 440, 476]) {
    columns += `
      <rect x="${cx - 7}" y="336" width="14" height="72" fill="${stoneMain}" stroke="${stroke}" stroke-width="1.2"/>
      <line x1="${cx - 2.5}" y1="340" x2="${cx - 2.5}" y2="404" stroke="${stroke}" stroke-width="0.6" opacity="0.45"/>
      <line x1="${cx + 2.5}" y1="340" x2="${cx + 2.5}" y2="404" stroke="${stroke}" stroke-width="0.6" opacity="0.45"/>
      <rect x="${cx - 11}" y="330" width="22" height="7" fill="${accent}" stroke="${stroke}" stroke-width="1"/>
      <rect x="${cx - 10}" y="408" width="20" height="6" fill="${stoneShade}" stroke="${stroke}" stroke-width="1"/>`;
  }

  return `
  <g class="architecture-jianghan">
    <!-- Yangtze River ripples along base -->
    <g stroke="${isLine ? palette.primary : palette.primary}" fill="none" stroke-width="1.3" opacity="0.5">
      <path d="M 110 492 Q 160 484 210 492 T 310 492 T 410 492 T 510 492 T 610 492 T 690 492"/>
      <path d="M 145 502 Q 195 496 245 502 T 345 502 T 445 502 T 545 502 T 655 502"/>
    </g>

    <!-- Main 4-story neoclassical building body -->
    <rect x="152" y="314" width="496" height="162" fill="${stoneMain}" stroke="${stroke}" stroke-width="${sw}"/>
    <rect x="152" y="414" width="496" height="62" fill="${stoneShade}" stroke="${stroke}" stroke-width="1.3"/>
    ${stoneCourses}

    <!-- Roof balustrade parapet & cornice -->
    <rect x="144" y="302" width="512" height="12" fill="${accent}" opacity="${isLine ? 0.35 : 0.85}" stroke="${stroke}" stroke-width="1.3"/>
    <rect x="152" y="292" width="496" height="10" fill="${stoneMain}" stroke="${stroke}" stroke-width="1.1"/>

    <!-- Side wing windows -->
    ${sideWindows}

    <!-- Clock Tower Rising Center -->
    <!-- Spire & Weathervane -->
    <line x1="400" y1="68" x2="400" y2="112" stroke="${stroke}" stroke-width="2.2"/>
    <path d="M 388 80 H 416 M 408 76 L 416 80 L 408 84" fill="none" stroke="${stroke}" stroke-width="1.6"/>
    <circle cx="400" cy="96" r="4.5" fill="${accent}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Octagonal Dome Cupola -->
    <path d="M 366 156 Q 368 114 400 108 Q 432 114 434 156 Z" fill="${domeFill}" stroke="${stroke}" stroke-width="${sw}"/>
    <path d="M 400 108 Q 384 128 382 156 M 400 108 Q 416 128 418 156" fill="none" stroke="${stoneMain}" stroke-width="1" opacity="0.6"/>

    <!-- Belfry Lantern Arcade -->
    <rect x="358" y="156" width="84" height="36" fill="${stoneMain}" stroke="${stroke}" stroke-width="${sw}"/>
    <path d="M 369 190 V 168 A 7 7 0 0 1 383 168 V 190 Z" fill="${darkFill}"/>
    <path d="M 392 190 V 166 A 8 8 0 0 1 408 166 V 190 Z" fill="${darkFill}"/>
    <path d="M 417 190 V 168 A 7 7 0 0 1 431 168 V 190 Z" fill="${darkFill}"/>
    <rect x="350" y="190" width="100" height="8" fill="${accent}" opacity="${isLine ? 0.4 : 0.9}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Square Clock Face Section -->
    <rect x="354" y="198" width="92" height="68" fill="${stoneMain}" stroke="${stroke}" stroke-width="${sw}"/>
    <circle cx="400" cy="230" r="30" fill="${accent}" opacity="${isLine ? 0.35 : 0.85}" stroke="${stroke}" stroke-width="1.5"/>
    <circle cx="400" cy="230" r="26" fill="#FAF7F2" stroke="${stroke}" stroke-width="1.3"/>
    ${clockTicks}
    <!-- Clock hands set to 10:10 (dignified symmetry) -->
    <line x1="400" y1="230" x2="387" y2="220" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="400" y1="230" x2="416" y2="217" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="400" cy="230" r="3" fill="${palette.primary}"/>

    <!-- Lower Tower Pedestal -->
    <rect x="344" y="266" width="112" height="36" fill="${stoneShade}" stroke="${stroke}" stroke-width="${sw}"/>
    <rect x="378" y="274" width="44" height="18" fill="${isLine ? palette.bg : palette.primary}" stroke="${stroke}" stroke-width="1.1"/>
    <text x="400" y="287" font-family="'Songti SC','STSong',serif" font-size="11" font-weight="700" fill="${isLine ? stroke : '#FAF7F2'}" text-anchor="middle" letter-spacing="3">江汉关</text>

    <!-- Central Classical Portico & Pediment -->
    <polygon points="302,326 400,290 498,326" fill="${stoneShade}" stroke="${stroke}" stroke-width="${sw}"/>
    <polygon points="322,322 400,298 478,322" fill="${isLine ? palette.bg : domeFill}" opacity="${isLine ? 1 : 0.25}" stroke="${stroke}" stroke-width="1"/>
    <rect x="306" y="326" width="188" height="90" fill="${darkFill}" opacity="${isLine ? 0.14 : 0.26}"/>
    ${columns}

    <!-- Grand Triple Arched Entrance Portal -->
    <rect x="306" y="414" width="188" height="62" fill="${stoneMain}" stroke="${stroke}" stroke-width="1.4"/>
    <path d="M 382 476 V 438 A 18 18 0 0 1 418 438 V 476 Z" fill="${darkFill}" stroke="${stroke}" stroke-width="1.3"/>
    <path d="M 332 476 V 444 A 14 14 0 0 1 360 444 V 476 Z" fill="${darkFill}" stroke="${stroke}" stroke-width="1.2"/>
    <path d="M 440 476 V 444 A 14 14 0 0 1 468 444 V 476 Z" fill="${darkFill}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Granite Grand Steps -->
    <rect x="316" y="476" width="168" height="5" fill="${stoneShade}" stroke="${stroke}" stroke-width="1"/>
    <rect x="304" y="481" width="192" height="5" fill="${stoneMain}" stroke="${stroke}" stroke-width="1"/>
  </g>`;
}

/**
 * Lihuangpi Road Lifen Archway (1900): Historic red-brick & carved stone archway,
 * radial wrought-iron transom, shuttered flanking Hankou facades, receding lane & sycamore trees.
 */
function renderLihuangpiArchitecture(palette, mode, themeSpec) {
  const isLine = mode === 'woodcut_engraving';
  const stroke = palette.ink;
  const brickMain = isLine ? palette.paper : palette.primary;
  const brickDark = isLine ? palette.sky : palette.secondary;
  const stoneTrim = isLine ? palette.bg : palette.light;
  const accent = palette.accent;
  const sw = isLine ? 1.8 : 1.5;

  // Radial wrought-iron transom spokes inside semicircular arch
  let transom = '';
  for (let i = 0; i <= 8; i++) {
    const angle = Math.PI + (i * Math.PI) / 8;
    const x2 = 400 + Math.cos(angle) * 66;
    const y2 = 344 + Math.sin(angle) * 66;
    transom += `<line x1="400" y1="344" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="1.2"/>`;
  }

  // Stone voussoir wedge dividers around the grand arch
  let voussoirs = '';
  for (let i = 1; i < 10; i++) {
    const angle = Math.PI + (i * Math.PI) / 10;
    const x1 = 400 + Math.cos(angle) * 68;
    const y1 = 344 + Math.sin(angle) * 68;
    const x2 = 400 + Math.cos(angle) * 86;
    const y2 = 344 + Math.sin(angle) * 86;
    voussoirs += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="1.1"/>`;
  }

  // Brick course lines on flanking piers
  let pierBricks = '';
  for (let y = 256; y <= 468; y += 14) {
    pierBricks += `<line x1="258" y1="${y}" x2="328" y2="${y}" stroke="${isLine ? palette.primary : '#FAF7F2'}" stroke-width="0.7" opacity="${isLine ? 0.45 : 0.2}"/>`;
    pierBricks += `<line x1="472" y1="${y}" x2="542" y2="${y}" stroke="${isLine ? palette.primary : '#FAF7F2'}" stroke-width="0.7" opacity="${isLine ? 0.45 : 0.2}"/>`;
  }

  const plaqueTitle = (themeSpec?.shortName || '黎黄陂路').slice(0, 5);

  return `
  <g class="architecture-lihuangpi">
    <!-- Flanking historic Hankou street facades (background) -->
    <rect x="128" y="218" width="136" height="260" fill="${isLine ? palette.bg : palette.sky}" stroke="${stroke}" stroke-width="1.4"/>
    <polygon points="122,218 196,174 268,218" fill="${brickDark}" stroke="${stroke}" stroke-width="1.4"/>
    <rect x="536" y="218" width="136" height="260" fill="${isLine ? palette.bg : palette.sky}" stroke="${stroke}" stroke-width="1.4"/>
    <polygon points="532,218 604,174 678,218" fill="${brickDark}" stroke="${stroke}" stroke-width="1.4"/>

    <!-- Shuttered windows on flanking historic houses -->
    ${[166, 224, 576, 634].map((wx) => `
      <rect x="${wx - 16}" y="252" width="32" height="58" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.2"/>
      <rect x="${wx - 11}" y="257" width="22" height="48" fill="${isLine ? palette.primary : palette.foliage}" opacity="0.72" stroke="${stroke}" stroke-width="1"/>
      <line x1="${wx}" y1="257" x2="${wx}" y2="305" stroke="${stoneTrim}" stroke-width="1"/>
      <rect x="${wx - 16}" y="346" width="32" height="62" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.2"/>
      <rect x="${wx - 11}" y="351" width="22" height="52" fill="${isLine ? palette.primary : palette.foliage}" opacity="0.72" stroke="${stroke}" stroke-width="1"/>
    `).join('')}

    <!-- Grand Lifen Archway Gate Body -->
    <rect x="256" y="196" width="288" height="282" fill="${brickMain}" stroke="${stroke}" stroke-width="${sw}"/>
    <!-- Stepped classical gable pediment -->
    <polygon points="244,196 400,136 556,196" fill="${stoneTrim}" stroke="${stroke}" stroke-width="${sw}"/>
    <polygon points="276,190 400,148 524,190" fill="${brickMain}" stroke="${stroke}" stroke-width="1.2"/>
    <circle cx="400" cy="172" r="10" fill="${accent}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Carved Stone Plaque Lintel -->
    <rect x="292" y="206" width="216" height="36" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.5"/>
    <rect x="298" y="211" width="204" height="26" fill="none" stroke="${accent}" stroke-width="1.2"/>
    <text x="400" y="230" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="18" font-weight="700" fill="${stroke}" text-anchor="middle" letter-spacing="6">${escapeXml(plaqueTitle)}</text>

    <!-- Brick piers & stone cornice caps -->
    <rect x="248" y="246" width="84" height="10" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="468" y="246" width="84" height="10" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.2"/>
    ${pierBricks}

    <!-- Grand Semicircular Stone Voussoir Arch -->
    <path d="M 314 478 V 344 A 86 86 0 0 1 486 344 V 478 H 468 V 344 A 68 68 0 0 0 332 344 V 478 Z" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.4"/>
    ${voussoirs}
    <!-- Central Stone Keystone -->
    <polygon points="391,254 409,254 406,278 394,278" fill="${accent}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Warm interior Lifen lane seen through archway -->
    <path d="M 332 478 V 344 A 68 68 0 0 1 468 344 V 478 Z" fill="${isLine ? palette.bg : '#F6E7C8'}" stroke="${stroke}" stroke-width="1.3"/>
    <!-- Perspective inner lane walls & tiled eaves -->
    <polygon points="332,348 378,376 378,454 332,478" fill="${isLine ? palette.paper : palette.primary}" opacity="0.38" stroke="${stroke}" stroke-width="1"/>
    <polygon points="468,348 422,376 422,454 468,478" fill="${isLine ? palette.paper : palette.secondary}" opacity="0.44" stroke="${stroke}" stroke-width="1"/>
    <line x1="378" y1="454" x2="422" y2="454" stroke="${stroke}" stroke-width="1"/>
    <line x1="354" y1="466" x2="446" y2="466" stroke="${stroke}" stroke-width="0.9" opacity="0.5"/>
    <!-- Vintage lane lantern hanging from arch -->
    <line x1="400" y1="344" x2="400" y2="368" stroke="${stroke}" stroke-width="1.2"/>
    <ellipse cx="400" cy="376" rx="7" ry="10" fill="${accent}" stroke="${stroke}" stroke-width="1.1"/>

    <!-- Wrought-iron radial fanlight transom -->
    <line x1="332" y1="344" x2="468" y2="344" stroke="${stroke}" stroke-width="2"/>
    <path d="M 358 344 A 42 42 0 0 1 442 344" fill="none" stroke="${stroke}" stroke-width="1.4"/>
    <path d="M 380 344 A 20 20 0 0 1 420 344" fill="none" stroke="${stroke}" stroke-width="1.2"/>
    ${transom}

    <!-- Traditional wooden doors slightly ajar -->
    <rect x="332" y="346" width="22" height="132" fill="${brickDark}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="446" y="346" width="22" height="132" fill="${brickDark}" stroke="${stroke}" stroke-width="1.2"/>

    <!-- Stone curb street baseline -->
    <rect x="110" y="476" width="580" height="10" fill="${stoneTrim}" stroke="${stroke}" stroke-width="1.4"/>

    <!-- Hankou Sycamore (法桐) branches framing upper corners -->
    ${renderSycamoreBranch(112, 162, false, isLine ? palette.ink : palette.foliage, 0.72)}
    ${renderSycamoreBranch(688, 162, true, isLine ? palette.ink : palette.foliage, 0.72)}
  </g>`;
}

function renderXiananArchitecture(palette, mode, themeSpec) {
  const isLine = mode === 'woodcut_engraving';
  const stroke = palette.ink;
  const wall = isLine ? palette.paper : palette.primary;
  const wallDark = isLine ? palette.sky : palette.secondary;
  const trim = isLine ? palette.bg : palette.light;
  const accent = palette.accent;
  const sw = isLine ? 1.8 : 1.5;
  const plaque = (themeSpec?.shortName || '咸安坊').slice(0, 4);

  let brickLines = '';
  for (let y = 212; y <= 466; y += 14) {
    brickLines += `<line x1="168" y1="${y}" x2="632" y2="${y}" stroke="${isLine ? palette.primary : '#FAF7F2'}" stroke-width="0.65" opacity="${isLine ? 0.35 : 0.14}"/>`;
  }
  return `
  <g class="architecture-xianan">
    <rect x="148" y="206" width="504" height="272" fill="${wall}" stroke="${stroke}" stroke-width="${sw}"/>
    ${brickLines}
    <!-- Stepped Shikumen gable & dormer roof -->
    <polygon points="140,206 400,144 660,206" fill="${wallDark}" stroke="${stroke}" stroke-width="${sw}"/>
    <rect x="218" y="170" width="38" height="36" fill="${trim}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="226" y="178" width="22" height="22" rx="11" fill="${palette.ink}" opacity="0.8"/>
    <rect x="544" y="170" width="38" height="36" fill="${trim}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="552" y="178" width="22" height="22" rx="11" fill="${palette.ink}" opacity="0.8"/>
    <!-- Upper veranda windows -->
    ${[208, 286, 514, 592].map((wx) => `
      <rect x="${wx - 22}" y="232" width="44" height="72" fill="${trim}" stroke="${stroke}" stroke-width="1.3"/>
      <rect x="${wx - 16}" y="238" width="32" height="60" fill="${isLine ? palette.bg : palette.foliage}" opacity="0.78" stroke="${stroke}" stroke-width="1"/>
      <line x1="${wx}" y1="238" x2="${wx}" y2="298" stroke="${trim}" stroke-width="1.2"/>
      <line x1="${wx - 16}" y1="268" x2="${wx + 16}" y2="268" stroke="${trim}" stroke-width="1.2"/>
    `).join('')}
    <!-- Central Shikumen Stone Gate Frame & Carved Pediment -->
    <path d="M 332 238 Q 400 198 468 238 L 468 266 L 332 266 Z" fill="${trim}" stroke="${stroke}" stroke-width="1.5"/>
    <circle cx="400" cy="232" r="11" fill="${accent}" stroke="${stroke}" stroke-width="1.1"/>
    <rect x="336" y="266" width="128" height="26" fill="${trim}" stroke="${stroke}" stroke-width="1.4"/>
    <text x="400" y="284" font-family="'Songti SC','STSong',serif" font-size="15" font-weight="700" fill="${stroke}" text-anchor="middle" letter-spacing="5">${escapeXml(plaque)}</text>
    <rect x="330" y="292" width="140" height="186" fill="${trim}" stroke="${stroke}" stroke-width="1.6"/>
    <!-- Twin black-lacquered wooden doors with brass knockers -->
    <rect x="348" y="308" width="51" height="170" fill="${wallDark}" stroke="${stroke}" stroke-width="1.2"/>
    <rect x="401" y="308" width="51" height="170" fill="${wallDark}" stroke="${stroke}" stroke-width="1.2"/>
    <circle cx="390" cy="396" r="4.5" fill="${accent}" stroke="${stroke}" stroke-width="1"/>
    <circle cx="410" cy="396" r="4.5" fill="${accent}" stroke="${stroke}" stroke-width="1"/>
    <!-- Lower street windows -->
    ${[214, 586].map((wx) => `
      <rect x="${wx - 34}" y="338" width="68" height="92" fill="${trim}" stroke="${stroke}" stroke-width="1.2"/>
      <rect x="${wx - 28}" y="344" width="56" height="80" fill="${isLine ? palette.paper : palette.accent}" opacity="0.55" stroke="${stroke}" stroke-width="1"/>
      <line x1="${wx}" y1="344" x2="${wx}" y2="424" stroke="${stroke}" stroke-width="1"/>
      <line x1="${wx - 28}" y1="384" x2="${wx + 28}" y2="384" stroke="${stroke}" stroke-width="1"/>
    `).join('')}
    <rect x="112" y="476" width="576" height="10" fill="${trim}" stroke="${stroke}" stroke-width="1.4"/>
  </g>`;
}

function renderGudeArchitecture(palette, mode) {
  const isLine = mode === 'woodcut_engraving';
  const stroke = palette.ink;
  const body = isLine ? palette.bg : palette.light;
  const shade = isLine ? palette.paper : palette.sky;
  const roof = isLine ? palette.primary : palette.primary;
  const accent = palette.accent;
  const sw = isLine ? 1.8 : 1.5;
  // Nine stylized stupa/pagoda finials on top of Yuantong Hall
  const towers = [
    { x: 194, h: 42, r: 10 },
    { x: 246, h: 48, r: 10 },
    { x: 304, h: 64, r: 12 },
    { x: 352, h: 74, r: 13 },
    { x: 400, h: 98, r: 17 },
    { x: 448, h: 74, r: 13 },
    { x: 496, h: 64, r: 12 },
    { x: 554, h: 48, r: 10 },
    { x: 606, h: 42, r: 10 }
  ];
  return `
  <g class="architecture-gude">
    <!-- Nine-pagoda silhouette skyline -->
    ${towers.map((t) => {
      const baseY = 244;
      const topY = baseY - t.h;
      return `
        <rect x="${t.x - t.r}" y="${topY + t.r}" width="${t.r * 2}" height="${t.h - t.r}" fill="${body}" stroke="${stroke}" stroke-width="1.3"/>
        <polygon points="${t.x},${topY - 12} ${t.x - t.r - 3},${topY + t.r} ${t.x + t.r + 3},${topY + t.r}" fill="${roof}" stroke="${stroke}" stroke-width="1.3"/>
        <line x1="${t.x}" y1="${topY - 22}" x2="${t.x}" y2="${topY - 12}" stroke="${stroke}" stroke-width="1.5"/>
        <circle cx="${t.x}" cy="${topY - 22}" r="2.6" fill="${accent}" stroke="${stroke}" stroke-width="0.9"/>
      `;
    }).join('')}
    <!-- Main Hall body & side wings -->
    <rect x="166" y="256" width="468" height="220" fill="${body}" stroke="${stroke}" stroke-width="${sw}"/>
    <rect x="156" y="242" width="488" height="16" fill="${shade}" stroke="${stroke}" stroke-width="1.4"/>
    <rect x="278" y="226" width="244" height="18" fill="${roof}" stroke="${stroke}" stroke-width="1.4"/>
    <!-- Central Rose Window -->
    <circle cx="400" cy="296" r="24" fill="${shade}" stroke="${stroke}" stroke-width="1.5"/>
    <circle cx="400" cy="296" r="16" fill="${accent}" opacity="0.45" stroke="${stroke}" stroke-width="1"/>
    ${[0, 45, 90, 135].map((deg) => {
      const rad = (deg * Math.PI) / 180;
      const dx = (Math.cos(rad) * 20).toFixed(1);
      const dy = (Math.sin(rad) * 20).toFixed(1);
      return `<line x1="${400 - Number(dx)}" y1="${296 - Number(dy)}" x2="${400 + Number(dx)}" y2="${296 + Number(dy)}" stroke="${stroke}" stroke-width="1"/>`;
    }).join('')}
    <!-- Pointed Gothic-Indo colonnade arches -->
    ${[204, 268, 332, 400, 468, 532, 596].map((ax, idx) => {
      const w = idx === 3 ? 44 : 36;
      const top = idx === 3 ? 344 : 354;
      return `
        <path d="M ${ax - w / 2} 476 V ${top + 28} Q ${ax - w / 2} ${top} ${ax} ${top - 12} Q ${ax + w / 2} ${top} ${ax + w / 2} ${top + 28} V 476 Z" fill="${idx === 3 ? roof : shade}" opacity="${idx === 3 ? 0.85 : 0.9}" stroke="${stroke}" stroke-width="1.4"/>
      `;
    }).join('')}
    <rect x="132" y="476" width="536" height="10" fill="${shade}" stroke="${stroke}" stroke-width="1.4"/>
  </g>`;
}

function renderFacade(p, mode, memorial) {
  const wall = mode === 'woodcut_engraving' ? p.paper : memorial ? '#EBC690' : p.primary;
  const columns = memorial ? [244, 348, 452, 556] : [170, 260, 352, 448, 540, 630];
  const floors = memorial ? [164, 269, 393] : [194, 267, 340, 413];
  const windows = columns.map(x => {
    const shift = memorial ? 0 : (Math.abs(x-400)-48)/6;
    return `<g transform="translate(${x},${shift})">
      <rect x="-44" y="${floors[0]-15}" width="7" height="${477-shift-floors[0]}" fill="${p.light}"/>
      ${floors.map((y,i) => {
        const h = memorial ? 64 : 39;
        return `<rect x="-31" y="${y}" width="62" height="${h}" fill="${p.secondary}" stroke="${p.ink}" stroke-width="2"/>
          <path d="M -32 ${y+12} H 32 M -15 ${y} V ${y+h} M 0 ${y} V ${y+h} M 15 ${y} V ${y+h}" stroke="${p.paper}" stroke-width="1.8"/>
          <rect x="-35" y="${y+h}" width="70" height="5" fill="${p.light}" stroke="${p.ink}"/>`;
      }).join('')}</g>`;
  }).join('');
  return `<g class="architecture-${memorial ? 'baqi' : 'pinghe'}" stroke="${p.ink}" stroke-width="1.6">
    <path d="${memorial ? 'M 184 138 H 616 V 479 H 184 Z' : 'M 118 214 L 340 160 Q 400 146 460 160 L 682 214 V 479 H 118 Z'}" fill="${wall}"/>
    <path d="${memorial ? 'M 178 138 H 622' : 'M 114 214 L 340 160 Q 400 146 460 160 L 686 214'}" stroke="${p.accent}" stroke-width="9" fill="none"/>
    ${windows}
    ${memorial ? `<rect x="300" y="378" width="200" height="100" fill="${p.light}"/>
      <rect x="354" y="394" width="92" height="84" fill="${p.ink}"/>
      <path d="M 400 395 V 478" stroke="${p.accent}" stroke-width="3"/>
      <rect x="286" y="368" width="228" height="13" fill="${p.paper}"/>
      <rect x="302" y="341" width="196" height="27" fill="${p.primary}"/>` :
      `<rect x="365" y="416" width="70" height="63" fill="${p.ink}"/>`}
    <path d="M 100 480 H 700" stroke-width="4"/></g>`;
}

function renderRiver(p, abstract) {
  return `<g class="architecture-${abstract ? 'abstract' : 'jiangtan'}">
    ${abstract ? [255,355,455,555].map(x=>`<g transform="translate(${x},224) scale(2)">${renderFretCorner(0,0,1,1,p.primary)}${renderFretCorner(34,34,-1,-1,p.primary)}</g>`).join('') :
      `<circle cx="488" cy="210" r="56" fill="${p.accent}"/>
      <path d="M 116 331 Q 300 295 450 318 T 684 314 V 342 H 116 Z" fill="${p.foliage}"/>
      <path d="M 407 360 H 537 L 510 378 H 424 Z M 444 357 V 343 H 485 V 357 Z" fill="${p.secondary}"/>`}
    ${Array.from({length:8},(_,i)=>`<path d="M ${125+(i%2)*27} ${380+i*13} Q 175 ${365+i*13} 225 ${380+i*13} T 325 ${380+i*13} T 425 ${380+i*13} T 525 ${380+i*13} T 625 ${380+i*13}" fill="none" stroke="${p.primary}" stroke-width="${i%3+2}"/>`).join('')}
    ${abstract ? '' : [160,186,204,232,259,288,330].map((x,i)=>`<path d="M ${x} 472 Q ${x-15} 300 ${x+42} ${210+i%3*35}" fill="none" stroke="${p.foliage}" stroke-width="4"/>
      <path d="M ${x+27} ${243+i%3*35} Q ${x+17} ${195+i%3*35} ${x+96} ${152+i%3*35} Q ${x+73} ${207+i%3*35} ${x+27} ${243+i%3*35}" fill="${p.accent}" stroke="${p.ink}"/>`).join('')}
    </g>`;
}

function renderArchitectureByMotif(motif, palette, mode, themeSpec) {
  if (motif === 'jianghan') return renderJianghanArchitecture(palette, mode);
  if (motif === 'lihuangpi') return renderLihuangpiArchitecture(palette, mode, themeSpec);
  if (motif === 'xianan') return renderXiananArchitecture(palette, mode, themeSpec);
  if (motif === 'gude') return renderGudeArchitecture(palette, mode);
  if (motif === 'pinghe' || motif === 'baqi') return renderFacade(palette, mode, motif === 'baqi');
  if (motif === 'jiangtan' || motif === 'abstract') return renderRiver(palette, motif === 'abstract');
  return renderBagongArchitecture(palette, mode);
}

function resolveCustomAiDesign(themeSpec, palette) {
  const existing = themeSpec?.aiDesign;
  if (existing && typeof existing.motifSvg === 'string' && existing.motifSvg.trim()) {
    const clean = sanitizeSvgFragment(existing.motifSvg);
    if (clean.svg) {
      return {
        ...existing,
        motifSvg: clean.svg,
        composition: existing.composition || 'radial_medallion',
        symmetryOrder: Number(existing.symmetryOrder) || 8,
        waveAmp: Number(existing.waveAmp) || 10,
        motifName: existing.motifName || 'AI 原创核心纹样',
      };
    }
  }
  return buildProceduralCustomDesign({
    theme: themeSpec?.name || '江岸原创意象',
    customStory: themeSpec?.postcardStory || '',
    basePalette: palette,
  });
}

function renderCompositionBackdrop(composition, palette, symmetryOrder = 8, waveAmp = 10) {
  if (composition === 'diamond_lattice') {
    const lines = [];
    for (let i = -2; i <= 2; i++) {
      const off = i * 90;
      lines.push(`<line x1="${400 + off}" y1="68" x2="${400 + off - 180}" y2="480" stroke="${palette.accent}" stroke-width="0.9" opacity="0.28"/>`);
      lines.push(`<line x1="${400 + off}" y1="68" x2="${400 + off + 180}" y2="480" stroke="${palette.primary}" stroke-width="0.9" opacity="0.24"/>`);
    }
    return `
      <g class="composition-diamond-lattice">
        ${lines.join('')}
        <polygon points="400,76 592,268 400,460 208,268" fill="${palette.paper}" opacity="0.72" stroke="${palette.primary}" stroke-width="2"/>
        <polygon points="400,96 572,268 400,440 228,268" fill="none" stroke="${palette.accent}" stroke-width="1.3" stroke-dasharray="6 4"/>
      </g>`;
  }

  if (composition === 'arch_scroll') {
    return `
      <g class="composition-arch-scroll">
        <path d="M 196 472 V 230 A 204 166 0 0 1 604 230 V 472 Z" fill="${palette.paper}" opacity="0.78" stroke="${palette.primary}" stroke-width="2.2"/>
        <path d="M 214 466 V 234 A 186 150 0 0 1 586 234 V 466" fill="none" stroke="${palette.accent}" stroke-width="1.4" stroke-dasharray="6 3"/>
        <path d="M 118 266 Q 154 212 192 266 Q 154 320 118 266 Z" fill="${palette.accent}" opacity="0.25" stroke="${palette.primary}" stroke-width="1.3"/>
        <path d="M 682 266 Q 646 212 608 266 Q 646 320 682 266 Z" fill="${palette.accent}" opacity="0.25" stroke="${palette.primary}" stroke-width="1.3"/>
        <line x1="112" y1="472" x2="688" y2="472" stroke="${palette.ink}" stroke-width="1.6"/>
      </g>`;
  }

  if (composition === 'wave_tile') {
    const waves = [];
    for (let row = 0; row < 6; row++) {
      const y = 342 + row * 24;
      const amp = waveAmp + (row % 2) * 3;
      waves.push(`<path d="M 66 ${y} Q 132 ${y - amp} 198 ${y} T 330 ${y} T 462 ${y} T 594 ${y} T 734 ${y}" fill="none" stroke="${row % 2 === 0 ? palette.primary : palette.accent}" stroke-width="${row % 2 === 0 ? 1.8 : 1.2}" opacity="${(0.55 - row * 0.06).toFixed(2)}"/>`);
    }
    return `
      <g class="composition-wave-tile">
        <circle cx="400" cy="240" r="168" fill="${palette.paper}" opacity="0.75" stroke="${palette.accent}" stroke-width="1.5"/>
        <circle cx="400" cy="240" r="144" fill="${palette.sky}" opacity="0.55" stroke="${palette.primary}" stroke-width="1.2" stroke-dasharray="5 4"/>
        ${waves.join('')}
      </g>`;
  }

  // radial_medallion（默认放射团花徽章构图）
  const rays = [];
  const n = Math.max(4, Math.min(16, symmetryOrder));
  for (let i = 0; i < n; i++) {
    const rad = ((i * 360) / n * Math.PI) / 180;
    const x1 = (400 + Math.cos(rad) * 144).toFixed(1);
    const y1 = (264 + Math.sin(rad) * 144).toFixed(1);
    const x2 = (400 + Math.cos(rad) * 184).toFixed(1);
    const y2 = (264 + Math.sin(rad) * 184).toFixed(1);
    const dx = (400 + Math.cos(rad + Math.PI / n) * 168).toFixed(1);
    const dy = (264 + Math.sin(rad + Math.PI / n) * 168).toFixed(1);
    rays.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${palette.accent}" stroke-width="1.5" opacity="0.65"/>`);
    rays.push(`<circle cx="${dx}" cy="${dy}" r="4" fill="${palette.primary}" opacity="0.55"/>`);
  }
  return `
    <g class="composition-radial-medallion">
      <circle cx="400" cy="264" r="192" fill="none" stroke="${palette.primary}" stroke-width="1.4" stroke-dasharray="6 4" opacity="0.55"/>
      <circle cx="400" cy="264" r="160" fill="${palette.paper}" opacity="0.82" stroke="${palette.accent}" stroke-width="2"/>
      ${rays.join('')}
    </g>`;
}

/**
 * AI 动态文创 3 套构图渲染器：
 * 1) woodcut_engraving -> 主视觉纹样（构图边框 + 居中大型原创核心母题 + 左右镜像呼应纹）
 * 2) flat_geometric    -> 连续平铺底纹（基于 AI 核心母题的真实四方连续织物锦纹 + 中心主图 + 五色色卡）
 * 3) emblem_pattern    -> 极简徽章（N 折对称团花徽章 + 居中母题 + 传统篆印）
 */
function renderDynamicAiPatternInner(styleId, themeSpec, palette, aiDesign, uidPrefix) {
  const motif = themeSpec.motif || 'abstract';
  const comp = aiDesign.composition || 'radial_medallion';
  const sym = aiDesign.symmetryOrder || 8;
  const waveAmp = aiDesign.waveAmp || 10;
  const motifSvg = aiDesign.motifSvg;
  const titleText = escapeXml(themeSpec.name.length > 14 ? themeSpec.shortName : themeSpec.name);
  const enText = escapeXml(themeSpec.englishTitle || 'JIANG AN · WUHAN');
  const locText = escapeXml(`${themeSpec.builtYear} · ${themeSpec.location}`);
  const motifLabel = escapeXml(aiDesign.motifName || 'AI 原创核心纹样');
  const swatches = Array.isArray(palette.colors5) && palette.colors5.length >= 5
    ? palette.colors5
    : [palette.primary, palette.secondary, palette.accent, palette.paper, palette.ink];

  // 1) 主视觉纹样（woodcut_engraving 槽位）
  if (styleId === 'woodcut_engraving') {
    return `
    <g class="style-woodcut" data-ai-composition="${escapeXml(comp)}" data-ai-motif="1">
      <rect x="0" y="0" width="800" height="600" fill="${palette.bg}"/>
      <rect x="28" y="28" width="744" height="544" fill="none" stroke="${palette.primary}" stroke-width="2.2"/>
      <rect x="38" y="38" width="724" height="524" fill="none" stroke="${palette.ink}" stroke-width="1" stroke-dasharray="6 3"/>
      ${renderFretCorner(46, 46, 1, 1, palette.primary)}
      ${renderFretCorner(754, 46, -1, 1, palette.primary)}
      ${renderFretCorner(46, 554, 1, -1, palette.primary)}
      ${renderFretCorner(754, 554, -1, -1, palette.primary)}

      ${renderCompositionBackdrop(comp, palette, sym, waveAmp)}

      <!-- 左右镜像呼应小母题 -->
      <g transform="translate(182, 224) scale(-0.42, 0.42)" opacity="0.58">
        ${motifSvg}
      </g>
      <g transform="translate(618, 224) scale(0.42, 0.42)" opacity="0.58">
        ${motifSvg}
      </g>

      <!-- 核心 AI 原创矢量母题（主视觉焦点） -->
      <g class="architecture-${escapeXml(motif)}" data-ai-motif="1" data-motif-name="${motifLabel}" transform="translate(240, 104) scale(1.6)">
        ${motifSvg}
      </g>

      <line x1="112" y1="498" x2="688" y2="498" stroke="${palette.ink}" stroke-width="1.3"/>
      <line x1="112" y1="502" x2="688" y2="502" stroke="${palette.primary}" stroke-width="0.8"/>
      <text x="400" y="528" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="22" font-weight="700" fill="${palette.ink}" text-anchor="middle" letter-spacing="6">${titleText}</text>
      <text x="400" y="548" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="10.5" fill="${palette.muted}" text-anchor="middle" letter-spacing="1.8">${motifLabel}  |  ${locText}</text>

      ${renderTraditionalSeal(678, 70, themeSpec.sealText, palette.primary, 46)}
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
  }

  // 2) 连续平铺底纹（flat_geometric 槽位：真实母题四方连续平铺 + 居中主题卡 + 五色色卡）
  if (styleId === 'flat_geometric') {
    const tiles = [];
    const cols = 5;
    const rows = 3;
    const stepX = 148;
    const stepY = 132;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 44 + c * stepX + (r % 2 === 1 ? 56 : 0);
        const y = 84 + r * stepY;
        if (x > 680) continue;
        const rot = comp === 'diamond_lattice' ? ((r + c) % 2 === 0 ? 15 : -15) : 0;
        const tfStr = rot
          ? `translate(${x}, ${y}) rotate(${rot} 46 46) scale(0.46)`
          : `translate(${x}, ${y}) scale(0.46)`;
        tiles.push(`<g transform="${tfStr}" opacity="0.34">${motifSvg}</g>`);
      }
    }

    return `
    <g class="style-flat-geometric" data-ai-composition="${escapeXml(comp)}" data-ai-motif="1">
      <rect x="0" y="0" width="800" height="600" fill="${palette.bg}"/>
      <rect x="34" y="34" width="732" height="532" fill="${palette.sky}" stroke="${palette.ink}" stroke-width="2"/>

      <!-- 真实四方连续平铺母题底纹（同时兼容 SVG 与纯二进制 PDF 渲染） -->
      <g class="ai-repeat-tiles">
        ${tiles.join('')}
      </g>

      <!-- 顶部编排版式横带 -->
      <rect x="34" y="34" width="732" height="44" fill="${palette.primary}"/>
      <text x="58" y="61" font-family="'Georgia',serif" font-size="13" font-weight="700" fill="${palette.bg}" letter-spacing="3">${enText}</text>
      <text x="742" y="61" font-family="'Songti SC','STSong',serif" font-size="13" fill="${palette.light}" text-anchor="end" letter-spacing="2">连续平铺底纹 · ${motifLabel}</text>

      <!-- 中心母题展示圆盾 -->
      <circle cx="400" cy="278" r="144" fill="${palette.bg}" opacity="0.95" stroke="${palette.primary}" stroke-width="2.6"/>
      <circle cx="400" cy="278" r="134" fill="none" stroke="${palette.accent}" stroke-width="1.3" stroke-dasharray="5 4"/>
      <g class="architecture-${escapeXml(motif)}" data-ai-motif="1" data-motif-name="${motifLabel}" transform="translate(290, 168) scale(1.1)">
        ${motifSvg}
      </g>

      <!-- 底部标题与 5 色专属色卡条 -->
      <rect x="34" y="482" width="732" height="84" fill="${palette.bg}"/>
      <rect x="34" y="482" width="732" height="6" fill="${palette.accent}"/>
      <text x="64" y="524" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="25" font-weight="700" fill="${palette.ink}" letter-spacing="4">${titleText}</text>
      <text x="64" y="546" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="11.5" fill="${palette.muted}" letter-spacing="1">${locText}</text>

      <g transform="translate(520, 514)">
        ${swatches.slice(0, 5).map((hex, i) => `<rect x="${i * 28}" y="0" width="22" height="11" fill="${hex}" stroke="${palette.ink}" stroke-width="0.6"/>`).join('')}
      </g>

      ${renderTraditionalSeal(692, 498, themeSpec.sealText, palette.primary, 48)}
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
  }

  // 3) 极简徽章（emblem_pattern 槽位：对称几何纹环 + 中心精炼徽章 + 传统印章）
  const patId = `${uidPrefix}-lattice`;
  const clipId = `${uidPrefix}-medallion-clip`;
  const ringOrnaments = [];
  const n = Math.max(6, Math.min(12, sym));
  for (let i = 0; i < n; i++) {
    const rad = ((i * 360) / n * Math.PI) / 180;
    const cx = (400 + Math.cos(rad) * 194).toFixed(1);
    const cy = (284 + Math.sin(rad) * 194).toFixed(1);
    ringOrnaments.push(`<circle cx="${cx}" cy="${cy}" r="${i % 2 === 0 ? 5.5 : 3.5}" fill="${i % 2 === 0 ? palette.accent : palette.primary}"/>`);
  }
  return `
    <g class="style-emblem-pattern" data-ai-composition="${escapeXml(comp)}" data-ai-motif="1">
      <defs>
        <pattern id="${patId}" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="${palette.bg}"/>
          <path d="M 20 0 L 40 20 L 20 40 L 0 20 Z" fill="none" stroke="${palette.accent}" stroke-width="0.9" opacity="0.34"/>
          <rect x="14" y="14" width="12" height="12" fill="none" stroke="${palette.primary}" stroke-width="0.7" opacity="0.28"/>
          <circle cx="20" cy="20" r="2" fill="${palette.primary}" opacity="0.25"/>
        </pattern>
        <clipPath id="${clipId}">
          <circle cx="400" cy="284" r="176"/>
        </clipPath>
      </defs>

      <rect x="0" y="0" width="800" height="600" fill="url(#${patId})"/>
      <rect x="24" y="24" width="752" height="552" fill="none" stroke="${palette.primary}" stroke-width="3.5"/>
      <rect x="34" y="34" width="732" height="532" fill="none" stroke="${palette.accent}" stroke-width="1.4"/>
      ${renderFretCorner(44, 44, 1.15, 1.15, palette.primary)}
      ${renderFretCorner(756, 44, -1.15, 1.15, palette.primary)}
      ${renderFretCorner(44, 556, 1.15, -1.15, palette.primary)}
      ${renderFretCorner(756, 556, -1.15, -1.15, palette.primary)}

      ${[[108, 108], [692, 108], [108, 492], [692, 492]].map(([cx, cy]) => `
        <g transform="translate(${cx}, ${cy})">
          <polygon points="0,-24 24,0 0,24 -24,0" fill="${palette.paper}" stroke="${palette.primary}" stroke-width="1.6"/>
          <polygon points="0,-14 14,0 0,14 -14,0" fill="${palette.accent}" opacity="0.7"/>
          <circle cx="0" cy="0" r="4.5" fill="${palette.primary}"/>
        </g>`).join('')}

      <g stroke="${palette.primary}" stroke-width="1.4" fill="none" opacity="0.72">
        <line x1="78" y1="284" x2="176" y2="284"/>
        <circle cx="126" cy="284" r="14" fill="${palette.bg}"/>
        <circle cx="126" cy="284" r="7" fill="${palette.accent}"/>
        <line x1="624" y1="284" x2="722" y2="284"/>
        <circle cx="674" cy="284" r="14" fill="${palette.bg}"/>
        <circle cx="674" cy="284" r="7" fill="${palette.accent}"/>
      </g>

      <circle cx="400" cy="284" r="214" fill="${palette.bg}" stroke="${palette.primary}" stroke-width="3.5"/>
      <circle cx="400" cy="284" r="204" fill="none" stroke="${palette.accent}" stroke-width="1.5" stroke-dasharray="8 4"/>
      ${ringOrnaments.join('')}
      <circle cx="400" cy="284" r="176" fill="${palette.paper}" stroke="${palette.ink}" stroke-width="1.5"/>

      <g clip-path="url(#${clipId})">
        <circle cx="400" cy="272" r="130" fill="${palette.bg}" opacity="0.72"/>
        <g class="architecture-${escapeXml(motif)}" data-ai-motif="1" data-motif-name="${motifLabel}" transform="translate(274, 152) scale(1.26)">
          ${motifSvg}
        </g>
        <rect x="190" y="424" width="420" height="56" fill="${palette.primary}"/>
        <text x="400" y="450" font-family="'Georgia',serif" font-size="11.5" font-weight="700" fill="${palette.bg}" text-anchor="middle" letter-spacing="3">${enText}</text>
      </g>

      <rect x="210" y="514" width="380" height="40" rx="4" fill="${palette.primary}" stroke="${palette.ink}" stroke-width="1.4"/>
      <rect x="215" y="519" width="370" height="30" rx="2" fill="none" stroke="${palette.accent}" stroke-width="1"/>
      <text x="400" y="540" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="19" font-weight="700" fill="${palette.bg}" text-anchor="middle" letter-spacing="5">${titleText}</text>

      ${renderTraditionalSeal(606, 510, themeSpec.sealText, palette.primary, 44)}
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
}

/**
 * Generates inner SVG groups for a 800x600 coordinate space.
 * Reusable inside standalone pattern SVGs AND millimeter print layouts.
 */
export function renderPatternInner(styleId, themeSpec, palette, uidPrefix = 'pat') {
  const motif = themeSpec.motif || 'bagong';
  // 自由主题 / 未匹配内置地标（abstract）一律走动态 AI 纹样构图引擎，绝不吐出固定写死模板！
  if (!themeSpec.matched || motif === 'abstract') {
    const aiDesign = resolveCustomAiDesign(themeSpec, palette);
    return renderDynamicAiPatternInner(styleId, themeSpec, palette, aiDesign, uidPrefix);
  }
  const titleText = escapeXml(themeSpec.name.length > 14 ? themeSpec.shortName : themeSpec.name);
  const enText = escapeXml(themeSpec.englishTitle || 'JIANG AN HERITAGE · WUHAN');
  const locText = escapeXml(`${themeSpec.builtYear} · ${themeSpec.location}`);
  // 当内置地标开启在线 AI 创作时，以对称角徽方式优雅融入 AI 原创装饰母题（同时严格保留历史建筑原貌）
  const liveAiMotif = themeSpec?.aiDesign && !themeSpec.aiDesign.fallback_used && themeSpec.aiDesign.motifSvg
    ? sanitizeSvgFragment(themeSpec.aiDesign.motifSvg).svg
    : '';
  const liveAccentLayer = liveAiMotif
    ? `<g class="ai-heritage-accent" data-ai-motif="1" opacity="0.62">
        <g transform="translate(88, 108) scale(0.36)">${liveAiMotif}</g>
        <g transform="translate(712, 108) scale(-0.36, 0.36)">${liveAiMotif}</g>
      </g>`
    : '';

  if (styleId === 'woodcut_engraving') {
    // Copperplate engraving horizontal sky lines
    let skyHatch = '';
    for (let y = 70; y <= 268; y += 7) {
      const opacity = (0.08 + ((268 - y) / 200) * 0.16).toFixed(2);
      skyHatch += `<line x1="66" y1="${y}" x2="734" y2="${y}" stroke="${palette.ink}" stroke-width="0.7" opacity="${opacity}"/>`;
    }

    return `
    <g class="style-woodcut">
      <rect x="0" y="0" width="800" height="600" fill="${palette.bg}"/>
      <!-- Subtle copperplate frame -->
      <rect x="28" y="28" width="744" height="544" fill="none" stroke="${palette.primary}" stroke-width="2.2"/>
      <rect x="38" y="38" width="724" height="524" fill="none" stroke="${palette.ink}" stroke-width="1" stroke-dasharray="6 3"/>
      ${renderFretCorner(46, 46, 1, 1, palette.primary)}
      ${renderFretCorner(754, 46, -1, 1, palette.primary)}
      ${renderFretCorner(46, 554, 1, -1, palette.primary)}
      ${renderFretCorner(754, 554, -1, -1, palette.primary)}

      <!-- Sky engraving hatching & halo -->
      ${skyHatch}
      <circle cx="400" cy="245" r="142" fill="${palette.paper}" opacity="0.65" stroke="${palette.accent}" stroke-width="1.2" stroke-dasharray="4 4"/>
      ${liveAccentLayer}

      <!-- Architectural engraving -->
      <g transform="translate(16, 2) scale(0.96)">
        ${renderArchitectureByMotif(motif, palette, 'woodcut_engraving', themeSpec)}
      </g>

      <!-- Editorial plaque footer -->
      <line x1="112" y1="500" x2="688" y2="500" stroke="${palette.ink}" stroke-width="1.3"/>
      <line x1="112" y1="504" x2="688" y2="504" stroke="${palette.primary}" stroke-width="0.8"/>
      <text x="400" y="530" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="22" font-weight="700" fill="${palette.ink}" text-anchor="middle" letter-spacing="6">${titleText}</text>
      <text x="400" y="548" font-family="'Georgia','Times New Roman',serif" font-size="10.5" fill="${palette.muted}" text-anchor="middle" letter-spacing="2.8">${enText}  |  ${locText}</text>

      <!-- Red heritage seal -->
      ${renderTraditionalSeal(678, 72, themeSpec.sealText, palette.primary, 46)}

      <!-- Required AIGC Label (tasteful bottom margin) -->
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
  }

  if (styleId === 'flat_geometric') {
    return `
    <g class="style-flat-geometric">
      <rect x="0" y="0" width="800" height="600" fill="${palette.bg}"/>
      <!-- Geometric museum poster background bands -->
      <rect x="34" y="34" width="732" height="532" fill="${palette.sky}" stroke="${palette.ink}" stroke-width="2"/>
      <!-- Warm sun / moon disk behind architectural skyline -->
      <circle cx="400" cy="252" r="168" fill="${palette.paper}"/>
      <circle cx="400" cy="252" r="136" fill="${palette.accent}" opacity="0.22"/>
      <!-- Stylized cloud bands -->
      <path d="M 96 156 H 224 A 12 12 0 0 1 224 180 H 136 A 12 12 0 0 1 136 156 Z" fill="${palette.bg}" opacity="0.72"/>
      <path d="M 564 134 H 694 A 11 11 0 0 1 694 156 H 604 A 11 11 0 0 1 604 134 Z" fill="${palette.bg}" opacity="0.72"/>
      ${liveAccentLayer}

      <!-- Geometric top editorial banner -->
      <rect x="34" y="34" width="732" height="44" fill="${palette.primary}"/>
      <text x="58" y="61" font-family="'Georgia',serif" font-size="13" font-weight="700" fill="${palette.bg}" letter-spacing="3.5">${enText}</text>
      <text x="742" y="61" font-family="'Songti SC','STSong',serif" font-size="13" fill="${palette.light}" text-anchor="end" letter-spacing="2">武汉江岸 · 墨以文创</text>

      <!-- Architectural hero illustration -->
      <g transform="translate(32, 8) scale(0.92)">
        ${renderArchitectureByMotif(motif, palette, 'flat_geometric', themeSpec)}
      </g>

      <!-- Layered ground bar -->
      <rect x="34" y="482" width="732" height="84" fill="${palette.bg}"/>
      <rect x="34" y="482" width="732" height="6" fill="${palette.accent}"/>
      <text x="64" y="524" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="25" font-weight="700" fill="${palette.ink}" letter-spacing="4">${titleText}</text>
      <text x="64" y="546" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="11.5" fill="${palette.muted}" letter-spacing="1">${locText}</text>

      <!-- Color swatch bars (editorial print aesthetic) -->
      <g transform="translate(550, 514)">
        <rect x="0" y="0" width="24" height="10" fill="${palette.primary}"/>
        <rect x="30" y="0" width="24" height="10" fill="${palette.secondary}"/>
        <rect x="60" y="0" width="24" height="10" fill="${palette.accent}"/>
        <rect x="90" y="0" width="24" height="10" fill="${palette.ink}"/>
      </g>

      ${renderTraditionalSeal(692, 498, themeSpec.sealText, palette.primary, 48)}

      <!-- Required AIGC Label -->
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
  }

  // Style 3: emblem_pattern (纹样印章风)
  const patId = `${uidPrefix}-lattice`;
  const clipId = `${uidPrefix}-medallion-clip`;
  return `
    <g class="style-emblem-pattern">
      <defs>
        <pattern id="${patId}" width="40" height="40" patternUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="${palette.bg}"/>
          <path d="M 20 0 L 40 20 L 20 40 L 0 20 Z" fill="none" stroke="${palette.accent}" stroke-width="0.9" opacity="0.34"/>
          <rect x="14" y="14" width="12" height="12" fill="none" stroke="${palette.primary}" stroke-width="0.7" opacity="0.28"/>
          <circle cx="20" cy="20" r="2" fill="${palette.primary}" opacity="0.25"/>
        </pattern>
        <clipPath id="${clipId}">
          <circle cx="400" cy="288" r="204"/>
        </clipPath>
      </defs>

      <!-- Repeating Jiang'an geometric brick-diamond textile background -->
      <rect x="0" y="0" width="800" height="600" fill="url(#${patId})"/>

      <!-- Outer ornamental Chinese fretwork border -->
      <rect x="24" y="24" width="752" height="552" fill="none" stroke="${palette.primary}" stroke-width="3.5"/>
      <rect x="34" y="34" width="732" height="532" fill="none" stroke="${palette.accent}" stroke-width="1.4"/>
      ${renderFretCorner(44, 44, 1.15, 1.15, palette.primary)}
      ${renderFretCorner(756, 44, -1.15, 1.15, palette.primary)}
      ${renderFretCorner(44, 556, 1.15, -1.15, palette.primary)}
      ${renderFretCorner(756, 556, -1.15, -1.15, palette.primary)}

      <!-- Four symmetrical corner heritage badges -->
      ${[
        [108, 108],
        [692, 108],
        [108, 492],
        [692, 492]
      ].map(([cx, cy]) => `
        <g transform="translate(${cx}, ${cy})">
          <polygon points="0,-24 24,0 0,24 -24,0" fill="${palette.paper}" stroke="${palette.primary}" stroke-width="1.6"/>
          <polygon points="0,-14 14,0 0,14 -14,0" fill="${palette.accent}" opacity="0.7"/>
          <circle cx="0" cy="0" r="4.5" fill="${palette.primary}"/>
        </g>`).join('')}

      <!-- Side decorative key-fret ribbons -->
      <g stroke="${palette.primary}" stroke-width="1.4" fill="none" opacity="0.72">
        <line x1="78" y1="288" x2="176" y2="288"/>
        <circle cx="126" cy="288" r="14" fill="${palette.bg}"/>
        <circle cx="126" cy="288" r="7" fill="${palette.accent}"/>
        <line x1="624" y1="288" x2="722" y2="288"/>
        <circle cx="674" cy="288" r="14" fill="${palette.bg}"/>
        <circle cx="674" cy="288" r="7" fill="${palette.accent}"/>
      </g>

      <!-- Central Circular Architectural Medallion -->
      <circle cx="400" cy="288" r="222" fill="${palette.bg}" stroke="${palette.primary}" stroke-width="3.5"/>
      <circle cx="400" cy="288" r="213" fill="none" stroke="${palette.accent}" stroke-width="1.6" stroke-dasharray="8 4"/>
      <circle cx="400" cy="288" r="204" fill="${palette.sky}" stroke="${palette.ink}" stroke-width="1.4"/>

      <!-- Clipped centered architectural landmark inside medallion -->
      <g clip-path="url(#${clipId})">
        <circle cx="400" cy="260" r="120" fill="${palette.paper}"/>
        <g transform="translate(192, 139) scale(0.52)">
          ${renderArchitectureByMotif(motif, palette, 'flat_geometric', themeSpec)}
        </g>
        <rect x="190" y="446" width="420" height="60" fill="${palette.primary}"/>
        <text x="400" y="472" font-family="'Georgia',serif" font-size="11.5" font-weight="700" fill="${palette.bg}" text-anchor="middle" letter-spacing="3">${enText}</text>
      </g>

      <!-- Bottom ribbon plaque -->
      <rect x="210" y="514" width="380" height="40" rx="4" fill="${palette.primary}" stroke="${palette.ink}" stroke-width="1.4"/>
      <rect x="215" y="519" width="370" height="30" rx="2" fill="none" stroke="${palette.accent}" stroke-width="1"/>
      <text x="400" y="540" font-family="'Songti SC','STSong','Noto Serif CJK SC',serif" font-size="19" font-weight="700" fill="${palette.bg}" text-anchor="middle" letter-spacing="5">${titleText}</text>

      <!-- Seal stamp -->
      ${renderTraditionalSeal(606, 510, themeSpec.sealText, palette.primary, 44)}

      <!-- Required AIGC Label -->
      <text x="750" y="592" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="13" fill="${palette.ink}" text-anchor="end" letter-spacing="0.8">${escapeXml(AIGC_LABEL)}</text>
    </g>`;
}

export function generatePatternSvg(styleId, themeSpec, palette, uidPrefix = 'pat', recordId = uidPrefix) {
  const styleMeta = PATTERN_STYLES.find((s) => s.id === styleId) || PATTERN_STYLES[0];
  const inner = renderPatternInner(styleId, themeSpec, palette, uidPrefix);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="1600" height="1200" role="img" aria-label="${escapeXml(themeSpec.name)} - ${escapeXml(styleMeta.name)}">
  <title>${escapeXml(themeSpec.name)} · ${escapeXml(styleMeta.name)}</title>
  <desc>${escapeXml(themeSpec.architecturalNote)} | ${escapeXml(AIGC_LABEL)} | 选手原创程序矢量绘制</desc>
  <metadata>
    <saig-provenance xmlns="urn:saig2026:jiangan:cultural-pattern">
      <theme>${escapeXml(themeSpec.name)}</theme>
      <style>${escapeXml(styleMeta.name)}</style>
      <sourceType>选手原创程序矢量绘制（未使用公有领域历史测绘参考图）</sourceType>
      <historicalReference>${escapeXml(themeSpec.historicalSource)}</historicalReference>
      <aiLabel>${escapeXml(AIGC_LABEL)}</aiLabel>
      <regulation>《人工智能生成合成内容标识办法》</regulation>
      <AIGC>${escapeXml(JSON.stringify({Label:'1',ContentProducer:'墨以文化',ProduceID:recordId,ReservedCode1:'',ContentPropagator:'',PropagateID:'',ReservedCode2:''}))}</AIGC>
      <aiCode>${AIGC_SHORT}</aiCode>
      <heritageRespect>尊重历史建筑原貌与比例</heritageRespect>
    </saig-provenance>
  </metadata>
  ${inner}
</svg>`;
}

export function generateThreePatterns(themeSpec, palette, projectId = 'prj') {
  return PATTERN_STYLES.map((style, idx) => {
    const id = `${projectId}-${style.id}`;
    const svg = generatePatternSvg(style.id, themeSpec, palette, `p${idx + 1}-${style.id}`, id);
    return {
      id,
      styleId: style.id,
      styleName: style.name,
      englishName: style.englishName,
      description: style.description,
      aiLabel: AIGC_LABEL,
      sourceDeclaration: '选手原创程序矢量绘制（未使用公有领域历史测绘参考图）',
      width: 1600,
      height: 1200,
      svg
    };
  });
}
