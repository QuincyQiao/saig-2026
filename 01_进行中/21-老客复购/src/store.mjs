import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createSeedStore } from './seed.mjs';

export class StoreManager {
  constructor({ dataDir, nowFn = () => new Date() }) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.storePath = path.join(dataDir, 'store.json');
    this.nowFn = nowFn;
    if (!fs.existsSync(this.storePath)) {
      this.transaction(() => {}, true);
    } else {
      this.getState(); // 已有账本损坏时停止启动，禁止自动覆盖。
    }
  }

  getState() {
    const state = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
    if (!state?.counters || !state.meta || !['members', 'coupons', 'orders', 'pointsLedger',
      'templates', 'reminders', 'complianceLogs'].every(key => Array.isArray(state[key]))) {
      throw new Error('账本结构不完整');
    }
    return state;
  }

  // 请求体收齐后再进入同步临界区。锁内重读，提交失败时丢弃本次副本。
  transaction(change, initialize = false) {
    const lock = this.storePath + '.lock';
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      throw Object.assign(new Error('账本正在写入，请稍后重试'), { status: 503 });
    }
    const temp = this.storePath + '.' + randomUUID() + '.tmp';
    try {
      const now = this.nowFn();
      const state = initialize && !fs.existsSync(this.storePath)
        ? createSeedStore(now) : this.getState();
      const result = change(state, now);
      fs.writeFileSync(temp, JSON.stringify(state, null, 2), { mode: 0o600, flag: 'wx', flush: true });
      fs.renameSync(temp, this.storePath);
      return result;
    } finally {
      try { fs.rmSync(temp, { force: true }); }
      finally { fs.unlinkSync(lock); }
    }
  }

  reset() {
    return this.transaction((state, now) => {
      delete state.cardKeys;
      delete state.receipts;
      return Object.assign(state, createSeedStore(now));
    });
  }
}
