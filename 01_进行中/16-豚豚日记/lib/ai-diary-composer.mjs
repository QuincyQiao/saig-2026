import {
  requireValid,
  recordFromDiary,
  recordFromLog,
  diaryText,
  judgeRecord,
  maskPrivate
} from '../engine.mjs';
import {
  people,
  styles,
  tasks,
  friends,
  owner,
  defaults,
  status as diaryStatusLabel
} from '../public/model.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const SAFE_DATE_RE = /(?<!\d)(?:19|20)\d{2}[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?(?!\d)/g;
const SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}|支付宝|微信支付|银行卡/i;

function factStatus(record) {
  if(record.automatic&&record.status==='agreed')return '按预设自动约定，待回报。不要写成本人答复、实际送达或支付。';
  return STATUS_LABELS[record.status] || record.status;
}

function hasSensitiveText(text) {
  const cleaned = String(text ?? '').replace(SAFE_DATE_RE, ' ');
  return SENSITIVE_RE.test(cleaned);
}

const BLOCK_FLAGS = new Set([
  'premature_completion',
  'status_contradiction',
  'fabricated_time',
  'fabricated_points',
  'fabricated_minutes',
  'fabricated_dialogue',
  'place_drift',
  'person_drift',
  'real_payment',
  'real_privacy'
]);

const STATUS_LABELS = {
  pending: '仅商定方案，待发单人确认（尚未成交、未送达）',
  agreed: '发单人已同意方案，已商定待回报（尚未送达/未完成）',
  declined: '主人决定暂不互助（未成交、未使用积分）',
  cancelled: '已取消（未成交）',
  failed: '已回报未完成',
  delivered: '主人已登记送达/同行完成'
};

const DIARY_SCHEMA = {
  narrative: '80至160字第一人称自然口语日记正文，体现豚豚性格、协商过程、约定方式与当前真实进度，准确保留最终时间与虚拟积分，严禁把商定写成已送达',
  summary: '不超过36字的日记一句话小结',
  mood: '不超过12字的心情短标签'
};

function buildLocalFallbackNarrative(record, diary, personaKey) {
  if (diary) {
    return {
      narrative: diaryText(diary),
      summary: `${tasks[diary.task]?.title || '校园互助小记'} · ${diaryStatusLabel(diary)}`,
      mood: people[personaKey] || '校园互助'
    };
  }
  const pName = people[personaKey] || people.sun;
  const lines = [];
  const prefix = personaKey === 'care'
    ? '我逐项核对完这轮校园互助记录：'
    : personaKey === 'save'
      ? '我把这笔校园互助的账理清啦：'
      : '我把刚商量完的校园互助记进日记本啦！';
  lines.push(prefix);
  if (record.task || record.place) {
    lines.push(`本次事项是${record.task || '校园互助'}${record.place ? `（${record.place}）` : ''}。`);
  }
  const lastTurn = record.turning_points.at(-1);
  if (lastTurn) {
    lines.push(`最新进展（${lastTurn.time || '刚记录'}）：${lastTurn.label}。`);
  }
  if (record.final.time || record.final.cost) {
    const bits = [];
    if (record.final.time) bits.push(`时间 ${record.final.time}`);
    if (record.final.cost) bits.push(`虚拟积分 ${record.final.cost} 积分`);
    lines.push(`当前记录条件为 ${bits.join('，')}。`);
  }
  lines.push(`当前真实状态：${factStatus(record)}。`);
  return {
    narrative: lines.join(''),
    summary: `${record.title} · ${factStatus(record)}`,
    mood: pName
  };
}

function validateAiDiary(record, candidateText) {
  const clean = String(candidateText || '').replace(/\r\n/g, '\n').trim();
  if (clean.length < 30 || clean.length > 420) {
    return { ok: false, reason: 'length_out_of_range' };
  }
  if(record.automatic&&/拍板|主人|(?:双方|小禾|本人).{0,4}(?:同意|答应|批准|签字)/.test(clean)){
    return {ok:false,reason:'status_contradiction'};
  }
  if (hasSensitiveText(clean)) {
    return { ok: false, reason: 'sensitive_text' };
  }
  if (record.final.time && !clean.includes(record.final.time)) {
    return { ok: false, reason: 'missing_final_time' };
  }
  if (record.final.cost && !clean.includes(String(record.final.cost))) {
    return { ok: false, reason: 'missing_final_points' };
  }
  const verdict = judgeRecord(record, clean);
  const hitBlock = (verdict.risk_flags || []).find((f) => BLOCK_FLAGS.has(f));
  if (hitBlock) {
    return { ok: false, reason: `judge_${hitBlock}`, verdict };
  }
  return { ok: true, narrative: clean, verdict };
}

