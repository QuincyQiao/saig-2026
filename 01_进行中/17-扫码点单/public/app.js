import './dialogue.js';
// 陶仙居扫码点单 · 前端（顾客 / 后厨 / 店主 / 三端联演），零依赖，计价与红线守卫与后端共用同一份代码。
import { waitInfo, announcement } from './kitchen.js';
import { authorizedStream } from './events.js';
import { salesSummary } from './lib/sales.mjs';
import { quote, formatPrice, speakYuan, BOX_ID } from './lib/pricing.mjs';
import { sanitizeCopy } from './lib/redline.mjs';
import { formatTicket, formatTicketTime, statusText } from './lib/receipt.mjs';
import { qrSvg } from './lib/qr.mjs';
import { dishArt, logoSvg, ART_KINDS } from './art.js';

const params = new URLSearchParams(location.search);
const VIEW = params.get('view') || 'all';
const scope = new URL('./',location.href).pathname+'17.';
const staffKey=scope+'staff';
const lastKey=scope+'order.'+(params.get('table')||'');
const deviceKey=scope+'device';
const device=localStorage.getItem(deviceKey)||Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(16).padStart(2,'0')).join('');
localStorage.setItem(deviceKey,device);
const staffHeaders=()=>{
  const pin = sessionStorage.getItem(staffKey);
  return pin?{'x-admin-pin':pin}:{};
};
const customerHeaders=()=>({'x-diner-key':device});
const EMBED = params.has('embed');
const $app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);
// 当前页面所在目录（含反代子路径），桌码与扫码链接都以它为基准
const HERE = new URL('./', location.href).href.replace(/\/$/, '');

