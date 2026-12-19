// #10 统一预警看板 · 现场随机合成多维告警流与动态街区风险重算引擎
import crypto from 'node:crypto';
import { renderShotSvg } from './shotSvg.mjs';

const ALLOWED_KEYS = new Set(['seed', 'categoryCode', 'pointId', 'severity']);
const ALLOWED_SEVERITIES = ['high', 'medium', 'low'];
const MAX_STRING_LEN = 64;
const MAX_LIVE_SYNTH_ALERTS = 30;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const SCENARIO_BUILDERS = {
  '#01': (r, pt) => {
    const cnt = 28 + Math.floor(r() * 34);
    const dens = (cnt / 55).toFixed(2);
    return {
      severity: cnt >= 46 ? 'high' : 'medium',
      confidence: 84 + Math.floor(r() * 14),
      summary: `[现场合成流] ${pt.name}瞬时客流达 ${cnt} 人（约 ${dens} 人/㎡），10 分钟增速偏高，请人工复核分流。`,
      sceneHint: `瞬时 ${cnt} 人 · ${dens} 人/㎡ · 待人工复核`,
    };
  },
  '#02': (r, pt) => {
    const spd = (15 + r() * 14).toFixed(1);
    return {
      severity: Number(spd) >= 22 ? 'high' : 'medium',
      confidence: 82 + Math.floor(r() * 15),
      summary: `[现场合成流] ${pt.name}步行禁行区检出非机动车穿行（估算时速 ${spd} km/h），请人工复核劝导。`,
      sceneHint: `禁行区穿行 · ${spd} km/h · 待复核`,
    };
  },
  '#03': (r, pt) => {
    const dur = 10 + Math.floor(r() * 12);
    return {
      severity: 'high',
      confidence: 86 + Math.floor(r() * 11),
      summary: `[现场合成流] ${pt.name}地面低姿停留轮廓持续 ${dur} 秒，建议值班席优先人工核查是否需要救助。`,
      sceneHint: `低姿持续 ${dur}s · 救助优先复核`,
    };
  },
  '#04': (r, pt) => {
    const score = 64 + Math.floor(r() * 28);
    const persons = 2 + Math.floor(r() * 3);
    return {
      severity: score >= 76 ? 'high' : 'medium',
      confidence: score,
      summary: `[现场合成流] ${pt.name}涉及 ${persons} 名匿名人员近距离肢体对抗风险分 ${score}，请复核 11 帧序列。`,
      sceneHint: `${persons}人对抗分 ${score} · 待人工复核`,
    };
  },
  '#05': (r, pt) => {
    const grp = 10 + Math.floor(r() * 14);
    const dur = 180 + Math.floor(r() * 120);
    return {
      severity: grp >= 16 ? 'high' : 'medium',
      confidence: 80 + Math.floor(r() * 16),
      summary: `[现场合成流] ${pt.name}非白名单通道出现 ${grp} 人紧密围聚持续 ${dur} 秒，请人工确认通行秩序。`,
      sceneHint: `${grp}人围聚 ${dur}s · 待复核`,
    };
  },
  '#06': (r, pt) => {
    const conf = 76 + Math.floor(r() * 20);
    return {
      severity: conf >= 86 ? 'high' : 'medium',
      confidence: conf,
      summary: `[现场合成流] ${pt.name}检出细长高反光条状轮廓（金属特征参考 ${conf}%），请人工局部放大甄别。`,
      sceneHint: `高反光长条物 ${conf}% · 待人工甄别`,
    };
  },
  '#07': (r, pt) => {
    const sim = 78 + Math.floor(r() * 18);
    const colors = ['酒红外套+黑包', '深蓝风衣+卡其包', '明黄夹克+深色裤', '翠绿上衣+拉杆箱'];
    const tag = colors[Math.floor(r() * colors.length)];
    return {
      severity: 'medium',
      confidence: sim,
      summary: `[现场合成流] ${pt.name}跨镜外观线索匹配「${tag}」（纯衣着外观 ${sim}%，已遮头22%），待人工核对。`,
      sceneHint: `跨镜外观 ${sim}% · 无身份比对`,
    };
  },
  '#08': (r, pt) => {
    const cov = 85 + Math.floor(r() * 12);
    return {
      severity: 'medium',
      confidence: cov,
      summary: `[现场合成流] ${pt.name}进入时段内检出高遮挡率(${cov}%)或超大件携行轮廓，仅作人工审慎关注提示。`,
      sceneHint: `遮挡/大件特征 · 审慎关注待复核`,
    };
  },
  '#09': (r, pt) => {
    const hits = 1 + Math.floor(r() * 4);
    return {
      severity: 'low',
      confidence: 81 + Math.floor(r() * 14),
      summary: `[现场合成流] ${pt.name}自然语言外观筛图命中 ${hits} 条关联线索（纯衣着与物品条件），待人工查验。`,
      sceneHint: `语义筛图命中 ${hits} 条 · 待复核`,
    };
  },
};

