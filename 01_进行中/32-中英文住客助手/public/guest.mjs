// 巴公房子 · 双语礼宾官 —— 住客手机端（/?role=guest）
import { inspectPrivacyText, inspectPrivacyPayload, PRIVACY_ALERT } from './lib/privacy.mjs';
import {
  byId, escapeHtml, icon, retryKey, formatRichText, statusText, STATUS_ORDER,
  openModal, closeModal, openPrivacyModal, toast, notifyParentSync, onRefreshMessage,
} from './ui.mjs';
import { createVoice, providerLabel } from './voice.mjs';

// 百年建筑史实微卡：每条均标《武汉旅游产品手册2026》页码，点击即向礼宾官提问。
const HERITAGE_FACTS = [
  {
    mark: '1910', zh: '巴诺夫兄弟出资兴建，1910 年建成', en: 'Completed in 1910 for the Panoff brothers',
    src: 'P65', q: { zh: '巴公房子是什么时候建的？是谁兴建的？', en: 'Who built Bagong House and when was it constructed?' },
  },
  {
    mark: '茶道', markEn: 'Tea Road', zh: '楼内设万里茶道展览馆', en: 'Great Tea Road exhibition inside',
    src: 'P65 · P202', q: { zh: '巴公房子里面有万里茶道展览馆吗？', en: 'Is there a Great Tea Road Exhibition Hall inside the hotel?' },
  },
  {
    mark: '船头', markEn: 'Prow', zh: '街角三角形红砖，形如船头', en: 'Triangular red brick, like a ship’s bow',
    src: 'P65 · P183', q: { zh: '为什么巴公房子是三角形的，像一艘红砖轮船？', en: 'Why is Bagong House shaped like a triangular red-brick ship?' },
  },
  {
    mark: '6–8′', zh: '步行至平和打包厂主会场', en: 'Walk to Pinghe Packing Plant',
    src: 'P66 · P183', q: { zh: '怎么步行去平和打包厂（SAIG线下赛主会场）？要走多久？', en: 'How do I walk to Pinghe Packing Plant for the SAIG main venue?' },
  },
];

const QUICK_QUESTIONS = {
  history: {
    zh: [
      '巴公房子是什么时候建的？是谁兴建的？',
      '为什么巴公房子是三角形的，像一艘红砖轮船？',
      '巴公房子具体地址在哪？里面有万里茶道展览馆吗？',
      '巴公房子最佳拍照机位和穿搭有什么建议？',
    ],
    en: [
      'Who built Bagong House and when was it constructed?',
      'Why is Bagong House shaped like a triangular red-brick ship?',
      'Is there a Great Tea Road Exhibition Hall inside the hotel?',
      'Where is the best photo spot at Bagong House?',
    ],
  },
  stay: {
    zh: [
      '酒店几点办理入住和退房？可以免费寄存行李吗？',
      '早餐是几点到几点？有武汉热干面和豆皮吗？',
      '房间免费Wi-Fi怎么连接？有自助洗衣房和熨斗吗？',
      '房间里可以抽烟吗？夜间静音时段和开发票怎么规定的？',
    ],
    en: [
      'What time is check-in and check-out? Can I store my luggage for free?',
      'When is breakfast served and do you offer Wuhan Hot Dry Noodles?',
      'How do I connect to the complimentary Wi-Fi? Is there self-service laundry?',
      'Is smoking allowed in guestrooms? Do you accept Visa cards and issue invoices?',
    ],
  },
  nearby: {
    zh: [
      '怎么步行去平和打包厂（SAIG线下赛主会场）？要走多久？',
      '门口黎黄陂路、咸安坊、同兴里和泰兴里怎么逛？',
      '八七会议会址纪念馆和江汉关博物馆怎么去？周几闭馆？',
      '怎么去武汉关坐1.5元轮渡？附近吉庆街和山海关路有什么过早美食？',
    ],
    en: [
      'How do I walk to Pinghe Packing Plant for the SAIG main venue?',
      'Tell me about Lihuangpi Road, Xian\'anfang, and Tongxingli nearby.',
      'How do I visit Jianghanguan Museum and the August 7th Meeting Memorial?',
      'How can I take the RMB 1.5 Yangtze River ferry, and where can I eat local food?',
    ],
  },
  transport: {
    zh: [
      '离酒店最近的地铁站在哪？（大智路/江汉路/黄浦路）',
      '从酒店去天河机场、汉口站和武汉站分别怎么走、要多久？',
      '去武汉站坐高铁，怎么乘地铁？',
      '我房间空调不制热，麻烦安排维修！',
    ],
    en: [
      'Where is the nearest Metro station from the hotel?',
      'How long does it take to reach Tianhe Airport and Hankou Railway Station?',
      'How can I reach Wuhan Railway Station by metro?',
      'The air conditioning in my room is not working, please help!',
    ],
  },
};

