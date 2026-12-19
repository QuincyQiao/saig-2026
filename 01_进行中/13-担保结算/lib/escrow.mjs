import {offerFromTitle,validateOffer} from '../public/offer.mjs';
// SAIG 2026 · 订单 #13 互助单担保结算（沙盒）核心引擎
// 仅虚拟校园互助积分沙盒 · 不接真实支付。全部金额以整数「分」计（1.00 积分 = 100 分）。
// 纯确定性代码：状态机 + 复式记账 + 幂等防重放 + 单笔/每日限额，零外部依赖。

import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { appendAudit, verifyAudit } from './audit.mjs';
import { dirname } from 'node:path';

export const SANDBOX_NOTICE = '仅虚拟校园互助积分沙盒 · 不接真实支付';
const LEGACY_SCHEMA = 'saig13-escrow-ledger/v1';
export const STATE_SCHEMA = 'saig13-escrow-ledger/v2';
export const ESCROW_ID = 'ESCROW_POOL';
export const MINT_ID = 'MINT_ISSUER';

/** 红线：单笔上限默认锁死 50.00 积分，且配置面板也不允许调高到 50.00 以上。 */
export const HARD_SINGLE_CAP_CENTS = 5000;
/** 每日累计上限允许配置的最大值（1000.00 积分）。 */
export const MAX_DAILY_CAP_CENTS = 100000;
export const DEFAULT_CONFIG = Object.freeze({
  singleLimitCents: 5000,
  dailyLimitCents: 20000,
  timeoutSeconds: 180,
});

export const STATUS = Object.freeze({
  CREATED: 'CREATED',
  FROZEN_WAITING: 'FROZEN_WAITING',
  IN_PROGRESS: 'IN_PROGRESS',
  RELEASED: 'RELEASED',
  TIMEOUT_REFUNDED: 'TIMEOUT_REFUNDED',
  DISPUTED: 'DISPUTED',
  ARBITRATED_REFUND: 'ARBITRATED_REFUND',
  ARBITRATED_RELEASE: 'ARBITRATED_RELEASE',
  ARBITRATED_SPLIT: 'ARBITRATED_SPLIT',
});

export const STATUS_LABELS = Object.freeze({
  CREATED: '已创建',
  FROZEN_WAITING: '已冻结·待接单',
  IN_PROGRESS: '跑腿进行中',
  RELEASED: '已放款',
  TIMEOUT_REFUNDED: '超时已退回',
  DISPUTED: '争议中·资金锁定',
  ARBITRATED_REFUND: '仲裁·全额退回',
  ARBITRATED_RELEASE: '仲裁·全额放款',
  ARBITRATED_SPLIT: '仲裁·比例或定额分账',
});

export const FINAL_STATUSES = Object.freeze([
  STATUS.RELEASED,
  STATUS.TIMEOUT_REFUNDED,
  STATUS.ARBITRATED_REFUND,
  STATUS.ARBITRATED_RELEASE,
  STATUS.ARBITRATED_SPLIT,
]);

/** 合法状态迁移表（唯一真相来源，界面 SVG 与说明文档与之一致）。 */
export const TRANSITIONS = Object.freeze({
  CREATED: [STATUS.FROZEN_WAITING],
  FROZEN_WAITING: [STATUS.IN_PROGRESS, STATUS.TIMEOUT_REFUNDED],
  IN_PROGRESS: [STATUS.RELEASED, STATUS.DISPUTED],
  DISPUTED: [STATUS.ARBITRATED_REFUND, STATUS.ARBITRATED_RELEASE, STATUS.ARBITRATED_SPLIT],
  RELEASED: [],
  TIMEOUT_REFUNDED: [],
  ARBITRATED_REFUND: [],
  ARBITRATED_RELEASE: [],
  ARBITRATED_SPLIT: [],
});

export const ACTION_LABELS = Object.freeze({
  ISSUE: '发行初始积分',
  FREEZE: '下单冻结跑腿费',
  RELEASE: '确认收到·放款',
  TIMEOUT_REFUND: '超时无人接单·退回',
  ARB_REFUND: '仲裁·全额退回',
  ARB_RELEASE: '仲裁·全额放款',
  ARB_SPLIT_RUNNER: '仲裁分账·付跑腿人',
  ARB_SPLIT_REFUND: '仲裁分账·退发起人',
});

export class EscrowError extends Error {
  constructor(code, message, httpStatus = 400, details = undefined) {
    super(message);
    this.name = 'EscrowError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
  toJSON() {
    return { code: this.code, message: this.message, details: this.details };
  }
}

// ───────────────────────── 工具函数 ─────────────────────────

/** 整数分 → "12.50" 字符串。 */
export function fmt(cents) {
  const n = Number(cents) || 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(n));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** 积分金额（"12.5" / 12.5 / "50.00"）→ 整数分；严格校验最多两位小数、必须为正。 */
export function toCents(value, field = 'amount') {
  let s;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new EscrowError('INVALID_AMOUNT', `${field} 不是合法数字`, 400);
    s = String(value);
  } else if (typeof value === 'string') {
    s = value.trim();
  } else {
    throw new EscrowError('INVALID_AMOUNT', `${field} 缺失或类型错误（应为积分数值，如 12.50）`, 400);
  }
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) {
    throw new EscrowError('INVALID_AMOUNT', `${field}="${s}" 非法：须为正数且最多两位小数（单位：虚拟积分）`, 400);
  }
  const [intPart, fracPart = ''] = s.split('.');
  const cents = Number(intPart) * 100 + Number((fracPart + '00').slice(0, 2));
  if (cents <= 0) throw new EscrowError('INVALID_AMOUNT', `${field} 必须大于 0`, 400);
  return cents;
}

/** 北京时间（UTC+8）自然日，用于每日累计限额。 */
export function cnDate(ms) {
  return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function iso(ms) {
  return new Date(ms).toISOString();
}

function sum(list, pick) {
  let s = 0;
  for (const x of list) s += pick(x);
  return s;
}

function cleanText(v, field, { required = false, max = 200 } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new EscrowError('INVALID_INPUT', `${field} 必须是文本`, 400);
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (required && !s) throw new EscrowError('INVALID_INPUT', `${field} 不能为空`, 400);
  if (s.length > max) throw new EscrowError('INVALID_INPUT', `${field} 不能超过 ${max} 个字符`, 400);
  return s;
}

export function normalizeIdempotencyKey(key) {
  if (key === undefined || key === null || key === '') return '';
  if (typeof key !== 'string' || !/^[A-Za-z0-9_\-:.]{1,128}$/.test(key)) {
    throw new EscrowError('INVALID_IDEMPOTENCY_KEY', 'idempotencyKey 只能包含字母数字及 _-:. 且长度 1–128', 400);
  }
  if (Object.hasOwn(Object.prototype, key)) throw new EscrowError('INVALID_IDEMPOTENCY_KEY', '请更换幂等键');
  return key;
}

// ───────────────────────── 持久化 ─────────────────────────

export function loadJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** 原子写：先写临时文件再 rename，进程崩溃也不会留下半截 JSON（也不留任何备份文件）。 */
export function saveJsonAtomic(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode: 0o600, flush: true });
    renameSync(tmp, file);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}

