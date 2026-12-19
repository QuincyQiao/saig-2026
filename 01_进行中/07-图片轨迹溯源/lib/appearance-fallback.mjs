import fs from 'node:fs';
import zlib from 'node:zlib';

// Pure-Node Offline Appearance Fallback Matcher (Zero external npm dependencies)
// Used automatically if the macOS Swift Vision binary cannot execute in a restricted sandbox.
// Strictly follows the same red lines: NO biometric/facial analysis, mandatory 22% top-head masking.

export const HEAD_MASK_RATIO = 0.22;

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePngSync(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) {
    throw new Error(`Unsupported image format for pure-node decoder: ${filePath}`);
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatChunks = [];

  while (pos < buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + length;
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG bitDepth=${bitDepth} colorType=${colorType}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  const prevRow = new Uint8Array(stride);
  const curRow = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let i = 0; i < stride; i++) {
      const x = raw[rowStart + 1 + i];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paethPredictor(a, b, c)) & 0xff;
      curRow[i] = val;
    }
    for (let x = 0; x < width; x++) {
      const src = x * bpp;
      const dst = (y * width + x) * 4;
      out[dst] = curRow[src];
      out[dst + 1] = curRow[src + 1];
      out[dst + 2] = curRow[src + 2];
      out[dst + 3] = bpp === 4 ? curRow[src + 3] : 255;
    }
    prevRow.set(curRow);
  }
  return { width, height, rgba: out };
}

function rgbToHsv(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const maxV = Math.max(rf, gf, bf);
  const minV = Math.min(rf, gf, bf);
  const d = maxV - minV;
  let h = 0;
  if (d > 1e-6) {
    if (maxV === rf) h = 60 * (((gf - bf) / d) % 6);
    else if (maxV === gf) h = 60 * ((bf - rf) / d + 2);
    else h = 60 * ((rf - gf) / d + 4);
    if (h < 0) h += 360;
  }
  const s = maxV > 1e-6 ? d / maxV : 0;
  return [h, s, maxV];
}

function sampleRegionRGBA(img, rect, tw, th) {
  const out = new Uint8Array(tw * th * 4);
  const sx0 = Math.max(0, Math.min(img.width - 1, rect.x * img.width));
  const sy0 = Math.max(0, Math.min(img.height - 1, rect.y * img.height));
  const sw = Math.max(1, Math.min(img.width - sx0, rect.w * img.width));
  const sh = Math.max(1, Math.min(img.height - sy0, rect.h * img.height));

  for (let y = 0; y < th; y++) {
    const sy = Math.min(img.height - 1, Math.floor(sy0 + ((y + 0.5) / th) * sh));
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(img.width - 1, Math.floor(sx0 + ((x + 0.5) / tw) * sw));
      const si = (sy * img.width + sx) * 4;
      const di = (y * tw + x) * 4;
      out[di] = img.rgba[si];
      out[di + 1] = img.rgba[si + 1];
      out[di + 2] = img.rgba[si + 2];
      out[di + 3] = 255;
    }
  }
  return out;
}

