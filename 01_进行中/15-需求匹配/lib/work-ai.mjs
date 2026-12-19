// 15-需求匹配：共享 AI 网关业务推理封装（优先 SAIG_AI_SOCKET/SAIG_AI_WORK_URL -> deepseek-flash，离线平滑回退本地规则）
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { CATEGORIES, CATEGORY_IDS, categoryName, DEFAULT_POINTS } from './domain.mjs';
import { BUILDINGS, getBuilding } from './campus.mjs';
import { guardRequestText, checkPoints } from './guard.mjs';
import { parseRequestText, toMin, toHHMM } from './parse.mjs';
import { planRound } from './matcher.mjs';

const HHMM_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function cleanHHMM(v) {
  if (typeof v !== 'string') return null;
  const m = HHMM_RE.exec(v.trim());
  if (!m) return null;
  return `${String(Number(m[1])).padStart(2, '0')}:${m[2]}`;
}

function summarizePool(students = []) {
  return students.slice(0, 24).map((s) => {
    const topPrefs = Object.entries(s.prefs || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, v]) => `${k}:${v}`);
    return {
      id: s.id,
      name: s.name,
      building: s.building,
      buildingName: getBuilding(s.building)?.name || s.building,
      slots: (s.slots || []).map((x) => x.join('-')),
      topPrefs,
      tags: (s.tags || []).slice(0, 3),
      credit: s.credit,
      rr: s.rr,
      dnd: Boolean(s.dnd)
    };
  });
}

function sanitizeSkills(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const s = String(item || '').trim().slice(0, 20);
    if (!s || out.includes(s)) continue;
    if (!guardRequestText(s).ok) continue;
    out.push(s);
    if (out.length >= 5) break;
  }
  return out;
}

function sanitizeReasonsMap(raw, validIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const id = String(k || '').trim();
    if (!validIds.has(id)) continue;
    const txt = String(v || '').trim().slice(0, 120);
    if (!txt || txt.length < 4) continue;
    if (!guardRequestText(txt).ok) continue;
    out[id] = txt;
  }
  return out;
}

export async function parseRequestWithWorkAI({
  text,
  students = [],
  weights,
  includeCandidates = true,
  env = process.env
} = {}) {
  const raw = String(text || '').trim();
  const local = parseRequestText(raw);
  const validIds = new Set(students.map((s) => s.id));

  let parsed = {
    category: local.category,
    categoryName: local.category ? categoryName(local.category) : null,
    building: local.building,
    buildingName: local.building ? getBuilding(local.building)?.name || null : null,
    window: local.window,
    points: local.points,
    skills: [],
    urgency: 'normal'
  };
  let normalizedText = raw;
  let summary = '';
  let candidateReasons = {};
  let usedAI = false;
  let aiModel = 'local-fallback';
  let aiMode = 'local-fallback';
  let fallbackReason = 'offline';

  if (raw && isWorkAiAvailable(env)) {
    const schema = {
      normalizedText: '整理后的规范校园互助求助一句话（不超过70字，忠实原意，不补未提字段，严禁真实姓名/电话/现金）',
      category: '从 categories.id 选最匹配一项(food/parcel/print/study/tech/move/sport/lend)；打印机故障/卡纸/驱动归tech，搬运/扛箱归move，带资料/送讲义/打印归print',
      skills: ['所需技能标签，1到4个短词'],
      placeEvidence:'若填写地点，逐字摘录相应地点原文',
      timeEvidence:'若填写时间，逐字摘录时段原文',
      building: '从 buildings.id 选一项；若原文未提及任何楼栋/区域必须填 null，不要臆造',
      start: '24小时制HH:MM；若原文未提及时间必须填 null',
      end: '24小时制HH:MM；若原文未提及结束时间可填 null',
      points: '1到50之间的整数虚拟积分；若原文未提及积分必须填 null',
      urgency: 'low|normal|high',
      summary: '不超过50字的求助要点理解',
      candidateReasons: includeCandidates ? { '<studentId>': '针对本求助与该豚豚楼栋/空闲/技能的个性化匹配理由（不超过65字），挑最合适的3位填写' } : {}
    };
    const res = await callWorkAI('15', {
      action: includeCandidates ? 'parse_and_match' : 'parse_request',
      input: { text: raw },
      context: {
        categories: CATEGORIES.map(({ id, name }) => ({ id, name })),
        buildings: BUILDINGS.map(({ id, name, zone }) => ({ id, name, zone })),
        candidatePool: includeCandidates ? summarizePool(students) : []
      },
      schema,
      timeoutMs: Number(env.SAIG_AI_WORK_TIMEOUT_MS || 7300),
      env
    });

    if (res.ok && res.data && typeof res.data === 'object') {
      const d = res.data;
      usedAI = true;
      aiModel = res.model || 'deepseek-flash';
      aiMode = aiModel;
      fallbackReason = null;

      if (typeof d.normalizedText === 'string') {
        const candNorm = d.normalizedText.trim().slice(0, 160);
        if (candNorm && guardRequestText(candNorm).ok) normalizedText = candNorm;
      }

      const cat = typeof d.category === 'string' && CATEGORY_IDS.includes(d.category.trim())
        ? d.category.trim()
        : local.category;
      const bld = !local.building && typeof d.building === 'string' && getBuilding(d.building.trim()) && typeof d.placeEvidence==='string'&&d.placeEvidence.length>=2&&raw.includes(d.placeEvidence)
        ? d.building.trim()
        : (d.building === null ? local.building : local.building);

      let win = local.window;
      const aiStart = cleanHHMM(d.start);
      const aiEnd = cleanHHMM(d.end);
      if (aiStart && !local.window.source.startsWith('文本') && typeof d.timeEvidence==='string' && d.timeEvidence.length>=2 && raw.includes(d.timeEvidence)) {
        let endVal = aiEnd;
        if (!endVal || toMin(endVal) <= toMin(aiStart)) {
          endVal = toHHMM(toMin(aiStart) + 60);
        }
        win = { start: aiStart, end: endVal, source: 'AI语义解析' };
      }

      // 模型无权发明积分或提高授权上限。
      const pts=local.points;

      const skills = sanitizeSkills(d.skills);
      const urgency = ['low', 'normal', 'high'].includes(d.urgency) ? d.urgency : 'normal';
      if (typeof d.summary === 'string' && guardRequestText(d.summary).ok) {
        summary = d.summary.trim().slice(0, 100);
      }
      candidateReasons = sanitizeReasonsMap(d.candidateReasons, validIds);

      parsed = {
        category: cat,
        categoryName: cat ? categoryName(cat) : null,
        building: bld,
        buildingName: bld ? getBuilding(bld)?.name || null : null,
        window: win,
        points: pts,
        skills,
        urgency
      };
    } else {
      fallbackReason = res.reason || 'work-ai-failed';
    }
  }

  let candidates = [];
  if (includeCandidates && students.length) {
    const previewReq = {
      category: parsed.category || 'other',
      building: parsed.building || 'CENTRE',
      window: parsed.window,
      points: parsed.points ?? DEFAULT_POINTS
    };
    const plan = planRound(students, previewReq, { weights });
    candidates = plan.candidates.map((c) => {
      const aiReason = candidateReasons[c.studentId] || null;
      return {
        studentId: c.studentId,
        name: c.name,
        building: c.building,
        rank: c.rank,
        score: c.score,
        breakdown: c.breakdown,
        aiReason,
        reasonText: aiReason ? `${aiReason}（四维总分${c.score}，本轮第${c.rank}）` : c.reasonText
      };
    });
  }

  return {
    ok: true,
    mode: usedAI ? 'llm' : 'local',
    aiMode,
    aiModel,
    usedAI,
    fallbackReason,
    normalizedText,
    summary,
    parsed,
    candidateReasons,
    candidates
  };
}

