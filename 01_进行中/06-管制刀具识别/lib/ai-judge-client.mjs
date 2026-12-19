import http from 'node:http';

const DEFAULT_TIMEOUT_MS = Number(process.env.SAIG_AI_TIMEOUT_MS) || 5000;

function normalizeDecision(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fb = fallback && typeof fallback === 'object' ? fallback : {};
  const conf = src.confidence;
  return {
    decision: typeof src.decision === 'string' && src.decision.trim() ? src.decision.trim() : (fb.decision || 'MANUAL_REVIEW'),
    verdict_label: typeof src.verdict_label === 'string' && src.verdict_label.trim() ? src.verdict_label.trim() : (fb.verdict_label || '建议人工复核'),
    confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, Number(conf.toFixed(2)))) : (fb.confidence ?? null),
    reasoning: typeof src.reasoning === 'string' && src.reasoning.trim() ? src.reasoning.trim() : (fb.reasoning || ''),
    evidence: Array.isArray(src.evidence) && src.evidence.length ? src.evidence.map(String).slice(0, 6) : (fb.evidence || []),
    risk_flags: Array.isArray(src.risk_flags) ? src.risk_flags.map(String).slice(0, 6) : (fb.risk_flags || []),
    suggested_action: typeof src.suggested_action === 'string' && src.suggested_action.trim() ? src.suggested_action.trim() : (fb.suggested_action || ''),
    ...(fb.extra || {}),
    needs_human_review: true,
    auto_executed: false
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
        const chunks = [];
        let length = 0;
        res.on('error', reject);
        res.on('data', (c) => {
          length += c.length;
          if (length > 32768) return res.destroy(new Error('研判内容过长'));
          chunks.push(c);
        });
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
  timeoutMs = Math.min(8000, Math.max(50, Math.trunc(Number(timeoutMs)) || DEFAULT_TIMEOUT_MS));
  const local = typeof fallbackJudge === 'function' ? await fallbackJudge({ scenario, input, context }) : {};

  const offline = skipRemote || process.env.SAIG_AI_OFFLINE === '1' || local?.hard_override === true;
  const socketPath = process.env.SAIG_AI_SOCKET || '';
  const httpUrl = process.env.SAIG_AI_HTTP_URL || '';

  if (!offline && (socketPath || httpUrl)) {
    const reqPayload = {
      consent: true,
      scenario: String(scenario || '合成演练').slice(0, 92) + '，只给中文复核建议，不复述数字',
      input: { ...input, module: '#' + orderId, syntheticOnly: true },
      context
    };
    try {
      const remote = socketPath
        ? await postJsonOverUnixSocket(socketPath, '/judge/10', reqPayload, timeoutMs)
        : await postJsonOverHttp(httpUrl, reqPayload, timeoutMs);
      const normalized = normalizeDecision({ ...local, suggested_action: advisory(remote) }, local);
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
        fallback_reason: '研判服务暂不可用',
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

// 只采纳复核建议。数量、分数、证据与流程状态始终取自本次观测。
function advisory(row) {
  const advice = row?.suggested_action;
  if (!row || row.ok === false || row.auto_executed === true ||
      !['HUMAN_REVIEW_URGENT','HUMAN_REVIEW_PRIORITY','HUMAN_REVIEW_ROUTINE','LIKELY_FALSE_POSITIVE','REVIEW'].includes(row.decision) ||
      typeof advice !== 'string' || !/[\u4e00-\u9fff]/.test(advice) || advice.length > 160 ||
      /[<>\x00-\x1f_a-z0-9%]|毫秒|模型|引擎|自动|执法|派巡|派遣|抓捕|逮捕|身份|人脸|处罚|无需|已执行|定性|处置|直接出警|已(?:确认|核实|结案)|代为|不必|锁定人员|跳过|已排除/i.test(advice))
    throw Error('请人工复核当前观测');
  return advice.trim();
}
