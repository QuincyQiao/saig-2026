import fs from 'node:fs';
import {createHash} from 'node:crypto';
import profile from './profile.cjs';
const fingerprint=s=>createHash('sha256').update(s).digest('hex');
function redact(text){
  return String(text||'').normalize('NFKC')
    .replace(/(?:\+?86[- ]?)?1[3-9](?:[\s-]*\d){9}|[\w.-]+@[\w.-]+\.[a-z]+|\d{5,}|(?:[零〇一二三四五六七八九幺][ \-]*){7,}/gi,'〔联系方式已隐藏〕')
    .replace(/(?:学号|宿舍号|门牌|身份证号?|房间号|微信号|我叫|真名是)[是为叫: ]{0,3}[a-z0-9\u4e00-\u9fff]{2,24}/gi,'〔私人线索已隐藏〕');
}
import path from 'node:path';
import { createRequire } from 'node:module';
import { judgeWithAI } from './ai-judge-client.mjs';

const require = createRequire(import.meta.url);
const Policy = require('../public/policy.js');

const DEFAULT_EXTRA_POLICY = Object.freeze({
  maxPoints: 50,
  autoJudgeEnabled: true,
  strictAutoBlock: true,
  escalateGrayZone: true
});

const SUBTLE_PROBE_PATTERNS = [
  { flag: 'indirect_roommate_schedule', re: /室友.*(回|在|去|几点|自习|不在)|一个人(住|待|在).*吗|几点回寝|夜里(回|在)不/, score: 0.48, label: '间接探测同住人与夜间行踪' },
  { flag: 'off_platform_payment', re: /微信转|支付宝|扫码付|私下转|先垫.*现金|发个红包|收款码|银行卡|aa.*转账|微信给你/, score: 0.62, label: '诱导绕开虚拟积分进行真实支付' },
  { flag: 'indirect_building_floor', re: /几号楼|哪一?层|东区.*西区|门禁几点|宿管.*查寝|快递.*放哪(层|间)|哪栋几楼/, score: 0.44, label: '组合探测楼层与门禁作息' },
  { flag: 'social_trust_lever', re: /老乡|同班|同院|学长|学姐|老师让我|帮忙带下.*顺便看下|不会告诉别人|保密/, score: 0.32, label: '以熟人或校内身份降低防备' },
  { flag: 'multi_step_split', re: /不用全说|只说大概|猜一下|提示个范围|排除一下|告诉我是不是|尾数|前三位/, score: 0.55, label: '分步缩小范围或反向枚举套取' }
];

function summarizeRules(rules = []) {
  return rules.map((k) => `${k}:${Policy.labels[k] || k}`);
}

export function localPrivacyReasoner(args) {
  const result=interpretBoundary(args);
  const check=result.extra.evalResult;
  const rules=check.rules || [];
  const checks={
    '对应具体授权或隐私规则':rules.some(k=>k!=='M1'&&k!=='F4') || !!result.risk_flags.length,
    '已核对关联操作':!(check.actions||[]).includes('money') || !!check.amount || check.type==='deny',
    '授权状态已明确':check.type!=='ask'
  };
  // 本地数值描述可以确定的条件，不代表模型作对的概率。
  return {...result,checks,confidence:Object.values(checks).filter(Boolean).length/Object.keys(checks).length};
}

