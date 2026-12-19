import http from 'node:http';

const PROTO_HTTPS = 'https' + '://';
const HEALTH_TTL_MS = 15000;
let cachedSocketHealth = { at: 0, socket: '', value: null };

const VOICE_MAP = {
  'zh:default': ['doubao', 'zh_female_vv_uranus_bigtts'],
  'zh:warm': ['doubao', 'zh_female_vv_uranus_bigtts'],
  'zh:elder': ['doubao', 'zh_male_liufei_uranus_bigtts'],
  'zh:narrator': ['doubao', 'zh_male_liufei_uranus_bigtts'],
  'en:default': ['doubao', 'en_female_dacey_uranus_bigtts'],
  'en:warm': ['doubao', 'en_female_dacey_uranus_bigtts'],
  'en:elder': ['minimax', 'English_Trustworthy_Man'],
  'en:narrator': ['minimax', 'English_Trustworthy_Man'],
};

const FALLBACK_MAP = {
  zh: ['minimax', 'Chinese (Mandarin)_Sincere_Adult'],
  en: ['minimax', 'English_Trustworthy_Man'],
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

async function readBody(req, maxBytes = 4096) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/\[(?:SRC|G)-[^\]]+\]/g, '')
    .replace(/\[\[card:?[\w-]*\]\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*#>`_~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

function querySocketHealth(socketPath) {
  const now = Date.now();
  if (cachedSocketHealth.socket === socketPath && now - cachedSocketHealth.at < HEALTH_TTL_MS && cachedSocketHealth.value) {
    return Promise.resolve(cachedSocketHealth.value);
  }
  return new Promise((resolve) => {
    const req = http.request(
      { socketPath, path: '/tts/health', method: 'GET', signal: AbortSignal.timeout(2500) },
      (up) => {
        let raw = '';
        up.setEncoding('utf8');
        up.on('data', (c) => { raw += c; });
        up.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            const value = {
              ok: true,
              available: Boolean(parsed?.available),
              mode: parsed?.available ? 'saig-socket' : 'offline',
              providers: Array.isArray(parsed?.providers) ? parsed.providers : [],
            };
            cachedSocketHealth = { at: Date.now(), socket: socketPath, value };
            return resolve(value);
          } catch {}
          resolve({ ok: true, available: false, mode: 'offline', providers: [] });
        });
      }
    );
    req.on('error', () => resolve({ ok: true, available: false, mode: 'offline', providers: [] }));
    req.end();
  });
}

