// 派单引擎：四维透明打分 → 分层扩圈 → 每轮 ≤3 只豚豚 → 人话理由 + 未入选原因
import { WEIGHTS, WEIGHT_KEYS, WEIGHT_LABELS, LEVELS, MAX_CANDIDATES_PER_ROUND, COOLDOWN_LIMIT, categoryName, normalizeWeights } from './domain.mjs';
import { distanceMeters, getBuilding } from './campus.mjs';
import { toMin } from './parse.mjs';

const r1 = (n) => Math.round(n * 10) / 10;

// 服务端硬钳制：无论前端传多少，最终 ≤3
export function clampMaxCandidates(raw) {
  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '' || Number.isNaN(n)) {
    return { value: MAX_CANDIDATES_PER_ROUND, clamped: false, requested: null };
  }
  const v = Math.max(1, Math.min(MAX_CANDIDATES_PER_ROUND, Math.floor(n)));
  return { value: v, clamped: n > MAX_CANDIDATES_PER_ROUND, requested: n };
}

// ---------- 单维度打分（0~1） ----------
export function distanceScore(d) {
  return Math.max(0, Math.min(1, 1 - d / 2000)); // 每远 100m 扣 5%
}

export function timeFit(slots, win) {
  const ws = toMin(win.start);
  const we = toMin(win.end);
  const len = Math.max(1, we - ws);
  let best = { frac: 0, gap: Infinity, slot: null };
  for (const [a, b] of slots) {
    const s = toMin(a);
    const e = toMin(b);
    const overlap = Math.max(0, Math.min(e, we) - Math.max(s, ws));
    const gap = overlap > 0 ? 0 : Math.max(s - we, ws - e, 0);
    const frac = overlap / len;
    if (frac > best.frac || (best.frac === 0 && frac === 0 && gap < best.gap)) best = { frac, gap, slot: [a, b] };
  }
  const score = best.frac > 0 ? 0.4 + 0.6 * best.frac : Math.max(0, 0.35 * (1 - best.gap / 180));
  return { ...best, score };
}

export function willingness(st, category) {
  const v = st.prefs?.[category];
  return typeof v === 'number' ? v : st.helpful ?? 0.2;
}

export function creditScore(st) {
  return 0.6 * (st.credit / 100) + 0.4 * st.rr;
}

export function scoreStudent(st, req, weights = WEIGHTS) {
  const W = weights === WEIGHTS ? WEIGHTS : normalizeWeights(weights);
  const dist = distanceMeters(st.building, req.building);
  const t = timeFit(st.slots, req.window);
  const w = willingness(st, req.category);
  const c = creditScore(st);
  const parts = {
    distance: r1(distanceScore(dist) * W.distance * 100),
    time: r1(t.score * W.time * 100),
    willing: r1(w * W.willing * 100),
    credit: r1(c * W.credit * 100)
  };
  const total = r1(parts.distance + parts.time + parts.willing + parts.credit);
  // norm：四维原始 0~1 分（与权重无关），供实验台解释「换权重为何换人」
  const norm = { distance: distanceScore(dist), time: t.score, willing: w, credit: c };
  return { dist, time: t, willing: w, credit: c, parts, norm, total };
}

// ---------- 人话理由 ----------
export function explain(st, req, sc) {
  const place = getBuilding(req.building)?.name || '求助地点';
  const cat = categoryName(req.category);
  const bits = [];
  bits.push(sc.dist < 60 ? `和求助人同在${place}一带` : `距${place}仅${sc.dist}m（步行约${Math.max(1, Math.round(sc.dist / 80))}分钟）`);
  const slot = sc.time.slot ? `${sc.time.slot[0]}-${sc.time.slot[1]}` : '';
  if (sc.time.frac >= 0.999) bits.push(`${slot}空闲，完整覆盖${req.window.start}-${req.window.end}`);
  else if (sc.time.frac > 0) bits.push(`${slot}空闲，覆盖求助时段${Math.round(sc.time.frac * 100)}%`);
  else bits.push(`${slot}有空，与求助时段差${sc.time.gap}分钟`);
  if (sc.willing >= 0.8) bits.push(`常接${cat}互助`);
  else if (sc.willing >= 0.5) bits.push(`愿意接${cat}`);
  else bits.push(`偶尔接${cat}`);
  bits.push(`信用${st.credit}分·响应率${Math.round(st.rr * 100)}%`);
  return bits;
}

