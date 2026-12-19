import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { judgeWithAI } from './ai-judge-client.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const require = createRequire(import.meta.url);
const E = require('../public/assets/engine.js');
const R = require('../public/assets/report.js');
const D = E.data;
const Metrics=require('../public/assets/metrics.js');
const Paper=require('../public/assets/dossier.js');
const hash=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
function fail(message,status=422){throw Object.assign(Error(message),{status})}
function safeText(text){
  return String(text||'').replace(/(?:deepseek|gemini|claude|gpt|qwen|astra|local-reasoning|byok)[\w.-]*/gi,'')
    .replace(/\d+(?:\.\d+)?\s*(?:ms\b|毫秒)|[a-f0-9]{48,}/gi,'').replace(/\s+/g,' ').trim()
}
function dedupe(list){return [...new Map(list.filter(Boolean).map(v=>[String(v).replace(/[\s，。！？、；]/g,''),v])).values()]}
function bounded(started,skip){const remaining=1320-(Date.now()-started);return {skipRemote:skip||remaining<50,timeoutMs:Math.max(1,remaining)}}
function sanitizeAnswers(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))fail('请按访谈问题逐项填写')
  const a=structuredClone(value)
  if(!a.company||typeof a.company.name!=='string'||!a.company.name.trim()||a.company.name.length>72)fail('请填写企业名称或代称（最多 72 字）')
  for(const k of ['name','industryText'])if(a.company[k])a.company[k]=sanitizeNoPromise(safeText(a.company[k]).slice(0,72))
  if(a.painNote)a.painNote=sanitizeNoPromise(safeText(a.painNote).slice(0,500))
  if(E.firstUnanswered(a)>=0)fail('请先完成第 '+(E.firstUnanswered(a)+1)+' 项访谈，再生成诊断')
  return a
}
function basis(result,answers,record) {
  const m=result.metrics
  const points=result.agents.map((ag,i)=>{
    const action=ag.workflow?.[0]?.text||ag.oneLine
    const acceptance=ag.acceptance?.[0]||ag.review
    return {step:i+1,phase:['界定试点','并行核对','复盘扩围'][i],target:ag.name,action,owner:ag.review[0],acceptance}
  })
  const actions=[]
  if(answers.data==='paper')actions.push('先给纸质业务单据补齐编号和日期，按原件复核录入结果。')
  if(!result.budget.fits)actions.push('预算上限低于首年整套投入上界，先单列「'+result.agents[0].name+'」试点清单。')
  if(answers.compliance==='private')actions.push('样本和处理记录留在企业内网，先验证权限隔离和导出记录。')
  if(m?.complete){
    const a=m.values
    if(a.before<=a.after)actions.push(a.process+'的单件人工用时没有下降，先复盘复核和返工步骤。')
    else if(!m.annualCost)actions.push('核实是否漏报部署、培训和每月维护费用，暂不计算回报率。')
    else if(m.balance<0)actions.push('按填报口径，'+a.process+'的年化工时价值不足以覆盖投入，先缩小试点范围。')
    else actions.push('将'+a.process+'按业务难度分组计时，对照每月 '+Metrics.format(a.volume)+' 件的基准量复查可转用工时。')
  }else actions.push('记录「'+result.agents[0].name+'」对应环节的月业务量、用时和复核成本，再评估投入。')
  result.pilotActions=dedupe(actions)
  if(!result.aiReport)result.aiReport={usedAi:false,pilotPath:points,bottleneckRanking:[],painAnalysis:[]}
  result.review={strict:!!record.strict,version:record.version,status:record.signOff?.status||'pending',
    operator:record.signOff?.operator||'',reason:record.signOff?.reason||'',date:record.signOff?.signedOffAt||null,
    decision:record.signOff?.finalDecision||record.aiVerdict.decision}
  result.evidence={source:record.sample?'虚构样例':'企业填报',date:record.createdAt,sha256:record.sha256}
}


const PROMISE_GLOBAL_RE = /(提升|提高|节省|节约|降低|减少|增长|增加|增收|回报|ROI|收益|降本|增效|保证|承诺|预计|实现)[^，。；\n<]{0,8}?\d+(\.\d+)?\s*(%|％|万|倍|元)/g;
const WEB_AI_SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}/gi;
const VALID_DIAG_DECISIONS = new Set(['RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE']);
const VALID_CHAT_DECISIONS = new Set(['NEED_ENTERPRISE_INFO', 'RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE']);

