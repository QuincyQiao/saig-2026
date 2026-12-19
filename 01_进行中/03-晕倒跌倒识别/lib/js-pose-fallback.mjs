import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { decodePNG } from './png-codec.mjs';

function clamp(v, lo, hi) {
  return Math.min(Math.max(v, lo), hi);
}
function round2(v) {
  return Math.round(v * 100) / 100;
}
function round4(v) {
  return Math.round(v * 10000) / 10000;
}

/**
 * Pure-JS 100% offline contour / pixel principal-axis pose fallback engine.
 * Used only when the native Apple Vision binary (vision/pose) is not compiled or unavailable.
 * Strictly zero face/identity detection, zero external dependencies.
 */
export function analyzeImageJSFallback(imagePath) {
  const t0 = performance.now();
  try {
    const buf = fs.readFileSync(imagePath);
    const { width: origW, height: origH, rgba: origRgba } = decodePNG(buf);

    // Downsample to <= 320px wide for fast <30ms analysis
    const maxSide = 320;
    const scale = Math.min(1, maxSide / Math.max(origW, origH));
    const w = Math.max(32, Math.round(origW * scale));
    const h = Math.max(32, Math.round(origH * scale));
    const rgba = new Uint8Array(w * h * 4);

    for (let y = 0; y < h; y++) {
      const sy = Math.min(origH - 1, Math.floor(y / scale));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(origW - 1, Math.floor(x / scale));
        const di = (y * w + x) * 4;
        const si = (sy * origW + sx) * 4;
        rgba[di] = origRgba[si];
        rgba[di + 1] = origRgba[si + 1];
        rgba[di + 2] = origRgba[si + 2];
        rgba[di + 3] = origRgba[si + 3];
      }
    }

    const yStart = Math.floor(h * 0.08);
    const yEnd = Math.floor(h * 0.90);
    const marginX = Math.max(4, Math.floor(w * 0.04));
    const fgMask = new Uint8Array(w * h);

    for (let y = yStart; y < yEnd; y++) {
      let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
      for (let x = 0; x < marginX; x++) {
        const i1 = (y * w + x) * 4;
        const i2 = (y * w + (w - 1 - x)) * 4;
        rSum += rgba[i1] + rgba[i2];
        gSum += rgba[i1 + 1] + rgba[i2 + 1];
        bSum += rgba[i1 + 2] + rgba[i2 + 2];
        cnt += 2;
      }
      const bgR = rSum / cnt;
      const bgG = gSum / cnt;
      const bgB = bSum / cnt;

      for (let x = marginX; x < w - marginX; x++) {
        const idx = (y * w + x) * 4;
        const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        const dr = r - bgR, dg = g - bgG, db = b - bgB;
        const diff = Math.sqrt(dr * dr + dg * dg + db * db);
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 1 ? (maxC - minC) / maxC : 0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        const isBenchWood = (r > 110 && r < 185 && g > 70 && g < 135 && b > 35 && b < 95 && (r - b) > 45 && (r - g) > 20 && (r - g) < 62);
        if (!isBenchWood && (diff > 36 || (diff > 24 && sat > 0.22) || (diff > 28 && lum < 85))) {
          fgMask[y * w + x] = 1;
        }
      }
    }

    // 3x3 morphological opening
    const eroded = new Uint8Array(w * h);
    for (let y = yStart + 1; y < yEnd - 1; y++) {
      for (let x = marginX + 1; x < w - marginX - 1; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += fgMask[(y + dy) * w + (x + dx)];
          }
        }
        if (sum >= 6) eroded[y * w + x] = 1;
      }
    }
    const cleaned = new Uint8Array(w * h);
    for (let y = yStart + 1; y < yEnd - 1; y++) {
      for (let x = marginX + 1; x < w - marginX - 1; x++) {
        if (eroded[y * w + x] === 1) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              cleaned[(y + dy) * w + (x + dx)] = 1;
            }
          }
        }
      }
    }

    // Largest connected component
    const visited = new Uint8Array(w * h);
    let bestPixels = [];
    const queue = new Int32Array(w * h * 2);

    for (let y = yStart; y < yEnd; y++) {
      for (let x = marginX; x < w - marginX; x++) {
        const pIdx = y * w + x;
        if (cleaned[pIdx] === 1 && visited[pIdx] === 0) {
          visited[pIdx] = 1;
          let head = 0, tail = 0;
          queue[tail++] = x;
          queue[tail++] = y;
          const comp = [];
          while (head < tail) {
            const cx = queue[head++];
            const cy = queue[head++];
            comp.push([cx, cy]);
            const dirs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
            for (let d = 0; d < 4; d++) {
              const nx = dirs[d][0], ny = dirs[d][1];
              if (nx >= marginX && nx < w - marginX && ny >= yStart && ny < yEnd) {
                const nIdx = ny * w + nx;
                if (cleaned[nIdx] === 1 && visited[nIdx] === 0) {
                  visited[nIdx] = 1;
                  queue[tail++] = nx;
                  queue[tail++] = ny;
                }
              }
            }
          }
          if (comp.length > bestPixels.length) bestPixels = comp;
        }
      }
    }

    const elapsedMs = round2(performance.now() - t0);
    if (bestPixels.length < 60) {
      return {
        ok: true,
        engine: 'js_offline_fallback',
        imagePath,
        imageWidth: origW,
        imageHeight: origH,
        inferenceMs: elapsedMs,
        offlineOnly: true,
        faceApiUsed: false,
        faceLandmarksFiltered: true,
        jointWhitelistCount: 14,
        personCount: 0,
        isFallSuspected: false,
        primaryPostureClass: 'no_person',
        primaryPostureLabel: '未检测到明显人体目标',
        advisoryNotice: '正常动作参考（持续监测中）',
        persons: [],
        error: null
      };
    }

    let minX = w, minY = h, maxX = 0, maxY = 0;
    let sumX = 0, sumY = 0;
    for (let i = 0; i < bestPixels.length; i++) {
      const [x, y] = bestPixels[i];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumX += x; sumY += y;
    }

    const n = bestPixels.length;
    const cx = sumX / n, cy = sumY / n;
    let mxx = 0, myy = 0, mxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = bestPixels[i][0] - cx;
      const dy = bestPixels[i][1] - cy;
      mxx += dx * dx; myy += dy * dy; mxy += dx * dy;
    }
    mxx /= n; myy /= n; mxy /= n;

    const trace = mxx + myy;
    const disc = Math.sqrt(Math.max((mxx - myy) * (mxx - myy) + 4 * mxy * mxy, 0));
    const lam1 = Math.max((trace + disc) * 0.5, 1e-4);
    const lam2 = Math.max((trace - disc) * 0.5, 1e-4);
    const elongation = Math.sqrt(lam1 / lam2);

    const theta = 0.5 * Math.atan2(2 * mxy, mxx - myy);
    let principalDeg = Math.abs(theta * 180 / Math.PI);
    if (principalDeg > 90) principalDeg = 180 - principalDeg;

    const bw = Math.max(maxX - minX + 1, 1);
    const bh = Math.max(maxY - minY + 1, 1);
    const aspectRatio = bw / bh;
    const lowBandY = minY + bh * 0.72;
    let bottomMinX = w, bottomMaxX = 0, bottomCnt = 0;
    let jxSum = 0, jySum = 0, jCnt = 0;
    let txSum = 0, tySum = 0, tCnt = 0;

    for (let i = 0; i < n; i++) {
      const [x, y] = bestPixels[i];
      if (y >= lowBandY) {
        if (x < bottomMinX) bottomMinX = x;
        if (x > bottomMaxX) bottomMaxX = x;
        bottomCnt++;
      }
      const idx = (y * w + x) * 4;
      const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 1 ? (maxC - minC) / maxC : 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (sat > 0.28 && lum > 75) {
        jxSum += x; jySum += y; jCnt++;
      } else if (lum <= 95) {
        txSum += x; tySum += y; tCnt++;
      }
    }

    let torsoAngleDeg = principalDeg;
    if (jCnt >= 18 && tCnt >= 18) {
      const jx = jxSum / jCnt, jy = jySum / jCnt;
      const tx = txSum / tCnt, ty = tySum / tCnt;
      const colorAxisDeg = Math.atan2(Math.abs(ty - jy), Math.abs(jx - tx)) * 180 / Math.PI;
      torsoAngleDeg = 0.55 * principalDeg + 0.45 * colorAxisDeg;
    }

    const shoulderHipHeightRatio = Math.sin(torsoAngleDeg * Math.PI / 180);
    const relHeight = bh / h;
    const centerYNorm = cy / h;
    const bottomSpanRatio = bottomCnt > 0 ? (bottomMaxX - bottomMinX + 1) / bw : 0.5;
    const hipRelHeight = clamp(1 - centerYNorm, 0, 1);
    const groundProximity = clamp((centerYNorm - 0.35) / 0.50, 0, 1);
    const isCompactVertical = aspectRatio < 1.18 && relHeight >= 0.28;
    const hipAboveAnkleRatio = clamp((1 / Math.max(aspectRatio, 0.35)) * (torsoAngleDeg / 65), 0.05, 1.8);

    let estKneeFlexion = 105;
    let estHipFlexion = 95;
    if (aspectRatio >= 1.30 && torsoAngleDeg <= 35) {
      estKneeFlexion = 158; estHipFlexion = 160;
    } else if (relHeight >= 0.48 && aspectRatio <= 0.72) {
      estKneeFlexion = 168; estHipFlexion = 172;
    } else if (aspectRatio >= 0.65 && aspectRatio <= 1.18 && relHeight < 0.48) {
      estKneeFlexion = 78; estHipFlexion = 82;
    }

    const isFall = (
      (aspectRatio >= 1.32 && torsoAngleDeg <= 34) ||
      (aspectRatio >= 1.18 && principalDeg <= 26 && torsoAngleDeg <= 30 && bottomSpanRatio >= 0.58)
    ) && !isCompactVertical;

    const dirX = Math.cos(theta), dirY = Math.sin(theta);
    const halfSpan = Math.sqrt(lam1) * 1.85;
    let sign = 1;
    if (jCnt >= 15 && tCnt >= 15) {
      const dot = (jxSum / jCnt - cx) * dirX + (jySum / jCnt - cy) * dirY;
      sign = dot >= 0 ? 1 : -1;
    } else if (dirY > 0) {
      sign = -1;
    }
    const ux = dirX * sign, uy = dirY * sign;
    const px = -uy, py = ux;
    const latSpan = Math.sqrt(lam2) * 0.65;

    const mkPt = (name, along, across) => ({
      name,
      x: round4(clamp((cx + ux * along * halfSpan + px * across * latSpan) / w, 0.01, 0.99)),
      y: round4(clamp((cy + uy * along * halfSpan + py * across * latSpan) / h, 0.01, 0.99)),
      confidence: 0.72
    });

    const keypoints = [
      mkPt('neck', 0.68, 0),
      mkPt('left_shoulder', 0.56, -0.55),
      mkPt('right_shoulder', 0.56, 0.55),
      mkPt('left_elbow', 0.34, -0.82),
      mkPt('right_elbow', 0.34, 0.82),
      mkPt('left_wrist', 0.14, -0.90),
      mkPt('right_wrist', 0.14, 0.90),
      mkPt('root', 0, 0),
      mkPt('left_hip', -0.05, -0.40),
      mkPt('right_hip', -0.05, 0.40),
      mkPt('left_knee', -0.45, -0.42),
      mkPt('right_knee', -0.45, 0.42),
      mkPt('left_ankle', -0.86, -0.35),
      mkPt('right_ankle', -0.86, 0.35)
    ];

    let postureClass = 'bending_or_shoelace';
    let postureLabel = '弯腰/蹲姿/系鞋带';
    let reason = `上身前倾（${round2(torsoAngleDeg)}°）但保持垂直轮廓支撑（宽高比 ${round2(aspectRatio)}），排除倒地`;

    if (isFall) {
      postureClass = 'fall_suspected';
      postureLabel = '疑似倒地/晕倒';
      reason = `轮廓主轴倾角 ${round2(torsoAngleDeg)}°（近似水平贴地），外接框宽高比 ${round2(aspectRatio)}，肩髋高差比 ${round2(shoulderHipHeightRatio)}，无直立下肢支撑`;
    } else if (relHeight >= 0.46 && aspectRatio <= 0.72 && torsoAngleDeg >= 58) {
      postureClass = 'standing_walking';
      postureLabel = '正常站立/行走';
      reason = `主轴直立（${round2(torsoAngleDeg)}°），宽高比 ${round2(aspectRatio)}，属正常站立或行走`;
    } else if (aspectRatio <= 1.15 && torsoAngleDeg >= 44) {
      postureClass = 'sitting';
      postureLabel = '座椅坐姿/下蹲';
      reason = `主轴倾角 ${round2(torsoAngleDeg)}°、轮廓紧凑（宽高比 ${round2(aspectRatio)}），属坐姿或正常下蹲`;
    }

    const detConf = isFall
      ? clamp(0.76 + Math.min(aspectRatio - 1.1, 1) * 0.14, 0.75, 0.95)
      : clamp(0.80 + Math.min(torsoAngleDeg / 90, 1) * 0.14, 0.78, 0.95);

    const person = {
      personId: 'PERSON-01',
      source: 'js_offline_fallback',
      isFallSuspected: isFall,
      postureClass,
      postureLabel,
      advisoryStatus: isFall ? '救助提醒 · 待人工复核' : '正常动作参考',
      confidence: round4(detConf),
      reason,
      bbox: {
        x: round4(minX / w),
        y: round4(minY / h),
        width: round4(bw / w),
        height: round4(bh / h)
      },
      metrics: {
        torsoAngleDeg: round2(torsoAngleDeg),
        shoulderHipHeightRatio: round2(shoulderHipHeightRatio),
        bboxAspectRatio: round2(aspectRatio),
        hipRelativeHeight: round2(hipRelHeight),
        hipAboveAnkleRatio: round2(hipAboveAnkleRatio),
        kneeFlexionDeg: round2(estKneeFlexion),
        hipFlexionDeg: round2(estHipFlexion),
        principalAxisAngleDeg: round2(principalDeg),
        elongationRatio: round2(elongation),
        groundProximity: round2(groundProximity)
      },
      keypoints,
      validJointCount: keypoints.length
    };

    return {
      ok: true,
      engine: 'js_offline_fallback',
      imagePath,
      imageWidth: origW,
      imageHeight: origH,
      inferenceMs: round2(performance.now() - t0),
      offlineOnly: true,
      faceApiUsed: false,
      faceLandmarksFiltered: true,
      jointWhitelistCount: 14,
      personCount: 1,
      isFallSuspected: isFall,
      primaryPostureClass: postureClass,
      primaryPostureLabel: postureLabel,
      advisoryNotice: isFall ? '救助提醒 · 待人工复核（系统不自动定性、不自动处置）' : '正常动作参考（持续监测中）',
      persons: [person],
      error: null
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'js_offline_fallback',
      imagePath,
      imageWidth: 0,
      imageHeight: 0,
      inferenceMs: round2(performance.now() - t0),
      offlineOnly: true,
      faceApiUsed: false,
      faceLandmarksFiltered: true,
      jointWhitelistCount: 14,
      personCount: 0,
      isFallSuspected: false,
      primaryPostureClass: 'error',
      primaryPostureLabel: '图片解析失败（请先编译 vision/pose 或上传 PNG 图片）',
      advisoryNotice: '仅作救助提醒 · 待人工复核',
      persons: [],
      error: String(err.message || err)
    };
  }
}