export async function enrichRoundWithWorkAI({
  request,
  round,
  students = [],
  env = process.env
} = {}) {
  if (!round || !Array.isArray(round.candidates) || !round.candidates.length || !isWorkAiAvailable(env)) {
    return { usedAI: false, aiMode: 'local-fallback', aiModel: 'local-fallback' };
  }
  const byId = new Map(students.map((s) => [s.id, s]));
  const pickedInfo = round.candidates.map((c) => {
    const st = byId.get(c.studentId);
    return {
      studentId: c.studentId,
      name: c.name,
      building: c.building,
      buildingName: getBuilding(c.building)?.name || c.building,
      distanceMeters: c.raw?.distance,
      slots: (st?.slots || []).map((x) => x.join('-')),
      tags: (st?.tags || []).slice(0, 3),
      credit: c.raw?.credit,
      rr: c.raw?.rr,
      score: c.score,
      breakdown: c.breakdown,
      rank: c.rank
    };
  });
  const schema = {
    candidateReasons: { '<studentId>': '针对该求助的具体事项，结合这位豚豚的楼栋距离、空闲时段、技能标签与信用，写出自然简洁的个性化推荐理由（30-75字，不含真实姓名/电话/金额）' }
  };
  const res = await callWorkAI('15', {
    action: 'match_reasons',
    input: {
      requestText: request.text,
      category: request.categoryName,
      building: request.buildingName,
      window: request.window,
      points: request.points,
      skills: request.skills || []
    },
    context: {
      roundNo: round.no,
      levelName: round.levelName,
      candidates: pickedInfo
    },
    schema,
    timeoutMs: Number(env.SAIG_AI_WORK_TIMEOUT_MS || 15000),
    env
  });
  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return { usedAI: false, aiMode: 'local-fallback', aiModel: 'local-fallback', reason: res.reason };
  }
  const validIds = new Set(round.candidates.map((c) => c.studentId));
  const map = sanitizeReasonsMap(res.data.candidateReasons || res.data.reasons, validIds);
  let applied = 0;
  for (const c of round.candidates) {
    if (map[c.studentId]) {
      c.aiReason = map[c.studentId];
      c.reasonText = `${map[c.studentId]}（四维总分${c.score}，本轮第${c.rank}）`;
      applied++;
    }
  }
  const model = res.model || 'deepseek-flash';
  if (applied > 0) {
    round.aiMode = model;
    round.aiModel = model;
    return { usedAI: true, aiMode: model, aiModel: model, applied };
  }
  round.aiMode = 'local-fallback';
  round.aiModel = 'local-fallback';
  return { usedAI: false, aiMode: 'local-fallback', aiModel: 'local-fallback', reason: 'empty-reasons' };
}
