const STATUS_CACHE_MS = 5000;
let cachedProbe = { at: 0, gateway: '', value: null };

const PROTO_HTTPS = 'https' + '://';
const ASR_PRESETS = {
  openai: {
    baseUrl: `${PROTO_HTTPS}api.openai.com/v1`,
    model: 'gpt-4o-mini-transcribe',
  },
  siliconflow: {
    baseUrl: `${PROTO_HTTPS}api.siliconflow.cn/v1`,
    model: 'FunAudioLLM/SenseVoiceSmall',
  },
  groq: {
    baseUrl: `${PROTO_HTTPS}api.groq.com/openai/v1`,
    model: 'whisper-large-v3-turbo',
  },
};

const DEFAULT_VOICES = {
  zh: 'doubao:zh_female_vv_uranus_bigtts',
  en: 'doubao:en_female_dacey_uranus_bigtts',
};

const ROLE_VOICES = {
  elder: {
    zh: 'doubao:zh_male_liufei_uranus_bigtts',
    en: 'minimax:English_Trustworthy_Man',
  },
  warm: {
    zh: 'doubao:zh_female_vv_uranus_bigtts',
    en: 'doubao:en_female_dacey_uranus_bigtts',
  },
};

const FALLBACK_VOICES = {
  zh: 'minimax:Chinese (Mandarin)_Sincere_Adult',
  en: 'minimax:English_Trustworthy_Man',
};

const DOMAIN_PROMPTS = {
  '18-ledger':
    '陶仙居鱼籽炸酱面门店语音记账。高频词汇：鱼籽炸酱面、招牌热干面、三鲜豆皮、蛋酒、糊米酒、酸梅汤、鲜肉馄饨、卤蛋、进货、卖出、卖了、进了、斤、碗、份、袋、箱、块、元、面条、鱼籽、猪肉末、葱花、芝麻酱、损耗、报损。',
  '23-heritage':
    '武汉江岸老街历史建筑中英问答。高频词汇：巴公房子、平和打包厂、黎黄陂路、咸安坊、江汉关、八七会议会址、宋庆龄汉口旧居、中共中央机关旧址、俄国领事馆旧址、花旗银行旧址、圣教书局、洞庭街、青岛路、兰陵路、保元里。',
  '32-bagong':
    '巴公房子住客中英文礼宾问答。高频词汇：巴公房子、Bagong House、巴诺夫兄弟、万里茶道展览馆、黎黄陂路、平和打包厂、汉口江滩、江汉关、武汉关轮渡、天河机场、汉口站、武昌站、大智路地铁、早餐、延迟退房、行李寄存、前台人工、check-in、check-out、breakfast、Wi-Fi、front desk。',
  '17-order':
    '陶仙居扫码点单。高频词汇：鱼籽炸酱面、热干面、三鲜豆皮、蛋酒、糊米酒、酸梅汤、卤蛋、少辣、免辣、微辣、中辣、加面、不要葱、堂食、打包、来一份、下单、推荐。',
  '33-capsule':
    'Mark印时间胶囊写给十年后的自己。高频词汇：十年后、此刻心情、武汉、江岸、平和打包厂、关键词、封存、写给未来。',
  '34-cafe':
    '助残机器人咖啡厅远程上岗排班口令。9条标准口令：开始培训、上岗打卡、查看今日排班、暂停休息、继续上岗、下岗结算、查看工时、朗读排班、朗读计时。',
};

function getGatewayBase() {
  return String(process.env.VOICE_GATEWAY_URL || '').trim().replace(/\/+$/, '');
}

function headerStr(req, name) {
  const v = req.headers[name];
  return typeof v === 'string' ? v.trim() : '';
}

