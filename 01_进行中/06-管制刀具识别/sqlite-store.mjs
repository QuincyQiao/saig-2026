// 同一份模块随每个能独立启动的应用分发。Node 22 使用内置 SQLite，
// Node 20 的评审主机通过 Python 标准库执行同一批参数化语句。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const Database = process.env.SAIG_SQLITE_DRIVER === 'python' ? null :
  process.getBuiltinModule?.('node:sqlite')?.DatabaseSync;
const absolute = file => path.resolve(file instanceof URL ? fileURLToPath(file) : file);
export const dbPath = dir => path.join(absolute(dir), 'saig.sqlite');
const conflict = () => Object.assign(new Error('记录已由另一端更新，请刷新后重试'), {
  code:'STORE_CONFLICT', status:409, statusCode:409, httpStatus:409,
});
const python = String.raw`
import sys, json, sqlite3
file, setup, ops, write = json.load(sys.stdin.buffer)
db = sqlite3.connect(file, timeout=5, isolation_level=None)
db.row_factory = sqlite3.Row
try:
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('PRAGMA synchronous=FULL')
    if setup:
        import time
        deadline = time.monotonic()+5
        while True:
            try:
                db.execute('PRAGMA journal_mode=WAL').fetchone()
                break
            except sqlite3.OperationalError as exc:
                if 'locked' not in str(exc).lower() or time.monotonic() >= deadline: raise
                time.sleep(.012)
        for sql in setup: db.execute(sql)
    db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
    out = []
    for op in ops:
        if 'many' in op:
            c = db.executemany(op['sql'], op['many'])
        else:
            c = db.execute(op['sql'], op.get('args', []))
        if 'expect' in op and c.rowcount != op['expect']:
            db.rollback()
            print('null')
            sys.exit()
        out.append([dict(r) for r in c] if op.get('read') else c.rowcount)
    db.commit()
    sys.stdout.buffer.write(json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode())
finally:
    db.close()
`;

// Each batch owns its connection. No user input is interpolated into SQL or argv.
export function batch(file, ops, { setup=[], write=false }={}) {
  if (setup.length) {
    fs.mkdirSync(path.dirname(file), { recursive:true, mode:0o700 });
    fs.closeSync(fs.openSync(file, 'a', 0o600));
  }
  if (!Database) {
    const exe = fs.existsSync('/usr/bin/python3.11') ? '/usr/bin/python3.11' : 'python3';
    const input = Buffer.from(JSON.stringify([file,setup,ops,write]));
    const options = { encoding:'utf8', maxBuffer:64*1024*1024, timeout:15000 };
    let fd, p;
    try {
      if (input.length <= 48*1024) options.input=input;
      else {
        // Large synchronous pipe writes can stall on macOS. Unlink before
        // writing, pass only an open descriptor and leave its cursor at zero.
        const scratch=path.join(path.dirname(file),'.sql-'+randomUUID());
        fd=fs.openSync(scratch,'wx+',0o600);
        fs.unlinkSync(scratch);
        for (let i=0;i<input.length;) i+=fs.writeSync(fd,input,i,input.length-i,i);
        options.stdio=[fd,'pipe','pipe'];
      }
      p=spawnSync(exe, ['-I','-S','-B','-c',python], options);
    } finally { if(fd!==undefined)fs.closeSync(fd); }
    if (p.error || p.status !== 0) throw new Error('SQLite 操作失败，请检查数据目录与 Python 运行环境', {cause:p.error});
    const result = JSON.parse(p.stdout);
    if (!result) throw conflict();
    return result;
  }
  const db = new Database(file);
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL');
    if (setup.length) {
      // Two first opens can race while SQLite changes the journal mode.
      // Only retry this bootstrap step, never replay a committed mutation.
      const deadline=Date.now()+5000;
      for (;;) {
        try { db.exec('PRAGMA journal_mode=WAL'); break; }
        catch (error) {
          if (![5,6].includes(error.errcode & 255) || Date.now()>=deadline) throw error;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,12);
        }
      }
      for (const sql of setup) db.exec(sql);
    }
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    const results = ops.map(({sql,args=[],read,many,expect}) => {
      const stmt = db.prepare(sql);
      if (read) return stmt.all(...args);
      const count = many ? many.reduce((n, row) => n + stmt.run(...row).changes, 0) : stmt.run(...args).changes;
      if (expect !== undefined && count !== expect) throw conflict();
      return count;
    });
    db.exec('COMMIT');
    return results;
  } finally {
    // Closing an uncommitted SQLite transaction rolls back every earlier statement.
    db.close();
  }
}

