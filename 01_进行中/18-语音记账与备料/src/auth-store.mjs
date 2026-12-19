import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { detectRedlines } from './judge.mjs';
import { generateSimulatedLedger, formatLocalDate } from './seed.mjs';
import { assertCompliant } from './compliance.mjs';
import { roundMoney,verifyVoiceCommit } from './voice-parser.mjs';

const DEFAULT_ACCOUNTS = [
  {
    accountId: 'owner_taoxianju_main',
    ownerName: '陈掌柜',
    shopName: '陶仙居鱼籽炸酱面 · 户部巷主店',
    shortShopName: '户部巷主店',
    pin: '8818',
    seed: 202618,
    scaleFactor: 1.0
  },
  {
    accountId: 'owner_taoxianju_east',
    ownerName: '林掌柜',
    shopName: '陶仙居鱼籽炸酱面 · 光谷分店',
    shortShopName: '光谷分店',
    pin: '6626',
    seed: 202699,
    scaleFactor: 0.78
  }
];

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function atomicWriteJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/**
 * Owner-isolated local storage & session authentication store.
 * Every owner's ledger lives in its own isolated file:
 *   <dataDir>/accounts/<accountId>/ledger.json
 *   <dataDir>/accounts/<accountId>/audit.jsonl
 *   <dataDir>/accounts/<accountId>/backups/
 */
