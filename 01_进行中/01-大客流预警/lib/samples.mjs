// 内置合成样本清单与生成（≥12 张，含精确 Ground Truth）
import fs from 'node:fs';
import path from 'node:path';
import { renderScene, toPNG, rng, samplePositions, separated, perspectiveScale } from './synth.mjs';

export const W = 1280, H = 720;

/** 默认出入口拌线（黎黄陂路出入口），自上而下穿越记为「进」 */
export const GATE_LINE = { a: [0.06, 0.64], b: [0.94, 0.64] };

const STATIC = [
  { id: 'bagong_01_sparse_06', scene: 'bagong', pointId: 'bagong', n: 6, seed: 101, density: '稀疏' },
  { id: 'bagong_02_light_12', scene: 'bagong', pointId: 'bagong', n: 12, seed: 102, density: '较少' },
  { id: 'bagong_03_medium_18', scene: 'bagong', pointId: 'bagong', n: 18, seed: 103, density: '中等' },
  { id: 'bagong_04_busy_24', scene: 'bagong', pointId: 'bagong', n: 24, seed: 104, density: '较多' },
  { id: 'bagong_05_crowded_32', scene: 'bagong', pointId: 'bagong', n: 32, seed: 105, density: '拥挤' },
  { id: 'bagong_06_dense_48', scene: 'bagong', pointId: 'bagong', n: 48, seed: 106, density: '极密' },
  { id: 'lihuangpi_01_sparse_06', scene: 'lihuangpi', pointId: 'lihuangpi', n: 6, seed: 201, density: '稀疏' },
  { id: 'lihuangpi_02_medium_18', scene: 'lihuangpi', pointId: 'lihuangpi', n: 18, seed: 202, density: '中等' },
  { id: 'lihuangpi_03_crowded_32', scene: 'lihuangpi', pointId: 'lihuangpi', n: 32, seed: 203, density: '拥挤' },
  { id: 'lihuangpi_04_dense_48', scene: 'lihuangpi', pointId: 'lihuangpi', n: 48, seed: 204, density: '极密' },
];

const GATE_FRAMES = 6;

/** 出入口序列帧：人员上下穿越拌线，按帧生成轨迹与精确进/出 GT */
function gateSequence(seed = 301) {
  const r = rng(seed);
  const lineY = GATE_LINE.a[1] * H;
  const tracks = [];
  const plan = [12, 3, 3, 3, 2, 3]; // 每帧新出现人数：首帧 12 人，之后陆续进入
  const posAt = (t, f) => {
    const k = f - t.start;
    const footY = t.y0 + t.vy * k;
    const s = perspectiveScale((footY - H * 0.3) / (H * 0.7));
    return { cx: t.x0 + t.vx * k, footY, s };
  };
  const inside = (p) => p.footY > H * 0.42 && p.footY < H * 0.97 && p.cx > W * 0.04 && p.cx < W * 0.96;
  for (let f = 0; f < GATE_FRAMES; f++) {
    let added = 0, guard = 0;
    while (added < plan[f] && guard++ < 50000) {
      const down = r() < 0.68; // 进多出少，形成净流入
      const vy = (down ? 1 : -1) * (16 + r() * 8);
      const remain = GATE_FRAMES - 1 - f;
      let y0 = H * (0.44 + r() * 0.5);
      if (remain > 0 && r() < 0.8) {
        // 让此人在后续某一帧穿越拌线（可控标注）
        const c = 1 + Math.floor(r() * remain);
        y0 = lineY - vy * (c - 0.5) + (r() - 0.5) * Math.abs(vy) * 0.5;
      }
      const t = {
        tid: `T${String(tracks.length + 1).padStart(3, '0')}`, start: f,
        x0: W * (0.06 + r() * 0.88), y0, vx: (r() - 0.5) * 6, vy,
      };
      let ok = true;
      for (let g = f; g < GATE_FRAMES && ok; g++) {
        const p = posAt(t, g);
        if (!inside(p)) { ok = false; break; }
        if (Math.abs(p.footY - lineY) < 7) { ok = false; break; }
        for (const o of tracks) {
          if (o.start > g) continue;
          const q = posAt(o, g);
          const dist = Math.hypot(p.cx - q.cx, p.footY - q.footY);
          if (!separated(p, q, 1.15) || dist < 70) { ok = false; break; }
        }
      }
      if (!ok) continue;
      tracks.push(t);
      added++;
    }
    if (added < plan[f]) throw new Error('序列帧生成失败');
  }
  const frames = [];
  let cumIn = 0, cumOut = 0;
  for (let f = 0; f < GATE_FRAMES; f++) {
    const people = tracks.filter((t) => t.start <= f).map((t) => ({ ...posAt(t, f), tid: t.tid }));
    let fin = 0, fout = 0;
    if (f > 0) {
      for (const t of tracks.filter((t) => t.start <= f - 1)) {
        const a = posAt(t, f - 1), b = posAt(t, f);
        if (a.footY < lineY && b.footY >= lineY) fin++;
        if (a.footY >= lineY && b.footY < lineY) fout++;
      }
    }
    cumIn += fin; cumOut += fout;
    frames.push({
      id: `gate_seq_${String(f + 1).padStart(2, '0')}`, scene: 'gate', pointId: 'gate', n: people.length,
      seed: seed + f, density: `序列帧 ${f + 1}/${GATE_FRAMES}`, people, frameIndex: f,
      gtFlow: { in: fin, out: fout, cumIn, cumOut },
    });
  }
  return frames;
}

export function buildSampleSpecs() {
  const specs = STATIC.map((s) => ({ ...s, people: samplePositions(s.n, W, H, rng(s.seed * 7919)) }));
  return [...specs, ...gateSequence()];
}

const SCENE_NAME = { bagong: '巴公房子广场（模拟）', lihuangpi: '黎黄陂路步行街口（模拟）', gate: '黎黄陂路出入口（模拟序列帧）' };

/** 生成全部样本 PNG 与 manifest.json */
export function generateSamples(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const specs = buildSampleSpecs();
  const items = [];
  for (const s of specs) {
    const rendered = renderScene({ scene: s.scene, people: s.people, seed: s.seed, width: W, height: H });
    const file = `${s.id}.png`;
    fs.writeFileSync(path.join(outDir, file), toPNG(rendered, { GroundTruthCount: String(s.n), SampleId: s.id }));
    items.push({
      id: s.id, file, scene: s.scene, sceneName: SCENE_NAME[s.scene], pointId: s.pointId,
      densityLabel: s.density, gtCount: s.n, width: W, height: H,
      gtBoxes: rendered.boxes,
      gtTrackIds: s.scene === 'gate' ? s.people.map((p) => p.tid) : undefined,
      frameIndex: s.frameIndex, gtFlow: s.gtFlow,
      aigc: true, aigcLabel: 'AI生成 · 合成示意图 · 非真实监控',
    });
  }
  const manifest = {
    note: '全部样本由 lib/synth.mjs 程序化合成：无真实监控画面、无真实人物肖像；画面左上角显式标识「AI生成 · 合成示意图」，PNG iTXt 元数据含隐式标识。',
    scope: '平安街区 · 公开模拟版 · 仅使用合成样例',
    gateLine: GATE_LINE, frameSize: { width: W, height: H }, items,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return manifest;
}
