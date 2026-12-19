// 生产级验收：≤10 问闭环、确定性重算、工期与价格拆解一致性、红线全覆盖、导出完整性与离线独立打开
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(root, 'assets/engine.js'));
const R = require(path.join(root, 'assets/report.js'));
const D = E.data;
const DATE = D.SAMPLE_DATE;
const diag = (ans, o = {}) => E.diagnose(ans, { date: DATE, ...o });

/* 确定性伪随机，保证随机组合可复现 */
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0; return s / 4294967296; }; }
const pick = (r, list) => list[Math.floor(r() * list.length)];

const BAD_NAMES = ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', "javascript:alert('x')", '<svg onload=alert(1)>', '演示厂</title><iframe src=//evil>'];
const BAD_NOTES = [
  '希望保证 ROI 300%，节省 50 万成本',
  '上线后效率提升三成，3 个月回本',
  '销售额增长 25%，联系人 13812345678',
  '老板邮箱 boss@example.com，身份证 420102199001011234',
  '确保收益翻倍，人效提高 40%',
  '对接人电话 027-87654321，银行卡 6222020200112233445'
];

function randomAnswers(r, k) {
  const ind = pick(r, D.INDUSTRIES).id;
  const pains = [];
  while (pains.length < 1 + Math.floor(r() * 3)) { const p = pick(r, D.PAINS).id; if (!pains.includes(p)) pains.push(p); }
  const budget = r() < 0.25 ? { tier: null, custom: Math.round((1 + r() * 120) * 10) / 10 } : { tier: pick(r, D.BUDGETS).id, custom: null };
  return {
    company: { name: r() < 0.4 ? pick(r, BAD_NAMES) : '随机演示企业' + k, industry: ind, industryText: r() < 0.2 ? pick(r, BAD_NOTES) : '' },
    size: pick(r, D.SIZES).id,
    pains,
    painNote: r() < 0.6 ? pick(r, BAD_NOTES) : '',
    systems: [pick(r, D.SYSTEMS).id, pick(r, D.SYSTEMS).id],
    data: pick(r, D.DATA_LEVELS).id,
    team: pick(r, D.TEAMS).id,
    aiUse: pick(r, D.AI_USE).id,
    budget,
    timeline: pick(r, D.TIMELINES).id,
    compliance: pick(r, D.COMPLIANCE).id
  };
}

function assertClean(label, text) {
  const s = E.scanRedline(text);
  assert.deepEqual(s.promises.map(x => x.text), [], label + ' 出现收益承诺');
  assert.deepEqual(s.privacy.map(x => x.type), [], label + ' 出现隐私字段');
}

