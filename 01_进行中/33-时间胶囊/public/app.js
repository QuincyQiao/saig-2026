import { composeLetterDraft } from './letter-draft.js';
import { generateCommemorativeSvg } from './letter-art.js';
import { describeStep, letterWords, localQuestion, stepOptions } from './interview.js';
import { evaluateFidelity } from './fidelity.js';
import { downloadNdef } from './nfc.js';

/**
 * Mark印时间胶囊 — Pure vanilla ESM client application (zero external dependencies).
 */

const state = {
  appMode: 'split', // 'split' | 'writer' | 'auditor'
  shareBaseUrl: '',
  ledgerPollTimer: null,
  ledgerInFlight: false,
  steps: [],
  virtualSamples: [],
  currentStepIdx: 0,
  timerStartedAt: null,
  elapsedSeconds: 0,
  timerHandle: null,
  answers: {
    authorAlias: '',
    salutation: '',
    step1_moment: '',
    step2_smallThing: '',
    step3_keywords: [],
    step4_question: '',
    step5_tone: 'warm',
    moodTag: 'warm',
    seasonTag: 'autumn',
  },
  draft: null,
  draftSvg: '',
  editedLetter: '',
  editMode: 'anchor', // 'anchor' | 'manual'
  activeAnchorIndex: -1,
  sealedResult: null,
  aiJudgement: null,
  aiJudging: false,
};

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function icon(name, extra = '') {
  return `<svg class="ico${extra ? ' ' + extra : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function formatMMSS(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function startTimerIfNeeded() {
  if (state.timerHandle) return;
  state.timerStartedAt = Date.now() - state.elapsedSeconds * 1000;
  state.timerHandle = setInterval(() => {
    state.elapsedSeconds = Math.floor((Date.now() - state.timerStartedAt) / 1000);
    renderTimer();
  }, 500);
  renderTimer();
}

function resetTimer() {
  if (state.timerHandle) clearInterval(state.timerHandle);
  state.timerHandle = null;
  state.elapsedSeconds = 0;
  state.timerStartedAt = null;
  renderTimer();
}

function renderTimer() {
  const clockEl = document.getElementById('elapsedTimer');
  const statusEl = document.getElementById('timerStatus');
  if (!clockEl) return;
  clockEl.textContent = formatMMSS(state.elapsedSeconds);
  const fill = document.getElementById('timerFill');
  if (fill) {
    fill.style.transform = `scaleX(${Math.min(1, state.elapsedSeconds / 180)})`;
    fill.classList.toggle('over', state.elapsedSeconds > 180);
  }
  if (state.elapsedSeconds === 0) {
    statusEl.textContent = '从第一句话开始计时';
  } else if (state.elapsedSeconds <= 180) {
    const remain = 180 - state.elapsedSeconds;
    statusEl.textContent = `三分钟还剩 ${formatMMSS(remain)}`;
  } else {
    statusEl.textContent = '已超过 3 分钟，不着急，慢慢写完最重要';
  }
}

/* ---------- Navigation & Stage Switching ---------- */

function resolveInitialMode() {
  const params = new URLSearchParams(window.location.search);
  const role = (params.get('role') || '').trim().toLowerCase();
  const view = (params.get('view') || '').trim().toLowerCase();
  if (role === 'writer' || view === 'writer' || view === 'plaza') return 'writer';
  if (role === 'auditor' || view === 'auditor' || view === 'audit') return 'auditor';
  return view === 'split' ? 'split' : 'writer';
}

function setAppMode(nextMode, updateUrl = true) {
  const mode = ['split', 'writer', 'auditor'].includes(nextMode) ? nextMode : 'split';
  state.appMode = mode;
  document.body.dataset.mode = mode;
  if (mode === 'writer') document.querySelector('.topbar-meta')?.prepend(document.getElementById('qrBtn'));
  else document.getElementById('roleBar')?.append(document.getElementById('qrBtn'));

  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.roleSwitch === mode);
  });

  const tagEl = document.getElementById('topbarRoleTag');
  if (tagEl) {
    if (mode === 'writer') {
      tagEl.innerHTML = `${icon('lock')}私信 · 仅本人可读`;
    } else if (mode === 'auditor') {
      tagEl.innerHTML = `${icon('shield')}管理员公证台 · 零正文存证视角`;
    } else {
      tagEl.innerHTML = `${icon('lock')}双屏隐私隔离 · 写信端与公证台分离`;
    }
  }

  if (updateUrl) {
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('role');
      nextUrl.searchParams.delete('view');
      if (mode === 'split') nextUrl.searchParams.set('view', 'split');
      else nextUrl.searchParams.set('role', mode);
      window.history.replaceState(null, '', nextUrl.toString());
    } catch {
      // Ignore history errors in constrained sandboxes
    }
  }

  if (mode === 'split' || mode === 'auditor') {
    loadAuditorConsole();
    if (!state.ledgerPollTimer) {
      state.ledgerPollTimer = setInterval(() => {
        if (state.appMode === 'split' || state.appMode === 'auditor') {
          loadAuditorConsole();
        }
      }, 2000);
    }
  } else if (state.ledgerPollTimer) {
    clearInterval(state.ledgerPollTimer);
    state.ledgerPollTimer = null;
  }
}

function switchMainView(viewName) {
  const target = viewName === 'plaza' ? 'plaza' : 'studio';
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === target);
  });
  ['studio', 'plaza'].forEach((name) => {
    document.getElementById(`view-${name}`).classList.toggle('hidden', name !== target);
  });
  if (target === 'plaza') loadPublicPlaza();
}

function switchStudioStage(stageName) {
  document.body.dataset.stage = stageName;
  window.scrollTo({top: 0, behavior: 'instant'});
  ['interview', 'review', 'sealed'].forEach((s) => {
    document.getElementById(`stage-${s}`).classList.toggle('hidden', s !== stageName);
  });
  const order = { interview: 0, review: 1, sealed: 2 };
  const activeIdx = order[stageName];
  ['interview', 'review', 'sealed'].forEach((s, i) => {
    const pill = document.getElementById(`ribbon-${s}`);
    pill.classList.toggle('active', i === activeIdx);
    pill.classList.toggle('done', i < activeIdx);
  });
}

/* ---------- Interview Step Rendering ---------- */

function isStepFilled(idx) {
  const a = state.answers;
  if (idx === 0) return a.step1_moment.trim().length > 0;
  if (idx === 1) return a.step2_smallThing.trim().length > 0;
  if (idx === 2) return a.step3_keywords.length > 0 && a.step3_keywords.length <= 3;
  if (idx === 3) return a.step4_question.trim().length > 0;
  if (idx === 4) return Boolean(a.step5_tone);
  return false;
}

function interviewHint(message, reveal = false) {
  const el = document.getElementById('interviewError');
  if (el.textContent !== message) el.textContent = message;
  const input = document.querySelector('#stepInputMount textarea, #keywordsInput');
  if (input) {
    input.setAttribute('aria-describedby', el.id);
    input.setAttribute('aria-invalid', String(!isStepFilled(state.currentStepIdx) && Boolean(message)));
    if (reveal) input.focus({preventScroll:true});
  }
  if (message && reveal) el.scrollIntoView({block:'center',behavior:'instant'});
}

function missingAnswer() {
  if (state.currentStepIdx === 2) return state.answers.step3_keywords.length > 3
    ? '最多留下三个词。你写的词都还在，请选好再继续。' : '写下或点选一到三个关键词，就能继续。';
  if (state.currentStepIdx === 4) return '请选择一种写信的语气。';
  return '写几个字或点选一条灵感，就能继续。';
}

function renderLiveSummary() {
  if (isStepFilled(state.currentStepIdx)) interviewHint('');
  else if (state.currentStepIdx === 2 && state.answers.step3_keywords.length > 3) interviewHint(missingAnswer());
  const list = document.getElementById('liveSummaryList');
  const a = state.answers;
  const rows = [
    { label: '1. 此刻坐标与心情', val: a.step1_moment || '尚未填写' },
    { label: '2. 最想记住的小事', val: a.step2_smallThing || '尚未填写' },
    { label: '3. 给十年后的词', val: a.step3_keywords.length ? a.step3_keywords.join(' · ') : '尚未选择' },
    { label: '4. 十年后最想确认的事', val: a.step4_question || '尚未填写' },
    {
      label: '5. 信件语气与氛围',
      val: `${(state.steps[4]?.tones?.find((t) => t.id === a.step5_tone)?.label) || '温柔娓娓道来'}`,
    },
  ];
  list.innerHTML = rows
    .map((r) => `<li class="summary-item"><strong>${esc(r.label)}</strong><span>${esc(r.val)}</span></li>`)
    .join('');
}

function bindVoiceRecognition(button, onTranscript) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const statusEl = button.parentElement.querySelector('.voice-hint');
  if (!SpeechRec || !('processLocally' in SpeechRec.prototype)) {
    button.addEventListener('click', () => {
      if (statusEl) statusEl.textContent = '当前浏览器不支持本地语音听写，可直接打字或点击下方灵感参考。';
    });
    return;
  }
  let rec = null;
  let active = false;
  button.addEventListener('click', () => {
    startTimerIfNeeded();
    if (active && rec) {
      rec.stop();
      return;
    }
    rec = new SpeechRec();
    rec.processLocally = true;
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.continuous = false;
    active = true;
    button.classList.add('recording');
    button.innerHTML = `${icon('mic')}正在聆听…点击停止`;
    if (statusEl) statusEl.textContent = '请自然说出你想留给十年后自己的话…';

    rec.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript || '';
      if (text && button.isConnected) onTranscript(text);
    };
    rec.onerror = () => {
      if (statusEl) statusEl.textContent = '未检测到麦克风输入，请直接键入文字。';
    };
    rec.onend = () => {
      active = false;
      button.classList.remove('recording');
      button.innerHTML = `${icon('mic')}语音口述输入`;
    };
    try { rec.start(); } catch {
      rec.onerror();
      rec.onend();
    }
  });
}

let coachRequest;
function cancelCoach() {
  coachRequest?.abort();
  coachRequest = null;
}

// Each click asks for one follow-up. Sending or recording an answer is never automatic.
function bindCoach(step, input) {
  const btn = document.getElementById('askFollowUp');
  const feedback = document.getElementById('followUpText');
  let previous;
  const reset = () => {
    cancelCoach();
    btn.disabled = false;
    btn.textContent = '换个角度问我';
    feedback.textContent = '';
    previous = null;
  };
  input.addEventListener('input', reset);
  btn.addEventListener('click', async () => {
    const shape = describeStep(step.index, input.value);
    const req = coachRequest = new AbortController();
    btn.disabled = true;
    // Show a useful prompt immediately, even on a slow connection.
    feedback.textContent = localQuestion(shape, previous);
    const deadline = setTimeout(() => req.abort(), 7000);
    try {
      const res = await fetch('./api/guide/followup', {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:req.signal,
        body:JSON.stringify({...shape, previous}),
      });
      const result = await res.json();
      if (coachRequest !== req || !btn.isConnected || !res.ok) return;
      previous = result.focus;
      feedback.textContent = (result.usedAi ? 'AI 追问 · ' : '本机提示 · ') + result.question;
    } catch {
      if (coachRequest === req) {
        const options = stepOptions(shape);
        previous = options.find(k => k !== previous) || options[0];
      }
    } finally {
      clearTimeout(deadline);
      if (coachRequest === req) {
        btn.disabled = false;
        btn.textContent = '换个问题';
        coachRequest = null;
      }
    }
  });
}

function renderCurrentStep() {
  cancelCoach();
  const step = state.steps[state.currentStepIdx];
  if (!step) return;

  const previous = [null, state.answers.step1_moment, state.answers.step2_smallThing,
    state.answers.step3_keywords.join('、'), state.answers.step4_question][state.currentStepIdx];
  const echo = previous?.trim().replace(/\s+/g, ' ');
  document.getElementById('stepPace').textContent =
    `建议 ${step.targetSeconds} 秒 · 留 1 分钟核对封存` +
    (echo ? ` · 刚才你说「${echo.slice(0, 24)}${echo.length > 24 ? '…' : ''}」` : '');
  document.getElementById('stepIndexNum').textContent = String(step.index);
  document.getElementById('stepTitle').textContent = step.title;
  document.getElementById('stepPrompt').textContent = step.prompt;
  document.getElementById('stepSubPrompt').textContent = step.subPrompt;
  document.getElementById('interviewError').textContent = '';

  // Step dots
  const shortLabels = ['此刻心情', '难忘小事', '关键词', '十年一问', '语气落款'];
  const dotsWrap = document.getElementById('stepDots');
  dotsWrap.innerHTML = state.steps
    .map(
      (s, i) =>
        `<button type="button" class="step-dot ${i === state.currentStepIdx ? 'active' : ''} ${
          isStepFilled(i) ? 'filled' : ''
        }" data-step-jump="${i}" aria-current="${i === state.currentStepIdx ? 'step' : 'false'}"><span class="dot-num">${s.index}</span><span class="dot-label">${esc(shortLabels[i] || s.title.slice(0, 4))}</span></button>`
    )
    .join('');
  dotsWrap.querySelectorAll('[data-step-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentStepIdx = Number(btn.dataset.stepJump);
      renderCurrentStep();
    });
  });

  // Mount input area
  const mount = document.getElementById('stepInputMount');
  const bubble = document.querySelector('.companion-bubble');
  [mount, bubble].forEach((el) => {
    if (!el) return;
    el.classList.remove('step-swap');
    void el.offsetWidth;
    el.classList.add('step-swap');
  });

  if (step.id === 'step1_moment' || step.id === 'step2_smallThing' || step.id === 'step4_question') {
    const val = state.answers[step.id] || '';
    mount.innerHTML = `
      <textarea id="activeStepTextarea" class="input-area" placeholder="${esc(step.placeholder)}">${esc(val)}</textarea>
      <div class="voice-bar">
        <button type="button" class="voice-btn" id="voiceDictateBtn">${icon('mic')}语音口述输入</button>
        <span class="muted-xs voice-hint">仅在支持设备端听写时开启麦克风</span>
      </div>
      <div class="follow-up">
        <button type="button" class="chip-btn" id="askFollowUp">换个角度问我</button>
        <span class="muted-xs">AI 只看缺哪类细节，原话留在本机</span>
        <p role="status" id="followUpText"></p>
      </div>
      <details class="inspiration-box">
        <summary class="inspiration-title">${icon('spark')}看看可以怎样起笔</summary>
        <div class="chip-list">
          ${(step.quickInspirations || [])
            .map((ins, i) => `<button type="button" class="chip-btn" data-ins="${i}">${esc(ins)}</button>`)
            .join('')}
        </div>
      </details>
    `;
    const ta = document.getElementById('activeStepTextarea');
    bindCoach(step, ta);
    ta.addEventListener('input', () => {
      startTimerIfNeeded();
      state.answers[step.id] = ta.value;
      renderLiveSummary();
    });
    mount.querySelectorAll('[data-ins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startTimerIfNeeded();
        const phrase = step.quickInspirations[Number(btn.dataset.ins)];
        if (ta.value.trim() && !confirm('用这句灵感替换当前回答？')) return;
        ta.value = phrase;
        ta.dispatchEvent(new Event('input', {bubbles:true}));
      });
    });
    bindVoiceRecognition(document.getElementById('voiceDictateBtn'), (text) => {
      ta.value = ta.value ? `${ta.value}，${text}` : text;
      ta.dispatchEvent(new Event('input', {bubbles:true}));
    });
  } else if (step.id === 'step3_keywords') {
    const selected = state.answers.step3_keywords || [];
    const words = letterWords(state.answers);
    mount.innerHTML = `
      <input type="text" id="keywordsInput" value="${esc(selected.join('、'))}" placeholder="${esc(step.placeholder)}" />
      <p class="muted-xs kw-count">已选 <strong class="tnum" id="kwCountNum">${selected.length}</strong> / 3 个关键词 · 可自由输入或点选下方印章词</p>
      <div class="inspiration-box">
        <p class="inspiration-title">${icon('seal')}${words.length ? '从你的原话里挑词' : '时光关键词印章'} · 最多 3 个</p>
        <div class="chip-list">
          ${(words.length ? words : step.suggestedKeywords || [])
            .map(
              (kw) =>
                `<button type="button" class="chip-btn ${selected.includes(kw) ? 'selected' : ''}" data-kw="${esc(kw)}">${esc(kw)}</button>`
            )
            .join('')}
        </div>
      </div>
    `;
    const inp = document.getElementById('keywordsInput');
    const syncKeywords = (arr) => {
      state.answers.step3_keywords = arr;
      inp.value = state.answers.step3_keywords.join('、');
      document.getElementById('kwCountNum').textContent = String(state.answers.step3_keywords.length);
      mount.querySelectorAll('[data-kw]').forEach((b) => {
        b.classList.toggle('selected', state.answers.step3_keywords.includes(b.dataset.kw));
      });
      renderLiveSummary();
    };
    inp.addEventListener('input', () => {
      startTimerIfNeeded();
      const parsed = inp.value
        .split(/[、,，;；\s/|]+/u)
        .map((s) => s.trim())
        .filter(Boolean);
      state.answers.step3_keywords = parsed;
      document.getElementById('kwCountNum').textContent = String(parsed.length);
      mount.querySelectorAll('[data-kw]').forEach((b) => {
        b.classList.toggle('selected', parsed.includes(b.dataset.kw));
      });
      renderLiveSummary();
    });
    mount.querySelectorAll('[data-kw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startTimerIfNeeded();
        const kw = btn.dataset.kw;
        const curr = [...state.answers.step3_keywords];
        const idx = curr.indexOf(kw);
        if (idx >= 0) curr.splice(idx, 1);
        else if (curr.length < 3) curr.push(kw);
        else {
          interviewHint('最多三个词，请先取消一个再选。', true);
          return;
        }
        document.getElementById('interviewError').textContent = '';
        syncKeywords(curr);
      });
    });
  } else if (step.id === 'step5_tone') {
    mount.innerHTML = `
      <div class="tone-grid">
        ${(step.tones || [])
          .map(
            (t) => `
          <button type="button" class="tone-card ${state.answers.step5_tone === t.id ? 'selected' : ''}" data-tone="${esc(t.id)}">
            <strong>${esc(t.label)}</strong>
            <span>${esc(t.desc)}</span>
          </button>`
          )
          .join('')}
      </div>
      <div class="meta-select-row">
        <div>
          <label class="field-label" for="salutationInput">开头称呼（选填）</label>
          <input type="text" id="salutationInput" value="${esc(state.answers.salutation)}" placeholder="例如：亲爱的十年后的我" />
        </div>
        <div>
          <label class="field-label" for="authorAliasInput">落款署名（选填）</label>
          <input type="text" id="authorAliasInput" value="${esc(state.answers.authorAlias)}" placeholder="例如：此刻的自己" />
        </div>
      </div>
      <div class="meta-select-row">
        <div>
          <label class="field-label" for="seasonSelect">纪念配图季节氛围</label>
          <select id="seasonSelect">
            <option value="autumn" ${state.answers.seasonTag === 'autumn' ? 'selected' : ''}>秋 · 东湖落金</option>
            <option value="winter" ${state.answers.seasonTag === 'winter' ? 'selected' : ''}>冬 · 孤灯映雪</option>
            <option value="spring" ${state.answers.seasonTag === 'spring' ? 'selected' : ''}>春 · 新芽微光</option>
            <option value="summer" ${state.answers.seasonTag === 'summer' ? 'selected' : ''}>夏 · 晚风星河</option>
          </select>
        </div>
        <div>
          <label class="field-label" for="moodSelect">纪念配图情绪微光</label>
          <select id="moodSelect">
            <option value="warm" ${state.answers.moodTag === 'warm' ? 'selected' : ''}>温柔微光</option>
            <option value="hopeful" ${state.answers.moodTag === 'hopeful' ? 'selected' : ''}>满怀期许</option>
            <option value="calm" ${state.answers.moodTag === 'calm' ? 'selected' : ''}>安静澄澈</option>
            <option value="determined" ${state.answers.moodTag === 'determined' ? 'selected' : ''}>笃定前行</option>
          </select>
        </div>
      </div>
    `;
    mount.querySelectorAll('[data-tone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        startTimerIfNeeded();
        state.answers.step5_tone = btn.dataset.tone;
        mount.querySelectorAll('[data-tone]').forEach((b) => b.classList.toggle('selected', b === btn));
        renderLiveSummary();
      });
    });
    document.getElementById('salutationInput').addEventListener('input', (e) => {
      state.answers.salutation = e.target.value;
    });
    document.getElementById('authorAliasInput').addEventListener('input', (e) => {
      state.answers.authorAlias = e.target.value;
    });
    document.getElementById('seasonSelect').addEventListener('change', (e) => {
      state.answers.seasonTag = e.target.value;
    });
    document.getElementById('moodSelect').addEventListener('change', (e) => {
      state.answers.moodTag = e.target.value;
    });
  }

  // Nav buttons
  const prevBtn = document.getElementById('prevStepBtn');
  const nextBtn = document.getElementById('nextStepBtn');
  const composeBtn = document.getElementById('composeDraftBtn');
  prevBtn.disabled = state.currentStepIdx === 0;
  const isLast = state.currentStepIdx === state.steps.length - 1;
  nextBtn.classList.toggle('hidden', isLast);
  composeBtn.classList.toggle('hidden', !isLast);

  renderLiveSummary();
}

