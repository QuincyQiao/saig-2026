import { eventNo, sceneLabel } from '../public/labels.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

export const DEFAULT_SEED_PATH = path.join(ROOT_DIR, 'data', 'seed.json');
export const DEFAULT_STATE_PATH = path.join(ROOT_DIR, 'data', 'state.json');

export const STATUS_LABELS = Object.freeze({
  pending: '待复核',
  confirmed: '已确认',
  false_positive: '误报',
  resolved: '已处置',
});

export const ACTION_CONFIG = Object.freeze({
  confirm: {
    toStatus: 'confirmed',
    actionLabel: '人工确认提示',
    defaultNote: '经值班员人工复核确认该提示需关注，保持跟进',
  },
  false_positive: {
    toStatus: 'false_positive',
    actionLabel: '人工标为误报',
    defaultNote: '经值班员人工复核判定为正常场景误触发，归档误报',
  },
  resolve: {
    toStatus: 'resolved',
    actionLabel: '人工标记已处置',
    defaultNote: '经值班员人工核实已完成现场疏导/处置闭环',
  },
});

const FORBIDDEN_KEY_PATTERN = /(face|biometric|idcard|idnumber|identity|realname|personname|passport|ssn|phone|mobile)/i;
const FORBIDDEN_COPY_PATTERN = /(人脸框|身份号|姓名比对|身份证号|人脸比对|奇装异服)/;

const SIMULATED_TEMPLATES = {
  '#01': {
    severity: 'high',
    summaries: [
      '模拟监测到路口打卡区短时人流汇聚明显，建议值班员人工复核通行密度。',
      '模拟监测到步行通道瞬时客流偏高，请人工复核是否需要现场分流引导。',
    ],
    regionLabel: '主通道人流汇聚区',
    sceneHint: '局部人流密度升高 · 待人工复核',
  },
  '#02': {
    severity: 'high',
    summaries: [
      '模拟检测到慢行区入口出现两轮车穿行轨迹，请值班员人工核实通行秩序。',
      '模拟检测到非机动车辆进入人行窄道，建议人工复核并视情引导。',
    ],
    regionLabel: '步行区入口分隔带',
    sceneHint: '慢行道车流交叉 · 待人工核实',
  },
  '#03': {
    severity: 'high',
    summaries: [
      '模拟检测到地面出现低姿停留轮廓，可能为滑倒或蹲坐休息，请人工立即复核。',
      '模拟检测到台阶边缘低姿态停留超过参考时长，请人工确认是否需要协助。',
    ],
    regionLabel: '街角人行步道台阶旁',
    sceneHint: '低姿停留轮廓 · 建议优先人工确认',
  },
  '#04': {
    severity: 'high',
    summaries: [
      '模拟检测到通道处多人轮廓动作幅度突增，疑似推搡争执，请人工复核确认。',
      '模拟检测到街角出现近距离激烈挥臂动作，待值班员人工查验现场态势。',
    ],
    regionLabel: '路口人行斑马线旁',
    sceneHint: '动作幅度异常突增 · 待人工复核',
  },
  '#05': {
    severity: 'medium',
    summaries: [
      '模拟检测到非指定队列区域出现环形围观聚集，请值班员人工核实通道通畅度。',
      '模拟检测到巷口短时人群滞留围聚，请人工确认是否影响正常疏散通行。',
    ],
    regionLabel: '广场非排队滞留区',
    sceneHint: '短时人群围聚 · 待人工复核',
  },
  '#06': {
    severity: 'medium',
    summaries: [
      '模拟检测到画面出现细长条状物品轮廓（可能为摄影灯架、长柄伞或工具杆），请人工甄别。',
      '模拟检测到通道携行长条状物体轮廓，请值班员人工复核区分日常用品。',
    ],
    regionLabel: '老街主巷口通道',
    sceneHint: '长条状轮廓特征 · 待人工甄别',
  },
  '#07': {
    severity: 'medium',
    summaries: [
      '模拟按「浅灰夹克+黑色斜挎包」衣着轮廓匹配到跨点位轨迹（无生物识别），供人工核对。',
      '模拟按「酒红风衣+米色托特包」外貌轮廓匹配到相邻点位移动方向，待人工复核。',
    ],
    regionLabel: '沿街人行步道中段',
    sceneHint: '仅衣着颜色与箱包轮廓 · 不做身份比对',
  },
  '#08': {
    severity: 'medium',
    summaries: [
      '模拟检测到超大号手推箱与全罩头盔轮廓进入窄巷，请人工复核通行安全。',
      '模拟检测到搬运大件长方体物料穿行步行区，请值班员人工确认是否需引导错峰。',
    ],
    regionLabel: '窄巷出入口区域',
    sceneHint: '大件物品/遮挡轮廓 · 待人工复核',
  },
  '#09': {
    severity: 'low',
    summaries: [
      '模拟图文检索「黄色施工围挡倒伏」命中该点位参考区域，请人工复核现场设施。',
      '模拟图文检索「无人看护银色拉杆箱」命中休息区长椅旁画面，待人工确认。',
    ],
    regionLabel: '街区语义检索命中区',
    sceneHint: '图文条件语义命中 · 待人工复核',
  },
};

