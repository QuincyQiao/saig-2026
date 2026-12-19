// 现场随机合成压测引擎（纯数值参数 -> 现场绘制 PNG -> 仅送纯像素字节入检测器 -> 核验）
import crypto from 'node:crypto';
import { renderScene, toPNG, samplePositions, rng } from './synth.mjs';
import { detectImage } from './engine.mjs';
import { assertNoIdentity } from './redline.mjs';
import { analyzeFrame, levelMeta, REVIEW_LABEL } from '../public/js/core.mjs';

const ALLOWED_KEYS = new Set(['seed', 'scenario', 'count', 'scene']);
const MAX_STRING_LEN = 64;
const SCENES = ['bagong', 'lihuangpi', 'gate'];
const SCENARIOS = ['normal', 'crowded', 'congested'];
const SCENARIO_RANGES = {
  normal: [8, 18],
  crowded: [25, 38],
  congested: [44, 58],
};

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('请求体必须为 JSON 对象'), { status: 400 });
  }
  const unknown = Object.keys(body).filter((k) => !ALLOWED_KEYS.has(k));
  if (unknown.length > 0) {
    throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或未知字段：${unknown.join(', ')}`), { status: 400 });
  }
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或对象字段：${k}`), { status: 400 });
    }
    if (typeof v === 'string' && v.length > MAX_STRING_LEN) {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或超长字符串字段（${k} 超过 ${MAX_STRING_LEN} 字符）`), { status: 400 });
    }
  }
  if (body.scenario !== undefined && body.scenario !== null && body.scenario !== '' && !SCENARIOS.includes(body.scenario)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 scenario：${SCENARIOS.join('/')}`), { status: 400 });
  }
  if (body.scene !== undefined && body.scene !== null && body.scene !== '' && !SCENES.includes(body.scene)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 scene：${SCENES.join('/')}`), { status: 400 });
  }
}

export async function runLiveSynth(body = {}, svc = null) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const r = rng(seed);
  const scenario = ['normal', 'crowded', 'congested'].includes(body.scenario)
    ? body.scenario
    : (['normal', 'crowded', 'congested'][Math.floor(r() * 3)]);
  const [lo, hi] = SCENARIO_RANGES[scenario];
  const defaultCount = lo + Math.floor(r() * (hi - lo + 1));
  const targetCount = clampInt(body.count, 5, 65, defaultCount);
  const scene = SCENES.includes(body.scene) ? body.scene : SCENES[seed % 2]; // bagong or lihuangpi

  const W = 1280;
  const H = 720;
  let people = [];
  let attemptCount = targetCount;
  while (attemptCount >= 5) {
    try {
      people = samplePositions(attemptCount, W, H, rng(seed + 17));
      break;
    } catch {
      attemptCount -= 2;
    }
  }

  const synthStart = performance.now();
  const rendered = renderScene({ scene, people, seed, width: W, height: H });
  const pngBuf = toPNG(rendered, {
    LiveSynth: 'true',
    LiveSynthSeed: String(seed),
    LiveSynthBanner: 'AI现场程序化合成·非真实监控',
  });
  const synthMs = +(performance.now() - synthStart).toFixed(1);
  const imageSha256 = crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 16);

  // 严格只把 PNG 字节流送入像素检测器，绝不传递任何真值坐标/人数
  const detStart = performance.now();
  const detection = await detectImage(pngBuf, { engine: 'synthetic' });
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  const point = svc?.points?.[scene] || {
    id: scene,
    name: scene === 'bagong' ? '巴公房子广场（现场合成）' : '黎黄陂路步行街口（现场合成）',
    frameAreaM2: 110,
    rois: [{ id: 'roi-1', name: '核心监测区', polygon: [[0.02, 0.40], [0.98, 0.40], [0.98, 0.995], [0.02, 0.995]], areaM2: 60 }],
    lines: [],
  };
  const thresholds = svc?.thresholds || {
    yellow: { count: 18, density: 0.28 },
    orange: { count: 30, density: 0.48 },
    red: { count: 44, density: 0.7 },
  };
  const analysis = analyzeFrame(detection.boxes, point, thresholds);
  const generatedCount = people.length;
  const detectedCount = detection.count;
  const absError = Math.abs(detectedCount - generatedCount);
  const errorRate = generatedCount ? +(absError / generatedCount).toFixed(4) : 0;

  return assertNoIdentity({
    ok: true,
    seed,
    params: { count: generatedCount, requestedCount: targetCount, scenario, scene },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    detection,
    analysis: { ...analysis, levelText: levelMeta(analysis.level).text },
    label: REVIEW_LABEL,
    hiddenTruthCheck: {
      generatedCount,
      detectedCount,
      absError,
      errorRate,
      accuracyPct: +((1 - errorRate) * 100).toFixed(1),
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；检测结果由像素连通域算法实时推理得出。',
  });
}
