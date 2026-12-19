/* SaigQrScanner — camera QR scanning with graceful manual / image fallback.
 * CSP-safe: no inline handlers, no external resources. */
(function () {
  'use strict';
  if (window.SaigQrScanner) return;

  var NS = 'http://www.w3.org/2000/svg';
  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || new URL('./qr-scanner.js', location.href).href;

  // Styles live in enterprise-console.css (CSP style-src 'self' blocks injected <style>).
  function ensureStyle() {
    if (document.querySelector('link[data-ent-css]') || document.querySelector('link[href*="enterprise-console.css"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = new URL('./enterprise-console.css', SCRIPT_SRC).href;
    l.setAttribute('data-ent-css', '');
    document.head.appendChild(l);
  }

  function icon(paths) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.65');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }
  var ICON_CLOSE = ['M6 6l12 12', 'M18 6L6 18'];
  var ICON_IMAGE = ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 4', 'M15 9.5a1 1 0 1 0 0-.01'];
  var ICON_CHECK = ['M5 12.5l4.5 4.5L19 7.5'];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(label, cls, paths) {
    var b = el('button', 'sqr-btn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    if (paths) b.appendChild(icon(paths));
    if (label) b.appendChild(document.createTextNode(label));
    return b;
  }

  function detectTheme() {
    var explicit = document.documentElement.getAttribute('data-ent-theme') ||
      (document.body && document.body.getAttribute('data-ent-theme'));
    if (explicit === 'dark' || explicit === 'light') return explicit;
    try {
      var bg = getComputedStyle(document.body).backgroundColor;
      var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(bg || '');
      if (m && (m[4] === undefined || Number(m[4]) > 0.5)) {
        var lum = (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255;
        return lum < 0.5 ? 'dark' : 'light';
      }
    } catch (e) { /* fall through */ }
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function hasDetector() {
    return typeof window.BarcodeDetector === 'function';
  }
  function makeDetector() {
    try { return new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { return null; }
  }

  var active = null;

  function open(opts) {
    opts = opts || {};
    if (active) active.close();
    ensureStyle();
    var onScan = typeof opts.onScan === 'function' ? opts.onScan : function () {};
    var stream = null, raf = 0, closed = false, detector = null, lastFocus = document.activeElement;

    var mask = el('div', 'sqr-mask');
    var card = el('div', 'sqr-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('data-theme', opts.theme || detectTheme());
    var head = el('div', 'sqr-head');
    var title = el('h2', 'sqr-title', opts.title || '扫码核销');
    var closeBtn = button('', 'is-icon', ICON_CLOSE);
    closeBtn.setAttribute('aria-label', '关闭');
    head.appendChild(title);
    head.appendChild(closeBtn);

    var body = el('div', 'sqr-body');
    var view = el('div', 'sqr-view');
    var video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    view.appendChild(video);
    view.appendChild(el('div', 'sqr-frame'));
    view.hidden = true;
    var status = el('p', 'sqr-status');
    status.setAttribute('aria-live', 'polite');

    var manualRow = el('form', 'sqr-row');
    var input = el('input', 'sqr-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.inputMode = 'text';
    input.placeholder = opts.placeholder || '输入核销码';
    input.setAttribute('aria-label', opts.placeholder || '核销码');
    var submit = button('核销', 'is-primary', ICON_CHECK);
    submit.type = 'submit';
    manualRow.appendChild(input);
    manualRow.appendChild(submit);

    var fileRow = el('div', 'sqr-row');
    var fileInput = el('input', 'sqr-file');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.tabIndex = -1;
    var fileBtn = button('从图片识别', '', ICON_IMAGE);
    fileRow.appendChild(fileBtn);
    fileRow.appendChild(fileInput);

    body.appendChild(view);
    body.appendChild(status);
    body.appendChild(manualRow);
    body.appendChild(fileRow);
    card.appendChild(head);
    card.appendChild(body);
    mask.appendChild(card);
    document.body.appendChild(mask);
    requestAnimationFrame(function () { mask.classList.add('is-in'); });

    function say(text, tone) {
      status.textContent = text || '';
      if (tone) status.setAttribute('data-tone', tone); else status.removeAttribute('data-tone');
    }

    function stopStream() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (stream) {
        stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* noop */ } });
        stream = null;
      }
      try { video.pause(); } catch (e) { /* noop */ }
      video.srcObject = null;
    }

    function finish(value, source) {
      var text = String(value || '').trim();
      if (!text || closed) return;
      say('已识别：' + text, 'ok');
      close();
      try { onScan(text, { source: source }); } catch (e) { /* host handles */ }
    }

    function close() {
      if (closed) return;
      closed = true;
      stopStream();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVisibility);
      mask.classList.remove('is-in');
      setTimeout(function () { if (mask.parentNode) mask.parentNode.removeChild(mask); }, 180);
      if (active && active.close === close) active = null;
      if (lastFocus && typeof lastFocus.focus === 'function') { try { lastFocus.focus(); } catch (e) { /* noop */ } }
    }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    }
    function onVisibility() {
      if (document.hidden) stopStream();
    }

    function loop() {
      if (closed || !stream || !detector) return;
      if (video.readyState >= 2) {
        detector.detect(video).then(function (codes) {
          if (codes && codes.length && codes[0].rawValue) finish(codes[0].rawValue, 'camera');
          else if (!closed) raf = requestAnimationFrame(loop);
        }).catch(function () { if (!closed) raf = requestAnimationFrame(loop); });
      } else {
        raf = requestAnimationFrame(loop);
      }
    }

    function startCamera() {
      if (!hasDetector()) {
        say('当前浏览器不支持摄像头识别，可输入核销码或选择二维码图片');
        return;
      }
      detector = makeDetector();
      if (!detector) { say('无法启用二维码识别，可输入核销码或选择图片'); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        say('当前环境无法使用摄像头，可输入核销码或选择图片');
        return;
      }
      say('正在打开摄像头…');
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        .then(function (s) {
          if (closed) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
          stream = s;
          video.srcObject = s;
          view.hidden = false;
          var p = video.play();
          if (p && p.catch) p.catch(function () { /* autoplay muted should pass */ });
          say('将二维码对准框内');
          raf = requestAnimationFrame(loop);
        })
        .catch(function () {
          say('未获得摄像头权限，可输入核销码或选择图片', 'err');
        });
    }

    function scanImage(file) {
      if (!file) return;
      if (!/^image\//.test(file.type)) { say('请选择图片文件', 'err'); return; }
      var det = detector || (hasDetector() ? makeDetector() : null);
      if (!det) { say('当前浏览器无法解析图片中的二维码，请手工输入核销码', 'err'); input.focus(); return; }
      say('正在识别图片…');
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        det.detect(img).then(function (codes) {
          URL.revokeObjectURL(url);
          if (codes && codes.length && codes[0].rawValue) finish(codes[0].rawValue, 'image');
          else say('图片中未找到二维码', 'err');
        }).catch(function () {
          URL.revokeObjectURL(url);
          say('图片识别失败，请手工输入核销码', 'err');
        });
      };
      img.onerror = function () { URL.revokeObjectURL(url); say('图片无法读取', 'err'); };
      img.src = url;
    }

    closeBtn.addEventListener('click', close);
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    manualRow.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!input.value.trim()) { say('请输入核销码', 'err'); input.focus(); return; }
      finish(input.value, 'manual');
    });
    fileBtn.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      scanImage(fileInput.files && fileInput.files[0]);
      fileInput.value = '';
    });
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVisibility);

    startCamera();
    if (!hasDetector()) setTimeout(function () { if (!closed) input.focus(); }, 60);

    active = { close: close };
    return active;
  }

  window.SaigQrScanner = {
    open: open,
    close: function () { if (active) active.close(); },
    isCameraSupported: function () {
      return hasDetector() && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }
  };
})();
