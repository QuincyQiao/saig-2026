// ============================================================================
// SAIG 2026 #02 - Zone Intrusion, High-Speed Weaving & Traffic Flow Analytics
// Pure deterministic local math; every alert is strictly advisory ("待人工复核").
// ============================================================================

export const ADVISORY_BADGE = '提示 · 待人工复核';
export const ADVISORY_DISCLAIMER = '仅作辅助提示，须值班人员人工复核，系统不自动定性与处置';

export function pointInPolygon(px, py, points) {
  if (!Array.isArray(points) || points.length < 3) return false;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function boxIoU(a, b) {
  const ix1 = Math.max(a.x, b.x);
  const iy1 = Math.max(a.y, b.y);
  const ix2 = Math.min(a.x + a.w, b.x + b.w);
  const iy2 = Math.min(a.y + a.h, b.y + b.h);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 1e-9 ? inter / union : 0;
}

export function bboxEdgeDistanceNorm(a, b) {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
}

export function evaluateDetectionZones(det, zones) {
  const fx = Array.isArray(det.footPoint) ? det.footPoint[0] : det.bbox.x + det.bbox.w * 0.5;
  const fy = Array.isArray(det.footPoint) ? det.footPoint[1] : det.bbox.y + det.bbox.h * 0.88;

  const hitPedZones = [];
  const hitNoEntryZones = [];

  for (const z of zones || []) {
    if (!z || !Array.isArray(z.points) || z.points.length < 3) continue;
    const inside = pointInPolygon(fx, fy, z.points);
    if (!inside) continue;
    if (z.type === 'no_entry') hitNoEntryZones.push(z);
    else if (z.type === 'pedestrian') hitPedZones.push(z);
  }

  return {
    footPoint: [fx, fy],
    inPedestrianZone: hitPedZones.length > 0,
    inNoEntryZone: hitNoEntryZones.length > 0,
    pedestrianZoneNames: hitPedZones.map((z) => z.name),
    noEntryZoneNames: hitNoEntryZones.map((z) => z.name)
  };
}

export function evaluateFrameIntrusion(detections, zones, meta = {}) {
  const captureId = meta.captureId || 'UPLOAD';
  const cameraId = meta.cameraId || 'CAM-01';
  const cameraName = meta.cameraName || cameraId;
  const timestamp = meta.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19);

  const enrichedDetections = [];
  const alerts = [];

  for (const det of detections || []) {
    const zEval = evaluateDetectionZones(det, zones);
    let intrusionType = null;
    let severity = null;
    let zoneName = null;

    if (det.cls === 'motor_vehicle' && (zEval.inNoEntryZone || zEval.inPedestrianZone)) {
      intrusionType = 'motor_intrusion';
      severity = 'high';
      zoneName = zEval.noEntryZoneNames[0] || zEval.pedestrianZoneNames[0] || '禁行区';
    } else if (det.cls === 'non_motor_vehicle' && zEval.inNoEntryZone) {
      intrusionType = 'non_motor_intrusion';
      severity = 'medium';
      zoneName = zEval.noEntryZoneNames[0] || '禁行区';
    } else if (det.cls === 'non_motor_vehicle' && zEval.inPedestrianZone) {
      intrusionType = 'non_motor_pedestrian';
      severity = 'low';
      zoneName = zEval.pedestrianZoneNames[0] || '步行区';
    }

    const enriched = {
      ...det,
      inPedestrianZone: zEval.inPedestrianZone,
      inNoEntryZone: zEval.inNoEntryZone,
      intrusionType,
      zoneName
    };
    enrichedDetections.push(enriched);

    if (intrusionType === 'motor_intrusion' || intrusionType === 'non_motor_intrusion') {
      const alertId = `ALT-${captureId}-${det.id}`;
      const title =
        intrusionType === 'motor_intrusion'
          ? `提示 · 机动车驶入「${zoneName}」`
          : `提示 · 非机动车驶入「${zoneName}」`;
      alerts.push({
        id: alertId,
        captureId,
        cameraId,
        cameraName,
        timestamp,
        eventType: intrusionType,
        severity,
        title,
        detail: `${det.labelZh}接地点进入${zoneName}范围（置信度 ${Math.round(det.confidence * 100)}%），${ADVISORY_DISCLAIMER}。`,
        zoneName,
        targetClass: det.cls,
        targetLabelZh: det.labelZh,
        bbox: det.bbox,
        footPoint: zEval.footPoint,
        advisoryOnly: true,
        reviewRequired: true,
        statusBadge: ADVISORY_BADGE
      });
    }
  }

  return {
    detections: enrichedDetections,
    alerts
  };
}