// ───────────────────────── 引擎 ─────────────────────────

export class EscrowEngine {
  /**
   * @param {object} opts
   * @param {object} opts.state  已有账本状态（来自 data/ledger.json）
   * @param {() => number} [opts.now]  可注入时钟（测试用）
   * @param {(state:object)=>void} [opts.onChange]  每次状态变化回调（用于持久化）
   */
  constructor({ state, now = Date.now, onChange = null, auditKey = process.env.ESCROW_AUDIT_KEY || '' } = {}) {
    if (!state || ![STATE_SCHEMA, LEGACY_SCHEMA].includes(state.schema) ||
        (state.schema === STATE_SCHEMA && !Array.isArray(state.audit)) ||
        (state.schema === LEGACY_SCHEMA && 'audit' in state)) {
      throw new EscrowError('INVALID_STATE', '账本状态缺失或 schema 不匹配', 500);
    }
    this.state = state;
    this.now = () => this.txTime ?? now();
    this.onChange = onChange;
    this.auditKey = auditKey;
    if (state.schema === LEGACY_SCHEMA) {
      state.schema = STATE_SCHEMA;
      state.audit = [];
      appendAudit(state, auditKey, iso(now()), 'migration', { previousSchema: LEGACY_SCHEMA });
    }
  }

  /** 由种子文件生成全新沙盒：20 名同学余额通过「发行」分录记账，流水可从 0 完整回放。 */
  static fromSeed(seed, opts = {}) {
    return new EscrowEngine({ state: EscrowEngine.buildInitialState(seed, (opts.now || Date.now)(), opts.auditKey), ...opts });
  }

  static buildInitialState(seed, nowMs = Date.now(), auditKey = process.env.ESCROW_AUDIT_KEY || '') {
    if (!seed || !Array.isArray(seed.students) || seed.students.length === 0) {
      throw new EscrowError('INVALID_SEED', '种子数据缺少 students', 500);
    }
    const ids = new Set();
    const accounts = seed.students.map((s) => {
      if (!/^S\d{2,}$/.test(s.id) || ids.has(s.id)) throw new EscrowError('INVALID_SEED', `同学 id 非法或重复：${s.id}`, 500);
      if (!Number.isInteger(s.available) || s.available < 0) throw new EscrowError('INVALID_SEED', `${s.id} 初始余额必须为非负整数分`, 500);
      ids.add(s.id);
      return {
        id: s.id,
        name: s.name,
        nickname: s.nickname || s.id,
        dorm: s.dorm || '',
        grade: s.grade || '',
        available: 0,
        frozen: 0,
        dailyUsed: 0,
        dailyDate: null,
        fictional: true,
        initialCents: s.available,
      };
    });
    const totalIssued = sum(accounts, (a) => a.initialCents);
    const cfg = { ...DEFAULT_CONFIG };
    const state = {
      schema: STATE_SCHEMA,
      meta: {
        sandbox: true,
        notice: SANDBOX_NOTICE,
        amountUnit: 'cent',
        amountUnitNote: '所有金额字段为整数「分」：1.00 积分 = 100 分',
        createdAt: iso(nowMs),
        totalIssuedCents: totalIssued,
        nextOrderSeq: 1,
        nextTxSeq: 1,
        nextLedgerSeq: 1,
        nextGuardSeq: 1,
      },
      config: cfg,
      configLog: [],
      audit: [],
      accounts,
      escrow: { id: ESCROW_ID, name: seed.escrowAccount?.name || '平台担保托管账户', balance: 0 },
      mint: { id: MINT_ID, name: seed.mintAccount?.name || '虚拟积分发行方（沙盒）', balance: 0 },
      orders: [],
      ledger: [],
      guardLog: [],
      idempotency: {},
    };
    // 发行分录：借 同学可用（转入） / 贷 发行方（转出），发行方余额为负，试算平衡恒为 0。
    const tmp = new EscrowEngine({ state, now: () => nowMs });
    const txId = tmp._nextTxId();
    for (const a of accounts) {
      tmp._post({ txId, action: 'ISSUE', orderId: '', key: 'GENESIS', debit: a.id, credit: MINT_ID, amount: a.initialCents, memo: '沙盒初始化发行虚拟积分（虚构数据）' });
      delete a.initialCents;
    }
    appendAudit(state, auditKey, iso(nowMs), 'issue', { totalIssued });
    return state;
  }

  // ───── 内部：账户 / 记账 ─────

  _changed() {
    if (this.onChange) this.onChange(this.state);
  }

  _commit(action, details) {
    appendAudit(this.state, this.auditKey, iso(this.now()), action, details);
    this._changed();
  }

  _account(id) {
    return this.state.accounts.find((a) => a.id === id) || null;
  }

  _mustStudent(id, field = '同学') {
    const a = typeof id === 'string' ? this._account(id) : null;
    if (!a) throw new EscrowError('ACCOUNT_NOT_FOUND', `${field} ${typeof id === 'string' ? id : ''} 不存在（仅支持预置的 20 名虚拟同学 S01–S20）`, 404);
    return a;
  }

  _accountName(id) {
    if (id === ESCROW_ID) return this.state.escrow.name;
    if (id === MINT_ID) return this.state.mint.name;
    const a = this._account(id);
    return a ? `${a.name}(${a.id})` : id;
  }

  _bal(id) {
    if (id === ESCROW_ID) return this.state.escrow.balance;
    if (id === MINT_ID) return this.state.mint.balance;
    return this._mustStudent(id).available;
  }

  _setBal(id, v) {
    if (id === ESCROW_ID) this.state.escrow.balance = v;
    else if (id === MINT_ID) this.state.mint.balance = v;
    else this._mustStudent(id).available = v;
  }

  _nextTxId() {
    const n = this.state.meta.nextTxSeq++;
    return `TX-${String(n).padStart(6, '0')}`;
  }

