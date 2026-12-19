import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { judgeWithAI } from './ai-judge-client.mjs';

const require = createRequire(import.meta.url);
const Q = require('../public/engine.js');

export function localCreditReasoner(args) {
  const v=classify(args);
  const group=args.context?.caseData;
  const items=Array.isArray(group?.items)?group.items:[];
  const checks=group ? {
    '检测条件明确':Number.isInteger(group.rule) && !!Q.checks[group.rule],
    '履约耗时齐备':!!items.length&&items.every(o=>Number.isFinite(o.duration)&&o.duration>=0),
    '证据有明确指向':!v.needs_human_review,
    '双向评分已公开':!!items.length&&items.every(o=>o.ratings&&Object.keys(o.ratings).length===2)
  } : {'已提供陈述':!!args.input,'已对应风险依据':v.decision!=='AUTO_ACCEPT'&&!v.needs_human_review};
  return {...v,checks,confidence:Object.values(checks).filter(Boolean).length/Object.keys(checks).length};
}
function classify({ scenario, input, context = {} }) {
  const text = typeof input === 'string' ? input : JSON.stringify(input || {});
  const lower = text.toLowerCase();
  const caseData = context.caseData || null;
  const appealText = String(context.appealText || input?.appealText || '').trim();

  // 1. 若针对具体异常组案件进行仲裁
  if (caseData) {
    const items = caseData.items || [];
    const rule = Number(caseData.rule);
    const minDuration = items.length ? Math.min(...items.map((o) => Number(o.duration || 0))) : 99;
    const avgDuration = items.length ? items.reduce((s, o) => s + Number(o.duration || 0), 0) / items.length : 0;
    const allFiveStars = items.length > 0 && items.every((o) => o.ratings && Object.keys(o.ratings).length===2 && Object.values(o.ratings).every((v) => Number(v) === 5));
    const activity=/社团|志愿|校运会|活动|集中搬运/.test(appealText);
    const corroboration=/已核实|经核实|查验过|签到表|交接记录|现场.{0,8}证明|有.{0,6}凭证/.test(appealText);
    const disputed=/未核实|没核实|尚未|未能|无法|没有|不属实|不确定|不清楚|无(?:法)?证明|口头|假如|虚假|伪造|如果|自称|说是|刷分|互刷|返现|买星|删评/.test(appealText);
    const hasReasonableAppeal=activity&&corroboration&&!disputed;
    if (appealText && (!hasReasonableAppeal || rule===2 || minDuration<2)){
      const missing=[!activity&&'活动与任务的对应关系',!corroboration&&'交接或签到记录',disputed&&'说明中的矛盾',
        rule===2&&'闭环订单的真实分工',minDuration<2&&'实际交接时间'].filter(Boolean);
      return {decision:'ESCALATE_REVIEW',verdict_label:'申诉待补证',needs_human_review:true,auto_executed:false,
        risk_flags:['appeal_pending'],reasoning:'已保留申诉，需核对'+missing.join('、')+'。暂不变更积分。',
        evidence:[`相关订单 ${items.length} 笔`,...missing.map(t=>'待核对 · '+t)],suggested_action:'核对履约记录和双方说明后再决定是否计分'};
    }
    // 规则1（跨点闪单 ≤5min）与规则2（三人闭环）与规则3（星型集中）且无合法集中活动凭证 -> 自动维持隔离
    if (hasReasonableAppeal && rule !== 2 && minDuration >= 2) {
      return {
        decision: 'UPHOLD_APPEAL',
        verdict_label: 'AI 采信合理申诉，自动释放并恢复计分',

        reasoning: `申诉说明符合校内集中活动/社团互助特征（${appealText.slice(0, 48)}），且未发现刷分返现关键词，AI 自动裁决释放本组恢复计分。`,
        evidence: [
          `命中规则：${Q.checks[rule]?.[0] || '异常检测'}（${items.length} 笔）`,
          `申诉说明具备合理场景特征，耗时均值 ${avgDuration.toFixed(1)} 分钟`
        ],
        risk_flags: [],
        suggested_action: '自动释放本组订单并重算涉及同学信用分，写入审计日志',
        needs_human_review: false,
        auto_executed: true
      };
    }

    if (Number.isInteger(caseData.rule) && Q.checks[rule] && (allFiveStars || (rule===1 && minDuration<=2))) {
      return {
        decision: 'CONFIRM_ISOLATION',
        verdict_label: `AI 裁决：${Q.checks[rule]?.[0] || '异常互刷'}特征成立，维持隔离`,

        reasoning: `本组 ${items.length} 笔订单存在明显集中互刷/闪单闭环信号（最短耗时 ${minDuration} 分钟，${allFiveStars ? '全员互给五星' : '高密度同向评价'}），且无充分合理凭证，AI 自动确认隔离。`,
        evidence: [
          `规则：${Q.checks[rule]?.[0] || '异常规则'}`,
          `涉及订单 ${items.length} 笔，最短耗时 ${minDuration} 分钟`,
          allFiveStars ? '全部订单均互评 5 星' : '短时高频连续完成'
        ],
        risk_flags: [`rule_${rule}_confirmed`, minDuration <= 5 ? 'flash_order' : 'high_density'],
        suggested_action: '自动维持隔离剔除计分，保留人工一键覆写入口',
        needs_human_review: false,
        auto_executed: true
      };
    }

    return {
      decision: 'ESCALATE_REVIEW',
      verdict_label: 'AI 判定为边界案例，建议人工复核',

      reasoning: `本组命中「${Q.checks[rule]?.[0] || '同伴高频'}」，但平均耗时 ${avgDuration.toFixed(1)} 分钟且存在申诉/正常互助可能，建议管理员核对后确认。`,
      evidence: [`命中规则：${Q.checks[rule]?.[0] || rule}`, `订单数：${items.length}`],
      risk_flags: ['borderline_case'],
      suggested_action: '核对双方互助背景后一键点击「确认隔离」或「申诉通过」',
      needs_human_review: true,
      auto_executed: false
    };
  }

  // 2. 独立文本/场景裁决（互刷/恶意差评/申诉）
  if(/(?:并非|并不|不是|没有|未见|不存在|未发现|无法确认|不能证明).{0,8}(?:互刷|刷分|返现|恶意差评|辱骂|敲诈)|(?:是否|假设|如果|例如|举例|听说|尚未核实)/.test(lower)){
    return {decision:'ESCALATE_REVIEW',verdict_label:'需核实原始记录',needs_human_review:true,auto_executed:false,
      risk_flags:['unverified'],reasoning:'当前描述包含否定、疑问或假设，不能据此判断互刷。',evidence:['未提供可验证的履约结论'],suggested_action:'请核对时间、任务记录与双方说明。'};
  }
  if (/互刷|闪单|闭环|星型|15分钟.*3单|刷好评|返现|买星/.test(lower)) {
    return {
      decision: 'DOWNWEIGHT_SPAM',
      verdict_label: 'AI 识别互刷/异常好评，自动降权隔离',

      reasoning: '检测到短时间高频互评/异常闭环特征，缺乏正常时间间隔与随机分布支撑，自动剔除计分不计入信用分。',
      evidence: ['短时高频集中互评', '违反独立互评与反刷分规则'],
      risk_flags: ['suspected_brush_ring'],
      suggested_action: '整组隔离不计分并记入异常审计台',
      needs_human_review: false,
      auto_executed: true
    };
  }

  if (/恶意差评|报复|辱骂|1星.*按时|情绪|敲诈|威胁删评/.test(lower)) {
    return {
      decision: 'REJECT_MALICIOUS',
      verdict_label: 'AI 识别恶意报复差评，自动屏蔽不计负分',

      reasoning: '评价星级与客观履约事实（按时完成/无违约记录）严重矛盾，且含情绪化/报复特征，AI 自动裁决不计入平均星级。',
      evidence: ['主观差评与客观履约记录相悖', '疑似情绪化报复性评分'],
      risk_flags: ['malicious_negative_review'],
      suggested_action: '屏蔽该恶意差评对信用分的影响，保留申诉记录',
      needs_human_review: false,
      auto_executed: true
    };
  }

  if (/申诉|误判|社团|搬运|集中活动|证明|释放/.test(lower)) {
    return {
      decision: 'UPHOLD_APPEAL',
      verdict_label: 'AI 核验申诉理由充分，建议释放计分',

      reasoning: '结合集中互助场景与履约事实，未发现互刷闭环或真实利益输送，支持释放该组订单恢复计分。',
      evidence: ['具备合理集中互助背景', '无刷分或资金违规证据'],
      risk_flags: [],
      suggested_action: '释放本组订单并自动重算相关同学信用分',
      needs_human_review: false,
      auto_executed: true
    };
  }

  return {
    decision: 'AUTO_ACCEPT',
    verdict_label: 'AI 核验为正常双盲互评，计入有效信用',

    reasoning: '满足双盲提交、虚拟积分边界及时间间隔要求，未触发任何反刷分或恶意评价特征。',
    evidence: ['双盲互评合规', '未命中四条异常规则'],
    risk_flags: [],
    suggested_action: '正常计入履约率与平均星级',
    needs_human_review: false,
    auto_executed: true
  };
}