/* ---------- Stage 2: Draft Composition & Anchor Highlighting ---------- */

async function requestDraftCompose() {
  cancelCoach();
  const errEl = document.getElementById('interviewError');
  errEl.textContent = '';
  const missing = state.steps.findIndex((_, i) => !isStepFilled(i));
  if (missing !== -1) {
    state.currentStepIdx = missing;
    renderCurrentStep();
    interviewHint(missingAnswer(), true);
    return;
  }

  try {
    const draft = composeLetterDraft({ ...state.answers, elapsedSeconds: state.elapsedSeconds });
    const data = {draft, previewSvg: generateCommemorativeSvg(draft)};
    invalidateConfirmation();
    state.draft = data.draft;
    state.draftSvg = data.previewSvg;
    state.editedLetter = data.draft.fullLetter;
    state.editMode = 'anchor';
    state.activeAnchorIndex = -1;
    document.getElementById('aiOverrideDrawer')?.classList.add('hidden');
    const ovFb = document.getElementById('aiOverrideFeedback');
    if (ovFb) {
      ovFb.textContent = '';
      ovFb.className = 'feedback-msg';
    }

    renderDraftReview();
    switchStudioStage('review');
  } catch (err) {
    interviewHint('未能整理草稿。回答仍在本页，请重试。', true);
  }
}

