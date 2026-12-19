import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REVIEW_LABELS = {
  pending_review: '待人工复核',
  confirmed_dispatch: '已确认派员查看',
  marked_normal: '已标注正常动作',
  dismissed: '已解除提示'
};

const DISPATCH_LABELS = {
  none: '待指挥席派员',
  dispatched: '已派街面赶赴',
  arrived: '已赶赴到场',
  rescued_120: '已联系120救助',
  verified_safe: '实为蹲坐歇脚无碍'
};

function buildPlainSummary(durationSec, metrics = null) {
  const dur = Number(durationSec || 0).toFixed(1).replace(/\.0$/, '');
  const parts = [`倒地持续 ${dur}s`];
  if (metrics && Number.isFinite(metrics.torsoAngleDeg) && metrics.torsoAngleDeg <= 32) {
    parts.push('身体贴近地面无起身迹象');
  } else {
    parts.push('低姿贴地停留');
  }
  parts.push('已排除蹲坐/系鞋带');
  return parts.join('，');
}

function normalizeAlertRecord(record) {
  if (!record || typeof record !== 'object') return record;
  if (!record.plainSummary) {
    record.plainSummary = buildPlainSummary(record.durationSec, record.metrics);
  }
  if (!record.dispatchState) {
    record.dispatchState = record.reviewState === 'confirmed_dispatch' ? 'dispatched' : 'none';
  }
  if (!record.dispatchLabel) {
    record.dispatchLabel = DISPATCH_LABELS[record.dispatchState] || DISPATCH_LABELS.none;
  }
  if (!Array.isArray(record.patrolHistory)) {
    record.patrolHistory = [];
  }
  if (!Array.isArray(record.reviewHistory)) {
    record.reviewHistory = [];
  }
  if (!record.board10Push) {
    record.board10Push = {
      pushed: false,
      status: 'not_pushed',
      pushedAt: null,
      pushedAtDisplay: null,
      targetUrl: null,
      message: ''
    };
  }
  return record;
}

