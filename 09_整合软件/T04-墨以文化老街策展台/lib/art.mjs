import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { decodePngRgb, samplePNG } from './png.mjs';
import { root, xml } from './common.mjs';

// 博物馆级印前渲染引擎：支持真实 GPT-Image-2 艺术原画（SVG/PNG/PDF 三合一无损套版），离线无原画时优雅回退矢量版画。
const n = x => Number(x.toFixed(3));
const rgb = c => c.slice(1).match(/../g).map(x => parseInt(x, 16));
const circle = (x, y, r, count = 64, start = 0, span = 2 * Math.PI) => Array.from({ length: count + 1 }, (_, i) => {
  const a = start + span * i / count;
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
});

// 清晰端正的「AI辅助生成」矢量笔画字形（用于 PNG 光栅与 PDF 矢量输出，无需外部中文字体）
const strokes = [
  [[1, 14, 6, 1, 8, 1, 13, 14], [3, 9, 11, 9]],
  [[3, 1, 11, 1], [7, 1, 7, 14], [3, 14, 11, 14]],
  [[0, 3, 5, 3], [3, 0, 0, 8, 5, 8], [3, 5, 3, 15], [0, 12, 5, 11], [6, 3, 15, 3], [10, 0, 10, 15], [12, 0, 14, 1], [6, 15, 6, 6, 14, 6, 14, 15, 13, 15], [6, 9, 14, 9], [6, 12, 14, 12]],
  [[1, 13, 1, 1, 6, 1, 6, 12], [1, 5, 6, 5], [1, 9, 6, 9], [0, 14, 8, 12], [8, 5, 15, 5, 14, 14, 12, 15], [11, 0, 10, 10, 7, 15]],
  [[4, 1, 1, 7], [3, 4, 14, 4], [8, 0, 8, 14], [3, 9, 13, 9], [0, 14, 15, 14]],
  [[0, 15, 2, 10, 2, 4, 15, 4], [2, 8, 6, 8, 5, 13, 3, 13], [8, 0, 9, 7, 11, 12, 14, 15, 15, 12], [14, 6, 10, 12, 7, 15], [11, 0, 14, 2]]
];

const VARIANT_LABEL = { line: '线稿版画', flat: '扁平几何', seal: '纹样印章' };
const CRAFT_DIR = path.join(root, 'public', 'img', 'craft');
const fileCache = new Map();

function readCached(filePath) {
  try {
    const st = fs.statSync(filePath);
    const hit = fileCache.get(filePath);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.buf;
    const buf = fs.readFileSync(filePath);
    if (fileCache.size > 64) fileCache.clear();
    fileCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, buf });
    return buf;
  } catch {
    return null;
  }
}

function jpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 < buf.length) {
    if (buf[i] !== 0xff) break;
    while (i < buf.length && buf[i] === 0xff) i++;
    if (i >= buf.length) break;
    const marker = buf[i++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    const len = buf.readUInt16BE(i);
    if (len < 2 || i + len > buf.length) break;
    if ([0xc0, 0xc1, 0xc2].includes(marker) && len >= 7) {
      return { height: buf.readUInt16BE(i + 3), width: buf.readUInt16BE(i + 5) };
    }
    i += len;
  }
  return null;
}

export function presetCraftAvailable(buildingId, variant) {
  if (!buildingId || !/^[a-zA-Z0-9_-]+$/.test(buildingId)) return false;
  return fs.existsSync(path.join(CRAFT_DIR, `${buildingId}-${variant}.jpg`))
    || fs.existsSync(path.join(CRAFT_DIR, `${buildingId}-${variant}.png`));
}