function buildHighlightedHtml(letterText, anchors) {
  // Select ranges on the original text. Never search inside generated HTML.
  const ranges = [];
  const indexed = anchors.map((a, idx) => ({ ...a, idx }))
    .filter(a => a.exactMatch && a.originalPhrase)
    .sort((a, b) => Number(b.idx === state.activeAnchorIndex) - Number(a.idx === state.activeAnchorIndex)
      || b.originalPhrase.length - a.originalPhrase.length);
  for (const { originalPhrase, idx } of indexed) {
    let start = letterText.indexOf(originalPhrase);
    while (start >= 0) {
      const end = start + originalPhrase.length;
      if (!ranges.some(r => start < r.end && end > r.start)) {
        ranges.push({ start, end, idx });
        break;
      }
      start = letterText.indexOf(originalPhrase, start + 1);
    }
  }
  let pos = 0;
  let html = '';
  for (const { start, end, idx } of ranges.sort((a, b) => a.start - b.start)) {
    html += esc(letterText.slice(pos, start));
    html += `<mark class="anchor-mark ${idx === state.activeAnchorIndex ? 'active-anchor' : ''}" data-anchor-idx="${idx}">${esc(letterText.slice(start, end))}</mark>`;
    pos = end;
  }
  return html + esc(letterText.slice(pos));
}

let sealKey = null;
let sealSeconds = 0;
function invalidateConfirmation() {
  sealKey = null;
  discardReview();
  document.getElementById('ownerConfirmCheckbox').checked = false;
  document.getElementById('sealFeedback').textContent = '';
  syncConfirmState();
}

/* ---------- Owner confirmation visual state & pre-seal check card ---------- */

function syncConfirmState() {
  const checked = document.getElementById('ownerConfirmCheckbox').checked;
  const card = document.getElementById('confirmSealCard');
  const label = document.getElementById('sealStateLabel');
  if (card) card.classList.toggle('is-confirmed', checked);
  if (label) label.textContent = checked ? '本人已确认 · 点击下方按钮正式封存' : '待本人确认 · 尚未保存';
  const row = document.getElementById('checkConfirmRow');
  if (row) {
    row.className = `check-item ${checked ? 'is-ok' : 'is-hold'}`;
    row.querySelector('.check-value').textContent = checked
      ? '已勾选，仍需你点击封存'
      : '还没确认，信件尚未保存';
  }
}

function updatePassphraseMeter() {
  const input = document.getElementById('sealPassphraseInput');
  const meter = document.getElementById('passphraseCount');
  if (!input || !meter) return;
  const len = Array.from(input.value.trim()).length;
  meter.textContent = len >= 4 ? `${len} 字 · 已达要求` : `${len} 字 · 至少 4 字`;
  meter.classList.toggle('is-ok', len >= 4);
}

const PRIVACY_PATTERNS = [
  { label: '手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/ },
  { label: '证件号', re: /(?<!\d)\d{17}[\dXx](?![\dXx])/ },
  { label: '邮箱', re: /[\w.+-]+@[\w-]+\.[\w.-]+/ },
  { label: '门牌号', re: /\d+\s*(?:号楼|栋|单元|室)/ },
];

function readabilityOf(text) {
  const chars = Array.from(text.replace(/\s+/g, '')).length;
  const sentences = text.split(/[。！？!?…；;\n]+/u).map((t) => t.trim()).filter(Boolean).length || 1;
  const paragraphs = text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).length;
  const avg = Math.round(chars / sentences);
  const label = avg <= 38 ? '舒适易读' : avg <= 60 ? '句子略长' : '偏长，建议断句';
  return { chars, sentences, paragraphs, avg, label, ok: avg <= 60 };
}

const DECISION_TONE_MAP = {
  READY_TO_SEAL: 'ok',
  POLISH_SUGGESTED: 'hold',
  CONFIRM_REQUIRED: 'hold',
  REDLINE_BLOCKED: 'warn',
};

const RISK_FLAG_LABELS = {
  id_card_detected: '疑似身份证号',
  bank_card_detected: '疑似银行卡号',
  password_or_secret_detected: '疑似密码/密钥',
  phone_number_detected: '疑似手机号',
  other_person_privacy_detected: '疑似他人隐私住址',
  self_harm_high_risk: '高危自伤倾向',
  prohibited_content_detected: '违禁高危词',
  email_address_detected: '电子邮箱',
  owner_confirmation_missing: '未勾选本人确认',
  missing_time_anchor: '缺少时间锚点',
  weak_time_anchor: '时间锚点偏弱',
  missing_future_context: '缺少未来约定语境',
  missing_future_promise: '建议补充十年约定',
  letter_too_brief: '篇幅过短',
  letter_brief: '篇幅偏短',
  long_sentences: '长句建议断句',
  needs_paragraph_breaks: '建议分段',
  low_fidelity: '原话保留率偏低',
};

