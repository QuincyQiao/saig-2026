import fs from 'node:fs';
import http from 'node:http';

const DEFAULT_TIMEOUT_MS = Number(process.env.SAIG_AI_TIMEOUT_MS || 12000);
const DEFAULT_TEXT_TIMEOUT_MS = Number(process.env.SAIG_AI_TEXT_TIMEOUT_MS || process.env.SAIG_AI_TIMEOUT_MS || 15000);

export function isAiSocketReady() {
  if (process.env.SAIG_AI_OFFLINE === '1') return false;
  const socketPath = process.env.SAIG_AI_SOCKET || '';
  if (socketPath) {
    try {
      return fs.existsSync(socketPath);
    } catch {
      return false;
    }
  }
  return Boolean(process.env.SAIG_AI_TEXT_URL || process.env.SAIG_AI_HTTP_URL);
}

function normalizeDecision(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fb = fallback && typeof fallback === 'object' ? fallback : {};
  const conf = Number(src.confidence);
  return {
    decision: typeof src.decision === 'string' && src.decision.trim() ? src.decision.trim() : (fb.decision || 'AUTO_DECIDED'),
    verdict_label: typeof src.verdict_label === 'string' && src.verdict_label.trim() ? src.verdict_label.trim() : (fb.verdict_label || 'AI 已自动完成裁决'),
    confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, Number(conf.toFixed(2)))) : (fb.confidence ?? 0.85),
    reasoning: typeof src.reasoning === 'string' && src.reasoning.trim() ? src.reasoning.trim() : (fb.reasoning || ''),
    evidence: Array.isArray(src.evidence) && src.evidence.length ? src.evidence.map(String).slice(0, 6) : (fb.evidence || []),
    risk_flags: Array.isArray(src.risk_flags) ? src.risk_flags.map(String).slice(0, 6) : (fb.risk_flags || []),
    suggested_action: typeof src.suggested_action === 'string' && src.suggested_action.trim() ? src.suggested_action.trim() : (fb.suggested_action || ''),
    needs_human_review: typeof src.needs_human_review === 'boolean' ? src.needs_human_review : Boolean(fb.needs_human_review),
    auto_executed: typeof fb.auto_executed === 'boolean' ? fb.auto_executed : !(typeof src.needs_human_review === 'boolean' ? src.needs_human_review : Boolean(fb.needs_human_review)),
    ...(fb.extra || {})
  };
}

