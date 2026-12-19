import { SqlState } from '../sqlite-store.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { upgradeState } from './operations.mjs';
import { createSeed } from './seed.mjs';

const defaultDir=fileURLToPath(new URL('../data/runtime/',import.meta.url));
export function createStore(dir=process.env.SAIG_DATA_DIR || process.env.DATA_DIR || defaultDir) {
  const db=new SqlState(join(dir,'store.json'));
  let state=db.read();
  if (state===undefined) state=createSeed();
  if (!Number.isSafeInteger(state.revision) || !['menu','orders','reviews','members','campaigns','ledger','auditLogs'].every(k=>Array.isArray(state[k])))
    throw new Error('数据结构不完整，已停止加载');
  function save(next) {
    try { db.write(next); }
    catch(e) {
      if(e.code==='STORE_CONFLICT') state=db.read();
      throw e;
    }
  }
  if (upgradeState(state) || !db.revision) save(state);
  // 每个房间由一个进程负责。所有写事务同步完成，网络等待在事务外进行。
  return {
    dir,
    replace(type,summary,next) {
      next.revision=state.revision+1;
      save(next);
      state=next;
      return {revision:next.revision,type,summary,ts:new Date().toISOString()};
    },
    get state() { return state; },
    commit(type,summary,mutate) {
      const next=structuredClone(state);
      const result=mutate(next);
      if (result?.then) throw new Error('写事务必须同步执行');
      const event={revision:++next.revision,type: result.eventType??type,summary,ts:new Date().toISOString()};
      next.auditLogs.unshift({...event,...result?.audit});
      save(next);
      state=next;
      return {event,result};
    }
  };
}
