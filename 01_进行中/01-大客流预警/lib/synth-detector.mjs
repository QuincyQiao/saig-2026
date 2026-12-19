// 「合成样本校准检测器」——纯 JS 像素级人体计数（离线、零依赖）。
// 适用范围：本项目 lib/synth.mjs 程序化合成的样本图（Apple Vision 为真实照片训练的神经网络，
// 对平涂卡通人形不响应）。真实照片一律走 Apple Vision 引擎；本检测器不用于真实照片结论。
// 原理：在合成色域中分割“头颈部”连通域 → 按面积拆分粘连 → 由头部尺寸推算人体框。
// 不涉及任何面部特征分析（合成人形本身无五官），输出仅为匿名编号人体框。

export const SYNTH_ENGINE = 'synthetic-calibrated';

function isHeadPixel(r, g, b) {
  const rg = r - g, gb = g - b;
  return r >= 150 && rg >= 28 && rg <= 72 && gb >= 20 && gb <= 50;
}

/**
 * @param {{width:number,height:number,data:Uint8Array}} img RGBA
 * @returns {{count:number, boxes:{id:string,x:number,y:number,w:number,h:number,confidence:number}[]}}
 */
export function detectSynthetic(img) {
  const { width: W, height: H, data } = img;
  const mask = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) if (isHeadPixel(data[p], data[p + 1], data[p + 2])) mask[i] = 1;
  const label = new Int32Array(W * H);
  const comps = [];
  const stack = new Int32Array(W * H);
  let next = 1;
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || label[i]) continue;
    let sp = 0, area = 0, minx = W, maxx = 0, miny = H, maxy = 0;
    stack[sp++] = i; label[i] = next;
    while (sp) {
      const j = stack[--sp];
      const x = j % W, y = (j / W) | 0;
      area++;
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      const nb = [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1];
      for (const k of nb) if (k >= 0 && mask[k] && !label[k]) { label[k] = next; stack[sp++] = k; }
    }
    comps.push({ area, minx, maxx, miny, maxy });
    next++;
  }
  const heads = [];
  for (const c of comps) {
    const w = c.maxx - c.minx + 1, h = c.maxy - c.miny + 1;
    if (c.area < 12 || w < 4 || h < 3) continue; // 噪点
    const headR = w / 2;
    // 单个头颈部连通域的期望面积（经验系数，见 tests/accuracy.test.mjs 自测）
    const expected = headR * headR * 1.9;
    const k = Math.max(1, Math.round(c.area / expected));
    if (k === 1) heads.push({ cx: (c.minx + c.maxx) / 2, top: c.miny, headR });
    else {
      // 罕见粘连：沿较长边等分
      for (let t = 0; t < k; t++) {
        const cx = c.minx + (w * (t + 0.5)) / k;
        heads.push({ cx, top: c.miny, headR: headR / k });
      }
    }
  }
  heads.sort((a, b) => a.top - b.top || a.cx - b.cx);
  const boxes = heads.map((hd, i) => {
    const top = hd.top - hd.headR * 1.1;
    const x0 = Math.max(0, hd.cx - hd.headR * 1.9), y0 = Math.max(0, top);
    const x1 = Math.min(W, hd.cx + hd.headR * 1.9), y1 = Math.min(H, top + hd.headR * 6.8);
    return {
      id: `P${String(i + 1).padStart(3, '0')}`,
      x: +(x0 / W).toFixed(4), y: +(y0 / H).toFixed(4),
      w: +((x1 - x0) / W).toFixed(4), h: +((y1 - y0) / H).toFixed(4),
      confidence: 0.9,
    };
  });
  return { count: boxes.length, boxes };
}