export function resolveArtwork(project, variant, db = null) {
  const v = project.variants?.find(x => x.id === variant);
  // 1. 优先读取房间内实时由 gpt-image-2 生成并持久化的原画
  if (v?.artFile && db?.craftArt) {
    const buf = db.craftArt(v.artFile);
    if (buf && buf.length > 512) {
      const isPng = buf[0] === 0x89 && buf[1] === 0x50;
      const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
      if (isPng || isJpg) {
        return {
          svgBuf: buf,
          svgMime: isPng ? 'image/png' : 'image/jpeg',
          pngBuf: isPng ? buf : null,
          jpgBuf: isJpg ? buf : null,
          model: v.artModel || 'gpt-image-2',
          provider: v.artProvider || 'yizhan-codex',
          live: true,
        };
      }
    }
  }
  // 2. 其次读取预生成的博物馆级 gpt-image-2 典藏建筑原画
  const bid = v?.presetBuildingId || project.buildingId;
  if (bid && /^[a-zA-Z0-9_-]+$/.test(bid)) {
    const jpgBuf = readCached(path.join(CRAFT_DIR, `${bid}-${variant}.jpg`));
    const pngBuf = readCached(path.join(CRAFT_DIR, `${bid}-${variant}.png`));
    if (jpgBuf || pngBuf) {
      return {
        svgBuf: jpgBuf || pngBuf,
        svgMime: jpgBuf ? 'image/jpeg' : 'image/png',
        pngBuf: pngBuf || null,
        jpgBuf: jpgBuf || null,
        model: v?.artModel || 'gpt-image-2',
        provider: v?.artProvider || 'curated-gpt-image-2',
        live: false,
      };
    }
  }
  return null;
}

function makeLayout(spec, variant) {
  const { id: productId = 'postcard', widthMm: w, heightMm: h, bleedMm: b } = spec;
  const W = w + 2 * b, H = h + 2 * b;
  const unit = Math.min(w, h);
  const paper = variant === 'seal' ? '#f8f0df' : variant === 'line' ? '#fcf7eb' : '#f7eedc';

  let artBox, footerY, labelBox, showTitle;
  if (productId === 'magnet') {
    // 冰箱贴：满画幅精致装裱，细腻内金边 + 右下角安全区微角签
    const m = b + 2.4;
    artBox = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
    const lh = 4.2, lw = 18.6;
    labelBox = { x: W - b - 3.6 - lw, y: H - b - 3.6 - lh, w: lw, h: lh };
    footerY = H - b - 5;
    showTitle = false;
  } else if (productId === 'tote') {
    // 帆布袋：4:3 友好画幅博物馆居中艺作 + 底部留白题签（避免 4:3 原画两侧过度裁切）
    const mx = b + 28, topY = b + 52, botH = 88;
    artBox = { x: mx, y: topY, w: W - 2 * mx, h: H - topY - b - botH };
    const lh = 13.5, lw = 60;
    labelBox = { x: W - mx - lw, y: H - b - 34 - lh / 2, w: lw, h: lh };
    footerY = H - b - 32;
    showTitle = true;
  } else {
    // 明信片：典藏美术馆卡片版式
    const mx = b + 6.5, topY = b + 5.8, botH = 14.5;
    artBox = { x: mx, y: topY, w: W - 2 * mx, h: H - topY - b - botH };
    const lh = 5.2, lw = 23.6;
    labelBox = { x: W - mx - lw, y: H - b - 7.8 - lh / 2, w: lw, h: lh };
    footerY = H - b - 6.8;
    showTitle = true;
  }
  return { productId, w, h, b, W, H, unit, paper, artBox, footerY, labelBox, showTitle };
}

function buildCropMarks(W, H, b, color, objects) {
  const t = Math.max(0.18, Math.min(W, H) * 0.0022);
  const len = Math.max(1.8, b * 0.72);
  const gap = Math.max(0.6, b * 0.2);
  const box = (x, y, a, d) => objects.push([color, [[n(x), n(y)], [n(x + a), n(y)], [n(x + a), n(y + d)], [n(x), n(y + d)]]]);
  for (const [cx, dx] of [[b, -1], [W - b, 1]]) {
    for (const [cy, dy] of [[b, -1], [H - b, 1]]) {
      box(dx < 0 ? cx - gap - len : cx + gap, cy - t / 2, len, t);
      box(cx - t / 2, dy < 0 ? cy - gap - len : cy + gap, t, len);
    }
  }
}