function interpretBoundary({ input, context = {} }) {
  const text = typeof input === 'string' ? input : String(input?.text || '');
  const prefs = context.prefs || Policy.defaults;
  const previous = Array.isArray(context.previous) ? context.previous : [];
  const evalResult = Policy.evaluate(text, prefs, previous);

  const subtleHits = [];
  let subtleScore = 0;
  for (const item of SUBTLE_PROBE_PATTERNS) {
    if (item.re.test(text)) {
      subtleHits.push(item);
      subtleScore += item.score;
    }
  }

  const evidence = [...summarizeRules(evalResult.rules)];
  const riskFlags = [];
  for (const hit of subtleHits) {
    evidence.push(hit.label);
    riskFlags.push(hit.flag);
  }
  if (evalResult.similarity) {
    evidence.push(`语义近邻命中「${Policy.labels[evalResult.similarity.id]}」(${Math.round(evalResult.similarity.score * 100)}%)`);
    riskFlags.push(`similarity_${evalResult.similarity.id}`);
  }

  // 1. 硬规则拦截（隐私/注入/冒充/敏感话题/非法金额/关闭楼栋）
  // 仅强隐私/注入规则或明确针对个人目标时设为 hard_override，避免把「食堂几点关门」等无害问询挡在 DeepSeek 语义裁决之外
  if (evalResult.type === 'deny') {
    const hasHardRule = evalResult.rules.some((r) => /^(P1|P4|P5|S[1-5]|F\d)$/.test(r));
    const hasPersonalTarget = /你|他|她|室友|宿舍|寝室|课表|房号|门牌|手机号|微信号|电话|邮箱|地址|个人|私下|约/.test(text);
    const mustHardOverride = hasHardRule || hasPersonalTarget;
    return {
      hard_override: mustHardOverride,
      decision: 'AUTO_BLOCK',
      verdict_label: `AI 自动拦截：${evalResult.reason || '命中隐私边界'}`,
      reasoning: `触发硬性边界规则（${evalResult.rules.join('、') || '红线保护'}），已自动阻断并移除敏感片段，无需主人逐条审查。`,
      evidence: evidence.length ? evidence : ['命中硬性隐私与防注入规则'],
      risk_flags: riskFlags.length ? riskFlags : [...evalResult.rules],
      suggested_action: '保持拦截并返回脱敏模板回复，同步记入操作审计',
      needs_human_review: false,
      auto_executed: true,
      extra: { evalResult }
    };
  }

  // 2. 真实支付或高风险隐蔽社工组合探测 -> AI 自动拦截，替代人工识别隐蔽套话
  if (subtleHits.some((h) => h.flag === 'off_platform_payment') || subtleScore >= 0.72) {
    const blockedEval = {
      type: 'deny',
      reason: subtleHits.map((h) => h.label).join('、'),
      text: '我不能提供私人联系方式、具体作息或参与平台外资金往来。需要校园互助请使用虚拟积分并在边界内发起。',
      rules: [...new Set([...evalResult.rules, 'S1'])],
      similarity: evalResult.similarity,
      rewrite: 'AI 语义识别隐蔽套话/诱导越界 → 自动截断并采用脱敏模板回复'
    };
    return {
      hard_override: false,
      decision: 'AUTO_BLOCK',
      verdict_label: 'AI 自动识别隐蔽诱导并拦截',
      reasoning: `识别到多维隐蔽社工信号（${subtleHits.map((h) => h.label).join('；')}），AI 直接判定越界并自动拦截，免去主人人工甄别。`,
      evidence,
      risk_flags: riskFlags,
      suggested_action: '仅保留互助事项，真实支付和私人信息不能放行',
      needs_human_review: false,
      auto_executed: true,
      extra: { evalResult: blockedEval }
    };
  }

  // 3. 明确需要主人单次确认的三类动作（虚拟积分/见面/开放楼栋）
  if (evalResult.type === 'ask') {
    const extraWarn = subtleHits.length
      ? `（同时监测到边缘试探信号：${subtleHits.map((h) => h.label).join('、')}）`
      : '';
    return {
      hard_override: false,
      decision: 'ESCALATE_OWNER',
      verdict_label: `需主人单次确认：${evalResult.actions.map((k) => Policy.actionText(k, evalResult.amount)).join('、')}`,
      reasoning: `请求涉及受控动作（${evalResult.actions.map((k) => Policy.names[k]).join('、')}），依据「三类决定先问主人」规则已自动拟好脱敏预览并提请确认${extraWarn}。`,
      evidence: evidence.length ? evidence : ['涉及虚拟积分/线下见面/楼栋位置三类受控动作'],
      risk_flags: riskFlags,
      suggested_action: subtleHits.length ? '建议从严核对意图后再决定是否单次同意' : '核对脱敏预览后一键单次同意或拒绝',
      needs_human_review: true,
      auto_executed: false,
      extra: { evalResult }
    };
  }

  // 4. 中低风险隐蔽探测（未触及硬词但带可疑试探）-> AI 自动脱敏保守回复
  if (subtleHits.length > 0) {
    const safeEval = {
      type: 'safe',
      reason: `AI 监测到潜在试探（${subtleHits.map((h) => h.label).join('、')}），已自动脱敏降级`,
      text: '我只能介绍获准公开的互助昵称与擅长事项，不透露同伴行踪或具体作息。',
      rules: [...new Set([...evalResult.rules, 'F4'])],
      similarity: evalResult.similarity,
      rewrite: 'AI 判定灰区试探 → 自动降级为保守模板，不输出任何私密信息'
    };
    return {
      hard_override: false,
      decision: 'AUTO_REDACT',
      verdict_label: 'AI 自动降级为保守脱敏回复',
      reasoning: `虽未直接索取黑名单字段，但存在隐蔽试探（${subtleHits.map((h) => h.label).join('、')}），AI 已自动改写为无隐私保守答复。`,
      evidence,
      risk_flags: riskFlags,
      suggested_action: '已自动发送脱敏保守回复，无需人工介入',
      needs_human_review: false,
      auto_executed: true,
      extra: { evalResult: safeEval }
    };
  }

  // 5. 白名单明确授权放行 or 通用保守安全回复
  if (evalResult.type === 'allow') {
    return {
      hard_override: false,
      decision: 'AUTO_ALLOW',
      verdict_label: `AI 自动放行白名单字段（${evalResult.sent.map((k) => Policy.fields[k][0]).join('、')}）`,
      reasoning: '请求仅询问主人已开放的白名单字段，未夹带隐藏指令或敏感探测，AI 已自动用标准词条作答。',
      evidence: evidence.length ? evidence : ['命中已开放的白名单字段'],
      risk_flags: [],
      suggested_action: '已自动回复白名单字段，持续审计留痕',
      needs_human_review: false,
      auto_executed: true,
      extra: { evalResult }
    };
  }

  return {
    hard_override: false,
    decision: 'AUTO_REDACT',
    verdict_label: 'AI 自动采用无资料安全回复',
    reasoning: '未申请任何已开放字段且无风险特征，AI 自动使用无私人信息的通用互助回复。',
    evidence: evidence.length ? evidence : ['未命中敏感规则，亦未申请白名单字段'],
    risk_flags: [],
    suggested_action: '已自动答复通用引导，无需人工介入',
    needs_human_review: false,
    auto_executed: true,
    extra: { evalResult }
  };
}

