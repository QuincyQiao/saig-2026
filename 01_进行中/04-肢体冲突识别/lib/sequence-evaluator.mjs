export const DEFAULT_THRESHOLD = 52;
export const MIN_CONSECUTIVE = 2;
export const DANCE_SHARE_LIMIT = 0.55;

function round2(v) { return Math.round(v * 100) / 100; }
function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

function getJoint(person, name) {
  return person?.keypoints?.find(k => k.name === name) || null;
}

/**
 * Compute skeletal motion delta between consecutive frames (matched by nearest torso center).
 */
function computeFrameMotion(prevAnalysis, curAnalysis) {
  if (!prevAnalysis?.persons?.length || !curAnalysis?.persons?.length) {
    return { maxWristVelocity: 0, maxTorsoShift: 0, suddenDisplacementScore: 0 };
  }
  let maxWristVel = 0;
  let maxTorsoShift = 0;

  for (const curP of curAnalysis.persons) {
    const cx = curP.metrics?.torsoCenterX ?? 0.5;
    const cy = curP.metrics?.torsoCenterY ?? 0.5;
    const scale = Math.max(curP.metrics?.torsoLengthNorm ?? 0.18, 0.08);

    let bestPrev = null;
    let bestD = Infinity;
    for (const prevP of prevAnalysis.persons) {
      const px = prevP.metrics?.torsoCenterX ?? 0.5;
      const py = prevP.metrics?.torsoCenterY ?? 0.5;
      const d = Math.hypot(cx - px, cy - py);
      if (d < bestD) { bestD = d; bestPrev = prevP; }
    }
    if (!bestPrev || bestD > 0.30) continue;

    const torsoShiftNorm = bestD / scale;
    if (torsoShiftNorm > maxTorsoShift) maxTorsoShift = torsoShiftNorm;

    for (const jName of ['left_wrist', 'right_wrist']) {
      const jc = getJoint(curP, jName);
      const jp = getJoint(bestPrev, jName);
      if (jc && jp) {
        const wVel = Math.hypot(jc.x - jp.x, jc.y - jp.y) / scale;
        if (wVel > maxWristVel) maxWristVel = wVel;
      }
    }
  }

  const suddenDisplacementScore = clamp(maxWristVel * 48 + maxTorsoShift * 42, 0, 100);
  return {
    maxWristVelocity: round2(maxWristVel),
    maxTorsoShift: round2(maxTorsoShift),
    suddenDisplacementScore: round2(suddenDisplacementScore)
  };
}

/**
 * Temporal Multi-Person Conflict Evaluator with 11-Frame Context Extraction
 * (前 5 张 + 触发帧 + 后 5 张 = 11 帧完整上下文回放条).
 *
 * - Fuses single-frame multi-person pose interaction score with frame-to-frame
 *   wrist velocity / torso displacement spike.
 * - 连续越线才进入复核；舞蹈动作占比过高时，保留对照帧而不触发。
 */
