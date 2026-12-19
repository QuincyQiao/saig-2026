// 业务服务：点位配置、阈值、分析、出入口计数、时间序列、风险提示与人工复核台账
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_THRESHOLDS, REVIEW_LABEL, analyzeFrame, validateThresholds, updateTracks, footPoint,
  forecast, effectiveCountThreshold, levelMeta, LEVEL_INDEX, densityGrid, roiAreaM2,
} from '../public/js/core.mjs';
import { detectImage, ROOT } from './engine.mjs';
import {
  REVIEW_ACTIONS, REVIEW_STATUS, FORBIDDEN_AUTO_ACTIONS, RedlineError, assertNoIdentity, sanitizeBoxes,
} from './redline.mjs';

export const SAMPLES_DIR = path.join(ROOT, 'samples');

const GROUND = [[0.02, 0.40], [0.98, 0.40], [0.98, 0.995], [0.02, 0.995]];
export const DEFAULT_POINTS = {
  bagong: {
    id: 'bagong', name: '巴公房子广场（模拟点位）', frameAreaM2: 110,
    rois: [{ id: 'roi-1', name: '广场核心区', polygon: GROUND, areaM2: 60 }], lines: [],
  },
  lihuangpi: {
    id: 'lihuangpi', name: '黎黄陂路步行街口（模拟点位）', frameAreaM2: 110,
    rois: [{ id: 'roi-1', name: '步行街口通道', polygon: GROUND, areaM2: 60 }], lines: [],
  },
  gate: {
    id: 'gate', name: '黎黄陂路出入口（模拟序列帧）', frameAreaM2: 90,
    rois: [{ id: 'roi-1', name: '出入口缓冲区', polygon: GROUND, areaM2: 50 }],
    lines: [{ id: 'line-1', name: '出入口拌线', a: [0.06, 0.64], b: [0.94, 0.64], invert: false }],
  },
  upload: {
    id: 'upload', name: '现场换图（导师上传）', frameAreaM2: 200,
    rois: [{ id: 'roi-1', name: '全画面', polygon: [[0, 0], [1, 0], [1, 1], [0, 1]], areaM2: 0 }], lines: [],
  },
};

const httpError = (status, msg) => Object.assign(new Error(msg), { status });

