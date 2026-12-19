// 菜单存储：读种子菜单，店主改动落盘到 data/menu.state.json；所有对外文案保存前强制过红线守卫。
import fs from 'node:fs';
import { writeState } from './storage.mjs';
import { sanitizeCopy } from './redline.mjs';
import { yuanToCents, formatPrice, BOX_ID } from './pricing.mjs';
import { getItemAllergens, normalizeAllergens } from './dietary.mjs';

export { sanitizeCopy } from './redline.mjs';

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const ART_KINDS = [
  'zhajiang', 'shrimp', 'beef', 'reganmian', 'chili', 'tomato', 'wonton',
  'egg', 'tofu', 'lotus', 'cucumber', 'ricewine', 'mungbean', 'box', 'bowl',
];

const MAX_PRICE_CENTS = 99900;
const clone = (v) => structuredClone(v);

function guardField(field, value, label) {
  const r = sanitizeCopy(value);
  if (!r.ok) {
    throw new HttpError(422, 'REDLINE', `${label}：${r.message}`, { field, hits: r.hits, suggestion: r.clean });
  }
}

function cleanText(v, max, label, { required = false } = {}) {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  if (required && !s) throw new HttpError(400, 'BAD_INPUT', `${label}不能为空`);
  if (Array.from(s).length > max) throw new HttpError(400, 'BAD_INPUT', `${label}最多 ${max} 个字`);
  return s;
}

function parsePrice(body) {
  if (body.priceCents !== undefined) {
    const c = body.priceCents;
    if (!Number.isSafeInteger(c) || c < 0) throw new HttpError(400, 'BAD_PRICE', '价格必须是整数分');
    return c;
  }
  const c = yuanToCents(body.price);
  if (c === null) throw new HttpError(400, 'BAD_PRICE', '价格格式不对，请填写如 18 或 18.5');
  return c;
}

export class MenuStore {
  constructor({ seedFile, stateFile = null, persist = false } = {}) {
    this.seedFile = seedFile;
    this.stateFile = stateFile;
    this.persist = persist && !!stateFile;
    this.seed = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
    let state = null;
    if (this.persist && fs.existsSync(stateFile)) {
      state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (!state?.items) throw new Error('菜单存档损坏，请检查后重启');
    }
    this.data = state ?? { ...clone(this.seed), version: 1, updatedAt: Date.now() };
    this.data.version ??= 1;
    this.#assertClean(this.seed);
    if (state) this.#assertClean(state);
  }