function computeZoneHist(rgba, w, h, yStart, yEnd) {
  const hist = new Array(28).fill(0);
  const x0 = Math.floor(w * 0.12);
  const x1 = w - x0;
  const cx = w * 0.5;
  const cy = (yStart + yEnd) * 0.5;
  const rx = Math.max(1, (x1 - x0) * 0.5);
  const ry = Math.max(1, (yEnd - yStart) * 0.5);
  let total = 0;

  for (let y = yStart; y < yEnd; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * w + x) * 4;
      const [hv, s, v] = rgbToHsv(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const cw = Math.max(0.25, Math.exp(-0.65 * (dx * dx + dy * dy)));
      if (s >= 0.22 && v >= 0.14) {
        const fb = (hv / 15) % 24;
        const b0 = Math.floor(fb) % 24;
        const b1 = (b0 + 1) % 24;
        const frac = fb - Math.floor(fb);
        const weight = cw * (0.7 + 0.6 * s);
        hist[b0] += weight * (1 - frac);
        hist[b1] += weight * frac;
        total += weight;
      } else {
        const ab = v < 0.22 ? 24 : v < 0.5 ? 25 : v < 0.78 ? 26 : 27;
        const weight = cw * 0.55;
        hist[ab] += weight;
        total += weight;
      }
    }
  }
  if (total > 1e-6) {
    for (let i = 0; i < 28; i++) hist[i] /= total;
    const sm = hist.slice();
    for (let i = 0; i < 24; i++) {
      sm[i] = 0.12 * hist[(i + 23) % 24] + 0.76 * hist[i] + 0.12 * hist[(i + 1) % 24];
    }
    return sm;
  }
  return hist;
}

function computeGrid(rgba, w, h) {
  const grid = [];
  const cols = 2;
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor((r * h) / rows);
    const y1 = Math.floor(((r + 1) * h) / rows);
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c * w) / cols);
      const x1 = Math.floor(((c + 1) * w) / cols);
      let cCos = 0, cSin = 0, cS = 0, cV = 0, cE = 0, cnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          const [hv, s, v] = rgbToHsv(rgba[i], rgba[i + 1], rgba[i + 2]);
          const rad = (hv * Math.PI) / 180;
          cCos += Math.cos(rad) * s;
          cSin += Math.sin(rad) * s;
          cS += s;
          cV += v;
          if (x + 1 < w && y + 1 < h) {
            const ri = (y * w + x + 1) * 4;
            const di = ((y + 1) * w + x) * 4;
            const l0 = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
            const lr = 0.299 * rgba[ri] + 0.587 * rgba[ri + 1] + 0.114 * rgba[ri + 2];
            const ld = 0.299 * rgba[di] + 0.587 * rgba[di + 1] + 0.114 * rgba[di + 2];
            cE += (Math.abs(l0 - lr) + Math.abs(l0 - ld)) / 255;
          }
          cnt++;
        }
      }
      grid.push(cnt > 0 ? [cCos / cnt, cSin / cnt, cS / cnt, cV / cnt, cE / cnt] : [0, 0, 0, 0, 0]);
    }
  }
  return grid;
}

export function extractProposalFallback(img, id, source, bbox, maskHead) {
  const eff = maskHead
    ? { x: bbox.x, y: Math.min(0.98, bbox.y + bbox.h * HEAD_MASK_RATIO), w: bbox.w, h: Math.max(0.02, bbox.h * (1 - HEAD_MASK_RATIO)) }
    : { ...bbox };
  const tw = 48;
  const th = 72;
  const rgba = sampleRegionRGBA(img, eff, tw, th);
  // 灰色背景占比高时，单独比较高饱和区域的色相分布，避免路面主导相似度。
  const chroma = new Array(24).fill(0);
  let mass = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const [h, s, v] = rgbToHsv(rgba[i], rgba[i + 1], rgba[i + 2]);
    if (s < 0.45 || v < 0.2) continue;
    const bin = h / 15, left = Math.floor(bin);
    chroma[left] += 1 - (bin - left);
    chroma[(left + 1) % 24] += bin - left;
    mass++;
  }
  const saturated = mass >= 15 ? chroma.map(v => v / mass) : null;
  const upperHist = computeZoneHist(rgba, tw, th, 0, Math.floor(th * 0.54));
  const lowerHist = computeZoneHist(rgba, tw, th, Math.floor(th * 0.46), th);
  const gridColors = computeGrid(rgba, tw, th);
  const aspectRatio = (bbox.h * img.height) / Math.max(1, bbox.w * img.width);
  return {
    id,
    source,
    bbox,
    effectiveBbox: eff,
    headMasked: maskHead,
    headMaskRatio: maskHead ? HEAD_MASK_RATIO : 0,
    aspectRatio,
    upperHist,
    lowerHist,
    gridColors,
    saturated,
    featurePrint: []
  };
}

