(function (global) {
  'use strict';

  const WIDE = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
  const HARD = /[。！？!?；;\n]/;
  const CLOSER = /[”’」』）)\]"']/;
  const CHUNK_MAX = [10, 36, 70];

  function cleanSpeechText(raw, lang) {
    return String(raw ?? '')
      .replace(/```[\s\S]*?(```|$)/g, '\n')
      .replace(/\[(?:SRC|G)-[^\]]+\]/g, '')
      .replace(/\[\[card:?[\w-]*\]\]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/ · /g, lang === 'en' ? '. ' : '。')
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
      .replace(/[\p{Extended_Pictographic}]/gu, '')
      .replace(/\s*(?:→|->|=>)\s*/g, ', ')
      .replace(/(\d)\s*[~～]\s*(\d)/g, '$1-$2')
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/[*#>`_~|]/g, '')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  function normalizeKey(text) {
    return cleanSpeechText(text, 'zh')
      .replace(/[\s，。！？、,.!?;；:"'“”‘’（）()]/g, '')
      .toLowerCase();
  }

  function speechWeight(s) {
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

  function splitChunks(rawText, lang) {
    const text = cleanSpeechText(rawText, lang);
    const done = [];
    let cur = '';
    const push = (s) => {
      const t = s.trim();
      if (/[\p{L}\p{N}]/u.test(t)) done.push(t);
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      cur += ch;
      let end = false;
      if (HARD.test(ch)) end = !(next && CLOSER.test(next));
      else if (CLOSER.test(ch)) {
        end = /[。！？!?.][”’」』）)\]"']*$/.test(cur.slice(0, -1)) && !(next && CLOSER.test(next));
      } else if (ch === '.') {
        end = next !== undefined && /\s/.test(next) && !/(?:^|[\s(（])\d{1,2}\.$/.test(cur);
      }
      if (end) {
        push(cur);
        cur = '';
        continue;
      }
      const limit = CHUNK_MAX[Math.min(done.length, 2)];
      const w = speechWeight(cur);
      if (w < limit) continue;
      let cut = softCut(cur);
      if (cut < 0 && w >= CHUNK_MAX[2] * 1.6) cut = cur.lastIndexOf(' ', cur.length - 2);
      if (cut > 0 && speechWeight(cur.slice(0, cut + 1)) >= (done.length ? 10 : 4)) {
        push(cur.slice(0, cut + 1));
        cur = cur.slice(cut + 1);
      }
    }
    push(cur);
    return done;
  }

  function createVoicePlayer() {
    let manifestMap = null;
    let manifestPromise = null;
    let audioEl = null;
    let runSeq = 0;
    let activeMode = null; // 'saigTTS' | 'bundle' | 'speech'
    let speaking = false;
    let paused = false;
    let currentCallbacks = null;
    let currentUtterance = null;

    function loadManifest() {
      if (manifestMap) return Promise.resolve(manifestMap);
      if (manifestPromise) return manifestPromise;
      if (typeof fetch !== 'function') return Promise.resolve({});
      manifestPromise = fetch('./audio/manifest.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          manifestMap = (data && data.items) || {};
          return manifestMap;
        })
        .catch(() => {
          manifestMap = {};
          return manifestMap;
        });
      return manifestPromise;
    }

    function lookupChunkUrl(items, lang, chunk) {
      if (!items) return null;
      const clean = cleanSpeechText(chunk, lang);
      const exact = items[`${lang}|${clean}`];
      if (exact) return `./${exact.replace(/^\.?\//, '')}`;
      const norm = items[`${lang}|${normalizeKey(clean)}`];
      if (norm) return `./${norm.replace(/^\.?\//, '')}`;
      return null;
    }

    function emit(cb, status) {
      if (cb && typeof cb.onState === 'function') {
        cb.onState(status);
      }
    }

    function stop() {
      runSeq += 1;
      const mode = activeMode;
      activeMode = null;
      currentUtterance = null;
      if (audioEl) {
        try {
          audioEl.onended = null;
          audioEl.onerror = null;
          audioEl.pause();
          audioEl.removeAttribute('src');
          audioEl.load();
        } catch {}
      }
      if (mode === 'saigTTS' && global.saigTTS && typeof global.saigTTS.stop === 'function') {
        try { global.saigTTS.stop(); } catch {}
      }
      if (global.speechSynthesis) {
        try {
          global.speechSynthesis.cancel();
          if (paused && typeof global.speechSynthesis.resume === 'function') {
            global.speechSynthesis.resume();
          }
        } catch {}
      }
      speaking = false;
      paused = false;
      emit(currentCallbacks, { speaking: false, paused: false, provider: null });
      currentCallbacks = null;
    }

    function togglePause() {
      if (!speaking) return false;
      if (activeMode === 'bundle' && audioEl) {
        if (paused) {
          audioEl.play().catch(() => {});
          paused = false;
        } else {
          audioEl.pause();
          paused = true;
        }
        emit(currentCallbacks, { speaking: true, paused, provider: 'bundle-mp3' });
        return true;
      }
      if (activeMode === 'saigTTS' && global.saigTTS) {
        if (paused && typeof global.saigTTS.resume === 'function') {
          global.saigTTS.resume();
          paused = false;
        } else if (!paused && typeof global.saigTTS.pause === 'function') {
          global.saigTTS.pause();
          paused = true;
        }
        emit(currentCallbacks, { speaking: true, paused, provider: 'ai-tts' });
        return true;
      }
      if (global.speechSynthesis) {
        if (paused) {
          global.speechSynthesis.resume();
          paused = false;
        } else {
          global.speechSynthesis.pause();
          paused = true;
        }
        emit(currentCallbacks, { speaking: true, paused, provider: 'web-speech' });
        return true;
      }
      return false;
    }

    function playSpeechFallback(cleaned, lang, rate, seq, cb) {
      if (typeof global.speechSynthesis === 'undefined' || typeof global.SpeechSynthesisUtterance === 'undefined') {
        speaking = false;
        paused = false;
        emit(cb, { speaking: false, paused: false, unavailable: true, provider: null });
        return;
      }
      activeMode = global.saigTTS ? 'saigTTS' : 'speech';
      const utter = new global.SpeechSynthesisUtterance(cleaned);
      currentUtterance = utter;
      const targetLang = lang === 'en' ? 'en-US' : 'zh-CN';
      utter.lang = targetLang;
      utter.rate = rate;
      const voices = (global.speechSynthesis.getVoices && global.speechSynthesis.getVoices()) || [];
      const match = voices
        .filter((v) => v.lang && v.lang.toLowerCase().startsWith(lang))
        .sort(
          (a, b) =>
            Number(b.localService) - Number(a.localService) ||
            Number(b.lang === targetLang) - Number(a.lang === targetLang)
        )[0];
      if (match) utter.voice = match;

      speaking = true;
      paused = false;
      emit(cb, { speaking: true, paused: false, provider: global.saigTTS ? 'ai-tts' : 'web-speech' });

      utter.onend = utter.onerror = (event) => {
        if (seq !== runSeq || currentUtterance !== utter) return;
        currentUtterance = null;
        activeMode = null;
        speaking = false;
        paused = false;
        emit(cb, { speaking: false, paused: false, error: Boolean(event && event.error), provider: null });
      };
      global.speechSynthesis.speak(utter);
    }

    function playBundleUrls(urls, rate, seq, cb, onFallback) {
      if (typeof Audio === 'undefined') {
        onFallback();
        return;
      }
      if (!audioEl) audioEl = new Audio();
      activeMode = 'bundle';
      speaking = true;
      paused = false;
      emit(cb, { speaking: true, paused: false, provider: 'bundle-mp3' });

      let idx = 0;
      const next = () => {
        if (seq !== runSeq) return;
        if (idx >= urls.length) {
          activeMode = null;
          speaking = false;
          paused = false;
          emit(cb, { speaking: false, paused: false, provider: null });
          return;
        }
        audioEl.src = urls[idx++];
        audioEl.playbackRate = rate;
        audioEl.onended = next;
        audioEl.onerror = () => {
          if (seq !== runSeq) return;
          if (idx === 1) {
            onFallback();
          } else {
            next();
          }
        };
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (seq !== runSeq) return;
            onFallback();
          });
        }
      };
      next();
    }

    async function speak(text, opts) {
      const lang = (opts && opts.lang) === 'en' ? 'en' : 'zh';
      const rate = Number(opts && opts.rate) || 1;
      const cb = { onState: opts && opts.onState };
      stop();
      const seq = runSeq;
      currentCallbacks = cb;
      const cleaned = cleanSpeechText(text, lang);
      if (!cleaned) {
        emit(cb, { speaking: false, paused: false, provider: null });
        return;
      }

      // 第一优先：线上网关注入的 window.saigTTS（0bac0295 豆包/MiniMax 实时 AI TTS）
      // ai-tts.js 同时劫持 speechSynthesis.speak 并支持实时分句流式合成
      if (global.saigTTS && typeof global.speechSynthesis !== 'undefined') {
        playSpeechFallback(cleaned, lang, rate, seq, cb);
        return;
      }

      // 第二优先（离线/本地演示）：优先匹配预生成 69 段真人 MP3 语音包
      const items = await loadManifest();
      if (seq !== runSeq) return;
      const chunks = splitChunks(text, lang);
      const matchedUrls = [];
      let allMatched = chunks.length > 0;
      for (const ch of chunks) {
        const u = lookupChunkUrl(items, lang, ch);
        if (u) matchedUrls.push(u);
        else allMatched = false;
      }
      if (allMatched && matchedUrls.length > 0) {
        playBundleUrls(matchedUrls, rate, seq, cb, () => {
          if (seq === runSeq) playSpeechFallback(cleaned, lang, rate, seq, cb);
        });
        return;
      }

      // 第三兜底：浏览器原生 Web Speech API
      playSpeechFallback(cleaned, lang, rate, seq, cb);
    }

    // 预加载离线音频清单
    loadManifest();

    return {
      speak,
      stop,
      togglePause,
      cleanSpeechText,
      isSpeaking: () => speaking,
      isPaused: () => paused
    };
  }

  global.T04VoicePlayer = createVoicePlayer();
})(typeof window !== 'undefined' ? window : globalThis);
