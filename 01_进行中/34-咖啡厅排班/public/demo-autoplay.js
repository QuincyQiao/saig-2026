/* SAIG 2026 统一可视化自动演示引擎 v2（纯本地零外链 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  if (params.get('demo') !== '1' || params.has('embed')) return;
  if (window.__SAIG_DEMO_LOADED__) return;
  window.__SAIG_DEMO_LOADED__ = true;

  const DEFAULT_SPEED = 0.6;
  const MIN_SPEED = 0.25;
  const MAX_SPEED = 2.0;
  const SPEED_PRESETS = [0.3, 0.45, 0.6, 0.8, 1.0, 1.3, 1.6, 2.0];
  const STEP_HOLD_MS = 1100;

  function readParam(name) {
    try {
      const q = new URLSearchParams(window.location.search || '');
      if (q.has(name)) return q.get(name);
      const h = window.location.hash || '';
      const idx = h.indexOf('?');
      const raw = idx >= 0 ? h.slice(idx + 1) : (h.startsWith('#') ? h.slice(1) : h);
      if (raw.includes('=')) {
        const hq = new URLSearchParams(raw);
        if (hq.has(name)) return hq.get(name);
      }
    } catch {}
    return null;
  }

  function clampSpeed(v) {
    const num = Number(v);
    if (!Number.isFinite(num) || num <= 0) return DEFAULT_SPEED;
    const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, num));
    return Math.round(clamped * 100) / 100;
  }

  function formatSpeed(v) {
    const r = Math.round(v * 100) / 100;
    return (Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '')) + 'x';
  }

  function readInitialSpeed() {
    const fromUrl = readParam('speed');
    if (fromUrl !== null && fromUrl !== '') return clampSpeed(fromUrl);
    try {
      const saved = window.localStorage.getItem('saig_demo_speed');
      if (saved !== null && saved !== '') return clampSpeed(saved);
    } catch {}
    return DEFAULT_SPEED;
  }

  function readInitialBool(key, paramName, fallback = false) {
    const fromUrl = paramName ? readParam(paramName) : null;
    if (fromUrl === '1' || fromUrl === 'true') return true;
    if (fromUrl === '0' || fromUrl === 'false') return false;
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === '1' || saved === 'top') return true;
      if (saved === '0' || saved === 'bottom') return false;
    } catch {}
    return fallback;
  }

  function isRedlineStep(step) {
    if (!step) return false;
    if (step.redline === true) return true;
    const txt = (step.tag || '') + ' ' + (step.caption || '');
    return /红线|硬拦截|403|422|409|非商用|不编造|证件|套话拦截|极限词|禁发/.test(txt);
  }

  function shortLabel(step) {
    if (step.short) return step.short;
    const raw = String(step.tag || '步骤')
      .replace(/^\d+分(?:\+\d+分|\+红线)?\s*[·•·\-]?\s*/, '')
      .replace(/^红线[：:·•\s]*/, '红线·')
      .trim();
    return raw.length > 10 ? raw.slice(0, 9) + '…' : raw;
  }

  function createEngine(config) {
    const steps = config.steps || [];
    const redlineIdx = steps.findIndex((s) => isRedlineStep(s));
    let runId = 0;
    let running = false;
    let paused = false;
    let finished = false;
    let voiceOn = readInitialBool('saig_demo_voice', 'voice', false);
    let topDock = readInitialBool('saig_demo_dock', 'dock', false);
    let compactBar = false;
    let manualMode = readParam('manual') === '1';
    let waitingManual = false;
    let inPostHold = false;
    let fastForwarding = false;
    let forceSkipStep = false;
    let skipHoldForIndex = -1;
    let speed = readInitialSpeed();
    let currentIndex = -1;
    let activeWaitWaker = null;

    let dockEl, launchBtn, manualLaunchBtn, redlineLaunchBtn;
    let barEl, stepPill, tagEl, titleEl, captionEl, hintEl, summaryEl, chaptersEl, progressEl;
    let modeBtn, voiceBtn, dockBtn, compactBtn, redlineBtn, slowerBtn, speedRange, speedValBtn, fasterBtn;
    let prevBtn, pauseBtn, nextBtn, replayBtn, stopBtn, spotEl, cursorEl;

    function speakText(txt) {
      if (!voiceOn || !('speechSynthesis' in window) || !txt) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt);
        u.lang = 'zh-CN';
        u.rate = Math.max(0.65, Math.min(1.45, speed * 1.15));
        window.speechSynthesis.speak(u);
      } catch {}
    }

    function stopSpeech() {
      try {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      } catch {}
    }

    function wakeWaiter() {
      if (activeWaitWaker) {
        const fn = activeWaitWaker;
        activeWaitWaker = null;
        fn(true);
      }
    }

    function sleepWakeable(ms) {
      return new Promise((resolve) => {
        let settled = false;
        let timer = null;
        function done(wokenEarly) {
          if (settled) return;
          settled = true;
          if (timer !== null) clearTimeout(timer);
          if (activeWaitWaker === onWake) activeWaitWaker = null;
          resolve(Boolean(wokenEarly));
        }
        function onWake() {
          done(true);
        }
        activeWaitWaker = onWake;
        timer = setTimeout(() => done(false), Math.max(0, ms));
      });
    }

    function syncBodyPadding() {
      if (!document.body) return;
      const active = Boolean(barEl && !barEl.hidden);
      document.body.classList.toggle('saig-demo-active', active);
      document.body.classList.toggle('saig-demo-top-dock', active && topDock);
      document.body.classList.toggle('saig-demo-compact', active && compactBar);
    }

    function updateSpeedUI() {
      if (speedRange) speedRange.value = String(speed);
      if (speedValBtn) speedValBtn.textContent = formatSpeed(speed);
    }

    function setSpeed(nextVal) {
      speed = clampSpeed(nextVal);
      try {
        window.localStorage.setItem('saig_demo_speed', String(speed));
      } catch {}
      updateSpeedUI();
      wakeWaiter();
    }

    function stepSpeed(dir) {
      const eps = 0.015;
      if (dir < 0) {
        for (let i = SPEED_PRESETS.length - 1; i >= 0; i--) {
          if (SPEED_PRESETS[i] < speed - eps) {
            setSpeed(SPEED_PRESETS[i]);
            return;
          }
        }
        setSpeed(MIN_SPEED);
      } else {
        for (let i = 0; i < SPEED_PRESETS.length; i++) {
          if (SPEED_PRESETS[i] > speed + eps) {
            setSpeed(SPEED_PRESETS[i]);
            return;
          }
        }
        setSpeed(MAX_SPEED);
      }
    }

    function updateVoiceUI() {
      if (!voiceBtn) return;
      voiceBtn.textContent = voiceOn ? '语音' : '静音';
      voiceBtn.classList.toggle('on', voiceOn);
      voiceBtn.title = voiceOn ? '点击关闭本地语音解说（快捷键 V）' : '点击开启本地语音解说（快捷键 V）';
    }

    function toggleVoice() {
      voiceOn = !voiceOn;
      try {
        window.localStorage.setItem('saig_demo_voice', voiceOn ? '1' : '0');
      } catch {}
      updateVoiceUI();
      if (voiceOn && running && captionEl && captionEl.textContent) {
        speakText(captionEl.textContent);
      } else if (!voiceOn) {
        stopSpeech();
      }
    }

    function updateDockUI() {
      if (barEl) barEl.classList.toggle('dock-top', topDock);
      if (dockBtn) {
        dockBtn.textContent = topDock ? '置底' : '置顶';
        dockBtn.classList.toggle('on', topDock);
        dockBtn.title = topDock ? '控制台当前在顶部，点击切回底部（快捷键 T）' : '遮挡下方内容时可一键置顶（快捷键 T）';
      }
      syncBodyPadding();
    }

    function toggleDock() {
      topDock = !topDock;
      try {
        window.localStorage.setItem('saig_demo_dock', topDock ? 'top' : 'bottom');
      } catch {}
      updateDockUI();
    }

    function updateCompactUI() {
      if (barEl) barEl.classList.toggle('compact', compactBar);
      if (compactBtn) {
        compactBtn.textContent = compactBar ? '▴ 展开' : '▾ 精简';
        compactBtn.classList.toggle('on', compactBar);
        compactBtn.title = compactBar ? '展开完整步骤条（快捷键 C）' : '折叠为单行迷你条（快捷键 C）';
      }
      syncBodyPadding();
    }

    function toggleCompact() {
      compactBar = !compactBar;
      updateCompactUI();
    }

    function updateModeUI() {
      if (!modeBtn) return;
      modeBtn.textContent = manualMode ? '手动翻页' : '自动中';
      modeBtn.classList.toggle('on', manualMode);
      modeBtn.title = manualMode
        ? '当前为手动翻页：每步完成后停住等待，点击可切换自动播放（快捷键 M）'
        : '当前为自动播放：按当前速率依次推进，点击可切换手动翻页（快捷键 M）';
    }

    function updatePauseBtn() {
      if (!pauseBtn) return;
      pauseBtn.textContent = paused ? '继续' : '暂停';
    }

    function updateActionStates() {
      if (!barEl) return;
      if (prevBtn) {
        prevBtn.hidden = steps.length <= 1;
        prevBtn.disabled = finished ? steps.length <= 1 : currentIndex <= 0;
      }
      if (pauseBtn) {
        pauseBtn.hidden = !running || waitingManual;
        updatePauseBtn();
      }
      if (nextBtn) {
        nextBtn.hidden = !running;
        nextBtn.textContent = waitingManual ? '下一步 →' : '下一步';
        nextBtn.classList.toggle('saig-demo-btn-primary', waitingManual);
        nextBtn.title = waitingManual
          ? '进入下一步（快捷键 → 或 PageDown）'
          : '加速完成本步并进入下一步，连点两次强跳（快捷键 →）';
      }
      if (replayBtn) {
        replayBtn.hidden = !finished;
      }
      if (redlineBtn) {
        redlineBtn.hidden = redlineIdx < 0;
        redlineBtn.textContent = finished ? '复测红线' : '测红线';
      }
      if (summaryEl) {
        summaryEl.hidden = !finished;
      }
      if (stepPill && running && currentIndex >= 0) {
        stepPill.textContent = '步骤 ' + (currentIndex + 1) + ' / ' + steps.length + (waitingManual ? ' · 等待翻页' : '');
      }
      if (hintEl) {
        if (finished) {
          hintEl.textContent = '演示已完成 · 可点击上方步骤胶囊重看任意环节，或直接手动体验页面。';
          hintEl.classList.remove('waiting');
        } else if (waitingManual) {
          hintEl.textContent = '本步已就绪 · 点击「下一步 →」或按 → / PageDown 翻页，← 返回上一步，T 置顶，C 精简';
          hintEl.classList.add('waiting');
        } else if (manualMode) {
          hintEl.textContent = '手动翻页模式 · 本步演示动作完成后将停驻等待（←/→ 翻页 · [ / ] 调速 · T 置顶）';
          hintEl.classList.remove('waiting');
        } else {
          hintEl.textContent = '快捷键：←/→ 翻页 · Space 暂停 · [ / ] 调速 · M 手动 · T 置顶 · C 精简 · V 语音 · Esc 退出';
          hintEl.classList.remove('waiting');
        }
      }
    }

    function setManual(on) {
      manualMode = Boolean(on);
      if (manualMode) {
        paused = false;
      } else if (waitingManual) {
        waitingManual = false;
        wakeWaiter();
      }
      updateModeUI();
      updateActionStates();
    }

    function toggleMode() {
      setManual(!manualMode);
    }

    function renderSummary() {
      if (!summaryEl) return;
      summaryEl.innerHTML = '';
      steps.forEach((s) => {
        const chip = document.createElement('span');
        chip.className = 'saig-demo-summary-chip' + (isRedlineStep(s) ? ' redline' : '');
        chip.textContent = (isRedlineStep(s) ? '' : '✓ ') + (s.tag || shortLabel(s));
        summaryEl.appendChild(chip);
      });
    }

    function buildUI() {
      if (dockEl) return;
      dockEl = document.createElement('div');
      dockEl.className = 'saig-demo-dock';

      launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.className = 'saig-demo-launch';
      launchBtn.id = 'saigAutoDemoBtn';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = '自动演示';
      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'saig-demo-badge';
      badgeSpan.textContent = steps.length + ' 步';
      launchBtn.append(labelSpan, badgeSpan);
      launchBtn.addEventListener('click', () => start(0, { manual: false }));

      manualLaunchBtn = document.createElement('button');
      manualLaunchBtn.type = 'button';
      manualLaunchBtn.className = 'saig-demo-launch saig-demo-launch-manual';
      manualLaunchBtn.id = 'saigManualDemoBtn';
      manualLaunchBtn.textContent = '手动翻页';
      manualLaunchBtn.title = '逐步演示并在每步后停驻，手动点击下一步或按方向键翻页';
      manualLaunchBtn.addEventListener('click', () => start(0, { manual: true }));

      dockEl.append(launchBtn, manualLaunchBtn);

      if (redlineIdx >= 0) {
        redlineLaunchBtn = document.createElement('button');
        redlineLaunchBtn.type = 'button';
        redlineLaunchBtn.className = 'saig-demo-launch saig-demo-launch-redline';
        redlineLaunchBtn.id = 'saigRedlineDemoBtn';
        redlineLaunchBtn.textContent = '测红线';
        redlineLaunchBtn.title = '一键直达红线攻防与硬拦截实测（第 ' + (redlineIdx + 1) + ' 步）';
        redlineLaunchBtn.addEventListener('click', () => start(redlineIdx, { preserveMode: true }));
        dockEl.append(redlineLaunchBtn);
      }

      barEl = document.createElement('div');
      barEl.className = 'saig-demo-bar';
      barEl.hidden = true;
      barEl.setAttribute('role', 'region');
      barEl.setAttribute('aria-label', '自动演示控制台');

      const top = document.createElement('div');
      top.className = 'saig-demo-top';
      const meta = document.createElement('div');
      meta.className = 'saig-demo-meta';
      stepPill = document.createElement('span');
      stepPill.className = 'saig-demo-step-pill';
      tagEl = document.createElement('span');
      tagEl.className = 'saig-demo-tag';
      titleEl = document.createElement('span');
      titleEl.className = 'saig-demo-title';
      titleEl.textContent = config.title || '自动演示';
      meta.append(stepPill, tagEl, titleEl);

      const actions = document.createElement('div');
      actions.className = 'saig-demo-actions';

      modeBtn = mkBtn('自动中', 'saig-demo-btn', toggleMode);
      voiceBtn = mkBtn('静音', 'saig-demo-btn', toggleVoice);
      dockBtn = mkBtn('置顶', 'saig-demo-btn', toggleDock);
      compactBtn = mkBtn('▾ 精简', 'saig-demo-btn', toggleCompact);

      const speedWrap = document.createElement('div');
      speedWrap.className = 'saig-demo-speed';
      speedWrap.title = '调节自动演示速率（默认 0.6x 慢速，支持播放中实时调节）';
      slowerBtn = document.createElement('button');
      slowerBtn.type = 'button';
      slowerBtn.className = 'saig-demo-speed-step';
      slowerBtn.textContent = '−';
      slowerBtn.title = '放慢速率（快捷键 [）';
      slowerBtn.addEventListener('click', () => stepSpeed(-1));

      speedRange = document.createElement('input');
      speedRange.type = 'range';
      speedRange.className = 'saig-demo-range';
      speedRange.min = String(MIN_SPEED);
      speedRange.max = String(MAX_SPEED);
      speedRange.step = '0.05';
      speedRange.setAttribute('aria-label', '演示速率');
      speedRange.addEventListener('input', (e) => setSpeed(e.target.value));

      speedValBtn = document.createElement('button');
      speedValBtn.type = 'button';
      speedValBtn.className = 'saig-demo-speed-val';
      speedValBtn.title = '点击恢复默认 0.6x 慢速';
      speedValBtn.addEventListener('click', () => setSpeed(DEFAULT_SPEED));

      fasterBtn = document.createElement('button');
      fasterBtn.type = 'button';
      fasterBtn.className = 'saig-demo-speed-step';
      fasterBtn.textContent = '+';
      fasterBtn.title = '加快速率（快捷键 ]）';
      fasterBtn.addEventListener('click', () => stepSpeed(1));

      speedWrap.append(slowerBtn, speedRange, speedValBtn, fasterBtn);

      prevBtn = mkBtn('← 上一步', 'saig-demo-btn', handlePrev);
      pauseBtn = mkBtn('暂停', 'saig-demo-btn', togglePause);
      nextBtn = mkBtn('下一步', 'saig-demo-btn', handleNext);
      redlineBtn = mkBtn('测红线', 'saig-demo-btn saig-demo-btn-redline', () => {
        if (redlineIdx >= 0) start(redlineIdx, { preserveMode: true });
      });
      redlineBtn.title = '直达红线攻防步骤（快捷键 R）';
      replayBtn = mkBtn('↺ 重播', 'saig-demo-btn saig-demo-btn-primary', () => start(0, { preserveMode: true }));
      replayBtn.hidden = true;
      stopBtn = mkBtn('停止演示', 'saig-demo-btn saig-demo-btn-stop', stop);

      actions.append(modeBtn, speedWrap, prevBtn, pauseBtn, nextBtn, redlineBtn, replayBtn, voiceBtn, dockBtn, compactBtn, stopBtn);
      top.append(meta, actions);

      captionEl = document.createElement('div');
      captionEl.className = 'saig-demo-caption';
      captionEl.setAttribute('aria-live', 'polite');

      hintEl = document.createElement('div');
      hintEl.className = 'saig-demo-hint';

      summaryEl = document.createElement('div');
      summaryEl.className = 'saig-demo-summary';
      summaryEl.hidden = true;
      renderSummary();

      chaptersEl = document.createElement('div');
      chaptersEl.className = 'saig-demo-chapters';
      steps.forEach((s, idx) => {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'saig-demo-chap' + (isRedlineStep(s) ? ' redline' : '');
        ch.textContent = (idx + 1) + '. ' + shortLabel(s);
        ch.title = s.tag || ('步骤 ' + (idx + 1));
        ch.addEventListener('click', () => start(idx, { preserveMode: true }));
        chaptersEl.appendChild(ch);
      });

      const track = document.createElement('div');
      track.className = 'saig-demo-track';
      progressEl = document.createElement('div');
      progressEl.className = 'saig-demo-progress';
      track.appendChild(progressEl);

      barEl.append(top, captionEl, hintEl, summaryEl, chaptersEl, track);

      spotEl = document.createElement('div');
      spotEl.className = 'saig-demo-spotlight';
      cursorEl = document.createElement('div');
      cursorEl.className = 'saig-demo-cursor';

      document.body.append(dockEl, barEl, spotEl, cursorEl);
      updateSpeedUI();
      updateModeUI();
      updateVoiceUI();
      updateDockUI();
      updateCompactUI();

      window.addEventListener('keydown', (e) => {
        if (!barEl || barEl.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        if (document.querySelector('dialog[open]')) return;
        const target = e.target;
        const tag = target && target.tagName;
        if (target && target !== speedRange && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable)) {
          return;
        }
        if (e.key === 'Escape') {
          if (running || finished) {
            e.preventDefault();
            stop();
          }
          return;
        }
        if (!running && !finished) return;
        if (e.key === 'ArrowRight' || e.key === 'PageDown') {
          if (running) {
            e.preventDefault();
            handleNext();
          }
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          handlePrev();
        } else if (e.key === ' ') {
          if (tag !== 'BUTTON' && target !== speedRange) e.preventDefault();
          if (running && tag !== 'BUTTON') {
            if (waitingManual) handleNext();
            else togglePause();
          }
        } else if (e.key === '[' || e.key === '-') {
          e.preventDefault();
          stepSpeed(-1);
        } else if (e.key === ']' || e.key === '=') {
          e.preventDefault();
          stepSpeed(1);
        } else if (e.key === 'm' || e.key === 'M') {
          e.preventDefault();
          toggleMode();
        } else if (e.key === 'v' || e.key === 'V') {
          e.preventDefault();
          toggleVoice();
        } else if (e.key === 't' || e.key === 'T') {
          e.preventDefault();
          toggleDock();
        } else if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          toggleCompact();
        } else if ((e.key === 'r' || e.key === 'R') && redlineIdx >= 0) {
          e.preventDefault();
          start(redlineIdx, { preserveMode: true });
        }
      });
    }

    function mkBtn(text, cls, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.addEventListener('click', fn);
      return b;
    }

    function togglePause() {
      if (!running || waitingManual) return;
      paused = !paused;
      if (paused) stopSpeech();
      updateActionStates();
      if (!paused) wakeWaiter();
    }

    function handlePrev() {
      if (!running && !finished) return;
      if (steps.length <= 1) return;
      stopSpeech();
      const targetIdx = finished ? Math.max(0, steps.length - 1) : Math.max(0, currentIndex - 1);
      start(targetIdx, { preserveMode: true });
    }

    function handleNext() {
      if (!running) return;
      stopSpeech();
      if (waitingManual) {
        waitingManual = false;
        wakeWaiter();
        return;
      }
      if (inPostHold) {
        forceSkipStep = true;
        wakeWaiter();
        return;
      }
      if (paused) {
        paused = false;
        updatePauseBtn();
      }
      if (!fastForwarding) {
        fastForwarding = true;
        skipHoldForIndex = currentIndex;
        wakeWaiter();
      } else {
        forceSkipStep = true;
        wakeWaiter();
      }
    }

    function hideOverlays() {
      if (spotEl) spotEl.classList.remove('active');
      if (cursorEl) cursorEl.classList.remove('active', 'clicking');
    }

    function stop() {
      runId += 1;
      running = false;
      paused = false;
      finished = false;
      waitingManual = false;
      inPostHold = false;
      fastForwarding = false;
      forceSkipStep = false;
      stopSpeech();
      wakeWaiter();
      hideOverlays();
      if (barEl) barEl.hidden = true;
      if (dockEl) dockEl.hidden = false;
      syncBodyPadding();
    }

    function checkActive(id) {
      if (id !== runId) throw new Error('__DEMO_ABORT__');
    }

    async function wait(ms, id, opts) {
      const essential = Boolean(opts && opts.essential);
      let doneVirtual = 0;
      while (doneVirtual < ms) {
        checkActive(id);
        if (forceSkipStep) throw new Error('__DEMO_SKIP_STEP__');
        if (fastForwarding) {
          if (essential) {
            const brief = Math.min(45, ms - doneVirtual);
            if (brief > 0) await sleepWakeable(brief);
            checkActive(id);
            if (forceSkipStep) throw new Error('__DEMO_SKIP_STEP__');
          }
          return;
        }
        if (paused) {
          await sleepWakeable(100);
          continue;
        }
        const spd = speed;
        const remainingVirtual = ms - doneVirtual;
        const realChunk = Math.max(8, Math.min(55, remainingVirtual / spd));
        const t0 = Date.now();
        const wokenEarly = await sleepWakeable(realChunk);
        if (wokenEarly) {
          doneVirtual += Math.max(0, Date.now() - t0) * spd;
        } else {
          doneVirtual += realChunk * spd;
        }
      }
      checkActive(id);
      if (forceSkipStep) throw new Error('__DEMO_SKIP_STEP__');
    }

    async function waitForManualNext(id) {
      waitingManual = true;
      paused = false;
      updateActionStates();
      while (waitingManual && manualMode) {
        checkActive(id);
        await sleepWakeable(120);
      }
      waitingManual = false;
      updateActionStates();
      checkActive(id);
    }

    function resolveEl(target) {
      if (!target) return null;
      if (typeof target === 'function') {
        try {
          const res = target();
          if (!res) return null;
          if (res.el && res.rect) return res;
          return wrapLocalEl(res);
        } catch {
          return null;
        }
      }
      if (typeof target === 'string') {
        const el = document.querySelector(target);
        return el ? wrapLocalEl(el) : null;
      }
      return wrapLocalEl(target);
    }

    function wrapLocalEl(el) {
      if (!el || !el.getBoundingClientRect) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return null;
      return { el, rect: r, doc: el.ownerDocument || document };
    }

    function resolveInFrame(iframeSelector, innerSelector) {
      const frame = document.querySelector(iframeSelector);
      if (!frame || !frame.contentDocument) return null;
      const el = typeof innerSelector === 'function'
        ? innerSelector(frame.contentDocument)
        : frame.contentDocument.querySelector(innerSelector);
      if (!el || !el.getBoundingClientRect) return null;
      const fr = frame.getBoundingClientRect();
      const ir = el.getBoundingClientRect();
      if (ir.width === 0 && ir.height === 0) return null;
      return {
        el,
        doc: frame.contentDocument,
        rect: {
          left: fr.left + ir.left,
          top: fr.top + ir.top,
          width: ir.width,
          height: ir.height,
          right: fr.left + ir.right,
          bottom: fr.top + ir.bottom
        }
      };
    }

    async function waitFor(fn, id, timeoutMs = 8000) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        checkActive(id);
        if (forceSkipStep) throw new Error('__DEMO_SKIP_STEP__');
        let val = null;
        try { val = fn(); } catch {}
        if (val) return val;
        await sleepWakeable(100);
      }
      return null;
    }

    function positionSpotAndCursor(resolved) {
      if (!resolved || !spotEl || !cursorEl) return;
      const r = resolved.rect;
      const pad = 4;
      const left = Math.max(2, r.left - pad);
      const top = Math.max(2, r.top - pad);
      const width = Math.min(window.innerWidth - left - 2, Math.max(18, r.width + pad * 2));
      const height = Math.min(window.innerHeight - top - 2, Math.max(18, r.height + pad * 2));
      spotEl.style.left = left + 'px';
      spotEl.style.top = top + 'px';
      spotEl.style.width = width + 'px';
      spotEl.style.height = height + 'px';
      spotEl.classList.add('active');

      const cx = Math.min(window.innerWidth - 12, Math.max(12, r.left + r.width / 2));
      const cy = Math.min(window.innerHeight - 12, Math.max(12, r.top + r.height / 2));
      cursorEl.style.transform = 'translate3d(' + cx + 'px, ' + cy + 'px, 0)';
      cursorEl.classList.add('active');
    }

    async function ensureVisibleFromBar(target, r, id) {
      if (!r || !barEl || barEl.hidden) return r;
      const barRect = barEl.getBoundingClientRect();
      if (barRect.width === 0 || barRect.height === 0) return r;
      let delta = 0;
      if (!topDock && r.rect.bottom > barRect.top - 14) {
        delta = r.rect.bottom - (barRect.top - 22);
      } else if (topDock && r.rect.top < barRect.bottom + 14) {
        delta = r.rect.top - (barRect.bottom + 22);
      }
      if (Math.abs(delta) > 4) {
        try {
          window.scrollBy({ top: delta, behavior: fastForwarding ? 'auto' : 'smooth' });
        } catch {
          window.scrollBy(0, delta);
        }
        await wait(220, id, { essential: true });
        return resolveEl(target) || r;
      }
      return r;
    }

    async function highlight(target, id, pauseMs = 500) {
      const r0 = resolveEl(target);
      if (!r0) return null;
      try {
        r0.el.scrollIntoView({ behavior: fastForwarding ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
      } catch {}
      await wait(240, id, { essential: true });
      let r1 = resolveEl(target) || r0;
      r1 = await ensureVisibleFromBar(target, r1, id);
      positionSpotAndCursor(r1);
      if (pauseMs > 0) await wait(pauseMs, id);
      return r1;
    }

    async function clickEl(target, id, afterMs = 650) {
      const r = await highlight(target, id, 260);
      if (!r) return false;
      cursorEl.classList.add('clicking');
      await wait(160, id);
      cursorEl.classList.remove('clicking');
      try {
        r.el.click();
      } catch {}
      if (afterMs > 0) await wait(afterMs, id, { essential: true });
      return true;
    }

    function setNativeValue(el, val) {
      const win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
      const proto = el.tagName === 'TEXTAREA'
        ? win.HTMLTextAreaElement.prototype
        : el.tagName === 'SELECT'
          ? win.HTMLSelectElement.prototype
          : win.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, val);
      else el.value = val;
    }

    async function typeText(target, text, id, charMs = 28) {
      const r = await highlight(target, id, 220);
      if (!r) return false;
      const el = r.el;
      try { el.focus(); } catch {}
      if (!fastForwarding) {
        setNativeValue(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        const step = text.length > 36 ? 2 : 1;
        for (let i = step; i <= text.length; i += step) {
          checkActive(id);
          if (fastForwarding) break;
          setNativeValue(el, text.slice(0, i));
          el.dispatchEvent(new Event('input', { bubbles: true }));
          await wait(charMs, id);
        }
      }
      setNativeValue(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(240, id, { essential: true });
      return true;
    }

    async function selectVal(target, value, id, afterMs = 450) {
      const r = await highlight(target, id, 220);
      if (!r) return false;
      setNativeValue(r.el, value);
      r.el.dispatchEvent(new Event('change', { bubbles: true }));
      r.el.dispatchEvent(new Event('input', { bubbles: true }));
      if (afterMs > 0) await wait(afterMs, id, { essential: true });
      return true;
    }

    function closeModals() {
      try {
        document.querySelectorAll('dialog[open]').forEach((dlg) => {
          try { dlg.close(); } catch {}
        });
        const selectors = [
          '.modal:not(.hidden) [data-close]',
          '.modal:not(.hidden) .icon-close',
          '#drawer [data-do="close"]',
          '[role="dialog"]:not(.hidden) .close',
          '[role="dialog"]:not([hidden]) [data-close]'
        ];
        selectors.forEach((sel) => {
          document.querySelectorAll(sel).forEach((btn) => {
            try { btn.click(); } catch {}
          });
        });
      } catch {}
    }

    function setStepUI(index, step) {
      currentIndex = index;
      stepPill.textContent = '步骤 ' + (index + 1) + ' / ' + steps.length;
      tagEl.textContent = step.tag || '核心验收';
      tagEl.classList.toggle('redline', isRedlineStep(step));
      captionEl.textContent = step.caption || '';
      const pct = Math.round(((index + 1) / Math.max(1, steps.length)) * 100);
      progressEl.style.width = pct + '%';
      if (chaptersEl) {
        Array.from(chaptersEl.children).forEach((ch, idx) => {
          ch.classList.toggle('active', idx === index);
          ch.classList.toggle('done', idx < index);
        });
      }
      speakText(step.caption);
      updateActionStates();
    }

    async function start(fromIndex = 0, opts = {}) {
      buildUI();
      const safeStart = Math.max(0, Math.min(Math.max(0, steps.length - 1), Number(fromIndex) || 0));
      if (typeof opts.manual === 'boolean') {
        manualMode = opts.manual;
      } else if (!opts.preserveMode) {
        manualMode = readParam('manual') === '1';
      }
      if (opts.speed !== undefined) {
        setSpeed(opts.speed);
      }

      runId += 1;
      const id = runId;
      stopSpeech();
      wakeWaiter();
      running = true;
      paused = false;
      finished = false;
      waitingManual = false;
      inPostHold = false;
      fastForwarding = false;
      forceSkipStep = false;
      skipHoldForIndex = -1;

      dockEl.hidden = true;
      barEl.hidden = false;
      stopBtn.textContent = '停止演示';
      updateSpeedUI();
      updateModeUI();
      updateVoiceUI();
      updateDockUI();
      updateCompactUI();
      updateActionStates();

      const ctx = {
        id,
        wait: (ms, wOpts) => wait(ms, id, wOpts),
        highlight: (t, ms) => highlight(t, id, ms),
        click: (t, ms) => clickEl(t, id, ms),
        type: (t, txt, ms) => typeText(t, txt, id, ms),
        select: (t, v, ms) => selectVal(t, v, id, ms),
        waitFor: (fn, ms) => waitFor(fn, id, ms),
        resolveEl,
        resolveInFrame,
        closeModals,
        setCaption: (txt) => {
          if (captionEl && txt) captionEl.textContent = txt;
        },
        clickFrame: async (frameSel, innerSel, afterMs = 650) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return clickEl(fn, id, afterMs);
        },
        highlightFrame: async (frameSel, innerSel, pauseMs = 600) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return highlight(fn, id, pauseMs);
        }
      };

      closeModals();
      if (typeof config.onReset === 'function' && (safeStart === 0 || opts.runReset || config.resetOnJump)) {
        try {
          await config.onReset(ctx);
          checkActive(id);
        } catch (err) {
          if (err && err.message === '__DEMO_ABORT__') return;
        }
      }

      for (let i = safeStart; i < steps.length; i++) {
        if (id !== runId) return;
        fastForwarding = false;
        forceSkipStep = false;
        waitingManual = false;
        inPostHold = false;
        skipHoldForIndex = -1;

        const step = steps[i];
        setStepUI(i, step);
        hideOverlays();
        try {
          await step.run(ctx);
          checkActive(id);
          if (i < steps.length - 1 && skipHoldForIndex !== i) {
            if (manualMode) {
              await waitForManualNext(id);
            } else {
              inPostHold = true;
              updateActionStates();
              try {
                await wait(STEP_HOLD_MS, id);
              } catch (holdErr) {
                inPostHold = false;
                if (holdErr && holdErr.message === '__DEMO_SKIP_STEP__') {
                  continue;
                }
                throw holdErr;
              }
              inPostHold = false;
              if (manualMode) {
                await waitForManualNext(id);
              }
            }
          }
        } catch (err) {
          inPostHold = false;
          waitingManual = false;
          if (err && err.message === '__DEMO_ABORT__') return;
          if (err && err.message === '__DEMO_SKIP_STEP__') {
            continue;
          }
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[SAIG Demo step warning]', i + 1, err);
          }
        }
      }

      if (id !== runId) return;
      running = false;
      finished = true;
      waitingManual = false;
      inPostHold = false;
      hideOverlays();
      stepPill.textContent = '已完成';
      tagEl.textContent = '演示结束';
      tagEl.classList.remove('redline');
      captionEl.textContent = config.doneText || '自动演示已走完全部核心验收链路。您可以直接手动交互体验，或点击重播。';
      progressEl.style.width = '100%';
      if (chaptersEl) {
        Array.from(chaptersEl.children).forEach((ch) => {
          ch.classList.remove('active');
          ch.classList.add('done');
        });
      }
      speakText(captionEl.textContent);
      stopBtn.textContent = '收起栏位';
      updateActionStates();
    }

    function boot() {
      buildUI();
      const auto = readParam('autodemo') === '1';
      const manual = readParam('manual') === '1';
      const wantRedline = readParam('redline') === '1';
      const stepParam = readParam('step');
      if (auto || manual || wantRedline) {
        let startIdx = 0;
        if (wantRedline && redlineIdx >= 0) {
          startIdx = redlineIdx;
        } else if (stepParam && Number(stepParam) >= 1) {
          startIdx = Math.min(steps.length - 1, Number(stepParam) - 1);
        }
        setTimeout(() => start(startIdx, { manual, runReset: startIdx > 0 }), 680);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }

    window.__SAIG_DEMO__ = {
      start: (idx = 0, opts) => start(idx, opts),
      startRedline: () => (redlineIdx >= 0 ? start(redlineIdx, { preserveMode: true }) : start(0, { preserveMode: true })),
      stop,
      next: handleNext,
      prev: handlePrev,
      setSpeed,
      getSpeed: () => speed,
      setManual,
      isManual: () => manualMode,
      isRunning: () => running,
      isFinished: () => finished,
      getStep: () => currentIndex + 1,
      totalSteps: steps.length,
      redlineStep: redlineIdx >= 0 ? redlineIdx + 1 : null
    };
  }

  function scoped(ctx, frameSel, innerSel) {
    return () => {
      const f = document.querySelector(frameSel);
      if (f) return ctx.resolveInFrame(frameSel, innerSel);
      return document.querySelector(innerSel);
    };
  }

  function scopedDoc(frameSel) {
    const f = document.querySelector(frameSel);
    return f ? (f.contentDocument || (f.contentWindow && f.contentWindow.document)) : document;
  }

  createEngine({
    title: '暖屿咖啡 · 双端协同排班',
    doneText: '演示结束，您可以继续体验排班、上岗与工时结算。',
    onReset: async (ctx) => {
      ctx.closeModals();
      const shellEmp1 = document.querySelector('[data-do="shellEmp:1"]');
      if (shellEmp1) try { shellEmp1.click(); } catch {}
      const mgrTab0 = scopedDoc('#mgrFrame')?.querySelector('[data-do="tab:0"]');
      if (mgrTab0) try { mgrTab0.click(); } catch {}
      const pTab0 = scopedDoc('#partnerFrame')?.querySelector('[data-do="tab:0"]');
      if (pTab0) try { pTab0.click(); } catch {}
      await ctx.wait(300, { essential: true });
    },
    steps: [
      {
        tag: '智能排班与防疲劳裁决',
        caption: '店长端展示周排班表（20 位虚拟演示员工），点击「智能排班」自动补齐符合时段与技能资质的班次。',
        run: async (ctx) => {
          await ctx.click(scoped(ctx, '#mgrFrame', '[data-do="tab:0"]'), 500);
          await ctx.click(scoped(ctx, '#mgrFrame', '[data-do="generate"]'), 900);
          await ctx.highlight(scoped(ctx, '#mgrFrame', '.board'), 900);
          if (scopedDoc('#mgrFrame')?.querySelector('[data-do="aiAudit"]')) {
            await ctx.click(scoped(ctx, '#mgrFrame', '[data-do="aiAudit"]'), 1100);
          }
        }
      },
      {
        tag: '确认出勤与请假补位',
        caption: '残疾人同胞端只显示本人的班次。点击「确认出勤」，再演示「本班请假」自动通知店长并由 AI 零冲突补位。',
        run: async (ctx) => {
          if (document.querySelector('#partnerFrame')) {
            await ctx.click(scoped(ctx, '#partnerFrame', '[data-do="tab:0"]'), 600);
            const confirmBtn = scopedDoc('#partnerFrame')?.querySelector('[data-do^="confirmShift:"]');
            if (confirmBtn) await ctx.click(() => confirmBtn, 850);
            const leaveBtn = scopedDoc('#partnerFrame')?.querySelector('[data-do^="partnerLeave:"]');
            if (leaveBtn) {
              await ctx.click(() => leaveBtn, 600);
              const okBtn = scopedDoc('#partnerFrame')?.querySelector('#panel [data-do^="leave:"]');
              if (okBtn) await ctx.click(() => okBtn, 1100);
            }
            await ctx.highlight(scoped(ctx, '#mgrFrame', '.events-strip'), 1100);
          } else {
            await ctx.click('#large', 800);
            await ctx.click('#large', 400);
          }
        }
      },
      {
        tag: '培训打卡与上岗计时结算',
        caption: '切换至同胞19-春芽，同胞端完成三门微课打卡后模拟上岗，暂停、继续再签退试算金额。',
        run: async (ctx) => {
          const shell19 = document.querySelector('[data-do="shellEmp:19"]');
          if (shell19 && document.querySelector('#partnerFrame')) {
            await ctx.click(shell19, 900);
            await ctx.click(scoped(ctx, '#partnerFrame', '[data-do="tab:1"]'), 700);
            const answers = ['先确认环境，再低速试行', '急停并联系现场伙伴', '先问候并倾听需求'];
            for (const [i, answer] of answers.entries()) {
              const doc = scopedDoc('#partnerFrame');
              const button = doc?.querySelector('[data-do="lesson:' + i + '"]');
              if (button?.textContent.includes('开始学习')) {
                await ctx.click(() => button, 750);
                const option = [...(doc?.querySelectorAll('dialog button') || [])].find(b => b.textContent === answer);
                if (option) await ctx.click(() => option, 600);
              }
            }
            const doc = scopedDoc('#partnerFrame');
            const startBtn = doc?.querySelector('[data-do="start"]:not([disabled])');
            if (startBtn?.textContent.includes('模拟')) {
              await ctx.click(() => startBtn, 1100);
              await ctx.click(scoped(ctx, '#partnerFrame', '[data-do="pause"]'), 550);
              await ctx.click(scoped(ctx, '#partnerFrame', '[data-do="resume"]'), 800);
              await ctx.click(scoped(ctx, '#partnerFrame', '[data-do="finish"]'), 750);
            } else {
              await ctx.highlight(scoped(ctx, '#partnerFrame', '.work'), 850);
            }
          } else {
            await ctx.click('[data-do="tab:1"]', 700);
            await ctx.highlight('.work', 900);
          }
        }
      },
      {
        tag: '工时台账与扫码体验',
        caption: '店长端切入「工时台账」核对结算明细，再打开「扫码体验同胞端」二维码弹窗。',
        run: async (ctx) => {
          await ctx.click(scoped(ctx, '#mgrFrame', '[data-do="tab:2"]'), 900);
          const qrBtn = document.querySelector('#qrBtn');
          if (qrBtn) {
            await ctx.click(qrBtn, 1000);
            const cls = document.querySelector('#panel [data-do="close"]');
            if (cls) await ctx.click(cls, 400);
          }
          await ctx.highlight(scoped(ctx, '#mgrFrame', 'main'), 800);
        }
      }
    ]
  });
})();
