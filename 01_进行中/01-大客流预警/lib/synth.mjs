// 合成人群样本生成器：全部由代码绘制，不含任何真实监控画面或真实人物肖像。
// 每张图在画面内显式加“AI生成 · 合成示意图”标识，并在 PNG iTXt 元数据中写入隐式标识。
import { LABEL_BITMAPS } from './label-bitmaps.mjs';
import { encodePNG } from './png.mjs';

export const AIGC_META = {
  AIGC: 'true',
  AIGCLabel: 'AI生成合成内容（依据《人工智能生成合成内容标识办法》显式+隐式标识）',
  Generator: 'pingan-crowd-synth/1.0 (程序化合成，非真实监控，无真实人物)',
  Scope: '平安街区 · 公开模拟版 · 仅使用合成样例',
};

/** 可复现伪随机数 */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// 肤色调色板（检测器使用的头部色域）与衣物调色板（刻意避开肤色色域）
export const SKIN = [[226, 176, 142], [205, 146, 112], [238, 196, 164], [186, 128, 96], [216, 160, 124]];
const HAIR = [[34, 30, 30], [52, 40, 34], [70, 56, 44], [28, 28, 36], [95, 92, 90]];
const CLOTH = [
  [32, 72, 140], [30, 120, 90], [150, 30, 40], [60, 60, 70], [230, 230, 235], [20, 20, 24], [110, 60, 140],
  [40, 140, 170], [200, 190, 60], [90, 110, 60], [170, 40, 90], [70, 90, 150], [240, 150, 40], [100, 100, 110],
];
const PANTS = [[30, 34, 48], [50, 54, 70], [70, 70, 76], [40, 52, 90], [24, 24, 26], [120, 110, 96]];

class Canvas {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8Array(w * h * 4); }
  px(x, y, c, a = 1) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4, d = this.data;
    if (a >= 1) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
    d[i] = d[i] * (1 - a) + c[0] * a; d[i + 1] = d[i + 1] * (1 - a) + c[1] * a; d[i + 2] = d[i + 2] * (1 - a) + c[2] * a; d[i + 3] = 255;
  }
  rect(x, y, w, h, c, a = 1) {
    for (let yy = Math.max(0, y | 0); yy < Math.min(this.height, y + h); yy++)
      for (let xx = Math.max(0, x | 0); xx < Math.min(this.width, x + w); xx++) this.px(xx, yy, c, a);
  }
  ellipse(cx, cy, rx, ry, c, a = 1) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c, a);
      }
  }
  /** 上下宽度线性变化的梯形（躯干/腿） */
  trap(cx, y0, y1, w0, w1, c, a = 1) {
    for (let y = Math.floor(y0); y < y1; y++) {
      const t = (y - y0) / Math.max(1, y1 - y0);
      const hw = (w0 + (w1 - w0) * t) / 2;
      for (let x = Math.floor(cx - hw); x < cx + hw; x++) this.px(x, y, c, a);
    }
  }
  bitmap(rows, x0, y0, c, scale = 1) {
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < rows[y].length; x++)
        if (rows[y][x] === '#') this.rect(x0 + x * scale, y0 + y * scale, scale, scale, c);
  }
}

function shade(c, k) { return c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); }

