import http from 'node:http';

const DEFAULT_TIMEOUT_MS = Number(process.env.SAIG_AI_TIMEOUT_MS || 12000);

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
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = http.request(
      {
        socketPath,
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': body.length
        }
      },
      (res) => {
        res.on('error',reject);
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode !== 200) {
            return reject(new Error(`AI socket HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(new Error('Invalid AI socket JSON'));
          }
        });
      }
    );
    const timer=setTimeout(()=>req.destroy(new Error('AI socket timeout')),timeoutMs);
    req.on('close',()=>clearTimeout(timer));
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('AI socket timeout'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function postJsonOverHttp(urlString, payload, timeoutMs) {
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

/**
 * 通用后端 AI 裁决客户端：
 * 1. 线上优先通过 SAIG_AI_SOCKET (/run/saig26-ai/ai.sock) 调用 POST /judge/<orderId>
 * 2. 其次支持 SAIG_AI_HTTP_URL
 * 3. 离线/单测(SAIG_AI_OFFLINE=1)或异常时自动回退至本地多因子推理引擎 fallbackJudge
 */
export async function judgeWithAI({
  orderId,
  scenario,
  input,
  context = {},
  fallbackJudge,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  skipRemote = false
}) {
  timeoutMs = Math.min(1250,Math.max(1,Math.floor(Number(timeoutMs)||1250)));
  const started = Date.now();
  const local = typeof fallbackJudge === 'function' ? await fallbackJudge({ scenario, input, context }) : {};

  // 硬红线或明确离线标记直接采用本地确定性裁决，确保红线零漏放且单测不阻塞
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