export class CreditLedgerStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, 'credit_ledger.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.state = this._loadOrInit();
  }

  _defaultData() {
    return {
      version: 2,
      history: [],
      decisions: [],
      log: [],
      appeals: [],
      aiVerdicts: {},
      aiStats: {
        totalJudged: 0,
        autoConfirmed: 0,
        autoReleased: 0,
        downweighted: 0,
        escalated: 0,
        remoteModelCalls: 0,
        localFallbackCalls: 0
      }
    };
  }

  _loadOrInit() {
    if (fs.existsSync(this.file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && Array.isArray(parsed.history) && Array.isArray(parsed.decisions)) {
          return {
            ...this._defaultData(),
            ...parsed
          };
        }
      } catch {
        throw new Error("互评账本读取失败，已保留原始记录。");
      }
      throw new Error("互评账本格式异常，已保留原始记录。");
    }
    const init = this._defaultData();
    this._save(init);
    return init;
  }

  _save(target = this.state) {
    const tmp = `${this.file}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  _computeDerived() {
    const { orders, history } = Q.restore(this.state.history);
    const { decisions, log } = Q.restoreReview({ decisions: this.state.decisions, log: this.state.log });
    const flags = Q.assess(orders, decisions);
    return { orders, history, decisions, log, flags };
  }

  getOrderById(orderId) {
    const { orders } = this._computeDerived();
    return orders[Number(orderId) - 1] || null;
  }

  /**
   * 对指定同学做服务端真双盲脱敏：
   * 尚未双方齐评（!Q.revealed(o)）的订单，将 history 中对方提交的星级掩码为 null 并标 sealed: true，
   * 直到双方均提交后才下发双方真实星级；不带 actorId 时原样返回以兼容既有测试。
   */
  _maskHistoryForActor(orders, actorId) {
    return this.state.history.map((entry) => {
      if (!Array.isArray(entry) || !Number.isInteger(entry[0])) return entry;
      const [orderId, p] = entry;
      const order = orders[orderId - 1];
      if (order && !Q.revealed(order) && Number(p) !== actorId) {
        return [orderId, p, null, { sealed: true }];
      }
      return entry;
    });
  }

  _collectSealedStatus(orders) {
    const list = [];
    for (const o of orders) {
      if (o.status !== 'done' || Q.revealed(o)) continue;
      const submittedBy = Q.pair(o).filter((p) => Q.submitted(o, p));
      if (submittedBy.length > 0) {
        list.push({ orderId: o.id, submittedBy, sealed: true });
      }
    }
    return list;
  }

  getPublicState({ role, actorId } = {}) {
    const { orders, flags, decisions, log } = this._computeDerived();
    const pendingCases = flags.cases.filter((c) => c.status === 'pending').length;
    const isActorMasked =
      role === 'actor' && actorId !== undefined && actorId !== null && actorId !== '' && Number.isInteger(Number(actorId));
    const maskedActorId = isActorMasked ? Number(actorId) : null;
    const history = isActorMasked ? this._maskHistoryForActor(orders, maskedActorId) : this.state.history;
    const base = {
      history,
      decisions,
      log,
      appeals: Array.isArray(this.state.appeals) ? this.state.appeals : [],
      aiVerdicts: this.state.aiVerdicts,
      aiStats: this.state.aiStats,
      summary: {
        totalOrders: orders.length,
        isolatedOrders: flags.byId.size,
        pendingCases
      },
      aiSocketConfigured: Boolean(process.env.SAIG_AI_SOCKET)
    };
    if (isActorMasked) {
      base.maskedForActor = maskedActorId;
      base.sealedStatus = this._collectSealedStatus(orders);
    }
    return base;
  }

  // A paired student receives one order and their own score. Both HTTP and
  // streamed updates use this same projection, including write responses.
  caseVersion(key) {
    const {flags}=this._computeDerived();
    const group=flags.cases.find(c=>c.key===key);
    if(!group)throw Object.assign(Error('异常组已变化，请重新选择。'),{status:409});
    return this._caseVersion(group);
  }

  _caseVersion(group) {
    const key=group.key;
    return createHash('sha256').update(JSON.stringify([group.items,group.status,
      this.state.decisions.filter(d=>d.key===key),this.state.appeals.filter(a=>a.key===key),
      this.state.aiVerdicts[key]?.adjudicatedAt])).digest('hex');
  }

  roomState(seat,linked) {
    const {orders,flags}=this._computeDerived();
    if(seat.role==='a'||seat.role==='b'){
      const {actorId,orderId}=seat.target,o=orders[orderId-1];
      if(!o||!Q.pair(o).includes(actorId))throw Object.assign(Error('订单身份已改变，请重新扫码。'),{status:403});
      const c=flags.cases.find(x=>x.items.some(y=>y.id===o.id));
      const revealed=Q.revealed(o);
      const own=Q.compute(orders,flags,actorId);
      return {
        history:[],decisions:[],log:[],maskedForActor:actorId,
        order:{...o,ratings:revealed?o.ratings:{}},ownScore:own.score,ownRate:own.rate,
        heldRules:[...(flags.byId.get(o.id)||[])],released:flags.released.has(o.id),
        caseKey:c?.key||null,appeals:this.state.appeals.filter(a=>a.actorId===actorId&&a.key===c?.key&&a.orderId===o.id),
        sealedStatus:this._collectSealedStatus([o])
      };
    }
    const state=this.getPublicState({role:'actor',actorId:-1});
    // One synthetic order already has a sealed vote at first boot.
    if(Q.revealed(orders[256]))state.history.unshift([257,3,orders[256].ratings[3]]);
    state.caseVersions=Object.fromEntries(flags.cases.map(c=>[c.key,this._caseVersion(c)]));
    state.linked=seat.role==='desk'?linked:[];
    return state;
  }

  checkInput(value) {
    const text=String(value||'').normalize('NFKC').replace(/[\s\u200b-\u200f]/g,'');
    if(Q.sensitive(text)||/学号|住址|邮箱|身份证|手机号码|[\w.-]+@[\w.-]+\.[a-z]+|\d{7,}/i.test(text))
      throw Object.assign(Error('请去掉真实身份信息、联系方式和支付信息。'),{status:422});
  }

  applyEntry(entry, stateOpts = {}) {
    const { orders } = this._computeDerived();
    Q.apply(orders, entry);
    this.state.history.push(entry);
    this._save();
    return this.getPublicState(stateOpts);
  }

  /**
   * 同学手机端提交被隔离订单申诉：校验参与身份与红线敏感信息后落盘。
   */
  applyAppeal({ key, orderId, appealText, reason, actorId, role } = {}) {
    const { flags } = this._computeDerived();
    let targetCase = key ? flags.cases.find((c) => c.key === String(key)) : null;
    if (!targetCase && Number.isInteger(Number(orderId))) {
      const oid = Number(orderId);
      targetCase = flags.cases.find((c) => c.items.some((o) => o.id === oid)) || null;
    }
    if (!targetCase) {
      throw Object.assign(new Error('未找到对应的隔离案件，可能尚未触发异常或已失效'), { status: 404 });
    }
    const text = String(appealText ?? reason ?? '').trim();
    if (text.length < 4 || text.length > 120) {
      throw Object.assign(new Error('申诉理由须为 4 至 120 字'), { status: 400 });
    }
    const leak = Q.sensitive(text);
    if (leak) {
      throw Object.assign(new Error(`申诉内容不得包含${leak}`), { status: 400 });
    }
    const hasActor = actorId !== undefined && actorId !== null && actorId !== '' && Number.isInteger(Number(actorId));
    const numActor = hasActor ? Number(actorId) : null;
    if (hasActor && !targetCase.items.some((o) => o.from === numActor || o.to === numActor)) {
      throw Object.assign(new Error('仅本组隔离订单的参与同学可提交申诉'), { status: 403 });
    }
    if (!Array.isArray(this.state.appeals)) this.state.appeals = [];
    const appeal = {
      id: `AP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key: targetCase.key,
      orderId: Number.isInteger(Number(orderId)) ? Number(orderId) : targetCase.items[0]?.id || null,
      actorId: numActor,
      actorName: numActor !== null && Q.people[numActor] ? Q.people[numActor] : '参与同学',
      role: role || 'actor',
      appealText: text,
      at: Q.now(),
      createdAt: new Date().toISOString()
    };
    this.state.appeals.push(appeal);
    if (this.state.appeals.length > 200) {
      this.state.appeals = this.state.appeals.slice(-200);
    }
    this._save();
    const stateOpts = hasActor ? { role: 'actor', actorId: numActor } : {};
    return { ok: true, appeal, state: this.getPublicState(stateOpts) };
  }

  applyReviewDecision({ key, decision, reason, reviewer }) {
    const { orders, decisions } = this._computeDerived();
    const res = Q.review(orders, decisions, {
      key,
      decision,
      reason,
      reviewer,
      at: Q.now()
    });
    this.state.decisions = res.decisions;
    this.state.log.push(res.entry);
    this._save();
    return { ok: true, entry: res.entry, state: this.getPublicState() };
  }

  importBatch(text, format = 'auto') {
    const { orders } = this._computeDerived();
    const r = Q.importBatch(orders, text, { format });
    if (!r.ok) {
      return { ok: false, check: r, state: this.getPublicState() };
    }
    for (const entry of r.entries) {
      Q.apply(orders, entry);
      this.state.history.push(entry);
    }
    this.state.log.push({
      type: 'import',
      at: Q.now(),
      kind: r.kind,
      rows: r.count,
      ids: [r.ids[0], r.ids.at(-1)]
    });
    this._save();
    return { ok: true, result: r, state: this.getPublicState() };
  }

  async judgeRaw({ scenario = '互评反刷分与信用仲裁', input, context = {}, skipRemote = false }) {
    const verdict = await judgeWithAI({
      orderId: '14',
      scenario,
      input,
      context,
      skipRemote,
      fallbackJudge: localCreditReasoner
    });
    this.state.aiStats.totalJudged += 1;
    if (verdict.model_source && verdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;
    if (verdict.decision === 'CONFIRM_ISOLATION') this.state.aiStats.autoConfirmed += 1;
    else if (verdict.decision === 'UPHOLD_APPEAL') this.state.aiStats.autoReleased += 1;
    else if (verdict.decision === 'DOWNWEIGHT_SPAM' || verdict.decision === 'REJECT_MALICIOUS') this.state.aiStats.downweighted += 1;
    else if (verdict.decision === 'ESCALATE_REVIEW') this.state.aiStats.escalated += 1;
    this._save();
    return { ok: true, ...verdict, state: this.getPublicState() };
  }

  async adjudicateCase({ key, appealText = '', autoApply = true, skipRemote = false,reviewVersion }) {
    const { orders, decisions, flags } = this._computeDerived();
    const targetCase = flags.cases.find((c) => c.key === key);
    if (!targetCase) {
      throw Object.assign(new Error('未找到对应的异常复核组'), { status: 404 });
    }
    const version=reviewVersion||this._caseVersion(targetCase);
    const ev = Q.evidence(targetCase);
    const compactInput = {
      caseKey: targetCase.key,
      ruleName: ev.name,
      fact: ev.fact,
      window: ev.window.label,
      orderCount: targetCase.items.length,
      minDurationMin: Math.min(...targetCase.items.map((o) => o.duration || 0)),
      appealText: appealText.slice(0, 120)
    };

    let checked;
    const verdict = await judgeWithAI({
      orderId: '14',
      scenario: '异常组核查与申诉建议',
      input: compactInput,
      // Never send an unpaired rating, a credit score or an identity to the assistant.
      context: { caseData: {rule:targetCase.rule,items:targetCase.items.map(o=>({
        duration:o.duration,ratings:Q.revealed(o)?{a:o.ratings[o.from],b:o.ratings[o.to]}:null
      }))}, appealText },
      skipRemote,
      fallbackJudge: args=>(checked=localCreditReasoner(args))
    });

    if(version!==this.caseVersion(key))throw Object.assign(Error('复核期间材料已更新，请重新核对。'),{status:409});
    this.state.aiStats.totalJudged += 1;
    if (verdict.model_source && verdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;

    let appliedEntry = null;
    const mappedDecision =
      verdict.decision === 'UPHOLD_APPEAL'
        ? 'release'
        : verdict.decision === 'CONFIRM_ISOLATION' || verdict.decision === 'DOWNWEIGHT_SPAM' || verdict.decision === 'REJECT_MALICIOUS'
          ? 'confirm'
          : null;

    const canApply=!reviewVersion && !checked.needs_human_review && !verdict.needs_human_review &&
      checked.decision===verdict.decision && checked.checks['履约耗时齐备'];
    if (autoApply && canApply && mappedDecision && targetCase.status !== (mappedDecision === 'release' ? 'released' : 'confirmed') && verdict.confidence >= 0.75) {
      const safeReason = (`AI自动仲裁：${verdict.reasoning || verdict.verdict_label}`).replace(/[\r\n]+/g, ' ').slice(0, 110);
      try {
        const res = Q.review(orders, decisions, {
          key: targetCase.key,
          decision: mappedDecision,
          reason: safeReason.length >= 4 ? safeReason : 'AI自动核验证据并完成仲裁',
          reviewer: '平台管理员',
          at: Q.now()
        });
        this.state.decisions = res.decisions;
        this.state.log.push(res.entry);
        appliedEntry = res.entry;
        if (mappedDecision === 'release') this.state.aiStats.autoReleased += 1;
        else this.state.aiStats.autoConfirmed += 1;
      } catch {
        // 若理由含拦截特征或状态未变，只保留建议不强行变更
      }
    } else if (verdict.decision === 'ESCALATE_REVIEW') {
      this.state.aiStats.escalated += 1;
    }

    const stored = {
      ...verdict,
      checks:checked.checks,
      ...(!appliedEntry&&{
        auto_executed:false,needs_human_review:true,
        suggested_action:'请核对履约证据，由复核人确认是否恢复计分。',
        reasoning:checked.needs_human_review ? checked.reasoning :
          checked.decision!==verdict.decision?'陈述含义与原始订单记录存在分歧，保留现状，交复核人决定。':
          verdict.fallback_used||verdict.model_source==='local-reasoning-engine'?
          (mappedDecision==='release'?'申诉提到集中活动。请比对活动时间、任务清单和交接记录，再决定是否恢复计分。':
          mappedDecision==='confirm'?'短时集中完成或相互高评触发核查。请核实交接地点、完成时间和双方说明。':
          '现有材料不足以判断，请与双方核对履约经过。'):verdict.reasoning
      }),
      caseKey: targetCase.key,
      appliedDecision: appliedEntry ? appliedEntry.decision : null,
      adjudicatedAt: new Date().toISOString()
    };
    this.state.aiVerdicts[targetCase.key] = stored;
    this._save();
    return { ok: true, verdict: stored, appliedEntry, state: this.getPublicState() };
  }

  getReport() {
    const { orders, flags, log } = this._computeDerived();
    const rep = Q.report(orders, flags, log);
    if (!Q.personalFree(rep)) {
      throw Object.assign(new Error('报告包含个人敏感信息，已阻止导出'), { status: 400 });
    }
    return rep;
  }

  reset(clearLog = false) {
    this.state.history = [];
    this.state.decisions = [];
    this.state.appeals = [];
    this.state.aiVerdicts = {};
    this.state.log = clearLog ? [] : [...this.state.log, { type: 'reset', at: Q.now() }];
    this._save();
    return this.getPublicState();
  }
}