function postJsonOverUnixSocket(socketPath, reqPath, payload, timeoutMs) {
  timeoutMs = Math.max(1, Math.min(1250, Math.trunc(Number(timeoutMs)) || 1250));
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = http.request(
      {
        socketPath,
        signal: AbortSignal.timeout(timeoutMs),
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': body.length
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode !== 200) {
            return reject(new Error(`AI socket HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(raw));
          } catch {
            reject(new Error('Invalid AI socket JSON'));
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('AI socket timeout'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function postJsonOverHttp(urlString, payload, timeoutMs) {
  timeoutMs = Math.max(1, Math.min(1250, Math.trunc(Number(timeoutMs)) || 1250));
  const res = await fetch(urlString, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`AI HTTP ${res.status}`);
  }
  return res.json();
}

export async function judgeWithAI({
  orderId,
  scenario,
  input,
  context = {},
  fallbackJudge,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  skipRemote = false
}) {
  const started = Date.now();
  const local = typeof fallbackJudge === 'function' ? await fallbackJudge({ scenario, input, context }) : {};

  const offline = skipRemote || process.env.SAIG_AI_OFFLINE === '1' || local?.hard_override === true;
  const socketPath = process.env.SAIG_AI_SOCKET || '';
  const httpUrl = process.env.SAIG_AI_HTTP_URL || '';

  if (!offline && (socketPath || httpUrl)) {
    const reqPayload = {
      consent: true,
      scenario: String(scenario || '业务智能裁决').slice(0, 120),
      input,
      context
    };
    try {
      const remote = socketPath
        ? await postJsonOverUnixSocket(socketPath, `/judge/${orderId}`, reqPayload, timeoutMs)
        : await postJsonOverHttp(httpUrl, reqPayload, timeoutMs);
      const normalized = normalizeDecision(remote, local);
      return {
        ...local,
        ...normalized,
        ok: true,
        model_source: remote.model || 'deepseek-flash',
        fallback_used: false,
        latency_ms: Date.now() - started
      };
    } catch (err) {
      const normalized = normalizeDecision(local, local);
      return {
        ...local,
        ...normalized,
        ok: true,
        model_source: 'local-reasoning-engine',
        fallback_used: true,
        fallback_reason: err.message,
        latency_ms: Date.now() - started
      };
    }
  }

  const normalized = normalizeDecision(local, local);
  return {
    ...local,
    ...normalized,
    ok: true,
    model_source: 'local-reasoning-engine',
    fallback_used: Boolean(local?.hard_override !== true && (socketPath || httpUrl)),
    latency_ms: Date.now() - started
  };
}

/**
 * 调用共享 AI 服务单题文本接口（POST /<orderId>），用于真实 AI 拟写与换一种说法改写。
 * 线上通过 SAIG_AI_SOCKET 直连 web_ai.py（deepseek-flash）；
 * 未挂载 socket（如备用镜像或离线单测）时立刻返回 socket_unavailable，平滑回退本地多变体引擎。
 */
export async function requestAiTextTask({
  orderId,
  text,
  timeoutMs = DEFAULT_TEXT_TIMEOUT_MS,
  skipRemote = false
}) {
  const started = Date.now();
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    return { ok: false, fallbackReason: 'empty_input', latencyMs: 0 };
  }
  if (skipRemote || process.env.SAIG_AI_OFFLINE === '1') {
    return { ok: false, fallbackReason: 'offline_mode', latencyMs: 0 };
  }

  const socketPath = process.env.SAIG_AI_SOCKET || '';
  const textUrl = process.env.SAIG_AI_TEXT_URL || '';

  if (socketPath) {
    let exists = false;
    try {
      exists = fs.existsSync(socketPath);
    } catch {
      exists = false;
    }
    if (!exists) {
      return { ok: false, fallbackReason: 'socket_unavailable', latencyMs: Date.now() - started };
    }
    try {
      const remote = await postJsonOverUnixSocket(
        socketPath,
        `/${orderId}`,
        { consent: true, text: cleanText.slice(0, 980) },
        timeoutMs
      );
      const result = typeof remote?.result === 'string' ? remote.result.trim() : '';
      if (!result) {
        return { ok: false, fallbackReason: 'empty_ai_result', latencyMs: Date.now() - started };
      }
      return {
        ok: true,
        result,
        model: remote.model || 'deepseek-flash',
        latencyMs: Date.now() - started
      };
    } catch (err) {
      return {
        ok: false,
        fallbackReason: err?.message || 'ai_socket_error',
        latencyMs: Date.now() - started
      };
    }
  }

  if (textUrl) {
    try {
      const remote = await postJsonOverHttp(
        textUrl,
        { consent: true, text: cleanText.slice(0, 980) },
        timeoutMs
      );
      const result = typeof remote?.result === 'string' ? remote.result.trim() : '';
      if (!result) {
        return { ok: false, fallbackReason: 'empty_ai_result', latencyMs: Date.now() - started };
      }
      return {
        ok: true,
        result,
        model: remote.model || 'deepseek-flash',
        latencyMs: Date.now() - started
      };
    } catch (err) {
      return {
        ok: false,
        fallbackReason: err?.message || 'ai_http_error',
        latencyMs: Date.now() - started
      };
    }
  }

  return { ok: false, fallbackReason: 'not_configured', latencyMs: Date.now() - started };
}