  /**
   * 复式记账：借方（转入，余额增加） / 贷方（转出，余额减少），借贷金额恒等。
   * frozen：可选，同步登记发起人冻结余额（担保冻结的明细账）。
   */
  _post({ txId, action, orderId, key, debit, credit, amount, memo = '', frozen = null }) {
    if (!Number.isInteger(amount) || amount <= 0) throw new EscrowError('INTERNAL', '记账金额必须为正整数分', 500);
    if (debit === credit) throw new EscrowError('INTERNAL', '借贷账户不能相同', 500);
    const dB = this._bal(debit);
    const cB = this._bal(credit);
    if (credit !== MINT_ID && cB - amount < 0) {
      throw new EscrowError('INSUFFICIENT_BALANCE', `${this._accountName(credit)} 余额不足`, 422);
    }
    this._setBal(debit, dB + amount);
    this._setBal(credit, cB - amount);
    const row = {
      seq: this.state.meta.nextLedgerSeq++,
      txId,
      time: iso(this.now()),
      action,
      actionLabel: ACTION_LABELS[action] || action,
      orderId: orderId || '',
      idempotencyKey: key || '',
      debitAccount: debit,
      debitName: this._accountName(debit),
      debitBefore: dB,
      debitAfter: dB + amount,
      creditAccount: credit,
      creditName: this._accountName(credit),
      creditBefore: cB,
      creditAfter: cB - amount,
      amountCents: amount,
      frozenAccount: '',
      frozenBefore: null,
      frozenAfter: null,
      memo,
    };
    if (frozen) {
      const acc = this._mustStudent(frozen.id);
      const before = acc.frozen;
      const after = before + frozen.delta;
      if (after < 0) throw new EscrowError('INTERNAL', '冻结余额不能为负', 500);
      acc.frozen = after;
      row.frozenAccount = acc.id;
      row.frozenBefore = before;
      row.frozenAfter = after;
    }
    this.state.ledger.push(row);
    return row;
  }

  _guard(type, info = {}) {
    const entry = {
      seq: this.state.meta.nextGuardSeq++,
      time: iso(this.now()),
      type,
      op: info.op || '',
      orderId: info.orderId || '',
      idempotencyKey: info.key || '',
      code: info.code || type,
      message: info.message || '',
    };
    this.state.guardLog.push(entry);
    if (this.state.guardLog.length > 1000) this.state.guardLog.splice(0, this.state.guardLog.length - 1000);
    return entry;
  }

  recordGuard(type, info = {}) {
    const entry = this._guard(type, info);
    this._changed();
    return entry;
  }

  _order(id) {
    const o = this.state.orders.find((x) => x.id === id);
    if (!o) throw new EscrowError('ORDER_NOT_FOUND', `担保单 ${id} 不存在`, 404);
    return o;
  }

  _transition(order, to, by, note = '') {
    const allowed = TRANSITIONS[order.status] || [];
    if (!allowed.includes(to)) {
      throw new EscrowError('INVALID_TRANSITION', `非法状态迁移：${order.status} → ${to}`, 409, { from: order.status, to, allowed });
    }
    order.status = to;
    order.final = FINAL_STATUSES.includes(to);
    order.history.push({ status: to, at: iso(this.now()), by, note });
  }

  /** 已终局 / 争议锁定等状态的统一拦截（防重复放款的第二道闸）。 */
  _assertStatus(order, expected, opLabel) {
    if (order.status === expected) return;
    if (order.final) {
      throw new EscrowError('ALREADY_SETTLED', `担保单 ${order.id} 已终局（${order.status} ${STATUS_LABELS[order.status]}），拦截重复${opLabel}`, 409, { status: order.status });
    }
    if (order.status === STATUS.DISPUTED) {
      throw new EscrowError('FUNDS_LOCKED', `担保单 ${order.id} 处于争议中，资金已锁定，禁止自动${opLabel}，请走仲裁程序`, 409, { status: order.status });
    }
    throw new EscrowError('INVALID_TRANSITION', `担保单 ${order.id} 当前状态 ${order.status}（${STATUS_LABELS[order.status]}），不能执行「${opLabel}」`, 409, { status: order.status, expected });
  }

  _dailyUsedToday(acc) {
    return acc.dailyDate === cnDate(this.now()) ? acc.dailyUsed : 0;
  }

  _quota(acc) {
    const used = this._dailyUsedToday(acc);
    const { singleLimitCents, dailyLimitCents } = this.state.config;
    const dailyRemaining = Math.max(0, dailyLimitCents - used);
    const maxAllowedNow = Math.max(0, Math.min(singleLimitCents, dailyRemaining, acc.available));
    return {
      singleLimit: fmt(singleLimitCents),
      dailyLimit: fmt(dailyLimitCents),
      dailyUsed: fmt(used),
      dailyRemaining: fmt(dailyRemaining),
      available: fmt(acc.available),
      maxAllowedNow: fmt(maxAllowedNow),
      singleLimitCents,
      dailyLimitCents,
      dailyUsedCents: used,
      dailyRemainingCents: dailyRemaining,
      maxAllowedNowCents: maxAllowedNow,
    };
  }

  /**
   * 事务 + 幂等包装：
   * 1) 同一 idempotencyKey + 相同请求 → 直接返回首次结果（不再记账），记录 IDEMPOTENT_REPLAY 拦截日志；
   * 2) 同一 idempotencyKey + 不同请求 → 409 拒绝；
   * 3) 执行失败 → 状态整体回滚（原子性），并记录拦截日志。
   */
  _tx(op, { orderId = '', key, payload = {} }, fn) {
    key = normalizeIdempotencyKey(key);
    let fingerprint;
    try { fingerprint = JSON.stringify([op, orderId, payload]); }
    catch { throw new EscrowError('INVALID_INPUT', '请求嵌套过深'); }
    if (key) {
      const rec = this.state.idempotency[key];
      if (rec) {
        if (rec.fingerprint === fingerprint) {
          this._guard('IDEMPOTENT_REPLAY', {
            op, orderId: rec.orderId, key,
            message: `幂等拦截：键 ${key} 已于 ${rec.at} 处理（${rec.txId || '无记账'}），本次不重复记账`,
          });
          this._changed();
          return { order: this.getOrder(rec.orderId), txId: rec.txId, replayed: true, firstProcessedAt: rec.at };
        }
        this._guard('IDEMPOTENCY_CONFLICT', { op, orderId, key, code: 'IDEMPOTENCY_KEY_REUSED', message: `幂等键 ${key} 已用于其他请求（${rec.op} ${rec.orderId}），拒绝执行` });
        this._changed();
        throw new EscrowError('IDEMPOTENCY_KEY_REUSED', `幂等键 ${key} 已用于其他请求（${rec.op} ${rec.orderId}），拒绝执行`, 409);
      }
    }
    const backup = structuredClone(this.state);
    try {
      this.txTime = this.now();
      const result = fn();
      if (key) {
        this.state.idempotency[key] = { op, orderId: result.order.id, fingerprint, at: iso(this.now()), txId: result.txId || '' };
      }
      const { order, txId } = result;
      this._commit(op, { orderId: order.id, txId, event: order.history.at(-1),
        dispute: op === 'dispute' ? order.dispute : undefined,
        deliveryProof: op === 'deliver' ? order.deliveryProof : undefined,
        evidence: op === 'evidence' ? order.dispute.supplements.at(-1) : undefined,
        arbitration: order.arbitration, aiJudgment: order.aiJudgment });
      return { ...result, order: this.getOrder(result.order.id), replayed: false };
    } catch (err) {
      this.state = backup;
      if (err instanceof EscrowError) {
        this._guard(err.code === 'INVALID_TRANSITION' || err.code === 'ALREADY_SETTLED' || err.code === 'FUNDS_LOCKED' ? 'STATE_GUARD' : 'REJECTED', {
          op, orderId, key, code: err.code, message: err.message,
        });
        this._changed();
      }
      throw err;
    } finally { this.txTime = undefined; }
  }