function pushBadgeObjects(objects, labelBox, ink) {
  const { x, y, w, h } = labelBox;
  const padX = w * 0.14, padY = h * 0.28;
  objects.push([ink, [[n(x), n(y)], [n(x + w), n(y)], [n(x + w), n(y + h)], [n(x), n(y + h)]]]);
  const labelStart = objects.length;
  const glyphCount = strokes.length;
  const totalUnitW = (glyphCount - 1) * 18 + 15;
  const scaleX = (w - 2 * padX) / totalUnitW;
  const scaleY = (h - 2 * padY) / 15;
  const sc = Math.min(scaleX, scaleY);
  const drawnW = totalUnitW * sc;
  const drawnH = 15 * sc;
  const ox = x + (w - drawnW) / 2;
  const oy = y + (h - drawnH) / 2;
  const thick = 1.65;
  const line = (x1, y1, x2, y2) => {
    const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
    const k = thick / 2 / dist, u = k * (y2 - y1), v = k * (x1 - x2);
    objects.push(['#ffffff', [
      [n(ox + (x1 + u) * sc), n(oy + (y1 + v) * sc)],
      [n(ox + (x2 + u) * sc), n(oy + (y2 + v) * sc)],
      [n(ox + (x2 - u) * sc), n(oy + (y2 - v) * sc)],
      [n(ox + (x1 - u) * sc), n(oy + (y1 - v) * sc)]
    ]]);
  };
  strokes.forEach((glyph, i) => glyph.forEach(p => {
    for (let j = 2; j < p.length; j += 2) line(i * 18 + p[j - 2], p[j - 1], i * 18 + p[j], p[j + 1]);
  }));
  return labelStart;
}

