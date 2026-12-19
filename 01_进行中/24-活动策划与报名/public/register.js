const $ = (id) => document.getElementById(id);

// 兼容任意子路径部署（如 /saig26/run/24/~room/register/<id>）：取路径中最后一个 register 段后面的 ID
function getActivityIdFromPath() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  const idx = parts.lastIndexOf('register');
  if (idx !== -1 && parts[idx + 1]) {
    return decodeURIComponent(parts[idx + 1]);
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('activityId') || '';
}

// 应用根目录：用完整地址字符串截到 /register/ 之前，不依赖 pathname 改写，网关子路径下接口同样可达
function getAppRoot() {
  const href = String(window.location.href).replace(/[?#].*$/, '');
  // 只从末尾移去活动路由，保留代理已注入的房间前缀。
  const route = /^(.*\/)register\/[^/]+\/?$/.exec(href);
  if (route) return route[1];
  return href.slice(0, href.lastIndexOf('/') + 1);
}

const ICONS = {
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.8c1.6.6 2.7 2.1 3 4.7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
};

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setMetaLine(id, iconName, text) {
  $(id).innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[iconName]}</svg><span>${esc(text)}</span>`;
}

const activityId = getActivityIdFromPath();
const APP_ROOT = getAppRoot();
const apiUrl = (p) => `${APP_ROOT}${p.replace(/^\/+/, '')}`;
const searchParams = new URLSearchParams(window.location.search);

let activeTicketCode = '';
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
let submissionKey=token();
const form=$('h5Form');
form.addEventListener('input',()=>submissionKey=token());
$('savePass').addEventListener('click',()=>window.print());
$('copyPass').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(location.href);$('ticketSync').textContent='票页链接已复制。仅限本人使用，请勿转发。'}
  catch{$('ticketSync').textContent='请复制浏览器地址栏中的票页链接，仅限本人使用。'}
});
window.addEventListener('pagehide',()=>clearInterval(ticketPollTimer));
window.addEventListener('pageshow',e=>{if(e.persisted&&activeTicketCode){pollTicketStatus();ticketPollTimer=setInterval(pollTicketStatus,2500)}});
function unavailable(text){
  $('h5Title').textContent='暂时无法报名';
  $('h5Meta').hidden=true;
  $('h5Highlights').hidden=true;
  $('h5Retry').hidden=false;
  $('h5Retry').onclick=()=>location.reload();
  form.hidden=true;showError(text);
}

let ticketPollTimer = null;

// 仅主办方预览参数 ?preview=1 时显露返回工作台入口，普通市民扫码访问完全不可见
if (searchParams.get('preview') === '1') {
  const backWrap = $('h5BackWrap');
  const backLink = document.querySelector('.host-back-link');
  if (backWrap) backWrap.hidden = false;
  if (backLink) backLink.hidden = false;
}

if (searchParams.get('embed') === '1') {
  document.body.classList.add('is-embed');
}

function showError(msg) {
  const el = $('h5Error');
  el.textContent = msg;
  el.style.display = 'block';
}

function clearError() {
  $('h5Error').style.display = 'none';
}

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
  return d.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
}

function renderTicketState(ticket, reminders = []) {
  if (!ticket) return;
  const card = $('ticketCard');
  const badge = $('ticketStatusBadge');
  const timeEl = $('ticketCheckInTime');
  const footEl = $('ticketFoot');

  $('ticketCode').textContent = ticket.ticketCode;
  $('ticketMeta').textContent = `${ticket.name} ｜ ${ticket.contactMasked}`;

  const qrEl = $('ticketQrImg');
  const nextQrPath = apiUrl(`api/activities/${encodeURIComponent(activityId)}/ticket-qr/${encodeURIComponent(ticket.ticketCode)}.svg`);
  if (qrEl && qrEl.dataset.code !== ticket.ticketCode) {
    qrEl.dataset.code = ticket.ticketCode;
    qrEl.src = nextQrPath;
  }

  if (ticket.checkedIn) {
    card.classList.add('is-checked-in');
    const modeLabel = ticket.checkInType === 'late' ? '已核销入场（补录）' : '已核销入场';
    badge.className = 'ticket-status-pill is-verified';
    badge.innerHTML = `<svg class="ico ico-sm" viewBox="0 0 24 24" aria-hidden="true">${ICONS.check}</svg><span>${modeLabel}</span>`;
    timeEl.style.display = 'block';
    timeEl.textContent = ticket.checkedInAt ? `核销时间：${formatDateTime(ticket.checkedInAt)}` : '现场核销已确认';
    footEl.textContent = '已完成现场核验入场，祝您活动体验愉快！';
  } else {
    card.classList.remove('is-checked-in');
    badge.className = 'ticket-status-pill';
    badge.textContent = '报名成功 · 待到场核销';
    timeEl.style.display = 'none';
    footEl.textContent = '请向现场工作人员出示此电子票二维码或凭证号核销入场。本报名记录仅限当前活动使用。';
  }

  const box = $('ticketRemindersBox');
  const listEl = $('ticketRemindersList');
  if (Array.isArray(reminders) && reminders.length > 0) {
    box.style.display = 'block';
    listEl.innerHTML = reminders
      .slice(0, 3)
      .map(
        (rm) => `
        <div class="ticket-reminder-item">
          <div class="ticket-reminder-meta">
            <strong>${esc(rm.timingLabel || '行前提醒')}</strong>
            <span>${esc(formatDateTime(rm.sentAt))}</span>
          </div>
          <div class="ticket-reminder-msg">${esc(rm.message)}</div>
        </div>`
      )
      .join('');
  } else {
    box.style.display = 'none';
    listEl.innerHTML = '';
  }
}

async function pollTicketStatus() {
  if (!activityId || !activeTicketCode) return;
  try {
    const res = await fetch(
      apiUrl(`api/public/activities/${encodeURIComponent(activityId)}/ticket/${encodeURIComponent(activeTicketCode)}`)
    );
    if(!res.ok){$('ticketSync').textContent='票面状态暂时无法更新，请出示原票并联系主办方核对。';return}
    if($('ticketSync').textContent.includes('暂时无法'))$('ticketSync').textContent='已同步本场电子票。仅限本人使用。';
    const data = await res.json().catch(() => ({}));
    if (data.ok && data.ticket) {
      renderTicketState(data.ticket, data.reminders || []);
    }
  } catch {
    $('ticketSync').textContent='票面状态暂时无法更新，已保留上次的记录。';
  }
}

function startTicketPolling(ticket, reminders = []) {
  activeTicketCode = ticket.ticketCode;
  const next=new URL(location.href);next.searchParams.set('ticket',activeTicketCode);
  history.replaceState({},'',next);
  $('h5Highlights').hidden=true;
  $('invitationArt').hidden=true;
  form.reset();
  $('h5Form').style.display = 'none';
  $('h5Success').style.display = 'block';
  renderTicketState(ticket, reminders);
  if (ticketPollTimer) clearInterval(ticketPollTimer);
  ticketPollTimer = setInterval(pollTicketStatus, 2500);
}

async function loadPublicActivity() {
  if (!activityId) {
    unavailable('缺少活动标识，请从活动海报或通知链接进入。');
    $('h5Form').style.display = 'none';
    return;
  }

  const isSilentCount = searchParams.get('embed') === '1' || searchParams.get('preview') === '1' || Boolean(searchParams.get('ticket'));
  const res = await fetch(
    apiUrl(`api/public/activities/${encodeURIComponent(activityId)}${isSilentCount ? '?count=0&preview=1' : ''}`)
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.activity) {
    unavailable(data.error || '活动不存在或已结束。');
    $('h5Form').style.display = 'none';
    return;
  }

  const a = data.activity;
  const image=({magazine:'24-salon-lhuangpi',market:'24-riverfront-market',exhibition:'24-bayi-study'})[a.posterStyle];
  if(image){$('eventPicture').src=apiUrl(a.artUrl||'art/'+image+'.jpg');$('invitationArt').hidden=false}
  if(a.sample||searchParams.get('preview')==='1'||searchParams.get('embed')==='1'){
    $('entryNote').hidden=false;
    $('entryNote').textContent=a.sample?'样例活动 · 请使用示例信息体验报名。':'主办方预览 · 正式开放前不接受报名。';
    $('regVirtualFlag').checked=!!a.sample;
  }
  document.title = `${a.title} - 活动报名`;
  $('h5Host').textContent = `${a.host} · 活动报名通道`;
  $('h5Title').textContent = a.title;
  $('h5Subtitle').textContent = a.subtitle || '';
  setMetaLine('h5Date', 'calendar', a.dateText);
  setMetaLine('h5Location', 'pin', a.location);
  setMetaLine(
    'h5Slots',
    'users',
    a.remainingSlots > 0
      ? `剩余 ${a.remainingSlots} 席 · 已报名 ${a.registeredCount} / ${a.capacity}`
      : `名额已满 · ${a.registeredCount} / ${a.capacity}`
  );
  $('h5PrivacyNotice').textContent = a.privacyNotice;

  if (Array.isArray(a.highlights) && a.highlights.length > 0) {
    $('h5Highlights').innerHTML = a.highlights
      .slice(0, 2)
      .map((h) => `<div>${esc(h)}</div>`)
      .join('');
  }

  const ticketParam = searchParams.get('ticket');
  if (ticketParam) {
    const tRes = await fetch(
      apiUrl(`api/public/activities/${encodeURIComponent(activityId)}/ticket/${encodeURIComponent(ticketParam)}`)
    );
    const tData = await tRes.json().catch(() => ({}));
    if (tRes.ok && tData.ticket) {
      startTicketPolling(tData.ticket, tData.reminders || []);
      return;
    }
  }

  if(ticketParam){form.hidden=true;showError('本场没有该电子票，请核对原票页链接或向主办方确认。');return}
  if (searchParams.get('preview')==='1'||searchParams.get('embed')==='1'){
    $('entryNote').textContent=a.sample?'样例预览 · 使用示例资料体验报名。':a.accepting?'主办方预览 · 如需报名，请使用正式报名页。':'主办方预览 · 正式开放前不接受报名。';
  }
  if (!a.accepting) {
    $('btnSubmitReg').disabled = true;
    $('btnSubmitReg').textContent = a.remainingSlots<=0?'本活动名额已满':'当前未开放报名';
    form.querySelectorAll('input').forEach(input=>input.disabled=true);
  }
}

$('h5Form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  if($('btnSubmitReg').disabled)return;
  const contact = $('regContact').value.normalize('NFKC').trim();
  if(!/^\+?[\d ()-]{6,25}$/.test(contact) || contact.replace(/\D/g,'').length<6){
    showError('请核对联系电话，填写至少六位数字。');return;
  }
  if (!$('regConsent').checked) {
    showError('请先勾选「仅授权用于本次活动通知」，确认后方可提交报名。');
    return;
  }

  const btn = $('btnSubmitReg');
  btn.disabled = true;
  btn.textContent = '提交中...';

  try {
    const flagEl = $('regVirtualFlag');
    const res = await fetch(apiUrl(`api/public/activities/${encodeURIComponent(activityId)}/register`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json','X-Saig-Role':'visitor','Idempotency-Key':submissionKey },
      body: JSON.stringify({
        name: $('regName').value.trim(),
        contact,
        note: $('regNote').value.trim(),
        isVirtualParticipant: Boolean(flagEl && flagEl.checked),
        consentCurrentActivityOnly: $('regConsent').checked
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(data.error || '报名提交失败，请检查填写内容。');
      btn.disabled = false;
      btn.textContent = '提交本次活动报名';
      return;
    }

    const r = data.registration;
    setMetaLine(
      'h5Slots',
      'users',
      data.remainingSlots > 0
        ? `剩余 ${data.remainingSlots} 席`
        : '名额已满'
    );
    startTicketPolling(r, []);
    pollTicketStatus();
  } catch {
    showError('网络异常，请稍后重试。');
    btn.disabled = false;
    btn.textContent = '提交本次活动报名';
  }
});

loadPublicActivity().catch(()=>unavailable('暂时无法载入活动，请刷新重试。'));

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
