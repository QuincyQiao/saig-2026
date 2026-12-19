import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createAppServer } from '../server.mjs';

const require = createRequire(import.meta.url);
const E = require('../public/assets/engine.js');

test('SAIG #31 共享工作网关 POST /work/31 核心诊断报告定制、对话初诊、多轮追问、禁收益承诺过滤与离线回退', async (t) => {
  const saved = {
    SAIG_AI_SOCKET: process.env.SAIG_AI_SOCKET,
    SAIG_AI_WORK_URL: process.env.SAIG_AI_WORK_URL,
    SAIG_AI_OFFLINE: process.env.SAIG_AI_OFFLINE
  };
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_WORK_URL;
  delete process.env.SAIG_AI_OFFLINE;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig31-work-'));
  const seen = [];

  const mockWork = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push({ url: req.url, body });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (body.action === 'deep_diagnosis') {
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: 'deep_diagnosis',
        data: {
          summary: '长江口腔连锁诊所核心卡点在于复诊随访分散在微信群、耗材申领缺少标准台账，建议先从复诊提醒与耗材申领双单点轻试点切入，预计提升45%复购率（测试过滤）。',
          painAnalysis: [
            { pain: '复诊随访靠微信群人肉翻找', rootCause: '患者预约与病历摘要未打通随访提醒清单', impact: '正畸与种植复诊易遗漏，护士重复核对耗时长' },
            { pain: '耗材申领无统一盘点口径', rootCause: '各诊室口头报单，库管手工汇总易漏项', impact: '高峰期易临时缺料或重复采买' }
          ],
          bottleneckRanking: [
            { rank: 1, bottleneck: '复诊随访标准表单与脱敏规则', priority: 'P0', reason: '高频刚需且直接影响前台与护士每日协同' },
            { rank: 2, bottleneck: '耗材编码与领用审批轻量电子化', priority: 'P1', reason: '统一编码后即可接入智能补货提醒' },
            { rank: 3, bottleneck: '跨院区排班与知识沉淀', priority: 'P2', reason: '待前两项跑通后二期扩展' }
          ],
          pilotPath: [
            { step: 1, phase: '第1周·台账脱敏与样例整理', target: '1家旗舰院区正畸复诊清单（30例脱敏样例）', action: '梳理随访话术与患者称呼脱敏字段，禁用真实病历直连外网', owner: '院区运营主管 + 护士长复核', acceptance: '30例历史随访清单字段完整且零敏感信息外泄' },
            { step: 2, phase: '第2-3周·单点智能体试运行', target: '前台客服与库管领料入口', action: '上线复诊提醒草稿助手与耗材申领汇总助手，实行人工确认后发出', owner: '前台组长 + 兼职IT复核', acceptance: '每日随访草稿确认步骤不超过3步，耗材单错漏项清零' },
            { step: 3, phase: '第4周·复盘定标再扩院区', target: '其余分院复刻评估', action: '对比试运行前后的错漏记录与团队操作负担，决定二期是否扩至全部门店', owner: '诊所负责人审批验收', acceptance: '形成书面复盘表与 SOP 更新记录' }
          ],
          agentCustomizations: [
            { idx: 0, oneLine: '面向口腔诊所的脱敏复诊提醒草稿助手，护士长一键核对确认。', tailoredNote: '患者病历与手机号留在院内系统，仅以脱敏复诊节点生成提醒草稿。', acceptance: ['30例脱敏复诊样例回测准确率达标'] }
          ],
          decision: 'HYBRID_LOW_CODE',
          verdict_label: '先做脱敏复诊与耗材轻试点，分期扩院区',
          confidence: 0.93,
          reasoning: '诊所业务痛点明确但团队无专职研发，且涉及患者隐私合规，适合用低代码轻量入口先在单院区验证复诊与耗材流程，再决定全连锁推广。',
          evidence: ['复诊随访与耗材申领高度重复且流程清晰', '医疗场景须严格脱敏，暂不宜一步上重型定制系统'],
          risk_flags: ['patient_privacy_mask_required'],
          suggested_action: '先选1家旗舰院区整理30例脱敏复诊样例，2周内完成轻量试点验收',
          needs_human_review: false
        }
      }));
      return;
    }

    if (body.action === 'chat_analyze') {
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: 'chat_analyze',
        data: {
          decision: 'HYBRID_LOW_CODE',
          verdict_label: '已识别口腔诊所痛点，建议轻量化分期试点',
          confidence: 0.9,
          reasoning: '您描述的42人连锁口腔诊所核心卡点在复诊随访与耗材群内报单，具备轻量 AI 助手切入基础，建议先补齐合规边界与预算。',
          evidence: ['42人团队规模清晰', '复诊随访与耗材申领为高频重复场景'],
          risk_flags: ['missing_compliance_detail'],
          suggested_action: '请确认患者数据脱敏要求与预期试点预算，即可生成完整3步试点报告',
          painHighlights: ['复诊随访靠微信群手工翻找', '耗材申领缺少电子汇总'],
          followupQuestions: ['诊所是否要求患者病历完全不出内网？', '首期希望先从单院区还是全院区试跑？'],
          needs_human_review: false
        }
      }));
      return;
    }

    // chat_followup（故意夹带“节省35%人力”，验证后端强过滤收益承诺）
    res.end(JSON.stringify({
      ok: true,
      model: 'deepseek-flash',
      action: 'chat_followup',
      data: {
        verdict_label: '零专职维护的轻量知识更新机制建议',
        reasoning: '护士长不必从零编写知识库：每周五花15分钟把微信群里反复被问的5条复诊/术后注意事项转发给前台组长，由前台按固定三列清单补充到共享表格即可；预计能节省35%沟通时间并减少漏复诊。',
        evidence: [
          '采用「问题—标准答复—适用科室」三列轻量维护表，零代码门槛',
          '由前台组长负责周更、护士长仅做5分钟抽检签字，不增加临床负担',
          '所有发给患者的随访提醒必须经人工确认后发出'
        ],
        risk_flags: ['avoid_clinical_diagnosis_by_ai'],
        suggested_action: '本周先整理高频10条术后注意事项作为首批试跑样本',
        confidence: 0.92
      }
    }));
  });

  await new Promise((resolve) => mockWork.listen(0, '127.0.0.1', resolve));
  process.env.SAIG_AI_WORK_URL = `http://127.0.0.1:${mockWork.address().port}`;

  const server = createAppServer({ dataDir: tmpDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => mockWork.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  // 1. /api/chat/analyze 触发 POST /work/31
  const chatRes = await fetch(`${baseUrl}/api/chat/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: '我们是长江口腔连锁诊所，42名医护和前台，患者复诊随访和耗材申领全靠微信群接龙，没有专职IT，预算10万元',
      missingDims: ['compliance'],
      hitCount: 5
    })
  }).then((r) => r.json());
  assert.equal(chatRes.ok, true);
  assert.equal(chatRes.model_source, 'deepseek-flash');
  assert.ok(chatRes.painHighlights.length >= 2);
  assert.ok(chatRes.followupQuestions.length >= 1);
  assert.equal(seen[0].url, '/work/31');
  assert.equal(seen[0].body.action, 'chat_analyze');
  assert.equal(E.findPromise(JSON.stringify(chatRes)), null);

  // 2. /api/diagnose 触发 POST /work/31，返回定制核心诊断报告（痛点拆解/瓶颈排序/3步试点路径）且过滤收益承诺
  const diagRes = await fetch(`${baseUrl}/api/diagnose`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      answers: {
        company: { name: '长江口腔连锁诊所（虚构）', industry: 'service' },
        size: 's',
        pains: ['cs', 'ops'],
        painNote: '患者复诊随访和诊室耗材申领全靠微信群接龙，容易漏单',
        systems: ['wechat', 'excel'],
        data: 'excel',
        team: 'part',
        aiUse: 'personal',
        budget: { tier: null, custom: 10 },
        timeline: 't3',
        compliance: 'mask'
      }
    })
  }).then((r) => r.json());
  assert.equal(diagRes.ok, true);
  assert.equal(diagRes.aiVerdict.model_source, 'deepseek-flash');
  assert.equal(diagRes.result.aiReport?.usedAi, true);
  assert.equal(diagRes.result.aiReport?.pilotPath?.length, 3);
  assert.ok(diagRes.result.aiReport.painAnalysis.length >= 2);
  assert.ok(diagRes.result.aiReport.bottleneckRanking.length >= 3);
  assert.match(diagRes.result.summary, /长江口腔连锁诊所/);
  assert.match(diagRes.result.agents[0].oneLine, /口腔诊所/);
  assert.equal(E.findPromise(JSON.stringify(diagRes.result)), null, '诊断报告严禁残留收益百分比承诺');
  assert.equal(E.findPromise(JSON.stringify(diagRes.aiVerdict)), null);
  assert.ok(seen.some((s) => s.url === '/work/31' && s.body.action === 'deep_diagnosis'));

  // 3. /api/chat/followup 触发 POST /work/31，返回针对追问的定制回答并严格过滤“节省35%”
  const qaRes = await fetch(`${baseUrl}/api/chat/followup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: '护士长平时很忙没空维护知识库怎么办？',
      recordId: diagRes.record.id
    })
  }).then((r) => r.json());
  assert.equal(qaRes.ok, true);
  assert.equal(qaRes.model_source, 'deepseek-flash');
  assert.match(qaRes.reasoning, /护士长|前台/);
  assert.equal(E.findPromise(JSON.stringify(qaRes)), null, '追问回答必须过滤掉任何收益百分比承诺');
  assert.ok(seen.some((s) => s.url === '/work/31' && s.body.action === 'chat_followup'));

  // 4. 离线平滑回退本地推理与本地追问
  process.env.SAIG_AI_OFFLINE = '1';
  const offQa = await fetch(`${baseUrl}/api/chat/followup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: '首期怎么验收？',
      recordId: diagRes.record.id
    })
  }).then((r) => r.json());
  assert.equal(offQa.ok, true);
  assert.equal(offQa.model_source, 'local-reasoning-engine');
  assert.equal(E.findPromise(JSON.stringify(offQa)), null);
});