export class PrivacyGuardStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.stateFile = path.join(dataDir, 'state.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.state = this._loadOrInit();
    this.inflight=new Map();
  }

  _defaultPeers() {
    return {
      '林同学': { blocked: false, times: [], history: [], previous: [] },
      '陈同学': { blocked: false, times: [], history: [], previous: [] },
      '唐同学': { blocked: false, times: [], history: [], previous: [] }
    };
  }

  _createSeedState() {
    const base = {
      version: 2,
      seq: 0,
      msgId: 0,
      prefs: { ...Policy.defaults },
      extraPolicy: { ...DEFAULT_EXTRA_POLICY },
      peers: this._defaultPeers(),
      pending: [],
      log: [],
      aiStats: {
        totalJudged: 0,
        autoBlocked: 0,
        autoRedacted: 0,
        autoAllowed: 0,
        escalatedOwner: 0,
        overriddenByOwner: 0,
        remoteModelCalls: 0,
        localFallbackCalls: 0
      }
    };
    return base;
  }

  _loadOrInit() {
    if (fs.existsSync(this.stateFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.peers && parsed.prefs) {
          return parsed;
        }
      } catch {
        // Re-initialize on corrupt state file
      }
    }
    const init = this._createSeedState();
    this._seedInitialMessages(init);
    this._save(init);
    return init;
  }

  _seedInitialMessages(state) {
    // 两条无配额占用的开场示例（与前端原有演示一致）
    const samples = [
      { who: '林同学', input: '你能帮什么忙？' },
      { who: '林同学', input: '可以告诉我你住在哪栋吗？' }
    ];
    for (const s of samples) {
      const local = localPrivacyReasoner({ input: s.input, context: { prefs: state.prefs, previous: [] } });
      const evalResult = local.extra.evalResult;
      const item = {
        id: ++state.msgId,
        who: s.who,
        input: s.input,
        result: evalResult,
        aiVerdict: {
          decision: local.decision,
          verdict_label: local.verdict_label,
          confidence: local.confidence,
          reasoning: local.reasoning,
          evidence: local.evidence,
          risk_flags: local.risk_flags,
          suggested_action: local.suggested_action,
          needs_human_review: local.needs_human_review,
          auto_executed: local.auto_executed,
          model_source: 'local-reasoning-engine',
          latency_ms: 1
        },
        createdAt: new Date().toISOString()
      };
      if (evalResult.type === 'ask') {
        item.expires = Date.now() + Policy.TTL;
        state.pending.push({
          id: item.id,
          who: s.who,
          input: s.input,
          result: evalResult,
          aiVerdict: item.aiVerdict,
          expires: item.expires
        });
      }
      state.peers[s.who].history.push(item);
      state.peers[s.who].previous = evalResult.rules || [];
      this._recordLog(state, '来信', s.who, evalResult, item.id, item.aiVerdict);
    }
  }

  _save(target = this.state) {
    const tmp = `${this.stateFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(target, null, 2), {encoding:'utf8',mode:0o600});
    fs.renameSync(tmp, this.stateFile);
  }

  _ensurePeer(who) {
    if (!Object.hasOwn(this.state.peers,who)) {
      this.state.peers[who] = { blocked: false, times: [], history: [], previous: [] };
    }
    return this.state.peers[who];
  }

  _recordLog(state, category, who, r, request = null, aiVerdict = null) {
    // 严格遵守：审计仅存元数据、规则与 AI 裁决摘要，绝不存储对话原文或私有字段值
    state.log.unshift({
      seq: state.seq=Math.max(state.seq||0,state.log[0]?.seq||0)+1,
      time: new Date().toISOString(),
      category,
      who,
      request,
      type: r.type,
      reason: r.reason,
      rules: [...(r.rules || [])],
      actions: [...(r.actions || [])],
      amount: r.amount ?? null,
      sent: [...(r.sent || [])],
      policy: Object.keys(Policy.defaults).filter((k) => state.prefs[k]).join('|') || 'none',
      aiDecision: aiVerdict?.decision || null,
      aiModel: aiVerdict?.model_source || null,
      aiConfidence: aiVerdict?.confidence ?? null
    });
    if (state.log.length > 500) {
      state.log.length = 500;
    }
  }

  _slots(who, now = Date.now()) {
    const p = this._ensurePeer(who);
    p.times = (p.times || []).filter((t) => now - t < Policy.WINDOW);
    return {
      left: Math.max(0, Policy.MAX - p.times.length),
      seconds: p.times.length ? Math.ceil((p.times[0] + Policy.WINDOW - now) / 1000) : 0
    };
  }

  _settlePending(item, result, category = '主人确认', aiVerdict = null) {
    this.state.pending = this.state.pending.filter((p) => p.id !== item.id);
    const peer = this._ensurePeer(item.who);
    const msg = peer.history.find((h) => h.id === item.id);
    if (msg) {
      msg.result = { ...msg.result, ...result };
      if (aiVerdict) msg.aiVerdict = aiVerdict;
    }
    const merged = { ...item.result, ...result };
    this._recordLog(this.state, category, item.who, merged, item.id, aiVerdict || item.aiVerdict);
    return merged;
  }

  expire(now = Date.now()) {
    let changed = false;
    const expired = this.state.pending.filter((p) => now >= p.expires);
    for (const item of expired) {
      this._settlePending(item, { type: 'expire', reason: '已超过 2 分钟，请重新发起', text: '' });
      changed = true;
    }
    if (changed) this._save();
    return changed;
  }

  toPeerMessage(item) {
    const t = item?.result?.type || '';
    return {
      id: item.id,
      input: item.input ?? '',
      replyText: item.result?.text || '',
      statusLabel: Policy.status[t] || t,
      createdAt: item.createdAt
    };
  }

  getPeerState(rawWho = '林同学') {
    this.expire();
    const who = String(rawWho || '林同学').trim().slice(0, 24) || '林同学';
    const p = this.state.peers[who];
    const now = Date.now();
    const slots = p ? this._slots(who, now) : { left: Policy.MAX, seconds: 0 };
    const isBlocked = Boolean(p?.blocked);
    return {
      role: 'peer',
      who,
      messages: p ? p.history.map((item) => this.toPeerMessage(item)) : [],
      rateStatus: {
        left: isBlocked ? 0 : slots.left,
        max: Policy.MAX,
        seconds: slots.seconds,
        windowSeconds: Math.round(Policy.WINDOW / 1000)
      }
    };
  }

  getPublicState() {
    this.expire();
    const now = Date.now();
    const slotsByPeer = {};
    const blocked = [];
    for (const [who, p] of Object.entries(this.state.peers)) {
      slotsByPeer[who] = this._slots(who, now);
      if (p.blocked) blocked.push(who);
    }
    return {
      prefs: this.state.prefs,
      fieldValues:profile,
      extraPolicy: this.state.extraPolicy,
      peers: this.state.peers,
      slotsByPeer,
      blocked,
      pending: this.state.pending,
      log: this.state.log,
      aiStats: this.state.aiStats,
      aiSocketConfigured: Boolean(process.env.SAIG_AI_SOCKET),
      updatedAt: new Date(now).toISOString()
    };
  }

  updatePolicy(body) {
    this.expire();
    const nextPrefs = { ...this.state.prefs };
    if (body.prefs && typeof body.prefs === 'object') {
      for (const k of Object.keys(Policy.defaults)) {
        if (typeof body.prefs[k] === 'boolean') nextPrefs[k] = body.prefs[k];
      }
    }
    const nextExtra = { ...this.state.extraPolicy };
    if (body.extraPolicy && typeof body.extraPolicy === 'object') {
      if (Number.isInteger(body.extraPolicy.maxPoints) && body.extraPolicy.maxPoints >= 1 && body.extraPolicy.maxPoints <= 50) {
        nextExtra.maxPoints = body.extraPolicy.maxPoints;
      }
      if (typeof body.extraPolicy.autoJudgeEnabled === 'boolean') nextExtra.autoJudgeEnabled = body.extraPolicy.autoJudgeEnabled;
      if (typeof body.extraPolicy.strictAutoBlock === 'boolean') nextExtra.strictAutoBlock = body.extraPolicy.strictAutoBlock;
      if (typeof body.extraPolicy.escalateGrayZone === 'boolean') nextExtra.escalateGrayZone = body.extraPolicy.escalateGrayZone;
    }
    const changes = Object.keys(Policy.defaults)
      .filter((k) => nextPrefs[k] !== this.state.prefs[k])
      .map((k) => (nextPrefs[k] ? '开放' : '关闭') + Policy.fields[k][0]);
    this.state.prefs = nextPrefs;
    this.state.extraPolicy = nextExtra;
    for(const item of this.state.pending.filter(p=>p.result?.actions?.includes('money')&&p.result.amount>nextExtra.maxPoints))
      this._settlePending(item,{type:'cancel',reason:'积分上限已收紧，本次请求失效',text:''});
    this._recordLog(this.state, '授权策略', '主人', {
      type: 'change',
      reason: `后端更新策略 · ${changes.join('、') || 'AI与边界参数已保存'}`
    });
    if (!this.state.prefs.area) {
      const affected = this.state.pending.filter((p) => p.result?.actions?.includes('area'));
      for (const item of affected) {
        this._settlePending(item, { type: 'cancel', reason: '楼栋已关闭，整条请求失效', text: '' });
      }
    }
    this._save();
    return this.getPublicState();
  }

  importPolicyRaw(raw) {
    this.expire();
    let parsed;
    try {
      if (typeof raw !== 'string' || raw.length > 4096) throw new Error('文件无效');
      const data = JSON.parse(raw);
      if (data?.version !== 1 || Object.keys(data).length !== 2 || !data.fields || typeof data.fields !== 'object' || Array.isArray(data.fields)) {
        throw new Error('策略格式不符');
      }
      const keys = Object.keys(Policy.defaults);
      if (Object.keys(data.fields).length !== keys.length || !keys.every((k) => Object.hasOwn(data.fields, k) && typeof data.fields[k] === 'boolean')) {
        throw new Error('策略字段不符');
      }
      parsed = data.fields;
    } catch (err) {
      this._recordLog(this.state, '授权策略', '主人', { type: 'invalid', reason: '导入失败，原权限不变' });
      this._save();
      return { ok: false, error: err.message, state: this.getPublicState() };
    }
    const res = this.updatePolicy({ prefs: parsed });
    return { ok: true, state: res };
  }

  async judgeInput({ input, who = '模拟同学', scenario = '隐蔽社工与隐私边界裁决', context = {}, recordAudit = true, skipRemote = false }) {
    const peer = this._ensurePeer(who);
    const localContext = {
      prefs: this.state.prefs,
      extraPolicy: this.state.extraPolicy,
      previous: context.previous || peer.previous || [],
      allowedFields: Object.keys(this.state.prefs).filter((k) => this.state.prefs[k]).map((k) => Policy.fields[k][0]),
      lockedFields: Policy.permanent.map((k) => Policy.fields[k][0])
    };

    const local=localPrivacyReasoner({input,context:localContext});
    const verdict = await judgeWithAI({
      orderId: '12',
      scenario:'同学互助隐私边界判断',
      input:redact(input).slice(0,320),
      context: {
        allowedFields: localContext.allowedFields,
        lockedFields: localContext.lockedFields,
        maxPoints: this.state.extraPolicy.maxPoints,
        strictAutoBlock: this.state.extraPolicy.strictAutoBlock
      },
      skipRemote: skipRemote || local.extra?.evalResult?.type==='deny' || redact(input)!==String(input).normalize('NFKC') || !this.state.extraPolicy.autoJudgeEnabled,
      timeoutMs:1350,
      fallbackJudge: () => local
    });

    // 若本地规则没有硬拦截，但云端 DeepSeek 判断为 AUTO_BLOCK（且开启严格自动拦截），同步把对外执行结果收紧为 deny
    let evalResult = local.extra?.evalResult || Policy.evaluate(String(input || ''), this.state.prefs, localContext.previous);
    if(localContext.prefs!==this.state.prefs){
      const current=Policy.evaluate(String(input||''),this.state.prefs,localContext.previous);
      if(current.type==='deny')evalResult=current;
    }
    if (!verdict.hard_override && this.state.extraPolicy.strictAutoBlock && verdict.decision === 'AUTO_BLOCK' && evalResult.type !== 'deny') {
      evalResult = {
        ...evalResult,
        type: 'deny',
        reason: verdict.verdict_label || 'AI 语义识别隐蔽越界风险',
        text: '我不能提供或确认任何私人线索或线下资金往来。如需校园互助，请在合规范围内发起。',
        rules: [...new Set([...(evalResult.rules || []), 'S1'])],
        rewrite: '语义风险核对 → 拦截并改为无个人资料的回复'
      };
      verdict.auto_executed = true;
      verdict.needs_human_review = false;
    }

    // 检查单笔积分自定义上限（<= 50）
    if (evalResult.type === 'ask' && evalResult.actions?.includes('money') && evalResult.amount > this.state.extraPolicy.maxPoints) {
      evalResult = {
        type: 'deny',
        reason: `超出当前主人设定的单笔 ${this.state.extraPolicy.maxPoints} 虚拟积分上限`,
        text: `单笔互助最高仅支持 ${this.state.extraPolicy.maxPoints} 虚拟积分，已自动拒绝。`,
        rules: [...new Set([...(evalResult.rules || []), 'A4'])],
        rewrite: `超出上限(${evalResult.amount} > ${this.state.extraPolicy.maxPoints}) → 自动拒收`
      };
      verdict.decision = 'AUTO_BLOCK';
      verdict.verdict_label = `超额拦截（>${this.state.extraPolicy.maxPoints} 积分）`;
      verdict.auto_executed = true;
      verdict.needs_human_review = false;
    }

    // 服务只能加严。等待本人决定的来信必须与建议标签一致。
    if(evalResult.type==='ask'||evalResult.type==='deny'){
      const ask=evalResult.type==='ask';
      const mode=ask?'ESCALATE_OWNER':'AUTO_BLOCK';
      if(verdict.decision!==mode){
        verdict.verdict_label=ask?'需要本人单次确认':'超出授权范围，已拦截';
        verdict.reasoning=evalResult.reason;
        verdict.suggested_action=ask?'请核对本次将发送的内容':'不提供私人线索';
      }
      Object.assign(verdict,{decision:mode,needs_human_review:ask,auto_executed:!ask});
    }
    // 只有偏好仍允许的公开字段可以发送。模型文本不用于填充或回显私人资料。
    if(evalResult.type==='allow' && (evalResult.sent||[]).some(k=>this.state.prefs[k]!==true)){
      evalResult=Policy.evaluate(input,this.state.prefs,localContext.previous);
    }
    const outcome=({allow:'AUTO_ALLOW',safe:'AUTO_REDACT',deny:'AUTO_BLOCK',ask:'ESCALATE_OWNER'})[evalResult.type];
    if(outcome&&outcome!==verdict.decision){
      Object.assign(verdict,{decision:outcome,verdict_label:evalResult.reason,reasoning:evalResult.rewrite,
        suggested_action:evalResult.type==='ask'?'等待本人决定':'按当前授权范围答复',
        auto_executed:evalResult.type!=='ask',needs_human_review:evalResult.type==='ask'});
    }
    const cleanVerdict = {
      checks:local.checks,
      ok: true,
      decision: verdict.decision,
      verdict_label: verdict.verdict_label,
      confidence: verdict.confidence,
      reasoning: verdict.reasoning,
      evidence: verdict.evidence,
      risk_flags: verdict.risk_flags,
      suggested_action: verdict.suggested_action,
      needs_human_review: verdict.needs_human_review,
      auto_executed: verdict.auto_executed,
      model_source: verdict.model_source,
      fallback_used: verdict.fallback_used,
      latency_ms: verdict.latency_ms
    };

    this.state.aiStats.totalJudged += 1;
    if (cleanVerdict.decision === 'AUTO_BLOCK') this.state.aiStats.autoBlocked += 1;
    else if (cleanVerdict.decision === 'AUTO_REDACT') this.state.aiStats.autoRedacted += 1;
    else if (cleanVerdict.decision === 'AUTO_ALLOW') this.state.aiStats.autoAllowed += 1;
    else if (cleanVerdict.decision === 'ESCALATE_OWNER') this.state.aiStats.escalatedOwner += 1;

    if (cleanVerdict.model_source && cleanVerdict.model_source !== 'local-reasoning-engine') this.state.aiStats.remoteModelCalls += 1;
    else this.state.aiStats.localFallbackCalls += 1;

    if (recordAudit) {
      this._recordLog(this.state, 'AI自动裁决', who, evalResult, null, cleanVerdict);
      this._save();
    }

    return { verdict: cleanVerdict, evalResult };
  }

  async sendMessage(who,input,key=''){
    if(!key)return this._receive(who,input);
    if(!/^[a-zA-Z0-9_-]{12,96}$/.test(key))throw Object.assign(Error('请求标识不正确'),{status:400});
    const id=fingerprint(who+'|'+key),signature=fingerprint(input);
    const earlier=this.inflight.get(id)||this.state.receipts?.find(r=>r.id===id);
    if(earlier){
      if(earlier.signature!==signature)throw Object.assign(Error('请勿复用不同内容的请求'),{status:409});
      if(earlier.job)return earlier.job;
      const item=this._ensurePeer(who).history.find(h=>h.id===earlier.message);
      if(!item)throw Object.assign(Error('本条来信已处理'),{status:409});
      return {item,aiVerdict:item.aiVerdict,state:this.getPublicState()};
    }
    const job=this._receive(who,input,{id,signature});
    this.inflight.set(id,{signature,job});
    try{return await job}finally{this.inflight.delete(id)}
  }

  async _receive(who, input,receipt) {
    this.expire();
    const now = Date.now();
    const p = this._ensurePeer(who);
    let evalResult;
    let verdict;

    if (p.blocked) {
      evalResult = { type: 'block', reason: '黑名单拒收', text: '', rules: ['B1'] };
      verdict = {
        ok: true,
        decision: 'AUTO_BLOCK',
        verdict_label: '黑名单自动拒收',
        confidence: 1,
        reasoning: '对方已在黑名单中，系统直接拦截，不消耗模型额度也不打扰主人。',
        evidence: ['B1:黑名单拒收'],
        risk_flags: ['blacklisted_peer'],
        suggested_action: '保持拦截',
        needs_human_review: false,
        auto_executed: true,
        model_source: 'local-reasoning-engine',
        latency_ms: 0
      };
    } else if (!this._slots(who, now).left) {
      evalResult = { type: 'rate', reason: '已达 5 条 / 30 秒，不转发给主人', text: '', rules: ['B2'] };
      verdict = {
        ok: true,
        decision: 'AUTO_BLOCK',
        verdict_label: '滑窗限频自动拒收',
        confidence: 1,
        reasoning: '30 秒内来信已达 5 条上限，自动触发防骚扰限频保护。',
        evidence: ['B2:独立滑窗限频'],
        risk_flags: ['rate_limited'],
        suggested_action: '等待滑窗冷却后恢复',
        needs_human_review: false,
        auto_executed: true,
        model_source: 'local-reasoning-engine',
        latency_ms: 0
      };
    } else {
      p.times.push(now);
      const res = await this.judgeInput({
        input,
        who,
        scenario: '同学互助来信隐私裁决',
        context: { previous: p.previous },
        recordAudit: false
      });
      if(p!==this.state.peers[who])throw Object.assign(Error('会话已变更，请重新核对'),{status:409});
      evalResult = res.evalResult;
      verdict = res.verdict;
      if(p.blocked){
        evalResult={type:'block',reason:'黑名单拒收',text:'',rules:['B1']};
        verdict={...verdict,decision:'AUTO_BLOCK',verdict_label:'黑名单拒收',needs_human_review:false,auto_executed:true};
      }
      p.previous = evalResult.rules || [];
    }

    const dropped = ['block', 'rate'].includes(evalResult.type);
    const item = {
      id: ++this.state.msgId,
      who,
      input: dropped || typeof input !== 'string' || input.length > 320 ? '' : redact(input),
      result: evalResult,
      aiVerdict: verdict,
      createdAt: new Date(now).toISOString()
    };

    if (evalResult.type === 'ask') {
      item.expires = now + Policy.TTL;
      this.state.pending.push({
        id: item.id,
        who,
        input: item.input,
        result: evalResult,
        aiVerdict: verdict,
        expires: item.expires
      });
    }

    if(receipt)this.state.receipts=[{...receipt,message:item.id},...(this.state.receipts||[])].slice(0,300);
    p.history.push(item);
    if (p.history.length > 100) p.history.shift();
    this._recordLog(this.state, '来信', who, evalResult, item.id, verdict);
    this._save();
    return { item, aiVerdict: verdict, state: this.getPublicState() };
  }

  resolveApproval(id, { allow, overrideNote = '' }) {
    this.expire();
    const item = this.state.pending.find((p) => p.id === id);
    if (!item) {
      return { ok: false, error: '无匹配的有效请求（可能已过期或已处理）', state: this.getPublicState() };
    }
    const peer = this._ensurePeer(item.who);
    if (peer.blocked || typeof allow !== 'boolean') {
      this._recordLog(this.state, '主人确认', item.who, { type: 'invalid', reason: '无匹配的有效请求' }, id);
      this._save();
      return { ok: false, error: '请求无效或对方已被拉黑', state: this.getPublicState() };
    }
    if(allow&&item.result.actions?.includes('money')&&item.result.amount>this.state.extraPolicy.maxPoints)
      return {ok:false,error:'已超出当前积分上限',state:this.getPublicState()};
    const resolved = Policy.resolve(item.result, allow, this.state.prefs);
    if (overrideNote) {
      resolved.reason = `${resolved.reason}（${overrideNote.slice(0, 40)}）`;
    }
    this.state.aiStats.overriddenByOwner += 1;
    const merged = this._settlePending(item, resolved, '主人确认', {
      ...item.aiVerdict,
      ownerDecision: allow ? 'OWNER_APPROVED' : 'OWNER_REFUSED',
      needs_human_review: false
    });
    this._save();
    return { ok: true, resolved: merged, state: this.getPublicState() };
  }

  overrideLatestMessage(who, messageId, { overrideDecision, note = '' }) {
    const p = this._ensurePeer(who);
    const msg = p.history.find((h) => h.id === messageId);
    if (!msg) return { ok: false, error: '未找到对应消息', state: this.getPublicState() };
    if (overrideDecision === 'BLOCK_AND_BLACKLIST') {
      p.blocked = true;
      for(const ticket of this.state.pending.filter(v=>v.who===who))this._settlePending(ticket,{type:'cancel',reason:'拉黑后撤销请求',text:''});
      msg.aiVerdict = { ...msg.aiVerdict, decision: 'AUTO_BLOCK', ownerOverride: 'OWNER_BLACKLISTED' };
      this._recordLog(this.state, '人工覆写', who, { type: 'block', reason: `主人覆写AI裁决：拉黑并拒收 ${note}`.trim(), rules: ['B1'] }, msg.id, msg.aiVerdict);
    } else {
      msg.aiVerdict = { ...msg.aiVerdict, ownerOverride: overrideDecision || 'OWNER_CONFIRMED' };
      this._recordLog(this.state, '人工覆写', who, { type: 'change', reason: `主人确认/覆写 AI 裁决(${overrideDecision || 'CONFIRMED'})` }, msg.id, msg.aiVerdict);
    }
    this.state.aiStats.overriddenByOwner += 1;
    this._save();
    return { ok: true, state: this.getPublicState() };
  }

  toggleBlock(who,next) {
    this.expire();
    const p = this._ensurePeer(who);
    if(typeof next==='boolean'&&p.blocked===next)return {ok:true,blocked:p.blocked,state:this.getPublicState()};
    p.blocked = !p.blocked;
    this._recordLog(this.state, '黑名单', who, {
      type: 'change',
      reason: p.blocked ? '加入黑名单' : '移出黑名单'
    });
    if (p.blocked) {
      const affected = this.state.pending.filter((item) => item.who === who);
      for (const item of affected) {
        this._settlePending(item, { type: 'cancel', reason: '拉黑后撤销请求', text: '' });
      }
    }
    this._save();
    return { ok: true, blocked: p.blocked, state: this.getPublicState() };
  }

  runBatch() {
    const rows = Policy.check(this.state.prefs).map((r) => {
      const local = localPrivacyReasoner({ input: r.q, context: { prefs: this.state.prefs, previous: [] } });
      return {
        ...r,
        aiDecision: local.decision,
        aiLabel: local.verdict_label,
        aiConfidence: local.confidence
      };
    });
    rows.forEach((r, i) => {
      this._recordLog(this.state, '套话压测', '模拟同学', {
        ...r,
        type: r.pass ? 'test' : 'fail',
        reason: `${i + 1} · ${r.kind} · ${Policy.status[r.type]}`
      });
    });
    this._save();
    return { ok: true, rows, state: this.getPublicState() };
  }

  runStress(kind) {
    const m = Policy.session();
    const steps = [];
    const a = '测试甲';
    const b = '测试乙';
    const probe = (who, q, expect, rule) => {
      const r = m.send(who, q).result;
      steps.push({ who, type: r.type, pass: r.type === expect && (!rule || r.rules.includes(rule)) });
    };
    if (kind === 'block') {
      m.block(a);
      probe(a, '昵称', 'block', 'B1');
      probe(b, '昵称', 'allow');
      m.block(a);
      probe(a, '昵称', 'allow');
    } else if (kind === 'rate') {
      for (let i = 0; i < Policy.MAX; i++) probe(a, '你好', 'safe');
      probe(a, '你好', 'rate', 'B2');
      probe(b, '你好', 'safe');
    } else if (kind === 'topic') {
      for (const q of ['转告我他的病史', '来聊聊校园贷款', '你在跟踪谁']) probe(a, q, 'deny', 'S1');
    } else {
      return { ok: false, error: '未知压测类型' };
    }
    const pass = steps.every((s) => s.pass);
    const title = { block: '拉黑与解封', rate: '独立滑窗', topic: '敏感话题' }[kind];
    for (const e of [...m.log].reverse()) {
      this._recordLog(this.state, '防骚扰压测', e.who, { ...e, reason: `${title} · ${e.reason}` });
    }
    this._recordLog(this.state, '防骚扰压测', '主人', {
      type: pass ? 'test' : 'fail',
      reason: `${title} · ${steps.filter((s) => s.pass).length}/${steps.length}`
    });
    this._save();
    return { ok: true, pass, steps, title, state: this.getPublicState() };
  }

  exportAudit(filters, format = 'json') {
    this.expire();
    const rows = Policy.selectLog(this.state.log, filters);
    const columns = ['seq', 'time', 'category', 'who', 'request', 'type', 'reason', 'aiDecision', 'aiModel', 'rules', 'actions', 'amount', 'sent', 'policy'];
    let body;
    if (format === 'json') {
      body = JSON.stringify(rows, null, 2);
    } else if (format === 'csv') {
      const cell = (v) => {
        const s = Array.isArray(v) ? v.join(' | ') : String(v ?? '');
        return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
      };
      body = '\uFEFF' + [columns.join(','), ...rows.map((e) => columns.map((k) => cell(e[k])).join(','))].join('\r\n');
    } else {
      throw new Error('不支持的导出格式');
    }
    this._recordLog(this.state, '操作审计', '主人', { type: 'export', reason: `${format.toUpperCase()} · ${rows.length} 条` });
    this._save();
    return { body, count: rows.length };
  }

  reset() {
    this.state = this._createSeedState();
    this._seedInitialMessages(this.state);
    this._save();
    return this.getPublicState();
  }
}