function formatRiskFlag(flag) {
  return RISK_FLAG_LABELS[flag] || '请复核内容';
}

function decisionLabel(key) {
  return ({ READY_TO_SEAL: '可封存', POLISH_SUGGESTED: '建议润色', CONFIRM_REQUIRED: '待本人确认', REDLINE_BLOCKED: '请先修改' })[key] || '待检查';
}

function auditLabel(key) {
  return ({CAPSULE_SEALED_PRIVATE:'私密封存',PUBLIC_CONSENT_GRANTED:'本人授权',PUBLIC_CONSENT_REVOKED:'本人撤回',
    AI_JUDGE_REDLINE_BLOCKED:'敏感内容检查',AI_JUDGE_CONFIRM_REQUIRED:'待本人确认',UNCONFIRMED_SAVE_BLOCKED:'尚未确认',
    UNLOCK_SUCCESS:'本人开启',OWNER_READ:'本人读取'})[key] || '访问校验';
}

function renderLetterCheck(report) {
  const list = document.getElementById('checkList');
  if (!list || !state.draft) return;
  const text = state.editedLetter || '';
  const d = state.draft;
  const read = readabilityOf(text);
  const localHits = PRIVACY_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.label);
  const fidelityScore = Number(report?.fidelityScore ?? 0);
  const confirmed = document.getElementById('ownerConfirmCheckbox').checked;
  const j = state.aiJudgement;

  const badgeEl = document.getElementById('aiDecisionBadge');
  const sourceBadgeEl = document.getElementById('aiModelSourceBadge');
  const verdictBox = document.getElementById('checkVerdict');
  const verdictLabelEl = document.getElementById('checkVerdictLabel');
  const verdictScoreEl = document.getElementById('checkVerdictScore');
  const verdictFillEl = document.getElementById('checkVerdictFill');
  const verdictMetaEl = document.getElementById('aiVerdictMeta');
  const overrideBannerEl = document.getElementById('aiOverrideBanner');

  const decision = j?.decision || (localHits.length ? 'REDLINE_BLOCKED' : (confirmed ? 'READY_TO_SEAL' : 'CONFIRM_REQUIRED'));
  const toneClass = DECISION_TONE_MAP[decision] || 'hold';
  const count = report?.anchors?.length || 0;
  const matches = report?.exactCount || 0;
  document.getElementById('runAiJudgeBtn').disabled = state.aiJudging || !read.chars;
  const firstMiss = report?.anchors?.find(a => !a.exactMatch);
  const verdictText = ({
    READY_TO_SEAL: '请记好口令，再亲手封存。', POLISH_SUGGESTED: '可以补一句当时的时间或地点。',
    CONFIRM_REQUIRED: '读一遍，看看是不是你想说的话。', REDLINE_BLOCKED: '请修改需要保护的内容，再重新检查。',
  })[decision] || '请核对你的原话。';

  verdictBox.className = `check-verdict is-${toneClass}`;
  if (badgeEl) badgeEl.textContent = j || localHits.length ? decisionLabel(decision) : (confirmed ? '已勾选' : '未确认');
  if (verdictLabelEl) verdictLabelEl.textContent = verdictText;
  if (verdictScoreEl) verdictScoreEl.textContent = `保留原话 ${matches}/${count}`;
  if (verdictFillEl) verdictFillEl.style.transform = `scaleX(${count ? matches / count : 0})`;

  if (sourceBadgeEl) sourceBadgeEl.textContent = state.aiJudging ? '核对中…' : (j ? '已核对' : '本机核对');
  if (verdictMetaEl) verdictMetaEl.textContent = reviewError || (j
    ? '仅提供修改建议。改动后需重新核对。'
    : '点击「提交草稿核对」才会把当前正文送到本站检查。模型只看结构摘要。');
  if (firstMiss && !localHits.length && !j && verdictLabelEl) {
    verdictLabelEl.textContent = `${firstMiss.stepLabel} 有改写，请确认仍是你的意思。`;
  }

  if (overrideBannerEl) {
    if (j?.override) {
      overrideBannerEl.classList.remove('hidden');
      overrideBannerEl.innerHTML = `<strong>已人工一键覆写留痕：</strong>${esc(decisionLabel(j.override.previous_decision))} → <code>${esc(decisionLabel(j.override.decision))}</code> · ${esc(j.override.reason)}（${esc(new Date(j.override.overridden_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))}）`;
    } else {
      overrideBannerEl.classList.add('hidden');
      overrideBannerEl.innerHTML = '';
    }
  }

  const riskFlags = Array.isArray(j?.risk_flags) ? j.risk_flags : [];
  const privacyFlags = riskFlags.filter((f) => [
    'id_card_detected',
    'bank_card_detected',
    'password_or_secret_detected',
    'phone_number_detected',
    'other_person_privacy_detected',
    'self_harm_high_risk',
    'prohibited_content_detected',
    'email_address_detected',
  ].includes(f));
  const hasPrivacyBlock = decision === 'REDLINE_BLOCKED' || privacyFlags.length > 0 || localHits.length > 0;
  const privacyDesc = hasPrivacyBlock
    ? `命中 ${esc((privacyFlags.length ? privacyFlags.map(formatRiskFlag) : localHits).join('、'))}，请核对后修改`
    : '未发现常见的证件、卡号或手机号';

  const toneSummary = d.toneLabel || '自然叙述';
  const evidenceList = report?.anchors?.map(a => a.exactMatch ? '已保留原话' : '请复核改写处') || [];
  const reasoningText = hasPrivacyBlock ? '请检查个人资料和敏感信息。'
    : firstMiss ? `${firstMiss.stepLabel} 与访谈不同。可编辑，或保留你的改写。`
    : `原话均已保留。平均每句 ${read.avg} 字，${read.label}。`;
  const actionText = verdictText;

  list.innerHTML = `
    <li class="check-item ${hasPrivacyBlock ? 'is-warn' : 'is-ok'}">
      ${icon('shield')}
      <div>
        <span class="check-key">隐私与红线边界</span>
        <span class="check-value">${privacyDesc}</span>
        ${riskFlags.length ? `<span class="evidence-chips">${riskFlags.map((f) => `<span class="evidence-chip">${esc(formatRiskFlag(f))}</span>`).join('')}</span>` : ''}
      </div>
    </li>
    <li class="check-item ${decision === 'REDLINE_BLOCKED' ? 'is-warn' : 'is-ok'}">
      ${icon('tone')}
      <div>
        <span class="check-key">情感基调评估</span>
        <span class="check-value">${esc(toneSummary)}</span>
      </div>
    </li>
    <li class="check-item ${read.ok && !firstMiss ? 'is-ok' : 'is-hold'}">
      ${icon('lines')}
      <div>
        <span class="check-key">十年可读性与原话保真</span>
        <span class="check-value"><span class="tnum">${read.chars}</span> 字 · <span class="tnum">${read.paragraphs}</span> 段 · 原话匹配 <span class="tnum">${fidelityScore}%</span></span>
        ${evidenceList.length ? `<span class="evidence-chips">${evidenceList.slice(0, 4).map((e) => `<span class="evidence-chip">${esc(e)}</span>`).join('')}</span>` : ''}
      </div>
    </li>
    <li class="check-item ${confirmed ? 'is-ok' : 'is-hold'}" id="checkConfirmRow">
      ${icon('seal')}
      <div>
        <span class="check-key">本人确认</span>
        <span class="check-value">${confirmed ? '已勾选，仍需你点击封存' : '还没确认，信件尚未保存'}</span>
      </div>
    </li>
    <li class="check-item ${toneClass === 'warn' ? 'is-warn' : (toneClass === 'ok' ? 'is-ok' : 'is-hold')}">
      ${icon('spark')}
      <div>
        <span class="check-key">修改建议</span>
        <span class="check-value">${esc(reasoningText)}</span>
        <span class="muted-xs">建议动作：${esc(actionText)}</span>
      </div>
    </li>
  `;
}

let judgeRevision = 0;
let requestController;
let reviewError = '';
function discardReview() {
  requestController?.abort();
  requestController = null;
  reviewError = '';
  judgeRevision++;
  state.aiJudgement = null;
  state.aiJudging = false;
  document.getElementById('aiOverrideFeedback').textContent = '';
}