  // ───── 公开 API ─────

  getConfig() {
    const c = this.state.config;
    return {
      singleLimit: fmt(c.singleLimitCents),
      dailyLimit: fmt(c.dailyLimitCents),
      timeoutSeconds: c.timeoutSeconds,
      singleLimitCents: c.singleLimitCents,
      dailyLimitCents: c.dailyLimitCents,
      hardSingleCap: fmt(HARD_SINGLE_CAP_CENTS),
      maxDailyCap: fmt(MAX_DAILY_CAP_CENTS),
      defaults: { singleLimit: fmt(DEFAULT_CONFIG.singleLimitCents), dailyLimit: fmt(DEFAULT_CONFIG.dailyLimitCents), timeoutSeconds: DEFAULT_CONFIG.timeoutSeconds },
    };
  }

  /** 实时修改风控配置（单笔上限 ≤ 50.00 红线硬顶）。 */
  updateConfig(patch = {}, operator = '风控管理员') {
    const who = this._staff(operator, '风控管理员');
    const next = { ...this.state.config };
    if (patch.singleLimit !== undefined && patch.singleLimit !== '') {
      const v = toCents(patch.singleLimit, '单笔上限');
      if (v > HARD_SINGLE_CAP_CENTS) {
        this._guard('REJECTED', { op: 'config', code: 'SINGLE_LIMIT_ABOVE_REDLINE', message: `单笔上限 ${fmt(v)} 超过红线硬顶 ${fmt(HARD_SINGLE_CAP_CENTS)}，拒绝保存` });
        this._changed();
        throw new EscrowError('SINGLE_LIMIT_ABOVE_REDLINE', `单笔上限不得超过红线硬顶 ${fmt(HARD_SINGLE_CAP_CENTS)} 积分（50 元等值虚拟积分）`, 422, { hardSingleCap: fmt(HARD_SINGLE_CAP_CENTS) });
      }
      next.singleLimitCents = v;
    }
    if (patch.dailyLimit !== undefined && patch.dailyLimit !== '') {
      const v = toCents(patch.dailyLimit, '每日累计上限');
      if (v > MAX_DAILY_CAP_CENTS) throw new EscrowError('DAILY_LIMIT_TOO_HIGH', `每日累计上限不得超过 ${fmt(MAX_DAILY_CAP_CENTS)} 积分`, 422);
      next.dailyLimitCents = v;
    }
    if (patch.timeoutSeconds !== undefined && patch.timeoutSeconds !== '') {
      if (!['number','string'].includes(typeof patch.timeoutSeconds) || !/^\d+$/.test(patch.timeoutSeconds)) throw new EscrowError('INVALID_INPUT', '超时须为整数');
      const t = Number(patch.timeoutSeconds);
      if (!Number.isInteger(t) || t < 5 || t > 86400) throw new EscrowError('INVALID_INPUT', '接单超时秒数须为 5–86400 的整数', 400);
      next.timeoutSeconds = t;
    }
    const view = c => ({ singleLimit: fmt(c.singleLimitCents), dailyLimit: fmt(c.dailyLimitCents), timeoutSeconds: c.timeoutSeconds });
    const previous = this.state.config;
    const entry = { at: iso(this.now()), operator: who, before: view(previous), after: view(next) };
    this.state.config = next;
    this.state.configLog.push(entry);
    try { this._commit('config', entry); }
    catch (error) {
      this.state.config = previous;
      this.state.configLog.pop();
      this.state.audit.pop();
      throw error;
    }
    return this.getConfig();
  }

  _staff(value, field) {
    const who = cleanText(value, field, { required: true, max: 40 });
    if (/^S\d+$/i.test(who) || this.state.accounts.some(a => a.name === who)) {
      throw new EscrowError('FORBIDDEN_ACTOR', '同学不能充当' + field, 403);
    }
    return who;
  }

  resetConfig(operator = '风控管理员') {
    return this.updateConfig({ singleLimit: fmt(DEFAULT_CONFIG.singleLimitCents), dailyLimit: fmt(DEFAULT_CONFIG.dailyLimitCents), timeoutSeconds: DEFAULT_CONFIG.timeoutSeconds }, operator);
  }

  /** 发起人下单：校验单笔上限 → 当日累计上限 → 可用余额，然后冻结跑腿费至 ESCROW_POOL。 */
  createOrder({ requesterId, amount, title, automatic, idempotencyKey } = {}) {
    if (automatic !== undefined && typeof automatic !== 'boolean') throw new EscrowError('INVALID_INPUT','请设置本单接单方式');
    if (!['string','number'].includes(typeof amount)) throw new EscrowError('INVALID_AMOUNT', '跑腿费必须是积分数值');
    const payload = { requesterId, amount: String(amount), title: title ?? '', automatic };
    return this._tx('create', { key: idempotencyKey, payload }, () => {
      const acc = this._mustStudent(requesterId, '发起人');
      const cents = toCents(amount, '跑腿费');
      const t = cleanText(title, '互助单标题', { max: 40 }) || '帮带饭（虚拟示例）';
      const conflict=validateOffer(offerFromTitle(t),cents);
      if(conflict)throw new EscrowError('INVALID_AMOUNT',conflict,422);
      const today = cnDate(this.now());
      if (acc.dailyDate !== today) {
        acc.dailyDate = today;
        acc.dailyUsed = 0;
      }
      const q = this._quota(acc);
      if (cents > HARD_SINGLE_CAP_CENTS || cents > this.state.config.singleLimitCents) {
        throw new EscrowError('SINGLE_LIMIT_EXCEEDED', `单笔 ${fmt(cents)} 积分超过单笔上限 ${q.singleLimit} 积分，已拦截；${acc.name} 今日剩余额度 ${q.dailyRemaining} 积分`, 422, { ...q, requested: fmt(cents) });
      }
      if (acc.dailyUsed + cents > this.state.config.dailyLimitCents) {
        throw new EscrowError('DAILY_LIMIT_EXCEEDED', `${acc.name} 今日已下单 ${q.dailyUsed} 积分，再下 ${fmt(cents)} 将超过每日累计上限 ${q.dailyLimit} 积分，已拦截；今日剩余额度 ${q.dailyRemaining} 积分`, 422, { ...q, requested: fmt(cents) });
      }
      if (acc.available < cents) {
        throw new EscrowError('INSUFFICIENT_BALANCE', `${acc.name} 可用余额 ${fmt(acc.available)} 积分不足以冻结 ${fmt(cents)} 积分`, 422, { ...q, requested: fmt(cents) });
      }
      const nowMs = this.now();
      const seq = this.state.meta.nextOrderSeq++;
      const order = {
        id: `M13-${String(seq).padStart(4, '0')}`,
        title: t,
        requesterId: acc.id,
        requesterName: acc.name,
        runnerId: null,
        runnerName: null,
        ...(automatic === undefined ? {} : { automatic, offerSeq: seq }),
        amountCents: cents,
        status: STATUS.CREATED,
        final: false,
        createdAt: iso(nowMs),
        expiresAtMs: nowMs + this.state.config.timeoutSeconds * 1000,
        expiresAt: iso(nowMs + this.state.config.timeoutSeconds * 1000),
        acceptedAt: null,
        deliveryProof: null,
        settledAt: null,
        dispute: null,
        arbitration: null,
        settlement: { releasedCents: 0, refundedCents: 0 },
        createKey: idempotencyKey || '',
        txIds: [],
        history: [{ status: STATUS.CREATED, at: iso(nowMs), by: acc.id, note: `下单：${t}` }],
      };
      this.state.orders.push(order);
      const txId = this._nextTxId();
      this._post({ txId, action: 'FREEZE', orderId: order.id, key: idempotencyKey, debit: ESCROW_ID, credit: acc.id, amount: cents, memo: `冻结跑腿费：${t}`, frozen: { id: acc.id, delta: cents } });
      acc.dailyUsed += cents;
      order.txIds.push(txId);
      this._transition(order, STATUS.FROZEN_WAITING, 'SYSTEM', `已冻结 ${fmt(cents)} 积分至 ${ESCROW_ID}，等待接单`);
      return { order, txId };
    });
  }