export function createAuthStore({ dataDir }) {
  ensureDir(dataDir);
  const accountsFile = path.join(dataDir, 'accounts.json');
  const globalAuditFile = path.join(dataDir, 'security-audit.jsonl');

  // Active in-memory session registry: token -> { token, accountId, ownerName, shopName, issuedAt, expiresAt }
  const sessions = new Map();
  const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

  function accountDir(accountId) {
    // Strict whitelist against path traversal
    if (!/^[a-z0-9_-]{3,48}$/i.test(String(accountId || ''))) {
      const err = new Error('非法账户标识');
      err.statusCode = 400;
      err.code = 'INVALID_ACCOUNT_ID';
      throw err;
    }
    return path.join(dataDir, 'accounts', accountId);
  }

  function ledgerPath(accountId) {
    return path.join(accountDir(accountId), 'ledger.json');
  }

  function accountAuditPath(accountId) {
    return path.join(accountDir(accountId), 'audit.jsonl');
  }

  function appendAuditLine(filePath, record) {
    ensureDir(path.dirname(filePath));
    fs.appendFileSync(filePath, `${JSON.stringify(record)}\n`, 'utf8');
    return record;
  }

  function recordSecurityEvent(event) {
    const record = {
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...event
    };
    appendAuditLine(globalAuditFile, record);
    if (event.accountId && /^[a-z0-9_-]{3,48}$/i.test(event.accountId)) {
      appendAuditLine(accountAuditPath(event.accountId), record);
    }
    return record;
  }

  // Initialize accounts registry and per-account 30-day simulated ledgers if missing
  function loadOrInitAccounts() {
    if (fs.existsSync(accountsFile)) {
      return JSON.parse(fs.readFileSync(accountsFile, 'utf8'));
    }
    const records = DEFAULT_ACCOUNTS.map((acct) => {
      const salt = crypto.randomBytes(16).toString('hex');
      return {
        accountId: acct.accountId,
        ownerName: acct.ownerName,
        shopName: acct.shopName,
        shortShopName: acct.shortShopName,
        salt,
        pinHash: hashPin(acct.pin, salt),
        demoHint: '仅店主可解锁',
        seed: acct.seed,
        scaleFactor: acct.scaleFactor,
        createdAt: new Date().toISOString()
      };
    });
    atomicWriteJson(accountsFile, records);
    return records;
  }

  const accounts = loadOrInitAccounts();
  // Never expose legacy plaintext hints. Deployment credentials take precedence for existing stores too.
  let cleaned = false;
  for (const account of accounts) {
    if (account.demoHint !== '仅店主可解锁') { account.demoHint = '仅店主可解锁'; cleaned = true; }
  }
  if (cleaned) atomicWriteJson(accountsFile, accounts);
  for (const account of accounts) {
    const pin = account.accountId === 'owner_taoxianju_main' ? process.env.SAIG_18_MAIN_PIN : process.env.SAIG_18_EAST_PIN;
    if (pin) account.pinHash = hashPin(pin, account.salt);
  }
  const accountsById = new Map(accounts.map((a) => [a.accountId, a]));

  for (const acct of accounts) {
    const lp = ledgerPath(acct.accountId);
    if (!fs.existsSync(lp)) {
      const seeded = generateSimulatedLedger({
        accountId: acct.accountId,
        shopName: acct.shopName,
        seed: acct.seed,
        scaleFactor: acct.scaleFactor,
        days: 30
      });
      atomicWriteJson(lp, seeded);
    }
  }

  function listPublicAccounts() {
    return accounts.map((a) => ({
      accountId: a.accountId,
      ownerName: a.ownerName,
      shopName: a.shopName,
      shortShopName: a.shortShopName,
      demoHint: '仅店主可解锁',
      storagePath: `data/accounts/${a.accountId}/ledger.json`
    }));
  }

  function login({ accountId, pin, ip = 'local' }) {
    const acct = accountsById.get(accountId);
    if (!acct) {
      recordSecurityEvent({
        severity: 'warn',
        action: 'LOGIN_FAILED',
        reason: 'UNKNOWN_ACCOUNT',
        requestedAccountId: String(accountId || ''),
        ip
      });
      const err = new Error('店主账户不存在');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    const candidateHash = hashPin(pin, acct.salt);
    if (!safeEqualHex(candidateHash, acct.pinHash)) {
      recordSecurityEvent({
        severity: 'warn',
        action: 'LOGIN_FAILED',
        reason: 'WRONG_PIN',
        accountId: acct.accountId,
        ip
      });
      const err = new Error('店主口令错误，拒绝访问账本');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const session = {
      token,
      accountId: acct.accountId,
      ownerName: acct.ownerName,
      shopName: acct.shopName,
      shortShopName: acct.shortShopName,
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
      expiresAtMs: now + SESSION_TTL_MS
    };
    sessions.set(token, session);

    recordSecurityEvent({
      severity: 'info',
      action: 'LOGIN_SUCCESS',
      accountId: acct.accountId,
      ownerName: acct.ownerName,
      ip
    });

    return {
      token,
      account: {
        accountId: acct.accountId,
        ownerName: acct.ownerName,
        shopName: acct.shopName,
        shortShopName: acct.shortShopName,
        storagePath: `data/accounts/${acct.accountId}/ledger.json`
      },
      expiresAt: session.expiresAt
    };
  }

  function logout(token, ip = 'local') {
    const session = sessions.get(token);
    if (session) {
      sessions.delete(token);
      recordSecurityEvent({
        severity: 'info',
        action: 'LOGOUT',
        accountId: session.accountId,
        ownerName: session.ownerName,
        ip
      });
    }
    return { ok: true };
  }

  /**
   * Verify bearer/header token and enforce strict owner-account scope isolation.
   * Rejects missing/invalid token with HTTP 401; rejects cross-account access with HTTP 403.
   */
  function authenticateAndEnforceScope({
    token,
    requestedAccountId,
    method,
    pathname,
    ip = 'local'
  }) {
    if (!token) {
      recordSecurityEvent({
        severity: 'high',
        action: 'UNAUTHENTICATED_ACCESS',
        method,
        pathname,
        requestedAccountId: requestedAccountId || null,
        statusCode: 401,
        ip
      });
      const err = new Error('未检测到店主会话令牌，账本仅限店主本人登录后访问');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      throw err;
    }

    const session = sessions.get(token);
    if (!session || Date.now() > session.expiresAtMs) {
      if (session) sessions.delete(token);
      recordSecurityEvent({
        severity: 'high',
        action: 'INVALID_OR_EXPIRED_TOKEN',
        method,
        pathname,
        requestedAccountId: requestedAccountId || null,
        statusCode: 401,
        ip
      });
      const err = new Error('店主会话令牌无效或已过期，请重新验证口令');
      err.statusCode = 401;
      err.code = 'TOKEN_INVALID';
      throw err;
    }

    if (requestedAccountId && requestedAccountId !== session.accountId) {
      recordSecurityEvent({
        severity: 'critical',
        action: 'CROSS_ACCOUNT_DENIED',
        accountId: session.accountId,
        ownerName: session.ownerName,
        requestedAccountId,
        method,
        pathname,
        statusCode: 403,
        ip
      });
      const err = new Error(
        `安全红线拦截：当前登录为「${session.shortShopName}」(${session.accountId})，禁止跨店访问账户「${requestedAccountId}」的账目数据`
      );
      err.statusCode = 403;
      err.code = 'CROSS_ACCOUNT_FORBIDDEN';
      throw err;
    }

    return session;
  }

  function readOwnerLedger(accountId) {
    const lp = ledgerPath(accountId);
    if (!fs.existsSync(lp)) {
      const acct = accountsById.get(accountId);
      const seeded = generateSimulatedLedger({
        accountId,
        shopName: acct ? acct.shopName : accountId,
        seed: acct ? acct.seed : 202618,
        scaleFactor: acct ? acct.scaleFactor : 1.0,
        days: 30
      });
      atomicWriteJson(lp, seeded);
      return seeded;
    }
    return JSON.parse(fs.readFileSync(lp, 'utf8'));
  }

  function writeOwnerLedger(accountId, ledger) {
    atomicWriteJson(ledgerPath(accountId), ledger);
  }

  function addLedgerEntries(session, newItems, { source = 'voice_commit', rawTranscript = '', requestId = '', ownerConfirmed=false, manualCorrection=false } = {}) {
    if (newItems.length < 1 || newItems.length > 200 || newItems.some(i=> !i || typeof i !== 'object')) {
      throw Object.assign(new Error('请提交一到两百条有效流水'), {statusCode:400});
    }
    const guard = detectRedlines([rawTranscript, ...newItems.flatMap(i=>[i.unit,i.category,i.itemId])].join(' '),{items:newItems});
    if (guard.hasPii || guard.flags.includes('fabricated_ledger_blocked')) {
      throw Object.assign(new Error('请去掉个人敏感信息，只使用实际发生的收支'),{statusCode:422});
    }
    assertCompliant({ newItems, rawTranscript }, '入账内容');
    const ledger = readOwnerLedger(session.accountId);
    const nowIso = new Date().toISOString();
    const receipt = requestId && crypto.createHash('sha256').update(String(requestId)).digest('hex');
    const digest = receipt && crypto.createHash('sha256').update(JSON.stringify({newItems, rawTranscript, source})).digest('hex');
    if (receipt) {
      const prev = ledger.receipts?.[receipt];
      if (prev) {
        if (prev.digest !== digest) throw Object.assign(new Error('上次提交的内容已变，请重新核对'), {statusCode:409});
        const entries = ledger.entries.filter(e=>prev.ids.includes(e.id));
        if (entries.length !== prev.ids.length) throw Object.assign(new Error('这笔流水已经撤销，请勿重复提交'), {statusCode:409});
        return entries;
      }
    }
    if(rawTranscript) newItems=verifyVoiceCommit(rawTranscript,newItems,ledger,{ownerConfirmed,manualCorrection});
    const committed = [];

    for (const raw of newItems) {
      if (raw.accountId && raw.accountId !== session.accountId) {
        recordSecurityEvent({
          severity: 'critical',
          action: 'CROSS_ACCOUNT_WRITE_DENIED',
          accountId: session.accountId,
          requestedAccountId: raw.accountId,
          statusCode: 403
        });
        const err = new Error('禁止向其他店主账户写入账目');
        err.statusCode = 403;
        err.code = 'CROSS_ACCOUNT_FORBIDDEN';
        throw err;
      }

      const date = String(raw.date || formatLocalDate(new Date()));
      const parsedDate = new Date(date+'T00:00:00.000Z');
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(+parsedDate) || parsedDate.toISOString().slice(0,10)!==date ||
          !['revenue','expense'].includes(raw.type) || !Number.isFinite(+raw.amount) || +raw.amount>100000000 ||
          (raw.quantity != null && !(+raw.quantity>=0.01 && +raw.quantity<=1e7)) ||
          (raw.unitPrice != null && !(+raw.unitPrice>=0 && +raw.unitPrice<=1e8))) {
        throw Object.assign(new Error('请核对日期、收支类型、数量和金额'), {statusCode:400});
      }
      const type = raw.type === 'expense' ? 'expense' : 'revenue';
      const quantity = Number(raw.quantity) > 0 ? roundMoney(raw.quantity) : 1;
      const amount = roundMoney(Number(raw.amount) || 0);
      if (amount <= 0) {
        const err = new Error(`条目「${raw.itemName || '未命名'}」金额必须大于 0`);
        err.statusCode = 400;
        err.code = 'INVALID_AMOUNT';
        throw err;
      }
      const unitPrice = raw.unitPrice ? roundMoney(raw.unitPrice) : roundMoney(amount / quantity);
      const entry = {
        id: `${session.accountId}_usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        accountId: session.accountId,
        date,
        createdAt: nowIso,
        type,
        itemId: String(raw.itemId || (type === 'revenue' ? 'custom_dish' : 'custom_procurement')),
        itemName: String(raw.itemName || (type === 'revenue' ? '营业收入' : '原料采购')).trim(),
        category: String(raw.category || (type === 'revenue' ? '其他餐品' : '其他采购')).trim(),
        channel: type === 'revenue' ? (raw.channel === '外卖' ? '外卖' : '堂食') : '采购支出',
        quantity,
        unit: String(raw.unit || (type === 'revenue' ? '份' : '项')),
        unitPrice,
        amount,
        ...(rawTranscript ? {
          pricingSource:raw.pricingSource,quotedUnitPrice:raw.quotedUnitPrice,
          grossAmount:raw.grossAmount,discountAmount:raw.discountAmount,paidAmount:raw.paidAmount,reportedPaidAmount:raw.reportedPaidAmount
        } : {}),
        quantityVerified:raw.quantity!=null,
        source,
        isSimulated: false,
        rawTranscript: rawTranscript ? String(rawTranscript).slice(0, 300) : undefined,
        note: String(raw.note || '店主语音记账').trim()
      };
      ledger.entries.push(entry);
      committed.push(entry);
    }

    if (receipt) {
      ledger.receipts ??= {};
      ledger.receipts[receipt] = { digest, ids: committed.map(e=>e.id) };
    }
    writeOwnerLedger(session.accountId, ledger);
    recordSecurityEvent({
      severity: 'info',
      action: 'LEDGER_COMMIT',
      accountId: session.accountId,
      ownerName: session.ownerName,
      entryCount: committed.length,
      source
    });

    return committed;
  }

  function deleteLedgerEntry(session, entryId, ip = 'local') {
    // Check if entry belongs to another owner account (cross-account probe!)
    for (const other of accounts) {
      if (other.accountId === session.accountId) continue;
      if (entryId.startsWith(`${other.accountId}_`)) {
        recordSecurityEvent({
          severity: 'critical',
          action: 'CROSS_ACCOUNT_DELETE_DENIED',
          accountId: session.accountId,
          requestedAccountId: other.accountId,
          targetEntryId: entryId,
          statusCode: 403,
          ip
        });
        const err = new Error('安全红线拦截：禁止删除其他店主账户的流水记录');
        err.statusCode = 403;
        err.code = 'CROSS_ACCOUNT_FORBIDDEN';
        throw err;
      }
    }

    const ledger = readOwnerLedger(session.accountId);
    const idx = ledger.entries.findIndex((e) => e.id === entryId);
    if (idx === -1) {
      const err = new Error('未在本账户中找到该笔流水记录');
      err.statusCode = 404;
      err.code = 'ENTRY_NOT_FOUND';
      throw err;
    }

    const [removed] = ledger.entries.splice(idx, 1);
    writeOwnerLedger(session.accountId, ledger);
    recordSecurityEvent({
      severity: 'info',
      action: 'LEDGER_DELETE',
      accountId: session.accountId,
      ownerName: session.ownerName,
      targetEntryId: entryId,
      ip
    });
    return removed;
  }

  function exportOwnerBackup(session, { format = 'json', saveLocalSnapshot = false, ip = 'local' } = {}) {
    const ledger = readOwnerLedger(session.accountId);
    const exportedAt = new Date().toISOString();
    const payload = {
      ownershipAttestation: {
        scope: 'OWNER_ONLY_LOCAL_ACCOUNT',
        accountId: session.accountId,
        ownerName: session.ownerName,
        shopName: session.shopName,
        storageFile: `data/accounts/${session.accountId}/ledger.json`,
        exportedAt,
        notice: '本账本导出仅限店主本人账户使用，严禁跨店共享或上传至非授权第三方。'
      },
      meta: ledger.meta,
      entryCount: ledger.entries.length,
      entries: ledger.entries
    };

    let snapshotFile = null;
    if (saveLocalSnapshot) {
      const backupsDir = path.join(accountDir(session.accountId), 'backups');
      ensureDir(backupsDir);
      const stamp = exportedAt.replace(/[:.]/g, '-');
      const filename = `backup_${session.accountId}_${stamp}.json`;
      const fullPath = path.join(backupsDir, filename);
      atomicWriteJson(fullPath, payload);
      snapshotFile = `data/accounts/${session.accountId}/backups/${filename}`;
    }

    recordSecurityEvent({
      severity: 'info',
      action: 'OWNER_EXPORT',
      accountId: session.accountId,
      ownerName: session.ownerName,
      format,
      entryCount: ledger.entries.length,
      snapshotFile,
      ip
    });

    if (format === 'csv') {
      const headers = ['流水编号', '账户', '日期', '类型', '品名', '分类', '渠道', '数量', '单位', '单价(元)', '金额(元)', '来源', '是否模拟', '备注'];
      const esc = (v) => `"${String(v ?? '').replace(/^([\s]*[=+@-])/, "'$1").replace(/"/g, '""')}"`;
      const lines = [headers.map(esc).join(',')];
      for (const e of ledger.entries) {
        lines.push([
          e.id, e.accountId, e.date, e.type === 'revenue' ? '营业收入' : '采购支出',
          e.itemName, e.category, e.channel, e.quantity, e.unit, e.unitPrice, e.amount,
          e.isSimulated ? '模拟底账' : e.source==='voice_commit' ? '口述记账' : '店主记账', e.isSimulated ? '模拟数据' : '店主录入', e.note
        ].map(esc).join(','));
      }
      return {
        format: 'csv',
        filename: `taoxianju_${session.accountId}_ledger.csv`,
        content: `\uFEFF${lines.join('\n')}`,
        snapshotFile
      };
    }

    return {
      format: 'json',
      filename: `taoxianju_${session.accountId}_backup.json`,
      payload,
      snapshotFile
    };
  }

  function readAuditLogs(session, limit = 40) {
    // Owner can see their own account audit events plus recent security blocks tied to their account
    const readJsonl = (fp) => {
      if (!fs.existsSync(fp)) return [];
      return fs
        .readFileSync(fp, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    };

    const ownLogs = readJsonl(accountAuditPath(session.accountId));
    const globalBlocks = readJsonl(globalAuditFile).filter(
      (ev) =>
        ev.action === 'UNAUTHENTICATED_ACCESS' ||
        ev.action === 'INVALID_OR_EXPIRED_TOKEN' ||
        ev.accountId === session.accountId
    );

    const mergedMap = new Map();
    for (const item of [...ownLogs, ...globalBlocks]) {
      mergedMap.set(item.id, item);
    }

    return [...mergedMap.values()]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, limit);
  }

  return {
    dataDir,
    listPublicAccounts,
    login,
    logout,
    authenticateAndEnforceScope,
    readOwnerLedger,
    addLedgerEntries,
    deleteLedgerEntry,
    exportOwnerBackup,
    readAuditLogs,
    recordSecurityEvent,
    ledgerPath,
    globalAuditFile
  };
}