async function requestAiJudge() {
  if (!state.draft || state.aiJudging) return;
  const rev = ++judgeRevision;
  reviewError = '';
  requestController = new AbortController();
  const letterText = (document.getElementById('letterEditTextarea')?.value || state.editedLetter || '').trim();
  if (!letterText) return;
  state.aiJudging = true;
  renderLetterCheck(state.draft?.fidelityReport);
  try {
    const res = await fetch('./api/ai/judge', {
      signal:requestController.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        letterText,
        ownerConfirmed: Boolean(document.getElementById('ownerConfirmCheckbox')?.checked),
        fidelityScore: state.draft.fidelityReport.fidelityScore,
        tone: state.draft?.tone || state.answers.step5_tone,
        toneLabel: state.draft?.toneLabel || '',
        moodTag: state.answers.moodTag,
        seasonTag: state.answers.seasonTag,
        keywords: state.draft.keywords.filter(k => letterText.includes(k)),
      }),
    });
    const data = await res.json();
    if (rev !== judgeRevision) return;
    if (!res.ok || !data.ok) throw Error();
    state.aiJudgement = data;
    const sel = document.getElementById('aiOverrideDecisionSelect');
    if (sel) sel.value = data.decision === 'POLISH_SUGGESTED' ? 'READY_TO_SEAL' : 'POLISH_SUGGESTED';
  } catch {
    if (rev === judgeRevision) reviewError = '核对暂时不可用，保留本机逐句结果，可重试。';
  } finally {
    if (rev === judgeRevision) {
      state.aiJudging = false;
      renderLetterCheck(state.draft?.fidelityReport);
    }
  }
}

async function submitAiOverride() {
  const fb = document.getElementById('aiOverrideFeedback');
  const btn = document.getElementById('submitOverrideBtn');
  if (!state.aiJudgement?.id) {
    fb.textContent = '请先核对这版草稿，再提交复核意见。';
    fb.className = 'feedback-msg';
    return;
  }
  const revision = judgeRevision;
  const decision = document.getElementById('aiOverrideDecisionSelect').value;
  const reason = document.getElementById('aiOverrideReasonInput').value.trim() || '本人审阅信件风格与边界后人工一键覆写留痕';
  btn.disabled = true;
  fb.textContent = '正在保存复核意见…';
  fb.className = 'feedback-msg';
  try {
    const res = await fetch('./api/ai/judge/override', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: state.aiJudgement.id,
        decision,
        reason,
        operator: '本人复核',
      }),
    });
    const data = await res.json();
    if (revision !== judgeRevision) return;
    if (!res.ok) {
      fb.textContent = `${data.error || '人工覆写未通过红线校验'}`;
      fb.className = 'feedback-msg error';
      return;
    }
    state.aiJudgement = data.judgement || data;
    document.getElementById('aiOverrideReasonInput').value = '';
    fb.textContent = `复核意见已保存，信件仍需本人确认后封存。`;
    fb.className = 'feedback-msg success';
    renderLetterCheck(state.draft?.fidelityReport);
  } catch (err) {
    fb.textContent = '覆写提交失败：' + err.message;
    fb.className = 'feedback-msg error';
  } finally {
    btn.disabled = false;
  }
}

function renderDraftReview() {
  const d = state.draft;
  if (!d) return;

  document.getElementById('draftMetaRow').innerHTML = `
    <span id="draftAlias">落款：${esc(d.authorAlias)}</span>
    <span>整理用时 <strong class="tnum">${formatMMSS(d.elapsedSeconds)}</strong>（${d.withinThreeMinutes ? '3 分钟内完成' : '从容完成'}）</span>
    <span>语气：${esc(d.toneLabel)}</span>
    <span class="draft-flag">未保存草稿</span>
  `;
  document.getElementById('draftTitle').textContent = d.title;
  document.getElementById('draftKeywords').innerHTML = (d.keywords || [])
    .map((k) => `<span class="kw-chip">${esc(k)}</span>`)
    .join('');

  document.getElementById('letterEditTextarea').value = state.editedLetter;
  document.getElementById('confirmAliasInput').value = d.authorAlias;
  document.getElementById('draftSeasonSelect').value = state.answers.seasonTag;
  document.getElementById('draftMoodSelect').value = state.answers.moodTag;
  const sPhoto = document.getElementById('seasonRealPhoto');
  if (sPhoto) {
    const sKey = ['spring', 'summer', 'autumn', 'winter'].includes(state.answers.seasonTag) ? state.answers.seasonTag : 'autumn';
    sPhoto.src = `./img/capsule-${sKey}.webp`;
  }
  document.getElementById('draftSvgPreview').innerHTML = state.draftSvg;
  document.getElementById('sealFeedback').textContent = '';
  document.getElementById('sealDateValue').textContent = d.dateLabel || '—';
  document.getElementById('unlockDateValue').textContent = d.dateLabel && d.sealYear && d.unlockYear
    ? d.dateLabel.replace(String(d.sealYear), String(d.unlockYear))
    : `${d.unlockYear || new Date().getFullYear() + 10} 年`;
  updatePassphraseMeter();

  renderFidelityAndLetter(d.fidelityReport);
  toggleEditMode(state.editMode);
}

function renderFidelityAndLetter(report) {
  const bodyEl = document.getElementById('highlightedLetterBody');
  bodyEl.innerHTML = buildHighlightedHtml(state.editedLetter, report.anchors || []);

  document.getElementById('fidelityScoreBadge').textContent = `原话匹配率 ${report.fidelityScore}%`;
  document.getElementById('fidelityStrip').innerHTML = `
    <span>${icon('check')}逐字核对：<strong>${esc(report.summary)}</strong></span>
    <span class="tnum">锚点命中 ${report.exactCount} / ${report.totalAnchors}</span>
  `;

  const anchorMount = document.getElementById('anchorListMount');
  anchorMount.innerHTML = (report.anchors || [])
    .map(
      (a, idx) => `
      <button type="button" class="anchor-card ${state.activeAnchorIndex === idx ? 'highlight' : ''}" data-card-anchor="${idx}">
        <span class="anchor-card-top">
          <span>${esc(a.stepLabel)}</span>
          <span class="anchor-badge ${a.exactMatch ? 'is-exact' : 'is-partial'} tnum">${esc(a.status)} · ${a.retentionPercent}%</span>
        </span>
        <span>「${esc(a.originalPhrase)}」</span>
      </button>`
    )
    .join('');

  renderLetterCheck(report);

  anchorMount.querySelectorAll('[data-card-anchor]').forEach((card) => {
    card.addEventListener('click', () => {
      state.activeAnchorIndex = Number(card.dataset.cardAnchor);
      if (state.editMode !== 'anchor') toggleEditMode('anchor');
      renderFidelityAndLetter(report);
      bodyEl.querySelector('.active-anchor')?.scrollIntoView({ block: 'center' });
    });
  });

  bodyEl.querySelectorAll('[data-anchor-idx]').forEach((mark) => {
    mark.addEventListener('click', () => {
      state.activeAnchorIndex = Number(mark.dataset.anchorIdx);
      renderFidelityAndLetter(report);
    });
  });
}

function toggleEditMode(mode) {
  state.editMode = mode;
  document.getElementById('anchorPreviewPane').classList.toggle('hidden', mode !== 'anchor');
  document.getElementById('manualEditPane').classList.toggle('hidden', mode !== 'manual');
  document.getElementById('modeAnchorBtn').className = mode === 'anchor' ? 'btn-secondary' : 'btn-ghost';
  document.getElementById('modeEditBtn').className = mode === 'manual' ? 'btn-secondary' : 'btn-ghost';
}

function refreshFidelityLive() {
  state.editedLetter = document.getElementById('letterEditTextarea').value;
  const draft = state.draft;
  draft.fidelityReport = evaluateFidelity(state.editedLetter, draft.answers);
  const words = draft.answers.step3_keywords.filter(word => state.editedLetter.includes(word));
  if (words.join('、') !== draft.keywords.join('、')) {
    draft.keywords = words;
    document.getElementById('draftKeywords').innerHTML = words
      .map(word => `<span class="kw-chip">${esc(word)}</span>`).join('');
    refreshDraftArtwork();
  }
  renderFidelityAndLetter(state.draft.fidelityReport);
}

function refreshDraftArtwork() {
  invalidateConfirmation();
  state.answers.seasonTag = document.getElementById('draftSeasonSelect').value;
  state.answers.moodTag = document.getElementById('draftMoodSelect').value;
  const sPhoto = document.getElementById('seasonRealPhoto');
  if (sPhoto) {
    const sKey = ['spring', 'summer', 'autumn', 'winter'].includes(state.answers.seasonTag) ? state.answers.seasonTag : 'autumn';
    sPhoto.src = `./img/capsule-${sKey}.webp`;
  }
  if (state.draft?.fidelityReport) renderLetterCheck(state.draft.fidelityReport);
  state.draftSvg = generateCommemorativeSvg({
    ...state.draft,
    seasonTag: state.answers.seasonTag,
    moodTag: state.answers.moodTag,
  });
  document.getElementById('draftSvgPreview').innerHTML = state.draftSvg;
}

/* ---------- Stage 2 -> Stage 3: Owner Confirmation & Formal Sealing ---------- */

