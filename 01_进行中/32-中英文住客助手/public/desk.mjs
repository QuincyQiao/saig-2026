// 巴公房子 · 双语礼宾官 —— 一楼前台工单台（/?role=desk）
import { inspectPrivacyText, inspectPrivacyPayload, privacyVerdict } from './lib/privacy.mjs';
import {
  byId, escapeHtml, icon, retryKey, statusText, levelChip, formatTime,
  openPrivacyModal, toast, notifyParentSync, onRefreshMessage,
} from './ui.mjs';

const PRESET_REPLIES = [
  { label: '确认位置', text: '您好，请告诉我们您所在的房间号或公共区域，方便同事找到您。 / Could you tell us your room number or where you are in the hotel so our team can find you?' },
  { label: '延迟退房', text: '请问您希望几点退房？我们会核对房态及费用后回复您。 / What time would you like to check out? We’ll check availability and let you know about any charges.' },
  { label: '加送毛巾', text: '您好，需要几条毛巾？如不方便现在送到，请告诉我们合适的时间。 / How many towels would you like? Let us know if you’d prefer a later delivery.' },
  { label: '请持原件到前台', text: '请携带本人有效身份证或护照原件前往一楼前台当面核验办理。 / Please show your original ID or passport at the 1F Front Desk.' },
];

