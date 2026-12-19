(() => {
  'use strict';

  /**
   * SAIG 2026 Real-Time Voice Input & Voice Call Engine (window.SaigVoiceCall)
   * - Zero inline style, zero innerHTML, zero <form>, zero external links, zero data: media URLs.
   * - Strict CSP: default-src 'none'; script-src 'self'; style-src 'self'; media-src 'self' blob:; connect-src 'self'; form-action 'none'
   */

  const DEFAULT_ASR_URL = '/saig26/asr';
  const DEFAULT_TTS_URL = '/saig26/tts/stream';

  const CALL_STATES = Object.freeze([
    'manual-idle',
    'idle',
    'listening',
    'recognizing',
    'thinking',
    'speaking',
    'muted',
    'error'
  ]);

  const MIME_CANDIDATES = Object.freeze([
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg'
  ]);

  const ORB_PALETTES = Object.freeze({
    listening: {
      core: [94, 234, 212],
      mid: [20, 184, 166],
      deep: [15, 118, 110],
      glow: [20, 184, 166]
    },
    recognizing: {
      core: [153, 246, 228],
      mid: [20, 184, 166],
      deep: [13, 148, 136],
      glow: [45, 212, 191]
    },
    thinking: {
      core: [165, 180, 252],
      mid: [99, 102, 241],
      deep: [67, 56, 202],
      glow: [99, 102, 241]
    },
    speaking: {
      core: [253, 230, 138],
      mid: [245, 158, 11],
      deep: [217, 119, 6],
      glow: [245, 158, 11]
    },
    muted: {
      core: [148, 163, 184],
      mid: [100, 116, 139],
      deep: [71, 85, 105],
      glow: [100, 116, 139]
    },
    idle: {
      core: [148, 163, 184],
      mid: [100, 116, 139],
      deep: [71, 85, 105],
      glow: [100, 116, 139]
    },
    error: {
      core: [148, 163, 184],
      mid: [100, 116, 139],
      deep: [71, 85, 105],
      glow: [100, 116, 139]
    }
  });

  // Singleton audio resources for iOS Safari / WeChat synchronous gesture unlock
  let sharedAudioCtx = null;
  let sharedAudioEl = null;
  let silentWavUrl = null;
  let audioElBusy = false;
  let activeDictationController = null;
  let singleSpeakState = null;
  const activeStreamSpeakers = new Set();

  const activeCallSessions = new Set();
  const activeOrbControllers = new Set();
  let lifecycleBound = false;

  // ---------- Environment & Capability Probing ----------

  function getSpeechRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function detectRecorderMime() {
    if (typeof window.MediaRecorder !== 'function') return '';
    if (typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
    for (let i = 0; i < MIME_CANDIDATES.length; i += 1) {
      const mime = MIME_CANDIDATES[i];
      try {
        if (window.MediaRecorder.isTypeSupported(mime)) return mime;
      } catch {
        // Ignore browser probe errors
      }
    }
    return '';
  }

  function getCapabilities() {
    const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    const platform = typeof navigator !== 'undefined' ? (navigator.platform || '') : '';
    const maxTouch = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints || 0) : 0;
    const isIOS = /iP(hone|ad|od)/i.test(ua) || (platform === 'MacIntel' && maxTouch > 1);
    const isWeChat = /MicroMessenger/i.test(ua);
    const SpeechCtor = getSpeechRecognitionCtor();
    const hasMediaDevices = Boolean(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
    const hasMediaRecorder = typeof window.MediaRecorder === 'function';
    const recorderMime = detectRecorderMime();
    const hasAudioContext = Boolean(window.AudioContext || window.webkitAudioContext);

    return {
      speechRecognition: Boolean(SpeechCtor),
      mediaDevices: hasMediaDevices,
      mediaRecorder: hasMediaRecorder,
      recorderMime,
      audioContext: hasAudioContext,
      isIOS,
      isWeChat
    };
  }

  // ---------- Synchronous Audio Unlock (iOS Safari / WeChat) ----------

  function buildSilentWavBlobUrl() {
    if (silentWavUrl) return silentWavUrl;
    const numSamples = 200; // 25ms @ 8kHz mono 16-bit PCM (all zeros)
    const dataBytes = numSamples * 2;
    const buffer = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buffer);

    const writeAscii = (offset, str) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeAscii(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeAscii(8, 'WAVE');
    writeAscii(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true);  // PCM format
    view.setUint16(22, 1, true);  // Mono
    view.setUint32(24, 8000, true);
    view.setUint32(28, 16000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(36, 'data');
    view.setUint32(40, dataBytes, true);

    const blob = new Blob([buffer], { type: 'audio/wav' });
    silentWavUrl = URL.createObjectURL(blob);
    return silentWavUrl;
  }

  function ensureAudioContext() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    return sharedAudioCtx;
  }

  function ensureAudioElement() {
    if (sharedAudioEl && sharedAudioEl.isConnected) return sharedAudioEl;
    if (!sharedAudioEl) {
      const audio = document.createElement('audio');
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      audio.setAttribute('x5-playsinline', '');
      audio.preload = 'auto';
      audio.hidden = true;
      sharedAudioEl = audio;
    }
    const host = document.body || document.documentElement;
    if (host && !sharedAudioEl.isConnected) {
      host.appendChild(sharedAudioEl);
    }
    return sharedAudioEl;
  }

  function unlockAudioSync() {
    let ctx = null;
    let audioEl = null;
    try {
      ctx = ensureAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          const resumePromise = ctx.resume();
          if (resumePromise && typeof resumePromise.catch === 'function') {
            resumePromise.catch(() => {});
          }
        }
        try {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
          src.stop(0);
        } catch {
          // Ignore if AudioContext refuses pre-resume start
        }
      }
    } catch {
      ctx = null;
    }

    try {
      audioEl = ensureAudioElement();
      if (audioEl && !audioElBusy) {
        const url = buildSilentWavBlobUrl();
        audioEl.muted = false;
        audioEl.volume = 1;
        audioEl.src = url;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    } catch {
      // Ignore playback block if outside user gesture
    }

    return {
      ok: Boolean(ctx || audioEl),
      audioContext: ctx,
      audioElement: audioEl
    };
  }

  // ---------- Helpers ----------

  function normalizeLangShort(lang) {
    if (typeof lang === 'string' && lang.toLowerCase().startsWith('en')) return 'en';
    return 'zh';
  }

  function normalizeSpeechLang(lang) {
    if (typeof lang === 'string') {
      const low = lang.toLowerCase();
      if (low.startsWith('en')) return low === 'en-gb' ? 'en-GB' : 'en-US';
      if (low === 'zh-tw' || low === 'zh-hk') return lang;
    }
    return 'zh-CN';
  }

  function inferAudioFormat(mime) {
    const low = String(mime || '').toLowerCase();
    if (low.includes('mp4') || low.includes('m4a') || low.includes('aac')) return 'mp4';
    if (low.includes('ogg')) return 'ogg';
    if (low.includes('wav')) return 'wav';
    if (low.includes('mpeg') || low.includes('mp3')) return 'mp3';
    return 'webm';
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
  }

  function extractAsrText(payload) {
    if (!payload) return '';
    if (typeof payload === 'string') return payload.trim();
    const candidates = [
      payload.text,
      payload.transcript,
      payload.result,
      payload.data && payload.data.text,
      payload.data && payload.data.transcript
    ];
    for (let i = 0; i < candidates.length; i += 1) {
      if (typeof candidates[i] === 'string' && candidates[i].trim()) {
        return candidates[i].trim();
      }
    }
    return '';
  }

  function cleanSpeechText(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw;
    // Remove code fences while keeping brief readability if inline
    s = s.replace(/```[\s\S]*?```/g, ' ');
    // Images: remove completely
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
    // Links: keep label
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    // Inline code backticks
    s = s.replace(/`([^`]*)`/g, '$1');
    // Headings & blockquotes
    s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '');
    s = s.replace(/^\s{0,3}>\s?/gm, '');
    // Horizontal rules
    s = s.replace(/^\s*([-*_])\1{2,}\s*$/gm, ' ');
    // List bullets / numbered prefixes at line start
    s = s.replace(/^\s*[-*+•]\s+/gm, '');
    s = s.replace(/^\s*\d+\.\s+/gm, '');
    // Emphasis / strikethrough markers
    s = s.replace(/(\*\*|__|~~|\*|_)/g, '');
    // Simple HTML tags if any leaked into text
    s = s.replace(/<\/?[a-zA-Z][^>]*>/g, '');
    // Collapse newlines & excessive spaces
    s = s.replace(/\r?\n+/g, ' ');
    s = s.replace(/\s{2,}/g, ' ').trim();
    // Skip strings that contain only punctuation/symbols
    if (!/[0-9a-zA-Z\u4e00-\u9fff\u3400-\u4dbf]/.test(s)) return '';
    return s;
  }

  function stopStreamTracks(stream) {
    if (!stream) return;
    try {
      const tracks = stream.getTracks();
      for (let i = 0; i < tracks.length; i += 1) {
        try {
          tracks[i].stop();
        } catch {
          // Ignore track stop errors
        }
      }
    } catch {
      // Ignore
    }
  }

  async function requestMicStream() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      const err = new Error('当前浏览器不支持麦克风采集');
      err.code = 'not-supported';
      throw err;
    }
    return navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      }
    });
  }

  async function postAsrAudio(blob, opts) {
    const asrUrl = (opts && opts.asrUrl) || DEFAULT_ASR_URL;
    const base64 = await blobToBase64(blob);
    const mime = blob.type || (opts && opts.mime) || 'audio/webm';
    const appId = (opts && opts.appId) || 'portal';
    const bodyObj = {
      audio_b64: base64,
      mime,
      format: inferAudioFormat(mime),
      lang: normalizeLangShort(opts && opts.lang),
      appId
    };
    if (Array.isArray(opts && opts.hotwords) && opts.hotwords.length > 0) {
      bodyObj.hotwords = opts.hotwords;
    }

    const res = await fetch(asrUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SAIG-App': String(appId)
      },
      body: JSON.stringify(bodyObj),
      signal: opts && opts.signal
    });

    if (!res.ok) {
      let msg = '语音识别服务暂不可用';
      try {
        const errJson = await res.json();
        if (errJson && typeof errJson.error === 'string' && errJson.error) {
          msg = errJson.error;
        }
      } catch {
        // Ignore parse error
      }
      const err = new Error(msg);
      err.code = 'asr-http-' + res.status;
      throw err;
    }

    const data = await res.json();
    return extractAsrText(data);
  }

  function computeAnalyserRms(analyser, floatBuf, byteBuf) {
    if (!analyser) return 0;
    if (typeof analyser.getFloatTimeDomainData === 'function' && floatBuf) {
      analyser.getFloatTimeDomainData(floatBuf);
      let sum = 0;
      for (let i = 0; i < floatBuf.length; i += 1) {
        const v = floatBuf[i];
        sum += v * v;
      }
      return Math.sqrt(sum / floatBuf.length);
    }
    if (byteBuf) {
      analyser.getByteTimeDomainData(byteBuf);
      let sum = 0;
      for (let i = 0; i < byteBuf.length; i += 1) {
        const v = (byteBuf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / byteBuf.length);
    }
    return 0;
  }

  function normalizeLevel(rms, noiseFloor) {
    const floor = typeof noiseFloor === 'number' ? noiseFloor : 0.012;
    const adjusted = Math.max(0, rms - floor * 0.85);
    return Math.max(0, Math.min(1, adjusted * 6.5));
  }

  // ---------- Cloud VAD + MediaRecorder Capture Engine ----------

  function createCloudSegmentCapture(options) {
    const opts = options || {};
    const silenceMs = Number.isFinite(opts.silenceMs) ? opts.silenceMs : 700;
    const minSpeechMs = Number.isFinite(opts.minSpeechMs) ? opts.minSpeechMs : 350;
    const maxDurationMs = Number.isFinite(opts.maxDurationMs) ? opts.maxDurationMs : 24000;
    const recycleSilenceMs = Number.isFinite(opts.recycleSilenceMs) ? opts.recycleSilenceMs : 9000;
    const autoStopOnSilence = opts.autoStopOnSilence !== false;
    const preferredMime = detectRecorderMime();

    let stream = opts.sharedStream || null;
    const ownsStream = !opts.sharedStream;
    let sourceNode = null;
    let analyser = null;
    let floatBuf = null;
    let byteBuf = null;

    let recorder = null;
    let chunks = [];
    let activeMime = preferredMime;
    let stopped = false;
    let cancelled = false;
    let discardOnStop = false;
    let forceSubmitOnStop = false;
    let isStoppingToRecycle = false;
    let rafId = 0;
    let fetchAbort = null;

    // Adaptive VAD state
    let noiseFloor = 0.015;
    let calibrationSamples = 0;
    let calibrationSum = 0;
    let segmentStartedAt = 0;
    let speechStarted = false;
    let aboveThresholdSince = 0;
    let activeSpeechMs = 0;
    let lastTickAt = 0;
    let silenceSince = 0;

    function resetSegmentMetrics(now) {
      segmentStartedAt = now;
      speechStarted = false;
      aboveThresholdSince = 0;
      activeSpeechMs = 0;
      silenceSince = 0;
    }

    function teardownAudioNodes() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (sourceNode) {
        try {
          sourceNode.disconnect();
        } catch {
          // Ignore
        }
        sourceNode = null;
      }
      analyser = null;
      if (ownsStream && stream) {
        stopStreamTracks(stream);
        stream = null;
      }
    }

    function startRecorderInstance() {
      if (stopped || cancelled || !stream) return;
      if (typeof window.MediaRecorder !== 'function') {
        const err = new Error('当前浏览器不支持录音');
        err.code = 'recorder-unsupported';
        if (typeof opts.onError === 'function') opts.onError(err);
        return;
      }

      chunks = [];
      discardOnStop = false;
      forceSubmitOnStop = false;
      isStoppingToRecycle = false;
      resetSegmentMetrics(performance.now());

      const recOptions = preferredMime ? { mimeType: preferredMime } : undefined;
      try {
        recorder = recOptions ? new MediaRecorder(stream, recOptions) : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      activeMime = recorder.mimeType || preferredMime || 'audio/webm';

      recorder.ondataavailable = (ev) => {
        if (ev && ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        if (cancelled) return;
        const err = new Error('麦克风录音异常');
        err.code = 'recorder-error';
        if (typeof opts.onError === 'function') opts.onError(err);
      };

      recorder.onstop = () => {
        const capturedChunks = chunks.slice();
        const mime = activeMime;
        const shouldDiscard = discardOnStop || cancelled;
        const hadSpeech = forceSubmitOnStop || (speechStarted && activeSpeechMs >= minSpeechMs);
        recorder = null;
        isStoppingToRecycle = false;

        if (shouldDiscard) {
          if (!stopped && !cancelled && opts.continuousRecycle) {
            startRecorderInstance();
          } else {
            teardownAudioNodes();
          }
          return;
        }

        teardownAudioNodes();
        const blob = new Blob(capturedChunks, { type: mime });
        if (!hadSpeech || blob.size < 256) {
          if (!stopped && !cancelled && opts.continuousRecycle) {
            startRecorderInstance();
            return;
          }
          if (typeof opts.onEmpty === 'function') opts.onEmpty();
          return;
        }

        if (typeof opts.onCaptured === 'function') {
          opts.onCaptured(blob, mime);
        }
      };

      recorder.start();
    }

    function monitorLoop(now) {
      if (stopped || cancelled) return;
      if (!lastTickAt) lastTickAt = now;
      const dt = Math.min(100, Math.max(0, now - lastTickAt));
      lastTickAt = now;

      const rms = computeAnalyserRms(analyser, floatBuf, byteBuf);

      // Initial ambient noise calibration (~300ms)
      if (calibrationSamples < 18) {
        calibrationSamples += 1;
        calibrationSum += rms;
        noiseFloor = Math.max(0.008, Math.min(0.08, calibrationSum / calibrationSamples));
      } else if (!speechStarted) {
        // Adapt noise floor smoothly during silence
        noiseFloor = Math.max(0.008, Math.min(0.08, noiseFloor * 0.97 + rms * 0.03));
      }

      const level = normalizeLevel(rms, noiseFloor);
      if (typeof opts.onLevel === 'function') {
        opts.onLevel(level);
      }

      const speechThreshold = Math.max(noiseFloor * 2.25, noiseFloor + 0.018, 0.022);
      const isSpeakingFrame = rms >= speechThreshold;

      if (isSpeakingFrame) {
        silenceSince = 0;
        if (!aboveThresholdSince) aboveThresholdSince = now;
        if (!speechStarted && (now - aboveThresholdSince >= 75)) {
          speechStarted = true;
          if (typeof opts.onSpeechStart === 'function') opts.onSpeechStart();
        }
        if (speechStarted) {
          activeSpeechMs += dt;
        }
      } else {
        aboveThresholdSince = 0;
        if (speechStarted) {
          if (!silenceSince) silenceSince = now;
          if (autoStopOnSilence && (now - silenceSince >= silenceMs)) {
            if (activeSpeechMs >= minSpeechMs) {
              stopAndSubmit(false);
              return;
            }
            // Short transient click/cough < 350ms: discard and restart fresh segment
            if (!isStoppingToRecycle && recorder && recorder.state === 'recording') {
              isStoppingToRecycle = true;
              discardOnStop = true;
              try {
                recorder.stop();
              } catch {
                isStoppingToRecycle = false;
              }
            }
            resetSegmentMetrics(now);
          }
        } else if (
          opts.continuousRecycle &&
          !isStoppingToRecycle &&
          recorder &&
          recorder.state === 'recording' &&
          (now - segmentStartedAt >= recycleSilenceMs)
        ) {
          // Keep container header fresh during long idle listening
          isStoppingToRecycle = true;
          discardOnStop = true;
          try {
            recorder.stop();
          } catch {
            isStoppingToRecycle = false;
          }
          resetSegmentMetrics(now);
        }
      }

      // Hard cap on single recording segment (24s)
      if (recorder && recorder.state === 'recording' && (now - segmentStartedAt >= maxDurationMs)) {
        if (speechStarted && activeSpeechMs >= minSpeechMs) {
          stopAndSubmit(false);
          return;
        }
        if (opts.continuousRecycle && !isStoppingToRecycle) {
          isStoppingToRecycle = true;
          discardOnStop = true;
          try {
            recorder.stop();
          } catch {
            isStoppingToRecycle = false;
          }
          resetSegmentMetrics(now);
        } else if (!opts.continuousRecycle) {
          stopAndSubmit(false);
          return;
        }
      }

      rafId = requestAnimationFrame(monitorLoop);
    }

    function stopAndSubmit(forceSubmit) {
      if (stopped) return;
      stopped = true;
      forceSubmitOnStop = Boolean(forceSubmit);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (typeof opts.onLevel === 'function') opts.onLevel(0);
      if (recorder && recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          teardownAudioNodes();
        }
      } else {
        teardownAudioNodes();
        if (typeof opts.onEmpty === 'function') opts.onEmpty();
      }
    }

    function cancel() {
      if (cancelled) return;
      cancelled = true;
      stopped = true;
      discardOnStop = true;
      if (fetchAbort) {
        try {
          fetchAbort.abort();
        } catch {
          // Ignore
        }
      }
      if (recorder && recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      teardownAudioNodes();
      if (typeof opts.onLevel === 'function') opts.onLevel(0);
    }

    async function start() {
      try {
        if (!stream) {
          stream = await requestMicStream();
        }
        if (cancelled) {
          if (ownsStream) stopStreamTracks(stream);
          return;
        }
        const ctx = ensureAudioContext();
        if (ctx) {
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          sourceNode = ctx.createMediaStreamSource(stream);
          analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.25;
          sourceNode.connect(analyser);
          if (typeof analyser.getFloatTimeDomainData === 'function') {
            floatBuf = new Float32Array(analyser.fftSize);
          } else {
            byteBuf = new Uint8Array(analyser.fftSize);
          }
        }
        startRecorderInstance();
        lastTickAt = performance.now();
        rafId = requestAnimationFrame(monitorLoop);
      } catch (err) {
        teardownAudioNodes();
        if (!cancelled && typeof opts.onError === 'function') {
          opts.onError(err);
        }
      }
    }

    return {
      start,
      stop: (forceSubmit) => stopAndSubmit(forceSubmit),
      cancel,
      setFetchAbort: (ctrl) => {
        fetchAbort = ctrl;
      }
    };
  }

  // ---------- Dictation API (startDictation / stopDictation) ----------

  function stopDictation(options) {
    const ctrl = activeDictationController;
    if (!ctrl) return;
    if (options && options.cancel) {
      ctrl.cancel();
    } else {
      ctrl.stop();
    }
  }

  function startDictation(options) {
    const opts = options || {};
    if (activeDictationController) {
      activeDictationController.cancel();
      activeDictationController = null;
    }

    const caps = getCapabilities();
    const requestedMode = opts.mode === 'cloud' ? 'cloud' : 'auto';
    const useWebSpeechFirst =
      requestedMode === 'auto' &&
      caps.speechRecognition &&
      !opts.forceCloud;

    let state = 'listening';
    let finished = false;
    let recognition = null;
    let cloudCapture = null;
    let cloudAbort = null;
    let finalTranscript = '';
    let interimTranscript = '';
    let committedTranscript = '';
    let speechDetected = false;
    let fallbackTriggered = false;
    let stopRequested = false;

    const emitState = (next) => {
      state = next;
      if (typeof opts.onState === 'function') opts.onState(next);
    };

    const cleanupController = () => {
      if (activeDictationController === controller) {
        activeDictationController = null;
      }
    };

    const finishSuccess = (text, meta) => {
      if (finished) return;
      finished = true;
      cleanupController();
      emitState('idle');
      if (typeof opts.onFinal === 'function') {
        opts.onFinal(text, meta);
      }
    };

    const finishError = (err) => {
      if (finished) return;
      finished = true;
      cleanupController();
      emitState('error');
      if (typeof opts.onError === 'function') {
        opts.onError(err);
      }
    };

    function launchCloudDictation(fallbackReason) {
      if (finished) return;
      emitState('listening');
      cloudCapture = createCloudSegmentCapture({
        silenceMs: opts.silenceMs,
        minSpeechMs: opts.minSpeechMs,
        maxDurationMs: opts.maxDurationMs,
        autoStopOnSilence: opts.autoStopOnSilence !== false,
        continuousRecycle: false,
        onLevel: opts.onLevel,
        onCaptured: async (blob, mime) => {
          if (finished) return;
          emitState('recognizing');
          cloudAbort = new AbortController();
          if (cloudCapture) cloudCapture.setFetchAbort(cloudAbort);
          try {
            const text = await postAsrAudio(blob, {
              asrUrl: opts.asrUrl,
              lang: opts.lang,
              appId: opts.appId,
              hotwords: opts.hotwords,
              mime,
              signal: cloudAbort.signal
            });
            if (finished) return;
            finishSuccess(text, {
              engine: 'cloud',
              fallbackReason: fallbackReason || null
            });
          } catch (err) {
            if (finished || (err && err.name === 'AbortError')) return;
            finishError(err);
          }
        },
        onEmpty: () => {
          if (finished) return;
          finishSuccess('', {
            engine: 'cloud',
            fallbackReason: fallbackReason || null
          });
        },
        onError: (err) => {
          if (finished) return;
          finishError(err);
        }
      });
      cloudCapture.start();
    }

    function launchWebSpeech() {
      const SpeechCtor = getSpeechRecognitionCtor();
      if (!SpeechCtor) {
        launchCloudDictation('unsupported');
        return;
      }

      emitState('listening');
      recognition = new SpeechCtor();
      recognition.lang = normalizeSpeechLang(opts.lang);
      recognition.interimResults = true;
      recognition.continuous = Boolean(opts.continuous);
      recognition.maxAlternatives = 1;

      recognition.onspeechstart = () => {
        speechDetected = true;
      };

      recognition.onresult = (event) => {
        if (finished) return;
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const txt = res && res[0] ? String(res[0].transcript || '') : '';
          if (res.isFinal) {
            finalPart += txt;
          } else {
            interimPart += txt;
          }
        }
        finalTranscript = finalPart.trim();
        interimTranscript = [committedTranscript, finalPart, interimPart]
          .filter(Boolean)
          .join(' ')
          .replace(/\s{2,}/g, ' ')
          .trim();
        if (interimTranscript && typeof opts.onInterim === 'function') {
          opts.onInterim(interimTranscript);
        }
      };

      recognition.onerror = (event) => {
        if (finished) return;
        const code = (event && event.error) || 'speech-error';
        if (stopRequested) {
          const resolved = (interimTranscript || [committedTranscript, finalTranscript].filter(Boolean).join(' ')).trim();
          finishSuccess(resolved, { engine: 'webspeech' });
          return;
        }
        if (
          !fallbackTriggered &&
          (code === 'network' || code === 'service-not-allowed' || code === 'not-allowed')
        ) {
          fallbackTriggered = true;
          try {
            recognition.onresult = null;
            recognition.onend = null;
            recognition.onerror = null;
            recognition.abort();
          } catch {
            // Ignore
          }
          recognition = null;
          launchCloudDictation(code);
          return;
        }
        if (code === 'no-speech' && !fallbackTriggered && opts.autoStopOnSilence === false && !stopRequested) {
          // Hold-to-talk mode: keep listening until pointer release
          return;
        }
        if (code === 'no-speech' && !fallbackTriggered && caps.mediaDevices && caps.hasMediaRecorder !== false) {
          fallbackTriggered = true;
          try {
            recognition.abort();
          } catch {
            // Ignore
          }
          recognition = null;
          launchCloudDictation('no-speech');
          return;
        }
        const err = new Error('语音识别出错: ' + code);
        err.code = code;
        finishError(err);
      };

      recognition.onend = () => {
        if (finished || fallbackTriggered) return;
        const resolved = [committedTranscript, finalTranscript].filter(Boolean).join(' ').trim() || interimTranscript.trim();
        if (!stopRequested && opts.continuous && opts.autoStopOnSilence === false) {
          committedTranscript = resolved;
          finalTranscript = '';
          try {
            recognition.start();
            return;
          } catch {
            // Fall through to finish if restart fails
          }
        }
        if (!resolved && !stopRequested && !fallbackTriggered && (speechDetected || caps.mediaDevices)) {
          fallbackTriggered = true;
          recognition = null;
          launchCloudDictation('empty-result');
          return;
        }
        finishSuccess(resolved, { engine: 'webspeech' });
      };

      try {
        recognition.start();
      } catch (err) {
        if (!fallbackTriggered) {
          fallbackTriggered = true;
          recognition = null;
          launchCloudDictation('start-failed');
          return;
        }
        finishError(err);
      }
    }

    const controller = {
      getState: () => state,
      stop: () => {
        if (finished) return;
        stopRequested = true;
        if (recognition) {
          try {
            recognition.stop();
          } catch {
            // Ignore
          }
        }
        if (cloudCapture) {
          cloudCapture.stop(true);
        }
      },
      cancel: () => {
        if (finished) return;
        finished = true;
        cleanupController();
        if (recognition) {
          try {
            recognition.onresult = null;
            recognition.onend = null;
            recognition.onerror = null;
            recognition.abort();
          } catch {
            // Ignore
          }
          recognition = null;
        }
        if (cloudCapture) {
          cloudCapture.cancel();
          cloudCapture = null;
        }
        if (cloudAbort) {
          try {
            cloudAbort.abort();
          } catch {
            // Ignore
          }
          cloudAbort = null;
        }
        if (typeof opts.onLevel === 'function') opts.onLevel(0);
        emitState('idle');
      }
    };

    activeDictationController = controller;
    if (useWebSpeechFirst) {
      launchWebSpeech();
    } else {
      launchCloudDictation(null);
    }

    return controller;
  }

  // ---------- Streaming Sentence Splitter ----------

  function createSentenceSplitter() {
    let buffer = '';
    let firstSent = false;

    function push(delta) {
      if (typeof delta !== 'string' || !delta) return [];
      buffer += delta;
      const out = [];

      if (!firstSent) {
        // 完整短句立即入队，逗号等弱停顿仍需积累足够文本。
        const punctRegex = /[。！？；.!?\n,，、]/g;
        let match;
        let splitIdx = -1;
        while ((match = punctRegex.exec(buffer)) !== null) {
          const candidate = cleanSpeechText(buffer.slice(0, match.index + 1));
          if (match[0] === '.' && /\d/.test(buffer[match.index - 1] || '') && /\d/.test(buffer[match.index + 1] || '')) continue;
          if (candidate && (/[。！？；.!?\n]/.test(match[0]) || candidate.length >= 8)) {
            splitIdx = match.index + 1;
            break;
          }
        }
        if (splitIdx === -1 && buffer.length >= 26) {
          // Prefer splitting after last space if English word boundary exists
          const head = buffer.slice(0, 26);
          const spaceIdx = head.lastIndexOf(' ');
          splitIdx = spaceIdx >= 14 ? spaceIdx + 1 : 26;
        }
        if (splitIdx > 0) {
          const rawChunk = buffer.slice(0, splitIdx);
          buffer = buffer.slice(splitIdx);
          const cleaned = cleanSpeechText(rawChunk);
          if (cleaned) {
            firstSent = true;
            out.push(cleaned);
          }
        }
      }

      if (firstSent) {
        while (buffer.length > 0) {
          const strongMatch = /[。！？；!?\n]|\.(?!\d)/.exec(buffer);
          if (strongMatch && strongMatch.index < 38) {
            const cut = strongMatch.index + 1;
            const rawChunk = buffer.slice(0, cut);
            buffer = buffer.slice(cut);
            const cleaned = cleanSpeechText(rawChunk);
            if (cleaned) out.push(cleaned);
            continue;
          }
          if (buffer.length >= 38) {
            const head = buffer.slice(0, 38);
            const pauseMatch = head.match(/.*[,，、\s]/);
            const cut = pauseMatch && pauseMatch[0].length >= 16 ? pauseMatch[0].length : 38;
            const rawChunk = buffer.slice(0, cut);
            buffer = buffer.slice(cut);
            const cleaned = cleanSpeechText(rawChunk);
            if (cleaned) out.push(cleaned);
            continue;
          }
          break;
        }
      }

      return out;
    }

    function flush() {
      const cleaned = cleanSpeechText(buffer);
      buffer = '';
      if (cleaned) {
        firstSent = true;
        return [cleaned];
      }
      return [];
    }

    function reset() {
      buffer = '';
      firstSent = false;
    }

    return { push, flush, reset };
  }

  // ---------- TTS Audio Fetching & Playback Helpers ----------

  async function fetchTtsAudioPayload(params, signal) {
    const url = params.ttsUrl || DEFAULT_TTS_URL;
    const body = JSON.stringify({
      text: params.text,
      lang: normalizeLangShort(params.lang),
      role: ['default', 'warm', 'elder', 'narrator'].includes(params.role) ? params.role : 'warm',
      rate: Number.isFinite(Number(params.rate))
        ? Math.max(-50, Math.min(100, Math.round(Number(params.rate))))
        : 0
    });

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal
    });

    if (!res.ok) {
      const err = new Error('TTS 请求失败 (' + res.status + ')');
      err.code = 'tts-http-' + res.status;
      throw err;
    }

    const contentType = res.headers.get('content-type') || 'audio/mpeg';
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      const err = new Error((data && data.error) || 'TTS 返回非音频响应');
      err.code = 'tts-json-fallback';
      throw err;
    }

    const arrayBuffer = await res.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      throw new Error('TTS 返回空音频');
    }

    const ctx = ensureAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        return { kind: 'buffer', audioBuffer: decoded };
      } catch {
        // Fallback to <audio> + blob URL below
      }
    }

    const blob = new Blob([arrayBuffer], { type: contentType.split(';')[0] || 'audio/mpeg' });
    const blobUrl = URL.createObjectURL(blob);
    return { kind: 'blob', blobUrl };
  }

  function playDecodedOrBlob(payload, hooks) {
    let finished = false;
    let sourceNode = null;
    let analyser = null;
    let floatBuf = null;
    let byteBuf = null;
    let rafId = 0;
    let fallbackAudio = null;

    const cleanup = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (sourceNode) {
        sourceNode.onended = null;
        try {
          sourceNode.stop();
        } catch {
          // Ignore
        }
        try {
          sourceNode.disconnect();
        } catch {
          // Ignore
        }
        sourceNode = null;
      }
      if (analyser) {
        try {
          analyser.disconnect();
        } catch {
          // Ignore
        }
        analyser = null;
      }
      if (fallbackAudio) {
        fallbackAudio.onended = null;
        fallbackAudio.onerror = null;
        try {
          fallbackAudio.pause();
          fallbackAudio.removeAttribute('src');
          fallbackAudio.load();
        } catch {
          // Ignore
        }
        fallbackAudio = null;
        audioElBusy = false;
      }
      if (payload && payload.blobUrl) {
        try {
          URL.revokeObjectURL(payload.blobUrl);
        } catch {
          // Ignore
        }
        payload.blobUrl = null;
      }
      if (hooks && typeof hooks.onLevel === 'function') {
        hooks.onLevel(0);
      }
    };

    const done = (err) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (err && hooks && typeof hooks.onError === 'function') {
        hooks.onError(err);
      } else if (hooks && typeof hooks.onEnded === 'function') {
        hooks.onEnded();
      }
    };

    if (payload && payload.kind === 'buffer' && payload.audioBuffer) {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) throw new Error('AudioContext unavailable');
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        sourceNode = ctx.createBufferSource();
        sourceNode.buffer = payload.audioBuffer;
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.35;
        if (typeof analyser.getFloatTimeDomainData === 'function') {
          floatBuf = new Float32Array(analyser.fftSize);
        } else {
          byteBuf = new Uint8Array(analyser.fftSize);
        }

        sourceNode.connect(analyser);
        analyser.connect(ctx.destination);

        const tickLevel = () => {
          if (finished || !analyser) return;
          const rms = computeAnalyserRms(analyser, floatBuf, byteBuf);
          const lvl = Math.max(0, Math.min(1, rms * 5.2));
          if (hooks && typeof hooks.onLevel === 'function') {
            hooks.onLevel(lvl);
          }
          rafId = requestAnimationFrame(tickLevel);
        };

        sourceNode.onended = () => done(null);
        sourceNode.start(0);
        rafId = requestAnimationFrame(tickLevel);
        return { stop: () => { finished = true; cleanup(); } };
      } catch (err) {
        done(err);
        return { stop: () => {} };
      }
    }

    if (payload && payload.kind === 'blob' && payload.blobUrl) {
      const audio = ensureAudioElement();
      fallbackAudio = audio;
      audioElBusy = true;

      const tickFallback = (t) => {
        if (finished) return;
        const synthetic = audio.paused
          ? 0
          : Math.min(1, 0.22 + 0.25 * Math.abs(Math.sin(t * 0.011)) + 0.14 * Math.abs(Math.cos(t * 0.023)));
        if (hooks && typeof hooks.onLevel === 'function') {
          hooks.onLevel(synthetic);
        }
        rafId = requestAnimationFrame(tickFallback);
      };

      audio.onended = () => done(null);
      audio.onerror = () => done(new Error('音频播放失败'));
      audio.muted = false;
      audio.volume = 1;
      audio.src = payload.blobUrl;

      const playRes = audio.play();
      if (playRes && typeof playRes.catch === 'function') {
        playRes.catch((err) => done(err));
      }
      rafId = requestAnimationFrame(tickFallback);

      return {
        stop: () => {
          finished = true;
          cleanup();
        }
      };
    }

    done(new Error('无效的音频数据'));
    return { stop: () => {} };
  }

  // ---------- Single Bubble Read-Aloud (speakSingle / stopSpeaking) ----------

  function splitIntoReadChunks(text, maxLen) {
    const clean = cleanSpeechText(text);
    if (!clean) return [];
    const limit = maxLen || 360;
    if (clean.length <= limit) return [clean];

    const parts = [];
    let rest = clean;
    while (rest.length > limit) {
      const slice = rest.slice(0, limit);
      let cut = -1;
      const strong = slice.match(/.*[。！？；.!?\n]/);
      if (strong && strong[0].length >= 40) {
        cut = strong[0].length;
      } else {
        const soft = slice.match(/.*[,，、\s]/);
        if (soft && soft[0].length >= 40) {
          cut = soft[0].length;
        } else {
          cut = limit;
        }
      }
      const chunk = rest.slice(0, cut).trim();
      if (chunk) parts.push(chunk);
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
    return parts;
  }

  function stopAllStreamSpeakers() {
    if (activeStreamSpeakers.size === 0) return;
    Array.from(activeStreamSpeakers).forEach((sp) => {
      try {
        sp.stop();
      } catch {
        // Ignore
      }
    });
    activeStreamSpeakers.clear();
  }

  function speakSentenceViaBrowser(text, lang, hooks) {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      if (err && hooks && typeof hooks.onError === 'function') hooks.onError(err);
      else if (hooks && typeof hooks.onEnded === 'function') hooks.onEnded();
    };
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      finish(new Error('SpeechSynthesis unavailable'));
      return { stop: () => { settled = true; } };
    }
    try {
      const utter = new window.SpeechSynthesisUtterance(text);
      utter.lang = normalizeSpeechLang(lang);
      utter.onend = () => finish(null);
      utter.onerror = () => finish(new Error('SpeechSynthesis error'));
      window.speechSynthesis.speak(utter);
      return {
        stop: () => {
          settled = true;
          try {
            window.speechSynthesis.cancel();
          } catch {
            // Ignore
          }
        }
      };
    } catch (err) {
      finish(err);
      return { stop: () => { settled = true; } };
    }
  }

  function stopSpeaking() {
    stopAllStreamSpeakers();
    if (!singleSpeakState) return;
    const st = singleSpeakState;
    singleSpeakState = null;
    st.cancelled = true;
    for (let i = 0; i < st.items.length; i += 1) {
      const item = st.items[i];
      if (item.abortController) {
        try {
          item.abortController.abort();
        } catch {
          // Ignore
        }
      }
      if (item.payload && item.payload.blobUrl) {
        try {
          URL.revokeObjectURL(item.payload.blobUrl);
        } catch {
          // Ignore
        }
        item.payload.blobUrl = null;
      }
    }
    if (st.activePlayer) {
      st.activePlayer.stop();
      st.activePlayer = null;
    }
    if (typeof st.resolve === 'function') st.resolve();
    if (st.opts && typeof st.opts.onEnd === 'function') {
      try {
        st.opts.onEnd({ interrupted: true });
      } catch {
        // Ignore
      }
    }
  }

  function speakSingle(text, opts) {
    const options = opts || {};
    stopSpeaking();

    const chunks = splitIntoReadChunks(text, 360);
    if (chunks.length === 0) {
      if (typeof options.onEnd === 'function') options.onEnd({ empty: true });
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const state = {
        cancelled: false,
        opts: options,
        resolve,
        activePlayer: null,
        nextPlayIndex: 0,
        startedEmitted: false,
        items: chunks.map((chunkText) => ({
          text: chunkText,
          status: 'queued',
          abortController: null,
          payload: null
        }))
      };
      singleSpeakState = state;

      const finishAll = (err) => {
        if (state.cancelled) return;
        state.cancelled = true;
        if (singleSpeakState === state) singleSpeakState = null;
        if (err && typeof options.onError === 'function') {
          options.onError(err);
        }
        if (typeof options.onEnd === 'function') {
          options.onEnd({ interrupted: false, error: err || null });
        }
        resolve();
      };

      const pumpFetch = () => {
        if (state.cancelled) return;
        let inFlight = 0;
        for (let i = 0; i < state.items.length; i += 1) {
          if (state.items[i].status === 'fetching') inFlight += 1;
        }
        for (let i = 0; i < state.items.length && inFlight < 2; i += 1) {
          const item = state.items[i];
          if (item.status !== 'queued') continue;
          item.status = 'fetching';
          item.abortController = new AbortController();
          inFlight += 1;

          fetchTtsAudioPayload(
            {
              text: item.text,
              lang: options.lang,
              role: options.role,
              rate: options.rate,
              ttsUrl: options.ttsUrl
            },
            item.abortController.signal
          )
            .then((payload) => {
              if (state.cancelled) {
                if (payload && payload.blobUrl) URL.revokeObjectURL(payload.blobUrl);
                return;
              }
              item.payload = payload;
              item.status = 'ready';
              pumpFetch();
              pumpPlay();
            })
            .catch((err) => {
              if (state.cancelled || (err && err.name === 'AbortError')) return;
              item.status = 'failed';
              item.error = err;
              pumpFetch();
              pumpPlay();
            });
        }
      };

      const pumpPlay = () => {
        if (state.cancelled || state.activePlayer) return;

        while (
          state.nextPlayIndex < state.items.length &&
          state.items[state.nextPlayIndex].status === 'failed'
        ) {
          state.nextPlayIndex += 1;
        }

        if (state.nextPlayIndex >= state.items.length) {
          const lastFailed = state.items.every((it) => it.status === 'failed');
          finishAll(lastFailed ? state.items[0].error : null);
          return;
        }

        const current = state.items[state.nextPlayIndex];
        if (current.status !== 'ready') return;

        current.status = 'playing';
        if (!state.startedEmitted) {
          state.startedEmitted = true;
          if (typeof options.onStart === 'function') options.onStart();
        }

        const payload = current.payload;
        current.payload = null;
        state.activePlayer = playDecodedOrBlob(payload, {
          onLevel: options.onLevel,
          onEnded: () => {
            if (state.cancelled) return;
            state.activePlayer = null;
            current.status = 'done';
            state.nextPlayIndex += 1;
            pumpPlay();
          },
          onError: (err) => {
            if (state.cancelled) return;
            state.activePlayer = null;
            current.status = 'failed';
            current.error = err;
            state.nextPlayIndex += 1;
            pumpPlay();
          }
        });
      };

      pumpFetch();
    });
  }

  // ---------- Streaming Chat Read-Aloud (createStreamSpeaker) ----------

  function createStreamSpeaker(options) {
    const opts = options || {};
    stopSpeaking();
    try {
      if (window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore
    }

    const splitter = createSentenceSplitter();
    const items = [];
    let stopped = false;
    let finishedStream = false;
    let nextPlayIndex = 0;
    let activePlayer = null;
    let startedEmitted = false;
    let endEmitted = false;

    const emitEnd = (meta) => {
      if (endEmitted) return;
      endEmitted = true;
      activeStreamSpeakers.delete(speaker);
      if (typeof opts.onEnd === 'function') {
        try {
          opts.onEnd(meta || { interrupted: false });
        } catch {
          // Ignore
        }
      }
    };

    const enqueueSentence = (sentenceText) => {
      if (stopped || !sentenceText) return;
      items.push({
        text: sentenceText,
        status: 'queued',
        abortController: null,
        payload: null,
        useFallback: false
      });
      pumpFetch();
      pumpPlay();
    };

    const pumpFetch = () => {
      if (stopped) return;
      let inFlight = 0;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].status === 'fetching') inFlight += 1;
      }
      for (let i = 0; i < items.length && inFlight < 2; i += 1) {
        const item = items[i];
        if (item.status !== 'queued') continue;
        item.status = 'fetching';
        item.abortController = new AbortController();
        inFlight += 1;

        fetchTtsAudioPayload(
          {
            text: item.text,
            lang: opts.lang,
            role: opts.role,
            rate: opts.rate,
            ttsUrl: opts.ttsUrl
          },
          item.abortController.signal
        )
          .then((payload) => {
            if (stopped) {
              if (payload && payload.blobUrl) URL.revokeObjectURL(payload.blobUrl);
              return;
            }
            item.payload = payload;
            item.status = 'ready';
            pumpFetch();
            pumpPlay();
          })
          .catch((err) => {
            if (stopped || (err && err.name === 'AbortError')) return;
            item.useFallback = true;
            item.status = 'ready';
            item.error = err;
            pumpFetch();
            pumpPlay();
          });
      }
    };

    const pumpPlay = () => {
      if (stopped || activePlayer) return;

      while (nextPlayIndex < items.length && items[nextPlayIndex].status === 'done') {
        nextPlayIndex += 1;
      }

      if (nextPlayIndex >= items.length) {
        if (finishedStream) {
          stopped = true;
          emitEnd({ interrupted: false });
        }
        return;
      }

      const current = items[nextPlayIndex];
      if (current.status !== 'ready') return;

      current.status = 'playing';
      if (!startedEmitted) {
        startedEmitted = true;
        if (typeof opts.onStart === 'function') {
          try {
            opts.onStart();
          } catch {
            // Ignore
          }
        }
      }

      const advance = () => {
        if (stopped) return;
        activePlayer = null;
        current.status = 'done';
        nextPlayIndex += 1;
        pumpPlay();
      };

      if (current.useFallback || !current.payload) {
        activePlayer = speakSentenceViaBrowser(current.text, opts.lang, {
          onEnded: advance,
          onError: advance
        });
        return;
      }

      const payload = current.payload;
      current.payload = null;
      activePlayer = playDecodedOrBlob(payload, {
        onLevel: opts.onLevel,
        onEnded: advance,
        onError: () => {
          if (stopped) return;
          activePlayer = speakSentenceViaBrowser(current.text, opts.lang, {
            onEnded: advance,
            onError: advance
          });
        }
      });
    };

    const speaker = {
      push: (deltaText) => {
        if (stopped || finishedStream) return;
        const sentences = splitter.push(deltaText);
        for (let i = 0; i < sentences.length; i += 1) {
          enqueueSentence(sentences[i]);
        }
      },
      finish: () => {
        if (stopped || finishedStream) return;
        finishedStream = true;
        const remaining = splitter.flush();
        for (let i = 0; i < remaining.length; i += 1) {
          enqueueSentence(remaining[i]);
        }
        pumpPlay();
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item.abortController) {
            try {
              item.abortController.abort();
            } catch {
              // Ignore
            }
          }
          if (item.payload && item.payload.blobUrl) {
            try {
              URL.revokeObjectURL(item.payload.blobUrl);
            } catch {
              // Ignore
            }
            item.payload.blobUrl = null;
          }
        }
        if (activePlayer) {
          try {
            activePlayer.stop();
          } catch {
            // Ignore
          }
          activePlayer = null;
        }
        emitEnd({ interrupted: true });
      },
      isActive: () => !stopped
    };

    activeStreamSpeakers.add(speaker);
    return speaker;
  }

  // ---------- 60fps <canvas> Doubao Liquid Breathing Orb ----------

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgb(curr, target, t) {
    curr[0] = lerp(curr[0], target[0], t);
    curr[1] = lerp(curr[1], target[1], t);
    curr[2] = lerp(curr[2], target[2], t);
  }

  function rgba(rgb, alpha) {
    return 'rgba(' +
      Math.round(rgb[0]) + ',' +
      Math.round(rgb[1]) + ',' +
      Math.round(rgb[2]) + ',' +
      Math.max(0, Math.min(1, alpha)).toFixed(3) + ')';
  }

  function attachOrbCanvas(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      return {
        setState: () => {},
        setLevel: () => {},
        start: () => {},
        stop: () => {},
        destroy: () => {}
      };
    }

    const opts = options || {};
    const ctx2d = canvas.getContext('2d');
    let state = CALL_STATES.includes(opts.initialState) ? opts.initialState : 'idle';
    let targetLevel = 0;
    let smoothLevel = 0;
    let destroyed = false;
    let running = false;
    let rafId = 0;
    let lastTime = 0;
    let phase = 0;
    let idleSettleFrames = 0;

    const initialPalette = ORB_PALETTES[state] || ORB_PALETTES.idle;
    const currentPalette = {
      core: initialPalette.core.slice(),
      mid: initialPalette.mid.slice(),
      deep: initialPalette.deep.slice(),
      glow: initialPalette.glow.slice()
    };

    function syncCanvasResolution() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || canvas.width || 220;
      const cssH = canvas.clientHeight || canvas.height || 220;
      const targetW = Math.max(1, Math.round(cssW * dpr));
      const targetH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { width: targetW, height: targetH, dpr };
    }

    function traceFluidBlob(cx, cy, baseR, t, ampScale, seedOffset) {
      const points = 64;
      const coords = new Array(points);
      for (let i = 0; i < points; i += 1) {
        const theta = (i / points) * Math.PI * 2;
        const w1 = Math.sin(theta * 3 + t * 1.7 + seedOffset) * 0.042;
        const w2 = Math.cos(theta * 5 - t * 2.25 + seedOffset * 1.4) * 0.028;
        const w3 = Math.sin(theta * 2 + t * 1.15 - seedOffset * 0.8) * 0.032;
        const r = baseR * (1 + (w1 + w2 + w3) * ampScale);
        coords[i] = {
          x: cx + Math.cos(theta) * r,
          y: cy + Math.sin(theta) * r
        };
      }
      ctx2d.beginPath();
      for (let i = 0; i < points; i += 1) {
        const p0 = coords[i];
        const p1 = coords[(i + 1) % points];
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        if (i === 0) {
          const pPrev = coords[points - 1];
          ctx2d.moveTo((pPrev.x + p0.x) * 0.5, (pPrev.y + p0.y) * 0.5);
        }
        ctx2d.quadraticCurveTo(p0.x, p0.y, mx, my);
      }
      ctx2d.closePath();
    }

    function drawFrame(now) {
      if (destroyed || !ctx2d) return;
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      const paletteTarget = ORB_PALETTES[state] || ORB_PALETTES.idle;
      const colorLerp = Math.min(1, dt * 6.5);
      lerpRgb(currentPalette.core, paletteTarget.core, colorLerp);
      lerpRgb(currentPalette.mid, paletteTarget.mid, colorLerp);
      lerpRgb(currentPalette.deep, paletteTarget.deep, colorLerp);
      lerpRgb(currentPalette.glow, paletteTarget.glow, colorLerp);

      const levelLerp = targetLevel > smoothLevel ? Math.min(1, dt * 16) : Math.min(1, dt * 7);
      smoothLevel = lerp(smoothLevel, targetLevel, levelLerp);

      const speedMult = state === 'thinking' ? 1.7 : state === 'speaking' ? 1.45 + smoothLevel * 0.9 : state === 'listening' ? 1.0 + smoothLevel * 0.8 : 0.45;
      phase += dt * speedMult;

      const { width, height } = syncCanvasResolution();
      ctx2d.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const minDim = Math.min(width, height);
      const breathe = Math.sin(phase * 1.4) * 0.025;
      const energyBoost = smoothLevel * 0.14;
      const baseR = minDim * (0.26 + breathe + energyBoost);

      // 1. Ambient outer glow
      const glowR = baseR * (1.85 + smoothLevel * 0.55);
      const glowGrad = ctx2d.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, glowR);
      const glowStrength = state === 'muted' || state === 'idle' ? 0.18 : 0.34 + smoothLevel * 0.26;
      glowGrad.addColorStop(0, rgba(currentPalette.glow, glowStrength));
      glowGrad.addColorStop(0.55, rgba(currentPalette.mid, glowStrength * 0.38));
      glowGrad.addColorStop(1, rgba(currentPalette.deep, 0));
      ctx2d.fillStyle = glowGrad;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx2d.fill();

      // 2. Dynamic outer soundwave rings
      const ringCount = state === 'idle' || state === 'muted' ? 1 : 3;
      for (let rIdx = 0; rIdx < ringCount; rIdx += 1) {
        const ringWave = (phase * 0.45 + rIdx / ringCount) % 1;
        const ringBase = baseR * (1.16 + ringWave * (0.48 + smoothLevel * 0.42));
        const ringAlpha = (1 - ringWave) * (state === 'idle' || state === 'muted' ? 0.12 : 0.22 + smoothLevel * 0.38);
        ctx2d.save();
        ctx2d.beginPath();
        const segs = 72;
        for (let s = 0; s <= segs; s += 1) {
          const theta = (s / segs) * Math.PI * 2;
          const harmonic =
            Math.sin(theta * (4 + rIdx) + phase * (2.2 + rIdx * 0.5)) *
            (0.015 + smoothLevel * 0.065) *
            baseR;
          const rr = ringBase + harmonic;
          const px = cx + Math.cos(theta) * rr;
          const py = cy + Math.sin(theta) * rr;
          if (s === 0) ctx2d.moveTo(px, py);
          else ctx2d.lineTo(px, py);
        }
        ctx2d.closePath();
        ctx2d.strokeStyle = rgba(currentPalette.core, ringAlpha);
        ctx2d.lineWidth = Math.max(1.2, minDim * 0.0055 * (1 - ringWave * 0.4));
        ctx2d.stroke();
        ctx2d.restore();
      }

      // 3. Thinking orbital shimmer arc
      if (state === 'thinking') {
        ctx2d.save();
        const orbitR = baseR * 1.24;
        const startA = phase * 2.4;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, orbitR, startA, startA + Math.PI * 0.72);
        ctx2d.strokeStyle = rgba(currentPalette.core, 0.72);
        ctx2d.lineCap = 'round';
        ctx2d.lineWidth = Math.max(2, minDim * 0.011);
        ctx2d.stroke();
        ctx2d.restore();
      }

      // 4. Multi-layer liquid morphing orb body
      const morphAmp = state === 'idle' || state === 'muted' ? 0.35 : 0.75 + smoothLevel * 1.45;
      ctx2d.save();
      traceFluidBlob(cx, cy, baseR, phase, morphAmp, 0);

      const bodyGrad = ctx2d.createRadialGradient(
        cx - baseR * 0.28,
        cy - baseR * 0.28,
        baseR * 0.08,
        cx + baseR * 0.12,
        cy + baseR * 0.18,
        baseR * 1.12
      );
      bodyGrad.addColorStop(0, rgba(currentPalette.core, 0.96));
      bodyGrad.addColorStop(0.52, rgba(currentPalette.mid, 0.94));
      bodyGrad.addColorStop(1, rgba(currentPalette.deep, 0.98));
      ctx2d.fillStyle = bodyGrad;
      ctx2d.fill();

      // Clip internal floating liquid aurora layers
      ctx2d.clip();
      ctx2d.globalCompositeOperation = 'screen';

      for (let b = 0; b < 2; b += 1) {
        const ang = phase * (b === 0 ? 1.3 : -1.05) + b * 2.1;
        const bx = cx + Math.cos(ang) * baseR * 0.34;
        const by = cy + Math.sin(ang * 1.2) * baseR * 0.32;
        const br = baseR * (0.72 + smoothLevel * 0.18);
        const lobeGrad = ctx2d.createRadialGradient(bx, by, 0, bx, by, br);
        lobeGrad.addColorStop(0, rgba(currentPalette.core, b === 0 ? 0.62 : 0.45));
        lobeGrad.addColorStop(0.6, rgba(currentPalette.mid, 0.22));
        lobeGrad.addColorStop(1, rgba(currentPalette.deep, 0));
        ctx2d.fillStyle = lobeGrad;
        traceFluidBlob(bx, by, br, phase * 1.1, morphAmp * 0.7, b + 1.5);
        ctx2d.fill();
      }

      // Specular glass highlight
      ctx2d.globalCompositeOperation = 'source-over';
      const specGrad = ctx2d.createRadialGradient(
        cx - baseR * 0.34,
        cy - baseR * 0.38,
        0,
        cx - baseR * 0.34,
        cy - baseR * 0.38,
        baseR * 0.65
      );
      specGrad.addColorStop(0, 'rgba(255,255,255,0.52)');
      specGrad.addColorStop(0.45, 'rgba(255,255,255,0.14)');
      specGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx2d.fillStyle = specGrad;
      ctx2d.beginPath();
      ctx2d.arc(cx - baseR * 0.22, cy - baseR * 0.24, baseR * 0.68, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();

      // Subtle crisp rim stroke
      ctx2d.save();
      traceFluidBlob(cx, cy, baseR, phase, morphAmp, 0);
      ctx2d.strokeStyle = rgba(currentPalette.core, 0.45 + smoothLevel * 0.35);
      ctx2d.lineWidth = Math.max(1.2, minDim * 0.006);
      ctx2d.stroke();
      ctx2d.restore();

      if (state === 'idle' && smoothLevel < 0.01) {
        idleSettleFrames += 1;
        if (idleSettleFrames > 36) {
          running = false;
          rafId = 0;
          return;
        }
      } else {
        idleSettleFrames = 0;
      }

      if (running && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        running = false;
        rafId = 0;
      }
    }

    const start = () => {
      if (destroyed || running || document.hidden) return;
      running = true;
      lastTime = 0;
      idleSettleFrames = 0;
      rafId = requestAnimationFrame(drawFrame);
    };

    const stop = () => {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const controller = {
      setState: (nextState) => {
        if (destroyed) return;
        state = CALL_STATES.includes(nextState) ? nextState : 'idle';
        idleSettleFrames = 0;
        if (state === 'idle' || state === 'muted' || state === 'error') {
          targetLevel = 0;
        }
        if (!running && !document.hidden) {
          start();
        }
      },
      setLevel: (lvl) => {
        if (destroyed) return;
        const n = Number(lvl);
        targetLevel = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
      },
      start,
      stop,
      destroy: () => {
        destroyed = true;
        stop();
        activeOrbControllers.delete(controller);
      }
    };

    activeOrbControllers.add(controller);
    // Render one initial frame immediately
    drawFrame(performance.now());
    if (state !== 'idle') start();

    return controller;
  }

  // ---------- Real-Time Voice Call Session State Machine ----------

  function createCallSession(callbacks) {
    const cb = Object.assign(
      {
        lang: 'zh',
        role: 'warm',
        rate: 0,
        asrUrl: DEFAULT_ASR_URL,
        ttsUrl: DEFAULT_TTS_URL,
        asrMode: 'cloud',
        voiceBargeIn: false,
        bargeInHoldMs: 250,
        bargeInThreshold: 0.18,
        silenceMs: 700,
        minSpeechMs: 350,
        maxDurationMs: 24000
      },
      callbacks || {}
    );

    let state = 'idle';
    let activeTurnId = 0;
    let activeCall = false;
    let muted = false;
    let manualMode = Boolean(cb.manual);
    let holding = false;
    let destroyed = false;

    let micStream = null;
    let micCapture = null;
    let bargeInSource = null;
    let bargeInAnalyser = null;
    let bargeInFloat = null;
    let bargeInByte = null;
    let bargeInRaf = 0;
    let bargeInHighSince = 0;

    let asrAbort = null;
    let attachedOrb = null;

    // Turn-scoped streaming TTS state
    let splitter = createSentenceSplitter();
    let streamFinishedForTurn = false;
    let seqCounter = 0;
    let nextPlaySeq = 1;
    let ttsQueue = [];
    let currentPlayer = null;
    let speakingEmitted = false;
    let currentSpeakingTurnId = 0;

    function notifyOrbState(nextState) {
      if (attachedOrb) attachedOrb.setState(nextState);
    }

    function notifyLevel(level, source) {
      if (attachedOrb) attachedOrb.setLevel(level);
      if (typeof cb.onLevel === 'function') cb.onLevel(level, source);
    }

    function setState(nextState, info) {
      if (!CALL_STATES.includes(nextState)) return;
      const prev = state;
      if (prev === nextState && !info) return;
      state = nextState;
      notifyOrbState(nextState === 'manual-idle' ? 'idle' : nextState);
      if (typeof cb.onStateChange === 'function') {
        try {
          cb.onStateChange(nextState, prev, info || { turnId: activeTurnId });
        } catch {
          // Isolate callback errors
        }
      }
    }

    function notifyQueueUpdate() {
      if (typeof cb.onQueueUpdate !== 'function') return;
      let pendingRequests = 0;
      let queuedAudio = 0;
      for (let i = 0; i < ttsQueue.length; i += 1) {
        const it = ttsQueue[i];
        if (it.status === 'fetching') pendingRequests += 1;
        if (it.status === 'queued' || it.status === 'fetching' || it.status === 'ready') queuedAudio += 1;
      }
      cb.onQueueUpdate({
        pendingRequests,
        queuedAudio,
        activeTurnId
      });
    }

    function clearTtsPipeline() {
      splitter.reset();
      streamFinishedForTurn = false;
      seqCounter = 0;
      nextPlaySeq = 1;
      speakingEmitted = false;
      currentSpeakingTurnId = 0;

      if (currentPlayer) {
        currentPlayer.stop();
        currentPlayer = null;
      }
      for (let i = 0; i < ttsQueue.length; i += 1) {
        const it = ttsQueue[i];
        if (it.abortController) {
          try {
            it.abortController.abort();
          } catch {
            // Ignore
          }
        }
        if (it.payload && it.payload.blobUrl) {
          try {
            URL.revokeObjectURL(it.payload.blobUrl);
          } catch {
            // Ignore
          }
          it.payload.blobUrl = null;
        }
      }
      ttsQueue = [];
      notifyQueueUpdate();
    }

    function stopMicCapture() {
      if (micCapture) {
        micCapture.cancel();
        micCapture = null;
      }
    }

    function stopBargeInMonitor() {
      if (bargeInRaf) {
        cancelAnimationFrame(bargeInRaf);
        bargeInRaf = 0;
      }
      bargeInHighSince = 0;
      if (bargeInSource) {
        try {
          bargeInSource.disconnect();
        } catch {
          // Ignore
        }
        bargeInSource = null;
      }
      bargeInAnalyser = null;
    }

    function startBargeInMonitor() {
      stopBargeInMonitor();
      if (!activeCall || muted || !cb.voiceBargeIn || !micStream) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;

      try {
        bargeInSource = ctx.createMediaStreamSource(micStream);
        bargeInAnalyser = ctx.createAnalyser();
        bargeInAnalyser.fftSize = 512;
        bargeInAnalyser.smoothingTimeConstant = 0.2;
        bargeInSource.connect(bargeInAnalyser);
        if (typeof bargeInAnalyser.getFloatTimeDomainData === 'function') {
          bargeInFloat = new Float32Array(bargeInAnalyser.fftSize);
        } else {
          bargeInByte = new Uint8Array(bargeInAnalyser.fftSize);
        }
      } catch {
        stopBargeInMonitor();
        return;
      }

      const holdMs = Number.isFinite(cb.bargeInHoldMs) ? cb.bargeInHoldMs : 250;
      const threshold = Number.isFinite(cb.bargeInThreshold) ? cb.bargeInThreshold : 0.18;

      const tick = (now) => {
        if (!activeCall || muted || !cb.voiceBargeIn || (state !== 'speaking' && state !== 'thinking')) {
          bargeInHighSince = 0;
          bargeInRaf = 0;
          return;
        }
        const rms = computeAnalyserRms(bargeInAnalyser, bargeInFloat, bargeInByte);
        if (rms >= threshold) {
          if (!bargeInHighSince) bargeInHighSince = now;
          if (now - bargeInHighSince >= holdMs) {
            bargeInHighSince = 0;
            interrupt();
            return;
          }
        } else {
          bargeInHighSince = 0;
        }
        bargeInRaf = requestAnimationFrame(tick);
      };

      bargeInRaf = requestAnimationFrame(tick);
    }

    function setManualMode(enabled) {
      manualMode = Boolean(enabled);
      holding = false;
      if (activeCall && (state === 'listening' || state === 'manual-idle')) startListeningTurn();
    }

    function setHolding(pressed, cancel = false) {
      if (!activeCall || !manualMode || muted || destroyed) return;
      if (pressed && state === 'manual-idle') {
        holding = true;
        startListeningTurn();
      } else if (!pressed && holding) {
        holding = false;
        if (cancel || !micCapture) { startListeningTurn(); return; }
        // 松手时提交最后一个音频片段，等录音器交回结果再释放它。
        setState('recognizing');
        micCapture.stop(true);
        micStream?.getAudioTracks().forEach(track => { track.enabled = false; });
      }
    }

    function startListeningTurn() {
      if (!activeCall || destroyed) return;
      stopBargeInMonitor();
      stopMicCapture();

      const idle = manualMode && !holding;
      micStream?.getAudioTracks().forEach(track => { track.enabled = !muted && !idle; });
      if (muted || idle) {
        setState(muted ? 'muted' : 'manual-idle');
        return;
      }

      const turnId = activeTurnId;
      setState('listening', { turnId });

      micCapture = createCloudSegmentCapture({
        sharedStream: micStream,
        silenceMs: cb.silenceMs,
        minSpeechMs: cb.minSpeechMs,
        maxDurationMs: cb.maxDurationMs,
        autoStopOnSilence: !manualMode,
        continuousRecycle: !manualMode,
        onLevel: (lvl) => {
          if (turnId === activeTurnId && state === 'listening') {
            notifyLevel(lvl, 'mic');
          }
        },
        onCaptured: async (blob, mime) => {
          if (turnId !== activeTurnId || !activeCall || muted) return;
          holding = false;
          if (manualMode) micStream?.getAudioTracks().forEach(track => { track.enabled = false; });
          stopMicCapture();
          setState('recognizing', { turnId });
          notifyLevel(0, 'idle');

          asrAbort = new AbortController();
          try {
            const text = await postAsrAudio(blob, {
              asrUrl: cb.asrUrl,
              lang: cb.lang,
              appId: cb.appId,
              hotwords: cb.hotwords,
              mime,
              signal: asrAbort.signal
            });
            if (turnId !== activeTurnId || !activeCall) return;
            asrAbort = null;

            const trimmed = (text || '').trim();
            if (!trimmed) {
              // Empty / background breath: silently resume listening
              startListeningTurn();
              return;
            }

            if (typeof cb.onTranscript === 'function') {
              cb.onTranscript(trimmed, { turnId, isFinal: true, engine: 'cloud' });
            }

            clearTtsPipeline();
            setState('thinking', { turnId });
            if (cb.voiceBargeIn) startBargeInMonitor();

            if (typeof cb.onUserUtterance === 'function') {
              cb.onUserUtterance(trimmed, turnId);
            }
          } catch (err) {
            asrAbort = null;
            if (turnId !== activeTurnId || !activeCall) return;
            if (err && err.name === 'AbortError') return;
            if (typeof cb.onError === 'function') cb.onError(err);
            // Recover back to listening after transient ASR failure
            startListeningTurn();
          }
        },
        onEmpty: () => {
          if (turnId !== activeTurnId || !activeCall || muted) return;
          startListeningTurn();
        },
        onError: (err) => {
          if (turnId !== activeTurnId || !activeCall) return;
          setState('error', { turnId, error: err });
          if (typeof cb.onError === 'function') cb.onError(err);
        }
      });

      micCapture.start();
    }

    function pumpTtsFetch(turnId) {
      if (turnId !== activeTurnId || !activeCall) return;

      let inFlight = 0;
      for (let i = 0; i < ttsQueue.length; i += 1) {
        if (ttsQueue[i].turnId === turnId && ttsQueue[i].status === 'fetching') {
          inFlight += 1;
        }
      }

      for (let i = 0; i < ttsQueue.length && inFlight < 2; i += 1) {
        const item = ttsQueue[i];
        if (item.turnId !== turnId || item.status !== 'queued') continue;

        item.status = 'fetching';
        item.abortController = new AbortController();
        inFlight += 1;
        notifyQueueUpdate();

        fetchTtsAudioPayload(
          {
            text: item.text,
            lang: cb.lang,
            role: cb.role,
            rate: cb.rate,
            ttsUrl: cb.ttsUrl
          },
          item.abortController.signal
        )
          .then((payload) => {
            if (item.turnId !== activeTurnId || !activeCall) {
              if (payload && payload.blobUrl) URL.revokeObjectURL(payload.blobUrl);
              return;
            }
            item.payload = payload;
            item.status = 'ready';
            notifyQueueUpdate();
            pumpTtsFetch(turnId);
            pumpTtsPlayback(turnId);
          })
          .catch((err) => {
            if (item.turnId !== activeTurnId || (err && err.name === 'AbortError')) return;
            item.status = 'failed';
            item.error = err;
            notifyQueueUpdate();
            pumpTtsFetch(turnId);
            pumpTtsPlayback(turnId);
          });
      }
    }

    function pumpTtsPlayback(turnId) {
      if (turnId !== activeTurnId || !activeCall || currentPlayer) return;

      // Advance past any failed items in strict sequence order
      while (true) {
        const head = ttsQueue.find((it) => it.turnId === turnId && it.seq === nextPlaySeq);
        if (!head) break;
        if (head.status === 'failed') {
          nextPlaySeq += 1;
          continue;
        }
        break;
      }

      const item = ttsQueue.find((it) => it.turnId === turnId && it.seq === nextPlaySeq);
      if (!item) {
        // Check if entire stream has finished and queue is drained
        if (streamFinishedForTurn && nextPlaySeq > seqCounter) {
          if (speakingEmitted) {
            speakingEmitted = false;
            if (typeof cb.onSpeakingEnd === 'function') {
              cb.onSpeakingEnd(turnId);
            }
          }
          clearTtsPipeline();
          activeTurnId += 1;
          startListeningTurn();
        }
        return;
      }

      if (item.status !== 'ready') return;

      item.status = 'playing';
      if (!speakingEmitted || currentSpeakingTurnId !== turnId) {
        speakingEmitted = true;
        currentSpeakingTurnId = turnId;
        setState('speaking', { turnId });
        if (cb.voiceBargeIn) startBargeInMonitor();
        if (typeof cb.onSpeakingStart === 'function') {
          cb.onSpeakingStart(turnId, item.text);
        }
      }

      const payload = item.payload;
      item.payload = null;
      notifyQueueUpdate();

      currentPlayer = playDecodedOrBlob(payload, {
        onLevel: (lvl) => {
          if (turnId === activeTurnId && state === 'speaking') {
            notifyLevel(lvl, 'tts');
          }
        },
        onEnded: () => {
          if (turnId !== activeTurnId || !activeCall) return;
          currentPlayer = null;
          item.status = 'done';
          nextPlaySeq += 1;
          notifyQueueUpdate();
          pumpTtsPlayback(turnId);
        },
        onError: () => {
          if (turnId !== activeTurnId || !activeCall) return;
          currentPlayer = null;
          item.status = 'failed';
          nextPlaySeq += 1;
          notifyQueueUpdate();
          pumpTtsPlayback(turnId);
        }
      });
    }

    function enqueueTtsSentence(turnId, sentenceText) {
      if (turnId !== activeTurnId || !activeCall || !sentenceText) return;
      seqCounter += 1;
      ttsQueue.push({
        turnId,
        seq: seqCounter,
        text: sentenceText,
        status: 'queued',
        abortController: null,
        payload: null
      });
      notifyQueueUpdate();
      pumpTtsFetch(turnId);
    }

    function feedStreamToken(turnId, deltaText) {
      if (turnId !== activeTurnId || !activeCall) return;
      const sentences = splitter.push(deltaText);
      for (let i = 0; i < sentences.length; i += 1) {
        enqueueTtsSentence(turnId, sentences[i]);
      }
    }

    function finishStreamTokens(turnId) {
      if (turnId !== activeTurnId || !activeCall) return;
      streamFinishedForTurn = true;
      const remaining = splitter.flush();
      for (let i = 0; i < remaining.length; i += 1) {
        enqueueTtsSentence(turnId, remaining[i]);
      }
      if (seqCounter === 0) {
        // Empty response from LLM: return directly to listening
        clearTtsPipeline();
        activeTurnId += 1;
        startListeningTurn();
        return;
      }
      pumpTtsPlayback(turnId);
    }

    function interrupt() {
      if (!activeCall || destroyed) return activeTurnId;
      stopSpeaking();
      const abortedTurnId = activeTurnId;
      activeTurnId += 1;

      if (asrAbort) {
        try {
          asrAbort.abort();
        } catch {
          // Ignore
        }
        asrAbort = null;
      }

      stopBargeInMonitor();
      clearTtsPipeline();
      notifyLevel(0, 'idle');

      if (typeof cb.onAbortChat === 'function') {
        try {
          cb.onAbortChat(abortedTurnId);
        } catch {
          // Ignore
        }
      }

      startListeningTurn();
      return activeTurnId;
    }

    async function start() {
      if (destroyed) return;
      unlockAudioSync();
      stopSpeaking();
      if (activeCall) return;

      activeCall = true;
      muted = false;
      activeTurnId += 1;
      clearTtsPipeline();

      try {
        micStream = await requestMicStream();
        if (!activeCall || destroyed) {
          stopStreamTracks(micStream);
          micStream = null;
          return;
        }
        const ctx = ensureAudioContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        startListeningTurn();
      } catch (err) {
        activeCall = false;
        stopStreamTracks(micStream);
        micStream = null;
        setState('error', { error: err });
        if (typeof cb.onError === 'function') cb.onError(err);
        throw err;
      }
    }

    function hangup(reason) {
      if (!activeCall && state === 'idle') return;
      const prevTurn = activeTurnId;
      activeCall = false;
      activeTurnId += 1;

      if (asrAbort) {
        try {
          asrAbort.abort();
        } catch {
          // Ignore
        }
        asrAbort = null;
      }

      stopBargeInMonitor();
      stopMicCapture();
      clearTtsPipeline();

      if (micStream) {
        stopStreamTracks(micStream);
        micStream = null;
      }

      if (typeof cb.onAbortChat === 'function' && (state === 'thinking' || state === 'speaking')) {
        try {
          cb.onAbortChat(prevTurn);
        } catch {
          // Ignore
        }
      }

      notifyLevel(0, 'idle');
      setState('idle', { reason: reason || 'hangup' });
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (muted) holding = false;
      if (micStream) {
        const tracks = micStream.getAudioTracks();
        for (let i = 0; i < tracks.length; i += 1) {
          tracks[i].enabled = !muted && (!manualMode || holding);
        }
      }
      if (!activeCall) return;
      if (muted) {
        stopBargeInMonitor();
        if (state === 'listening' || state === 'manual-idle') {
          stopMicCapture();
          setState('muted');
        }
      } else if (state === 'muted') {
        startListeningTurn();
      } else if ((state === 'speaking' || state === 'thinking') && cb.voiceBargeIn) {
        startBargeInMonitor();
      }
    }

    function setVoiceBargeIn(enabled) {
      cb.voiceBargeIn = Boolean(enabled);
      if (!activeCall) return;
      if (cb.voiceBargeIn && !muted && (state === 'speaking' || state === 'thinking')) {
        startBargeInMonitor();
      } else {
        stopBargeInMonitor();
      }
    }

    function configure(nextOpts) {
      if (!nextOpts || typeof nextOpts !== 'object') return;
      if (typeof nextOpts.lang === 'string') cb.lang = nextOpts.lang;
      if (typeof nextOpts.role === 'string') cb.role = nextOpts.role;
      if (nextOpts.rate !== undefined) cb.rate = nextOpts.rate;
      if (typeof nextOpts.asrUrl === 'string') cb.asrUrl = nextOpts.asrUrl;
      if (typeof nextOpts.ttsUrl === 'string') cb.ttsUrl = nextOpts.ttsUrl;
      if (Array.isArray(nextOpts.hotwords)) cb.hotwords = nextOpts.hotwords;
      if (typeof nextOpts.voiceBargeIn === 'boolean') {
        setVoiceBargeIn(nextOpts.voiceBargeIn);
      }
    }

    function resumeListening(turnId) {
      if (!activeCall || destroyed) return;
      if (turnId !== undefined && turnId !== activeTurnId) return;
      clearTtsPipeline();
      activeTurnId += 1;
      startListeningTurn();
    }

    function beginUserTurn() {
      if (!activeCall || destroyed) return activeTurnId;
      activeTurnId += 1;
      clearTtsPipeline();
      stopMicCapture();
      setState('thinking', { turnId: activeTurnId });
      if (cb.voiceBargeIn) startBargeInMonitor();
      return activeTurnId;
    }

    function attachOrb(canvas) {
      if (attachedOrb) attachedOrb.destroy();
      attachedOrb = attachOrbCanvas(canvas, { initialState: state });
      return attachedOrb;
    }

    function destroy() {
      destroyed = true;
      hangup('destroy');
      if (attachedOrb) {
        attachedOrb.destroy();
        attachedOrb = null;
      }
      activeCallSessions.delete(session);
    }

    const session = {
      start,
      hangup,
      stop: hangup,
      interrupt,
      setMuted,
      setManualMode,
      setHolding,
      isMuted: () => muted,
      setVoiceBargeIn,
      configure,
      getState: () => state,
      getTurnId: () => activeTurnId,
      isActive: () => activeCall,
      beginUserTurn,
      resumeListening,
      feedStreamToken,
      finishStreamTokens,
      speakText: (turnId, fullText) => {
        feedStreamToken(turnId, fullText);
        finishStreamTokens(turnId);
      },
      attachOrb,
      destroy
    };

    activeCallSessions.add(session);
    return session;
  }

  // ---------- Foreground / Background Lifecycle Protection ----------

  function handleBackgroundExit() {
    if (activeDictationController) {
      activeDictationController.cancel();
      activeDictationController = null;
    }
    stopSpeaking();
    activeCallSessions.forEach((session) => {
      try {
        if (session.isActive()) {
          session.hangup('background');
        }
      } catch {
        // Ignore
      }
    });
    activeOrbControllers.forEach((orb) => {
      try {
        orb.stop();
      } catch {
        // Ignore
      }
    });
  }

  function bindLifecycleListeners() {
    if (lifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') return;
    lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        handleBackgroundExit();
      }
    });
    window.addEventListener('pagehide', () => {
      handleBackgroundExit();
    });
  }

  bindLifecycleListeners();

  window.SaigVoiceCall = Object.freeze({
    version: '1.1.0',
    STATES: CALL_STATES,
    getCapabilities,
    unlockAudioSync,
    cleanSpeechText,
    startDictation,
    stopDictation,
    speakSingle,
    stopSpeaking,
    createStreamSpeaker,
    createCallSession,
    attachOrbCanvas
  });
})();
