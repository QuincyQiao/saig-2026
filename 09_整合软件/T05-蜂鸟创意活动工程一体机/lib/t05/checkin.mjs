// ③ 施工打卡：现场照与效果图参考图做本地比对（全部在本机计算，照片不外传）
import { decodePNG, dataUrlToBuffer } from './png.mjs';

const NAMES = [['红', [200, 50, 50]], ['橙', [230, 130, 50]], ['黄', [230, 200, 70]], ['绿', [50, 120, 70]], ['青', [60, 150, 150]],
  ['蓝', [50, 70, 170]], ['紫', [120, 60, 150]], ['粉', [235, 160, 180]], ['棕', [130, 90, 60]], ['黑', [30, 30, 32]], ['灰', [140, 140, 140]], ['白', [240, 238, 232]]];
const colorName = (c) => NAMES.reduce((best, [n, v]) => { const d = Math.hypot(c[0] - v[0], c[1] - v[1], c[2] - v[2]); return d < best[1] ? [n, d] : best; }, ['', Infinity])[0];

function features(img) {
  const { width: W, height: H, data } = img;
  const mask = new Uint8Array(W * H);
  const hist = new Float64Array(64);
  let n = 0;
  const sum = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const edge = [];
    for (const x of [0, 1, 2, 3, 4, 5, W - 6, W - 5, W - 4, W - 3, W - 2, W - 1]) edge.push(x);
    const bg = [0, 1, 2].map((c) => { const v = edge.map((x) => data[(y * W + x) * 3 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const d = Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]);
      if (d > 42 && x > 5 && x < W - 6) {
        mask[y * W + x] = 1; n++;
        sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2];
        hist[(data[i] >> 6) * 16 + (data[i + 1] >> 6) * 4 + (data[i + 2] >> 6)]++;
      }
    }
  }
  if (n) for (let k = 0; k < 64; k++) hist[k] /= n;
  return { mask, n, frac: n / (W * H), mean: sum.map((v) => (n ? v / n : 0)), hist };
}

export function analyzeCheckin(photoDataUrl, refDataUrl) {
  const photo = decodePNG(dataUrlToBuffer(photoDataUrl));
  const ref = decodePNG(dataUrlToBuffer(refDataUrl));
  if (photo.width !== ref.width || photo.height !== ref.height) throw Object.assign(new Error('比对图尺寸不一致'), { status: 400 });
  const a = features(photo), b = features(ref);
  let inter = 0;
  for (let i = 0; i < a.mask.length; i++) if (a.mask[i] && b.mask[i]) inter++;
  const coverage = b.n ? inter / b.n : 1;
  let colorSim = 0;
  for (let k = 0; k < 64; k++) colorSim += Math.min(a.hist[k], b.hist[k]);
  const metrics = { coverage: +coverage.toFixed(3), colorSim: +colorSim.toFixed(3), photoFill: +a.frac.toFixed(3), refFill: +b.frac.toFixed(3) };
  const seen = colorName(a.mean), expect = colorName(b.mean);
  if (b.frac > 0.01 && coverage < 0.62) {
    return { status: 'missing', label: '缺项', detail: `只看到效果图里约 ${Math.round(coverage * 100)}% 的装置，可能少装或还没装完`, metrics, decision: 'CHECKIN_MISSING' };
  }
  if (colorSim < 0.5) {
    return { status: 'mismatch', label: '与效果图不符', detail: seen && expect && seen !== expect ? `主色看起来偏${seen}，效果图是${expect}，请核对画面和颜色` : '外观和效果图差别较大，请核对画面、颜色或摆放', metrics, decision: 'CHECKIN_MISMATCH' };
  }
  return { status: 'done', label: '已装好', detail: '和效果图对得上，外形与主色一致', metrics, decision: 'CHECKIN_DONE' };
}

import { inspectProduction } from '../../src/design.js';

export const notice = '现场照片仅限项目内部使用';
export const statusLabels = { done: '已装好', missing: '缺项', mismatch: '与效果图不符' };

export function assess(body) {
  const { realPhoto, manualStatus, photo160, ref160 } = body;
  const invalid = msg => { throw Object.assign(Error(msg), { status: 400 }); };
  if (realPhoto != null && typeof realPhoto !== 'boolean') invalid('拍照模式无效');
  if (manualStatus != null && (typeof manualStatus !== 'string' || !Object.hasOwn(statusLabels, manualStatus))) invalid('现场状态无效');
  if (realPhoto === true && !body.photo) invalid('请上传现场照片');
  let analysis;
  if (realPhoto && manualStatus && ref160 == null) {
    // 仅现场图可供人工自评，未取得参考图时不声称自动比对通过。
    if (photo160 != null) {
      try { decodePNG(dataUrlToBuffer(photo160)); }
      catch { invalid('请提供有效的现场缩略图'); }
    }
  } else {
    try { analysis = analyzeCheckin(photo160, ref160); }
    catch { invalid('请提供有效且尺寸一致的 PNG 比对图'); }
  }
  if (realPhoto !== true || !manualStatus) return analysis;
  const reference = analysis ? 'AI 参考：' + analysis.label + '，' + analysis.detail : '未提供比对图，未进行像素比对';
  return { status: manualStatus, label: statusLabels[manualStatus], detail: '采用现场自评。' + reference,
    difference: analysis&&analysis.status!=='done'?analysis:undefined, metrics: analysis?.metrics ?? null, decision: 'CHECKIN_' + manualStatus.toUpperCase() };
}

export function crewTasks(meta, scene, records) {
  const latest = new Map();
  for (const r of records) {
    if (latest.has(r.pointId) || (r.variant && r.variant !== scene?.id && r.variant !== scene?.name)) continue;
    latest.set(r.pointId, { id: String(r.id), at: String(r.at), status: String(r.status), label: String(r.label),
      remark: String(r.remark || ''), note: String(r.note || ''), operatorName: String(r.operatorName || '') });
  }
  const summary = { total: 0, pending: 0, missing: 0, mismatch: 0, done: 0 };
  const points = (scene?.pt || []).map(p => {
    const latestCheckin = latest.get(p.id) || null;
    summary.total++;
    summary[latestCheckin?.status || 'pending']++;
    const point = { id: String(p.id), name: String(p.name), type: String(p.type), unit: String(p.unit || ''), latestCheckin };
    for (const k of ['qty','length','width','depth','x','y']) point[k] = Number(p[k]) || 0;
    return point;
  });
  const prod = scene && inspectProduction(scene);
  return { ok: true, projectId: meta.id, projectName: meta.name, venue: meta.venue || String(scene?.venue || ''),
    title: String(scene?.title || meta.name), eventDate: meta.eventDate, powerSpec: prod?.needPower || '待确认',
    powerKw: prod?.powerKw || 0, aisleWidth: prod?.aisle || 0, variantName: String(scene?.name || ''),
    theme: Number(scene?.theme) || 0, kind: String(scene?.kind || ''), variantId: String(scene?.id || ''), points, summary, notice };
}