function topDimension(parts, W = WEIGHTS) {
  // 加权贡献最大的维度即「最大优势」（权重为 0 的维度不参与）
  const ratio = Object.entries(parts).filter(([k]) => W[k] > 0).map(([k, v]) => [k, v]);
  ratio.sort((a, b) => b[1] - a[1]);
  if (!ratio.length) return '综合';
  return { distance: '距离近', time: '时段刚好空', willing: '最愿意接这类忙', credit: '信用高、回得快' }[ratio[0][0]];
}

// ---------- 资格过滤（每条都给出未入选原因） ----------
function eligibility(st, req, sc, lv, askedMap, busyMap) {
  if (req.requesterId && st.id === req.requesterId) return { ok: false, code: 'self', reason: '求助发起人本人' };
  if (askedMap.has(st.id)) {
    const a = askedMap.get(st.id);
    const how = a.status === 'declined' ? '（主人婉拒）' : a.status === 'timeout' ? '（超时未回）' : '';
    return { ok: false, code: a.status === 'declined' ? 'declined' : 'asked', reason: `第${a.no}轮已询问过${how}，同一求助绝不重复打扰` };
  }
  if (st.dnd) return { ok: false, code: 'dnd', reason: '主人开启了免打扰，本轮跳过' };
  if (busyMap.has(st.id)) return { ok: false, code: 'busy', reason: `正在回复另一条求助 ${busyMap.get(st.id)}，不同时打扰` };
  if (st.used >= st.quota) return { ok: false, code: 'quota', reason: `今日已被打扰${st.used}/${st.quota}次，抗骚扰配额用尽` };
  if (st.cooldown >= COOLDOWN_LIMIT) return { ok: false, code: 'cooldown', reason: `近期连续被派单${st.cooldown}次，冷却休息中` };
  if (sc.dist > lv.radius) return { ok: false, code: 'radius', reason: `距离${sc.dist}m，超出本轮半径${lv.radius}m，扩圈后再考虑` };
  if (sc.time.frac === 0 && sc.time.gap > lv.timeGap) {
    const slot = sc.time.slot ? `${sc.time.slot[0]}-${sc.time.slot[1]}` : '无';
    return { ok: false, code: 'time', reason: `求助时段不空闲（最近空闲${slot}，差${sc.time.gap}分钟，本轮容差${lv.timeGap}分钟）` };
  }
  if (sc.willing < lv.minWilling) return { ok: false, code: 'willing', reason: `对${categoryName(req.category)}意愿${sc.willing}，低于本轮门槛${lv.minWilling}` };
  return { ok: true };
}

// 防骚扰保护类跳过：已问/已拒/免打扰/冷却/配额/并发占用
export const PROTECT_CODES = ['asked', 'declined', 'dnd', 'busy', 'cooldown', 'quota'];
const nameOf = (x) => String(x.name || '').replace(/^虚拟同学·/, '');

// 逐维对比：落选者比入围末位差在哪、强在哪
export function gapExplain(mine, theirs, theirName = '第3名') {
  const diffs = WEIGHT_KEYS.map((k) => [k, r1(mine[k] - theirs[k])]);
  const lose = diffs.filter(([, d]) => d < 0).sort((a, b) => a[1] - b[1]);
  const win = diffs.filter(([, d]) => d > 0).sort((a, b) => b[1] - a[1]);
  const total = r1(diffs.reduce((s, [, d]) => s + d, 0));
  const parts = [];
  if (lose.length) parts.push(`比${theirName}在${lose.slice(0, 2).map(([k, d]) => `${WEIGHT_LABELS[k]}少${-d}分`).join('、')}`);
  if (win.length) parts.push(`虽在${win.slice(0, 1).map(([k, d]) => `${WEIGHT_LABELS[k]}多${d}分`).join('')}`);
  parts.push(`合计${total >= 0 ? '持平' : `落后${-total}分`}`);
  return parts.join('，');
}

/**
 * 权重实验台：同一求助、同一同学池，在「默认权重」与「自定义权重」下各取 Top-N，
 * 输出逐项得分拆解、名次变化、为什么选这 3 位、为什么没选第 4 位。纯函数，不改任何状态。
 */