export function detectProposalsFallback(img) {
  const gw = 96;
  const gh = 54;
  const rgba = sampleRegionRGBA(img, { x: 0, y: 0, w: 1, h: 1 }, gw, gh);
  const fg = new Uint8Array(gw * gh);
  const yMin = Math.floor(gh * 0.28);
  const yMax = Math.floor(gh * 0.93);

  for (let y = yMin; y < yMax; y++) {
    const rs = [], gs = [], bs = [];
    for (let x = 0; x < gw; x++) {
      const i = (y * gw + x) * 4;
      rs.push(rgba[i]); gs.push(rgba[i + 1]); bs.push(rgba[i + 2]);
    }
    rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
    const mr = rs[gw >> 1], mg = gs[gw >> 1], mb = bs[gw >> 1];
    for (let x = 0; x < gw; x++) {
      const i = (y * gw + x) * 4;
      const diff = Math.abs(rgba[i] - mr) + Math.abs(rgba[i + 1] - mg) + Math.abs(rgba[i + 2] - mb);
      const [, s, v] = rgbToHsv(rgba[i], rgba[i + 1], rgba[i + 2]);
      if (diff > 90 || (s > 0.38 && diff > 50) || (v > 0.86 && diff > 70 && y > Math.floor(gh * 0.42))) {
        fg[y * gw + x] = 1;
      }
    }
  }

  // Dilate 1px
  const dil = fg.slice();
  for (let y = yMin + 1; y < yMax - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      if (fg[y * gw + x]) {
        dil[(y - 1) * gw + x] = 1;
        dil[(y + 1) * gw + x] = 1;
        dil[y * gw + x - 1] = 1;
        dil[y * gw + x + 1] = 1;
      }
    }
  }

  const visited = new Uint8Array(gw * gh);
  const boxes = [];
  for (let y = yMin; y < yMax; y++) {
    for (let x = 0; x < gw; x++) {
      const st = y * gw + x;
      if (!dil[st] || visited[st]) continue;
      const q = [st];
      visited[st] = 1;
      let minX = x, maxX = x, minY = y, maxY = y, head = 0;
      while (head < q.length) {
        const cur = q[head++];
        const cy = Math.floor(cur / gw);
        const cx = cur % gw;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx >= 0 && nx < gw && ny >= yMin && ny < yMax) {
            const ni = ny * gw + nx;
            if (dil[ni] && !visited[ni]) {
              visited[ni] = 1;
              q.push(ni);
            }
          }
        }
      }
      const bw = (maxX - minX + 1) / gw;
      const bh = (maxY - minY + 1) / gh;
      if (q.length >= 16 && bw >= 0.04 && bh >= 0.08 && bw <= 0.45 && bh <= 0.72) {
        boxes.push({
          x: Math.max(0, minX / gw - 0.008),
          y: Math.max(0, minY / gh - 0.008),
          w: Math.min(1, bw + 0.016),
          h: Math.min(1, bh + 0.016)
        });
      }
    }
  }
  return boxes.length ? boxes : [{ x: 0.15, y: 0.25, w: 0.7, h: 0.65 }];
}

function bhatt(a, b) {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += Math.sqrt(Math.max(0, a[i] * b[i]));
  return Math.min(1, Math.max(0, s));
}

function gridSim(a, b) {
  const n = Math.min(a.length, b.length);
  if (!n) return 0.5;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const ca = a[i], cb = b[i];
    const dist = Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2], ca[3] - cb[3], (ca[4] - cb[4]) * 1.5);
    total += dist;
  }
  return Math.exp(-1.65 * (total / n));
}

function aspectSim(a, b) {
  const ratio = Math.max(a, b) / Math.max(0.05, Math.min(a, b));
  return Math.exp(-0.95 * (ratio - 1));
}

