(function (global) {
  var BYOK_STORAGE_KEY = 'saig.voice.byok.v1';

  var DOMAIN_CORRECTIONS = {
    '18-ledger': [
      [/鱼子炸酱面|于子炸酱面|余子炸酱面|渔子炸酱面/g, '鱼籽炸酱面'],
      [/三仙豆皮|山鲜豆皮/g, '三鲜豆皮'],
      [/糊米就|胡米酒|湖米酒/g, '糊米酒'],
      [/算梅汤|酸没汤/g, '酸梅汤'],
      [/鲜肉浑炖|鲜肉混炖/g, '鲜肉馄饨'],
      [/手工减面|手工简面/g, '手工碱面'],
      [/(\d+|[一二两三四五六七八九十百]+)\s*(?:万|晚|完)\s*(鱼籽炸酱面|热干面|炸酱面|豆皮|馄饨|面)/g, '$1碗$2'],
      [/(\d+|[一二两三四五六七八九十百]+)\s*(?:斤|今|金)\s*(面条|五花肉|猪油|肉|葱|菜)/g, '$1斤$2'],
      [/冲花|葱华/g, '葱花'],
      [/近货|进或/g, '进货'],
      [/麦了|买出了/g, '卖了'],
    ],
    '23-heritage': [
      [/八公房子|巴功房子|巴公房子/g, '巴公房子'],
      [/黎黄皮路|李黄陂路|黎黄坡路/g, '黎黄陂路'],
      [/平和打包场|平和大包厂/g, '平和打包厂'],
      [/江汉官|江汉馆/g, '江汉关'],
      [/咸安房|闲安坊/g, '咸安坊'],
      [/保元李|宝元里/g, '保元里'],
      [/詹天友|占天佑/g, '詹天佑'],
      [/宋庆林/g, '宋庆龄'],
    ],
    '32-bagong': [
      [/八公房子|巴功房子|八公邸/g, '巴公房子'],
      [/黎黄皮路|李黄陂路/g, '黎黄陂路'],
      [/平和打包场|平和大包厂/g, '平和打包厂'],
      [/江汉官/g, '江汉关'],
      [/大自路|大致路/g, '大智路'],
      [/转前太|专前台/g, '转前台'],
    ],
    '17-order': [
      [/鱼子炸酱面|于子炸酱面|余子炸酱面/g, '鱼籽炸酱面'],
      [/不要冲|免冲/g, '不要葱'],
      [/少拉|免拉|微拉|中拉/g, function (m) { return m.replace('拉', '辣'); }],
      [/糖食|躺食/g, '堂食'],
      [/三仙豆皮/g, '三鲜豆皮'],
    ],
    '33-capsule': [
      [/时间交囊|时间胶南/g, '时间胶囊'],
      [/马可印|麦克印/g, 'Mark印'],
    ],
    '34-cafe': [
      [/开始陪训/g, '开始培训'],
      [/上港打卡|尚岗打卡|商港打卡/g, '上岗打卡'],
      [/查看今日排班|查看今天排班/g, '查看今日排班'],
      [/暂停修息|暂停休息/g, '暂停休息'],
      [/继续上港|继续尚岗/g, '继续上岗'],
      [/下港结算|夏岗结算|下岗结酸/g, '下岗结算'],
      [/查看公司|查看公时|查工时/g, '查看工时'],
      [/朗读排班|朗读班次/g, '朗读排班'],
      [/朗读及时|朗读记时/g, '朗读计时'],
    ],
  };

  function createVoiceClient(options) {
    var defaultDomain = (options && options.defaultDomain) || '';
    var defaultLang = (options && options.defaultLang) || 'zh';
    var status = {
      ok: true,
      enabled: false,
      tts: false,
      asr: false,
      mode: 'standalone-local',
      offlineClips: 0,
    };
    var statusPromise = null;
    var manifestPromise = null;
    var manifestItems = null;
    var listeners = [];
    var currentPlayback = null;
    var sharedAudio = null;
    var activeRecorder = null;

    var WIDE = /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
    var HARD = /[。！？!?；;\n]/;
    var CLOSER = /[”’」』）)\]"']/;
    var CHUNK_MAX = [10, 36, 70];

    function readByok() {
      try {
        if (typeof sessionStorage === 'undefined') return {};
        var raw = sessionStorage.getItem(BYOK_STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    }

    function writeByok(cfg) {
      try {
        if (typeof sessionStorage === 'undefined') return;
        if (!cfg || (!cfg.asrKey && !cfg.ttsKey)) {
          sessionStorage.removeItem(BYOK_STORAGE_KEY);
        } else {
          sessionStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
        }
      } catch (e) {}
    }

    function byokHeaders() {
      var cfg = readByok();
      var h = {};
      if (cfg.asrKey) {
        h['X-Voice-Asr-Key'] = cfg.asrKey;
        if (cfg.asrPreset) h['X-Voice-Asr-Preset'] = cfg.asrPreset;
        if (cfg.asrBase) h['X-Voice-Asr-Base'] = cfg.asrBase;
        if (cfg.asrModel) h['X-Voice-Asr-Model'] = cfg.asrModel;
      }
      if (cfg.ttsKey) {
        h['X-Voice-Tts-Key'] = cfg.ttsKey;
        if (cfg.ttsProvider) h['X-Voice-Tts-Provider'] = cfg.ttsProvider;
      }
      return h;
    }

    function notifyStatus() {
      for (var i = 0; i < listeners.length; i++) {
        try {
          listeners[i](status);
        } catch (e) {}
      }
    }

    function loadManifest() {
      if (manifestPromise) return manifestPromise;
      if (typeof window === 'undefined' || typeof fetch !== 'function' || typeof Audio === 'undefined') {
        manifestPromise = Promise.resolve(null);
        return manifestPromise;
      }
      manifestPromise = fetch('audio/manifest.json', { method: 'GET', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.items && typeof data.items === 'object') {
            manifestItems = data.items;
            status.offlineClips = Number(data.count || Object.keys(data.items).length);
            notifyStatus();
          }
          return manifestItems;
        })
        .catch(function () { return null; });
      return manifestPromise;
    }

    function refreshStatus() {
      if (typeof fetch !== 'function') return Promise.resolve(status);
      return loadManifest().then(function () {
        return fetch('api/voice/status', { method: 'GET', cache: 'no-store', headers: byokHeaders() })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (data) {
              status = {
                ok: true,
                enabled: Boolean(data.enabled),
                tts: Boolean(data.tts),
                asr: Boolean(data.asr),
                mode: data.mode || 'standalone-local',
                offlineClips: status.offlineClips,
              };
              notifyStatus();
            }
            return status;
          })
          .catch(function () { return status; });
      });
    }

    function ensureStatus() {
      if (!statusPromise) statusPromise = refreshStatus();
      return statusPromise;
    }

    function cleanSpeechText(md) {
      return String(md == null ? '' : md)
        .replace(/```[\s\S]*?(```|$)/g, '\n')
        .replace(/\[\[card:?[\w-]*\]\]/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
        .replace(/[\uD83C-\uDBFF\uDC00-\uDFFF]+/g, '')
        .replace(/\s*(?:→|->|=>)\s*/g, ', ')
        .replace(/(\d)\s*[~～]\s*(\d)/g, '$1-$2')
        .replace(/^\s*[-*•]\s+/gm, '')
        .replace(/[*#>`_~|]/g, '')
        .replace(/\n{2,}/g, '\n')
        .trim();
    }

    function normalizeManifestKey(text) {
      return cleanSpeechText(text).replace(/[\s，。！？、,.!?;；:"'“”‘’（）()]/g, '').toLowerCase();
    }

    function lookupOfflineClip(text, lang) {
      if (!manifestItems) return '';
      var cleaned = cleanSpeechText(text);
      var norm = normalizeManifestKey(text);
      var candidates = [
        lang + '|' + cleaned,
        lang + '|' + norm,
        'zh|' + cleaned,
        'zh|' + norm,
        'en|' + cleaned,
        'en|' + norm,
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (manifestItems[candidates[i]]) return manifestItems[candidates[i]];
      }
      return '';
    }

    function speechWeight(s) {
      var w = 0;
      for (var i = 0; i < s.length; i++) w += WIDE.test(s[i]) ? 1 : 0.5;
      return w;
    }

    function softCut(cur) {
      for (var i = cur.length - 1; i > 0; i--) {
        var ch = cur[i];
        if ('，、：'.indexOf(ch) >= 0) return i;
        if ((ch === ',' || ch === ':') && cur[i + 1] === ' ') return i;
      }
      return -1;
    }

    function splitChunks(rawText) {
      var text = cleanSpeechText(rawText);
      var done = [];
      var cur = '';
      function push(s) {
        var t = s.trim();
        if (/[A-Za-z0-9\u4e00-\u9fff]/.test(t)) done.push(t);
      }
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        var next = text[i + 1];
        cur += ch;
        var end = false;
        if (HARD.test(ch)) end = !(next && CLOSER.test(next));
        else if (CLOSER.test(ch)) end = /[。！？!?.][”’」』）)\]"']*$/.test(cur.slice(0, -1)) && !(next && CLOSER.test(next));
        else if (ch === '.') end = next !== undefined && /\s/.test(next) && !/(?:^|[\s(（])\d{1,2}\.$/.test(cur);
        if (end) {
          push(cur);
          cur = '';
          continue;
        }
        var limit = CHUNK_MAX[Math.min(done.length, 2)];
        var w = speechWeight(cur);
        if (w < limit) continue;
        var cut = softCut(cur);
        if (cut < 0 && w >= CHUNK_MAX[2] * 1.6) cut = cur.lastIndexOf(' ', cur.length - 2);
        if (cut > 0 && speechWeight(cur.slice(0, cut + 1)) >= (done.length ? 10 : 4)) {
          push(cur.slice(0, cut + 1));
          cur = cur.slice(cut + 1);
        }
      }
      push(cur);
      return done;
    }

    function detectLang(text, hint) {
      if (hint === 'zh' || hint === 'en') return hint;
      var cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
      var latin = (text.match(/[a-zA-Z]/g) || []).length;
      return latin > cjk * 2 ? 'en' : 'zh';
    }

    function correctTranscript(raw, domain) {
      var out = String(raw || '').trim();
      var rules = DOMAIN_CORRECTIONS[domain || defaultDomain] || [];
      for (var i = 0; i < rules.length; i++) {
        out = out.replace(rules[i][0], rules[i][1]);
      }
      return out;
    }

    function pickPreferredVoice(targetLang) {
      var voices = (global.speechSynthesis && global.speechSynthesis.getVoices && global.speechSynthesis.getVoices()) || [];
      var prefix = targetLang.slice(0, 2).toLowerCase();
      var preferred =
        prefix === 'en'
          ? ['Samantha', 'Daniel', 'Ava', 'Allison', 'Natural', 'Aria', 'Jenny']
          : ['Tingting', 'Ting-Ting', 'Xiaoxiao', 'Yunxi', 'Mei-Jia', 'Sinji', 'Siri'];
      for (var i = 0; i < preferred.length; i++) {
        var hit = voices.find(function (v) {
          return v.lang && v.lang.toLowerCase().indexOf(prefix) === 0 && v.name && v.name.indexOf(preferred[i]) >= 0;
        });
        if (hit) return hit;
      }
      return (
        voices.find(function (v) { return v.localService && v.lang && v.lang.toLowerCase().indexOf(prefix) === 0; }) ||
        voices.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf(prefix) === 0; }) ||
        null
      );
    }

    function browserSpeak(text, opts) {
      opts = opts || {};
      if (!('speechSynthesis' in global)) {
        if (opts.onError) opts.onError(new Error('浏览器不支持语音播报'));
        return false;
      }
      try {
        global.speechSynthesis.cancel();
        var plain = cleanSpeechText(text);
        if (!plain) {
          if (opts.onEnd) opts.onEnd();
          return true;
        }
        var targetLang = detectLang(plain, opts.lang || defaultLang) === 'en' ? 'en-US' : 'zh-CN';
        var utter = new SpeechSynthesisUtterance(plain);
        utter.lang = targetLang;
        utter.rate = Math.max(0.6, Math.min(1.6, Number(opts.rate) || 1));
        var match = pickPreferredVoice(targetLang);
        if (match) utter.voice = match;
        utter.onstart = function () { if (opts.onStart) opts.onStart(); };
        utter.onend = function () { if (opts.onEnd) opts.onEnd(); };
        utter.onerror = function (e) { if (opts.onError) opts.onError(e); };
        if (opts.onStart) opts.onStart();
        global.speechSynthesis.speak(utter);
        return true;
      } catch (err) {
        if (opts.onError) opts.onError(err);
        return false;
      }
    }

    function stop() {
      if (currentPlayback) {
        currentPlayback.cancelled = true;
        currentPlayback.abort.abort();
        for (var i = 0; i < currentPlayback.urls.length; i++) {
          try { URL.revokeObjectURL(currentPlayback.urls[i]); } catch (e) {}
        }
        currentPlayback = null;
      }
      if (sharedAudio) {
        try {
          sharedAudio.pause();
          sharedAudio.removeAttribute('src');
          sharedAudio.load();
        } catch (e) {}
      }
      if ('speechSynthesis' in global) {
        try { global.speechSynthesis.cancel(); } catch (e) {}
      }
    }

    function pause() {
      if (currentPlayback && sharedAudio && !sharedAudio.paused) {
        sharedAudio.pause();
        return true;
      }
      if ('speechSynthesis' in global && global.speechSynthesis.speaking) {
        global.speechSynthesis.pause();
        return true;
      }
      return false;
    }

    function resume() {
      if (currentPlayback && sharedAudio && sharedAudio.paused) {
        sharedAudio.play().catch(function () {});
        return true;
      }
      if ('speechSynthesis' in global && global.speechSynthesis.paused) {
        global.speechSynthesis.resume();
        return true;
      }
      return false;
    }

    async function speak(text, opts) {
      opts = opts || {};
      stop();
      await ensureStatus();

      var resolvedLang = detectLang(cleanSpeechText(text), opts.lang || defaultLang);
      var wholeClip = typeof Audio !== 'undefined' ? lookupOfflineClip(text, resolvedLang) : '';
      var chunks = wholeClip ? [cleanSpeechText(text)] : splitChunks(text);
      if (!chunks.length) {
        if (opts.onEnd) opts.onEnd();
        return true;
      }

      var chunkUrls = chunks.map(function (c) {
        return wholeClip ? wholeClip : lookupOfflineClip(c, resolvedLang);
      });
      var canPlayOfflineAll = typeof Audio !== 'undefined' && chunkUrls.every(Boolean);
      if (!canPlayOfflineAll && (!status.tts || typeof Audio === 'undefined')) {
        return browserSpeak(text, opts);
      }

      var rateNum = Number(opts.rate) || 1;
      var doubaoRate = Math.round(Math.max(-50, Math.min(100, (rateNum - 1) * 100)));
      var pb = { cancelled: false, abort: new AbortController(), urls: [], cache: {} };
      currentPlayback = pb;
      if (!sharedAudio) sharedAudio = new Audio();

      function fetchChunk(idx) {
        if (pb.cache[idx]) return pb.cache[idx];
        var offlineUrl = chunkUrls[idx];
        if (offlineUrl) {
          var op = Promise.resolve({ url: offlineUrl });
          pb.cache[idx] = op;
          return op;
        }
        var headers = Object.assign({ 'Content-Type': 'application/json' }, byokHeaders());
        var p = fetch('api/voice/tts', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({
            text: chunks[idx],
            lang: resolvedLang,
            role: opts.role || '',
            rate: doubaoRate,
          }),
          signal: pb.abort.signal,
        })
          .then(function (r) {
            if (!r.ok) throw new Error('TTS HTTP ' + r.status);
            return r.blob();
          })
          .then(function (blob) {
            var url = URL.createObjectURL(blob);
            pb.urls.push(url);
            return { url: url };
          });
        pb.cache[idx] = p;
        return p;
      }

      try {
        if (opts.onStart) opts.onStart();
        for (var i = 0; i < chunks.length; i++) {
          if (pb.cancelled || currentPlayback !== pb) return false;
          for (var j = i; j < Math.min(chunks.length, i + 3); j++) {
            fetchChunk(j).catch(function () {});
          }
          var item = await fetchChunk(i);
          if (pb.cancelled || currentPlayback !== pb) return false;
          await new Promise(function (resolve, reject) {
            sharedAudio.onended = resolve;
            sharedAudio.onerror = function () { reject(new Error('Audio playback failed')); };
            sharedAudio.src = item.url;
            sharedAudio.play().catch(reject);
          });
        }
        if (currentPlayback === pb && !pb.cancelled) {
          currentPlayback = null;
          if (opts.onEnd) opts.onEnd();
        }
        return true;
      } catch (err) {
        if (pb.cancelled || (err && err.name === 'AbortError')) return false;
        stop();
        return browserSpeak(chunks.join(' '), opts);
      }
    }

    function pickRecorderMime() {
      if (typeof MediaRecorder === 'undefined') return '';
      var candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      for (var i = 0; i < candidates.length; i++) {
        if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
      }
      return '';
    }

    function fallbackSpeechRec(opts) {
      var SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!SpeechRec) {
        if (opts.onError) opts.onError('当前浏览器不支持麦克风识别，可直接输入、点样例或点右下角“语音设置”填入语音密钥');
        return null;
      }
      var rec = new SpeechRec();
      rec.lang = opts.lang === 'en' ? 'en-US' : 'zh-CN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onstart = function () { if (opts.onState) opts.onState('listening', '正在聆听…（浏览器实时识别）'); };
      rec.onresult = function (ev) {
        var txt = '';
        for (var i = 0; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
        var cleaned = correctTranscript(txt, opts.domain);
        var isFinal = Boolean(ev.results[ev.results.length - 1] && ev.results[ev.results.length - 1].isFinal);
        if (cleaned && opts.onResult) opts.onResult(cleaned, { final: isFinal });
      };
      rec.onerror = function (ev) {
        if (!opts.onError) return;
        if (ev && ev.error === 'network') {
          opts.onError('当前浏览器默认语音通道网络受限（Chrome 国内常见），可改用 Safari / Edge 免费识别，或点右下角“语音设置”填入语音密钥');
        } else {
          opts.onError('语音识别提示：' + ((ev && ev.error) || '麦克风不可用'));
        }
      };
      rec.onend = function () {
        if (opts.onState) opts.onState('idle', '');
        if (opts.onEnd) opts.onEnd();
      };
      try {
        rec.start();
      } catch (e) {
        if (opts.onError) opts.onError('麦克风启动中，请稍候重试');
        return null;
      }
      return {
        stop: function () {
          try { rec.stop(); } catch (e) {}
        },
      };
    }

    async function startListening(opts) {
      opts = opts || {};
      var lang = opts.lang || defaultLang;
      var domain = opts.domain || defaultDomain;
      var prompt = opts.prompt || '';
      var silenceMs = opts.silenceMs || 1400;
      var maxMs = opts.maxMs || 25000;

      stop();
      if (activeRecorder) {
        activeRecorder.stop();
        return activeRecorder;
      }
      await ensureStatus();
      var canRecord =
        status.asr &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
        typeof MediaRecorder !== 'undefined';

      if (!canRecord) {
        return fallbackSpeechRec({
          lang: lang,
          domain: domain,
          onState: opts.onState,
          onResult: opts.onResult,
          onError: opts.onError,
          onEnd: opts.onEnd,
        });
      }

      var stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e) {
        if (opts.onError) opts.onError('未取得麦克风权限，请允许浏览器访问麦克风或改用文本输入');
        if (opts.onState) opts.onState('idle', '');
        if (opts.onEnd) opts.onEnd();
        return null;
      }

      var mimeType = pickRecorderMime();
      var recorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);
      } catch (e) {
        recorder = new MediaRecorder(stream);
      }

      var chunks = [];
      var startedAt = Date.now();
      var stopped = false;
      var maxTimer = null;
      var vadRaf = null;
      var audioCtx = null;

      function cleanupAudio() {
        if (maxTimer) clearTimeout(maxTimer);
        if (vadRaf) cancelAnimationFrame(vadRaf);
        if (audioCtx) {
          audioCtx.close().catch(function () {});
          audioCtx = null;
        }
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (activeRecorder === handle) activeRecorder = null;
      }

      function stopRec() {
        if (stopped) return;
        stopped = true;
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch (e) {
          cleanupAudio();
          if (opts.onState) opts.onState('idle', '');
          if (opts.onEnd) opts.onEnd();
        }
      }

      var handle = { stop: stopRec };
      activeRecorder = handle;

      recorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async function () {
        var durationMs = Date.now() - startedAt;
        cleanupAudio();
        var blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
        if (durationMs < 280 || blob.size < 400) {
          if (opts.onError) opts.onError('说话时间太短，请再试一次');
          if (opts.onState) opts.onState('idle', '');
          if (opts.onEnd) opts.onEnd();
          return;
        }
        if (opts.onState) opts.onState('transcribing', '正在高速转写…');
        try {
          var qs = new URLSearchParams();
          if (domain) qs.set('domain', domain);
          if (lang) qs.set('lang', lang);
          if (prompt) qs.set('prompt', prompt);
          var headers = Object.assign({ 'Content-Type': blob.type || 'audio/webm' }, byokHeaders());
          var r = await fetch('api/voice/asr?' + qs.toString(), {
            method: 'POST',
            headers: headers,
            body: blob,
          });
          var data = await r.json().catch(function () { return {}; });
          if (!r.ok || !data.ok) throw new Error(data.error || ('ASR HTTP ' + r.status));
          var text = correctTranscript(String(data.text || '').trim(), domain);
          if (!text) {
            if (opts.onError) opts.onError('没有听清内容，请再说一遍');
          } else if (opts.onResult) {
            opts.onResult(text, { final: true, latencyMs: data.latencyMs, model: data.model });
          }
        } catch (err) {
          if (opts.onError) opts.onError('语音识别失败：' + ((err && err.message) || '请改用文本或样例'));
        } finally {
          if (opts.onState) opts.onState('idle', '');
          if (opts.onEnd) opts.onEnd();
        }
      };

      var AC = global.AudioContext || global.webkitAudioContext;
      if (opts.vad !== false && AC) {
        try {
          audioCtx = new AC();
          var src = audioCtx.createMediaStreamSource(stream);
          var analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          src.connect(analyser);
          var buf = new Float32Array(analyser.fftSize);
          var heardSpeech = false;
          var lastVoiceAt = Date.now();
          var monitor = function () {
            if (stopped) return;
            analyser.getFloatTimeDomainData(buf);
            var sum = 0;
            for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
            var rms = Math.sqrt(sum / buf.length);
            var now = Date.now();
            if (rms > 0.018) {
              heardSpeech = true;
              lastVoiceAt = now;
            } else if (heardSpeech && now - lastVoiceAt > silenceMs && now - startedAt > 900) {
              stopRec();
              return;
            }
            vadRaf = requestAnimationFrame(monitor);
          };
          vadRaf = requestAnimationFrame(monitor);
        } catch (e) {}
      }

      maxTimer = setTimeout(stopRec, maxMs);
      recorder.start(250);
      if (opts.onState) opts.onState('listening', '正在聆听…说完自动识别（再点可提前结束）');
      return handle;
    }

    function mountSettingsWidget() {
      if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return;
      if (document.getElementById('saigVoiceFab')) return;

      var style = document.createElement('style');
      style.textContent =
        '.saig-voice-fab{position:fixed;right:14px;bottom:14px;z-index:9990;padding:6px 11px;border-radius:999px;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.92);color:#222;font-size:12px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.1);backdrop-filter:blur(6px)}' +
        '.saig-voice-fab:hover{background:#fff}' +
        '.saig-voice-modal{position:fixed;inset:0;z-index:9995;background:rgba(0,0,0,.35);display:none;align-items:center;justify-content:center;padding:16px}' +
        '.saig-voice-modal.open{display:flex}' +
        '.saig-voice-card{width:100%;max-width:420px;background:#fff;color:#222;border-radius:12px;padding:18px;box-shadow:0 12px 32px rgba(0,0,0,.22);font-size:13px;line-height:1.5}' +
        '.saig-voice-card h4{margin:0 0 8px;font-size:15px}' +
        '.saig-voice-card label{display:block;margin:10px 0 4px;font-weight:600;font-size:12px}' +
        '.saig-voice-card input,.saig-voice-card select{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #d0d5dd;border-radius:6px;font-size:12px}' +
        '.saig-voice-row{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}' +
        '.saig-voice-btn{padding:6px 12px;border-radius:6px;border:1px solid #d0d5dd;background:#f8f9fa;color:#222;font-size:12px;cursor:pointer}' +
        '.saig-voice-btn.primary{background:#1f4e78;color:#fff;border-color:#1f4e78}' +
        '.saig-voice-stat{background:#f4f6f8;border-radius:8px;padding:8px 10px;font-size:12px;color:#444;margin-bottom:8px}';
      if (document.head) document.head.appendChild(style);

      var fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'saigVoiceFab';
      fab.className = 'saig-voice-fab';
      fab.textContent = '语音设置';

      var modal = document.createElement('div');
      modal.className = 'saig-voice-modal';
      modal.innerHTML =
        '<div class="saig-voice-card" role="dialog" aria-modal="true" aria-label="语音引擎设置">' +
        '<h4>语音引擎设置（零依赖 · 密钥仅存当前标签页内存）</h4>' +
        '<div class="saig-voice-stat" id="saigVoiceStatText">检测中…</div>' +
        '<label for="saigAsrPreset">语音识别服务（选填，留空则用离线包与浏览器语音）</label>' +
        '<select id="saigAsrPreset">' +
        '<option value="siliconflow">硅基流动 SenseVoice（国内直连）</option>' +
        '<option value="openai">OpenAI Transcribe（gpt-4o-mini-transcribe）</option>' +
        '<option value="groq">Groq Whisper（whisper-large-v3-turbo）</option>' +
        '<option value="custom">自定义 OpenAI 兼容接口</option>' +
        '</select>' +
        '<label for="saigAsrKey">识别 API Key（仅存于本标签页 sessionStorage，关闭即清）</label>' +
        '<input id="saigAsrKey" type="password" placeholder="选填：填入你自己的 API Key 可启用云端高精转写" autocomplete="off" />' +
        '<div id="saigCustomAsrWrap" style="display:none">' +
        '<label for="saigAsrBase">自定义 Base URL</label>' +
        '<input id="saigAsrBase" type="text" placeholder="例如本机或自建接口地址" />' +
        '<label for="saigAsrModel">自定义模型名</label>' +
        '<input id="saigAsrModel" type="text" placeholder="例如 whisper-1" />' +
        '</div>' +
        '<label for="saigTtsProvider">在线朗读合成（选填，未填时自动使用内置真人离线音频包）</label>' +
        '<select id="saigTtsProvider">' +
        '<option value="doubao">豆包语音 2.0（DOUBAO_SPEECH_KEY）</option>' +
        '<option value="minimax">MiniMax（MINIMAX_API_KEY）</option>' +
        '</select>' +
        '<label for="saigTtsKey">朗读 API Key（选填）</label>' +
        '<input id="saigTtsKey" type="password" placeholder="选填：用于未预置句子的实时在线合成" autocomplete="off" />' +
        '<div class="saig-voice-row">' +
        '<button type="button" class="saig-voice-btn" id="saigVoiceTestBtn">试听语音</button>' +
        '<button type="button" class="saig-voice-btn" id="saigVoiceClearBtn">清空密钥</button>' +
        '<button type="button" class="saig-voice-btn" id="saigVoiceCloseBtn">关闭</button>' +
        '<button type="button" class="saig-voice-btn primary" id="saigVoiceSaveBtn">保存并生效</button>' +
        '</div></div>';

      document.body.appendChild(fab);
      document.body.appendChild(modal);

      var presetEl = modal.querySelector('#saigAsrPreset');
      var asrKeyEl = modal.querySelector('#saigAsrKey');
      var asrBaseEl = modal.querySelector('#saigAsrBase');
      var asrModelEl = modal.querySelector('#saigAsrModel');
      var customWrap = modal.querySelector('#saigCustomAsrWrap');
      var ttsProvEl = modal.querySelector('#saigTtsProvider');
      var ttsKeyEl = modal.querySelector('#saigTtsKey');
      var statEl = modal.querySelector('#saigVoiceStatText');

      function updateStat() {
        var clips = status.offlineClips || 0;
        var ttsLabel = clips > 0 ? '已内置 ' + clips + ' 条离线真人语音' : '浏览器本地朗读';
        var asrLabel = status.asr ? '云端高精识别（' + status.mode + '）' : '浏览器实时识别 + 领域纠错';
        statEl.textContent = '朗读：' + ttsLabel + (status.tts ? ' + 在线合成' : '') + ' ｜ 识别：' + asrLabel;
      }

      presetEl.addEventListener('change', function () {
        customWrap.style.display = presetEl.value === 'custom' ? 'block' : 'none';
      });

      fab.addEventListener('click', async function () {
        var cfg = readByok();
        presetEl.value = cfg.asrPreset || 'siliconflow';
        asrKeyEl.value = cfg.asrKey || '';
        asrBaseEl.value = cfg.asrBase || '';
        asrModelEl.value = cfg.asrModel || '';
        ttsProvEl.value = cfg.ttsProvider || 'doubao';
        ttsKeyEl.value = cfg.ttsKey || '';
        customWrap.style.display = presetEl.value === 'custom' ? 'block' : 'none';
        await refreshStatus();
        updateStat();
        modal.classList.add('open');
      });

      modal.querySelector('#saigVoiceCloseBtn').addEventListener('click', function () { modal.classList.remove('open'); });
      modal.addEventListener('click', function (e) { if (e.target === modal) modal.classList.remove('open'); });

      modal.querySelector('#saigVoiceClearBtn').addEventListener('click', async function () {
        writeByok(null);
        asrKeyEl.value = '';
        ttsKeyEl.value = '';
        await refreshStatus();
        updateStat();
      });

      modal.querySelector('#saigVoiceSaveBtn').addEventListener('click', async function () {
        writeByok({
          asrPreset: presetEl.value,
          asrKey: asrKeyEl.value.trim(),
          asrBase: asrBaseEl.value.trim(),
          asrModel: asrModelEl.value.trim(),
          ttsProvider: ttsProvEl.value,
          ttsKey: ttsKeyEl.value.trim(),
        });
        await refreshStatus();
        updateStat();
        modal.classList.remove('open');
      });

      modal.querySelector('#saigVoiceTestBtn').addEventListener('click', function () {
        speak('语音引擎测试正常，现在可以开始使用。', { lang: 'zh' });
      });
    }

    ensureStatus();
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
        document.addEventListener('DOMContentLoaded', mountSettingsWidget, { once: true });
      } else {
        mountSettingsWidget();
      }
    }

    return {
      getStatus: function () { return status; },
      ensureStatus: ensureStatus,
      refreshStatus: refreshStatus,
      onStatusChange: function (cb) {
        listeners.push(cb);
        cb(status);
        return function () {
          listeners = listeners.filter(function (fn) { return fn !== cb; });
        };
      },
      speak: speak,
      stop: stop,
      pause: pause,
      resume: resume,
      startListening: startListening,
      correctTranscript: correctTranscript,
      isListening: function () { return Boolean(activeRecorder); },
      splitChunks: splitChunks,
    };
  }

  global.createSAIGVoiceClient = createVoiceClient;
  global.SAIGVoice = createVoiceClient();
})(window);