const UI_STRINGS = {
  zh: {
    brandTitle: '巴公房子 · 双语礼宾官',
    brandSub: 'Bagong House Bilingual Concierge',
    topHandoff: '联系前台',
    voiceOff: '语音播报',
    voiceOn: '播报已开',
    privacy: '<strong>隐私守护</strong>　本礼宾助手绝不收集证件号或照片，办理入住请携原件至一楼前台。',
    quickTitle: '礼宾常问',
    tabHistory: '百年史实',
    tabStay: '入住须知',
    tabNearby: '周边会场',
    tabTransport: '交通服务',
    placeholder: '想问些什么？',
    send: '发送',
    inputHandoff: '转人工',
    chatTitle: '礼宾对话',
    chatNote: '历史附出处 · 住宿须知为示例，请向前台确认',
  },
  en: {
    brandTitle: 'Bagong House · Concierge',
    brandSub: '巴公房子 · 双语礼宾官',
    topHandoff: 'Front desk',
    voiceOff: 'Read aloud',
    voiceOn: 'Reading on',
    privacy: '<strong>Privacy first</strong>　We never collect ID or passport numbers or photos. Please bring originals to the 1F Front Desk.',
    quickTitle: 'Popular questions',
    tabHistory: 'Heritage',
    tabStay: 'Your stay',
    tabNearby: 'Venue & walks',
    tabTransport: 'Getting around',
    placeholder: 'How can we help?',
    send: 'Send',
    inputHandoff: 'Staff',
    chatTitle: 'Concierge chat',
    chatNote: 'Sources included · Please confirm sample policies with reception',
  },
};

const VERDICTS = {
  official: ['book', '官方史实', 'Verified source'],
  sample_policy: ['key', '示例须知 · 请前台核实', 'Sample policy · confirm at desk'],
  transport_guide: ['metro', '交通参考', 'Travel guide'],
  honest_boundary: ['search', '请前台核实', 'Please check with reception'],
  service: ['bell', '人工服务跟进', 'Front desk support'],
};

const STEP_LABELS = [
  ['已提交', 'Sent'], ['已接单', 'Accepted'], ['已回复', 'Replied'], ['已办结', 'Resolved'],
];