const SEV_WEIGHT = { high: 16, medium: 9, low: 4 };
const STATUS_FACTOR = { pending: 1.0, confirmed: 0.72, false_positive: 0.0, resolved: 0.08 };
const CAT_PRIORITY_BONUS = { '#03': 18, '#04': 16, '#06': 15, '#01': 12, '#02': 10, '#05': 9, '#08': 7, '#07': 6, '#09': 4 };

export function computeDynamicRisk(state) {
  const alerts = state.alerts || [];
  const points = state.points || [];
  const activeAlerts = alerts.filter((a) => a.status === 'pending' || a.status === 'confirmed');

  // 按点位聚合风险负荷
  const pointScoreMap = new Map(points.map((p) => [p.id, { pointId: p.id, pointName: p.name, zone: p.zone, activeCount: 0, riskScore: 0 }]));
  let rawWeighted = 0;

  const scoredQueue = [];
  for (const a of alerts) {
    const sevW = SEV_WEIGHT[a.severity] || 8;
    const stF = STATUS_FACTOR[a.status] ?? 0.5;
    const contrib = sevW * stF;
    rawWeighted += contrib;

    const pEntry = pointScoreMap.get(a.pointId);
    if (pEntry) {
      if (a.status === 'pending' || a.status === 'confirmed') pEntry.activeCount += 1;
      pEntry.riskScore += contrib;
    }

    if (a.status === 'pending' || a.status === 'confirmed') {
      const catBonus = CAT_PRIORITY_BONUS[a.categoryCode] || 5;
      const statusBonus = a.status === 'pending' ? 14 : 6;
      const priorityScore = Math.min(100, Math.round(sevW * 3 + catBonus + statusBonus));
      scoredQueue.push({
        id: a.id,
        categoryCode: a.categoryCode,
        categoryName: a.categoryName,
        pointId: a.pointId,
        pointName: a.pointName,
        severity: a.severity,
        status: a.status,
        priorityScore,
        summary: a.summary,
      });
    }
  }

  // 归一化街区综合风险指数 0..100（18条基线约为 58-68，新注入高危事件实时抬升）
  const districtRiskIndex = Math.min(100, Math.round(100 * (1 - Math.exp(-rawWeighted / 135))));
  const riskLevel = districtRiskIndex >= 80
    ? { code: 'critical', label: '红色 · 高度关注' }
    : districtRiskIndex >= 62
      ? { code: 'high', label: '橙色 · 重点巡防' }
      : districtRiskIndex >= 40
        ? { code: 'elevated', label: '黄色 · 常态加强' }
        : { code: 'low', label: '蓝色 · 平稳有序' };

  scoredQueue.sort((a, b) => b.priorityScore - a.priorityScore);
  const pointHeat = [...pointScoreMap.values()]
    .map((p) => ({ ...p, riskScore: Math.round(p.riskScore) }))
    .sort((a, b) => b.riskScore - a.riskScore);

  // 以样例的最新采集时间为锚点，对比相邻两个 15 分钟窗口。
  const times = alerts.map(a => Date.parse(a.createdAt)).filter(Number.isFinite);
  const last = times.reduce((v,t) => Math.max(v,t), 0);
  const counts = [0,0];
  for (const t of times) {
    const i = Math.floor((last - t) / 900000);
    if (i < 2) counts[i]++;
  }
  const change = counts[0] - counts[1];
  const trend = `相邻 15 分钟新增提示${change === 0 ? '持平' : (change > 0 ? '增加' : '减少') + Math.abs(change) + ' 条'}`;
  const pendingRatio = alerts.length ? +(alerts.filter((a) => a.status === 'pending').length / alerts.length * 100).toFixed(1) : 0;

  return {
    districtRiskIndex,
    riskLevel,
    totalAlerts: alerts.length,
    activeAlertsCount: activeAlerts.length,
    pendingRatioPct: pendingRatio,
    trendDirection: trend,
    topPriorityQueue: scoredQueue.slice(0, 3),
    hotPoints: pointHeat.slice(0, 3),
  };
}

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('请求体必须为 JSON 对象'), { status: 400, statusCode: 400 });
  }
  const unknown = Object.keys(body).filter((k) => !ALLOWED_KEYS.has(k));
  if (unknown.length > 0) {
    throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或未知字段：${unknown.join(', ')}`), { status: 400, statusCode: 400 });
  }
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或对象字段：${k}`), { status: 400, statusCode: 400 });
    }
    if (typeof v === 'string' && v.length > MAX_STRING_LEN) {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或超长字符串字段（${k} 超过 ${MAX_STRING_LEN} 字符）`), { status: 400, statusCode: 400 });
    }
  }
  if (body.severity !== undefined && body.severity !== null && body.severity !== '' && !ALLOWED_SEVERITIES.includes(body.severity)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 severity：${ALLOWED_SEVERITIES.join('/')}`), { status: 400, statusCode: 400 });
  }
}

