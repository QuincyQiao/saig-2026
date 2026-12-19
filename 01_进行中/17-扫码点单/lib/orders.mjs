// 订单：后端以「当前菜单」重新核算，快照价不一致或含售罄菜品一律拒收并返回精确差异。
import fs from 'node:fs';
import { writeState } from './storage.mjs';
import { parseDietaryConstraints,hasDietaryConflict } from './dietary.mjs';
import { unknownAvoidance } from './meal-intent.mjs';
import { sanitizeCopy } from './redline.mjs';
import crypto from 'node:crypto';
import { quote, describeIssues, formatPrice, BOX_ID } from './pricing.mjs';
import { HttpError } from './menu.mjs';

export const FLOW = {
  dine: { pending: ['cooking', 'cancelled'], cooking: ['served'], served: [] },
  takeaway: { pending: ['cooking', 'cancelled'], cooking: ['ready'], ready: ['done'], done: [] },
};

function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export class OrderStore {
  constructor({ stateFile = null, persist = false } = {}) {
    this.stateFile = stateFile;
    this.persist = persist && !!stateFile;
    this.orders = [];
    this.requiresApproval = false;
    this.seq = { day: '', n: 0 };
    if (this.persist && fs.existsSync(stateFile)) {
      const s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (!Array.isArray(s?.orders) || !Number.isSafeInteger(s.seq?.n)) throw new Error('订单存档损坏，请检查后重启');
      this.orders = s.orders;
      this.requiresApproval = s.requiresApproval === true;
      this.seq = s.seq;
    }
  }

  setApproval(value) {
    if (typeof value!=='boolean') throw new HttpError(400,'BAD_INPUT','请确认接单方式');
    this.#commit(this.orders,this.seq,value);
  }

  #commit(orders, seq = this.seq, requiresApproval = this.requiresApproval) {
    if (this.persist) writeState(this.stateFile, { seq, orders, requiresApproval });
    this.requiresApproval = requiresApproval;
    this.orders = orders;
    this.seq = seq;
  }

  #replace(order) {
    this.#commit(this.orders.map(o => o.id === order.id ? order : o));
  }

  get(id) {
    return this.orders.find((o) => o.id === id) ?? null;
  }

  list({ active = false, includeOpen = false } = {}) {
    const today = dayKey(Date.now());
    const open = (o) => ['pending', 'cooking', 'ready'].includes(o.status);
    const list = this.orders.filter(o => active ? open(o) : dayKey(o.createdAt) === today || (includeOpen && open(o)));
    return structuredClone(list);
  }

  /**
   * body: { mode:'dine'|'takeaway', table, items:[{id, qty, unitCents}], boxUnitCents?, clientTotalCents, notes[], remark, scanAt }
   */
  create(body, menu, fingerprint, receipt = {}) {
    const mode = body?.mode === 'takeaway' ? 'takeaway' : body?.mode === 'dine' ? 'dine' : null;
    if (!mode) throw new HttpError(400, 'BAD_INPUT', '请选择堂食或打包');
    let table = null;
    if (mode === 'dine') {
      const t = Number(body.table);
      if (!Number.isInteger(t) || t < 1 || t > (menu.shop?.tables ?? 8)) throw new HttpError(400, 'BAD_TABLE', '请选择桌号');
      table = t;
    }
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) throw new HttpError(400, 'EMPTY', '购物车是空的');
    if (items.length > 30) throw new HttpError(400, 'BAD_INPUT', '菜品太多了');
    for (const l of items) {
      if (!Number.isSafeInteger(l?.unitCents)) throw new HttpError(400, 'PRICE_SNAPSHOT_REQUIRED', '缺少下单时看到的单价，请刷新菜单后再提交');
    }
    if (!Number.isSafeInteger(body.clientTotalCents)) throw new HttpError(400, 'PRICE_SNAPSHOT_REQUIRED', '缺少下单时看到的合计金额');

    const q = quote(menu, items, mode);
    const bad = q.issues.filter((i) => i.type === 'bad_qty');
    if (bad.length) throw new HttpError(400, 'BAD_QTY', '数量需要是 1–20 的整数', { issues: bad });
    const blocked = q.issues.filter((i) => i.type === 'sold_out' || i.type === 'missing');
    if (blocked.length) {
      throw new HttpError(409, 'SOLD_OUT', `${describeIssues(blocked)}，请先从购物车移除`, { issues: blocked, quote: stripIssues(q) });
    }
    const changed = q.issues.filter((i) => i.type === 'price_changed');
    if (mode === 'takeaway' && q.boxCount > 0 && Number.isSafeInteger(body.boxUnitCents) && body.boxUnitCents !== q.boxUnitCents) {
      const box = menu.items.find((i) => i.id === BOX_ID);
      changed.push({ type: 'price_changed', id: BOX_ID, name: box?.name ?? '打包盒', clientCents: body.boxUnitCents, currentCents: q.boxUnitCents });
    }
    if (!changed.length && body.clientTotalCents !== q.totalCents) {
      changed.push({ type: 'total_changed', id: '', name: '合计', clientCents: body.clientTotalCents, currentCents: q.totalCents });
    }
    if (changed.length) {
      const msg = changed.map((c) => `${c.name} ${formatPrice(c.clientCents)} → ${formatPrice(c.currentCents)}`).join('；');
      throw new HttpError(409, 'PRICE_CHANGED', `价格刚更新：${msg}。新合计 ${formatPrice(q.totalCents)}，请确认后再下单`, {
        issues: changed,
        quote: stripIssues(q),
      });
    }

    if (!q.lines.length) throw new HttpError(400, 'EMPTY', '请先选择菜品');
    const noteSet = new Set(menu.noteOptions ?? []);
    const rawNotes=(Array.isArray(body.notes)?body.notes:[]).map(String);
    const notes = [...new Set(rawNotes)].filter((n) => noteSet.has(n));
    const remark = String(body.remark ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
    if (remark.length>30)throw new HttpError(400,'BAD_INPUT','备注超过 30 字，请保留完整忌口要求再提交');
    if (!sanitizeCopy(remark).ok) throw new HttpError(422, 'REDLINE', '备注请只填写口味或取餐要求');
    const preference=[...rawNotes,remark].join('，');
    const avoid=[body.avoidAllergens,body.dietaryAvoid,body.avoid].filter(Array.isArray).flat();
    const diet=parseDietaryConstraints(preference,avoid);
    if (body.splitRequired || body.groups?.length || body.requiresConfirmation || diet.hasAllergy ||
        avoid.some(k=>!parseDietaryConstraints('',[k]).avoided.length) ||
        unknownAvoidance(preference,s=>parseDietaryConstraints(s).avoided) ||
        q.lines.some(l=>hasDietaryConflict(menu.items.find(i=>i.id===l.id),diet.avoided))) {
      throw new HttpError(422,'CHECK_REQUIREMENTS','请核对忌口和分单要求，向店员确认后再提交');
    }
    const now = Date.now();
    const day = dayKey(now);
    const seq = { day, n: day === this.seq.day ? this.seq.n + 1 : 1 };
    const scanAt = Number.isSafeInteger(body.scanAt) && body.scanAt <= now && now - body.scanAt < 6 * 3600e3 ? body.scanAt : null;
    const order = {
      ...(fingerprint ? { fingerprint } : {}), ...receipt,
      ...(this.requiresApproval ? {awaitingApproval:true}:{}),
      id: crypto.randomBytes(5).toString('hex'),
      no: String(seq.n).padStart(3, '0'),
      mode,
      table,
      lines: q.lines,
      itemsCents: q.itemsCents,
      boxCount: q.boxCount,
      boxUnitCents: q.boxUnitCents,
      boxCents: q.boxCents,
      totalCents: q.totalCents,
      notes,
      remark,
      status: 'pending',
      createdAt: now,
      scanAt,
      ackAt: null,
      menuVersion: menu.version,
      history: [{ status: 'pending', at: now }],
    };
    this.#commit([...this.orders, order], seq);
    return structuredClone(order);
  }

  /** 后厨屏收到订单（SSE 送达后回执），用于算「扫码→后厨收单」用时 */
  ack(id) {
    const o = structuredClone(this.get(id));
    if (!o) throw new HttpError(404, 'NOT_FOUND', '没有这张单');
    if (!o.ackAt) {
      o.ackAt = Date.now();
      this.#replace(o);
    }
    return structuredClone(o);
  }

  setStatus(id, status) {
    const o = structuredClone(this.get(id));
    if (!o) throw new HttpError(404, 'NOT_FOUND', '没有这张单');
    const allowed = FLOW[o.mode][o.status] ?? [];
    if (!allowed.includes(status)) {
      throw new HttpError(409, 'BAD_TRANSITION', `订单状态已变化，请先核对当前进度`, { from: o.status, allowed });
    }
    const now = Date.now();
    if (o.awaitingApproval) o.awaitingApproval = false;
    o.status = status;
    o.history.push({ status, at: now });
    if (!o.ackAt) o.ackAt = now;
    this.#replace(o);
    return structuredClone(o);
  }

  /** 演示现场复位：清空当日订单并生成 2 笔真实计价的示例单，便于 5 分钟联演随时重开 */
  resetDemo(menu, { seedOrders = true } = {}) {
    const now = Date.now();
    const today = dayKey(now);
    const orders = this.orders.filter((o) => dayKey(o.createdAt) !== today);
    const seq = { day: today, n: 0 };

    if (seedOrders) {
      const seeds = [
        {
          mode: 'dine',
          table: 3,
          items: [{ id: 'yuzi-zhajiang', qty: 1 }, { id: 'egg', qty: 1 }, { id: 'mungbean', qty: 1 }],
          notes: ['微辣', '免葱蒜'],
          remark: '',
          offsetMs: 42000,
          scanOffsetMs: 68000,
          ackOffsetMs: 41990,
          status: 'pending',
        },
        {
          mode: 'takeaway',
          table: null,
          items: [{ id: 'beef-soup', qty: 1 }, { id: 'wonton', qty: 1 }],
          notes: ['面煮软一点'],
          remark: '汤和面分开装',
          offsetMs: 145000,
          scanOffsetMs: 175000,
          ackOffsetMs: 144985,
          status: 'cooking',
        },
      ];
      for (const s of seeds) {
        const usable = s.items.filter((x) => {
          const it = menu.items.find((m) => m.id === x.id);
          return it && !it.hidden && !it.soldOut;
        });
        if (!usable.length) continue;
        const q = quote(menu, usable, s.mode);
        const createdAt = Math.max(now - s.offsetMs, new Date(now).setHours(0, 0, 0, 0));
        const scanAt = now - s.scanOffsetMs;
        const ackAt = Math.max(createdAt, now - s.ackOffsetMs);
        const history = [{ status: 'pending', at: createdAt }];
        if (s.status === 'cooking') history.push({ status: 'cooking', at: Math.min(now, createdAt + 12000) });
        orders.push({
          demo: true,
          id: crypto.randomBytes(5).toString('hex'),
          no: String(++seq.n).padStart(3, '0'),
          mode: s.mode,
          table: s.table,
          lines: q.lines,
          itemsCents: q.itemsCents,
          boxCount: q.boxCount,
          boxUnitCents: q.boxUnitCents,
          boxCents: q.boxCents,
          totalCents: q.totalCents,
          notes: s.notes.filter((n) => (menu.noteOptions ?? []).includes(n)),
          remark: s.remark,
          status: s.status,
          createdAt,
          scanAt,
          ackAt,
          menuVersion: menu.version,
          history,
        });
      }
    }
    this.#commit(orders, seq);
    return this.list();
  }
}

function stripIssues(q) {
  const { issues, ...rest } = q;
  return rest;
}