export function rankingLab(students, req, { weights, baseline = WEIGHTS, top = MAX_CANDIDATES_PER_ROUND, askedMap = new Map(), busyMap = new Map() } = {}) {
  const n = Math.max(1, Math.min(MAX_CANDIDATES_PER_ROUND, Number(top) || MAX_CANDIDATES_PER_ROUND));
  const lv = LEVELS[LEVELS.length - 1]; // 实验台只看排序：不受扩圈半径限制，但仍守防骚扰过滤
  const asked = new Map([...askedMap].map(([k, v]) => [k, typeof v === 'object' ? v : { no: v, status: 'asked' }]));
  const rank = (W) => {
    const list = students
      .map((st) => ({ st, sc: scoreStudent(st, req, W) }))
      .map((x) => ({ ...x, el: eligibility(x.st, req, x.sc, lv, asked, busyMap) }));
    const ok = list.filter((x) => x.el.ok).sort((a, b) => b.sc.total - a.sc.total || a.st.id.localeCompare(b.st.id));
    return { ok, skipped: list.filter((x) => !x.el.ok) };
  };
  const Wb = normalizeWeights(baseline);
  const Wc = normalizeWeights(weights, Wb);
  const A = rank(Wb);
  const B = rank(Wc);
  const posA = new Map(A.ok.map((x, i) => [x.st.id, i + 1]));
  const view = (x, i, W) => ({
    studentId: x.st.id, name: x.st.name, building: x.st.building, rank: i + 1, score: x.sc.total,
    breakdown: x.sc.parts, norm: Object.fromEntries(WEIGHT_KEYS.map((k) => [k, Math.round(x.sc.norm[k] * 100) / 100])),
    baselineRank: posA.get(x.st.id) ?? null, topDimension: topDimension(x.sc.parts, W)
  });
  const topB = B.ok.slice(0, n).map((x, i) => view(x, i, Wc));
  const topA = A.ok.slice(0, n).map((x, i) => view(x, i, Wb));
  const fourth = B.ok[n] ? view(B.ok[n], n, Wc) : null;
  const idsA = new Set(topA.map((x) => x.studentId));
  const idsB = new Set(topB.map((x) => x.studentId));
  const lastPick = topB[topB.length - 1];
  return {
    weights: Wc,
    baseline: Wb,
    top: topB,
    baselineTop: topA,
    entered: topB.filter((x) => !idsA.has(x.studentId)).map((x) => x.studentId),
    left: topA.filter((x) => !idsB.has(x.studentId)).map((x) => x.studentId),
    changed: topA.map((x) => x.studentId).join() !== topB.map((x) => x.studentId).join(),
    whyThese: topB.map((x) => `第${x.rank}名${nameOf(x)}：总分${x.score}，最大优势${x.topDimension}${x.baselineRank && x.baselineRank !== x.rank ? `（默认权重下第${x.baselineRank}）` : ''}`),
    fourth,
    whyNotFourth: fourth && lastPick ? `第${fourth.rank}名${nameOf(fourth)}总分${fourth.score}，${gapExplain(fourth.breakdown, lastPick.breakdown, `第${lastPick.rank}名${nameOf(lastPick)}`)}；每轮硬上限${MAX_CANDIDATES_PER_ROUND}人，留待扩圈下一轮` : '合格候选不足，无第4名',
    skipped: B.skipped.length,
    skippedByCode: B.skipped.reduce((m, x) => ((m[x.el.code] = (m[x.el.code] || 0) + 1), m), {}),
    eligible: B.ok.length
  };
}

/**
 * 规划下一轮：排除已询问者 → 从「上一轮层级+1」开始扩圈；
 * 本圈合格人数不足上限时，同轮继续外扩补位；最终按总分取前 ≤3。
 */