export function initGuest({ embed }) {
  let session = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  try {
    const slot='bagong_guest_session'+location.pathname;
    const last=sessionStorage.getItem(slot);
    if (/^[a-f0-9]{32}$/.test(last)) session=last;
    sessionStorage.setItem(slot, session);
  } catch {}
  const guestHeaders = { 'X-Guest-Session': session };

  const chatStream = byId('chatStream');
  const chatForm = byId('chatForm');
  const chatInput = byId('chatInput');
  const chipList = byId('chipList');
  const handoffModal = byId('handoffModal');
  const handoffForm = byId('handoffForm');
  const handoffRoom = byId('handoffRoom');
  const handoffNote = byId('handoffNote');
  const handoffCtxPreview = byId('handoffCtxPreview');

  let langMode = 'auto';
  let activeCat = 'history';
  let autoVoice = true;
  const requests = retryKey(), repeats=new Map();
  const D=window.SaigDialog;
  let utteranceEnd=null, loadedTickets=false;
  let msgSeq = 0;
  let latestSummary = '';
  const deliveredReplyIds = new Set();
  const myTicketIds = new Set();

  const uiLang = () => (langMode === 'en' ? 'en' : 'zh');

  // ---------------- 语音播报与状态指示 ----------------
  const voice = createVoice({ onState: renderVoiceState });

  const dialog=D.bind({
    input:chatInput, send:sendChatMessage, lang:uiLang, localOnly:true, toggle:byId('btnVoiceToggle'),
    publicCall:()=>window.confirm(uiLang()==='en'
      ? 'Use online voice for public questions about the hotel and its history? Do not say room numbers, names or ID details. Cancel to keep dictation on this device.'
      : '使用联网通话咨询酒店设施、交通或历史？请勿说出房号、姓名和证件信息。取消则仅用本机听写。'),
    guard(text){ if(!inspectPrivacyText(text,true).blocked) return false;triggerGuestPrivacyAlert();return true; },
    unlock:()=>voice.unlock(), stop:()=>voice.stop(),
    onToggle(value){
      autoVoice=value;
      byId('btnVoiceToggle').classList.toggle('voice-on',value);
      byId('voiceIcon').innerHTML=icon(value?'speaker-on':'speaker-off');
      byId('uiVoiceLabel').textContent=value?UI_STRINGS[uiLang()].voiceOn:UI_STRINGS[uiLang()].voiceOff;
    },
    speak:(text,language,owner)=>new Promise(resolve=>{
      utteranceEnd=resolve;
      voice.speak(text,language,owner);
    })
  });

  // Allocate a line in the composer flow so the prompt never covers a question.
  chatForm.before(chatForm.querySelector('.dialog-hint'));

  function renderVoiceState({ state, provider, owner, readiness }) {
    if (utteranceEnd && (state==='idle'||state==='unavailable')) {
      const done=utteranceEnd;utteranceEnd=null;done();
    }
    const en = uiLang() === 'en';
    const pill = byId('voiceStatus');
    if (pill) {
      pill.dataset.state = state;
      const label = pill.querySelector('.vs-label');
      const prov = provider || readiness?.provider;
      const text = state === 'loading' ? (en ? 'Preparing voice…' : '正在合成语音…')
        : state === 'speaking' ? providerLabel(prov, en)
        : state === 'unavailable' ? (en ? 'Voice unavailable' : '当前设备不支持语音')
        : (en ? 'Audio ready' : '语音就绪');
      label.textContent = text;
      pill.title = text;
    }
    document.querySelectorAll('.btn-speak').forEach((btn) => {
      const active = btn.dataset.owner === owner && (state === 'speaking' || state === 'loading');
      btn.setAttribute('aria-pressed', String(active));
      btn.dataset.state = active ? state : 'idle';
      btn.querySelector('.label').textContent = active
        ? (state === 'loading' ? (en ? 'Loading' : '合成中') : (en ? 'Stop' : '停止'))
        : (en ? 'Listen' : '朗读');
    });
  }

  function toggleSpeak(text, lang, owner) {
    voice.unlock();
    const cur = voice.state;
    const wasReading=cur.owner===owner && (cur.state==='speaking'||cur.state==='loading');
    dialog.hangup();
    if(!wasReading) {
      const turn=dialog.begin();
      for(const s of D.parts(text,lang)) dialog.say(s,lang,owner,turn);
      dialog.finish(turn);
    }
  }

  // ---------------- 隐私护栏 ----------------
  function triggerGuestPrivacyAlert() {
    dialog.hangup();
    openPrivacyModal();
    const row = document.createElement('div');
    row.className = 'msg-row privacy';
    row.innerHTML = `
      <div class="avatar">${icon('shield-x', 'ic-sm')}</div>
      <div class="bubble">
        <div class="bubble-title">${escapeHtml(PRIVACY_ALERT.titleZh)} · ${escapeHtml(PRIVACY_ALERT.titleEn)}</div>
        <div class="bubble-content">${escapeHtml(PRIVACY_ALERT.zh)}</div>
        <div class="bubble-content en">${escapeHtml(PRIVACY_ALERT.en)}</div>
      </div>`;
    appendRow(row);
  }

  document.addEventListener('paste', (e) => {
    if (e.clipboardData.files.length || inspectPrivacyText(e.clipboardData.getData('text'), true).blocked) {
      e.preventDefault();
      triggerGuestPrivacyAlert();
    }
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length || inspectPrivacyText(e.dataTransfer.getData('text'), true).blocked) {
      triggerGuestPrivacyAlert();
    }
  });

  // ---------------- 对话流 ----------------
  function appendRow(row) {
    chatStream.appendChild(row);
    requestAnimationFrame(() => { chatStream.scrollTop = chatStream.scrollHeight; });
    return row;
  }

  function renderWelcome() {
    let card = byId('welcomeCard');
    if (!card) {
      card = document.createElement('section');
      card.id = 'welcomeCard';
      card.className = 'welcome-card';
      card.setAttribute('aria-label', 'Welcome');
      chatStream.prepend(card);
    }
    const en = langMode === 'en';
    const bilingual = langMode === 'auto';
    const greetZh = '从早餐时间到老汉口的散步路线，或是这栋红砖建筑的往事，您都可以问我。';
    const greetEn = 'Ask me about breakfast, a walk through Hankou or the story behind these red brick walls.';
    card.innerHTML = `
      <div class="welcome-head">
        <span class="welcome-seal" aria-hidden="true">${icon('columns')}</span>
        <div>
          <p class="welcome-kicker">${en ? 'Concierge · Since 1910' : '汉口 · 1910'}</p>
          <h2 class="welcome-title">${en ? 'Welcome to Bagong House' : '欢迎入住巴公房子'}</h2>
        </div>
        <button type="button" class="welcome-listen btn-speak" data-owner="welcome" aria-pressed="false">
          ${icon('speaker-on', 'ic-sm')}<span class="label">${en ? 'Listen' : '朗读'}</span>
        </button>
      </div>
      <figure class="welcome-photo"><img src="./img/bagong.webp" alt="${en ? 'Bagong House, Hankou' : '汉口巴公房子'}"><figcaption>${en?'AI-assisted illustration':'AI辅助生成示意'}</figcaption></figure>
      <p class="welcome-text">${escapeHtml(en ? greetEn : greetZh)}</p>
      ${bilingual ? `<p class="welcome-text en">${escapeHtml(greetEn)}</p>` : ''}
      <div class="fact-grid" role="list">
        ${HERITAGE_FACTS.map((f, i) => {
          return `<button type="button" class="fact-card" role="listitem" data-fact="${i}">
            <span class="fact-mark">${escapeHtml(en && f.markEn ? f.markEn : f.mark)}</span>
            <span class="fact-text">${escapeHtml(en ? f.en : f.zh)}</span>
            <span class="fact-src">${icon('book', 'ic-xs')}${en ? 'Wuhan Tourism Handbook 2026 · ' : '《武汉旅游产品手册2026》'}${escapeHtml(f.src)}${i===0?(en?' · Wuhan Municipal Government':' · 武汉市政府《巴公房子复活记》'):''}</span>
          </button>`;
        }).join('')}
      </div>`;
    card.querySelectorAll('.fact-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fact = HERITAGE_FACTS[Number(btn.dataset.fact)];
        sendChatMessage(fact.q[uiLang()]);
      });
    });
    card.querySelector('.btn-speak').addEventListener('click', () =>
      toggleSpeak(en ? greetEn : greetZh, en ? 'en' : 'zh', 'welcome'));
  }

  function appendUserMessage(text) {
    const row = document.createElement('div');
    row.className = 'msg-row user';
    row.innerHTML = `<div class="bubble"><div class="bubble-content">${escapeHtml(D.plain(text,uiLang()==='en'))}</div></div>`;
    return appendRow(row);
  }

  function appendTyping() {
    const row = document.createElement('div');
    row.className = 'msg-row assistant typing';
    row.innerHTML = `
      <div class="avatar" aria-hidden="true">巴</div>
      <div class="bubble"><span class="typing-dots" aria-label="${uiLang() === 'en' ? 'Concierge is checking the guide' : '礼宾官正在查阅指南'}"><i></i><i></i><i></i></span></div>`;
    return appendRow(row);
  }

  function ticketStatus(ticket) {
    const parts = statusText[ticket.status].split(' · ');
    return parts[Number(ticket.lang === 'en')] || parts[0];
  }

  function ticketTeam(ticket) {
    const en = ticket.lang === 'en', urgent = ticket.ticket_priority === 'P1';
    const teams = (ticket.assigned_team || '一楼前台 / Front desk').split(' / ');
    const label = D.plain(teams[Number(en)] || teams[0],en);
    return '<span class="level-chip '+(urgent?'l1':'l2')+'">'+escapeHtml(label)+'</span>' +
      (urgent ? (en ? ' · Urgent' : ' · 加急') : '');
  }

  function friendlyEta(ticket) {
    const en=ticket.lang==='en';
    if (ticket.status==='resolved') return en?'This request has been completed. Let us know if you need anything else.':'本次服务已办结，如需帮助可再次联系前台。';
    if (ticket.status==='replied') return en?'Reception has replied. You can read the message below.':'前台已回复，请查看下方消息。';
    if (ticket.status!=='pending') return en?'A member of staff is handling your request.':'工作人员已接单，正在处理。';
    const emergency = ticket.ticket_priority === 'P1' && ['medical','safety','emergency'].includes(ticket.category);
    if (emergency) return en ? 'Reception has your request. In an emergency, seek help on site now.' : '前台已收到请求。如遇危急情况，请立即向现场人员求助。';
    return en ? 'Reception has your request. You can follow its progress here.' : '前台已收到您的请求，处理进度会在此更新。';
  }

  function stepperHtml(ticket) {
    const en = ticket.lang === 'en';
    return `<ol class="tk-steps" data-step="${STATUS_ORDER.indexOf(ticket.status) + 1}" aria-label="${en ? 'Progress' : '处理进度'}">
      ${STEP_LABELS.map(([zh, e]) => `<li><i aria-hidden="true"></i><span>${en ? e : zh}</span></li>`).join('')}
    </ol>`;
  }

  function appendTicketCreatedCard(ticket) {
    if(myTicketIds.has(ticket.id)) return;
    myTicketIds.add(ticket.id);
    const isEn = ticket.lang === 'en';
    const id = escapeHtml(ticket.id);
    const row = document.createElement('div');
    row.className = 'msg-row assistant';
    row.innerHTML = `
      <div class="avatar" aria-hidden="true">${icon('bell', 'ic-sm')}</div>
      <div class="bubble ticket-bubble" id="tk-${id}" data-level="${escapeHtml(ticket.ticket_priority || '')}">
        <div class="tk-head">
          <span class="tk-kicker">${icon('ticket', 'ic-sm')}${isEn ? 'Front desk request' : '前台服务单'}</span>
          <span class="ticket-status" aria-live="polite" id="state-${id}" data-status="${escapeHtml(ticket.status)}">${ticketStatus(ticket)}</span>
        </div>
        <p class="tk-eta">${escapeHtml(friendlyEta(ticket))}</p>
        <div id="steps-${id}">${stepperHtml(ticket)}</div>
        <dl class="tk-grid">
          <dt>${isEn ? 'Ref.' : '单号'}</dt><dd class="mono">${id}</dd>
          <dt>${isEn ? 'Team' : '处理组'}</dt><dd id="prio-${id}">${ticketTeam(ticket)}</dd>
          <dt>${isEn ? 'Room' : '位置'}</dt><dd>${escapeHtml(/^(?:Lobby \/ Unspecified|大堂\/未填房号)$/.test(ticket.room) ? (isEn ? 'Not provided' : '未填写') : D.plain(ticket.room,isEn))}</dd>
          <dt>${isEn ? 'Request' : '诉求'}</dt><dd>${escapeHtml(D.plain(ticket.guestNote,isEn))}</dd>
        </dl>
      </div>`;
    appendRow(row);
  }

  function appendStaffReplyBubble(ticket, reply) {
    const key = `${ticket.id}:${reply.id}`;
    if (deliveredReplyIds.has(key)) return;
    deliveredReplyIds.add(key);
    const owner = 'reply-' + key;
    const row = document.createElement('div');
    row.className = 'msg-row staff';
    row.innerHTML = `
      <div class="avatar" aria-hidden="true">${icon('user', 'ic-sm')}</div>
      <div class="bubble">
        <div class="staff-tag">${escapeHtml(D.plain(reply.staffName,ticket.lang==='en'))} · <span class="mono">${escapeHtml(ticket.id)}</span></div>
        <div class="bubble-content">${escapeHtml(D.plain(reply.content,ticket.lang==='en'))}</div>
        <div class="msg-actions">
          <button type="button" class="msg-action-btn btn-speak" data-owner="${escapeHtml(owner)}" aria-pressed="false">${icon('speaker-on', 'ic-xs')}<span class="label">${ticket.lang==='en'?'Listen':'朗读'}</span></button>
        </div>
      </div>`;
    const replyLang = /[一-鿿]/.test(reply.content) ? 'zh' : 'en';
    row.querySelector('.btn-speak').addEventListener('click', () => toggleSpeak(reply.content, replyLang, owner));
    appendRow(row);
    renderVoiceState({ ...voice.state, readiness: voice.readiness });
    if (autoVoice && loadedTickets && !dialog.calling && !document.hidden) {
      const turn=dialog.begin();
      for (const s of D.parts(reply.content,replyLang)) dialog.say(s,replyLang,owner,turn);
      dialog.finish(turn);
    }
  }

  function appendAssistantMessage(data,owner) {
    const replyLang = data.lang === 'en' ? 'en' : 'zh';
    const question = data.question || '';
    const summary = data.handoffSummary || '';
    latestSummary = summary;
    const badgeClass = VERDICTS[data.sourceType] ? data.sourceType : 'official';
    const isEn = replyLang === 'en';
    const [vIcon, vZh, vEn] = VERDICTS[badgeClass];
    const sourcePrefix = badgeClass === 'official' ? (isEn ? 'Source: ' : '出处：') : '';

    const row = document.createElement('div');
    row.className = 'msg-row assistant';

    const autoHandoffHtml = data.handoffRecommended
      ? `<div class="auto-handoff-card">
          <div class="auto-handoff-info">
            ${icon('bell')}
            <div>
              <strong>${isEn ? 'Shall I bring in the front desk?' : '建议请一楼前台跟进'}</strong>
              <span>${escapeHtml(D.plain(summary || data.handoffPrompt,isEn))}</span>
            </div>
          </div>
          <div class="auto-handoff-actions">
            <button type="button" class="auto-handoff-btn btn-instant-dispatch" data-q="${escapeHtml(question || data.handoffPrompt || '')}" data-cat="${escapeHtml(data.handoffCategory || 'general')}">
              ${isEn ? 'Notify now' : '立即通知前台'}${icon('arrow', 'ic-sm')}
            </button>
            <button type="button" class="auto-handoff-btn secondary btn-open-handoff" data-handoff-note="${escapeHtml(question || data.handoffPrompt || '')}" data-handoff-cat="${escapeHtml(data.handoffCategory || 'general')}">
              ${isEn ? 'Add room no.' : '补充房号'}
            </button>
          </div>
        </div>`
      : '';

    const conf = Number(data.confidence);
    const showConf = false;
    const confPct = Math.round(Math.min(1, Math.max(0, conf)) * 100);

    row.innerHTML = `
      <div class="avatar" aria-hidden="true">巴</div>
      <div class="bubble">
        <div class="verdict-head">
          <span class="verdict-label ${badgeClass}">${icon(vIcon, 'ic-xs')}${isEn ? vEn : vZh}</span>
          <span class="model-badge">${data.polished ? icon('sparkle', 'ic-xs') + (isEn ? 'Guide · AI polished' : '指南 · AI 润色') : icon('db', 'ic-xs') + (isEn ? 'Concierge guide' : '礼宾指南')}</span>
        </div>
        <div class="bubble-content">${formatRichText(data.answer)}</div>
        ${showConf ? `<div class="confidence"><span>${isEn ? 'Match' : '匹配度'}</span><span class="conf-track"><span class="conf-fill"></span></span><span class="conf-val">${confPct}%</span></div>` : ''}
        ${autoHandoffHtml}
        <div class="badge-bar">
          <span class="source-badge ${escapeHtml(badgeClass)}">${icon(vIcon, 'ic-xs')}<span>${sourcePrefix}${escapeHtml(D.plain(data.source,isEn))}</span></span>
          <div class="msg-actions">
            <button type="button" class="msg-action-btn btn-speak" data-owner="${owner}" aria-pressed="false">${icon('speaker-on', 'ic-xs')}<span class="label">${isEn ? 'Listen' : '朗读'}</span></button>
            <button type="button" class="msg-action-btn handoff-inline" data-handoff-note="${escapeHtml(question || data.title || '')}">
              ${icon('bell', 'ic-xs')}<span>${isEn ? 'Ask staff' : '转人工'}</span>
            </button>
          </div>
        </div>
      </div>`;

    if (showConf) row.querySelector('.conf-fill').style.setProperty('--conf', String(confPct / 100));
    row.querySelector('.btn-speak').addEventListener('click', () => toggleSpeak(data.answer, replyLang, owner));
    row.querySelector('.btn-instant-dispatch')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      quickDispatchQuestion(btn.dataset.q || '',btn.dataset.cat || 'general',summary).then(ok=>{
        if (!ok) btn.disabled=false;
        else { btn.textContent=isEn?'Request sent':'已送达前台'; row.querySelector('.btn-open-handoff')?.remove(); }
      });
    });
    row.querySelectorAll('[data-handoff-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openHandoffModal(btn.dataset.handoffNote || '', btn.dataset.handoffCat || 'general', summary);
        handoffForm.dataset.lang = replyLang;
      });
    });

    appendRow(row);
    renderVoiceState({ ...voice.state, readiness: voice.readiness });

  }

  async function sendChatMessage(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text) return chatInput.focus();
    if (inspectPrivacyText(text, true).blocked) {
      chatInput.value = '';
      return triggerGuestPrivacyAlert();
    }
    const sendBtn = byId('btnSend');
    if (sendBtn.disabled) return;
    sendBtn.disabled = true;
    chatInput.value = '';
    byId('syncNotice').textContent = '';
    const userRow = appendUserMessage(text);
    const typing = appendTyping();
    const turn=dialog.begin(), owner='m-'+(++msgSeq);
    const countKey=langMode+'|'+text.trim().toLowerCase(), repeat=repeats.get(countKey)||0;
    const preview=typing.querySelector('.bubble');
    let partial='';
    try {
      const res = await fetch('./api/ai/judge', {
        method: 'POST',
        headers: { ...guestHeaders, 'Content-Type': 'application/json', Accept:D.channel },
        body: JSON.stringify({ message: text, lang: langMode, auto_execute: false, repeat }),
      });
      const data=await D.receive(res,(s,language)=>{
        if(!dialog.current(turn)) return;
        partial+=D.plain(s,language==='en');
        preview.innerHTML='<div class="bubble-content">'+formatRichText(partial)+'</div>';
        chatStream.scrollTop=chatStream.scrollHeight;
        dialog.say(s,language,owner,turn);
      });
      typing.remove();
      if (data.blocked) {
        userRow.remove();
        return triggerGuestPrivacyAlert();
      }
      if (!data.ok || !data.qa) throw Error();
      if (repeats.size>48) repeats.clear();
      repeats.set(countKey,repeat+1);
      if (!partial) for(const s of D.parts(data.qa.answer,data.qa.lang)) dialog.say(s,data.qa.lang,owner,turn);
      appendAssistantMessage({
        ...data.qa,answer:D.plain(data.qa.answer,data.qa.lang==='en'),
        question: text,
        handoffRecommended: Boolean(data.qa?.handoffRecommended || data.ticket_priority),
        handoffCategory: data.category || 'general',
      },owner);
    } catch {
      typing.remove();
      byId('syncNotice').textContent = uiLang() === 'en'
        ? 'Could not reach the concierge. Please try again, or visit the 1F Front Desk.'
        : '暂未连上礼宾服务，请稍后重试或直接前往一楼前台。';
    } finally {
      dialog.finish(turn);
      sendBtn.disabled = false;
    }
  }

  // ---------------- 转前台工单 ----------------
  function openHandoffModal(prefillNote = '', category = 'general', summary = prefillNote ? '' : latestSummary) {
    if (inspectPrivacyText(prefillNote, true).blocked) {
      chatInput.value = '';
      return triggerGuestPrivacyAlert();
    }
    dialog.hangup();
    handoffForm.dataset.category = category;
    if (!handoffNote.value.trim() || handoffNote.value===handoffForm.dataset.prefill) {
      handoffNote.value = prefillNote;
      handoffForm.dataset.prefill = prefillNote;
      handoffForm.dataset.summary = summary;
    }
    handoffForm.dataset.lang = langMode;
    const ctx = handoffForm.dataset.summary;
    handoffCtxPreview.textContent = ctx || (uiLang() === 'en' ? 'Only the details you enter will be shared.' : '仅发送本次填写的内容。');
    openModal(handoffModal, '#handoffRoom');
  }

  async function quickDispatchQuestion(question, category = 'general', summary = '') {
    if (inspectPrivacyText(question, true).blocked) return triggerGuestPrivacyAlert();
    try {
      const payload={guestNote:question,contextSummary:summary,category,lang:langMode};
      const res = await fetch('./api/handoff', {
        method:'POST',headers:{ ...guestHeaders,'Content-Type':'application/json','Idempotency-Key':requests.issue(payload) },
        body:JSON.stringify(payload)
      });
      const data=await res.json();
      if (data.blocked) return triggerGuestPrivacyAlert();
      if (!data.ok || !data.ticket) throw Error();
      requests.clear();
      latestSummary = '';
      if (!myTicketIds.has(data.ticket.id)) appendTicketCreatedCard(data.ticket);
      notifyParentSync();
      await refreshGuestTickets();
      return true;
    } catch {
      toast(uiLang() === 'en' ? 'Could not reach the desk. Please visit the 1F Front Desk.' : '暂未送达，请直接前往一楼前台。', 'warn');
    }
  }

  // Edits replace the proposed details. Never send an earlier draft with a correction.
  for (const field of [handoffRoom,handoffNote]) field.addEventListener('input',()=>{
    if (field===handoffRoom) {
      handoffForm.dataset.summary = (handoffForm.dataset.summary || '').replace(/^(?:Room \d+|\d+房)[， ·]*/i,'');
    } else {
      handoffForm.dataset.summary = '';
    }
    handoffCtxPreview.textContent = handoffForm.dataset.summary || (uiLang()==='en'?'Only the details above.':'仅发送上述内容。');
  });

  handoffForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      room: handoffRoom.value.trim(),
      guestNote: handoffNote.value.trim(),
      contextSummary: handoffForm.dataset.summary || '',
      category: handoffForm.dataset.category || 'general',
      lang: handoffForm.dataset.lang,
    };
    if (inspectPrivacyPayload(payload, true).blocked) {
      handoffRoom.value = '';
      handoffNote.value = '';
      closeModal(handoffModal);
      return triggerGuestPrivacyAlert();
    }
    const submit = byId('btnSubmitHandoff');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const res = await fetch('./api/handoff', {
        method: 'POST',
        headers: { ...guestHeaders, 'Content-Type': 'application/json', 'Idempotency-Key':requests.issue(payload) },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.blocked) {
        handoffForm.reset();
        closeModal(handoffModal);
        return triggerGuestPrivacyAlert();
      }
      if (!data.ok || !data.ticket) throw Error();
      handoffForm.reset();
      closeModal(handoffModal);
      requests.clear();
      latestSummary = '';
      if (!myTicketIds.has(data.ticket.id)) appendTicketCreatedCard(data.ticket);
      notifyParentSync();
      await refreshGuestTickets();
      return true;
    } catch {
      toast(uiLang() === 'en' ? 'Not confirmed yet. Please check with the 1F Front Desk.' : '提交未确认，请直接联系一楼前台。', 'warn');
    } finally {
      submit.disabled = false;
    }
  });

  let guestSyncRev = 0;
  async function refreshGuestTickets() {
    const rev = ++guestSyncRev;
    const notice = byId('syncNotice');
    try {
      const res = await fetch('./api/tickets', { headers: guestHeaders });
      const data = await res.json();
      if (rev !== guestSyncRev) return;
      if (!data.ok) throw Error();
      if (notice.dataset.sync === '1') { notice.textContent = ''; notice.dataset.sync = ''; }
      for (const ticket of data.tickets.slice().reverse()) {
        if (!myTicketIds.has(ticket.id)) appendTicketCreatedCard(ticket);
        const stateEl = byId('state-' + ticket.id);
        if (stateEl && stateEl.dataset.status !== ticket.status) {
          stateEl.textContent = ticketStatus(ticket);
          stateEl.dataset.status = ticket.status;
          byId('tk-'+ticket.id).querySelector('.tk-eta').textContent=friendlyEta(ticket);
          const steps = byId('steps-' + ticket.id)?.querySelector('.tk-steps');
          if (steps) steps.dataset.step = String(STATUS_ORDER.indexOf(ticket.status) + 1);
        }
        const card = byId('tk-' + ticket.id);
        if (card && (card.dataset.level !== (ticket.ticket_priority || '') || card.dataset.team !== ticket.assigned_team)) {
          card.dataset.level = ticket.ticket_priority || '';
          card.dataset.team = ticket.assigned_team;
          card.querySelector('.tk-eta').textContent=friendlyEta(ticket);
          byId('prio-' + ticket.id).innerHTML = ticketTeam(ticket);
        }
        for (const reply of ticket.replies) appendStaffReplyBubble(ticket, reply);
      }
      loadedTickets=true;
    } catch {
      notice.dataset.sync = '1';
      notice.textContent = uiLang() === 'en' ? 'Reconnecting to the front desk…' : '正在与前台重新同步…';
    }
  }

  // ---------------- 快捷胶囊与语言 ----------------
  function renderQuickChips() {
    const list = QUICK_QUESTIONS[activeCat]?.[uiLang()] || QUICK_QUESTIONS.history.zh;
    const topic=byId('quick-topic');
    topic.setAttribute('aria-label',uiLang()==='en'?'Guest topics':'问题类别');
    topic.replaceChildren(...Array.from(document.querySelectorAll('.cat-tab'),tab=>
      new Option(tab.querySelector('.label').textContent,tab.dataset.cat,false,tab.dataset.cat===activeCat)));
    chipList.replaceChildren();
    chipList.scrollLeft=0;
    for (const q of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'question-chip';
      const label = document.createElement('span');
      label.className = 'q-text';
      label.textContent = q;
      btn.append(label);
      btn.insertAdjacentHTML('beforeend', icon('arrow', 'ic-sm'));
      btn.addEventListener('click', () => sendChatMessage(q));
      chipList.appendChild(btn);
    }
  }

  const setLabel = (id, text) => {
    const el = byId(id);
    if (el) (el.querySelector('.label') || el).textContent = text;
  };

  function updateUiLanguageChrome() {
    const s = UI_STRINGS[uiLang()];
    dialog.refresh();
    const english=uiLang()==='en';
    const wording={
      uiCardTitle:['武汉风貌巴公邸酒店','Bagong House Hotel'],
      uiCardDesc:['巴诺夫兄弟出资兴建，1910 年建成','Funded by the Panoff brothers. Completed in 1910.'],
      uiFactAddrLabel:['地址','Address'],uiFactAddrVal:['江岸区洞庭街78号附近（黎黄陂路路口）','Near 78 Dongting Street, at Lihuangpi Road'],
      uiFactStayLabel:['入住 / 退房','Check-in / out'],uiFactStayVal:['14:00 / 12:00 · 示例须知','14:00 / noon · Sample policy'],
      uiFactSaigLabel:['主会场','Venue'],uiFactSaigVal:['平和打包厂 · 青岛路10号 · 步行约 6–8 分钟','Pinghe Packing Plant, 10 Qingdao Road · 6–8 min walk'],
      uiFactSourceLabel:['史实出处','Sources'],uiFactSourceVal:['《武汉旅游产品手册2026》P65 · P66 · P183 · P202','Wuhan Tourism Handbook 2026, pp. 65, 66, 183, 202']
    };
    for(const [key,values] of Object.entries(wording)) byId(key).textContent=values[english?1:0];
    byId('btnLangAuto').textContent=english?'Auto':'自动';
    byId('kbStatPill').textContent=english?'Guest guide':'双语指南';
    document.documentElement.lang = uiLang() === 'en' ? 'en' : 'zh-CN';
    byId('uiBrandTitle').textContent = s.brandTitle;
    byId('uiBrandSub').textContent = s.brandSub;
    byId('uiTopHandoff').textContent = s.topHandoff;
    byId('uiVoiceLabel').textContent = autoVoice ? s.voiceOn : s.voiceOff;
    byId('uiPrivacyRibbon').innerHTML = s.privacy;
    byId('uiQuickTitle').textContent = s.quickTitle;
    byId('uiChatHeaderTitle').textContent = s.chatTitle;
    byId('uiChatHeaderNote').textContent = s.chatNote;
    setLabel('tabHistory', s.tabHistory);
    setLabel('tabStay', s.tabStay);
    setLabel('tabNearby', s.tabNearby);
    setLabel('tabTransport', s.tabTransport);
    chatInput.placeholder = s.placeholder;
    setLabel('btnSend', s.send);
    byId('uiInputHandoff').textContent = s.inputHandoff;
    renderQuickChips();
    renderWelcome();
    renderVoiceState({ ...voice.state, readiness: voice.readiness });
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatMessage(chatInput.value);
  });

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.lang-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      dialog.hangup();langMode = btn.dataset.lang;
      updateUiLanguageChrome();
    });
  });

  document.querySelectorAll('.cat-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tab').forEach((t) => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-pressed', String(t === tab));
      });
      activeCat = tab.dataset.cat;
      renderQuickChips();
    });
  });

  byId('quick-topic').addEventListener('change',e=>{
    Array.from(document.querySelectorAll('.cat-tab')).find(b=>b.dataset.cat===e.target.value)?.click();
  });
  byId('voiceStatus')?.addEventListener('click',()=>dialog.hangup());

  byId('btnTopHandoff').addEventListener('click', () => openHandoffModal());
  byId('btnInputHandoff').addEventListener('click', () => openHandoffModal(chatInput.value.trim()));

  onRefreshMessage(refreshGuestTickets);

  // ---------------- 启动 ----------------
  (async () => {
    updateUiLanguageChrome();
    voice.probe();
    await refreshGuestTickets();
    setInterval(refreshGuestTickets, 1500);
  })();

  return { embed };
}
