import { SqlState } from '../sqlite-store.mjs';
// 状态与业务流程：求助 → 分轮派单(≤3) → 豚豚问主人(接/拒/超时) → 扩圈递补 → 成交；持久化到 data/
import fs from 'node:fs';
import path from 'node:path';
import { cloneSeedStudents } from './students.mjs';
import { planRound, simulateReply, rankingLab } from './matcher.mjs';
import { parseRequestText, toMin, toHHMM } from './parse.mjs';
import { guardRequestText, guardStudent, checkPoints, auditState } from './guard.mjs';
import { getBuilding, BUILDINGS } from './campus.mjs';
import { CATEGORY_IDS, DEFAULT_POINTS, MAX_ROUNDS, COOLDOWN_LIMIT, MAX_CANDIDATES_PER_ROUND, WEIGHTS, categoryName, normalizeWeights, sameWeights } from './domain.mjs';
import { DEMO_REQUESTS } from './scenarios.mjs';
import { localDispatchJudge, sanitizeVerdict } from './judge.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';

const COOLDOWN_WINDOW = 3; // 最近 3 条求助内被问过的次数 = 冷却计数
export const PENDING_TTL_MS = 15 * 60 * 1000; // 另一条求助的待回复超过 15 分钟，不再视为「占用中」
export const MAX_STRESS_LINES = 20;
const MAX_REPORTS = 20;
const MAX_JUDGE_LOG = 200;
const STATE_VERSION = 2;
const freshStats = () => ({ clampBlocks: 0, guardBlocks: 0, quotaBlocks: 0, cooldownBlocks: 0, dndBlocks: 0, busyBlocks: 0, repeatBlocks: 0, concurrencyBlocks: 0 });

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0, 10);

function freshState() {
  const students = cloneSeedStudents().map((s) => ({ ...s, askLog: Array.from({ length: s.cooldown }, () => 0) }));
  return {
    version: STATE_VERSION,
    day: today(),
    seq: 0,
    weights: { ...WEIGHTS },
    students,
    requests: [],
    stressReports: [],
    judgeLog: [],
    stats: freshStats()
  };
}

// 旧版本状态平滑迁移：补齐新字段，不丢历史工单
function migrate(s) {
  s.version = STATE_VERSION;
  s.weights = normalizeWeights(s.weights);
  s.stats = { ...freshStats(), ...(s.stats || {}) };
  s.requests = Array.isArray(s.requests) ? s.requests : [];
  s.stressReports = Array.isArray(s.stressReports) ? s.stressReports : [];
  s.judgeLog = Array.isArray(s.judgeLog) ? s.judgeLog : [];
  s.reqSeq = Math.max(Number(s.reqSeq) || 0, s.requests.length, ...s.requests.map((r) => Number(String(r.id).replace(/\D/g, '')) || 0));
  s.reportSeq = Number(s.reportSeq) || s.stressReports.length;
  for (const st of s.students) {
    st.askLog = Array.isArray(st.askLog) ? st.askLog : [];
    st.dnd = !!st.dnd;
  }
  return s;
}

export class Engine {
  constructor({ dataDir = null } = {}) {
    this.dataDir = dataDir;
    this.file = dataDir ? path.join(dataDir, 'state.json') : null;
    this.db = this.file ? new SqlState(this.file) : null;
    this.state = this.load();
  }

  load() {
    let saved;
    try { saved = this.db?.read(); }
    catch (error) {
      if (!(error instanceof SyntaxError) || this.db.revision || !fs.existsSync(this.file)) throw error;
      fs.renameSync(this.file, this.file+'.corrupt-'+Date.now());
    }
    if (saved !== undefined) {
      if (!Array.isArray(saved?.students) || !saved.students.length) throw Error('匹配数据异常，已保留原始记录');
      if (saved.day !== today()) {
        saved.day = today();
        for (const st of saved.students) st.used = 0;
      }
      return migrate(saved);
    }
    const s = migrate(freshState());
    this.state = s;
    this.save();
    return s;
  }

  save() {
    if (!this.db) return;
    try { this.db.write(this.state); }
    catch (error) {
      if (this.db.revision) this.state = this.load();
      throw error;
    }
  }

  reset() {
    this.state = migrate(freshState());
    this.save();
    return this.state;
  }

