import { batch } from '../sqlite-store.mjs';
import { existsSync, readFileSync } from 'node:fs';

// Monetary columns are integer virtual points in hundredths. A settlement
// publishes the balances, order, double entries, replay keys and audit together.
const schema = [
  'CREATE TABLE IF NOT EXISTS book (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, settings TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, available INTEGER NOT NULL CHECK(available>=0), frozen INTEGER NOT NULL CHECK(frozen>=0), profile TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, requester TEXT NOT NULL REFERENCES accounts(id), runner TEXT REFERENCES accounts(id), cents INTEGER NOT NULL CHECK(cents BETWEEN 1 AND 5000), status TEXT NOT NULL, detail TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS journal (seq INTEGER PRIMARY KEY, tx TEXT NOT NULL, order_id TEXT REFERENCES orders(id), action TEXT NOT NULL, debit TEXT NOT NULL, credit TEXT NOT NULL CHECK(debit<>credit), cents INTEGER NOT NULL CHECK(cents>0), detail TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS order_history ON journal(order_id,seq)',
  "CREATE UNIQUE INDEX IF NOT EXISTS one_freeze ON journal(order_id) WHERE action='FREEZE'",
  "CREATE UNIQUE INDEX IF NOT EXISTS one_outcome ON journal(order_id) WHERE action IN ('RELEASE','TIMEOUT_REFUND','ARB_REFUND','ARB_RELEASE','ARB_SPLIT_RUNNER')",
  'CREATE TABLE IF NOT EXISTS requests (key TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), receipt TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS audit (seq INTEGER PRIMARY KEY, hash TEXT UNIQUE NOT NULL, value TEXT NOT NULL)',
];
const json=JSON.stringify;
const query=sql=>({sql,read:true});

export class LedgerDB {
  constructor(file) {
    this.legacy=file;
    this.path=file.endsWith('.sqlite') ? file : file.replace(/\.json$/,'')+'.sqlite';
    this.version=0;
    this.auditSize=0;
    this.entryCount=0;
  }

  read() {
    const [[book],accounts,orders,journal,requests,audit]=batch(this.path,[
      query('SELECT * FROM book WHERE id=1'),
      query('SELECT * FROM accounts ORDER BY rowid'),
      query('SELECT * FROM orders ORDER BY rowid'),
      query('SELECT * FROM journal ORDER BY seq'),
      query('SELECT * FROM requests ORDER BY rowid'),
      query('SELECT * FROM audit ORDER BY seq'),
    ], {setup:schema});
    if (!book) {
      if (this.version || accounts.length || orders.length || journal.length || requests.length || audit.length)
        throw Error('账本校验失败，缺少主记录');
      return this.legacy!==this.path && existsSync(this.legacy) ? JSON.parse(readFileSync(this.legacy,'utf8')) : null;
    }
    const state={
      ...JSON.parse(book.settings),
      accounts:accounts.map(a=>({...JSON.parse(a.profile),id:a.id,available:a.available,frozen:a.frozen})),
      orders:orders.map(o=>({...JSON.parse(o.detail),id:o.id,requesterId:o.requester,runnerId:o.runner,amountCents:o.cents,status:o.status})),
      ledger:journal.map(j=>({...JSON.parse(j.detail),seq:j.seq,txId:j.tx,orderId:j.order_id??'',action:j.action,debitAccount:j.debit,creditAccount:j.credit,amountCents:j.cents})),
      idempotency:Object.fromEntries(requests.map(r=>[r.key,{...JSON.parse(r.receipt),orderId:r.order_id}])),
      audit:audit.map(a=>({...JSON.parse(a.value),seq:a.seq,hash:a.hash})),
    };
    this.version=book.revision;
    this.entryCount=journal.length;
    this.auditSize=audit.length;
    return state;
  }

  save(state) {
    const { accounts,orders,ledger,idempotency,audit,...settings }=state;
    // Leave placeholders so the existing checksummed JSON field order survives a round trip.
    const previous=this.version;
    const reset=audit.slice(this.auditSize).some(row=>row.action==='reset');
    const clear=reset ? ['requests','journal','orders','accounts'].map(table=>({sql:'DELETE FROM '+table})) : [];
    batch(this.path,[
      previous ? {sql:'UPDATE book SET revision=revision+1,settings=? WHERE id=1 AND revision=?',args:[json(settings),previous],expect:1}
        : {sql:'INSERT OR IGNORE INTO book VALUES(1,1,?)',args:[json(settings)],expect:1},
      ...clear,
      {sql:`INSERT INTO accounts VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        available=excluded.available,frozen=excluded.frozen,profile=excluded.profile
        WHERE available<>excluded.available OR frozen<>excluded.frozen OR profile<>excluded.profile`,many:accounts.map(a=>[a.id,a.available,a.frozen,json({...a,id:null,available:null,frozen:null})])},
      {sql:`INSERT INTO orders VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        runner=excluded.runner,status=excluded.status,detail=excluded.detail
        WHERE runner IS NOT excluded.runner OR status<>excluded.status OR detail<>excluded.detail`,many:orders.map(o=>[o.id,o.requesterId,o.runnerId,o.amountCents,o.status,
        json({...o,id:null,requesterId:null,runnerId:null,amountCents:null,status:null})])},
      {sql:'INSERT INTO journal VALUES(?,?,?,?,?,?,?,?)',many:ledger.slice(reset ? 0 : this.entryCount).map(j=>[j.seq,j.txId,j.orderId||null,j.action,j.debitAccount,j.creditAccount,j.amountCents,
        json({...j,seq:null,txId:null,orderId:null,action:null,debitAccount:null,creditAccount:null,amountCents:null})])},
      {sql:'INSERT INTO requests VALUES(?,?,?) ON CONFLICT(key) DO NOTHING',many:Object.entries(idempotency).map(([key,r])=>[key,r.orderId,json({...r,orderId:null})])},
      {sql:'INSERT INTO audit VALUES(?,?,?)',many:audit.slice(this.auditSize).map(a=>[a.seq,a.hash,json({...a,seq:null,hash:null})])},
    ],{write:true});
    this.version++;
    this.entryCount=ledger.length;
    this.auditSize=audit.length;
  }
}