export function analyzeSequence(seqSpec, frameEntries, zones, camera) {
  const metersPerNormWidth = camera?.metersPerNormWidth || 24.0;
  const imgW = camera?.frameWidth || 960;
  const imgH = camera?.frameHeight || 540;
  const dtDefault = seqSpec.dtSec || 0.8;

  // Evaluate each frame against current saved zones
  const evaluatedFrames = frameEntries.map((fe, idx) => {
    const evalRes = evaluateFrameIntrusion(fe.detection.detections, zones, {
      captureId: fe.capture.id,
      cameraId: fe.capture.cameraId,
      cameraName: fe.capture.cameraName,
      timestamp: fe.capture.timestamp
    });
    return {
      frameIndex: idx,
      captureId: fe.capture.id,
      imageFile: fe.capture.imageFile,
      timestamp: fe.capture.timestamp,
      epochSec: fe.capture.epochSec,
      title: fe.capture.title,
      counts: fe.detection.counts,
      elapsedMs: fe.detection.elapsedMs,
      detections: evalRes.detections,
      frameAlerts: evalRes.alerts
    };
  });

  // Track vehicles (non_motor_vehicle & motor_vehicle) across consecutive frames
  const tracks = [];
  let nextTrackNum = 1;

  for (let fi = 0; fi < evaluatedFrames.length; fi++) {
    const frame = evaluatedFrames[fi];
    const vehicles = frame.detections.filter((d) => d.cls === 'non_motor_vehicle' || d.cls === 'motor_vehicle');
    const peds = frame.detections.filter((d) => d.cls === 'pedestrian');

    const usedTracks = new Set();

    for (const v of vehicles) {
      const cx = v.bbox.x + v.bbox.w * 0.5;
      const cy = v.bbox.y + v.bbox.h * 0.5;

      // Find nearest open track of same class from previous frame
      let bestTrack = null;
      let bestDist = 0.36;
      for (const tr of tracks) {
        if (tr.cls !== v.cls || usedTracks.has(tr.id)) continue;
        const last = tr.points[tr.points.length - 1];
        if (last.frameIndex !== fi - 1) continue;
        const d = Math.hypot(cx - last.cx, cy - last.cy);
        if (d < bestDist) {
          bestDist = d;
          bestTrack = tr;
        }
      }

      // Compute nearest pedestrian clearance in this frame
      let minPedDistNorm = 1.0;
      let nearestPed = null;
      let nearbyPedCount = 0;
      for (const p of peds) {
        const edgeD = bboxEdgeDistanceNorm(v.bbox, p.bbox);
        if (edgeD < minPedDistNorm) {
          minPedDistNorm = edgeD;
          nearestPed = {
            cx: Math.round((p.bbox.x + p.bbox.w * 0.5) * 10000) / 10000,
            cy: Math.round((p.bbox.y + p.bbox.h * 0.5) * 10000) / 10000,
            bbox: p.bbox
          };
        }
        if (edgeD <= 0.16) nearbyPedCount++;
      }

      const minClearancePx = Math.round(minPedDistNorm * imgW * 10) / 10;
      const minClearanceMeters = Math.round(minPedDistNorm * metersPerNormWidth * 100) / 100;

      const pointEntry = {
        frameIndex: fi,
        captureId: frame.captureId,
        timestamp: frame.timestamp,
        epochSec: frame.epochSec,
        cx: Math.round(cx * 10000) / 10000,
        cy: Math.round(cy * 10000) / 10000,
        bbox: v.bbox,
        inPedestrianZone: v.inPedestrianZone,
        inNoEntryZone: v.inNoEntryZone,
        instSpeedKmh: 0,
        minPedDistNorm: Math.round(minPedDistNorm * 10000) / 10000,
        minClearancePx,
        minClearanceMeters,
        nearbyPedCount,
        nearestPed
      };

      if (bestTrack) {
        const prev = bestTrack.points[bestTrack.points.length - 1];
        const dt = Math.max(0.2, frame.epochSec - prev.epochSec || dtDefault);
        const dxM = (cx - prev.cx) * metersPerNormWidth;
        const dyM = (cy - prev.cy) * (metersPerNormWidth * (imgH / imgW));
        const speedMs = Math.hypot(dxM, dyM) / dt;
        pointEntry.instSpeedKmh = Math.round(speedMs * 3.6 * 10) / 10;
        bestTrack.points.push(pointEntry);
        usedTracks.add(bestTrack.id);
      } else {
        const tr = {
          id: `${seqSpec.id}-TRK-${nextTrackNum++}`,
          cls: v.cls,
          labelZh: v.labelZh,
          points: [pointEntry]
        };
        tracks.push(tr);
        usedTracks.add(tr.id);
      }
    }
  }

  // Summarize tracks and detect high-speed weaving / sustained motor intrusion
  const sequenceAlerts = [];
  const analyzedTracks = tracks.map((tr) => {
    const segSpeeds = tr.points.slice(1).map((p) => p.instSpeedKmh);
    const avgSpeedKmh = segSpeeds.length
      ? Math.round((segSpeeds.reduce((a, b) => a + b, 0) / segSpeeds.length) * 10) / 10
      : 0;
    const peakSpeedKmh = segSpeeds.length ? Math.max(...segSpeeds) : 0;
    const zoneFrames = tr.points.filter((p) => p.inPedestrianZone || p.inNoEntryZone).length;
    const noEntryFrames = tr.points.filter((p) => p.inNoEntryZone).length;
    const closePedFrames = tr.points.filter((p) => p.minPedDistNorm <= 0.16 && p.nearbyPedCount >= 1).length;
    const minClearanceNorm = Math.min(...tr.points.map((p) => p.minPedDistNorm));
    const minClearancePx = Math.round(minClearanceNorm * imgW * 10) / 10;
    const minClearanceMeters = Math.round(minClearanceNorm * metersPerNormWidth * 100) / 100;

    // Direction vector from start to end
    const first = tr.points[0];
    const last = tr.points[tr.points.length - 1];
    const headingDeg = Math.round((Math.atan2(last.cy - first.cy, last.cx - first.cx) * 180) / Math.PI);

    let eventType = 'compliant';
    let riskLevel = 'normal';

    if (
      tr.cls === 'non_motor_vehicle' &&
      tr.points.length >= 2 &&
      zoneFrames >= 2 &&
      (avgSpeedKmh >= 16.0 || peakSpeedKmh >= 18.0) &&
      minClearanceNorm <= 0.16 &&
      closePedFrames >= 2
    ) {
      eventType = 'high_speed_weaving';
      riskLevel = 'high';
      sequenceAlerts.push({
        id: `ALT-${seqSpec.id}-${tr.id}`,
        sequenceId: seqSpec.id,
        captureId: last.captureId,
        cameraId: seqSpec.cameraId,
        cameraName: seqSpec.cameraName,
        timestamp: `${first.timestamp} → ${last.timestamp.slice(11)}`,
        eventType: 'high_speed_weaving',
        severity: 'high',
        title: `提示 · 非机动车高速穿行人群（均速 ${avgSpeedKmh} km/h）`,
        detail: `连续 ${tr.points.length} 帧追踪显示非机动车在步行/禁行区内高速穿行（峰值 ${peakSpeedKmh} km/h），与周边行人最小安全距仅 ${minClearanceMeters} m（${minClearancePx} px），${ADVISORY_DISCLAIMER}。`,
        avgSpeedKmh,
        peakSpeedKmh,
        minClearanceMeters,
        minClearancePx,
        advisoryOnly: true,
        reviewRequired: true,
        statusBadge: ADVISORY_BADGE
      });
    } else if (tr.cls === 'motor_vehicle' && tr.points.length >= 2 && (noEntryFrames >= 2 || zoneFrames >= 2)) {
      eventType = 'motor_intrusion';
      riskLevel = 'high';
      sequenceAlerts.push({
        id: `ALT-${seqSpec.id}-${tr.id}`,
        sequenceId: seqSpec.id,
        captureId: last.captureId,
        cameraId: seqSpec.cameraId,
        cameraName: seqSpec.cameraName,
        timestamp: `${first.timestamp} → ${last.timestamp.slice(11)}`,
        eventType: 'motor_intrusion',
        severity: 'high',
        title: `提示 · 机动车持续驶入步行禁行区（均速 ${avgSpeedKmh} km/h）`,
        detail: `连续 ${zoneFrames} 帧检出机动车位于禁行/步行区内（最小行人间距 ${minClearanceMeters} m），${ADVISORY_DISCLAIMER}。`,
        avgSpeedKmh,
        peakSpeedKmh,
        minClearanceMeters,
        minClearancePx,
        advisoryOnly: true,
        reviewRequired: true,
        statusBadge: ADVISORY_BADGE
      });
    }

    return {
      ...tr,
      avgSpeedKmh,
      peakSpeedKmh,
      zoneFrames,
      noEntryFrames,
      closePedFrames,
      minClearanceNorm: Math.round(minClearanceNorm * 10000) / 10000,
      minClearancePx,
      minClearanceMeters,
      headingDeg,
      eventType,
      riskLevel
    };
  });

  const detectedPrimaryEvent = sequenceAlerts.some((a) => a.eventType === 'high_speed_weaving')
    ? 'high_speed_weaving'
    : sequenceAlerts.some((a) => a.eventType === 'motor_intrusion')
      ? 'motor_intrusion'
      : 'none';

  return {
    sequence: seqSpec,
    frames: evaluatedFrames,
    tracks: analyzedTracks,
    alerts: sequenceAlerts,
    detectedPrimaryEvent
  };
}