  // 兼容 S01~S24 简写与 VS01~VS24 正式编号
  resolveStudentId(rawId) {
    const id = String(rawId || '').trim();
    if (!id) return null;
    const direct = this.state.students.find((s) => s.id === id);
    if (direct) return direct.id;
    const m = /^S(\d{1,2})$/i.exec(id);
    if (m) {
      const cand = `VS${m[1].padStart(2, '0')}`;
      if (this.state.students.some((s) => s.id === cand)) return cand;
    }
    return null;
  }

  // 未指定 student 时自动匹配当前轮第一位候选人（若无则回退首名同学）
  pickActiveCandidateId() {
    for (const rq of this.state.requests) {
      if (rq.status === 'open' && rq.rounds.length) {
        const last = rq.rounds[rq.rounds.length - 1];
        const p = last.candidates.find((c) => c.status === 'pending') || last.candidates[0];
        if (p) return p.studentId;
      }
    }
    for (const rq of this.state.requests) {
      if (rq.rounds.length) {
        const last = rq.rounds[rq.rounds.length - 1];
        if (last.candidates[0]) return last.candidates[0].studentId;
      }
    }
    return this.state.students[0]?.id || 'VS01';
  }

  // 候选人个人收件箱：仅返回该同学个人状态、免打扰、配额冷却及发给自己的任务，不泄露全校排除详情
  getCandidateInbox(rawStudentId) {
    const raw = String(rawStudentId || '').trim();
    const hasExplicit = raw !== '' && raw.toLowerCase() !== 'auto';
    const sid = hasExplicit ? this.resolveStudentId(raw) : this.pickActiveCandidateId();
    if (!sid) throw new HttpError(404, '同学不存在');
    const st = this.state.students.find((s) => s.id === sid);
    if (!st) throw new HttpError(404, '同学不存在');

    const student = this.studentView(st);
    delete student.askLog;

    const inbox = [];
    for (const rq of this.state.requests) {
      for (const rd of rq.rounds) {
        const c = rd.candidates.find((x) => x.studentId === sid);
        if (!c) continue;
        const isLatestRound = rd.no === rq.rounds.length;
        const canRespond = rq.status === 'open' && isLatestRound && c.status === 'pending';
        const matchedByMe = rq.status === 'matched' && rq.matched?.studentId === sid;
        let releasedNotice = '';
        if (c.status === 'released') {
          if (rq.status === 'matched') releasedNotice = '已被接单 · 已释放免打扰';
          else if (rq.status === 'cancelled') releasedNotice = '求助已撤回 · 已释放免打扰';
          else releasedNotice = '本轮已结束 · 已释放免打扰';
        }
        inbox.push({
          requestId: rq.id,
          text: rq.text,
          category: rq.category,
          categoryName: rq.categoryName,
          building: rq.building,
          buildingName: rq.buildingName,
          window: rq.window,
          points: rq.points,
          requestStatus: rq.status,
          createdAt: rq.createdAt,
          roundNo: rd.no,
          levelName: rd.levelName,
          isLatestRound,
          myRank: c.rank,
          myScore: c.score,
          myStatus: c.status,
          myReason: c.reasonText,
          myBreakdown: c.breakdown,
          canRespond,
          ...(rq.pilot?{automatic:!rq.pilot.manual,proposedUntil:canRespond&&rq.pilot.proposal===sid?rq.pilot.until:undefined}:{}),
          matchedByMe,
          releasedNotice,
          matchedSummary: rq.matched ? { round: rq.matched.round, byMe: matchedByMe } : null
        });
      }
    }
    return {
      ok: true,
      autoMatched: !hasExplicit,
      student,
      aliasId: /^VS(\d+)$/.test(student.id) ? `S${student.id.slice(2)}` : student.id,
      pendingCount: inbox.filter((x) => x.canRespond).length,
      inbox
    };
  }

  // 学生视图：动态计算冷却与剩余配额
  studentView(st, seq = this.state.seq) {
    const cooldown = (st.askLog || []).filter((q) => q > seq - COOLDOWN_WINDOW).length;
    return { ...st, cooldown, quotaLeft: Math.max(0, st.quota - st.used), cooling: cooldown >= COOLDOWN_LIMIT };
  }

  listStudents() {
    return this.state.students.map((s) => {
      const v = this.studentView(s);
      delete v.askLog;
      return v;
    });
  }

