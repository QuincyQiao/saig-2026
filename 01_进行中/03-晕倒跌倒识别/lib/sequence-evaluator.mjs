/**
 * Continuous Fall Duration Gate & Temporal Sequence Evaluator
 * - Default duration threshold: 10 seconds (configurable)
 * - Ensures transient slips/falls (< threshold) reset cleanly without false alarms
 * - Emits "救助提醒 · 待人工复核" after continuous fall duration > threshold
 */
// Use only adjacent regions to check continuity. No identity matching or persistent tracking.
function sameRegion(a, b) {
  if (!a || !b) return false;
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 && w * h > .15 * Math.min(a.width * a.height, b.width * b.height);
}

export async function evaluateSequence({
  engine,
  sequenceId,
  sequenceName,
  cameraId,
  cameraLocation,
  durationThresholdSec = 10,
  plannedShots = 0,
  frames = []
}) {
  const threshold = Math.max(1, Math.min(120, Number(durationThresholdSec) || 10));
  const sorted = [...frames].sort((a, b) => Number(a.tSec) - Number(b.tSec));

  let fallStartSec = null;
  let lastRegion = null;
  let lastWasPhoto = false;
  let continuityResets = 0;
  let maxContinuousFallSec = 0;
  let alertTriggered = false;
  let triggerInfo = null;
  const transientRecoveries = [];
  const frameResults = [];

  for (let i = 0; i < sorted.length; i++) {
    const f = sorted[i];
    const tSec = Number(f.tSec);
    const analysis = await engine.analyzeImage(f.absPath);
    const isFall = Boolean(analysis.isFallSuspected);

    let elapsedFallSec = 0;
    let frameState = 'normal';

    if (isFall && fallStartSec !== null && (analysis.photoInput || lastWasPhoto)) {
      const gap = tSec - Number(sorted[i-1].tSec);
      if (gap <= 0 || gap > Math.max(2, threshold / 2) ||
          !sameRegion(lastRegion, analysis.persons?.[0]?.bbox)) {
        fallStartSec = null;
        continuityResets++;
      }
    }
    lastWasPhoto = Boolean(analysis.photoInput);
    lastRegion = isFall ? analysis.persons?.[0]?.bbox : null;
    if (isFall) {
      if (fallStartSec === null) {
        fallStartSec = tSec;
      }
      elapsedFallSec = Math.max(0, Number((tSec - fallStartSec).toFixed(6)));
      if (elapsedFallSec > maxContinuousFallSec) {
        maxContinuousFallSec = elapsedFallSec;
      }

      // A fast burst can confirm recovery on the very next exposure. Never wait twice,
      // past the end of a burst, or when the next shot could cost the response window.
      const gap = tSec - Number(sorted[i-1]?.tSec);
      const confirmNext = analysis.photoInput && i+1 < plannedShots &&
        gap > 0 && gap <= 2.2 && elapsedFallSec + gap < 14 &&
        frameResults[i-1]?.elapsedFallSec <= threshold;
      if (elapsedFallSec > threshold && !confirmNext) {
        frameState = 'alert_triggered';
        if (!alertTriggered) {
          alertTriggered = true;
          const totalResponseSec = Number((elapsedFallSec + (analysis.inferenceMs || 0) / 1000).toFixed(3));
          triggerInfo = {
            triggerFrameIndex: i,
            fallStartSec,
            triggerTSec: tSec,
            continuousFallSec: elapsedFallSec,
            inferenceMs: analysis.inferenceMs,
            totalResponseSec,
            within15SecSLA: totalResponseSec <= 15,
            snapshotPath: f.relativePath || f.snapshotUrl,
            cameraId: cameraId || 'CAM-01',
            cameraLocation: cameraLocation || '黎黄陂路北口-CAM02',
            advisoryStatus: '救助提醒 · 待人工复核',
            detection: analysis
          };
        }
      } else {
        frameState = 'fall_counting';
      }
    } else {
      if (fallStartSec !== null) {
        const recoveredDuration = Number((tSec - fallStartSec).toFixed(6));
        transientRecoveries.push({
          fallStartSec,
          recoveredAtSec: tSec,
          durationSec: recoveredDuration,
          note: `第 ${tSec} 秒恢复正常动作，计时已清零。${recoveredDuration > threshold ? '恢复前的提示保留供复核。' : '未超过设定时长。'}`
        });
        fallStartSec = null;
      }
      frameState = 'normal';
    }

    frameResults.push({
      index: i,
      tSec,
      note: f.note || `T=${tSec}s`,
      imageUrl: f.relativePath ? `/${f.relativePath}` : f.snapshotUrl,
      isFallSuspected: isFall,
      visibilityReview: Boolean(analysis.visibilityReview),
      elapsedFallSec,
      thresholdSec: threshold,
      progressPct: Math.min(100, Math.round((elapsedFallSec / threshold) * 100)),
      frameState,
      postureClass: analysis.primaryPostureClass,
      postureLabel: analysis.primaryPostureLabel,
      inferenceMs: analysis.inferenceMs,
      engine: analysis.engine,
      primaryPerson: analysis.persons?.[0] || null
    });
  }

  return {
    ok: true,
    sequenceId: sequenceId || 'SEQ-CUSTOM',
    sequenceName: sequenceName || '自定义序列检测',
    cameraId: cameraId || 'CAM-01',
    cameraLocation: cameraLocation || '黎黄陂路北口-CAM02',
    durationThresholdSec: threshold,
    frameCount: frameResults.length,
    maxContinuousFallSec,
    alertTriggered,
    advisoryStatus: alertTriggered ? '救助提醒 · 待人工复核' : '未达到持续提示条件',
    autoDisposition: false,
    continuityResets,
    visibilityReviewCount: frameResults.filter(f=>f.visibilityReview).length,
    transientRecoveries,
    triggerInfo,
    frames: frameResults
  };
}