  // Only a runner's own session can request a hold. The requester cannot pick or sign for a runner.
  setReceiving({runnerId, automatic, minimum, revision} = {}) {
    const runner = this._mustStudent(runnerId);
    const floor = toCents(minimum, '自动接单起点');
    if (floor > HARD_SINGLE_CAP_CENTS || typeof automatic !== 'boolean') throw new EscrowError('INVALID_INPUT','自动接单起点须在 0.01 至 50 积分之间',422);
    const old = runner.receiving || { automatic:true, minimumCents:400, revision:0, since:0 };
    if (old.automatic===automatic && old.minimumCents===floor) return old;
    if (old.revision!==revision) throw new EscrowError('STALE_SETTING','接单偏好已更新，请核对后再保存',409);
    const backup=structuredClone(this.state);
    try {
      const since=(!old.automatic && automatic || floor<old.minimumCents) ? this.state.meta.nextOrderSeq : old.since;
      runner.receiving={automatic, minimumCents:floor, revision:revision+1, since};
      for(const o of this.state.orders) {
        if(o.pendingTake?.runnerId===runnerId && (!automatic || o.amountCents<floor)) this._stopTake(o,runnerId);
      }
      this._commit('receiving',{runnerId,...runner.receiving});
      return runner.receiving;
    } catch(e){this.state=backup;throw e}
  }

  reserveOrder(orderId, {runnerId, idempotencyKey} = {}) {
    return this._tx('reserve',{orderId,key:idempotencyKey,payload:{runnerId}},()=>{
      const order=this._order(orderId);
      this._assertStatus(order,STATUS.FROZEN_WAITING,'自动接单');
      const runner=this._mustStudent(runnerId);
      if(runner.id===order.requesterId)throw new EscrowError('SELF_ACCEPT_FORBIDDEN','不能接自己的互助单',422);
      const prefs=runner.receiving;
      if(order.automatic!==true || prefs?.automatic===false || order.offerSeq<(prefs?.since??0) || order.amountCents<(prefs?.minimumCents??400))
        throw new EscrowError('MANUAL_REQUIRED','这单需要本人决定是否接单',409);
      const until=this.now()+3000;
      if(order.pendingTake || until>=order.expiresAtMs || this.state.orders.some(o=>o.pendingTake?.runnerId===runnerId || o.runnerId===runnerId&&!o.final))
        throw new EscrowError('OFFER_BUSY','当前无法自动接单，请核对互助进展',409);
      order.pendingTake={runnerId,until};
      order.history.push({status:order.status,at:iso(this.now()),by:runnerId,event:'RESERVED',note:'符合接单偏好，3 秒内可以撤销'});
      return {order,txId:''};
    });
  }

  _stopTake(order,by) {
    delete order.pendingTake;
    order.automatic=false;
    order.history.push({status:order.status,at:iso(this.now()),by,event:'WITHDRAW',note:'已取消自动接单，仍可亲自接单'});
  }

  withdrawOrder(orderId,{actorId,idempotencyKey}={}) {
    return this._tx('withdraw',{orderId,key:idempotencyKey,payload:{actorId}},()=>{
      const order=this._order(orderId);
      this._assertStatus(order,STATUS.FROZEN_WAITING,'撤销自动接单');
      if(!order.pendingTake || ![order.requesterId,order.pendingTake.runnerId].includes(actorId))
        throw new EscrowError('FORBIDDEN_ACTOR','仅本单双方可撤销自动接单',403);
      this._stopTake(order,actorId);
      return {order,txId:''};
    });
  }

  sweepReservations() {
    const now=this.now();
    const due=this.state.orders.filter(o=>o.status===STATUS.FROZEN_WAITING && o.pendingTake?.until<=now && now<o.expiresAtMs);
    if(due.length && !this.reconcile().ok)throw new EscrowError('INTEGRITY_ERROR','账本核验异常，已暂停接单',409);
    for(const o of due){
      const {runnerId}=o.pendingTake;
      const prefs=this._mustStudent(runnerId).receiving;
      if(!o.automatic || prefs?.automatic===false || o.amountCents<(prefs?.minimumCents??400) || this.state.orders.some(other=>!other.final&&other.runnerId===runnerId)){
        this.withdrawOrder(o.id,{actorId:runnerId});
      }else{
        this.acceptOrder(o.id,{runnerId},true);
      }
    }
  }