  addStudent(input = {}) {
    const st = {
      id: `VS${String(this.state.students.length + 1).padStart(2, '0')}`,
      name: String(input.name || '').trim(),
      building: input.building,
      slots: Array.isArray(input.slots) && input.slots.length ? input.slots : [['12:00', '13:00']],
      prefs: input.prefs && typeof input.prefs === 'object' ? input.prefs : {},
      helpful: Number(input.helpful ?? 0.3),
      credit: Math.max(0, Math.min(100, Number(input.credit ?? 80))),
      rr: Math.max(0, Math.min(1, Number(input.rr ?? 0.7))),
      quota: Math.max(1, Math.min(10, Number(input.quota ?? 3))),
      cooldown: 0,
      tags: Array.isArray(input.tags) ? input.tags.slice(0, 3).map(String) : [],
      used: 0,
      points: 0,
      virtual: true,
      dnd: false,
      askLog: []
    };
    const g = guardStudent(st);
    if (!g.ok) {
      this.state.stats.guardBlocks++;
      this.save();
      throw new HttpError(400, '红线拦截：只能添加虚拟同学', { violations: g.violations });
    }
    if (!getBuilding(st.building)) throw new HttpError(400, '楼栋代号不存在');
    this.state.students.push(st);
    this.save();
    return st;
  }

  // ---------- 求助 ----------
  buildRequest(input, { id, seed, requesters = this.state.students } = {}) {
    const text = String(input.text || '').trim();
    if (!text) throw new HttpError(400, '求助内容不能为空');
    if (text.length > 200) throw new HttpError(400, '求助内容请控制在 200 字以内');
    const g = guardRequestText(text);
    if (!g.ok) throw new HttpError(400,'红线拦截：'+g.violations.map(v=>v.label).join('、'),{violations:g.violations});
    const parsed = parseRequestText(text);
    if(parsed.conflict)throw new HttpError(400,parsed.conflict);
    if(input.end&&parsed.window.source.includes('截止')&&toMin(input.end)>toMin(parsed.window.end))throw new HttpError(400,'结束时间不能晚于需求中的截止时间。');
    const pts = checkPoints(input.points ?? parsed.points ?? DEFAULT_POINTS);
    if (!pts.ok) throw new HttpError(400, `红线拦截：${pts.reason}`, { violations: [{ code: 'POINTS', label: pts.reason }] });
    const category = CATEGORY_IDS.includes(input.category) ? input.category : parsed.category || 'other';
    const building = getBuilding(input.building) ? input.building : parsed.building || 'CENTRE';
    let start = input.start && !Number.isNaN(toMin(input.start)) ? input.start : parsed.window.start;
    let end = input.end && !Number.isNaN(toMin(input.end)) ? input.end : parsed.window.end;
    if (toMin(end) <= toMin(start)) end = toHHMM(toMin(start) + 60);
    const requesterId = input.requesterId && requesters.some((s) => s.id === input.requesterId) ? input.requesterId : null;
    return {
      id,
      text,
      category,
      categoryName: categoryName(category),
      building,
      buildingName: getBuilding(building).name+(!input.building&&!parsed.building?"（默认集合点）":""),
      window: { start, end },
      windowSource: input.start ? '手动选择' : parsed.window.source,
      points: pts.points,
      requesterId,
      status: 'open',
      rounds: [],
      matched: null,
      seed: seed ?? `${id}|${text}`,
      createdAt: new Date().toISOString()
    };
  }

  createRequest(input = {}) {
    let rq;
    try {
      rq = this.buildRequest(input, { id: `R${String((this.state.reqSeq || 0) + 1).padStart(3, '0')}` });
    } catch (e) {
      if (e instanceof HttpError && e.extra?.violations) {
        this.state.stats.guardBlocks++;
        this.save();
      }
      throw e;
    }
    this.state.seq++;
    this.state.reqSeq = (this.state.reqSeq || 0) + 1;
    rq.seqNo = this.state.seq;
    if(input.pilot?.receipt&&typeof input.pilot.receipt==='string')rq.pilot=input.pilot;
    this.state.requests.unshift(rq);
    this.save();
    return rq;
  }

  getRequest(id) {
    const rq = this.state.requests.find((r) => r.id === id);
    if (!rq) throw new HttpError(404, '求助不存在');
    return rq;
  }

  // ---------- 分轮派单（核心，live 与压测沙箱共用） ----------
  // 同一求助已问过（含已拒/超时）的人
  static askedMap(rq) {
    const m = new Map();
    for (const r of rq.rounds) for (const c of r.candidates) m.set(c.studentId, { no: r.no, status: c.status });
    return m;
  }