  // 启动时也检查一遍种子/存档，防止有人直接改 json 绕过后台
  #assertClean(data) {
    for (const it of data.items) {
      for (const [f, label] of [['name', '菜名'], ['desc', '介绍']]) guardField(f, it[f], `${it.id} ${label}`);
    }
    for (const n of data.noteOptions) guardField('noteOptions', n, '口味备注');
    guardField('notice', data.shop?.notice, '菜单说明');
  }

  get() {
    return clone(this.data);
  }
  get version() {
    return this.data.version;
  }
  item(id) {
    return this.data.items.find((i) => i.id === id) ?? null;
  }

  #commit(change, patch) {
    const next = { ...this.data, ...patch, version: this.version + 1, updatedAt: Date.now() };
    if (this.persist) writeState(this.stateFile, next);
    this.data = next;
    return { ...change, version: next.version, at: next.updatedAt };
  }

  #applyFields(target, body, { creating = false } = {}) {
    const changes = [];
    const set = (field, value) => {
      if (target[field] === value) return;
      changes.push({ field, from: target[field], to: value });
      target[field] = value;
    };
    if (creating || body.name !== undefined) {
      const name = cleanText(body.name, 16, '菜名', { required: true });
      guardField('name', name, '菜名');
      if (this.data.items.some((i) => i.name === name && i.id !== target.id)) throw new HttpError(400, 'DUP_NAME', `已经有「${name}」了`);
      set('name', name);
    }
    if (creating || body.desc !== undefined) {
      const desc = cleanText(body.desc, 40, '介绍');
      guardField('desc', desc, '介绍');
      set('desc', desc);
    }
    if (creating || body.price !== undefined || body.priceCents !== undefined) {
      const c = parsePrice(body);
      if (c > MAX_PRICE_CENTS) throw new HttpError(400, 'BAD_PRICE', `单价不能超过 ${formatPrice(MAX_PRICE_CENTS)}`);
      if (c === 0 && target.id !== BOX_ID) throw new HttpError(400, 'BAD_PRICE', '菜品价格不能为 0');
      set('priceCents', c);
    }
    if (body.category !== undefined || creating) {
      const cat = body.category ?? 'noodle';
      if (target.id !== BOX_ID && !this.data.categories.some((c) => c.id === cat)) throw new HttpError(400, 'BAD_INPUT', '分类不存在');
      if (target.id !== BOX_ID) set('category', cat);
    }
    if (body.spice !== undefined || creating) {
      const sp = Number(body.spice ?? 0);
      if (![0, 1, 2].includes(sp)) throw new HttpError(400, 'BAD_INPUT', '辣度只能是 0 不辣 / 1 微辣 / 2 中辣');
      set('spice', sp);
    }
    for (const flag of ['soldOut', 'soup', 'soft', 'box', 'signature', 'hidden']) {
      if (body[flag] !== undefined) {
        if (typeof body[flag] !== 'boolean') throw new HttpError(400, 'BAD_INPUT', `${flag} 必须是 true/false`);
        if (target.id === BOX_ID && flag !== 'soldOut') continue;
        set(flag, body[flag]);
      } else if (creating) {
        target[flag] = false;
      }
    }
    if (body.art !== undefined || creating) {
      const art = ART_KINDS.includes(body.art) ? body.art : 'bowl';
      set('art', art);
    }
    if (body.allergens !== undefined || creating) {
      const explicit = body.allergens !== undefined ? normalizeAllergens(body.allergens) : [];
      const inferred = getItemAllergens({ ...target, allergens: explicit });
      const prev = JSON.stringify(target.allergens ?? []);
      const next = JSON.stringify(inferred);
      if (prev !== next) {
        changes.push({ field: 'allergens', from: target.allergens ?? [], to: inferred });
        target.allergens = inferred;
      }
    }
    return changes;
  }

  updateItem(id, body = {}) {
    const item = this.item(id);
    if (!item) throw new HttpError(404, 'NOT_FOUND', '没有这道菜');
    const draft = clone(item);
    const changes = this.#applyFields(draft, body);
    if (!changes.length) return { item: clone(item), changes, version: this.data.version, unchanged: true };
    const items = this.data.items.map((it) => it === item ? draft : it);
    return { item: clone(draft), changes, ...this.#commit({ type: 'item', id }, { items }) };
  }

  addItem(body = {}) {
    const draft = { id: '' };
    this.#applyFields(draft, body, { creating: true });
    draft.id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    if (body.box === undefined) draft.box = draft.category !== 'side';
    const item = {
      id: draft.id, name: draft.name, category: draft.category, priceCents: draft.priceCents, desc: draft.desc,
      spice: draft.spice, signature: draft.signature, soup: draft.soup, soft: draft.soft, box: draft.box,
      art: draft.art, allergens: draft.allergens ?? getItemAllergens(draft), soldOut: draft.soldOut, hidden: draft.hidden,
    };
    const items = [...this.data.items, item];
    return { item: clone(item), changes: [{ field: 'created', to: item.name }], ...this.#commit({ type: 'add', id: item.id }, { items }) };
  }

  setNoteOptions(list) {
    if (!Array.isArray(list)) throw new HttpError(400, 'BAD_INPUT', '口味备注需要是列表');
    const out = [];
    for (const raw of list) {
      const s = cleanText(raw, 8, '口味备注', { required: true });
      guardField('noteOptions', s, '口味备注');
      if (!out.includes(s)) out.push(s);
    }
    if (out.length > 10) throw new HttpError(400, 'BAD_INPUT', '口味备注最多 10 个');
    const from = this.data.noteOptions;
    return { noteOptions: [...out], changes: [{ field: 'noteOptions', from, to: out }], ...this.#commit({ type: 'notes' }, { noteOptions: out }) };
  }

  reset() {
    return this.#commit({ type: 'reset' }, clone(this.seed));
  }
}
