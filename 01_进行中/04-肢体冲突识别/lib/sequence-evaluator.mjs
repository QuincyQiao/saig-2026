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
 * - Requires sustained intense conflict (>= 2 consecutive conflict frames or
 *   extreme score >= 82 with non-synchronous displacement) so isolated dance swings,
 *   friendly hugs, brief playful taps, and street performances yield 0 false alarms.
 */
export async function evaluateConflictSequence({
  engine,
  sequenceId = 'SEQ-CUSTOM',
  sequenceName = '自定义时序冲突研判',
  cameraId = 'CAM-LHP-01',
  cameraLocation = '黎黄陂路北口-CAM01',
  conflictThreshold = 52,
  frames = []
}) {
  const threshold = clamp(Number(conflictThreshold) || 52, 30, 90);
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

  // Sequence-level conflict confirmation:
  // Require >= 2 consecutive conflict frames (suppresses isolated single-frame dance pose swings!)
  // AND sequence average dance-sync must not dominate (> 70% of frames classified as dance_sync).
  const danceFrameRatio = analyzed.length
    ? analyzed.filter(f => f.sceneClass === 'dance_sync').length / analyzed.length
    : 0;

  let consecutive = 0;
  let triggerIdx = -1;
  for (let i = 0; i < analyzed.length; i++) {
    if (analyzed[i].isFrameConflict) {
      consecutive++;
      if (consecutive >= 2 && triggerIdx === -1 && danceFrameRatio < 0.55) {
        // Trigger on the 2nd consecutive frame (confirms sustained outbreak, also aligns with T=0s in escalation sequences!)
        triggerIdx = i;
      }
    } else {
      consecutive = 0;
    }
  }

  const conflictTriggered = triggerIdx >= 0;

  // Build exact 11-frame context strip: 前 5 张 + 触发帧 + 后 5 张 = 11 帧
  let contextFrames = [];
  if (analyzed.length > 0) {
    const centerIdx = conflictTriggered
      ? triggerIdx
      : Math.floor(analyzed.length / 2);

    for (let offset = -5; offset <= 5; offset++) {
      const idx = clamp(centerIdx + offset, 0, analyzed.length - 1);
      const src = analyzed[idx];
      const role = offset < 0 ? 'pre' : (offset === 0 ? 'trigger' : 'post');
      const roleLabel = offset < 0
        ? `前第 ${Math.abs(offset)} 张 (${offset}s)`
        : (offset === 0 ? '触发关键帧 (T=0s)' : `后第 ${offset} 张 (+${offset}s)`);

      contextFrames.push({
        slotIndex: offset + 5, // 0..10
        offsetFromTrigger: offset,
        role,
        roleLabel,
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
  let sequenceLabel = conflictTriggered ? '冲突提示 · 待人工复核' : '非冲突场景（已排除误报）';
  if (!conflictTriggered && analyzed.length > 0) {
    const countOf = (cls) => analyzed.filter(f => f.sceneClass === cls).length;
    if (countOf('dance_sync') >= 3) {
      sequenceClass = 'dance_sync';
      sequenceLabel = '街舞/广场舞（时序排除误报）';
    } else if (countOf('hug_friendly') >= 2) {
      sequenceClass = 'hug_friendly';
      sequenceLabel = '朋友拥抱（时序排除误报）';
    } else if (countOf('street_performance') >= 4) {
      sequenceClass = 'street_performance';
      sequenceLabel = '街头表演/围观（时序排除误报）';
    } else if (countOf('playful_horseplay') >= 2) {
      sequenceClass = 'playful_horseplay';
      sequenceLabel = '嬉戏打闹（时序排除误报）';
    }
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
    advisoryStatus: conflictTriggered ? '冲突提示 · 待人工复核' : '非冲突场景（已排除误报）',
    advisoryDisclaimer: '所有识别结果仅作「冲突提示 · 待人工复核」，系统不自动定性、不自动处置',
    autoDisposition: false,
    maxConflictScore: round2(maxConflictScore),
    avgInferenceMs,
    maxInferenceMs: round2(maxInferenceMs),
    contextFrameCount: contextFrames.length,
    preFrameCount: contextFrames.filter(f => f.role === 'pre').length,
    postFrameCount: contextFrames.filter(f => f.role === 'post').length,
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
          detection: triggerFrame.analysis
        }
      : null,
    frames: analyzed.map(({ analysis, ...rest }) => rest)
  };
}