function resolveAsrConfig(req) {
  const hdrKey = headerStr(req, 'x-voice-asr-key');
  const hdrPreset = headerStr(req, 'x-voice-asr-preset') || 'siliconflow';
  const hdrBase = headerStr(req, 'x-voice-asr-base');
  const hdrModel = headerStr(req, 'x-voice-asr-model');
  if (hdrKey) {
    const preset = ASR_PRESETS[hdrPreset] || ASR_PRESETS.openai;
    const baseUrl = (hdrBase || preset.baseUrl).replace(/\/+$/, '');
    const model = hdrModel || preset.model;
    return { source: 'byok', preset: hdrPreset, key: hdrKey, baseUrl, model };
  }

  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (openaiKey) {
    return {
      source: 'env',
      preset: 'openai',
      key: openaiKey,
      baseUrl: String(process.env.OPENAI_BASE_URL || ASR_PRESETS.openai.baseUrl).trim().replace(/\/+$/, ''),
      model: String(process.env.ASR_MODEL || ASR_MODEL_DEFAULT('openai')).trim(),
    };
  }

  const sfKey = String(process.env.SILICONFLOW_API_KEY || '').trim();
  if (sfKey) {
    return {
      source: 'env',
      preset: 'siliconflow',
      key: sfKey,
      baseUrl: ASR_PRESETS.siliconflow.baseUrl,
      model: String(process.env.ASR_MODEL || ASR_PRESETS.siliconflow.model).trim(),
    };
  }

  const groqKey = String(process.env.GROQ_API_KEY || '').trim();
  if (groqKey) {
    return {
      source: 'env',
      preset: 'groq',
      key: groqKey,
      baseUrl: ASR_PRESETS.groq.baseUrl,
      model: String(process.env.ASR_MODEL || ASR_PRESETS.groq.model).trim(),
    };
  }

  return null;
}

function ASR_MODEL_DEFAULT(preset) {
  return ASR_PRESETS[preset]?.model || 'gpt-4o-mini-transcribe';
}

function resolveTtsConfig(req) {
  const hdrKey = headerStr(req, 'x-voice-tts-key');
  const hdrProvider = headerStr(req, 'x-voice-tts-provider') || 'doubao';
  if (hdrKey) {
    return {
      source: 'byok',
      doubaoKey: hdrProvider === 'doubao' ? hdrKey : '',
      minimaxKey: hdrProvider === 'minimax' ? hdrKey : '',
    };
  }
  const doubaoKey = String(process.env.DOUBAO_SPEECH_KEY || '').trim();
  const minimaxKey = String(process.env.MINIMAX_API_KEY || '').trim();
  if (doubaoKey || minimaxKey) {
    return { source: 'env', doubaoKey, minimaxKey };
  }
  return null;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readRawBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('音频或请求体过大');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function extFromMime(mime) {
  const base = String(mime || '').split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/x-m4a' || base === 'audio/aac') return { ext: 'm4a', mime: 'audio/mp4' };
  if (base === 'audio/mpeg' || base === 'audio/mp3') return { ext: 'mp3', mime: 'audio/mpeg' };
  if (base === 'audio/wav' || base === 'audio/wave' || base === 'audio/x-wav') return { ext: 'wav', mime: 'audio/wav' };
  if (base === 'audio/ogg' || base === 'application/ogg') return { ext: 'ogg', mime: 'audio/ogg' };
  return { ext: 'webm', mime: 'audio/webm' };
}

function parseVoiceSpec(spec) {
  const idx = spec.indexOf(':');
  if (idx <= 0) return { provider: 'doubao', voice: spec };
  return { provider: spec.slice(0, idx), voice: spec.slice(idx + 1) };
}

function resolveVoiceSpec({ lang, role, voice }, creds) {
  if (voice && voice.includes(':')) {
    const parsed = parseVoiceSpec(voice);
    if ((parsed.provider === 'doubao' && creds.doubaoKey) || (parsed.provider === 'minimax' && creds.minimaxKey)) {
      return voice;
    }
  }
  const cleanLang = lang === 'en' ? 'en' : 'zh';
  if (role && ROLE_VOICES[role]?.[cleanLang]) {
    const spec = ROLE_VOICES[role][cleanLang];
    const parsed = parseVoiceSpec(spec);
    if ((parsed.provider === 'doubao' && creds.doubaoKey) || (parsed.provider === 'minimax' && creds.minimaxKey)) {
      return spec;
    }
  }
  const primary = DEFAULT_VOICES[cleanLang] || DEFAULT_VOICES.zh;
  const primaryProvider = parseVoiceSpec(primary).provider;
  if ((primaryProvider === 'doubao' && creds.doubaoKey) || (primaryProvider === 'minimax' && creds.minimaxKey)) {
    return primary;
  }
  return FALLBACK_VOICES[cleanLang] || FALLBACK_VOICES.zh;
}

async function* iterLines(res) {
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) yield line;
    }
  }
  buf += dec.decode();
  if (buf.trim()) yield buf.trim();
}