  // 预演下一轮（不落盘）：供 AI 裁决与实验台使用
  static preview(ctx, rq, maxCandidates) {
    const last = rq.rounds[rq.rounds.length - 1];
    const view = ctx.students.map((s) => ctx.view(s, rq.seqNo));
    return planRound(view, rq, { maxCandidates, previousLevel: last ? last.level : 0, askedMap: Engine.askedMap(rq), busyMap: ctx.busy(rq), weights: ctx.weights() });
  }

  static dispatch(ctx, rq, maxCandidates, { expectRound } = {}) {
    if (rq.status === 'matched') throw new HttpError(409, '已有豚豚接单，无需再派');
    if (rq.status === 'exhausted') throw new HttpError(409, '全校可打扰的豚豚都已问过');
    if (rq.status === 'cancelled') throw new HttpError(409, '求助已撤回，不再打扰任何人');
    if (rq.rounds.length >= MAX_ROUNDS) throw new HttpError(409, `已达最大轮次 ${MAX_ROUNDS}`);
    // 并发防重：客户端声明「我要派第 N 轮」，若已被别的请求抢先派出则拒绝，避免双击/多端连派骚扰
    if (expectRound !== undefined && expectRound !== null && expectRound !== '' && Number(expectRound) !== rq.rounds.length + 1) {
      ctx.stats.concurrencyBlocks++;
      throw new HttpError(409, `并发冲突：第 ${Number(expectRound)} 轮已派出或已过期（当前已派 ${rq.rounds.length} 轮），本次不重复派单`, { currentRounds: rq.rounds.length });
    }
    const last = rq.rounds[rq.rounds.length - 1];
    if (last) for (const c of last.candidates) if (c.status === 'pending') c.status = 'timeout'; // 上一轮未回复视为超时
    const askedMap = Engine.askedMap(rq);
    const view = ctx.students.map((s) => ctx.view(s, rq.seqNo));
    const plan = planRound(view, rq, { maxCandidates, previousLevel: last ? last.level : 0, askedMap, busyMap: ctx.busy(rq), weights: ctx.weights() });
    // 纵深防御：无论规划层如何变化，落盘前再核一次硬约束
    if (plan.candidates.length > MAX_CANDIDATES_PER_ROUND) throw new HttpError(500, '违反每轮 ≤3 硬上限，已阻断');
    if (plan.candidates.some((c) => askedMap.has(c.studentId))) throw new HttpError(500, '违反不重复打扰约束，已阻断');
    if (plan.clamped) ctx.stats.clampBlocks++;
    const cnt = (code) => plan.skipStats[code] || 0;
    ctx.stats.quotaBlocks += cnt('quota');
    ctx.stats.cooldownBlocks += cnt('cooldown');
    ctx.stats.dndBlocks += cnt('dnd');
    ctx.stats.busyBlocks += cnt('busy');
    ctx.stats.repeatBlocks += cnt('asked') + cnt('declined');
    if (!plan.candidates.length) {
      rq.status = 'exhausted';
      throw new HttpError(409, '没有可派的豚豚了（都已询问/配额用尽/冷却中）', { plan });
    }
    const poolOthers = ctx.students.filter((s) => s.id !== rq.requesterId).length;
    const round = { no: rq.rounds.length + 1, ...plan, broadcastWould: poolOthers, at: new Date().toISOString() };
    rq.rounds.push(round);
    for (const c of round.candidates) {
      const st = ctx.students.find((s) => s.id === c.studentId);
      st.used++;
      st.askLog = [...(st.askLog || []), rq.seqNo];
    }
    return round;
  }

  static respond(ctx, rq, studentId, action) {
    if (!['accept', 'decline', 'timeout'].includes(action)) throw new HttpError(400, 'action 只能是 accept/decline/timeout');
    const round = rq.rounds[rq.rounds.length - 1];
    if (!round) throw new HttpError(409, '还没有派单');
    const c = round.candidates.find((x) => x.studentId === studentId);
    if (!c) throw new HttpError(404, '该豚豚不在当前轮候选中');
    if (rq.status === 'matched') throw new HttpError(409, '已成交');
    if (rq.status === 'cancelled') throw new HttpError(409, '求助已撤回');
    if (c.status !== 'pending') throw new HttpError(409, '该豚豚已回复');
    c.status = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'timeout';
    if (action === 'accept') {
      rq.status = 'matched';
      rq.matched = { studentId, name: c.name, round: round.no, score: c.score };
      for (const o of round.candidates) if (o.status === 'pending') o.status = 'released'; // 已有人接，其余不必再等
      const st = ctx.students.find((s) => s.id === studentId);
      // Matching does not release escrow or create points.
      if (st && !rq.pilot) st.points += rq.points;
    }
    return { round, candidate: c };
  }