export function computeTrafficFlowStats(manifest, detectionMap, frameEvalMap, sequenceAnalyses) {
  const totals = { motor_vehicle: 0, non_motor_vehicle: 0, pedestrian: 0, totalTargets: 0, intrusionAlerts: 0, weavingAlerts: 0 };
  const byCamera = {};
  const byHour = {};

  for (const cam of manifest.cameras) {
    byCamera[cam.id] = {
      cameraId: cam.id,
      cameraName: cam.name,
      captures: 0,
      motor_vehicle: 0,
      non_motor_vehicle: 0,
      pedestrian: 0,
      intrusionAlerts: 0,
      weavingAlerts: 0
    };
  }

  for (const cap of manifest.captures) {
    const det = detectionMap[cap.id];
    const evalRes = frameEvalMap[cap.id];
    if (!det) continue;

    const mv = det.counts.motor_vehicle || 0;
    const nmv = det.counts.non_motor_vehicle || 0;
    const ped = det.counts.pedestrian || 0;
    const alts = evalRes?.alerts?.length || 0;

    totals.motor_vehicle += mv;
    totals.non_motor_vehicle += nmv;
    totals.pedestrian += ped;
    totals.totalTargets += mv + nmv + ped;
    totals.intrusionAlerts += alts;

    const cStat = byCamera[cap.cameraId];
    if (cStat) {
      cStat.captures++;
      cStat.motor_vehicle += mv;
      cStat.non_motor_vehicle += nmv;
      cStat.pedestrian += ped;
      cStat.intrusionAlerts += alts;
    }

    const h = cap.hourSlot;
    if (!byHour[h]) {
      byHour[h] = { hour: h, motor_vehicle: 0, non_motor_vehicle: 0, pedestrian: 0, alerts: 0 };
    }
    byHour[h].motor_vehicle += mv;
    byHour[h].non_motor_vehicle += nmv;
    byHour[h].pedestrian += ped;
    byHour[h].alerts += alts;
  }

  for (const sa of sequenceAnalyses || []) {
    const wCount = sa.alerts.filter((a) => a.eventType === 'high_speed_weaving').length;
    totals.weavingAlerts += wCount;
    if (byCamera[sa.sequence.cameraId]) {
      byCamera[sa.sequence.cameraId].weavingAlerts += wCount;
    }
  }

  const hourlyTrend = Object.values(byHour).sort((a, b) => a.hour.localeCompare(b.hour));
  const peakAlertHour = hourlyTrend.reduce((best, cur) => (cur.alerts > (best?.alerts ?? -1) ? cur : best), hourlyTrend[0] || null);

  return {
    totals,
    byCamera: Object.values(byCamera),
    hourlyTrend,
    peakAlertHour: peakAlertHour?.hour || '17:00'
  };
}

