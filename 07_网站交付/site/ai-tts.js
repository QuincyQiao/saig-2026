(() => {
  'use strict';
  if (typeof window === 'undefined' || window.saigTTS) return;

  const WIDE = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
  const HARD = /[。！？!?；;\n]/;
  const CLOSER = /[”’」』）)\]"']/;
  const CHUNK_MAX = [10, 38, 76];
  const MAX_CACHE = 120;
  const audioCache = new Map();

  const orderId = (location.pathname.match(/^\/saig26\/run\/(\d\d)\//) || [])[1] || '';

  if (['12','29','33'].includes(orderId)) return;

  let player = null;
  let currentUrl = '';
  let activeRun = 0;
  let activeController = null;
  let activePlayResolve = null;
  let speaking = false;
  let paused = false;
  let lastProvider = '';
  let currentUtter = null;
  let queueChain = Promise.resolve();

  const origSynth = window.speechSynthesis || null;
  const origProto = origSynth ? Object.getPrototypeOf(origSynth) : null;
  const origSpeak = origSynth && typeof origSynth.speak === 'function' ? origSynth.speak.bind(origSynth) : null;
  const origCancel = origSynth && typeof origSynth.cancel === 'function' ? origSynth.cancel.bind(origSynth) : null;
  const origPause = origSynth && typeof origSynth.pause === 'function' ? origSynth.pause.bind(origSynth) : null;
  const origResume = origSynth && typeof origSynth.resume === 'function' ? origSynth.resume.bind(origSynth) : null;
  const origGetVoices = origSynth && typeof origSynth.getVoices === 'function' ? origSynth.getVoices.bind(origSynth) : null;

  function defaultRoleFor(lang) {
    if (orderId === '23') return lang === 'en' ? 'warm' : 'elder';
    return 'warm';
  }

  function cleanText(raw, lang = 'zh') {
    return String(raw ?? '')
      .replace(/```[\s\S]*?(?:```|$)/g, ' ')
      .replace(/\[(?:SRC|G)-[^\]]+\]/g, '')
      .replace(/\[\[card:?[\w-]*\]\]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/ · /g, lang === 'en' ? '. ' : '。')
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/[*#>`_~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function weight(s) {
    let w = 0;
    for (const ch of s) w += WIDE.test(ch) ? 1 : 0.5;
    return w;
  }

  function softCut(cur) {
    for (let i = cur.length - 1; i > 0; i--) {
      const ch = cur[i];
      if ('，、：'.includes(ch)) return i;
      if ((ch === ',' || ch === ':') && cur[i + 1] === ' ') return i;
    }
    return -1;
  }

  function splitChunks(rawText, lang = 'zh') {
    const text = cleanText(rawText, lang);
    if (!text) return [];
    const out = [];
    let cur = '';
    const push = (s) => {
      const t = s.trim();
      if (/[\p{L}\p{N}]/u.test(t)) out.push(t);
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      cur += ch;
      let end = false;
      if (HARD.test(ch)) end = !(next && CLOSER.test(next));
      else if (CLOSER.test(ch)) end = /[。！？!?.][”’」』）)\]"']*$/.test(cur.slice(0, -1)) && !(next && CLOSER.test(next));
      else if (ch === '.') end = next !== undefined && /\s/.test(next) && !/(?:^|[\s(（])\d{1,2}\.$/.test(cur);
      if (end) {
        push(cur);
        cur = '';
        continue;
      }
      const limit = CHUNK_MAX[Math.min(out.length, 2)];
      const w = weight(cur);
      if (w < limit) continue;
      let cut = softCut(cur);
      if (cut < 0 && w >= CHUNK_MAX[2] * 1.5) cut = cur.lastIndexOf(' ', cur.length - 2);
      if (cut > 0 && weight(cur.slice(0, cut + 1)) >= (out.length ? 10 : 5)) {
        push(cur.slice(0, cut + 1));
        cur = cur.slice(cut + 1);
      }
    }
    push(cur);
    return out;
  }

  function getPlayer() {
    if (!player && typeof Audio === 'function') {
      player = new Audio();
      player.preload = 'auto';
    }
    return player;
  }

  function releaseUrl() {
    if (currentUrl) {
      try { URL.revokeObjectURL(currentUrl); } catch {}
      currentUrl = '';
    }
  }

  function putCache(key, entry) {
    if (audioCache.has(key)) audioCache.delete(key);
    audioCache.set(key, entry);
    while (audioCache.size > MAX_CACHE) {
      const oldest = audioCache.keys().next().value;
      audioCache.delete(oldest);
    }
  }

  function setDocState(state, provider) {
    try {
      const root = document.documentElement;
      if (!root) return;
      root.dataset.saigTtsState = state;
      if (provider) root.dataset.saigTtsProvider = provider;
    } catch {}
  }

  function fireUtter(u, type, extra) {
    if (!u) return;
    const ev = Object.assign({ type, utterance: u, target: u, currentTarget: u }, extra || {});
    try {
      const handler = u['on' + type];
      if (typeof handler === 'function') handler.call(u, ev);
    } catch {}
  }

  function fallbackSpeak(text, opts, runId) {
    return new Promise((resolve) => {
      if (runId !== activeRun) return resolve(false);
      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        if (activePlayResolve === cancelFb) activePlayResolve = null;
        resolve(val);
      };
      const cancelFb = () => finish(false);
      activePlayResolve = cancelFb;
      if (!origSpeak || typeof SpeechSynthesisUtterance !== 'function') {
        speaking = false;
        paused = false;
        setDocState('error', '');
        opts.onError?.({ error: 'synthesis-unavailable' });
        return finish(false);
      }
      try {
        origCancel?.();
        const u = new SpeechSynthesisUtterance(cleanText(text, opts.lang));
        const isEn = opts.lang === 'en';
        u.lang = isEn ? 'en-US' : 'zh-CN';
        u.rate = Math.max(0.65, Math.min(1.5, Number(opts.playbackRate) || 1));
        const voices = origGetVoices ? origGetVoices() : [];
        const prefix = isEn ? 'en' : 'zh';
        const match = voices.find((v) => v.localService && String(v.lang || '').toLowerCase().startsWith(prefix))
          || voices.find((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
        if (match) u.voice = match;
        u._saigBypassAi = true;
        lastProvider = 'browser';
        setDocState('speaking', 'browser');
        opts.onProvider?.('browser');
        u.onstart = () => {
          if (runId === activeRun) opts.onStart?.('browser');
        };
        u.onend = () => {
          if (runId === activeRun) {
            speaking = false;
            paused = false;
            setDocState('idle', 'browser');
            opts.onEnd?.('browser');
          }
          finish(true);
        };
        u.onerror = (ev) => {
          if (runId === activeRun) {
            speaking = false;
            paused = false;
            setDocState('idle', 'browser');
            if (!['canceled', 'interrupted'].includes(ev?.error)) opts.onError?.(ev);
          }
          finish(false);
        };
        origSpeak(u);
      } catch (err) {
        speaking = false;
        paused = false;
        setDocState('error', '');
        opts.onError?.({ error: 'synthesis-failed', cause: err });
        finish(false);
      }
    });
  }

  async function fetchChunk(chunk, opts, signal) {
    const lang = opts.lang === 'en' ? 'en' : 'zh';
    const role = opts.role || defaultRoleFor(lang);
    const rate = Number.isFinite(Number(opts.rate)) ? Math.max(-50, Math.min(100, Math.round(Number(opts.rate)))) : 0;
    const key = `${lang}|${role}|${rate}|${chunk}`;
    if (audioCache.has(key)) {
      const hit = audioCache.get(key);
      audioCache.delete(key);
      audioCache.set(key, hit);
      return hit;
    }
    const endpoints = [];
    if (opts.endpoint) endpoints.push(opts.endpoint);
    if (!endpoints.includes('/saig26/tts')) endpoints.push('/saig26/tts');
    let lastErr = null;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunk, lang, role, rate, id: orderId }),
          signal,
        });
        if (!res.ok) {
          lastErr = new Error(`TTS HTTP ${res.status}`);
          continue;
        }
        const ct = String(res.headers.get('content-type') || '');
        if (!ct.includes('audio')) {
          lastErr = new Error('Non-audio TTS response');
          continue;
        }
        const blob = await res.blob();
        if (!blob || blob.size < 128) {
          lastErr = new Error('Empty TTS audio');
          continue;
        }
        const provider = res.headers.get('x-tts-provider') || 'doubao';
        const entry = { blob, provider };
        putCache(key, entry);
        return entry;
      } catch (err) {
        if (signal?.aborted) throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('TTS unavailable');
  }

  function playBlob(blob, playbackRate, runId) {
    return new Promise((resolve, reject) => {
      if (runId !== activeRun) return resolve(false);
      const audio = getPlayer();
      if (!audio || typeof URL?.createObjectURL !== 'function') return reject(new Error('No Audio'));
      releaseUrl();
      const url = URL.createObjectURL(blob);
      currentUrl = url;
      const done = (val, err) => {
        if (activePlayResolve === cancelResolve) activePlayResolve = null;
        if (currentUrl === url) releaseUrl();
        if (err) reject(err);
        else resolve(val);
      };
      const cancelResolve = () => done(false);
      activePlayResolve = cancelResolve;
      audio.onended = () => done(true);
      audio.onerror = () => done(false, new Error('Audio play failed'));
      audio.src = url;
      audio.playbackRate = Math.max(0.7, Math.min(1.5, Number(playbackRate) || 1));
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => done(false, err));
      }
    });
  }

  function stop() {
    activeRun += 1;
    currentUtter = null;
    if (activeController) {
      try { activeController.abort(); } catch {}
      activeController = null;
    }
    if (activePlayResolve) {
      const fn = activePlayResolve;
      activePlayResolve = null;
      try { fn(); } catch {}
    }
    if (player) {
      try {
        player.onended = null;
        player.onerror = null;
        player.pause();
        player.removeAttribute('src');
        player.load();
      } catch {}
    }
    releaseUrl();
    try { origCancel?.(); } catch {}
    speaking = false;
    paused = false;
    setDocState('idle', lastProvider);
  }

  function pause() {
    if (!speaking || paused) return;
    paused = true;
    setDocState('paused', lastProvider);
    if (player && player.src && !player.paused) {
      try { player.pause(); } catch {}
    } else {
      try { origPause?.(); } catch {}
    }
    if (currentUtter) fireUtter(currentUtter, 'pause');
  }

  function resume() {
    if (!speaking || !paused) return;
    paused = false;
    setDocState('speaking', lastProvider);
    if (player && player.src) {
      try { player.play().catch(() => {}); } catch {}
    } else {
      try { origResume?.(); } catch {}
    }
    if (currentUtter) fireUtter(currentUtter, 'resume');
  }

  async function runSpeech(text, opts, runId) {
    const lang = opts.lang === 'en' ? 'en' : 'zh';
    const chunks = splitChunks(text, lang);
    if (!chunks.length) {
      if (runId === activeRun) {
        speaking = false;
        paused = false;
        setDocState('idle', lastProvider);
        opts.onEnd?.('');
      }
      return false;
    }
    const ctrl = new AbortController();
    activeController = ctrl;
    setDocState('loading', lastProvider);
    let started = false;
    let nextPromise = fetchChunk(chunks[0], opts, ctrl.signal);
    for (let i = 0; i < chunks.length; i++) {
      if (runId !== activeRun) return false;
      let result;
      try {
        result = await nextPromise;
      } catch (err) {
        if (runId !== activeRun || ctrl.signal.aborted) return false;
        return fallbackSpeak(chunks.slice(i).join(lang === 'en' ? ' ' : '。'), opts, runId);
      }
      if (runId !== activeRun) return false;
      if (i + 1 < chunks.length) {
        nextPromise = fetchChunk(chunks[i + 1], opts, ctrl.signal);
        nextPromise.catch(() => {});
      }
      lastProvider = result.provider || 'doubao';
      setDocState('speaking', lastProvider);
      if (!started) {
        started = true;
        opts.onProvider?.(lastProvider);
        opts.onStart?.(lastProvider);
      }
      try {
        await playBlob(result.blob, opts.playbackRate || 1, runId);
      } catch {
        if (runId !== activeRun) return false;
        return fallbackSpeak(chunks.slice(i).join(lang === 'en' ? ' ' : '。'), opts, runId);
      }
    }
    if (runId === activeRun) {
      speaking = false;
      paused = false;
      activeController = null;
      setDocState('idle', lastProvider);
      opts.onEnd?.(lastProvider);
    }
    return true;
  }

  function speak(text, opts = {}) {
    const clean = cleanText(text, opts.lang);
    if (!clean) {
      opts.onEnd?.('');
      return Promise.resolve(false);
    }
    const audio = getPlayer();
    if (!opts.queue) {
      stop();
      if (audio) {
        try { audio.pause(); } catch {}
      }
      const runId = activeRun;
      speaking = true;
      paused = false;
      const task = runSpeech(clean, opts, runId);
      queueChain = task.catch(() => false);
      return task;
    }
    if (audio && !speaking) {
      try { audio.pause(); } catch {}
    }
    const baseRun = activeRun;
    queueChain = queueChain.then(() => {
      if (baseRun !== activeRun) return false;
      speaking = true;
      paused = false;
      return runSpeech(clean, opts, baseRun);
    }).catch(() => false);
    return queueChain;
  }

  // Upgrade window.speechSynthesis seamlessly so all SAIG apps & demo-autoplay use AI TTS API.
  const AI_VOICES = [
    { _saigAiVoice: true, name: '中文朗读', lang: 'zh-CN', localService: true, default: true, voiceURI: 'saig-ai-zh' },
    { _saigAiVoice: true, name: 'English narration', lang: 'en-US', localService: true, default: false, voiceURI: 'saig-ai-en' },
  ];

  function bridgeSpeak(utter) {
    if (!utter) return;
    if (utter._saigBypassAi && origSpeak) return origSpeak(utter);
    const text = String(utter.text ?? '');
    const lang = /^en/i.test(String(utter.lang || '')) ? 'en' : 'zh';
    const playbackRate = Number.isFinite(Number(utter.rate)) && Number(utter.rate) > 0 ? Number(utter.rate) : 1;
    const role = utter._saigRole || defaultRoleFor(lang);
    currentUtter = utter;
    speak(text, {
      lang,
      role,
      rate: 0,
      playbackRate,
      queue: true,
      onStart: () => {
        currentUtter = utter;
        fireUtter(utter, 'start');
      },
      onEnd: () => {
        if (currentUtter === utter) currentUtter = null;
        fireUtter(utter, 'end');
      },
      onError: (ev) => {
        if (currentUtter === utter) currentUtter = null;
        fireUtter(utter, 'error', { error: ev?.error || 'synthesis-failed' });
      },
    });
  }

  function installVoiceSetterGuard() {
    if (typeof window.SpeechSynthesisUtterance !== 'function') return false;
    const proto = window.SpeechSynthesisUtterance.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'voice');
    if (!desc || !desc.configurable) return false;
    try {
      Object.defineProperty(proto, 'voice', {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          if (this._saigVoice) return this._saigVoice;
          return desc.get ? desc.get.call(this) : null;
        },
        set(val) {
          if (val && val._saigAiVoice) {
            this._saigVoice = val;
            return;
          }
          this._saigVoice = null;
          if (desc.set) {
            try { desc.set.call(this, val); } catch {}
          }
        },
      });
      return true;
    } catch {
      return false;
    }
  }

  function installBridge() {
    let canExposeAiVoices = false;
    if (typeof window.SpeechSynthesisUtterance !== 'function') {
      canExposeAiVoices = true;
      window.SpeechSynthesisUtterance = class SpeechSynthesisUtterance {
        constructor(text = '') {
          this.text = String(text);
          this.lang = 'zh-CN';
          this.rate = 1;
          this.pitch = 1;
          this.volume = 1;
          this.voice = null;
          this.onstart = null;
          this.onend = null;
          this.onerror = null;
          this.onpause = null;
          this.onresume = null;
        }
      };
    } else {
      canExposeAiVoices = installVoiceSetterGuard();
    }

    if (!origSynth) {
      const polyfill = {
        speak: bridgeSpeak,
        cancel: stop,
        pause,
        resume,
        getVoices: () => AI_VOICES.slice(),
        addEventListener() {},
        removeEventListener() {},
        get speaking() { return speaking; },
        get paused() { return paused; },
        get pending() { return false; },
      };
      try { Object.defineProperty(window, 'speechSynthesis', { value: polyfill, configurable: true }); } catch {}
      return;
    }

    const targets = [origProto, origSynth].filter(Boolean);
    for (const target of targets) {
      try {
        Object.defineProperties(target, {
          speak: { value: bridgeSpeak, configurable: true, writable: true },
          cancel: { value: stop, configurable: true, writable: true },
          pause: { value: pause, configurable: true, writable: true },
          resume: { value: resume, configurable: true, writable: true },
          getVoices: {
            value: () => {
              const native = origGetVoices ? origGetVoices() : [];
              return canExposeAiVoices ? AI_VOICES.concat(native) : native;
            },
            configurable: true,
            writable: true,
          },
          speaking: { get: () => speaking, configurable: true },
          paused: { get: () => paused, configurable: true },
        });
        break;
      } catch {}
    }

    try {
      origSynth.dispatchEvent?.(new Event('voiceschanged'));
    } catch {}
  }

  installBridge();
  setDocState('ready', 'doubao');

  window.saigTTS = {
    available: true,
    bridgeActive: true,
    orderId,
    speak,
    stop,
    pause,
    resume,
    cleanText,
    splitChunks,
    isSpeaking: () => speaking,
    isPaused: () => paused,
    getLastProvider: () => lastProvider,
  };
})();
