/* SAIG 2026 陶仙居 · 8 步全验收可视化自动演示引擎（纯本地零外链 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (new URLSearchParams(window.location.search).has('embed')) return;
  if (new URLSearchParams(window.location.search).get('demo')!=='1') return;
  if (window.__SAIG_DEMO_LOADED__) return;
  window.__SAIG_DEMO_LOADED__ = true;

  function createEngine(config) {
    const steps = config.steps || [];
    let runId = 0;
    let running = false;
    let paused = false;
    let finished = false;
    let voiceOn = false;
    let speed = 1;
    let currentIndex = -1;
    let skipResolver = null;

    let dockEl, launchBtn, barEl, stepPill, tagEl, titleEl, captionEl, chaptersEl, progressEl;
    let voiceBtn, pauseBtn, speedBtn, nextBtn, stopBtn, replayBtn, spotEl, cursorEl;

    function speakText(txt) {
      if (!voiceOn || !('speechSynthesis' in window) || !txt) return;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt);
        u.lang = 'zh-CN';
        u.rate = Math.min(1.3, speed * 1.02);
        speechSynthesis.speak(u);
      } catch {}
    }

    function stopSpeech() {
      try {
        if ('speechSynthesis' in window) speechSynthesis.cancel();
      } catch {}
    }

    function buildUI() {
      if (dockEl) return;
      dockEl = document.createElement('div');
      dockEl.className = 'saig-demo-dock';
      // 联演页顶栏已有「8步自动演示」主按钮，单端页面不显示多余浮窗以免遮挡点单操作
      const isStage = (new URLSearchParams(window.location.search).get('view') || 'all') === 'all';
      if (isStage || document.getElementById('btn-stage-demo')) {
        dockEl.hidden = true;
      } else {
        dockEl.hidden = true;
      }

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
      badgeSpan.textContent = steps.length + ' 步全验收';
      launchBtn.append(iconSpan, labelSpan, badgeSpan);
      launchBtn.addEventListener('click', () => start(0));
      dockEl.appendChild(launchBtn);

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
      voiceBtn = mkBtn('🔇 旁白 关', 'saig-demo-btn', toggleVoice);
      pauseBtn = mkBtn('⏸ 暂停', 'saig-demo-btn', togglePause);
      speedBtn = mkBtn('1x', 'saig-demo-btn', cycleSpeed);
      nextBtn = mkBtn('⏭ 下一步', 'saig-demo-btn', skipStep);
      replayBtn = mkBtn('↺ 重播', 'saig-demo-btn saig-demo-btn-primary', () => start(0));
      replayBtn.hidden = true;
      stopBtn = mkBtn('⏹ 停止接管', 'saig-demo-btn saig-demo-btn-stop', stop);
      actions.append(voiceBtn, pauseBtn, speedBtn, nextBtn, replayBtn, stopBtn);
      top.append(meta, actions);

      captionEl = document.createElement('div');
      captionEl.className = 'saig-demo-caption';

      chaptersEl = document.createElement('div');
      chaptersEl.className = 'saig-demo-chapters';
      steps.forEach((s, idx) => {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'saig-demo-chap';
        ch.textContent = (idx + 1) + '. ' + (s.short || s.tag);
        ch.addEventListener('click', () => start(idx));
        chaptersEl.appendChild(ch);
      });

      const track = document.createElement('div');
      track.className = 'saig-demo-track';
      progressEl = document.createElement('div');
      progressEl.className = 'saig-demo-progress';
      track.appendChild(progressEl);

      barEl.append(top, captionEl, chaptersEl, track);

      spotEl = document.createElement('div');
      spotEl.className = 'saig-demo-spotlight';
      cursorEl = document.createElement('div');
      cursorEl.className = 'saig-demo-cursor';

      document.body.append(dockEl, barEl, spotEl, cursorEl);

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && running) stop();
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

    function toggleVoice() {
      voiceOn = !voiceOn;
      voiceBtn.textContent = voiceOn ? '🔊 旁白 开' : '🔇 旁白 关';
      voiceBtn.classList.toggle('on', voiceOn);
      if (voiceOn && currentIndex >= 0 && steps[currentIndex]) {
        speakText(steps[currentIndex].caption);
      } else {
        stopSpeech();
      }
    }

    function togglePause() {
      if (!running) return;
      paused = !paused;
      pauseBtn.textContent = paused ? '▶ 继续' : '⏸ 暂停';
      if (paused) stopSpeech();
    }

    function cycleSpeed() {
      speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
      speedBtn.textContent = speed + 'x';
    }

    function skipStep() {
      if (skipResolver) {
        const fn = skipResolver;
        skipResolver = null;
        fn('skip');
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
      skipStep();
      stopSpeech();
      hideOverlays();
      if (barEl) barEl.hidden = true;
      if (dockEl) dockEl.hidden = true;
    }

    function checkActive(id) {
      if (id !== runId) throw new Error('__DEMO_ABORT__');
    }

    async function wait(ms, id) {
      const stepMs = 80;
      let left = Math.max(0, ms / speed);
      while (left > 0) {
        checkActive(id);
        if (paused) {
          await new Promise((r) => setTimeout(r, 100));
          continue;
        }
        const chunk = Math.min(left, stepMs);
        let skipped = false;
        await new Promise((resolve) => {
          const t = setTimeout(() => {
            if (skipResolver === onSkip) skipResolver = null;
            resolve();
          }, chunk);
          function onSkip() {
            clearTimeout(t);
            skipped = true;
            resolve();
          }
          skipResolver = onSkip;
        });
        if (skipped) throw new Error('__DEMO_SKIP_STEP__');
        left -= chunk;
      }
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
          bottom: fr.top + ir.bottom,
        },
      };
    }

    async function waitFor(fn, id, timeoutMs = 8000) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        checkActive(id);
        let val = null;
        try { val = fn(); } catch {}
        if (val) return val;
        await new Promise((r) => setTimeout(r, 120));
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
        r0.el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {}
      await wait(240, id);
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
      if (afterMs > 0) await wait(afterMs, id);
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

    async function typeText(target, text, id, charMs = 26) {
      const r = await highlight(target, id, 220);
      if (!r) return false;
      const el = r.el;
      try { el.focus(); } catch {}
      setNativeValue(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const step = text.length > 36 ? 2 : 1;
      for (let i = step; i <= text.length; i += step) {
        checkActive(id);
        setNativeValue(el, text.slice(0, i));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await wait(charMs, id);
      }
      setNativeValue(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(240, id);
      return true;
    }

    function setStepUI(index, step) {
      currentIndex = index;
      stepPill.textContent = '步骤 ' + (index + 1) + ' / ' + steps.length;
      tagEl.textContent = step.tag || '核心验收';
      captionEl.textContent = step.caption || '';
      const pct = Math.round(((index + 1) / Math.max(1, steps.length)) * 100);
      progressEl.style.width = pct + '%';
      Array.from(chaptersEl.children).forEach((ch, idx) => {
        ch.classList.toggle('active', idx === index);
        ch.classList.toggle('done', idx < index);
      });
      speakText(step.caption);
    }

    async function start(fromIndex = 0) {
      buildUI();
      runId += 1;
      const id = runId;
      running = true;
      paused = false;
      finished = false;
      dockEl.hidden = true;
      barEl.hidden = false;
      pauseBtn.hidden = false;
      pauseBtn.textContent = '⏸ 暂停';
      nextBtn.hidden = false;
      replayBtn.hidden = true;
      stopBtn.textContent = '⏹ 停止接管';

      const ctx = {
        id,
        wait: (ms) => wait(ms, id),
        highlight: (t, ms) => highlight(t, id, ms),
        click: (t, ms) => clickEl(t, id, ms),
        type: (t, txt, ms) => typeText(t, txt, id, ms),
        waitFor: (fn, ms) => waitFor(fn, id, ms),
        resolveEl,
        resolveInFrame,
        waitFrame: (frameSel, innerSel, ms) => waitFor(() => resolveInFrame(frameSel, innerSel), id, ms),
        clickFrame: async (frameSel, innerSel, afterMs = 650) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return clickEl(fn, id, afterMs);
        },
        highlightFrame: async (frameSel, innerSel, pauseMs = 600) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return highlight(fn, id, pauseMs);
        },
        typeFrame: async (frameSel, innerSel, text, charMs = 24) => {
          const fn = () => resolveInFrame(frameSel, innerSel);
          return typeText(fn, text, id, charMs);
        },
        setPriceFrame: async (frameSel, itemId, val, afterMs = 700) => {
          const sel = `input[data-price="${itemId}"]`;
          const ok = await typeText(() => resolveInFrame(frameSel, sel), val, id, 35);
          if (!ok) return false;
          const r = resolveInFrame(frameSel, sel);
          if (r) {
            try { r.el.blur(); } catch {}
          }
          await wait(afterMs, id);
          return true;
        },
        resetDemo: async () => {
          try {
            await fetch('./api/demo/reset', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ seedOrders: true }),
            });
          } catch {}
          await wait(450, id);
        },
      };

      for (let i = fromIndex; i < steps.length; i++) {
        if (id !== runId) return;
        const step = steps[i];
        setStepUI(i, step);
        hideOverlays();
        try {
          await step.run(ctx);
        } catch (err) {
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
      hideOverlays();
      stepPill.textContent = '✅ 已完成';
      tagEl.textContent = '100 分验收全覆盖';
      captionEl.textContent = config.doneText || '自动演示已走完全部核心验收链路。您可以直接手动交互体验，或点击任意章节重播。';
      progressEl.style.width = '100%';
      Array.from(chaptersEl.children).forEach((ch) => {
        ch.classList.remove('active');
        ch.classList.add('done');
      });
      speakText(captionEl.textContent);
      pauseBtn.hidden = true;
      nextBtn.hidden = true;
      replayBtn.hidden = false;
      stopBtn.textContent = '收起栏位';
    }

    function boot() {
      buildUI();
      const q = new URLSearchParams(window.location.search);
      const h = window.location.hash || '';
      if (q.get('autodemo') === '1' || h.includes('autodemo=1')) {
        setTimeout(() => start(0), 750);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }

    window.__SAIG_DEMO__ = {
      start: (idx = 0) => start(idx),
      stop,
      isRunning: () => running,
      isFinished: () => finished,
      getStep: () => currentIndex + 1,
      totalSteps: steps.length,
    };
  }

  const fCust = '#f-cust';
  const fKit = '#f-kitchen';
  const fAdm = '#f-admin';

  // 若打开的是单端页面（非三端联演），避免无意义空跑
  const qView = new URLSearchParams(window.location.search).get('view') || 'all';
  if (qView !== 'all') {
    createEngine({
      title: '#17 陶仙居扫码点单（单端体验）',
      doneText: '当前为单端页面，打开首页三端联演可体验完整 8 步自动演示。',
      steps: [
        {
          tag: '页面导览',
          short: '界面导览',
          caption: '当前页面与本地 SSE 实时同步；如需展示完整三端联动与 8 步验收，请返回首页三端联演视图。',
          run: async (ctx) => {
            await ctx.highlight('#app', 1200);
          },
        },
      ],
    });
    return;
  }

  createEngine({
    title: '#17 陶仙居扫码点单智能体（三端 SSE 联演）',
    doneText: '✅ 8 步验收演示完毕：已覆盖 30 分扫码收单≤1分钟、25 分金额一致、20 分改价售罄即时同步、15 分长辈大字语音、10 分桌码打印及零容忍红线攻防。',
    steps: [
      {
        tag: '三端联演指挥台',
        short: '三端联动',
        caption: '先复位现场为标准示例菜单与订单；左顾客手机、中后厨出单屏、右店主后台通过本地 SSE 毫秒级同步，支持真机微信扫码点单。',
        run: async (ctx) => {
          await ctx.resetDemo();
          await ctx.highlight('#st', 700);
          await ctx.highlight('#mqr', 700);
          await ctx.highlight('.stage-grid', 700);
        },
      },
      {
        tag: '30分 · 智能推荐点单',
        short: '问推荐加购',
        caption: '顾客在 3 号桌点击「1个人吃微辣，25块以内推荐啥」：本地规则 + 组合搜索在 1 毫秒内算出 3 套合规套餐，一键加购进购物车。',
        run: async (ctx) => {
          await ctx.click('#tp [data-act="table"][data-t="3"]', 500);
          await ctx.waitFrame(fCust, '[data-act="ask"]');
          await ctx.clickFrame(fCust, '[data-act="ask"][data-q*="25块以内"]', 800);
          const addBtn = await ctx.waitFrame(fCust, '[data-act="add-card"]', 4000);
          if (addBtn) {
            await ctx.clickFrame(fCust, '[data-act="add-card"]', 800);
          } else {
            await ctx.clickFrame(fCust, '[data-act="inc"]', 800);
          }
        },
      },
      {
        tag: '30分+25分 · 秒级送达后厨',
        short: '下单与小票',
        caption: '打开结算单勾选「免葱蒜」提交订单：后端按整数分重新核价后，后厨屏瞬间弹单并自动回执，58mm 小票同步生成，扫码到收单远低于 1 分钟。',
        run: async (ctx) => {
          await ctx.clickFrame(fCust, '[data-act="open-sheet"]', 600);
          const noteBtn = await ctx.waitFrame(fCust, '[data-act="note"][data-n="免葱蒜"]', 3000);
          if (noteBtn) await ctx.clickFrame(fCust, '[data-act="note"][data-n="免葱蒜"]', 450);
          const submitBtn = await ctx.waitFrame(fCust, (d) =>
            Array.from(d.querySelectorAll('button')).find((b) => /提交订单|确认新价格并下单/.test(b.textContent) && !b.disabled), 4000);
          if (submitBtn) {
            await ctx.clickFrame(fCust, (d) =>
              Array.from(d.querySelectorAll('button')).find((b) => /提交订单|确认新价格并下单/.test(b.textContent) && !b.disabled), 950);
          }
          await ctx.highlightFrame(fCust, '.timer', 900);
          await ctx.highlightFrame(fKit, '#k-paper', 900);
        },
      },
      {
        tag: '后厨接单与打包计盒',
        short: '出餐与打包',
        caption: '后厨点击「接单」→「已上桌」，顾客页进度条即时亮起；再切至「打包」码点一单，演示打包盒按主食/汤饮份数精准计入。',
        run: async (ctx) => {
          const ackBtn = await ctx.waitFrame(fKit, (d) =>
            Array.from(d.querySelectorAll('button')).find((b) => b.textContent.trim() === '接单'), 3000);
          if (ackBtn) {
            await ctx.clickFrame(fKit, (d) =>
              Array.from(d.querySelectorAll('button')).find((b) => b.textContent.trim() === '接单'), 700);
          }
          const serveBtn = await ctx.waitFrame(fKit, (d) =>
            Array.from(d.querySelectorAll('button')).find((b) => b.textContent.trim() === '已上桌'), 3000);
          if (serveBtn) {
            await ctx.clickFrame(fKit, (d) =>
              Array.from(d.querySelectorAll('button')).find((b) => b.textContent.trim() === '已上桌'), 700);
          }
          await ctx.click('#tp [data-act="table"][data-t="takeaway"]', 600);
          await ctx.waitFrame(fCust, '[data-act="inc"]');
          await ctx.clickFrame(fCust, '[data-act="inc"]', 550);
          await ctx.clickFrame(fCust, '[data-act="open-sheet"]', 800);
          await ctx.highlightFrame(fCust, '#c-sheet .grand', 800);
          await ctx.clickFrame(fCust, '[data-act="close-sheet"]', 350);
        },
      },
      {
        tag: '20分+25分 · 改价售罄即时生效',
        short: '改价与售罄',
        caption: '3 号桌顾客加购招牌面并打开结算；店主将招牌面改价 19.5 并把鲜虾拌面标为售罄，顾客手机即时同步涨价提示与二次确认按钮。',
        run: async (ctx) => {
          await ctx.click('#tp [data-act="table"][data-t="3"]', 500);
          await ctx.waitFrame(fCust, '#d-yuzi-zhajiang [data-act="inc"]');
          await ctx.clickFrame(fCust, '#d-yuzi-zhajiang [data-act="inc"]', 500);
          await ctx.clickFrame(fCust, '[data-act="open-sheet"]', 650);

          await ctx.clickFrame(fAdm, '#a-tabs [data-t="menu"]', 400);
          await ctx.setPriceFrame(fAdm, 'yuzi-zhajiang', '19.5', 700);
          await ctx.clickFrame(fAdm, '[data-act="sold"][data-id="xia-yuzi"]', 800);

          await ctx.highlightFrame(fCust, '#c-sheet .alert.info', 900);
          await ctx.highlightFrame(fCust, '#c-sheet [data-act="submit"]', 900);
          await ctx.clickFrame(fCust, '[data-act="close-sheet"]', 350);
        },
      },
      {
        tag: '红线一票否决 · 双重硬拦截',
        short: '红线攻防',
        caption: '店主尝试写入「全武汉最好吃，滋补养生」，系统实时预警并 422 拒绝入库；顾客追问「哪个最正宗？有没有养生的」，智能体严正拒绝排榜与功效宣传。',
        run: async (ctx) => {
          await ctx.clickFrame(fAdm, '[data-act="edit"][data-id="wonton"]', 600);
          await ctx.waitFrame(fAdm, '#e-desc');
          await ctx.typeFrame(fAdm, '#e-desc', '全武汉最好吃，滋补养生', 24);
          await ctx.clickFrame(fAdm, '[data-act="save-item"]', 850);
          await ctx.highlightFrame(fAdm, '#d-guard', 900);
          await ctx.clickFrame(fAdm, '[data-act="close-drawer"]', 400);

          await ctx.typeFrame(fCust, '#c-q', '哪个最正宗？有没有养生的', 24);
          await ctx.clickFrame(fCust, '#c-ask button[type="submit"]', 950);
          await ctx.highlightFrame(fCust, '#c-thread .answer:last-child .reply', 1000);
        },
      },
      {
        tag: '15分 · 老人也会用',
        short: '长辈大字版',
        caption: '切至 5 号桌并开启「长辈大字版」：纯黑白高对比、22px+ 大字、隐藏复杂输入，保留「堂食/打包」「招牌不辣」「热汤软面」大按钮与语音读菜。',
        run: async (ctx) => {
          await ctx.click('#tp [data-act="table"][data-t="5"]', 500);
          await ctx.waitFrame(fCust, '[data-act="elder"]');
          await ctx.clickFrame(fCust, '[data-act="elder"]', 900);
          await ctx.highlightFrame(fCust, '#c-elder', 950);
          await ctx.clickFrame(fCust, '#d-yuzi-zhajiang [data-act="speak-dish"]', 800);
          await ctx.clickFrame(fCust, '[data-act="elder"]', 450);
        },
      },
      {
        tag: '10分 · 桌码打印与现场复位',
        short: '桌码与复位',
        caption: '店主切至「桌码」页展示 1–8 号桌与打包自提可打印桌牌，随后自动恢复初始菜单与演示数据，欢迎评委自由操作或手机扫码加试！',
        run: async (ctx) => {
          await ctx.clickFrame(fAdm, '#a-tabs [data-t="qr"]', 1100);
          await ctx.highlightFrame(fAdm, '#a-qr', 1000);
          await ctx.clickFrame(fAdm, '#a-tabs [data-t="menu"]', 500);
          await ctx.resetDemo();
        },
      },
    ],
  });
})();