const schema = [
  'CREATE TABLE IF NOT EXISTS documents (name TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision>0), header TEXT NOT NULL, row_count INTEGER NOT NULL CHECK(row_count>=0))',
  'CREATE TABLE IF NOT EXISTS records (document TEXT NOT NULL REFERENCES documents(name) ON DELETE CASCADE, collection TEXT NOT NULL, position INTEGER NOT NULL, item_id TEXT, value TEXT NOT NULL, PRIMARY KEY(document,collection,position)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS by_item ON records(document,collection,item_id)',
  'CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY, stream TEXT NOT NULL, value TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS by_stream ON events(stream,seq)',
  'CREATE TABLE IF NOT EXISTS streams (name TEXT PRIMARY KEY)',
];
function key(file, dir) {
  const name = path.relative(dir, file);
  if (!name || name.startsWith('..') || path.isAbsolute(name)) throw Error('无效的存储名称');
  return name;
}

// Keep scalar settings in the header. Queries, orders and other collections
// occupy individually addressable rows. Preserve key and array order for audits.
export class SqlState {
  constructor(file, dir=path.dirname(absolute(file))) {
    this.legacy = absolute(file);
    this.db = dbPath(dir);
    this.name = key(this.legacy, absolute(dir));
    this.revision = 0;
    this.snapshots = new WeakMap();
  }
  read(fallback) {
    const args = [this.name];
    const [[doc],rows] = batch(this.db, [
      {sql:'SELECT revision,header,row_count FROM documents WHERE name=?',args,read:true},
      {sql:'SELECT collection,position,value FROM records WHERE document=? ORDER BY collection,position',args,read:true}
    ], { setup:schema });
    if (!doc) {
      if (this.revision) throw Error('数据库记录缺失，已停止写入');
      let raw;
      try { raw = fs.readFileSync(this.legacy, 'utf8'); }
      catch (e) { if(e.code==='ENOENT') {
        if (fallback && typeof fallback==='object') this.snapshots.set(fallback,0);
        return fallback;
      } throw e; }
      const data = JSON.parse(raw);
      try { this.write(data); }
      catch (e) { if(e.code==='STORE_CONFLICT') return this.read(); throw e; }
      return data;
    }
    const data = JSON.parse(doc.header);
    if (doc.row_count !== rows.length) throw Error('数据库记录不完整');
    for (const row of rows) {
      const target = Array.isArray(data) ? data : Object.hasOwn(data,row.collection) && data[row.collection];
      if (!Array.isArray(target) || target.length !== row.position) throw Error('数据库记录顺序异常');
      target.push(JSON.parse(row.value));
    }
    this.revision = doc.revision;
    this.snapshots.set(data,doc.revision);
    return data;
  }
  // Guard a related record (for example the current menu) without replacing it.
  guard(data) {
    const version=this.snapshots.get(data) ?? this.revision;
    return version ? {sql:'UPDATE documents SET revision=revision WHERE name=? AND revision=?',args:[this.name,version],expect:1}
      : {sql:'UPDATE documents SET revision=revision WHERE name=?',args:[this.name],expect:0};
  }
  statements(data, version=this.snapshots.get(data) ?? this.revision) {
    const header = Array.isArray(data) ? [] : {...data};
    const rows = [], sizes=[];
    const add = (k,list) => {
      sizes.push([k,list.length]);
      for (const [n,item] of list.entries()) {
        const id = item?.id ?? item?.orderId ?? item?.seq;
        rows.push([this.name,k,n,id==null ? null : String(id),JSON.stringify(item ?? null)]);
      }
    };
    if (Array.isArray(data)) add('',data);
    else {
      if (!data || typeof data !== 'object') throw Error('仅接受对象或列表');
      for (const [k,v] of Object.entries(data)) if (Array.isArray(v)) { add(k,v); header[k]=[]; }
    }
    const fields = [JSON.stringify(header),rows.length,this.name];
    return [
      version
        ? { sql:'UPDATE documents SET revision=revision+1,header=?,row_count=? WHERE name=? AND revision=?',args:[...fields,version],expect:1 }
        : { sql:'INSERT OR IGNORE INTO documents(header,row_count,name,revision) VALUES(?,?,?,1)',args:fields,expect:1 },
      {sql:'DELETE FROM records WHERE document=?'+sizes.map(()=> ' AND (collection<>? OR position>=?)').join(''),
        args:[this.name,...sizes.flat()]},
      {sql:`INSERT INTO records(document,collection,position,item_id,value) VALUES(?,?,?,?,?)
         ON CONFLICT(document,collection,position) DO UPDATE SET item_id=excluded.item_id, value=excluded.value
         WHERE value<>excluded.value`,many:rows},
    ];
  }
  write(data, version, guards=[]) {
    writeTogether([[this,data,version]],guards);
    return data;
  }
  // Only pass synchronous, side-effect-free mutations. Retry a stale snapshot,
  // never replay a network call, publication or other external operation.
  update(change, initial) {
    for (let i=0; i<8; i++) {
      const state=this.read(structuredClone(initial));
      const result=change(state);
      if (result?.then) throw Error('事务修改必须同步');
      try { this.write(state); return result; }
      catch (e) { if (e.code!=='STORE_CONFLICT' || i===7) throw e; }
    }
  }
}