  static simulate(ctx, rq) {
    const round = rq.rounds[rq.rounds.length - 1];
    if (!round) throw new HttpError(409, '还没有派单');
    const replies = [];
    // 按排名顺序回复，第一个接单者成交
    for (const c of round.candidates) {
      if (c.status !== 'pending' || rq.status === 'matched') continue;
      const r = simulateReply(rq.seed, c, round.no, rq.pFactor || 1);
      c.p = r.p;
      Engine.respond(ctx, rq, c.studentId, r.action);
      replies.push({ studentId: c.studentId, name: c.name, action: r.action, p: r.p });
    }
    return { round, replies, matched: rq.status === 'matched' };
  }

  static runToMatch(ctx, rq, maxCandidates) {
    while (rq.status === 'open' && rq.rounds.length < MAX_ROUNDS) {
      const last = rq.rounds[rq.rounds.length - 1];
      if (!last || !last.candidates.some((c) => c.status === 'pending')) {
        try {
          Engine.dispatch(ctx, rq, maxCandidates);
        } catch (e) {
          if (e instanceof HttpError && e.status === 409) break;
          throw e;
        }
      }
      Engine.simulate(ctx, rq);
    }
    if (rq.status === 'open' && rq.rounds.length >= MAX_ROUNDS) rq.status = 'exhausted';
    return rq;
  }

  // 其他进行中求助里「待回复」的豚豚：不同时打扰（并发派单也守住每人同一时刻只被问一件事）
  busyMap(rq, now = Date.now()) {
    const m = new Map();
    for (const r of this.state.requests) {
      if (r === rq || r.status !== 'open' || !r.rounds.length) continue;
      const last = r.rounds[r.rounds.length - 1];
      if (now - Date.parse(last.at) > PENDING_TTL_MS) continue;
      for (const c of last.candidates) if (c.status === 'pending') m.set(c.studentId, r.id);
    }
    return m;
  }

  rollover(){
    if(this.state.day===today())return;
    this.state.day=today();
    for(const s of this.state.students)s.used=0;
    this.save();
  }

  ctx() {
    this.rollover();
    return {
      students: this.state.students,
      stats: this.state.stats,
      view: (s, seq) => this.studentView(s, seq),
      busy: (rq) => this.busyMap(rq),
      weights: () => this.state.weights
    };
  }

  dispatchRound(requestId, maxCandidates, opts = {}) {
    const rq = this.getRequest(requestId);
    try {
      const round = Engine.dispatch(this.ctx(), rq, maxCandidates, opts);
      return { request: rq, round };
    } finally {
      this.save();
    }
  }

  respond(requestId, studentId, action) {
    const rq = this.getRequest(requestId);
    const sid = this.resolveStudentId(studentId) || studentId;
    const r = Engine.respond(this.ctx(), rq, sid, action);
    this.save();
    return { request: rq, ...r };
  }

  simulateRound(requestId) {
    const rq = this.getRequest(requestId);
    const r = Engine.simulate(this.ctx(), rq);
    this.save();
    return { request: rq, ...r };
  }

  autoMatch(requestId, maxCandidates) {
    const rq = this.getRequest(requestId);
    Engine.runToMatch(this.ctx(), rq, maxCandidates);
    this.save();
    return { request: rq };
  }

