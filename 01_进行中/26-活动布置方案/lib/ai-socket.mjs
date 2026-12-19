// 线上通过 SAIG_AI_SOCKET 调用 POST /judge/<id>（deepseek-flash）；离线或不可达时返回 null，由本地判断引擎兜底
import http from 'node:http';

export function aiAvailable(env = process.env) {
  return env.SAIG_AI_OFFLINE !== '1' && Boolean(env.SAIG_AI_SOCKET);
}

export function judge(id, payload, env = process.env, timeoutMs = Number(env.SAIG_AI_TIMEOUT_MS || 12000)) {
  if (!aiAvailable(env)) return Promise.resolve(null);
  return socketCall(`/judge/${id}`,payload,env,timeoutMs)
}

export function socketCall(path,payload,env,timeoutMs=1200){
  if(!aiAvailable(env))return Promise.resolve(null)
  return new Promise((finish) => {
    let timer, done=false
    const resolve=value=>{if(!done){done=true;clearTimeout(timer);finish(value)}}
    const body = Buffer.from(JSON.stringify({ consent: true, ...payload }), 'utf8');
    const req = http.request({
      socketPath: env.SAIG_AI_SOCKET, path, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': body.length }
    }, (res) => {
      const chunks = [];
      let n = 0
      res.on('error',()=>resolve(null))
      res.on('data', c=>{ if((n+=c.length)>256000){resolve(null);req.destroy()}else chunks.push(c) })
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { resolve(null); }
      });
    });
    timer=setTimeout(()=>{resolve(null);req.destroy()}, Math.max(10, Math.min(Number(timeoutMs)||1200,1250)))
    req.on('error', () => resolve(null));
    req.write(body);
    req.end();
  });
}

// 把远端结果合并进本地结论：结构化字段以本地为准，远端只补充更自然的说法与证据
export function merge(local, remote, started) {
  const base = { ...local, ok: true, auto_executed: Boolean(local.auto_executed), needs_human_review: Boolean(local.needs_human_review) };
  if (!remote) return { ...base, confidence: local.confidence ?? 0.9, model_source: 'local-reasoning-engine', latency_ms: Date.now() - started };
  const conf = Number(remote.confidence);
  const say = safeSentence
  const tip=say(remote.verdict_label)||say(remote.reasoning)
  const fixed=base.risk_flags?.length || ['APPLY_CHANGES','NEW_VARIANT'].includes(base.decision) || base.status || base.groups
  const notes=[remote.verdict_label,remote.reasoning,...(Array.isArray(remote.evidence)?remote.evidence:[])].map(say).filter(Boolean)
  const evidence=[...new Set([...(base.evidence||[]),...notes.slice(0,3)])]
  return {
    ...base,
    verdict_label: fixed ? base.verdict_label : tip || base.verdict_label,
    reasoning: fixed ? base.reasoning : say(remote.reasoning) || base.reasoning,
    evidence,
    confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : (local.confidence ?? 0.9),
    model_source: remote.model || 'deepseek-flash',
    latency_ms: Date.now() - started
  };
}

export function safeSentence(v) {
  if(typeof v!=='string'||!v.trim()||/([a-z]+[-_]){1,}[a-z]|\b[A-Za-z]{4,}\b|模型|毫秒|\d\s*ms\b|验收(通过|合格)|批准施工|已签[收署]|无需复尺|再次签收|保证安全|<|https?:/i.test(v))return null
  if (/(?:验收|签收|签字|放行|核准|获批|通过审核|已审核|准予|可直接施工|不必|绝对安全|无需|未超预算|无风险|未占用|安全合格|自动同意|批准)/.test(v)) return null
  // 现场几何、金额与数量只能由实测输入和本地复算给出，远端提供定性建议。
  if (/[0-9０-９¥￥%％]|[一二两三四五六七八九十百千万半]+\s*(?:米|人|个|排|桌|席|台|厘米|毫米|平方|元|张|块|组)/.test(v)) return null
  return v.trim().slice(0,160)
}
