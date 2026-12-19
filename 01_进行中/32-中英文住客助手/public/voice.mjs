// 巴公房子 · 双语礼宾官 —— AI 双语语音播报
// 优先级：window.saigTTS（网关注入，豆包 / MiniMax 真人音色）→ ./api/tts 同源合成
// → 浏览器 speechSynthesis 离线回退。同源音频用 Web Audio 解码播放，
// 不依赖 blob: 媒体地址，兼容 CSP default-src 'self'。

export function providerLabel(provider,en=false) {
  return en ? 'Stop reading' : '停止播报';
}

export function plainForSpeech(text) {
  return String(text ?? '')
    .replace(/\*\*/g, '')
    .replace(/[`#•>|_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createVoice({ onState = () => {} } = {}) {
  let run = 0;
  let ctx = null;
  let source = null;
  let fallbackAudio = null;
  let current = { state: 'idle', provider: '', owner: '' };
  let readiness = { available: false, provider: 'browser' };

  const emit = (state, provider = current.provider, owner = current.owner) => {
    current = { state, provider, owner };
    onState({ ...current, readiness });
  };

  function audioContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch { ctx = null; }
    }
    return ctx;
  }

  // 必须在用户手势内调用一次，解锁移动端自动播放。
  function unlock() {
    const c = audioContext();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function halt() {
    run += 1;
    if (window.saigTTS?.available) {
      try { window.saigTTS.stop(); } catch {}
    }
    if (source) {
      try { source.onended = null; source.stop(); } catch {}
      source = null;
    }
    if (fallbackAudio) {
      try { fallbackAudio.pause(); fallbackAudio.removeAttribute('src'); fallbackAudio.load(); } catch {}
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  function stop() {
    halt();
    emit('idle', current.provider, '');
  }

  function speakBrowser(plain, lang, id, owner) {
    if (!('speechSynthesis' in window)) {
      emit('unavailable', 'browser', owner);
      return;
    }
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = lang === 'en' ? 'en-US' : 'zh-CN';
    utter.rate = 1.02;
    utter._saigBypassAi = true;
    utter.onstart = () => { if (id === run) emit('speaking', 'browser', owner); };
    utter.onend = () => { if (id === run) emit('idle', 'browser', ''); };
    utter.onerror = () => { if (id === run) emit('idle', 'browser', ''); };
    try { window.speechSynthesis.cancel(); } catch {}
    emit('speaking', 'browser', owner);
    try { window.speechSynthesis.speak(utter); } catch { emit('unavailable','browser',''); }
  }

  async function playBuffer(buf, id, provider, owner) {
    const c = audioContext();
    if (c) {
      if (c.state === 'suspended') await c.resume().catch(() => {});
      const decoded = await c.decodeAudioData(buf.slice(0));
      if (id !== run) return;
      source = c.createBufferSource();
      source.buffer = decoded;
      source.connect(c.destination);
      source.onended = () => { if (id === run) emit('idle', provider, ''); };
      source.start();
      emit('speaking', provider, owner);
      return;
    }
    // 极旧浏览器：退回 <audio>（若页面 CSP 禁 blob: 会抛错并走浏览器语音）
    fallbackAudio ||= new Audio();
    const url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    fallbackAudio.src = url;
    fallbackAudio.onended = () => { URL.revokeObjectURL(url); if (id === run) emit('idle', provider, ''); };
    await fallbackAudio.play();
    emit('speaking', provider, owner);
  }

  function speak(text, lang = 'zh', owner = '') {
    const plain = plainForSpeech(window.SaigDialog.plain(text,lang==='en'));
    if (!plain) return;
    const targetLang = lang === 'en' ? 'en' : 'zh';
    halt();
    const id = run;
    emit('loading', readiness.provider, owner);

    if (window.saigTTS?.available) {
      let started = false;
      Promise.resolve(window.saigTTS.speak(plain, {
        lang: targetLang, role: 'warm', rate: 0, playbackRate: 1.0, endpoint: './api/tts',
        onStart: (p) => { started = true; if (id === run) emit('speaking', p || 'ai', owner); },
        onProvider: (p) => { if (id === run && started) emit('speaking', p || 'ai', owner); },
        onEnd: (p) => { if (id === run) emit('idle', p || current.provider, ''); },
        onError: () => { if (id === run) speakBrowser(plain, targetLang, id, owner); },
      })).then(() => { if (id === run && current.state !== 'idle') emit('idle', current.provider, ''); })
        .catch(() => { if (id === run) speakBrowser(plain, targetLang, id, owner); });
      return;
    }

    if (!readiness.available) { speakBrowser(plain,targetLang,id,owner);return; }
    fetch('./api/tts', {
      signal:AbortSignal.timeout(1250),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: plain.slice(0, 560), lang: targetLang, role: 'warm', rate: 0 }),
    })
      .then(async (res) => {
        if (id !== run) return;
        if (!res.ok || !String(res.headers.get('content-type') || '').includes('audio')) throw new Error('fallback');
        const provider = res.headers.get('x-tts-provider') || 'ai';
        const buf = await res.arrayBuffer();
        if (id !== run) return;
        if (!buf || buf.byteLength < 128) throw new Error('fallback');
        await playBuffer(buf, id, provider, owner);
      })
      .catch(() => { if (id === run) speakBrowser(plain, targetLang, id, owner); });
  }

  async function probe() {
    if (window.saigTTS?.available) {
      readiness = { available: true, provider: window.saigTTS.getLastProvider?.() || 'doubao' };
    } else {
      try {
        const st = await (await fetch('./api/tts/status')).json();
        const provider = st.available ? (st.providers?.[0] || st.mode || 'ai') : 'browser';
        readiness = { available: Boolean(st.available), provider };
      } catch {
        readiness = { available: false, provider: 'browser' };
      }
    }
    emit(current.state, current.provider || readiness.provider, current.owner);
    return readiness;
  }

  return { speak, stop, unlock, probe, get state() { return current; }, get readiness() { return readiness; } };
}