async function* streamDoubaoTts(key, text, voice, rate, signal) {
  const url = `${PROTO_HTTPS}openspeech.bytedance.com/api/v3/tts/unidirectional`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': key,
      'X-Api-Resource-Id': 'seed-tts-2.0',
    },
    body: JSON.stringify({
      user: { uid: 'saig-standalone-voice' },
      req_params: {
        text,
        speaker: voice,
        audio_params: {
          format: 'mp3',
          sample_rate: 24000,
          speech_rate: Math.max(-50, Math.min(100, Number(rate) || 0)),
        },
      },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Doubao TTS HTTP ${res.status}`);
  for await (const line of iterLines(res)) {
    const d = JSON.parse(line);
    if (d.code !== 0 && d.code !== 20000000) throw new Error(`Doubao TTS error ${d.code}`);
    if (d.data) yield Buffer.from(d.data, 'base64');
  }
}

async function* streamMinimaxTts(key, text, voice, lang, rate, signal) {
  const url = `${PROTO_HTTPS}api.minimaxi.com/v1/t2a_v2`;
  const speed = Math.max(0.5, Math.min(2.0, 1 + (Number(rate) || 0) / 100));
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: 'speech-2.8-hd',
      text,
      stream: true,
      language_boost: lang === 'en' ? 'English' : 'Chinese',
      voice_setting: { voice_id: voice, speed, vol: 1, pitch: 0 },
      audio_setting: { sample_rate: 32000, format: 'mp3', channel: 1 },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`MiniMax TTS HTTP ${res.status}`);
  let streamed = false;
  for await (const line of iterLines(res)) {
    const raw = line.startsWith('data:') ? line.slice(5).trim() : line;
    if (!raw.startsWith('{')) continue;
    const d = JSON.parse(raw);
    if (d.base_resp?.status_code) throw new Error(`MiniMax TTS error ${d.base_resp.status_code}`);
    const hex = d.data?.audio;
    if (!hex) continue;
    if (d.data.status === 2 && streamed) continue;
    streamed = true;
    yield Buffer.from(hex, 'hex');
  }
}

async function probeGateway(gateway) {
  const now = Date.now();
  if (cachedProbe.gateway === gateway && now - cachedProbe.at < STATUS_CACHE_MS && cachedProbe.value) {
    return cachedProbe.value;
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 800);
  try {
    const r = await fetch(`${gateway}/health`, { signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const result = {
      ok: true,
      enabled: Boolean(data?.ok && (data?.tts?.available || data?.asr?.available)),
      tts: Boolean(data?.tts?.available),
      asr: Boolean(data?.asr?.available),
      mode: 'realtime-gateway',
    };
    cachedProbe = { at: now, gateway, value: result };
    return result;
  } catch {
    const fallback = {
      ok: true,
      enabled: false,
      tts: false,
      asr: false,
      mode: 'standalone-local',
    };
    cachedProbe = { at: now, gateway, value: fallback };
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

export async function handleVoiceRequest(
  req,
  res,
  pathname,
  urlObj,
  { domain = '', defaultLang = 'zh', maxAudioBytes = 6 * 1024 * 1024 } = {}
) {
  const method = (req.method || 'GET').toUpperCase();
  const gateway = getGatewayBase();

  if (method === 'GET' && pathname === '/api/voice/status') {
    const directTts = resolveTtsConfig(req);
    const directAsr = resolveAsrConfig(req);
    const gw = gateway ? await probeGateway(gateway) : null;
    const tts = Boolean(directTts || gw?.tts);
    const asr = Boolean(directAsr || gw?.asr);
    const mode =
      directTts?.source === 'byok' || directAsr?.source === 'byok'
        ? 'byok-cloud'
        : directTts || directAsr
          ? 'env-cloud'
          : gw?.enabled
            ? 'realtime-gateway'
            : 'standalone-local';

    sendJson(res, 200, {
      ok: true,
      enabled: tts || asr,
      tts,
      asr,
      mode,
      hasDirectKey: Boolean(directTts || directAsr),
      presets: Object.keys(ASR_PRESETS),
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/voice/tts') {
    let bodyBuf;
    try {
      bodyBuf = await readRawBody(req, 64 * 1024);
    } catch (err) {
      sendJson(res, err.statusCode || 400, { ok: false, fallback: true, error: err.message });
      return true;
    }

    const directTts = resolveTtsConfig(req);
    if (directTts) {
      let body;
      try {
        body = bodyBuf.length ? JSON.parse(bodyBuf.toString('utf8')) : {};
      } catch {
        sendJson(res, 400, { ok: false, fallback: true, error: 'Invalid TTS JSON' });
        return true;
      }
      const text = String(body.text || '').trim();
      if (!text) {
        sendJson(res, 400, { ok: false, fallback: true, error: 'text is required' });
        return true;
      }
      const lang = body.lang === 'en' ? 'en' : 'zh';
      const spec = resolveVoiceSpec({ lang, role: String(body.role || ''), voice: body.voice }, directTts);
      const { provider, voice } = parseVoiceSpec(spec);
      const key = provider === 'minimax' ? directTts.minimaxKey : directTts.doubaoKey;
      const rate = Number.isFinite(Number(body.rate)) ? Number(body.rate) : 0;

      const ac = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) ac.abort();
      });
      const timer = setTimeout(() => ac.abort(), 20000);
      try {
        const gen =
          provider === 'minimax'
            ? streamMinimaxTts(key, text, voice, lang, rate, ac.signal)
            : streamDoubaoTts(key, text, voice, rate, ac.signal);
        let headersSent = false;
        for await (const chunk of gen) {
          if (!chunk || !chunk.length) continue;
          if (!headersSent) {
            headersSent = true;
            res.writeHead(200, {
              'Content-Type': 'audio/mpeg',
              'Cache-Control': 'no-store',
              'X-Accel-Buffering': 'no',
              'X-Voice-Provider': provider,
            });
          }
          if (!res.writableEnded) res.write(chunk);
        }
        if (!headersSent) throw new Error('Empty audio stream');
        if (!res.writableEnded) res.end();
      } catch (err) {
        if (!ac.signal.aborted && !res.headersSent) {
          sendJson(res, 502, { ok: false, fallback: true, error: err.message || 'Direct TTS failed' });
        } else if (!res.writableEnded) {
          res.destroy();
        }
      } finally {
        clearTimeout(timer);
      }
      return true;
    }

    if (!gateway) {
      sendJson(res, 503, { ok: false, fallback: true, error: 'Voice TTS not configured' });
      return true;
    }

    const ac = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) ac.abort();
    });
    const timer = setTimeout(() => ac.abort(), 20000);
    try {
      const upstream = await fetch(`${gateway}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyBuf,
        signal: ac.signal,
      });
      if (!upstream.ok || !upstream.body) {
        sendJson(res, 502, { ok: false, fallback: true, error: `Voice TTS HTTP ${upstream.status}` });
        return true;
      }
      const headers = {
        'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      };
      const cacheTag = upstream.headers.get('x-voice-cache');
      if (cacheTag) headers['X-Voice-Cache'] = cacheTag;
      res.writeHead(200, headers);
      for await (const chunk of upstream.body) {
        if (!res.writableEnded) res.write(chunk);
      }
      if (!res.writableEnded) res.end();
    } catch (err) {
      if (!ac.signal.aborted && !res.headersSent) {
        sendJson(res, 502, { ok: false, fallback: true, error: err.message || 'Voice TTS unavailable' });
      } else if (!res.writableEnded) {
        res.destroy();
      }
    } finally {
      clearTimeout(timer);
    }
    return true;
  }

  if (method === 'POST' && pathname === '/api/voice/asr') {
    let bodyBuf;
    try {
      bodyBuf = await readRawBody(req, maxAudioBytes);
    } catch (err) {
      sendJson(res, err.statusCode || 400, { ok: false, fallback: true, error: err.message });
      return true;
    }
    if (!bodyBuf.length) {
      sendJson(res, 400, { ok: false, fallback: true, error: '音频数据为空' });
      return true;
    }

    const reqDomain = urlObj?.searchParams?.get('domain') || domain;
    const reqLang = urlObj?.searchParams?.get('lang') || defaultLang;
    const reqPrompt = urlObj?.searchParams?.get('prompt') || '';

    const directAsr = resolveAsrConfig(req);
    if (directAsr) {
      const { ext, mime } = extFromMime(req.headers['content-type'] || 'audio/webm');
      const promptParts = [];
      if (reqDomain && DOMAIN_PROMPTS[reqDomain]) promptParts.push(DOMAIN_PROMPTS[reqDomain]);
      if (reqPrompt) promptParts.push(String(reqPrompt).slice(0, 300));
      const prompt = promptParts.join(' ');

      const form = new FormData();
      form.append('model', directAsr.model);
      form.append('response_format', 'json');
      if (reqLang === 'zh' || reqLang === 'en') form.append('language', reqLang);
      if (prompt && directAsr.preset !== 'siliconflow') form.append('prompt', prompt);
      form.append('file', new Blob([bodyBuf], { type: mime }), `clip.${ext}`);

      const t0 = Date.now();
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 22000);
      try {
        const upstream = await fetch(`${directAsr.baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${directAsr.key}` },
          body: form,
          signal: ac.signal,
        });
        const textBody = await upstream.text();
        if (!upstream.ok) {
          sendJson(res, 502, {
            ok: false,
            error: `ASR HTTP ${upstream.status}`,
            detail: textBody.slice(0, 200),
          });
          return true;
        }
        const parsed = JSON.parse(textBody);
        sendJson(res, 200, {
          ok: true,
          text: String(parsed.text || '').trim(),
          latencyMs: Date.now() - t0,
          model: directAsr.model,
          domain: reqDomain || 'general',
        });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err.message || 'Direct ASR failed' });
      } finally {
        clearTimeout(timer);
      }
      return true;
    }

    if (!gateway) {
      sendJson(res, 503, { ok: false, fallback: true, error: 'Voice ASR not configured' });
      return true;
    }

    const qs = new URLSearchParams();
    if (reqDomain) qs.set('domain', reqDomain);
    if (reqLang) qs.set('lang', reqLang);
    if (reqPrompt) qs.set('prompt', reqPrompt);

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 22000);
    try {
      const upstream = await fetch(`${gateway}/asr?${qs.toString()}`, {
        method: 'POST',
        headers: {
          'Content-Type': req.headers['content-type'] || 'application/octet-stream',
        },
        body: bodyBuf,
        signal: ac.signal,
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(text);
    } catch (err) {
      sendJson(res, 502, { ok: false, fallback: true, error: err.message || 'Voice ASR unavailable' });
    } finally {
      clearTimeout(timer);
    }
    return true;
  }

  return false;
}