export function formatIsoLocal(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMin);
  const offH = pad(Math.floor(absOffset / 60));
  const offM = pad(absOffset % 60);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${offH}:${offM}`;
}

export function formatDisplayTime(isoString) {
  if (!isoString) return '—';
  const match = String(isoString).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
  if (match) return `${match[1]} ${match[2]}`;
  return String(isoString);
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function sanitizeOperator(rawOperator) {
  const cleaned = String(rawOperator ?? '').trim().slice(0, 24);
  if (!cleaned) return '值班员A';
  // Privacy guard: reject patterns resembling ID card numbers or 11-digit mobile numbers
  if (/\d{17}[\dXx]/.test(cleaned) || /(?:^|\D)1[3-9]\d{9}(?:\D|$)/.test(cleaned)) {
    throw Object.assign(new Error('值班员仅允许填写匿名代号（如 值班员A），禁止录入证件号或手机号'), {
      statusCode: 400,
    });
  }
  return cleaned;
}

function sanitizeNote(rawNote, fallback) {
  const cleaned = String(rawNote ?? '').trim().slice(0, 300);
  if (/\d{17}[\dXx]/.test(cleaned) || /(?:^|\D)1[3-9]\d{9}(?:\D|$)/.test(cleaned)) {
    throw Object.assign(new Error('备注禁止录入身份证号或手机号等个人敏感身份信息'), {
      statusCode: 400,
    });
  }
  if (FORBIDDEN_COPY_PATTERN.test(cleaned)) {
    throw Object.assign(new Error('备注包含禁止的生物识别或违禁表述'), {
      statusCode: 400,
    });
  }
  return cleaned || fallback;
}

function validateSafePayload(node, trail = 'body') {
  if (node == null) return;
  if (typeof node === 'string') {
    if (FORBIDDEN_COPY_PATTERN.test(node)) {
      throw Object.assign(new Error(`字段 ${trail} 包含禁止的生物识别或违禁表述`), { statusCode: 400 });
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => validateSafePayload(item, `${trail}[${idx}]`));
    return;
  }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (FORBIDDEN_KEY_PATTERN.test(k)) {
        throw Object.assign(new Error(`禁止包含人脸或身份核验字段: ${k}`), { statusCode: 400 });
      }
      if (k === 'snapshotDataUrl' || k === 'imageDataUrl' || k === 'photoDataUrl' || k === 'image') {
        continue;
      }
      validateSafePayload(v, `${trail}.${k}`);
    }
  }
}

function validateDataImageUrl(rawUrl, fieldName = '图片') {
  if (rawUrl == null || rawUrl === '') return null;
  const val = String(rawUrl).trim();
  if (/^https?:\/\//i.test(val) || /^\/\//.test(val)) {
    throw Object.assign(new Error(`${fieldName}禁止使用外网 URL，仅允许本地 Base64 图片数据`), {
      statusCode: 400,
    });
  }
  const m = val.match(/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) {
    throw Object.assign(new Error(`${fieldName}格式无效，仅支持本地 PNG/JPEG/WEBP/SVG Base64`), {
      statusCode: 400,
    });
  }
  if (val.length > 1.8 * 1024 * 1024) {
    throw Object.assign(new Error(`${fieldName}体积过大，请压缩至 1.5MB 以内`), {
      statusCode: 413,
    });
  }
  if (m[1].toLowerCase() === 'svg+xml') {
    const decoded = Buffer.from(m[2], 'base64').toString('utf8');
    if (/<script/i.test(decoded) || /https?:\/\//i.test(decoded)) {
      throw Object.assign(new Error(`${fieldName} SVG 包含不安全脚本或外链`), { statusCode: 400 });
    }
  }
  return val;
}

function normalizeCategoryCode(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const m = s.match(/^#?0?([1-9])$/);
  if (m) return `#0${m[1]}`;
  return s;
}