  acceptOrder(orderId, { runnerId, idempotencyKey } = {}, fromReservation=false) {
    return this._tx('accept', { orderId, key: idempotencyKey, payload: { runnerId } }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.FROZEN_WAITING, '接单');
      const runner = this._mustStudent(runnerId, '跑腿同学');
      if (runner.id === order.requesterId) throw new EscrowError('SELF_ACCEPT_FORBIDDEN', '发起人不能接自己的互助单', 422);
      if (this.now() >= order.expiresAtMs) {
        throw new EscrowError('ORDER_EXPIRED', `担保单 ${order.id} 已超过接单时限，将自动退回`, 409);
      }
      if (fromReservation ? order.pendingTake?.runnerId!==runnerId || order.pendingTake.until>this.now() : !!order.pendingTake)
        throw new EscrowError('OFFER_BUSY','可撤销时间内不能提前接单',409);
      if(fromReservation){delete order.pendingTake;order.acceptedBy='mandate'}
      order.runnerId = runner.id;
      order.runnerName = runner.name;
      order.acceptedAt = iso(this.now());
      this._transition(order, STATUS.IN_PROGRESS, runner.id, `${runner.name}${fromReservation ? "按接单偏好自动接单" : " 接单"}`);
      return { order, txId: '' };
    });
  }

  /** 跑腿人提交送达凭证：在 IN_PROGRESS 状态下登记凭证并写入时间轴（不破坏纯状态迁移）。 */
  deliverOrder(orderId, { actorId, note, idempotencyKey } = {}) {
    return this._tx('deliver', { orderId, key: idempotencyKey, payload: { actorId, note: note ?? '' } }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.IN_PROGRESS, '提交送达凭证');
      if (actorId !== order.runnerId) {
        throw new EscrowError('FORBIDDEN_ACTOR', `只有接单跑腿人 ${order.runnerName || ''}(${order.runnerId || ''}) 可以提交送达凭证`, 403);
      }
      const cleanNote = cleanText(note, '送达凭证说明', { max: 200 }) || '已送达指定地点，请发起人核验确认';
      const at = iso(this.now());
      order.deliveryProof = { note: cleanNote, at, by: actorId };
      order.history.push({ status: order.status, event: 'DELIVERED_PROOF', by: actorId, at, note: cleanNote });
      return { order, txId: '' };
    });
  }

  /** 发起人确认收到 → 托管资金放款给跑腿人。幂等 + 状态双重防重放。 */
  releaseOrder(orderId, { actorId, idempotencyKey } = {}) {
    return this._tx('release', { orderId, key: idempotencyKey, payload: { actorId } }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.IN_PROGRESS, '放款');
      if (actorId !== order.requesterId) {
        throw new EscrowError('FORBIDDEN_ACTOR', `只有发起人 ${order.requesterName}(${order.requesterId}) 可以确认收到并放款`, 403);
      }
      const txId = this._nextTxId();
      this._post({ txId, action: 'RELEASE', orderId: order.id, key: idempotencyKey, debit: order.runnerId, credit: ESCROW_ID, amount: order.amountCents, memo: `发起人确认收到，放款给 ${order.runnerName}`, frozen: { id: order.requesterId, delta: -order.amountCents } });
      order.txIds.push(txId);
      order.settlement.releasedCents = order.amountCents;
      order.settledAt = iso(this.now());
      this._transition(order, STATUS.RELEASED, actorId, '确认收到，托管资金放款给跑腿人');
      return { order, txId };
    });
  }

  _refundTimeout(order, by, key, note) {
    delete order.pendingTake;
    const txId = this._nextTxId();
    this._post({ txId, action: 'TIMEOUT_REFUND', orderId: order.id, key, debit: order.requesterId, credit: ESCROW_ID, amount: order.amountCents, memo: note, frozen: { id: order.requesterId, delta: -order.amountCents } });
    order.txIds.push(txId);
    order.settlement.refundedCents = order.amountCents;
    order.settledAt = iso(this.now());
    this._transition(order, STATUS.TIMEOUT_REFUNDED, by, note);
    return txId;
  }

  /** 演示用「快进至超时」：立即按超时规则全额解冻退回发起人。 */
  timeoutOrder(orderId, { idempotencyKey, by = 'DEMO_FAST_FORWARD' } = {}) {
    return this._tx('timeout', { orderId, key: idempotencyKey, payload: {} }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.FROZEN_WAITING, '超时退回');
      const txId = this._refundTimeout(order, by, idempotencyKey, '快进至超时：无人接单，全额解冻退回发起人');
      return { order, txId };
    });
  }

  /** 真实倒计时：服务器每秒扫描，已到期且无人接单的单子自动退回。 */
  sweepTimeouts() {
    const nowMs = this.now();
    const due = this.state.orders.filter(o => o.status === STATUS.FROZEN_WAITING && nowMs >= o.expiresAtMs);
    if (!due.length) return [];
    const backup = structuredClone(this.state);
    try {
      this.txTime = nowMs;
      const ids = due.map(o => {
        this._refundTimeout(o, 'SYSTEM_TIMER', `AUTO-TIMEOUT-${o.id}`, '无人接单，到期全额解冻退回发起人');
        return o.id;
      });
      this._commit('autoTimeout', { ids });
      return ids;
    } catch (error) {
      this.state = backup;
      throw error;
    } finally { this.txTime = undefined; }
  }

  disputeOrder(orderId, { actorId, reason, evidenceTags, idempotencyKey } = {}) {
    return this._tx('dispute', { orderId, key: idempotencyKey, payload: { actorId, reason: reason ?? '', evidenceTags } }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.IN_PROGRESS, '发起争议');
      if (actorId !== order.requesterId && actorId !== order.runnerId) {
        throw new EscrowError('FORBIDDEN_ACTOR', '只有发起人或跑腿人可以发起争议', 403);
      }
      const r = cleanText(reason, '争议理由', { required: true, max: 200 });
      const actor = this._mustStudent(actorId);
      order.dispute = { by: actor.id, byName: actor.name, role: actor.id === order.requesterId ? '发起人' : '跑腿人', reason: r, at: iso(this.now()), evidenceTags: this._tags(evidenceTags), supplements: [] };
      this._transition(order, STATUS.DISPUTED, actor.id, `争议：${r}（积分锁定，等待仲裁）`);
      return { order, txId: '' };
    });
  }

  _tags(tags = []) {
    if (!Array.isArray(tags) || tags.length > 8) throw new EscrowError('INVALID_INPUT', '最多提供 8 个证据标签');
    return [...new Set(tags.map(t => cleanText(t, '证据标签', { required: true, max: 24 })))];
  }

  supplementDispute(orderId, { actorId, reason, evidenceTags, idempotencyKey } = {}) {
    return this._tx('evidence', { orderId, key: idempotencyKey, payload: { actorId, reason, evidenceTags } }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.DISPUTED, '补充证据');
      if (![order.requesterId, order.runnerId].includes(actorId)) throw new EscrowError('FORBIDDEN_ACTOR', '仅当事双方可以补充证据', 403);
      const note = cleanText(reason, '补充说明', { max: 500 });
      const tags = this._tags(evidenceTags);
      if (!note && !tags.length) throw new EscrowError('INVALID_INPUT', '请填写补充说明或证据标签');
      const at = iso(this.now());
      delete order.aiJudgment; // 新证据使此前建议失效，原建议仍在审计链中
      (order.dispute.supplements ??= []).push({ by: actorId, at, reason: note, evidenceTags: tags });
      order.history.push({ status: order.status, event: 'EVIDENCE', by: actorId, at, note, evidenceTags: tags });
      return { order, txId: '' };
    });
  }

  recordJudgment(orderId, judgment) {
    return this._tx('aiJudge', { orderId }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.DISPUTED, '记录裁决建议');
      order.aiJudgment = structuredClone(judgment);
      return { order, txId: '' };
    });
  }

  settleJudgment(orderId, judgment, idempotencyKey) {
    const { decision, recommended_split: split } = judgment;
    const order = this._order(orderId);
    const mode = { RELEASE_TO_HELPER: 'RELEASE', REFUND_REQUESTER: 'REFUND', PARTIAL_SPLIT: 'SPLIT' }[decision];
    if (!mode || judgment.needs_human_review || order.amountCents > HARD_SINGLE_CAP_CENTS ||
        split.held_cents !== 0 || split.helper_cents + split.requester_cents !== order.amountCents) {
      throw new EscrowError('REVIEW_REQUIRED', '不能自动结算，请人工复核', 409);
    }
    if (order.status === STATUS.FROZEN_WAITING && mode === 'REFUND' && this.now() >= order.expiresAtMs) {
      return this._tx('aiExecute', { orderId, key: idempotencyKey, payload: { decision } }, () => {
        order.aiJudgment = judgment;
        const txId = this._refundTimeout(order, 'AI', idempotencyKey, '接单超时，经核验退回');
        return { order, txId };
      });
    }
    return this.resolveOrder(orderId, {
      decision: mode, arbitrator: 'AI · ' + judgment.model_source, opinion: judgment.reasoning,
      runnerAmount: mode === 'SPLIT' ? fmt(split.helper_cents) : undefined, idempotencyKey,
    }, judgment);
  }

  /** 仲裁终局结算：REFUND 全额退回 / RELEASE 全额放款 / SPLIT 按比例分账。 */
  resolveOrder(orderId, { decision, arbitrator, opinion, runnerPercent, runnerAmount, idempotencyKey } = {}, judgment = null) {
    const payload = { decision, arbitrator: arbitrator ?? '', opinion: opinion ?? '', runnerPercent: runnerPercent ?? null, runnerAmount: runnerAmount ?? null };
    const op = judgment ? 'aiExecute' : this._order(orderId).aiJudgment ? 'aiOverride' : 'resolve';
    return this._tx(op, { orderId, key: idempotencyKey, payload }, () => {
      const order = this._order(orderId);
      this._assertStatus(order, STATUS.DISPUTED, '仲裁结算');
      if (judgment) order.aiJudgment = judgment;
      const who = this._staff(arbitrator, '仲裁员');
      const why = cleanText(opinion, '仲裁意见', { required: true, max: 500 });
      const total = order.amountCents;
      let runnerCents;
      let to;
      if (decision === 'REFUND') {
        runnerCents = 0;
        to = STATUS.ARBITRATED_REFUND;
      } else if (decision === 'RELEASE') {
        runnerCents = total;
        to = STATUS.ARBITRATED_RELEASE;
      } else if (decision === 'SPLIT') {
        to = STATUS.ARBITRATED_SPLIT;
        if (runnerAmount !== undefined && runnerAmount !== null && runnerAmount !== '') {
          if (runnerPercent != null && runnerPercent !== '') throw new EscrowError('INVALID_SPLIT', '比例和金额只能选一项');
          runnerCents = toCents(runnerAmount, '跑腿人分得金额');
        } else {
          if (!['number','string'].includes(typeof runnerPercent) || !/^\d{1,2}(?:\.\d{1,8})?$/.test(runnerPercent)) {
            throw new EscrowError('INVALID_SPLIT', '请输入大于 0、小于 100 的比例，最多 8 位小数');
          }
          const [whole, fraction = ''] = String(runnerPercent).split('.');
          const units = Number(whole + fraction.padEnd(8, '0'));
          runnerCents = Math.floor((total * units + 5000000000) / 10000000000);
        }
        if (runnerCents <= 0 || runnerCents >= total) {
          throw new EscrowError('INVALID_SPLIT', `分账后跑腿人应得 ${fmt(runnerCents)}，须介于 0.01 与 ${fmt(total - 1)} 之间；否则请选择全额退回/全额放款`, 400);
        }
      } else {
        throw new EscrowError('INVALID_DECISION', 'decision 必须为 REFUND / RELEASE / SPLIT 之一', 400);
      }
      const refundCents = total - runnerCents;
      const txId = this._nextTxId();
      const basis = decision === 'SPLIT' ? (runnerAmount ? '定额 ' + fmt(runnerCents) : '比例 ' + runnerPercent + '%') : STATUS_LABELS[to];
      const memo = `仲裁员 ${who}（${basis}）：${why}`;
      if (decision === 'REFUND') {
        this._post({ txId, action: 'ARB_REFUND', orderId: order.id, key: idempotencyKey, debit: order.requesterId, credit: ESCROW_ID, amount: total, memo, frozen: { id: order.requesterId, delta: -total } });
      } else if (decision === 'RELEASE') {
        this._post({ txId, action: 'ARB_RELEASE', orderId: order.id, key: idempotencyKey, debit: order.runnerId, credit: ESCROW_ID, amount: total, memo, frozen: { id: order.requesterId, delta: -total } });
      } else {
        this._post({ txId, action: 'ARB_SPLIT_RUNNER', orderId: order.id, key: idempotencyKey, debit: order.runnerId, credit: ESCROW_ID, amount: runnerCents, memo, frozen: { id: order.requesterId, delta: -runnerCents } });
        this._post({ txId, action: 'ARB_SPLIT_REFUND', orderId: order.id, key: idempotencyKey, debit: order.requesterId, credit: ESCROW_ID, amount: refundCents, memo, frozen: { id: order.requesterId, delta: -refundCents } });
      }
      order.txIds.push(txId);
      order.settlement = { releasedCents: runnerCents, refundedCents: refundCents };
      order.arbitration = { decision, basis, arbitrator: who, opinion: why, runnerCents, refundCents, runnerPercent: decision === 'SPLIT' ? Math.round((runnerCents * 10000) / total) / 100 : (decision === 'RELEASE' ? 100 : 0), at: iso(this.now()) };
      if (op === 'aiOverride') order.arbitration.overrides = order.aiJudgment.judgment_id;
      order.settledAt = iso(this.now());
      this._transition(order, to, `ARBITRATOR:${who}`, `${STATUS_LABELS[to]}：跑腿人 ${fmt(runnerCents)} / 退回发起人 ${fmt(refundCents)}`);
      return { order, txId };
    });
  }

  getOrder(orderId) {
    const o = this._order(orderId);
    return { ...structuredClone(o), statusLabel: STATUS_LABELS[o.status], amount: fmt(o.amountCents) };
  }

  listOrders({ status, studentId, q } = {}) {
    const term = q?.trim().toLowerCase();
    return this.state.orders.filter(o => (!status || o.status === status) &&
      (!studentId || [o.requesterId, o.runnerId].includes(studentId)) &&
      (!term || [o.id, o.title, o.requesterName, o.runnerName, o.requesterId, o.runnerId]
        .some(v => v?.toLowerCase().includes(term))))
      .map(o => ({ ...structuredClone(o), statusLabel: STATUS_LABELS[o.status], amount: fmt(o.amountCents) })).reverse();
  }

  accountsView() {
    return this.state.accounts.map((a) => {
      const q = this._quota(a);
      const frozenOrders = this.state.orders.filter(o => !o.final && o.requesterId === a.id)
        .map(({ id, title, status, amountCents }) => ({ id, title, status, amountCents }));
      return { ...a, frozenOrders, dailyUsedToday: q.dailyUsedCents, dailyRemaining: q.dailyRemainingCents, maxAllowedNow: q.maxAllowedNowCents };
    });
  }

  ledgerFor(orderId) {
    return orderId ? this.state.ledger.filter((r) => r.orderId === orderId) : this.state.ledger;
  }

  ledgerCsv(orderId) {
    const cols = [
      ['seq', '序号'], ['txId', '交易号'], ['time', '时间(UTC)'], ['actionLabel', '动作'], ['orderId', '关联单号'], ['idempotencyKey', '幂等键'],
      ['debitName', '借方账户(转入)'], ['debitBefore', '借方变动前'], ['debitAfter', '借方变动后'],
      ['creditName', '贷方账户(转出)'], ['creditBefore', '贷方变动前'], ['creditAfter', '贷方变动后'],
      ['amountCents', '变动金额'], ['frozenAccount', '冻结明细账户'], ['frozenBefore', '冻结前'], ['frozenAfter', '冻结后'], ['memo', '备注'],
    ];
    const money = new Set(['debitBefore', 'debitAfter', 'creditBefore', 'creditAfter', 'amountCents', 'frozenBefore', 'frozenAfter']);
    const esc = (v, isMoney) => {
      let s = v === null || v === undefined ? '' : isMoney ? fmt(v) : String(v);
      if (!isMoney && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // 防 CSV 公式注入
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [cols.map((c) => c[1]).join(',')];
    for (const r of this.ledgerFor(orderId)) lines.push(cols.map(([k]) => esc(r[k], money.has(k))).join(','));
    lines.push(`# ${SANDBOX_NOTICE}；金额单位：虚拟积分；所有数据虚构`);
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  /** 全局对账守恒校验：每一项差额必须恒为 0。 */
  reconcile() {
    const s = this.state;
    const sumAvailable = sum(s.accounts, (a) => a.available);
    const sumFrozen = sum(s.accounts, (a) => a.frozen);
    const openOrders = s.orders.filter((o) => !FINAL_STATUSES.includes(o.status));
    const openFrozen = sum(openOrders, (o) => o.amountCents);
    const total = s.meta.totalIssuedCents;

    // 按发起人核对冻结明细
    const perStudentFrozenMismatch = [];
    for (const a of s.accounts) {
      const expect = sum(openOrders.filter((o) => o.requesterId === a.id), (o) => o.amountCents);
      if (expect !== a.frozen) perStudentFrozenMismatch.push({ id: a.id, frozen: a.frozen, expected: expect });
    }

    // 流水全量回放：从 0 开始逐笔回放，必须与当前余额完全一致，且每行前后余额连续
    const replay = new Map();
    const replayFrozen = new Map();
    let brokenRows = 0;
    let unbalancedRows = 0;
    for (const r of s.ledger) {
      const d = replay.get(r.debitAccount) || 0;
      const c = replay.get(r.creditAccount) || 0;
      if (d !== r.debitBefore || c !== r.creditBefore) brokenRows++;
      if (r.debitAfter - r.debitBefore !== r.amountCents || r.creditBefore - r.creditAfter !== r.amountCents) unbalancedRows++;
      replay.set(r.debitAccount, d + r.amountCents);
      replay.set(r.creditAccount, c - r.amountCents);
      if (r.frozenAccount) {
        const f = replayFrozen.get(r.frozenAccount) || 0;
        if (f !== r.frozenBefore || r.frozenAfter - f !== (r.action === 'FREEZE' ? r.amountCents : -r.amountCents)) brokenRows++;
        replayFrozen.set(r.frozenAccount, r.frozenAfter);
      }
    }
    let replayDiff = 0;
    for (const a of s.accounts) {
      replayDiff += Math.abs((replay.get(a.id) || 0) - a.available) + Math.abs((replayFrozen.get(a.id) || 0) - a.frozen);
    }
    replayDiff += Math.abs((replay.get(ESCROW_ID) || 0) - s.escrow.balance) + Math.abs((replay.get(MINT_ID) || 0) - s.mint.balance);
    const negatives = s.accounts.filter((a) => a.available < 0 || a.frozen < 0).length + (s.escrow.balance < 0 ? 1 : 0);

    const mk = (id, name, formula, left, right, extra = {}) => ({ id, name, formula, left, right, diff: left - right, leftText: fmt(left), rightText: fmt(right), diffText: fmt(left - right), ok: left === right, ...extra });
    const checks = [
      mk('C1', '同学资金守恒', '∑可用余额 + ∑冻结余额 = 发行总积分', sumAvailable + sumFrozen, total),
      mk('C2', '托管账户对账', 'ESCROW_POOL 余额 = ∑未终局担保单冻结金额', s.escrow.balance, openFrozen),
      mk('C3', '冻结明细一致', '∑同学冻结余额 = ESCROW_POOL 余额', sumFrozen, s.escrow.balance, { mismatches: perStudentFrozenMismatch }),
      mk('C4', '试算平衡', '∑同学可用 + ESCROW_POOL + 发行方 = 0', sumAvailable + s.escrow.balance + s.mint.balance, 0),
      mk('C5', '流水回放一致', '逐笔回放全部流水重建余额 − 当前余额 = 0', replayDiff + brokenRows + unbalancedRows, 0, { brokenRows, unbalancedRows }),
    ];
    checks[2].ok &&= perStudentFrozenMismatch.length === 0;
    const audit = verifyAudit(s, this.auditKey);
    const ok = audit.ok && checks.every((c) => c.ok) && negatives === 0;
    return {
      ok, audit,
      checkedAt: iso(this.now()),
      totals: {
        totalIssued: fmt(total), sumAvailable: fmt(sumAvailable), sumFrozen: fmt(sumFrozen), escrowBalance: fmt(s.escrow.balance),
        openOrdersFrozen: fmt(openFrozen), mintBalance: fmt(s.mint.balance), openOrders: openOrders.length, ledgerRows: s.ledger.length, negatives,
      },
      checks,
    };
  }

  /** API / 界面使用的完整快照。 */
  snapshot() {
    return {
      notice: SANDBOX_NOTICE,
      serverTime: this.now(),
      today: cnDate(this.now()),
      meta: this.state.meta,
      config: this.getConfig(),
      configLog: this.state.configLog,
      accounts: this.accountsView(),
      escrow: this.state.escrow,
      mint: this.state.mint,
      orders: this.listOrders(),
      ledger: this.state.ledger,
      guardLog: this.state.guardLog.slice(-200).reverse(),
      idempotencyKeys: Object.keys(this.state.idempotency).length,
      statusLabels: STATUS_LABELS,
      transitions: TRANSITIONS,
      finalStatuses: FINAL_STATUSES,
      reconciliation: this.reconcile(),
    };
  }

  /** 一键重置沙盒到种子初始状态（含风控配置恢复默认）。 */
  reset(seed) {
    const previous = this.state;
    this.state = EscrowEngine.buildInitialState(seed, this.now(), this.auditKey);
    this.state.audit = previous.audit.slice();
    try { this._commit('reset', { previousOrders: previous.orders.length, previousConfig: previous.config }); }
    catch (error) { this.state = previous; throw error; }
    return this.snapshot();
  }
}
