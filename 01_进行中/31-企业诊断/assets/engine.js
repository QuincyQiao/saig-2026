/* 企业 AI 转型快速诊断 · 本地规则引擎（纯函数，浏览器与 Node 共用，不联网、不调用模型） */
(function (root) {
  'use strict';
  var D = (typeof module === 'object' && module.exports && typeof require === 'function') ? require('./data.js') : root.DiagData;

  var VERSION = '2.0.0';
  var BIZ_SYSTEMS = ['erp', 'pos', 'crm', 'oa', 'mes', 'ticket', 'finance'];

  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r05(x) { return Math.round(x * 2) / 2; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function uniq(arr) { var o = []; arr.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  function num(x) { var n = Number(x); return isFinite(n) ? n : NaN; }
  function daySum(tasks) { var lo = 0, hi = 0; tasks.forEach(function (t) { lo += t.lo; hi += t.hi; }); return { lo: lo, hi: hi }; }
  function r2(x) { return Math.round(x * 100) / 100; }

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
      name: sanitizeText(String(c.name || '').trim()).text.slice(0, 40) || '未命名企业',
      industry: byId(D.INDUSTRIES, c.industry) ? c.industry : 'other',
      industryText: sanitizeText(String(c.industryText || '').trim()).text.slice(0, 30)
    };
    a.size = byId(D.SIZES, raw.size) ? raw.size : DEFAULTS.size;
    a.pains = uniq((Array.isArray(raw.pains) ? raw.pains : []).filter(function (p) { return byId(D.PAINS, p); })).slice(0, 3);
    a.painNote = sanitizeText(String(raw.painNote || '').trim()).text.slice(0, 200);
    var sys = uniq((Array.isArray(raw.systems) ? raw.systems : []).filter(function (s) { return byId(D.SYSTEMS, s); }));
    if (sys.indexOf('none') >= 0 && sys.length > 1) sys = sys.filter(function (s) { return s !== 'none'; });
    a.systems = sys.length ? sys : DEFAULTS.systems.slice();
    a.data = byId(D.DATA_LEVELS, raw.data) ? raw.data : DEFAULTS.data;
    a.team = byId(D.TEAMS, raw.team) ? raw.team : DEFAULTS.team;
    a.aiUse = byId(D.AI_USE, raw.aiUse) ? raw.aiUse : DEFAULTS.aiUse;
    var b = raw.budget || {};
    var custom = num(b.custom);
    a.budget = { tier: byId(D.BUDGETS, b.tier) ? b.tier : (custom > 0 ? null : DEFAULTS.budget.tier), custom: custom > 0 ? Math.round(custom * 10) / 10 : null };
    a.timeline = byId(D.TIMELINES, raw.timeline) ? raw.timeline : DEFAULTS.timeline;
    a.compliance = byId(D.COMPLIANCE, raw.compliance) ? raw.compliance : DEFAULTS.compliance;
    return a;
  }

  function effIndustry(a) {
    if (a.company.industry !== 'other') return a.company.industry;
    return detectIndustry(a.company.industryText + ' ' + a.company.name);
  }

  function budgetMax(a) {
    if (a.budget.custom) return a.budget.custom * 10000;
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
    // 复杂度系数追踪：每一步规则调整前后的人天差额，基准 = 模板原始人天
    var base = daySum(tasks);
    var factors = [];
    var snap = base;
    function step(rule, label) {
      var now = daySum(tasks);
      var dLo = Math.round((now.lo - snap.lo) * 100) / 100, dHi = Math.round((now.hi - snap.hi) * 100) / 100;
      if (dLo || dHi) factors.push({ rule: rule, label: label, lo: dLo, hi: dHi });
      snap = now;
    }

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
    if (applied.indexOf('R09') >= 0) step('R09', '无业务系统：对接改为轻量入口');
    else if (applied.indexOf('R08') >= 0) step('R08', '已有接口：对接人天 × 0.7');
    // 数据基础
    if (ctx.level === 0) {
      tasks.splice(1, 0, { name: '纸质资料拍照 / 扫描结构化录入', role: 'data', lo: 2, hi: 5, rule: 'R06' });
      workflow.unshift({ actor: '人工', text: '每日把相关纸质记录拍照上传，OCR 转为结构化表格，专人抽查' });
      applied.push('R06');
    } else if (ctx.level === 1) {
      tasks.splice(1, 0, { name: '表格清洗与字段统一', role: 'data', lo: 2, hi: 3, rule: 'R07' });
      applied.push('R07');
    }
    if (ctx.level === 0) step('R06', '纸质数据：前置拍照 / 扫描录入');
    else if (ctx.level === 1) step('R07', '表格分散：清洗与字段统一');
    var gap = t.minData - ctx.level;
    if (gap > 0) {
      tasks.splice(1, 0, { name: '建立最小电子台账与数据口径', role: 'data', lo: 2 * gap, hi: 3 * gap, rule: 'R04' });
      notes.push('当前数据基础低于该智能体的建议门槛，前 2–4 周先补齐电子台账，再启用自动建议。');
      applied.push('R04');
      step('R04', '数据低于门槛 ' + gap + ' 级：补最小电子台账');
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
    step(ctx.team === 'none' ? 'R10' : ctx.team === 'part' ? 'R11' : 'R12', ctx.team === 'none' ? '无专人：托管运维 + 培训加 1 天' : ctx.team === 'part' ? '兼职管理员：带教 1 天' : '甲方共建：开发人天 × 0.85');
    // 合规
    if (ctx.compliance === 'mask') {
      tasks.push({ name: '脱敏规则配置与抽检', role: 'dev', lo: 1, hi: 2, rule: 'R13' });
      workflow.splice(1, 0, { actor: '系统', text: '发送模型前自动脱敏：姓名、手机号、门牌号、金额替换为占位符' });
      applied.push('R13');
    } else if (ctx.compliance === 'private') {
      tasks.push({ name: '本地模型部署适配', role: 'ops', lo: 1, hi: 2, rule: 'R14' });
      notes.push('模型运行在公司内网服务器，业务数据不出公司。');
      applied.push('R14');
    }
    if (ctx.compliance === 'mask') step('R13', '内控要求：发送前脱敏');
    else if (ctx.compliance === 'private') step('R14', '内控要求：本地部署适配');
    // 规模
    if (ctx.size.id === 'l') {
      tasks.forEach(function (tk) { if ((tk.role === 'data' || tk.role === 'qa') && !tk.bumped) { tk.lo += 1; tk.hi += 1; tk.bumped = true; } });
      applied.push('R16');
    }
    tasks.forEach(function (tk) { delete tk.bumped; });
    if (ctx.size.id === 'l') step('R16', '301 人及以上：数据与测试各 +1 人天');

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
      complexity: { baseLo: base.lo, baseHi: base.hi, factors: factors },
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
      opsLines.push({ name: '云端模型调用', formula: calls.toLocaleString('en-US') + ' 次 × ' + ag.usageBase.tokens.toLocaleString('en-US') + ' tokens ≈ ' + (Math.round(mtok * 100) / 100) + ' 百万 tokens × ' + money(rates.tokenPrice.lo) + '–' + money(rates.tokenPrice.hi).slice(1), lo: mtok * rates.tokenPrice.lo, hi: mtok * rates.tokenPrice.hi });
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

    var weeks = weeksOf(s.dLo, s.dHi);
    var c = rates.contingency.value / 100;
    // 价格拆解：模板基准人天 → 复杂度规则增减 → 调整后人天 → × 角色单价 → + 项目管理 → + 风险预留 → + 首年运维
    var cx = ag.complexity;
    var factors = cx.factors.slice();
    var fLo = cx.baseLo, fHi = cx.baseHi;
    factors.forEach(function (f) { fLo += f.lo; fHi += f.hi; });
    var manLo = r2(ct.daysLo - fLo), manHi = r2(ct.daysHi - fHi);
    if (manLo || manHi) factors.push({ rule: 'ADJ', label: '顾问现场手动调整人天', lo: manLo, hi: manHi });
    var pricing = {
      basis: ESTIMATE_BASIS,
      baseDaysLo: cx.baseLo, baseDaysHi: cx.baseHi,
      factors: factors,
      adjDaysLo: ct.daysLo, adjDaysHi: ct.daysHi,
      complexityLo: cx.baseLo ? r2(ct.daysLo / cx.baseLo) : 1,
      complexityHi: cx.baseHi ? r2(ct.daysHi / cx.baseHi) : 1,
      laborLo: s.lo - pm.costLo, laborHi: s.hi - pm.costHi,
      pmDaysLo: pm.lo, pmDaysHi: pm.hi, pmLo: pm.costLo, pmHi: pm.costHi,
      buildLo: s.lo, buildHi: s.hi,
      contingencyRate: rates.contingency.value,
      contLo: s.lo * c, contHi: s.hi * c,
      opsYearLo: mLo * 12, opsYearHi: mHi * 12,
      firstYearLo: s.lo * (1 + c) + mLo * 12,
      firstYearHi: s.hi * (1 + c) + mHi * 12,
      perDayLo: s.dLo ? Math.round(s.lo / s.dLo) : 0,
      perDayHi: s.dHi ? Math.round(s.hi / s.dHi) : 0
    };
    return {
      lines: lines,
      daysLo: s.dLo, daysHi: s.dHi,
      buildLo: s.lo, buildHi: s.hi,
      pricing: pricing,
      schedule: buildSchedule(lines, weeks),
      opsBoundary: opsBoundary(ctx),
      usage: { calls: calls, tokens: ag.usageBase.tokens, factor: ag.usageBase.factor, base: ag.usageBase.calls, mtok: mtok, edited: callsOv >= 0 },
      opsLines: opsLines,
      monthLo: mLo, monthHi: mHi,
      yearLo: mLo * 12, yearHi: mHi * 12,
      weeks: weeks,
      mvp: { buildLo: ms.lo, buildHi: ms.hi, daysLo: ms.dLo, daysHi: ms.dHi, weeks: weeksOf(ms.dLo, ms.dHi) }
    };
  }

  /* ---------- 工期分解：调研 / 配置 / 试点 / 验收 ---------- */
  var ESTIMATE_BASIS = '估算口径 · 供咨询立项参考';
  var STAGES = [
    { key: 'survey', label: '调研', desc: '流程访谈、口径梳理、范围确认' },
    { key: 'config', label: '配置', desc: '数据整理、智能体搭建、入口与对接' },
    { key: 'pilot', label: '试点', desc: '岗位培训 + 固定 2 周小范围试运行' },
    { key: 'accept', label: '验收', desc: '测试集回测、验收签字、运维移交' }
  ];
  var PILOT_WEEKS = 2;

  function stageOf(line) {
    if (line.pm) return null;
    if (line.role === 'consult') return /培训|带教|工作坊/.test(line.name) ? 'pilot' : 'survey';
    if (line.role === 'qa') return 'accept';
    if (line.role === 'ops' && /托管/.test(line.name)) return 'accept';
    return 'config';
  }

  // 以 0.5 周为单位按人天占比分配（最大余数法，确定性）；有人天的阶段至少 0.5 周
  function allocHalfWeeks(total, weights) {
    var units = Math.round(total * 2);
    var out = weights.map(function () { return 0; });
    var idx = [];
    weights.forEach(function (w, i) { if (w > 0) idx.push(i); });
    if (!idx.length || units <= 0) return out;
    if (units >= idx.length) { idx.forEach(function (i) { out[i] = 1; }); units -= idx.length; }
    var W = idx.reduce(function (s, i) { return s + weights[i]; }, 0);
    var rem = [];
    var used = 0;
    idx.forEach(function (i) {
      var exact = units * weights[i] / W;
      var fl = Math.floor(exact);
      out[i] += fl; used += fl;
      rem.push({ i: i, r: exact - fl });
    });
    rem.sort(function (x, y) { return y.r - x.r || x.i - y.i; });
    for (var k = 0; k < units - used; k++) out[rem[k % rem.length].i] += 1;
    return out.map(function (u) { return u / 2; });
  }

  function buildSchedule(lines, weeks) {
    var st = STAGES.map(function (x) { return { key: x.key, label: x.label, desc: x.desc, daysLo: 0, daysHi: 0, tasks: [] }; });
    lines.forEach(function (l) {
      var k = stageOf(l);
      if (!k) return;
      var s = st.filter(function (x) { return x.key === k; })[0];
      s.daysLo += l.lo; s.daysHi += l.hi; s.tasks.push(l.name);
    });
    var lo = allocHalfWeeks(weeks.lo, st.map(function (x) { return x.daysLo; }));
    var extra = allocHalfWeeks(weeks.hi - weeks.lo, st.map(function (x) { return x.daysHi; }));
    st.forEach(function (x, i) {
      x.buildWeeksLo = lo[i]; x.buildWeeksHi = lo[i] + extra[i];
      x.weeksLo = x.buildWeeksLo + (x.key === 'pilot' ? PILOT_WEEKS : 0);
      x.weeksHi = x.buildWeeksHi + (x.key === 'pilot' ? PILOT_WEEKS : 0);
      if (x.key === 'pilot') x.tasks.push('小范围试运行（固定 ' + PILOT_WEEKS + ' 周，规则 R19）');
    });
    return { stages: st, buildWeeksLo: weeks.lo, buildWeeksHi: weeks.hi, pilotWeeks: PILOT_WEEKS, totalWeeksLo: weeks.lo + PILOT_WEEKS, totalWeeksHi: weeks.hi + PILOT_WEEKS, pmNote: '项目管理人天贯穿全程，不单列阶段' };
  }

  /* 运维边界：首年运行费包含与不包含的内容，避免报价口径扩大 */
  function opsBoundary(ctx) {
    var inc = [], exc = [];
    if (ctx.compliance === 'private') inc.push('本地推理服务器月租（共通项，按月计）', '模型版本更新与安全补丁（每季度 1 次）');
    else inc.push('智能体平台托管（1 个应用实例）', '按测算调用量计的云端模型费用（超量按实结算）');
    if (ctx.team === 'none') inc.push('首 3 个月运维托管：知识更新、问题排查（已计入建设人天，规则 R10）');
    else if (ctx.team === 'part') inc.push('兼职管理员带教 1 天后由甲方自行维护知识与规则（规则 R11）');
    else inc.push('甲方数字化团队负责日常运维，乙方提供工作日远程答疑');
    inc.push('工作日远程问题响应，不含驻场');
    exc.push('超出本报告任务清单的新功能或新场景开发', '新增业务系统对接与历史数据迁移', '7×24 值守与驻场运维', '硬件、终端与网络设备采购', '第三方软件许可费用');
    return { included: inc, excluded: exc };
  }

  /* ---------- 准备度 ---------- */
  function readiness(a, ctx) {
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
      { key: 'comp', label: '合规可行性', score: compScore, finding: { cloud: '可使用国内合规云端模型，启动最快，按量付费。', mask: '可使用云端模型，但须在发送前脱敏客户信息，每项增加脱敏配置。', private: '数据不能出公司，需本地部署推理环境，前期投入更高、可选模型能力受限。' }[a.compliance] }
    ];
    var avg = Math.round(dims.reduce(function (s, d) { return s + d.score; }, 0) / dims.length);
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
    var rd = readiness(a, ctx);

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
      inputWarnings: inspectInput(raw),
      estimateBasis: ESTIMATE_BASIS,
      boundaries: [
        '本报告不承诺任何收益、节省或增长数字；效果以试点期“上线前基线 vs 上线后”的实测对比为准。',
        '价格为基于假设单价表的测算区间（' + ESTIMATE_BASIS + '），按人天 × 角色单价 × 实施复杂度规则逐项可复算，不构成报价；正式价格以供应商书面报价为准。',
        '首年运行费只覆盖各项“运维边界”列明的内容，新增功能、新系统对接、驻场与硬件均不在测算范围内。',
        '智能体输出均设置人工审核节点，涉及对外承诺、资金、安全的决定始终由人作出。',
        '报告由本地规则引擎生成，未联网、未调用任何大模型，诊断规则全部列于附录，可逐条复核。'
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
      case 'compliance': return { cloud: '采用云端模型，按量计费。', mask: '每项建议加入发送前自动脱敏（规则 R13）。', private: '改为本地部署，增加推理环境与服务器月租（规则 R14）。' }[a.compliance];
    }
    return '';
  }

  /* ---------- 红线自检：收益承诺 / 百分比回报 / 隐私字段 ---------- */
  var KW_GAIN = '提升|提高|节省|节约|降低|减少|增长|增加|增收|回报|ROI|roi|收益|降本|增效|提效|省下|省去|创收|营收|利润|销售额|产能|人效|效率|成本';
  var PROMISE_PATTERNS = [
    { type: '收益数字承诺', re: new RegExp('(' + KW_GAIN + ')[^，。；;\\n<]{0,10}?\\d+(?:\\.\\d+)?\\s*(?:%|％|万|倍|元|个百分点)', 'g'), negatable: false },
    { type: '百分比回报承诺', re: new RegExp('\\d+(?:\\.\\d+)?\\s*(?:%|％)[^，。；;\\n<]{0,6}(?:' + KW_GAIN + ')', 'g'), negatable: false },
    { type: '百分比回报承诺', re: /(?:提升|提高|节省|节约|降低|减少|增长|降本|提效|增效|增收)[^，。；;\n<]{0,6}?(?:百分之[零一二三四五六七八九十百\d]+|[一二三四五六七八九两半]成|[一二两三四五六七八九十]+倍)/g, negatable: false },
    { type: '回本 / ROI 承诺', re: /ROI|roi|投资回报率|回本|回收期|收回成本|翻倍|倍增|稳赚|躺赚/g, negatable: true },
    { type: '收益保证表述', re: /(?:保证|确保|承诺|担保|包你|必然|一定能)[^，。；;\n<]{0,6}(?:收益|盈利|回报|增收|降本|节省|提效|增效|赚钱|利润)/g, negatable: true }
  ];
  var PRIVACY_PATTERNS = [
    { type: '身份证号', re: /(?:^|[^\d.])([1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])\d{2}\d{3}[\dXx])(?!\d)/g, mask: '[已脱敏证件号]' },
    { type: '银行卡号', re: /(?:^|[^\d.])(\d{16,19})(?![\dXx])/g, mask: '[已脱敏卡号]' },
    { type: '手机号', re: /(?:^|[^\d.])(1[3-9]\d{9})(?!\d)/g, mask: '[已脱敏手机号]' },
    { type: '固定电话', re: /(?:^|[^\d.])(0\d{2,3}-\d{7,8})(?!\d)/g, mask: '[已脱敏电话]' },
    { type: '电子邮箱', re: /([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g, mask: '[已脱敏邮箱]' },
    { type: '统一社会信用代码', re: /(?:^|[^0-9A-Z])([0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10})(?![0-9A-Z])/g, mask: '[已脱敏信用代码]' }
  ];
  var NEGATION = /(?:不|没|无|未|禁|零|拒|勿|免|非|严禁|不得|不作|不做|不写|不输出|不承诺)/;
  var PROMISE_MASK = '[已移除承诺性表述·以试点实测为准]';

  function scanRedline(text, opts) {
    opts = opts || {};
    text = String(text == null ? '' : text);
    var promises = [], privacy = [];
    PROMISE_PATTERNS.forEach(function (p) {
      p.re.lastIndex = 0;
      var m;
      while ((m = p.re.exec(text))) {
        if (!m[0]) { p.re.lastIndex++; continue; }
        // 否定豁免只看同一分句（最多回看 20 字），如“不写任何收益、节省或回本数字”
        var before = text.slice(Math.max(0, m.index - 20), m.index).split(/[。；;\n，,！!？?]/).pop();
        if (p.negatable && !opts.strict && NEGATION.test(before)) continue;
        promises.push({ type: p.type, text: m[0], index: m.index });
      }
    });
    PRIVACY_PATTERNS.forEach(function (p) {
      p.re.lastIndex = 0;
      var m;
      while ((m = p.re.exec(text))) {
        var v = m[1] || m[0];
        if (privacy.some(function (x) { return x.value === v; })) continue;
        privacy.push({ type: p.type, value: v, index: m.index });
      }
    });
    return { ok: !promises.length && !privacy.length, promises: promises, privacy: privacy };
  }

  /* 用户输入合规化：隐私字段脱敏、收益承诺表述替换为占位符（严格模式，不做否定豁免） */
  function sanitizeText(str) {
    var text = String(str == null ? '' : str);
    var hits = [];
    for (var pass = 0; pass < 3; pass++) {
      var before = hits.length;
      text = sanitizeOnce(text, hits);
      if (hits.length === before) break;
    }
    return { text: text, hits: hits };
  }
  function sanitizeOnce(text, hits) {
    PRIVACY_PATTERNS.forEach(function (p) {
      p.re.lastIndex = 0;
      text = text.replace(p.re, function (all, v) {
        hits.push({ kind: 'privacy', type: p.type });
        return all.slice(0, all.length - v.length) + p.mask;
      });
    });
    PROMISE_PATTERNS.forEach(function (p) {
      p.re.lastIndex = 0;
      text = text.replace(p.re, function () { hits.push({ kind: 'promise', type: p.type }); return PROMISE_MASK; });
    });
    return text;
  }

  var FIELD_LABEL = { name: '企业名称', industryText: '行业补充', painNote: '补充描述' };
  function inspectInput(raw) {
    raw = raw || {};
    var c = raw.company || {};
    var fields = { name: c.name, industryText: c.industryText, painNote: raw.painNote };
    var warnings = [];
    Object.keys(fields).forEach(function (k) {
      var r = sanitizeText(fields[k]);
      var pr = r.hits.filter(function (h) { return h.kind === 'promise'; }).length;
      var pv = r.hits.filter(function (h) { return h.kind === 'privacy'; });
      if (pr) warnings.push({ field: k, kind: 'promise', count: pr, text: FIELD_LABEL[k] + '中检测到 ' + pr + ' 处收益 / 回报承诺表述，已替换为“以试点实测为准”占位。' });
      if (pv.length) warnings.push({ field: k, kind: 'privacy', count: pv.length, text: FIELD_LABEL[k] + '中检测到 ' + uniq(pv.map(function (h) { return h.type; })).join('、') + '，已自动脱敏。' });
    });
    return warnings;
  }

  function findPromise(text) { var r = scanRedline(text); return r.promises.length ? r.promises[0].text : null; }

  /* ---------- 中文自由修改：一句话改行业 / 规模 / 数据 / 痛点 / 预算 / 内控 / 上线 / 人员 ---------- */
  function applyEdit(raw, text) {
    var a = clone(raw || {});
    text = String(text || '').trim();
    var changed = [];
    if (!text) return { answers: a, changed: changed };
    a.company = a.company || {};
    var ind = detectIndustry(text);
    if (ind === 'other') {
      var hit = D.INDUSTRIES.filter(function (x) { return x.id !== 'other' && text.indexOf(x.label.split(/[ /（]/)[0]) >= 0; })[0];
      if (hit) ind = hit.id;
    }
    if (ind !== 'other' && ind !== a.company.industry) { a.company.industry = ind; changed.push('行业'); }
    var mN = /(?<!\d)(\d{1,5})\s*(?:多|余|来|左右)?\s*(?:[个名位]\s*(?:员工|店员|伙计|同事|职员|人(?!民币|天|时|次|工|月|负责|专门|做|管|在做))|名同事|名职员|员工|店员|人(?!民币|天|时|次|工|月|负责|专门|做|管|在做))/.exec(text.normalize('NFKC'));
    var size = null;
    if (mN && Number(mN[1]) > 0) { var n = Number(mN[1]); size = n <= 20 ? 'xs' : n <= 100 ? 's' : n <= 300 ? 'm' : 'l'; }
    else if (/十几个?人|小团队|夫妻店/.test(text)) size = 'xs';
    else if (/上千人|几百人/.test(text)) size = 'l';
    if (size && size !== a.size) { a.size = size; changed.push('规模'); }
    var data = null;
    if (/接口|API|api|数仓|数据仓库|中台/.test(text)) data = 'api';
    else if (/系统里|能导出|可导出|系统可导出/.test(text)) data = 'system';
    else if (/纸质|手写|纸上|口头/.test(text)) data = 'paper';
    else if (/Excel|excel|表格|聊天记录/.test(text)) data = 'excel';
    if (data && data !== a.data) { a.data = data; changed.push('数据成熟度'); }
    var pains = [];
    D.PAINS.forEach(function (p) {
      var best = -1;
      p.kw.forEach(function (k) { var i = text.indexOf(k); if (i >= 0 && (best < 0 || i < best)) best = i; });
      if (best >= 0) pains.push({ id: p.id, i: best });
    });
    if (pains.length) {
      pains.sort(function (x, y) { return x.i - y.i; });
      var ids = pains.slice(0, 3).map(function (x) { return x.id; });
      if (JSON.stringify(ids) !== JSON.stringify(a.pains || [])) { a.pains = ids; changed.push('核心痛点'); }
    }
    var budget = null;
    if (/5\s*万(?:元)?(?:以内|以下)|不到\s*5\s*万/.test(text)) budget = { tier: 'b1', custom: null };
    else if (/5\s*[-–到~至]\s*15\s*万/.test(text)) budget = { tier: 'b2', custom: null };
    else if (/15\s*[-–到~至]\s*40\s*万/.test(text)) budget = { tier: 'b3', custom: null };
    else if (/40\s*万(?:元)?以上/.test(text)) budget = { tier: 'b4', custom: null };
    else {
      var mB = /(\d+(?:\.\d+)?)\s*万/.exec(text);
      if (mB && Number(mB[1]) > 0 && Number(mB[1]) < 100000) budget = { tier: null, custom: Math.round(Number(mB[1]) * 10) / 10 };
    }
    if (budget && JSON.stringify(budget) !== JSON.stringify(a.budget || null)) { a.budget = budget; changed.push('预算区间'); }
    var comp = null;
    if (/私有化|本地部署|不出公司|不能出公司|内网/.test(text)) comp = 'private';
    else if (/脱敏/.test(text)) comp = 'mask';
    else if (/云端|上云|公有云|SaaS/.test(text)) comp = 'cloud';
    if (comp && comp !== a.compliance) { a.compliance = comp; changed.push('内控要求'); }
    var tl = null;
    if (/(?:^|[^首前])(?:1\s*个?月|一个月)|尽快|两周|三周/.test(text)) tl = 't1';
    else if (/(?:^|[^首前])(?:3\s*个?月|三个月)|季度/.test(text)) tl = 't3';
    else if (/半年|6\s*个?月|六个月/.test(text)) tl = 't6';
    if (tl && tl !== a.timeline) { a.timeline = tl; changed.push('上线预期'); }
    var team = null;
    if (/没有?\s*(?:专人|专职|IT|it)|无\s*(?:IT|it|专人)/.test(text)) team = 'none';
    else if (/兼职/.test(text)) team = 'part';
    else if (/专职|IT\s*团队|数字化团队|信息部/.test(text)) team = 'team';
    if (team && team !== a.team) { a.team = team; changed.push('运维人员'); }
    return { answers: a, changed: changed };
  }

  /* ---------- 存档摘要（跨案例对比用） ---------- */
  function summarize(r) {
    return {
      id: r.meta.id,
      date: r.meta.date,
      sample: !!r.meta.sample,
      company: r.company.name,
      industryLabel: r.company.industryLabel,
      sizeLabel: r.company.sizeLabel,
      overall: r.readiness.overall,
      stage: r.readiness.stage,
      dims: r.readiness.dims.map(function (d) { return { key: d.key, label: d.label, score: d.score }; }),
      totalLo: r.totals.totalLo, totalHi: r.totals.totalHi,
      budgetMax: r.budget.max, budgetLabel: r.budget.label,
      phases: r.plan.phases.length,
      firstPhaseLo: r.plan.phases[0].lo, firstPhaseHi: r.plan.phases[0].hi,
      firstLaunchLo: r.timeline.firstLaunchLo, firstLaunchHi: r.timeline.firstLaunchHi,
      totalWeeks: r.plan.totalWeeks,
      agents: r.agents.map(function (ag) { return { name: ag.name, weeksLo: ag.cost.schedule.totalWeeksLo, weeksHi: ag.cost.schedule.totalWeeksHi, buildLo: ag.cost.buildLo, buildHi: ag.cost.buildHi }; }),
      answers: clone(r.answers)
    };
  }

  /* ---------- 价格口径一致性审计（防止虚报 / 计算漂移） ---------- */
  function auditPricing(r) {
    var issues = [];
    function eq(a, b, what) { if (!(isFinite(a) && isFinite(b) && Math.abs(a - b) < 0.01)) issues.push(what + '：' + a + ' ≠ ' + b); }
    var rt = r.rates;
    r.agents.forEach(function (ag) {
      var p = ag.cost.pricing, sc = ag.cost.schedule;
      var fLo = p.baseDaysLo, fHi = p.baseDaysHi;
      p.factors.forEach(function (f) { fLo += f.lo; fHi += f.hi; });
      eq(fLo, p.adjDaysLo, ag.name + ' 人天下限');
      eq(fHi, p.adjDaysHi, ag.name + ' 人天上限');
      var lab = { lo: 0, hi: 0 };
      ag.cost.lines.forEach(function (l) {
        var role = rt.roles[l.role];
        if (l.rateLo !== role.lo || l.rateHi !== role.hi) issues.push(ag.name + ' 单价偏离单价表：' + l.name);
        if (l.lo > l.hi) issues.push(ag.name + ' 人天下限高于上限：' + l.name);
        if (!l.pm) { lab.lo += l.costLo; lab.hi += l.costHi; }
      });
      eq(lab.lo, p.laborLo, ag.name + ' 人工费下限'); eq(lab.hi, p.laborHi, ag.name + ' 人工费上限');
      eq(p.laborLo + p.pmLo, p.buildLo, ag.name + ' 建设费下限'); eq(p.laborHi + p.pmHi, p.buildHi, ag.name + ' 建设费上限');
      eq(p.buildLo * (1 + p.contingencyRate / 100) + p.opsYearLo, p.firstYearLo, ag.name + ' 首年下限');
      eq(p.buildHi * (1 + p.contingencyRate / 100) + p.opsYearHi, p.firstYearHi, ag.name + ' 首年上限');
      if (p.buildLo > p.buildHi) issues.push(ag.name + ' 建设费下限高于上限');
      var wLo = 0, wHi = 0;
      sc.stages.forEach(function (x) { wLo += x.weeksLo; wHi += x.weeksHi; if (x.weeksLo > x.weeksHi) issues.push(ag.name + ' ' + x.label + ' 周数下限高于上限'); });
      eq(wLo, sc.totalWeeksLo, ag.name + ' 阶段周数下限'); eq(wHi, sc.totalWeeksHi, ag.name + ' 阶段周数上限');
      eq(sc.totalWeeksLo, ag.cost.weeks.lo + sc.pilotWeeks, ag.name + ' 总周数下限');
    });
    var t = r.totals;
    eq(t.buildLo + t.contLo + t.opsLo, t.totalLo, '首年总投入下限');
    eq(t.buildHi + t.contHi + t.opsHi, t.totalHi, '首年总投入上限');
    eq(r.plan.phases.reduce(function (s, p) { return s + p.lo; }, 0), t.totalLo, '分期合计下限');
    eq(r.plan.phases.reduce(function (s, p) { return s + p.hi; }, 0), t.totalHi, '分期合计上限');
    return { ok: !issues.length, issues: issues };
  }

  var api = {
    VERSION: VERSION,
    data: D,
    byId: byId,
    money: money, wan: wan, wanRange: wanRange, moneyRange: moneyRange, rangeStr: rangeStr, dayStr: dayStr,
    detectIndustry: detectIndustry, detectPains: detectPains,
    isAnswered: isAnswered, firstUnanswered: firstUnanswered, answeredCount: answeredCount,
    normalize: normalize, painOptions: painOptions, painList: painList,
    scoreTemplates: scoreTemplates, pickThree: pickThree,
    mergeRates: mergeRates, diagnose: diagnose,
    questionTitle: questionTitle, answerText: answerText, ack: ack,
    findPromise: findPromise, budgetMax: budgetMax,
    scanRedline: scanRedline, sanitizeText: sanitizeText, inspectInput: inspectInput,
    applyEdit: applyEdit, summarize: summarize, auditPricing: auditPricing,
    STAGES: STAGES, ESTIMATE_BASIS: ESTIMATE_BASIS, PROMISE_MASK: PROMISE_MASK
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiagEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