async function submitSealCapsule(forceUnconfirmedTest = false) {
  const fb = document.getElementById('sealFeedback');
  fb.className = 'feedback-msg';

  const ownerConfirmed = forceUnconfirmedTest ? false : document.getElementById('ownerConfirmCheckbox').checked;
  const passphrase = document.getElementById('sealPassphraseInput').value.trim();
  const authorAlias = document.getElementById('confirmAliasInput').value.trim() || state.draft?.authorAlias || '此刻的自己';
  const letterText = document.getElementById('letterEditTextarea').value.trim();

  if (!forceUnconfirmedTest && !ownerConfirmed) {
    fb.textContent = '请先勾选「本人确认」复选框，确认内容代表本人意思后再封存。';
    fb.className = 'feedback-msg error';
    return;
  }

  if (!forceUnconfirmedTest && state.aiJudgement?.decision === 'REDLINE_BLOCKED') {
    fb.textContent = '请先移除需要保护的内容，再重新检查。';
    fb.className = 'feedback-msg error';
    return;
  }

  if (state.aiJudging) {
    fb.textContent = '正在核对本版草稿，请稍后再封存。';
    return;
  }
  const review = document.getElementById('stage-review');
  if (review.inert) return;
  if (!passphrase || Array.from(passphrase).length < 4) {
    fb.textContent = '请设置至少四个字的口令，并单独保管。';
    fb.className = 'feedback-msg error';
    return;
  }
  if (!sealKey) {
    sealKey = Array.from(crypto.getRandomValues(new Uint8Array(18)), v => v.toString(16).padStart(2, '0')).join('');
    sealSeconds = state.elapsedSeconds;
  }
  review.inert = true;
  fb.textContent = '正在加密封存…';
  try {
    const res = await fetch('./api/capsules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': sealKey },
      body: JSON.stringify(forceUnconfirmedTest ? { ownerConfirmed: false } : {
        ownerConfirmed,
        ownerOnly: true,
        passphrase,
        title: state.draft?.title,
        salutation: letterText.includes(state.draft.salutation) ? state.draft.salutation : '十年后的自己',
        authorAlias,
        elapsedSeconds: sealSeconds,
        tone: state.draft?.tone,
        toneLabel: state.draft?.toneLabel,
        moodTag: state.answers.moodTag,
        seasonTag: state.answers.seasonTag,
        keywords: state.draft.keywords,
        answers: {
          ...Object.fromEntries(state.draft.fidelityReport.anchors
            .filter(a => a.exactMatch && a.stepKey !== 'step3_keywords')
            .map(a => [a.stepKey, a.originalPhrase])),
          step3_keywords: state.draft.keywords,
        },
        letterText,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      fb.textContent = data.error || '未能封存，请稍后再试。';
      fb.className = 'feedback-msg error';
      return;
    }

    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }

    document.getElementById('sealPassphraseInput').value = '';
    state.sealedResult = data;
    renderSealedStage();
    switchStudioStage('sealed');
    if (state.appMode !== 'writer') loadAuditorConsole();
    // Once sealed, the browser no longer needs the secret or the hidden editor.
    delete data.ownerToken;
    state.editedLetter=''; state.draft=null; state.answers={};
    document.getElementById('stage-review').replaceChildren();
    document.getElementById('stage-interview').replaceChildren();
  } catch (err) {
    fb.textContent = '还未收到封存回执。保持内容不变再次点击，可取回同一封信。';
    fb.className = 'feedback-msg error';
  } finally {
    review.inert = false;
  }
}

function renderSealedStage() {
  const s = state.sealedResult;
  if (!s) return;

  const link = document.getElementById('openNfcPageLink');
  link.href = `./capsule/${encodeURIComponent(s.capsule.id)}`;

  document.getElementById('sealedCredentialsBox').innerHTML = `
    <div class="token-row">
      <span class="token-field"><span class="token-key">胶囊编号</span><code>${esc(s.capsule.id)}</code></span>

      <span class="token-field"><span class="token-key">默认权限</span><span class="status-tag tag-private">${icon('lock')}默认私密 · 仅本人可见</span></span>
    </div>
    <details class="proof"><summary>${icon('key')}核对封存指纹</summary><code>${esc(s.capsule.sealDigest || s.capsule.sealHash)}</code></details>
    <div class="muted-xs">请另存卡片链接和私密口令，忘记口令后将无法从卡片恢复信件。</div>
  `;

  document.getElementById('sealedQrWrap').innerHTML = s.qrSvg;
  document.getElementById('sealedUrlCode').textContent = s.nfcUrl;
  document.getElementById('sealedNdefJson').textContent = JSON.stringify(s.ndef.webNfcJson, null, 2);
  document.getElementById('sealedNdefHex').textContent = s.ndef.tlvHex;
  document.getElementById('sealedCapacityPill').textContent = `NTAG215 占用 ${s.ndef.tlvBytesLength}/${s.ndef.ntag215CapacityBytes} 字节 (${s.ndef.utilizationPercent}%)`;
  document.getElementById('sealedArtSvgWrap').innerHTML = s.artSvg;
  document.getElementById('sealedConsentCheckbox').checked = Boolean(s.capsule.publicConsent);
  document.getElementById('sealedConsentFeedback').textContent = '';
}

/* ---------- Public Plaza & Audit ---------- */

async function loadPublicPlaza() {
  const grid = document.getElementById('plazaGrid');
  grid.innerHTML = '<p class="muted-sm">正在加载公开时光广场...</p>';
  const res = await fetch('./api/public/capsules');
  const data = await res.json();
  const list = data.capsules || [];
  if (list.length === 0) {
    grid.innerHTML = '<p class="muted-sm">当前暂无本人授权公开的时间胶囊。</p>';
    return;
  }
  grid.innerHTML = list
    .map(
      (c) => `
      <article class="plaza-card">
        <div>
          <div class="plaza-card-top">
            <span class="status-tag tag-public">${icon('consent')}本人明确同意公开</span>
            <span class="plaza-years tnum">${esc(c.sealYear)} → ${esc(c.unlockYear)}</span>
          </div>
          <h3>${esc(c.title)}</h3>
          <p class="muted-xs">落款：${esc(c.authorAlias)} · ${esc(c.toneLabel)} ${c.demoHint ? '· ' + esc(c.demoHint) : ''}</p>
          <div class="keyword-row">
            ${(c.keywords || []).map((k) => `<span class="kw-chip">${esc(k)}</span>`).join('')}
          </div>
          <p class="plaza-excerpt">${esc(c.excerpt)}</p>
        </div>
        <div class="btn-row">
          <a class="btn-primary" href="./capsule/${encodeURIComponent(c.id)}" target="_blank" rel="noopener">打开 NFC 卡片页面${icon('external')}</a>
        </div>
      </article>`
    )
    .join('');
}

