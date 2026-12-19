import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { upgradeState } from './operations.mjs';
import { createSeed } from './seed.mjs';

const defaultDir=fileURLToPath(new URL('../data/runtime/',import.meta.url));
export function createStore(dir=process.env.SAIG_DATA_DIR || process.env.DATA_DIR || defaultDir) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=join(dir,'store.json');
  function save(next) {
    const tmp=path+'.'+randomUUID()+'.tmp';
    try {
      writeFileSync(tmp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true});
      renameSync(tmp,path);
    } finally { rmSync(tmp,{force:true}); }
  }
  let state;
  try {
    state=JSON.parse(readFileSync(path,'utf8'));
    if (!Number.isSafeInteger(state.revision) || !['menu','orders','reviews','members','campaigns','ledger','auditLogs'].every(k=>Array.isArray(state[k])))
      throw new Error('数据文件结构不完整，已停止加载');
  } catch(e) {
    if (e.code!=='ENOENT') throw e;
    state=createSeed();
  }
  if (upgradeState(state)) save(state);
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
