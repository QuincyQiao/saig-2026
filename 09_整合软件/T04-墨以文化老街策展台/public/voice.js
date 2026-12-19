/* 墨以文化 · 双语导览语音引擎
 * 播放优先级：
 *   1. 线上网关注入的 window.saigTTS（实时 AI 语音，经 speechSynthesis 通道接管）
 *   2. 后端给出的预录真人 MP3 片段（Building.audio / Answer.audio，按接口给定顺序，不按文件顺序）
 *   3. 预录清单 audio/manifest.json 能完整覆盖的分句
 *   4. 浏览器 speechSynthesis 兜底
 * 只朗读已核验正文，出处编号 [SRC-01]/[G-01] 在朗读前剔除。
 */
(function (global) {
  'use strict';

  const HARD = /[。！？!?；;\n]/;

  function clean(raw, lang) {
    return String(raw == null ? '' : raw)
      .replace(/\[(?:SRC|G)-[^\]]+\]/g, '')
      .replace(/ · /g, lang === 'en' ? '. ' : '，')
      .replace(/[\p{Extended_Pictographic}️]/gu, '')
      .replace(/\s*(?:→|->|=>)\s*/g, lang === 'en' ? ', ' : '，')
      .replace(/[*#>`_~|]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function normKey(text) {
    return String(text).replace(/[\s，。！？、,.!?;；:"'“”‘’（）()]/g, '').toLowerCase();
  }

  function splitSentences(text) {
    const out = [];
    let cur = '';
    for (const ch of text) {
      cur += ch;
      if (HARD.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function resolve(src) {
    return new URL('./' + String(src).replace(/^\.?\//, ''), global.location.href).href;
  }

  let manifest = null;
  let manifestPromise = null;
  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (!manifestPromise) {
      manifestPromise = fetch(new URL('./audio/manifest.json', global.location.href))
        .then(r => (r.ok ? r.json() : null))
        .then(d => { manifest = (d && d.items) || {}; return manifest; })
        .catch(() => { manifest = {}; return manifest; });
    }
    return manifestPromise;
  }

  function manifestClips(text, lang) {
    if (!manifest) return null;
    const parts = splitSentences(text);
    if (!parts.length) return null;
    const clips = [];
    for (const p of parts) {
      const hit = manifest[lang + '|' + p] || manifest[lang + '|' + normKey(p)] ||
        manifest[lang + '|' + p.replace(/[。！？!?；;.]$/, '')];
      if (!hit) return null;
      clips.push({ src: hit, text: p });
    }
    return clips;
  }

  const listeners = new Set();
  let seq = 0;
  let audio = null;
  let mode = null; // 'ai' | 'clip' | 'speech'
  let speaking = false;
  let paused = false;
  let rate = 1;
  let caption = '';
  let owner = null;
  let clipEnded = null;
  let clipFailed = null;

  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('ended', () => { if (clipEnded) clipEnded(); });
    audio.addEventListener('error', () => { if (clipFailed) clipFailed(); });
    return audio;
  }

  function state() {
    return { speaking, paused, rate, provider: mode, caption, owner };
  }
  function emit() {
    const s = state();
    listeners.forEach(fn => { try { fn(s); } catch (e) { /* 监听方出错不影响播放 */ } });
  }

  function hasSpeech() {
    return typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance !== 'undefined';
  }

  function stop() {
    seq += 1;
    clipEnded = null;
    clipFailed = null;
    if (audio) {
      try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) { /* 忽略 */ }
    }
    if (mode === 'ai' && global.saigTTS && typeof global.saigTTS.stop === 'function') {
      try { global.saigTTS.stop(); } catch (e) { /* 忽略 */ }
    }
    if (hasSpeech()) {
      try { global.speechSynthesis.cancel(); } catch (e) { /* 忽略 */ }
    }
    mode = null; speaking = false; paused = false; caption = ''; owner = null;
    emit();
  }

  function finish(my) {
    if (my !== seq) return;
    mode = null; speaking = false; paused = false; caption = ''; owner = null;
    emit();
  }

  function playSpeech(text, lang, my) {
    if (!hasSpeech()) { finish(my); return false; }
    const u = new global.SpeechSynthesisUtterance(text);
    const target = lang === 'en' ? 'en-US' : 'zh-CN';
    u.lang = target;
    u.rate = rate;
    try {
      const voices = global.speechSynthesis.getVoices() || [];
      const pick = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith(lang))
        .sort((a, b) => Number(b.lang === target) - Number(a.lang === target) || Number(b.localService) - Number(a.localService))[0];
      if (pick) u.voice = pick;
    } catch (e) { /* 忽略 */ }
    mode = global.saigTTS ? 'ai' : 'speech';
    speaking = true; paused = false; caption = text;
    emit();
    u.addEventListener('end', () => finish(my));
    u.addEventListener('error', () => finish(my));
    global.speechSynthesis.speak(u);
    return true;
  }

  function playClips(clips, lang, fallbackText, my) {
    ensureAudio();
    mode = 'clip'; speaking = true; paused = false;
    let i = 0;
    const next = () => {
      if (my !== seq) return;
      if (i >= clips.length) { finish(my); return; }
      const clip = clips[i++];
      caption = clip.text || '';
      emit();
      audio.src = resolve(clip.src);
      audio.playbackRate = rate;
      clipEnded = next;
      clipFailed = () => {
        if (my !== seq) return;
        if (i === 1 && fallbackText) playSpeech(fallbackText, lang, my); else next();
      };
      const p = audio.play();
      if (p && p.catch) p.catch(() => {
        if (my !== seq) return;
        if (fallbackText) playSpeech(fallbackText, lang, my); else finish(my);
      });
    };
    next();
  }

  /**
   * speak({ text, lang, clips, owner })
   * text  已核验正文（用于实时语音与兜底朗读）
   * clips 后端给出的预录片段 [{src,text}]
   */
  async function speak(opts) {
    const lang = opts && opts.lang === 'en' ? 'en' : 'zh';
    const text = clean(opts && opts.text, lang);
    const available = Array.isArray(opts && opts.clips) ? opts.clips.filter(c => c && c.src) : [];
    // Never substitute a partial or superseded recording for the displayed story.
    const clips = normKey(available.map(c=>c.text).join(' '))===normKey(text) ? available : [];
    stop();
    const my = seq;
    owner = (opts && opts.owner) || null;
    if (!text && !clips.length) { finish(my); return 'none'; }

    if (global.saigTTS && hasSpeech() && text) { playSpeech(text, lang, my); return 'ai'; }
    if (clips.length) { playClips(clips, lang, text, my); return 'clip'; }

    await loadManifest();
    if (my !== seq) return 'cancelled';
    const covered = manifestClips(text, lang);
    if (covered) { playClips(covered, lang, text, my); return 'clip'; }

    if (playSpeech(text, lang, my)) return 'speech';
    return 'unavailable';
  }

  function togglePause() {
    if (!speaking) return;
    if (mode === 'clip' && audio) {
      if (paused) { audio.play().catch(() => {}); paused = false; } else { audio.pause(); paused = true; }
    } else if (mode === 'ai' && global.saigTTS && typeof global.saigTTS.pause === 'function') {
      if (paused) { global.saigTTS.resume && global.saigTTS.resume(); paused = false; }
      else { global.saigTTS.pause(); paused = true; }
    } else if (hasSpeech()) {
      if (paused) { global.speechSynthesis.resume(); paused = false; } else { global.speechSynthesis.pause(); paused = true; }
    }
    emit();
  }

  function setRate(value) {
    const n = Number(value);
    rate = n >= 0.5 && n <= 2 ? n : 1;
    if (audio && mode === 'clip') audio.playbackRate = rate;
    emit();
  }

  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  loadManifest();

  global.T04Voice = {
    speak, stop, togglePause, setRate, onChange, state, clean,
    providerLabel(p, lang) {
      const en = lang === 'en';
      if (p === 'ai') return en ? 'Reading' : '正在讲解';
      if (p === 'clip') return en ? 'Recorded narration' : '预录真人语音';
      if (p === 'speech') return en ? 'Reading' : '正在讲解';
      return '';
    }
  };
})(window);
