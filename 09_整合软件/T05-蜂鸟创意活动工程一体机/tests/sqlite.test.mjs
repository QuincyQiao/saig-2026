import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createWorkspaces } from '../lib/t05/workspaces.mjs';
import { batch,dbPath } from '../sqlite-store.mjs';

test('签收和项目摘要在同一事务内，故障不留孤立签收，旧令牌不复活',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const create=()=>createWorkspaces(dir,()=>{});
  const office=create(),space=office.active();
  const proposal=space.store.getRaw(space.store.db.latestId);
  const body={signerName:'演示用户',company:'示例展馆',proposalVersion:proposal.version};
  const token=office.tokens(space).clientToken;
  const sql=sql=>batch(dbPath(dir),[{sql}],{write:true});
  sql("CREATE TRIGGER stop_sign BEFORE UPDATE ON documents WHEN NEW.name='projects-index.json' BEGIN SELECT RAISE(ABORT,'stop sign'); END");
  assert.throws(()=>office.sign('default',body),/stop sign|SQLite 操作失败/);
  assert.deepEqual(create().active().signoffs.read(),[]);
  sql("DROP TRIGGER stop_sign");
  const receipt=office.sign('default',body);
  const reloaded=create();
  assert.equal(reloaded.active().signoffs.read()[0].id,receipt.id);
  assert.equal(reloaded.index.projects[0].latestSignoff.id,receipt.id);
  office.applyRestorePayload(office.getBackupPayload(),(x,msg)=>assert.ok(x,msg));
  assert.ok(!office.accepts(office.active(),'client',token));
});
