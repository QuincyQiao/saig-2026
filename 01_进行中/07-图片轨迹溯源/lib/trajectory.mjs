// Chronological Cross-Camera Trajectory Builder & Travel Time Estimator
// 合成街区示意距离仅用于演练。缺少点位或距离时不估算。

const DISTANCE_MATRIX_M = {
  'CAM-01:CAM-02': 380,
  'CAM-02:CAM-03': 340,
  'CAM-03:CAM-04': 420,
  'CAM-01:CAM-03': 710,
  'CAM-02:CAM-04': 750,
  'CAM-01:CAM-04': 1120
};

export function getDistanceMeters(camA, camB, cameraMap) {
  if (camA === camB) return 0;
  if (!cameraMap.has(camA) || !cameraMap.has(camB)) return null;
  const k1 = `${camA}:${camB}`;
  const k2 = `${camB}:${camA}`;
  if (DISTANCE_MATRIX_M[k1] !== undefined) return DISTANCE_MATRIX_M[k1];
  if (DISTANCE_MATRIX_M[k2] !== undefined) return DISTANCE_MATRIX_M[k2];
  const a = cameraMap.get(camA), b = cameraMap.get(camB);
  const measured = a?.distances?.[camB] ?? b?.distances?.[camA];
  return Number.isFinite(measured) && measured > 0 ? measured : null;
}

