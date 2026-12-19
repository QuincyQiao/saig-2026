import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const SAMPLES_DIR = path.join(ROOT, 'samples');
export const ZONES_FILE = path.join(DATA_DIR, 'zones.json');
export const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
export const CACHE_FILE = path.join(DATA_DIR, 'detection-cache.json');
export const MANIFEST_FILE = path.join(SAMPLES_DIR, 'manifest.json');

export function ensureDataDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// ============================================================================
// Red-Line Hard Blocker: ZERO PII / Identity / Facial / Biometric Outputs
// ============================================================================
const FORBIDDEN_KEY_RX = new RegExp(
  [
    'personName',
    'realName',
    'fullName',
    'idCard',
    'citizenId',
    'identityNumber',
    'phoneNumber',
    'mobile',
    'licensePlateOwner',
    'vehicleOwner',
    'face' + 'Id',
    'face' + 'Embedding',
    'face' + 'Vector',
    'face' + 'Score',
    'biometricId'
  ].join('|'),
  'i'
);

export function assertNoRedLineViolation(payload, pathPrefix = '$') {
  if (payload === null || payload === undefined || typeof payload !== 'object') return;
  if (Array.isArray(payload)) {
    for (let i = 0; i < payload.length; i++) {
      assertNoRedLineViolation(payload[i], `${pathPrefix}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(payload)) {
    if (FORBIDDEN_KEY_RX.test(k)) {
      throw new Error(`RED_LINE_VIOLATION: Forbidden identity/biometric key "${k}" at ${pathPrefix}.${k}`);
    }
    assertNoRedLineViolation(v, `${pathPrefix}.${k}`);
  }
}

export function loadManifest() {
  if (!fs.existsSync(MANIFEST_FILE)) {
    throw new Error(`Sample manifest missing: ${MANIFEST_FILE}`);
  }
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
}

export function buildDefaultZonesMap(manifest) {
  const out = {};
  for (const cam of manifest.cameras) {
    out[cam.id] = (cam.defaultZones || []).map((z) => ({
      id: z.id,
      name: z.name,
      type: z.type,
      points: z.points.map((p) => ({ x: p.x, y: p.y }))
    }));
  }
  return out;
}

export function loadZones(manifest) {
  ensureDataDirs();
  const defaults = buildDefaultZonesMap(manifest);
  if (!fs.existsSync(ZONES_FILE)) {
    saveZonesFile(defaults);
    return defaults;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ZONES_FILE, 'utf8'));
    const merged = { ...defaults };
    for (const cam of manifest.cameras) {
      if (Array.isArray(parsed[cam.id])) {
        merged[cam.id] = parsed[cam.id];
      }
    }
    return merged;
  } catch {
    saveZonesFile(defaults);
    return defaults;
  }
}

export function saveZonesFile(zonesByCamera) {
  ensureDataDirs();
  assertNoRedLineViolation(zonesByCamera);
  fs.writeFileSync(ZONES_FILE, JSON.stringify(zonesByCamera, null, 2), 'utf8');
}

export function validateZoneList(zones) {
  if (!Array.isArray(zones)) throw new Error('zones must be an array');
  return zones.map((z, idx) => {
    const type = z.type === 'no_entry' ? 'no_entry' : 'pedestrian';
    const name = String(z.name || (type === 'no_entry' ? `禁行区-${idx + 1}` : `步行区-${idx + 1}`)).slice(0, 40);
    if (!Array.isArray(z.points) || z.points.length < 3) {
      throw new Error(`Zone "${name}" requires at least 3 vertices`);
    }
    const points = z.points.map((p) => ({
      x: Math.round(Math.min(1, Math.max(0, Number(p.x))) * 10000) / 10000,
      y: Math.round(Math.min(1, Math.max(0, Number(p.y))) * 10000) / 10000
    }));
    return {
      id: String(z.id || `z-custom-${Date.now()}-${idx}`),
      name,
      type,
      points
    };
  });
}

export function loadReviewsState() {
  ensureDataDirs();
  if (!fs.existsSync(REVIEWS_FILE)) {
    const init = { reviews: {}, dispatches: {}, auditLog: [], recentUploads: [] };
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(init, null, 2), 'utf8');
    return init;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(REVIEWS_FILE, 'utf8'));
    return {
      reviews: parsed.reviews || {},
      dispatches: parsed.dispatches && typeof parsed.dispatches === 'object' ? parsed.dispatches : {},
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      recentUploads: Array.isArray(parsed.recentUploads) ? parsed.recentUploads : []
    };
  } catch {
    return { reviews: {}, dispatches: {}, auditLog: [], recentUploads: [] };
  }
}

export function saveReviewsState(state) {
  ensureDataDirs();
  assertNoRedLineViolation(state);
  fs.writeFileSync(REVIEWS_FILE, JSON.stringify(state, null, 2), 'utf8');
}

export function recordReviewAction({ alertId, decision, note = '', cameraId = '', captureId = '', title = '' }) {
  if (!alertId || !['confirmed', 'dismissed', 'pending'].includes(decision)) {
    throw new Error('Invalid review decision');
  }
  const state = loadReviewsState();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const labelZh = decision === 'confirmed' ? '已人工确认提示' : decision === 'dismissed' ? '已人工排除误报' : '待人工复核';

  const prior = state.dispatches[alertId];
  const renewed = prior?.status === 'persuaded' && decision === 'confirmed';
  if (renewed) delete state.dispatches[alertId];
  state.reviews[alertId] = {
    alertId,
    cycle: renewed ? `${alertId}-${Date.now()}` : state.reviews[alertId]?.cycle,
    decision,
    labelZh,
    note: String(note || '').slice(0, 120),
    updatedAt: timestamp
  };

  state.auditLog.unshift({
    id: `AUD-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    timestamp,
    alertId,
    cameraId,
    captureId,
    title,
    decision,
    ...(renewed ? {previousDispatch:prior} : {}),
    labelZh: renewed ? '上一单已劝离，人工重新复核' : labelZh,
    note: String(note || '').slice(0, 120)
  });
  state.auditLog = state.auditLog.slice(0, 120);
  saveReviewsState(state);
  return state;
}

export function recordDispatchAction({
  alert,
  action = 'dispatch',
  note = '',
  operatorRole = '街口劝导员',
  push10 = null
}) {
  if (!alert || !alert.id) {
    throw new Error('Missing alert for dispatch');
  }
  if (!['dispatch', 'persuade'].includes(action)) {
    throw new Error('Invalid dispatch action');
  }
  const state = loadReviewsState();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const existing = state.dispatches[alert.id] || {};
  const isPersuade = action === 'persuade';
  const status = isPersuade ? 'persuaded' : 'dispatched';
  const statusLabelZh = isPersuade ? '已劝离步行区 · 闭环' : '已派街口劝导 · 待劝离';
  const safeNote = String(note || '').slice(0, 140);

  const record = {
    alertId: alert.id,
    status,
    statusLabelZh,
    cameraId: alert.cameraId || existing.cameraId || '',
    cameraName: alert.cameraName || existing.cameraName || '',
    captureId: alert.captureId || existing.captureId || '',
    sequenceId: alert.sequenceId || existing.sequenceId || '',
    zoneName: alert.zoneName || existing.zoneName || '步行禁行区',
    targetClass: alert.targetClass || existing.targetClass || '',
    targetLabelZh: alert.targetLabelZh || existing.targetLabelZh || '车辆目标',
    title: alert.title || existing.title || alert.id,
    detail: alert.detail || existing.detail || '',
    imageUrl: alert.imageUrl || existing.imageUrl || '',
    bbox: alert.bbox || existing.bbox || null,
    footPoint: alert.footPoint || existing.footPoint || null,
    dispatchedAt: existing.dispatchedAt || timestamp,
    persuadedAt: isPersuade ? timestamp : (existing.persuadedAt || null),
    persuadedNote: isPersuade ? (safeNote || '现场已完成口头劝导并引导退出步行区') : (existing.persuadedNote || ''),
    operatorRole: String(operatorRole || '街口劝导员').slice(0, 32),
    note: safeNote,
    pushedTo10: push10 || existing.pushedTo10 || null,
    updatedAt: timestamp
  };

  state.dispatches[alert.id] = record;

  // Ensure human review status reflects confirmation once dispatched/persuaded
  const prevRev = state.reviews[alert.id];
  if (!prevRev || prevRev.decision === 'pending') {
    state.reviews[alert.id] = {
      alertId: alert.id,
      decision: 'confirmed',
      labelZh: '已人工确认提示',
      note: isPersuade ? '街口劝导已劝离闭环' : '已派发街口劝导手机端',
      updatedAt: timestamp
    };
  }

  state.auditLog.unshift({
    id: `AUD-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    timestamp,
    alertId: alert.id,
    cameraId: record.cameraId,
    captureId: record.captureId || record.sequenceId,
    title: record.title,
    decision: status,
    labelZh: isPersuade ? '已劝离步行区' : '派发街口劝导',
    note: safeNote || (isPersuade ? '步行街口劝导手机端确认已劝离' : '已派发至街口劝导手机端')
  });
  state.auditLog = state.auditLog.slice(0, 120);
  saveReviewsState(state);
  return { state, dispatch: record };
}

export function recordUploadEntry(entry) {
  const state = loadReviewsState();
  state.recentUploads.unshift(entry);
  state.recentUploads = state.recentUploads.slice(0, 12);
  saveReviewsState(state);
  return state;
}

export function loadDetectionCache(expectedEngine, manifestGeneratedAt) {
  ensureDataDirs();
  if (!fs.existsSync(CACHE_FILE)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (parsed.engine === expectedEngine && parsed.manifestGeneratedAt === manifestGeneratedAt && parsed.detectionsById) {
      return parsed.detectionsById;
    }
  } catch {}
  return null;
}

export function saveDetectionCache(engine, manifestGeneratedAt, detectionsById) {
  ensureDataDirs();
  const payload = { engine, manifestGeneratedAt, savedAt: new Date().toISOString(), detectionsById };
  assertNoRedLineViolation(payload);
  fs.writeFileSync(CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
}