const SV = (d, extra = '') => `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
const ICON = {
  plus: SV('<path d="M10 4.5v11M4.5 10h11" stroke-width="1.9"/>'),
  minus: SV('<path d="M4.5 10h11" stroke-width="1.9"/>'),
  close: SV('<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>'),
  speaker: SV('<path d="M3.5 8h2.8L10 5v10l-3.7-3H3.5z" fill="currentColor" stroke="none"/><path d="M13 7.4a3.6 3.6 0 0 1 0 5.2M15.2 5.2a6.8 6.8 0 0 1 0 9.6"/>'),
  alert: SV('<circle cx="10" cy="10" r="7.5"/><path d="M10 6.2v4.6"/><circle cx="10" cy="13.7" r=".9" fill="currentColor" stroke="none"/>'),
  printer: SV('<path d="M6 7.5V3.5h8v4M6 14H4.2A.7.7 0 0 1 3.5 13.3V8.2c0-.4.3-.7.7-.7h11.6c.4 0 .7.3.7.7v5.1c0 .4-.3.7-.7.7H14"/><path d="M6 11.5h8v5H6z"/>'),
  more: SV('<circle cx="5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.3" fill="currentColor" stroke="none"/>'),
  bell: SV('<path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13zM8.5 17.5h3"/>'),
  qr: SV('<path d="M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5z"/><path d="M11.5 11.5h2v2h-2zM14.5 14.5h2v2h-2zM14.5 11.5h2M11.5 16.5h1" />'),
  refresh: SV('<path d="M16 10a6 6 0 1 1-1.76-4.24M16 3.5v3.8h-3.8"/>'),
  play: SV('<path d="M6.5 4.8v10.4L15.5 10z" fill="currentColor"/>'),
  copy: SV('<rect x="7" y="7" width="9" height="9" rx="1.8"/><path d="M13 7V5.6A1.6 1.6 0 0 0 11.4 4H5.6A1.6 1.6 0 0 0 4 5.6v5.8A1.6 1.6 0 0 0 5.6 13H7"/>'),
  shield: SV('<path d="M10 2.6L16 5v4.5c0 3.7-2.55 6.95-6 8-3.45-1.05-6-4.3-6-8V5z"/><path d="M7.5 10l1.8 1.8 3.4-3.6"/>'),
  spark: SV('<path d="M10 2.8l1.6 4.2 4.2 1.6-4.2 1.6L10 14.4l-1.6-4.2-4.2-1.6 4.2-1.6z" fill="currentColor" stroke="none"/><path d="M15.4 13.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill="currentColor" stroke="none"/>'),
  bag: SV('<path d="M4.5 7h11l-.8 9.2a1 1 0 0 1-1 .8H6.3a1 1 0 0 1-1-.8z"/><path d="M7.5 9V5.8a2.5 2.5 0 0 1 5 0V9"/>'),
  table: SV('<path d="M3 7.5h14M5 7.5v8M15 7.5v8M7.5 11h5"/><path d="M6 4.5h8"/>'),
};

/* ---------------- 通用工具 ---------------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pad2(n) {
  return String(n).padStart(2, '0');
}
function clock(ts = Date.now()) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
function hm(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function dur(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
}
function whereText(o) {
  return o.mode === 'takeaway' ? '打包自提' : `${o.table}号桌`;
}
function visibleItems(menu) {
  return menu.items.filter((i) => !i.hidden && !i.system && i.id !== BOX_ID);
}

function toast(msg, { action, onAction, ms = 2600 } = {}) {
  const wrap = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  const leave = () => {
    el.classList.add('leave');
    setTimeout(() => el.remove(), 220);
  };
  if (action) el.querySelector('button').addEventListener('click', () => { onAction?.(); leave(); });
  wrap.append(el);
  while (wrap.children.length > 3) wrap.firstChild.remove();
  setTimeout(leave, action ? Math.max(ms, 4500) : ms);
}

async function copyText(text, okMsg = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast('浏览器未开放剪贴板权限，请手动选中复制');
  }
}

async function staffLogin() {
  if(document.querySelector('.staff-access'))return '';
  const dialog=document.createElement('dialog');
  dialog.className='price-dialog staff-access';
  dialog.innerHTML='<form><h2>员工登录</h2><label>门店口令<input name="pin" type="password" required autocomplete="current-password"></label><div class="row"><button type="button" class="btn">取消</button><button type="submit" class="btn primary">登录</button></div></form>';
  document.body.append(dialog);
  $('button[type=button]',dialog).onclick=()=>dialog.close();
  $('form',dialog).onsubmit=e=>{e.preventDefault();dialog.close($('input',dialog).value);};
  dialog.showModal();
  return new Promise(ok=>dialog.onclose=()=>{ok(dialog.returnValue);dialog.remove();});
}
async function api(path, { method = 'GET', body } = {}) {
  const headers = VIEW==='customer'?customerHeaders():staffHeaders();
  if(body?.requestId)headers['Idempotency-Key']=body.requestId;
  if (body !== undefined) headers['content-type'] = 'application/json';

  let res;
  try {
    res = await fetch('./' + path.slice(path.indexOf('api/')), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    return { ok: false, status: 0, data: { message: '网络断了，请稍后再试' } };
  }
  if (res.ok && res.headers.get('content-type')?.startsWith('text/csv')) {
    return { ok: true, data: await res.blob(), filename: res.headers.get('content-disposition')?.match(/orders-[0-9-]+\.csv/)?.[0] };
  }
  let data = {};
  try { data = await res.json(); } catch { /* 空响应 */ }
  if (res.status === 401 && data.error === 'NEED_PIN' && !path.endsWith('/staff/session')) {
    const p = await staffLogin();
    if (p) {
      sessionStorage.setItem(staffKey, p);
      return api(path, { method, body });
    }
  }
  return { ok: res.ok, status: res.status, data };
}

function connect(role, on, queryFn = null) {
  let transport, signingIn = false, suspended = false, retried = false;
  const staff = role !== 'customer';
  async function receive(type, data) {
    if (type === 'state') return on.state?.(data);
    if (type === 'hello') {
      if (staff && data.restricted) {
        on.state?.(false);
        const host=document.querySelector('.kds,.admin');
        if (host && !document.getElementById('staff-enter')) {
          const btn=document.createElement('button');
          btn.className='btn primary';btn.id='staff-enter';btn.textContent='员工登录';
          btn.onclick=async()=>{
            const pin=await staffLogin();if(!pin)return;
            sessionStorage.setItem(staffKey,pin);
            const r=await api('/api/staff/session',{method:'POST'});
            if(r.ok)transport.open();
            else{sessionStorage.removeItem(staffKey);toast('口令未通过，请重新登录');}
          };
          host.before(btn);
        }
        if (!sessionStorage.getItem(staffKey)||signingIn) return;
        if (retried) return toast('员工登录已失效，请重新登录');
        signingIn = true;
        const r = await api('/api/staff/session', { method: 'POST' });
        signingIn = false;
        if (r.ok && !suspended) { retried = true; transport?.open(); }
        else toast('请刷新页面并输入店主口令');
        return;
      }
      retried = false;
      document.getElementById('staff-enter')?.remove();
      on.state?.(true);
    }
    on[type]?.(data);
  }
  function start() {
    const url=()=>{
      const id=sessionStorage.getItem(lastKey)||'';
      return './api/events?role='+role+(staff?'':'&order='+encodeURIComponent(id))+(queryFn?.()||'');
    };
    return authorizedStream(url,staff?staffHeaders:customerHeaders,receive);
  }
  transport = start();
  addEventListener('pagehide', () => { suspended = true; transport.close(); });
  addEventListener('pageshow', e => {
    if (e.persisted) { suspended = false; transport = start(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !suspended) transport.check();
  });
  addEventListener('online', () => { if (!suspended) transport.open(); });
  return { refresh: () => transport.open() };
}

function onAct(handlers) {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = handlers[el.dataset.act];
    if (fn) {
      e.preventDefault();
      fn(el, e);
    }
  });
}

/* ---------------- 语音播报（优先 AI TTS API，离线回退本机语音） ---------------- */
let voice = null;
let remoteSpeech=false;
if (VIEW==='customer'||VIEW==='kitchen') {
  fetch('./api/tts/status',{signal:AbortSignal.timeout(1200)}).then(r=>r.json())
    .then(data=>{remoteSpeech=data.available===true;}).catch(()=>{});
}
const ttsCache = new Map();
let ttsPlayer = null;
let ttsRun = 0;
let ttsQueue = Promise.resolve();
let ttsUrl = '';
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const zh = speechSynthesis.getVoices().filter((v) => /^zh(-|_)?(CN|Hans)?/i.test(v.lang) || /zh/i.test(v.lang));
  voice = zh.find((v) => v.localService && /CN|Hans/i.test(v.lang)) || zh.find((v) => v.localService) || zh[0] || null;
  return voice;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}
function fallbackBrowserSpeak(text, queue = false) {
  if (!('speechSynthesis' in window)) {
    toast('这台手机不支持语音播报');
    return;
  }
  if (!queue) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  if (voice || pickVoice()) u.voice = voice;
  u.rate = 0.92;
  u._saigBypassAi = true;
  speechSynthesis.speak(u);
}
function stopLocalAudio() {
  ttsRun += 1;
  if (ttsPlayer) {
    try { ttsPlayer.pause(); ttsPlayer.removeAttribute('src'); ttsPlayer.load(); } catch {}
  }
  if (ttsUrl) {
    try { URL.revokeObjectURL(ttsUrl); } catch {}
    ttsUrl = '';
  }
}
async function playStandaloneTts(text, runId) {
  if (runId !== ttsRun) return;
  let blob = ttsCache.get(text);
  if (!blob) {
    const res = await fetch('./api/tts', {signal:AbortSignal.timeout(1400),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang: 'zh', role: 'warm', rate: 0 }),
    });
    if (!res.ok || !String(res.headers.get('content-type') || '').includes('audio')) throw new Error('tts-unavailable');
    blob = await res.blob();
    if (!blob || blob.size < 128) throw new Error('tts-empty');
    if (ttsCache.size >= 80) ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(text, blob);
  }
  if (runId !== ttsRun) return;
  if (!ttsPlayer) ttsPlayer = new Audio();
  if (ttsUrl) { try { URL.revokeObjectURL(ttsUrl); } catch {} ttsUrl = ''; }
  ttsUrl = URL.createObjectURL(blob);
  await new Promise((resolve, reject) => {
    ttsPlayer.onended = () => resolve();
    ttsPlayer.onerror = () => reject(new Error('audio-error'));
    ttsPlayer.src = ttsUrl;
    ttsPlayer.playbackRate = 0.94;
    const p = ttsPlayer.play();
    if (p && p.catch) p.catch(reject);
  });
}
function speak(text, queue = false) {
  const clean = String(text || '').trim();
  if (!clean) return;
  if (window.saigTTS?.available) {
    window.saigTTS.speak(clean, { lang: 'zh', role: 'warm', rate: 0, playbackRate: 0.94, queue, endpoint: remoteSpeech ? './api/tts' : undefined });
    return;
  }
  if (remoteSpeech && typeof Audio === 'function' && typeof fetch === 'function' && typeof URL?.createObjectURL === 'function') {
    if (!queue) stopLocalAudio();
    const runId = ttsRun;
    ttsQueue = ttsQueue
      .then(() => playStandaloneTts(clean, runId))
      .catch(() => {
        if (runId === ttsRun){remoteSpeech=false;fallbackBrowserSpeak(clean, queue);}
      });
    return;
  }
  fallbackBrowserSpeak(clean, queue);
}

function printEl(el, pageCss, cleanup) {
  const st = document.createElement('style');
  st.textContent = `@page { ${pageCss} }`;
  document.head.append(st);
  el.classList.add('print-target');
  window.addEventListener('afterprint', () => {
    el.classList.remove('print-target');
    st.remove();
    cleanup?.();
  }, { once: true });
  window.print();
}

function printReceipt() {
  // 按实际纸宽排版并测量，快照独立于后厨滚动区和后续来单。
  const slip = $('#k-paper').cloneNode(true);
  slip.removeAttribute('id');
  slip.classList.add('receipt-print');
  const paper=localStorage.getItem(scope+'paper')==='80'?80:58;
  slip.style.width=paper+'mm';
  document.body.append(slip);
  // CSS 每英寸 96px，向上取整并给打印引擎的舍入留 1mm。
  const height = Math.ceil(slip.getBoundingClientRect().height * 25.4 / 96) + 1;
  printEl(slip, `size: ${paper}mm ${height+2}mm; margin: 0`, () => slip.remove());
}

function receiptHtml(order, shopName = '陶仙居鱼籽炸酱面') {
  const takeaway = order.mode === 'takeaway';
  const notes = order.notes.map(n => `<span>${esc(n)}</span>`).join('　');
  const instructions = [notes, esc(order.remark)].filter(Boolean).join('<br>');
  const row = (name, qty, cents) => `<tr>
    <td>${esc(name)}</td><td>×${esc(qty)}</td><td>${formatPrice(cents)}</td>
  </tr>`;
  return `<div class="slip-brand"><b>${esc(shopName)}</b><span>后厨单</span></div>
    <div class="slip-id"><strong>${esc(whereText(order))}${takeaway ? '' : '<small>堂食</small>'}</strong><b>#${esc(order.no)}</b></div>
    <div class="slip-time"><span>下单</span><span>${formatTicketTime(order.createdAt)}</span></div>
    ${instructions ? `<div class="slip-notes">备注　${instructions}</div>` : ''}
    <table aria-label="菜品、数量与小计"><tbody>
      ${order.lines.map((l) => row(l.name, l.qty, l.subtotalCents)).join('')}
      ${order.boxCount ? row('打包盒', order.boxCount, order.boxCents) : ''}
    </tbody></table>
    <div class="slip-total"><b>合计</b><strong>${formatPrice(order.totalCents)}</strong></div>
    <div class="slip-footer">${takeaway ? '出餐后叫号取餐' : '出餐后送至桌位'}</div>`;
}

/* =====================================================================
   三端联演指挥台
   ===================================================================== */
function stageView() {
  document.title = '陶仙居 · 门店点单';
  const tables = ['1', '2', '3', '4', '5', '6', '7', '8', 'takeaway'];
  let current = '3';
  let modalElder = false;
  let base = HERE;
  let lanList = [];
  $app.innerHTML = `
  <div class="stage">
    <div class="stage-bar">
      <div class="brand">${logoSvg()}<span>陶仙居鱼籽炸酱面</span><span class="brand-sub">扫码点单</span></div>
      <div class="stage-metrics">
        <span class="stage-pill" id="st"><span class="dot"></span><span>连接中</span></span>
        <span class="stage-pill ok" id="st-sla">${ICON.shield}<span>菜单实时核价</span></span>
      </div>
      <span class="spacer"></span>
      <div class="stage-actions">
        <button class="btn outline sm" id="btn-qr-modal" data-act="open-qr-modal">${ICON.qr}<span>桌台码</span></button>
        <button class="btn outline sm" hidden disabled id="btn-reset-demo" data-act="reset-demo">${ICON.refresh}<span>复位现场</span></button>
        <button class="btn primary sm" hidden disabled id="btn-stage-demo" data-act="start-demo">${ICON.play}<span>8步自动演示</span></button>
        <div class="stage-links">
          <a href="?view=customer&table=3" target="_blank" rel="noopener">点单</a>
          <a href="?view=kitchen" target="_blank" rel="noopener">后厨</a>
          <a href="?view=admin" target="_blank" rel="noopener">店主后台</a>
        </div>
      </div>
    </div>
    <nav class="stage-view" aria-label="切换工作区"><button aria-pressed="true">顾客点单</button><button aria-pressed="false">后厨</button><button aria-pressed="false">店主</button></nav>
    <div class="stage-grid">
      <section class="stage-col">
        <header><b>顾客手机</b><span id="st-where">3号桌扫码</span><span class="col-badge">大字版 / 语音</span></header>
        <div class="table-pick" id="tp">
          ${tables.map((t) => `<button data-act="table" data-t="${t}" aria-pressed="${t === current}">${t === 'takeaway' ? '打包' : t}</button>`).join('')}
          <span style="flex:1"></span>
          <button class="mini-qr-btn" id="mqr" data-act="open-qr-modal" title="点我放大扫码，用微信扫一扫真机点单" aria-label="放大桌码二维码"></button>
        </div>
        <div class="phone-wrap"><div class="phone"><div class="phone-notch" aria-hidden="true"></div><iframe id="f-cust" data-role="customer" title="顾客点单" src="?view=customer&table=3&embed=1"></iframe></div></div>
      </section>
      <section class="stage-col"><header><b>后厨出单屏</b><span class="col-badge">支持两种小票纸宽</span></header><iframe id="f-kitchen" data-role="kitchen" title="后厨出单" src="?view=kitchen&embed=1"></iframe></section>
      <section class="stage-col"><header><b>店主后台</b><span class="col-badge">菜单与日账</span></header><iframe id="f-admin" data-role="admin" title="店主后台" src="?view=admin&embed=1"></iframe></section>
    </div>
  </div>
  <div class="modal-mask" id="qr-mask" data-act="close-qr-modal">
    <div class="qr-modal" role="dialog" aria-modal="true" aria-label="桌台二维码">
      <div class="qr-modal-head">
        <h2>手机扫码点单</h2>
        <button class="icon-btn" data-act="close-qr-modal" aria-label="关闭">${ICON.close}</button>
      </div>
      <div class="table-pick" style="padding:0" id="m-tp">
        ${tables.map((t) => `<button data-act="modal-table" data-t="${t}" aria-pressed="${t === current}">${t === 'takeaway' ? '打包' : t + '号'}</button>`).join('')}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span style="font-size:13px;color:var(--ink-2)">入场模式</span>
        <div class="seg" id="m-mode">
          <button data-act="modal-elder" data-v="0" aria-pressed="true">标准点单版</button>
          <button data-act="modal-elder" data-v="1" aria-pressed="false">长辈大字版</button>
        </div>
      </div>
      <div class="qr-modal-box">
        <div class="qr-modal-svg" id="m-qr-svg"></div>
        <b id="m-qr-title">3 号桌 · 堂食点单</b>
        <small style="color:#6b655d">同一 Wi-Fi 下微信扫一扫</small>
      </div>
      <div class="qr-modal-url">
        <code id="m-qr-url"></code>
        <button class="btn sm outline" data-act="copy-qr-url">${ICON.copy}<span>复制</span></button>
      </div>
    </div>
  </div>`;

  const views=document.querySelectorAll('.stage-view button');
  const panels=document.querySelectorAll('.stage-col');
  panels[0].classList.add('is-current');
  views.forEach((btn,i)=>btn.addEventListener('click',()=>{
    views.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    panels.forEach((p,j)=>p.classList.toggle('is-current',i===j));
  }));
  const urlFor = (t, elder = false) => `${base}/?view=customer&table=${t}${elder ? '&elder=1' : ''}`;
  const drawQr = () => { $('#mqr').innerHTML = qrSvg(urlFor(current), { border: 2, label: '桌码' }); };
  const drawModalQr = () => {
    const u = urlFor(current, modalElder);
    $('#m-qr-svg').innerHTML = qrSvg(u, { border: 2, label: '真机扫码点单' });
    $('#m-qr-title').textContent = `${current === 'takeaway' ? '打包自提' : `${current} 号桌 · 堂食`}${modalElder ? '（长辈大字版）' : ''}`;
    $('#m-qr-url').textContent = u;
    document.querySelectorAll('#m-tp [data-act="modal-table"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === current)));
    document.querySelectorAll('#m-mode [data-act="modal-elder"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (modalElder ? '1' : '0'))));
  };
  const selectTable = (t) => {
    current = t;
    document.querySelectorAll('#tp [data-act="table"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === current)));
    $('#f-cust').src = `?view=customer&table=${current}&embed=1`;
    $('#st-where').textContent = current === 'takeaway' ? '打包自提码' : `${current}号桌扫码`;
    drawQr();
    if ($('#qr-mask').classList.contains('open')) drawModalQr();
  };

  drawQr();
  if (location.pathname==='/' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) api('/api/lan').then(({ ok, data }) => {
    if (ok && data.urls?.length) {
      lanList = data.urls;
      if (location.pathname==='/' && /localhost|127\.0\.0\.1/.test(location.hostname)) base = data.urls[0];
    }
    drawQr();
    if ($('#qr-mask').classList.contains('open')) drawModalQr();
  });

  onAct({
    table(el) { selectTable(el.dataset.t); },
    'modal-table'(el) { selectTable(el.dataset.t); },
    'modal-elder'(el) {
      modalElder = el.dataset.v === '1';
      drawModalQr();
    },
    'open-qr-modal'() {
      drawModalQr();
      $('#qr-mask').classList.add('open');
    },
    'close-qr-modal'(el, e) {
      if (el.id === 'qr-mask' && e.target !== el) return;
      $('#qr-mask').classList.remove('open');
    },
    'copy-qr-url'() { copyText($('#m-qr-url').textContent, '已复制点单链接'); },
    async 'reset-demo'(el) {
      el.disabled = true;
      const { ok, data } = await api('/api/demo/reset', { method: 'POST', body: { seedOrders: true } });
      el.disabled = false;
      if (ok) {
        selectTable('3');
        toast('现场已复位：示例菜单与示例订单已还原');
        poll();
      } else {
        toast(data.message ?? '复位失败');
      }
    },
    'start-demo'() {
      window.__SAIG_DEMO__?.start?.();
    },
  });

  const poll = async () => {
    const { ok, data } = await api('/api/health');
    if (!ok) {
      $('#st').innerHTML = '<span class="dot off"></span><span>服务未连接</span>';
      return;
    }
    $('#st').innerHTML = `<span class="dot on"></span><span>今日 ${data.liveOrders??data.orders} 单</span>`;
  };
  poll();
  setInterval(poll, 3000);
}

/* =====================================================================
   顾客端
   ===================================================================== */
function customerView() {
  if (EMBED) document.body.classList.add('embed');
  const S = { menu: null, connected: false };
  const tParam = params.get('table');
  const validTable = /^[1-8]$/.test(tParam ?? '') ? Number(tParam) : null;
  const scanKey = scope+`scanAt:${tParam ?? 'none'}`;
  let scanAt = Number(sessionStorage.getItem(scanKey));
  if (!scanAt || Date.now() - scanAt > 2 * 3600e3) {
    scanAt = Date.now();
    sessionStorage.setItem(scanKey, String(scanAt));
  }
  const cid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const C = {
    table: validTable,
    mode: tParam === 'takeaway' ? 'takeaway' : 'dine',
    cart: new Map(), // id -> { qty, unitCents（顾客看到的单价快照） }
    boxSnap: null,
    notes: new Set(),
    remark: '',
    elder: params.has('elder') ? params.get('elder') === '1' : localStorage.getItem(scope+'elder') === '1',
    thread: [], mealContext:null, dietary:[],
    judge: null,
    judgeLoading: false,
    judgeError: null,
    priceNotices: [],
    removedNotices: [],
    serverIssue: null,
    priceChanged: new Map(),
    order: null,
    showDone: false,
    sheet: false,
    submitting: false,
  };
  document.body.classList.toggle('elder', C.elder);

  $app.innerHTML = `
  <div class="cust">
    <header class="cust-top">
      <div><div class="name" id="c-name">陶仙居</div><div class="where num" id="c-where"></div></div>
      <span class="spacer"></span>
      <button class="elder-toggle" role="switch" aria-checked="${C.elder}" data-act="elder"><span>长辈大字版</span><span class="switch"></span></button>
    </header>
    <div id="c-main">
      <div class="shop-banner" id="c-banner">
        <div class="sb-logo">${logoSvg()}</div>
        <div class="sb-txt">
          <div class="sb-t">现炒鱼籽肉末酱</div>
          <div class="sb-s">扫码点单 · 现点现做</div>
        </div>
      </div>
      <div id="c-link" role="status" hidden></div>
      <div id="c-pill"></div>
      <div class="elder-only elder-pad" id="c-elder"></div>
      <form class="ask" id="c-ask" data-saig-native="17" autocomplete="off">
        <div class="ask-box shop-compose saig-field"><input id="c-q" maxlength="120" placeholder="两人打包，40 元，不辣免葱蒜" enterkeyhint="send" aria-label="人数、口味和预算"><button class="btn primary" type="submit">帮我搭配</button></div>
      </form>
      <div class="quick" id="c-quick"></div>
      <div class="thread" id="c-thread"></div>
      <section class="judge-wrap" id="c-judge" aria-label="配餐与忌口核对"></section>
      <nav class="cats" id="c-cats" aria-label="菜品分类"></nav>
      <div id="c-menu"></div>
      <div class="footnote" id="c-foot"></div>
    </div>
    <div id="c-done" class="hidden"></div>
  </div>
  <div class="cartbar empty" id="c-bar"></div>
  <div class="sheet-mask" id="c-mask" data-act="close-sheet"></div>
  <div class="sheet" id="c-sheet" role="dialog" aria-modal="true" aria-label="确认订单"></div>`;

  const QUICK = ['1个人吃微辣，25块以内推荐啥', '两人打包，50元不辣免葱蒜香菜', '两人40元，忌口蛋不辣', '今天热销的搭配', '老人孩子不吃辣吃什么', '招牌鱼籽炸酱面配什么小菜', '想吃热汤软面'];
  $('#c-quick').innerHTML = QUICK.map((q) => `<button class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join('');

  const item = (id) => S.menu?.items.find((i) => i.id === id);
  const cartLines = () => [...C.cart].map(([id, l]) => ({ id, qty: l.qty, unitCents: l.unitCents }));
  const cartQuote = () => quote(S.menu, cartLines(), C.mode);
  const mealNotes = () => JSON.stringify([[...C.notes].sort(),C.remark,[...C.dietary].sort()]);
  const cartCount = () => [...C.cart.values()].reduce((a, l) => a + l.qty, 0);
  const snapshot = () => ({ cart: new Map([...C.cart].map(([k, v]) => [k, { ...v }])), notes: new Set(C.notes), mode: C.mode, remark: C.remark, dietary:[...C.dietary] });
  const restore = (s) => { Object.assign(C, s); reconcile(S.menu); renderAllMenu(); };

  function addToCart(id, qty = 1) {
    const it = item(id);
    if (!it || it.soldOut) return false;
    const l = C.cart.get(id);
    if (l) { l.qty = Math.min(20, l.qty + qty); l.unitCents = it.priceCents; }
    else C.cart.set(id, { qty: Math.min(20, qty), unitCents: it.priceCents });
    return true;
  }

  function renderTop() {
    $('#c-name').textContent = S.menu?.shop?.name ?? '陶仙居';
    $('#c-where').textContent = C.mode === 'takeaway' ? '打包自提' : C.table ? `${C.table}号桌 · 堂食` : '堂食';
  }

  function spiceTag(n) {
    return n === 2 ? '<span class="tag hot">中辣</span>' : n === 1 ? '<span class="tag hot">微辣</span>' : '';
  }
  function stepperHtml(id, qty) {
    return `<div class="stepper">${qty ? `<button class="minus" data-act="dec" data-id="${id}" aria-label="减一份">${ICON.minus}</button><span class="q num">${qty}</span>` : ''}<button class="plus" data-act="inc" data-id="${id}" aria-label="加一份">${ICON.plus}</button></div>`;
  }
  function dishHtml(it) {
    const qty = C.cart.get(it.id)?.qty ?? 0;
    const ch = C.priceChanged.get(it.id);
    const recentlyChanged = ch && Date.now() - ch.at < 60000;
    const old = recentlyChanged ? `<span class="old">${formatPrice(ch.from)}</span><span class="tag sig">刚调价</span>` : '';
    const speakBtn = C.elder ? `<button class="icon-btn speak" data-act="speak-dish" data-id="${it.id}" aria-label="读菜名和价格">${ICON.speaker}</button>` : '';
    return `<div class="dish ${it.soldOut ? 'out' : ''}" id="d-${it.id}">
      <div class="art">${dishArt(it.art, it.name)}</div>
      <div><div class="nm">${esc(it.name)}${it.signature ? '<span class="tag sig">招牌</span>' : ''}${spiceTag(it.spice)}</div>
        <div class="ds">${esc(it.desc)}</div>
        <div class="pr num">${formatPrice(it.priceCents)}${old}</div></div>
      <div class="right">${speakBtn}${it.soldOut ? '<span class="soldout">已售罄</span>' : stepperHtml(it.id, qty)}</div>
    </div>`;
  }
  function renderMenu() {
    const items = visibleItems(S.menu);
    const cats = S.menu.categories.filter((c) => items.some((i) => i.category === c.id));
    $('#c-cats').innerHTML = cats.map((c, i) => `<button data-act="cat" data-c="${c.id}" aria-pressed="${i === 0}">${esc(c.name)}</button>`).join('');
    $('#c-menu').innerHTML = cats.map((c) => `<section class="menu-sec" id="sec-${c.id}"><h3>${esc(c.name)}</h3><div class="group">${items.filter((i) => i.category === c.id).map(dishHtml).join('')}</div></section>`).join('');
    const box = item(BOX_ID);
    $('#c-foot').textContent = `${S.menu.shop?.notice ?? ''}${box ? ` · 打包盒 ${formatPrice(box.priceCents)}/个` : ''} · 菜品图为 AI 辅助绘制的示意图`;
  }
  function refreshDish(id) {
    const el = document.getElementById('d-' + id);
    const it = item(id);
    if (el && it) el.outerHTML = dishHtml(it);
  }

  function presets() {
    const items = visibleItems(S.menu).filter((i) => !i.soldOut);
    const sig = items.find((i) => i.signature && i.spice === 0 && ['noodle', 'wonton'].includes(i.category));
    const soft = items.filter((i) => i.soup && i.soft && i.spice === 0 && ['noodle', 'wonton'].includes(i.category)).sort((a, b) => a.priceCents - b.priceCents)[0];
    return { sig, soft };
  }
  function renderElder() {
    const { sig, soft } = presets();
    $('#c-elder').innerHTML = `
      <button class="big-guide" data-act="speak-guide">${ICON.speaker}<span>点这里听语音指引</span></button>
      <div class="big-row">
        <button class="big-btn" data-act="mode" data-mode="dine" aria-pressed="${C.mode === 'dine'}">堂食</button>
        <button class="big-btn" data-act="mode" data-mode="takeaway" aria-pressed="${C.mode === 'takeaway'}">打包</button>
      </div>
      <button class="big-btn primary" data-act="preset" data-p="sig" ${sig ? '' : 'disabled'}><span>招牌不辣</span><small class="num">${sig ? formatPrice(sig.priceCents) + ' 加一份' : '今天卖完了'}</small></button>
      <button class="big-btn" data-act="preset" data-p="soft" ${soft ? '' : 'disabled'}><span>热汤软面</span><small class="num">${soft ? formatPrice(soft.priceCents) + ' 加一份' : '今天卖完了'}</small></button>
      <div class="big-ask">
        <button data-act="ask" data-q="不要辣的，推荐一下">不要辣的，推荐一下</button>
        <button data-act="ask" data-q="老人孩子吃什么">老人孩子吃什么</button>
        <button data-act="ask" data-q="一个人20块以内吃什么">一个人 20 块以内</button>
      </div>`;
  }

  function tagHtml(t) {
    const cls = t === '中辣' || t === '微辣' ? 'hot' : t === '不辣' ? 'ok' : t === '更贴合' ? 'sig' : '';
    return `<span class="tag ${cls}">${esc(t)}</span>`;
  }
  function cardHtml(c, ti, ci, n) {
    const live = quote(S.menu, c.items, c.mode);
    const res = C.thread[ti].res;
    const blocked = live.issues.length || res.menuVersion !== S.menu.version;
    // 预算占用条：只在顾客说了预算时出现，数据来自真实核价
    const budgetChip = (res.chips ?? []).map((ch) => /^¥(\d+(?:\.\d{1,2})?)以内$/.exec(ch)).find(Boolean);
    const budget = budgetChip ? Math.round(Number(budgetChip[1]) * 100) : null;
    const ratio = Number.isFinite(budget) && budget > 0 ? Math.min(1, live.totalCents / budget) : null;
    const pct = ratio === null ? 0 : Math.round(ratio * 100);
    const fit = ratio === null ? '' : `<div class="rec-fit ${ratio > 0.92 ? 'tight' : ''}">
        <div class="rec-fit-top"><span>预算占用</span><span class="num"><b>${formatPrice(live.totalCents)}</b> / ${formatPrice(budget)}</span></div>
        <div class="rec-fit-track" role="img" aria-label="占预算 ${pct}%"><i style="transform:scaleX(${ratio.toFixed(3)})"></i></div>
      </div>`;
    const prefs = [c.mode === 'takeaway' ? '打包' : '堂食', ...c.notes];
    return `<article class="rec ${n === 1 ? 'only' : ''} ${blocked ? 'off' : ''}">
      ${n > 1 ? `<span class="rec-kicker num">方案 ${ci + 1} / ${n}</span>` : ''}
      <h4>${esc(c.title)} ${c.tags.map(tagHtml).join('')}</h4>
      <div class="lines">${live.lines.map((l) => `<div class="line"><b>${esc(l.name)} <span class="num">×${l.qty}</span></b><span class="num">${formatPrice(l.subtotalCents)}</span></div>`).join('')}
      ${live.boxCount ? `<div class="line"><span>打包盒 <span class="num">×${live.boxCount}</span></span><span class="num">${formatPrice(live.boxCents)}</span></div>` : ''}</div>
      ${fit}
      ${c.reason ? `<div class="why"><b>依据</b>${esc(c.reason)}</div>` : ''}
      <div class="rec-prefs">${prefs.map((p) => `<span>${esc(p)}</span>`).join('')}</div>
      <div class="total"><span>合计</span><span class="amt num">${formatPrice(live.totalCents)}</span></div>
      ${blocked ? '<div class="stale">菜单有更新，请重新提问</div>' : `<div class="rec-actions">${C.elder ? `<button class="icon-btn speak" data-act="speak-card" data-t="${ti}" data-c="${ci}" aria-label="读一遍套餐">${ICON.speaker}</button>` : ''}<button class="btn primary" data-act="add-card" data-t="${ti}" data-c="${ci}">采纳推荐加入购物车</button></div>`}
    </article>`;
  }
  function renderThread() {
    $('#c-thread').innerHTML = C.thread.map((t, ti) => `
      <div class="bubble-q">${sanitizeCopy(t.q).ok ? esc(t.q) : '按口味和预算推荐'}</div>
      <div class="answer">
        ${t.loading ? '<div class="reply loading">正在看菜单…</div>' : t.error ? `<div class="reply">${esc(t.error)}</div>` : `
        <div class="reply">${esc(t.res.reply)}</div>
        <div class="meta">
          <span class="guard-pill">${ICON.shield}已按菜单核价并避开忌口</span>
          ${(t.res.chips ?? []).length ? '<span class="meta-k">要求</span>' : ''}
          ${(t.res.chips ?? []).map((ch) => `<span class="tag">${esc(ch)}</span>`).join('')}
          ${t.refreshed ? '<span class="tag ok">已按最新菜单更新</span>' : ''}
        </div>
        <div class="cards">${t.res.cards.map((c, ci) => cardHtml(c, ti, ci, t.res.cards.length)).join('')}</div>`}
      </div>`).join('');
  }

  function judgePlainMeta(v) {
    if (v.overridden) {
      if (v.decision === 'COMBO_APPROVED') return { cls: 'ok', text: '店长已确认可点' };
      if (v.decision === 'CONSTRAINT_VIOLATION') return { cls: 'bad', text: '店长提醒避开忌口' };
      return { cls: 'warn', text: '店长已核对调整' };
    }
    if (v.needs_human_review) return { cls: 'warn', text: '待店长核对' };
    if (v.decision === 'COMBO_APPROVED') return { cls: 'ok', text: '搭配安心' };
    if (v.decision === 'OVER_BUDGET_ADJUST') return { cls: 'warn', text: '已调好预算' };
    if (v.decision === 'CONSTRAINT_VIOLATION') return { cls: 'bad', text: '已避开忌口' };
    if (v.decision === 'REDLINE_BLOCKED') return { cls: 'bad', text: '换个说法问点菜' };
    return { cls: '', text: '已核对' };
  }

  function plainCustomerReason(v, combo, comboLive, avoidLabels) {
    const diet = v.dietary_check || {};
    if (v.decision === 'REDLINE_BLOCKED') {
      return '请告诉我想几个人吃、带不带辣、预算大概多少，我马上为您配菜。';
    }
    if (diet.violations?.length && combo) {
      return `刚才选的 ${diet.violations.map((x) => x.name).join('、')} 不合您的要求，已帮您换成下面这套，一共 ${formatPrice(comboLive?.totalCents ?? combo.totalCents)}。`;
    }
    if (v.decision === 'OVER_BUDGET_ADJUST' && combo && !combo.withinBudget) {
      return `按您的忌口要求，眼下在售的最低搭配需要 ${formatPrice(combo.totalCents)}（比预算多 ${formatPrice(combo.shortfallCents)}）。`;
    }
    if (combo) {
      const who = `${combo.people} 人${combo.mode === 'takeaway' ? '打包' : '堂食'}`;
      const avoid = avoidLabels.length ? `，已避开${avoidLabels.join('、')}` : '';
      return `已按 ${who}${avoid} 为您配好，菜单实价一共 ${formatPrice(comboLive?.totalCents ?? combo.totalCents)}。`;
    }
    return '眼下在售菜品暂不满足全部条件，请告知店员帮您现配。';
  }

  function renderJudge() {
    const el = $('#c-judge');
    if (!el || !S.menu) return;
    if (C.judgeLoading) {
      el.innerHTML = `<div class="judge-card"><div class="judge-top"><span class="judge-title">${ICON.shield}<span>配餐与忌口核对</span></span><span class="tag">核对中</span></div><div class="reply loading">正在为您核对忌口与菜品搭配…</div></div>`;
      return;
    }
    const v = C.judge;
    if (!v) {
      el.innerHTML = C.judgeError ? `<div class="judge-card warn"><div class="judge-err">${esc(C.judgeError)}</div></div>` : '';
      return;
    }
    const meta = judgePlainMeta(v);
    const diet = v.dietary_check || {};
    const avoidLabels = diet.avoided_labels || [];
    const combo = v.recommended_combo;
    const comboLive = combo ? quote(S.menu, combo.items, combo.mode) : null;
    const comboBlocked = !combo || !comboLive || comboLive.issues.length > 0 || !combo.withinBudget ||
      (v.needs_human_review && !v.overridden) || comboLive.totalCents!==combo.totalCents;

    const pendingChoice=v.risk_flags?.some(f=>['split_required','clarification_required','quantity_conflict'].includes(f));
    const headline = pendingChoice?'请先确认点单条件':v.overridden
      ? '值班店长已核对原料'
      : v.needs_human_review
        ? '已提醒值班店长核对原料，请稍候'
        : v.decision === 'CONSTRAINT_VIOLATION'
          ? (combo ? '已帮您换掉忌口菜，选好安心搭配' : '暂无合适搭配，请问一下店员')
          : v.decision === 'OVER_BUDGET_ADJUST'
            ? (combo && !combo.withinBudget ? '预算稍紧，为您挑了相近实惠搭配' : '已按人数和预算为您调好搭配')
            : v.decision === 'REDLINE_BLOCKED'
              ? '点单助手只按口味、人数和预算搭菜哦'
              : '已按菜单搭好菜，请核对口味与份数';

    const dietLine = v.decision === 'REDLINE_BLOCKED'
      ? '不提供排名或功效说法，可告诉我想吃几人份、预算多少'
      : diet.violations?.length
        ? `原选菜品含不合要求食材，已按菜单调整搭配`
        : avoidLabels.length
          ? `已按菜单信息避开含${avoidLabels.join('、')}的菜品`
          : '菜品口味与菜单价格均已核对';

    const reasonText = pendingChoice?v.reasoning:plainCustomerReason(v, combo, comboLive, avoidLabels);
    const reviewBanner = pendingChoice?'':v.overridden
      ? `<div class="judge-ov-stamp ok">值班店长已核对原料 · ${esc(v.override.reason)}（${esc(v.override.operator)} ${hm(v.override.at)}）</div>`
      : v.needs_human_review
        ? `<div class="judge-ov-stamp wait">已提醒值班店长核对原料，请稍候</div>`
        : '';

    el.innerHTML = `<div class="judge-card ${meta.cls}">
      <div class="judge-top">
        <span class="judge-title">${ICON.shield}<span>配餐与忌口核对</span></span>
        <span class="judge-pill ${meta.cls}">${esc(meta.text)}</span>
      </div>
      <div class="judge-verdict">${esc(headline)}</div>
      ${reviewBanner}
      <div class="judge-diet ${diet.violations?.length || v.decision === 'REDLINE_BLOCKED' ? 'warn' : 'ok'}">
        ${ICON.shield}<span>${esc(dietLine)}</span>
      </div>
      <div class="judge-reason">${esc(reasonText)}</div>
      ${combo ? `<div class="judge-combo">
        <div class="judge-combo-head"><b>${esc(combo.title)}</b><span class="num">${formatPrice(comboLive?.totalCents ?? combo.totalCents)}</span></div>
        <div class="judge-combo-items">${combo.items.map((l) => `<span>${esc(l.name)} ×${l.qty}</span>`).join('')}</div>
      </div>` : ''}
      ${C.judgeError ? `<div class="judge-err">${esc(C.judgeError)}</div>` : ''}
      ${(!comboBlocked || C.elder) ? `<div class="judge-acts">
        ${C.elder ? `<button class="icon-btn speak" type="button" data-act="speak-judge" aria-label="读给我听">${ICON.speaker}</button>` : ''}
        ${!comboBlocked ? '<button class="btn primary sm" type="button" data-act="adopt-judge">按这套点单</button>' : ''}
      </div>` : ''}
    </div>`;
  }

  async function runJudge(payload) {
    const turn=C.judgeTurn=(C.judgeTurn||0)+1;
    C.judgeLoading = true;
    C.judgeManual=mealNotes();
    C.judgeError = null;
    renderJudge();
    const reqBody = {
      ...payload, includeJudge:true,
      table:C.table,
      clientId: cid,
    };
    const response=await api('./api/assistant/recommend', { method: 'POST', body: reqBody });
    const { ok, data }=response;
    if (turn!==C.judgeTurn)return response;
    C.judgeLoading = false;
    if (ok) {
      C.judge = data.judge;
    } else {
      C.judge=null;
      C.judgeError = data.message ?? '核对失败，请重试';
    }
    renderJudge();
    return response;
  }

  function renderBar() {
    const n = cartCount();
    const bar = $('#c-bar');
    bar.classList.toggle('empty', n === 0 || C.showDone);
    if (!n) return;
    const q = cartQuote();
    bar.innerHTML = `<span class="cart-ico">${ICON.bag}<span class="cnt num" id="c-cnt">${n}</span></span><span class="sum num">${formatPrice(q.totalCents)}${q.boxCount ? `<small>含打包盒 ${formatPrice(q.boxCents)}</small>` : ''}</span><button class="btn" data-act="open-sheet">选好了</button>`;
  }
  function bump() {
    const el = $('#c-cnt');
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function renderPill() {
    const o = C.order;
    $('#c-pill').innerHTML = o && !C.showDone
      ? `<div style="padding:8px 16px 0"><button class="btn block outline" data-act="show-done">我的订单 #${esc(o.no)} · ${statusText(o.status)}</button></div>`
      : '';
  }

  function renderSheet() {
    const sh = $('#c-sheet');
    if (!C.sheet) return;
    const q = cartQuote();
    const notes = S.menu.noteOptions ?? [];
    const alerts = [];
    if (C.serverIssue) alerts.push(`<div class="alert">${ICON.alert}<span>${esc(C.serverIssue)}</span></div>`);
    if (C.priceNotices.length) alerts.push(`<div class="alert info">${ICON.alert}<span>价格刚更新：${esc(C.priceNotices.join('；'))}。下面已按新价格计算。</span></div>`);
    if (C.removedNotices.length) alerts.push(`<div class="alert">${ICON.alert}<span>${esc(C.removedNotices.join('；'))}</span></div>`);
    if (q.issues.some(i => i.id === BOX_ID)) alerts.push('<div class="alert">打包盒已售罄，请改为堂食</div>');
    const needConfirm = C.priceNotices.length > 0;
    const canSubmit = q.lines.length && !q.issues.length && !C.submitting && (C.mode === 'takeaway' || C.table);
    sh.innerHTML = `
      <div class="grip"></div>
      <h2>确认订单<button class="icon-btn" data-act="close-sheet" aria-label="关闭">${ICON.close}</button></h2>
      ${alerts.join('')}
      <div class="blk">
        <div class="mode-seg">
          <button data-act="mode" data-mode="dine" aria-pressed="${C.mode === 'dine'}">堂食</button>
          <button data-act="mode" data-mode="takeaway" aria-pressed="${C.mode === 'takeaway'}">打包自提</button>
        </div>
        ${C.mode === 'dine' ? `<div class="blk-t" style="margin-top:12px">桌号</div><div class="tables">${Array.from({ length: S.menu.shop?.tables ?? 8 }, (_, i) => i + 1).map((t) => `<button class="num" data-act="pick-table" data-t="${t}" aria-pressed="${C.table === t}">${t}号</button>`).join('')}</div>` : ''}
      </div>
      <div class="blk">
        ${q.lines.map((l) => `<div class="cl"><div><div class="n">${esc(l.name)}</div><div class="u num">${formatPrice(l.unitCents)} × ${l.qty}</div></div>${stepperHtml(l.id, l.qty)}<div class="s num">${formatPrice(l.subtotalCents)}</div></div>`).join('')}
        ${q.boxCount ? `<div class="cl"><div><div class="n">打包盒</div><div class="u num">${formatPrice(q.boxUnitCents)}/个 × ${q.boxCount}</div></div><span></span><div class="s num">${formatPrice(q.boxCents)}</div></div>` : ''}
      </div>
      <div class="blk">
        <div class="blk-t">口味</div>
        <div class="notes">${notes.map((n) => `<button class="chip" data-act="note" data-n="${esc(n)}" aria-pressed="${C.notes.has(n)}">${esc(n)}</button>`).join('')}</div>
        <input class="remark" id="c-remark" maxlength="30" placeholder="其他要求（选填）" value="${esc(C.remark)}">
      </div>
      <div class="grand"><span>合计</span><span class="amt num">${formatPrice(q.totalCents)}</span></div>
      ${C.elder ? `<button class="btn lg block outline" data-act="speak-total" style="margin-bottom:10px">${ICON.speaker}读一遍金额</button>` : ''}
      <button class="btn primary lg block" data-act="submit" ${canSubmit ? '' : 'disabled'}>${C.submitting ? '正在提交…' : !q.lines.length ? '购物车是空的' : C.mode === 'dine' && !C.table ? '请先选桌号' : needConfirm ? `确认新价格并下单 · ${formatPrice(q.totalCents)}` : `提交订单 · ${formatPrice(q.totalCents)}`}</button>`;
    $('#c-remark').addEventListener('input', (e) => { C.remark = e.target.value; });
  }
  function openSheet(open) {
    C.sheet = open;
    $('#c-sheet').classList.toggle('open', open);
    $('#c-mask').classList.toggle('open', open);
    if (open) {
      renderSheet();
      if (C.elder) speak(`一共要付${speakYuan(cartQuote().totalCents)}`);
    } else {
      C.serverIssue = null;
      C.removedNotices = [];
    }
  }

  function renderDone() {
    const o = C.order;
    const el = $('#c-done');
    $('#c-main').classList.toggle('hidden', C.showDone);
    el.classList.toggle('hidden', !C.showDone);
    renderBar();
    renderPill();
    if (!C.showDone || !o) return;
    const end = o.mode === 'dine' ? 'served' : o.status === 'done' ? 'done' : 'ready';
    const steps = ['pending', 'cooking', end];
    const idx = steps.indexOf(o.status);
    const elapsedMs = o.ackAt ? o.ackAt - (o.scanAt ?? o.createdAt) : null;
    const timer = o.awaitingApproval?'等待店内确认':o.ackAt
      ? `后厨已收单 · 扫码到收单 ${dur(elapsedMs)}`
      : '正在送到后厨…';
    el.innerHTML = `<div class="done-view">
      <div class="done-hero"><div class="no num">#${esc(o.no)}</div><div class="w">${whereText(o)}${o.mode === 'dine' ? ' · 堂食' : ''}</div></div>
      ${o.status === 'cancelled' ? '<div class="alert">这张单已取消，有问题请找店员</div>' : `<div class="steps">${steps.map((s, i) => {
        const at = o.history.find(h => h.status === s)?.at;
        return `<div class="${i <= idx ? 'on' : ''}">${s==='pending'&&!o.awaitingApproval?'已下单':statusText(s)}<small class="num">${at ? hm(at) : ''}</small></div>`;
      }).join('')}</div>`}
      <div class="timer num">${timer}</div>
      <div class="blk" style="background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px">
        ${o.lines.map((l) => `<div class="cl"><div><div class="n">${esc(l.name)}</div><div class="u num">${formatPrice(l.unitCents)} × ${l.qty}</div></div><span></span><div class="s num">${formatPrice(l.subtotalCents)}</div></div>`).join('')}
        ${o.boxCount ? `<div class="cl"><div><div class="n">打包盒</div><div class="u num">${formatPrice(o.boxUnitCents)}/个 × ${o.boxCount}</div></div><span></span><div class="s num">${formatPrice(o.boxCents)}</div></div>` : ''}
        ${o.notes.length || o.remark ? `<div class="cl"><div class="u">口味：${esc([...o.notes, o.remark].filter(Boolean).join(' / '))}</div></div>` : ''}
      </div>
      <div class="grand"><span>应付</span><span class="amt num">${formatPrice(o.totalCents)}</span></div>
      ${C.elder ? `<button class="btn lg block outline" data-act="speak-order">${ICON.speaker}读给我听</button>` : ''}
      <button class="btn lg block primary" data-act="again">再点一单</button>
    </div>`;
  }

  function renderAllMenu() {
    renderTop();
    renderMenu();
    renderElder();
    renderThread();
    renderJudge();
    renderBar();
    renderPill();
    if (C.sheet) renderSheet();
  }

  /** 菜单变化后对齐购物车：售罄移出、改价按新价并提示 */
  function reconcile(prevMenu) {
    for (const [id, l] of [...C.cart]) {
      const it = item(id);
      if (!it || it.hidden) {
        C.cart.delete(id);
        C.removedNotices.push(`${prevMenu?.items.find((i) => i.id === id)?.name ?? '有一道菜'} 已下架，已从购物车移出`);
      } else if (it.soldOut) {
        C.cart.delete(id);
        C.removedNotices.push(`${it.name} 刚刚售罄，已从购物车移出`);
      } else if (it.priceCents !== l.unitCents) {
        C.priceNotices.push(`${it.name} ${formatPrice(l.unitCents)} → ${formatPrice(it.priceCents)}`);
        l.unitCents = it.priceCents;
      }
    }
    const box = item(BOX_ID);
    if (box && C.boxSnap !== null && box.priceCents !== C.boxSnap && C.mode === 'takeaway' && cartQuote().boxCount) {
      C.priceNotices.push(`打包盒 ${formatPrice(C.boxSnap)} → ${formatPrice(box.priceCents)}`);
    }
    C.boxSnap = box?.priceCents ?? 0;
    for (const n of [...C.notes]) if (!(S.menu.noteOptions ?? []).includes(n)) C.notes.delete(n);
    if (prevMenu) {
      for (const it of S.menu.items) {
        const was = prevMenu.items.find((i) => i.id === it.id);
        if (was && was.priceCents !== it.priceCents) C.priceChanged.set(it.id, { from: was.priceCents, at: Date.now() });
      }
    }
  }

  async function ask(question, { silent = false, replaceIndex = -1 } = {}) {
    question = question.trim();
    if (!question) return;
    let entry;
    if (replaceIndex >= 0) {
      entry = C.thread[replaceIndex];
    } else {
      entry = { q: question, loading: true };
      C.thread.push(entry);
      if (C.thread.length > 3) C.thread.shift();
      renderThread();
    }
    const turn = entry.turn = (entry.turn ?? 0) + 1;
    const context=replaceIndex>=0?entry.context:C.mealContext;
    entry.context=context;
    entry.manual=mealNotes();
    const body={question,mode:C.mode,context,notes:[...C.notes],remark:C.remark,avoidAllergens:C.dietary,cart:cartLines()};
    const recResp=silent?await api('./api/assistant/recommend',{method:'POST',body}):await runJudge(body);
    const { ok, data } = recResp;
    if (turn !== entry.turn || !C.thread.includes(entry)) return;
    entry.loading = false;
    if (ok) {
      entry.res = data;
      if (entry===C.thread.at(-1) && data.context) C.mealContext=data.context;
      entry.error = null;
      entry.refreshed = replaceIndex >= 0;
    } else entry.error = data.message ?? '没听明白，换个说法试试';
    renderThread();
    if (!silent) {
      const last = $('#c-thread').lastElementChild;
      last?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      const response=ok ? data.reply.replace(/点卡片下方按钮一键加入：?/, '') + (data.cards[0] ? `。首套共${speakYuan(data.cards[0].totalCents)}。` : '') : entry.error;
      window.ShopTalk.answer('order',response,last?.querySelector('.reply'));
    }
  }

  async function submit() {
    if (C.submitting) return;
    const q = cartQuote();
    if (!q.lines.length) return;
    if (C.mode === 'dine' && !C.table) {
      C.serverIssue = '请先选桌号';
      return renderSheet();
    }
    C.submitting = true;
    renderSheet();
    const body = {
      mode: C.mode,
      table: C.mode === 'dine' ? C.table : null,
      items: cartLines(), avoidAllergens:C.dietary,
      boxUnitCents: q.boxUnitCents,
      clientTotalCents: q.totalCents,
      notes: [...C.notes],
      remark: C.remark,
      scanAt,
    };
    const signature = JSON.stringify(body);
    if (C.retry?.signature !== signature) {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      C.retry = { signature, id };
    }
    body.requestId = C.retry.id;
    const { ok, status, data } = await api('/api/orders', { method: 'POST', body });
    C.submitting = false;
    if (ok) {
      C.retry = null;
      C.order = data.order;
      sessionStorage.setItem(lastKey, data.order.id);
      subscription.refresh();
      C.cart.clear();
      C.dietary=[]; C.mealContext=null; C.thread=[]; C.judge=null;
      C.notes.clear();
      C.remark = '';
      C.priceNotices = [];
      C.removedNotices = [];
      C.serverIssue = null;
      openSheet(false);
      C.showDone = true;
      renderAllMenu();
      renderDone();
      scrollTo({ top: 0 });
      if (C.elder) speak(`下单成功，取餐号${data.order.no.replace(/^0+/, '')}号，一共${speakYuan(data.order.totalCents)}`);
      return;
    }
    if (status === 409 && data.error === 'PRICE_CHANGED') {
      // 服务端按最新菜单复核出差价：更新快照，要求顾客再确认一次
      for (const i of data.issues ?? []) {
        const l = C.cart.get(i.id);
        if (l && Number.isSafeInteger(i.currentCents)) l.unitCents = i.currentCents;
      }
      C.boxSnap = data.quote?.boxUnitCents ?? C.boxSnap;
      C.serverIssue = data.message;
      C.priceNotices = (data.issues ?? []).filter((i) => i.type === 'price_changed').map((i) => `${i.name} ${formatPrice(i.clientCents)} → ${formatPrice(i.currentCents)}`);
    } else if (status === 409 && data.error === 'SOLD_OUT') {
      for (const i of data.issues ?? []) C.cart.delete(i.id);
      C.serverIssue = data.message.replace('请先从购物车移除', '已帮你从购物车移出，确认后再提交');
    } else {
      C.serverIssue = data.message ?? '提交失败，请重试';
    }
    renderAllMenu();
    if (C.elder) speak(C.serverIssue);
  }

  window.ShopTalk.mount('order',{field:$('#c-q'),host:$('#c-ask .shop-compose'),send:()=>$('#c-ask').requestSubmit(),busy:()=>!!C.thread.at(-1)?.loading});
  $('#c-ask').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#c-q');
    ask(inp.value);
    inp.value = '';
    inp.blur();
  });

  onAct({
    elder(el) {
      C.elder = !C.elder;
      localStorage.setItem(scope+'elder', C.elder ? '1' : '0');
      document.body.classList.toggle('elder', C.elder);
      el.setAttribute('aria-checked', String(C.elder));
      renderAllMenu();
      if (C.showDone) renderDone();
      if (C.elder) speak('已打开大字版，点上方招牌不辣或热汤软面就能一键加购，点喇叭可以听菜名');
    },
    'speak-guide'() {
      speak('请先选堂食或打包，点招牌不辣或热汤软面直接加一份，也可以点下方大字提问，选好后点右下角选好了提交');
    },
    ask(el) { ask(el.dataset.q); },
    cat(el) {
      document.querySelectorAll('#c-cats button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
      const sec = document.getElementById('sec-' + el.dataset.c);
      if (sec) scrollTo({ top: sec.getBoundingClientRect().top + scrollY - 112, behavior: 'smooth' });
    },
    inc(el) {
      const id = el.dataset.id;
      if (!addToCart(id)) return toast('这道菜刚刚售罄了');
      refreshDish(id);
      renderBar();
      bump();
      if (C.sheet) renderSheet();
      if (C.elder) speak(`加了一份${item(id).name}，现在一共${speakYuan(cartQuote().totalCents)}`);
    },
    dec(el) {
      const id = el.dataset.id;
      const l = C.cart.get(id);
      if (!l) return;
      l.qty -= 1;
      if (l.qty <= 0) C.cart.delete(id);
      refreshDish(id);
      renderBar();
      if (C.sheet) {
        if (!C.cart.size) openSheet(false);
        else renderSheet();
      }
    },
    'speak-dish'(el) {
      const it = item(el.dataset.id);
      if (it) speak(`${it.name}，${speakYuan(it.priceCents)}${it.soldOut ? '，今天已经卖完了' : ''}`);
    },
    'speak-card'(el) {
      const card = C.thread[Number(el.dataset.t)]?.res?.cards[Number(el.dataset.c)];
      if (!card) return;
      const live = quote(S.menu, card.items, card.mode);
      speak(`${card.title}，${live.lines.map((l) => `${l.name}${l.qty}份`).join('，')}，一共${speakYuan(live.totalCents)}`);
    },
    'speak-total'() { speak(`一共要付${speakYuan(cartQuote().totalCents)}`); },
    'speak-order'() {
      const o = C.order;
      if (o) speak(`取餐号${o.no.replace(/^0+/, '')}号，${whereText(o)}，${statusText(o.status)}，一共${speakYuan(o.totalCents)}`);
    },
    preset(el) {
      const p = presets()[el.dataset.p];
      if (!p) return;
      const prev = snapshot();
      addToCart(p.id);
      const note = el.dataset.p === 'sig' ? '免辣' : '面煮软一点';
      if ((S.menu.noteOptions ?? []).includes(note)) C.notes.add(note);
      renderAllMenu();
      bump();
      toast(`已加入 ${p.name}`, { action: '撤销', onAction: () => restore(prev) });
      speak(`加了一份${p.name}，现在一共${speakYuan(cartQuote().totalCents)}`);
    },
    mode(el) {
      const next = el.dataset.mode;
      C.manualMode=true;
      if (C.mode !== next) {
        C.mode = next;
        if(C.mealContext) C.mealContext={...C.mealContext,mode:next,splitPack:null};
        subscription.refresh();
      }
      renderAllMenu();
      if (C.elder) speak(C.mode === 'takeaway' ? '打包带走，打包盒按份数计入' : '在店里吃');
    },
    'pick-table'(el) {
      const next = Number(el.dataset.t);
      if (C.table !== next) {
        C.table = next;
        subscription.refresh();
      }
      C.serverIssue = null;
      renderTop();
      renderSheet();
    },
    note(el) {
      const n = el.dataset.n;
      if (C.notes.has(n)) C.notes.delete(n);
      else {
        // 免辣 / 微辣 只能二选一
        if (/辣/.test(n)) for (const x of [...C.notes]) if (/辣/.test(x)) C.notes.delete(x);
        C.notes.add(n);
      }
      renderSheet();
    },
    'add-card'(el) {
      const t = C.thread[Number(el.dataset.t)];
      const card = t?.res?.cards[Number(el.dataset.c)];
      if (!card) return;
      if(t!==C.thread.at(-1))return toast('已更新要求，请采用最近一轮的搭配');
      if(t.manual!==mealNotes())return toast('手填口味或忌口已变，请重新配餐');
      if (C.cart.size && card.mode!==C.mode) return toast('购物车用餐方式不同，请先分单结算或切换用餐方式');
      if(C.manualMode&&card.mode!==C.mode&&!window.confirm('将变更手选的用餐方式，并按新方式核算盒费。确认采用吗？'))return;
      const live=quote(S.menu,card.items,card.mode);
      if (t.res.menuVersion!==S.menu.version || live.issues.length || live.totalCents!==card.totalCents) return toast('菜单有更新，请重新提问');
      if((t.res.dietaryGuard?.excludedIds||[]).some(id=>C.cart.has(id)))return toast('购物车已有菜品与本次忌口冲突，请先核对');
      const combined=quote(S.menu,[...cartLines(),...card.items],card.mode);
      if(combined.issues.length)return toast('加入后菜品或打包盒余量不足，或原价已变，请先核对购物车');
      if(C.cart.size&&t.res.context?.budgetCents!=null&&combined.totalCents>t.res.context.budgetCents&&
          !window.confirm('加入后购物车共 '+formatPrice(combined.totalCents)+'，超过本轮预算。确认加入吗？'))return;
      if (card.items.some(l => (C.cart.get(l.id)?.qty ?? 0) + l.qty > 20)) return toast('每道菜可点 20 份，请先调整购物车');
      const prev = snapshot();
      const options = S.menu.noteOptions ?? [];
      const extra = card.notes.filter(n => !options.includes(n) && !C.remark.includes(n));
      const remark = [C.remark, ...extra].filter(Boolean).join('，');
      if (remark.length > 30) return toast('口味备注超过 30 字，请先精简已有备注');
      if(C.notes.has('免辣')&&!card.notes.includes('免辣'))return toast('已手选免辣，请重新核对搭配');
      if(card.notes.some(n=>/辣/.test(n))&&[...C.notes].some(n=>/辣/.test(n)&&!card.notes.includes(n)))
        return toast('请先核对手选辣度，再采用搭配');
      C.remark = remark;
      C.dietary=[...new Set([...C.dietary,...(t.res.dietaryGuard?.avoided||[])])];
      C.mode = card.mode;
      for (const note of card.notes) if (options.includes(note)) C.notes.add(note);
      for (const l of card.items) addToCart(l.id, l.qty);
      const n = card.items.length;
      renderAllMenu();
      bump();
      const total = cartQuote().totalCents;
      toast(`已加入 ${n} 样 · 购物车 ${formatPrice(total)}`, { action: '撤销', onAction: () => restore(prev) });
      if (C.elder) speak(`已加入，现在一共${speakYuan(total)}`);
    },
    'open-sheet'() { openSheet(true); },
    'close-sheet'() { openSheet(false); },
    'speak-judge'() {
      const v = C.judge;
      if (!v) return;
      const combo = v.recommended_combo;
      const status = v.overridden
        ? `值班店长已核对原料，${v.override?.reason || ''}`
        : v.needs_human_review
          ? '已提醒值班店长核对原料，请稍候'
          : '已按您的口味核对好';
      const comboTxt = combo ? `，推荐${combo.items.map((l) => `${l.name}${l.qty}份`).join('、')}，一共${speakYuan(combo.totalCents)}` : '';
      speak(status + comboTxt);
    },
    'adopt-judge'() {
      const combo = C.judge?.recommended_combo;
      if (!combo || !combo.withinBudget || C.judgeLoading || C.judge.needs_human_review&&!C.judge.overridden) return;
      if(C.judgeManual!=null&&C.judgeManual!==mealNotes())return toast('手填口味或忌口已变，请重新核验');
      if((C.cart.size||C.manualMode&&combo.mode!==C.mode)&&!window.confirm('将按方案的用餐方式和盒费替换购物车菜品，保留口味备注。确认替换吗？'))return;
      if((combo.notes||[]).some(n=>/辣/.test(n))&&[...C.notes].some(n=>/辣/.test(n)&&!combo.notes.includes(n)))
        return toast('请先核对手选辣度，再采用搭配');
      const live = quote(S.menu, combo.items, combo.mode);
      if (live.issues.length || live.totalCents!==combo.totalCents) return toast('菜单已更新，请重新核验');
      const prev = snapshot();
      C.cart.clear();
      C.dietary=[...new Set([...C.dietary,...(C.judge.dietary_check?.avoided||[])])];
      C.mode = combo.mode;
      const options = S.menu.noteOptions ?? [];
      for (const note of combo.notes ?? []) if (options.includes(note)) C.notes.add(note);
      for (const l of combo.items) addToCart(l.id, l.qty);
      renderAllMenu();
      bump();
      const total = cartQuote().totalCents;
      toast(`已采纳合规套餐 · 购物车 ${formatPrice(total)}`, { action: '撤销', onAction: () => restore(prev) });
    },
    submit() { submit(); },
    'show-done'() { C.showDone = true; renderDone(); scrollTo({ top: 0 }); },
    again() {
      scanAt = Date.now();
      sessionStorage.setItem(scanKey, String(scanAt));
      C.showDone = false;
      renderDone();
      renderAllMenu();
    },
  });

  const subscription = connect('customer', {
    state(ok) {
      S.connected = ok;
      $('#c-link').hidden = ok;
      $('#c-link').textContent = ok ? '' : '网络中断，正在重连并核对菜单与订单…';
    },
    async hello(d) {
      const prev = S.menu;
      S.menu = d.menu;
      if (C.boxSnap === null) C.boxSnap = d.menu.items.find((i) => i.id === BOX_ID)?.priceCents ?? 0;
      reconcile(prev);
      const lastId = sessionStorage.getItem(lastKey);
      if (!C.order && lastId) C.order = d.orders.find((o) => o.id === lastId) ?? null;
      else if (C.order) C.order = d.orders.find((o) => o.id === C.order.id) ?? C.order;
      const last = C.thread.length - 1;
      if (prev && prev.version !== S.menu.version && last >= 0) ask(C.thread[last].q, { silent: true, replaceIndex: last });
      renderAllMenu();
      renderDone();
    },
    judgement(d) {
      const j = d?.judgement;
      if (!j) return;
      const sameSession = C.judge?.id === j.id || (!C.judge && j.createdAt >= scanAt && (
        (C.mode === 'takeaway' && j.mode === 'takeaway') ||
        (C.mode === 'dine' && C.table && j.table === C.table)
      ));
      if (!sameSession) return;
      const wasOverridden = C.judge?.overridden;
      C.judge = j;
      renderJudge();
      if (d.kind === 'override' && !wasOverridden) {
        toast('值班店长已核对原料');
        if (C.elder) speak('值班店长已核对原料，' + (j.override?.reason || ''));
      }
    },
    menu(d) {
      const prev = S.menu;
      S.menu = d.menu;
      const before = C.priceNotices.length + C.removedNotices.length;
      reconcile(prev);
      renderAllMenu();
      const changedIds = d.change?.id ? [d.change.id] : [];
      for (const id of changedIds) document.getElementById('d-' + id)?.classList.add('flash');
      if (d.change?.summary) toast(d.change.summary);
      if (C.priceNotices.length + C.removedNotices.length > before && !C.sheet && cartCount()) toast('购物车已按最新菜单更新', { ms: 3000 });
      // 智能体推荐按新菜单重算
      const last = C.thread.length - 1;
      if (last >= 0) ask(C.thread[last].q, { silent: true, replaceIndex: last });
    },
    order(d) {
      if (C.order && d.order.id === C.order.id) {
        const was = C.order.status;
        C.order = d.order;
        renderDone();
        renderPill();
        if (C.elder && was !== d.order.status) speak(`您的${whereText(d.order)}订单${statusText(d.order.status)}`);
      }
    },
    orders_sync(d) {
      if (d.menu) S.menu = d.menu;
      C.cart.clear();
      C.dietary=[]; C.mealContext=null; C.thread=[]; C.judge=null;
      C.notes.clear();
      C.remark = '';
      C.priceNotices = [];
      C.removedNotices = [];
      C.priceChanged.clear();
      C.serverIssue = null;
      C.thread = []; C.dietary=[]; C.mealContext=null;
      C.judge = null;
      C.judgeLoading = false;
      C.judgeError = null;
      C.retry = null;
      C.order = null;
      C.showDone = false;
      openSheet(false);
      sessionStorage.removeItem(lastKey);
      renderAllMenu();
      renderDone();
    },
  }, () => `&table=${encodeURIComponent(C.mode === 'takeaway' ? 'takeaway' : (C.table || ''))}&cid=${encodeURIComponent(cid)}`);
}