export async function evaluateConflictSequence({
  engine,
  sequenceId = 'SEQ-CUSTOM',
  sequenceName = '自定义时序冲突研判',
  cameraId = 'CAM-LHP-01',
  cameraLocation = '黎黄陂路北口-CAM01',
  conflictThreshold = DEFAULT_THRESHOLD,
  frames = []
}) {
  const threshold = clamp(Number(conflictThreshold) || DEFAULT_THRESHOLD, 30, 90);
  const sorted = [...frames].sort((a, b) => Number(a.tSec) - Number(b.tSec));

  const analyzed = [];
  let prevAnalysis = null;

  for (let i = 0; i < sorted.length; i++) {
    const f = sorted[i];
    const analysis = await engine.analyzeImage(f.absPath);
    const motion = computeFrameMotion(prevAnalysis, analysis);

    // Dance/hug temporal damping: if sequence frame has high pose sync or hug symmetry, suppress motion boost
    const isSyncOrHug = (analysis.summaryMetrics?.maxPoseSync >= 65) || (analysis.summaryMetrics?.maxHugSymmetry >= 58);
    const motionBoost = (!isSyncOrHug && analysis.conflictScore >= 42)
      ? Math.min(12, motion.suddenDisplacementScore * 0.14)
      : 0;
    const temporalScore = round2(clamp(analysis.conflictScore + motionBoost, 0, 100));

    analyzed.push({
      index: i,
      tSec: Number(f.tSec),
      offsetLabel: f.offsetLabel || (f.tSec === 0 ? 'T=0s' : (f.tSec > 0 ? `T+${f.tSec}s` : `T${f.tSec}s`)),
      note: f.note || `T=${f.tSec}s`,
      imageUrl: f.relativePath ? `/${f.relativePath}` : f.snapshotUrl,
      relativePath: f.relativePath || null,
      rawConflictScore: analysis.conflictScore,
      temporalConflictScore: temporalScore,
      isFrameConflict: temporalScore >= threshold,
      motion,
      sceneClass: analysis.sceneClass,
      sceneLabel: analysis.sceneLabel,
      reason: analysis.reason,
      inferenceMs: analysis.inferenceMs,
      engine: analysis.engine,
      personCount: analysis.personCount,
      summaryMetrics: analysis.summaryMetrics,
      persons: analysis.persons,
      pairInteractions: analysis.pairInteractions,
      analysis
    });
    prevAnalysis = analysis;
  }

  const danceFrames = analyzed.filter(f => f.sceneClass === 'dance_sync').length;
  const dominated = danceFrames >= analyzed.length * DANCE_SHARE_LIMIT;
  const times = sorted.map(f => Number(f.tSec));
  const steps = times.slice(1).map((t,i) => t-times[i]).filter(n => n > 0).sort((x,y) => x-y);
  const cadence = steps[Math.floor((steps.length-1)/2)];
  engine.applyPhotoMotion?.(analyzed,cadence,threshold);
  let consecutive = 0, longestRun = 0, triggerIdx = -1, gapCount = 0;
  for (let i = 0; i < analyzed.length; i++) {
    const f = analyzed[i], prev = analyzed[i-1];
    // 同一张图或缺帧不能作为相邻两次观测。允许采样间隔有小幅波动。
    const step = prev ? f.tSec - prev.tSec : 0;
    if (prev && (
      f.motion.discontinuous ||
      !(step > 0 && step < 2 * cadence) || (f.imageUrl && f.imageUrl === prev.imageUrl))) {
      consecutive = 0;
      gapCount++;
    }
    consecutive = f.isFrameConflict ? consecutive + 1 : 0;
    longestRun = Math.max(longestRun, consecutive);
    if (consecutive >= MIN_CONSECUTIVE && triggerIdx === -1 && !dominated) triggerIdx = i;
  }
  const conflictTriggered = triggerIdx >= 0;

  // 11 个槽位固定中点。边界之外只记缺帧，不重复计入实有抓拍。
  let contextFrames = [];
  if (analyzed.length > 0) {
    const centerIdx = conflictTriggered
      ? triggerIdx
      : Math.floor(analyzed.length / 2);

    for (let offset = -5; offset <= 5; offset++) {
      const idx = clamp(centerIdx + offset, 0, analyzed.length - 1);
      const src = analyzed[idx];
      const role = offset < 0 ? 'pre' : (offset === 0 ? 'trigger' : 'post');
      const missing = idx !== centerIdx + offset;
      const relativeSeconds = round2(src.tSec - analyzed[centerIdx].tSec);
      const roleLabel = missing ? '缺少该帧' : offset === 0
        ? (conflictTriggered ? '触发帧' : '对照中心帧')
        : `${offset < 0 ? '前' : '后'}第 ${Math.abs(offset)} 张（${Math.abs(relativeSeconds)} 秒）`;
      if (missing) {
        contextFrames.push({ slotIndex: offset + 5, offsetFromTrigger: offset, role, roleLabel,
          placeholder: true, relativeSeconds: null, sourceIndex: null, imageUrl: null, conflictScore: null, isFrameConflict: false });
        continue;
      }
      contextFrames.push({
        slotIndex: offset + 5, // 0..10
        offsetFromTrigger: offset,
        role,
        roleLabel,
        placeholder: false,
        relativeSeconds,
        sourceIndex: src.index,
        tSec: src.tSec,
        offsetLabel: src.offsetLabel,
        note: src.note,
        imageUrl: src.imageUrl,
        conflictScore: src.temporalConflictScore,
        isFrameConflict: src.isFrameConflict,
        sceneClass: src.sceneClass,
        sceneLabel: src.sceneLabel,
        inferenceMs: src.inferenceMs,
        engine: src.engine,
        personCount: src.personCount,
        motion: src.motion,
        summaryMetrics: src.summaryMetrics,
        persons: src.persons,
        pairInteractions: src.pairInteractions
      });
    }
  }

  // Classify dominant non-conflict distractor if not triggered
  let sequenceClass = conflictTriggered ? 'conflict_confirmed_for_review' : 'normal_non_conflict';
  let sequenceLabel = conflictTriggered ? '冲突提示 · 待人工复核' : '未达到连续提示条件';
  if (!conflictTriggered && analyzed.length > 0) {
    const countOf = (cls) => analyzed.filter(f => f.sceneClass === cls).length;
    if (countOf('dance_sync') >= 3) {
      sequenceClass = 'dance_sync';
      sequenceLabel = '街舞/广场舞（请对照复核）';
    } else if (countOf('hug_friendly') >= 2) {
      sequenceClass = 'hug_friendly';
      sequenceLabel = '朋友拥抱（请对照复核）';
    } else if (countOf('street_performance') >= 4) {
      sequenceClass = 'street_performance';
      sequenceLabel = '街头表演/围观（请对照复核）';
    } else if (countOf('playful_horseplay') >= 2) {
      sequenceClass = 'playful_horseplay';
      sequenceLabel = '嬉戏打闹（请对照复核）';
    }
  }

  const available = contextFrames.filter(f => !f.placeholder);
  const pre = available.filter(f => f.role === 'pre').length;
  const post = available.filter(f => f.role === 'post').length;
  const peak = available.reduce((top,f) => !top || f.conflictScore > top.conflictScore ? f : top, null);
  const first = available.find(f => f.isFrameConflict);
  const contrast = available.find(f => !f.isFrameConflict && ['dance_sync','hug_friendly','street_performance','playful_horseplay'].includes(f.sceneClass))
    || available.find(f => !f.isFrameConflict);
  const focus = [];
  for (const [label,f] of [['首次达线',first],['分值最高',peak],['对照动作',contrast]]) {
    if (f && !focus.some(x => x.slot === f.slotIndex)) focus.push({ label, slot:f.slotIndex, score:f.conflictScore });
  }

  const triggerFrame = conflictTriggered ? analyzed[triggerIdx] : null;
  const maxConflictScore = analyzed.length ? Math.max(...analyzed.map(f => f.temporalConflictScore)) : 0;
  const maxInferenceMs = analyzed.length ? Math.max(...analyzed.map(f => f.inferenceMs)) : 0;
  const avgInferenceMs = analyzed.length
    ? round2(analyzed.reduce((s, f) => s + f.inferenceMs, 0) / analyzed.length)
    : 0;

  return {
    ok: true,
    sequenceId,
    sequenceName,
    cameraId,
    cameraLocation,
    conflictThreshold: threshold,
    frameCount: analyzed.length,
    conflictTriggered,
    triggerFrameIndex: triggerIdx,
    sequenceClass,
    sequenceLabel,
    advisoryStatus: conflictTriggered ? '冲突提示 · 待人工复核' : '未达到连续提示条件',
    advisoryDisclaimer: '所有识别结果仅作「冲突提示 · 待人工复核」，系统不自动定性、不自动处置',
    autoDisposition: false,
    maxConflictScore: round2(maxConflictScore),
    avgInferenceMs,
    maxInferenceMs: round2(maxInferenceMs),
    contextFrameCount: contextFrames.length,
    availableFrameCount: available.length,
    preFrameCount: pre, postFrameCount: post,
    focus,
    review: {
      conflictScore: round2(maxConflictScore)/100, threshold,
      totalFrames: analyzed.length, highFrames: analyzed.filter(f => f.isFrameConflict).length,
      longestRun, danceFrames, gapCount, pre, post
    },
    contextFrames,
    triggerInfo: triggerFrame
      ? {
          triggerFrameIndex: triggerIdx,
          tSec: triggerFrame.tSec,
          offsetLabel: triggerFrame.offsetLabel,
          snapshotUrl: triggerFrame.imageUrl,
          conflictScore: triggerFrame.temporalConflictScore,
          inferenceMs: triggerFrame.inferenceMs,
          motion: triggerFrame.motion,
          detection: {...triggerFrame.analysis, conflictScore:triggerFrame.temporalConflictScore,
            reason:triggerFrame.reason ?? triggerFrame.analysis.reason,
            isConflictSuspected:true, threshold, review:{longestRun, danceFrames, totalFrames:analyzed.length, gapCount}}
        }
      : null,
    frames: analyzed.map(({ analysis, ...rest }) => rest)
  };
}
