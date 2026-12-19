import { SqlState } from '../sqlite-store.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createSeedStore } from './seed.mjs';

export class StoreManager {
  constructor({ dataDir, nowFn = () => new Date() }) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.storePath = path.join(dataDir, 'store.json');
    this.nowFn = nowFn;
    this.db = new SqlState(this.storePath);
    if (this.db.read()===undefined) {
      try { this.db.write(createSeedStore(this.nowFn())); }
      catch(e) { if (e.code!=='STORE_CONFLICT') throw e; }
    }
    this.getState();
  }

  getState() {
    const state = this.db.read();
    if (!state?.counters || !state.meta || !['members', 'coupons', 'orders', 'pointsLedger',
      'templates', 'reminders', 'complianceLogs'].every(key => Array.isArray(state[key]))) {
      throw new Error('账本结构不完整');
    }
    return state;
  }

  // 仅重试同步业务计算；重读最新会员授权和积分，不重放外部操作。
  transaction(change) {
    for (let attempt=0; attempt<8; attempt++) {
      const state=this.getState();
      const result=change(state,this.nowFn());
      if (result?.then) throw Error('事务修改必须同步');
      try { this.db.write(state); return result; }
      catch(e) { if (e.code!=='STORE_CONFLICT' || attempt===7) throw e; }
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