/* =====================================================================
   后厨 KDS
   ===================================================================== */
function kitchenView() {
  document.title = '陶仙居 · 后厨出单';
  const K = { menu: null, orders: [], sel: null, fresh: new Set(), entered: new Set(), sound: 'mute', autoPrint: false, audio: null, warned: new Set(), offset: 0, initialized: false };
  if (EMBED) document.body.classList.add('embed');
  $app.innerHTML = `
  <div class="kds">
    <div class="kds-bar">
      <h1>后厨出单</h1>
      <span class="clock num" id="k-clock">${clock()}</span>
      <div class="kds-summary" id="k-sum"></div>
      <span class="late-count" id="k-late" role="status" hidden></span>
      <span class="spacer"></span>
      <span class="stat" id="k-conn"><span class="dot"></span>连接中</span>
      <div class="seg k-audio" aria-label="来单和超时提醒">
        <button data-act="sound" data-kind="mute" aria-pressed="true">静音</button>
        <button data-act="sound" data-kind="bell" id="k-sound" aria-pressed="false">提示音</button>
        <button data-act="sound" data-kind="voice" aria-pressed="false">语音播报</button>
      </div>
    </div>
    <div class="kds-body">
      <div class="kds-cols">
        <div class="kds-col"><h2>待制作 <b class="num" id="k-n0">0</b></h2><div class="kds-list" id="k-c0"></div></div>
        <div class="kds-col"><h2>制作中 <b class="num" id="k-n1">0</b></h2><div class="kds-list" id="k-c1"></div></div>
        <div class="kds-col c3"><h2>待取餐 / 已上桌 <b class="num" id="k-n2">0</b></h2><div class="kds-list" id="k-c2"></div></div>
      </div>
      <aside class="receipt-pane" id="k-rcpt"></aside>
    </div>
  </div>`;

  function ticketHtml(o) {
    const wait = waitInfo(o, Date.now() + K.offset);
    let action = '';
    if (o.status === 'pending') action = `<button class="btn primary" data-act="st" data-id="${o.id}" data-s="cooking">${o.awaitingApproval?'确认接单':'开始制作'}</button>`;
    else if (o.status === 'cooking') action = `<button class="btn primary" data-act="st" data-id="${o.id}" data-s="${o.mode === 'takeaway' ? 'ready' : 'served'}">${o.mode === 'takeaway' ? '出餐 · 待取' : '已上桌'}</button>`;
    else if (o.status === 'ready') action = `<button class="btn" data-act="st" data-id="${o.id}" data-s="done">已取餐</button>`;
    const speed = o.awaitingApproval?'待接单':o.ackAt && o.scanAt ? `扫码→收单 ${dur(o.ackAt - o.scanAt)}` : o.ackAt ? `下单→收单 ${dur(o.ackAt - o.createdAt)}` : '';
    const enter = K.fresh.has(o.id) && !K.entered.has(o.id);
    if (enter) K.entered.add(o.id);
    const stCls = o.status === 'pending' ? 'st-pending' : o.status === 'cooking' ? 'st-cooking' : o.status === 'ready' ? 'st-ready' : 'st-done';
    return `<article class="ticket ${stCls} ${K.sel === o.id ? 'sel' : ''} ${K.fresh.has(o.id) ? 'hl' : ''} ${enter ? 'enter' : ''} ${wait ? '' : 'doneish'}" data-act="sel" data-id="${o.id}">
      <div class="top"><span class="no num">#${esc(o.no)}</span><span class="wh ${o.mode === 'takeaway' ? 'ta' : ''}">${o.mode === 'takeaway' ? `${ICON.bag}打包` : `${ICON.table}${o.table}号桌`}</span>
        ${K.fresh.has(o.id) ? '<span class="new-pill">新单</span>' : ''}
        <span class="el num">${wait ? dur(wait.age) : statusText(o.status)}</span></div>
      <ul>${o.lines.map((l) => `<li><span class="q num">${l.qty}×</span><span>${esc(l.name)}</span></li>`).join('')}
        ${o.boxCount ? `<li class="box"><span class="q num">${o.boxCount}×</span><span>打包盒</span></li>` : ''}</ul>
      ${o.notes.length || o.remark ? `<div class="nt">${[...o.notes, o.remark].filter(Boolean).map((n) => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="ft"><span class="meta num">${hm(o.createdAt)} 下单${speed ? ' · ' + speed : ''}</span>
        <button class="icon-btn" data-act="print" data-id="${o.id}" aria-label="打印小票">${ICON.printer}</button>${action}</div>
    </article>`;
  }

  function render() {
    const by = (sts) => K.orders.filter((o) => sts.includes(o.status));
    const c0 = by(['pending']).sort((a, b) => a.createdAt - b.createdAt);
    const c1 = by(['cooking']).sort((a, b) => a.createdAt - b.createdAt);
    const c2 = [...by(['ready']), ...by(['served', 'done']).sort((a, b) => b.createdAt - a.createdAt).slice(0, 12)];
    const fill = (id, list, empty) => { $(id).innerHTML = list.length ? list.map(ticketHtml).join('') : `<div class="empty">${empty}</div>`; };
    fill('#k-c0', c0, '暂时没有新单');
    fill('#k-c1', c1, '没有在做的单');
    fill('#k-c2', c2, '还没有出餐');
    $('#k-n0').textContent = c0.length;
    $('#k-n1').textContent = c1.length;
    $('#k-n2').textContent = c2.length;
    $('#k-sum').innerHTML = `<span class="kchip ${c0.length ? 'wait' : ''}">待制作 ${c0.length}</span><span class="kchip">在煮 ${c1.length}</span>`;
    updateTimers();
    renderReceipt();
  }
  function renderReceipt() {
    const o = K.orders.find((x) => x.id === K.sel) ?? [...K.orders].sort((a, b) => b.createdAt - a.createdAt)[0];
    const pane = $('#k-rcpt');
    if (!o) {
      pane.innerHTML = '<div class="empty" style="width:100%">新订单的小票会显示在这里</div>';
      return;
    }
    const paper = `<div class="receipt-slot"><div class="paper" id="k-paper">${receiptHtml(o, K.menu?.shop?.name)}</div></div>`;
    const ctrl = `<div class="row"><label class="paper-size">纸宽 <select id="receipt-width"><option value="58">58 毫米</option><option value="80">80 毫米</option></select></label><div style="display:flex;gap:6px"><button class="btn sm outline" data-act="copy-receipt" data-id="${o.id}">${ICON.copy}<span>复制</span></button><button class="btn sm" data-act="print" data-id="${o.id}">${ICON.printer}<span>打印</span></button></div></div>
      <label class="row" style="justify-content:flex-start;gap:8px;cursor:pointer"><input type="checkbox" id="k-auto" ${K.autoPrint ? 'checked' : ''}>新单自动打开打印预览</label>`;
    pane.innerHTML = EMBED ? `${paper}<div class="side">${ctrl}</div>` : `${ctrl}${paper}`;
    const width=$('#receipt-width');
    width.value=localStorage.getItem(scope+'paper')==='80'?'80':'58';
    width.onchange=()=>{localStorage.setItem(scope+'paper',width.value);};
    $('#k-auto').addEventListener('change', (e) => { K.autoPrint = e.target.checked; });
  }

  function beep() {
    if (!K.audio) return;
    const ctx = K.audio;
    [0, 0.18].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1046 : 784;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.18);
    });
  }

  function upsert(order) {
    const i = K.orders.findIndex((o) => o.id === order.id);
    if (i >= 0) K.orders[i] = order;
    else K.orders.push(order);
  }

  function notify(order, late = false) {
    if (K.sound === 'voice') speak(announcement(order, late), true);
    if (K.sound === 'bell') beep();
  }
  function updateTimers() {
    const now = Date.now() + K.offset;
    $('#k-clock').textContent = clock(now);
    const active = new Map(K.orders.map(o => [o.id, o]));
    let lateCount = 0;
    document.querySelectorAll('.ticket:not(.doneish)').forEach(ticket => {
      const o = active.get(ticket.dataset.id);
      const wait = waitInfo(o, now);
      const el = $('.el', ticket);
      el.textContent = (wait.late ? '超时 ' : '') + (o.status === 'ready' ? '待取 ' : '') + dur(wait.age);
      ticket.classList.toggle('overdue', wait.late);
      if (!wait.late) return;
      lateCount++;
      if (!K.warned.has(wait.key)) {
        K.warned.add(wait.key);
        notify(o, true);
      }
    });
    $('#k-late').hidden = !lateCount;
    $('#k-late').textContent = lateCount + ' 单超时';
  }
  setInterval(updateTimers, 1000);

  function receiveNew(order) {
    K.fresh.add(order.id);
    K.sel = order.id;
    setTimeout(() => {
      K.fresh.delete(order.id);
      K.entered.delete(order.id);
      const el = document.querySelector(`.ticket[data-id="${order.id}"]`);
      el?.classList.remove('hl');
      el?.querySelector('.new-pill')?.remove();
    }, 4000);
    if (!waitInfo(order, Date.now() + K.offset)?.late) notify(order);
  }

  function ack(o) {
    if (!o.awaitingApproval && o.status === 'pending' && !o.ackAt) api('/api/orders/' + o.id + '/ack', { method: 'POST' });
  }

  onAct({
    sel(el, e) {
      if (e.target.closest('button')) return;
      K.sel = el.dataset.id;
      document.querySelectorAll('.ticket').forEach((t) => t.classList.toggle('sel', t.dataset.id === K.sel));
      renderReceipt();
    },
    async st(el) {
      el.disabled = true;
      const { ok, data } = await api(`/api/orders/${el.dataset.id}/status`, { method: 'PATCH', body: { status: el.dataset.s } });
      if (!ok) {
        el.disabled = false;
        toast(data.message ?? '没改成功');
      }
    },
    print(el) {
      K.sel = el.dataset.id;
      renderReceipt();
      printReceipt();
    },
    'copy-receipt'(el) {
      const o = K.orders.find((x) => x.id === el.dataset.id);
      if (o) copyText(formatTicket(o, { shopName: K.menu?.shop?.name }), `已复制 #${o.no} 小票文本`);
    },
    sound(el) {
      let kind = el.dataset.kind;
      if (K.sound === 'voice') window.speechSynthesis?.cancel();
      if (kind === 'voice' && !window.speechSynthesis) {
        toast('浏览器不支持语音，改用提示音');
        kind = 'bell';
      }
      if (kind === 'bell') {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return toast('浏览器不支持提示音');
        K.audio ??= new Audio();
        K.audio.resume();
        beep();
      }
      if (kind === 'voice') speak('已开启新单和超时语音提醒');
      K.sound = kind;
      document.querySelectorAll('.k-audio button').forEach(b => b.setAttribute('aria-pressed', String(kind === b.dataset.kind)));
    },
  });

  function sync(d) {
    K.menu = d.menu;
    K.offset = d.serverTime - Date.now();
    const previous = new Set(K.orders.map(o => o.id));
    K.orders = d.orders.filter(o=>!o.demo);
    if (!K.orders.some(o => o.id === K.sel)) K.sel = null;
    const missed = K.orders.filter(o => o.status === 'pending' && !previous.has(o.id) && (K.initialized || !o.ackAt));
    for (const o of missed) receiveNew(o);
    K.initialized = true;
    render();
    for (const o of K.orders) ack(o);
    if (missed.length) toast('已补收 ' + missed.length + ' 张新单，请核对小票');
  }
  connect('kitchen', {
    state(ok) { $('#k-conn').innerHTML = ok ? '<span class="dot on"></span>实时连接' : '<span class="dot off"></span>重连中'; },
    hello: sync,
    menu(d) { K.menu = d.menu; },
    order(d) {
      if (d.order.demo)return;
      const fresh = d.kind === 'new' && !K.orders.some(o => o.id === d.order.id);
      upsert(d.order);
      if (fresh) receiveNew(d.order);
      if (K.autoPrint && d.kind==='status' && d.order.status==='cooking' && d.order.id===K.sel &&
          d.order.history.length===2 && d.order.ackAt===d.order.history.at(-1).at) {
        renderReceipt(); printReceipt();
      }
      render();
      if (fresh) {
        ack(d.order);
        if (K.autoPrint&&!d.order.awaitingApproval) printReceipt();
      }
    },
    orders_sync(d) {
      K.orders = [];
      K.initialized = false;
      K.warned.clear();
      K.fresh.clear();
      K.entered.clear();
      sync(d);
    },
  });
}