function assertOfflineDoc(label, html) {
  assert.ok(html.startsWith('<!DOCTYPE html>'), label + ' 不是完整 HTML');
  assert.ok(/<meta charset="utf-8">/.test(html) && /<style>/.test(html) && html.trim().endsWith('</html>'));
  assert.ok(!/<script/i.test(html), label + ' 含 script');
  assert.ok(!/<(link|iframe|img|object|embed)\b/i.test(html), label + ' 含外部资源标签');
  assert.ok(!/<[^>]*\s(src|href)\s*=\s*["']?\s*(https?:|\/\/|javascript:)/i.test(html), label + ' 含外链');
  assert.ok(!/<[^>]*\son(?!click="window\.print\(\)")[a-z]+\s*=/i.test(html), label + ' 含事件注入');
  assert.equal((html.match(/onclick=/g) || []).length, 1, label + ' 只允许打印按钮');
  assert.ok(R.auditHtml(html).ok, label + ' ' + R.auditHtml(html).issues.join(';'));
  assert.ok(!/undefined|NaN|\[object Object\]/.test(html), label + ' 含未定义值');
}

test('≤10 个引导式问题完成对话闭环并出报告', () => {
  assert.ok(D.QUESTIONS.length <= 10 && D.QUESTIONS.length >= 8);
  const ids = D.QUESTIONS.map(q => q.id);
  for (const k of ['company', 'size', 'pains', 'data', 'budget', 'compliance']) assert.ok(ids.includes(k), '缺少问题 ' + k);
  for (const s of D.SAMPLES) {
    const a = {};
    for (const [i, q] of D.QUESTIONS.entries()) {
      assert.ok(q.title && q.hint, '问题缺少引导语');
      assert.ok(E.questionTitle(q, a).length > 4);
      assert.equal(E.firstUnanswered(a), i);
      a[q.id] = structuredClone(s.answers[q.id]);
      if (q.id === 'pains') a.painNote = s.answers.painNote;
      assert.ok(E.answerText(q.id, a).length > 0, q.id + ' 无回显');
      assert.ok(E.ack(q.id, a).length > 0, q.id + ' 无顾问回应');
      assert.equal(E.answeredCount(a), i + 1);
    }
    assert.equal(E.firstUnanswered(a), -1);
    const r = diag(a, { elapsedSec: 600 });
    assert.equal(r.agents.length, 3);
    assert.equal(new Set(r.agents.map(x => x.tplId)).size, 3);
    assert.equal(new Set(r.agents.map(x => x.cat)).size >= 2, true, '三项建议应差异化');
    assert.ok(r.meta.elapsedSec <= 20 * 60);
    assert.ok(R.renderDocument(r).includes('10 分 0 秒'));
  }
});

test('修改行业 / 规模 / 数据 / 痛点 / 预算 / 内控后确定性重算三项建议与价格区间', () => {
  const base = D.SAMPLES[0].answers;
  const r1 = diag(base), r2 = diag(structuredClone(base));
  assert.deepEqual(r1, r2, '同一输入必须得到同一结果');
  assert.equal(R.renderDocument(r1), R.renderDocument(r2));

  const ind = diag({ ...base, company: { ...base.company, industry: 'retail' }, pains: ['forecast', 'review', 'marketing'] });
  assert.notDeepEqual(ind.agents.map(x => x.tplId), r1.agents.map(x => x.tplId));
  assert.equal(ind.agents.length, 3);

  const big = diag({ ...base, size: 'l' });
  assert.ok(big.totals.totalHi > r1.totals.totalHi, '规模放大后运行量与人天应增加');
  assert.ok(big.agents.every(a => a.applied.includes('R16')));

  const paper = diag({ ...base, data: 'paper' });
  assert.ok(paper.agents.every(a => a.cost.pricing.factors.some(f => f.rule === 'R06')));
  assert.ok(paper.totals.buildHi > r1.totals.buildHi);

  const priv = diag({ ...base, compliance: 'private' });
  assert.ok(priv.common.serverMonthHi > 0 && priv.agents.every(a => a.cost.yearHi === 0));

  const low = diag({ ...base, budget: { tier: null, custom: 6 } });
  assert.deepEqual(low.agents.map(a => a.cost.buildHi), r1.agents.map(a => a.cost.buildHi), '预算只影响分期，不改单项价格');
  assert.ok(low.plan.phases.length > r1.plan.phases.length || low.plan.phases[0].hiOver);

  // 中文一句话修改
  const ed = E.applyEdit(base, '改成零售连锁，60 人，数据在纸上，主要是订货备货和差评，预算 8 万，须私有化部署');
  for (const f of ['行业', '规模', '数据成熟度', '核心痛点', '预算区间', '内控要求']) assert.ok(ed.changed.includes(f), '未识别 ' + f);
  assert.equal(ed.answers.company.industry, 'retail');
  assert.equal(ed.answers.size, 's');
  assert.equal(ed.answers.data, 'paper');
  assert.deepEqual(ed.answers.budget, { tier: null, custom: 8 });
  assert.equal(ed.answers.compliance, 'private');
  assert.deepEqual(ed.answers.pains.slice(0, 2), ['forecast', 'review']);
  const re1 = diag(ed.answers), re2 = diag(E.applyEdit(base, '改成零售连锁，60 人，数据在纸上，主要是订货备货和差评，预算 8 万，须私有化部署').answers);
  assert.deepEqual(re1, re2);
  assert.notEqual(re1.meta.id, r1.meta.id);
  assert.deepEqual(E.applyEdit(base, '你好').changed, []);
  assert.equal(E.applyEdit(base, '首 3 个月由我们自己运维').answers.timeline, base.timeline, '“首 3 个月”不应误改上线预期');
});

test('工期分解与人天价格拆解数学一致（全组合）', () => {
  const rt = D.DEFAULT_RATES;
  const minRate = Math.min(...Object.values(rt.roles).map(x => x.lo)), maxRate = Math.max(...Object.values(rt.roles).map(x => x.hi));
  let n = 0;
  for (const s of D.SAMPLES) for (const size of D.SIZES) for (const data of D.DATA_LEVELS) for (const team of D.TEAMS) for (const comp of D.COMPLIANCE) for (const b of D.BUDGETS) {
    const r = diag({ ...s.answers, size: size.id, data: data.id, team: team.id, compliance: comp.id, budget: { tier: b.id, custom: null } });
    const audit = E.auditPricing(r);
    assert.ok(audit.ok, audit.issues.join('；'));
    for (const ag of r.agents) {
      const p = ag.cost.pricing, sc = ag.cost.schedule;
      assert.equal(p.basis, '估算口径 · 供咨询立项参考');
      const fl = p.factors.reduce((v, f) => v + f.lo, p.baseDaysLo), fh = p.factors.reduce((v, f) => v + f.hi, p.baseDaysHi);
      assert.ok(Math.abs(fl - p.adjDaysLo) < 1e-6 && Math.abs(fh - p.adjDaysHi) < 1e-6);
      assert.ok(Math.abs(p.complexityLo - Math.round(p.adjDaysLo / p.baseDaysLo * 100) / 100) < 1e-9);
      assert.ok(p.complexityLo > 0.5 && p.complexityHi < 3, '复杂度系数越界');
      assert.ok(Math.abs(p.adjDaysLo + p.pmDaysLo - ag.cost.daysLo) < 1e-6);
      assert.ok(Math.abs(p.laborLo + p.pmLo - ag.cost.buildLo) < 0.01 && Math.abs(p.laborHi + p.pmHi - ag.cost.buildHi) < 0.01);
      assert.ok(Math.abs(p.buildHi * (1 + p.contingencyRate / 100) + p.opsYearHi - p.firstYearHi) < 0.01);
      assert.ok(p.perDayLo >= minRate && p.perDayHi <= maxRate, '综合人天单价不得超出单价表范围');
      assert.deepEqual(sc.stages.map(x => x.label), ['调研', '配置', '试点', '验收']);
      assert.equal(sc.stages.reduce((v, x) => v + x.weeksLo, 0), sc.totalWeeksLo);
      assert.equal(sc.stages.reduce((v, x) => v + x.weeksHi, 0), sc.totalWeeksHi);
      assert.equal(sc.totalWeeksLo, ag.cost.weeks.lo + 2);
      assert.equal(sc.totalWeeksHi, ag.cost.weeks.hi + 2);
      for (const x of sc.stages) { assert.ok(x.weeksLo <= x.weeksHi && x.weeksLo * 2 === Math.round(x.weeksLo * 2)); if (x.daysHi > 0) assert.ok(x.weeksHi > 0); }
      const stageDays = sc.stages.reduce((v, x) => v + x.daysLo, 0);
      assert.ok(Math.abs(stageDays + p.pmDaysLo - ag.cost.daysLo) < 1e-6, '阶段人天 + PM = 总人天');
      assert.ok(ag.cost.opsBoundary.included.length >= 3 && ag.cost.opsBoundary.excluded.length >= 3);
    }
    n++;
  }
  assert.equal(n, 3 * 4 * 4 * 3 * 3 * 4);
});

test('红线扫描器：识别承诺与隐私，放行否定式边界声明', () => {
  const bad = ['提升 30%', '节省 20 万元', '降本 15%', '人效提高40％', 'ROI 达到 200%', '保证 6 个月回本', '确保收益', '效率提升三成', '利润翻倍', '营收增长 2 倍', '30% 的成本节省', '投资回报率'];
  for (const t of bad) assert.ok(E.scanRedline('本方案' + t).promises.length > 0, '漏检：' + t);
  const ok = ['本报告不承诺任何收益、节省或增长数字', '不写 ROI 与回本周期', '严禁提前承诺固定收益数字', '风险预留 = 建设费 × 10%', '字段填写正确率不低于 95%', '项目管理按建设人天 10% 计', '增加 2–5 数据人天'];
  for (const t of ok) assert.ok(E.scanRedline(t).ok, '误报：' + t);
  const pv = E.scanRedline('电话 13912345678 邮箱 a@b.cn 证件 42010219900101123X');
  assert.deepEqual(pv.privacy.map(x => x.type).sort(), ['手机号', '电子邮箱', '身份证号'].sort());
  const s = E.sanitizeText('保证 ROI 300%，联系 13812345678');
  assert.ok(E.scanRedline(s.text).ok && s.hits.length >= 2);
  const w = E.inspectInput({ company: { name: '演示厂' }, painNote: '希望节省 30% 人力，电话 13812345678' });
  assert.deepEqual(w.map(x => x.kind).sort(), ['privacy', 'promise']);
  assert.ok(w.every(x => !/30%|13812345678/.test(x.text)), '提示文本不得回显原始承诺或隐私');
});

test('红线全覆盖：3 份样例 + 240 组随机组合零收益承诺 / 零百分比回报 / 零隐私 / 零 XSS', () => {
  for (const s of D.SAMPLES) {
    const r = diag(s.answers, { sample: true });
    const html = R.renderDocument(r);
    assertClean(s.short + ' HTML', R.stripTags(html));
    assertClean(s.short + ' MD', R.toMarkdown(r));
    assertClean(s.short + ' JSON', R.toJSON(r));
    assert.ok(R.selfCheck(r).passed);
    assert.ok(html.includes('红线自检') && html.includes('全部通过'));
  }
  const r = rng(20261218);
  let warned = 0;
  for (let k = 0; k < 240; k++) {
    const ans = randomAnswers(r, k);
    const res = diag(ans);
    const html = R.renderDocument(res), md = R.toMarkdown(res), json = R.toJSON(res);
    assertOfflineDoc('随机 #' + k, html);
    assertClean('随机 #' + k + ' HTML', R.stripTags(html));
    assertClean('随机 #' + k + ' MD', md);
    assertClean('随机 #' + k + ' JSON', json);
    assert.equal(E.findPromise(R.stripTags(html)), null);
    for (const bad of BAD_NAMES) {
      assert.ok(!html.includes(bad), '原样输出了注入载荷');
      assert.ok(!md.includes(bad.replace(/\|/g, '\\|')) || !/[<>]/.test(bad), 'MD 原样输出了注入载荷');
    }
    assert.ok(R.selfCheck(res).passed, '随机 #' + k + ' 自检未通过');
    if (res.inputWarnings.length) { warned++; assert.ok(html.includes('输入合规化')); }
    assert.equal(res.agents.length, 3);
  }
  assert.ok(warned > 50, '随机组合应覆盖输入合规化分支');
});

test('HTML / Markdown / JSON 导出完整，样例与引擎逐字节一致，可离线独立打开', () => {
  for (const s of D.SAMPLES) {
    const r = diag(s.answers, { sample: true });
    const html = R.renderDocument(r), md = R.toMarkdown(r), json = R.toJSON(r);
    const base = path.join(root, 'samples', s.file.replace(/\.html$/, ''));
    assert.equal(fs.readFileSync(base + '.html', 'utf8'), html, s.file + ' 与引擎不一致，请运行 node tools/samples.cjs');
    assert.equal(fs.readFileSync(base + '.md', 'utf8'), md);
    assert.equal(fs.readFileSync(base + '.json', 'utf8'), json);

    assertOfflineDoc(s.file, html);
    for (const h of ['一页摘要', '现状诊断', '三个可落地的智能体建议', '实施路线与分期', '价格汇总与复算', '诊断规则与边界', '红线自检']) assert.ok(html.includes(h), '缺少章节 ' + h);
    assert.ok(/@media print/.test(html) && /@page\{size:A4/.test(html), '缺少 A4 打印样式');
    assert.ok(html.includes('估算口径 · 供咨询立项参考'));
    assert.ok(html.includes(R.esc(s.answers.company.name)) && html.includes('虚构样例企业'));
    for (const ag of r.agents) {
      assert.ok(html.includes(R.esc(ag.name)) && md.includes(ag.name));
      for (const st of ['调研', '配置', '试点', '验收']) assert.ok(html.includes('<b>' + st + '</b>'));
    }
    assert.ok(html.includes('透明估价拆解') && html.includes('实施复杂度系数') && html.includes('运维边界'));
    assert.equal((html.match(/<section class="sec/g) || []).length, 7);

    for (const h of ['## 一、诊断摘要', '## 二、现状诊断', '## 三、三个可落地的智能体建议', '## 四、分期实施路线', '## 五、价格汇总', '## 六、诊断规则与边界', '## 七、红线自检']) assert.ok(md.includes(h), 'MD 缺少 ' + h);
    assert.ok(md.includes('估算口径 · 供咨询立项参考') && md.includes('**工期分解') && md.includes('**透明估价拆解**'));
    assert.ok(!/undefined|NaN/.test(md));

    const j = JSON.parse(json);
    assert.equal(j.schema, R.ARCHIVE_SCHEMA);
    assert.equal(j.estimateBasis, '估算口径 · 供咨询立项参考');
    assert.equal(j.agents.length, 3);
    for (const ag of j.agents) assert.ok(ag.schedule.stages.length === 4 && ag.pricing.factors && ag.opsBoundary.included.length);
    assert.equal(j.totals.totalLo, r.totals.totalLo);
    assert.equal(j.redline.passed, true);
    const back = diag(j.answers, { sample: true });
    assert.equal(back.meta.id, r.meta.id, 'JSON 档案可还原同一份诊断');
    assert.equal(R.renderDocument(back), html);
    assert.ok(/^AI转型诊断报告_.+_\d{4}-\d{2}-\d{2}\.html$/.test(R.fileName(r)));
  }
});

test('诊断存档摘要与跨案例对比（雷达 + 预算工期）', () => {
  const recs = D.SAMPLES.map(s => E.summarize(diag(s.answers, { sample: true })));
  assert.equal(new Set(recs.map(x => x.id)).size, 3);
  for (const rc of recs) {
    assert.equal(rc.dims.length, 5);
    assert.ok(rc.totalLo > 0 && rc.totalLo <= rc.totalHi && rc.budgetMax > 0 && rc.totalWeeks > 0);
    assert.equal(rc.agents.length, 3);
    assert.equal(diag(rc.answers, { sample: true }).meta.id, rc.id, '存档答案可还原');
  }
  const industries = new Set(recs.map(x => x.industryLabel));
  assert.equal(industries.size, 3, '3 家样例企业应来自不同行业');
  const html = R.renderCompare(recs);
  for (const rc of recs) assert.ok(html.includes(rc.company));
  assert.equal((html.match(/<polygon/g) || []).length, 4 + 3, '4 层网格 + 3 个企业多边形');
  assert.ok(html.includes('首年投入区间') && html.includes('首个上线 / 总排期') && html.includes('估算口径'));
  assertClean('对比视图', R.stripTags(html));
  const evil = { ...recs[0], company: '<img src=x onerror=alert(1)>' };
  assert.ok(!R.renderCompare([evil]).includes('<img'));
  assert.ok(R.renderCompare([]).includes('请先选择'));
});

test('前台结构：官网 AI 按钮挂载点、自动演示选择器、零外部依赖、一页说明', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const f of ['assets/data.js', 'assets/engine.js', 'assets/report.js', 'assets/app.js', 'assets/agent-simple.js', 'assets/style.css', 'assets/agent-simple.css']) {
    assert.ok(index.includes(f), 'index 未引用 ' + f);
    assert.ok(fs.existsSync(path.join(root, f)));
  }
  for (const id of ['id="home"', 'id="reset"', 'id="archive"', 'id="clear"', 'id="app"', 'value="yes"']) assert.ok(index.includes(id));
  const simple = fs.readFileSync(path.join(root, 'assets/agent-simple.js'), 'utf8');
  for (const c of ['saig-agents-list', 'saig-agent-title', 'saig-agent-desc', 'saig-mode-btn']) assert.ok(simple.includes(c), '缺少挂载类名 ' + c);
  const appJs = fs.readFileSync(path.join(root, 'assets/app.js'), 'utf8');
  for (const sel of ["id=\"company\"", 'data-opt', 'id="next"', 'id="report"', 'id="download"', 'id="exportMd"', 'id="exportJson"', 'id="print"', 'id="save"', 'data-tune', 'loadSamples', 'clearAll']) assert.ok(appJs.includes(sel), 'app 缺少 ' + sel);
  for (const f of fs.readdirSync(path.join(root, 'assets'))) {
    const t = fs.readFileSync(path.join(root, 'assets', f), 'utf8');
    assert.ok(!/(?:src|href)\s*=\s*["'](?:https?:)?\/\//i.test(t) && !/@import\s+url\(\s*["']?https?:/i.test(t) && !/fetch\(\s*["']https?:/.test(t), f + ' 含外部依赖');
  }
  assert.ok(!/https?:\/\//.test(index));
  const one = fs.readFileSync(path.join(root, '一页说明.md'), 'utf8');
  assert.ok(!/\/Users\/|\/Volumes\/|file:\/\/\//.test(one));
  assert.ok(one.split('\n').length <= 45 && one.length < 1500, '一页说明应可排入 A4 单页');
  assert.ok(E.scanRedline(one).ok, '一页说明不得含收益承诺');
});
