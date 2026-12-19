import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { sanitize } from './compliance.mjs';

export const INTENT_STATUSES = ['pending', 'ready', 'picked', 'cancelled'];

const PRIVACY_PATTERN = /(?:1[3-9]\d{9}|(?<!\d)\d{17}[\dXx](?!\d)|(?<!\d)\d{16,19}(?!\d)|(?:微信|vx|VX|微信号|QQ|qq|支付宝|收款码|手机号|电话)[:：]?\s*[A-Za-z0-9_-]{4,})/;

/** 拦截顾客提交的隐私信息（手机号、证件号、社交/收款联系方式） */
function assertNoPrivacy(text) {
  const s = String(text || '');
  if (PRIVACY_PATTERN.test(s)) {
    const err = new Error('预约自提仅填昵称与自提时段，请勿填写手机号、证件号或联系方式');
    err.statusCode = 400;
    throw err;
  }
}

function cleanField(value, maxLen, fieldLabel, required = false) {
  const raw = String(value ?? '').trim();
  if (required && !raw) {
    const err = new Error(`请填写${fieldLabel}`);
    err.statusCode = 400;
    throw err;
  }
  if (!raw) return '';
  assertNoPrivacy(raw);
  const cleaned = sanitize(raw).slice(0, maxLen).trim();
  if (required && !cleaned) {
    const err = new Error(`请填写规范的${fieldLabel}`);
    err.statusCode = 400;
    throw err;
  }
  return cleaned;
}

function makePickupCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(4);
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[bytes[i] % chars.length];
  return code;
}

/** 创建顾客预约自提意向单存储（落盘 JSON，重启持久保留） */
export function createIntentStore(file = null) {
  let list = [];
  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (Array.isArray(parsed)) {
        list = parsed.filter((item) => item && typeof item.id === 'string' && typeof item.shopSlug === 'string');
      }
    } catch {
      list = [];
    }
  }

  function persist() {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file + '.tmp', JSON.stringify(list, null, 2));
    renameSync(file + '.tmp', file);
  }

  function save(next) {
    const before=list;
    list=next;
    try{persist()}catch(error){list=before;throw error}
  }
  return {
    all(){return list.slice()},
    listByShop(shopSlug) {
      return list
        .filter((x) => x.shopSlug === shopSlug)
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    },

    count() {
      return list.length;
    },

    create(shop, input = {}, facts = {}) {
      const nickname = cleanField(input.nickname, 20, '顾客昵称', true);
      const slot = cleanField(input.slot, 40, '预计自提时段', true);
      const itemNameRaw = cleanField(input.itemName, 40, '意向商品', false);
      const note = cleanField(input.note, 80, '备注', false);
      const qtyNum = Number(input.quantity ?? 1);
      if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 10) {
        const err = new Error('预约数量需为 1 至 10 的整数');
        err.statusCode = 400;
        throw err;
      }
      let itemName = itemNameRaw || '到摊现选';
      if (itemNameRaw && itemNameRaw !== '到摊现选' && Array.isArray(shop?.products)) {
        const hit = shop.products.find((p) => p.name === itemNameRaw);
        if (hit) itemName = hit.name;
      }
      const now = new Date().toISOString();
      const record = {
        id: 'IT' + Date.now().toString(36).toUpperCase() + randomBytes(2).toString('hex').toUpperCase(),
        shopSlug: shop.slug,
        shopName: shop.name,
        nickname,
        slot,
        itemName,
        quantity: qtyNum,
        note,
        pickupCode: makePickupCode(),
        status: 'pending', ...facts,
        vendorNote: '',
        createdAt: now,
        updatedAt: now,
      };
      save([record,...list]);
      return record;
    },

    updateStatus(shopSlug, id, input = {}) {
      const idx = list.findIndex((x) => x.shopSlug === shopSlug && x.id === id);
      if (idx === -1) {
        const err = new Error('未找到该预约意向单');
        err.statusCode = 404;
        throw err;
      }
      const nextStatus = String(input.status || 'ready').trim();
      if (!INTENT_STATUSES.includes(nextStatus)) {
        const err = new Error('不支持的意向单状态');
        err.statusCode = 400;
        throw err;
      }
      const prior=list[idx];
      if(nextStatus===prior.status)return prior;
      if(!({pending:['ready','cancelled'],ready:['picked','cancelled']})[prior.status]?.includes(nextStatus)){
        throw Object.assign(Error('该预约已处理，不能重复交货或撤回'),{statusCode:409})
      }
      if(nextStatus==='picked'&&Number.isInteger(prior.unitCents)&&prior.unitCents>0&&
        (input.received!==true||input.paidCents!==prior.unitCents*prior.quantity)){
        throw Object.assign(Error('请核对取货码与实收金额后再交货'),{statusCode:409})
      }
      const vendorNote = Object.hasOwn(input, 'vendorNote')
        ? cleanField(input.vendorNote, 60, '摊主回传说明', false)
        : list[idx].vendorNote;
      const updated = {
        ...list[idx],
        status: nextStatus,
        vendorNote,
        updatedAt: new Date().toISOString(),
      };
      if(nextStatus==='picked'){
        updated.pickedAt=updated.updatedAt;
        if(Number.isInteger(prior.unitCents))updated.paidCents=prior.unitCents*prior.quantity;
      }
      save(list.map((row,i)=>i===idx?updated:row));
      return updated;
    },
  };
}