/* =====================================================================
   店主后台
   ===================================================================== */
function adminView() {
  document.title = '陶仙居 · 店主后台';
  if (EMBED) document.body.classList.add('embed');
  const A = {
    menu: null,
    orders: [],
    judgements: [],
    tab: 'menu',
    reviewFilter: 'all',
    reviewOpenId: null,
    reviewBusyId: null,
    reviewErr: new Map(),
    editing: null,
    pendingRender: false,
    notesDraft: null,
    base: HERE,
    lan: [],
  };
  $app.innerHTML = `
  <div class="admin">
    <div class="admin-bar">
      <h1>店主后台</h1>
      <div class="seg" id="a-tabs">
        <button data-act="tab" data-t="menu" aria-pressed="true">菜单</button>
        <button data-act="tab" data-t="notes" aria-pressed="false">口味备注</button>
        <button data-act="tab" data-t="orders" aria-pressed="false">今日经营</button>
        <button data-act="tab" data-t="qr" aria-pressed="false">桌码</button>
        <button data-act="tab" data-t="review" aria-pressed="false">忌口复核<span class="tab-badge" id="a-rev-badge" hidden>0</span></button>
      </div>
      <span class="spacer"></span>
      <span class="stat" id="a-conn" style="font-size:12.5px;color:var(--ink-2);display:flex;gap:6px;align-items:center"><span class="dot"></span>连接中</span>
    </div>
    <label class="gate"><input type="checkbox" id="approve-orders">接单需人工审批</label>\n    <div class="kpis" id="a-kpi"></div>
    <div id="a-body"></div>
  </div>
  <div class="drawer-mask" id="a-mask" data-act="close-drawer"></div>
  <aside class="drawer" id="a-drawer" aria-label="编辑菜品"></aside>`;

  const pendingReviewCount = () => A.judgements.filter((j) => j.needs_human_review && !j.overridden).length;
  function updateReviewBadge() {
    const b = $('#a-rev-badge');
    if (!b) return;
    const n = pendingReviewCount();
    b.hidden = n === 0;
    b.textContent = n > 99 ? '99+' : String(n);
  }

  const kpis = () => {
    const { count, revenueCents, takeawayRate, takeaway } = salesSummary(A.orders);
    const sold = A.menu ? visibleItems(A.menu).filter(i => i.soldOut).length : 0;
    $('#a-kpi').innerHTML = `
      <div class="kpi ok"><div class="k">今日营收 · 应收</div><div class="v num">${formatPrice(revenueCents)}</div></div>
      <div class="kpi"><div class="k">有效订单</div><div class="v num">${count}<small> 单</small></div></div>
      <div class="kpi"><div class="k">打包率 · ${takeaway} 单</div><div class="v num">${count ? takeawayRate + '%' : '—'}</div></div>
      <div class="kpi ${sold ? 'warn' : 'ok'}"><div class="k">售罄菜品</div><div class="v num">${sold}<small> 款</small></div></div>`;
  };

  function rowHtml(it) {
    const isBox = it.id === BOX_ID;
    return `<div class="arow ${it.soldOut ? 'out' : ''}" data-id="${it.id}">
      <div class="art">${dishArt(it.art, it.name)}</div>
      <div style="min-width:0"><div class="nm">${esc(it.name)}${it.signature ? '<span class="tag sig">招牌</span>' : ''}${it.spice ? `<span class="tag hot">${it.spice === 2 ? '中辣' : '微辣'}</span>` : ''}</div><div class="ds">${esc(it.desc)}</div></div>
      <button type="button" class="price-in" data-act="price-open" data-id="${it.id}" aria-label="修改${esc(it.name)}价格"><b>${formatPrice(it.priceCents)}</b><input hidden readonly inputmode="decimal" data-price="${it.id}" value="${formatPrice(it.priceCents).slice(1)}" aria-label="${esc(it.name)}价格"></button>
      ${isBox ? '<span></span>' : `<button class="sold-sw" role="switch" aria-checked="${it.soldOut}" data-act="sold" data-id="${it.id}"><span>${it.soldOut ? '售罄' : '在售'}</span><span class="switch"></span></button>`}
      ${isBox ? '<span></span>' : `<button class="icon-btn more" data-act="edit" data-id="${it.id}" aria-label="编辑${esc(it.name)}">${ICON.more}</button>`}
    </div>`;
  }

  function renderMenuTab() {
    const items = A.menu.items.filter((i) => !i.hidden);
    const cats = [...A.menu.categories, { id: 'packaging', name: '打包' }];
    return `<div class="admin-sec">
      ${cats.map((c, ci) => {
        const list = items.filter((i) => i.category === c.id);
        if (!list.length) return '';
        return `<h2><span>${esc(c.name)}</span>${ci === 0 ? '<button class="btn primary sm" data-act="new">新增菜品</button>' : ''}</h2><div class="group">${list.map(rowHtml).join('')}</div>`;
      }).join('')}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:12px;color:var(--ink-3);gap:8px;flex-wrap:wrap">
        <span>${esc(A.menu.shop?.notice ?? '')}</span>
        <button class="btn danger sm" hidden disabled data-act="reset">恢复示例菜单</button>
      </div>
    </div>`;
  }

  function renderNotesTab() {
    const list = A.notesDraft ?? A.menu.noteOptions;
    return `<div class="admin-sec"><h2><span>顾客下单时可选的口味备注</span><button class="btn primary sm" data-act="save-notes" ${A.notesDraft ? '' : 'disabled'}>保存</button></h2>
      <div class="group note-edit">
        ${list.map((n, i) => `<span class="chip">${esc(n)}<button data-act="rm-note" data-i="${i}" aria-label="删除${esc(n)}">${ICON.close}</button></span>`).join('')}
        <input id="a-note-in" maxlength="8" placeholder="加一个，回车">
      </div>
      <div class="field"><div class="hint" id="a-note-hint"></div></div></div>`;
  }

  function renderOrdersTab() {
    const list = [...A.orders].sort((a, b) => b.createdAt - a.createdAt);
    const { popular } = salesSummary(list);
    return `<div class="admin-sec sales">
      <h2><span>今日热销菜品</span><button class="btn sm primary" data-act="export-csv">导出 CSV 对账单</button></h2>
      <div class="group">
        ${popular.length ? popular.slice(0, 5).map(d => `<div class="sales-dish">
          <span>${esc(d.name)}</span><div class="sales-track"><i style="width:${d.qty / popular[0].qty * 100}%"></i></div>
          <b class="num">${d.qty} 份</b><span class="num">${formatPrice(d.cents)}</span>
        </div>`).join('') : '<div class="empty">有订单后按菜品份数显示</div>'}
      </div>
      <p>${list.some(o => o.demo) ? '含演示单。' : ''}按今日下单时间统计，取消单不计入。营收含盒费，菜品金额不含盒费。</p>
      <h2><span>今日订单</span><span>共 ${list.length} 单</span></h2><div class="group feed">
      ${list.length ? list.map((o) => `<div class="fr"><span class="t num">${hm(o.createdAt)}</span><b class="num">#${esc(o.no)}</b><span>${o.demo ? '演示 · ' : ''}${whereText(o)}</span><span style="color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:40%">${esc(o.lines.map((l) => `${l.name}×${l.qty}`).join('、'))}</span><span class="a num">${formatPrice(o.totalCents)}</span><span class="tag">${statusText(o.status)}</span></div>`).join('') : '<div class="empty" style="border:0">今天还没有订单</div>'}
    </div></div>`;
  }

  function renderQrTab() {
    const tables = [...Array.from({ length: A.menu.shop?.tables ?? 8 }, (_, i) => String(i + 1)), 'takeaway'];
    const bases = [...new Set([...A.lan, HERE])];
    return `<div class="admin-sec"><h2><span>桌码</span><span style="display:flex;gap:8px;align-items:center">
        <select id="a-base" class="btn sm" style="font-size:12.5px">${bases.map((b) => `<option ${b === A.base ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
        <button class="btn sm" data-act="print-qr">${ICON.printer}打印桌码</button></span></h2>
      <div class="qr-grid" id="a-qr">
        ${tables.map((t) => {
          const url = `${A.base}/?view=customer&table=${t}`;
          return `<div class="qr-card"><div class="qr-card-top">${logoSvg()}<span>${esc(A.menu.shop?.short ?? '陶仙居')}</span></div><div class="qr">${qrSvg(url, { label: t === 'takeaway' ? '打包自提码' : `${t}号桌码` })}</div><b>${t === 'takeaway' ? '打包自提' : `${t} 号桌`}</b><small>微信扫码点单 · 现点现做</small></div>`;
        }).join('')}
      </div></div>`;
  }

  function reviewCardHtml(j) {
    const pending = j.needs_human_review && !j.overridden;
    const where = j.mode === 'takeaway' ? '打包自提' : j.table ? `${j.table}号桌 · 堂食` : '未指定桌号';
    const statusBadge = pending
      ? '<span class="judge-pill warn">待店长核对</span>'
      : j.overridden
        ? '<span class="judge-pill ok">已人工核对</span>'
        : '<span class="judge-pill ok">自动核验通过</span>';
    const label={COMBO_APPROVED:'配餐通过',CONSTRAINT_VIOLATION:'忌口需核对',OVER_BUDGET_ADJUST:'调整预算',REDLINE_BLOCKED:'暂不提供'};
    const reasons={allergy_cross_contact_check:'交叉接触风险',price_recalculated:'已按现价重算',price_changed:'价格有变化',
      sold_out:'已售罄',sold_out_conflict:'有菜品售罄',dietary_violation:'含忌口食材',no_compliant_combo:'没有合适组合',
      missing_item:'缺少菜品',over_budget:'超出预算',budget_insufficient:'预算不足',spice_conflict:'辣度不符',ratio_imbalance:'搭配需调整'};
    const confPct = Number.isFinite(j.confidence)?Math.round(j.confidence*100):null;
    const combo = j.recommended_combo;
    const openForm = pending || A.reviewOpenId === j.id;
    const busy = A.reviewBusyId === j.id;
    const err = A.reviewErr.get(j.id) || '';
    const defaultDec = pending ? 'COMBO_APPROVED' : j.decision;
    const presets = [
      '已与后厨核对独立锅具无蛋残留，确认放行',
      '已与后厨核对操作台与锅具，确认按此方案出餐',
      '已当面与顾客确认忌口要求，按此方案出餐',
    ];

    return `<article class="review-card ${pending ? 'pending' : j.overridden ? 'done' : ''}" data-jid="${esc(j.id)}">
      <div class="review-head">
        <div class="review-who"><b>${esc(where)}</b><span class="num">${hm(j.createdAt)}</span></div>
        ${statusBadge}
      </div>
      <div class="judge-verdict">${esc(j.verdict_label)}</div>
      <div class="judge-meta">
        <span class="tag">${label[j.decision]||"待核对"}</span>
        <span class="tag ok num">${confPct==null?"依据菜单核验":"匹配度 "+confPct+"%"}</span>

        ${(j.risk_flags ?? []).map((f) => `<span class="tag hot">${reasons[f]||"请进一步核对"}</span>`).join('')}
      </div>
      <div class="judge-reason">${esc(j.reasoning)}</div>
      ${(j.evidence ?? []).length ? `<ul class="judge-ev">${j.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
      ${combo ? `<div class="judge-combo">
        <div class="judge-combo-head"><b>${esc(combo.title)}</b><span class="num">${formatPrice(combo.totalCents)}</span></div>
        <div class="judge-combo-items">${combo.items.map((l) => `<span>${esc(l.name)} ×${l.qty}</span>`).join('')}</div>
        ${combo.balance?.summary ? `<div class="judge-combo-bal">${esc(combo.balance.summary)}</div>` : ''}
      </div>` : ''}
      ${j.override ? `<div class="judge-ov-stamp ok">已人工核对 · ${esc(j.override.operator)} · ${esc(j.override.reason)}（${hm(j.override.at)}）</div>` : ''}
      <div class="review-acts">
        <button class="btn sm outline" type="button" data-act="toggle-adm-ov" data-id="${esc(j.id)}">${openForm ? '收起覆写表单' : '人工调整'}</button>
      </div>
      ${openForm ? `<form class="judge-override-form admin-ov-form" id="a-ov-form-${esc(j.id)}" data-jid="${esc(j.id)}">
        <div class="ov-quick-chips">
          ${presets.map((p) => `<button type="button" class="chip" data-act="fill-ov-reason" data-id="${esc(j.id)}" data-r="${esc(p)}">${esc(p)}</button>`).join('')}
        </div>
        <div class="judge-ov-row">
          <label for="a-ov-dec-${esc(j.id)}">店长覆写结论</label>
          <select id="a-ov-dec-${esc(j.id)}">
            <option value="COMBO_APPROVED" ${defaultDec === 'COMBO_APPROVED' ? 'selected' : ''}>合规放行</option>
            <option value="CONSTRAINT_VIOLATION" ${defaultDec === 'CONSTRAINT_VIOLATION' ? 'selected' : ''}>忌口/约束冲突</option>
            <option value="OVER_BUDGET_ADJUST" ${defaultDec === 'OVER_BUDGET_ADJUST' ? 'selected' : ''}>预算/配比调整</option>
            <option value="REDLINE_BLOCKED" ${defaultDec === 'REDLINE_BLOCKED' ? 'selected' : ''}>红线拦截</option>
          </select>
        </div>
        <div class="judge-ov-row">
          <label for="a-ov-reason-${esc(j.id)}">覆写原因（留痕审计）</label>
          <input id="a-ov-reason-${esc(j.id)}" maxlength="80" placeholder="例如：已与后厨核对独立锅具无蛋残留，确认放行" value="">
        </div>
        <div class="judge-ov-row">
          <label for="a-ov-op-${esc(j.id)}">操作人</label>
          <input id="a-ov-op-${esc(j.id)}" maxlength="20" value="值班店长">
        </div>
        ${err ? `<div class="judge-err">${esc(err)}</div>` : ''}
        <div class="judge-ov-acts">
          <button class="btn sm primary" type="submit" ${busy ? 'disabled' : ''}>${busy ? '写入中…' : '确认覆写并落盘'}</button>
        </div>
      </form>` : ''}
    </article>`;
  }

  function renderReviewTab() {
    const all = [...A.judgements];
    const pendingList = all.filter((j) => j.needs_human_review && !j.overridden);
    const overriddenList = all.filter((j) => j.overridden);
    const filtered = A.reviewFilter === 'pending'
      ? pendingList
      : A.reviewFilter === 'overridden'
        ? overriddenList
        : [...pendingList, ...all.filter((j) => !(j.needs_human_review && !j.overridden))];
    return `<div class="admin-sec">
      <h2>
        <span>AI 忌口与过敏复核台</span>
        <button class="btn sm outline" type="button" data-act="refresh-reviews">${ICON.refresh}刷新记录</button>
      </h2>
      <div class="review-filters">
        <button class="chip" type="button" data-act="rev-filter" data-f="all" aria-pressed="${A.reviewFilter === 'all'}">全部 (${all.length})</button>
        <button class="chip" type="button" data-act="rev-filter" data-f="pending" aria-pressed="${A.reviewFilter === 'pending'}">待复核 (${pendingList.length})</button>
        <button class="chip" type="button" data-act="rev-filter" data-f="overridden" aria-pressed="${A.reviewFilter === 'overridden'}">已覆写 (${overriddenList.length})</button>
      </div>
      <div class="review-list">
        ${filtered.length ? filtered.map(reviewCardHtml).join('') : '<div class="empty">暂无 AI 忌口或配餐裁决记录，顾客提问忌口/过敏后会实时弹出到这里</div>'}
      </div>
    </div>`;
  }

  async function submitAdminOverride(form) {
    const jid = form.dataset.jid;
    if (!jid || A.reviewBusyId === jid) return;
    const dec = $(`#a-ov-dec-${jid}`, form)?.value;
    const reason = ($(`#a-ov-reason-${jid}`, form)?.value || '').trim();
    const operator = ($(`#a-ov-op-${jid}`, form)?.value || '').trim() || '值班店长';
    if (!reason) {
      A.reviewErr.set(jid, '请先填写人工覆写原因以便留痕审计');
      return render();
    }
    A.reviewBusyId = jid;
    A.reviewErr.delete(jid);
    render();
    const { ok, data } = await api('/api/ai/judge/override', {
      method: 'POST',
      body: { id: jid, decision: dec, reason, operator },
    });
    A.reviewBusyId = null;
    if (ok && data.judgement) {
      const idx = A.judgements.findIndex((x) => x.id === data.judgement.id);
      if (idx >= 0) A.judgements[idx] = data.judgement;
      else A.judgements.unshift(data.judgement);
      if (A.reviewOpenId === jid) A.reviewOpenId = null;
      updateReviewBadge();
      toast('已人工覆写并推送到顾客手机');
    } else {
      A.reviewErr.set(jid, data.message ?? '覆写失败，请检查原因是否合规');
    }
    render();
  }

  function render() {
    if (!A.menu) return;
    const active = document.activeElement;
    if (active?.dataset?.price || active?.id === 'a-note-in' || active?.closest?.('.admin-ov-form')) {
      A.pendingRender = true;
      kpis();
      updateReviewBadge();
      return;
    }
    A.pendingRender = false;
    kpis();
    updateReviewBadge();
    const body = $('#a-body');
    body.innerHTML = A.tab === 'menu'
      ? renderMenuTab()
      : A.tab === 'notes'
        ? renderNotesTab()
        : A.tab === 'orders'
          ? renderOrdersTab()
          : A.tab === 'qr'
            ? renderQrTab()
            : renderReviewTab();
    if (A.tab === 'qr') $('#a-base').addEventListener('change', (e) => { A.base = e.target.value; render(); });
    if (A.tab === 'notes') {
      const inp = $('#a-note-in');
      inp.addEventListener('input', () => {
        const r = sanitizeCopy(inp.value);
        $('#a-note-hint').textContent = r.ok ? '' : r.message;
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const v = inp.value.trim();
        if (!v) return;
        const r = sanitizeCopy(v);
        if (!r.ok) { $('#a-note-hint').textContent = r.message; return; }
        A.notesDraft = [...(A.notesDraft ?? A.menu.noteOptions), v];
        inp.blur();
        render();
        $('#a-note-in')?.focus();
      });
    }
  }

  const syncedText = () => '菜单已同步';

  function editPrice(it) {
    const dlg=document.createElement('dialog');
    dlg.className='price-dialog';
    dlg.innerHTML=`<form><h2>${esc(it.name)}</h2>
      <label>售价（元）<input type="number" inputmode="decimal" step=".01" min=".01" max="9999" required value="${(it.priceCents/100).toFixed(2)}"></label>
      <p role="alert"></p><div class="row"><button type="button" class="btn outline">取消</button>
      <button type="submit" class="btn primary">保存售价</button></div></form>`;
    document.body.append(dlg);
    dlg.onclose=()=>dlg.remove();
    $('button[type=button]',dlg).onclick=()=>dlg.close();
    $('form',dlg).onsubmit=async e=>{
      e.preventDefault();
      const button=$('[type=submit]',dlg);
      if(button.disabled)return;
      button.disabled=true;
      const body={price:$('input',dlg).value,expectedPriceCents:it.priceCents};
      const {ok,data}=await api('/api/menu/items/'+it.id,{method:'PATCH',body});
      button.disabled=false;
      if(ok){dlg.close();toast(it.name+' 售价已更新');}
      else $('p',dlg).textContent=data.message||'未能保存，请重试';
    };
    dlg.showModal();
    $('input',dlg).select();
  }
  document.addEventListener('focusout',()=>{if(A.pendingRender)setTimeout(render,0);});

  function openDrawer(it) {
    A.editing = it ? { ...it } : { id: null, name: '', desc: '', priceCents: null, category: 'noodle', spice: 0, signature: false, soup: false, soft: false, box: true, art: 'bowl' };
    const e = A.editing;
    const flag = (k, label) => `<button class="chip" type="button" data-act="flag" data-k="${k}" aria-pressed="${!!e[k]}">${label}</button>`;
    $('#a-drawer').innerHTML = `
      <h2>${it ? '编辑菜品' : '新增菜品'}<button class="icon-btn" data-act="close-drawer" aria-label="关闭">${ICON.close}</button></h2>
      <div class="guard-banner" id="d-guard">
        <div class="gb-head"><span>${ICON.shield}文案检查通过</span></div>
      </div>
      <div class="field" id="f-name"><label for="e-name">菜名</label><input id="e-name" maxlength="16" value="${esc(e.name)}"><div class="hint"></div></div>
      <div class="field" id="f-desc"><label for="e-desc">介绍（口味、做法、食材）</label><textarea id="e-desc" maxlength="40">${esc(e.desc)}</textarea><div class="hint"></div></div>
      <div class="field" id="f-price"><label for="e-price">价格（元）</label><input id="e-price" inputmode="decimal" value="${e.priceCents === null ? '' : formatPrice(e.priceCents).slice(1)}"><div class="hint"></div></div>
      <div class="field"><label for="e-cat">分类</label><select id="e-cat">${A.menu.categories.map((c) => `<option value="${c.id}" ${c.id === e.category ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>辣度</label><div class="seg" id="e-spice">${['不辣', '微辣', '中辣'].map((s, i) => `<button type="button" data-act="spice" data-v="${i}" aria-pressed="${e.spice === i}">${s}</button>`).join('')}</div></div>
      <div class="field"><label>特点</label><div class="flags">${flag('signature', '招牌')}${flag('soup', '带汤')}${flag('soft', '口感软')}${flag('box', '打包用餐盒')}</div></div>
      <div class="field"><label>配图</label><div class="art-pick">${ART_KINDS.filter((k) => k !== 'box').map((k) => `<button type="button" data-act="art" data-k="${k}" aria-pressed="${e.art === k}" aria-label="${k}">${dishArt(k, '配图')}</button>`).join('')}</div></div>
      <div class="field" id="f-server"><div class="hint"></div></div>
      <div style="display:flex;gap:8px;margin-top:auto">
        ${it ? `<button class="btn danger" data-act="hide" data-id="${it.id}">下架</button>` : ''}
        <span style="flex:1"></span>
        <button class="btn" data-act="close-drawer">取消</button>
        <button class="btn primary" data-act="save-item">保存</button>
      </div>`;
    const refreshGuard = () => {
      const rn = sanitizeCopy($('#e-name').value);
      const rd = sanitizeCopy($('#e-desc').value);
      $('#f-name').classList.toggle('bad', !rn.ok);
      $('#f-name .hint').textContent = rn.ok ? '' : rn.message;
      $('#f-desc').classList.toggle('bad', !rd.ok);
      $('#f-desc .hint').textContent = rd.ok ? '' : rd.message;
      const g = $('#d-guard');
      const allHits = [...rn.hits, ...rd.hits];
      g.classList.toggle('bad', allHits.length > 0);
      if (!allHits.length) {
        g.innerHTML = `<div class="gb-head"><span>${ICON.shield}文案检查通过，不含禁用词</span></div>`;
      } else {
        g.innerHTML = `<div class="gb-head"><span>${ICON.alert}请先修改下列用语</span><button class="btn sm outline" type="button" data-act="apply-clean">删去违规词</button></div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">${allHits.map((h) => `<span class="tag hot">${esc(h.label)}：${esc(h.match)}</span>`).join('')}</div>`;
      }
    };
    $('#e-name').addEventListener('input', refreshGuard);
    $('#e-desc').addEventListener('input', refreshGuard);
    refreshGuard();
    $('#a-drawer').classList.add('open');
    $('#a-mask').classList.add('open');
    setTimeout(() => $('#e-name').focus(), 220);
  }
  function closeDrawer() {
    $('#a-drawer').classList.remove('open');
    $('#a-mask').classList.remove('open');
    A.editing = null;
  }

  $('#a-body').addEventListener('submit', async (e) => {
    const form = e.target.closest('.admin-ov-form');
    if (!form) return;
    e.preventDefault();
    await submitAdminOverride(form);
  });

  onAct({
    async 'export-csv'(el) {
      el.disabled = true;
      try {
        const r = await api('/api/orders/export.csv');
        if (!r.ok) return toast(r.data.message ?? '导出失败，请重试');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(r.data);
        link.download = r.filename ?? 'orders.csv';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } finally { el.disabled = false; }
    },
    tab(el) {
      A.tab = el.dataset.t;
      document.querySelectorAll('#a-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
      if (A.tab === 'qr' && !A.lan.length && location.pathname==='/' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
        api('/api/lan').then(({ ok, data }) => {
          if (ok) {
            A.lan = data.urls ?? [];
            if (A.lan.length && /localhost|127\.0\.0\.1/.test(location.hostname)) A.base = A.lan[0];
          }
          render();
        });
      }
      if (A.tab === 'review') {
        api('/api/ai/judgements?limit=50').then(({ ok, data }) => {
          if (ok && Array.isArray(data.judgements)) {
            A.judgements = data.judgements;
            updateReviewBadge();
            render();
          }
        });
      }
      render();
    },
    'rev-filter'(el) {
      A.reviewFilter = el.dataset.f || 'all';
      render();
    },
    'toggle-adm-ov'(el) {
      const id = el.dataset.id;
      A.reviewOpenId = A.reviewOpenId === id ? null : id;
      A.reviewErr.delete(id);
      render();
    },
    'fill-ov-reason'(el) {
      const id = el.dataset.id;
      const inp = $(`#a-ov-reason-${id}`);
      if (inp) {
        inp.value = el.dataset.r || '';
        inp.focus();
      }
    },
    async 'refresh-reviews'() {
      const { ok, data } = await api('/api/ai/judgements?limit=50');
      if (ok && Array.isArray(data.judgements)) {
        A.judgements = data.judgements;
        updateReviewBadge();
        render();
        toast('已刷新忌口复核记录');
      } else {
        toast(data.message ?? '刷新失败');
      }
    },
    'apply-clean'() {
      const rn = sanitizeCopy($('#e-name').value);
      const rd = sanitizeCopy($('#e-desc').value);
      $('#e-name').value = rn.clean;
      $('#e-desc').value = rd.clean;
      $('#e-name').dispatchEvent(new Event('input'));
      $('#e-desc').dispatchEvent(new Event('input'));
      toast('已删去违规词，请补充客观口味描述后保存');
    },
    async sold(el) {
      const it = A.menu.items.find((i) => i.id === el.dataset.id);
      const next = !it.soldOut;
      el.setAttribute('aria-checked', String(next));
      const { ok, data } = await api(`/api/menu/items/${it.id}`, { method: 'PATCH', body: { soldOut: next } });
      if (ok) toast(`${it.name} ${next ? '已售罄' : '恢复供应'} · ${syncedText(data.synced)}`, { action: '撤销', onAction: () => api(`/api/menu/items/${it.id}`, { method: 'PATCH', body: { soldOut: !next } }) });
      else { el.setAttribute('aria-checked', String(!next)); toast(data.message ?? '没改成功'); }
    },
    'price-open'(el){editPrice(A.menu.items.find(i=>i.id===el.dataset.id));},
    edit(el) { openDrawer(A.menu.items.find((i) => i.id === el.dataset.id)); },
    new() { openDrawer(null); },
    'close-drawer'() { closeDrawer(); },
    flag(el) {
      const k = el.dataset.k;
      A.editing[k] = !A.editing[k];
      el.setAttribute('aria-pressed', String(A.editing[k]));
    },
    spice(el) {
      A.editing.spice = Number(el.dataset.v);
      document.querySelectorAll('#e-spice button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    },
    art(el) {
      A.editing.art = el.dataset.k;
      document.querySelectorAll('.art-pick button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    },
    async 'save-item'(el) {
      const e = A.editing;
      const body = {
        name: $('#e-name').value, desc: $('#e-desc').value, price: $('#e-price').value, category: $('#e-cat').value,
        spice: e.spice, signature: !!e.signature, soup: !!e.soup, soft: !!e.soft, box: !!e.box, art: e.art,
      };
      el.disabled = true;
      if(e.id)body.expectedPriceCents=e.priceCents;
      const { ok, data } = e.id
        ? await api(`/api/menu/items/${e.id}`, { method: 'PATCH', body })
        : await api('/api/menu/items', { method: 'POST', body });
      el.disabled = false;
      if (ok) {
        closeDrawer();
        toast(`${data.item.name} 已保存 · ${syncedText(data.synced)}`);
        return;
      }
      document.querySelectorAll('#a-drawer .field').forEach((f) => { if (f.id !== 'f-name' && f.id !== 'f-desc') f.classList.remove('bad'); });
      const fid = data.field === 'name' ? '#f-name' : data.field === 'desc' ? '#f-desc' : data.error === 'BAD_PRICE' ? '#f-price' : '#f-server';
      $(fid).classList.add('bad');
      $(`${fid} .hint`).textContent = data.message ?? '没保存成功';
    },
    async hide(el) {
      const it = A.menu.items.find((i) => i.id === el.dataset.id);
      if (!confirm(`下架「${it.name}」？顾客端会立刻看不到这道菜。`)) return;
      const { ok, data } = await api(`/api/menu/items/${it.id}`, { method: 'PATCH', body: { hidden: true } });
      if (ok) {
        closeDrawer();
        toast(`${it.name} 已下架`, { action: '撤销', onAction: () => api(`/api/menu/items/${it.id}`, { method: 'PATCH', body: { hidden: false } }) });
      } else toast(data.message ?? '没下架成功');
    },
    async reset() {
      if (!confirm('恢复成示例菜单？店里改过的价格、售罄和新增菜品都会还原。')) return;
      const { ok, data } = await api('/api/menu/reset', { method: 'POST' });
      toast(ok ? '已恢复示例菜单' : data.message ?? '没恢复成功');
    },
    'rm-note'(el) {
      const list = [...(A.notesDraft ?? A.menu.noteOptions)];
      list.splice(Number(el.dataset.i), 1);
      A.notesDraft = list;
      render();
    },
    async 'save-notes'() {
      const { ok, data } = await api('/api/menu/note-options', { method: 'PUT', body: { noteOptions: A.notesDraft } });
      if (ok) {
        A.notesDraft = null;
        toast(`口味备注已保存 · ${syncedText(data.synced)}`);
      } else {
        render();
        $('#a-note-hint').textContent = data.message;
      }
    },
    'print-qr'() {
      const page=$('#a-qr').cloneNode(true);
      page.removeAttribute('id');page.classList.add('qr-print');
      document.body.append(page);
      printEl(page,'size: A4; margin: 10mm',()=>page.remove());
    },
  });

  $('#approve-orders').addEventListener('change',async e=>{
    const box=e.currentTarget;box.disabled=true;
    const {ok,data}=await api('/api/settings/approval',{method:'POST',body:{requiresApproval:box.checked}});
    if(!ok){box.checked=!box.checked;toast(data.message||'未能更新接单方式');}
    box.disabled=false;
  });
  connect('admin', {
    state(ok) { $('#a-conn').innerHTML = ok ? '<span class="dot on"></span>实时同步' : '<span class="dot off"></span>重连中'; },
    hello(d) {
      A.menu = d.menu;
      A.dayStart = d.dayStart;
      $('#approve-orders').checked=!!d.requiresApproval;
      A.orders = d.orders.filter(o => !o.demo && o.createdAt >= A.dayStart);
      if (Array.isArray(d.judgements)) A.judgements = d.judgements;
      updateReviewBadge();
      render();
    },
    menu(d) { A.menu = d.menu; render(); },
    judgement(d) {
      const j = d?.judgement;
      if (!j) return;
      const idx = A.judgements.findIndex((x) => x.id === j.id);
      if (idx >= 0) A.judgements[idx] = j;
      else A.judgements.unshift(j);
      updateReviewBadge();
      if (d.kind === 'new' && j.needs_human_review && !j.overridden) {
        const where = j.mode === 'takeaway' ? '打包自提' : j.table ? `${j.table}号桌` : '顾客';
        toast(`${where} 触发忌口复核，请值班店长核对原料`);
      }
      if (A.tab === 'review') render();
    },
    order(d) {
      if (d.order.createdAt < A.dayStart) return;
      const i = A.orders.findIndex((o) => o.id === d.order.id);
      if (i >= 0) A.orders[i] = d.order;
      else A.orders.push(d.order);
      if (A.tab === 'orders') render();
      else kpis();
    },
    orders_sync(d) {
      if (d.menu) A.menu = d.menu;
      A.dayStart = d.dayStart;
      $('#approve-orders').checked=!!d.requiresApproval;
      A.orders = d.orders.filter(o => !o.demo && o.createdAt >= A.dayStart);
      if (Array.isArray(d.judgements)) A.judgements = d.judgements;
      updateReviewBadge();
      closeDrawer();
      render();
    },
  });
}

/* ---------------- 路由 ---------------- */
if (VIEW === 'customer') customerView();
else if (VIEW === 'kitchen') kitchenView();
else if (VIEW === 'admin') adminView();
else stageView();

// 在没有主站语音服务的独立视图，使用同站展览资料和设备语音。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (window.__SAIG_AI_CHAT_MOUNTED__ || window.SAIG_CHAT_PROFILES) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
