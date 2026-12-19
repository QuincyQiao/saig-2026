/* SaigEnterprise — shared enterprise console (white-label, auth, data, tools, integrations, deploy).
 * CSP-safe: no inline handlers, no external resources, all requests relative to ./api/enterprise/. */
(function () {
  'use strict';
  if (window.SaigEnterprise) return;

  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || new URL('./enterprise-console.js', location.href).href;
  var NS = 'http://www.w3.org/2000/svg';
  var IMAGE_LIMIT = 90 * 1024;
  var TABS = [
    { id: 'brand', label: '值班设置' },
    { id: 'auth', label: '岗位权限' },
    { id: 'data', label: '数据' },
    { id: 'tools', label: '打印扫码' },
    { id: 'integrations', label: '集成' },
    { id: 'deploy', label: '部署' }
  ];
  var CHANNELS = [
    { id: 'wecom', label: '企业微信' },
    { id: 'dingtalk', label: '钉钉' },
    { id: 'feishu', label: '飞书' },
    { id: 'custom', label: '自定义 JSON' }
  ];
  var CHANNEL_LABEL = { wecom: '企业微信', wechat: '企业微信', qywx: '企业微信', dingtalk: '钉钉', ding: '钉钉', feishu: '飞书', lark: '飞书', custom: '自定义' };
  var DEPLOY_FILES = [
    { format: 'dockerfile', name: 'Dockerfile' },
    { format: 'compose', name: 'docker-compose.yml' },
    { format: 'env', name: '.env.example' },
    { format: 'sh', name: 'start-enterprise.sh' },
    { format: 'doc', name: 'README_ENTERPRISE.md' }
  ];

  var I = {
    building: ['M4 20V6l8-3 8 3v14', 'M4 20h16', 'M9 20v-4h6v4', 'M9 9h.01', 'M15 9h.01', 'M9 12.5h.01', 'M15 12.5h.01'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    lock: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
    unlock: ['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    download: ['M12 4v11', 'M7.5 10.5L12 15l4.5-4.5', 'M5 19h14'],
    upload: ['M12 15V4', 'M7.5 8.5L12 4l4.5 4.5', 'M5 19h14'],
    trash: ['M5 7h14', 'M10 7V5h4v2', 'M7 7l1 12h8l1-12'],
    plus: ['M12 5v14', 'M5 12h14'],
    printer: ['M7 9V4h10v5', 'M6 17H4v-7h16v7h-2', 'M7 14h10v6H7z'],
    scan: ['M4 8V5a1 1 0 0 1 1-1h3', 'M16 4h3a1 1 0 0 1 1 1v3', 'M20 16v3a1 1 0 0 1-1 1h-3', 'M8 20H5a1 1 0 0 1-1-1v-3', 'M4 12h16'],
    send: ['M4 12l16-8-6 16-3-7z', 'M11 13l9-9'],
    copy: ['M8 8h11v11H8z', 'M5 16V5h11'],
    refresh: ['M19 8a8 8 0 1 0 1 6', 'M19 4v4h-4'],
    file: ['M6 3h8l4 4v14H6z', 'M14 3v4h4'],
    logout: ['M14 5h5v14h-5', 'M10 8l-4 4 4 4', 'M6 12h10'],
    backspace: ['M9 6h11v12H9l-5-6z', 'M12 10l4 4', 'M16 10l-4 4'],
    spark: ['M12 4v4', 'M12 16v4', 'M4 12h4', 'M16 12h4', 'M7 7l2 2', 'M15 15l2 2', 'M17 7l-2 2', 'M9 15l-2 2'],
    phone: ['M8 3h8v18H8z', 'M11 18h2'],
    power: ['M12 4v8', 'M7 6.5a7 7 0 1 0 10 0']
  };

  /* ---------- state ---------- */
  var opts = {};
  var inited = false;
  var root = null, drawer = null, overlay = null, panel = null, tabBar = null, toastEl = null, headSub = null;
  var triggers = [];
  var current = 'brand';
  var isOpen = false;
  var lastFocus = null;
  var session = { commercialMode: false, authenticated: false, staff: null };
  var cfg = null;
  var staffCache = null;
  var installPrompt = null;
  var authWaiters = [];
  var ui = {
    goLiveConfirm: false, keepCatalog: true, pendingImages: {}, csvPreview: null,
    restorePreview: null, restoreConfirm: false, scans: [], firstAdminPin: false
  };

  /* ---------- helpers ---------- */
  function icon(name) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.65');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ent-ico');
    (I[name] || []).forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }

  function h(tag, props) {
    var n = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (ev) { n.addEventListener(ev, v[ev]); });
      else if (k === 'attrs') Object.keys(v).forEach(function (a) { if (v[a] != null && v[a] !== false) n.setAttribute(a, v[a] === true ? '' : v[a]); });
      else if (k === 'data') Object.keys(v).forEach(function (a) { n.dataset[a] = v[a]; });
      else n[k] = v;
    });
    for (var i = 2; i < arguments.length; i++) append(n, arguments[i]);
    return n;
  }
  function append(n, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(n, x); }); return; }
    n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function btn(label, options) {
    options = options || {};
    var cls = 'ent-btn' + (options.kind ? ' is-' + options.kind : '') + (options.icon && !label ? ' is-icon' : '');
    var b = h('button', { class: cls, type: options.type || 'button', disabled: !!options.disabled,
      attrs: { 'aria-label': options.aria || (!label ? options.title : null), title: options.title || null } },
    options.icon ? icon(options.icon) : null, label ? h('span', { text: label }) : null);
    if (options.onClick) b.addEventListener('click', options.onClick);
    return b;
  }
  function field(label, control, hint) {
    var id = control.id || ('ent-f-' + Math.random().toString(36).slice(2, 9));
    control.id = id;
    return h('div', { class: 'ent-field' },
      h('label', { class: 'ent-label', attrs: { for: id }, text: label }),
      control,
      hint ? h('div', { class: 'ent-hint', text: hint }) : null);
  }
  function input(name, value, extra) {
    extra = extra || {};
    return h('input', Object.assign({ class: 'ent-input', name: name, value: value == null ? '' : value, type: 'text', autocomplete: 'off' }, extra));
  }
  function select(name, items, value) {
    var s = h('select', { class: 'ent-input', name: name });
    items.forEach(function (it) {
      var o = h('option', { value: it.id, text: it.label });
      if (it.id === value) o.selected = true;
      s.appendChild(o);
    });
    return s;
  }
  function toggle(checked, label, onChange) {
    var cb = h('input', { type: 'checkbox', class: 'ent-switch-input', checked: !!checked });
    cb.setAttribute('role', 'switch');
    if (onChange) cb.addEventListener('change', function () { onChange(cb.checked, cb); });
    return h('label', { class: 'ent-switch' }, cb, h('span', { class: 'ent-switch-track', attrs: { 'aria-hidden': 'true' } }), h('span', { class: 'ent-switch-label', text: label }));
  }
  function section(title, aside) {
    var body = h('div', { class: 'ent-section-body' });
    var s = h('section', { class: 'ent-section' },
      h('div', { class: 'ent-section-head' }, h('h3', { class: 'ent-section-title', text: title }), aside || null),
      body);
    s.body = body;
    return s;
  }
  function pill(text, tone) {
    return h('span', { class: 'ent-pill' + (tone ? ' is-' + tone : ''), text: text });
  }
  function empty(text) { return h('div', { class: 'ent-empty', text: text }); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function fmtTime(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }
  function formValues(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (e) {
      if (!e.name) return;
      if (e.type === 'checkbox') out[e.name] = e.checked;
      else out[e.name] = e.value;
    });
    return out;
  }
  function busy(button, on) {
    if (!button) return;
    button.disabled = !!on;
    button.classList.toggle('is-busy', !!on);
  }
  function download(name, content, type) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name, class: 'ent-hidden' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = h('textarea', { class: 'ent-offscreen', value: text, readOnly: true });
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error('复制失败'));
    });
  }
  function readFile(file, as) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('文件读取失败')); };
      if (as === 'dataurl') r.readAsDataURL(file); else r.readAsText(file);
    });
  }
  function pickFile(accept) {
    return new Promise(function (resolve) {
      var f = h('input', { type: 'file', accept: accept, class: 'ent-hidden' });
      f.addEventListener('change', function () { resolve(f.files && f.files[0]); f.remove(); });
      document.body.appendChild(f);
      f.click();
    });
  }

  /* ---------- CSV ---------- */
  function parseCsv(text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], val = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { val += '"'; i++; } else q = false; }
        else val += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(val); val = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(val); val = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else val += c;
    }
    if (q) throw new Error('CSV 引号未闭合');
    if (val !== '' || row.length) { row.push(val); rows.push(row); }
    if (!rows.length) throw new Error('CSV 为空');
    var headers = rows.shift().map(function (s) { return s.trim(); });
    var objs = rows.map(function (r, idx) {
      if (r.length !== headers.length) throw new Error('第 ' + (idx + 2) + ' 行列数与表头不一致');
      var o = {};
      headers.forEach(function (k, j) { o[k] = r[j]; });
      return o;
    });
    return { headers: headers, rows: objs };
  }
  function toCsv(headers, rows) {
    function cell(v) {
      var s = v == null ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var lines = [headers.map(cell).join(',')];
    (rows || []).forEach(function (r) {
      lines.push(headers.map(function (k) { return cell(Array.isArray(r) ? r[headers.indexOf(k)] : r[k]); }).join(','));
    });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  /* ---------- API ---------- */
  function apiUrl(path) {
    return new URL('./api/enterprise/' + path, location.href);
  }
  function api(path, options) {
    options = options || {};
    var init = { method: options.method || 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    return window.DutyNet.request(apiUrl(path), init).then(function (res) {
      return res.text().then(function (text) {
        var data = text;
        try { data = text ? JSON.parse(text) : {}; } catch (e) { /* raw text */ }
        if (!res.ok || (data && typeof data === 'object' && data.ok === false)) {
          var err = new Error(window.DutyNet.message(data && data.error, res.status));
          err.status = res.status;
          if (res.status === 401 && !options.quiet401) onUnauthorized();
          throw err;
        }
        return data;
      });
    });
  }
  function onUnauthorized() {
    session.authenticated = false;
    session.staff = null;
    updateTriggers();
    if (isOpen && current !== 'auth') openTab('auth');
    else if (isOpen) render();
  }

  /* ---------- theme ---------- */
  function detectTheme() {
    var forced = opts.theme || document.documentElement.getAttribute('data-ent-theme') ||
      (document.body && document.body.getAttribute('data-ent-theme'));
    if (forced === 'dark' || forced === 'light') return forced;
    var nodes = [document.body, document.documentElement];
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i]) continue;
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(getComputedStyle(nodes[i]).backgroundColor || '');
      if (m && (m[4] === undefined || Number(m[4]) > 0.5)) {
        var lum = (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255;
        return lum < 0.5 ? 'dark' : 'light';
      }
    }
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme() {
    var t = detectTheme();
    [root].concat(triggers).forEach(function (n) { if (n) n.setAttribute('data-ent-theme', t); });
  }

  /* ---------- brand ---------- */
  function applyBrand() {
    if (!cfg || !cfg.config) return;
    var c = cfg.config;
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.accentColor || '')) {
      document.documentElement.style.setProperty('--brand-accent', c.accentColor);
      if (root) root.style.setProperty('--ent-brand', c.accentColor);
    }
    var map = opts.brandSelectors || {};
    var textKeys = ['brandName', 'subtitle', 'address', 'contactPhone', 'businessHours'];
    textKeys.forEach(function (k) {
      if (!map[k] || !c[k]) return;
      document.querySelectorAll(map[k]).forEach(function (n) { n.textContent = c[k]; });
    });
    [['logo', 'logoDataUrl'], ['logoDataUrl', 'logoDataUrl'], ['paymentQr', 'paymentQrDataUrl'], ['paymentQrDataUrl', 'paymentQrDataUrl']].forEach(function (pair) {
      var sel = map[pair[0]];
      if (!sel) return;
      var v = c[pair[1]];
      document.querySelectorAll(sel).forEach(function (n) {
        if (n.tagName === 'IMG') { if (v) { n.src = v; n.hidden = false; } else n.hidden = true; }
        else if (v) n.style.setProperty('background-image', 'url("' + v.replace(/"/g, '%22') + '")');
      });
    });
    if (map.title && c.brandName) document.title = c.brandName;
    if (typeof opts.onBrandApplied === 'function') {
      try { opts.onBrandApplied(Object.assign({}, c), cfg); } catch (e) { /* host error */ }
    }
  }

  /* ---------- session ---------- */
  function refreshSession() {
    return api('session', { quiet401: true }).then(function (s) {
      session = { commercialMode: !!s.commercialMode, authenticated: !!s.authenticated, staff: s.staff || null };
      updateTriggers();
      if (session.authenticated || !session.commercialMode) flushWaiters(true);
      return Object.assign({}, session);
    }).catch(function () { return Object.assign({}, session); });
  }
  function loadConfig() {
    return api('config').then(function (data) {
      cfg = data;
      session.commercialMode = !!data.commercialMode;
      applyBrand();
      updateTriggers();
      return data;
    });
  }
  function flushWaiters(ok) {
    var list = authWaiters; authWaiters = [];
    list.forEach(function (fn) { fn(ok); });
  }
  function requireAuthIfLocked() {
    return refreshSession().then(function (s) {
      if (!s.commercialMode || s.authenticated) return true;
      return new Promise(function (resolve) {
        authWaiters.push(resolve);
        openTab('auth');
      });
    });
  }
  function isAdmin() {
    if (!session.commercialMode) return true;
    var roles = (cfg && cfg.adminRoles) || ['admin'];
    return !!(session.staff && roles.indexOf(session.staff.role) >= 0);
  }

  /* ---------- triggers ---------- */
  function badgeText() {
    if (!session.commercialMode) return '演练免密';
    return session.authenticated ? '分岗登录' : '分岗登录 未登录';
  }
  function makeTrigger(floating) {
    var b = h('button', { type: 'button', class: 'ent-trigger' + (floating ? ' is-floating' : ''), attrs: { 'aria-haspopup': 'dialog' } },
      icon('building'), h('span', { class: 'ent-trigger-label', text: '岗位与数据' }), h('span', { class: 'ent-trigger-badge' }));
    b.addEventListener('click', function () { open(); });
    return b;
  }
  function mountTriggers() {
    triggers.forEach(function (t) { t.remove(); });
    triggers = [];
    var targets = opts.mountSelector ? Array.prototype.slice.call(document.querySelectorAll(opts.mountSelector)) : [];
    targets.forEach(function (t) { var b = makeTrigger(false); t.appendChild(b); triggers.push(b); });
    if (!targets.length && !opts.hideFloatingTrigger) {
      var f = makeTrigger(true);
      document.body.appendChild(f);
      triggers.push(f);
    }
    updateTriggers();
  }
  function updateTriggers() {
    var text = badgeText();
    var tone = session.commercialMode ? (session.authenticated ? 'ok' : 'warn') : 'neutral';
    triggers.forEach(function (t) {
      var b = t.querySelector('.ent-trigger-badge');
      if (b) { b.textContent = text; b.setAttribute('data-tone', tone); }
      t.setAttribute('aria-label', '岗位与数据，' + text);
    });
    if (headSub) {
      headSub.textContent = '';
      headSub.appendChild(pill(text, tone));
      if (session.authenticated && session.staff) headSub.appendChild(h('span', { class: 'ent-head-user', text: session.staff.name }));
    }
  }

  /* ---------- drawer ---------- */
  function buildDrawer() {
    root = h('div', { class: 'ent-root', attrs: { 'data-ent-app': opts.appId || '' } });
    overlay = h('div', { class: 'ent-overlay', on: { click: close } });
    var title = h('h2', { class: 'ent-title', text: '岗位与数据' });
    headSub = h('div', { class: 'ent-head-sub' });
    var closeBtn = btn('', { icon: 'close', title: '关闭', onClick: close });
    closeBtn.classList.add('is-ghost');
    tabBar = h('div', { class: 'ent-tabs', attrs: { role: 'tablist', 'aria-label': '控制台分区' } });
    TABS.forEach(function (t) {
      var tb = h('button', { type: 'button', class: 'ent-tab', text: t.label, attrs: { role: 'tab', id: 'ent-tab-' + t.id, 'aria-controls': 'ent-panel' }, data: { tab: t.id } });
      tb.addEventListener('click', function () { openTab(t.id); });
      tabBar.appendChild(tb);
    });
    tabBar.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = TABS.findIndex(function (t) { return t.id === current; });
      i = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
      openTab(TABS[i].id);
      var nb = tabBar.querySelector('[data-tab="' + TABS[i].id + '"]');
      if (nb) nb.focus();
    });
    panel = h('div', { class: 'ent-panel', id: 'ent-panel', attrs: { role: 'tabpanel', tabindex: '-1' } });
    toastEl = h('div', { class: 'ent-toast', attrs: { role: 'status', 'aria-live': 'polite' } });
    drawer = h('aside', { class: 'ent-drawer', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ent-drawer-title' } },
      h('header', { class: 'ent-head' },
        h('div', { class: 'ent-head-main' }, title, headSub),
        closeBtn),
      tabBar, panel, toastEl);
    title.id = 'ent-drawer-title';
    root.appendChild(overlay);
    root.appendChild(drawer);
    document.body.appendChild(root);
    document.addEventListener('keydown', function (e) {
      if (!isOpen || document.querySelector('.sqr-mask')) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') {
        if (!drawer.contains(document.activeElement)) { e.preventDefault(); panel.focus(); }
        else trapFocus(e);
      }
    });
  }
  function trapFocus(e) {
    var f = drawer.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select,textarea,a[href],[tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  var toastTimer = 0;
  function toast(text, tone) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.setAttribute('data-tone', tone || 'info');
    toastEl.classList.add('is-in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-in'); }, tone === 'err' ? 4200 : 2400);
  }
  function fail(err) { toast((err && err.message) || '操作失败', 'err'); }

  function open(tabId) {
    if (!inited) init({});
    if (tabId) current = tabId;
    applyTheme();
    lastFocus = document.activeElement;
    isOpen = true;
    root.classList.add('is-open');
    document.documentElement.classList.add('ent-lock-scroll');
    render();
    setTimeout(function () { var tb = tabBar.querySelector('[data-tab="' + current + '"]'); if (tb) tb.focus(); }, 30);
    refreshSession().then(function () { if (isOpen) updateTriggers(); });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('is-open');
    document.documentElement.classList.remove('ent-lock-scroll');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* noop */ } }
  }
  function openTab(tabId) {
    if (!TABS.some(function (t) { return t.id === tabId; })) tabId = 'brand';
    current = tabId;
    if (!isOpen) { open(tabId); return; }
    render();
  }

  function render() {
    if (!panel) return;
    Array.prototype.forEach.call(tabBar.children, function (tb) {
      var on = tb.dataset.tab === current;
      tb.classList.toggle('is-active', on);
      tb.setAttribute('aria-selected', on ? 'true' : 'false');
      tb.tabIndex = on ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', 'ent-tab-' + current);
    panel.textContent = '';
    var tab = current;
    var needsAuth = session.commercialMode && !session.authenticated && tab !== 'auth' && tab !== 'tools';
    if (needsAuth) {
      var s = section('需要登录');
      s.body.appendChild(empty('分岗登录已开启，登录后可管理此分区。'));
      s.body.appendChild(h('div', { class: 'ent-actions' }, btn('去登录', { kind: 'primary', icon: 'lock', onClick: function () { openTab('auth'); } })));
      panel.appendChild(s);
      return;
    }
    var p = cfg ? Promise.resolve(cfg) : loadConfig();
    panel.appendChild(h('div', { class: 'ent-loading', text: '加载中' }));
    p.then(function () {
      if (current !== tab) return;
      panel.textContent = '';
      var fn = { brand: renderBrand, auth: renderAuth, data: renderData, tools: renderTools, integrations: renderIntegrations, deploy: renderDeploy }[tab];
      fn(panel);
    }).catch(function (err) {
      if (current !== tab) return;
      panel.textContent = '';
      panel.appendChild(empty((err && err.message) || '加载失败'));
      panel.appendChild(h('div', { class: 'ent-actions' }, btn('重试', { icon: 'refresh', onClick: function () { cfg = null; render(); } })));
    });
  }

  /* ---------- tab: brand ---------- */
  function renderBrand(host) {
    var c = cfg.config || {};
    var steps = [
      { label: '设置平台名称', done: !!c.brandName && c.brandName !== cfg.appTitle, go: function () { var f = host.querySelector('input[name="brandName"]'); if (f) f.focus(); } },
      { label: '开启分岗登录', done: !!cfg.commercialMode, go: function () { openTab('auth'); } },
      { label: '切换新班台账', done: !!c.onboardingCompleted, go: function () { var g = host.querySelector('.ent-golive'); if (g) g.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
    ];
    var doneCount = steps.filter(function (s) { return s.done; }).length;
    var wiz = section('启用指引', h('span', { class: 'ent-count', text: doneCount + ' / 3' }));
    var ol = h('ol', { class: 'ent-steps' });
    var nextIdx = steps.findIndex(function (s) { return !s.done; });
    steps.forEach(function (s, i) {
      var state = s.done ? 'done' : (i === nextIdx ? 'current' : 'todo');
      var li = h('li', { class: 'ent-step is-' + state },
        h('button', { type: 'button', class: 'ent-step-btn', on: { click: s.go } },
          h('span', { class: 'ent-step-dot' }, s.done ? icon('check') : String(i + 1)),
          h('span', { class: 'ent-step-label', text: s.label }),
          h('span', { class: 'ent-step-state', text: s.done ? '完成' : (state === 'current' ? '进行中' : '待办') })));
      ol.appendChild(li);
    });
    wiz.body.appendChild(ol);
    host.appendChild(wiz);

    /* white label form */
    var form = h('form', { class: 'ent-form', attrs: { novalidate: true } });
    var color = h('input', { type: 'color', class: 'ent-color', name: 'accentColorPicker', value: /^#[0-9a-f]{6}$/i.test(c.accentColor || '') ? c.accentColor : '#2563eb', attrs: { 'aria-label': '主题色选择' } });
    var colorText = input('accentColor', c.accentColor || '#2563eb', { maxLength: 7, spellcheck: false, attrs: { 'aria-label': '主题色' } });
    colorText.classList.add('is-mono');
    color.addEventListener('input', function () { colorText.value = color.value; });
    colorText.addEventListener('input', function () { if (/^#[0-9a-f]{6}$/i.test(colorText.value)) color.value = colorText.value; });
    form.appendChild(h('div', { class: 'ent-grid' },
      field('平台名称', input('brandName', c.brandName, { required: true, maxLength: 80 })),
      field('副标题', input('subtitle', c.subtitle, { maxLength: 120 })),
      field('门店地址', input('address', c.address, { maxLength: 200 })),
      field('联系电话', input('contactPhone', c.contactPhone, { maxLength: 40, inputMode: 'tel' })),
      field('值班时段', input('businessHours', c.businessHours, { maxLength: 80, placeholder: '09:00-21:00' })),
      h('div', { class: 'ent-field' }, h('span', { class: 'ent-label', text: '主题色' }), h('div', { class: 'ent-inline' }, color, colorText))));

    for (const k of ['address','contactPhone']) {
      form.elements[k].disabled = true;
      form.elements[k].closest('.ent-field').hidden = true;
    }
    if (!cfg.syntheticOnly) {
      var imgs = h('div', { class: 'ent-grid' });
      [['logoDataUrl', 'Logo'], ['paymentQrDataUrl', '收款码']].forEach(function (pair) {
        imgs.appendChild(imageField(pair[0], pair[1], c));
      });
      form.appendChild(imgs);
    }
    var saveBtn = btn('保存设置', { kind: 'primary', type: 'submit', icon: 'check' });
    form.appendChild(h('div', { class: 'ent-actions' }, saveBtn));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = formValues(form);
      if (!v.brandName.trim()) { toast('请填写平台名称', 'err'); form.brandName.focus(); return; }
      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.accentColor)) { toast('主题色格式应为 #RRGGBB', 'err'); colorText.focus(); return; }
      var patch = { brandName: v.brandName.trim(), subtitle: v.subtitle, businessHours: v.businessHours, accentColor: v.accentColor };
      if (!cfg.syntheticOnly) Object.keys(ui.pendingImages).forEach(function (k) { patch[k] = ui.pendingImages[k]; });
      busy(saveBtn, true);
      api('config', { method: 'PUT', body: { config: patch } }).then(function (data) {
        cfg = data; ui.pendingImages = {};
        applyBrand(); toast('设置已保存', 'ok'); render();
      }).catch(fail).then(function () { busy(saveBtn, false); });
    });
    var wl = section('白标信息');
    wl.body.appendChild(form);
    host.appendChild(wl);

    /* go live */
    var gl = section('新班台账', c.onboardingCompleted ? pill('已启用', 'ok') : pill('演示中', 'neutral'));
    gl.classList.add('ent-golive');
    if (c.onboardingCompleted) {
      gl.body.appendChild(empty('已启用值班台账，仅接受合成事件。'));
    } else if (!ui.goLiveConfirm) {
      gl.body.appendChild(toggle(ui.keepCatalog, '保留规则与点位配置', function (v) { ui.keepCatalog = v; }));
      gl.body.appendChild(h('div', { class: 'ent-actions' },
        btn('切换新班台账', { kind: 'danger', icon: 'power', onClick: function () { ui.goLiveConfirm = true; render(); } })));
    } else {
      var box = h('div', { class: 'ent-confirm', attrs: { role: 'alertdialog', 'aria-label': '确认切换新班台账' } },
        h('p', { class: 'ent-confirm-text', text: '将清空当前全部告警、派遣和交接记录' + (ui.keepCatalog ? '，保留规则与点位配置' : '，规则重置为初始值') + '。系统会先自动备份。' }));
      var goBtn = btn('切换新班台账并清空演示数据', { kind: 'danger', icon: 'power' });
      goBtn.addEventListener('click', function () {
        busy(goBtn, true);
        api('go-live', { method: 'POST', body: { confirm: true, keepCatalog: ui.keepCatalog } }).then(function (res) {
          ui.goLiveConfirm = false;
          toast('已切换新班台账，自动备份 ' + (res.backup || ''), 'ok');
          if (typeof opts.onGoLiveCompleted === 'function') { try { opts.onGoLiveCompleted(res); } catch (e) { /* host */ } }
          return loadConfig().then(render);
        }).catch(function (err) { busy(goBtn, false); fail(err); });
      });
      box.appendChild(h('div', { class: 'ent-actions' }, btn('取消', { onClick: function () { ui.goLiveConfirm = false; render(); } }), goBtn));
      gl.body.appendChild(box);
    }
    host.appendChild(gl);
  }

  function imageField(key, label, c) {
    var val = Object.prototype.hasOwnProperty.call(ui.pendingImages, key) ? ui.pendingImages[key] : c[key];
    var preview = h('div', { class: 'ent-thumb' + (val ? '' : ' is-empty') });
    if (val) preview.appendChild(h('img', { src: val, alt: label }));
    else preview.appendChild(icon('file'));
    var up = btn(val ? '更换' : '上传', { icon: 'upload' });
    up.addEventListener('click', function () {
      pickFile('image/png,image/jpeg,image/webp,image/svg+xml').then(function (file) {
        if (!file) return;
        if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { toast('仅支持 PNG / JPG / WebP / SVG', 'err'); return; }
        if (file.size > IMAGE_LIMIT) { toast(label + ' 需小于 90KB，当前 ' + Math.ceil(file.size / 1024) + 'KB', 'err'); return; }
        readFile(file, 'dataurl').then(function (d) { ui.pendingImages[key] = d; render(); toast(label + ' 待保存', 'info'); }).catch(fail);
      });
    });
    var rm = val ? btn('移除', { icon: 'trash', kind: 'quiet', onClick: function () { ui.pendingImages[key] = ''; render(); } }) : null;
    return h('div', { class: 'ent-field' }, h('span', { class: 'ent-label', text: label + '（≤90KB）' }),
      h('div', { class: 'ent-image-row' }, preview, h('div', { class: 'ent-inline' }, up, rm)));
  }

  /* ---------- tab: auth ---------- */
  function roleLabel(id) {
    return id === 'commander' ? '指挥席' : id === 'patrol' ? '巡逻岗' : '值班岗';
  }
  function renderAuth(host) {
    var st = section('当前状态');
    var rows = h('div', { class: 'ent-list' });
    rows.appendChild(listRow('分岗登录', session.commercialMode ? pill('已开启', 'ok') : pill('演练免密', 'neutral')));
    rows.appendChild(listRow('登录身份', session.authenticated && session.staff ? h('span', { text: session.staff.name + ' · ' + roleLabel(session.staff.role) }) : h('span', { class: 'ent-muted', text: '未登录' })));
    st.body.appendChild(rows);
    if (session.authenticated) {
      st.body.appendChild(h('div', { class: 'ent-actions' }, btn('退出登录', { icon: 'logout', onClick: function (e) {
        var b = e.currentTarget; busy(b, true);
        api('logout', { method: 'POST', body: {} }).then(function () {
          session.authenticated = false; session.staff = null; staffCache = null;
          location.reload();
        }).catch(fail).then(function () { busy(b, false); });
      } })));
    }
    host.appendChild(st);

    if (session.commercialMode && !session.authenticated) {
      host.appendChild(loginPanel());
      return;
    }

    /* lock mode */
    var lock = section('分岗登录');
    var pinWrap = h('div', { class: 'ent-subform' });
    var adminPin = input('adminPin', '', { type: 'password', inputMode: 'numeric', maxLength: 16, pattern: '[0-9]*', autocomplete: 'new-password' });
    pinWrap.appendChild(field('设置管理员 口令（4–16 位数字）', adminPin));
    pinWrap.hidden = !ui.firstAdminPin;
    var sw = toggle(session.commercialMode, session.commercialMode ? '已开启，按岗位授权' : '开启后查看与操作均需岗位登录', function (on, cb) {
      var body = { commercialMode: on };
      if (on && ui.firstAdminPin) {
        if (!/^\d{4,16}$/.test(adminPin.value)) { cb.checked = false; toast('请先设置 4–16 位数字管理员 口令', 'err'); adminPin.focus(); return; }
        body.adminPin = adminPin.value;
      }
      cb.disabled = true;
      api('lock-mode', { method: 'POST', body: body }).then(function (res) {
        session.commercialMode = !!res.commercialMode;
        if (cfg) cfg.commercialMode = session.commercialMode;
        ui.firstAdminPin = false;
        toast(res.commercialMode ? '分岗登录已开启' : '已切回演练免密', 'ok');
        location.reload();
      }).catch(function (err) {
        cb.checked = !on; cb.disabled = false;
        if (/首次启用/.test(err.message)) { ui.firstAdminPin = true; pinWrap.hidden = false; adminPin.focus(); }
        fail(err);
      });
    });
    lock.body.appendChild(sw);
    lock.body.appendChild(pinWrap);
    host.appendChild(lock);

    /* staff */
    var staffSec = section('岗位', btn('', { icon: 'refresh', title: '刷新', onClick: function () { staffCache = null; render(); } }));
    var listHost = h('div');
    staffSec.body.appendChild(listHost);
    host.appendChild(staffSec);
    if (!isAdmin()) { listHost.appendChild(empty('仅管理员可管理岗位。')); return; }
    listHost.appendChild(h('div', { class: 'ent-loading', text: '加载中' }));
    var p = staffCache ? Promise.resolve(staffCache) : api('staff');
    p.then(function (data) {
      staffCache = data;
      var admins = data.adminRoles || [];
      ui.firstAdminPin = !data.staff.some(function (s) { return s.active && admins.indexOf(s.role) >= 0; });
      pinWrap.hidden = !(ui.firstAdminPin && !session.commercialMode);
      listHost.textContent = '';
      listHost.appendChild(staffTable(data));
      listHost.appendChild(staffForm(data));
    }).catch(function (err) { listHost.textContent = ''; listHost.appendChild(empty(err.message)); });
  }

  function listRow(label, value) {
    return h('div', { class: 'ent-row' }, h('span', { class: 'ent-row-label', text: label }), h('span', { class: 'ent-row-value' }, value));
  }

  function staffTable(data) {
    if (!data.staff.length) return empty('还没有岗位。');
    var tb = h('tbody');
    data.staff.forEach(function (s) {
      var toggleBtn = btn(s.active ? '停用' : '启用', { kind: 'quiet' });
      toggleBtn.addEventListener('click', function () {
        busy(toggleBtn, true);
        api('staff', { method: 'POST', body: { id: s.id, active: !s.active } }).then(function () {
          staffCache = null; toast(s.active ? '已停用' : '已启用', 'ok'); render();
        }).catch(function (err) { busy(toggleBtn, false); fail(err); });
      });
      var del = btn('', { icon: 'trash', kind: 'quiet', title: '删除 ' + s.name });
      del.addEventListener('click', function () {
        if (del.dataset.armed !== '1') {
          del.dataset.armed = '1'; del.classList.add('is-armed'); del.setAttribute('title', '再次点击确认删除');
          toast('再次点击确认删除 ' + s.name, 'warn');
          setTimeout(function () { del.dataset.armed = ''; del.classList.remove('is-armed'); }, 3000);
          return;
        }
        busy(del, true);
        api('staff/' + encodeURIComponent(s.id), { method: 'DELETE' }).then(function () {
          staffCache = null; toast('已删除', 'ok'); render();
        }).catch(function (err) { busy(del, false); fail(err); });
      });
      tb.appendChild(h('tr', null,
        h('td', { class: 'ent-ellipsis', text: s.name + '（' + s.id + '）' }),
        h('td', { text: roleLabel(s.role) }),
        h('td', null, pill(s.active ? '在职' : '停用', s.active ? 'ok' : 'neutral')),
        h('td', { class: 'ent-num ent-hide-sm', text: fmtTime(s.createdAt) }),
        h('td', { class: 'ent-cell-actions' }, toggleBtn, del)));
    });
    return h('div', { class: 'ent-table-wrap' }, h('table', { class: 'ent-table' },
      h('thead', null, h('tr', null, h('th', { text: '岗位代号' }), h('th', { text: '角色' }), h('th', { text: '状态' }), h('th', { class: 'ent-hide-sm', text: '创建' }), h('th', { class: 'ent-cell-actions', text: '' }))), tb));
  }

  function staffForm(data) {
    var form = h('form', { class: 'ent-form ent-subform', attrs: { novalidate: true } });
    var roles = (data.roles || ['admin', 'staff']).map(function (r) { return { id: r, label: roleLabel(r) }; });
    form.appendChild(h('div', { class: 'ent-grid is-3' },
      field('岗位代号', input('name', '', { maxLength: 80, required: true })),
      field('角色', select('role', roles, roles[roles.length - 1].id)),
      field('口令', input('pin', '', { type: 'password', inputMode: 'numeric', maxLength: 16, pattern: '[0-9]*', autocomplete: 'new-password', placeholder: '4–16 位数字' }))));
    var teams = typeof opts.patrolUnits === 'function' ? opts.patrolUnits() : [];
    var account = input('dutyId','',{ placeholder: '英文字母、数字或短横线', maxLength: 30 });
    var units = select('unitId', teams.map(function (u) { return { id: u.id, label: u.name + '（' + u.id + '）' }; }));
    var commandField = field('登录编号', account);
    var unitField = field('绑定巡逻组与登录编号', units);
    function switchRole() {
      var patrol = form.elements.role.value === 'patrol';
      commandField.hidden = patrol;
      unitField.hidden = !patrol;
    }
    form.elements.role.addEventListener('change', switchRole);
    switchRole();
    form.appendChild(commandField);
    form.appendChild(unitField);
    form.appendChild(h('div', { class:'ent-muted', text:'用岗亭、班组等代号，勿填写个人信息。每个巡逻组独立登录。' }));
    var add = btn('添加岗位', { kind: 'primary', icon: 'plus', type: 'submit' });
    form.appendChild(h('div', { class: 'ent-actions' }, add));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = formValues(form);
      if (!v.name.trim()) { toast('请填写岗位代号', 'err'); return; }
      if (!/^\d{4,16}$/.test(v.pin)) { toast('口令 需为 4–16 位数字', 'err'); return; }
      var id = v.role === 'patrol' ? v.unitId : v.dutyId.trim();
      if (!/^[\w-]{1,30}$/.test(id) || /^(api|admin)$/i.test(id) || (v.role !== 'patrol' && teams.some(function (u) {return u.id === id;}))) {
        toast('请填写有效且独立的登录编号', 'err'); return;
      }
      if (data.staff.some(function (s) {return s.id === id;})) { toast('此登录编号已绑定岗位', 'err'); return; }
      busy(add, true);
      api('staff', { method: 'POST', body: { id: id, dutyCode: v.name.trim(), role: v.role, pin: v.pin } }).then(function () {
        staffCache = null; toast('已添加 ' + v.name.trim(), 'ok'); render();
      }).catch(function (err) { busy(add, false); fail(err); });
    });
    return form;
  }

  function loginPanel() {
    var s = section('岗位登录');
    var form = h('form', { class: 'ent-login', attrs: { novalidate: true } });
    var account = input('account', '', { placeholder: 'admin 或岗位岗位代号', maxLength: 96, autocomplete: 'username' });
    var pin = input('pin', '', { type: 'password', inputMode: 'numeric', maxLength: 16, pattern: '[0-9]*', autocomplete: 'current-password', placeholder: '口令' });
    pin.classList.add('ent-pin-input');
    var keypad = h('div', { class: 'ent-keypad', attrs: { 'aria-label': '数字键盘' } });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'].forEach(function (k) {
      var b;
      if (k === 'clear') b = btn('清除', { kind: 'key', onClick: function () { pin.value = ''; pin.focus(); } });
      else if (k === 'back') b = btn('', { kind: 'key', icon: 'backspace', title: '退格', onClick: function () { pin.value = pin.value.slice(0, -1); pin.focus(); } });
      else b = btn(k, { kind: 'key', onClick: function () { if (pin.value.length < 16) pin.value += k; } });
      keypad.appendChild(b);
    });
    var go = btn('登录', { kind: 'primary', icon: 'unlock', type: 'submit' });
    form.appendChild(field('账号', account));
    form.appendChild(field('口令', pin));
    form.appendChild(keypad);
    form.appendChild(h('div', { class: 'ent-actions is-stretch' }, go));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!/^\d{4,16}$/.test(pin.value)) { toast('口令 需为 4–16 位数字', 'err'); pin.focus(); return; }
      var a = account.value.trim();
      var body = { pin: pin.value };
      if (a) body.staffId = a;
      busy(go, true);
      api('login', { method: 'POST', body: body, quiet401: true }).then(function (res) {
        session = { commercialMode: !!res.commercialMode, authenticated: true, staff: res.staff };
        staffCache = null;
        updateTriggers();
        toast('欢迎，' + res.staff.name, 'ok');
        flushWaiters(true);
        location.reload();
      }).catch(function (err) { busy(go, false); pin.value = ''; pin.focus(); fail(err); });
    });
    s.body.appendChild(form);
    setTimeout(function () { pin.focus(); }, 40);
    return s;
  }

  /* ---------- tab: data ---------- */
  function csvList() {
    var list = Array.isArray(opts.csvActions) ? opts.csvActions.slice() : [];
    var known = {};
    list.forEach(function (a) { known[a.id] = true; });
    ((cfg && cfg.csvSchemas) || []).forEach(function (s) {
      if (s && s.id && !known[s.id]) list.push({ id: s.id, label: s.label || s.name || s.id, headers: s.headers || s.columns || [], templateRows: s.sample || s.templateRows });
    });
    return list;
  }

  function renderData(host) {
    var sec = section('台账导出');
    var actions = csvList();
    if (!actions.length) sec.body.appendChild(empty('当前应用没有可导入的表。'));
    actions.forEach(function (a) {
      var tpl = btn('模板', { icon: 'file', onClick: function () { downloadTemplate(a); } });
      var imp = btn('导入', { icon: 'upload', onClick: function () { startImport(a); } });
      var canExport = typeof a.onExport === 'function' || a.exportUrl;
      var exp = canExport ? btn('导出', { icon: 'download', onClick: function (e) { runExport(a, e.currentTarget); } }) : null;
      var row = h('div', { class: 'ent-row is-action' },
        h('div', { class: 'ent-row-main' }, h('span', { class: 'ent-row-title', text: a.label || a.id }),
          a.headers && a.headers.length ? h('span', { class: 'ent-row-meta', text: a.headers.join(' · ') }) : null),
        h('div', { class: 'ent-inline' }, a.importUrl || a.onImport ? [tpl, imp] : null, exp));
      sec.body.appendChild(row);
      if (ui.csvPreview && ui.csvPreview.id === a.id) sec.body.appendChild(csvPreviewBox(a));
    });
    host.appendChild(sec);

    var bk = section('整库备份');
    var dl = btn('下载备份', { kind: 'primary', icon: 'download' });
    dl.addEventListener('click', function () {
      busy(dl, true);
      api('backup').then(function (data) {
        download((cfg.appId || 'app') + '-backup-' + stamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
        toast('备份已下载', 'ok');
      }).catch(fail).then(function () { busy(dl, false); });
    });
    var rs = btn('从备份恢复', { icon: 'upload' });
    rs.addEventListener('click', function () {
      pickFile('application/json,.json').then(function (file) {
        if (!file) return;
        if (file.size > 32 * 1024 * 1024) { toast('备份文件超过 32MB', 'err'); return; }
        readFile(file).then(function (text) {
          var data;
          try { data = JSON.parse(text); } catch (e) { throw new Error('不是有效的 JSON 文件'); }
          var b = data && data.backup ? data.backup : data;
          ui.restorePreview = { name: file.name, size: file.size, data: b, issues: checkBackup(b) };
          ui.restoreConfirm = false;
          render();
        }).catch(fail);
      });
    });
    bk.body.appendChild(h('div', { class: 'ent-actions is-start' }, dl, rs));
    if (ui.restorePreview) bk.body.appendChild(restorePreviewBox());
    host.appendChild(bk);
  }

  function downloadTemplate(a) {
    if (a.templateUrl) {
      var link = h('a', { href: new URL(a.templateUrl, location.href).href, download: '', class: 'ent-hidden' });
      document.body.appendChild(link); link.click(); link.remove();
      return;
    }
    var headers = a.headers || [];
    if (!headers.length) { toast('该表没有定义表头', 'err'); return; }
    download((a.filename || a.id) + '-模板.csv', toCsv(headers, a.templateRows || []), 'text/csv;charset=utf-8');
  }

  function startImport(a) {
    pickFile('.csv,text/csv').then(function (file) {
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { toast('CSV 超过 5MB', 'err'); return; }
      readFile(file).then(function (text) {
        var parsed = parseCsv(text);
        var missing = (a.headers || []).filter(function (k) { return parsed.headers.indexOf(k) < 0; });
        ui.csvPreview = { id: a.id, name: file.name, text: text, headers: parsed.headers, rows: parsed.rows, missing: missing };
        render();
      }).catch(fail);
    });
  }

  function csvPreviewBox(a) {
    var p = ui.csvPreview;
    var box = h('div', { class: 'ent-preview' });
    box.appendChild(h('div', { class: 'ent-preview-head' },
      h('span', { class: 'ent-ellipsis', text: p.name }),
      h('span', { class: 'ent-num ent-muted', text: '共 ' + p.rows.length + ' 行，预览前 ' + Math.min(5, p.rows.length) + ' 行' })));
    if (p.missing.length) box.appendChild(h('div', { class: 'ent-alert is-err', text: '缺少列：' + p.missing.join('、') }));
    var thead = h('tr', null, p.headers.map(function (k) { return h('th', { text: k }); }));
    var tbody = h('tbody', null, p.rows.slice(0, 5).map(function (r) {
      return h('tr', null, p.headers.map(function (k) { return h('td', { class: 'ent-ellipsis', text: r[k] }); }));
    }));
    box.appendChild(h('div', { class: 'ent-table-wrap' }, h('table', { class: 'ent-table is-compact' }, h('thead', null, thead), tbody)));
    var go = btn('确认导入 ' + p.rows.length + ' 行', { kind: 'primary', icon: 'check', disabled: !!p.missing.length || !p.rows.length });
    go.addEventListener('click', function () {
      busy(go, true);
      var job;
      if (typeof a.onImport === 'function') job = Promise.resolve(a.onImport(p.rows, { headers: p.headers, text: p.text, fileName: p.name }));
      else if (a.importUrl) {
        job = fetch(new URL(a.importUrl, location.href), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'text/csv;charset=utf-8' }, body: p.text })
          .then(function (res) { return res.json().catch(function () { return {}; }).then(function (d) { if (!res.ok || d.ok === false) throw new Error(window.DutyNet.message(d.error, res.status)); return d; }); });
      } else job = Promise.reject(new Error('当前应用未接入导入'));
      job.then(function (res) {
        ui.csvPreview = null;
        var n = res && (res.imported != null ? res.imported : res.count);
        toast('已导入 ' + (n != null ? n : p.rows.length) + ' 行', 'ok');
        render();
      }).catch(function (err) { busy(go, false); fail(err); });
    });
    box.appendChild(h('div', { class: 'ent-actions' }, btn('取消', { onClick: function () { ui.csvPreview = null; render(); } }), go));
    return box;
  }

  function runExport(a, b) {
    busy(b, true);
    var job;
    if (typeof a.onExport === 'function') job = Promise.resolve(a.onExport());
    else job = window.DutyNet.request(new URL(a.exportUrl, location.href), { credentials: 'same-origin' }).then(function (res) {
      if (!res.ok) throw new Error('导出未完成，请核对权限和连接后重试');
      return res.text();
    });
    job.then(function (out) {
      var text = typeof out === 'string' ? out : toCsv(a.headers || (out && out[0] ? Object.keys(out[0]) : []), out || []);
      download((a.filename || a.id) + '-' + stamp() + '.csv', '\uFEFF' + text.replace(/^\uFEFF/, ''), 'text/csv;charset=utf-8');
      toast('已导出', 'ok');
    }).catch(fail).then(function () { busy(b, false); });
  }

  function checkBackup(b) {
    var issues = [];
    if (!b || typeof b !== 'object') return ['文件内容不是对象'];
    if (b.schemaVersion !== 1) issues.push('备份版本不受支持');
    if (!b.sha256 || !b.mac) issues.push('缺少本机签名，无法恢复');
    if (cfg && b.appId !== cfg.appId) issues.push('应用不匹配：' + (b.appId || '未知'));
    if (!Object.prototype.hasOwnProperty.call(b, 'data')) issues.push('缺少业务数据');
    return issues;
  }

  async function restoreInput(b) {
    if (new Blob([JSON.stringify(b)]).size <= 65536) return b;
    // 超过网关上限时仅引用本机已签名副本，防止选错或修改过的文件触发恢复。
    if (!crypto.subtle) throw Error('请在本机或安全连接中校验较大的备份');
    const { schemaVersion, appId, exportedAt, enterpriseConfig, data } = b;
    const raw = JSON.stringify({ schemaVersion, appId, exportedAt, enterpriseConfig, data });
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    const hash = Array.from(new Uint8Array(bytes), v => v.toString(16).padStart(2,'0')).join('');
    if (hash !== b.sha256) throw Error('文件内容与签名不一致，请重新选择备份');
    return { localBackup: 'latest.json', expectedHash: hash, mac: b.mac };
  }
  function restorePreviewBox() {
    var p = ui.restorePreview, b = p.data || {};
    var box = h('div', { class: 'ent-preview' });
    var dataKeys = b.data && typeof b.data === 'object' ? Object.keys(b.data) : [];
    var list = h('div', { class: 'ent-list' },
      listRow('文件', h('span', { class: 'ent-ellipsis', text: p.name })),
      listRow('应用', h('span', { text: String(b.appId || '未知') })),
      listRow('导出时间', h('span', { class: 'ent-num', text: fmtTime(b.exportedAt) || '未知' })),
      listRow('大小', h('span', { class: 'ent-num', text: (p.size / 1024).toFixed(1) + ' KB' })),
      listRow('数据分组', h('span', { class: 'ent-num', text: String(dataKeys.length) })),
      listRow('完整性', b.sha256 ? pill('附带校验，服务器复核', 'ok') : pill('无校验', 'warn')));
    box.appendChild(list);
    if (p.issues.length) box.appendChild(h('div', { class: 'ent-alert is-err', text: p.issues.join('；') }));
    if (new Blob([JSON.stringify(b)]).size > 65536)
      box.appendChild(h('p', { class:'ent-muted', text:'此文件需与本机最近一次导出的大型备份匹配。将先核对内容与本机签名。' }));
    var cancel = btn('取消', { onClick: function () { ui.restorePreview = null; ui.restoreConfirm = false; render(); } });
    if (!ui.restoreConfirm) {
      box.appendChild(h('div', { class: 'ent-actions' }, cancel,
        btn('恢复此备份', { kind: 'danger', icon: 'refresh', disabled: !!p.issues.length, onClick: function () { ui.restoreConfirm = true; render(); } })));
    } else {
      var go = btn('覆盖当前数据并恢复', { kind: 'danger', icon: 'check' });
      go.addEventListener('click', function () {
        busy(go, true);
        restoreInput(b).then(function (body) { return api('restore', { method: 'POST', body: body }); }).then(function (res) {
          ui.restorePreview = null; ui.restoreConfirm = false;
          toast('已恢复，原数据已备份为 ' + (res.backup || ''), 'ok');
          return loadConfig().then(render);
        }).catch(function (err) { busy(go, false); fail(err); });
      });
      box.appendChild(h('div', { class: 'ent-confirm' }, h('p', { class: 'ent-confirm-text', text: '当前业务数据将被替换，系统会先自动备份。' }), h('div', { class: 'ent-actions' }, cancel, go)));
    }
    return box;
  }

  /* ---------- tab: tools ---------- */
  function renderTools(host) {
    var pr = section('打印');
    var list = Array.isArray(opts.printActions) ? opts.printActions : [];
    if (!list.length) {
      pr.body.appendChild(h('div', { class: 'ent-row is-action' }, h('div', { class: 'ent-row-main' }, h('span', { class: 'ent-row-title', text: '当前页面' })),
        btn('打开值班日报', { icon: 'printer', onClick: function () { close(); document.getElementById('btnReport').click(); } })));
    }
    list.forEach(function (a) {
      var b = btn('打开值班日报', { icon: 'printer' });
      b.addEventListener('click', function () {
        var fn = a.run || a.onPrint || a.onClick;
        if (typeof fn === 'function') {
          close();
          setTimeout(function () { try { fn(a); } catch (e) { fail(e); } }, 220);
        } else if (a.href) {
          window.open(new URL(a.href, location.href).href, '_blank', 'noopener');
        } else { close(); setTimeout(function () { window.print(); }, 220); }
      });
      pr.body.appendChild(h('div', { class: 'ent-row is-action' },
        h('div', { class: 'ent-row-main' }, h('span', { class: 'ent-row-title', text: a.label || a.id }),
          a.description ? h('span', { class: 'ent-row-meta', text: a.description }) : null), b));
    });
    host.appendChild(pr);

    var sc = section('扫码核销');
    sc.body.appendChild(h('div', { class: 'ent-actions is-start' },
      btn('打开扫码', { kind: 'primary', icon: 'scan', onClick: function () { openScanner({}); } })));
    if (ui.scans.length) {
      var tb = h('tbody', null, ui.scans.map(function (s) {
        return h('tr', null, h('td', { class: 'ent-num', text: fmtTime(s.at) }), h('td', { class: 'ent-ellipsis ent-mono', text: s.value }), h('td', { text: s.source === 'camera' ? '摄像头' : s.source === 'image' ? '图片' : '手工' }));
      }));
      sc.body.appendChild(h('div', { class: 'ent-table-wrap' }, h('table', { class: 'ent-table' },
        h('thead', null, h('tr', null, h('th', { text: '时间' }), h('th', { text: '内容' }), h('th', { text: '来源' }))), tb)));
    }
    host.appendChild(sc);
  }

  var scannerLoading = null;
  function loadScanner() {
    if (window.SaigQrScanner) return Promise.resolve(window.SaigQrScanner);
    if (scannerLoading) return scannerLoading;
    scannerLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = new URL('./qr-scanner.js', SCRIPT_SRC).href;
      s.async = true;
      s.onload = function () { window.SaigQrScanner ? resolve(window.SaigQrScanner) : reject(new Error('扫码组件不可用')); };
      s.onerror = function () { scannerLoading = null; reject(new Error('扫码组件加载失败')); };
      document.head.appendChild(s);
    });
    return scannerLoading;
  }
  function openScanner(o) {
    o = o || {};
    return loadScanner().then(function (S) {
      return S.open({
        title: o.title || '扫码核销',
        placeholder: o.placeholder || '输入核销码',
        theme: detectTheme(),
        onScan: function (value, meta) {
          ui.scans.unshift({ at: new Date().toISOString(), value: value, source: meta && meta.source });
          ui.scans = ui.scans.slice(0, 8);
          if (isOpen && current === 'tools') render();
          if (typeof o.onScan === 'function') { try { o.onScan(value, meta); } catch (e) { /* host */ } }
          if (typeof opts.onQrScanResult === 'function') { try { opts.onQrScanResult(value, meta); } catch (e) { /* host */ } }
          toast('已识别：' + value, 'ok');
        }
      });
    }).catch(fail);
  }

  /* ---------- tab: integrations ---------- */
  function renderIntegrations(host) {
    var ai = cfg.ai || {};
    var sec = section('大模型（BYOK）', ai.enabled ? pill('已启用', 'ok') : pill('本地推理', 'neutral'));
    var form = h('form', { class: 'ent-form', attrs: { novalidate: true } });
    var enabled = toggle(ai.enabled, '启用外部模型');
    enabled.querySelector('input').name = 'enabled';
    var providers = [{ id: 'openai', label: 'OpenAI 兼容' }, { id: 'deepseek', label: 'DeepSeek' }, { id: 'qwen', label: '通义千问' }, { id: 'custom', label: '其他兼容接口' }];
    if (ai.provider && !providers.some(function (p) { return p.id === ai.provider; })) providers.push({ id: ai.provider, label: ai.provider });
    var key = input('apiKey', '', { type: 'password', autocomplete: 'off', placeholder: ai.hasApiKey ? '已保存，留空不变' : 'API Key', spellcheck: false });
    form.appendChild(enabled);
    form.appendChild(h('div', { class: 'ent-grid' },
      field('服务商', select('provider', providers, ai.provider || 'openai')),
      field('模型', input('model', ai.model, { placeholder: 'model-name', spellcheck: false, maxLength: 256 })),
      field('接口地址', input('baseUrl', ai.baseUrl, { type: 'url', placeholder: '填写 OpenAI 兼容网关地址', spellcheck: false })),
      field('API Key', key)));
    if (ai.hasApiKey) {
      var clr = toggle(false, '清除已保存的 Key');
      clr.querySelector('input').name = 'clearApiKey';
      form.appendChild(clr);
    }
    var test = btn('测试连通', { icon: 'spark' });
    var save = btn('保存', { kind: 'primary', icon: 'check', type: 'submit' });
    form.appendChild(h('div', { class: 'ent-actions' }, test, save));
    function aiBody() {
      var v = formValues(form);
      var body = { enabled: !!v.enabled, provider: v.provider, model: v.model.trim(), baseUrl: v.baseUrl.trim(), apiKey: v.apiKey };
      if (v.clearApiKey) body.clearApiKey = true;
      return body;
    }
    test.addEventListener('click', function () {
      var b = aiBody();
      if (!b.baseUrl) { toast('请填写接口地址', 'err'); form.baseUrl.focus(); return; }
      busy(test, true);
      api('ai/test', { method: 'POST', body: { ai: aiBody() } }).then(function (r) { toast(r.message || '连通正常', 'ok'); }).catch(fail).then(function () { busy(test, false); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      busy(save, true);
      api('config', { method: 'PUT', body: { config: {}, ai: aiBody() } }).then(function (data) {
        cfg = data; toast('模型配置已保存', 'ok'); render();
      }).catch(function (err) { busy(save, false); fail(err); });
    });
    sec.body.appendChild(form);
    sec.hidden = true;
    sec.inert = true;
    host.appendChild(sec);
    var signed = section('合成事件接入', cfg.hasIngestSecret ? pill('已配置验签','ok') : pill('未配置验签','neutral'));
    var pin = input('ingestSecret', '', { type: 'password', autocomplete: 'new-password', maxLength:64, placeholder:'输入 32 或 64 位十六进制密钥' });
    signed.body.appendChild(h('p', { class:'ent-muted', text:'仅接收合成事件，拒绝影像和身份信息。分岗登录后须验证来源签名，审批开关位于参数配置。' }));
    signed.body.appendChild(field('接入验签密钥', pin));
    signed.body.appendChild(h('div', { class:'ent-actions' }, btn('保存验签配置', { kind:'primary', onClick: function (e) {
      var b = e.currentTarget;
      if (!/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/i.test(pin.value) || !/[a-f]/i.test(pin.value)) return toast('请按提示输入验签密钥','err');
      busy(b, true);
      api('config', { method:'PUT', body:{ ingestSecret:pin.value } }).then(function (next) {
        pin.value = ''; cfg = next; toast('已更新验签配置','ok'); render();
      }).catch(fail).finally(function () { busy(b,false); });
    } })));
    host.appendChild(signed);

    /* webhooks */
    var wh = section('群机器人推送', btn('', { icon: 'refresh', title: '刷新', onClick: function () { cfg = null; render(); } }));
    var hooks = cfg.webhooks || [];
    if (!hooks.length) wh.body.appendChild(empty('还没有推送地址。'));
    else {
      var tb = h('tbody');
      hooks.forEach(function (hk) {
        var t = btn('', { icon: 'send', kind: 'quiet', title: '发送测试' });
        t.addEventListener('click', function () {
          busy(t, true);
          api('webhooks/test', { method: 'POST', body: { id: hk.id } }).then(function () { toast('测试消息已送达', 'ok'); })
            .catch(fail).then(function () { busy(t, false); refreshLogs(logHost); });
        });
        var en = btn(hk.enabled ? '停用' : '启用', { kind: 'quiet' });
        en.addEventListener('click', function () {
          busy(en, true);
          api('webhooks', { method: 'POST', body: { id: hk.id, enabled: !hk.enabled } }).then(function (r) {
            cfg.webhooks = r.webhooks; render();
          }).catch(function (err) { busy(en, false); fail(err); });
        });
        var del = btn('', { icon: 'trash', kind: 'quiet', title: '删除' });
        del.addEventListener('click', function () {
          if (del.dataset.armed !== '1') {
            del.dataset.armed = '1'; del.classList.add('is-armed'); toast('再次点击确认删除', 'warn');
            setTimeout(function () { del.dataset.armed = ''; del.classList.remove('is-armed'); }, 3000);
            return;
          }
          busy(del, true);
          api('webhooks/' + encodeURIComponent(hk.id), { method: 'DELETE' }).then(function () {
            cfg.webhooks = cfg.webhooks.filter(function (x) { return x.id !== hk.id; }); toast('已删除', 'ok'); render();
          }).catch(function (err) { busy(del, false); fail(err); });
        });
        tb.appendChild(h('tr', null,
          h('td', { class: 'ent-ellipsis', text: hk.name }),
          h('td', { text: CHANNEL_LABEL[hk.channel] || hk.channel }),
          h('td', { class: 'ent-ellipsis ent-mono ent-hide-sm', text: hk.urlMasked }),
          h('td', null, pill(hk.enabled ? '启用' : '停用', hk.enabled ? 'ok' : 'neutral')),
          h('td', { class: 'ent-cell-actions' }, en, del)));
      });
      wh.body.appendChild(h('div', { class: 'ent-table-wrap' }, h('table', { class: 'ent-table' },
        h('thead', null, h('tr', null, h('th', { text: '名称' }), h('th', { text: '渠道' }), h('th', { class: 'ent-hide-sm', text: '地址' }), h('th', { text: '状态' }), h('th', { class: 'ent-cell-actions', text: '' }))), tb)));
    }
    wh.body.appendChild(webhookForm());
    host.appendChild(wh);

    var lg = section('推送日志');
    var logHost = h('div');
    lg.body.appendChild(logHost);
    host.appendChild(lg);
    refreshLogs(logHost);
  }

  function webhookForm() {
    var form = h('form', { class: 'ent-form ent-subform', attrs: { novalidate: true } });
    form.appendChild(h('div', { class: 'ent-grid' },
      field('名称', input('name', '', { maxLength: 80, placeholder: '值班群' })),
      field('渠道', select('channel', CHANNELS, 'wecom'))));
    form.appendChild(field('通知接收地址', input('url', '', { type: 'url', placeholder: '填写企微 / 钉钉 / 飞书机器人地址', spellcheck: false })));
    var events = (cfg.webhookEvents || []).map(function (ev) { return typeof ev === 'string' ? { id: ev, label: ev } : { id: ev.id || ev.name, label: ev.label || ev.name || ev.id }; });
    if (events.length) {
      var box = h('div', { class: 'ent-checks', attrs: { role: 'group', 'aria-label': '推送事件' } });
      events.forEach(function (ev) {
        box.appendChild(h('label', { class: 'ent-check' }, h('input', { type: 'checkbox', value: ev.id, class: 'ent-event' }), h('span', { text: ev.id === 'alert_updated' ? '高危或危急告警' : '值班通知' })));
      });
      form.appendChild(h('div', { class: 'ent-field' }, h('span', { class: 'ent-label', text: '推送事件（不选则全部）' }), box));
    }
    var test = btn('发送测试', { icon: 'send' });
    var add = btn('添加推送', { kind: 'primary', icon: 'plus', type: 'submit' });
    form.appendChild(h('div', { class: 'ent-actions' }, add));
    function body() {
      var v = formValues(form);
      var evs = Array.prototype.filter.call(form.querySelectorAll('.ent-event'), function (c) { return c.checked; }).map(function (c) { return c.value; });
      return { channelLabel: v.name.trim() || (CHANNEL_LABEL[v.channel] || v.channel), channel: v.channel, url: v.url.trim(), events: evs, enabled: true };
    }
    function valid(b) {
      if (!/^https:\/\//i.test(b.url)) { toast('请填写 https 开头的通知地址', 'err'); return false; }
      return true;
    }
    test.addEventListener('click', function () {
      var b = body(); if (!valid(b)) return;
      busy(test, true);
      api('webhooks/test', { method: 'POST', body: b }).then(function () { toast('测试消息已送达', 'ok'); })
        .catch(fail).then(function () { busy(test, false); var lh = panel.querySelector('.ent-log-host'); if (lh) refreshLogs(lh); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = body(); if (!valid(b)) return;
      busy(add, true);
      api('webhooks', { method: 'POST', body: b }).then(function (r) {
        cfg.webhooks = r.webhooks; toast('已添加推送', 'ok'); render();
      }).catch(function (err) { busy(add, false); fail(err); });
    });
    return form;
  }

  function refreshLogs(hostEl) {
    if (!hostEl) return;
    hostEl.classList.add('ent-log-host');
    api('webhooks/logs').then(function (r) {
      hostEl.textContent = '';
      var logs = (r.logs || []).slice(0, 20);
      if (!logs.length) { hostEl.appendChild(empty('暂无推送记录。')); return; }
      var tb = h('tbody', null, logs.map(function (l) {
        return h('tr', null,
          h('td', { class: 'ent-num', text: fmtTime(l.at) }),
          h('td', { text: CHANNEL_LABEL[l.channel] || l.channel }),
          h('td', { class: 'ent-ellipsis', text: l.event === 'alert_updated' ? '告警通知' : '通知校验' }),
          h('td', { class: 'ent-num ent-right' }, pill(l.ok ? '成功' : '失败 ' + (l.status || ''), l.ok ? 'ok' : 'err')));
      }));
      hostEl.appendChild(h('div', { class: 'ent-table-wrap' }, h('table', { class: 'ent-table' },
        h('thead', null, h('tr', null, h('th', { text: '时间' }), h('th', { text: '渠道' }), h('th', { text: '事件' }), h('th', { class: 'ent-right', text: '结果' }))), tb)));
    }).catch(function (err) { hostEl.textContent = ''; hostEl.appendChild(empty(err.message)); });
  }

  /* ---------- tab: deploy ---------- */
  function renderDeploy(host) {
    var files = section('部署文件');
    var listHost = h('div', { class: 'ent-list' });
    files.body.appendChild(listHost);
    host.appendChild(files);
    var cmdSec = section('Docker 命令');
    host.appendChild(cmdSec);
    var pwa = section('安装到设备');
    host.appendChild(pwa);
    renderPwa(pwa.body);

    listHost.appendChild(h('div', { class: 'ent-loading', text: '加载中' }));
    api('deploy-kit?format=json').then(function (kit) {
      listHost.textContent = '';
      var all = btn('全部下载', { kind: 'primary', icon: 'download', onClick: function () {
        DEPLOY_FILES.forEach(function (f, i) {
          setTimeout(function () { if (kit.files[f.name] != null) download(f.name, kit.files[f.name]); }, i * 260);
        });
      } });
      DEPLOY_FILES.forEach(function (f) {
        var content = kit.files && kit.files[f.name];
        var b = btn('下载', { icon: 'download', disabled: content == null, onClick: function () { download(f.name, content); } });
        listHost.appendChild(h('div', { class: 'ent-row is-action' },
          h('div', { class: 'ent-row-main' }, h('span', { class: 'ent-row-title ent-mono', text: f.name }),
            h('span', { class: 'ent-row-meta ent-num', text: content != null ? (new Blob([content]).size / 1024).toFixed(1) + ' KB' : '不可用' })), b));
      });
      listHost.appendChild(h('div', { class: 'ent-actions' }, all));

      var port = kit.port || 8900;
      var cmds = [
        'cp .env.example .env && chmod 600 .env',
        'docker compose up -d --build',
        'docker compose logs -f --tail=100',
        'curl -fsS http://127.0.0.1:' + port + '/api/health'
      ];
      cmds.forEach(function (c) {
        var cp = btn('', { icon: 'copy', kind: 'quiet', title: '复制命令' });
        cp.addEventListener('click', function () { copyText(c).then(function () { toast('已复制', 'ok'); }).catch(fail); });
        cmdSec.body.appendChild(h('div', { class: 'ent-code-row' }, h('code', { class: 'ent-code', text: c }), cp));
      });
      var cpAll = btn('复制全部', { icon: 'copy', onClick: function () { copyText(cmds.join('\n')).then(function () { toast('已复制全部命令', 'ok'); }).catch(fail); } });
      cmdSec.body.appendChild(h('div', { class: 'ent-actions' }, cpAll));
    }).catch(function (err) { listHost.textContent = ''; listHost.appendChild(empty(err.message)); });
  }

  function renderPwa(hostEl) {
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (standalone) { hostEl.appendChild(listRow('状态', pill('已安装', 'ok'))); return; }
    if (installPrompt) {
      hostEl.appendChild(h('div', { class: 'ent-actions is-start' }, btn('安装应用', { kind: 'primary', icon: 'download', onClick: function () {
        var p = installPrompt; installPrompt = null;
        p.prompt();
        (p.userChoice || Promise.resolve({})).then(function (r) { toast(r.outcome === 'accepted' ? '已安装' : '已取消', r.outcome === 'accepted' ? 'ok' : 'info'); render(); });
      } })));
      return;
    }
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var steps = ios ? ['Safari 打开本页', '点分享按钮', '选择“添加到主屏幕”'] : ['Chrome 或 Edge 打开本页', '地址栏右侧点安装图标', '或菜单中选择“安装应用”'];
    var ol = h('ol', { class: 'ent-steps is-plain' });
    steps.forEach(function (s, i) {
      ol.appendChild(h('li', { class: 'ent-step' }, h('div', { class: 'ent-step-btn is-static' },
        h('span', { class: 'ent-step-dot' }, String(i + 1)), h('span', { class: 'ent-step-label', text: s }))));
    });
    hostEl.appendChild(ol);
  }

  /* ---------- init ---------- */
  function ensureManifest() {
    if (opts.pwa === false || document.querySelector('link[rel="manifest"]')) return;
    var l = document.createElement('link');
    l.rel = 'manifest';
    l.href = new URL('./manifest.json', SCRIPT_SRC).href;
    document.head.appendChild(l);
  }
  function ensureStyles() {
    if (document.querySelector('link[data-ent-css]') || document.querySelector('link[href*="enterprise-console.css"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = new URL('./enterprise-console.css', SCRIPT_SRC).href;
    l.setAttribute('data-ent-css', '');
    document.head.appendChild(l);
  }

  function init(options) {
    opts = Object.assign({}, opts, options || {});
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', function () { init(options); }, { once: true });
      return window.SaigEnterprise;
    }
    ensureStyles();
    ensureManifest();
    if (!inited) {
      inited = true;
      buildDrawer();
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        installPrompt = e;
        if (isOpen && current === 'deploy') render();
      });
      if (window.matchMedia) {
        var mq = matchMedia('(prefers-color-scheme: dark)');
        var onMq = function () { applyTheme(); };
        if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
      }
      if (window.MutationObserver) {
        new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ent-theme', 'class'] });
      }
    }
    mountTriggers();
    applyTheme();
    refreshSession();
    loadConfig().catch(function () { /* surfaced on open */ });
    return window.SaigEnterprise;
  }

  window.SaigEnterprise = {
    init: init,
    open: open,
    close: close,
    openTab: openTab,
    openScanner: openScanner,
    refreshSession: refreshSession,
    requireAuthIfLocked: requireAuthIfLocked,
    reloadConfig: loadConfig,
    getSession: function () { return Object.assign({}, session); },
    getConfig: function () { return cfg ? JSON.parse(JSON.stringify(cfg)) : null; }
  };
})();