/** 背景：巴公房子（红砖拱窗立面 + 广场铺装）/ 黎黄陂路（街口两侧建筑 + 石板路） */
function drawBackground(cv, scene, r) {
  const W = cv.width, H = cv.height, horizon = Math.round(H * 0.3);
  // 天空与建筑
  for (let y = 0; y < horizon; y++) cv.rect(0, y, W, 1, [196 - y * 0.1, 210 - y * 0.1, 222 - y * 0.05]);
  if (scene === 'bagong') {
    const brick = [128, 64, 70]; // 偏紫红，避开肤色色域
    cv.rect(W * 0.12, H * 0.04, W * 0.76, horizon - H * 0.04, brick);
    for (let y = H * 0.06; y < horizon; y += 9) cv.rect(W * 0.12, y, W * 0.76, 1, shade(brick, 0.8));
    for (let i = 0; i < 9; i++) {
      const x = W * 0.15 + i * W * 0.08;
      cv.rect(x, H * 0.1, W * 0.04, H * 0.13, [58, 66, 84]);
      cv.ellipse(x + W * 0.02, H * 0.1, W * 0.02, H * 0.02, [58, 66, 84]);
    }
    cv.rect(W * 0.12, H * 0.035, W * 0.76, 6, [92, 96, 104]);
  } else {
    cv.rect(0, H * 0.02, W * 0.3, horizon, [150, 150, 140]);
    cv.rect(W * 0.7, H * 0.05, W * 0.3, horizon, [120, 128, 136]);
    for (let i = 0; i < 5; i++) {
      cv.rect(W * 0.03 + i * W * 0.05, H * 0.08, W * 0.03, H * 0.06, [64, 72, 90]);
      cv.rect(W * 0.73 + i * W * 0.05, H * 0.1, W * 0.03, H * 0.06, [64, 72, 90]);
    }
    cv.rect(W * 0.3, H * 0.12, W * 0.4, horizon - H * 0.12, [104, 120, 104]); // 街树
  }
  // 地面铺装（冷灰，带透视横缝与轻微噪声）
  for (let y = horizon; y < H; y++) {
    const base = scene === 'bagong' ? [168, 170, 172] : [150, 156, 160];
    const k = 0.92 + 0.08 * ((y - horizon) / (H - horizon));
    cv.rect(0, y, W, 1, shade(base, k));
  }
  for (let y = horizon + 6, gap = 6; y < H; y += gap, gap *= 1.12) cv.rect(0, y, W, 1, [132, 136, 140]);
  for (let i = 0; i < W * H * 0.004; i++) {
    const x = r() * W, y = horizon + r() * (H - horizon);
    cv.px(x, y, [120 + r() * 30, 124 + r() * 30, 130 + r() * 30]);
  }
  if (scene === 'gate') {
    // 出入口地面引导线（非拌线，拌线由用户在界面绘制）
    cv.rect(W * 0.08, H * 0.6, W * 0.84, 3, [214, 196, 80]);
  }
  return horizon;
}

/** 透视比例：越靠下越大 */
export function perspectiveScale(yNorm) { return 0.55 + 0.75 * yNorm; }

/** 绘制一个匿名人形（无五官、无可识别特征，仅为人体轮廓示意） */
function drawPerson(cv, p, r) {
  const { cx, footY, s } = p;
  const headR = 7.5 * s;
  const bodyH = 13.6 * headR;  // 全身约 6.8 个头宽
  const top = footY - bodyH * 0.5;
  const legTop = footY - bodyH * 0.24;
  const shoulderY = top + headR * 2.1;
  // 阴影
  cv.ellipse(cx, footY, headR * 1.6, headR * 0.35, [110, 112, 118], 0.45);
  // 腿
  cv.trap(cx - headR * 0.45, legTop, footY, headR * 0.85, headR * 0.7, p.pants);
  cv.trap(cx + headR * 0.45, legTop, footY, headR * 0.85, headR * 0.7, shade(p.pants, 0.85));
  // 躯干
  cv.trap(cx, shoulderY, legTop + headR * 0.2, headR * 2.5, headR * 2.0, p.cloth);
  // 手臂
  cv.trap(cx - headR * 1.45, shoulderY + headR * 0.2, legTop + headR * 0.3, headR * 0.6, headR * 0.5, shade(p.cloth, 0.82));
  cv.trap(cx + headR * 1.45, shoulderY + headR * 0.2, legTop + headR * 0.3, headR * 0.6, headR * 0.5, shade(p.cloth, 0.82));
  // 颈 + 头（后脑/侧脑示意，无五官）
  cv.rect(cx - headR * 0.35, top + headR * 1.6, headR * 0.7, headR * 0.6, shade(p.skin, 0.9));
  cv.ellipse(cx, top + headR, headR, headR * 1.08, p.skin);
  cv.ellipse(cx, top + headR * 0.55, headR * 1.02, headR * 0.62, p.hair);
}