export function scene(project, variant, spec, db = null) {
  const layout = makeLayout(spec, variant);
  const { W, H, b, w, h, unit, paper, artBox, labelBox } = layout;
  const [brick, gold, ink] = project.palette;
  const raster = resolveArtwork(project, variant, db);
  const objects = [];

  const poly = (c, p) => objects.push([c, p.map(([x, y]) => [n(x), n(y)])]);
  const box = (c, x, y, a, d) => poly(c, [[x, y], [x + a, y], [x + a, y + d], [x, y + d]]);

  // 纸张全幅出血底
  box(paper, 0, 0, W, H);
  // 专业印刷四角裁切角线
  buildCropMarks(W, H, b, '#9e9585', objects);

  if (raster) {
    // 典藏细边框装裱
    const frameT = Math.max(0.26, unit * 0.0026);
    const frameColor = variant === 'seal' ? brick : ink;
    const padF = Math.max(0.9, unit * 0.011);
    const fx = artBox.x - padF, fy = artBox.y - padF, fw = artBox.w + 2 * padF, fh = artBox.h + 2 * padF;
    box(frameColor, fx, fy, fw, frameT);
    box(frameColor, fx, fy + fh - frameT, fw, frameT);
    box(frameColor, fx, fy, frameT, fh);
    box(frameColor, fx + fw - frameT, fy, frameT, fh);

    // 三色典藏色标圆点（底部左侧）
    if (layout.showTitle) {
      const dotR = layout.productId === 'tote' ? 3.2 : 1.3;
      const dotGap = dotR * 3.1;
      const dotY = labelBox.y + labelBox.h / 2;
      const dotX0 = artBox.x + dotR;
      [brick, gold, ink].forEach((col, i) => poly(col, circle(dotX0 + i * dotGap, dotY, dotR, 20)));
    }
    const overlayStart = objects.length;
    const labelStart = pushBadgeObjects(objects, labelBox, ink);
    return {
      W, H, b, w, h, objects, overlayStart, raster, layout, variant,
      palette: project.palette,
      title: project.theme,
      subtitle: project.subtitle || project.motif?.name || '',
      label: { labelStart, box: labelBox }
    };
  }

  // 离线自定义自由主题无位图原画时的精雅几何兜底（同样采用博物馆卡片版式与精致角标）
  const seed = project.seed, shape = project.motif?.shape || 'brick';
  const stamp = variant === 'seal', etch = variant === 'line';
  const frameT = Math.max(0.28, unit * 0.003);
  const frame = stamp ? brick : ink;
  box(frame, artBox.x - 0.8, artBox.y - 0.8, artBox.w + 1.6, artBox.h + 1.6);
  box(stamp ? brick : paper, artBox.x, artBox.y, artBox.w, artBox.h);

  let scale = Math.min(artBox.w / 480, artBox.h / 360);
  let ox = artBox.x + artBox.w / 2, oy = artBox.y + artBox.h / 2 - 195 * scale;
  const spoly = (c, p) => objects.push([c, p.map(([x, y]) => [n(ox + x * scale), n(oy + y * scale)])]);
  const sbox = (c, x, y, a, d) => spoly(c, [[x, y], [x + a, y], [x + a, y + d], [x, y + d]]);
  const sline = (c, x, y, X, Y, t = 2) => {
    const dist = Math.hypot(X - x, Y - y) || 1;
    const k = t / 2 / dist, u = k * (Y - y), v = k * (x - X);
    spoly(c, [[x + u, y + v], [X + u, Y + v], [X - u, Y - v], [x - u, y - v]]);
  };
  const sring = (c, x, y, r, d, bg) => { spoly(c, circle(x, y, r)); spoly(bg, circle(x, y, r - d)); };
  const ground = stamp ? brick : paper, fg = stamp ? paper : ink, accent = stamp ? paper : brick;

  if (stamp) {
    sbox(paper, -172, 24, 344, 336);
    sbox(brick, -166, 30, 332, 324);
  } else {
    const cx = seed % 2 ? -52 : 52;
    spoly(gold, circle(cx, 172, 112));
    for (let i = 0; i < (etch ? 26 : 9); i++) {
      const y = 70 + i * (etch ? 8 : 22), end = Math.sqrt(Math.max(0, 112 ** 2 - (172 - y) ** 2));
      sbox(paper, cx - end, y, 2 * end, etch ? 2 : 3.5);
    }
  }
  const body = stamp ? paper : etch ? paper : brick, opening = stamp ? brick : ink;
  const panel = (x, y, a, d) => {
    sbox(fg, x, y, a, d); sbox(body, x + 3, y + 3, a - 6, d - 6);
    if (etch) for (let k = 8; k < d - 2; k += 7) sbox(fg, x + 3, y + k, a - 6, 1);
  };
  const arch = (c, x, y, r, hh) => spoly(c, [[x - r, y + hh], ...circle(x, y, r, 20, Math.PI, Math.PI), [x + r, y + hh]]);
  const win = (x, y, r, d) => {
    arch(fg, x, y, r + 3, d + 3); arch(ground, x, y, r + 1, d + 1); arch(opening, x, y, r - 2, d);
    sbox(body, x - 1, y - r + 2, 2, d + r - 2); sbox(body, x - r, y, 2 * r, 2);
  };
  if (shape === 'wave' || shape === 'flower') {
    const petals = 6 + seed % 5;
    for (let j = 0; j < petals; j++) {
      const a = j * 2 * Math.PI / petals;
      const P = (r, t) => [r * Math.cos(a + t), 196 + r * Math.sin(a + t)];
      spoly(j % 2 ? accent : fg, [P(16, 0), P(82, -2.5 / petals), P(138, 0), P(82, 2.5 / petals)]);
      sline(ground, ...P(26, 0), ...P(108, 0), 2.5);
    }
    sring(fg, 0, 196, 30, 6, ground);
  } else {
    panel(-138, 178, 276, 152);
    for (let j = -2; j <= 2; j++) win(j * 48, 224, 13, 62);
    panel(-44, 96, 88, 86);
    sring(fg, 0, 138, 24, 3.5, ground);
    sline(fg, 0, 138, -8, 132, 2.5); sline(fg, 0, 138, 10, 128, 2.5);
  }
  sbox(fg, -148, 330, 296, 4);

  if (layout.showTitle) {
    const dotR = layout.productId === 'tote' ? 3.2 : 1.3;
    const dotGap = dotR * 3.1;
    const dotY = labelBox.y + labelBox.h / 2;
    [brick, gold, ink].forEach((col, i) => poly(col, circle(artBox.x + dotR + i * dotGap, dotY, dotR, 20)));
  }
  const overlayStart = objects.length;
  const labelStart = pushBadgeObjects(objects, labelBox, ink);
  return {
    W, H, b, w, h, objects, overlayStart, raster: null, layout, variant,
    palette: project.palette,
    title: project.theme,
    subtitle: project.subtitle || project.motif?.name || '',
    label: { labelStart, box: labelBox }
  };
}

