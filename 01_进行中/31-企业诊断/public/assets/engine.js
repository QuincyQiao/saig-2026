/* 企业 AI 转型快速诊断 · 本地规则引擎（纯函数，浏览器与 Node 共用，不联网、不调用模型） */
(function (root) {
  'use strict';
  var D = (typeof module === 'object' && module.exports && typeof require === 'function') ? require('./data.js') : root.DiagData;

  var VERSION = '1.0.0';
  var BIZ_SYSTEMS = ['erp', 'pos', 'crm', 'oa', 'mes', 'ticket', 'finance'];

  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r05(x) { return Math.round(x * 2) / 2; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function uniq(arr) { var o = []; arr.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  function num(x) { var n = Number(x); return isFinite(n) ? n : NaN; }

  /* ---------- 格式化 ---------- */
  function money(n) { return '¥' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function wan(n) { var v = n / 10000; return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toString(); }
  function wanRange(lo, hi) { return '¥' + wan(lo) + '–' + wan(hi) + ' 万'; }
  function moneyRange(lo, hi) { return money(lo) + '–' + money(hi).slice(1); }
  function dayStr(x) { return (Math.round(x * 10) / 10).toString(); }
  function rangeStr(lo, hi) { return lo === hi ? dayStr(lo) : dayStr(lo) + '–' + dayStr(hi); }

  /* ---------- 识别 ---------- */
  function detectIndustry(text) {
    text = String(text || '');
    if (!text) return 'other';
    var best = 'other', bestN = 0;
    D.INDUSTRIES.forEach(function (ind) {
      var n = 0;
      ind.kw.forEach(function (k) { if (text.indexOf(k) >= 0) n++; });
      if (n > bestN) { best = ind.id; bestN = n; }
    });
    return best;
  }

  function detectPains(text) {
    text = String(text || '');
    var out = [];
    if (!text) return out;
    D.PAINS.forEach(function (p) {
      for (var i = 0; i < p.kw.length; i++) {
        if (text.indexOf(p.kw[i]) >= 0) { out.push({ id: p.id, kw: p.kw[i] }); break; }
      }
    });
    return out;
  }

  /* ---------- 答案规范化与校验 ---------- */
  var DEFAULTS = { size: 's', systems: ['excel'], data: 'excel', team: 'part', aiUse: 'personal', budget: { tier: 'b2', custom: null }, timeline: 't3', compliance: 'cloud' };

  function budgetValid(b) {
    if (!b) return false;
    var c = num(b.custom);
    if (b.custom !== null && b.custom !== undefined && b.custom !== '' && c > 0) return true;
    return !!byId(D.BUDGETS, b.tier);
  }

  function isAnswered(qid, a) {
    a = a || {};
    switch (qid) {
      case 'company': return !!(a.company && String(a.company.name || '').trim() && byId(D.INDUSTRIES, a.company.industry));
      case 'size': return !!byId(D.SIZES, a.size);
      case 'pains':
        return !!((Array.isArray(a.pains) && a.pains.filter(function (p) { return byId(D.PAINS, p); }).length > 0) || detectPains(a.painNote).length > 0);
      case 'systems': return Array.isArray(a.systems) && a.systems.filter(function (s) { return byId(D.SYSTEMS, s); }).length > 0;
      case 'data': return !!byId(D.DATA_LEVELS, a.data);
      case 'team': return !!byId(D.TEAMS, a.team);
      case 'aiUse': return !!byId(D.AI_USE, a.aiUse);
      case 'budget': return budgetValid(a.budget);
      case 'timeline': return !!byId(D.TIMELINES, a.timeline);
      case 'compliance': return !!byId(D.COMPLIANCE, a.compliance);
    }
    return false;
  }

  function firstUnanswered(a) {
    for (var i = 0; i < D.QUESTIONS.length; i++) if (!isAnswered(D.QUESTIONS[i].id, a)) return i;
    return -1;
  }

  function answeredCount(a) {
    var n = 0;
    D.QUESTIONS.forEach(function (q) { if (isAnswered(q.id, a)) n++; });
    return n;
  }

  function normalize(raw) {
    raw = raw || {};
    var a = {};
    var c = raw.company || {};
    a.company = {
      name: String(c.name || '').trim().slice(0, 40) || '未命名企业',
      industry: byId(D.INDUSTRIES, c.industry) ? c.industry : 'other',
      industryText: String(c.industryText || '').trim().slice(0, 30)
    };
    a.size = byId(D.SIZES, raw.size) ? raw.size : DEFAULTS.size;
    a.pains = uniq((Array.isArray(raw.pains) ? raw.pains : []).filter(function (p) { return byId(D.PAINS, p); })).slice(0, 3);
    a.painNote = String(raw.painNote || '').trim().slice(0, 200);
    var sys = uniq((Array.isArray(raw.systems) ? raw.systems : []).filter(function (s) { return byId(D.SYSTEMS, s); }));
    if (sys.indexOf('none') >= 0 && sys.length > 1) sys = sys.filter(function (s) { return s !== 'none'; });
    a.systems = sys.length ? sys : DEFAULTS.systems.slice();
    a.data = byId(D.DATA_LEVELS, raw.data) ? raw.data : DEFAULTS.data;
    a.team = byId(D.TEAMS, raw.team) ? raw.team : DEFAULTS.team;
    a.aiUse = byId(D.AI_USE, raw.aiUse) ? raw.aiUse : DEFAULTS.aiUse;
    var b = raw.budget || {};
    var custom = num(b.custom);
    a.budget = { tier: byId(D.BUDGETS, b.tier) ? b.tier : (custom > 0 ? null : DEFAULTS.budget.tier), custom: custom > 0 ? Math.round(custom * 10000) / 10000 : null };
    a.timeline = byId(D.TIMELINES, raw.timeline) ? raw.timeline : DEFAULTS.timeline;
    a.compliance = byId(D.COMPLIANCE, raw.compliance) ? raw.compliance : DEFAULTS.compliance;
    return a;
  }

  function effIndustry(a) {
    if (a.company.industry !== 'other') return a.company.industry;
    return detectIndustry(a.company.industryText + ' ' + a.company.name);
  }

  function budgetMax(a) {
    if (a.budget.custom) return Math.round(a.budget.custom * 10000);
    return byId(D.BUDGETS, a.budget.tier).max;
  }
  function budgetLabel(a) {
    if (a.budget.custom) return a.budget.custom + ' 万元（自填）';
    return byId(D.BUDGETS, a.budget.tier).label;
  }

  /* 痛点：已选（按点选顺序）+ 描述识别 */
  function painList(a) {
    var out = a.pains.map(function (id, i) { return { id: id, rank: i, source: 'selected', label: byId(D.PAINS, id).label }; });
    detectPains(a.painNote).forEach(function (d) {
      if (a.pains.indexOf(d.id) < 0) out.push({ id: d.id, rank: out.length, source: 'note', kw: d.kw, label: byId(D.PAINS, d.id).label });
    });
    return out;
  }

  /* 痛点选项按行业排序 */
  function painOptions(industry) {
    var rel = [], rest = [];
    D.PAINS.forEach(function (p) {
      var i = p.ind.indexOf(industry);
      if (i >= 0 && i < 4) rel.push({ p: p, i: i }); else rest.push(p);
    });
    rel.sort(function (x, y) { return x.i - y.i; });
    return { relevant: rel.map(function (x) { return x.p; }), others: rest };
  }

  /* ---------- 上下文 ---------- */
  function makeCtx(a) {
    var ind = byId(D.INDUSTRIES, effIndustry(a));
    var sys = a.systems.filter(function (s) { return s !== 'none'; });
    return {
      ind: ind.id, indLabel: ind.label, unit: ind.unit, cust: ind.cust,
      sys: sys,
      hasBiz: sys.some(function (s) { return BIZ_SYSTEMS.indexOf(s) >= 0; }),
      channel: sys.indexOf('wechat') >= 0 ? '企业微信' : '网页或小程序入口',
      level: byId(D.DATA_LEVELS, a.data).level,
      team: a.team, compliance: a.compliance, aiUse: a.aiUse,
      size: byId(D.SIZES, a.size)
    };
  }

  function srcText(kind, ctx) {
    var s = D.SOURCES[kind];
    if (!s) return kind;
    for (var i = 0; i < s.sys.length; i++) if (ctx.sys.indexOf(s.sys[i][0]) >= 0) return s.sys[i][1] + '中的' + s.noun;
    if (ctx.level >= 1) return '表格与文档中的' + s.noun;
    return '纸质或口头留存的' + s.noun + '（需先拍照录入整理）';
  }

  function fill(str, ctx) {
    return String(str)
      .replace(/\{src:(\w+)\}/g, function (_, k) { return srcText(k, ctx); })
      .replace(/\{unit\}/g, ctx.unit)
      .replace(/\{cust\}/g, ctx.cust)
      .replace(/\{channel\}/g, ctx.channel);
  }

  /* ---------- 推荐打分 ---------- */
  var MVP_FACTOR = { data: 0.5, dev: 0.5, qa: 0.6, ops: 0.6, consult: 0.7 };
  var RANK_PTS = [50, 36, 24];
  var SEC_PTS = 10;

  function scoreTemplates(a) {
    var ctx = makeCtx(a);
    var pains = painList(a);
    return D.TEMPLATES.map(function (t, order) {
      var score = 0, reasons = [];
      pains.forEach(function (p) {
        if (p.source === 'selected') {
          if (t.pains.indexOf(p.id) >= 0) { score += RANK_PTS[p.rank]; reasons.push({ rule: 'R01', text: '对应第 ' + (p.rank + 1) + ' 位痛点「' + p.label + '」', pts: RANK_PTS[p.rank] }); }
          else if (t.sec.indexOf(p.id) >= 0) { score += SEC_PTS; reasons.push({ rule: 'R01', text: '兼顾痛点「' + p.label + '」', pts: SEC_PTS }); }
        } else if (t.pains.indexOf(p.id) >= 0) {
          score += 12; reasons.push({ rule: 'R02', text: '描述中提到“' + p.kw + '”', pts: 12 });
        }
      });
      var fit = t.fit[ctx.ind] || 0;
      if (fit) { score += fit * 6; reasons.push({ rule: 'R03', text: ctx.indLabel + '适配度 ' + fit + '/3', pts: fit * 6 }); }
      var gap = t.minData - ctx.level;
      if (gap > 0) { score -= gap * 10; reasons.push({ rule: 'R04', text: '数据基础低于要求 ' + gap + ' 级', pts: -gap * 10 }); }
      return { tpl: t, order: order, score: score, reasons: reasons };
    });
  }

  function pickThree(a) {
    var scored = scoreTemplates(a);
    var picked = [], covered = [], cats = [];
    for (var k = 0; k < 3; k++) {
      var best = null;
      scored.forEach(function (s) {
        if (picked.indexOf(s) >= 0) return;
        var adj = s.score, pen = [];
        if (s.tpl.pains.some(function (p) { return covered.indexOf(p) >= 0; })) { adj -= 25; pen.push({ rule: 'R05', text: '痛点已被前序建议覆盖', pts: -25 }); }
        if (cats.indexOf(s.tpl.cat) >= 0) { adj -= 8; pen.push({ rule: 'R05', text: '与前序建议同属' + D.CATS[s.tpl.cat], pts: -8 }); }
        if (!best || adj > best.adj || (adj === best.adj && s.order < best.s.order)) best = { s: s, adj: adj, pen: pen };
      });
      best.s.adj = best.adj;
      best.s.penalties = best.pen;
      picked.push(best.s);
      covered = covered.concat(best.s.tpl.pains);
      cats.push(best.s.tpl.cat);
    }
    return picked;
  }

  /* ---------- 方案定制 ---------- */
  function buildAgent(pick, a, ctx, idx) {
    var t = pick.tpl;
    var tasks = t.work.map(function (w) {
      return { name: fill(w[0], ctx), role: w[1], lo: w[2][0], hi: w[2][1], integ: !!w[3], rule: '' };
    });
    var workflow = t.workflow.map(function (w) { return { actor: w[0], text: fill(w[1], ctx) }; });
    var review = t.review.map(function (x) { return fill(x, ctx); });
    var notes = [];
    var applied = [];

    // R09 / R08 系统对接
    tasks.forEach(function (tk) {
      if (!tk.integ) return;
      if (!ctx.hasBiz) {
        tk.name = '轻量入口搭建（' + (ctx.sys.indexOf('wechat') >= 0 ? '企业微信应用 + 在线表格' : '在线表单 + 共享表格') + '）';
        tk.lo = 1; tk.hi = 2; tk.rule = 'R09';
        applied.push('R09');
      } else if (ctx.level >= 3) {
        tk.lo = r05(tk.lo * 0.7); tk.hi = r05(tk.hi * 0.7); tk.rule = 'R08'; tk.name += '（接口直连）';
        applied.push('R08');
      }
    });
    // 数据基础
    if (ctx.level === 0) {
      tasks.splice(1, 0, { name: '纸质资料拍照 / 扫描结构化录入', role: 'data', lo: 2, hi: 5, rule: 'R06' });
      workflow.unshift({ actor: '人工', text: '每日把相关纸质记录拍照上传，OCR 转为结构化表格，专人抽查' });
      applied.push('R06');
    } else if (ctx.level === 1) {
      tasks.splice(1, 0, { name: '表格清洗与字段统一', role: 'data', lo: 2, hi: 3, rule: 'R07' });
      applied.push('R07');
    }
    var gap = t.minData - ctx.level;
    if (gap > 0) {
      tasks.splice(1, 0, { name: '建立最小电子台账与数据口径', role: 'data', lo: 2 * gap, hi: 3 * gap, rule: 'R04' });
      notes.push('当前数据基础低于该智能体的建议门槛，前 2–4 周先补齐电子台账，再启用自动建议。');
      applied.push('R04');
    }
    // 人员
    if (ctx.team === 'none') {
      tasks.forEach(function (tk) { if (/培训|带教/.test(tk.name) && !tk.rule) { tk.lo += 1; tk.hi += 1; tk.rule = 'R10'; } });
      tasks.push({ name: '首 3 个月运维托管（知识更新、问题排查）', role: 'ops', lo: 2, hi: 4, rule: 'R10' });
      review.push('指定一名业务主管为负责人，每周抽检 20 条 AI 输出并在群内反馈，由托管方修正');
      applied.push('R10');
    } else if (ctx.team === 'part') {
      tasks.push({ name: '兼职管理员带教（知识与规则维护）', role: 'consult', lo: 1, hi: 1, rule: 'R11' });
      review.push('兼职管理员每周抽检 20 条 AI 输出，问题记入优化清单');
      applied.push('R11');
    } else {
      tasks.forEach(function (tk) { if (tk.role === 'dev') { tk.lo = r05(tk.lo * 0.85); tk.hi = r05(tk.hi * 0.85); tk.rule = tk.rule || 'R12'; } });
      review.push('甲方数字化团队每周抽检 20 条 AI 输出，并负责知识与规则的日常更新');
      applied.push('R12');
    }
    // 合规
    if (ctx.compliance === 'mask') {
      tasks.push({ name: '脱敏规则配置与抽检', role: 'dev', lo: 1, hi: 2, rule: 'R13' });
      workflow.splice(1, 0, { actor: '系统', text: '发送模型前自动脱敏：姓名、手机号、门牌号、金额替换为占位符' });
      applied.push('R13');
    } else if (ctx.compliance === 'private') {
      tasks.push({ name: '本地 AI 服务部署适配', role: 'ops', lo: 1, hi: 2, rule: 'R14' });
      notes.push('模型运行在公司内网服务器，业务数据不出公司。');
      applied.push('R14');
    }
    // 规模
    if (ctx.size.id === 'l') {
      tasks.forEach(function (tk) { if ((tk.role === 'data' || tk.role === 'qa') && !tk.bumped) { tk.lo += 1; tk.hi += 1; tk.bumped = true; } });
      applied.push('R16');
    }
    tasks.forEach(function (tk) { delete tk.bumped; });

    var name = fill(t.name, ctx);
    return {
      idx: idx,
      tplId: t.id,
      name: name,
      cat: t.cat,
      catLabel: D.CATS[t.cat],
      oneLine: fill(t.oneLine, ctx),
      score: pick.score,
      adj: pick.adj,
      reasons: pick.reasons.concat(pick.penalties || []),
      inputs: t.inputs.map(function (x) { return fill(x, ctx); }),
      outputs: t.outputs.map(function (x) { return fill(x, ctx); }),
      workflow: workflow,
      review: review,
      acceptance: t.acceptance.map(function (x) { return fill(x, ctx); }),
      metrics: t.metrics.map(function (x) { return fill(x, ctx); }),
      risks: t.risks.map(function (x) { return fill(x, ctx); }),
      notes: notes,
      baseTasks: tasks,
      usageBase: { calls: t.usage.calls, tokens: t.usage.tokens, factor: ctx.size.factor },
      applied: uniq(applied)
    };
  }

  /* ---------- 价格 ---------- */
  function mergeRates(r) {
    var base = clone(D.DEFAULT_RATES);
    if (!r) return base;
    Object.keys(base.roles).forEach(function (k) {
      if (r.roles && r.roles[k]) {
        var lo = num(r.roles[k].lo), hi = num(r.roles[k].hi);
        if (lo >= 0) base.roles[k].lo = lo;
        if (hi >= 0) base.roles[k].hi = hi;
        if (base.roles[k].hi < base.roles[k].lo) base.roles[k].hi = base.roles[k].lo;
      }
    });
    ['tokenPrice', 'platform', 'server'].forEach(function (k) {
      if (r[k]) {
        var lo = num(r[k].lo), hi = num(r[k].hi);
        if (lo >= 0) base[k].lo = lo;
        if (hi >= 0) base[k].hi = hi;
        if (base[k].hi < base[k].lo) base[k].hi = base[k].lo;
      }
    });
    ['contingency', 'pmRatio'].forEach(function (k) {
      if (r[k] && num(r[k].value) >= 0) base[k].value = clamp(num(r[k].value), 0, 50);
    });
    return base;
  }

  function costTasks(tasks, rates) {
    var lines = tasks.map(function (tk) {
      var rr = rates.roles[tk.role];
      return {
        name: tk.name, role: tk.role, roleLabel: rr.label, lo: tk.lo, hi: tk.hi, rule: tk.rule || '', integ: !!tk.integ, edited: !!tk.edited,
        rateLo: rr.lo, rateHi: rr.hi, costLo: tk.lo * rr.lo, costHi: tk.hi * rr.hi
      };
    });
    var dLo = 0, dHi = 0;
    lines.forEach(function (l) { dLo += l.lo; dHi += l.hi; });
    return { lines: lines, daysLo: dLo, daysHi: dHi };
  }

  function sumCost(lines) {
    var s = { lo: 0, hi: 0, dLo: 0, dHi: 0 };
    lines.forEach(function (l) { s.lo += l.costLo; s.hi += l.costHi; s.dLo += l.lo; s.dHi += l.hi; });
    return s;
  }

  function pmLine(daysLo, daysHi, rates) {
    var p = rates.pmRatio.value / 100;
    var lo = r05(daysLo * p), hi = r05(daysHi * p);
    var rr = rates.roles.consult;
    return { name: '项目管理（按建设人天 ' + rates.pmRatio.value + '%）', role: 'consult', roleLabel: rr.label, lo: lo, hi: hi, rule: 'R17', pm: true, rateLo: rr.lo, rateHi: rr.hi, costLo: lo * rr.lo, costHi: hi * rr.hi };
  }

  function weeksOf(dLo, dHi) {
    var lo = Math.max(2, Math.ceil(dLo / 8));
    var hi = Math.max(lo + 1, Math.ceil(dHi / 6));
    return { lo: lo, hi: hi, pilot: 2 };
  }

  function costAgent(ag, rates, ov, ctx) {
    ov = ov || {};
    var tov = (ov.tasks && ov.tasks[ag.tplId]) || {};
    var tasks = ag.baseTasks.map(function (tk, i) {
      var t = clone(tk);
      var o = tov[i];
      if (o) {
        var lo = num(o[0]), hi = num(o[1]);
        if (lo >= 0) t.lo = r05(lo);
        if (hi >= 0) t.hi = r05(hi);
        if (t.hi < t.lo) t.hi = t.lo;
        if (t.lo !== tk.lo || t.hi !== tk.hi) t.edited = true;
      }
      return t;
    });
    var ct = costTasks(tasks, rates);
    var pm = pmLine(ct.daysLo, ct.daysHi, rates);
    var lines = ct.lines.concat([pm]);
    var s = sumCost(lines);

    var callsOv = ov.calls && num(ov.calls[ag.tplId]);
    var calls = callsOv >= 0 ? Math.round(callsOv) : Math.round(ag.usageBase.calls * ag.usageBase.factor);
    var mtok = calls * ag.usageBase.tokens / 1e6;
    var privateMode = ctx.compliance === 'private';
    var opsLines = [];
    if (!privateMode) {
      opsLines.push({ name: '智能体平台托管', formula: '1 个 × ' + money(rates.platform.lo) + '–' + money(rates.platform.hi).slice(1) + ' / 月', lo: rates.platform.lo, hi: rates.platform.hi });
      opsLines.push({ name: '云端 AI 服务调用', formula: calls.toLocaleString('en-US') + ' 次 × ' + ag.usageBase.tokens.toLocaleString('en-US') + ' tokens ≈ ' + (Math.round(mtok * 100) / 100) + ' 百万 tokens × ' + money(rates.tokenPrice.lo) + '–' + money(rates.tokenPrice.hi).slice(1), lo: mtok * rates.tokenPrice.lo, hi: mtok * rates.tokenPrice.hi });
    } else {
      opsLines.push({ name: '本地推理（计入共通服务器月租）', formula: calls.toLocaleString('en-US') + ' 次 / 月，由本地服务器承载', lo: 0, hi: 0 });
    }
    var mLo = 0, mHi = 0;
    opsLines.forEach(function (l) { mLo += l.lo; mHi += l.hi; });

    // MVP：去掉系统对接（轻量入口保留），只覆盖试点范围
    var mvpTasks = tasks.filter(function (t) { return !t.integ || t.rule === 'R09'; }).map(function (t) {
      var x = clone(t);
      var f = x.rule === 'R09' ? 1 : MVP_FACTOR[x.role];
      x.lo = Math.max(0.5, r05(x.lo * f)); x.hi = Math.max(x.lo, r05(x.hi * f));
      return x;
    });
    var mct = costTasks(mvpTasks, rates);
    var mpm = pmLine(mct.daysLo, mct.daysHi, rates);
    var ms = sumCost(mct.lines.concat([mpm]));

    return {
      lines: lines,
      daysLo: s.dLo, daysHi: s.dHi,
      buildLo: s.lo, buildHi: s.hi,
      usage: { calls: calls, tokens: ag.usageBase.tokens, factor: ag.usageBase.factor, base: ag.usageBase.calls, mtok: mtok, edited: callsOv >= 0 },
      opsLines: opsLines,
      monthLo: mLo, monthHi: mHi,
      yearLo: mLo * 12, yearHi: mHi * 12,
      weeks: weeksOf(s.dLo, s.dHi),
      mvp: { buildLo: ms.lo, buildHi: ms.hi, daysLo: ms.dLo, daysHi: ms.dHi, weeks: weeksOf(ms.dLo, ms.dHi) }
    };
  }

  /* ---------- 准备度 ---------- */
  function weightedScore(scores, weights) {
    var keys = Object.keys(scores);
    var total = keys.reduce(function (sum, key) { return sum + weights[key]; }, 0);
    var points = keys.reduce(function (sum, key) { return sum + scores[key] * weights[key]; }, 0);
    return Math.round(points / total * 100) / 100;
  }

  function readiness(a, ctx, weights) {
    var lvl = ctx.level;
    var dataScore = [20, 45, 70, 90][lvl];
    var biz = ctx.sys.filter(function (s) { return BIZ_SYSTEMS.indexOf(s) >= 0; }).length;
    var light = ctx.sys.length - biz;
    var sysScore = clamp(15 + biz * 20 + light * 8, 10, 90);
    var teamScore = { none: 25, part: 55, team: 80 }[a.team] + { never: -5, personal: 0, pilot: 10 }[a.aiUse];
    var bmax = budgetMax(a);
    var budScore = bmax <= 50000 ? 30 : bmax <= 150000 ? 55 : bmax <= 400000 ? 75 : 90;
    var compScore = { cloud: 85, mask: 70, private: 45 }[a.compliance];
    var sysNames = ctx.sys.map(function (s) { return byId(D.SYSTEMS, s).label; });
    var dims = [
      { key: 'data', label: '数据基础', score: dataScore, finding: [
        '相关数据以纸质和口头为主，需先做拍照录入与台账化，智能体才有“原料”。',
        '数据散在表格和聊天记录里，字段不统一，前期需安排清洗与模板统一。',
        '数据主要在业务系统中且可导出，可直接作为智能体的知识与计算依据。',
        '系统具备接口或数据仓库，可实时取数，对接成本较低。'][lvl] },
      { key: 'sys', label: '系统基础', score: sysScore, finding: ctx.hasBiz ? '已有 ' + sysNames.join('、') + '，智能体可嵌入现有流程，避免另起炉灶。' : (sysNames.length ? '目前主要依靠 ' + sysNames.join('、') + '，缺少业务系统，入口建议放在员工已熟悉的工具里。' : '基本没有系统，入口建议采用在线表单与共享表格。') },
      { key: 'team', label: '人员与 AI 认知', score: clamp(teamScore, 5, 95), finding: byId(D.TEAMS, a.team).label + '；AI 使用情况为“' + byId(D.AI_USE, a.aiUse).label + '”。' + (a.team === 'none' ? '建议采用托管方式，并指定一名业务主管作为负责人。' : a.team === 'part' ? '兼职同事可在带教后负责知识与规则维护。' : '可采用共建方式，甲方团队承担数据准备与日常运维。') },
      { key: 'budget', label: '预算空间', score: budScore, finding: '预算为' + budgetLabel(a) + '，报告按 ' + wanRange(0, bmax).replace('¥0–', '¥') + ' 上限测算，超出部分自动分期。' },
      { key: 'comp', label: '合规可行性', score: compScore, finding: { cloud: '可使用国内合规云端 AI 服务，启动最快，按量付费。', mask: '可使用云端 AI 服务，但须在发送前脱敏客户信息，每项增加脱敏配置。', private: '数据不能出公司，需本地部署推理环境，前期投入更高、可选模型能力受限。' }[a.compliance] }
    ];
    var avg = weights
      ? weightedScore(Object.fromEntries(dims.map(function (d) { return [d.key, d.score]; })), weights)
      : Math.round(dims.reduce(function (s, d) { return s + d.score; }, 0) / dims.length);
    var stage = avg < 40 ? '起步期' : avg < 60 ? '探索期' : avg < 80 ? '推进期' : '深化期';
    var stageText = {
      '起步期': '先打数据和流程底子，从一个小切口验证 AI 的可用性。',
      '探索期': '具备试点条件，建议选一个痛点明确、数据可得的场景先跑通。',
      '推进期': '基础较好，可多个场景并行，并开始统一知识与数据口径。',
      '深化期': '可将智能体嵌入核心系统，建立持续运营与评估机制。'
    }[stage];
    var sorted = dims.slice().sort(function (x, y) { return x.score - y.score; });
    return { dims: dims, overall: avg, stage: stage, stageText: stageText, weakest: sorted[0], strongest: sorted[sorted.length - 1] };
  }

  /* ---------- 分期与排期 ---------- */
  function planPhases(agents, common, rates, budget) {
    var c = rates.contingency.value / 100;
    function fy(buildHi, opsHi) { return buildHi * (1 + c) + opsHi; }
    var commonHi = common.buildHi * (1 + c) + common.yearHi;
    var commonLo = common.buildLo * (1 + c) + common.yearLo;
    var queue = agents.map(function (ag) {
      return { idx: ag.idx, name: ag.name, mode: 'full', buildLo: ag.cost.buildLo, buildHi: ag.cost.buildHi, opsLo: ag.cost.yearLo, opsHi: ag.cost.yearHi, weeks: ag.cost.weeks, daysLo: ag.cost.daysLo, daysHi: ag.cost.daysHi };
    });
    queue.forEach(function (q) { q.fyLo = q.buildLo * (1 + c) + q.opsLo; q.fyHi = fy(q.buildHi, q.opsHi); });
    function mid(x) { return (x.fyLo + x.fyHi) / 2; }
    var commonMid = (commonLo + commonHi) / 2;
    var phases = [];
    var guard = 0;
    while (queue.length && guard++ < 6) {
      var first = phases.length === 0;
      var last = phases.length === 2;
      var cum = first ? commonMid : 0;
      var items = [];
      var rest = [];
      queue.forEach(function (q) {
        if (last || cum + mid(q) <= budget) { items.push(q); cum += mid(q); } else rest.push(q);
      });
      var mvpMade = false;
      if (!items.length) {
        var q = rest.shift();
        var ag = agents[q.idx];
        if (q.mode === 'full') {
          var mv = ag.cost.mvp;
          var mvp = { idx: q.idx, name: q.name, mode: 'mvp', buildLo: mv.buildLo, buildHi: mv.buildHi, opsLo: q.opsLo, opsHi: q.opsHi, weeks: mv.weeks, daysLo: mv.daysLo, daysHi: mv.daysHi };
          mvp.fyLo = mvp.buildLo * (1 + c) + mvp.opsLo; mvp.fyHi = fy(mvp.buildHi, mvp.opsHi);
          var remLo = Math.max(0, q.buildLo - mv.buildLo), remHi = Math.max(0, q.buildHi - mv.buildHi);
          var rd = { lo: Math.max(0, q.daysLo - mv.daysLo), hi: Math.max(0, q.daysHi - mv.daysHi) };
          var remainder = { idx: q.idx, name: q.name, mode: 'rest', buildLo: remLo, buildHi: remHi, opsLo: 0, opsHi: 0, weeks: weeksOf(rd.lo, rd.hi), daysLo: rd.lo, daysHi: rd.hi };
          remainder.fyLo = remLo * (1 + c); remainder.fyHi = remHi * (1 + c);
          items.push(mvp);
          cum += mid(mvp);
          rest.unshift(remainder);
          mvpMade = true;
          // MVP 之后若仍有余量，继续按顺序装入
          var rest2 = [];
          rest.forEach(function (r) { if (r !== remainder && cum + mid(r) <= budget) { items.push(r); cum += mid(r); } else rest2.push(r); });
          rest = rest2;
        } else {
          items.push(q);
        }
      }
      var lo = first ? commonLo : 0, hi = first ? commonHi : 0;
      items.forEach(function (it) { lo += it.fyLo; hi += it.fyHi; });
      phases.push({ no: phases.length + 1, items: items, lo: lo, hi: hi, includesCommon: first && (common.buildHi > 0 || common.yearHi > 0), over: (lo + hi) / 2 > budget, hiOver: hi > budget, mvp: mvpMade });
      queue = rest;
    }
    // 排期
    var cursor = 0;
    var bars = [];
    phases.forEach(function (ph) {
      ph.start = cursor;
      var end = cursor;
      ph.items.forEach(function (it, i) {
        var st = cursor + i * 2;
        var label = it.name + (it.mode === 'mvp' ? '（MVP）' : it.mode === 'rest' ? '（完善）' : '');
        bars.push({ phase: ph.no, label: label, start: st, lo: it.weeks.lo, hi: it.weeks.hi, pilot: it.mode === 'rest' ? 1 : 2 });
        end = Math.max(end, st + it.weeks.hi + (it.mode === 'rest' ? 1 : 2));
      });
      ph.end = end;
      cursor = end;
    });
    return { phases: phases, bars: bars, totalWeeks: cursor, commonLo: commonLo, commonHi: commonHi };
  }

  /* ---------- 主入口 ---------- */
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36).toUpperCase().slice(0, 6);
  }

  function diagnose(raw, opts) {
    opts = opts || {};
    var a = normalize(raw);
    var ctx = makeCtx(a);
    var rates = mergeRates(opts.rates);
    var ov = opts.overrides || {};
    var fired = {};
    function fire(id, detail) { if (!fired[id]) fired[id] = []; if (detail && fired[id].indexOf(detail) < 0) fired[id].push(detail); }

    var picks = pickThree(a);
    var agents = picks.map(function (p, i) { return buildAgent(p, a, ctx, i); });
    agents.forEach(function (ag) {
      ag.cost = costAgent(ag, rates, ov, ctx);
      ag.reasons.forEach(function (r) { fire(r.rule, ag.name + '：' + r.text + '（' + (r.pts > 0 ? '+' : '') + r.pts + '）'); });
      ag.applied.forEach(function (rid) { fire(rid, ag.name); });
    });
    fire('R17'); fire('R16', '规模系数 ' + ctx.size.factor); fire('R19'); fire('R20');

    // 共通项
    var commonTasks = [];
    if (a.aiUse === 'never') { commonTasks.push({ name: '全员 AI 入门工作坊（含使用规范与数据安全）', role: 'consult', lo: 1, hi: 2, rule: 'R15' }); fire('R15', '首期加入入门工作坊'); }
    if (a.compliance === 'private') { commonTasks.push({ name: '本地推理环境搭建与安全加固', role: 'ops', lo: 4, hi: 6, rule: 'R14' }); }
    var cov = (ov.tasks && ov.tasks.common) || {};
    commonTasks.forEach(function (t, i) {
      var o = cov[i];
      if (o) {
        var lo = num(o[0]), hi = num(o[1]);
        if (lo >= 0) t.lo = r05(lo); if (hi >= 0) t.hi = r05(hi);
        if (t.hi < t.lo) t.hi = t.lo;
        t.edited = true;
      }
    });
    var cc = costTasks(commonTasks, rates);
    var cs = sumCost(cc.lines);
    var serverMonthLo = a.compliance === 'private' ? rates.server.lo : 0;
    var serverMonthHi = a.compliance === 'private' ? rates.server.hi : 0;
    var common = { lines: cc.lines, buildLo: cs.lo, buildHi: cs.hi, daysLo: cs.dLo, daysHi: cs.dHi, serverMonthLo: serverMonthLo, serverMonthHi: serverMonthHi, yearLo: serverMonthLo * 12, yearHi: serverMonthHi * 12 };

    var c = rates.contingency.value / 100;
    var t = { buildLo: cs.lo, buildHi: cs.hi, opsLo: common.yearLo, opsHi: common.yearHi, daysLo: cs.dLo, daysHi: cs.dHi };
    agents.forEach(function (ag) {
      t.buildLo += ag.cost.buildLo; t.buildHi += ag.cost.buildHi;
      t.opsLo += ag.cost.yearLo; t.opsHi += ag.cost.yearHi;
      t.daysLo += ag.cost.daysLo; t.daysHi += ag.cost.daysHi;
    });
    t.contLo = t.buildLo * c; t.contHi = t.buildHi * c;
    t.totalLo = t.buildLo + t.contLo + t.opsLo;
    t.totalHi = t.buildHi + t.contHi + t.opsHi;

    var bmax = budgetMax(a);
    var plan = planPhases(agents, common, rates, bmax);
    var phased = plan.phases.length > 1;
    if (phased) fire('R18', '三项首年投入 ' + wanRange(t.totalLo, t.totalHi) + '（中值 ' + wan((t.totalLo + t.totalHi) / 2) + ' 万）超出预算 ' + wan(bmax) + ' 万，拆为 ' + plan.phases.length + ' 期');
    plan.phases.forEach(function (ph) { if (ph.hiOver && !ph.over) fire('R18', '第 ' + ph.no + ' 期区间上限 ' + wan(ph.hi) + ' 万高于预算，签约时需锁定范围'); if (ph.over) fire('R18', '第 ' + ph.no + ' 期中值仍高于预算，需追加预算或进一步收窄'); });
    if (plan.phases[0] && plan.phases[0].mvp) fire('R18', '单项超预算，首期先做「' + plan.phases[0].items[0].name + '」MVP');

    var tl = byId(D.TIMELINES, a.timeline);
    var firstBar = plan.bars[0];
    var firstLaunchHi = firstBar ? firstBar.start + firstBar.hi : 0;
    var firstLaunchLo = firstBar ? firstBar.start + firstBar.lo : 0;
    var tight = firstLaunchHi > tl.weeks;
    var tightNote = '';
    if (tight) {
      var ag0 = agents[plan.phases[0].items[0].idx];
      var mw = ag0.cost.mvp.weeks;
      tightNote = '首个智能体建设需 ' + firstLaunchLo + '–' + firstLaunchHi + ' 周，超出“' + tl.label + '”的期望。建议首期收窄为 MVP（不做系统对接，约 ' + mw.lo + '–' + mw.hi + ' 周），先用表格导入跑通流程。';
      fire('R19', tightNote);
    }

    var pains = painList(a);
    var rd = readiness(a, ctx, opts.weights);
    if (opts.weights) rd.weights = opts.weights;

    var orderedFired = D.RULES.filter(function (r) { return fired[r.id]; }).map(function (r) {
      return { id: r.id, group: r.group, title: r.title, text: r.text, details: fired[r.id] };
    });

    var summary = a.company.name + '目前处于 AI 转型' + rd.stage + '（综合准备度 ' + rd.overall + ' 分）。' +
      rd.strongest.label + '相对较好，' + rd.weakest.label + '是主要短板。' +
      '建议以「' + plan.phases[0].items[0].name + '」为切入点，' +
      (phased ? '按预算分 ' + plan.phases.length + ' 期推进' : (t.totalHi > bmax ? '同一期推进存在超预算风险，先锁定报价' : '三项在预算内可于同一期推进')) + '。';

    var first = plan.phases[0];
    if (first.lo > bmax) {
      summary = a.company.name + '的首期估算最低为' + money(Math.ceil(first.lo)) + '，已超过预算' + money(bmax) + '。暂缓采购。' +
        '先用现有工具试做「' + first.items[0].name + '」，取 10 条脱敏样本，连续 7 天记录耗时、错漏和人工复核结果，再决定是否立项。';
    }

    var answersView = [
      ['企业', a.company.name],
      ['行业', ctx.indLabel + (a.company.industry === 'other' && a.company.industryText ? '（' + a.company.industryText + '）' : '')],
      ['规模', byId(D.SIZES, a.size).label],
      ['痛点', pains.map(function (p) { return p.label + (p.source === 'note' ? '（描述识别）' : ''); }).join('；')],
      ['补充描述', a.painNote || '—'],
      ['现有系统', a.systems.map(function (s) { return byId(D.SYSTEMS, s).label; }).join('、')],
      ['数据基础', byId(D.DATA_LEVELS, a.data).label],
      ['人员', byId(D.TEAMS, a.team).label],
      ['AI 使用', byId(D.AI_USE, a.aiUse).label],
      ['预算', budgetLabel(a)],
      ['期望上线', tl.label],
      ['数据合规', byId(D.COMPLIANCE, a.compliance).label]
    ];

    return {
      meta: {
        id: 'DX-' + hashStr(JSON.stringify(a)),
        date: opts.date || new Date().toLocaleDateString('sv-SE'),
        elapsedSec: typeof opts.elapsedSec === 'number' ? opts.elapsedSec : null,
        sample: !!opts.sample,
        version: VERSION
      },
      answers: a,
      answersView: answersView,
      company: { name: a.company.name, industry: ctx.ind, industryLabel: ctx.indLabel, sizeLabel: byId(D.SIZES, a.size).label },
      pains: pains,
      readiness: rd,
      summary: summary,
      agents: agents,
      common: common,
      totals: t,
      budget: { max: bmax, label: budgetLabel(a), fits: t.totalHi <= bmax, phased: phased },
      plan: plan,
      timeline: { label: tl.label, weeks: tl.weeks, firstLaunchLo: firstLaunchLo, firstLaunchHi: firstLaunchHi, tight: tight, note: tightNote },
      rules: orderedFired,
      rates: rates,
      boundaries: [
        '本报告不承诺任何收益、节省或增长数字；效果以试点期“上线前基线 vs 上线后”的实测对比为准。',
        '价格为基于假设单价表的测算区间，用于预算规划与供应商比价，不构成报价；正式价格以供应商书面报价为准。',
        '智能体输出均设置人工审核节点，涉及对外承诺、资金、安全的决定始终由人作出。',
        '测算在本机完成，附录列出了可逐项复核的诊断规则。'
      ]
    };
  }

  /* ---------- 对话辅助 ---------- */
  function questionTitle(q, raw) {
    if (q.id === 'data' && raw && Array.isArray(raw.pains) && raw.pains.length) {
      var p = byId(D.PAINS, raw.pains[0]);
      if (p) return '和「' + p.label + '」相关的数据，现在主要在哪里？';
    }
    if (q.id === 'systems' && raw && raw.company && raw.company.name) {
      return String(raw.company.name).trim().slice(0, 16) + '日常在用哪些系统或工具？可多选。';
    }
    return q.title;
  }

  function answerText(qid, raw) {
    if (!isAnswered(qid, raw)) return '';
    var a = normalize(raw);
    switch (qid) {
      case 'company': {
        var ind = byId(D.INDUSTRIES, a.company.industry).label;
        if (a.company.industry === 'other' && a.company.industryText) ind = a.company.industryText;
        return a.company.name + ' · ' + ind;
      }
      case 'size': return byId(D.SIZES, a.size).label;
      case 'pains': {
        var t = a.pains.map(function (p, i) { return (i + 1) + '. ' + byId(D.PAINS, p).label; }).join('　');
        if (a.painNote) t += (t ? '\n' : '') + '补充：' + a.painNote;
        return t;
      }
      case 'systems': return a.systems.map(function (s) { return byId(D.SYSTEMS, s).label; }).join('、');
      case 'data': return byId(D.DATA_LEVELS, a.data).label;
      case 'team': return byId(D.TEAMS, a.team).label;
      case 'aiUse': return byId(D.AI_USE, a.aiUse).label;
      case 'budget': return budgetLabel(a);
      case 'timeline': return byId(D.TIMELINES, a.timeline).label;
      case 'compliance': return byId(D.COMPLIANCE, a.compliance).label;
    }
    return '';
  }

  function ack(qid, raw) {
    if (!isAnswered(qid, raw)) return '';
    var a = normalize(raw);
    var ctx = makeCtx(a);
    switch (qid) {
      case 'company':
        if (a.company.industry === 'other') return ctx.ind !== 'other' ? '根据描述按“' + ctx.indLabel + '”的场景库匹配。' : '已记录。将使用通用场景库，痛点可在下一题自选或用一句话描述。';
        return '已按' + ctx.indLabel + '的常见场景排序后续选项。';
      case 'size': return '规模系数 ' + ctx.size.factor + '，用于估算各智能体的月调用量（规则 R16）。';
      case 'pains': {
        var pl = painList(a);
        var sel = pl.filter(function (p) { return p.source === 'selected'; });
        var note = pl.filter(function (p) { return p.source === 'note'; });
        var s = sel.length ? '优先级：' + sel.map(function (p) { return p.label; }).join(' > ') + '。' : '';
        if (note.length) s += '描述中还识别到：' + note.map(function (p) { return p.label; }).join('、') + '（规则 R02）。';
        return s;
      }
      case 'systems': return ctx.hasBiz ? '智能体可直接从现有系统取数，减少重复录入。' : '暂无业务系统，系统对接改为轻量入口，按 1–2 人天计（规则 R09）。';
      case 'data': return ['纸质为主不是障碍：每项建议会前置拍照录入环节（规则 R06）。', '会为每项建议加入表格清洗与字段统一（规则 R07）。', '可直接从系统导出数据作为智能体依据。', '有接口可直连，对接人天按 70% 计（规则 R08）。'][ctx.level];
      case 'team': return { none: '将采用托管方式，并加入首 3 个月运维托管（规则 R10）。', part: '会安排管理员带教，便于后续自行维护（规则 R11）。', team: '可采用共建方式，开发人天按 85% 计（规则 R12）。' }[a.team];
      case 'aiUse': return a.aiUse === 'never' ? '首期会加入 1–2 天全员 AI 入门工作坊（规则 R15）。' : a.aiUse === 'pilot' ? '已有试点经验，可复用现有账号与使用规范。' : '已有自发使用基础，培训以岗位实操为主。';
      case 'budget': return '按上限 ' + wan(budgetMax(a)) + ' 万测算首年投入，超出部分自动分期（规则 R18）。';
      case 'timeline': return '首期目标 ' + byId(D.TIMELINES, a.timeline).weeks + ' 周内上线，超出时会提示收窄范围（规则 R19）。';
      case 'compliance': return { cloud: '采用云端 AI 服务，按量计费。', mask: '每项建议加入发送前自动脱敏（规则 R13）。', private: '改为本地部署，增加推理环境与服务器月租（规则 R14）。' }[a.compliance];
    }
    return '';
  }

  /* 收益承诺检测：报告文本中不得出现“提升/节省/增长…+数字” */
  var PROMISE_RE = /(提升|提高|节省|节约|降低|减少|增长|增加|增收|回报|ROI|收益)[^，。；\n<]{0,8}?\d+(\.\d+)?\s*(%|％|万|倍|元)/;
  function findPromise(text) { var m = PROMISE_RE.exec(String(text)); return m ? m[0] : null; }

  /* ---------- 3. 自然语言 10 维抽取规则引擎（离线纯规则） ---------- */
  var EXTRA_IND_KW = {
    mfg: ['齿轮', '机加工', '注塑', '汽配', '纺织', '印刷', '化工', '铸造', '金属', '精密', '装配', '流水线', '车间'],
    food: ['食堂', '西餐', '烧烤', '快餐', '面馆', '湘菜', '川菜', '粤菜', '饮品', '外卖', '门店堂食', '点餐'],
    retail: ['百货', '美妆', '零食', '生鲜', '专卖店', '商超', '加盟店', '零售店'],
    property: ['小区', '业主', '写字楼', '园区', '物业费', '保洁', '保安', '安保', '业委会'],
    service: ['税务', '审计', '记账', '猎头', '人力外包', '广告公司', '法务', '顾问', '财税代理'],
    logistics: ['专线', '车队', '分拣', '供应链', '干线', '干线运输', '发货', '仓库'],
    health: ['牙医', '医美', '药房', '药店', '理疗', '护理', '住院', '门诊'],
    edu: ['托育', '考研', '职业培训', '少儿', '研学', '托管', '招生', '教务']
  };

  var EXTRA_PAIN_KW = {
    quote: ['算成本', '做预算单', '报价单', '核价慢', '报价靠'],
    qc: ['品控', '良率', '抽检', '质检拍照', '不合格品'],
    maint: ['机器坏', '检修', '维修经验', '设备维护', '修设备'],
    cs: ['回复不过来', '咨询太多', '客服压力', '问来问去', '解答'],
    review: ['美团', '大众点评', '差评多', '客诉', '差评回复'],
    forecast: ['备货', '进货', '积压', '临期', '报废', '缺料'],
    training: ['带新人', '流动性大', '标准走样', '操作不规范', '老带新'],
    ticket: ['工单乱', '漏修', '派工', '维修单', '报事'],
    billing: ['催费', '物业费', '收款', '未交', '账单核对'],
    docs: ['审合同', '录单', '手抄', '单子多', '发票整理', '报销单'],
    report: ['做周报', '做月报', '汇总数据', '出报表', '盘点表'],
    marketing: ['写推广', '发圈', '招揽', '种草', '内容慢'],
    schedule: ['排班表', '调班', '排课表', '班次', '轮休'],
    knowledge: ['查手册', '翻文件', '制度不清', '找资料慢', '问行政']
  };

  var SYS_KW = [
    { id: 'erp', kw: ['ERP', 'erp', '用友', '金蝶', 'SAP', 'sap', '进销存', '管家婆'] },
    { id: 'pos', kw: ['收银', '点单', 'POS', 'pos', '美团收银', '客如云', '二维火'] },
    { id: 'crm', kw: ['CRM', 'crm', '会员系统', '有赞', '客情'] },
    { id: 'oa', kw: ['OA', 'oa', '钉钉', '飞书', '泛微', '致远'] },
    { id: 'mes', kw: ['MES', 'mes', '设备管理', 'WMS', 'wms'] },
    { id: 'ticket', kw: ['工单系统', '物业系统', '报修系统'] },
    { id: 'finance', kw: ['财务软件', '会计软件', '金蝶云星辰', '账套'] },
    { id: 'excel', kw: ['Excel', 'excel', 'EXCEL', 'WPS', 'wps', '表格', '电子表'] },
    { id: 'wechat', kw: ['企业微信', '企微', '微信群', '微信'] },
    { id: 'none', kw: ['没有系统', '无系统', '基本没用软件', '纯手工', '全靠纸'] }
  ];

  function cleanCompanyCandidate(raw) {
    return String(raw || '')
      .replace(/^[\s：:，,。、“"']+|[\s：:，,。、“"']+$/g, '')
      .replace(/^(?:我们是|我是|本公司是|企业名称为|公司叫|叫|位于[^，。]{1,8}的)/, '')
      .trim()
      .slice(0, 40);
  }

  function extractCompanyName(text) {
    var t = String(text || '').trim();
    if (!t) return '';
    var mLabel = /(?:企业名称|公司名称|企业简称|单位名称|公司)[：:\s]+([^\n，,。；;]{2,28})/.exec(t);
    if (mLabel && mLabel[1]) {
      var c0 = cleanCompanyCandidate(mLabel[1]);
      if (c0.length >= 2) return c0;
    }
    // 小店常说“店名叫X”“我们叫X”或“……，叫X茶铺”
    var calledRe = /(?:(?:店名|店铺名|名字|招牌)(?:是|叫)|(?:我们|我家|本店|店)叫)\s*([^\n，,。；;\s]{2,16}?)(?:[，,。；;\s]|$)|(?:^|[，,。；;\s])叫\s*([^\n，,。；;\s]{1,14}(?:店|铺|馆|坊|厂|公司|社|所|中心|工作室|超市))(?:[，,。；;\s]|$)/g, mCalled;
    while ((mCalled = calledRe.exec(t))) {
      var cc = cleanCompanyCandidate(mCalled[1] || mCalled[2]);
      if (cc.length >= 2 && !/^(做|搞|一家|一个|目前|大概|\d)/.test(cc)) return cc;
      calledRe.lastIndex = mCalled.index + 1;
    }
    var mIntro = /(?:我们是|我是|本公司叫|公司叫|帮我诊断一下|诊断)\s*([^\n，,。；;]{2,24}?)(?:[，,。；;\s]|$)/.exec(t);
    if (mIntro && mIntro[1]) {
      var c1 = cleanCompanyCandidate(mIntro[1]);
      if (c1.length >= 2 && !/^(做|搞|一家|一个|目前|大概|夫妻店|小团队|小店|小公司|小微企业|[0-9一二三四五六七八九十两]+个?人)/.test(c1)) return c1;
    }
    var mOrg = /([\u4e00-\u9fa5A-Za-z0-9·]{2,20}(?:有限责任公司|股份有限公司|有限公司|集团公司|集团|机械厂|加工厂|齿轮厂|包装厂|电子厂|配件厂|工厂|门店连锁|餐饮连锁|连锁|小馆|餐厅|饭店|面馆|物业服务|物业|社区服务|诊所|口腔|医院|事务所|律所|学校|培训中心|工作室))/.exec(t);
    if (mOrg && mOrg[1]) return cleanCompanyCandidate(mOrg[1]);
    return '';
  }

  function extractIndustry(text, companyName) {
    var combo = String(text || '') + ' ' + String(companyName || '');
    var best = detectIndustry(combo);
    if (best !== 'other') return best;
    var topId = 'other', topScore = 0;
    Object.keys(EXTRA_IND_KW).forEach(function (id) {
      var hit = 0;
      EXTRA_IND_KW[id].forEach(function (k) { if (combo.indexOf(k) >= 0) hit++; });
      if (hit > topScore) { topScore = hit; topId = id; }
    });
    if (topId !== 'other') return topId;
    var rawInd = D.INDUSTRIES.find(function (x) { return x.id !== 'other' && combo.indexOf(x.label.slice(0, 2)) >= 0; });
    return rawInd ? rawInd.id : '';
  }

  function extractSize(text) {
    var t = String(text || '').normalize('NFKC');
    if (/20\s*人(?:以内|以下)|不到\s*20\s*人|十几个?人|几个人|小团队|夫妻店/.test(t)) return 'xs';
    if (/301\s*人(?:以上|及以上)|300\s*(?:多|余)?人以上|上千人|几百上千|五百人|800\s*人|1000\s*人/.test(t)) return 'l';
    var mNum = /(?<!\d)(\d{1,5})\s*(?:多|余|来|左右)?\s*(?:[个名位]\s*(?:员工|店员|伙计|同事|职员|人(?!民币|天|时|次|工|月|负责|专门|做|管|在做))|名同事|名职员|员工|店员|人(?!民币|天|时|次|工|月|负责|专门|做|管|在做))/.exec(t);
    // “三十人”和“三百人”必须取完整数字。保留“几十人”等估计值的专门分档。
    var spoken = /(?:一共|总共|就|只有|店里|全店|全公司|我们|连我|公司有|团队有)[^，,。；;\d零两一二三四五六七八九十百千万几]{0,10}([零两一二三四五六七八九十百千万]{1,10})\s*[个名位]?\s*(?:员工|同事|店员|伙计|人(?!民币|天|时|次|工|月|负责|专门|做|管|在做))/.exec(t);
    var n = mNum ? Number(mNum[1]) : spoken && !/[两一二三四五六七八九]{2}/.test(spoken[1]) ? budgetNumber(spoken[1]) : 0;
    if (n > 0) return n <= 20 ? 'xs' : n <= 100 ? 's' : n <= 300 ? 'm' : 'l';
    if (/一两百人|上百人|百来人|两百人/.test(t)) return 'm';
    if (/几十人|三五十人|五六十人|七八十人/.test(t)) return 's';
    if (/几百人|三四百人|四五百人/.test(t)) return 'l';
    return '';
  }

  function extractPains(text) {
    var t = String(text || '').split(/[。；;，,\n]|但(?:是)?|而是/).filter(s=>!/(?:并?不是|不需要|不用|暂不|无需|不考虑|不做|不关注|已解决|没有问题|没问题)/.test(s)).join('，');
    var scoreMap = {};
    var orderList = [];
    function bump(id, pts) {
      if (!scoreMap[id]) { scoreMap[id] = 0; orderList.push(id); }
      scoreMap[id] += pts;
    }
    detectPains(t).forEach(function (d) { bump(d.id, 10); });
    D.PAINS.forEach(function (p) {
      p.kw.forEach(function (k) {
        if (t.indexOf(k) >= 0) bump(p.id, 4);
      });
    });
    Object.keys(EXTRA_PAIN_KW).forEach(function (id) {
      EXTRA_PAIN_KW[id].forEach(function (k) {
        if (t.indexOf(k) >= 0) bump(id, 5);
      });
    });
    var sorted = orderList.slice().sort(function (a, b) {
      return scoreMap[b] - scoreMap[a];
    }).slice(0, 3);
    var note = t.replace(/\s+/g, ' ').trim().slice(0, 180);
    return { pains: sorted, painNote: note };
  }

  function extractSystems(text) {
    var t = String(text || '').replace(/(?:没(?:有)?(?:在用|用过|用|上)?|无|不用|未用|还没上|不再用|暂不接入)\s*(?:ERP|CRM|OA|MES|POS|WMS|Excel|微信|钉钉|表格|收银|财务软件|工单系统)(?:系统)?/gi,'');
    var hits = [];
    SYS_KW.forEach(function (item) {
      for (var i = 0; i < item.kw.length; i++) {
        if (t.indexOf(item.kw[i]) >= 0) {
          if (hits.indexOf(item.id) < 0) hits.push(item.id);
          break;
        }
      }
    });
    if (hits.length > 1 && hits.indexOf('none') >= 0) {
      hits = hits.filter(function (x) { return x !== 'none'; });
    }
    return hits;
  }

  function extractDataLevel(text, systems) {
    var t = String(text || '');
    t = t.replace(/(?:没(?:有)?|无|不能|无法|不可|未)(?:开放|用)?\s*(?:接口|导出|打通|API)/gi,'');
    if (/API|api|接口|打通|数仓|数据仓库|BI\s*看板|中台/.test(t)) return 'api';
    if (/可导出|能导出|系统里|ERP\s*里|后台导出|系统沉淀/.test(t)) return 'system';
    if (/纸质|手写|口头|本子上|纸上|拍照录入|记账本|未电子化|没电子化/.test(t)) return 'paper';
    if (/散在.*表|表格|Excel|excel|聊天记录|微信群/.test(t)) return 'excel';
    return '';
  }

  function extractTeam(text) {
    var t = String(text || '');
    if (/没(?:有)?\s*(?:专职|专门)?\s*(?:IT|专人|技术)|无\s*(?:专职|专门)?\s*(?:IT|技术)|没人维护/i.test(t)) return 'none';
    if (/专职[^，。,]{0,4}(?:IT|it|信息|数字|研发|技术)|IT\s*团队|开发团队|信息部|数字化部门|研发团队|\d+\s*名?(?:开发|程序员|工程师)/.test(t)) return 'team';
    if (/兼职\s*(?:IT|it|技术|网管)|懂电脑|懂数据|1\s*名?(?:IT|it|技术)|行政兼职做表/.test(t)) return 'part';
    if (/没(?:有)?\s*(?:专职|专门)?\s*(?:IT|it|专人|技术)|无\s*(?:IT|it)|不懂技术|老板(?:自己)?管|没人维护/.test(t)) return 'none';
    return '';
  }

  function extractAiUse(text) {
    var t = String(text || '');
    if (/(?:没有|未|从没)(?:用过|使用过|使用|开展过|尝试过)?\s*(?:AI|试点)/i.test(t)) return 'never';
    if (/(?:已做|做过|已有|正在|有过).*试点|采购过\s*AI|买过\s*AI|部署过|接入过\s*(?:大模型|AI)/.test(t)) return 'pilot';
    if (/自发用|自己用|个别员工|有人用\s*(?:AI|豆包|Kimi|DeepSeek|ChatGPT|大模型)|偶尔用/.test(t)) return 'personal';
    if (/没(?:怎么)?用过\s*AI|从没用过|基本没用|刚了解|没接触过\s*AI/.test(t)) return 'never';
    return '';
  }

  // 只使用明确属于本次投入的金额。销售额、历史报价和待定值均不参与测算。
  function budgetNumber(raw) {
    if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
    if (raw.includes('万')) {
      var [high,low] = raw.split('万');
      return budgetNumber(high)*10000 + (low ? budgetNumber(low) : 0);
    }
    var digits = '零一二三四五六七八九', total = 0, digit = 0;
    var parts = raw.replace(/两/g, '二').replace(/〇/g, '零').split('点');
    for (var c of parts[0]) {
      var unit = {十:10, 百:100, 千:1000}[c];
      if (unit) { total += (digit || 1) * unit; digit = 0; }
      else if (digits.includes(c)) digit = digits.indexOf(c);
      else return NaN;
    }
    var fraction = parts[1] ? Number('0.' + [...parts[1]].map(ch => digits.indexOf(ch)).join('')) : 0;
    return total + digit + fraction;
  }

  function extractBudget(text, focused) {
    var chunks = String(text || '').normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').split(/[。；;，,\n]/);
    var picked = null, inBudget = !!focused;
    for (var part of chunks) {
      var scope = /预算|经费|投入|准备花|打算花|想花|可花|控制在|能拿出/.exec(part);
      var change = /(?:改成|改为|压到|降到|调到|调整为|改到|缩减到|提高到|现在是|实际是|以.+为准)/.test(part);
      if (!scope && !(inBudget && (change || focused || /^(?:现在|实际|只|最多|[0-9一二两三四五六七八九十])/.test(part)))) continue;
      if (!scope && /销售|营业|营收|流水|利润|报价|去年/.test(part)) { inBudget = false; continue; }
      inBudget = true;
      var t = scope ? part.slice(scope.index + scope[0].length) : part;
      if (scope && !t.trim() && !/营收|销售|流水|报价|利润/.test(part)) t = part.slice(0,scope.index);
      if (/没定|未定|没确定|未确定|不确定|暂无|待定|还没|没想好|先不定|不做预算/.test(t) && !change) { picked = null; continue; }
      if (/不要改|别改|不改|保留原|不超过原|假设|如果|要是|先别|别动/.test(part)) continue;
      t = t.split(/营收|销售额|利润|流水|报价|回报|年收入/)[0].replace(/\s+/g,'');
      if (change) t = t.split(/改成|改为|压到|降到|调到|调整为|改到|缩减到|提高到|现在是|实际是/).pop();
      if (/^(?:不是|不要|不按|不再)/.test(t)) { picked=null; continue; }
      if (/^(?:在|大概|约|是|为)?[5五]万(?:元)?(?:以内|以下)/.test(t)) { picked={tier:'b1',custom:null}; continue; }
      if (/^5万?[-–到~至]15万/.test(t)) { picked={tier:'b2',custom:null}; continue; }
      if (/^15万?[-–到~至]40万/.test(t)) { picked={tier:'b3',custom:null}; continue; }
      if (/^40万(?:元)?以上/.test(t)) { picked={tier:'b4',custom:null}; continue; }
      t=t.replace(/(?<![\d.])([零〇一二两三四五六七八九十][零〇一二两三四五六七八九十百千万点]*)(?:元|块)/g,(_,n)=>String(budgetNumber(n))+'元');
      var matches = [...t.matchAll(/(\d+(?:\.\d+)?|[零〇一二两三四五六七八九十百千万点]+?)(万元?|千元?|元|块)/g)];
      if (matches.length !== 1 || /以上|至少|起步|[到至~–-]\d/.test(t)) { if (scope) picked=null; continue; }
      var m = matches[0];
      if (/不是|并非|不按|原先|去年|此前|之前|几$|负$|[-−]$/.test(t.slice(0,m.index))) { picked=null; continue; }
      var value = budgetNumber(m[1]) * (m[2].startsWith('万') ? 1 : m[2].startsWith('千') ? .1 : .0001);
      picked = value>0 && value<10000 ? {tier:null,custom:Math.round(value*10000)/10000} : null;
    }
    return picked;
  }

  function extractTimeline(text) {
    var t = String(text || '');
    if (/1\s*个?月(?:内|以内)?|一个月|两三周|两周|三周|尽快|下个月|越快越好/.test(t)) return 't1';
    if (/3\s*个?月(?:内|以内)?|三个月|一季度|季度内|两三个月/.test(t)) return 't3';
    if (/半年|6\s*个?月|六个月|今年内|不着急/.test(t)) return 't6';
    return '';
  }

  function extractCompliance(text) {
    var t = String(text || '');
    if (/私有化|本地部署|不能出公司|不出内网|内网部署|不出域|仅限本地|不(?:能|可|允许|得)?(?:传到?|使用)?(?:云端|上云)|数据不出|本地服务器/.test(t)) return 'private';
    if (/脱敏|隐藏手机号|隐藏姓名|去掉电话|先处理隐私|客户信息.*敏感/.test(t)) return 'mask';
    if (/云端|合规云|国产大模型|SaaS|公有云|可以直接用大模型/.test(t)) return 'cloud';
    return '';
  }

  function parseNaturalText(text, currentAnswers, focused, typedOnly) {
    // 附件只能作为结构化选项的依据，企业名称和补充描述必须由用户自行填写。
    var attachment=typeof typedOnly==='string';
    text = String(text || '').normalize('NFKC').trim();
    var base = currentAnswers ? JSON.parse(JSON.stringify(currentAnswers)) : {};
    var hits = {};
    var name = extractCompanyName(attachment?typedOnly:text);
    if (name) {
      base.company = base.company || {};
      base.company.name = name;
      hits.companyName = true;
    }
    var ind = extractIndustry(text.replace(/(?:并?不是|不做)[^,，。；;]*(?=[,，。；;]|$)/g,''), name);
    if(base.company?.industry&&!name&&!/行业|改为|改成/.test(text)) ind='';
    if (ind) {
      base.company = base.company || {};
      base.company.industry = ind;
      hits.industry = true;
    }
    var size = extractSize(text);
    if (size) { base.size = size; hits.size = true; }

    var pRes = extractPains(name?text.replace(name,''):text);
    if (pRes.pains.length) {
      base.pains = pRes.pains;
      hits.pains = true;
    }
    if (attachment) {
      if(typedOnly&&extractPains(typedOnly).pains.length)base.painNote=extractPains(typedOnly).painNote
    } else if (pRes.pains.length && pRes.painNote && !base.painNote) {
      base.painNote = pRes.painNote;
    } else if (pRes.pains.length && text.length > 10) {
      base.painNote = pRes.painNote;
    }

    var sys = extractSystems(text);
    if (sys.length) {
      base.systems = sys;
      hits.systems = true;
    }
    var dl = extractDataLevel(text, base.systems || sys);
    if (dl) { base.data = dl; hits.data = true; }
    var tm = extractTeam(text);
    if (tm) { base.team = tm; hits.team = true; }
    var ai = extractAiUse(text);
    if (ai) { base.aiUse = ai; hits.aiUse = true; }
    var bd = extractBudget(text, focused === 'budget' || Boolean(base.budget && /^(?:改成|改为|压到|调到|调整为|降到)/.test(text)));
    if (bd) { base.budget = bd; hits.budget = true; }
    var tl = /首\s*\d+\s*个月.*(?:维护|运维)/.test(text) ? '' : extractTimeline(text);
    if (tl) { base.timeline = tl; hits.timeline = true; }
    var cp = extractCompliance(text);
    if (cp) { base.compliance = cp; hits.compliance = true; }

    var changes = [];
    for (var q of D.QUESTIONS) {
      if (!currentAnswers || !isAnswered(q.id,currentAnswers) || !isAnswered(q.id,base)) continue;
      var before = answerText(q.id, currentAnswers), after = answerText(q.id, base);
      if (before !== after) changes.push({field:q.id, before:before, after:after});
    }
    return { answers: base, hits: hits, changes: changes };
  }

  var api = {
    parseNaturalText: parseNaturalText,
    VERSION: VERSION,
    data: D,
    byId: byId,
    money: money, wan: wan, wanRange: wanRange, moneyRange: moneyRange, rangeStr: rangeStr, dayStr: dayStr,
    detectIndustry: detectIndustry, detectPains: detectPains,
    isAnswered: isAnswered, firstUnanswered: firstUnanswered, answeredCount: answeredCount,
    normalize: normalize, painOptions: painOptions, painList: painList,
    scoreTemplates: scoreTemplates, pickThree: pickThree,
    mergeRates: mergeRates, diagnose: diagnose, weightedScore: weightedScore,
    questionTitle: questionTitle, answerText: answerText, ack: ack,
    findPromise: findPromise, budgetMax: budgetMax
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiagEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
