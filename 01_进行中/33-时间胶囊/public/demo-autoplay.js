/* SAIG 2026 统一可视化自动演示引擎（纯本地零外链 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const _saigSearch = new URLSearchParams(window.location.search || '');
  const _saigHash = String(window.location.hash || '');
  if (!_saigSearch.has('demo') && !_saigSearch.has('autoplay') && !/[?#&](?:demo|autoplay)=/i.test(_saigHash)) return;
  if (_saigSearch.has('embed')) return;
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

  function shortLabel(step) {
    if (step.short) return step.short;
    const raw = String(step.tag || '步骤')
      .replace(/^\d+分(?:\+\d+分|\+红线)?\s*[·•]?\s*/, '')
      .trim();
    return raw.length > 10 ? raw.slice(0, 9) + '…' : raw;
  }

  function createEngine(config) {
    const steps = config.steps || [];
    let runId = 0;
    let running = false;
    let paused = false;
    let finished = false;
    let manualMode = readParam('manual') === '1';
    let waitingManual = false;
    let inPostHold = false;
    let fastForwarding = false;
    let forceSkipStep = false;
    let skipHoldForIndex = -1;
    let speed = readInitialSpeed();
    let currentIndex = -1;
    let activeWaitWaker = null;

    let dockEl, launchBtn, manualLaunchBtn, barEl, stepPill, tagEl, titleEl, captionEl, hintEl, chaptersEl, progressEl;
    let modeBtn, slowerBtn, speedRange, speedValBtn, fasterBtn, prevBtn, pauseBtn, nextBtn, stopBtn, replayBtn, spotEl, cursorEl;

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

    function updateModeUI() {
      if (!modeBtn) return;
      modeBtn.textContent = manualMode ? '⇥ 手动翻页' : '▶ 自动中';
      modeBtn.classList.toggle('on', manualMode);
      modeBtn.title = manualMode
        ? '当前为手动翻页：每步完成后停住等待，点击可切换自动播放（快捷键 M）'
        : '当前为自动播放：按当前速率依次推进，点击可切换手动翻页（快捷键 M）';
    }

    function updatePauseBtn() {
      if (!pauseBtn) return;
      pauseBtn.textContent = paused ? '▶ 继续' : '⏸ 暂停';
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
        nextBtn.textContent = waitingManual ? '下一步 →' : '⏭ 下一步';
        nextBtn.classList.toggle('saig-demo-btn-primary', waitingManual);
        nextBtn.title = waitingManual
          ? '进入下一步（快捷键 → 或 PageDown）'
          : '加速完成本步并进入下一步，连点两次强跳（快捷键 →）';
      }
      if (replayBtn) {
        replayBtn.hidden = !finished;
      }
      if (stepPill && running && currentIndex >= 0) {
        stepPill.textContent = '步骤 ' + (currentIndex + 1) + ' / ' + steps.length + (waitingManual ? ' · 等待翻页' : '');
      }
      if (hintEl) {
        if (finished) {
          hintEl.textContent = '演示已完成 · 可点击上方步骤胶囊重看任意环节，或直接手动体验页面。';
          hintEl.classList.remove('waiting');
        } else if (waitingManual) {
          hintEl.textContent = '本步已就绪 · 点击「下一步 →」或按 → / PageDown 翻页，← 返回上一步，[ / ] 调速';
          hintEl.classList.add('waiting');
        } else if (manualMode) {
          hintEl.textContent = '手动翻页模式 · 本步演示动作完成后将自动停驻等待翻页（快捷键 ←/→ 翻页 · [ / ] 调速）';
          hintEl.classList.remove('waiting');
        } else {
          hintEl.textContent = '快捷键：←/→ 翻页 · Space 暂停 · [ / ] 调速 · M 切换手动翻页 · Esc 退出';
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

    function buildUI() {
      if (dockEl) return;
      dockEl = document.createElement('div');
      dockEl.className = 'saig-demo-dock';

      launchBtn = document.createElement('button');
      launchBtn.type = 'button';
      launchBtn.className = 'saig-demo-launch';
      launchBtn.id = 'saigAutoDemoBtn';
      const iconSpan = document.createElement('span');
      iconSpan.textContent = '▶';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = '一键自动演示';
      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'saig-demo-badge';
      badgeSpan.textContent = steps.length + ' 步 · 默认慢速';
      launchBtn.append(iconSpan, labelSpan, badgeSpan);
      launchBtn.addEventListener('click', () => start(0, { manual: false }));

      manualLaunchBtn = document.createElement('button');
      manualLaunchBtn.type = 'button';
      manualLaunchBtn.className = 'saig-demo-launch saig-demo-launch-manual';
      manualLaunchBtn.id = 'saigManualDemoBtn';
      manualLaunchBtn.textContent = '⇥ 手动翻页';
      manualLaunchBtn.title = '逐步演示并在每步后停驻，手动点击下一步或按方向键翻页';
      manualLaunchBtn.addEventListener('click', () => start(0, { manual: true }));

      dockEl.append(launchBtn, manualLaunchBtn);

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

      modeBtn = mkBtn('▶ 自动中', 'saig-demo-btn', toggleMode);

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
      pauseBtn = mkBtn('⏸ 暂停', 'saig-demo-btn', togglePause);
      nextBtn = mkBtn('⏭ 下一步', 'saig-demo-btn', handleNext);
      replayBtn = mkBtn('↺ 重播', 'saig-demo-btn saig-demo-btn-primary', () => start(0, { preserveMode: true }));
      replayBtn.hidden = true;
      stopBtn = mkBtn('⏹ 停止接管', 'saig-demo-btn saig-demo-btn-stop', stop);

      actions.append(modeBtn, speedWrap, prevBtn, pauseBtn, nextBtn, replayBtn, stopBtn);
      top.append(meta, actions);

      captionEl = document.createElement('div');
      captionEl.className = 'saig-demo-caption';

      hintEl = document.createElement('div');
      hintEl.className = 'saig-demo-hint';

      chaptersEl = document.createElement('div');
      chaptersEl.className = 'saig-demo-chapters';
      steps.forEach((s, idx) => {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'saig-demo-chap';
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

      barEl.append(top, captionEl, hintEl, chaptersEl, track);

      spotEl = document.createElement('div');
      spotEl.className = 'saig-demo-spotlight';
      cursorEl = document.createElement('div');
      cursorEl.className = 'saig-demo-cursor';

      document.body.append(dockEl, barEl, spotEl, cursorEl);
      updateSpeedUI();
      updateModeUI();

      window.addEventListener('keydown', (e) => {
        if (!barEl || barEl.hidden) return;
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
      updateActionStates();
      if (!paused) wakeWaiter();
    }

    function handlePrev() {
      if (!running && !finished) return;
      if (steps.length <= 1) return;
      const targetIdx = finished ? Math.max(0, steps.length - 1) : Math.max(0, currentIndex - 1);
      start(targetIdx, { preserveMode: true });
    }

    function handleNext() {
      if (!running) return;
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
      wakeWaiter();
      hideOverlays();
      if (barEl) barEl.hidden = true;
      if (dockEl) dockEl.hidden = false;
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

    async function highlight(target, id, pauseMs = 500) {
      const r0 = resolveEl(target);
      if (!r0) return null;
      try {
        r0.el.scrollIntoView({ behavior: fastForwarding ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
      } catch {}
      await wait(240, id, { essential: true });
      const r1 = resolveEl(target) || r0;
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

    function setStepUI(index, step) {
      currentIndex = index;
      stepPill.textContent = '步骤 ' + (index + 1) + ' / ' + steps.length;
      tagEl.textContent = step.tag || '核心验收';
      captionEl.textContent = step.caption || '';
      const pct = Math.round(((index + 1) / Math.max(1, steps.length)) * 100);
      progressEl.style.width = pct + '%';
      if (chaptersEl) {
        Array.from(chaptersEl.children).forEach((ch, idx) => {
          ch.classList.toggle('active', idx === index);
          ch.classList.toggle('done', idx < index);
        });
      }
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
      stopBtn.textContent = '⏹ 停止接管';
      updateSpeedUI();
      updateModeUI();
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
        clickFrame: async (frameSel, innerSel, afterMs = 650) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return clickEl(fn, id, afterMs);
        },
        highlightFrame: async (frameSel, innerSel, pauseMs = 600) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return highlight(fn, id, pauseMs);
        }
      };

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
      tagEl.textContent = '随时可现场加试';
      captionEl.textContent = config.doneText || '自动演示已走完全部核心验收链路。您可以直接手动交互体验，或点击重播。';
      progressEl.style.width = '100%';
      if (chaptersEl) {
        Array.from(chaptersEl.children).forEach((ch) => {
          ch.classList.remove('active');
          ch.classList.add('done');
        });
      }
      stopBtn.textContent = '收起栏位';
      updateActionStates();
    }

    function boot() {
      buildUI();
      const auto = readParam('autodemo') === '1';
      const manual = readParam('manual') === '1';
      if (auto || manual) {
        setTimeout(() => start(0, { manual }), 680);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }

    window.__SAIG_DEMO__ = {
      start: (idx = 0, opts) => start(idx, opts),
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
      totalSteps: steps.length
    };
  }

createEngine({
    title: '#33 Mark印时间胶囊 · 写给十年后的自己',
    doneText: '#33 演示完成：写信人纯净端 5 步陪聊 → 原话锚点 100% 对照 → 管理员公证台脱敏 sealHash 与 403 越权拦截。演示不会自动封存信件。',
    steps: [
      {
        tag: '30分 写信端 3 分钟陪聊整理',
        caption: '左侧写信人纯净手机端载入虚拟人物示例，汇总原话摘要并生成《写给 2036 年的信》草稿。',
        run: async (ctx) => {
          const splitBtn = document.querySelector('[data-role-switch="split"]');
          if (splitBtn && splitBtn.offsetParent !== null) await ctx.click(splitBtn, 300);
          await ctx.click('.nav-tab[data-view="studio"]', 400);
          const sampleBtn = document.querySelector('#virtualSampleButtons button');
          if (sampleBtn) await ctx.click(sampleBtn, 850);
          await ctx.highlight('#liveSummaryList', 700);
          const compose = document.querySelector('#composeDraftBtn');
          if (compose && !compose.classList.contains('hidden')) {
            await ctx.click(compose, 900);
          }
        }
      },
      {
        tag: '30分 原话锚点与 AI 核检门禁',
        caption: '对照 100% 保真原话锚点与 AI 核检（未确认时拦阻为 CONFIRM_REQUIRED，绝不自动封存）。',
        run: async (ctx) => {
          await ctx.waitFor(() => {
            const st = document.querySelector('#stage-review');
            return st && !st.classList.contains('hidden') ? st : null;
          });
          await ctx.highlight('#anchorListMount', 750);
          await ctx.highlight('#letterCheckCard', 850);
        }
      },
      {
        tag: '20分 公证台 sealHash 与 403 探针',
        caption: '右侧管理员公证台仅见脱敏 sealHash 与 2036 启封日（零正文），现场触发探针验证 HTTP 403 硬拦截。',
        run: async (ctx) => {
          await ctx.highlight('#ledgerTableBody', 800);
          await ctx.click('#probeDirect403Btn', 950);
        }
      },
      {
        tag: '红线：显式授权公开与双端扫码',
        caption: '切换「公开时光广场」核对仅展示本人明确同意的胶囊，可点击「真机扫码联调」分端体验。',
        run: async (ctx) => {
          await ctx.click('.nav-tab[data-view="plaza"]', 600);
          await ctx.highlight('#plazaGrid', 900);
        }
      }
    ]
  });
})();