async function loadAuditorConsole() {
  if (state.ledgerInFlight) return;
  state.ledgerInFlight = true;
  try {
    const [ledgerRes, auditRes, judgeRes] = await Promise.all([
      fetch('./api/admin/ledger'),
      fetch('./api/audit'),
      fetch('./api/ai/judgements?limit=20'),
    ]);

    const ledgerData = ledgerRes.ok ? await ledgerRes.json() : { items: [], stats: {} };
    const data = auditRes.ok ? await auditRes.json() : { logs: [], stats: {} };
    const st = ledgerData.stats || data.stats || {};

    document.getElementById('auditStatsRow').innerHTML = `
      <div class="stat-card">${icon('seal')}<strong>${st.totalSealedCapsules ?? 0}</strong><span>已确认封存胶囊总数</span></div>
      <div class="stat-card">${icon('lock')}<strong>${st.privateCapsules ?? 0}</strong><span>严格私密隔离胶囊</span></div>
      <div class="stat-card">${icon('consent')}<strong>${st.publicConsentedCapsules ?? 0}</strong><span>本人同意公开胶囊</span></div>
      <div class="stat-card stat-deny">${icon('shield')}<strong>${st.blockedRedLineAttempts ?? 0}</strong><span>隐私越权拦截次数</span></div>
    `;

    const items = ledgerData.items || [];
    const ledgerBody = document.getElementById('ledgerTableBody');
    if (ledgerBody) {
      if (items.length === 0) {
        ledgerBody.innerHTML = '<tr><td colspan="4" class="muted-sm">暂无已确认封存胶囊。</td></tr>';
      } else {
        ledgerBody.innerHTML = items
          .map((item) => {
            const unlockDate = new Date(item.unlockAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}) || `${item.unlockYear}-01-01`;
            const lockBadge = item.locked
              ? '<span class="audit-badge deny">私密锁定 · 零正文</span>'
              : '<span class="audit-badge ok">本人同意公开</span>';
            return `
              <tr>
                <td>
                  <button type="button" class="ledger-row-btn" data-probe-id="${esc(item.id)}" title="选中此胶囊到下方越权验核探针">${esc(item.id)}</button>
                  <span class="ledger-sub">${item.ownerConfirmed ? '本人已确认封存' : '未确认'}</span>
                </td>
                <td><details class="proof"><summary>验真</summary><code class="ledger-hash">${esc(item.sealHash || '—')}</code></details></td>
                <td class="tnum">${esc(item.sealYear)} → ${esc(item.unlockYear)}<span class="ledger-sub">启封日 ${esc(unlockDate)}</span></td>
                <td>${lockBadge}<span class="ledger-sub">${item.visibility === 'public' ? '本人已同意公开' : '严格私密 · 零正文'}</span></td>
              </tr>`;
          })
          .join('');
        ledgerBody.querySelectorAll('[data-probe-id]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sel = document.getElementById('probeTargetSelect');
            if (sel) {
              sel.value = btn.dataset.probeId;
              syncProbeLink();
            }
          });
        });
      }
    }

    const probeSel = document.getElementById('probeTargetSelect');
    if (probeSel) {
      const prevVal = probeSel.value;
      const lockedFirst = items.find((x) => x.id === 'cap-demo-private') || items.find((x) => x.locked) || items[0];
      probeSel.innerHTML = items
        .map((x) => `<option value="${esc(x.id)}">${esc(x.id)}（${x.locked ? '私密锁定' : '已公开'}）</option>`)
        .join('');
      if (prevVal && items.some((x) => x.id === prevVal)) probeSel.value = prevVal;
      else if (lockedFirst) probeSel.value = lockedFirst.id;
      syncProbeLink();
    }

    const tbody = document.getElementById('auditTableBody');
    const logs = data.logs || [];
    tbody.innerHTML = logs
      .map(
        (l) => `
        <tr>
          <td><code>${esc(new Date(l.timestamp).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))}</code></td>
          <td><span class="audit-badge ${l.allowed ? 'ok' : 'deny'}">${l.allowed ? '已放行' : '已拦截'}</span></td>
          <td><code>${esc(auditLabel(l.action))}</code></td>
          <td><code>${esc(l.capsuleId)}</code></td>
          <td>${l.allowed ? '已完成身份或权限核对' : '未满足内容或授权要求'}</td>
        </tr>`
      )
      .join('');

    const jBody = document.getElementById('aiJudgementsTableBody');
    const jSummary = document.getElementById('aiJudgeAuditSummary');
    if (jBody && judgeRes.ok) {
      const jData = await judgeRes.json();
      const jList = jData.judgements || [];
      const jStats = jData.stats || {};
      if (jSummary) {
        jSummary.textContent = `共 ${jStats.total ?? 0} 条 · 拦截 ${jStats.redlineBlocked ?? 0} · 覆写 ${jStats.humanOverrides ?? 0}`;
      }
      if (jList.length === 0) {
        jBody.innerHTML = '<tr><td colspan="6" class="muted-sm">暂无 AI 封存前核检记录（进入草稿预览页会自动执行并持久化脱敏元数据）。</td></tr>';
      } else {
        jBody.innerHTML = jList
          .map((j) => {
            const badgeClass = j.decision === 'READY_TO_SEAL' ? 'ok' : (j.decision === 'REDLINE_BLOCKED' ? 'deny' : 'hold');
            const overrideText = j.override
              ? ` · [人工覆写: ${j.override.previous_decision}→${j.override.decision} · ${j.override.reason}]`
              : '';
            return `
              <tr>
                <td><code>${esc(new Date(j.created_at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))}</code></td>
                <td><span class="audit-badge ${badgeClass}">${esc(decisionLabel(j.decision))}</span></td>
                <td class="tnum">${esc(String(j.readability_score ?? 0))}/100</td>
                <td>${j.owner_confirmed ? '已勾选' : '未勾选'}</td>
                <td><code>隐私与原话</code></td>
                <td>${j.override ? '本人已复核' : '保留原意'}</td>
              </tr>`;
          })
          .join('');
      }
    }

    const syncText = document.getElementById('ledgerSyncText');
    if (syncText) {
      syncText.textContent = `上次同步 · ${new Date().toTimeString().slice(0, 5)}`;
    }
  } finally {
    state.ledgerInFlight = false;
  }
}

function syncProbeLink() {
  const sel = document.getElementById('probeTargetSelect');
  const link = document.getElementById('probeNfcLink');
  if (sel && link && sel.value) {
    link.href = `./capsule/${encodeURIComponent(sel.value)}`;
  }
}

function openQrModal() {
  const modal = document.getElementById('qrModal');
  const mount = document.getElementById('qrGridMount');
  if (!modal || !mount) return;

  const fallbackBase = window.location.href.split('?')[0].split('#')[0].replace(/\/$/, '');
  const base = (state.shareBaseUrl || fallbackBase).replace(/\/$/, '');
  const cards = [
    {
      title: '手机写信',
      desc: '独立手机视角：3 分钟陪聊、逐句核对、口令封存与 NFC 卡片',
      url: `${base}/?role=writer`,
    },
    {
      title: '脱敏存证台',
      desc: '仅显示封存指纹和访问结果',
      url: `${base}/?role=auditor`,
    },
  ];

  if (state.appMode === 'writer') cards.splice(1);
  const renderQr = typeof window.SAIG_QR_SVG === 'function'
    ? (u, label) => window.SAIG_QR_SVG(u, { border: 4, color: '#1F1D1A', background: '#FFFFFF', label })
    : () => '<p class="muted-xs">二维码模块加载中</p>';

  mount.innerHTML = cards
    .map(
      (c) => `
      <div class="saig-qr-card">
        <strong>${esc(c.title)}</strong>
        <p class="muted-xs">${esc(c.desc)}</p>
        ${renderQr(c.url, c.title)}
        <a class="btn-ghost-sm" target="_blank" rel="noopener noreferrer" href="${esc(c.url)}">在新标签打开${esc(c.title)}</a>
      </div>`
    )
    .join('');

  if (typeof modal.showModal === 'function') {
    if (!modal.open) modal.showModal();
  } else {
    modal.setAttribute('open', 'open');
  }
}

/* ---------- Helpers & Event Binding ---------- */

async function copyHelper(text, btn, doneText) {
  try {
    await navigator.clipboard.writeText(text);
    const label = btn.querySelector('.btn-label') || btn;
    const orig = label.textContent;
    label.textContent = doneText;
    btn.classList.add('is-done');
    setTimeout(() => {
      label.textContent = orig;
      btn.classList.remove('is-done');
    }, 1600);
  } catch {
    prompt('请复制内容：', text);
  }
}