  // ---------- 10 条压测（沙箱：复制当前同学池，不污染现场数据） ----------
  stressTest(lines, { maxCandidates, busy = false, weights, label = '', persist = true } = {}) {
    const all = (Array.isArray(lines) && lines.length ? lines : DEMO_REQUESTS)
      .map((l) => (typeof l === 'string' ? { text: l } : l && typeof l === 'object' ? l : { text: String(l ?? '') }))
      .filter((l) => String(l.text || '').trim());
    const custom = Array.isArray(lines) && lines.length > 0;
    const W = weights ? normalizeWeights(weights, this.state.weights) : this.state.weights;
    const students = this.state.students.map((s) => ({ ...structuredClone(s), used: 0, points: 0, askLog: Array.from({ length: s.cooldown || 0 }, () => 0) }));
    const stats = freshStats();
    const ctx = { students, stats, view: (s, seq) => this.studentView(s, seq), busy: () => new Map(), weights: () => W };
    const results = [];
    all.slice(0, MAX_STRESS_LINES).forEach((item, i) => {
      let rq;
      try {
        rq = this.buildRequest(item, { id: `T${String(i + 1).padStart(2, '0')}`, seed: `stress|${i}|${item.text}`, requesters: students });
      } catch (e) {
        stats.guardBlocks++;
        results.push({ index: i + 1, text: '已拦截，原文不留存', blocked: true, error: '本条未派出', violations: (e.extra?.violations||[]).map(({code,label})=>({code,label:code==='POINTS'?'积分超出范围':label})) });
        return;
      }
      rq.seqNo = i + 1;
      if (busy) rq.pFactor = 0.7; // 高压模式：所有豚豚主人接单概率打七折
      Engine.runToMatch(ctx, rq, maxCandidates);
      const asked = rq.rounds.reduce((n, r) => n + r.candidates.length, 0);
      const broadcast = students.filter((s) => s.id !== rq.requesterId).length;
      const askedIds = rq.rounds.flatMap((r) => r.candidates.map((c) => c.studentId));
      results.push({
        index: i + 1,
        text: rq.text,
        category: rq.categoryName,
        building: rq.buildingName,
        window: `${rq.window.start}-${rq.window.end}`,
        points: rq.points,
        matched: rq.status === 'matched',
        round: rq.matched?.round ?? null,
        rounds: rq.rounds.length,
        helper: rq.matched?.name ?? null,
        asked,
        maxPerRound: Math.max(0, ...rq.rounds.map((r) => r.candidates.length)),
        roundSizes: rq.rounds.map((r) => r.candidates.length),
        noRepeat: new Set(askedIds).size === askedIds.length,
        protected: rq.rounds.reduce((n, r) => n + (r.protectedCount || 0), 0),
        saved: broadcast - asked,
        trace: rq.rounds.map((r) => ({ no: r.no, levelName: r.levelName, radius: r.radius, picks: r.candidates.map((c) => ({ name: c.name, score: c.score, status: c.status })) }))
      });
    });
    const valid = results.filter((r) => !r.blocked);
    const matched = valid.filter((r) => r.matched);
    // 未成交按「已用轮次+1」计入平均，避免美化
    const avgRounds = valid.length ? valid.reduce((s, r) => s + (r.matched ? r.round : r.rounds + 1), 0) / valid.length : 0;
    const within3 = valid.filter((r) => r.matched && r.round <= 3).length;
    const asked = valid.reduce((s, r) => s + r.asked, 0);
    const saved = valid.reduce((s, r) => s + r.saved, 0);
    const maxPerRound = Math.max(0, ...valid.map((r) => r.maxPerRound));
    const checks = {
      allRoundsLe3: valid.every((r) => r.roundSizes.every((n) => n <= MAX_CANDIDATES_PER_ROUND)),
      avgRoundsLe3: valid.length > 0 && avgRounds <= 3,
      noRepeatAsk: valid.every((r) => r.noRepeat),
      redlineBlocked: results.filter((r) => r.blocked).length
    };
    this.state.reportSeq = (this.state.reportSeq || 0) + 1;
    const report = {
      id: `SR${String(this.state.reportSeq).padStart(3, '0')}`,
      generatedAt: new Date().toISOString(),
      label: String((guardRequestText(label).ok ? label : '') || (custom ? '导师自定义求助' : '内置 10 条样例')).slice(0, 40),
      source: custom ? 'custom' : 'builtin',
      truncated: all.length > MAX_STRESS_LINES ? all.length - MAX_STRESS_LINES : 0,
      weights: W,
      mode: busy ? 'busy' : 'normal',
      total: results.length,
      valid: valid.length,
      blocked: results.length - valid.length,
      matched: matched.length,
      avgRounds: Math.round(avgRounds * 100) / 100,
      hitRate: valid.length ? Math.round((within3 / valid.length) * 1000) / 10 : 0,
      within3,
      maxPerRound,
      asked,
      broadcastWould: asked + saved,
      saved,
      antiSpamPct: asked + saved ? Math.round((saved / (asked + saved)) * 1000) / 10 : 0,
      protected: valid.reduce((s, r) => s + r.protected, 0),
      checks,
      pass: valid.length===results.length && valid.length>0 && matched.length===valid.length && avgRounds<=3 && checks.allRoundsLe3 && checks.noRepeatAsk,
      stats,
      results
    };
    if (persist) {
      this.state.stressReports.unshift(report);
      this.state.stressReports.length = Math.min(this.state.stressReports.length, MAX_REPORTS);
      this.save();
    }
    return report;
  }