const terms = {
  DISPATCH_FRONT_DESK:'前台跟进',DISPATCH_URGENT:'紧急分派',AUTO_ANSWER:'自助答复',REDLINE_BLOCKED:'隐私拦截',
  general:'一般服务',maintenance:'设施维修',medical:'紧急救助',emergency:'紧急求助',housekeeping:'客房服务',
  complaint:'投诉处理',safety:'安全保障',out_of_kb:'人工核实',unverified:'有待核实',urgent:'紧急',desk:'前台',staff:'值班人员',guest:'住客',
  P1:'紧急',P2:'常规',P3:'一般'
};
function roomLabel(value) {
  return !value || /^(?:Lobby \/ Unspecified|大堂\/未填房号)$/.test(value)
    ? '未填房号' : window.SaigDialog.plain(value);
}
function display(s) {
  if (Object.hasOwn(terms,s)) return terms[s];
  return window.SaigDialog.plain(String(s ?? '').replace(/\b(?:[A-Z]+_)+[A-Z]+\b/g,x=>Object.hasOwn(terms,x)?terms[x]:x));
}
export function initDesk() {
  let isDemo = false, locked=false, signedIn=false;
  const request=retryKey();
  let deskKey = '';
  let ticketsCache = [];
  let selectedId = '';
  let activeFilter = 'open';
  let lastDetailKey = '';

  function deskHeaders() {
    return isDemo ? { 'X-Desk-Role': '1' } : (deskKey ? { Authorization: 'Bearer ' + deskKey } : {});
  }

  async function getStaffKey() {
    const dialog = byId('deskLogin');
    const secret = byId('deskSecret');
    dialog.returnValue = '';
    dialog.showModal();
    await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
    const key = dialog.returnValue === 'login' ? secret.value.trim() : '';
    secret.value = '';
    return key;
  }

  // ---------------- AI 意图分派裁决卡 ----------------
  function showVerdictPanel(v) {
    const triageEl = byId('aiTriage');
    triageEl.dataset.level = v.blocked ? 'blocked' : v.ticket_priority || 'auto';
    byId('judgeHint').hidden = true;
    byId('judgeResult').hidden = false;

    byId('judgeSummary').textContent = display(v.verdict_label || '服务分派');
    byId('judgePrivacy').textContent = v.blocked ? '证件信息 · 未保存' : '隐私检查通过';
    byId('judgePrivacy').dataset.ok = v.blocked ? '0' : '1';

    const conf = !v.overridden && !v.blocked && v.confidence_available===true && Number.isFinite(v.confidence)
      && v.confidence>=0 && v.confidence<=1 ? v.confidence : null;
    const confWrap = byId('judgeConf');
    confWrap.hidden = conf == null;
    if (conf != null) {
      confWrap.querySelector('.conf-fill').style.setProperty('--conf', String(conf));
      confWrap.querySelector('.conf-val').textContent = Math.round(conf * 100) + '%';
    }

    const statusLabel = v.overridden ? '人工已覆写 · 留痕'
      : v.ticket ? statusText[v.ticket.status].split(' · ')[0]
      : v.blocked ? '请线下核验'
      : v.ticket_priority ? '预判建议' : '自助可答';
    byId('judgeRoute').innerHTML = [
      v.ticket_priority ? levelChip(v.category, false, v.ticket_priority) : '',
      v.assigned_team ? `<span class="route-chip">${icon('user', 'ic-xs')}${escapeHtml(v.assigned_team)}</span>` : '',
      v.sla ? `<span class="route-chip">${icon('clock', 'ic-xs')}${escapeHtml(v.sla)}</span>` : '',
      `<span class="route-chip state">${escapeHtml(statusLabel)}</span>`,
    ].join('');
    byId('judgeAction').textContent = display(v.suggested_action);
    byId('judgeReasons').textContent = display(v.reasoning);

    const ev = byId('judgeEvidence');
    ev.replaceChildren();
    for (const item of (Array.isArray(v.evidence) ? v.evidence : []).slice(0, 6)) {
      const chip = document.createElement('span');
      chip.className = 'evidence-chip';
      chip.textContent = display(item);
      ev.append(chip);
    }

    byId('judgeModel').textContent=v.overridden?'已登记改级记录':'';
    const overrideBtn = byId('btnOverride');
    const target = v.ticket || ticketsCache.find((t) => t.id === selectedId);
    if (target && target.status !== 'resolved' && !v.blocked) {
      const nextPri = target.ticket_priority === 'P2' ? '紧急' : '常规';
      overrideBtn.hidden = false;
      overrideBtn.innerHTML = `${icon('arrow', 'ic-xs')}<span>改为${nextPri}服务</span>`;
      overrideBtn.title = `调整服务等级并记录 → ${nextPri}`;
      overrideBtn.onclick = () => overrideTicket(target, overrideBtn);
    } else {
      overrideBtn.hidden = true;
    }
  }

  function verdictFromTicket(t) {
    const overrides = t.overrides || [];
    return {
      verdict_label: t.ticket_priority === 'P1' ? '紧急分派 · Urgent' : '前台协助 · Reception',
      confidence: t.confidence, confidence_available: !overrides.length && t.confidence_available===true,
      blocked: false,
      category: t.category,
      ticket_priority: t.ticket_priority,
      assigned_team: t.assigned_team,
      sla: t.sla,
      decision: t.decision,
      model_source: t.model_source || 'local-reasoning-engine',
      suggested_action: t.status === 'resolved' ? '工单已办结，回复与改级记录可在此查阅。'
        : t.status === 'replied' ? '已回复住客。确认服务完成后再办结。'
        : t.status === 'processing' ? '已接单，请告知住客当前安排。'
        : t.ticket_priority === 'P1'
        ? '请立即接单，安排值班工程或礼宾前往现场。 / Dispatch on-site staff immediately.'
        : '按常规服务标准接单并回复住客。 / Accept and reply to the guest.',
      reasoning: overrides.length
        ? `已由前台人工改级 ${overrides.map((o) => `${o.from} → ${o.to}`).join('，')}，以人工结论为准。`
        : t.needs_human_review ? '请前台核实未确认的事项。' : '依据住客原话、诉求类别与隐私检查生成分派。',
      evidence: [t.category || 'general', roomLabel(t.room), t.lang === 'en' ? 'English' : '中文'],
      overridden: overrides.length > 0,
      ticket: t,
    };
  }

  // ---------------- 工单列表 ----------------
  function sortTickets(list) {
    const weight = (t) => (t.status === 'resolved' ? 3 : t.ticket_priority === 'P1' ? 0 : t.ticket_priority === 'P2' ? 1 : 2);
    return list.slice().sort((a, b) => (weight(a) - weight(b)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  function renderCounts() {
    const count = (fn) => ticketsCache.filter(fn).length;
    const pending = count((t) => t.status === 'pending');
    const p1 = count((t) => t.ticket_priority === 'P1' && t.status !== 'resolved');
    const set = (id, n) => { const el = byId(id); if (el) el.textContent = String(n); };
    set('deskPendingBadge', pending);
    byId('deskPendingBadge').classList.toggle('zero', pending === 0);
    set('cntOpen', count((t) => t.status !== 'resolved'));
    set('cntP1', p1);
    set('cntResolved', count((t) => t.status === 'resolved'));
    set('cntAll', ticketsCache.length);
    byId('deskTotalPill').textContent = `${ticketsCache.length} 单`;
    const banner = byId('deskUrgentBanner');
    banner.hidden = p1 === 0;
    if (p1) byId('deskUrgentText').textContent = `${p1} 条紧急工单待优先处置 · 请立即核查并联系现场`;
  }

  function renderDeskQueue() {
    const queueEl = byId('deskTicketList');
    const sorted = sortTickets(ticketsCache);
    const filtered = sorted.filter((t) => {
      if (activeFilter === 'open') return t.status !== 'resolved';
      if (activeFilter === 'p1') return t.ticket_priority === 'P1' && t.status !== 'resolved';
      if (activeFilter === 'resolved') return t.status === 'resolved';
      return true;
    });
    renderCounts();
    if (!selectedId || !filtered.some(t=>t.id===selectedId)) selectedId=filtered[0]?.id || '';

    if (!filtered.length) {
      queueEl.innerHTML = `<div class="empty-state">${icon('ticket')}<p>${ticketsCache.length ? '此筛选下暂无工单' : '暂无住客呼叫'}</p><span>${ticketsCache.length ? 'No requests in this view' : '收到住客请求后，可在这里接单、回复和办结。'}</span></div>`;
      return;
    }
    queueEl.replaceChildren();
    for (const t of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'desk-ticket-item' + (t.id === selectedId ? ' selected' : '');
      btn.dataset.id = t.id;
      btn.dataset.status = t.status;
      btn.dataset.level = t.ticket_priority || '';
      btn.setAttribute('aria-pressed', String(t.id === selectedId));
      btn.innerHTML = `
        <div class="desk-item-top">
          <span class="desk-item-left">${levelChip(t.category, false, t.ticket_priority)}<span class="ticket-id mono">${escapeHtml(t.id)}</span></span>
          <span class="ticket-status" data-status="${escapeHtml(t.status)}">${statusText[t.status]}</span>
        </div>
        <div class="desk-item-note">${escapeHtml(window.SaigDialog.plain(t.guestNote))}</div>
        <div class="desk-item-meta">
          <span>${icon('door', 'ic-xs')}${escapeHtml(roomLabel(t.room))}</span>
          <span>${icon('globe', 'ic-xs')}${t.lang === 'en' ? '英语' : '中文'}</span>
          <span class="mono">${escapeHtml(formatTime(t.createdAt))}</span>
        </div>`;
      btn.addEventListener('click', () => {
        selectedId = t.id;
        lastDetailKey = '';
        renderDeskQueue();
        renderDeskDetail();
      });
      queueEl.appendChild(btn);
    }
  }

  function renderDeskDetail() {
    const t = ticketsCache.find((item) => item.id === selectedId);
    const detailBox = byId('deskTicketDetail');
    const emptyBox = byId('deskEmptyDetail');
    const replyArea = byId('deskReplyArea');

    if (!t) {
      detailBox.hidden = true;
      replyArea.hidden = true;
      emptyBox.hidden = false;
      byId('deskDetailTitle').textContent = '工单详情';
      byId('deskDetailStatus').innerHTML = '';
      byId('btnOverride').hidden = true;
      byId('judgeResult').hidden=true;
      byId('judgeHint').hidden=false;
      for(const id of ['deskDetailMeta','deskDetailRoute','deskDetailNote','deskDetailCtx','deskDetailAudits','deskDetailReplies','judgeSummary','judgeEvidence','judgeReasons']) byId(id).replaceChildren();
      byId('deskReplyInput').value='';
      lastDetailKey = '';
      return;
    }
    byId('btnDeskAccept').disabled = t.status !== 'pending';
    byId('btnDeskResolve').disabled = t.status !== 'replied';
    // 轮询数据未变化时不重绘，避免打断前台正在输入的回复。
    const key = t.id + '|' + t.updatedAt + '|' + t.status;
    if (key === lastDetailKey) return;
    const switched = !lastDetailKey.startsWith(t.id + '|');
    lastDetailKey = key;

    emptyBox.hidden = true;
    detailBox.hidden = false;
    byId('deskDetailTitle').textContent = `工单 ${t.id}`;
    byId('deskDetailStatus').innerHTML = `<span class="ticket-status" data-status="${escapeHtml(t.status)}">${statusText[t.status]}</span>`;
    byId('deskDetailMeta').innerHTML = `
      <span>${levelChip(t.category, false, t.ticket_priority)}</span>
      <span>${icon('door', 'ic-xs')}${escapeHtml(roomLabel(t.room))}</span>
      <span>${icon('globe', 'ic-xs')}${t.lang === 'en' ? 'English' : '中文'}</span>
      <span class="mono">${icon('clock', 'ic-xs')}${escapeHtml(new Date(t.createdAt).toLocaleDateString('zh-CN')+' '+formatTime(t.createdAt))}</span>`;
    const routeEl = byId('deskDetailRoute');
    routeEl.textContent = [t.assigned_team, t.sla].filter(Boolean).join(' · ');
    routeEl.classList.toggle('urgent', t.ticket_priority === 'P1');
    byId('deskDetailNote').textContent = window.SaigDialog.plain(t.guestNote);
    byId('deskDetailCtx').innerHTML = t.contextSummary
      ? `<div class="ticket-ctx"><b>本次事项</b>${escapeHtml(window.SaigDialog.plain(t.contextSummary))}</div>` : '';
    byId('deskDetailAudits').innerHTML = (t.overrides || [])
      .map((a) => `<div class="ticket-ctx audit"><b>改级留痕</b>${escapeHtml(`${display(a.from)} → ${display(a.to)} · ${display(a.actor)} · ${new Date(a.at).toLocaleString('zh-CN', { hour12: false })}`)}</div>`)
      .join('');
    byId('deskDetailReplies').innerHTML = (t.replies || [])
      .map((r) => `<div class="ticket-ctx reply">${icon('check', 'ic-xs')}<b>${escapeHtml(window.SaigDialog.plain(r.staffName))}</b>${escapeHtml(window.SaigDialog.plain(r.content))}</div>`)
      .join('');

    showVerdictPanel(verdictFromTicket(t));

    const done = t.status === 'resolved';
    replyArea.hidden = done;
    if (!done) {
      const input = byId('deskReplyInput');
      if (switched || !input.value.trim()) {
        input.value = t.lang === 'en'
          ? 'Thank you. We’ve received your request at reception and will follow up here.'
          : '您好，一楼前台已收到您的需求，我们会在这里回复您。';
      }
    }
  }

  async function overrideTicket(ticket, button) {
    const decision = ticket.ticket_priority === 'P2' ? 'DISPATCH_URGENT' : 'DISPATCH_FRONT_DESK';
    button.disabled = true;
    try {
      const res = await fetch('./api/ai/judge/override', {
        method: 'POST',
        headers: { ...deskHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket_id: ticket.id, decision }),
      });
      const data = await res.json();
      if (data.blocked) return openPrivacyModal();
      if (!data.ok) throw Error();
      toast(`已改为${display(data.ticket?.ticket_priority)}服务并记录`, 'ok');
      notifyParentSync();
      await refreshDeskTickets();
    } catch {
      toast('覆写未成功，请核对权限与工单状态', 'warn');
    } finally {
      button.disabled = false;
    }
  }

  async function performDeskAction(action) {
    const t = ticketsCache.find((item) => item.id === selectedId);
    if (!t) return;
    const textarea = byId('deskReplyInput');
    const body = action === 'reply' ? { reply: textarea.value.trim() } : {};
    if (action === 'reply' && !body.reply) return textarea.focus();
    if (inspectPrivacyPayload(body, true).blocked) {
      textarea.value = '';
      return openPrivacyModal();
    }
    const btn = byId({ accept: 'btnDeskAccept', reply: 'btnDeskReply', resolve: 'btnDeskResolve' }[action]);
    btn.disabled = true;
    try {
      const res = await fetch('./api/handoff/' + t.id + '/' + action, {
        method: 'POST',
        headers: { ...deskHeaders(), 'Content-Type': 'application/json','Idempotency-Key':request.issue([t.id,action,body]) },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.blocked) {
        textarea.value = '';
        return openPrivacyModal();
      }
      if (!data.ok) throw Error();
      request.clear();
      if (action === 'reply') textarea.value = '';
      toast({ accept: '已接单', reply: '回复已推送至住客手机', resolve: '工单已办结' }[action], 'ok');
      notifyParentSync();
      await refreshDeskTickets();
    } catch {
      toast('操作未完成，工单状态可能已变更，请刷新后重试', 'warn');
    } finally {
      btn.disabled = false;
      renderDeskDetail();
    }
  }

  let deskRev = 0;
  async function refreshDeskTickets() {
    if (!isDemo && !deskKey && !locked) return;
    const rev = ++deskRev;
    const notice = byId('deskSyncNotice');
    try {
      if(locked && !signedIn) {
        const session=await fetch('./api/enterprise/session',{cache:'no-store'}).then(r=>r.json());
        signedIn=session.staff?.role==='desk';
        if(signedIn) window.SaigEnterprise?.refreshSession();
        if (!signedIn) {
          notice.textContent='请登录前台账号查看住客请求。';
          return;
        }
      }
      const res = await fetch('./api/tickets', { headers: deskHeaders() });
      if (res.status===401 || res.status===403) {
        ticketsCache=[];signedIn=false;renderDeskQueue();renderDeskDetail();
        byId('btnDeskSignIn').hidden=false;
        byId('deskModeBadge').textContent='待登录';
        notice.textContent='请登录前台账号查看住客请求。';
        await readMode(); return;
      }
      const data = await res.json();
      if (rev !== deskRev) return;
      if (!data.ok) throw Error();
      notice.textContent = '';
      if (!data.desk) throw Error();
      byId('btnDeskSignIn').hidden=true;
      byId('deskModeBadge').textContent=isDemo?'全店实时同步':'前台已登录';
      ticketsCache = data.tickets || [];
      renderDeskQueue();
      renderDeskDetail();
    } catch {
      notice.textContent = '工单同步中断，请检查网络或值守口令。';
    }
  }

  // ---------------- 交互绑定 ----------------
  const presetRow = byId('deskPresetRow');
  for (const p of PRESET_REPLIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'preset-chip';
    chip.textContent = p.label;
    chip.addEventListener('click', () => {
      const t = ticketsCache.find(({id})=>id===selectedId);
      byId('deskReplyInput').value = p.text.split(' / ')[Number(t?.lang==='en')];
      byId('deskReplyInput').focus();
    });
    presetRow.appendChild(chip);
  }

  byId('deskFilters').querySelectorAll('.desk-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      byId('deskFilters').querySelectorAll('.desk-filter-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      activeFilter = btn.dataset.filter;
      renderDeskQueue();
    });
  });

  byId('btnDeskAccept').addEventListener('click', () => performDeskAction('accept'));
  byId('btnDeskReply').addEventListener('click', () => performDeskAction('reply'));
  byId('btnDeskResolve').addEventListener('click', () => performDeskAction('resolve'));

  async function runJudge() {
    const input = byId('deskTriageInput');
    const msg = input.value.trim();
    if (!msg) return input.focus();
    if (inspectPrivacyText(msg, true).blocked) {
      input.value = '';
      showVerdictPanel(privacyVerdict());
      return openPrivacyModal();
    }
    const btn = byId('btnJudge');
    btn.disabled = true;
    try {
      const res = await fetch('./api/ai/judge', {
        method: 'POST',
        headers: { ...deskHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, auto_execute: false }),
      });
      const data = await res.json();
      if (data.blocked) {
        showVerdictPanel(privacyVerdict());
        return openPrivacyModal();
      }
      if (data.ok) showVerdictPanel(data);
    } catch {
      toast('AI 预判暂不可用，请按人工流程分派', 'warn');
    } finally {
      btn.disabled = false;
    }
  }
  byId('btnJudge').addEventListener('click', runJudge);
  byId('deskTriageInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runJudge(); } });

  byId('btnDeskSignIn').addEventListener('click', async () => {
    if (locked) {
      const consoleApp=window.parent===window ? window.SaigEnterprise : window.parent.SaigEnterprise;
      if(consoleApp) consoleApp.openTab('auth');
      else window.open('./?role=desk','_blank','noopener');
      return;
    }
    const key = await getStaffKey();
    if (key) {
      deskKey = key;
      byId('btnDeskSignIn').hidden = true;
      byId('deskModeBadge').textContent = '值守已登录';
      await refreshDeskTickets();
    }
  });

  onRefreshMessage(refreshDeskTickets);

  async function readMode() {
    try {
      const health=await (await fetch('./api/health',{cache:'no-store'})).json();
      isDemo=Boolean(health.demo);
      locked=!!health.commercialMode;
      if (!isDemo && !signedIn && !deskKey) {
        document.body.dataset.auth='required';
        byId('deskModeBadge').textContent=locked?'前台待登录':'值守口令登录';
        byId('btnDeskSignIn').hidden=false;
      }
    } catch { byId('deskSyncNotice').textContent='正在连接前台，恢复后会自动同步。'; }
  }
  (async () => {
    await readMode();
    await refreshDeskTickets();
    setInterval(async()=>{
      if(!isDemo && !locked && !deskKey) await readMode();
      await refreshDeskTickets();
    },1500);
  })();
}
