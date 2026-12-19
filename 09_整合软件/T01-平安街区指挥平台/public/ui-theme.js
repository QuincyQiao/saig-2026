/* 界面外观独立于业务配色。脚本在首张样式表之前执行，切换时不重建页面。 */
(() => {
  'use strict';
  const tag = document.currentScript;
  const root = document.documentElement;
  if (!tag || root.hasAttribute('data-saig-appearance')) return;
  const work = tag.dataset.work;
  const key = 'saig:appearance:' + work;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const modes = ['system', 'light', 'dark'];
  const valid = v => modes.includes(v) ? v : 'system';
  let mode = 'system', group, note, stored = true;
  try { mode = valid(localStorage.getItem(key)); } catch { stored = false; }
  const english = () => root.lang.toLowerCase().startsWith('en');
  const names = () => english() ? ['System', 'Light', 'Dark'] : ['跟随系统', '浅色', '深色'];
  const tr = (zh, en) => english() ? en : zh;
  const meta = name => {
    const nodes = document.querySelectorAll('meta[name="' + name + '"]');
    const el = nodes[0] || document.createElement('meta');
    if (!nodes.length) { el.name = name; document.head.append(el); }
    for (const n of nodes) if (n !== el) n.remove();
    el.removeAttribute('media');
    return el;
  };
  const chrome = meta('theme-color');
  const scheme = meta('color-scheme');
  const light = tag.dataset.light || chrome.content || '#ffffff';
  const dark = tag.dataset.dark;
  root.dataset.uiWork = work;
  root.dataset.uiPage = tag.dataset.page || 'index';
  function apply() {
    const resolved = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    root.dataset.saigAppearance = resolved;
    root.dataset.entTheme = resolved;
    root.dataset.appearanceChoice = mode;
    chrome.content = resolved === 'dark' ? dark : light;
    scheme.content = resolved;
    if (!group) return;
    for (const radio of group.querySelectorAll('input')) radio.checked = radio.value === mode;
    const tone = names()[modes.indexOf(resolved)];
    note.textContent = !stored ? tr('浏览器未允许保存，仅本页有效。', 'Storage unavailable. This page only.') :
      mode === 'system' ? tr('随系统切换，当前为' + tone + '。', 'Matches your device. Currently ' + tone.toLowerCase() + '.') :
      tr('已保存，仅对当前应用生效。', 'Saved for this app on this browser.');
  }
  apply();
  system.addEventListener('change', () => { if (mode === 'system') apply(); });
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) { mode = valid(e.newValue); apply(); }
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted && stored) {
      try { mode = valid(localStorage.getItem(key)); } catch { stored = false; }
      apply();
    }
  });
  // 同屏的顾客端、店主端等子视图只接收同一作品的偏好。
  try { if (parent !== window && parent.document.documentElement.dataset.uiWork === work) return; } catch {}
  const icon = path => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + path + '</svg>';
  const gear = icon('<path d="M9.75 2h4.5l.55 2.55 1.62.94 2.5-.8 2.25 3.9-1.94 1.76v1.9l1.94 1.76-2.25 3.9-2.5-.8-1.62.94-.55 2.55h-4.5l-.55-2.55-1.62-.94-2.5.8-2.25-3.9 1.94-1.76v-1.9L2.83 8.59l2.25-3.9 2.5.8 1.62-.94Z" transform="translate(0 .7)"/><circle cx="12" cy="12" r="3.35"/>');
  const check = icon('<path d="m5 12 4.5 4.5L19 7"/>');
  const close = icon('<path d="m6 6 12 12M6 18 18 6"/>');
  function init() {
    group = document.createElement('fieldset');
    group.className = 'sa-appearance';
    group.innerHTML = '<legend></legend><div class="sa-options">' + modes.map(v =>
      '<label class="sa-option"><input type="radio" name="saig-appearance" value="' + v + '"><span class="sa-tile">' +
      '<span aria-hidden="true" class="sa-window sa-' + v + '"><i></i><i></i><i></i><i></i></span>' +
      '<span class="sa-caption"></span><span class="sa-check">' + check + '</span></span></label>'
    ).join('') + '</div><p class="sa-note" role="status"></p>';
    note = group.querySelector('.sa-note');
    group.addEventListener('change', e => {
      e.stopPropagation();
      mode = valid(e.target.value);
      try {
        if (mode === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, mode);
        stored = true;
      } catch { stored = false; }
      apply();
    });
    for (const type of ['click','input']) group.addEventListener(type,e => e.stopPropagation());
    const native = work === 'T01' && document.querySelector('#drawerConfig .drawer-body');
    const original = native && document.getElementById('btnConfig');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sa-settings';
    button.innerHTML = gear + '<span></span>';
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls','sa-preferences');
    const dialog = document.createElement('dialog');
    dialog.id = 'sa-preferences';
    dialog.setAttribute('aria-labelledby','sa-title');
    dialog.innerHTML = '<div class="sa-head"><strong id="sa-title"></strong><button type="button" class="sa-close">' + close + '</button></div>';
    const dismiss = dialog.querySelector('.sa-close');
    function language() {
      const settings = tr('设置', 'Settings');
      button.title = settings;
      button.setAttribute('aria-label',settings);
      button.lastElementChild.textContent = settings;
      dialog.querySelector('strong').textContent = settings;
      dismiss.setAttribute('aria-label',tr('关闭设置','Close settings'));
      group.querySelector('legend').textContent = tr('外观', 'Appearance');
      group.querySelectorAll('.sa-caption').forEach((el,i) => el.textContent = names()[i]);
      apply();
    }
    language();
    if (native && original) {
      native.prepend(group);
      original.title = '设置';
      original.setAttribute('aria-label','设置');
      document.getElementById('cfgTitle').lastChild.textContent = '设置';
    }
    function openAppearance(e) {
      e.stopPropagation();
      if (!dialog.isConnected) document.body.append(dialog);
      dialog.append(group);
      dialog.showModal();
      group.querySelector('input:checked').focus({preventScroll:true});
    }
    button.addEventListener('click', openAppearance);
    // 台账尚未载入时，参数抽屉读不到配置，先提供独立的外观选项。
    if (original) original.addEventListener('click', e => {
      if (!document.body.classList.contains('is-booting')) return;
      e.stopImmediatePropagation();
      openAppearance(e);
    }, true);
    dismiss.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
    });
    dialog.addEventListener('keydown', e => e.stopPropagation());
    dialog.addEventListener('close', () => {
      if (native && usingNative) native.prepend(group);
      if (usingNative) original.focus({preventScroll:true});
      else if (button.isConnected) button.focus({preventScroll:true});
    });
    const places = tag.dataset.mount.split('|');
    const visible = el => el && el.getClientRects().length && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
    let queued = false, usingNative = false;
    function mount() {
      queued = false;
      usingNative = !!original && visible(original);
      if (usingNative) {
        button.remove();
        if (!dialog.open && group.parentNode!==native) native.prepend(group);
        return;
      }
      for (const selector of places) {
        const slot = [...document.querySelectorAll(selector)].find(visible);
        if (!slot) continue;
        if (native && !dialog.open && group.parentNode===native) group.remove();
        if (button.parentNode !== slot) slot.append(button);
        return;
      }
    }
    function schedule() {
      if (!queued) { queued = true; requestAnimationFrame(mount); }
    }
    mount();
    // 仅动态顶栏需要在角色切换或重绘后重新放回同一个入口。
    if (places.length > 1 || !button.isConnected || tag.hasAttribute('data-dynamic')) {
      const observer = new MutationObserver(() => {
        if (!button.isConnected && !usingNative) schedule();
      });
      observer.observe(document.body,{childList:true,subtree:true});
      // 隐藏登录卡片或打开巡逻视图时，跟随当前可见的顶栏。
      if (typeof ResizeObserver === 'function') {
        const size = new ResizeObserver(schedule);
        size.observe(button);
        if (original) size.observe(original);
      }
      window.addEventListener('resize',schedule);
      window.addEventListener('hashchange',schedule);
      window.addEventListener('pageshow',schedule);
      document.addEventListener('click',schedule,true);
      document.addEventListener('change',schedule,true);
    }
    new MutationObserver(language).observe(root,{attributes:true,attributeFilter:['lang']});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