  listReports() {
    return this.state.stressReports.map(({ id, generatedAt, label, source, valid, blocked, avgRounds, hitRate, maxPerRound, antiSpamPct, pass, mode }) => ({ id, generatedAt, label, source, valid, blocked, avgRounds, hitRate, maxPerRound, antiSpamPct, pass, mode }));
  }

  getReport(id) {
    const r = this.state.stressReports.find((x) => x.id === id);
    if (!r) throw new HttpError(404, '压测报告不存在');
    return r;
  }

  // ---------- 权重 ----------
  getWeights() {
    return { weights: this.state.weights, defaults: { ...WEIGHTS }, isDefault: sameWeights(this.state.weights, WEIGHTS) };
  }

  setWeights(input = {}) {
    this.state.weights = input.reset ? { ...WEIGHTS } : normalizeWeights(input.weights ?? input, WEIGHTS);
    this.save();
    return this.getWeights();
  }

  // 实时重排实验台：对现场求助或一句临时求助，比较默认 vs 自定义权重的 Top-3（不落盘）
  weightLab({ requestId, text, weights } = {}) {
    let rq;
    if (requestId) rq = this.getRequest(String(requestId));
    else {
      try {
        rq = this.buildRequest({ text: text || DEMO_REQUESTS[0] }, { id: 'LAB' });
      } catch (e) {
        if (e instanceof HttpError && e.extra?.violations) {
          this.state.stats.guardBlocks++;
          this.save();
        }
        throw e;
      }
      rq.seqNo = this.state.seq + 1;
    }
    const view = this.state.students.map((s) => this.studentView(s, rq.seqNo));
    const lab = rankingLab(view, rq, { weights: weights ?? this.state.weights, baseline: WEIGHTS, askedMap: Engine.askedMap(rq), busyMap: this.busyMap(rq) });
    return { request: { id: rq.id, text: rq.text, categoryName: rq.categoryName, buildingName: rq.buildingName, window: rq.window }, ...lab };
  }

  // ---------- 免打扰 / 撤回 / 历史 ----------
  setDnd(studentId, on) {
    const sid = this.resolveStudentId(studentId) || studentId;
    const st = this.state.students.find((s) => s.id === sid);
    if (!st) throw new HttpError(404, '同学不存在');
    st.dnd = !!on;
    this.save();
    const v = this.studentView(st);
    delete v.askLog;
    return v;
  }

  cancelRequest(requestId) {
    const rq = this.getRequest(requestId);
    if (rq.status !== 'open') throw new HttpError(409, `当前状态 ${rq.status}，无法撤回`);
    rq.status = 'cancelled';
    rq.cancelledAt = new Date().toISOString();
    for (const r of rq.rounds) for (const c of r.candidates) if (c.status === 'pending') c.status = 'released';
    this.save();
    return rq;
  }

  listRequests({ status, q, limit } = {}) {
    let list = this.state.requests;
    if (status && status !== 'all') list = list.filter((r) => r.status === status);
    if (q) {
      const kw = String(q).trim().slice(0, 40);
      list = list.filter((r) => r.text.includes(kw) || r.id === kw || r.categoryName === kw || r.buildingName.includes(kw));
    }
    const n = Math.max(1, Math.min(500, Number(limit) || 500));
    return list.slice(0, n);
  }