export function planRound(students, req, { maxCandidates, previousLevel = 0, askedMap = new Map(), busyMap = new Map(), weights = WEIGHTS } = {}) {
  const cap = clampMaxCandidates(maxCandidates);
  const W = normalizeWeights(weights);
  // 兼容旧调用：askedMap 的值可以是轮次号，也可以是 { no, status }
  const asked = new Map([...askedMap].map(([k, v]) => [k, typeof v === 'object' ? v : { no: v, status: 'asked' }]));
  const startIdx = Math.min(previousLevel, LEVELS.length - 1); // previousLevel 为 1-based，下一轮从下一级开始
  const scored = students.map((st) => ({ st, sc: scoreStudent(st, req, W) }));
  let chosenIdx = startIdx;
  let evaluated = [];
  for (let i = startIdx; i < LEVELS.length; i++) {
    chosenIdx = i;
    evaluated = scored.map((x) => ({ ...x, el: eligibility(x.st, req, x.sc, LEVELS[i], asked, busyMap) }));
    if (evaluated.filter((x) => x.el.ok).length >= cap.value) break;
  }
  const lv = LEVELS[chosenIdx];
  const eligible = evaluated.filter((x) => x.el.ok).sort((a, b) => b.sc.total - a.sc.total || a.st.id.localeCompare(b.st.id));
  const picked = eligible.slice(0, cap.value);
  const pickedIds = new Set(picked.map((x) => x.st.id));
  const cutoff = picked.length ? picked[picked.length - 1].sc.total : 0;

  const candidates = picked.map((x, i) => {
    const reasons = explain(x.st, req, x.sc);
    return {
      studentId: x.st.id,
      name: x.st.name,
      building: x.st.building,
      rank: i + 1,
      score: x.sc.total,
      breakdown: x.sc.parts,
      raw: { distance: x.sc.dist, timeFrac: r1(x.sc.time.frac), timeGap: x.sc.time.gap, willing: x.sc.willing, credit: x.st.credit, rr: x.st.rr },
      reasons,
      reasonText: `${reasons.join('、')}。四维总分${x.sc.total}，本轮第${i + 1}；最大优势：${topDimension(x.sc.parts, W)}。`,
      status: 'pending'
    };
  });

  const excluded = evaluated
    .filter((x) => !pickedIds.has(x.st.id))
    .map((x) => {
      if (x.el.ok) {
        const rank = eligible.findIndex((e) => e.st.id === x.st.id) + 1;
        const last = picked[picked.length - 1];
        return {
          studentId: x.st.id, name: x.st.name, score: x.sc.total, code: 'rank', rank, breakdown: x.sc.parts,
          reason: `合格但总分${x.sc.total}排第${rank}（比第${cap.value}名低${r1(cutoff - x.sc.total)}分），本轮只问${cap.value}只，延后到下一轮`,
          gapText: last ? gapExplain(x.sc.parts, last.sc.parts, nameOf(last.st)) : ''
        };
      }
      return { studentId: x.st.id, name: x.st.name, score: x.sc.total, code: x.el.code, reason: x.el.reason };
    })
    .sort((a, b) => b.score - a.score);

  const skip = {};
  for (const e of excluded) skip[e.code] = (skip[e.code] || 0) + 1;
  const protectedCount = PROTECT_CODES.reduce((n, c) => n + (skip[c] || 0), 0);
  const nextUp = excluded.find((e) => e.code === 'rank') || null;

  return {
    weights: W,
    skipStats: skip,
    protectedCount,
    whyNotNext: nextUp ? `第${nextUp.rank}名${nameOf(nextUp)}未入选：${nextUp.gapText || nextUp.reason}` : '',
    level: lv.level,
    levelName: lv.name,
    radius: Number.isFinite(lv.radius) ? lv.radius : null,
    timeGap: lv.timeGap,
    minWilling: lv.minWilling,
    autoEscalated: chosenIdx > startIdx,
    cap: cap.value,
    clamped: cap.clamped,
    requestedMax: cap.requested,
    candidates,
    excluded,
    eligibleCount: eligible.length
  };
}

// ---------- 模拟「豚豚去问主人」：可复现的伪随机 ----------
export function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function acceptProbability(cand) {
  const d = Math.max(0, 1 - cand.raw.distance / 2000);
  const t = cand.raw.timeFrac > 0 ? 0.5 + 0.5 * cand.raw.timeFrac : 0.25;
  const fit = 0.35 * cand.raw.willing + 0.3 * t + 0.2 * cand.raw.rr + 0.15 * d;
  const p = 0.05 + 0.7 * fit * fit; // 契合度越高越可能接，但不会 100%
  return Math.round(Math.min(0.95, Math.max(0.05, p)) * 100) / 100;
}

export function simulateReply(seed, cand, roundNo, factor = 1) {
  const p = Math.round(acceptProbability(cand) * factor * 100) / 100;
  const x = hash01(`${seed}|${cand.studentId}|${roundNo}`);
  if (x < p) return { action: 'accept', p };
  return { action: x < p + (1 - p) * 0.6 ? 'decline' : 'timeout', p };
}
