/* SAIG 2026 统一可视化自动演示引擎（纯本地零外链 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (new URLSearchParams(window.location.search).has('embed')) return;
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
      stepPill.textContent = '✅ 已完成';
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
    title: '#28 蜂鸟创意 · 施工进度与现场验收打卡',
    doneText: '✅ #28 演示完成：项目口令鉴权 → 师傅 3 步模拟打卡比对 → 负责人看板差异标框复核 → 阻止生成公开链接。',
    steps: [
      {
        tag: '20分 项目内部凭证登录',
        caption: '选择「现场负责人」并输入项目口令 PM8828 进入受保护的验收工作台。',
        run: async (ctx) => {
          const loginSec = document.querySelector('#login');
          if (loginSec && !loginSec.hidden) {
            const mgrBtn = document.querySelector('#roleSeg button[data-role="manager"]');
            if (mgrBtn) await ctx.click(mgrBtn, 400);
            await ctx.type('#codeInput', 'PM8828', 30);
            await ctx.click('#loginForm button[type="submit"]', 900);
          }
          await ctx.waitFor(() => {
            const v = document.querySelector('#views');
            return v && !v.hidden ? v : null;
          });
        }
      },
      {
        tag: '35分 师傅端 3 步极速打卡',
        caption: '切到「师傅打卡」→ 选点位 → 点选 AI 合成模拟现场图 → 一次提交并实时计算相似度与施工差异。',
        run: async (ctx) => {
          const crewBtn = document.querySelector('#views button[data-view="crew"]');
          if (crewBtn) await ctx.click(crewBtn, 500);
          const pt = document.querySelector('#pointGrid .pt');
          if (pt) await ctx.click(pt, 700);
          const sim = await ctx.waitFor(() => document.querySelector('#sims .sim'));
          if (sim) await ctx.click(sim, 700);
          const sub = document.querySelector('#submitBtn');
          if (sub) await ctx.click(sub, 1000);
          await ctx.highlight('#result', 800);
        }
      },
      {
        tag: '25分 负责人总控看板与差异复核',
        caption: '进入「总控看板」查看各区完成率与告警，点开点位卡片对比效果图与现场图差异框。',
        run: async (ctx) => {
          const bBtn = document.querySelector('#views button[data-view="board"]');
          if (bBtn) await ctx.click(bBtn, 700);
          await ctx.highlight('#zoneBars', 700);
          const pc = await ctx.waitFor(() => document.querySelector('#plist .pc'));
          if (pc) await ctx.click(pc, 900);
          await ctx.highlight('#detail .compare', 800);
          const dClose = document.querySelector('#dClose');
          if (dClose) await ctx.click(dClose, 400);
        }
      },
      {
        tag: '仅限项目成员查阅',
        caption: '点击「尝试生成公开链接」，查看拒绝外传的提示和审计记录。',
        redline: true,
        run: async (ctx) => {
          const bBtn = document.querySelector('#views button[data-view="board"]');
          if (bBtn) await ctx.click(bBtn, 400);
          await ctx.click('#leakBtn', 950);
          await ctx.highlight('#leakOut', 700);
          await ctx.highlight('#auditList', 800);
        }
      }
    ]
  });
})();