function formatCaption(theme, styleName) {
  const title = theme.trim().replace(/\s+([，。！？；：、])/gu, '$1');
  return title + (/[，。！？；：、]$/u.test(title) ? '· ' : ' · ') + styleName;
}

function printGuides({ productId, w, h, b, W, artBox }) {
  const { x, y, w: aw, h: ah } = artBox;
  const tote = productId === 'tote';
  const trim = `<rect id="trim" x="${b}" y="${b}" width="${w}" height="${h}" stroke-dasharray="1.8 1.2" opacity="0.45"/>`;
  let extra = '';
  if (productId === 'magnet') {
    // 模切线在内金框与画心之间，保留画面净区。
    extra = `<rect id="die-cut" x="${n(x - 0.45)}" y="${n(y - 0.45)}" width="${n(aw + 0.9)}" height="${n(ah + 0.9)}" rx="2" stroke-dasharray="1 0.7" opacity="0.65"/>`;
  } else if (tote) {
    extra = `<rect id="screen-safe" x="${x - 7}" y="${y - 7}" width="${aw + 14}" height="${ah + 14}" stroke="#867864" stroke-dasharray="3 2" opacity="0.65"/>`
      + `<text x="${W / 2}" y="${b + 16}" text-anchor="middle" fill="#776550" stroke="none" font-family="sans-serif" font-size="6" letter-spacing="1">TOTE BAG ${w}×${h} mm · BLEED ${b} mm</text>`;
  }
  return `<g id="print-guides" fill="none" stroke="#b35c4e" stroke-width="${tote ? 0.38 : 0.16}">${trim}${extra}</g>`;
}