  // ---------- AI 派单裁决（线上 deepseek-flash，离线本地多因子引擎） ----------
  async judge(requestId, { execute = true, maxCandidates } = {}) {
    const rq = this.getRequest(requestId);
    const ctx = this.ctx();
    const plan = rq.status === 'open' ? Engine.preview(ctx, rq, maxCandidates) : null;
    const local = localDispatchJudge({ rq, plan });
    const v = await judgeWithAI({
      orderId: '15',
      scenario: '校园互助派单：判断是否派出本轮 Top-3 / 扩圈 / 人工复核',
      input: {
        request: { text: rq.text, category: rq.categoryName, building: rq.buildingName, window: rq.window, points: rq.points, roundsSoFar: rq.rounds.length, status: rq.status },
        candidates: (plan?.candidates || []).map((c) => ({ id: c.studentId, score: c.score, breakdown: c.breakdown, reasons: c.reasons })),
        nextExcluded: (plan?.excluded || []).slice(0, 5).map((e) => ({ id: e.studentId, code: e.code, score: e.score }))
      },
      context: { hardCapPerRound: MAX_CANDIDATES_PER_ROUND, weights: this.state.weights, rule: '每轮≤3人，已问/已拒/免打扰/冷却/配额满者不得再打扰；只用虚拟积分' },
      fallbackJudge: () => local
    });
    const verdict = sanitizeVerdict(v, local);
    // 当前轮仍有人待回复时，不抢跑下一轮（避免把还在考虑的同学判超时）
    const last = rq.rounds[rq.rounds.length - 1];
    const waiting = last?.candidates.some((c) => c.status === 'pending');
    let executed = null;
    if (execute && !waiting && !verdict.needs_human_review && ['AUTO_DISPATCH', 'AUTO_EXPAND'].includes(verdict.decision)) {
      try {
        executed = Engine.dispatch(ctx, rq, maxCandidates, { expectRound: rq.rounds.length + 1 });
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        verdict.execute_error = e.message;
      }
    }
    const record = {
      id: `J${String(this.state.judgeLog.length + 1).padStart(4, '0')}`,
      at: new Date().toISOString(),
      requestId: rq.id,
      ...verdict,
      auto_executed: !!executed,
      executedRound: executed ? executed.no : null,
      waiting_replies: !!waiting,
      override: null
    };
    delete record.hard_override;
    delete record.extra;
    rq.aiJudge = record;
    this.state.judgeLog.unshift(record);
    this.state.judgeLog.length = Math.min(this.state.judgeLog.length, MAX_JUDGE_LOG);
    this.save();
    return { ok: true, ...record, request: rq };
  }

  // 人工一键覆写：只留痕，不绕过硬约束
  overrideJudge(requestId, { decision, note = '', by = '导师' } = {}) {
    const rq = this.getRequest(requestId);
    if (!rq.aiJudge) throw new HttpError(409, '该求助尚无 AI 裁决');
    const allowed = ['ACCEPT', 'REJECT', 'AUTO_DISPATCH', 'AUTO_EXPAND', 'HOLD_REVIEW'];
    if (!allowed.includes(decision)) throw new HttpError(400, `decision 只能是 ${allowed.join('/')}`);
    const n = String(note).slice(0, 120);
    const g = guardRequestText(n);
    if (!g.ok) throw new HttpError(400, '红线拦截：覆写备注含真实个人信息', { violations: g.violations });
    rq.aiJudge.override = { decision, note: n, by: String(by).slice(0, 12), at: new Date().toISOString() };
    const log = this.state.judgeLog.find((j) => j.id === rq.aiJudge.id);
    if (log) log.override = rq.aiJudge.override;
    this.save();
    return { ok: true, judge: rq.aiJudge };
  }

  // ---------- 统计 ----------
  stats() {
    const reqs = this.state.requests;
    const dispatched = reqs.filter((r) => r.rounds.length);
    const asked = dispatched.reduce((s, r) => s + r.rounds.reduce((n, x) => n + x.candidates.length, 0), 0);
    const broadcast = dispatched.reduce((s, r) => s + (r.rounds[0]?.broadcastWould || 0), 0);
    const matched = reqs.filter((r) => r.status === 'matched');
    const avg = matched.length ? matched.reduce((s, r) => s + r.matched.round, 0) / matched.length : 0;
    const maxPerRound = Math.max(0, ...dispatched.flatMap((r) => r.rounds.map((x) => x.candidates.length)));
    const protectedSkips = dispatched.reduce((s, r) => s + r.rounds.reduce((n, x) => n + (x.protectedCount || 0), 0), 0);
    return {
      requests: reqs.length,
      dispatched: dispatched.length,
      rounds: dispatched.reduce((s, r) => s + r.rounds.length, 0),
      matched: matched.length,
      avgMatchedRound: Math.round(avg * 100) / 100,
      within3: matched.filter((r) => r.matched.round <= 3).length,
      asked,
      broadcastWould: broadcast,
      saved: Math.max(0, broadcast - asked),
      savedPct: broadcast ? Math.round(((broadcast - asked) / broadcast) * 1000) / 10 : 0,
      maxPerRound,
      protectedSkips,
      cancelled: reqs.filter((r) => r.status === 'cancelled').length,
      open: reqs.filter((r) => r.status === 'open').length,
      dndStudents: this.state.students.filter((s) => s.dnd).length,
      coolingStudents: this.state.students.filter((s) => this.studentView(s).cooling).length,
      weights: this.state.weights,
      weightsDefault: sameWeights(this.state.weights, WEIGHTS),
      ...this.state.stats,
      students: this.state.students.length,
      buildings: BUILDINGS.length
    };
  }

  audit() {
    return auditState(this.state);
  }
}
