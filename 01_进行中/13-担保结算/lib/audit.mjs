import { createHash, createHmac } from 'node:crypto';

// 可选的密钥仅由运行环境持有，链头随对账单导出，供独立留存。
function digest(value, key) {
  const h = key ? createHmac('sha256', key) : createHash('sha256');
  return h.update(JSON.stringify(value)).digest('hex');
}

function stateDigest(s) {
  // 拦截日志有独立的滚动窗口，拒绝与重放不产生新业务版本。
  const { nextGuardSeq, ...meta } = s.meta;
  return digest([meta, s.config, s.configLog, s.accounts, s.escrow, s.mint,
    s.orders, s.ledger, s.idempotency]);
}

export function appendAudit(state, key, at, action, details) {
  const chain = state.audit;
  const entry = {
    seq: chain.length + 1, previous: chain.at(-1)?.hash || '',
    at, action, details: structuredClone(details), stateHash: stateDigest(state),
  };
  chain.push({ ...entry, hash: digest(entry, key) });
}

export function verifyAudit(state, key) {
  const chain = state.audit;
  let previous = '';
  let valid = chain.length > 0;
  for (const [i, { hash, ...entry }] of chain.entries()) {
    if (entry.seq !== i + 1 || entry.previous !== previous || digest(entry, key) !== hash) valid = false;
    previous = hash;
  }
  return {
    ok: valid && chain.at(-1).stateHash === stateDigest(state),
    count: chain.length, head: previous, algorithm: key ? 'HMAC-SHA256' : 'SHA256',
  };
}