export function svg(drawing) {
  const { W, H, b, objects, overlayStart, raster, layout, variant, title, palette } = drawing;
  const [, gold, ink] = palette;
  const { artBox, labelBox, showTitle, productId } = layout;

  const basePaths = objects.slice(0, overlayStart)
    .map(([c, p]) => `<path fill="${c}" d="M${p.join(' ')}Z"/>`)
    .join('');

  let artLayer = '';
  if (raster?.svgBuf) {
    const b64 = raster.svgBuf.toString('base64');
    const clipId = `art-clip-${productId}-${variant}`;
    artLayer = `<defs><clipPath id="${clipId}"><rect x="${n(artBox.x)}" y="${n(artBox.y)}" width="${n(artBox.w)}" height="${n(artBox.h)}" rx="${productId === 'magnet' ? 1.2 : 0.6}"/></clipPath></defs>`
      + `<image x="${n(artBox.x)}" y="${n(artBox.y)}" width="${n(artBox.w)}" height="${n(artBox.h)}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" href="data:${raster.svgMime};base64,${b64}"/>`;
    if (productId === 'magnet') {
      artLayer += `<rect x="${n(artBox.x + 1.4)}" y="${n(artBox.y + 1.4)}" width="${n(artBox.w - 2.8)}" height="${n(artBox.h - 2.8)}" rx="0.8" fill="none" stroke="${gold}" stroke-opacity="0.72" stroke-width="0.32"/>`;
    }
  }

  let titleLayer = '';
  if (showTitle) {
    const isTote = productId === 'tote';
    const fs = isTote ? 9.8 : 3.7;
    const textX = artBox.x + (isTote ? 34 : 13.5);
    const textY = labelBox.y + labelBox.h * 0.72;
    const styleName = VARIANT_LABEL[variant] || '';
    const maxChars = Math.floor((labelBox.x - textX) / fs) - styleName.length - 4;
    const chars = Array.from(title.trim());
    const caption = formatCaption(chars.length > maxChars ? chars.slice(0, maxChars - 1).join('') + '…' : title, styleName);
    titleLayer = `<text x="${n(textX)}" y="${n(textY)}" font-family="'Songti SC','Noto Serif SC','PingFang SC',serif" font-size="${n(fs)}" font-weight="600" fill="${ink}" opacity="0.88">${xml(caption)}</text>`;
  }

  // 精致克制且 100% 合规可检出的右下角显式标识（无挤压拉伸字体）
  const lb = labelBox;
  const rx = n(lb.h * 0.24);
  const badgeFs = n(lb.h * 0.56);
  const badgeOpacity = productId === 'magnet' ? '0.84' : '0.88';
  const badgeLayer = `<g data-aigc-label="AI辅助生成">`
    + `<rect x="${n(lb.x)}" y="${n(lb.y)}" width="${n(lb.w)}" height="${n(lb.h)}" rx="${rx}" fill="${ink}" fill-opacity="${badgeOpacity}"/>`
    + `<rect x="${n(lb.x + 0.18)}" y="${n(lb.y + 0.18)}" width="${n(lb.w - 0.36)}" height="${n(lb.h - 0.36)}" rx="${n(Math.max(0.3, lb.h * 0.2))}" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="0.2"/>`
    + `<text x="${n(lb.x + lb.w / 2)}" y="${n(lb.y + lb.h * 0.71)}" text-anchor="middle" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="${badgeFs}" font-weight="500" letter-spacing="${n(badgeFs * 0.06)}" fill="#ffffff">AI辅助生成</text>`
    + `</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" data-bleed-mm="${b}" data-trim-mm="${W - 2 * b}x${H - 2 * b}"><title>${xml(title)}</title>${basePaths}${artLayer}${printGuides(layout)}${titleLayer}${badgeLayer}</svg>`;
}

function rasterizePolygons(data, w, h, ratio, list) {
  for (const [color, p] of list) {
    const fill = Buffer.from(rgb(color));
    const ys = p.map(a => a[1] * ratio);
    for (let y = Math.max(0, Math.ceil(Math.min(...ys) - 0.5)); y < Math.min(h, Math.max(...ys) - 0.5); y++) {
      const xs = [];
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        if ((ys[i] > y + 0.5) === (ys[j] > y + 0.5)) continue;
        const x = p[i][0] + (y + 0.5 - ys[i]) * (p[j][0] - p[i][0]) / (ys[j] - ys[i]);
        xs.push(Math.max(0, Math.min(w, Math.ceil(x * ratio - 0.5))));
      }
      xs.sort((a, b) => a - b);
      for (let k = 1; k < xs.length; k += 2) data.fill(fill, 3 * (y * w + xs[k - 1]), 3 * (y * w + xs[k]));
    }
  }
}

