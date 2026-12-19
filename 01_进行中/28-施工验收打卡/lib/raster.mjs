// 点位效果图规格 → 像素栅格（参考图 / 模拟现场照片共用同一渲染器，保证比对口径一致）
export const W = 320;
export const H = 240;

export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 每个字符 → 3×5 点阵块（伪字形），不同文字产生不同块图案，用于「文字错版」检测 */
export function glyphBits(cp) {
  const h = Math.imul(cp ^ 0x9e37, 2654435761) >>> 0;
  let bits = (h >>> 9) & 0x7fff;
  bits |= 1 << (cp % 15);
  if (bits === 0x7fff) bits ^= 0x0155;
  return bits;
}

export function textLayout(el, text) {
  const padX = Math.max(4, el.w * 0.06);
  const padY = el.h * 0.2;
  const chars = [...String(text || '')];
  const n = Math.max(1, chars.length);
  return { x: padX, y: padY, w: el.w - padX * 2, h: el.h - padY * 2, chars, cell: (el.w - padX * 2) / n };
}

function inText(layout, u, v) {
  if (u < layout.x || v < layout.y || u >= layout.x + layout.w || v >= layout.y + layout.h) return false;
  const ci = Math.floor((u - layout.x) / layout.cell);
  const ch = layout.chars[ci];
  if (!ch) return false;
  const cu = (u - layout.x - ci * layout.cell) / layout.cell; // 0..1
  const cv = (v - layout.y) / layout.h;
  if (cu < 0.12 || cu > 0.88) return false;
  const gx = Math.min(2, Math.floor(((cu - 0.12) / 0.76) * 3));
  const gy = Math.min(4, Math.floor(cv * 5));
  return ((glyphBits(ch.codePointAt(0)) >> (gy * 3 + gx)) & 1) === 1;
}

/** 返回元素在当前扰动下的实际几何 */
export function placed(el, opts = {}) {
  const mv = (opts.move && opts.move[el.key]) || [0, 0];
  const j = opts.jitter || [0, 0];
  return {
    ...el,
    x: el.x + mv[0] + j[0],
    y: el.y + mv[1] + j[1],
    rot: (el.rot || 0) + ((opts.rotate && opts.rotate[el.key]) || 0),
    color: (opts.recolor && opts.recolor[el.key]) || el.color,
    text: opts.text && opts.text[el.key] !== undefined ? opts.text[el.key] : el.text,
  };
}

/**
 * spec: {bg:[{x,y,w,h,color}], elements:[{key,label,x,y,w,h,color,rot?,text?,textColor?}]}
 * opts: {drop:[keys], recolor:{key:hex}, rotate:{key:deg}, move:{key:[dx,dy]}, text:{key:str},
 *        jitter:[dx,dy], gain:[r,g,b], noise:number, seed:number}
 */
export function render(spec, opts = {}) {
  const data = new Uint8Array(W * H * 3);
  const id = new Int16Array(W * H).fill(-1);
  const text = new Uint8Array(W * H);
  const drop = new Set(opts.drop || []);
  const j = opts.jitter || [0, 0];
  const fill = (x0, y0, w, h, rgb) => {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y0 + h)); y++) {
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x0 + w)); x++) {
        const i = y * W + x;
        data[i * 3] = rgb[0]; data[i * 3 + 1] = rgb[1]; data[i * 3 + 2] = rgb[2];
      }
    }
  };
  for (const b of spec.bg) fill(b.x + j[0] - (b.x === 0 ? 20 : 0), b.y + j[1] - (b.y === 0 ? 20 : 0), b.w + 40, b.h + 40, hexToRgb(b.color));
  spec.elements.forEach((raw, idx) => {
    if (drop.has(raw.key)) return;
    const el = placed(raw, opts);
    const rgb = hexToRgb(el.color);
    const trgb = hexToRgb(el.textColor || '#FFFFFF');
    const layout = el.text ? textLayout(el, el.text) : null;
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const th = (el.rot * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
    const rx = Math.abs(el.w / 2 * cos) + Math.abs(el.h / 2 * sin);
    const ry = Math.abs(el.w / 2 * sin) + Math.abs(el.h / 2 * cos);
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(H, Math.ceil(cy + ry)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(W, Math.ceil(cx + rx)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const u = dx * cos + dy * sin + el.w / 2;
        const v = -dx * sin + dy * cos + el.h / 2;
        if (u < 0 || v < 0 || u >= el.w || v >= el.h) continue;
        const i = y * W + x;
        const isT = layout && inText(layout, u, v);
        const c = isT ? trgb : rgb;
        data[i * 3] = c[0]; data[i * 3 + 1] = c[1]; data[i * 3 + 2] = c[2];
        id[i] = idx;
        text[i] = isT ? 1 : 0;
      }
    }
  });
  const gain = opts.gain || [1, 1, 1];
  const noise = opts.noise || 0;
  if (noise || gain.some((g) => g !== 1)) {
    const rnd = mulberry32(opts.seed || 1);
    for (let i = 0; i < W * H; i++) {
      for (let c = 0; c < 3; c++) {
        const v = data[i * 3 + c] * gain[c] + (rnd() - 0.5) * 2 * noise;
        data[i * 3 + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
      }
    }
  }
  return { width: W, height: H, data, id, text };
}

/** 任意尺寸 RGB → W×H（区域平均重采样） */
export function resample(img) {
  if (img.width === W && img.height === H) return img;
  const out = new Uint8Array(W * H * 3);
  const sx = img.width / W, sy = img.height / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < Math.min(y1, img.height); yy++) {
        for (let xx = x0; xx < Math.min(x1, img.width); xx++) {
          const s = (yy * img.width + xx) * 3;
          r += img.data[s]; g += img.data[s + 1]; b += img.data[s + 2]; n++;
        }
      }
      const d = (y * W + x) * 3;
      out[d] = r / n; out[d + 1] = g / n; out[d + 2] = b / n;
    }
  }
  return { width: W, height: H, data: out };
}