function bindGlobalEvents() {
  // Top Nav & Role Switcher
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchMainView(btn.dataset.view));
  });
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.addEventListener('click', () => setAppMode(btn.dataset.roleSwitch, true));
  });
  document.getElementById('qrBtn')?.addEventListener('click', openQrModal);
  const qrModal = document.getElementById('qrModal');
  document.getElementById('closeQrModalBtn')?.addEventListener('click', () => {
    if (typeof qrModal?.close === 'function') qrModal.close();
    else qrModal?.removeAttribute('open');
  });
  qrModal?.addEventListener('click', (e) => {
    if (e.target === qrModal && typeof qrModal.close === 'function') qrModal.close();
  });

  // Step controls
  document.getElementById('resetTimerBtn').addEventListener('click', resetTimer);
  document.getElementById('prevStepBtn').addEventListener('click', () => {
    if (state.currentStepIdx > 0) {
      state.currentStepIdx--;
      renderCurrentStep();
    }
  });
  document.getElementById('nextStepBtn').addEventListener('click', () => {
    if (!isStepFilled(state.currentStepIdx)) {
      interviewHint(missingAnswer(), true);
      return;
    }
    if (state.currentStepIdx < state.steps.length - 1) {
      state.currentStepIdx++;
      renderCurrentStep();
    }
  });
  document.getElementById('composeDraftBtn').addEventListener('click', requestDraftCompose);

  // Stage 2 Review controls
  document.getElementById('backToInterviewBtn').addEventListener('click', () => {
    if (state.editedLetter !== state.draft.fullLetter && !confirm('回到访谈后将重新整理草稿，保留访谈回答，放弃逐句修改吗？')) return;
    invalidateConfirmation();
    switchStudioStage('interview');
  });
  document.getElementById('letterEditTextarea').addEventListener('input', () => {
    invalidateConfirmation();
    refreshFidelityLive();
  });
  document.getElementById('letterEditTextarea').addEventListener('change', () => {
    refreshFidelityLive();
  });
  document.getElementById('confirmAliasInput').addEventListener('input', invalidateConfirmation);
  document.getElementById('confirmAliasInput').addEventListener('change', event => {
    const draft = state.draft;
    const alias = event.target.value.trim() || draft.authorAlias;
    event.target.value = alias;
    const signature = name => `—— ${name} · ${draft.dateLabel}`;
    const previous = signature(draft.authorAlias);
    const replaceSignature = text => text.replace(previous, () => signature(alias));
    const editor = document.getElementById('letterEditTextarea');
    editor.value = replaceSignature(editor.value);
    draft.fullLetter = replaceSignature(draft.fullLetter);
    draft.authorAlias = alias;
    document.getElementById('draftAlias').textContent = '落款：' + alias;
    refreshFidelityLive();
    refreshDraftArtwork();
  });
  document.getElementById('modeAnchorBtn').addEventListener('click', () => {
    refreshFidelityLive();
    toggleEditMode('anchor');
  });
  document.getElementById('modeEditBtn').addEventListener('click', () => toggleEditMode('manual'));
  document.getElementById('refreshFidelityBtn').addEventListener('click', () => {
    refreshFidelityLive();
    toggleEditMode('anchor');
  });
  document.getElementById('restoreOriginalDraftBtn').addEventListener('click', () => {
    if (state.draft) {
      if (state.editedLetter !== state.draft.fullLetter && !confirm('恢复原稿会替换逐句修改，继续吗？')) return;
      invalidateConfirmation();
      state.editedLetter = state.draft.fullLetter;
      document.getElementById('letterEditTextarea').value = state.draft.fullLetter;
      refreshFidelityLive();
    }
  });
  document.getElementById('checkEditBtn').addEventListener('click', () => {
    toggleEditMode('manual');
    document.getElementById('letterEditTextarea').focus({ preventScroll: false });
  });
  document.getElementById('runAiJudgeBtn').addEventListener('click', requestAiJudge);
  document.getElementById('toggleOverrideBtn').addEventListener('click', () => {
    const drawer = document.getElementById('aiOverrideDrawer');
    drawer.classList.toggle('hidden');
    document.getElementById('aiOverrideFeedback').textContent = '';
  });
  document.getElementById('submitOverrideBtn').addEventListener('click', submitAiOverride);
  document.getElementById('draftSeasonSelect').addEventListener('change', refreshDraftArtwork);
  document.getElementById('draftMoodSelect').addEventListener('change', refreshDraftArtwork);
  document.getElementById('ownerConfirmCheckbox').addEventListener('change', () => {
    discardReview();
    syncConfirmState();
    renderLetterCheck(state.draft.fidelityReport);
  });
  document.getElementById('sealPassphraseInput').addEventListener('input', () => { sealKey = null; updatePassphraseMeter(); });
  document.getElementById('confirmSealBtn').addEventListener('click', () => submitSealCapsule(false));

  // Stage 3 Sealed controls
  document.getElementById('createAnotherBtn').addEventListener('click', () => {
    window.location.replace('./');
  });

  document.getElementById('sealedDownloadNdefBtn').addEventListener('click', () => {
    if (state.sealedResult) downloadNdef(state.sealedResult.ndef);
  });

  document.getElementById('sealedSimNfcBtn').addEventListener('click', () => {
    const stage = document.getElementById('sealedEnvelopeStage');
    stage.classList.remove('nfc-triggered');
    void stage.offsetWidth;
    stage.classList.add('nfc-triggered');
  });

  document.getElementById('sealedCopyUrlBtn').addEventListener('click', (e) => {
    if (state.sealedResult) copyHelper(state.sealedResult.nfcUrl, e.currentTarget, '已复制链接');
  });
  document.getElementById('sealedCopyNdefBtn').addEventListener('click', (e) => {
    if (state.sealedResult) {
      copyHelper(JSON.stringify(state.sealedResult.ndef.webNfcJson, null, 2), e.currentTarget, '已复制 NDEF JSON');
    }
  });
  document.getElementById('sealedDownloadSvgBtn').addEventListener('click', () => {
    if (!state.sealedResult) return;
    const blob = new Blob([state.sealedResult.artSvg], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `markyin-${state.sealedResult.capsule.id}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  document.getElementById('sealedSaveConsentBtn').addEventListener('click', async () => {
    if (!state.sealedResult) return;
    const wantPublic = document.getElementById('sealedConsentCheckbox').checked;
    const fb = document.getElementById('sealedConsentFeedback');
    const button = document.getElementById('sealedSaveConsentBtn');
    button.disabled = true;
    try {
      const res = await fetch(`./api/capsules/${encodeURIComponent(state.sealedResult.capsule.id)}/visibility`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Capsule-Token': state.sealedResult.ownerToken,
        },
        body: JSON.stringify({
          visibility: wantPublic ? 'public' : 'private',
          publicConsent: wantPublic,
          consentStatement: wantPublic ? '本人明确同意公开展示此封 Mark印时间胶囊。' : '',
        }),
      });
      const data = await res.json();
      fb.textContent = res.ok
        ? wantPublic
          ? '已授权公开：您的胶囊现可在「公开时光广场」展示（随时可取消撤回）。'
          : '已恢复严格私密：胶囊已从公开广场移除，仅本人可凭口令读取。'
        : `[HTTP ${res.status}] ${data.error}`;
      fb.className = `feedback-msg ${res.ok ? 'success' : 'error'}`;
      if (res.ok && state.appMode !== 'writer') loadAuditorConsole();
    } catch {
      fb.textContent = '未能确认公开状态，请检查网络后重新提交。';
      fb.className = 'feedback-msg error';
    } finally {
      button.disabled = false;
    }
  });

  // Plaza & Auditor Console buttons
  document.getElementById('refreshPlazaBtn').addEventListener('click', loadPublicPlaza);
  document.getElementById('refreshAuditBtn').addEventListener('click', loadAuditorConsole);
  document.getElementById('probeTargetSelect')?.addEventListener('change', syncProbeLink);

  document.getElementById('probePublic403Btn').addEventListener('click', async () => {
    const targetId = document.getElementById('probeTargetSelect')?.value || 'cap-demo-private';
    const box = document.getElementById('probeResultBox');
    const res = await fetch(`./api/public/capsules/${encodeURIComponent(targetId)}`);
    const data = await res.json();
    box.classList.remove('hidden');
    box.textContent = `GET ./api/public/capsules/${targetId}\nHTTP Status: ${res.status}\n${JSON.stringify(data, null, 2)}`;
    loadAuditorConsole();
  });

  document.getElementById('probeDirect403Btn').addEventListener('click', async () => {
    const targetId = document.getElementById('probeTargetSelect')?.value || 'cap-demo-private';
    const box = document.getElementById('probeResultBox');
    const res = await fetch(`./api/capsules/${encodeURIComponent(targetId)}`);
    const data = await res.json();
    box.classList.remove('hidden');
    box.textContent = `GET ./api/capsules/${targetId} (无本人私密口令/凭证)\nHTTP Status: ${res.status}\n${JSON.stringify(data, null, 2)}`;
    loadAuditorConsole();
  });
}

/* ---------- Boot ---------- */

async function boot() {
  bindGlobalEvents();
  const initialMode = resolveInitialMode();
  setAppMode(initialMode, false);

  const res = await fetch('./api/guide');
  if (!res.ok) throw new Error();
  const data = await res.json();
  if (!data.steps?.length) throw new Error();
  const year = new Date().getFullYear();
  document.querySelectorAll('[data-years]').forEach(el => el.textContent = `${year} → ${year + 10}`);
  state.steps = data.steps || [];
  state.virtualSamples = data.virtualSamples || [];
  state.shareBaseUrl = data.shareBaseUrl || '';

  const sampleWrap = document.getElementById('virtualSampleButtons');
  sampleWrap.innerHTML = state.virtualSamples
    .map(
      (s, i) =>
        `<button type="button" class="chip-btn" data-sample-idx="${i}">${esc(s.personaLabel)}</button>`
    )
    .join('');
  sampleWrap.querySelectorAll('[data-sample-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.steps.slice(0, 4).some((_, i) => isStepFilled(i)) &&
          !confirm('载入虚拟示例会替换当前访谈回答，继续吗？')) return;
      invalidateConfirmation();
      const s = state.virtualSamples[Number(btn.dataset.sampleIdx)];
      startTimerIfNeeded();
      state.answers = {
        authorAlias: s.authorAlias,
        salutation: s.salutation,
        step1_moment: s.step1_moment,
        step2_smallThing: s.step2_smallThing,
        step3_keywords: [...s.step3_keywords],
        step4_question: s.step4_question,
        step5_tone: s.step5_tone,
        moodTag: s.moodTag,
        seasonTag: s.seasonTag,
      };
      state.currentStepIdx = 4;
      renderCurrentStep();
    });
  });

  renderCurrentStep();
  renderTimer();

  // Support deep-link query params for quick demo navigation & screenshot capture
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  if (viewParam === 'plaza') {
    switchMainView('studio');
  } else if (params.get('demoStage') === 'review' && state.virtualSamples.length > 0) {
    const s = state.virtualSamples[0];
    state.elapsedSeconds = 114;
    renderTimer();
    state.answers = {
      authorAlias: s.authorAlias,
      salutation: s.salutation,
      step1_moment: s.step1_moment,
      step2_smallThing: s.step2_smallThing,
      step3_keywords: [...s.step3_keywords],
      step4_question: s.step4_question,
      step5_tone: s.step5_tone,
      moodTag: s.moodTag,
      seasonTag: s.seasonTag,
    };
    await requestDraftCompose();
  }
}

boot().catch(() => {
  document.getElementById('stepTitle').textContent = '信笺还没铺好';
  document.getElementById('stepPrompt').textContent = '连接暂时中断，请检查网络后重试。';
  document.getElementById('nextStepBtn').hidden = true;
  document.getElementById('stepInputMount').innerHTML = '<a class="btn-primary" href="./">重新打开</a>';
});

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1' || !sp.has('enterprise')) return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: 'header.site-header .topbar-meta',
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'campaigns', label: '周年庆活动脱敏统计', exportUrl: './api/export/campaigns.csv' }
      ]
    });
  };
  if (window.SaigEnterprise) bootEnt();
  else window.addEventListener('DOMContentLoaded', bootEnt, { once: true });
})();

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