export function formatDuration(sec) {
  if (sec <= 0) return '0秒';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}秒`;
  if (s === 0) return `${m}分钟`;
  return `${m}分${String(s).padStart(2, '0')}秒`;
}

export function buildTrajectory({ hits, capturesById, cameras, reviews = {} }) {
  const cameraMap = new Map(cameras.map((c) => [c.id, c]));

  // Active points: all matched hits not explicitly rejected by duty officer
  const activeHits = hits
    .filter((h) => (reviews[h.imageId]?.status || 'pending') !== 'rejected')
    .map((h) => {
      const cap = capturesById.get(h.imageId);
      const cam = cap ? cameraMap.get(cap.cameraId) : null;
      return {
        captureId: h.imageId,
        cameraId: cap?.cameraId || 'UNKNOWN',
        cameraName: cap?.cameraName || '未知点位',
        area: cam?.area || '',
        mapX: cam?.mapX ?? 480,
        mapY: cam?.mapY ?? 280,
        timestamp: cap?.timestamp || '',
        shortTime: (cap?.timestamp || '').slice(11, 16) || '',
        epochSec: cap?.epochSec ?? 0,
        score: h.score,
        reviewStatus: reviews[h.imageId]?.status || 'pending',
        reviewNote: reviews[h.imageId]?.note || '',
        bbox: h.bbox,
        effectiveBbox: h.effectiveBbox,
        headMasked: h.headMasked,
        headMaskRatio: h.headMaskRatio,
        dimensions: h.dimensions,
        imageFile: cap?.imageFile || ''
      };
    })
    .sort((a, b) => a.epochSec - b.epochSec || a.captureId.localeCompare(b.captureId));

  const nodes = activeHits.map((item, idx) => ({
    seq: idx + 1,
    circleLabel: ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'][idx] || String(idx + 1),
    ...item
  }));

  const segments = [];
  let totalDistanceM = 0;
  let totalDurationSec = 0;

  for (let i = 0; i < nodes.length - 1; i++) {
    const from = nodes[i];
    const to = nodes[i + 1];
    const distM = getDistanceMeters(from.cameraId, to.cameraId, cameraMap);
    const deltaSec = Math.max(0, to.epochSec - from.epochSec);
    totalDistanceM = distM == null || totalDistanceM == null ? null : totalDistanceM + distM;
    totalDurationSec += deltaSec;

    let inferredMode = '同点位停留/折返';
    let speedKmh = null;
    let estimatedWalkMin = Math.round((distM / 72) * 10) / 10; // ~1.2 m/s (72 m/min)
    let estimatedBikeMin = Math.round((distM / 220) * 10) / 10; // ~3.67 m/s (13.2 km/h)

    if (distM == null || (distM > 0 && deltaSec === 0)) {
      inferredMode = distM == null ? '缺少示意距离' : '时刻重叠，请核对';
      estimatedWalkMin = estimatedBikeMin = null;
    } else if (distM > 0 && deltaSec > 0) {
      const mps = distM / deltaSec;
      speedKmh = Math.round(mps * 3.6 * 10) / 10;
      if (mps < 1.8) inferredMode = '步行推算';
      else if (mps < 2.8) inferredMode = '快步/慢跑推算';
      else if (mps < 6.5) inferredMode = '骑行/电动车推算';
      else inferredMode = '较快移动（建议人工核实）';
    } else if (distM === 0) {
      estimatedWalkMin = 0;
      estimatedBikeMin = 0;
    }

    segments.push({
      index: i + 1,
      fromSeq: from.seq,
      toSeq: to.seq,
      fromCaptureId: from.captureId,
      toCaptureId: to.captureId,
      fromCameraId: from.cameraId,
      toCameraId: to.cameraId,
      fromCameraName: from.cameraName,
      toCameraName: to.cameraName,
      fromX: from.mapX,
      fromY: from.mapY,
      toX: to.mapX,
      toY: to.mapY,
      distanceMeters: distM,
      deltaSec,
      deltaText: formatDuration(deltaSec),
      speedKmh,
      inferredMode,
      estimatedWalkMin,
      estimatedBikeMin,
      isSameCamera: from.cameraId === to.cameraId
    });
  }

  const coveredCameras = [...new Set(nodes.map((n) => n.cameraId))];
  const summaryChain = nodes.map((n) => `${n.circleLabel} ${n.shortTime} ${n.cameraId}`).join(' → ');
  const confirmedNodes = nodes.filter((n) => n.reviewStatus === 'confirmed');
  const lastConfirmedNode = confirmedNodes.length ? confirmedNodes[confirmedNodes.length - 1] : null;
  const predictedRoute = computePredictedRoute(confirmedNodes, segments, cameras);
  const inconsistent = segments.filter(s=>!s.isSameCamera && s.deltaSec === 0);
  const pendingNodes = nodes.filter(n=>n.reviewStatus==='pending');
  const focus = pendingNodes.find(n=>inconsistent.some(edge=>[edge.fromCaptureId,edge.toCaptureId].includes(n.captureId)))
    || [...pendingNodes].sort((a,b)=>a.score-b.score)[0];

  return {
    advisoryNotice: '辅助线索提示 · 待人工复核（系统不自动定性、不自动处置）',
    nodeCount: nodes.length,
    reviewFocus: focus ? {captureId:focus.captureId, score:focus.score,
      reason:inconsistent.some(edge=>[edge.fromCaptureId,edge.toCaptureId].includes(focus.captureId))?'同一时刻跨点位':'待核候选中相似度最低'} : null,
    timeConflicts: inconsistent.length,
    confirmedCameras:new Set(confirmedNodes.map(n=>n.cameraId)).size,
    confirmedCount: confirmedNodes.length,
    lastConfirmedNode,
    predictedRoute,
    coveredCameras,
    coveredCameraCount: coveredCameras.length,
    totalDistanceMeters: totalDistanceM,
    totalDurationSec,
    totalDurationText: formatDuration(totalDurationSec),
    chronologicalValid: nodes.every((n, i) => i === 0 || n.epochSec >= nodes[i - 1].epochSec),
    summaryChain,
    nodes,
    segments
  };
}

// 保留兼容字段，只给合成地图上可复核的相邻点。没有观测就没有方向和到达时间。
export function computePredictedRoute(nodes, _segments = [], cameras = []) {
  const checked = (nodes || []).filter(n=>n.reviewStatus==='confirmed');
  if (checked.length < 2 || checked.some((n,i)=>i && n.epochSec<=checked[i-1].epochSec && n.cameraId!==checked[i-1].cameraId)) return null;
  const last = checked.at(-1);
  const previous = checked.findLast(n=>n.cameraId!==last.cameraId);
  if (!previous || !Number.isFinite(previous.epochSec) || !Number.isFinite(last.epochSec) || last.epochSec<=previous.epochSec) return null;
  const from = cameras.findIndex(c=>c.id===previous.cameraId);
  const to = cameras.findIndex(c=>c.id===last.cameraId);
  if (from<0 || to<0) return null;
  const adjacent = cameras[to + Math.sign(to-from)];
  if (!adjacent) return null;
  return {
    status:'neighbor-review',
    fromCameraId:last.cameraId, fromCameraName:last.cameraName,
    nextCameraId:adjacent.id, nextCameraName:adjacent.name,
    headline:`沿已核对顺序，可对照相邻点位 ${adjacent.name}`,
    patrolAdvice:`最后核对的抓拍在 ${last.cameraName}，请对照相邻点位的合成样例，检查有无相似物品。`,
    disclaimer:'相邻点位只供回看，未确认经过或抵达'
  };
}
