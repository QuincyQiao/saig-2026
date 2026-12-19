// SAIG 2026 后端直连共享 AI 实时生图引擎（SAIG_AI_SOCKET POST /image -> gpt-image-2 主力 + 6 级顺延兜底）
// 零外部依赖；在线优先调用 gpt-image-2 实时生成博物馆级艺术原画并写入 AIGC 元数据；离线/单测平滑回退。
import http from 'node:http';
import fs from 'node:fs';

export function isImageAiAvailable(env = process.env) {
  if (env.SAIG_AI_OFFLINE === '1' || env.SAIG_AI_OFFLINE === 'true') return false;
  const sock = env.SAIG_AI_SOCKET || '';
  if (sock) {
    try {
      return fs.existsSync(sock);
    } catch {
      return false;
    }
  }
  return Boolean(env.SAIG_AI_IMAGE_URL);
}

export async function callImageAI(orderId, {
  prompt = '',
  style = '',
  aspect = '4:3',
  timeoutMs = Number(process.env.SAIG_AI_IMAGE_TIMEOUT_MS || 95000),
  env = process.env,
} = {}) {
  const t0 = Date.now();
  if (env.SAIG_AI_OFFLINE === '1' || env.SAIG_AI_OFFLINE === 'true') {
    return { ok: false, latencyMs: 0, reason: 'offline-mode' };
  }
  const socketPath = env.SAIG_AI_SOCKET || '';
  const httpUrl = env.SAIG_AI_IMAGE_URL || '';
  if (!socketPath && !httpUrl) {
    return { ok: false, latencyMs: 0, reason: 'no-socket' };
  }
  const cleanPrompt = String(prompt || '').trim().slice(0, 790);
  if (!cleanPrompt) {
    return { ok: false, latencyMs: 0, reason: 'empty-prompt' };
  }
  const payload = JSON.stringify({
    consent: true,
    order: String(orderId).padStart(2, '0'),
    prompt: cleanPrompt,
    style: String(style || '').slice(0, 48),
    aspect: String(aspect || '4:3'),
  });
  const buf = Buffer.from(payload, 'utf8');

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
          path: '/image',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': buf.length,
          },
          timeout: timeoutMs,
        }
      : (() => {
          const u = new URL('/image', httpUrl);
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
          if (parsed && parsed.ok && typeof parsed.b64 === 'string' && parsed.b64.length > 512) {
            return done({
              ok: true,
              mime: parsed.mime || 'image/png',
              b64: parsed.b64,
              buffer: Buffer.from(parsed.b64, 'base64'),
              provider: parsed.provider || 'yizhan-codex',
              model: parsed.model || 'gpt-image-2',
              cached: Boolean(parsed.cached),
              aigcLabel: parsed.aigc_label || 'AI辅助生成',
            });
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
  });
}
