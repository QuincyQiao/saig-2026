// 内置图使用合成引擎。现场照片默认多尺度检测，手动切片与降级保留系统视觉引擎。
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decodePNG, isPNG, isJPEG, readPNGText, imageSize } from './png.mjs';
import { detectSynthetic, SYNTH_ENGINE } from './synth-detector.mjs';
import { sanitizeBoxes, scanForFaceApi, RedlineError } from './redline.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VISION_BIN = process.env.VISION_BIN || path.join(ROOT, 'vision', 'detect');
const VISION_SRC = path.join(ROOT, 'vision', 'detect.swift');


let photos = null;
export const ENGINE_LABEL = {
  'local_body_multiscale': '本机多尺度人体计数',
  'local_crowd_multiscale': '本机多尺度人群计数（非商业研究）',
  'apple-vision': 'Apple Vision 在线模拟（VNDetectHumanRectanglesRequest · 全图+2×2重叠切片+NMS）',
  [SYNTH_ENGINE]: '合成样本校准检测器（纯 JS · 仅适用于内置合成样本）',
};

let cachedStatus = null;

/** Vision 引擎状态：源码红线自检 + 二进制存在 + 运行自检 */
export function visionStatus({ refresh = false } = {}) {
  if (cachedStatus && !refresh) return cachedStatus;
  const st = { photoModel: Boolean(photos), available: false, binary: path.relative(ROOT, VISION_BIN), reason: '' };
  const faceHits = fs.existsSync(VISION_SRC) ? scanForFaceApi(ROOT, ['vision'], []) : [];
  if (faceHits.length) {
    st.reason = '红线拦截：vision 源码出现人脸相关接口，拒绝调用';
    st.blocked = true;
  } else if (process.platform !== 'darwin') {
    st.reason = '当前系统非 macOS，Apple Vision 不可用';
  } else if (!fs.existsSync(VISION_BIN)) {
    st.reason = '未编译 vision/detect 二进制：请在宿主执行 bash vision/build.sh';
  } else {
    const r = spawnSync(VISION_BIN, ['--selftest'], { timeout: 8000, encoding: 'utf8' });
    try {
      const j = JSON.parse(r.stdout.trim());
      // --selftest 只创建请求；模型加载和推理权限须通过内置合成图实际验证。
      const sample = path.join(ROOT, 'samples', 'bagong_01_sparse_06.png');
      const probe = j.ok && spawnSync(VISION_BIN, ['--tiles', '0', sample], { timeout: 8000, encoding: 'utf8' });
      if (probe && probe.status === 0 && JSON.parse(probe.stdout).ok) {
        st.available = true; st.revision = j.revision; st.reason = 'Apple Vision 就绪';
      } else st.reason = '本机 Vision 模型未通过推理自检，使用合成样例引擎';
    } catch {
      st.reason = `自检失败（可能受沙盒限制）：${(r.stderr || r.error?.message || '').slice(0, 200)}`;
    }
  }
  cachedStatus = st;
  return st;
}

/** 调用 Vision 二进制（图片字节经 stdin 传入，不落盘） */
export function runVision(buf, { tiles = 2, mode = 'upper', timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(VISION_BIN, ['--tiles', String(tiles), '--mode', mode, '-'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Vision 推理超时')); }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const j = JSON.parse(out.trim());
        if (!j.ok) return reject(new Error(j.error || 'Vision 推理失败'));
        resolve(j);
      } catch { reject(new Error(`Vision 输出无法解析：${err.slice(0, 200)}`)); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(buf);
  });
}

export function isSyntheticSample(buf) {
  if (!isPNG(buf)) return false;
  const meta = readPNGText(buf);
  return String(meta.Generator || '').startsWith('pingan-crowd-synth') && meta.AIGC === 'true';
}

/**
 * 统一检测入口
 * @param {Buffer} buf 图片字节（PNG/JPEG）
 * @param {{engine?:'auto'|'vision'|'synthetic', tiles?:number, mode?:'upper'|'full'}} opt
 */
export async function detectImage(buf, opt = {}) {
  const t0 = performance.now();
  const want = opt.engine || 'auto';
  if (!Buffer.isBuffer(buf) || buf.length < 16) throw Object.assign(new Error('图片数据为空'), { status: 400 });
  if (!isPNG(buf) && !isJPEG(buf)) throw Object.assign(new Error('仅支持 PNG / JPEG 图片'), { status: 400 });
  const synthetic = isSyntheticSample(buf);
  const useSynth = want === 'synthetic' || (want === 'auto' && synthetic);
  let vs = null;
  if (useSynth) {
    const faceHits = fs.existsSync(VISION_SRC) ? scanForFaceApi(ROOT, ['vision'], []) : [];
    if (faceHits.length) throw new RedlineError('红线拦截：vision 源码出现人脸相关接口，拒绝调用');
  } else {
    vs = visionStatus();
    if (vs.blocked) throw new RedlineError(vs.reason);
  }
  const size = imageSize(buf);
  let engine, raw, fallbackReason = null, width = size?.width, height = size?.height, inferMs, visionInfo = null;

  if (!useSynth && want === 'auto' && photos && !process.env.VISION_BIN &&
      opt.tiles === undefined && opt.mode !== 'full') {
    try {
      const result = await photos.analyze(buf);
      engine = result.engine;
      raw = result.boxes;
      width = result.width;
      height = result.height;
      inferMs = result.elapsedMs;
    } catch {
      fallbackReason = '本机多尺度检测暂不可用，尝试系统视觉引擎';
    }
  }
  if (!engine && !useSynth && vs.available) {
    try {
      const j = await runVision(buf, opt);
      engine = 'apple-vision'; raw = j.boxes; width = j.width; height = j.height; inferMs = j.elapsedMs;
      visionInfo = { regions: j.regions, rawDetections: j.rawDetections, mode: j.mode };
    } catch (e) {
      fallbackReason = `Apple Vision 调用失败：${e.message}`;
    }
  } else if (!engine && !useSynth) {
    fallbackReason = vs.reason;
  }
  if (!engine) {
    if (want === 'vision' || (!synthetic && photos && want === 'auto' && !process.env.VISION_BIN)) {
      throw Object.assign(new Error(fallbackReason || 'Apple Vision 不可用'), { status: 503 });
    }
    if (!isPNG(buf)) {
      throw Object.assign(new Error(`${fallbackReason}；JPEG 需 Apple Vision 引擎推理（请先 bash vision/build.sh）`), { status: 503 });
    }
    const img = decodePNG(buf);
    const t1 = performance.now();
    const r = detectSynthetic(img);
    engine = SYNTH_ENGINE; raw = r.boxes; width = img.width; height = img.height;
    inferMs = +(performance.now() - t1).toFixed(1);
    if (!synthetic && !fallbackReason) fallbackReason = '已手动指定合成样本检测器';
  }
  const boxes = sanitizeBoxes(raw);
  return {
    ok: true,
    engine,
    engineLabel: ENGINE_LABEL[engine],
    sourceType: synthetic ? 'synthetic-sample' : 'upload',
    syntheticSample: synthetic,
    width, height,
    count: boxes.length,
    boxes,
    inferMs,
    elapsedMs: +(performance.now() - t0).toFixed(1),
    fallbackReason,
    vision: visionInfo,
    warning: engine === SYNTH_ENGINE && !synthetic
      ? '当前图片非内置合成样本，合成校准检测器结果不代表真实照片准确率；请编译 Apple Vision 后重试'
      : null,
  };
}