export function writeTogether(changes, guards=[]) {
  if (!changes.length) return;
  const db=changes[0][0].db;
  const ops=changes.flatMap(([store,data,rev]) => {
    if(store.db!==db) throw Error('同一事务不能跨数据目录');
    return store.statements(data,rev);
  });
  batch(db,[...guards,...ops],{setup:schema,write:true});
  for(const [store,data,rev] of changes) {
    store.revision=(rev ?? store.snapshots.get(data) ?? store.revision)+1;
    store.snapshots.set(data,store.revision);
  }
}

export function stateFiles(dir) {
  const stores=new Map();
  return file => {
    const name=absolute(file);
    if(!stores.has(name)) stores.set(name,new SqlState(name,dir));
    return stores.get(name);
  };
}

// Append-only streams never replace history. Import old lines and the migration
// marker in the same transaction, even if two first readers arrive together.
export class SqlLog {
  constructor(file, parse=JSON.parse) {
    const legacy=absolute(file);
    this.db=dbPath(path.dirname(legacy));
    this.name=path.basename(legacy);
    const args=[this.name];
    if (fs.existsSync(legacy)) {
      const [found]=batch(this.db,[{sql:'SELECT 1 FROM streams WHERE name=?',args,read:true}],{setup:schema});
      if(found.length) return;
      const many=fs.readFileSync(legacy,'utf8').split('\n').filter(Boolean)
        .map(line=>[this.name,JSON.stringify(parse(line))]);
      try {
        batch(this.db,[{sql:'INSERT OR IGNORE INTO streams(name) VALUES(?)',args,expect:1},
          {sql:'INSERT INTO events(stream,value) VALUES(?,?)',many}],{write:true});
      } catch(e) { if(e.code!=='STORE_CONFLICT') throw e; }
    } else batch(this.db,[{sql:'INSERT OR IGNORE INTO streams(name) VALUES(?)',args}],{setup:schema,write:true});
  }
  guard(count) {
    return {sql:'UPDATE streams SET name=name WHERE name=? AND (SELECT count(*) FROM events WHERE stream=?)=?',
      args:[this.name,this.name,count],expect:1};
  }
  append(value,guards=[]) {
    batch(this.db,[...guards,{sql:'INSERT INTO events(stream,value) VALUES(?,?)',args:[this.name,JSON.stringify(value)]}],{write:true});
  }
  read(limit=-1) {
    const [rows]=batch(this.db,[{sql:'SELECT value FROM events WHERE stream=? ORDER BY seq DESC LIMIT ?',args:[this.name,limit],read:true}]);
    return rows.reverse().map(row=>JSON.parse(row.value));
  }
}