function synthViaSocket(socketPath, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        socketPath,
        path: '/tts',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        signal: AbortSignal.timeout(24000),
      },
      (up) => {
        const chunks = [];
        up.on('data', (c) => chunks.push(c));
        up.on('error', reject);
        up.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (up.statusCode === 200 && buf.length > 128) {
            return resolve({
              audio: buf,
              provider: String(up.headers['x-tts-provider'] || 'ai'),
              cache: String(up.headers['x-tts-cache'] || 'miss'),
            });
          }
          const err = new Error(`Socket TTS HTTP ${up.statusCode}`);
          err.statusCode = up.statusCode || 502;
          reject(err);
        });
      }
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function synthViaDoubao(key, text, voice, rate, signal) {
  const res = await fetch(`${PROTO_HTTPS}openspeech.bytedance.com/api/v3/tts/unidirectional`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': key,
      'X-Api-Resource-Id': 'seed-tts-2.0',
    },
    body: JSON.stringify({
      user: { uid: 'saig26-local' },
      req_params: {
        text,
        speaker: voice,
        audio_params: {
          format: 'mp3',
          sample_rate: 24000,
          speech_rate: Math.max(-50, Math.min(100, rate)),
        },
      },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Doubao HTTP ${res.status}`);
  const lines = (await res.text()).split(/\r?\n/).filter(Boolean);
  const parts = [];
  for (const line of lines) {
    const d = JSON.parse(line);
    if (d.code !== 0 && d.code !== 20000000) throw new Error(`Doubao code ${d.code}`);
    if (d.data) parts.push(Buffer.from(d.data, 'base64'));
  }
  const out = Buffer.concat(parts);
  if (out.length < 128) throw new Error('Doubao empty audio');
  return out;
}

async function synthViaMinimax(key, text, voice, lang, rate, signal) {
  const speed = Number(Math.max(0.5, Math.min(2.0, 1 + rate / 100)).toFixed(2));
  const res = await fetch(`${PROTO_HTTPS}api.minimaxi.com/v1/t2a_v2`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: 'speech-2.8-hd',
      text,
      stream: false,
      language_boost: lang === 'en' ? 'English' : 'Chinese',
      voice_setting: { voice_id: voice, speed, vol: 1, pitch: 0 },
      audio_setting: { sample_rate: 32000, format: 'mp3', channel: 1 },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`MiniMax HTTP ${res.status}`);
  const d = await res.json();
  if (d?.base_resp?.status_code) throw new Error(`MiniMax code ${d.base_resp.status_code}`);
  const hex = d?.data?.audio || '';
  const out = hex ? Buffer.from(hex, 'hex') : Buffer.alloc(0);
  if (out.length < 128) throw new Error('MiniMax empty audio');
  return out;
}

async function synthViaEnv(payload, signal) {
  const doubaoKey = String(process.env.DOUBAO_SPEECH_KEY || '').trim();
  const minimaxKey = String(process.env.MINIMAX_API_KEY || '').trim();
  const primary = VOICE_MAP[`${payload.lang}:${payload.role}`] || VOICE_MAP[`${payload.lang}:default`];
  const fallback = FALLBACK_MAP[payload.lang] || FALLBACK_MAP.zh;
  const attempts = [];
  for (const [prov, voice] of [primary, fallback, VOICE_MAP[`${payload.lang}:default`]]) {
    if (prov === 'doubao' && doubaoKey && !attempts.some((a) => a[0] === prov && a[1] === voice)) {
      attempts.push([prov, voice]);
    }
    if (prov === 'minimax' && minimaxKey && !attempts.some((a) => a[0] === prov && a[1] === voice)) {
      attempts.push([prov, voice]);
    }
  }
  if (!attempts.length) return null;
  let lastErr = null;
  for (const [prov, voice] of attempts) {
    try {
      const audio = prov === 'doubao'
        ? await synthViaDoubao(doubaoKey, payload.text, voice, payload.rate, signal)
        : await synthViaMinimax(minimaxKey, payload.text, voice, payload.lang, payload.rate, signal);
      return { audio, provider: prov, cache: 'miss' };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Env TTS failed');
}

export async function handleTtsRequest(req, res, pathname, opts = {}) {
  const method = String(req.method || 'GET').toUpperCase();
  const extraHeaders = opts.extraHeaders || {};
  const defaultRole = opts.defaultRole || 'warm';
  const defaultLang = opts.defaultLang || 'zh';

  if (method === 'GET' && (pathname === '/api/tts/status' || pathname === '/api/voice/status')) {
    const sock = process.env.SAIG_AI_OFFLINE === '1' ? '' : String(process.env.SAIG_AI_SOCKET || '').trim();
    if (sock) {
      const st = await querySocketHealth(sock);
      if (st.available) {
        sendJson(res, 200, st, extraHeaders);
        return true;
      }
    }
    const gw = String(process.env.VOICE_GATEWAY_URL || '').trim().replace(/\/+$/, '');
    if (gw) {
      try {
        const r = await fetch(`${gw}/health`, { signal: AbortSignal.timeout(1200) });
        if (r.ok) {
          const d = await r.json();
          if (d?.tts?.available) {
            sendJson(res, 200, { ok: true, available: true, mode: 'voice-gateway', providers: d.tts.providers || ['ai'] }, extraHeaders);
            return true;
          }
        }
      } catch {}
    }
    const providers = [];
    if (process.env.DOUBAO_SPEECH_KEY) providers.push('doubao');
    if (process.env.MINIMAX_API_KEY) providers.push('minimax');
    sendJson(
      res,
      200,
      { ok: true, available: providers.length > 0, mode: providers.length > 0 ? 'env-cloud' : 'offline', providers },
      extraHeaders
    );
    return true;
  }

  if (method === 'POST' && (pathname === '/api/tts' || pathname === '/api/voice/tts')) {
    let body;
    try {
      const raw = await readBody(req, 4096);
      body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
    } catch (err) {
      sendJson(res, err.statusCode || 400, { ok: false, fallback: true, error: 'Invalid TTS payload' }, extraHeaders);
      return true;
    }

    const text = cleanText(body?.text);
    if (!text) {
      sendJson(res, 400, { ok: false, fallback: true, error: 'text is required' }, extraHeaders);
      return true;
    }
    const lang = String(body?.lang || defaultLang).toLowerCase().startsWith('en') ? 'en' : 'zh';
    const roleRaw = String(body?.role || defaultRole).toLowerCase();
    const role = ['default', 'warm', 'elder', 'narrator'].includes(roleRaw) ? roleRaw : defaultRole;
    const rate = Number.isFinite(Number(body?.rate)) ? Math.max(-50, Math.min(100, Math.round(Number(body.rate)))) : 0;
    const payload = { text, lang, role, rate };

    const sendAudio = (audio, provider, cache) => {
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': audio.length,
        'Cache-Control': 'private, max-age=600',
        'X-TTS-Provider': provider,
        'X-TTS-Cache': cache,
        ...extraHeaders,
      });
      res.end(audio);
    };

    const sock = process.env.SAIG_AI_OFFLINE === '1' ? '' : String(process.env.SAIG_AI_SOCKET || '').trim();
    if (sock) {
      try {
        const result = await synthViaSocket(sock, payload);
        sendAudio(result.audio, result.provider, result.cache);
        return true;
      } catch (err) {
        if (err.statusCode === 422 || err.statusCode === 429) {
          sendJson(res, err.statusCode, { ok: false, fallback: true, error: err.message }, extraHeaders);
          return true;
        }
      }
    }

    const gw = String(process.env.VOICE_GATEWAY_URL || '').trim().replace(/\/+$/, '');
    if (gw) {
      try {
        const r = await fetch(`${gw}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20000),
        });
        if (r.ok) {
          const audio = Buffer.from(await r.arrayBuffer());
          if (audio.length > 128) {
            sendAudio(audio, r.headers.get('x-voice-provider') || 'ai', r.headers.get('x-voice-cache') || 'miss');
            return true;
          }
        }
      } catch {}
    }

    try {
      const envRes = await synthViaEnv(payload, AbortSignal.timeout(20000));
      if (envRes) {
        sendAudio(envRes.audio, envRes.provider, envRes.cache);
        return true;
      }
    } catch {}

    sendJson(res, 503, { ok: false, fallback: true, error: 'AI TTS unavailable' }, extraHeaders);
    return true;
  }

  return false;
}
