// SAIG 2026 后端直连共享 AI 引擎（/run/saig26-ai/ai.sock POST /work/<id> -> deepseek-flash）
// 零外部依赖；在线优先实时调用大模型动态推理/生成，离线或单测(SAIG_AI_OFFLINE=1)平滑返回 { ok: false } 交由本地引擎兜底。
import http from 'node:http';
import fs from 'node:fs';

export function isWorkAiAvailable(env = process.env) {
  if (env.SAIG_AI_OFFLINE === '1' || env.SAIG_AI_OFFLINE === 'true') return false;
  const sock = env.SAIG_AI_SOCKET || '';
  if (sock) {
    try {
      return fs.existsSync(sock);
    } catch {
      return false;
    }
  }
  return Boolean(env.SAIG_AI_WORK_URL);
}

/**
 * 调用共享 AI 网关 POST /work/<orderId>
 * @param {string} orderId 两位题号如 '17'
 * @param {{ action: string, input: any, context?: any, schema?: any, timeoutMs?: number, env?: NodeJS.ProcessEnv }} opts
 * @returns {Promise<{ ok: boolean, data?: any, model?: string, latencyMs: number, reason?: string }>}
 */
export async function callWorkAI(orderId, {
  action = 'generate',
  input = {},
  context = {},
  schema = '',
  timeoutMs = Number(process.env.SAIG_AI_WORK_TIMEOUT_MS || 1250),
  env = process.env,
} = {}) {
  const t0 = Date.now();
  timeoutMs = Math.min(45000, Math.max(1, Math.trunc(Number(timeoutMs)) || 1250));
  if (env.SAIG_AI_OFFLINE === '1' || env.SAIG_AI_OFFLINE === 'true') {
    return { ok: false, latencyMs: 0, reason: 'offline-mode' };
  }
  const socketPath = env.SAIG_AI_SOCKET || '';
  const httpUrl = env.SAIG_AI_WORK_URL || '';
  if (!socketPath && !httpUrl) {
    return { ok: false, latencyMs: 0, reason: 'no-socket' };
  }
  const payload = JSON.stringify({
    consent: true,
    action,
    input,
    context,
    schema,
  });
  const buf = Buffer.from(payload, 'utf8');
  if (buf.length > 23500) {
    return { ok: false, latencyMs: Date.now() - t0, reason: 'payload-too-large' };
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = (res) => {
      if (settled) return;
      settled = true;
      resolve({ ...res, latencyMs: Date.now() - t0 });
    };

    const reqOpts = socketPath
      ? {
          socketPath,
          path: `/work/${String(orderId).padStart(2, '0')}`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': buf.length,
          },
          timeout: timeoutMs,
        }
      : (() => {
          const u = new URL(`/work/${String(orderId).padStart(2, '0')}`, httpUrl);
          return {
            protocol: u.protocol,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': buf.length,
            },
            timeout: timeoutMs,
          };
        })();

    // Bound the whole response, including a peer that keeps sending partial chunks.
    reqOpts.signal = AbortSignal.timeout(timeoutMs);
    const req = http.request(reqOpts, (res) => {
      res.on('error', () => done({ ok: false, reason: 'incomplete' }));
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode !== 200) {
          return done({ ok: false, reason: `http-${res.statusCode}` });
        }
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.ok && parsed.data && typeof parsed.data === 'object') {
            return done({ ok: true, data: parsed.data, model: parsed.model || 'deepseek-flash' });
          }
          return done({ ok: false, reason: 'invalid-payload' });
        } catch {
          return done({ ok: false, reason: 'bad-json' });
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      done({ ok: false, reason: 'timeout' });
    });
    req.on('error', (err) => {
      done({ ok: false, reason: err?.code || 'net-error' });
    });
    req.end(buf);
  }).catch(() => ({ ok: false, reason: 'unavailable', latencyMs: Date.now() - t0 }));
}