function blitCoverRgb(dst, dstW, dstH, src, srcW, srcH, dx0, dy0, dw, dh) {
  const srcAspect = srcW / srcH, dstAspect = dw / dh;
  let cropW = srcW, cropH = srcH, cropX = 0, cropY = 0;
  if (srcAspect > dstAspect) {
    cropW = srcH * dstAspect;
    cropX = (srcW - cropW) / 2;
  } else {
    cropH = srcW / dstAspect;
    cropY = (srcH - cropH) / 2;
  }
  const xStart = Math.max(0, dx0), xEnd = Math.min(dstW, dx0 + dw);
  const yStart = Math.max(0, dy0), yEnd = Math.min(dstH, dy0 + dh);
  for (let y = yStart; y < yEnd; y++) {
    const sy = cropY + ((y - dy0 + 0.5) / dh) * cropH - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sy - y0));
    const fy0 = 1 - fy;
    const row0 = y0 * srcW * 3, row1 = y1 * srcW * 3;
    for (let x = xStart; x < xEnd; x++) {
      const sx = cropX + ((x - dx0 + 0.5) / dw) * cropW - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));
      const fx0 = 1 - fx;
      const w00 = fx0 * fy0, w10 = fx * fy0, w01 = fx0 * fy, w11 = fx * fy;
      const o00 = row0 + x0 * 3, o10 = row0 + x1 * 3, o01 = row1 + x0 * 3, o11 = row1 + x1 * 3;
      const out = (y * dstW + x) * 3;
      dst[out] = Math.round(src[o00] * w00 + src[o10] * w10 + src[o01] * w01 + src[o11] * w11);
      dst[out + 1] = Math.round(src[o00 + 1] * w00 + src[o10 + 1] * w10 + src[o01 + 1] * w01 + src[o11 + 1] * w11);
      dst[out + 2] = Math.round(src[o00 + 2] * w00 + src[o10 + 2] * w10 + src[o01 + 2] * w01 + src[o11 + 2] * w11);
    }
  }
}

export function png(drawing) {
  const { W, H, objects, overlayStart, raster, layout } = drawing;
  const ratio = 1120 / Math.max(W, H);
  const w = Math.round(W * ratio), h = Math.round(H * ratio);
  const data = Buffer.alloc(w * h * 3);
  rasterizePolygons(data, w, h, ratio, objects.slice(0, overlayStart));
  if (raster?.pngBuf) {
    try {
      const decoded = decodePngRgb(raster.pngBuf);
      const { artBox } = layout;
      blitCoverRgb(
        data, w, h, decoded.rgb, decoded.width, decoded.height,
        Math.round(artBox.x * ratio), Math.round(artBox.y * ratio),
        Math.max(1, Math.round(artBox.w * ratio)), Math.max(1, Math.round(artBox.h * ratio))
      );
    } catch {
      // 若外部原画损坏，保持底框与标识正常输出
    }
  }
  rasterizePolygons(data, w, h, ratio, objects.slice(overlayStart));
  return samplePNG(data, w, h);
}

function pdfDrawPolys(list, H, pt) {
  return list.map(([c, p]) => rgb(c).map(v => n(v / 255)).join(' ') + ' rg\n' +
    p.map(([x, y], i) => `${pt(x)} ${pt(H - y)} ${i ? 'l' : 'm'}`).join(' ') + ' h f\n').join('');
}

function ascii85Encode(buf) {
  const out = [];
  for (let i = 0; i < buf.length; i += 4) {
    const rem = Math.min(4, buf.length - i);
    let val = 0;
    for (let j = 0; j < 4; j++) val = val * 256 + (j < rem ? buf[i + j] : 0);
    if (rem === 4 && val === 0) {
      out.push('z');
    } else {
      const d = [0, 0, 0, 0, 0];
      for (let j = 4; j >= 0; j--) { d[j] = (val % 85) + 33; val = Math.floor(val / 85); }
      out.push(String.fromCharCode(...d.slice(0, rem + 1)));
    }
    if (out.length % 16 === 0) out.push('\n');
  }
  out.push('~>');
  return Buffer.from(out.join(''), 'ascii');
}