function safeForWorkAi(text, maxLen = 400) {
  return sanitizeNoPromise(String(text || ''))
    .replace(WEB_AI_SENSITIVE_RE, '[已隐去]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const DEEP_DIAGNOSIS_SCHEMA = {
  summary: '60至140字针对该企业自由描述与现状定制的核心诊断结论（严禁出现任何收益百分比、降本比例或回报金额数字）',
  painAnalysis: [
    { pain: '核心痛点名称', rootCause: '不超过45字的根因拆解', impact: '不超过36字的业务卡点说明' }
  ],
  bottleneckRanking: [
    { rank: 1, bottleneck: '瓶颈名称', priority: 'P0|P1|P2', reason: '不超过42字的排序依据' }
  ],
  pilotPath: [
    {
      step: 1,
      phase: '第1步阶段名',
      target: '切入岗位与业务样例',
      action: '具体执行步骤',
      owner: '牵头岗位与复核人',
      acceptance: '可验证业务验收标准（绝不写收益百分比或金额）'
    }
  ],
  agentCustomizations: [
    { idx: 0, oneLine: '结合该企业真实业务场景的一句话定位', tailoredNote: '不超过65字的落地注意要点', acceptance: ['1至2条定制验收标准'] }
  ],
  decision: 'RECOMMEND_AI_PILOT|FIX_SOP_FIRST|HYBRID_LOW_CODE',
  verdict_label: '不超过28字的中文裁决结论',
  confidence: '对当前结论的把握程度，0 到 1 的数值，证据不足时省略',
  reasoning: '不超过140字的核心判断依据',
  evidence: ['3至5条直指该企业现状的具体依据'],
  risk_flags: ['风险短标签'],
  suggested_action: '不超过70字的下一步实操建议',
  needs_human_review: false
};

const CHAT_ANALYZE_SCHEMA = {
  decision: 'NEED_ENTERPRISE_INFO|RECOMMEND_AI_PILOT|FIX_SOP_FIRST|HYBRID_LOW_CODE',
  verdict_label: '不超过28字的中文结论',
  confidence: '对当前结论的把握程度，0 到 1 的数值，证据不足时省略',
  reasoning: '不超过140字的针对性业务分析（严禁出现收益百分比或回报金额数字）',
  evidence: ['2至4条基于用户描述的判断依据'],
  risk_flags: ['风险标记数组'],
  suggested_action: '不超过70字的下一步引导或建议',
  painHighlights: ['1至3条从用户口述中提炼的业务痛点'],
  nextField: '从 missingDims 选一个最能影响方案的未填维度',
  suggestion: { field:'候选 options 的维度键', id:'该维度下的枚举键', source:'来自 text 的连续原文片段，无明确证据时留空' },
  followupQuestions: ['1至2个精准追问问题（针对缺失维度）'],
  needs_human_review: false
};

const CHAT_FOLLOWUP_SCHEMA = {
  verdict_label: '不超过28字的追问解答标题',
  reasoning: '80至220字针对企业当前诊断报告与老板追问的定制化解答（直击业务场景、给出岗位/样例/验收方式，严禁出现任何收益百分比、降本比例或回报金额数字）',
  evidence: ['3至5条可执行实操要点、岗位分工或复核依据'],
  risk_flags: ['0至3条实施风险提醒'],
  suggested_action: '不超过70字的下一步动作建议',
  confidence: '有依据才提供 0 到 1 的数值'
};

export function sanitizeNoPromise(text) {
  let out = String(text || '');
  out = out.replace(PROMISE_GLOBAL_RE, '改善作业协同体验（不承诺具体量化收益）');
  // 二次兜底校验，确保引擎 findPromise 绝不命中
  while (E.findPromise(out)) {
    const hit = E.findPromise(out);
    out = out.replace(hit, '优化业务流程（不承诺收益数字）');
  }
  return out;
}

export function sanitizeVerdict(verdict) {
  return {
    ...verdict,
    verdict_label: sanitizeNoPromise(verdict.verdict_label || '已完成企业 AI 转型裁决'),
    reasoning: sanitizeNoPromise(verdict.reasoning || ''),
    evidence: dedupe((verdict.evidence || []).map((x) => sanitizeNoPromise(safeText(x)))),
    risk_flags: (verdict.risk_flags || []).map((x) => sanitizeNoPromise(x)),
    suggested_action: sanitizeNoPromise(verdict.suggested_action || '')
  };
}

export function inferAnswersFromOralText(rawText) {
  return E.parseNaturalText(rawText).answers;
}

// 服务器仅允许模型给缺失的非金额字段提候选。原话需可回查，采用权留给填写人。
function interviewOptions(missing, answers) {
  return Object.fromEntries(D.QUESTIONS
    .filter(q => missing.includes(q.id) && !E.isAnswered(q.id, answers) && q.options && !['budget','compliance'].includes(q.id))
    .map(q => [q.id,Object.fromEntries(D[q.options].map(o=>[o.id,o.label]))]));
}

export function groundedSuggestion(data, options, text) {
  const s = data?.suggestion;
  if (!s || !Object.hasOwn(options,s.field) || !Object.hasOwn(options[s.field],s.id)) return null;
  const source = typeof s.source === 'string' ? s.source.trim() : '';
  if (source.length < 2 || source.length > 60 || !text.includes(source) ||
      /隐去|受访企业|没有|并非|并不是|已解决|不需要|没问题|不用/.test(source)) return null;
  return {field:s.field, id:s.id, label:options[s.field][s.id], source};
}

export function localDiagnosisReasoner({ input, context = {} }) {
  const oralText = typeof input === 'string' ? input : (input?.painNote || input?.text || '');
  const answers = (typeof input === 'object' && input?.answers) ? input.answers : (context.answers || inferAnswersFromOralText(oralText));
  const diag = context.diagResult || E.diagnose(answers);

  const isPaper = answers.data === 'paper';
  const noIt = answers.team === 'none';
  const hasBudget = E.isAnswered('budget', answers);
  const missing = D.QUESTIONS.filter(q=>!E.isAnswered(q.id,answers)).map(q=>q.id);
  // 本地只统计做出该项判断所需的资料是否齐备，不用固定分数代表模型判断。
  const coverage = fields => fields.filter(id => E.isAnswered(id,answers)).length / fields.length;
  const smallFirmBigSpend = answers.size === 'xs' && hasBudget && diag.budget.max >= 150000 && answers.team !== 'team';
  const tightBudget = hasBudget && !diag.budget.fits;

  const evidence = [];
  const riskFlags = [];

  if (isPaper) {
    evidence.push('基础数据与工单仍以纸质/零散手工记录为主');
    riskFlags.push('data_not_digitized');
  } else if (E.isAnswered('data',answers)) {
    evidence.push(`当前数据基础处于「${E.answerText('data', answers)}」阶段`);
  }

  if (noIt) {
    evidence.push('团队缺乏专职 IT/运维人员，需要托管或极简入口');
    riskFlags.push('no_dedicated_it');
  }

  if (smallFirmBigSpend) {
    evidence.push('拟投入预算相对团队规模偏高，存在盲目重资产上大模型风险');
    riskFlags.push('over_investment_risk');
  }

  if (!hasBudget) {
    evidence.push('尚未提供首年预算，暂不判断方案是否超支');
  } else if (missing.length) {
    evidence.push('访谈尚未完成，需补齐实施条件后再核算价格');
  } else if (tightBudget) {
    evidence.push(`首年估算区间上限（${E.wan(diag.totals.totalHi)} 万）超出当前预算（${E.wan(diag.budget.max)} 万）`);
    riskFlags.push('budget_exceeded');
  } else {
    evidence.push(`三项推荐智能体首年估算区间符合预算约束（上限 ${E.wan(diag.budget.max)} 万）`);
  }

  // 核心裁决：到底该不该上 AI？
  if ((isPaper && noIt) || smallFirmBigSpend) {
    return sanitizeVerdict({
      decision: 'FIX_SOP_FIRST',
      verdict_label: '先补 SOP 与基础电子化，暂缓重资产上大模型',
      confidence: coverage(isPaper&&noIt ? ['team','data'] : ['size','team','budget']),
      reasoning: '当前核心瓶颈在于流程未标准化与基础台账未电子化，直接重金引入大模型数字员工试错成本过高。建议先用轻量表单把关键单据电子化，再做单点小步试点。',
      evidence,
      risk_flags: riskFlags,
      suggested_action: `先完成 2 周关键 SOP 与电子台账梳理，再从「${diag.agents[0]?.name || '高频单点助手'}」做轻量单点验证`,
      needs_human_review: false,
      auto_executed: true,
      extra: { diag, answers }
    });
  }

  if (missing.length) {
    return sanitizeVerdict({
      decision:'HYBRID_LOW_CODE', verdict_label:'信息待补，先定位一个高频环节',
      confidence:E.answeredCount(answers)/D.QUESTIONS.length,
      reasoning:'仅按已提供的业务现状初步判断。未填写的条件仍需核实，暂不据此推算成本和工期。',
      evidence, risk_flags:[...riskFlags,'incomplete_interview'],
      suggested_action:E.questionTitle(D.QUESTIONS[E.firstUnanswered(answers)],answers),
      needs_human_review:true, auto_executed:false
    });
  }

  if (tightBudget || noIt || answers.timeline === 't1' || answers.timeline === '1m') {
    return sanitizeVerdict({
      decision: 'HYBRID_LOW_CODE',
      verdict_label: '分期轻量试点：先上 1 个高频低代码智能体',
      confidence: coverage(['budget','team','timeline','data']),
      reasoning: '企业具备明确业务痛点，但受限于预算上限、运维人力或上线周期要求，不建议三项齐上，应优先切入单一高频入口并按阶段验收后再扩展。',
      evidence,
      risk_flags: riskFlags,
      suggested_action: `首期聚焦「${diag.agents[0]?.name || '核心单点智能体'}」，其余两项纳入二期分阶段实施`,
      needs_human_review: false,
      auto_executed: true,
      extra: { diag, answers }
    });
  }

  return sanitizeVerdict({
    decision: 'RECOMMEND_AI_PILOT',
    verdict_label: diag.plan.phases.length>1?'具备试点条件，建议分期实施':'预算可覆盖三项建议，先验证首个场景',
    confidence: coverage(D.QUESTIONS.map(q=>q.id)),
    reasoning: `企业流程与预算条件匹配，三项推荐智能体（${diag.agents.map((a) => a.name).join('、')}）工期与人天口径清晰，可按立项节奏稳步试点推进。`,
    evidence,
    risk_flags: riskFlags,
    suggested_action: `按方案优先启动第一项「${diag.agents[0]?.name || '首期智能体'}」试点，并核对数据脱敏边界`,
    needs_human_review: false,
    auto_executed: true,
    extra: { diag, answers }
  });
}

export class DiagnosisStore {
  constructor(dataDir, getWeights = () => undefined) {
    this.dataDir = dataDir;
    this.getWeights = getWeights;
    this.file = path.join(dataDir, 'diagnoses.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.pending=new Map();
    this.state = this._loadOrInit();
    for(const r of this.state.records){
      if(!r.result||!r.aiVerdict)continue
      const sampleIndex=D.SAMPLES.findIndex(s=>s.answers.company.name===r.companyName)
      r.version??=1
      r.result.metrics??=Metrics.calculate(r.sample&&sampleIndex>=0?Metrics.example(sampleIndex):{},r.sample)
      r.sha256??=hash([r.answers,r.result.metrics.values,r.result.totals,r.result.readiness])
      r.strict=!!(r.strict||this.state.strict)
      basis(r.result,r.answers,r)
    }
  }

  _seedSamples() {
    const records = D.SAMPLES.map((s, idx) => {
      const result = E.diagnose(s.answers, { sample: true, elapsedSec: 120 + idx * 35 });
      result.metrics=Metrics.calculate(Metrics.example(idx),true);
      const verdict = localDiagnosisReasoner({ input: { answers: s.answers }, context: { answers: s.answers, diagResult: result } });
      return {
        id: `sample-${idx + 1}`,
        sample: true,
        companyName: s.answers.company.name,
        industry: s.answers.company.industry,
        createdAt: new Date(Date.now() - (3 - idx) * 600000).toISOString(),
        answers: s.answers,
        result,
        aiVerdict: {
          ...verdict,
          model_source: 'local-reasoning-engine',
          latency_ms: 1
        }
      };
    });
    return {
      version: 2,
      seq: 3,
      records,
      aiStats: {
        totalJudged: 3,
        recommendPilot: records.filter((r) => r.aiVerdict.decision === 'RECOMMEND_AI_PILOT').length,
        fixSopFirst: records.filter((r) => r.aiVerdict.decision === 'FIX_SOP_FIRST').length,
        hybridLowCode: records.filter((r) => r.aiVerdict.decision === 'HYBRID_LOW_CODE').length,
        remoteModelCalls: 0,
        localFallbackCalls: 3
      }
    };
  }

  _loadOrInit() {
    if (fs.existsSync(this.file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && Array.isArray(parsed.records)) return parsed;
        throw Error('诊断档案格式不完整')
      }catch{
        throw Error('诊断档案读取失败，已保留原始文件，请核实后重试')
      }
    }
    const init = this._seedSamples();
    this._save(init);
    return init;
  }

  _save(target = this.state) {
    const tmp = `${this.file}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  listRecords() {
    return this.state.records.map((r) => {
      const ov = r.aiVerdict?.human_override;
      const finalDecision = ov?.decision || r.aiVerdict?.decision || 'RECOMMEND_AI_PILOT';
      const signedOff = Boolean(r.signOff && r.signOff.status === 'signed');
      return {
        id: r.id,
        sample: Boolean(r.sample),version:r.version||1,strict:!!r.strict,parentId:r.parentId||null,
        companyName: r.companyName,
        industry: r.industry,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt || r.createdAt,
        totalLo: r.result.totals.totalLo,
        totalHi: r.result.totals.totalHi,
        budgetMaxWan: E.wan(r.result.budget.max),
        budgetFits: r.result.budget.fits,
        decision: finalDecision,
        aiDecision: r.aiVerdict?.decision || 'RECOMMEND_AI_PILOT',
        hasOverride: Boolean(ov && ov.decision && ov.decision !== r.aiVerdict?.decision),
        signedOff,
        signedOffAt: r.signOff?.signedOffAt || null,
        operator: r.signOff?.operator || ov?.operator || '',
        verdictLabel: r.aiVerdict?.verdict_label || '',
        modelSource: r.aiVerdict?.model_source || 'local-reasoning-engine'
      };
    });
  }

  getRecord(id) {
    return this.state.records.find((r) => r.id === id) || null;
  }

  requireApproval(required){
    if(required!==true)fail('人工审批只能加严',409)
    if(!this.state.strict){
      this.state.strict=true
      for(const rec of this.state.records){
        rec.strict=true
        if(rec.result?.review)rec.result.review.strict=true
      }
      this._save()
    }
    return {ok:true,strict:true}
  }

  async runDiagnose({ answers, opts={}, skipRemote=false, ownerId, metrics={}, key='', parent=null, beforeSave }){
    answers=sanitizeAnswers(answers)
    const sample=parent?!!parent.sample:opts.sample===true
    const values=Metrics.calculate(metrics,sample)
    for(const k of ['source','process'])if(values.values[k]&&sanitizeNoPromise(safeText(values.values[k]))!==values.values[k])fail('请仅填写业务环节和取数来源，不要加入回报承诺或技术标识')
    const bodyHash=hash([ownerId||'',answers,sample,values.values,parent?.id||''])
    if(key&&!/^[\w:.-]{1,120}$/.test(key))fail('草稿标识格式有误')
    const requestKey=key?hash([ownerId||'',key]):null
    if(requestKey){
      const old=this.state.records.find(r=>r.requestKey===requestKey)
      const queued=this.pending.get(requestKey)
      if((old||queued)?.bodyHash&&(old||queued).bodyHash!==bodyHash)fail('重复请求与原稿内容不一致',409)
      if(old)return {ok:true,duplicate:true,record:old,result:old.result,aiVerdict:old.aiVerdict,records:this.listRecords(),aiStats:this.state.aiStats}
      if(queued)return {...await queued.promise,duplicate:true}
    }
    const promise=this.generate({answers,opts:{sample,elapsedSec:opts.elapsedSec,thorough:opts.thorough===true},skipRemote:Boolean(skipRemote||parent?.localOnly||answers.compliance==='private'),ownerId,
      metrics:values,requestKey,bodyHash,parent,beforeSave})
    if(requestKey)this.pending.set(requestKey,{bodyHash,promise})
    try{return await promise}finally{if(requestKey)this.pending.delete(requestKey)}
  }

  async generate({answers,opts,skipRemote,ownerId,metrics,requestKey,bodyHash,parent,beforeSave}){

    const started = Date.now();
    const result = E.diagnose(answers, { ...opts, weights: this.getWeights() });
    // 红线检查：即使输入带入疑似收益承诺也强制净化
    const cleanSummary = sanitizeNoPromise(result.summary);
    result.summary = cleanSummary;

    const compactInput = {
      company: {
        name: '受访企业',
        industry: answers.company?.industry || 'other',
        industryLabel: result.company?.industryLabel || ''
      },
      size: E.answerText('size', answers),
      data: E.answerText('data', answers),
      team: E.answerText('team', answers),
      timeline: E.answerText('timeline', answers),
      compliance: E.answerText('compliance', answers),
      budgetMaxWan: E.wan(result.budget.max),
      estimateWanRange: `${E.wan(result.totals.totalLo)}-${E.wan(result.totals.totalHi)}`,
      budgetFits: result.budget.fits,
      pains: (result.pains || []).map((p) => p.label || p.id || String(p)).slice(0, 5),
      painNote: safeForWorkAi(String(answers.painNote||'').replaceAll(answers.company.name,'受访企业'), 260),
      readiness: {
        overall: result.readiness?.overall || 0,
        stage: result.readiness?.stage || '',
        weakest: result.readiness?.weakest?.label || ''
      },
      topAgents: result.agents.map((a) => ({
        idx: a.idx,
        name: a.name,
        oneLine: a.oneLine,
        weeks: `${a.cost?.weeks?.lo}-${a.cost?.weeks?.hi}周`
      }))
    };

    const localBaseline = localDiagnosisReasoner({ input: compactInput, context: { answers, diagResult: result } });
    let rawVerdict = null;

    if (!skipRemote && isWorkAiAvailable()) {
      const workRes = await callWorkAI('31', {
        timeoutMs:Math.max(1,(opts.thorough ? 17500 : 1220)-(Date.now()-started)),
        action: 'deep_diagnosis',
        input: compactInput,
        context: {
          rules: [
            '针对企业自由描述的真实业务场景（painNote、行业、规模、系统与数据现状），定制核心诊断结论、痛点拆解、瓶颈排序与可执行 3 步试点路径',
            '为三项智能体补充贴合该企业业务语境的定制化定位与验收标准',
            '若企业数据仍为纸质且无专职IT或小微高额投入，应倾向 FIX_SOP_FIRST；若预算吃紧或周期短，应倾向 HYBRID_LOW_CODE',
            '铁律：全文任何字段严禁出现具体收益百分比、降本比例或回报金额承诺'
          ]
        },
        schema: DEEP_DIAGNOSIS_SCHEMA
      });

      if (workRes.ok && workRes.data && typeof workRes.data === 'object') {
        const d = workRes.data;
        const modelName = workRes.model || 'deepseek-flash';

        if (typeof d.summary === 'string' && d.summary.trim().length >= 20) {
          result.summary = sanitizeNoPromise(d.summary.trim().slice(0, 240));
        }

        const painAnalysis = Array.isArray(d.painAnalysis)
          ? d.painAnalysis
              .filter((p) => p && typeof p === 'object')
              .map((p) => ({
                pain: sanitizeNoPromise(String(p.pain || '').trim().slice(0, 36)),
                rootCause: sanitizeNoPromise(String(p.rootCause || '').trim().slice(0, 80)),
                impact: sanitizeNoPromise(String(p.impact || '').trim().slice(0, 70))
              }))
              .filter((p) => p.pain && p.rootCause)
              .slice(0, 5)
          : [];

        const bottleneckRanking = Array.isArray(d.bottleneckRanking)
          ? d.bottleneckRanking
              .filter((b) => b && typeof b === 'object')
              .map((b, idx) => ({
                rank: Number.isInteger(Number(b.rank)) ? Number(b.rank) : idx + 1,
                bottleneck: sanitizeNoPromise(String(b.bottleneck || '').trim().slice(0, 40)),
                priority: ['P0', 'P1', 'P2'].includes(b.priority) ? b.priority : (idx === 0 ? 'P0' : idx === 1 ? 'P1' : 'P2'),
                reason: sanitizeNoPromise(String(b.reason || '').trim().slice(0, 80))
              }))
              .filter((b) => b.bottleneck)
              .slice(0, 5)
          : [];

        const pilotPath = Array.isArray(d.pilotPath)
          ? d.pilotPath
              .filter((s) => s && typeof s === 'object')
              .map((s, idx) => ({
                step: Number.isInteger(Number(s.step)) ? Number(s.step) : idx + 1,
                phase: sanitizeNoPromise(String(s.phase || `第 ${idx + 1} 步`).trim().slice(0, 28)),
                target: sanitizeNoPromise(String(s.target || '').trim().slice(0, 60)),
                action: sanitizeNoPromise(String(s.action || '').trim().slice(0, 120)),
                owner: sanitizeNoPromise(String(s.owner || '').trim().slice(0, 48)),
                acceptance: sanitizeNoPromise(String(s.acceptance || '').trim().slice(0, 100))
              }))
              .filter((s) => s.action)
              .slice(0, 4)
          : [];

        if (Array.isArray(d.agentCustomizations)) {
          for (const cust of d.agentCustomizations) {
            if (!cust || typeof cust !== 'object') continue;
            const idx = Number(cust.idx);
            const ag = Number.isInteger(idx) && result.agents[idx] ? result.agents[idx] : null;
            if (!ag) continue;
            if (typeof cust.oneLine === 'string' && cust.oneLine.trim().length >= 8) {
              ag.oneLine = sanitizeNoPromise(cust.oneLine.trim().slice(0, 90));
            }
            if (typeof cust.tailoredNote === 'string' && cust.tailoredNote.trim().length >= 6) {
              const note = sanitizeNoPromise(cust.tailoredNote.trim().slice(0, 120));
              ag.notes = [note, ...(Array.isArray(ag.notes) ? ag.notes : [])].slice(0, 4);
            }
            if (Array.isArray(cust.acceptance) && cust.acceptance.length > 0) {
              const customAcc = cust.acceptance
                .map((x) => sanitizeNoPromise(String(x || '').trim().slice(0, 90)))
                .filter(Boolean)
                .slice(0, 2);
              if (customAcc.length > 0) {
                ag.acceptance = dedupe([...customAcc, ...(Array.isArray(ag.acceptance) ? ag.acceptance : [])]).slice(0, 4);
              }
            }
          }
        }

        result.aiReport = {
          usedAi: true,
          modelSource: modelName,
          model_source: modelName,
          painAnalysis,
          bottleneckRanking,
          pilotPath,
          latencyMs: workRes.latencyMs
        };

        const aiDecision = VALID_DIAG_DECISIONS.has(d.decision) ? d.decision : localBaseline.decision;
        const conf = Number(d.confidence);
        rawVerdict = {
          decision: aiDecision,
          verdict_label: typeof d.verdict_label === 'string' && d.verdict_label.trim() ? d.verdict_label.trim() : localBaseline.verdict_label,
          confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, Number((conf > 1 ? conf / 100 : conf).toFixed(2)))) : localBaseline.confidence,
          reasoning: typeof d.reasoning === 'string' && d.reasoning.trim() ? d.reasoning.trim() : localBaseline.reasoning,
          evidence: Array.isArray(d.evidence) && d.evidence.length > 0 ? d.evidence.map(String).slice(0, 6) : localBaseline.evidence,
          risk_flags: Array.isArray(d.risk_flags) ? [...new Set([...localBaseline.risk_flags, ...d.risk_flags.map(String)])].slice(0, 6) : localBaseline.risk_flags,
          suggested_action: typeof d.suggested_action === 'string' && d.suggested_action.trim() ? d.suggested_action.trim() : localBaseline.suggested_action,
          needs_human_review: typeof d.needs_human_review === 'boolean' ? d.needs_human_review : localBaseline.needs_human_review,
          auto_executed: !(typeof d.needs_human_review === 'boolean' ? d.needs_human_review : localBaseline.needs_human_review),
          model_source: modelName,
          fallback_used: false,
          latency_ms: Math.max(1, Date.now() - started)
        };
      }
    }

    if (!rawVerdict) {
      rawVerdict = await judgeWithAI({
        orderId: '31',
        scenario: '企业 AI 转型必要性与实施路径裁决（严禁承诺收益数字）',
        input: compactInput,
        context: {
          budgetMaxWan: E.wan(result.budget.max),
          budgetFits: result.budget.fits,
          sopReady: answers.data !== 'paper',
          team: answers.team
        },
        ...bounded(started,skipRemote),
        fallbackJudge: () => localBaseline
      });
    }

    const aiVerdict = sanitizeVerdict({
      ok: true,
      decision: rawVerdict.decision,
      verdict_label: rawVerdict.verdict_label,
      confidence: rawVerdict.confidence,
      reasoning: rawVerdict.reasoning,
      evidence: rawVerdict.evidence,
      risk_flags: rawVerdict.risk_flags,
      suggested_action: rawVerdict.suggested_action,
      needs_human_review: rawVerdict.needs_human_review,
      auto_executed: rawVerdict.auto_executed,
      model_source: rawVerdict.model_source,
      fallback_used: rawVerdict.fallback_used,
      latency_ms: rawVerdict.latency_ms
    });

    // 接口建议不得覆盖缺乏台账、预算或人力时的保守实施路径。
    if((localBaseline.decision==='FIX_SOP_FIRST'&&aiVerdict.decision!=='FIX_SOP_FIRST')||
       (localBaseline.decision==='HYBRID_LOW_CODE'&&aiVerdict.decision==='RECOMMEND_AI_PILOT')){
      Object.assign(aiVerdict,{...localBaseline,needs_human_review:true,auto_executed:false})
      result.summary=cleanSummary
    }
    beforeSave?.()
    if(parent&&this.state.records.some(r=>r.parentId===parent.id))fail('该档案已有新版本，请从新版继续调整',409)
    result.metrics=metrics
    this.state.seq += 1;
    const now = new Date().toISOString();
    const record = {
      id: `diag-${this.state.seq}`,
      requestKey,bodyHash,localOnly:skipRemote,strict:!!this.state.strict,parentId:parent?.id||null,version:(parent?.version||0)+1,
      sha256:hash([answers,metrics.values,result.totals,result.readiness]),
      ownerId,
      sample: Boolean(opts.sample),
      companyName: answers.company?.name || '未命名虚构企业',
      industry: answers.company?.industry || 'other',
      createdAt: now,
      updatedAt: now,
      answers,
      result,
      aiVerdict,
      signOff: {
        status: 'pending',
        finalDecision: aiVerdict.decision,
        reason: '',
        operator: '',
        signedOffAt: null
      }
    };

    basis(result,answers,record)
    this.state.records.unshift(record);

    this.state.aiStats.totalJudged += 1;
    if (aiVerdict.decision === 'FIX_SOP_FIRST') this.state.aiStats.fixSopFirst += 1;
    else if (aiVerdict.decision === 'HYBRID_LOW_CODE') this.state.aiStats.hybridLowCode += 1;
    else this.state.aiStats.recommendPilot += 1;

    if (aiVerdict.model_source && aiVerdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;

    this._save();
    return { ok: true, record, result, aiVerdict, records: this.listRecords(), aiStats: this.state.aiStats };
  }

  async judgeOral({ text, context = {}, skipRemote = false }) {
    const cleanText = sanitizeNoPromise(String(text || '').slice(0, 600));
    skipRemote=skipRemote||/私有化|不(?:能|可|允许|得)?(?:传到?|使用)?(?:云端|上云)|不出域|不能出公司|不出内网|数据不出|内网部署|仅限本地|本地部署/.test(cleanText)
    const answers = inferAnswersFromOralText(cleanText);
    const result = E.diagnose(answers, { weights: this.getWeights() });
    const rawVerdict = await judgeWithAI({
      orderId: '31',
      scenario: '企业口述需求快速判断是否该上 AI（严禁承诺收益数字）',
      input: safeForWorkAi(answers.company?.name ? cleanText.replaceAll(answers.company.name,'受访企业') : cleanText),
      context: {
        industry: answers.company?.industry,
        data: answers.data,
        team: answers.team,
        budgetMaxWan: answers.budget ? E.wan(result.budget.max) : null,
        budgetFits: E.firstUnanswered(answers) < 0 ? result.budget.fits : null
      },
      skipRemote,
      fallbackJudge: () => localDiagnosisReasoner({ input: cleanText, context: { answers, diagResult: result } })
    });
    const aiVerdict = sanitizeVerdict({
      ok: true,
      decision: rawVerdict.decision,
      verdict_label: rawVerdict.verdict_label,
      confidence: rawVerdict.confidence,
      reasoning: rawVerdict.reasoning,
      evidence: rawVerdict.evidence,
      risk_flags: rawVerdict.risk_flags,
      suggested_action: rawVerdict.suggested_action,
      needs_human_review: rawVerdict.needs_human_review,
      auto_executed: rawVerdict.auto_executed,
      model_source: rawVerdict.model_source,
      fallback_used: rawVerdict.fallback_used,
      latency_ms: rawVerdict.latency_ms
    });

    this.state.aiStats.totalJudged += 1;
    if (aiVerdict.decision === 'FIX_SOP_FIRST') this.state.aiStats.fixSopFirst += 1;
    else if (aiVerdict.decision === 'HYBRID_LOW_CODE') this.state.aiStats.hybridLowCode += 1;
    else this.state.aiStats.recommendPilot += 1;
    if (aiVerdict.model_source && aiVerdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;

    this._save();
    return { ok: true, ...aiVerdict, inferredAnswers: answers, diagResult: E.firstUnanswered(answers) < 0 ? result : null, missingDims: D.QUESTIONS.filter(q=>!E.isAnswered(q.id,answers)).map(q=>q.id), aiStats: this.state.aiStats };
  }

  async analyzeChat({ text, currentAnswers = {}, missingDims = [], hitCount = 0, skipRemote = false }) {
    const started = Date.now();
    const rawText = String(text || '').trim().slice(0, 600);
    skipRemote=skipRemote||currentAnswers?.compliance==='private'||/不能出公司|不出内网|数据不出|私有化|不(?:能|可|允许|得)?(?:传到?|使用)?(?:云端|上云)|仅限本地|本地部署|内网部署/.test(rawText)
    const cleanText = sanitizeNoPromise(rawText);
    const urlOnly = /^(?:https?:\/\/\S+|www\.\S+)$/i.test(rawText);
    const inferred = inferAnswersFromOralText(cleanText);
    const detectedInd = E.detectIndustry(cleanText);
    const detectedPains = E.detectPains(cleanText);
    const hasEnterpriseSignal =
      hitCount > 0 ||
      detectedInd !== 'other' ||
      detectedPains.length > 0 ||
      /厂|公司|门店|物业|餐饮|诊所|学校|团队|员工|\d+\s*人|\d+\s*万|预算|ERP|Excel|系统|报修|质检|客服|报价/i.test(cleanText);

    const isIrrelevantInput = urlOnly || (!hasEnterpriseSignal && cleanText.length < 28);
    // 防止连续数字或长链接触发上游敏感词正则拦截
    const company=String(currentAnswers?.company?.name||inferred.company?.name||'')
    const known = {...inferred,...currentAnswers,company:{...inferred.company,...currentAnswers.company}};
    missingDims = D.QUESTIONS.filter(q=>!E.isAnswered(q.id,known)).map(q=>q.id);
    hitCount = E.answeredCount(known);
    const options = interviewOptions(missingDims, known);
    let nextField = missingDims[0] || '', suggestion = null;
    const modelSafeInput = urlOnly
      ? '只收到网页链接，未提供业务现状'
      : safeForWorkAi(company?cleanText.replaceAll(company,'受访企业'):cleanText,500);

    const extractedSummary = {
      companyName: company?'受访企业':'',
      industry: currentAnswers?.company?.industry || (detectedInd !== 'other' ? detectedInd : ''),
      size: currentAnswers?.size || '',
      pains: Array.isArray(currentAnswers?.pains) ? currentAnswers.pains : [],
      budget: currentAnswers?.budget || null,
      compliance: currentAnswers?.compliance || ''
    };

    const diagForContext = E.diagnose({
      ...inferred,
      ...(currentAnswers || {}),
      company: {
        ...inferred.company,
        ...(currentAnswers?.company || {})
      }
    }, { weights: this.getWeights() });

    const localChatFallback = () => {
      if (isIrrelevantInput) {
        return sanitizeVerdict({
          decision: 'NEED_ENTERPRISE_INFO',
          verdict_label: urlOnly ? '收到链接，但缺少企业现状描述，暂无法启动诊断' : '企业信息尚不完整，请补充关键现状后为您测算',
          confidence: E.answeredCount(known)/D.QUESTIONS.length,
          reasoning: urlOnly
            ? '您输入的是网页链接，本诊断顾问需要了解贵公司的实际业务场景，才能为您匹配 3 个可落地智能体与预算工期区间。'
            : '目前尚未识别到所属行业、人员规模、核心痛点或预算范围，请用一两句话描述贵公司情况或直接点选下方选项补齐。',
          evidence: [
            urlOnly ? '输入内容为纯 URL 链接，未包含行业、规模与业务痛点' : `当前仅识别 ${hitCount} 项诊断维度`,
            `待补充关键项：${(missingDims||[]).map(k=>({company:'企业行业',size:'规模',pains:'痛点',systems:'工具',data:'数据',team:'运维人员',aiUse:'智能工具经验',budget:'预算',timeline:'上线时间',compliance:'合规'})[k]).filter(Boolean).join('、')||'行业、痛点、预算'}`
          ],
          risk_flags: ['insufficient_enterprise_context'],
          suggested_action: '请简要说明：所属行业 + 员工人数 + 最头疼的 1-2 个问题 + 大致预算（或直接点击上方虚构示例体验）',
          needs_human_review: false,
          auto_executed: true
        });
      }
      return localDiagnosisReasoner({
        input: cleanText,
        context: { answers: { ...inferred, ...(currentAnswers || {}) }, diagResult: diagForContext }
      });
    };

    let rawVerdict = null;
    let painHighlights = [];
    let followupQuestions = [];

    if (!skipRemote && isWorkAiAvailable()) {
      const workRes = await callWorkAI('31', {
        timeoutMs:Math.max(1,(7800)-(Date.now()-started)),
        action: 'chat_analyze',
        input: {
          text: modelSafeInput,
          isUrlOnly: urlOnly,
          hasEnterpriseSignal,
          hitCount,
          missingDims, options,
          extractedSummary
        },
        context: {
          choices: ['NEED_ENTERPRISE_INFO', 'RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE'],
          rules: [
            '仅对原话中明确但未归类的意思提出一个候选，引用足以核对语义的原文，否定、假设、意向与经历不可混淆。不要推测预算及数据授权。',
            '若输入仅为网址、寒暄或不含企业业务信息，decision 必须选 NEED_ENTERPRISE_INFO 并清晰引导补充行业、规模、痛点与预算',
            '若有企业业务描述，切中要害提炼核心痛点并给出客观的转型路径初诊与针对性追问',
            '严禁承诺收益百分比或回报金额数字'
          ]
        },
        schema: CHAT_ANALYZE_SCHEMA
      });

      if (workRes.ok && workRes.data && typeof workRes.data === 'object') {
        const d = workRes.data;
        const fb = localChatFallback();
        if (!isIrrelevantInput) {
          suggestion = groundedSuggestion(d, options, modelSafeInput);
          nextField = suggestion?.field || (missingDims.includes(d.nextField) ? d.nextField : nextField);
        }
        const decision = urlOnly
          ? 'NEED_ENTERPRISE_INFO'
          : (VALID_CHAT_DECISIONS.has(d.decision) ? d.decision : fb.decision);
        const conf = Number(d.confidence);
        painHighlights = Array.isArray(d.painHighlights)
          ? d.painHighlights.map((x) => sanitizeNoPromise(String(x || '').trim().slice(0, 48))).filter(Boolean).slice(0, 4)
          : [];
        followupQuestions = Array.isArray(d.followupQuestions)
          ? d.followupQuestions.map((x) => sanitizeNoPromise(String(x || '').trim().slice(0, 68))).filter(Boolean).slice(0, 3)
          : [];
        rawVerdict = {
          decision,
          verdict_label: typeof d.verdict_label === 'string' && d.verdict_label.trim() ? d.verdict_label.trim() : fb.verdict_label,
          confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, Number((conf > 1 ? conf / 100 : conf).toFixed(2)))) : fb.confidence,
          reasoning: typeof d.reasoning === 'string' && d.reasoning.trim() ? d.reasoning.trim() : fb.reasoning,
          evidence: Array.isArray(d.evidence) && d.evidence.length > 0 ? d.evidence.map(String).slice(0, 6) : fb.evidence,
          risk_flags: Array.isArray(d.risk_flags) ? d.risk_flags.map(String).slice(0, 6) : fb.risk_flags,
          suggested_action: typeof d.suggested_action === 'string' && d.suggested_action.trim() ? d.suggested_action.trim() : fb.suggested_action,
          needs_human_review: typeof d.needs_human_review === 'boolean' ? d.needs_human_review : fb.needs_human_review,
          auto_executed: !(typeof d.needs_human_review === 'boolean' ? d.needs_human_review : fb.needs_human_review),
          model_source: workRes.model || 'deepseek-flash',
          fallback_used: false,
          latency_ms: Math.max(1, Date.now() - started)
        };
      }
    }

    if (!rawVerdict) {
      rawVerdict = await judgeWithAI({
        orderId: '31',
        scenario: '老板极简对话初诊：若输入仅为网址/寒暄/无企业业务信息则选 NEED_ENTERPRISE_INFO 并引导补充；若有企业现状则判断转型路径（严禁承诺收益或节省数字）',
        input: modelSafeInput,
        context: {
          choices: ['NEED_ENTERPRISE_INFO', 'RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE'],
          isUrlOnly: urlOnly,
          hasEnterpriseSignal,
          hitCount,
          missingDims,
          extractedSummary
        },
        ...bounded(started,skipRemote),
        fallbackJudge: localChatFallback
      });
    }

    const aiVerdict = sanitizeVerdict({
      ok: true,
      decision: rawVerdict.decision,
      verdict_label: rawVerdict.verdict_label,
      confidence: rawVerdict.confidence,
      reasoning: rawVerdict.reasoning,
      evidence: rawVerdict.evidence,
      risk_flags: rawVerdict.risk_flags,
      suggested_action: rawVerdict.suggested_action,
      needs_human_review: rawVerdict.needs_human_review,
      auto_executed: rawVerdict.auto_executed,
      model_source: rawVerdict.model_source,
      fallback_used: rawVerdict.fallback_used,
      latency_ms: rawVerdict.latency_ms
    });

    this.state.aiStats.totalJudged += 1;
    if (aiVerdict.decision === 'FIX_SOP_FIRST') this.state.aiStats.fixSopFirst += 1;
    else if (aiVerdict.decision === 'HYBRID_LOW_CODE') this.state.aiStats.hybridLowCode += 1;
    else if (aiVerdict.decision === 'RECOMMEND_AI_PILOT') this.state.aiStats.recommendPilot += 1;
    if (aiVerdict.model_source && aiVerdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;

    this._save();
    return {
      ok: true,
      ...aiVerdict,
      painHighlights,
      nextField, suggestion,
      followupQuestions,
      isIrrelevant: aiVerdict.decision === 'NEED_ENTERPRISE_INFO' || isIrrelevantInput,
      inferredAnswers: isIrrelevantInput ? null : inferred,
      aiStats: this.state.aiStats
    };
  }

  async answerFollowup({ question, answers = {}, result = null, recordId = null, skipRemote = false }) {
    const started = Date.now();
    const cleanQuestion = sanitizeNoPromise(String(question || '').trim().slice(0, 400));
    const rec = recordId ? this.getRecord(recordId) : null;
    skipRemote=skipRemote||rec?.localOnly||(rec?.answers||answers)?.compliance==='private'
    const diagResult = rec?.result || result || E.diagnose(answers || {}, { weights: this.getWeights() });
    const localQa = R.answerFollowup(diagResult, cleanQuestion) || {
      title: '诊断报告依据说明',
      items: ['请结合企业实际业务流程与基线数据逐步试点验证。']
    };

    const name=String(diagResult.company?.name||'')
    const reportSummary = {
      company: '受访企业',
      industry: diagResult.company?.industryLabel || '',
      size: diagResult.company?.sizeLabel || '',
      painNote: safeForWorkAi(String(rec?.answers?.painNote||answers?.painNote||'').replaceAll(name||'受访企业','受访企业'),200),
      readinessScore: diagResult.readiness?.overall || 0,
      readinessStage: diagResult.readiness?.stage || '',
      weakest: diagResult.readiness?.weakest?.label || '',
      budgetFits: Boolean(diagResult.budget?.fits),
      totalWeeks: diagResult.plan?.totalWeeks || 0,
      agents: (diagResult.agents || []).slice(0, 3).map((ag) => ({
        name: ag.name,
        oneLine: safeForWorkAi(ag.oneLine || '', 80),
        weeks: `${ag.cost?.weeks?.lo}-${ag.cost?.weeks?.hi}周`,
        acceptance: (ag.acceptance || []).slice(0, 2).map((x) => safeForWorkAi(x, 70))
      })),
      pilotPath: (diagResult.aiReport?.pilotPath || []).slice(0, 3)
    };

    const safeReferencePoints = (localQa.items || [])
      .slice(0, 4)
      .map((line) => safeForWorkAi(line, 120).replace(/(?:[0-9]+(?:\.[0-9]+)?\s*(?:万|%|％))/g, '[区间参考值]'));

    let rawVerdict = null;
    if (!skipRemote && isWorkAiAvailable()) {
      const workRes = await callWorkAI('31', {
        timeoutMs:Math.max(1,(12000)-(Date.now()-started)),
        action: 'chat_followup',
        input: {
          question: safeForWorkAi(cleanQuestion, 360),
          reportSummary
        },
        context: {
          referencePoints: safeReferencePoints,
          rules: [
            '担任资深企业 AI 转型实战顾问，结合当前企业真实业务场景与诊断报告直接回答老板追问',
            '回答必须紧扣该企业的岗位分工、试点样例、风险边界或验收方式，彻底避免空泛套话',
            '铁律：严禁出现任何收益百分比、降本比例或回报金额数字'
          ]
        },
        schema: CHAT_FOLLOWUP_SCHEMA
      });

      if (workRes.ok && workRes.data && typeof workRes.data === 'object') {
        const d = workRes.data;
        const conf = Number(d.confidence);
        rawVerdict = {
          decision: 'ANSWER_ADVISOR_QA',
          verdict_label: typeof d.verdict_label === 'string' && d.verdict_label.trim() ? d.verdict_label.trim() : localQa.title,
          confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, Number((conf > 1 ? conf / 100 : conf).toFixed(2)))) : E.answeredCount(rec?.answers||answers)/D.QUESTIONS.length,
          reasoning: typeof d.reasoning === 'string' && d.reasoning.trim() ? d.reasoning.trim() : (localQa.items[0] || localQa.title),
          evidence: Array.isArray(d.evidence) && d.evidence.length > 0 ? d.evidence.map(String).slice(0, 6) : localQa.items.slice(1, 5),
          risk_flags: Array.isArray(d.risk_flags) ? d.risk_flags.map(String).slice(0, 4) : [],
          suggested_action: typeof d.suggested_action === 'string' && d.suggested_action.trim()
            ? d.suggested_action.trim()
            : '可继续追问试点岗位分工或切换至「专业过程工作台」查看透明测算明细',
          needs_human_review: false,
          auto_executed: true,
          model_source: workRes.model || 'deepseek-flash',
          fallback_used: false,
          latency_ms: Math.max(1, Date.now() - started)
        };
      }
    }

    if (!rawVerdict) {
      rawVerdict = await judgeWithAI({
        orderId: '31',
        scenario: '担任资深企业 AI 转型顾问，基于当前诊断报告直接解答老板追问；只给可落地分析，严禁出现任何收益百分比或节省金额数字',
        input: {
          question: safeForWorkAi(cleanQuestion),
          reportSummary
        },
        context: {
          choices: ['ANSWER_ADVISOR_QA'],
          referencePoints: safeReferencePoints
        },
        ...bounded(started,skipRemote),
        fallbackJudge: () => sanitizeVerdict({
          decision: 'ANSWER_ADVISOR_QA',
          verdict_label: localQa.title,
          confidence: E.answeredCount(rec?.answers||answers)/D.QUESTIONS.length,
          reasoning: localQa.items[0] || localQa.title,
          evidence: localQa.items.slice(1, 5),
          risk_flags: [],
          suggested_action: /roi|回报|盈亏|回本|工时|能省/i.test(cleanQuestion)
            ?'在经营测算中校验每月业务量、用时差和首年试点投入。'
            :diagResult.pilotActions?.[0]||('先核对「'+diagResult.agents[0].name+'」的交接样本和复核岗位。'),
          needs_human_review: false,
          auto_executed: true
        })
      });
    }

    const aiVerdict = sanitizeVerdict({
      ok: true,
      decision: rawVerdict.decision || 'ANSWER_ADVISOR_QA',
      verdict_label: rawVerdict.verdict_label || localQa.title,
      confidence: rawVerdict.confidence,
      reasoning: rawVerdict.reasoning,
      evidence: rawVerdict.evidence,
      risk_flags: rawVerdict.risk_flags,
      suggested_action: rawVerdict.suggested_action,
      needs_human_review: rawVerdict.needs_human_review,
      auto_executed: rawVerdict.auto_executed,
      model_source: rawVerdict.model_source,
      fallback_used: rawVerdict.fallback_used,
      latency_ms: rawVerdict.latency_ms
    });

    this.state.aiStats.totalJudged += 1;
    if (aiVerdict.model_source && aiVerdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;
    this._save();

    return {
      ok: true,
      ...aiVerdict,
      fallbackTitle: localQa.title,
      fallbackItems: localQa.items,
      aiStats: this.state.aiStats
    };
  }

  async rejudgeRecord(id, patch = {}, options={}) {
    const existing = this.getRecord(id);
    if (!existing) throw Object.assign(new Error('未找到诊断记录'), { status: 404 });
    const nextAnswers = {
      ...existing.answers,
      ...patch,
      company: { ...existing.answers.company, ...(patch.company || {}) }
    };
    return this.runDiagnose({answers:nextAnswers,ownerId:existing.ownerId,parent:existing,
      metrics:options.metrics??existing.result.metrics?.values??{},key:options.key||'',beforeSave:options.beforeSave})
  }

  overrideRecord(id, payload = {}) {
    const existing = this.getRecord(id);
    if (!existing) throw Object.assign(new Error('未找到诊断记录'), { status: 404 });

    const validDecisions = new Set(['RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE']);
    const rawDecision = typeof payload.decision === 'string' ? payload.decision.trim() : '';
    const isReset = payload.action === 'reset' || rawDecision === 'reset';
    const now = new Date().toISOString();

    if (isReset) {
      delete existing.aiVerdict.human_override;
      delete existing.aiVerdict.sign_off;
      existing.signOff = {
        status: 'pending',
        finalDecision: existing.aiVerdict.decision,
        reason: '',
        operator: '',
        signedOffAt: null
      };
      existing.updatedAt = now;
      basis(existing.result,existing.answers,existing)
      this._save();
      return {
        ok: true,
        record: existing,
        aiVerdict: existing.aiVerdict,
        signOff: existing.signOff,
        records: this.listRecords()
      };
    }

    const targetDecision = rawDecision || existing.aiVerdict.decision;
    if (!validDecisions.has(targetDecision)) {
      throw Object.assign(new Error('不支持的裁决结论类型'), { status: 400 });
    }

    const cleanReason = sanitizeNoPromise(safeText(payload.reason).slice(0,300));
    const cleanOperator=sanitizeNoPromise(safeText(payload.operator).slice(0,40))
    if(!cleanReason||!cleanOperator)fail('请由复核顾问填写姓名和签发意见')
    if(this.state.records.some(r=>r.parentId===id))fail('请在最新版本上签发',409)
    if(payload.sha256&&payload.sha256!==existing.sha256)fail('报告依据已变动，请再次核实',409)
    if(existing.strict&&payload.confirmed!==true)fail('请本人复核后确认签发',409)
    const signedOffAt = now;

    if (targetDecision !== existing.aiVerdict.decision) {
      existing.aiVerdict.human_override = {
        decision: targetDecision,
        original_decision: existing.aiVerdict.decision,
        reason: cleanReason,
        operator: cleanOperator,
        by: cleanOperator,
        signedOffAt,
        at: signedOffAt
      };
    } else {
      delete existing.aiVerdict.human_override;
    }

    existing.signOff = {
      status: 'signed',
      finalDecision: targetDecision,
      reason: cleanReason,
      operator: cleanOperator,
      signedOffAt
    };
    existing.aiVerdict.sign_off = existing.signOff;
    existing.updatedAt = now;
    basis(existing.result,existing.answers,existing)
    this._save();

    return {
      ok: true,
      record: existing,
      aiVerdict: existing.aiVerdict,
      signOff: existing.signOff,
      records: this.listRecords()
    };
  }

  exportRecord(id, format = 'md') {
    const rec = this.getRecord(id);
    if (!rec) throw Object.assign(new Error('未找到诊断记录'), { status: 404 });
    if(rec.strict&&rec.signOff?.status!=='signed')fail('已开启人工审批，请先由顾问复核签发',409)
    if (format === 'json') {
      return {
        mime: 'application/json; charset=utf-8',
        filename: `${R.fileName(rec.result).replace(/\.html$/i, '')}.json`,
        body: JSON.stringify({ ...rec, promiseCheck: E.findPromise(JSON.stringify(rec)) }, null, 2)
      };
    }
    if (format === 'html') {
      const html = R.renderDocument(rec.result);
      return {
        mime: 'text/html; charset=utf-8',
        filename: R.fileName(rec.result),
        body: html
      };
    }
    const ov = rec.aiVerdict?.human_override;
    const signOff = rec.signOff;
    const finalDecision = ov?.decision || rec.aiVerdict.decision;
    const signLine = signOff?.status === 'signed'
      ? `\n- **顾问签发状态**：已签发（复核人：${signOff.operator || '知序资深顾问'}，时间：${signOff.signedOffAt || ''}）${signOff.reason ? `\n- **复核说明**：${signOff.reason}` : ''}`
      : '';
    const overrideLine = ov
      ? `\n- **人工覆写**：由 ${ov.original_decision} 覆写为 ${ov.decision}`
      : '';
    const aiReport = rec.result?.aiReport;
    const aiSection = aiReport && aiReport.usedAi
      ? [
          aiReport.bottleneckRanking?.length
            ? `\n\n## 瓶颈排序\n${aiReport.bottleneckRanking.map((b) => `- **第 ${b.rank} 项 · ${b.bottleneck}**：${b.reason}`).join('\n')}`
            : '',
          aiReport.pilotPath?.length
            ? `\n\n## 可执行 3 步试点路径\n${aiReport.pilotPath.map((s) => `${s.step}. **${s.phase}**（${s.target || '业务试点'}）：${s.action}｜负责/复核：${s.owner || '业务与实施协同'}｜验收：${s.acceptance || '按业务基线核验'}`).join('\n')}`
            : ''
        ].join('')
      : '';
    const md = `${R.toMarkdown(rec.result)}${aiSection}\n\n## AI 顾问综合裁决\n- **裁决结论**：${finalDecision} · ${rec.aiVerdict.verdict_label}\n- **核心依据**：${rec.aiVerdict.reasoning}\n- **下一步建议**：${rec.aiVerdict.suggested_action}${overrideLine}${signLine}\n`;
    return {
      mime: 'text/markdown; charset=utf-8',
      filename: `${R.fileName(rec.result).replace(/\.html$/i, '')}.md`,
      body: Paper.text(md)
    };
  }

  reset() {
    const strict=!!this.state.strict
    this.state = this._seedSamples();
    for(const r of this.state.records){
      r.version=1;r.strict=strict;r.sha256=hash([r.answers,r.result.metrics.values,r.result.totals,r.result.readiness])
      basis(r.result,r.answers,r)
    }
    this.state.strict=strict
    this._save();
    return { ok: true, records: this.listRecords(), aiStats: this.state.aiStats };
  }
}