export function runLiveSynth(body = {}, store) {
  validateInput(body);

  const t0 = performance.now();
  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const r = makeRng(seed);
  const beforeState = store.getState();
  const beforeRisk = computeDynamicRisk(beforeState);

  const cats = beforeState.categories || [];
  const pts = beforeState.points || [];
  const rawCat = String(body.categoryCode || '').trim();
  const cat = rawCat
    ? cats.find((c) => c.code === rawCat || c.code === `#0${rawCat.replace(/^#?0?/, '')}`)
    : cats[Math.floor(r() * cats.length)];
  if (!cat) throw Object.assign(new Error(`未知分类编号: ${rawCat}`), { statusCode: 400 });

  const rawPt = String(body.pointId || '').trim();
  const pt = rawPt
    ? pts.find((p) => p.id === rawPt)
    : pts[Math.floor(r() * pts.length)];
  if (!pt) throw Object.assign(new Error(`未知点位编号: ${rawPt}`), { statusCode: 400 });

  const builder = SCENARIO_BUILDERS[cat.code] || SCENARIO_BUILDERS['#01'];
  const built = builder(r, pt);
  const severity = ['high', 'medium', 'low'].includes(body.severity) ? body.severity : built.severity;

  const alert = store.ingestAlert({
    categoryCode: cat.code,
    pointId: pt.id,
    severity,
    confidence: built.confidence,
    summary: built.summary,
    sceneHint: built.sceneHint,
    sourceModule: `${cat.code} 现场合成压测流`,
    externalId: `LIVE-${seed}`,
  }, { syntheticScene: true });

  // 限制带 [现场合成流] 标记的模拟告警最多保留最近 30 条，绝不影响种子告警与人工处置记录
  const prunedLiveSynthCount = typeof store.pruneLiveSynthAlerts === 'function'
    ? store.pruneLiveSynthAlerts(MAX_LIVE_SYNTH_ALERTS)
    : 0;

  const afterState = store.getState();
  const afterRisk = computeDynamicRisk(afterState);
  const svgStr = renderShotSvg(alert, pt);
  const imageSha256 = crypto.createHash('sha256').update(svgStr).digest('hex').slice(0, 16);
  const imageDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgStr, 'utf8').toString('base64')}`;
  const elapsedMs = +(performance.now() - t0).toFixed(1);

  return {
    ok: true,
    seed,
    params: { categoryCode: cat.code, pointId: pt.id, severity },
    elapsedMs,
    imageSha256,
    imageDataUrl,
    alert,
    riskAnalytics: {
      beforeRiskIndex: beforeRisk.districtRiskIndex,
      afterRiskIndex: afterRisk.districtRiskIndex,
      riskDelta: afterRisk.districtRiskIndex - beforeRisk.districtRiskIndex,
      prunedLiveSynthCount,
      ...afterRisk,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成多维模拟告警流注入与动态风险重算，绝无真实监控或身份信息。',
  };
}
