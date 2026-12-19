import http from 'node:http';

const DEFAULT_TIMEOUT_MS = Number(process.env.SAIG_AI_TIMEOUT_MS || 1250);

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
        signal: AbortSignal.timeout(timeoutMs),
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': body.length
        }
      },
      (res) => {
        res.on('error', reject);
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
  timeoutMs = Math.min(1250, Math.max(1, Math.trunc(Number(timeoutMs)) || 1250));
  const local = typeof fallbackJudge === 'function' ? await fallbackJudge({ scenario, input, context }) : {};

  const offline = skipRemote || process.env.SAIG_AI_OFFLINE === '1' || local?.hard_override === true;
  const socketPath = process.env.SAIG_AI_SOCKET || '';

  if (!offline && socketPath) {
    const reqPayload = {
      consent: true,
      scenario: String(scenario || '业务智能裁决').slice(0, 120),
      input,
      context
    };
    try {
      const remote = await postJsonOverUnixSocket(socketPath, `/judge/${orderId}`, reqPayload, timeoutMs);
      if (!remote || remote.ok === false || typeof remote.decision !== 'string' || !remote.decision.trim()) throw Error('Invalid decision');
      const normalized = normalizeDecision(remote, local);
      return {
        ...local,
        ...normalized,
        ok: true,
        model_source: remote.model || 'gpt-6.3-astra',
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
        fallback_reason: 'unavailable',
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
    fallback_used: Boolean(local?.hard_override !== true && socketPath),
    latency_ms: Date.now() - started
  };
}
