// 巴公房子 · 双语礼宾官 —— 三端共享的 DOM 与展示工具（纯本地，零外链）
import { PRIVACY_ALERT } from './lib/privacy.mjs';

export const byId = (id) => document.getElementById(id);

export const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

export function formatRichText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

export const statusText = {
  pending: '待接单 · Pending',
  processing: '处理中 · In progress',
  assigned: '处理中 · In progress',
  replied: '已回复 · Replied',
  resolved: '已办结 · Resolved',
};

export const statusStep = { pending: 1, processing: 2, assigned: 2, replied: 3, resolved: 4 };
export const STATUS_ORDER = ['pending', 'processing', 'replied', 'resolved'];

const TICKET_LEVELS = {
  emergency: ['l1', 'P1', '紧急', 'Urgent'],
  maintenance: ['l2', 'P2', '维修', 'Maintenance'],
  complaint: ['l2', 'P2', '投诉', 'Complaint'],
  housekeeping: ['l3', 'P3', '客房', 'Housekeeping'],
  out_of_kb: ['l3', 'P3', '人工核实', 'Verify'],
  general: ['l3', 'P3', '常规', 'General'],
};

export function levelChip(category, en = false, priority = null) {
  if (priority === 'P1') return `<span class="level-chip l1">${en ? 'Urgent' : '紧急'}</span>`;
  if (priority === 'P2') {
    const [, , zh, enLabel] = TICKET_LEVELS[category] || ['l2', 'P2', '前台跟进', 'Front desk'];
    return `<span class="level-chip l2">${en ? enLabel : zh}</span>`;
  }
  const [cls, , zh, enLabel] = TICKET_LEVELS[category] || TICKET_LEVELS.general;
  return `<span class="level-chip ${cls}">${en ? enLabel : zh}</span>`;
}

// Retain the key only until the server acknowledges this exact submission.
export function retryKey() {
  let value, key;
  return {
    issue(body) {
      const next=JSON.stringify(body);
      if (!key || value!==next) {
        value=next;
        key=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
      }
      return key;
    },
    clear() { value=key=undefined; }
  };
}
export function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

// ---------- 模态层（自绘，Esc / 背板点击关闭，焦点回收） ----------
let lastFocus = null;

export function openModal(el, focusSel) {
  if (!el) return;
  lastFocus = document.activeElement;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
  const target = focusSel ? el.querySelector(focusSel) : el.querySelector('button, input, textarea, a[href]');
  requestAnimationFrame(() => { if(el.classList.contains('open')) target?.focus?.(); });
}

export function closeModal(el) {
  if (!el || !el.classList.contains('open')) return;
  el.classList.remove('open');
  try { lastFocus?.focus?.(); } catch {}
  el.setAttribute('aria-hidden', 'true');
}

export function wireModalDismiss() {
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(backdrop); });
    backdrop.querySelectorAll('[data-close]').forEach((btn) =>
      btn.addEventListener('click', () => closeModal(backdrop)));
  });
  document.addEventListener('keydown', (e) => {
    const active = document.querySelector('.modal-backdrop.open');
    if (!active) return;
    if (e.key === 'Escape') return closeModal(active);
    if (e.key !== 'Tab') return;
    const items = [...active.querySelectorAll('button:enabled, input:enabled, textarea:enabled, a[href]')]
      .filter(el => el.getClientRects().length);
    if (!items.length) return;
    if (!active.contains(document.activeElement) ||
        document.activeElement === (e.shiftKey ? items[0] : items.at(-1))) {
      e.preventDefault();
      (e.shiftKey ? items.at(-1) : items[0]).focus();
    }
  });
}

export function openPrivacyModal() {
  byId('privacyAlertZh').textContent = PRIVACY_ALERT.zh;
  byId('privacyAlertEn').textContent = PRIVACY_ALERT.en;
  openModal(byId('privacyModal'), '#btnAckPrivacy');
}

// 轻提示：替代 alert()，不打断操作
let toastTimer = 0;
export function toast(message, tone = 'info') {
  let el = byId('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.dataset.tone = tone;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

export function notifyParentSync() {
  if (window.parent && window.parent !== window) {
    try { window.parent.postMessage({ type: 'saig:tickets-changed' }, location.origin); } catch {}
  }
}

export function onRefreshMessage(fn) {
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.data?.type === 'saig:refresh') fn();
  });
}