/** 人体 GT 框（归一化 [x,y,w,h]，左上角原点） */
function personBox(p, W, H) {
  const headR = 7.5 * p.s;
  const bodyH = 13.6 * headR;
  const x0 = p.cx - headR * 1.9, y0 = p.footY - bodyH * 0.5;
  const w = headR * 3.8, h = bodyH * 0.5;
  const cx0 = Math.max(0, x0), cy0 = Math.max(0, y0);
  const cx1 = Math.min(W, x0 + w), cy1 = Math.min(H, y0 + h);
  return [cx0 / W, cy0 / H, (cx1 - cx0) / W, (cy1 - cy0) / H].map((v) => +v.toFixed(4));
}

/** 两人是否“头部互不遮挡”：横向错开，或纵向距离超过前排人体高度 */
export function separated(a, b, k = 1) {
  const hr = 7.5 * Math.max(a.s, b.s);
  if (Math.abs(a.cx - b.cx) > hr * 2.7 * k) return true;
  const front = a.footY > b.footY ? a : b;
  const back = front === a ? b : a;
  const frontTop = front.footY - 7.5 * front.s * 13.6 * 0.5;
  const backHeadBottom = back.footY - 7.5 * back.s * 13.6 * 0.5 + 7.5 * back.s * 2.3;
  return frontTop > backHeadBottom + 2;
}

/**
 * 在地面区域采样站位，保持头部可见的最小间距（清晰多人场景）
 * @returns {{cx:number,footY:number,s:number}[]}
 */
export function samplePositions(n, W, H, r, region = null) {
  const horizon = H * 0.3;
  const pts = [];
  const reg = region || { x0: 0.04, x1: 0.96, y0: 0.42, y1: 0.97 };
  let guard = 0;
  while (pts.length < n && guard++ < 200000) {
    const yN = reg.y0 + r() * (reg.y1 - reg.y0);
    const footY = yN * H;
    const s = perspectiveScale((footY - horizon) / (H - horizon));
    const cx = (reg.x0 + r() * (reg.x1 - reg.x0)) * W;
    const cand = { cx, footY, s };
    if (pts.every((q) => separated(q, cand))) pts.push(cand);
  }
  if (pts.length < n) throw new Error(`无法放置 ${n} 人`);
  return pts;
}

/**
 * 渲染合成人群图
 * @param {{scene:'bagong'|'lihuangpi'|'gate', people:{cx:number,footY:number,s:number,tid?:string}[], seed:number, width?:number, height?:number}} opts
 */
export function renderScene({ scene, people, seed, width = 1280, height = 720 }) {
  const r = rng(seed);
  const cv = new Canvas(width, height);
  drawBackground(cv, scene, r);
  const styled = people.map((p, i) => ({
    ...p,
    skin: p.skin || SKIN[(seed + i * 7) % SKIN.length],
    hair: p.hair || HAIR[(seed + i * 3) % HAIR.length],
    cloth: p.cloth || CLOTH[(seed * 3 + i * 5) % CLOTH.length],
    pants: p.pants || PANTS[(seed + i) % PANTS.length],
  }));
  // 由远及近绘制，近处遮挡远处
  [...styled].sort((a, b) => a.footY - b.footY).forEach((p) => drawPerson(cv, p, r));
  // 显式标识：左上 AI 生成横幅，右下验收范围说明，左下场景名
  const aig = LABEL_BITMAPS.aigc.rows;
  cv.rect(0, 0, aig[0].length + 20, aig.length + 10, [15, 23, 42], 0.88);
  cv.bitmap(aig, 10, 5, [250, 204, 21]);
  const sc = LABEL_BITMAPS.scope.rows;
  cv.rect(width - sc[0].length - 16, height - sc.length - 8, sc[0].length + 16, sc.length + 8, [15, 23, 42], 0.8);
  cv.bitmap(sc, width - sc[0].length - 8, height - sc.length - 4, [226, 232, 240]);
  const nm = LABEL_BITMAPS[scene].rows;
  cv.rect(0, aig.length + 10, nm[0].length + 20, nm.length + 6, [15, 23, 42], 0.7);
  cv.bitmap(nm, 10, aig.length + 13, [226, 232, 240]);
  const boxes = styled.map((p) => personBox(p, width, height));
  return { image: { width, height, data: cv.data }, boxes, labelDrawn: true };
}

export function toPNG(rendered, extraMeta = {}) {
  return encodePNG(rendered.image, { ...AIGC_META, ...extraMeta });
}
