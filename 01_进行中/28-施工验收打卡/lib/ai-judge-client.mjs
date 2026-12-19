import http from 'node:http';

function getDefaultTimeoutMs(env) {
  return Number(env?.SAIG_AI_TIMEOUT_MS || process.env.SAIG_AI_TIMEOUT_MS || 12000);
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
    const timer=setTimeout(()=>req.destroy(Error('复核超时')),timeoutMs)
    req.on('close',()=>clearTimeout(timer))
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

export async function judgeWithAI({
  orderId,
  scenario,
  input,
  context = {},
  fallbackJudge,
  timeoutMs,
  skipRemote = false,
  env = process.env
}) {
  const started = Date.now();
  const effectiveTimeout=Math.min(1230,Math.max(1,Number(timeoutMs??getDefaultTimeoutMs(env))||1230));
  const local = typeof fallbackJudge === 'function' ? await fallbackJudge({ scenario, input, context }) : {};

  const offline = skipRemote || env?.SAIG_AI_OFFLINE === '1' || local?.hard_override === true;
  const socketPath = env?.SAIG_AI_SOCKET || '';
  const httpUrl = env?.SAIG_AI_HTTP_URL || '';

  if (!offline && (socketPath || httpUrl)) {
    const reqPayload = {
      consent: true,
      scenario: String(scenario || '业务智能裁决').slice(0, 120),
      input,
      context
    };
    try {
      const remote = socketPath
        ? await postJsonOverUnixSocket(socketPath, `/judge/${orderId}`, reqPayload, effectiveTimeout)
        : await postJsonOverHttp(httpUrl, reqPayload, effectiveTimeout);
      const normalized = normalizeDecision(remote, local);
      return {
        ...local,
        ...normalized,
        ...(typeof remote.hazard_level === 'string' ? { remote_hazard_level: remote.hazard_level } : {}),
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