function formatLocalTimestamp(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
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
      config: {
        durationThresholdSec: 10,
        offlineOnly: true,
        faceRecognitionDisabled: true,
        advisoryOnlyMode: true,
        displayNotice: '平安街区 · 公开模拟版 · 仅使用合成样例',
        cameraZones: [
          { id: 'CAM-LHP-02', location: '黎黄陂路北口-CAM02' },
          { id: 'CAM-SL-01', location: '胜利街社区广场-CAM01' },
          { id: 'CAM-LHP-03', location: '黎黄陂路步行街-CAM03' },
          { id: 'CAM-BG-04', location: '巴公房子广场长椅-CAM04' },
          { id: 'CAM-JT-05', location: '汉口江滩步道-CAM05' },
          { id: 'CAM-SL-06', location: '胜利街路口-CAM06' }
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
          parsed.alerts = parsed.alerts.map(normalizeAlertRecord);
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
    const tmp = `${this.stateFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFile);
  }

  getConfig() {
    return { ...this.state.config };
  }

  updateConfig(patch = {}) {
    if (patch.durationThresholdSec !== undefined) {
      const val = Number(patch.durationThresholdSec);
      if (Number.isFinite(val) && val >= 1 && val <= 120) {
        this.state.config.durationThresholdSec = Math.round(val);
      }
    }
    // Red-line locks can never be disabled
    this.state.config.offlineOnly = true;
    this.state.config.faceRecognitionDisabled = true;
    this.state.config.advisoryOnlyMode = true;
    this.save();
    return this.getConfig();
  }

  listAlerts() {
    return [...this.state.alerts]
      .map(normalizeAlertRecord)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  getAlertById(alertId) {
    const found = this.state.alerts.find(a => a.id === alertId);
    return found ? normalizeAlertRecord(found) : null;
  }

  createAlert({
    cameraId = 'CAM-LHP-02',
    cameraLocation = '黎黄陂路北口-CAM02',
    durationSec = 11,
    thresholdSec = 10,
    snapshotUrl,
    sourceType = 'sequence_monitor',
    sequenceId = null,
    detection,
    timestamp = new Date()
  }) {
    const dt = timestamp instanceof Date ? timestamp : new Date(timestamp);
    const idSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const id = `EVT-${dt.toISOString().slice(0, 10).replace(/-/g, '')}-${idSuffix}`;
    const primary = detection?.persons?.[0] || null;
    const roundedDur = Number(Number(durationSec).toFixed(1));
    const metrics = primary?.metrics || null;

    const record = normalizeAlertRecord({
      id,
      personId: primary?.personId || 'PERSON-01', // Strictly anonymous ID
      identityIncluded: false,
      faceApiUsed: false,
      cameraId,
      cameraLocation,
      createdAt: dt.toISOString(),
      timestampDisplay: formatLocalTimestamp(dt),
      durationSec: roundedDur,
      thresholdSec: Number(thresholdSec),
      snapshotUrl,
      sourceType,
      sequenceId,
      advisoryStatus: '救助提醒 · 待人工复核',
      advisoryDisclaimer: '本提示仅供值班人员参考复核，系统不作自动定性、不作自动处置',
      autoDisposition: false,
      reviewState: 'pending_review',
      reviewLabel: REVIEW_LABELS.pending_review,
      reviewHistory: [],
      dispatchState: 'none',
      dispatchLabel: DISPATCH_LABELS.none,
      patrolUnit: null,
      dispatchedAt: null,
      dispatchedAtDisplay: null,
      arrivedAt: null,
      arrivedAtDisplay: null,
      resolvedAt: null,
      resolvedAtDisplay: null,
      fieldFeedback: null,
      patrolHistory: [],
      board10Push: {
        pushed: false,
        status: 'not_pushed',
        pushedAt: null,
        pushedAtDisplay: null,
        targetUrl: null,
        message: ''
      },
      plainSummary: buildPlainSummary(roundedDur, metrics),
      metrics,
      bbox: primary?.bbox || null,
      keypoints: primary?.keypoints || [],
      postureLabel: primary?.postureLabel || detection?.primaryPostureLabel || '疑似倒地/晕倒',
      reason: primary?.reason || '人体躯干接近水平且持续贴地超过设定时长阈值',
      inferenceMs: detection?.inferenceMs ?? 0,
      engine: detection?.engine || 'apple_vision_body_pose'
    });

    this.state.alerts.unshift(record);
    if (this.state.alerts.length > 80) {
      this.state.alerts = this.state.alerts.slice(0, 80);
    }
    this.save();
    return record;
  }

  reviewAlert(alertId, action, operatorNote = '', options = {}) {
    const validActions = ['confirmed_dispatch', 'marked_normal', 'dismissed'];
    if (!validActions.includes(action)) {
      throw new Error(`Invalid review action: ${action}`);
    }
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;
    normalizeAlertRecord(alert);

    const now = new Date();
    const nowIso = now.toISOString();
    const nowDisp = formatLocalTimestamp(now);
    const note = String(operatorNote || '').slice(0, 200);

    alert.reviewState = action;
    alert.reviewLabel = REVIEW_LABELS[action];
    alert.reviewedAt = nowIso;
    alert.reviewedAtDisplay = nowDisp;
    alert.reviewHistory.push({
      action,
      label: REVIEW_LABELS[action],
      operatorNote: note,
      reviewedAt: nowIso,
      reviewedAtDisplay: nowDisp
    });

    if (action === 'confirmed_dispatch') {
      const unit = String(options.patrolUnit || alert.patrolUnit || '街面救助小组-A1').slice(0, 40);
      alert.dispatchState = 'dispatched';
      alert.dispatchLabel = DISPATCH_LABELS.dispatched;
      alert.patrolUnit = unit;
      alert.dispatchedAt = nowIso;
      alert.dispatchedAtDisplay = nowDisp;
      alert.dispatchNote = note || '指挥席确认倒地需救助，已派街面就近赶赴查看';
      alert.patrolHistory.push({
        stage: 'dispatched',
        label: DISPATCH_LABELS.dispatched,
        patrolUnit: unit,
        note: alert.dispatchNote,
        updatedAt: nowIso,
        updatedAtDisplay: nowDisp
      });
    } else if (action === 'dismissed' && ['dispatched','arrived'].includes(alert.dispatchState)) {
      alert.dispatchState = 'none';
      alert.dispatchLabel = '指挥席已解除任务';
    } else if (action === 'marked_normal') {
      alert.dispatchState = 'verified_safe';
      alert.dispatchLabel = '指挥席复核正常动作';
    }

    this.save();
    return alert;
  }

  dispatchAlert(alertId, { patrolUnit = '街面救助小组-A1', note = '' } = {}) {
    return this.reviewAlert(alertId, 'confirmed_dispatch', note, { patrolUnit });
  }

  submitFieldFeedback(alertId, { stage, note = '', patrolUnit = '' } = {}) {
    const STAGE_LABELS = {
      arrived: DISPATCH_LABELS.arrived,
      rescued_120: DISPATCH_LABELS.rescued_120,
      verified_safe: DISPATCH_LABELS.verified_safe
    };
    if (!STAGE_LABELS[stage]) {
      throw new Error(`Invalid field feedback stage: ${stage}`);
    }
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;
    normalizeAlertRecord(alert);

    const now = new Date();
    const nowIso = now.toISOString();
    const nowDisp = formatLocalTimestamp(now);
    const unit = String(patrolUnit || alert.patrolUnit || '街面救助小组-A1').slice(0, 40);
    const cleanNote = String(note || '').slice(0, 200);
    const label = STAGE_LABELS[stage];

    alert.patrolUnit = unit;
    alert.dispatchState = stage;
    alert.dispatchLabel = label;

    if (stage === 'arrived') {
      alert.arrivedAt = nowIso;
      alert.arrivedAtDisplay = nowDisp;
      if (alert.reviewState === 'pending_review') {
        alert.reviewState = 'confirmed_dispatch';
        alert.reviewLabel = REVIEW_LABELS.confirmed_dispatch;
      }
    } else if (stage === 'rescued_120') {
      if (!alert.arrivedAt) {
        alert.arrivedAt = nowIso;
        alert.arrivedAtDisplay = nowDisp;
      }
      alert.resolvedAt = nowIso;
      alert.resolvedAtDisplay = nowDisp;
      if (alert.reviewState === 'pending_review') {
        alert.reviewState = 'confirmed_dispatch';
        alert.reviewLabel = REVIEW_LABELS.confirmed_dispatch;
      }
    } else if (stage === 'verified_safe') {
      if (!alert.arrivedAt) {
        alert.arrivedAt = nowIso;
        alert.arrivedAtDisplay = nowDisp;
      }
      alert.resolvedAt = nowIso;
      alert.resolvedAtDisplay = nowDisp;
      alert.reviewState = 'marked_normal';
      alert.reviewLabel = REVIEW_LABELS.marked_normal;
    }

    alert.fieldFeedback = {
      stage,
      label,
      note: cleanNote,
      patrolUnit: unit,
      updatedAt: nowIso,
      updatedAtDisplay: nowDisp
    };
    alert.patrolHistory.push(alert.fieldFeedback);
    alert.reviewHistory.push({
      action: `patrol_${stage}`,
      label: `街面回传：${label}`,
      operatorNote: cleanNote ? `${unit}：${cleanNote}` : unit,
      reviewedAt: nowIso,
      reviewedAtDisplay: nowDisp
    });

    this.save();
    return alert;
  }

  recordBoard10Push(alertId, pushResult = {}) {
    const alert = this.state.alerts.find(a => a.id === alertId);
    if (!alert) return null;
    normalizeAlertRecord(alert);

    const now = new Date();
    const nowIso = now.toISOString();
    const nowDisp = formatLocalTimestamp(now);
    alert.board10Push = {
      pushed: Boolean(pushResult.delivered),
      status: pushResult.status || (pushResult.delivered ? 'pushed' : 'queued_offline'),
      pushedAt: nowIso,
      pushedAtDisplay: nowDisp,
      targetUrl: pushResult.targetUrl || null,
      message: String(pushResult.message || '').slice(0, 200)
    };
    alert.reviewHistory.push({
      action: 'push_board10',
      label: pushResult.delivered ? '已推送至 #10 预警看板' : '已登记推送 #10（离线联调队列）',
      operatorNote: alert.board10Push.message,
      reviewedAt: nowIso,
      reviewedAtDisplay: nowDisp
    });
    this.save();
    return alert;
  }

  getStats() {
    const all = this.state.alerts.map(normalizeAlertRecord);
    return {
      total: all.length,
      pending: all.filter(a => a.reviewState === 'pending_review').length,
      confirmedDispatch: all.filter(a => a.reviewState === 'confirmed_dispatch').length,
      markedNormal: all.filter(a => a.reviewState === 'marked_normal').length,
      dismissed: all.filter(a => a.reviewState === 'dismissed').length,
      dispatchedActive: all.filter(a => a.reviewState === 'confirmed_dispatch' && ['dispatched','arrived'].includes(a.dispatchState)).length,
      arrivedCount: all.filter(a => a.dispatchState === 'arrived').length,
      rescued120Count: all.filter(a => a.dispatchState === 'rescued_120').length,
      verifiedSafeCount: all.filter(a => a.dispatchState === 'verified_safe').length,
      board10PushedCount: all.filter(a => a.board10Push?.status === 'pushed').length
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
