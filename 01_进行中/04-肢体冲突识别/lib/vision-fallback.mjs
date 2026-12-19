import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { decodePNG } from './png-codec.mjs';

function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
function round2(v) { return Math.round(v * 100) / 100; }
function round4(v) { return Math.round(v * 10000) / 10000; }
function distPt(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function rgbToHueSatLum(r, g, b) {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const delta = maxC - minC;
  const sat = maxC > 1 ? delta / maxC : 0;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  let hue = 0;
  if (delta > 1) {
    if (maxC === r) hue = 60 * (((g - b) / delta) % 6);
    else if (maxC === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
    if (hue < 0) hue += 360;
  }
  return { hue, sat, lum };
}

function pointToSegmentDist(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return distPt(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function bboxIoU(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 1e-4 ? inter / union : 0;
}

function buildInternalPerson(id, ptsPx, kpOut, imgW, imgH) {
  const ls = ptsPx.left_shoulder;
  const rs = ptsPx.right_shoulder;
  const sh = { x: (ls.x + rs.x) * 0.5, y: (ls.y + rs.y) * 0.5 };
  const hp = ptsPx.root;
  const torsoCenter = { x: (sh.x + hp.x) * 0.5, y: (sh.y + hp.y) * 0.5 };
  const torsoLen = Math.max(distPt(sh, hp), imgH * 0.08);
  const torsoLeanDeg = Math.atan2(sh.x - hp.x, Math.max(hp.y - sh.y, 4)) * 180 / Math.PI;

  const lw = ptsPx.left_wrist;
  const rw = ptsPx.right_wrist;
  const leftArmExt = distPt(ls, lw) / torsoLen;
  const rightArmExt = distPt(rs, rw) / torsoLen;
  const armExtensionMax = Math.max(leftArmExt, rightArmExt);

  const extDiff = Math.abs(leftArmExt - rightArmExt);
  const heightDiff = Math.abs((ls.y - lw.y) / torsoLen - (rs.y - rw.y) / torsoLen);
  const armAsymmetry = clamp(extDiff * 0.65 + heightDiff * 0.55, 0, 2);

  const lElev = clamp((hp.y - lw.y) / torsoLen, 0, 1.8);
  const rElev = clamp((hp.y - rw.y) / torsoLen, 0, 1.8);
  const wristElevationRatio = Math.max(lElev, rElev);

  const la = ptsPx.left_ankle;
  const ra = ptsPx.right_ankle;
  const stanceWidthRatio = Math.abs(ra.x - la.x) / torsoLen;
  const highKickRatio = clamp((Math.max(la.y, ra.y) - Math.min(la.y, ra.y)) / torsoLen, 0, 1.5);

  let minX = imgW, minY = imgH, maxX = 0, maxY = 0;
  for (const p of Object.values(ptsPx)) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const padX = Math.max((maxX - minX) * 0.12, torsoLen * 0.18);
  const padY = Math.max((maxY - minY) * 0.10, torsoLen * 0.18);
  const bx1 = clamp(minX - padX, 0, imgW);
  const by1 = clamp(minY - padY, 0, imgH);
  const bx2 = clamp(maxX + padX, 0, imgW);
  const by2 = clamp(maxY + padY, 0, imgH);

  return {
    id,
    source: 'js_offline_fallback',
    pts: ptsPx,
    keypoints: kpOut,
    bboxPx: { x: bx1, y: by1, width: Math.max(bx2 - bx1, 2), height: Math.max(by2 - by1, 2) },
    imgW,
    imgH,
    torsoCenter,
    shoulderCenter: sh,
    hipCenter: hp,
    torsoLen,
    torsoLeanDeg,
    leftArmExt,
    rightArmExt,
    armExtensionMax,
    armAsymmetry,
    wristElevationRatio,
    stanceWidthRatio,
    highKickRatio
  };
}

function computePoseSyncScore(a, b) {
  const armVec = (p) => {
    const s = Math.max(p.torsoLen, 10);
    return [
      (p.pts.left_wrist.x - p.pts.left_shoulder.x) / s,
      (p.pts.left_wrist.y - p.pts.left_shoulder.y) / s,
      (p.pts.right_wrist.x - p.pts.right_shoulder.x) / s,
      (p.pts.right_wrist.y - p.pts.right_shoulder.y) / s
    ];
  };
  const va = armVec(a);
  const vb = armVec(b);
  let dot = 0, ma = 0, mb = 0;
  for (let i = 0; i < 4; i++) {
    dot += va[i] * vb[i];
    ma += va[i] * va[i];
    mb += vb[i] * vb[i];
  }
  const denom = Math.sqrt(ma) * Math.sqrt(mb);
  if (denom < 1e-4) return 0;
  const cosSim = clamp(dot / denom, -1, 1);
  const bothRaised = a.wristElevationRatio >= 0.72 && b.wristElevationRatio >= 0.72;
  const leanBonus = Math.abs(a.torsoLeanDeg - b.torsoLeanDeg) < 8 ? 1.0 : 0.75;
  if (!bothRaised) return clamp(cosSim * 45, 0, 45);
  return clamp(cosSim * 100 * leanBonus, 0, 100);
}

function evaluatePair(a, b) {
  const avgTorso = Math.max((a.torsoLen + b.torsoLen) * 0.5, 20);
  const torsoDistNorm = distPt(a.torsoCenter, b.torsoCenter) / avgTorso;
  const imgW = Math.max(a.imgW, 1);
  const imgH = Math.max(a.imgH, 1);

  let maxIntrusion = 0;
  let bestStrikeVec = null;

  const checkStrike = (attacker, target) => {
    const targetTop = target.pts.neck;
    const targetBot = target.torsoCenter;
    const limbs = [
      [attacker.pts.left_wrist, attacker.leftArmExt, false],
      [attacker.pts.right_wrist, attacker.rightArmExt, false],
      [attacker.pts.left_elbow, attacker.leftArmExt, true],
      [attacker.pts.right_elbow, attacker.rightArmExt, true]
    ];
    for (const [wPt, ext, isElbow] of limbs) {
      const wElev = (attacker.hipCenter.y - wPt.y) / Math.max(attacker.torsoLen, 10);
      const dToTarget = pointToSegmentDist(wPt, targetTop, targetBot) / avgTorso;
      const towardTarget = ((target.torsoCenter.x - attacker.torsoCenter.x) * (wPt.x - attacker.torsoCenter.x)) > 0;
      const aboveNeck = (targetTop.y - wPt.y) / avgTorso;
      const isHighFiveGap = aboveNeck > 0.22 && dToTarget > 0.50;
      const minExt = isElbow ? 0.36 : 0.42;

      if (towardTarget && ext >= minExt && wElev >= 0.58 && !isHighFiveGap) {
        const proxTerm = clamp((1.18 - dToTarget) / 0.88, 0, 1);
        const extTerm = clamp((ext - 0.34) / 0.66, 0, 1);
        const elevTerm = clamp((wElev - 0.48) / 0.55, 0, 1);
        const score = (proxTerm * 0.58 + extTerm * 0.25 + elevTerm * 0.17) * 100 * (isElbow ? 0.88 : 1.0);
        if (score > maxIntrusion) {
          maxIntrusion = score;
          bestStrikeVec = {
            fromPersonId: attacker.id,
            toPersonId: target.id,
            fromX: round4(wPt.x / imgW),
            fromY: round4(wPt.y / imgH),
            toX: round4(target.shoulderCenter.x / imgW),
            toY: round4(target.shoulderCenter.y / imgH),
            vectorType: 'strike_intrusion',
            label: '手腕突刺侵占'
          };
        }
      }
    }

    if (attacker.highKickRatio >= 0.42) {
      const kickFoot = attacker.pts.left_ankle.y < attacker.pts.right_ankle.y
        ? attacker.pts.left_ankle
        : attacker.pts.right_ankle;
      const dKick = pointToSegmentDist(kickFoot, target.shoulderCenter, target.hipCenter) / avgTorso;
      if (dKick < 1.08) {
        const kScore = clamp((1.18 - dKick) * 95, 0, 100);
        if (kScore > maxIntrusion) {
          maxIntrusion = kScore;
          bestStrikeVec = {
            fromPersonId: attacker.id,
            toPersonId: target.id,
            fromX: round4(kickFoot.x / imgW),
            fromY: round4(kickFoot.y / imgH),
            toX: round4(target.torsoCenter.x / imgW),
            toY: round4(target.torsoCenter.y / imgH),
            vectorType: 'strike_intrusion',
            label: '高踢腿冲击'
          };
        }
      }
    }
  };

  checkStrike(a, b);
  checkStrike(b, a);

  const maxExt = Math.max(a.armExtensionMax, b.armExtensionMax);
  const maxAsym = Math.max(a.armAsymmetry, b.armAsymmetry);
  const maxElev = Math.max(a.wristElevationRatio, b.wristElevationRatio);
  const minElev = Math.min(a.wristElevationRatio, b.wristElevationRatio);
  const bothRaised = (a.wristElevationRatio >= 0.78 && b.wristElevationRatio >= 0.78) ? 14 : 0;
  const bothActive = (a.armExtensionMax >= 0.52 && b.armExtensionMax >= 0.52) ? 12 : 0;

  const armAggressionScore = clamp(
    clamp((maxExt - 0.42) / 0.62, 0, 1) * 44 +
    clamp((maxElev - 0.52) / 0.55, 0, 1) * 20 +
    clamp(maxAsym / 0.78, 0, 1) * 24 +
    bothRaised + bothActive,
    0, 100
  );

  const maxAbsLean = Math.max(Math.abs(a.torsoLeanDeg), Math.abs(b.torsoLeanDeg));
  const avgAbsLean = (Math.abs(a.torsoLeanDeg) + Math.abs(b.torsoLeanDeg)) * 0.5;
  const maxStance = Math.max(a.stanceWidthRatio, b.stanceWidthRatio);
  const leftP = a.torsoCenter.x <= b.torsoCenter.x ? a : b;
  const rightP = a.torsoCenter.x <= b.torsoCenter.x ? b : a;
  const inwardLunge = (leftP.torsoLeanDeg >= 7 && rightP.torsoLeanDeg <= -5) ? 20 : 0;
  const shoveRecoil = ((leftP.torsoLeanDeg >= 8 && rightP.torsoLeanDeg >= 7) || (leftP.torsoLeanDeg <= -7 && rightP.torsoLeanDeg <= -8)) ? 20 : 0;
  const kickBonus = Math.max(a.highKickRatio, b.highKickRatio) >= 0.42 ? 25 : 0;

  const leanAndStanceScore = clamp(
    clamp((maxAbsLean - 4.5) / 13, 0, 1) * 44 +
    clamp((maxStance - 0.46) / 0.42, 0, 1) * 34 +
    inwardLunge + shoveRecoil + kickBonus,
    0, 100
  );

  const iou = bboxIoU(a.bboxPx, b.bboxPx);
  let strikeRangeFactor;
  if (torsoDistNorm >= 0.85 && torsoDistNorm <= 1.85) {
    strikeRangeFactor = clamp(1 - Math.abs(torsoDistNorm - 1.32) / 0.85, 0.35, 1);
  } else if (torsoDistNorm < 0.85) {
    strikeRangeFactor = 0.60;
  } else {
    strikeRangeFactor = clamp((2.50 - torsoDistNorm) / 0.65, 0, 0.35);
  }
  const collisionOverlapScore = clamp(iou * 135 + strikeRangeFactor * 54, 0, 100);

  let hugSymmetryScore = 0;
  if (torsoDistNorm <= 0.98 && maxStance <= 0.50 && Math.max(a.highKickRatio, b.highKickRatio) < 0.25) {
    const closeTerm = clamp((1.02 - torsoDistNorm) / 0.40, 0, 1);
    const calmArmTerm = clamp((0.85 - maxExt) / 0.42, 0, 1);
    const narrowFeetTerm = clamp((0.54 - maxStance) / 0.30, 0, 1);
    const gentleLeanTerm = clamp((18 - avgAbsLean) / 14, 0, 1);
    hugSymmetryScore = clamp((closeTerm * 0.38 + calmArmTerm * 0.24 + narrowFeetTerm * 0.24 + gentleLeanTerm * 0.14) * 100, 0, 100);
  }

  const rawSync = computePoseSyncScore(a, b);
  const poseSyncScore = (torsoDistNorm >= 1.30 && maxIntrusion < 35 && maxStance < 0.65) ? rawSync : rawSync * 0.30;

  let spectatorOrderScore = 0;
  const aCalm = Math.abs(a.torsoLeanDeg) < 6.5 && a.stanceWidthRatio < 0.55 && a.wristElevationRatio < 0.68;
  const bCalm = Math.abs(b.torsoLeanDeg) < 6.5 && b.stanceWidthRatio < 0.55 && b.wristElevationRatio < 0.68;
  if (torsoDistNorm >= 1.75 && (aCalm || bCalm) && maxIntrusion < 25) {
    spectatorOrderScore = clamp(68 + clamp((torsoDistNorm - 1.75) * 32, 0, 32), 0, 100);
  } else if (aCalm && bCalm && maxIntrusion < 20) {
    spectatorOrderScore = 84;
  }

  let playfulDampingScore = 0;
  if (maxStance <= 0.48 && Math.max(a.highKickRatio, b.highKickRatio) < 0.25) {
    if (maxAbsLean <= 7 && (aCalm || bCalm || minElev < 0.48)) {
      playfulDampingScore = clamp(76 - avgAbsLean * 3, 52, 88);
    } else if (torsoDistNorm >= 1.65 && maxIntrusion < 20 && avgAbsLean <= 8 && (aCalm || bCalm)) {
      playfulDampingScore = 72;
    }
  }

  const strikeAndArm = Math.max(maxIntrusion, armAggressionScore * 0.88);
  const rawConflict = strikeAndArm * 0.36 + leanAndStanceScore * 0.34 + collisionOverlapScore * 0.18 + maxIntrusion * 0.12;
  const distanceGate = torsoDistNorm <= 1.95 ? 1 : clamp((2.45 - torsoDistNorm) / 0.50, 0, 1);
  const suppression =
    (hugSymmetryScore >= 58 ? hugSymmetryScore * 0.68 : 0) +
    (poseSyncScore >= 68 ? poseSyncScore * 0.58 : 0) +
    (spectatorOrderScore >= 62 ? spectatorOrderScore * 0.52 : 0) +
    (playfulDampingScore >= 55 ? playfulDampingScore * 0.55 : 0);

  const conflictScore = clamp(rawConflict * distanceGate - suppression, 0, 100);

  let relationClass = 'normal_gathering';
  let relationLabel = '正常通行/交谈';
  const vectors = [];

  if (conflictScore >= 52) {
    relationClass = 'conflict_clash';
    relationLabel = '疑似激烈肢体冲突';
    vectors.push({
      fromPersonId: a.id,
      toPersonId: b.id,
      fromX: round4(a.torsoCenter.x / imgW),
      fromY: round4(a.torsoCenter.y / imgH),
      toX: round4(b.torsoCenter.x / imgW),
      toY: round4(b.torsoCenter.y / imgH),
      vectorType: 'torso_clash',
      label: `冲突间距 ${round2(torsoDistNorm)}`
    });
    if (bestStrikeVec) vectors.push(bestStrikeVec);
  } else if (hugSymmetryScore >= 58) {
    relationClass = 'hug_friendly';
    relationLabel = '朋友拥抱（已排除）';
    vectors.push({
      fromPersonId: a.id, toPersonId: b.id,
      fromX: round4(a.torsoCenter.x / imgW), fromY: round4(a.torsoCenter.y / imgH),
      toX: round4(b.torsoCenter.x / imgW), toY: round4(b.torsoCenter.y / imgH),
      vectorType: 'hug_embrace', label: '对称低速拥抱'
    });
  } else if (poseSyncScore >= 68) {
    relationClass = 'dance_sync';
    relationLabel = '街舞/广场舞（已排除）';
    vectors.push({
      fromPersonId: a.id, toPersonId: b.id,
      fromX: round4(a.shoulderCenter.x / imgW), fromY: round4(a.shoulderCenter.y / imgH),
      toX: round4(b.shoulderCenter.x / imgW), toY: round4(b.shoulderCenter.y / imgH),
      vectorType: 'dance_sync', label: `动作同步 ${Math.round(poseSyncScore)}%`
    });
  } else if (spectatorOrderScore >= 65 && torsoDistNorm >= 1.75) {
    relationClass = 'street_performance';
    relationLabel = '表演/有序围观（已排除）';
    vectors.push({
      fromPersonId: a.id, toPersonId: b.id,
      fromX: round4(a.torsoCenter.x / imgW), fromY: round4(a.torsoCenter.y / imgH),
      toX: round4(b.torsoCenter.x / imgW), toY: round4(b.torsoCenter.y / imgH),
      vectorType: 'orderly_gap', label: `安全间距 ${round2(torsoDistNorm)}`
    });
  } else if (playfulDampingScore >= 55) {
    relationClass = 'playful_horseplay';
    relationLabel = '嬉戏打闹（已排除）';
    vectors.push({
      fromPersonId: a.id, toPersonId: b.id,
      fromX: round4(a.torsoCenter.x / imgW), fromY: round4(a.torsoCenter.y / imgH),
      toX: round4(b.torsoCenter.x / imgW), toY: round4(b.torsoCenter.y / imgH),
      vectorType: 'orderly_gap', label: '轻度打闹无冲撞'
    });
  } else {
    vectors.push({
      fromPersonId: a.id, toPersonId: b.id,
      fromX: round4(a.torsoCenter.x / imgW), fromY: round4(a.torsoCenter.y / imgH),
      toX: round4(b.torsoCenter.x / imgW), toY: round4(b.torsoCenter.y / imgH),
      vectorType: 'orderly_gap', label: `正常间距 ${round2(torsoDistNorm)}`
    });
  }

  return {
    personA: a.id,
    personB: b.id,
    torsoDistNorm: round2(torsoDistNorm),
    wristIntrusionScore: round2(maxIntrusion),
    armAggressionScore: round2(armAggressionScore),
    leanAndStanceScore: round2(leanAndStanceScore),
    collisionOverlapScore: round2(collisionOverlapScore),
    hugSymmetryScore: round2(hugSymmetryScore),
    poseSyncScore: round2(poseSyncScore),
    spectatorOrderScore: round2(spectatorOrderScore),
    playfulDampingScore: round2(playfulDampingScore),
    conflictScore: round2(conflictScore),
    relationClass,
    relationLabel,
    vectors
  };
}

/**
 * Pure-Node 100% offline multi-person pose & physical conflict fallback engine.
 * Used when the native Apple Vision binary (vision/conflict) is not compiled or unavailable.
 * Strictly zero external dependencies, zero facial/personal APIs.
 */
export function analyzeImageJSFallback(imagePath) {
  const t0 = performance.now();
  try {
    const buf = fs.readFileSync(imagePath);
    const { width: origW, height: origH, rgba: origRgba } = decodePNG(buf);

    const maxSide = 320;
    const scale = Math.min(1, maxSide / Math.max(origW, origH));
    const w = Math.max(48, Math.round(origW * scale));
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
    const marginX = Math.max(4, Math.floor(w * 0.03));

    const hueBucket = new Int8Array(w * h).fill(-1);
    const darkMask = new Uint8Array(w * h);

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
      const bgR = rSum / cnt, bgG = gSum / cnt, bgB = bSum / cnt;

      for (let x = marginX; x < w - marginX; x++) {
        const idx = (y * w + x) * 4;
        const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        const diff = Math.hypot(r - bgR, g - bgG, b - bgB);
        if (diff < 26) continue;
        const { hue, sat, lum } = rgbToHueSatLum(r, g, b);
        const isSkin = r > 175 && g > 135 && b > 105 && r > g && g > b && sat < 0.40;
        const isPropBrown = hue >= 16 && hue <= 38 && sat >= 0.42 && sat <= 0.72 && lum >= 70 && lum <= 145 && r < 185;
        if (!isSkin && !isPropBrown && sat >= 0.34 && lum >= 42) {
          hueBucket[y * w + x] = Math.floor(((hue + 15) % 360) / 30) % 12;
        } else if (lum <= 84 && sat < 0.36 && diff > 42) {
          darkMask[y * w + x] = 1;
        }
      }
    }

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h * 2);
    const blobs = [];

    for (let y = yStart; y < yEnd; y++) {
      for (let x = marginX; x < w - marginX; x++) {
        const pIdx = y * w + x;
        const hb = hueBucket[pIdx];
        if (hb >= 0 && visited[pIdx] === 0) {
          visited[pIdx] = 1;
          let head = 0, tail = 0;
          queue[tail++] = x; queue[tail++] = y;
          const comp = [];
          while (head < tail) {
            const cx = queue[head++], cy = queue[head++];
            comp.push([cx, cy]);
            const dirs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
            for (let d = 0; d < 4; d++) {
              const nx = dirs[d][0], ny = dirs[d][1];
              if (nx >= marginX && nx < w - marginX && ny >= yStart && ny < yEnd) {
                const nIdx = ny * w + nx;
                const nhb = hueBucket[nIdx];
                if (visited[nIdx] === 0 && nhb >= 0) {
                  const hDiff = Math.abs(nhb - hb);
                  if (hDiff === 0 || hDiff === 1 || hDiff === 11) {
                    visited[nIdx] = 1;
                    queue[tail++] = nx; queue[tail++] = ny;
                  }
                }
              }
            }
          }
          if (comp.length >= 120) blobs.push({ bucket: hb, pixels: comp });
        }
      }
    }

    // Merge blobs of the same hue bucket whose X centroids align (e.g., guitar/prop crossing torso)
    const mergedBlobs = [];
    for (const b of blobs) {
      const bx = b.pixels.reduce((s, p) => s + p[0], 0) / b.pixels.length;
      const existing = mergedBlobs.find(m => {
        const hDiff = Math.abs(m.bucket - b.bucket);
        if (!(hDiff === 0 || hDiff === 1 || hDiff === 11)) return false;
        const mx = m.pixels.reduce((s, p) => s + p[0], 0) / m.pixels.length;
        return Math.abs(mx - bx) <= 22;
      });
      if (existing) {
        existing.pixels.push(...b.pixels);
      } else {
        mergedBlobs.push({ bucket: b.bucket, pixels: [...b.pixels] });
      }
    }

    mergedBlobs.sort((a, b) => {
      const ax = a.pixels.reduce((s, p) => s + p[0], 0) / a.pixels.length;
      const bx = b.pixels.reduce((s, p) => s + p[0], 0) / b.pixels.length;
      return ax - bx;
    });

    const darkPts = [];
    for (let y = yStart; y < yEnd; y++) {
      for (let x = marginX; x < w - marginX; x++) {
        if (darkMask[y * w + x] === 1) darkPts.push([x, y]);
      }
    }

    const cores = [];
    for (const blob of mergedBlobs) {
      const mask = new Uint8Array(w * h);
      let bMinX = w, bMaxX = 0, bMinY = h, bMaxY = 0;
      for (const [px, py] of blob.pixels) {
        mask[py * w + px] = 1;
        if (px < bMinX) bMinX = px;
        if (px > bMaxX) bMaxX = px;
        if (py < bMinY) bMinY = py;
        if (py > bMaxY) bMaxY = py;
      }

      const coreMask = new Uint8Array(w * h);
      let corePixels = [];
      const rErode = 4;
      for (let y = Math.max(yStart + rErode, bMinY); y <= Math.min(yEnd - rErode - 1, bMaxY); y++) {
        for (let x = Math.max(marginX + rErode, bMinX); x <= Math.min(w - marginX - rErode - 1, bMaxX); x++) {
          if (mask[y * w + x] === 0) continue;
          let cnt = 0;
          for (let dy = -rErode; dy <= rErode; dy++) {
            for (let dx = -rErode; dx <= rErode; dx++) {
              cnt += mask[(y + dy) * w + (x + dx)];
            }
          }
          if (cnt >= 66) {
            coreMask[y * w + x] = 1;
            corePixels.push([x, y]);
          }
        }
      }
      if (corePixels.length < 30) {
        corePixels = [];
        for (let y = Math.max(yStart + 2, bMinY); y <= Math.min(yEnd - 3, bMaxY); y++) {
          for (let x = Math.max(marginX + 2, bMinX); x <= Math.min(w - marginX - 3, bMaxX); x++) {
            if (mask[y * w + x] === 0) continue;
            let cnt = 0;
            for (let dy = -2; dy <= 2; dy++) {
              for (let dx = -2; dx <= 2; dx++) cnt += mask[(y + dy) * w + (x + dx)];
            }
            if (cnt >= 20) {
              coreMask[y * w + x] = 1;
              corePixels.push([x, y]);
            }
          }
        }
      }
      if (corePixels.length === 0) corePixels = blob.pixels;

      let cMinY = h, cMaxY = 0;
      for (const [, py] of corePixels) {
        if (py < cMinY) cMinY = py;
        if (py > cMaxY) cMaxY = py;
      }
      const cSpanY = Math.max(cMaxY - cMinY, 12);
      const topBandY = cMinY + cSpanY * 0.28;
      const botBandY = cMinY + cSpanY * 0.72;

      let topX = 0, topY = 0, topCnt = 0;
      let botX = 0, botY = 0, botCnt = 0;
      const rowWidths = [];
      for (let y = cMinY; y <= cMaxY; y++) {
        let rxMin = w, rxMax = 0, rCnt = 0;
        for (let x = bMinX; x <= bMaxX; x++) {
          if (coreMask[y * w + x] === 1) {
            if (x < rxMin) rxMin = x;
            if (x > rxMax) rxMax = x;
            rCnt++;
            if (y <= topBandY) { topX += x; topY += y; topCnt++; }
            else if (y >= botBandY) { botX += x; botY += y; botCnt++; }
          }
        }
        if (rCnt >= 4) rowWidths.push(rxMax - rxMin + 1);
      }

      const avgX = corePixels.reduce((s, p) => s + p[0], 0) / corePixels.length;
      const shX = topCnt > 0 ? topX / topCnt : avgX;
      const shY = topCnt > 0 ? topY / topCnt : cMinY + cSpanY * 0.15;
      const hpX = botCnt > 0 ? botX / botCnt : avgX;
      const hpY = botCnt > 0 ? botY / botCnt : cMaxY - cSpanY * 0.10;
      const torsoLen = Math.max(Math.hypot(shX - hpX, hpY - shY), h * 0.14);
      rowWidths.sort((a, b) => a - b);
      const medW = rowWidths.length ? rowWidths[Math.floor(rowWidths.length / 2)] : torsoLen * 0.35;
      const coreHalfW = Math.max(medW * 0.5 + 4, torsoLen * 0.24);
      cores.push({ blob, shX, shY, hpX, hpY, torsoLen, coreHalfW, minY: cMinY, maxY: cMaxY });
    }

    const invScale = 1 / scale;
    const internalPersons = [];

    for (let idx = 0; idx < cores.length; idx++) {
      const core = cores[idx];
      const shHalf = clamp(core.coreHalfW * 0.85, core.torsoLen * 0.20, core.torsoLen * 0.34);
      const lsX = core.shX - shHalf, lsY = core.shY;
      const rsX = core.shX + shHalf, rsY = core.shY;

      const leftArmPts = [], rightArmPts = [];
      const spineDx = core.hpX - core.shX, spineDy = core.hpY - core.shY;
      const spineLenSq = Math.max(spineDx * spineDx + spineDy * spineDy, 1);

      for (const [px, py] of core.blob.pixels) {
        const t = clamp(((px - core.shX) * spineDx + (py - core.shY) * spineDy) / spineLenSq, 0, 1);
        const projX = core.shX + t * spineDx;
        const projY = core.shY + t * spineDy;
        const perp = Math.hypot(px - projX, py - projY);
        if (perp > core.coreHalfW * 1.05 || py < core.minY - 2) {
          if (px < projX) leftArmPts.push([px, py]);
          else rightArmPts.push([px, py]);
        }
      }

      const traceArm = (armPts, sx, sy, fallbackDx) => {
        let wx = sx + fallbackDx * core.torsoLen;
        let wy = sy + core.torsoLen * 0.72;
        if (armPts.length >= 12) {
          let bestD = 0, bestP = [wx, wy];
          for (const p of armPts) {
            const d = Math.hypot(p[0] - sx, p[1] - sy);
            if (d > bestD) { bestD = d; bestP = p; }
          }
          if (bestD >= core.torsoLen * 0.32) {
            let ax = 0, ay = 0, ac = 0;
            for (const p of armPts) {
              if (Math.hypot(p[0] - bestP[0], p[1] - bestP[1]) <= 4.5) {
                ax += p[0]; ay += p[1]; ac++;
              }
            }
            wx = ac > 0 ? ax / ac : bestP[0];
            wy = ac > 0 ? ay / ac : bestP[1];
          }
        }
        return { ex: (sx + wx) * 0.5, ey: (sy + wy) * 0.5, wx, wy };
      };

      const lArm = traceArm(leftArmPts, lsX, lsY, -0.14);
      const rArm = traceArm(rightArmPts, rsX, rsY, 0.14);

      const myLegPts = [];
      for (const [dx, dy] of darkPts) {
        if (dy < core.hpY + 2) continue;
        let nearestIdx = 0, nearestDist = Infinity;
        for (let j = 0; j < cores.length; j++) {
          const d = Math.abs(dx - cores[j].hpX);
          if (d < nearestDist) { nearestDist = d; nearestIdx = j; }
        }
        if (nearestIdx === idx && nearestDist <= core.torsoLen * 1.45) {
          myLegPts.push([dx, dy]);
        }
      }

      const lhX = core.hpX - shHalf * 0.68;
      const rhX = core.hpX + shHalf * 0.68;
      let laX = lhX - core.torsoLen * 0.04;
      let laY = Math.min(h * 0.86, core.hpY + core.torsoLen * 1.15);
      let raX = rhX + core.torsoLen * 0.04;
      let raY = laY;

      if (myLegPts.length >= 24) {
        let maxLegY = 0;
        for (const p of myLegPts) if (p[1] > maxLegY) maxLegY = p[1];
        const botBand = maxLegY - 8;
        const leftBot = myLegPts.filter(p => p[1] >= botBand && p[0] <= core.hpX);
        const rightBot = myLegPts.filter(p => p[1] >= botBand && p[0] >= core.hpX);
        if (leftBot.length) { laX = leftBot.reduce((s, p) => s + p[0], 0) / leftBot.length; laY = maxLegY; }
        if (rightBot.length) { raX = rightBot.reduce((s, p) => s + p[0], 0) / rightBot.length; raY = maxLegY; }
        const upperLeg = myLegPts.filter(p => p[1] < maxLegY - core.torsoLen * 0.35 && Math.abs(p[0] - core.hpX) > core.torsoLen * 0.65);
        if (upperLeg.length >= 10) {
          upperLeg.sort((a, b) => Math.abs(b[0] - core.hpX) - Math.abs(a[0] - core.hpX));
          const far = upperLeg[0];
          if (far[0] > core.hpX) { raX = far[0]; raY = far[1]; }
          else { laX = far[0]; laY = far[1]; }
        }
      }

      const rawMap = [
        ['neck', core.shX, Math.max(yStart, core.shY - core.torsoLen * 0.16)],
        ['left_shoulder', lsX, lsY],
        ['right_shoulder', rsX, rsY],
        ['left_elbow', lArm.ex, lArm.ey],
        ['right_elbow', rArm.ex, rArm.ey],
        ['left_wrist', lArm.wx, lArm.wy],
        ['right_wrist', rArm.wx, rArm.wy],
        ['root', core.hpX, core.hpY],
        ['left_hip', lhX, core.hpY],
        ['right_hip', rhX, core.hpY],
        ['left_knee', (lhX + laX) * 0.5, (core.hpY + laY) * 0.5],
        ['right_knee', (rhX + raX) * 0.5, (core.hpY + raY) * 0.5],
        ['left_ankle', laX, laY],
        ['right_ankle', raX, raY]
      ];

      const ptsPx = {};
      const kpOut = [];
      for (const [name, sx, sy] of rawMap) {
        const ox = clamp(sx * invScale, 0, origW);
        const oy = clamp(sy * invScale, 0, origH);
        ptsPx[name] = { x: ox, y: oy };
        kpOut.push({ name, x: round4(ox / origW), y: round4(oy / origH), confidence: 0.80 });
      }
      internalPersons.push(buildInternalPerson(`PERSON-${String(idx + 1).padStart(2, '0')}`, ptsPx, kpOut, origW, origH));
    }

    const pairs = [];
    for (let i = 0; i < internalPersons.length; i++) {
      for (let j = i + 1; j < internalPersons.length; j++) {
        pairs.push(evaluatePair(internalPersons[i], internalPersons[j]));
      }
    }

    const activeClashPairs = pairs.filter(p => p.conflictScore >= 52).length;
    const maxPairScore = pairs.length ? Math.max(...pairs.map(p => p.conflictScore)) : 0;
    const finalConflictScore = round2(clamp(maxPairScore + (activeClashPairs >= 2 ? 8 : 0), 0, 100));
    const isConflict = finalConflictScore >= 52;

    const minDist = pairs.length ? Math.min(...pairs.map(p => p.torsoDistNorm)) : 9.99;
    const maxIntrusion = pairs.length ? Math.max(...pairs.map(p => p.wristIntrusionScore)) : 0;
    const maxArmAgg = pairs.length ? Math.max(...pairs.map(p => p.armAggressionScore)) : 0;
    const maxOverlap = pairs.length ? Math.max(...pairs.map(p => p.collisionOverlapScore)) : 0;
    const maxHug = pairs.length ? Math.max(...pairs.map(p => p.hugSymmetryScore)) : 0;
    const maxSync = pairs.length ? Math.max(...pairs.map(p => p.poseSyncScore)) : 0;
    const maxOrder = pairs.length ? Math.max(...pairs.map(p => p.spectatorOrderScore)) : 0;

    let sceneClass = 'normal_gathering';
    let sceneLabel = '正常通行/交谈';
    let reason = `检测到 ${internalPersons.length} 名匿名人员保持正常间距与平稳姿态（冲突风险 ${finalConflictScore} 分）`;

    if (internalPersons.length < 2) {
      sceneClass = 'single_or_none';
      sceneLabel = internalPersons.length === 1 ? '单人画面（无多人冲突）' : '未检测到多人目标';
      reason = `画面检测到 ${internalPersons.length} 名匿名人员，未形成多人肢体冲突交互`;
    } else if (isConflict) {
      sceneClass = activeClashPairs >= 2 ? 'multi_person_brawl' : 'physical_conflict_suspected';
      sceneLabel = activeClashPairs >= 2 ? '疑似多人混战/肢体冲突' : '疑似激烈肢体冲突';
      const top = [...pairs].sort((a, b) => b.conflictScore - a.conflictScore)[0];
      reason = `检测到 ${internalPersons.length} 名匿名人员激烈对抗（${top.personA} 与 ${top.personB} 中心距 ${top.torsoDistNorm}，手腕突刺 ${top.wristIntrusionScore}，挥臂对抗 ${top.armAggressionScore}，综合风险 ${finalConflictScore} 分），请值班人员人工复核`;
    } else if (maxHug >= 58) {
      sceneClass = 'hug_friendly';
      sceneLabel = '朋友拥抱（已排除误报）';
      reason = `双人近身对称合围（拥抱对称度 ${maxHug}，中心距 ${minDist}），判定为友好拥抱并抑制误报`;
    } else if (maxSync >= 68) {
      sceneClass = 'dance_sync';
      sceneLabel = '街舞/广场舞（已排除误报）';
      reason = `多人骨架动作同步一致性达 ${maxSync}%，符合街舞/广场舞同步律动特征，已排除冲突误报`;
    } else if (pairs.some(p => p.relationClass === 'street_performance') && maxOrder >= 65) {
      sceneClass = 'street_performance';
      sceneLabel = '街头表演/有序围观（已排除误报）';
      reason = `存在有序旁观人员且保持安全间距（秩序评分 ${maxOrder}），判定为街头表演/围观并排除误报`;
    } else if (pairs.some(p => p.relationClass === 'playful_horseplay')) {
      sceneClass = 'playful_horseplay';
      sceneLabel = '嬉戏打闹（已排除误报）';
      reason = `人员保持直立放松站姿且无高强度对冲（冲突风险 ${finalConflictScore} 分），判定为同伴嬉戏打闹`;
    }

    const persons = internalPersons.map(p => ({
      personId: p.id,
      source: p.source,
      bbox: {
        x: round4(p.bboxPx.x / origW),
        y: round4(p.bboxPx.y / origH),
        width: round4(p.bboxPx.width / origW),
        height: round4(p.bboxPx.height / origH)
      },
      metrics: {
        torsoCenterX: round4(p.torsoCenter.x / origW),
        torsoCenterY: round4(p.torsoCenter.y / origH),
        torsoLengthNorm: round4(p.torsoLen / origH),
        torsoLeanDeg: round2(p.torsoLeanDeg),
        armExtensionMax: round2(p.armExtensionMax),
        armAsymmetry: round2(p.armAsymmetry),
        wristElevationRatio: round2(p.wristElevationRatio),
        stanceWidthRatio: round2(p.stanceWidthRatio),
        highKickRatio: round2(p.highKickRatio)
      },
      keypoints: p.keypoints,
      validJointCount: p.keypoints.length
    }));

    return {
      ok: true,
      engine: 'js_offline_fallback',
      imagePath,
      imageWidth: origW,
      imageHeight: origH,
      inferenceMs: round2(performance.now() - t0),
      offlineOnly: true,
      faceApiUsed: false,
      facialPointsFiltered: true,
      jointWhitelistCount: 14,
      personCount: persons.length,
      isConflictSuspected: isConflict,
      conflictScore: finalConflictScore,
      sceneClass,
      sceneLabel,
      advisoryStatus: isConflict ? '冲突提示 · 待人工复核' : '非冲突参考（已排除干扰）',
      advisoryNotice: isConflict
        ? '冲突提示 · 待人工复核（系统不自动定性、不自动处置）'
        : '非冲突正常参考（持续监测中）',
      autoDisposition: false,
      reason,
      summaryMetrics: {
        maxConflictScore: finalConflictScore,
        minTorsoDistNorm: round2(minDist),
        maxWristIntrusion: round2(maxIntrusion),
        maxArmAggression: round2(maxArmAgg),
        maxCollisionOverlap: round2(maxOverlap),
        maxHugSymmetry: round2(maxHug),
        maxPoseSync: round2(maxSync),
        maxSpectatorOrder: round2(maxOrder),
        activeClashPairs
      },
      persons,
      pairInteractions: pairs,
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
      facialPointsFiltered: true,
      jointWhitelistCount: 14,
      personCount: 0,
      isConflictSuspected: false,
      conflictScore: 0,
      sceneClass: 'error',
      sceneLabel: '图片解析失败（请编译 vision/conflict 或上传 PNG 图片）',
      advisoryStatus: '冲突提示 · 待人工复核',
      advisoryNotice: '识别结果仅作「冲突提示 · 待人工复核」',
      autoDisposition: false,
      reason: String(err.message || err),
      summaryMetrics: {
        maxConflictScore: 0, minTorsoDistNorm: 9.99, maxWristIntrusion: 0,
        maxArmAggression: 0, maxCollisionOverlap: 0, maxHugSymmetry: 0,
        maxPoseSync: 0, maxSpectatorOrder: 0, activeClashPairs: 0
      },
      persons: [],
      pairInteractions: [],
      error: String(err.message || err)
    };
  }
}