export function createStore({ seedPath = DEFAULT_SEED_PATH, statePath = DEFAULT_STATE_PATH } = {}) {
  const readSeed = () => {
    const raw = fs.readFileSync(seedPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      sequence: parsed.alerts.length,
      lastUpdatedAt: formatIsoLocal(),
    };
  };

  const persist = (state) => {
    const dir = path.dirname(statePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${statePath}.tmp.${process.pid}.${Date.now()}`;
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, statePath);
    } catch (err) {
      fs.rmSync(tmpPath, { force: true });
      throw err;
    }
  };

  const loadOrInit = () => {
    if (fs.existsSync(statePath)) {
      try {
        const raw = fs.readFileSync(statePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.alerts) && Array.isArray(parsed.points) && Array.isArray(parsed.categories)) {
          return parsed;
        }
      } catch { /* 不能用默认数据覆盖打不开的值班记录 */ }
      throw new Error('当前值班记录无法读取，已保留原件，请检查数据文件后重试');
    }
    const initial = readSeed();
    persist(initial);
    return initial;
  };

  let state = loadOrInit();

  const reloadFromDisk = () => {
    state = loadOrInit();
    return deepClone(state);
  };

  const getState = () => deepClone(state);

  const save = () => {
    try { persist(state); }
    catch {
      reloadFromDisk();
      throw Object.assign(new Error('值班记录未能写入，已恢复原状态，请检查磁盘后重试'), { statusCode: 503 });
    }
  };

  const listAlerts = ({ category = '', status = '', pointId = '', search = '' } = {}) => {
    const kw = String(search || '').trim().toLowerCase();
    return state.alerts
      .filter((item) => {
        if (category && category !== 'all' && item.categoryCode !== category) return false;
        if (status && status !== 'all' && item.status !== status) return false;
        if (pointId && pointId !== 'all' && item.pointId !== pointId) return false;
        if (kw) {
          const hay = `${item.id} ${item.categoryCode} ${item.categoryName} ${item.pointName} ${item.summary} ${item.cueMetrics?.regionLabel || ''}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      })
      .map((a) => deepClone(a));
  };

  const getAlertById = (id) => {
    const found = state.alerts.find((a) => a.id === id);
    return found ? deepClone(found) : null;
  };

  const applyAction = (id, { action, operator, note } = {}) => {
    const config = Object.hasOwn(ACTION_CONFIG, action) && ACTION_CONFIG[action];
    if (!config) {
      throw Object.assign(new Error(`不支持的复核操作: ${action}（仅支持 confirm / false_positive / resolve）`), {
        statusCode: 400,
      });
    }

    const alert = state.alerts.find((a) => a.id === id);
    if (!alert) {
      throw Object.assign(new Error(`未找到提示记录: ${id}`), { statusCode: 404 });
    }

    if (['resolved', 'false_positive'].includes(alert.status) || alert.dispatch?.patrolStatus === 'accepted') {
      throw Object.assign(new Error('工单已归档或已由巡逻员接单，请查看最新记录'), { statusCode: 409 });
    }
    if (alert.status === config.toStatus) {
      throw Object.assign(new Error(`该提示当前已处于「${STATUS_LABELS[alert.status]}」状态，无需重复操作`), {
        statusCode: 409,
      });
    }

    const safeOperator = sanitizeOperator(operator);
    const safeNote = sanitizeNote(note, config.defaultNote);
    const now = formatIsoLocal();
    const fromStatus = alert.status;

    const entry = {
      logId: `LOG-${alert.id.slice(-3)}-${alert.auditLog.length}`,
      timestamp: now,
      action,
      actionLabel: config.actionLabel,
      fromStatus,
      toStatus: config.toStatus,
      operator: safeOperator,
      note: safeNote,
    };

    // Append-only audit log: never mutate previous records
    alert.auditLog.push(entry);
    alert.status = config.toStatus;
    alert.updatedAt = now;
    state.lastUpdatedAt = now;

    save();
    return {
      alert: deepClone(alert),
      logEntry: deepClone(entry),
    };
  };

  const overrideAlert = (id, { decision, operator, note } = {}) => {
    const alert = state.alerts.find((a) => a.id === id);
    if (!alert) {
      throw Object.assign(new Error(`未找到提示记录: ${id}`), { statusCode: 404 });
    }
    const cleanDecision = String(decision || '').trim().slice(0, 64);
    if (cleanDecision.length < 2) {
      throw Object.assign(new Error('请填写人工覆写结论'), { statusCode: 400 });
    }
    const safeOperator = sanitizeOperator(operator);
    sanitizeNote(cleanDecision, '');
    const safeNote = sanitizeNote(note, `人工补充研判：${cleanDecision}`);
    if (alert.aiOverride?.decision === cleanDecision && alert.aiOverride.operator === safeOperator && alert.aiOverride.note === safeNote)
      throw Object.assign(new Error('该复核意见已保存'), { statusCode: 409 });
    const now = formatIsoLocal();
    const override = {
      overrideId: `OV10-${alert.id.slice(-3)}-${alert.auditLog.length}`,
      decision: cleanDecision,
      operator: safeOperator,
      note: safeNote,
      timestamp: now,
    };
    const entry = {
      logId: `LOG-${alert.id.slice(-3)}-${alert.auditLog.length}`,
      timestamp: now,
      action: 'ai_override',
      actionLabel: `人工覆写 AI 建议（${cleanDecision}）`,
      fromStatus: alert.status,
      toStatus: alert.status,
      operator: safeOperator,
      note: safeNote,
    };
    alert.aiOverride = override;
    alert.auditLog.push(entry);
    alert.updatedAt = now;
    state.lastUpdatedAt = now;
    save();
    return {
      alert: deepClone(alert),
      override,
      logEntry: deepClone(entry),
    };
  };

  const simulateAlert = ({ categoryCode, pointId } = {}) => {
    const normCode = normalizeCategoryCode(categoryCode);
    const cat = normCode
      ? state.categories.find((c) => c.code === normCode)
      : state.categories[Math.floor(Math.random() * state.categories.length)];

    if (!cat) {
      throw Object.assign(new Error(`未知提示分类: ${categoryCode}`), { statusCode: 400 });
    }

    const point = pointId
      ? state.points.find((p) => p.id === pointId)
      : state.points[Math.floor(Math.random() * state.points.length)];

    if (!point) {
      throw Object.assign(new Error(`未知街区点位: ${pointId}`), { statusCode: 400 });
    }

    state.sequence = (state.sequence || state.alerts.length) + 1;
    const seqStr = String(state.sequence).padStart(3, '0');
    const now = formatIsoLocal();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const id = `ALT-${dateStamp}-${seqStr}`;
    const tpl = SIMULATED_TEMPLATES[cat.code] || SIMULATED_TEMPLATES['#01'];
    const summary = tpl.summaries[state.sequence % tpl.summaries.length];
    const conf = 78 + (state.sequence * 7) % 17;

    const newAlert = {
      id,
      categoryCode: cat.code,
      categoryName: cat.name,
      pointId: point.id,
      pointName: point.name,
      cameraCode: point.cameraCode,
      severity: tpl.severity,
      status: 'pending',
      source: 'simulated',
      createdAt: now,
      updatedAt: now,
      summary,
      cueMetrics: {
        confidenceHint: `模拟参考值 ${conf}%`,
        regionLabel: `${point.name} · ${tpl.regionLabel}`,
        sceneHint: tpl.sceneHint,
      },
      auditLog: [
        {
          logId: `LOG-${seqStr}-0`,
          timestamp: now,
          action: 'created',
          actionLabel: '新模拟提示入队',
          fromStatus: null,
          toStatus: 'pending',
          operator: '模拟采集队列',
          note: '手动触发模拟入队，仅作人工复核提示，未自动定性或自动处置',
        },
      ],
    };

    state.alerts.unshift(newAlert);
    state.lastUpdatedAt = now;
    save();
    return deepClone(newAlert);
  };

  const ingestAlert = (payload = {}, { syntheticScene = false, onReplay } = {}) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw Object.assign(new Error('无效的推送数据体'), { statusCode: 400 });
    }
    validateSafePayload(payload);
    if (Object.hasOwn(payload, 'syntheticOnly') && payload.syntheticOnly !== true)
      throw Object.assign(new Error('只接受合成样例'), { statusCode: 400 });

    const rawCat = payload.categoryCode || payload.category || payload.sourceModule || '';
    const normCode = normalizeCategoryCode(rawCat);
    const cat = state.categories.find((c) => c.code === normCode);
    if (!cat) {
      throw Object.assign(new Error(`无效或缺少提示分类编号（需为 #01–#09）: ${rawCat}`), {
        statusCode: 400,
      });
    }

    const kw = sanitizeNote(payload.pointName || payload.location || payload.lastPointName, '').slice(0, 80);
    const cam = sanitizeNote(payload.cameraCode, '').slice(0, 32);
    let point = payload.pointId ? state.points.find(p => p.id === payload.pointId)
      : state.points.find(p => p.name === kw || (!kw && p.cameraCode === cam));
    if (payload.pointId && !point) {
      throw Object.assign(new Error('未知街区点位，请核对点位编号'), { statusCode: 400 });
    }
    // 上游的机位命名空间与街区地图独立。无坐标的线索仍可检索，不能借用其他点位。
    point ||= { id: '', name: kw || '未提供点位', cameraCode: '' };

    const snapshotDataUrl = validateDataImageUrl(
      payload.snapshotDataUrl || payload.imageDataUrl || payload.image || '',
      '抓拍图'
    );

    const tpl = SIMULATED_TEMPLATES[cat.code];
    const rawSummary = payload.summary || payload.reason || payload.description;
    const summary = sanitizeNote(rawSummary, `${cat.name}，上游未附详细说明，请核对来源记录`);
    const severity = ['high', 'medium', 'low'].includes(payload.severity) ? payload.severity : tpl.severity;
    let confidenceHint = sanitizeNote(payload.confidenceHint, '').slice(0, 64);
    if (!confidenceHint && payload.confidence != null && payload.confidence !== '') {
      const num = Number(payload.confidence);
      if (!Number.isFinite(num) || num < 0 || num > 100)
        throw Object.assign(new Error('置信度不在有效范围'), { statusCode: 400 });
      confidenceHint = `上游检出参考值 ${Math.round(num <= 1 ? num * 100 : num)}%`;
    }
    confidenceHint ||= '未提供置信度';
    const sourceModule = sanitizeNote(payload.sourceModule, `${cat.code} ${cat.name}`).slice(0, 40);
    const externalEventId = String(payload.externalId || payload.eventId || '').trim();
    if (externalEventId.length > 64 || /[\x00-\x1f]/.test(externalEventId))
      throw Object.assign(new Error('事件编号长度或格式不正确'), { statusCode: 400 });
    const regionLabel = sanitizeNote(payload.regionLabel || payload.location, point.name).slice(0, 80);
    const sceneHint = sanitizeNote(payload.sceneHint, '请核对来源记录').slice(0, 80);
    if (externalEventId) {
      const old = state.alerts.find(a => a.categoryCode === cat.code && a.externalEventId === externalEventId);
      if (old) {
        if (old.pointId !== point.id || old.pointName !== point.name || old.cameraCode !== (cam || point.cameraCode) ||
            old.severity !== severity || old.sourceModule !== sourceModule || old.summary !== summary ||
            old.cueMetrics?.confidenceHint !== confidenceHint || old.cueMetrics?.regionLabel !== regionLabel ||
            old.cueMetrics?.sceneHint !== sceneHint || (old.snapshotDataUrl || null) !== snapshotDataUrl)
          throw Object.assign(new Error('该事件编号已用于不同内容，请核对上游记录'), { statusCode: 409 });
        onReplay?.();
        return deepClone(old);
      }
    }
    state.sequence = (state.sequence || state.alerts.length) + 1;
    const seqStr = String(state.sequence).padStart(3, '0');
    const now = formatIsoLocal();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const id = `ALT-${dateStamp}-${seqStr}`;

    const newAlert = {
      id,
      categoryCode: cat.code,
      categoryName: cat.name,
      pointId: point.id,
      pointName: point.name,
      cameraCode: cam || point.cameraCode,
      ...(syntheticScene ? { syntheticScene: true } : {}),
      severity,
      status: 'pending',
      source: 'ingest',
      sourceModule,
      ...(externalEventId ? { externalEventId: String(externalEventId).slice(0, 64) } : {}),
      ...(snapshotDataUrl ? { snapshotDataUrl } : {}),
      createdAt: now,
      updatedAt: now,
      summary,
      cueMetrics: {
        confidenceHint,
        regionLabel,
        sceneHint,
      },
      auditLog: [
        {
          logId: `LOG-${seqStr}-0`,
          timestamp: now,
          action: 'ingested',
          actionLabel: '上游模块实时上报',
          fromStatus: null,
          toStatus: 'pending',
          operator: sanitizeOperator(sourceModule),
          note: `${sourceModule} 推送本地检出线索${snapshotDataUrl ? '（含抓拍图）' : ''}，待指挥席人工复核`,
        },
      ],
    };

    state.alerts.unshift(newAlert);
    state.lastUpdatedAt = now;
    save();
    return deepClone(newAlert);
  };

  const dispatchAlert = (id, { patrolUnit, priority, operator, note } = {}) => {
    const alert = state.alerts.find((a) => a.id === id);
    if (!alert) {
      throw Object.assign(new Error(`未找到提示记录: ${id}`), { statusCode: 404 });
    }
    if (alert.status === 'false_positive' || alert.status === 'resolved') {
      throw Object.assign(
        new Error(`该提示已处于「${STATUS_LABELS[alert.status]}」状态，不可再派警`),
        { statusCode: 409 }
      );
    }

    const safeOperator = sanitizeOperator(operator || '指挥席值班员A');
    const safeUnit = sanitizeOperator(patrolUnit || '巡逻组-01');
    const safePriority = priority === 'normal' ? 'normal' : 'urgent';
    const defaultNote = `指挥席派发至街面【${safeUnit}】，请核实情况并回传结果`;
    const safeNote = sanitizeNote(note, defaultNote);
    const now = formatIsoLocal();
    const fromStatus = alert.status;

    const prevDispatch = alert.dispatch || {};
    if (prevDispatch.patrolStatus === 'accepted')
      throw Object.assign(new Error('巡逻端已接单，请勿重复派遣'), { statusCode: 409 });
    if (prevDispatch.patrolUnit === safeUnit && prevDispatch.priority === safePriority && prevDispatch.dispatchNote === safeNote)
      throw Object.assign(new Error('相同指令已派发，无需再次提交'), { statusCode: 409 });
    alert.dispatch = {
      ...prevDispatch,
      patrolUnit: safeUnit,
      priority: safePriority,
      dispatchedBy: safeOperator,
      dispatchedAt: now,
      dispatchNote: safeNote,
      patrolStatus: prevDispatch.patrolStatus === 'accepted' ? 'accepted' : 'dispatched',
    };

    const entry = {
      logId: `LOG-${alert.id.slice(-3)}-${alert.auditLog.length}`,
      timestamp: now,
      action: 'dispatch',
      actionLabel: fromStatus === 'pending' ? '确认并派警巡逻' : '派发巡逻工单',
      fromStatus,
      toStatus: 'confirmed',
      operator: safeOperator,
      note: `[派往 ${safeUnit}｜${safePriority === 'urgent' ? '紧急优先' : '常规核查'}] ${safeNote}`,
    };

    alert.auditLog.push(entry);
    alert.status = 'confirmed';
    alert.updatedAt = now;
    state.lastUpdatedAt = now;
    save();
    return {
      alert: deepClone(alert),
      logEntry: deepClone(entry),
    };
  };

  const patrolReport = (
    id,
    { stage, outcome, operator, patrolUnit, note, photoDataUrl, photoLabel } = {}
  ) => {
    const alert = state.alerts.find((a) => a.id === id);
    if (!alert) {
      throw Object.assign(new Error(`未找到提示记录: ${id}`), { statusCode: 404 });
    }
    if (alert.status === 'pending') {
      throw Object.assign(new Error('该提示尚未经指挥席复核确认，巡逻端不可前置处置'), {
        statusCode: 409,
      });
    }
    if (alert.status === 'false_positive' || alert.status === 'resolved') {
      throw Object.assign(
        new Error(`该工单已处于「${STATUS_LABELS[alert.status]}」状态，无需重复提交`),
        { statusCode: 409 }
      );
    }

    const safeStage = stage || (outcome ? 'complete' : 'accept');
    if (!['accept', 'complete'].includes(safeStage)) {
      throw Object.assign(new Error(`不支持的巡逻操作阶段: ${safeStage}`), { statusCode: 400 });
    }

    const safePatrolOp = sanitizeOperator(operator || patrolUnit || '巡逻员01');
    const now = formatIsoLocal();

    if (!alert.dispatch)
      throw Object.assign(new Error('仅已确认，还未派遣，请等待指挥席派单'), { statusCode: 409 });
    if (patrolUnit && alert.dispatch.patrolUnit !== patrolUnit)
      throw Object.assign(new Error('当前巡逻组与派发对象不符'), { statusCode: 403 });
    if (safeStage === 'accept' && alert.dispatch.patrolStatus !== 'dispatched')
      throw Object.assign(new Error('工单已接收，请勿重复接单'), { statusCode: 409 });
    if (safeStage === 'complete' && alert.dispatch.patrolStatus !== 'accepted')
      throw Object.assign(new Error('请先接单，现场核查后再提交'), { statusCode: 409 });
    if (safeStage === 'complete' && alert.dispatch.acceptedBy !== safePatrolOp)
      throw Object.assign(new Error('仅接单人可回传核查结果'), { statusCode: 403 });

    if (safeStage === 'accept') {
      const safeNote = sanitizeNote(note, `${safePatrolOp} 已接单并正赶赴「${alert.pointName}」现场核查`);
      alert.dispatch.patrolStatus = 'accepted';
      alert.dispatch.acceptedBy = safePatrolOp;
      alert.dispatch.acceptedAt = now;

      const entry = {
        logId: `LOG-${alert.id.slice(-3)}-${alert.auditLog.length}`,
        timestamp: now,
        action: 'patrol_accept',
        actionLabel: '巡逻接单赶赴',
        fromStatus: 'confirmed',
        toStatus: 'confirmed',
        operator: safePatrolOp,
        note: safeNote,
      };
      alert.auditLog.push(entry);
      alert.updatedAt = now;
      state.lastUpdatedAt = now;
      save();
      return {
        alert: deepClone(alert),
        logEntry: deepClone(entry),
      };
    }

    const rawOutcome = String(outcome || '').trim().toLowerCase();
    let normalizedOutcome = 'handled';
    if (['no_anomaly', 'no_issue', 'normal'].includes(rawOutcome)) {
      normalizedOutcome = 'no_anomaly';
    } else if (['handled', 'resolved', 'done'].includes(rawOutcome)) {
      normalizedOutcome = 'handled';
    } else {
      throw Object.assign(new Error(`不支持的巡逻处置结论: ${outcome}`), { statusCode: 400 });
    }

    const safePhotoUrl = validateDataImageUrl(photoDataUrl, '现场回传图');
    const safePhotoLabel = sanitizeNote(photoLabel, safePhotoUrl ? '现场核查回执' : '').slice(0, 80);
    const defaultCompleteNote =
      normalizedOutcome === 'no_anomaly'
        ? '接单人确认现场无异常'
        : '接单人确认已处置';
    const safeNote = sanitizeNote(note, defaultCompleteNote);

    alert.dispatch.patrolStatus = 'resolved';
    alert.dispatch.patrolOutcome = normalizedOutcome;
    alert.dispatch.reportedBy = safePatrolOp;
    alert.dispatch.reportedAt = now;
    alert.dispatch.patrolNote = safeNote;
    if (safePhotoUrl) {
      alert.dispatch.patrolPhotoDataUrl = safePhotoUrl;
      alert.dispatch.patrolPhotoLabel = safePhotoLabel;
    }

    const entry = {
      logId: `LOG-${alert.id.slice(-3)}-${alert.auditLog.length}`,
      timestamp: now,
      action: 'patrol_report',
      actionLabel:
        normalizedOutcome === 'no_anomaly' ? '巡逻核查无异常闭环' : '巡逻现场已处置闭环',
      fromStatus: 'confirmed',
      toStatus: 'resolved',
      operator: safePatrolOp,
      note: `${safeNote}${safePhotoUrl ? `（已回传现场核查图：${safePhotoLabel}）` : ''}`,
    };

    alert.auditLog.push(entry);
    alert.status = 'resolved';
    alert.updatedAt = now;
    state.lastUpdatedAt = now;
    save();
    return {
      alert: deepClone(alert),
      logEntry: deepClone(entry),
    };
  };

  const pruneLiveSynthAlerts = (maxKeep = 30) => {
    const cap = Math.max(1, Number(maxKeep) || 30);
    let keptLive = 0;
    let removed = 0;
    const next = [];
    for (const a of state.alerts) {
      const isLiveSynth = String(a.summary || '').includes('[现场合成流]');
      const isManuallyHandled = a.status !== 'pending' || Boolean(a.dispatch) || (Array.isArray(a.auditLog) && a.auditLog.length > 1);
      if (isLiveSynth && !isManuallyHandled) {
        if (keptLive < cap) {
          keptLive += 1;
          next.push(a);
        } else {
          removed += 1;
        }
      } else {
        next.push(a);
      }
    }
    if (removed > 0) {
      state.alerts = next;
      state.lastUpdatedAt = formatIsoLocal();
      save();
    }
    return removed;
  };

  const resetState = () => {
    state = readSeed();
    save();
    return deepClone(state);
  };

  const buildReport = ({day = ''} = {}) => {
    const generatedAt = formatIsoLocal();
    const days = [...new Set(state.alerts.flatMap(a => [a.createdAt, ...a.auditLog.map(l => l.timestamp)])
      .filter(Boolean).map(t => t.slice(0, 10)))].sort().reverse();
    if (day === 'latest') day = days[0] || generatedAt.slice(0, 10);
    if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !days.includes(day)))
      throw Object.assign(new Error('请选择有记录的值班日期'), { statusCode: 400 });
    // 跨日回看按所选日期最后一条记录还原状态，不将次日处置倒填到前一天。
    const alerts = !day ? state.alerts : state.alerts.flatMap(a => {
      const logs = a.auditLog.filter(l => l.timestamp?.startsWith(day));
      if (!logs.length && !a.createdAt.startsWith(day)) return [];
      const last = logs.at(-1);
      return [{...a, status:last?.toStatus || 'pending', updatedAt:last?.timestamp || a.createdAt, auditLog:logs}];
    });
    const scope = day ? `${day} 当日新增或跟进的事件，每条计一次，状态截至当日最后一条记录` : '全部值班记录，按事件当前状态统计';
    const compliance = state.meta.complianceNotice.replace(/在线模拟|100%纯在线模拟运行|100%纯在线模拟/, '合成样例');
    const total = alerts.length;
    const pending = alerts.filter((a) => a.status === 'pending').length;
    const confirmed = alerts.filter((a) => a.status === 'confirmed').length;
    const falsePositive = alerts.filter((a) => a.status === 'false_positive').length;
    const resolved = alerts.filter((a) => a.status === 'resolved').length;
    const reviewedCount = total - pending;
    const closedCount = resolved + falsePositive;
    const reviewRate = total > 0 ? Number(((reviewedCount / total) * 100).toFixed(1)) : 0;
    const closureRate = total > 0 ? Number(((closedCount / total) * 100).toFixed(1)) : 0;

    const timestamps = alerts.flatMap(a => [a.createdAt, a.updatedAt,...a.auditLog.map(l=>l.timestamp)]).filter(t => t && (!day || t.startsWith(day))).sort();
    const shiftStart = timestamps.length > 0 ? formatDisplayTime(timestamps[0]) : formatDisplayTime(generatedAt);
    const shiftEnd = timestamps.length > 0 ? formatDisplayTime(timestamps[timestamps.length - 1]) : formatDisplayTime(generatedAt);

    const byCategory = state.categories.map((cat) => {
      const subset = alerts.filter((a) => a.categoryCode === cat.code);
      return {
        code: cat.code,
        name: cat.name,
        total: subset.length,
        pending: subset.filter((a) => a.status === 'pending').length,
        confirmed: subset.filter((a) => a.status === 'confirmed').length,
        falsePositive: subset.filter((a) => a.status === 'false_positive').length,
        resolved: subset.filter((a) => a.status === 'resolved').length,
      };
    });

    const pointStats = state.points
      .map((pt) => {
        const subset = alerts.filter((a) => a.pointId === pt.id);
        return {
          pointId: pt.id,
          pointName: pt.name,
          zone: pt.zone,
          total: subset.length,
          pending: subset.filter((a) => a.status === 'pending').length,
          confirmed: subset.filter((a) => a.status === 'confirmed').length,
          falsePositive: subset.filter((a) => a.status === 'false_positive').length,
          resolved: subset.filter((a) => a.status === 'resolved').length,
        };
      })
      .sort((a, b) => b.total - a.total || b.pending - a.pending || a.pointId.localeCompare(b.pointId));

    const topPoints = pointStats.filter(p => p.total > 0).slice(0, 3);
    const unmapped = alerts.filter(a => !a.pointId).length;

    const auditDetails = alerts.map((a) => ({
      id: a.id,
      categoryCode: a.categoryCode,
      categoryName: a.categoryName,
      pointName: a.pointName,
      status: a.status,
      statusLabel: STATUS_LABELS[a.status] || a.status,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      summary: a.summary,
      auditLog: deepClone(a.auditLog),
    }));

    const mdLines = [
      `# 江岸老街区统一预警看板 · 值班日报（模拟演示）`,
      ``,
      `> ${compliance}`,
      ``,
      `- **统计范围**　${scope}`,
      `- **暂无坐标**　${unmapped} 条，已计入总体，未计入点位排行`,
      ``,
      `- **值班时段**：${shiftStart} 至 ${shiftEnd}`,
      `- **生成时间**：${formatDisplayTime(generatedAt)}`,
      `- **总提示数**：${total} 条`,
      `- **人工复核进度**：已复核 ${reviewedCount} 条（复核率 **${reviewRate}%**），其中已确认 ${confirmed} 条、误报 ${falsePositive} 条、已处置 ${resolved} 条、待复核 ${pending} 条`,
      `- **闭环结单率（已处置+误报归档）**：${closedCount}/${total}（**${closureRate}%**）`,
      ``,
      `## 一、九类模拟提示分类统计（#01–#09）`,
      ``,
      `| 类别编号 | 提示类型 | 总数 | 待复核 | 已确认 | 误报 | 已处置 |`,
      `|---|---|---:|---:|---:|---:|---:|`,
      ...byCategory.map(
        (c) => `| ${c.code} | ${c.name} | ${c.total} | ${c.pending} | ${c.confirmed} | ${c.falsePositive} | ${c.resolved} |`
      ),
      ``,
      `## 二、已定位提示最多的三个点位`,
      ``,
      `| 排名 | 街区点位 | 所属区域 | 提示总数 | 待复核 | 已处置 |`,
      `|---:|---|---|---:|---:|---:|`,
      ...topPoints.map(
        (p, idx) => `| 第 ${idx + 1} 位 | ${p.pointName} | ${p.zone} | ${p.total} | ${p.pending} | ${p.resolved} |`
      ),
      ``,
      `## 三、可追溯人工复核与处置明细`,
      ``,
      ...auditDetails.flatMap((item) => {
        const header = `### ${eventNo(item.id)}｜${item.categoryCode} ${item.categoryName}｜${item.pointName}（当前：${item.statusLabel}）`;
        const desc = `- 提示摘要：${item.summary}`;
        const logs = item.auditLog.map(
          (l) =>
            `  - \`${formatDisplayTime(l.timestamp)}\` **${l.actionLabel}**（${l.fromStatus ? STATUS_LABELS[l.fromStatus] : '队列入口'} → ${STATUS_LABELS[l.toStatus]}）｜操作人：${l.operator}｜备注：${l.note}`
        );
        return [header, desc, ...logs, ''];
      }),
      `---`,
      `*本报告由当前值班记录汇总，仅作模拟复核演示，公开模拟版 · 仅使用合成样例。*`,
    ];

    return {
      generatedAt,
      district: state.meta.district,
      shiftName: state.meta.shiftName,
      shiftWindow: { start: shiftStart, end: shiftEnd },
      complianceNotice: compliance, day, days, scope, unmapped,
      totals: {
        total,
        pending,
        confirmed,
        falsePositive,
        resolved,
        reviewedCount,
        closedCount,
        reviewRate,
        closureRate,
      },
      byCategory,
      topPoints,
      pointStats,
      auditDetails,
      markdown: sceneLabel(mdLines.join('\n')),
    };
  };

  return {
    getState,
    reloadFromDisk,
    listAlerts,
    getAlertById,
    applyAction,
    overrideAlert,
    simulateAlert,
    ingestAlert,
    pruneLiveSynthAlerts,
    dispatchAlert,
    patrolReport,
    resetState,
    buildReport,
  };
}