/**
 * 优先调用共享 AI 网关 POST /work/16（deepseek-flash）撰写第一人称豚豚口语日记；
 * 严格经过 judgeRecord 纪实校验（绝不把「已商定」写成「已送达」，保留时间与虚拟积分），
 * 离线、超时或校验不通过时平滑回退本地生成。
 */
export async function composeDiaryFromRecord({
  record,
  diary = null,
  persona = 'sun',
  tune = defaults,
  timeoutMs = 15000,
  preferLocal = false
}) {
  const started = Date.now();
  const personaKey = Object.hasOwn(people, persona) ? persona : 'sun';
  const fallback = buildLocalFallbackNarrative(record, diary, personaKey);

  const safeCorpus = `${record.title}\n${record.task}\n${record.place}\n${record.messages.map((m) => m.text).join('\n')}`;
  const corpusHasSensitive = hasSensitiveText(safeCorpus);
  if (preferLocal || corpusHasSensitive || !isWorkAiAvailable()) {
    return {
      ...fallback,
      status: record.status,
      statusLabel: factStatus(record),
      usedAi: false,
      modelSource: 'local-diary-engine',
      model_source: 'local-diary-engine',
      fallbackReason: preferLocal
        ? 'prefer_local'
        : corpusHasSensitive
          ? 'sensitive_input_local_only'
          : (process.env.SAIG_AI_OFFLINE === '1' ? 'offline_mode' : 'ai_unavailable'),
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const aiRes = await callWorkAI('16', {
    action: 'compose_diary',
    input: {
      persona: personaKey,
      personaName: people[personaKey],
      personaTag: styles[personaKey]?.tag || '',
      personaFocus: styles[personaKey]?.focus || '',
      tune: {
        warmth: tune?.warmth || defaults.warmth,
        detail: tune?.detail || defaults.detail,
        catchphrase: Boolean(tune?.catchphrase ?? defaults.catchphrase)
      },
      owner,
      peer: diary ? friends[diary.peer] : (record.people.find((p) => p !== owner) || ''),
      task: record.task,
      place: record.place,
      status: record.status,
      statusLabel: factStatus(record),
      finalTime: record.final.time,
      finalCost: record.final.cost,
      allowedTimes: [...new Set(record.times)].slice(0, 12),
      allowedPoints: [...new Set(record.points)].slice(0, 12),
      turningPoints: record.turning_points.slice(0, 8).map((t) => ({
        time: t.time,
        type: t.type_label,
        label: t.label
      })),
      events: record.messages.slice(0, 16).map((m) => ({
        time: m.time,
        speaker: m.speaker,
        text: maskPrivate(m.text).slice(0, 140)
      }))
    },
    context: {
      rules: [
        '严格根据给定虚拟互助事件，用指定性格的豚豚第一人称写出80到160字自然生动的口语日记',
        '必须准确区分「已商定/待拍板/待回报」与「已送达/已同行」：若 status 不是 delivered，绝不可写已送达、已完成、已拿到或已结算',
        '必须写明最终时间（finalTime）和虚拟积分数字（finalCost），严禁编造不在 allowedTimes/allowedPoints 里的数字或虚构未出现的对话与地点',
        '全程仅限校园虚拟同学与虚拟积分，严禁提及真实货币或个人联系方式'
      ]
    },
    schema: DIARY_SCHEMA,
    timeoutMs
  });

  if (!aiRes.ok || !aiRes.data || typeof aiRes.data !== 'object') {
    return {
      ...fallback,
      status: record.status,
      statusLabel: factStatus(record),
      usedAi: false,
      modelSource: 'local-diary-engine',
      model_source: 'local-diary-engine',
      fallbackReason: aiRes.reason || 'ai_unavailable',
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const candidate =
    (typeof aiRes.data.narrative === 'string' && aiRes.data.narrative) ||
    (typeof aiRes.data.diary === 'string' && aiRes.data.diary) ||
    (typeof aiRes.data.story === 'string' && aiRes.data.story) ||
    '';

  const checked = validateAiDiary(record, candidate);
  if (!checked.ok) {
    return {
      ...fallback,
      status: record.status,
      statusLabel: factStatus(record),
      usedAi: false,
      modelSource: 'local-diary-engine',
      model_source: 'local-diary-engine',
      fallbackReason: `ai_${checked.reason}`,
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const modelName = aiRes.model || 'deepseek-flash';
  const rawSummary = typeof aiRes.data.summary === 'string' ? aiRes.data.summary.trim().slice(0, 48) : '';
  const rawMood = typeof aiRes.data.mood === 'string' ? aiRes.data.mood.trim().slice(0, 18) : '';

  return {
    narrative: checked.narrative,
    summary: rawSummary && !SENSITIVE_RE.test(rawSummary) ? rawSummary : fallback.summary,
    mood: rawMood && !SENSITIVE_RE.test(rawMood) ? rawMood : fallback.mood,
    status: record.status,
    statusLabel: factStatus(record),
    verdict: checked.verdict.decision,
    usedAi: true,
    modelSource: modelName,
    model_source: modelName,
    latencyMs: Math.max(1, Date.now() - started)
  };
}

/**
 * 为已创建的内置日记动态附加 AI 第一人称口语日记（仅当在线网关可用且通过纪实校验时写入）。
 */
export async function enrichDiaryWithWorkAI(store, diaryId, { timeoutMs = 6000 } = {}) {
  if (!isWorkAiAvailable()) return null;
  const raw = store.state.diaries.find((x) => x.id === diaryId);
  if (!raw) return null;

  const record = recordFromDiary(raw);
  const result = await composeDiaryFromRecord({
    record,
    diary: raw,
    persona: raw.persona,
    tune: raw.tune ?? defaults,
    timeoutMs
  });

  // 生成期间可能已有本人核对或伙伴回报，旧稿不可覆盖新事实。
  if (!result.usedAi || store.state.diaries.find((x) => x.id === diaryId) !== raw) return null;

  const updated = {
    ...raw,
    aiDiary: {
      narrative: result.narrative,
      summary: result.summary,
      mood: result.mood,
      status: result.status,
      usedAi: true,
      model_source: result.model_source,
      modelSource: result.modelSource
    }
  };
  const nextState = {
    ...store.state,
    diaries: store.state.diaries.map((x) => (x.id === diaryId ? updated : x))
  };
  store.save(nextState);
  store.state = nextState;
  return updated;
}

/**
 * 处理 POST /api/diaries/compose：支持内置 diaryId 或任意自定义协商 log + 豚豚性格实时生成日记。
 */
export async function composeDiarySmart(store, input) {
  requireValid(input && typeof input === 'object' && !Array.isArray(input), 400, '请求须为 JSON 对象');
  const allowedKeys = ['diaryId', 'log', 'persona', 'tune', 'preferLocal'];
  requireValid(Object.keys(input).every((k) => allowedKeys.includes(k)), 400, '仅接受字段：' + allowedKeys.join(' / '));
  requireValid(Object.hasOwn(input, 'diaryId') !== Object.hasOwn(input, 'log'), 400, '请提供 diaryId 或 log 其一');

  let record;
  let diary = null;
  let persona = input.persona || store.state.persona || 'sun';
  let tune = input.tune || store.state.tune || defaults;

  if (Object.hasOwn(input, 'diaryId')) {
    requireValid(typeof input.diaryId === 'string' && /^[a-z0-9-]{1,60}$/.test(input.diaryId), 400);
    diary = store.state.diaries.find((x) => x.id === input.diaryId);
    requireValid(diary, 404, '找不到这篇日记');
    record = recordFromDiary(diary);
    persona = input.persona || diary.persona;
    tune = input.tune || diary.tune || defaults;
  } else {
    record = recordFromLog(input.log);
  }

  requireValid(Object.hasOwn(people, persona), 400, '豚豚性格仅支持 sun / care / save');

  const result = await composeDiaryFromRecord({
    record,
    diary,
    persona,
    tune,
    preferLocal: Boolean(input.preferLocal)
  });

  return {
    ok: true,
    persona,
    personaName: people[persona],
    ...result
  };
}