export function evaluateBenchmark(manifest, detectionMap, frameEvalMap, sequenceAnalyses) {
  const classes = ['motor_vehicle', 'non_motor_vehicle', 'pedestrian'];
  const perClass = {};
  for (const c of classes) {
    perClass[c] = { tp: 0, fp: 0, fn: 0, gtTotal: 0 };
  }

  let intrusionGT = 0;
  let intrusionTP = 0;
  let intrusionFP = 0;
  let intrusionFN = 0;
  const latencies = [];

  for (const cap of manifest.captures) {
    const det = detectionMap[cap.id];
    const evalRes = frameEvalMap[cap.id];
    if (!det || !evalRes) continue;
    latencies.push(det.elapsedMs || 0);

    const gts = cap.groundTruth || [];
    const preds = evalRes.detections || [];
    const matchedPred = new Set();

    // Greedy IoU matching for 3-class recognition accuracy
    for (const gt of gts) {
      perClass[gt.cls].gtTotal++;
      let bestIdx = -1;
      let bestIoU = 0.35;
      for (let i = 0; i < preds.length; i++) {
        if (matchedPred.has(i)) continue;
        const iou = boxIoU(gt, preds[i].bbox);
        if (iou > bestIoU) {
          bestIoU = iou;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0 && preds[bestIdx].cls === gt.cls) {
        perClass[gt.cls].tp++;
        matchedPred.add(bestIdx);
      } else {
        perClass[gt.cls].fn++;
      }
    }

    for (let i = 0; i < preds.length; i++) {
      if (!matchedPred.has(i)) {
        perClass[preds[i].cls].fp++;
      }
    }

    // Intrusion event recall & false positives against ground truth
    const gtIntrusions = gts.filter((g) => g.expectedIntrusion);
    const predAlerts = evalRes.alerts || [];
    intrusionGT += gtIntrusions.length;

    const matchedAlerts = new Set();
    for (const gi of gtIntrusions) {
      let hitIdx = -1;
      let bestIoU = 0.30;
      for (let j = 0; j < predAlerts.length; j++) {
        if (matchedAlerts.has(j)) continue;
        const iou = boxIoU(gi, predAlerts[j].bbox);
        if (iou > bestIoU) {
          bestIoU = iou;
          hitIdx = j;
        }
      }
      if (hitIdx >= 0) {
        intrusionTP++;
        matchedAlerts.add(hitIdx);
      } else {
        intrusionFN++;
      }
    }
    intrusionFP += predAlerts.length - matchedAlerts.size;
  }

  let totalTP = 0;
  let totalFP = 0;
  let totalFN = 0;
  const classMetrics = {};
  for (const c of classes) {
    const m = perClass[c];
    totalTP += m.tp;
    totalFP += m.fp;
    totalFN += m.fn;
    const prec = m.tp + m.fp > 0 ? m.tp / (m.tp + m.fp) : 1;
    const rec = m.tp + m.fn > 0 ? m.tp / (m.tp + m.fn) : 1;
    const acc = m.tp + m.fp + m.fn > 0 ? m.tp / (m.tp + m.fp + m.fn) : 1;
    classMetrics[c] = {
      ...m,
      precision: Math.round(prec * 1000) / 10,
      recall: Math.round(rec * 1000) / 10,
      accuracy: Math.round(acc * 1000) / 10
    };
  }

  const overallAccuracy = totalTP + totalFP + totalFN > 0 ? Math.round((totalTP / (totalTP + totalFP + totalFN)) * 1000) / 10 : 0;
  const intrusionRecall = intrusionGT > 0 ? Math.round((intrusionTP / intrusionGT) * 1000) / 10 : 100;
  const simulatedHours = manifest.totalSimulatedHours || 2.0;
  const falsePositivesPerHour = Math.round((intrusionFP / simulatedHours) * 100) / 100;

  const seqMatched = (sequenceAnalyses || []).filter((s) => s.detectedPrimaryEvent === s.sequence.expectedEvent).length;
  const seqTotal = (sequenceAnalyses || []).length;

  latencies.sort((a, b) => a - b);
  const avgLatencyMs = latencies.length ? Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 100) / 100 : 0;
  const maxLatencyMs = latencies.length ? latencies[latencies.length - 1] : 0;
  const p95LatencyMs = latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] : 0;

  return {
    sampleCount: manifest.captures.length,
    totalGroundTruthTargets: totalTP + totalFN,
    totalTP,
    totalFP,
    totalFN,
    overallAccuracy,
    classMetrics,
    intrusion: {
      expected: intrusionGT,
      tp: intrusionTP,
      fp: intrusionFP,
      fn: intrusionFN,
      recall: intrusionRecall,
      simulatedHours,
      falsePositivesPerHour
    },
    sequences: {
      total: seqTotal,
      matched: seqMatched,
      accuracy: seqTotal ? Math.round((seqMatched / seqTotal) * 1000) / 10 : 100
    },
    latency: {
      avgMs: avgLatencyMs,
      p95Ms: p95LatencyMs,
      maxMs: maxLatencyMs
    },
    passesAcceptance: {
      accuracyGe85: overallAccuracy >= 85,
      intrusionRecallGe80: intrusionRecall >= 80,
      falsePositivesLe3PerHour: falsePositivesPerHour <= 3,
      latencyLe1000Ms: maxLatencyMs <= 1000
    }
  };
}