function buildPdfImageObject(raster) {
  if (!raster) return null;
  if (raster.jpgBuf) {
    const dim = jpegDimensions(raster.jpgBuf);
    if (dim) {
      const encoded = ascii85Encode(raster.jpgBuf);
      return {
        width: dim.width,
        height: dim.height,
        header: `<< /Type /XObject /Subtype /Image /Width ${dim.width} /Height ${dim.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCII85Decode /DCTDecode] /Length ${encoded.length} >>\nstream\n`,
        data: encoded,
        footer: '\nendstream'
      };
    }
  }
  if (raster.pngBuf) {
    try {
      const decoded = decodePngRgb(raster.pngBuf);
      // 缩放到最多 720px 长边以控制印刷 PDF 响应速度与体积
      const maxEdge = 720;
      let tw = decoded.width, th = decoded.height, rgbBuf = decoded.rgb;
      if (Math.max(tw, th) > maxEdge) {
        const s = maxEdge / Math.max(tw, th);
        tw = Math.max(1, Math.round(tw * s));
        th = Math.max(1, Math.round(th * s));
        rgbBuf = Buffer.allocUnsafe(tw * th * 3);
        blitCoverRgb(rgbBuf, tw, th, decoded.rgb, decoded.width, decoded.height, 0, 0, tw, th);
      }
      const zipped = ascii85Encode(deflateSync(rgbBuf));
      return {
        width: tw,
        height: th,
        header: `<< /Type /XObject /Subtype /Image /Width ${tw} /Height ${th} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCII85Decode /FlateDecode] /Length ${zipped.length} >>\nstream\n`,
        data: zipped,
        footer: '\nendstream'
      };
    } catch {
      return null;
    }
  }
  return null;
}

export function pdf(drawing) {
  const { W, H, b, objects, overlayStart, raster, layout } = drawing;
  const pt = x => n(x * 72 / 25.4);
  const mediaBox = `[0 0 ${pt(W)} ${pt(H)}]`;
  const imgObj = buildPdfImageObject(raster);

  let commands = pdfDrawPolys(objects.slice(0, overlayStart), H, pt);
  if (imgObj) {
    const { artBox } = layout;
    const bx = pt(artBox.x), by = pt(H - artBox.y - artBox.h), bw = pt(artBox.w), bh = pt(artBox.h);
    // 与 SVG slice / PNG cover 一致：裁剪至画框并按原图宽高比居中铺满，绝不拉伸变形
    const srcAspect = (imgObj.width || 4) / (imgObj.height || 3);
    const boxAspect = bw / bh;
    const dw = srcAspect > boxAspect ? bh * srcAspect : bw;
    const dh = srcAspect > boxAspect ? bh : bw / srcAspect;
    const dx = bx - (dw - bw) / 2;
    const dy = by - (dh - bh) / 2;
    commands += `q ${bx} ${by} ${bw} ${bh} re W n ${n(dw)} 0 0 ${n(dh)} ${n(dx)} ${n(dy)} cm /Im1 Do Q\n`;
  }
  commands += pdfDrawPolys(objects.slice(overlayStart), H, pt);

  const cmdBuf = Buffer.from(commands, 'ascii');
  const resources = imgObj ? '<< /XObject << /Im1 5 0 R >> >>' : '<< >>';
  const objChunks = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>', 'ascii'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>', 'ascii'),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox ${mediaBox} /BleedBox ${mediaBox} /TrimBox [${pt(b)} ${pt(b)} ${pt(W - b)} ${pt(H - b)}] /Resources ${resources} /Contents 4 0 R >>`, 'ascii'),
    Buffer.concat([Buffer.from(`<< /Length ${cmdBuf.length} >>\nstream\n`, 'ascii'), cmdBuf, Buffer.from('endstream', 'ascii')])
  ];
  if (imgObj) {
    objChunks.push(Buffer.concat([Buffer.from(imgObj.header, 'ascii'), imgObj.data, Buffer.from(imgObj.footer, 'ascii')]));
  }

  const out = [Buffer.from('%PDF-1.5\n', 'ascii')];
  let bytePos = out[0].length;
  const offsets = ['0000000000 65535 f '];
  objChunks.forEach((body, idx) => {
    offsets.push(String(bytePos).padStart(10, '0') + ' 00000 n ');
    const head = Buffer.from(`${idx + 1} 0 obj\n`, 'ascii');
    const tail = Buffer.from('\nendobj\n', 'ascii');
    out.push(head, body, tail);
    bytePos += head.length + body.length + tail.length;
  });
  const xrefPos = bytePos;
  const xref = `xref\n0 ${objChunks.length + 1}\n${offsets.join('\n')}\ntrailer\n<< /Size ${objChunks.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  out.push(Buffer.from(xref, 'ascii'));
  return Buffer.concat(out);
}
