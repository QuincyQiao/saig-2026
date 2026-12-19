// Chronological Cross-Camera Trajectory Builder & Travel Time Estimator
// Calibrated to Jiang'an Ping'an Block (Bagong House -> Lihuangpi Rd -> Yanqingli -> Yanjiang Ave)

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
  const k1 = `${camA}:${camB}`;
  const k2 = `${camB}:${camA}`;
  if (DISTANCE_MATRIX_M[k1] !== undefined) return DISTANCE_MATRIX_M[k1];
  if (DISTANCE_MATRIX_M[k2] !== undefined) return DISTANCE_MATRIX_M[k2];
  const a = cameraMap.get(camA);
  const b = cameraMap.get(camB);
  if (!a || !b) return 350;
  const pxDist = Math.hypot(a.mapX - b.mapX, a.mapY - b.mapY);
  return Math.round(pxDist * 1.65);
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
    totalDistanceM += distM;
    totalDurationSec += deltaSec;

    let inferredMode = '同点位停留/折返';
    let speedKmh = 0;
    let estimatedWalkMin = Math.round((distM / 72) * 10) / 10; // ~1.2 m/s (72 m/min)
    let estimatedBikeMin = Math.round((distM / 220) * 10) / 10; // ~3.67 m/s (13.2 km/h)

    if (distM > 0 && deltaSec > 0) {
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
  const predictedRoute = computePredictedRoute(confirmedNodes.length ? confirmedNodes : nodes, segments, cameras);

  return {
    advisoryNotice: '辅助线索提示 · 待人工复核（系统不自动定性、不自动处置）',
    nodeCount: nodes.length,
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

const CORRIDOR_ROADS = {
  'CAM-01->CAM-02': '黎黄陂路步行街（东南向）',
  'CAM-02->CAM-03': '黎黄陂路 · 延庆里段（东南向）',
  'CAM-03->CAM-04': '胜利街 · 延庆里段 → 沿江大道',
  'CAM-04->CAM-03': '沿江大道 → 胜利街（西北折返）',
  'CAM-03->CAM-02': '延庆里 → 黎黄陂路步行街（西北折返）',
  'CAM-02->CAM-01': '黎黄陂路 → 巴公房子路口（西北折返）'
};

export function computePredictedRoute(nodes, segments = [], cameras = []) {
  if (!nodes || !nodes.length || !cameras.length) {
    return null;
  }
  const cameraMap = new Map(cameras.map((c) => [c.id, c]));
  const last = nodes[nodes.length - 1];
  const lastIdx = cameras.findIndex((c) => c.id === last.cameraId);

  // Determine direction from distinct cameras in chronological order
  const distinctCams = [];
  for (const n of nodes) {
    if (!distinctCams.length || distinctCams[distinctCams.length - 1] !== n.cameraId) {
      distinctCams.push(n.cameraId);
    }
  }

  let dir = 1; // +1 along CAM-01 -> CAM-04 corridor, -1 reverse
  if (distinctCams.length >= 2) {
    const prevIdx = cameras.findIndex((c) => c.id === distinctCams[distinctCams.length - 2]);
    if (prevIdx >= 0 && lastIdx >= 0) {
      dir = lastIdx >= prevIdx ? 1 : -1;
    }
  } else if (lastIdx === cameras.length - 1) {
    dir = -1;
  }

  // Estimate speed from last inter-camera segment if available
  const interSegs = (segments || []).filter((s) => !s.isSameCamera && s.deltaSec > 0);
  const lastInterSeg = interSegs.length ? interSegs[interSegs.length - 1] : null;
  const avgMps = lastInterSeg
    ? Math.max(0.8, Math.min(6.0, lastInterSeg.distanceMeters / lastInterSeg.deltaSec))
    : 1.25;
  const inferredMode = avgMps >= 2.8 ? '骑行/电动车推算' : avgMps >= 1.8 ? '快步/慢跑推算' : '步行推算';

  const nextIdx = lastIdx >= 0 ? lastIdx + dir : -1;
  const hasNextCamera = nextIdx >= 0 && nextIdx < cameras.length;

  if (hasNextCamera) {
    const nextCam = cameras[nextIdx];
    const distM = getDistanceMeters(last.cameraId, nextCam.id, cameraMap);
    const etaMin = Math.max(1, Math.round((distM / avgMps / 60) * 10) / 10);
    const roadKey = `${last.cameraId}->${nextCam.id}`;
    const corridorRoad = CORRIDOR_ROADS[roadKey] || `${last.cameraName} → ${nextCam.name}`;
    const directionWord = dir > 0 ? '东南向推进' : '西北向折返';
    const pathChain = distinctCams.map((cid) => {
      const c = cameraMap.get(cid);
      return `${cid} ${c?.name || ''}`.trim();
    }).join(' → ');

    return {
      status: 'corridor-next',
      directionWord,
      fromCameraId: last.cameraId,
      fromCameraName: last.cameraName,
      nextCameraId: nextCam.id,
      nextCameraName: nextCam.name,
      nextArea: nextCam.area,
      corridorRoad,
      distanceMeters: distM,
      etaMinutes: etaMin,
      etaText: `约 ${etaMin} 分钟`,
      inferredMode,
      headline: `研判${directionWord}：沿${corridorRoad}前往 ${nextCam.id} ${nextCam.name}`,
      corridorPath: `${pathChain} ⇢ [推断去向] ${nextCam.id} ${nextCam.name}`,
      patrolAdvice: `建议街面巡防在 ${nextCam.id} ${nextCam.name}（${nextCam.area}）及沿线巷口开展外观协查引导（预计 ${etaMin} 分钟内抵达）`,
      disclaimer: '辅助推算路线 · 仅作街面巡防参考，不作自动定性'
    };
  }

  // Terminal corridor point (e.g. already reached CAM-04 沿江大道口 or CAM-01 巴公房子路口)
  const isEastEnd = lastIdx === cameras.length - 1;
  const terminalTarget = isEastEnd ? '汉口江滩漫步道 / 沿江大道东侧闸口' : '鄱阳街 / 巴公房子西侧路口';
  const roadName = isEastEnd ? '沿江大道 · 江滩漫步带' : '鄱阳街 · 黎黄陂路西口';
  const distM = 360;
  const etaMin = Math.max(1, Math.round((distM / avgMps / 60) * 10) / 10);
  const pathChain = distinctCams.map((cid) => {
    const c = cameraMap.get(cid);
    return `${cid} ${c?.name || ''}`.trim();
  }).join(' → ');

  return {
    status: 'terminal-dispersal',
    directionWord: isEastEnd ? '沿江方向扩散' : '西口方向扩散',
    fromCameraId: last.cameraId,
    fromCameraName: last.cameraName,
    nextCameraId: isEastEnd ? 'RIVERFRONT-EXIT' : 'WEST-EXIT',
    nextCameraName: terminalTarget,
    nextArea: roadName,
    corridorRoad: roadName,
    distanceMeters: distM,
    etaMinutes: etaMin,
    etaText: `约 ${etaMin} 分钟`,
    inferredMode,
    headline: `研判末端扩散方向：由 ${last.cameraId} ${last.cameraName} 趋向 ${terminalTarget}`,
    corridorPath: `${pathChain} ⇢ [推断去向] ${terminalTarget}`,
    patrolAdvice: `建议在 ${last.cameraName} 周边及 ${terminalTarget} 入口处布控协查，防止脱离街区主通道`,
    disclaimer: '辅助推算路线 · 仅作街面巡防参考，不作自动定性'
  };
}