export function matchFallback({ queryImagePath, crop, category = 'auto', galleryItems, minScore = 0 }) {
  const t0 = performance.now();
  const qImg = decodePngSync(queryImagePath);
  const qRect = crop || { x: 0, y: 0, w: 1, h: 1 };
  const qAR = (qRect.h * qImg.height) / Math.max(1, qRect.w * qImg.width);
  const qMaskHead = category === 'person' || (category === 'auto' && qAR >= 1.5);
  const qFeat = extractProposalFallback(qImg, 'query', 'query-crop', qRect, qMaskHead);

  const hits = [];
  for (const item of galleryItems) {
    let props = item.proposals;
    if (!props || !props.length) {
      const gImg = decodePngSync(item.imagePath);
      const boxes = detectProposalsFallback(gImg);
      props = [];
      boxes.forEach((b, idx) => {
        const ar = (b.h * gImg.height) / Math.max(1, b.w * gImg.width);
        if (ar >= 1.05) {
          props.push(extractProposalFallback(gImg, `fb-${idx}-hm`, 'node-chroma', b, true));
          props.push(extractProposalFallback(gImg, `fb-${idx}-obj`, 'node-chroma', b, false));
        } else {
          props.push(extractProposalFallback(gImg, `fb-${idx}-obj`, 'node-chroma', b, false));
        }
      });
    }

    let best = null;
    for (const p of props) {
      if (qMaskHead && !p.headMasked) continue;
      if (category === 'object' && p.headMasked) continue;
      const upper = bhatt(qFeat.upperHist, p.upperHist);
      const lower = bhatt(qFeat.lowerHist, p.lowerHist);
      const spatial = gridSim(qFeat.gridColors, p.gridColors);
      const aspect = aspectSim(qFeat.aspectRatio, p.aspectRatio);
      let raw = 0.44 * upper + 0.28 * lower + 0.18 * spatial + 0.10 * aspect;
      if (qFeat.saturated) {
        const hue = p.saturated ? bhatt(qFeat.saturated, p.saturated) : 0;
        raw = raw * 0.65 + 0.35 * hue * Math.min(1, aspect * 2);
      }
      const score = Math.min(99.5, Math.max(1.0, Math.round(raw * 1000) / 10));
      if (!best || score > best.score) {
        const bd = {
          deepAppearance: Math.round(((upper + spatial) / 2) * 1000) / 10,
          upperColor: Math.round(upper * 1000) / 10,
          lowerAccessory: Math.round(lower * 1000) / 10,
          spatialStructure: Math.round(spatial * 1000) / 10,
          aspectCompat: Math.round(aspect * 1000) / 10
        };
        const dims = qMaskHead
          ? [`上衣色匹配${Math.round(bd.upperColor)}%`, `下装/背包结构${Math.round(bd.lowerAccessory)}%`, `区块外观结构${Math.round(bd.spatialStructure)}%`, '头部22%区域已强制遮蔽']
          : [`主体外观色匹配${Math.round(bd.upperColor)}%`, `局部结构纹理${Math.round(bd.lowerAccessory)}%`, `物品外形比例${Math.round(bd.aspectCompat)}%`];
        best = {
          imageId: item.imageId,
          score,
          matchedProposalId: p.id,
          proposalSource: p.source,
          bbox: p.bbox,
          effectiveBbox: p.effectiveBbox,
          headMasked: p.headMasked,
          headMaskRatio: p.headMaskRatio,
          breakdown: bd,
          dimensions: dims
        };
      }
    }
    if (best && best.score >= minScore) hits.push(best);
  }
  hits.sort((a, b) => b.score - a.score);
  return {
    ok: true,
    engine: 'node-hsv-spatial-fallback',
    headMaskRatio: HEAD_MASK_RATIO,
    queryFeature: qFeat,
    hits,
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10
  };
}
