import {DEFAULT_THRESHOLD} from './sequence-evaluator.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REVIEW_LABELS = {
  pending_review: '待人工复核',
  confirmed_mediate: '已确认冲突派员劝解',
  marked_false_positive: '已标注打闹或表演误报',
  dismissed: '已解除提示'
};

const DISPATCH_LABELS = {
  none: '未派单',
  dispatched: '已派街面快反劝解',
  arrived_controlled: '已到场劝开稳控',
  false_alarm_performance: '实为街头表演误报',
  reinforcement_requested: '请求增援'
};

function formatLocalTimestamp(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

/**
 * Build a complete 11-frame context strip (前5张 + 触发帧 + 后5张) even for a single live-uploaded image.
 */
function ensureElevenFrameContext(contextFrames, snapshotUrl, detection, baseDate) {
  if (Array.isArray(contextFrames) && contextFrames.length === 11) {
    return contextFrames.map((f, idx) => {
      const offset = f.offsetFromTrigger ?? (idx - 5);
      const dt = new Date(baseDate.getTime() + (f.relativeSeconds ?? offset) * 1000);
      return {
        ...f,
        slotIndex: idx,
        offsetFromTrigger: offset,
        timestampDisplay: f.placeholder ? '' : (f.timestampDisplay || formatLocalTimestamp(dt))
      };
    });
  }

  // Single live photo fallback: populate 11 ring-buffer slots centered on trigger frame
  const out = [];
  for (let offset = -5; offset <= 5; offset++) {
    const dt = new Date(baseDate.getTime() + offset * 1000);
    const role = offset < 0 ? 'pre' : (offset === 0 ? 'trigger' : 'post');
    const roleLabel = offset < 0
      ? `前第 ${Math.abs(offset)} 张 (${offset}s)`
      : (offset === 0 ? '触发关键帧 (T=0s)' : `后第 ${offset} 张 (+${offset}s)`);
    out.push({
      slotIndex: offset + 5,
      placeholder: offset !== 0,
      offsetFromTrigger: offset,
      role,
      roleLabel,
      tSec: offset,
      offsetLabel: offset === 0 ? 'T=0s' : (offset > 0 ? `T+${offset}s` : `T${offset}s`),
      timestampDisplay: formatLocalTimestamp(dt),
      note: offset === 0 ? '导师现场上传触发帧（实时骨架提取）' : `现场单图环缓冲区占位帧（${roleLabel}）`,
      imageUrl: snapshotUrl,
      conflictScore: detection?.conflictScore ?? 0,
      isFrameConflict: Boolean(detection?.isConflictSuspected),
      sceneClass: detection?.sceneClass || 'physical_conflict_suspected',
      sceneLabel: detection?.sceneLabel || '疑似激烈肢体冲突',
      inferenceMs: detection?.inferenceMs ?? 0,
      engine: detection?.engine || 'apple_vision_body_pose',
      personCount: detection?.personCount ?? 0,
      summaryMetrics: detection?.summaryMetrics || null,
      persons: detection?.persons || [],
      pairInteractions: detection?.pairInteractions || []
    });
  }
  return out;
}

export class AlertStore {
  constructor(dataDir = path.join(ROOT, 'data')) {
    this.dataDir = dataDir;
    this.stateFile = path.join(this.dataDir, 'state.json');
    this.uploadsDir = path.join(this.dataDir, 'uploads');
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.uploadsDir, { recursive: true });
    this.state = this.load();
  }

  defaultState() {
    return {
      version: 1,
      revision: 1,
      config: {
        conflictThreshold: DEFAULT_THRESHOLD,
        preSnapshotCount: 5,
        postSnapshotCount: 5,
        offlineOnly: true,
        faceRecognitionDisabled: true,
        advisoryOnlyMode: true,
        displayNotice: '平安街区 · 公开模拟版 · 仅使用合成样例',
        cameraZones: [
          { id: 'CAM-LHP-01', location: '黎黄陂路北口-CAM01' },
          { id: 'CAM-SL-02', location: '胜利街路口-CAM02' },
          { id: 'CAM-JHL-03', location: '江汉路夜市入口-CAM03' },
          { id: 'CAM-BG-04', location: '巴公房子广场-CAM04' },
          { id: 'CAM-JT-05', location: '汉口江滩步广场-CAM05' },
          { id: 'CAM-PLZ-06', location: '胜利街社区广场-CAM06' }
        ]
      },
      alerts: [],
      seeded: false
    };
  }

  load() {
    try {
      if (fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.config && Array.isArray(parsed.alerts)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to clean state
    }
    const init = this.defaultState();
    this.save(init);
    return init;
  }

  save(nextState = this.state) {
    this.state = nextState;
    this.state.revision = (Number(this.state.revision) || 0) + 1;
    const tmp = `${this.stateFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFile);
  }

  getRevision() {
    return Number(this.state.revision) || 1;
  }

  getConfig() {
    return { ...this.state.config };
  }

  updateConfig(patch = {}) {
    if (patch.conflictThreshold !== undefined) {
      const val = Number(patch.conflictThreshold);
      if (Number.isFinite(val) && val >= 30 && val <= 90) {
        this.state.config.conflictThreshold = Math.round(val);
      }
    }
    // Red-line locks can NEVER be disabled
    this.state.config.offlineOnly = true;
    this.state.config.faceRecognitionDisabled = true;
    this.state.config.advisoryOnlyMode = true;
    this.state.config.preSnapshotCount = 5;
    this.state.config.postSnapshotCount = 5;
    this.save();
    return this.getConfig();
  }

  listAlerts() {
    return [...this.state.alerts].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  getAlert(alertId) {
    return this.state.alerts.find(a => a.id === alertId) || null;
  }

  listPatrolTasks() {
    return this.listAlerts().filter(a => a.dispatchState && a.dispatchState !== 'none');
  }

  createAlert({
    cameraId = 'CAM-LHP-01',
    cameraLocation = '黎黄陂路北口-CAM01',
    snapshotUrl,
    sourceType = 'sequence_monitor',
    sequenceId = null,
    sequenceName = null,
    detection,
    contextFrames = null,
    timestamp = new Date()
  }) {
    const dt = timestamp instanceof Date ? timestamp : new Date(timestamp);
    const idSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const id = `CFT-${dt.toISOString().slice(0, 10).replace(/-/g, '')}-${idSuffix}`;

    const fullContext = ensureElevenFrameContext(contextFrames, snapshotUrl, detection, dt);
    const participantIds = (detection?.persons || []).map(p => p.personId);

    const record = {
      id,
      participantIds: participantIds.length ? participantIds : ['PERSON-01', 'PERSON-02'], // Strictly anonymous
      personCount: detection?.personCount ?? participantIds.length,
      personalInfoIncluded: false,
      faceApiUsed: false,
      cameraId,
      cameraLocation,
      createdAt: dt.toISOString(),
      timestampDisplay: formatLocalTimestamp(dt),
      snapshotUrl,
      sourceType,
      sequenceId,
      sequenceName,
      conflictScore: detection?.conflictScore ?? 0,
      sceneClass: detection?.sceneClass || 'physical_conflict_suspected',
      sceneLabel: detection?.sceneLabel || '疑似激烈肢体冲突',
      advisoryStatus: '冲突提示 · 待人工复核',
      advisoryDisclaimer: '所有识别结果仅作「冲突提示 · 待人工复核」，系统不自动定性、不自动处置',
      autoDisposition: false,
      reviewState: 'pending_review',
      reviewLabel: REVIEW_LABELS.pending_review,
      reviewHistory: [],
      dispatchState: 'none',
      dispatchLabel: DISPATCH_LABELS.none,
      dispatchedAt: null,
      dispatchedAtDisplay: null,
      dispatchedUnit: null,
      dispatchNote: '',
      patrolReport: null,
      patrolHistory: [],
      board10Push: null,
      preSnapshotCount: fullContext.filter(f=>!f.placeholder && f.role==='pre').length,
      postSnapshotCount: fullContext.filter(f=>!f.placeholder && f.role==='post').length,
      availableFrameCount: fullContext.filter(f=>!f.placeholder).length,
      observedThreshold: detection?.threshold ?? this.state.config.conflictThreshold,
      reviewEvidence: detection?.review || null,
      contextFrameCount: fullContext.length,
      contextFrames: fullContext,
      summaryMetrics: detection?.summaryMetrics || null,
      persons: detection?.persons || [],
      pairInteractions: detection?.pairInteractions || [],
      reason: detection?.reason || '检测到多人近距离激烈挥臂与推搡冲撞特征，请值班人员人工复核',
      inferenceMs: detection?.inferenceMs ?? 0,
      engine: detection?.engine || 'apple_vision_body_pose'
    };

    this.state.alerts.unshift(record);
    if (this.state.alerts.length > 60) {
      this.state.alerts = this.state.alerts.slice(0, 60);
    }
    this.save();
    return record;
  }

  reviewAlert(alertId, action, operatorNote = '') {
    const validActions = ['confirmed_mediate', 'marked_false_positive', 'dismissed'];
    if (!validActions.includes(action)) {
      throw new Error(`Invalid review action: ${action}`);
    }
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;

    const now = new Date();
    const cleanNote = String(operatorNote || '').slice(0, 200);
    if (['marked_false_positive','dismissed'].includes(action) &&
        ['dispatched','reinforcement_requested'].includes(alert.dispatchState)) {
      alert.dispatchState = 'none';
      alert.dispatchLabel = '指挥席已解除任务';
    }
    alert.reviewState = action;
    alert.reviewLabel = REVIEW_LABELS[action];
    alert.reviewedAt = now.toISOString();
    alert.reviewedAtDisplay = formatLocalTimestamp(now);
    alert.reviewHistory.push({
      action,
      label: REVIEW_LABELS[action],
      operatorNote: cleanNote,
      reviewedAt: now.toISOString(),
      reviewedAtDisplay: formatLocalTimestamp(now)
    });

    if (action === 'confirmed_mediate') {
      if (!alert.dispatchState || alert.dispatchState === 'none') {
        alert.dispatchState = 'dispatched';
        alert.dispatchLabel = DISPATCH_LABELS.dispatched;
        alert.dispatchedAt = now.toISOString();
        alert.dispatchedAtDisplay = formatLocalTimestamp(now);
        alert.dispatchedUnit = alert.dispatchedUnit || '街面快反组-01';
        alert.dispatchNote = cleanNote;
        alert.patrolHistory = Array.isArray(alert.patrolHistory) ? alert.patrolHistory : [];
        alert.patrolHistory.push({
          type: 'dispatch',
          status: 'dispatched',
          label: DISPATCH_LABELS.dispatched,
          unit: alert.dispatchedUnit,
          note: cleanNote || '指挥席人工确认并派发街面劝解',
          at: now.toISOString(),
          atDisplay: formatLocalTimestamp(now)
        });
      }
    }

    this.save();
    return alert;
  }

  dispatchAlert(alertId, { unit = '街面快反组-01', note = '' } = {}) {
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;

    const now = new Date();
    const cleanUnit = String(unit || '街面快反组-01').trim().slice(0, 40) || '街面快反组-01';
    const cleanNote = String(note || '').trim().slice(0, 200);

    if (alert.reviewState === 'pending_review') {
      alert.reviewState = 'confirmed_mediate';
      alert.reviewLabel = REVIEW_LABELS.confirmed_mediate;
      alert.reviewedAt = now.toISOString();
      alert.reviewedAtDisplay = formatLocalTimestamp(now);
      alert.reviewHistory.push({
        action: 'confirmed_mediate',
        label: REVIEW_LABELS.confirmed_mediate,
        operatorNote: cleanNote || `派发 ${cleanUnit} 到场劝解`,
        reviewedAt: now.toISOString(),
        reviewedAtDisplay: formatLocalTimestamp(now)
      });
    }

    alert.dispatchState = 'dispatched';
    alert.dispatchLabel = DISPATCH_LABELS.dispatched;
    alert.dispatchedAt = now.toISOString();
    alert.dispatchedAtDisplay = formatLocalTimestamp(now);
    alert.dispatchedUnit = cleanUnit;
    alert.dispatchNote = cleanNote;
    alert.patrolHistory = Array.isArray(alert.patrolHistory) ? alert.patrolHistory : [];
    alert.patrolHistory.push({
      type: 'dispatch',
      status: 'dispatched',
      label: DISPATCH_LABELS.dispatched,
      unit: cleanUnit,
      note: cleanNote || `已下发触发帧与关键帧缩略至 ${cleanUnit}`,
      at: now.toISOString(),
      atDisplay: formatLocalTimestamp(now)
    });

    this.save();
    return alert;
  }

  submitPatrolReport(alertId, { status, note = '', unit = '' } = {}) {
    const validStatuses = ['arrived_controlled', 'false_alarm_performance', 'reinforcement_requested'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid patrol report status: ${status}`);
    }
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;

    const now = new Date();
    const cleanUnit = String(unit || alert.dispatchedUnit || '街面快反组-01').trim().slice(0, 40) || '街面快反组-01';
    const cleanNote = String(note || '').trim().slice(0, 200);
    const label = DISPATCH_LABELS[status];

    // 现场主动排除误报可记人工反馈，不能由回传反向补建派单。
    alert.dispatchState = status;
    alert.dispatchLabel = label;
    alert.patrolReport = {
      status,
      label,
      unit: cleanUnit,
      note: cleanNote,
      reportedAt: now.toISOString(),
      reportedAtDisplay: formatLocalTimestamp(now)
    };
    alert.patrolHistory = Array.isArray(alert.patrolHistory) ? alert.patrolHistory : [];
    alert.patrolHistory.push({
      type: 'patrol_report',
      status,
      label,
      unit: cleanUnit,
      note: cleanNote || label,
      at: now.toISOString(),
      atDisplay: formatLocalTimestamp(now)
    });

    if (status === 'false_alarm_performance') {
      alert.reviewState = 'marked_false_positive';
      alert.reviewLabel = REVIEW_LABELS.marked_false_positive;
      alert.reviewedAt = now.toISOString();
      alert.reviewedAtDisplay = formatLocalTimestamp(now);
      alert.reviewHistory.push({
        action: 'marked_false_positive',
        label: REVIEW_LABELS.marked_false_positive,
        operatorNote: `[街面快反回传] ${cleanNote || '实为街头表演误报'}`,
        reviewedAt: now.toISOString(),
        reviewedAtDisplay: formatLocalTimestamp(now)
      });
    }

    this.save();
    return alert;
  }

  recordBoard10Push(alertId, pushResult = {}) {
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;
    const now = new Date();
    alert.board10Push = {
      ...pushResult,
      recordedAt: now.toISOString(),
      recordedAtDisplay: formatLocalTimestamp(now)
    };
    this.save();
    return alert;
  }

  getStats() {
    const all = this.state.alerts;
    return {
      total: all.length,
      pending: all.filter(a => a.reviewState === 'pending_review').length,
      confirmedMediate: all.filter(a => a.reviewState === 'confirmed_mediate').length,
      markedFalsePositive: all.filter(a => a.reviewState === 'marked_false_positive').length,
      dismissed: all.filter(a => a.reviewState === 'dismissed').length,
      dispatchedActive: all.filter(a => a.dispatchState === 'dispatched' || a.dispatchState === 'reinforcement_requested').length,
      patrolControlled: all.filter(a => a.dispatchState === 'arrived_controlled').length,
      reinforcementRequested: all.filter(a => a.dispatchState === 'reinforcement_requested').length
    };
  }

  resetAlerts() {
    this.state.alerts = [];
    this.state.seeded = false;
    this.save();
  }

  markSeeded() {
    this.state.seeded = true;
    this.save();
  }
}