export class Store {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); }
  file(name) { return path.join(this.dir, `${name}.json`); }
  read(name, fallback) {
    try { return JSON.parse(fs.readFileSync(this.file(name), 'utf8')); } catch { return structuredClone(fallback); }
  }
  write(name, value) {
    const tmp = `${this.file(name)}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
    fs.renameSync(tmp, this.file(name));
    return value;
  }
}

/** 演示用模拟历史序列（明确标注 simulated-history） */
function seedSeries(now = Date.now()) {
  const mk = (vals, flow = []) => vals.map((v, i) => ({
    t: now - (vals.length - 1 - i) * 60000, value: v, total: v, netFlow: flow[i] || 0, source: 'simulated-history',
  }));
  return {
    bagong: mk([14, 15, 15, 17, 18, 20, 21, 22, 24, 25, 27, 28]),
    lihuangpi: mk([17, 16, 18, 17, 16, 17, 18, 17, 16, 17, 16, 17]),
    gate: [], upload: [],
  };
}

const BOARD10_INGEST_URL = process.env.BOARD10_INGEST_URL || 'http://127.0.0.1:8810/api/alerts/ingest';

const DEFAULT_POST_BY_POINT = {
  bagong: '巴公房子广场执勤岗',
  lihuangpi: '黎黄陂路步行街执勤岗',
  gate: '黎黄陂路出入口卡口岗',
  upload: '街面机动疏导岗',
};

function defaultInstructionFor(pointId, level) {
  if (level === 'red') {
    if (pointId === 'gate') return '立即在出入口设卡实施只出不进、单向通行限流，引导客流向外围分流';
    if (pointId === 'lihuangpi') return '立即在黎黄陂路步行街口设卡单向通行，分段放行并引导向沿江大道疏散';
    return '立即在巴公房子广场外围设卡单向限流，疏散核心区拍照滞留人群';
  }
  if (level === 'orange') {
    return '启动外围分段控流与单向通行引导，现场劝导打卡滞留人员快速通行';
  }
  return '加强点位巡查与秩序引导，关注未来 10 分钟客流上升趋势';
}

function buildHeatPreview(boxes = [], point = null) {
  const heat = densityGrid(boxes, { gw: 32, gh: 18 });
  return {
    gw: heat.gw,
    gh: heat.gh,
    peak: heat.max,
    values: Array.from(heat.grid, (v) => Math.round(v * 100)),
    rois: (point?.rois || []).map((r) => ({ name: r.name, polygon: r.polygon })),
  };
}

export class Service {
  constructor({ dataDir }) {
    this.store = new Store(dataDir);
    this.points = this.store.read('points', DEFAULT_POINTS);
    for (const [k, v] of Object.entries(DEFAULT_POINTS)) if (!this.points[k]) this.points[k] = structuredClone(v);
    this.thresholds = this.store.read('thresholds', DEFAULT_THRESHOLDS);
    if (!fs.existsSync(this.store.file('series'))) this.store.write('series', seedSeries());
    this.series = this.store.read('series', {});
    this.flow = this.store.read('flow', {});
    this.alerts = this.store.read('alerts', []);
    this.dispatches = this.store.read('dispatches', []);
    this.ledger = this.store.read('ledger', []);
    this.last = this.store.read('last', {});
    this.manifest = JSON.parse(fs.readFileSync(path.join(SAMPLES_DIR, 'manifest.json'), 'utf8'));
  }

  // ---------- 点位与阈值 ----------
  getPoint(id) {
    const p = this.points[id];
    if (!p) throw httpError(404, `未知点位 ${id}`);
    return p;
  }

  updatePoint(id, body) {
    const p = this.getPoint(id);
    const isPt = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
    if (body.rois !== undefined) {
      if (!Array.isArray(body.rois) || body.rois.length > 8) throw httpError(400, 'ROI 列表无效（最多 8 个）');
      p.rois = body.rois.map((r, i) => {
        if (!Array.isArray(r.polygon) || r.polygon.length < 3 || !r.polygon.every(isPt)) throw httpError(400, `ROI ${i + 1} 多边形无效（至少 3 个归一化顶点）`);
        return { id: r.id || `roi-${i + 1}`, name: String(r.name || `区域${i + 1}`).slice(0, 24), polygon: r.polygon, areaM2: Math.max(0, +r.areaM2 || 0) };
      });
    }
    if (body.lines !== undefined) {
      if (!Array.isArray(body.lines) || body.lines.length > 4) throw httpError(400, '拌线列表无效（最多 4 条）');
      p.lines = body.lines.map((l, i) => {
        if (!isPt(l.a) || !isPt(l.b)) throw httpError(400, `拌线 ${i + 1} 端点无效`);
        return { id: l.id || `line-${i + 1}`, name: String(l.name || `拌线${i + 1}`).slice(0, 24), a: l.a, b: l.b, invert: !!l.invert };
      });
    }
    if (body.frameAreaM2 !== undefined) {
      if (!(+body.frameAreaM2 > 0)) throw httpError(400, '画面覆盖面积须为正数');
      p.frameAreaM2 = +body.frameAreaM2;
    }
    this.store.write('points', this.points);
    return { point: p, current: this.recompute(id) };
  }

  setThresholds(th) {
    const clean = {};
    for (const k of ['yellow', 'orange', 'red']) clean[k] = { count: +th?.[k]?.count, density: +th?.[k]?.density };
    const errs = validateThresholds(clean);
    if (errs.length) throw httpError(400, errs.join('；'));
    this.thresholds = clean;
    this.store.write('thresholds', clean);
    // 即时重算各点位最近一帧的预警等级
    const recomputed = {};
    for (const id of Object.keys(this.points)) recomputed[id] = this.recompute(id);
    return { thresholds: clean, recomputed };
  }

  /** 用最近一帧的匿名人体框按当前配置重算（不写序列、不改复核状态） */
  recompute(pointId) {
    const last = this.last[pointId];
    if (!last) return null;
    const a = analyzeFrame(last.boxes, this.getPoint(pointId), this.thresholds);
    return { level: a.level, levelText: levelMeta(a.level).text, total: a.total, rois: a.rois, label: REVIEW_LABEL };
  }

  // ---------- 检测与分析 ----------
  sampleBuffer(file) {
    const item = this.manifest.items.find((i) => i.file === file || i.id === file);
    if (!item) throw httpError(404, `未知样本 ${file}`);
    return { item, buf: fs.readFileSync(path.join(SAMPLES_DIR, item.file)) };
  }

  async detect({ image, sample, engine, tiles, mode }) {
    let buf, item = null;
    if (sample) ({ item, buf } = this.sampleBuffer(sample));
    else throw httpError(400, '请提供 image（base64）或 sample');
    const opt = { engine };
    if ([0, 2, 3].includes(+tiles)) opt.tiles = +tiles; // Vision 切片：默认 2×2，极密照片可选 3×3
    if (mode === 'full' || mode === 'upper') opt.mode = mode;
    const det = await detectImage(buf, opt);
    // 上传图片仅在内存中推理，不留存原图
    det.imageRetained = false;
    if (item) {
      det.sample = { file: item.file, gtCount: item.gtCount, sceneName: item.sceneName, aigcLabel: item.aigcLabel };
      det.errorRate = item.gtCount ? +(Math.abs(det.count - item.gtCount) / item.gtCount).toFixed(4) : null;
    }
    return { det, item };
  }

  /**
   * 单帧分析：检测 → ROI/密度/四级预警 → 拌线进出 → 时间序列 → 风险提示（待人工复核）→ 趋势
   * body: { pointId, image|sample|boxes, engine, stepSec, resetFlow }
   */
  async analyze(body) {
    const t0 = performance.now();
    const point = this.getPoint(body.pointId || 'upload');
    let det, item = null;
    if (Array.isArray(body.boxes)) {
      // 值班人员人工修正后的框（人工补点/删框）重新统计
      const boxes = sanitizeBoxes(body.boxes);
      det = { ok: true, engine: 'manual-review', engineLabel: '值班人员人工修正', count: boxes.length, boxes, elapsedMs: 0, imageRetained: false };
    } else {
      ({ det, item } = await this.detect(body));
    }
    const analysis = analyzeFrame(det.boxes, point, this.thresholds);
    // 打开工作台或重试丢失的响应时，沿用同一张画面的计数，不重复推进采样时钟。
    const previous = this.last[point.id];
    if (body.resume === true && item && previous?.sample === item.file && previous.flow) {
      const heat = densityGrid(det.boxes, {gw:64,gh:36});
      return assertNoIdentity({ok:true, label:REVIEW_LABEL, pointId:point.id, pointName:point.name,
        detection:det, analysis:{...analysis,levelText:levelMeta(analysis.level).text}, flow:previous.flow,
        events:[], alert:null, trend:this.trend(point.id), heatmapSummary:{gw:heat.gw,gh:heat.gh,peak:heat.max},
        totalMs:+(performance.now()-t0).toFixed(1), disposition:'请值班人员人工复核'});
    }

    // 出入口拌线：匿名轨迹关联 + 穿越计数
    const fl = this.flow[point.id] || { tracker: null, totals: {} };
    if (body.resetFlow || item?.frameIndex === 0) { fl.tracker = null; fl.totals = {}; }
    let events = [];
    if (point.lines.length) {
      const aspect = det.width && det.height ? det.width / det.height : 16 / 9;
      const r = updateTracks(fl.tracker, det.boxes.map(footPoint), point.lines, { aspect });
      fl.tracker = r.state; events = r.events;
      for (const e of events) {
        fl.totals[e.lineId] = fl.totals[e.lineId] || { in: 0, out: 0 };
        fl.totals[e.lineId][e.dir]++;
      }
    }
    this.flow[point.id] = fl;
    const frameIn = events.filter((e) => e.dir === 'in').length, frameOut = events.length - frameIn;
    const totals = Object.values(fl.totals).reduce((s, v) => ({ in: s.in + v.in, out: s.out + v.out }), { in: 0, out: 0 });
    const flow = {
      frame: { in: frameIn, out: frameOut },
      cumulative: totals,
      byLine: point.lines.map((l) => ({ lineId: l.id, name: l.name, ...(fl.totals[l.id] || { in: 0, out: 0 }) })),
    };

    // 时间序列（模拟采样时钟：每帧间隔 stepSec，默认 60 秒）
    const ser = this.series[point.id] || (this.series[point.id] = []);
    if (body.resetFlow || item?.frameIndex === 0) ser.length = 0;
    const stepMs = Math.max(5, Math.min(600, +body.stepSec || 60)) * 1000;
    const t = ser.length ? ser[ser.length - 1].t + stepMs : Date.now();
    ser.push({ t, value: analysis.primary.count, total: analysis.total, netFlow: frameIn - frameOut, level: analysis.level, source: item ? item.file : det.engine === 'manual-review' ? 'manual-review' : 'upload' });
    if (ser.length > 240) ser.splice(0, ser.length - 240);

    this.last[point.id] = { boxes: det.boxes, at: t, width: det.width, height: det.height, flow, sample:item?.file || null };
    const alert = this.raiseAlert(point, analysis, det, item);
    const trend = this.trend(point.id);
    this.persist();

    const heat = densityGrid(det.boxes, { gw: 64, gh: 36 });
    const out = {
      ok: true,
      label: REVIEW_LABEL,
      pointId: point.id, pointName: point.name,
      detection: det,
      analysis: { ...analysis, levelText: levelMeta(analysis.level).text },
      flow, events, alert, trend,
      heatmapSummary: { gw: heat.gw, gh: heat.gh, peak: heat.max },
      totalMs: +(performance.now() - t0).toFixed(1),
      disposition: '系统不自动定性、不自动处置；须值班人员人工复核',
    };
    return assertNoIdentity(out);
  }

  persist() {
    this.store.write('series', this.series);
    this.store.write('flow', this.flow);
    this.store.write('alerts', this.alerts);
    this.store.write('dispatches', this.dispatches);
    this.store.write('last', this.last);
  }

  trend(pointId) {
    const point = this.getPoint(pointId);
    const ser = this.series[pointId] || [];
    const area = point.rois[0] ? roiAreaM2(point.rois[0], point.frameAreaM2) : point.frameAreaM2;
    const thresholdCounts = {
      orange: effectiveCountThreshold('orange', this.thresholds, area),
      red: effectiveCountThreshold('red', this.thresholds, area),
    };
    const f = forecast(ser, { horizonMin: 10, windowSize: 10, thresholdCounts });
    return { ...f, pointId, thresholdCounts, history: ser.slice(-30).map((p) => ({ t: p.t, value: p.value, netFlow: p.netFlow, source: p.source })) };
  }

  // ---------- 风险提示（红线 2：只提示，待人工复核）----------
  async reportToBoard10(alert, eventType = 'alert') {
    try {
      if (!alert.latest?.sampleFile || !alert.createdAt) return { ok:false, skipped:true };
      // 首次触发的匿名指标是上游事件依据。后续派岗和回传只补送同一条线索，不替看板结案。
      const basis = alert.triggerSummary ||= {
        count: alert.latest.count, density:alert.latest.density,
        level:alert.level, roiName:alert.latest.roiName || '主区域'
      };
      const payload = assertNoIdentity({
        syntheticOnly:true, sourceOrder:'#01', categoryCode:'#01', sourceModule:'大客流风险提示',
        externalId:`${alert.id}-${alert.createdAt}`, eventType,
        pointId:alert.pointId, pointName:alert.pointName,
        severity:({red:'high',orange:'medium',yellow:'low'})[basis.level] || 'low',
        summary:`${alert.pointName} · ${basis.roiName} 首次触发时 ${basis.count} 人，密度 ${basis.density} 人/㎡。请核对同点位后续趋势。`
      });
      const targetUrl = process.env.BOARD10_INGEST_URL || BOARD10_INGEST_URL;
      if (!/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(targetUrl)) return {ok:false, skipped:true};
      const res = await fetch(targetUrl, {
        redirect:'error',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(600),
      });
      const data = await res.json().catch(()=>null);
      return { ok: res.ok && data?.ok === true, status:res.status, boardAlertId:data?.alert?.id || null };
    } catch {
      return { ok: false, skipped: true };
    }
  }

  raiseAlert(point, analysis, det, item) {
    if (analysis.level === 'blue') return null;
    const now = new Date().toISOString();
    const pending = this.alerts.find((a) => a.pointId === point.id && Boolean(a.latest?.sampleFile) === Boolean(item) && a.status === REVIEW_STATUS.pending);
    const heatPreview = buildHeatPreview(det.boxes, point);
    const snapshot = {
      level: analysis.level, levelText: levelMeta(analysis.level).text,
      count: analysis.primary.count, density: analysis.primary.density, roiName: analysis.primary.name,
      total: analysis.total, engine: det.engine, frameRef: item ? item.file : '上传图片（未留存原图）',
      sampleFile: item ? item.file : null,
      heatPreview,
    };
    if (pending) {
      if (LEVEL_INDEX[analysis.level] > LEVEL_INDEX[pending.level]) Object.assign(pending, { level: analysis.level, levelText: snapshot.levelText });
      Object.assign(pending, { latest: snapshot, updatedAt: now, frames: pending.frames + 1 });
      void this.reportToBoard10(pending, 'alert_update');
      return pending;
    }
    const a = {
      id: `A${String(this.alerts.length + 1).padStart(4, '0')}`,
      pointId: point.id, pointName: point.name,
      level: analysis.level, levelText: snapshot.levelText,
      latest: snapshot, frames: 1, createdAt: now, updatedAt: now,
      status: REVIEW_STATUS.pending, statusText: REVIEW_LABEL,
      autoDisposition: false,
      note: 'AI 仅作风险提示，不自动定性、不自动处置；请值班人员人工复核',
    };
    this.alerts.push(a);
    void this.reportToBoard10(a, 'alert_created');
    return a;
  }

  /** 人工复核：只有值班人员点击按钮才会更新处置台账 */
  review(alertId, body = {}) {
    const action = String(body.action || '');
    if (FORBIDDEN_AUTO_ACTIONS.test(action)) {
      throw new RedlineError(`红线拦截：系统不执行自动处置类动作「${action}」，仅支持人工复核确认 / 标注误报 / 解除提示`);
    }
    const def = REVIEW_ACTIONS[action];
    if (!def) throw httpError(400, '无效复核动作，仅支持 confirm（人工复核确认）/ false_positive（标注误报）/ dismiss（解除提示）');
    if (body.humanConfirmed !== true) throw httpError(400, '须由值班人员在界面点击按钮确认（humanConfirmed=true）');
    const operator = String(body.operator || '').trim();
    if (!operator || operator.length > 24) throw httpError(400, '请填写值班席位/工号（不超过 24 字）');
    const a = this.alerts.find((x) => x.id === alertId);
    if (!a) throw httpError(404, '未找到该风险提示');
    const allowed = a.status === REVIEW_STATUS.pending || (a.status === REVIEW_STATUS.confirmed && action === 'dismiss');
    if (!allowed) throw httpError(409, `当前状态「${a.statusText}」不可执行「${def.text}」`);
    const at = new Date().toISOString();
    a.status = def.status; a.statusText = def.text; a.reviewedAt = at; a.reviewedBy = operator;
    const entry = {
      id: `L${String(this.ledger.length + 1).padStart(4, '0')}`,
      alertId: a.id, pointName: a.pointName, level: a.level, levelText: a.levelText,
      action, actionText: def.text, operator, note: String(body.note || '').slice(0, 200), at,
      by: 'human',
    };
    this.ledger.push(entry);
    this.store.write('alerts', this.alerts);
    this.store.write('ledger', this.ledger);
    void this.reportToBoard10(a, `review_${action}`);
    return assertNoIdentity({ alert: a, ledgerEntry: entry });
  }

  /** 人工派岗限流：由值班席点击下发限流指令至街面执勤手机端 */
  async dispatch(alertId, body = {}) {
    if (body.auto === true) throw new RedlineError('红线拦截：系统不自动派岗，须值班席人工确认下发');
    if (body.humanConfirmed !== true) throw httpError(400, '须由值班人员确认下发派岗指令');
    const operator = String(body.operator || '值班席-01').trim();
    if (!operator || operator.length > 24) throw httpError(400, '请填写值班席位/工号（不超过 24 字）');
    const a = this.alerts.find((x) => x.id === alertId);
    if (!a) throw httpError(404, '未找到该风险提示');
    if (a.status === REVIEW_STATUS.falsePositive || a.status === REVIEW_STATUS.dismissed) {
      throw httpError(409, `当前状态「${a.statusText}」不可派岗限流`);
    }
    const at = new Date().toISOString();
    const patrolPost = String(body.patrolPost || body.post || DEFAULT_POST_BY_POINT[a.pointId] || '街面机动疏导岗').trim().slice(0, 32);
    const instruction = String(body.instruction || body.strategy || defaultInstructionFor(a.pointId, a.level)).trim().slice(0, 160);
    const note = String(body.note || '').trim().slice(0, 160);
    if (!patrolPost || !instruction) throw httpError(400, '请选择执勤岗并填写指令');
    if (a.dispatch && a.dispatch.patrolPost === patrolPost && a.dispatch.instruction === instruction)
      throw httpError(409, '这项派岗指令已下发，请查看街面回传');
    const point = this.points[a.pointId];
    const lastFrame = this.last[a.pointId];
    const heatPreview = a.latest?.heatPreview || (lastFrame ? buildHeatPreview(lastFrame.boxes, point) : null);
    const trend = this.trend(a.pointId);

    if (a.status === REVIEW_STATUS.pending) {
      a.status = REVIEW_STATUS.confirmed;
      a.statusText = '人工复核确认（已派岗限流）';
      a.reviewedAt = at;
      a.reviewedBy = operator;
    }
    a.autoDisposition = false;
    a.fieldStatus = 'dispatched';
    a.fieldStatusText = `已派岗（${patrolPost}）· 待街面执勤回传`;
    a.updatedAt = at;

    const dispatchEntry = {
      id: `D${String(this.dispatches.length + 1).padStart(4, '0')}`,
      alertId: a.id,
      pointId: a.pointId,
      pointName: a.pointName,
      level: a.level,
      levelText: a.levelText,
      patrolPost,
      instruction,
      note,
      operator,
      dispatchedAt: at,
      updatedAt: at,
      status: 'dispatched',
      statusText: '限流指令已下发 · 待街面执勤回传',
      snapshot: {
        count: a.latest?.count ?? 0,
        density: a.latest?.density ?? 0,
        roiName: a.latest?.roiName || '主区域',
        sampleFile: a.latest?.sampleFile || null,
        heatPreview,
        trendMsg: trend?.message || '',
      },
      feedbacks: [],
      by: 'human',
    };
    this.dispatches.push(dispatchEntry);
    a.dispatch = {
      id: dispatchEntry.id,
      patrolPost,
      instruction,
      status: dispatchEntry.status,
      statusText: dispatchEntry.statusText,
      dispatchedAt: at,
      operator,
    };

    const ledgerEntry = {
      id: `L${String(this.ledger.length + 1).padStart(4, '0')}`,
      alertId: a.id, pointName: a.pointName, level: a.level, levelText: a.levelText,
      action: 'dispatch_patrol', actionText: '人工派岗限流', operator,
      note: `${patrolPost}：${instruction}${note ? `（${note}）` : ''}`.slice(0, 200),
      at, by: 'human',
    };
    this.ledger.push(ledgerEntry);
    this.store.write('alerts', this.alerts);
    this.store.write('dispatches', this.dispatches);
    this.store.write('ledger', this.ledger);
    const board10 = await this.reportToBoard10(a, 'dispatch_patrol');
    return assertNoIdentity({ ok: true, alert: a, dispatch: dispatchEntry, ledgerEntry, board10 });
  }

  /** 街面执勤手机端回传处置进展 */
  async fieldFeedback(alertId, body = {}) {
    const a = this.alerts.find((x) => x.id === alertId);
    if (!a) throw httpError(404, '未找到该风险提示');
    const rawAction = String(body.action || body.status || '').trim();
    let code = 'field_note';
    let text = '';
    let nextStatus = 'controlling';
    if (rawAction === 'one_way_control' || /设卡|单向/.test(rawAction)) {
      code = 'one_way_control';
      text = '已设卡单向通行';
      nextStatus = 'controlling';
    } else if (rawAction === 'crowd_easing' || rawAction === 'eased' || /平稳回落|客流回落/.test(rawAction)) {
      code = 'crowd_easing';
      text = '客流平稳回落';
      nextStatus = 'eased';
    } else {
      text = String(body.feedbackText || body.note || rawAction || '街面执勤已现场核查').trim().slice(0, 80);
    }
    const at = new Date().toISOString();
    const patrolPost = String(body.patrolPost || body.post || a.dispatch?.patrolPost || DEFAULT_POST_BY_POINT[a.pointId] || '街面机动疏导岗').trim().slice(0, 32);
    const operator = String(body.operator || body.unit || patrolPost).trim().slice(0, 24) || '街面执勤岗';
    const note = String(body.note || '').trim().slice(0, 160);

    const dispatch = this.dispatches.find(d => d.id === a.dispatch?.id && d.alertId === a.id);
    if (!dispatch || a.status !== REVIEW_STATUS.confirmed || dispatch.status === 'eased')
      throw httpError(409, '只有已人工派岗且尚未完成的任务可以回传');
    if (body.auto === true || dispatch.patrolPost !== patrolPost || (body.dispatchId && body.dispatchId !== dispatch.id))
      throw httpError(403, '请由当前接单岗核对本次派岗指令后回传');
    if (!rawAction && !note) throw httpError(400, '请选择回传结果或填写现场说明');
    if (dispatch.feedbacks.some(f=>f.code === code && f.text === text && f.note === note))
      throw httpError(409, '该结果已回传，请刷新核对');
    const fb = { id: `F${String(dispatch.feedbacks.length + 1).padStart(3, '0')}`, code, text, note, patrolPost, operator, at, by: 'human' };
    dispatch.feedbacks.push(fb);
    dispatch.status = nextStatus;
    dispatch.statusText = `街面回传：${text}`;
    dispatch.updatedAt = at;

    a.fieldStatus = nextStatus;
    a.fieldStatusText = text;
    a.updatedAt = at;
    a.dispatch = {
      ...(a.dispatch || {}),
      id: dispatch.id,
      patrolPost: dispatch.patrolPost,
      instruction: dispatch.instruction,
      status: dispatch.status,
      statusText: dispatch.statusText,
      lastFeedback: fb,
    };

    const ledgerEntry = {
      id: `L${String(this.ledger.length + 1).padStart(4, '0')}`,
      alertId: a.id, pointName: a.pointName, level: a.level, levelText: a.levelText,
      action: code, actionText: `街面回传：${text}`, operator,
      note: `${patrolPost}${note ? `：${note}` : ''}`.slice(0, 200),
      at, by: 'human',
    };
    this.ledger.push(ledgerEntry);
    this.store.write('alerts', this.alerts);
    this.store.write('dispatches', this.dispatches);
    this.store.write('ledger', this.ledger);
    const board10 = await this.reportToBoard10(a, `field_${code}`);
    return assertNoIdentity({ ok: true, alert: a, dispatch, feedback: fb, ledgerEntry, board10 });
  }

  /** 街面执勤端聚合视图 */
  patrolState() {
    const standbySamples = {
      bagong: 'bagong_05_crowded_32.png',
      lihuangpi: 'lihuangpi_03_crowded_32.png',
      gate: 'gate_seq_06.png',
    };
    const pointCards = ['lihuangpi', 'bagong', 'gate'].map((pid) => {
      const p = this.getPoint(pid);
      const last = this.last[pid];
      const trend = this.trend(pid);
      const rec = last ? this.recompute(pid) : null;
      return {
        pointId: pid,
        pointName: p.name,
        patrolPost: DEFAULT_POST_BY_POINT[pid],
        level: rec?.level || 'blue',
        levelText: rec?.levelText || '蓝色 · 常态',
        count: rec?.total ?? trend?.current ?? 0,
        density: rec?.rois?.[0]?.density ?? 0,
        trendMsg: trend?.message || '客流监测中',
        heatPreview: last ? buildHeatPreview(last.boxes, p) : null,
        // 已分析点位只能配同一帧。无原图时仅显示匿名热力数据。
        sampleFile: last ? (last.sample || null) : (standbySamples[pid] || null),
        hasLiveFrame: Boolean(last),
      };
    });
    return assertNoIdentity({
      ok: true,
      label: REVIEW_LABEL,
      dispatches: [...this.dispatches].reverse(),
      alerts: [...this.alerts].reverse(),
      pointCards,
      ledger: [...this.ledger].reverse().slice(0, 20),
    });
  }

  resetPoint(pointId, { reseed = false } = {}) {
    this.getPoint(pointId);
    this.series[pointId] = reseed ? (seedSeries()[pointId] || []) : [];
    delete this.flow[pointId];
    delete this.last[pointId];
    this.persist();
    return { ok: true };
  }

  /** 演示重置：恢复默认点位/阈值与模拟历史序列，清空提示与台账（覆盖写入 data/，用于导师演示开场） */
  resetDemo() {
    this.points = structuredClone(DEFAULT_POINTS);
    this.thresholds = structuredClone(DEFAULT_THRESHOLDS);
    this.series = seedSeries();
    this.flow = {}; this.alerts = []; this.dispatches = []; this.ledger = []; this.last = {};
    this.store.write('points', this.points);
    this.store.write('thresholds', this.thresholds);
    this.store.write('ledger', this.ledger);
    this.persist();
    return { ok: true };
  }

  /** 准确率自测：遍历内置样本，与 Ground Truth 对比 */
  async accuracy({ engine = 'auto' } = {}) {
    const rows = [];
    for (const it of this.manifest.items) {
      const { det } = await this.detect({ sample: it.file, engine });
      rows.push({ file: it.file, scene: it.sceneName, gt: it.gtCount, pred: det.count, error: det.errorRate, engine: det.engine, ms: det.elapsedMs });
    }
    const mape = rows.reduce((s, r) => s + r.error, 0) / rows.length;
    return {
      samples: rows.length, mape: +mape.toFixed(4), maxError: Math.max(...rows.map((r) => r.error)),
      maxMs: Math.max(...rows.map((r) => r.ms)), passed: rows.every((r) => r.error <= 0.1), rows,
    };
  }
}
