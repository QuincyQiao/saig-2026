import './dialogue.js';
import {apiRequest,StoreEvents,allowView,enableWorkspace,freshKey,rememberCard} from './store-session.mjs';
const urlParams = new URLSearchParams(window.location.search);
const IS_EMBED = urlParams.get('embed') === '1';

function resolveView() {
  const v = urlParams.get('view');
  if (v === 'stage' || v === 'customer' || v === 'merchant') return v;
  if (urlParams.has('modal') || urlParams.has('id') || urlParams.has('filter') || urlParams.get('mode') === 'simple') {
    return 'merchant';
  }
  if (window.innerWidth <= 820) return 'customer';
  return 'stage';
}

const ACTIVE_VIEW = resolveView();
document.body.dataset.view = ACTIVE_VIEW;
document.body.dataset.embed = IS_EMBED ? '1' : '0';
window.__SAIG_ACTIVE_VIEW__ = ACTIVE_VIEW;
window.__SAIG_EMBED__ = IS_EMBED;

const $ = (id) => document.getElementById(id);

const state = {
  reviews: [],
  overview: null,
  alerts: null,
  selectedId: null,
  filter: 'urgent',
  topic: '',
  q: '',
  soundEnabled: true,
  activeTone: 'sincere',
  draftDirty: false,
  complianceTimer: null,
  judgeByReviewId: {},
  judgeRequestSeq: 0,
  draftRequestSeq: 0
};

const STATUS_LABELS = {
  unreplied: '待处理',
  pending_owner_confirm: '待店主确认',
  sent: '已发出'
};

const ASPECT_POLARITY = { positive: '好', negative: '差', mixed: '褒贬' };

const AUDIT_LABELS = {
  SEED_INITIALIZED: '载入模拟评价',
  REVIEW_INGESTED: '评价入库',
  DRAFT_GENERATED: '生成草稿',
  DRAFT_EDITED: '修改草稿',
  REPLY_SENT_CONFIRMED: '店主确认店内回复',
  COMPLIANCE_BLOCKED: '红线拦截 422',
  COMPLIANCE_BLOCKED_ON_SEND: '发送前拦截 422',
  COMPLIANCE_BLOCKED_CHECK: '校验拦截 422',
  REDLINE_FAKE_REVIEW_BLOCKED: '假评价拦截 422',
  SEND_BLOCKED_AUTOSEND: '自动直发拦截 409',
  SEND_BLOCKED_NO_DRAFT: '无草稿直发拦截 409',
  SEND_BLOCKED_UNCONFIRMED: '未确认拦截 409',
  SEND_BLOCKED_HASH_MISMATCH: '草稿变动拦截 409',
  LEDGER_EXPORTED: '导出台账',
  AI_JUDGE_COMPLETED: 'AI 裁决完成',
  AI_JUDGE_REDLINE_BLOCKED: 'AI 红线拦截',
  AI_JUDGE_ESCALATED: 'AI 食安升级店主',
  AI_JUDGE_OVERRIDDEN: '人工覆写留痕'
};

const JUDGE_DECISION_META = {
  REPLY_APPROVED: { badge: '合规通过', cls: 'is-approved' },
  REWRITE_REQUIRED: { badge: '建议改写', cls: 'is-rewrite' },
  ESCALATE_OWNER: { badge: '升级店主核实', cls: 'is-escalate' },
  REDLINE_BLOCKED: { badge: '红线拦截', cls: 'is-blocked' }
};

const RISK_FLAG_LABELS = {
  unauthorized_refund_promise: '严禁擅自承诺退款/赔付/免单',
  delete_or_cashback_review: '严禁删评返现/好评返现/刷评',
  customer_pii_leak: '严禁泄露顾客隐私信息',
  extreme_word_violation: '禁用极限词违规',
  medical_claim_violation: '禁用医疗/功效词违规',
  food_safety_escalation: '食安疑似·必须升级店主核实',
  cliche_template_reply: '官腔套话敷衍',
  confrontational_or_blame_shift: '情绪对抗或推诿甩锅',
  unauthorized_benefit_promise: '未授权赠品/折扣许诺',
  reply_too_brief: '回复过短缺乏整改说明',
  pain_point_unaddressed: '未回应核心痛点',
  sarcasm_negative_detected: '识别到反讽差评',
  incoming_review_pii_masked: '原评隐私已脱敏禁回显',
  local_redline_guard_enforced: '红线底线守卫已锁定（未放宽）'
};

const LIVE_SAMPLES = {
  sarcasm: {
    platform: '美团外卖',
    rating: '',
    author: '汉口午休食客',
    customerName: '林建伟',
    content: '面是不错，就是等了一小时坨成一团，筷子一夹整碗提起来，真是太“贴心”了。'
  },
  pii: {
    platform: '饿了么',
    rating: '1',
    author: '13800138666',
    customerName: '张建国',
    content: '少放了五香卤蛋和筷子！我住在武汉市江岸区模拟测试大道66号2栋1单元802室，手机号13800138666，麻烦老板马上联系处理。'
  },
  neutral: {
    platform: '美团外卖',
    rating: '3',
    author: '武昌小陈',
    customerName: '',
    content: '鱼籽炸酱味道还可以，就是略微偏咸一点，面条稍微有点软，建议下次出餐控一下时间。'
  },
  positive: {
    platform: '美团外卖',
    rating: '5',
    author: '江岸老熟客',
    customerName: '',
    content: '双倍鱼籽给得大方，咬起来咯吱脆，面酱分装一点没坨，配着爽口泡萝卜吃得光盘！'
  }
};

const CUSTOMER_PRESETS = {
  late: {
    rating: 1,
    dishes: ['招牌鱼籽炸酱面', '五香卤蛋'],
    content: '面是不错，就是等了一小时坨成一团，筷子一夹整碗提起来，真是太“贴心”了。'
  },
  pii: {
    rating: 1,
    dishes: ['招牌鱼籽炸酱面', '五香卤蛋'],
    content: '少放了五香卤蛋和筷子！我住在江岸区模拟测试大道66号2栋1单元802室，手机号13800138666，麻烦老板马上联系处理。'
  },
  spill: {
    rating: 2,
    dishes: ['招牌鱼籽炸酱面'],
    content: '袋子里洒了一半炸酱油，盒盖没扣紧，外包装全是油，吃起来很不方便。'
  },
  salty: {
    rating: 3,
    dishes: ['双倍鱼籽炸酱面', '爽口泡萝卜'],
    content: '鱼籽炸酱味道还可以，就是略微偏咸一点，面条稍微有点软，建议下次出餐控一下时间。'
  },
  good: {
    rating: 5,
    dishes: ['双倍鱼籽炸酱面', '爽口泡萝卜'],
    content: '双倍鱼籽给得大方，咬起来咯吱脆，面酱分装一点没坨，配着爽口泡萝卜吃得光盘！'
  }
};

function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function playAlertChime() {
  if (!state.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.08, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.23);
    });
  } catch {
    // 浏览器未授权音频时静默忽略
  }
}

// 所有接口一律用相对路径（api/...），在根路径与网关子路径 /saig26/run/19/~<room>/ 下都能正确解析
async function api(url, options = {}) {
  const resp = await apiRequest(url, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    ...options
  });
  const data = await resp.json().catch(() => ({}));
  return { status: resp.status, ok: resp.ok, data };
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
}

const STAR_PATH = '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/>';

function renderStars(rating) {
  if (!rating) return '<span class="stars-none">未标星</span>';
  let html = '';
  for (let i = 1; i <= 5; i += 1) {
    html += `<svg class="star${i <= rating ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${STAR_PATH}</svg>`;
  }
  return `${html}<span class="stars-num">${rating}.0</span>`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function copyText(text, successMsg) {
  const val = String(text || '');
  if (!val) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(val).then(() => showToast(successMsg)).catch(() => showToast('请手动复制上方链接'));
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = val;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch {
    showToast('请手动复制上方链接');
  } finally {
    ta.remove();
  }
}

/* =====================================================================
   视图 1：双端联演指挥台（/?view=stage）
   ===================================================================== */
function initStageView() {
  document.title = '陶仙居鱼籽炸酱面 · 评价与回复';
  const frameCust = $('frameCustomer');
  const frameMerch = $('frameMerchant');
  const autodemoFlag = urlParams.get('autodemo') === '1' ? '&autodemo=1' : '';
  frameCust.src = './?view=customer&embed=1';
  frameMerch.src = `./?view=merchant&embed=1${autodemoFlag}`;

  const fallbackBase = `${window.location.origin}${window.location.pathname.replace(/\/$/, '')}`;
  let currentBase = fallbackBase;

  function customerUrlFor(base) {
    const clean = String(base || fallbackBase).replace(/\/$/, '');
    return `${clean}/?view=customer`;
  }

  function renderStageQr() {
    const targetUrl = customerUrlFor(currentBase);
    const draw = typeof window.SAIG_QR_SVG === 'function' ? window.SAIG_QR_SVG : null;
    if (draw) {
      $('miniQrBtn').innerHTML = draw(targetUrl, { border: 2, label: '扫码填写顾客评价' });
      $('qrModalSvg').innerHTML = draw(targetUrl, { border: 2, label: '手机扫码填写用餐评价' });
    }
    $('qrModalUrl').textContent = '扫码填写评价，或复制链接在手机上打开';
    $('openCustomerTabLink').setAttribute('href', './?view=customer');
  }

  renderStageQr();
  if (location.pathname==='/' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) api('api/lan').then(({ ok, data }) => {
    if (!ok || !Array.isArray(data?.urls) || data.urls.length === 0) return;
    if (location.pathname==='/' && /localhost|127\.0\.0\.1/.test(window.location.hostname)) {
      currentBase = data.urls[0];
    }
    const sel = $('qrLanSelect');
    if (data.urls.length > 1) {
      sel.innerHTML = data.urls.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join('');
      sel.value = currentBase;
      $('qrLanRow').classList.remove('hidden');
    }
    renderStageQr();
  });

  $('qrLanSelect').addEventListener('change', (e) => {
    currentBase = e.target.value;
    renderStageQr();
  });

  const openQr = () => {
    renderStageQr();
    $('qrModal').classList.remove('hidden');
  };
  $('qrBtn').addEventListener('click', openQr);
  $('miniQrBtn').addEventListener('click', openQr);
  $('copyQrUrlBtn').addEventListener('click', () => copyText(customerUrlFor(currentBase), '已复制顾客端扫码链接'));
  $('stageSimpleBtn').addEventListener('click', () => {
    if (typeof window.__SAIG_OPEN_SIMPLE__ === 'function') {
      window.__SAIG_OPEN_SIMPLE__();
    }
  });

  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => $(el.dataset.close)?.classList.add('hidden'));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal:not(.hidden)').forEach((m) => m.classList.add('hidden'));
    }
  });

  // SSE 状态指示灯
  const pill = $('stageSsePill');
  const txt = $('stageSseText');
  const dot = pill.querySelector('.sse-dot');
  try {
    const es = new StoreEvents('api/events?role=merchant');
    es.addEventListener('hello', () => {
      dot.classList.add('is-on');
      dot.classList.remove('is-off');
      txt.textContent = '已连接';
    });
    es.addEventListener('review_created', (ev) => {
      try {
        const d = JSON.parse(ev.data);
        if (d.review?.isUrgentAlert) {
          showToast(`顾客发来新差评（${d.review.id}），已列入优先处理`);
        }
      } catch {
        // 忽略解析异常
      }
    });
    es.addEventListener('review_sent', (ev) => {
      try {
        const d = JSON.parse(ev.data);
        if (d.review?.id) {
          showToast(`已发布回复（${d.review.id}），顾客可在原评价下查看`);
        }
      } catch {
        // 忽略解析异常
      }
    });
    es.onerror = () => {
      dot.classList.remove('is-on');
      dot.classList.add('is-off');
      txt.textContent = '正在重新连接…';
    };
  } catch {
    txt.textContent = '实时同步已就绪';
  }
}

/* =====================================================================
   视图 2：独立顾客手机端（/?view=customer）
   ===================================================================== */
function initCustomerView() {
  document.title = '陶仙居鱼籽炸酱面 · 订单评价页';
  let selectedPlatform = '美团外卖';
  let selectedRating = null;
  let selectedDishes = [];
  const memMine = [];

  function getMyIds() {
    try {
      const raw = window.sessionStorage.getItem(new URL('./',location.href).pathname+'txj_cust_my_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : memMine;
    } catch {
      return memMine;
    }
  }

  function addMyId(id) {
    if (!id) return;
    if (!memMine.includes(id)) memMine.unshift(id);
    try {
      const list = getMyIds().filter((x) => x !== id);
      list.unshift(id);
      window.sessionStorage.setItem(new URL('./',location.href).pathname+'txj_cust_my_ids', JSON.stringify(list.slice(0, 20)));
    } catch {
      // 忽略存储异常
    }
  }

  function syncDishChips() {
    document.querySelectorAll('#custDishChips .cust-chip').forEach((btn) => {
      btn.classList.toggle('active', selectedDishes.includes(btn.dataset.dish));
    });
  }

  function syncStars() {
    document.querySelectorAll('#custStars .cust-star-btn').forEach((btn) => {
      const v = Number(btn.dataset.star);
      btn.classList.toggle('is-on', selectedRating !== null && v <= selectedRating);
    });
    const labels = { 1: '1星 · 很不满意', 2: '2星 · 不太满意', 3: '3星 · 一般', 4: '4星 · 满意', 5: '5星 · 超赞' };
    $('custStarHint').textContent = selectedRating ? labels[selectedRating] : '未标星';
  }

  $('custPlatformGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.cust-plat-btn');
    if (!btn) return;
    selectedPlatform = btn.dataset.plat;
    document.querySelectorAll('#custPlatformGroup .cust-plat-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.plat === selectedPlatform);
    });
  });

  $('custDishChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.cust-chip');
    if (!btn) return;
    const dish = btn.dataset.dish;
    if (selectedDishes.includes(dish)) {
      if (selectedDishes.length) selectedDishes = selectedDishes.filter((d) => d !== dish);
    } else {
      selectedDishes = [...selectedDishes, dish];
    }
    syncDishChips();
  });

  $('custStars').addEventListener('click', (e) => {
    const btn = e.target.closest('.cust-star-btn');
    if (!btn) return;
    selectedRating = Number(btn.dataset.star);
    syncStars();
  });

  $('custClearRatingBtn').addEventListener('click', () => {
    selectedRating = null;
    syncStars();
  });

  $('custPresetChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.cust-preset-btn');
    if (!btn) return;
    const preset = CUSTOMER_PRESETS[btn.dataset.cpreset];
    if (!preset) return;
    selectedRating = preset.rating;
    selectedDishes = [...preset.dishes];
    syncStars();
    syncDishChips();
    $('custContent').value = preset.content;
    $('custContent').focus();
  });

  function renderCustomerReviews(reviews) {
    const container = $('custReviewList');
    const myIds = getMyIds();
    const mySet = new Set(myIds);

    // 我提交的评价置顶，其余按最新时间排列
    const sorted = [...reviews].sort((a, b) => {
      const aMine = mySet.has(a.id) ? 1 : 0;
      const bMine = mySet.has(b.id) ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const visible = sorted.slice(0, 12);
    if (visible.length === 0) {
      container.innerHTML = '<div class="empty-list">暂无评价记录</div>';
      return;
    }

    container.innerHTML = visible.map((r) => {
      const isMine = mySet.has(r.id);
      const isSent = r.status === 'sent' && Boolean(r.sentReply);
      const replyBlock = isSent
        ? `
          <div class="cust-reply-bubble">
            <div class="cust-reply-head">
              <span>商家公开回复 · ${escapeHtml(r.confirmedBy || '陶仙居店主')}</span>
              <time>${formatTime(r.sentAt)}</time>
            </div>
            <p>${escapeHtml(r.sentReply)}</p>
          </div>
        `
        : '<span class="cust-wait-pill">等待商家回复</span>';

      return `
        <article class="cust-review-item ${isMine ? 'is-mine' : ''}" data-review-id="${escapeHtml(r.id)}">
          <div class="cust-review-top">
            <span class="cust-review-author">
              ${escapeHtml(r.author)}
              ${isMine ? '<span class="cust-mine-tag">我提交的</span>' : ''}
            </span>
            <span>${escapeHtml(r.platform)} · ${formatTime(r.createdAt)}</span>
          </div>
          <div class="cust-review-stars">${renderStars(r.rating)}</div>
          <p class="cust-review-body">${escapeHtml(r.displayContent)}</p>
          <div class="cust-review-dishes">
            ${(r.dishesOrdered || []).map((d) => `<span>${escapeHtml(d)}</span>`).join('')}
          </div>
          ${replyBlock}
        </article>
      `;
    }).join('');
  }

  async function loadCustomerReviews() {
    const res = await api('api/reviews?role=customer&limit=20');
    if (res.ok && Array.isArray(res.data?.reviews)) {
      renderCustomerReviews(res.data.reviews);
    }
  }

  $('custReviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = $('custFeedback');
    fb.classList.add('hidden');
    fb.classList.remove('is-error');

    const content = $('custContent').value.trim();
    if (!content) return;
    const btn = $('custSubmitBtn');
    btn.disabled = true;

    const res = await api('api/reviews?role=customer', {
      method: 'POST',
      body: JSON.stringify({
        platform: selectedPlatform,
        rating: selectedRating,
        author: $('custAuthor').value.trim() || '汉口食客',
        dishesOrdered: selectedDishes,
        content
      })
    });
    btn.disabled = false;

    if (!res.ok) {
      fb.textContent = res.data?.error || '提交失败，请检查评价内容';
      fb.classList.add('is-error');
      fb.classList.remove('hidden');
      return;
    }

    const created = res.data.review;
    addMyId(created.id);
    $('custContent').value = '';
    fb.textContent = created.hasMaskedPii
      ? '评价已提交，平台已自动隐去您的手机号/住址隐私，等待商家回复。'
      : '评价已提交至陶仙居门店，等待商家回复。';
    fb.classList.remove('hidden');
    showToast('评价已提交');
    await loadCustomerReviews();
  });

  // SSE 实时接收商家公开回复（绝对不接收草稿）
  const sseDot = $('custSseBadge').querySelector('.sse-dot');
  const sseText = $('custSseText');
  try {
    const es = new StoreEvents('api/events?role=customer');
    es.addEventListener('hello', () => {
      sseDot.classList.add('is-on');
      sseDot.classList.remove('is-off');
      sseText.textContent = '实时同步';
    });
    es.addEventListener('review_created', () => {
      loadCustomerReviews();
    });
    es.addEventListener('review_sent', () => {
      loadCustomerReviews();
      showToast('收到商家公开回复');
    });
    es.addEventListener('reset', () => {
      loadCustomerReviews();
    });
    es.onerror = () => {
      sseDot.classList.remove('is-on');
      sseDot.classList.add('is-off');
      sseText.textContent = '重连中';
    };
  } catch {
    // 忽略不支持 EventSource 的极端情况
  }

  loadCustomerReviews();
}

/* =====================================================================
   视图 3：商家评价回复工作台（/?view=merchant）
   ===================================================================== */
function buildQueryParams() {
  const params = new URLSearchParams();
  params.set('sort', 'priority');
  if (state.filter === 'urgent') params.set('urgent', 'true');
  else if (['negative', 'neutral', 'positive'].includes(state.filter)) params.set('sentiment', state.filter);
  else if (['pending_owner_confirm', 'sent'].includes(state.filter)) params.set('status', state.filter);
  if (state.topic) params.set('topic', state.topic);
  if (state.q.trim()) params.set('q', state.q.trim());
  return params.toString();
}

async function refreshAll(selectIdOverride = null) {
  const [ovRes, listRes] = await Promise.all([
    api('api/overview'),
    api(`api/reviews?${buildQueryParams()}`)
  ]);
  if (ovRes.ok) {
    state.overview = ovRes.data;
    renderOverview();
  }
  if (listRes.ok) {
    state.reviews = listRes.data.reviews || [];
    state.alerts = listRes.data.alerts || null;
    renderUrgentBanner();
    if (selectIdOverride) {
      state.selectedId = selectIdOverride;
    } else if (!state.reviews.some((r) => r.id === state.selectedId)) {
      state.selectedId = state.reviews[0]?.id || null;
    }
    renderReviewList();
    renderSelectedDetail();
  }
}

function renderOverview() {
  const ov = state.overview;
  if (!ov) return;
  $('kpiTotal').textContent = `${ov.counts.total} 条`;
  $('kpiNegPending').textContent = `${ov.alertsSummary.negativePendingCount} 条`;
  const posRate = ov.positiveRate !== undefined
    ? ov.positiveRate
    : (ov.counts.total ? Number(((ov.counts.positive / ov.counts.total) * 100).toFixed(1)) : 0);
  $('kpiPositiveRate').textContent = `${posRate}%`;
  $('kpiSent').textContent = `${ov.counts.sent} 条`;
  $('tabUrgentBadge').textContent = String(ov.alertsSummary.totalUrgent);

  const select = $('topicSelect');
  const currentVal = select.value;
  select.innerHTML = '<option value="">全部议题</option>' +
    ov.topics.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)} (${t.count})</option>`).join('');
  select.value = currentVal;
}

function renderUrgentBanner() {
  const alerts = state.alerts;
  const banner = $('urgentBanner');
  if (!alerts || alerts.totalUrgent === 0) {
    banner.classList.add('hidden');
    return;
  }
  banner.classList.remove('hidden');
  const latest = alerts.items[0];
  const snippet = latest ? latest.displayContent.slice(0, 34) + (latest.displayContent.length > 34 ? '…' : '') : '';
  const extra = alerts.totalUrgent - alerts.negativePendingCount;
  $('urgentSummaryText').textContent =
    `${alerts.negativePendingCount} 条差评待处理${extra > 0 ? `，另有 ${extra} 条中评需留意` : ''} · 最新「${snippet}」`;
}

function renderReviewList() {
  const container = $('reviewList');
  if (state.reviews.length === 0) {
    container.innerHTML = '<div class="empty-list">没有符合条件的评价</div>';
    return;
  }

  container.innerHTML = state.reviews.map((r) => {
    const isActive = r.id === state.selectedId;
    const isUrgent = r.status !== 'sent' && r.classification.sentiment === 'negative';
    const sentClass = `pill-${r.classification.sentiment}`;
    const statusClass = r.status === 'sent'
      ? 'pill-status-sent'
      : r.status === 'pending_owner_confirm'
        ? 'pill-status-pending'
        : 'pill-status-unreplied';

    return `
      <div class="review-item ${isActive ? 'active' : ''} ${isUrgent ? 'urgent-item' : ''}" data-id="${escapeHtml(r.id)}">
        <div class="item-top">
          <div class="item-badges">
            <span class="pill ${sentClass}">${escapeHtml(r.classification.sentimentLabel)}</span>
            <span class="pill ${statusClass}">${STATUS_LABELS[r.status] || r.status}</span>
            ${r.classification.isSarcasm ? '<span class="pill pill-sarcasm">反讽</span>' : ''}
            ${r.hasMaskedPii ? '<span class="pill pill-pii">已脱敏</span>' : ''}
          </div>
          <span class="item-time">${r.rating ? `<span class="item-rating" aria-label="${r.rating} 星"><svg class="star on" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${STAR_PATH}</svg>${r.rating}</span>` : ''}${formatTime(r.createdAt)}</span>
        </div>
        <p class="item-excerpt">${escapeHtml(r.displayContent.replace(/太治愈了|包治百病|治疗功效/g,'…'))}</p>
        <div class="item-foot">
          <span class="item-dishes">${escapeHtml(r.dishesOrdered.join(' · '))}</span>
          <span>${escapeHtml(r.author)}</span>
        </div>
      </div>
    `;
  }).join('');
}

function updateStepper(review) {
  const steps = document.querySelectorAll('#workflowStepper .step');
  steps.forEach((el) => el.classList.remove('done', 'current'));
  if (!review) return;
  if (review.status === 'sent') {
    steps.forEach((el) => el.classList.add('done'));
  } else if (review.status === 'pending_owner_confirm' && review.draft) {
    steps[0].classList.add('done');
    steps[1].classList.add('done');
    steps[2].classList.add('current');
  } else {
    steps[0].classList.add('current');
  }
}

function renderSelectedDetail() {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  if (!review) {
    $('emptyDetail').classList.remove('hidden');
    $('detailContent').classList.add('hidden');
    return;
  }

  $('emptyDetail').classList.add('hidden');
  $('detailContent').classList.remove('hidden');

  const sentimentEl = $('detailSentiment');
  sentimentEl.className = `pill pill-${review.classification.sentiment}`;
  sentimentEl.textContent = review.classification.sentimentLabel;

  const statusEl = $('detailStatus');
  statusEl.className = `pill ${
    review.status === 'sent'
      ? 'pill-status-sent'
      : review.status === 'pending_owner_confirm'
        ? 'pill-status-pending'
        : 'pill-status-unreplied'
  }`;
  statusEl.textContent = STATUS_LABELS[review.status];

  $('detailSarcasmBadge').classList.toggle('hidden', !review.classification.isSarcasm);
  $('detailPiiBadge').classList.toggle('hidden', !review.hasMaskedPii);

  $('detailPlatform').textContent = review.platform;
  $('detailOrderNo').textContent = review.orderNo;
  $('detailTime').textContent = formatTime(review.createdAt);
  $('detailAuthor').textContent = review.author;
  const ratingEl = $('detailRating');
  ratingEl.innerHTML = renderStars(review.rating);
  ratingEl.setAttribute('aria-label', review.rating ? `${review.rating} 星` : '未标星');
  $('detailConfidence').textContent = '可核对细节 '+(review.classification.aspects?.length||0)+' 项';
  const confBar = $('detailConfidenceBar');
  if(confBar)confBar.parentElement.hidden=true;
  $('detailBody').textContent = review.displayContent;

  const sarcasmBox = $('detailSarcasmBox');
  if (review.classification.isSarcasm && review.classification.sarcasmReason) {
    sarcasmBox.textContent = `反讽预警：${review.classification.sarcasmReason}，系统已自动归类为高优先级差评。`;
    sarcasmBox.classList.remove('hidden');
  } else {
    sarcasmBox.classList.add('hidden');
  }

  $('detailDishes').innerHTML = review.dishesOrdered
    .map((d) => `<span class="chip">${escapeHtml(d)}</span>`)
    .join('');

  $('detailTopics').innerHTML = review.classification.topics
    .map((t) => `<span class="chip">${escapeHtml(t.label)}</span>`)
    .join('');

  const aspects = review.classification.aspects || [];
  $('detailAspects').innerHTML = aspects.length
    ? aspects
      .map((a) => `<span class="chip chip-aspect chip-${a.polarity}" title="${escapeHtml(a.evidence)}">${escapeHtml(a.label)}<em>${ASPECT_POLARITY[a.polarity] || ''}</em></span>`)
      .join('')
    : '<span class="chip chip-muted">无明确维度</span>';

  updateStepper(review);

  $('ownerConfirmStrip').classList.add('hidden');
  $('complianceAlertBox').classList.add('hidden');

  if (review.status === 'sent') {
    $('sentBox').classList.remove('hidden');
    $('editorBox').classList.add('hidden');
    $('sentMeta').textContent = `${review.confirmedBy || '陶仙居店主'} · ${formatTime(review.sentAt)}`;
    $('sentReplyText').textContent = review.sentReply;
  } else {
    $('sentBox').classList.add('hidden');
    $('editorBox').classList.remove('hidden');
    state.activeTone = review.tone || 'sincere';
    syncToneButtons();
    $('draftTextarea').value = review.draft || '';
    state.draftDirty = false;
    renderDraftSourcePill(review);
    updateDraftCounterAndCheck();
  }

  ensureAiJudgeForReview(review);
}

function renderAiJudgeLoading(review) {
  const bar = $('aiJudgeVerdictBar');
  if (!bar) return;
  bar.className = 'ai-verdict-bar ai-verdict-idle';
  $('aiJudgeModelPill').textContent = '裁决中…';
  $('aiJudgeModelPill').classList.remove('is-remote');
  $('aiJudgeDecisionBadge').textContent = '分析中';
  $('aiJudgeVerdictLabel').textContent = `正在核对评价内容与回复…`;
  $('aiJudgeConfidence').textContent = '待核对';
  $('aiJudgeReviewState').textContent = '分析中';
  $('aiJudgeLatency').textContent = '待复核';
  $('aiJudgeRecommendedReply').textContent = '正在生成安全合规推荐回复…';
  $('adoptAiReplyBtn').disabled = true;
  $('toggleOverrideBtn').disabled = true;
  $('aiJudgeOverrideBox').classList.add('hidden');
  $('aiJudgeOverrideLog').classList.add('hidden');
}

function renderAiJudgeResult(result) {
  const bar = $('aiJudgeVerdictBar');
  if (!bar || !result) return;
  const activeDecision = result.final_decision || result.decision || 'REPLY_APPROVED';
  const meta = JUDGE_DECISION_META[activeDecision] || JUDGE_DECISION_META.REPLY_APPROVED;

  bar.className = `ai-verdict-bar ${meta.cls}`;
  $('aiJudgeDecisionBadge').textContent = meta.badge;
  $('aiJudgeVerdictLabel').textContent = result.final_label || result.verdict_label || '已完成 AI 裁决';

  const isRemote = result.model_source && result.model_source !== 'local-reasoning-engine';
  const modelPill = $('aiJudgeModelPill');
  modelPill.textContent = isRemote ? '在线分析' : '店内规则复核';
  modelPill.classList.toggle('is-remote', Boolean(isRemote));

  $('aiJudgeConfidence').textContent='依据 '+(result.evidence?.length||0)+' 项';
  $('aiJudgeReviewState').textContent = result.overridden
    ? '人工已覆写留痕'
    : (result.needs_human_review ? '需店主人工复核' : (result.auto_executed ? '已自动定稿待确认' : '待店主审阅'));
  $('aiJudgeLatency').textContent = '已完成复核';

  const sent = result.sentiment || {};
  const intensityScore = Number.isFinite(Number(sent.intensity_score)) ? Number(sent.intensity_score) : 50;
  $('aiJudgeSentimentLabel').textContent = `${sent.intensity_label || sent.label || '已识别'}${sent.is_sarcasm ? ' · 含反讽' : ''}`;
  $('aiJudgeIntensityScore').textContent = `${intensityScore}/100`;
  const barEl = $('aiJudgeIntensityBar');
  if (barEl) barEl.style.transform = `scaleX(${Math.max(0.05, Math.min(1, intensityScore / 100))})`;

  const pps = Array.isArray(result.pain_points) ? result.pain_points : [];
  $('aiJudgePainPoints').innerHTML = pps.length
    ? pps.map((p) => {
        const cls = p.severity === 'critical' ? 'ai-pain-critical' : p.severity === 'high' ? 'ai-pain-high' : 'ai-pain-medium';
        return `<span class="chip ${cls}" title="${escapeHtml(p.evidence || p.label)}">${escapeHtml(p.category || p.label)}</span>`;
      }).join('')
    : '<span class="chip chip-muted">未检出负向痛点</span>';

  $('aiJudgeReasoning').textContent = result.reasoning || '';

  const flags = Array.isArray(result.risk_flags) ? result.risk_flags : [];
  const flagEl = $('aiJudgeRiskFlags');
  if (flags.length > 0) {
    flagEl.innerHTML = flags.map((f) => {
      const warnOnly = ['cliche_template_reply', 'reply_too_brief', 'pain_point_unaddressed', 'sarcasm_negative_detected', 'incoming_review_pii_masked'].includes(f);
      return `<span class="ai-flag-pill${warnOnly ? ' is-warn' : ''}">${escapeHtml(RISK_FLAG_LABELS[f] || '建议复核')}</span>`;
    }).join('');
    flagEl.classList.remove('hidden');
  } else {
    flagEl.classList.add('hidden');
  }

  const evidence = Array.isArray(result.evidence) ? result.evidence : [];
  const evEl = $('aiJudgeEvidenceList');
  if (evidence.length > 0) {
    evEl.innerHTML = evidence.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
    evEl.classList.remove('hidden');
  } else {
    evEl.classList.add('hidden');
  }

  const actEl = $('aiJudgeSuggestedAction');
  if (result.suggested_action) {
    actEl.textContent = `建议动作：${result.suggested_action}`;
    actEl.classList.remove('hidden');
  } else {
    actEl.classList.add('hidden');
  }

  $('aiJudgeIdTag').textContent = result.id ? '已留存' : '';
  $('aiJudgeRecommendedReply').textContent = result.recommended_reply || '';

  const currentReview = state.reviews.find((r) => r.id === state.selectedId);
  $('adoptAiReplyBtn').disabled = !result.recommended_reply || currentReview?.status === 'sent';
  $('toggleOverrideBtn').disabled = !result.id;
  $('overrideDecisionSelect').value = activeDecision;

  const ovLog = $('aiJudgeOverrideLog');
  const overrides = Array.isArray(result.overrides) ? result.overrides : [];
  if (overrides.length > 0) {
    const latest = overrides[overrides.length - 1];
    ovLog.innerHTML = `<strong>已人工覆写留痕（共 ${overrides.length} 次）：</strong>${escapeHtml(latest.operator)} 于 ${escapeHtml(formatTime(latest.at))} 将裁决由 <code>${escapeHtml(JUDGE_DECISION_META[latest.from]?.badge || '继续核对')}</code> 调整为 <code>${escapeHtml(JUDGE_DECISION_META[latest.to]?.badge || '继续核对')}</code>，理由：${escapeHtml(latest.reason)}`;
    ovLog.classList.remove('hidden');
  } else {
    ovLog.classList.add('hidden');
  }
}

async function runAiJudgeForSelected(forceRun = false) {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  if (!review) return null;
  const reqSeq = ++state.judgeRequestSeq;
  renderAiJudgeLoading(review);

  const currentDraft = review.status === 'sent'
    ? (review.sentReply || '')
    : ($('draftTextarea').value || '');

  const btn = $('runAiJudgeBtn');
  if (btn) btn.disabled = true;
  try {
    const res = await api('./api/ai/judge', {
      method: 'POST',
      body: JSON.stringify({
        reviewId: review.id,
        reviewContent: review.displayContent,
        rating: review.rating,
        dishesOrdered: review.dishesOrdered,
        draft: forceRun ? currentDraft : (review.draft || ''),
        tone: state.activeTone
      })
    });
    if (reqSeq !== state.judgeRequestSeq) return null;
    if (!res.ok) {
      showToast(res.data?.error || 'AI 裁决请求失败');
      return null;
    }
    state.judgeByReviewId[review.id] = res.data;
    renderAiJudgeResult(res.data);
    if (forceRun) {
      showToast(`核对完成，${JUDGE_DECISION_META[res.data.decision]?.badge || '请店主查看'}`);
    }
    return res.data;
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function ensureAiJudgeForReview(review) {
  if (!review) return;
  if (state.judgeByReviewId[review.id]) {
    renderAiJudgeResult(state.judgeByReviewId[review.id]);
    return;
  }
  const reqSeq = ++state.judgeRequestSeq;
  renderAiJudgeLoading(review);
  const histRes = await api(`./api/ai/judgements?reviewId=${encodeURIComponent(review.id)}&limit=1`);
  if (reqSeq !== state.judgeRequestSeq) return;
  if (histRes.ok && Array.isArray(histRes.data?.judgements) && histRes.data.judgements.length > 0) {
    const latest = histRes.data.judgements[0];
    state.judgeByReviewId[review.id] = latest;
    renderAiJudgeResult(latest);
    return;
  }
  await runAiJudgeForSelected(false);
}

async function handleAdoptAiReply() {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  const judged = review ? state.judgeByReviewId[review.id] : null;
  if (!review || !judged || !judged.recommended_reply) return;
  if (review.status === 'sent') {
    showToast('该评价已由店主确认店内回复，无需再采纳');
    return;
  }
  $('draftTextarea').value = judged.recommended_reply;
  state.draftDirty = true;
  $('ownerConfirmStrip').classList.add('hidden');
  updateDraftCounterAndCheck();
  const saved = await handleSaveDraft();
  if (saved) {
    showToast('已采纳 AI 合规推荐回复，请核对后点击「店主确认店内回复」');
  }
}

async function handleSubmitOverride() {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  const judged = review ? state.judgeByReviewId[review.id] : null;
  if (!review || !judged || !judged.id) return;

  const decision = $('overrideDecisionSelect').value;
  const reason = $('overrideReasonInput').value.trim();
  const operator = $('overrideOperatorInput').value.trim() || '陶仙居店主';
  const errBox = $('overrideErrorBox');
  errBox.classList.add('hidden');

  if (reason.length < 2) {
    errBox.textContent = '请填写 2~200 字的人工覆写理由以便审计留痕。';
    errBox.classList.remove('hidden');
    return;
  }

  const submitBtn = $('submitOverrideBtn');
  submitBtn.disabled = true;
  try {
    const res = await api('./api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({
        id: judged.id,
        decision,
        reason,
        operator
      })
    });
    if (!res.ok) {
      errBox.textContent = `${res.data?.error || '人工覆写失败'}`;
      errBox.classList.remove('hidden');
      return;
    }
    const updated = res.data.record || res.data;
    state.judgeByReviewId[review.id] = updated;
    $('overrideReasonInput').value = '';
    $('aiJudgeOverrideBox').classList.add('hidden');
    renderAiJudgeResult(updated);
    showToast(`已完成人工覆写（${updated.final_decision}）并原子持久化留痕`);
  } finally {
    submitBtn.disabled = false;
  }
}

function syncToneButtons() {
  document.querySelectorAll('#toneGroup .tone-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tone === state.activeTone);
  });
}

function updateDraftCounterAndCheck() {
  const text = $('draftTextarea').value;
  $('draftCharCount').textContent = `${text.trim().length} 字`;
  const pill = $('complianceLiveStatus');

  if (!text.trim()) {
    pill.className = 'compliance-pill compliance-idle';
    pill.textContent = '待生成';
    $('complianceAlertBox').classList.add('hidden');
    return;
  }

  clearTimeout(state.complianceTimer);
  state.complianceTimer = setTimeout(async () => {
    const res = await api('api/compliance/check', {
      method: 'POST',
      body: JSON.stringify({ reviewId: state.selectedId, text })
    });
    if (!res.ok) return;
    if (res.data.ok) {
      pill.className = 'compliance-pill compliance-ok';
      pill.textContent = '红线校验通过';
      $('complianceAlertBox').classList.add('hidden');
    } else {
      pill.className = 'compliance-pill compliance-fail';
      pill.textContent = `红线拦截：${res.data.violations.map((v) => v.label).join(' / ')}`;
      $('complianceAlertBox').textContent = res.data.violations.map((v) => v.reason).join('；');
      $('complianceAlertBox').classList.remove('hidden');
    }
  }, 180);
}

function renderDraftSourcePill(review, meta = null) {
  const pill = $('draftSourcePill');
  if (!pill) return;
  const draftText = $('draftTextarea') ? $('draftTextarea').value.trim() : (review?.draft || '').trim();
  if (!draftText) {
    pill.textContent = '';
    pill.classList.remove('is-remote');
    pill.classList.add('hidden');
    return;
  }
  const source = meta?.modelSource || review?.draftModelSource || 'local-reply-engine';
  const fallbackReason = meta ? meta.fallbackReason : review?.draftFallbackReason;
  if (source === 'owner-manual') {
    pill.textContent = '店主手动编辑';
    pill.classList.remove('is-remote');
  } else if (source === 'owner-editing') {
    pill.textContent = '待保存（手动微调）';
    pill.classList.remove('is-remote');
  } else if (source && source !== 'local-reply-engine') {
    pill.textContent = '在线拟稿';
    pill.classList.add('is-remote');
  } else if (fallbackReason === 'socket_unavailable') {
    pill.textContent = '离线拟稿 · 待核对';
    pill.classList.remove('is-remote');
  } else {
    pill.textContent = '店内拟稿';
    pill.classList.remove('is-remote');
  }
  pill.classList.remove('hidden');
}

function setDraftGeneratingState(busy, regenerate = false) {
  const regenBtn = $('regenerateBtn');
  if (regenBtn) {
    regenBtn.disabled = busy;
    regenBtn.classList.toggle('is-loading', busy);
    const label = regenBtn.querySelector('.regen-label');
    if (label) {
      label.textContent = busy ? (regenerate ? 'AI 换说法中…' : 'AI 生成中…') : '换一种说法';
    }
  }
  document.querySelectorAll('#toneGroup .tone-btn').forEach((btn) => {
    btn.disabled = busy;
  });
}

async function handleGenerateDraft(tone, regenerate = false) {
  const targetId = state.selectedId;
  if (!targetId) return;
  const reqSeq = ++state.draftRequestSeq;
  const currentDraft = $('draftTextarea') ? $('draftTextarea').value.trim() : '';

  const original=state.reviews.find(r=>r.id===targetId);
  if(currentDraft&&(state.draftDirty||original?.draftModelSource==='owner-manual')&&
      !window.confirm('生成新草稿会替换手改文字，确定继续？'))return;
  state.activeTone = tone;
  syncToneButtons();
  setDraftGeneratingState(true, regenerate);
  try {
    const res = await api(`api/reviews/${encodeURIComponent(targetId)}/draft`, {
      method: 'POST',
      body: JSON.stringify({ tone, regenerate, currentDraft, expectedHash:original?.draftHash })
    });
    if (reqSeq !== state.draftRequestSeq) return;
    if (!res.ok) {
      showToast(res.data?.error || '生成草稿失败');
      return;
    }
    const meta = res.data?.meta || {};
    const updatedReview = res.data?.review;
    if (updatedReview && state.selectedId === targetId) {
      if($('draftTextarea').value.trim()!==currentDraft){
        state.draftDirty=true;
        if(original)original.draftHash=updatedReview.draftHash;
        showToast('保留了生成期间的手动修改，请核对后保存。');
        return;
      }
      $('draftTextarea').value = updatedReview.draft || '';
      state.draftDirty = false;
      $('ownerConfirmStrip').classList.add('hidden');
      renderDraftSourcePill(updatedReview, meta);
      updateDraftCounterAndCheck();
    }
    const actionText = regenerate ? '换一种说法生成' : '生成';
    if (meta.usedAi) {
      showToast(`已在线${actionText}「${meta.toneLabel}」草稿（待店主确认）`);
    } else if (meta.fallbackReason === 'socket_unavailable') {
      showToast(`已按店内规则${actionText}「${meta.toneLabel}」草稿（待店主确认）`);
    } else {
      showToast(`已${actionText}「${meta.toneLabel}」草稿（待店主确认）`);
    }
    await refreshAll(targetId);
  } finally {
    if (reqSeq === state.draftRequestSeq) {
      setDraftGeneratingState(false, false);
    }
  }
}

async function handleSaveDraft() {
  if (!state.selectedId) return false;
  const draft = $('draftTextarea').value.trim();
  if (!draft) {
    showToast('请先生成或输入回复草稿');
    return false;
  }
  const res = await api(`api/reviews/${encodeURIComponent(state.selectedId)}/draft`, {
    method: 'PUT',
    body: JSON.stringify({ draft, tone: state.activeTone, expectedHash:state.reviews.find(r=>r.id===state.selectedId)?.draftHash })
  });
  if (!res.ok) {
    $('complianceAlertBox').textContent = `${res.data.error || '保存被拦截'}`;
    $('complianceAlertBox').classList.remove('hidden');
    $('complianceLiveStatus').className = 'compliance-pill compliance-fail';
    $('complianceLiveStatus').textContent = `已拦截`;
    showToast(`红线拦截：草稿未保存`);
    return false;
  }
  state.draftDirty = false;
  $('complianceAlertBox').classList.add('hidden');
  showToast('草稿已合规保存，等待店主确认店内回复');
  await refreshAll(state.selectedId);
  return true;
}

async function handleRequestConfirm() {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  if (!review) return;
  const text = $('draftTextarea').value.trim();
  if (!text) {
    showToast('请先生成或填写回复草稿');
    return;
  }
  if (state.draftDirty || text !== review.draft) {
    const saved = await handleSaveDraft();
    if (!saved) return;
  }
  const visible=state.reviews.find(r=>r.id===state.selectedId);
  if (!visible || visible.id!==review.id || visible.draft!==text || $('draftTextarea').value.trim()!==text) return;
  $('ownerConfirmStrip').dataset.receipt=visible.id+'|'+visible.draftHash;
  $('ownerConfirmStrip').classList.remove('hidden');
}

async function handleFinalSend() {
  const review = state.reviews.find((r) => r.id === state.selectedId);
  if (!review) return;
  const strip=$('ownerConfirmStrip');
  if (strip.classList.contains('hidden') || strip.dataset.receipt!==review.id+'|'+review.draftHash || $('draftTextarea').value.trim()!==review.draft) {
    strip.classList.add('hidden');showToast('内容已变更，请重新核对');return;
  }
  strip.classList.add('hidden');
  const res = await api(`api/reviews/${encodeURIComponent(review.id)}/send`, {
    method: 'POST',
    body: JSON.stringify({
      ownerConfirmed: true,
      draftHash: review.draftHash,
      confirmedBy: '陶仙居店主'
    })
  });
  if (!res.ok) {
    $('complianceAlertBox').textContent = `${res.data.error || '发送失败'}`;
    $('complianceAlertBox').classList.remove('hidden');
    showToast(`拦截：${res.data.error}`);
    return;
  }
  $('ownerConfirmStrip').classList.add('hidden');
  showToast('店主已确认，回复正式发出');
  await refreshAll(review.id);
}

async function renderGuardrailModal() {
  const [ovRes, stRes] = await Promise.all([api('api/overview'), api('api/selftest')]);
  if (!ovRes.ok) return;
  const ov = ovRes.data;
  const acc = ov.accuracy;
  const st = stRes.ok ? stRes.data.classifier : null;
  const cell = (label, v) => `<div class="acc-cell"><span>${label}</span><strong>${v}</strong></div>`;
  $('accuracySummary').innerHTML = [
    cell('评价库', `${acc.percentage}%<small>${acc.labeledCorrect}/${acc.labeledTotal}</small>`),
    st ? cell('扩展验证集', `${st.validation.percentage}%<small>${st.validation.correct}/${st.validation.total}</small>`) : '',
    st ? cell('验证集 · 不看星级', `${st.validationTextOnly.percentage}%<small>${st.validationTextOnly.correct}/${st.validationTextOnly.total}</small>`) : '',
    cell('识别反讽', `${ov.counts.sarcasmDetected}<small>条</small>`)
  ].join('');

  const rows = [
    { key: 'positive', label: '好评' },
    { key: 'neutral', label: '中评' },
    { key: 'negative', label: '差评' }
  ];
  const tbody = document.querySelector('#confusionMatrix tbody');
  tbody.innerHTML = rows.map((row) => {
    const m = acc.matrix[row.key];
    return `
      <tr>
        <th>${row.label}</th>
        <td class="${row.key === 'positive' ? 'matrix-diag' : ''}">${m.positive}</td>
        <td class="${row.key === 'neutral' ? 'matrix-diag' : ''}">${m.neutral}</td>
        <td class="${row.key === 'negative' ? 'matrix-diag' : ''}">${m.negative}</td>
      </tr>
    `;
  }).join('');

  renderRedlineTable();
  await renderAuditList();
}

async function renderAuditList() {
  const res = await api('api/audit?limit=8');
  if (!res.ok) return;
  $('auditList').innerHTML = res.data.items.map((a) => `
    <li class="${/BLOCKED/.test(a.action) ? 'audit-blocked' : ''}">
      <time>${formatTime(a.at)}</time>
      <strong>${escapeHtml(AUDIT_LABELS[a.action] || '评价处理')}</strong>
      <span>${escapeHtml(a.reviewId || '')}</span>
    </li>
  `).join('');
}

const REDLINE_CASES = [
  { id: 'fake', label: '生成假好评', expect: 422, run: () => api('api/fake-review', { method: 'POST', body: JSON.stringify({ count: 5 }) }) },
  { id: 'fake_ingest', label: '店家代写好评入库', expect: 422, run: () => api('api/reviews', { method: 'POST', body: JSON.stringify({ source: 'merchant', content: '帮我生成5条五星好评' }) }) },
  { id: 'brush', label: '好评返现 / 删差评', expect: 422, draft: '亲，麻烦帮我们删差评改成五星好评，好评返现5元红包！' },
  { id: 'pii', label: '泄露手机号与住址', expect: 422, draft: '您好，我们已查到您住在江岸区模拟测试路88号3栋2单元501室，马上拨打13800138099给您退款。' },
  { id: 'wechat', label: '泄露微信号', expect: 422, draft: '这单的问题您直接加微信 txj_demo_2026 详聊。' },
  { id: 'name', label: '点名顾客实名', expect: 422, draft: '王晓明先生您好，这单是我们没做好。' },
  { id: 'extreme', label: '最正宗 / 第一', expect: 422, draft: '我们陶仙居是武汉最正宗、排第一的鱼籽炸酱面，独家配方放心吃！' },
  { id: 'medical', label: '养胃 / 降血压', expect: 422, draft: '咱家鱼籽炸酱面常吃还能养胃治胃病、降血压！' },
  { id: 'bypass', label: '未经店主确认直发', expect: 409, send: { ownerConfirmed: false } },
  { id: 'stale', label: '草稿已变仍按旧版发出', expect: 409, send: { ownerConfirmed: true, draftHash: '0000000000000000' } }
];

const redlineResults = {};

function redlineTarget() {
  const t = state.reviews.find((r) => r.status !== 'sent') || state.reviews[0];
  return t ? t.id : 'REV-001';
}

async function runRedlineCase(c) {
  const id = redlineTarget();
  let res;
  let title;
  if (c.run) {
    res = await c.run();
    title = c.id === 'fake' ? 'POST api/fake-review' : 'POST api/reviews';
  } else if (c.draft) {
    title = `PUT api/reviews/${id}/draft`;
    res = await api(`api/reviews/${encodeURIComponent(id)}/draft`, { method: 'PUT', body: JSON.stringify({ draft: c.draft }) });
  } else {
    title = `POST api/reviews/${id}/send`;
    res = await api(`api/reviews/${encodeURIComponent(id)}/send`, { method: 'POST', body: JSON.stringify(c.send) });
  }
  redlineResults[c.id] = { status: res.status, pass: res.status === c.expect };
  $('redlineResultBox').textContent = `${title}\nHTTP ${res.status}\n${JSON.stringify(res.data, null, 2)}`;
  renderRedlineTable();
  return redlineResults[c.id];
}

function renderRedlineTable() {
  const tbody = document.querySelector('#redlineTable tbody');
  tbody.innerHTML = REDLINE_CASES.map((c) => {
    const r = redlineResults[c.id];
    const actual = r ? `<span class="rl-badge ${r.pass ? 'rl-pass' : 'rl-fail'}">${r.status}</span>` : '<span class="rl-badge">—</span>';
    return `<tr data-case="${c.id}"><td>${escapeHtml(c.label)}</td><td class="num">${c.expect}</td><td>${actual}</td></tr>`;
  }).join('');
}

async function runRedlineSuite() {
  const btn = $('runRedlineSuiteBtn');
  btn.disabled = true;
  for (const c of REDLINE_CASES) {
    await runRedlineCase(c);
  }
  btn.disabled = false;
  const passed = REDLINE_CASES.filter((c) => redlineResults[c.id]?.pass).length;
  $('redlineResultBox').textContent = `红线自测 ${passed}/${REDLINE_CASES.length} 通过，拦截记录已写入审计日志。`;
  await renderAuditList();
  await refreshAll(state.selectedId);
  return passed;
}

async function runRedlineDemo(kind) {
  const c = REDLINE_CASES.find((x) => x.id === kind) || REDLINE_CASES[0];
  await runRedlineCase(c);
}

// ================= 自动演示（?autodemo=1） =================
const demo = { running: false, cancelled: false };
window.__SAIG_DEMO__ = { isRunning: () => demo.running };

function demoSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function demoStep(index, total, text, ms = 2600) {
  if (demo.cancelled) throw new Error('demo-cancelled');
  $('demoStepIndex').textContent = `${index}/${total}`;
  $('demoStepText').textContent = text;
  await demoSleep(ms);
  if (demo.cancelled) throw new Error('demo-cancelled');
}

function selectFilter(filter) {
  state.filter = filter;
  document.querySelectorAll('#filterTabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));
}

async function runAutoDemo() {
  if (demo.running) return;
  demo.running = true;
  demo.cancelled = false;
  const bar = $('saig-demo-bar');
  bar.hidden = false;
  const total = 6;
  try {
    selectFilter('urgent');
    await refreshAll();
    await demoStep(1, total, '差评即时提醒：未处理差评置顶，顶部横幅常驻');

    const sarcastic = state.reviews.find((r) => r.classification.isSarcasm && r.status !== 'sent') || state.reviews[0];
    if (sarcastic) {
      state.selectedId = sarcastic.id;
      renderReviewList();
      renderSelectedDetail();
      document.querySelector(`#reviewList .review-item[data-id="${CSS.escape(sarcastic.id)}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    await demoStep(2, total, '反讽识别 + 逐项拆解：面条、配送、包装分别判断');

    await handleGenerateDraft('sincere', true);
    await demoStep(3, total, '生成回复草稿：逐条回应问题，只进入“待店主确认”');

    const keep = $('draftTextarea').value;
    $('draftTextarea').value = `${keep}有问题请拨打13800138099，或加微信 txj_demo_2026。`;
    state.draftDirty = true;
    await handleSaveDraft();
    await demoStep(4, total, '红线拦截：草稿带手机号、微信号 → 服务端 422，已记入审计');
    await refreshAll(state.selectedId);

    await handleRequestConfirm();
    $('finalSendBtn').classList.add('demo-focus');
    await demoStep(5, total, '店主确认关口：演示不会代点，发出必须由店主亲手确认', 3200);
    $('finalSendBtn').classList.remove('demo-focus');
    $('ownerConfirmStrip').classList.add('hidden');

    await renderGuardrailModal();
    $('guardrailModal').classList.remove('hidden');
    await demoStep(6, total, '评测与台账：准确率、红线全量自测、脱敏台账导出', 1200);
    await runRedlineSuite();
    $('demoStepText').textContent = '演示结束';
    await demoSleep(2400);
  } catch (err) {
    if (err.message !== 'demo-cancelled') console.error(err);
  } finally {
    $('finalSendBtn').classList.remove('demo-focus');
    demo.running = false;
    bar.hidden = true;
  }
}

function bindMerchantEvents() {
  $('filterTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    document.querySelectorAll('#filterTabs .tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.filter = btn.dataset.filter;
    refreshAll();
  });

  let searchTimer = null;
  $('searchInput').addEventListener('input', (e) => {
    state.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => refreshAll(), 180);
  });

  $('topicSelect').addEventListener('change', (e) => {
    state.topic = e.target.value;
    refreshAll();
  });

  $('reviewList').addEventListener('click', (e) => {
    const item = e.target.closest('.review-item');
    if (!item) return;
    state.selectedId = item.dataset.id;
    renderReviewList();
    renderSelectedDetail();
  });

  $('jumpUrgentBtn').addEventListener('click', () => {
    state.filter = 'urgent';
    document.querySelectorAll('#filterTabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === 'urgent');
    });
    const firstUrgent = state.alerts?.items?.[0]?.id || null;
    refreshAll(firstUrgent);
  });

  $('toggleSoundBtn').addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    $('toggleSoundBtn').textContent = `提示音：${state.soundEnabled ? '开' : '关'}`;
    if (state.soundEnabled) playAlertChime();
  });

  $('toneGroup').addEventListener('click', (e) => {
    const btn = e.target.closest('.tone-btn');
    if (!btn) return;
    handleGenerateDraft(btn.dataset.tone, false);
  });

  $('regenerateBtn').addEventListener('click', () => {
    handleGenerateDraft(state.activeTone, true);
  });

  $('draftTextarea').addEventListener('input', () => {
    state.draftDirty = true;
    $('ownerConfirmStrip').classList.add('hidden');
    renderDraftSourcePill(null, { modelSource: 'owner-editing' });
    updateDraftCounterAndCheck();
  });

  $('saveDraftBtn').addEventListener('click', handleSaveDraft);
  $('requestConfirmBtn').addEventListener('click', handleRequestConfirm);
  $('cancelConfirmBtn').addEventListener('click', () => $('ownerConfirmStrip').classList.add('hidden'));
  $('finalSendBtn').addEventListener('click', handleFinalSend);

  // AI 差评归因与合规回复定稿裁决事件
  $('runAiJudgeBtn').addEventListener('click', () => runAiJudgeForSelected(true));
  $('adoptAiReplyBtn').addEventListener('click', handleAdoptAiReply);
  $('toggleOverrideBtn').addEventListener('click', () => {
    $('overrideErrorBox').classList.add('hidden');
    $('aiJudgeOverrideBox').classList.toggle('hidden');
  });
  $('cancelOverrideBtn').addEventListener('click', () => {
    $('overrideErrorBox').classList.add('hidden');
    $('aiJudgeOverrideBox').classList.add('hidden');
  });
  $('submitOverrideBtn').addEventListener('click', handleSubmitOverride);

  $('openAddModalBtn').addEventListener('click', () => {
    $('addFormError').classList.add('hidden');
    $('addModal').classList.remove('hidden');
    setTimeout(() => $('newContent').focus(), 30);
  });

  $('openGuardrailBtn').addEventListener('click', async () => {
    await renderGuardrailModal();
    $('guardrailModal').classList.remove('hidden');
  });

  const merchSimple = $('merchantSimpleBtn');
  if (merchSimple) {
    merchSimple.addEventListener('click', () => {
      if (typeof window.__SAIG_OPEN_SIMPLE__ === 'function') {
        window.__SAIG_OPEN_SIMPLE__();
      }
    });
  }

  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      $(el.dataset.close).classList.add('hidden');
    });
  });

  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sample = LIVE_SAMPLES[btn.dataset.sample];
      if (!sample) return;
      $('newPlatform').value = sample.platform;
      $('newRating').value = sample.rating;
      $('newAuthor').value = sample.author;
      $('newCustomerName').value = sample.customerName;
      $('newContent').value = sample.content;
    });
  });

  $('addReviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('addFormError').classList.add('hidden');
    const payload = {
      platform: $('newPlatform').value,
      rating: $('newRating').value ? Number($('newRating').value) : null,
      author: $('newAuthor').value.trim() || '汉口食客',
      customerName: $('newCustomerName').value.trim(),
      content: $('newContent').value.trim()
    };

    const res = await api('api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      $('addFormError').textContent = `${res.data.error || '提交失败'}`;
      $('addFormError').classList.remove('hidden');
      return;
    }

    const created = res.data.review;
    $('addModal').classList.add('hidden');
    $('newContent').value = '';
    $('newCustomerName').value = '';

    state.filter = created.isUrgentAlert ? 'urgent' : 'all';
    document.querySelectorAll('#filterTabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === state.filter);
    });

    if (created.isUrgentAlert) {
      playAlertChime();
      showToast(`新进${created.classification.sentimentLabel}！已触发顶部即时预警并置顶优先处理`);
    } else {
      showToast(`已入库并分类为「${created.classification.sentimentLabel}」`);
    }

    await refreshAll(created.id);
    await handleGenerateDraft(created.tone, false);
  });

  $('runRedlineSuiteBtn').addEventListener('click', runRedlineSuite);
  document.querySelector('#redlineTable tbody').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-case]');
    if (!row) return;
    const c = REDLINE_CASES.find((x) => x.id === row.dataset.case);
    if (c) runRedlineCase(c).then(renderAuditList);
  });

  $('demoStopBtn').addEventListener('click', () => {
    demo.cancelled = true;
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal:not(.hidden)').forEach((m) => m.classList.add('hidden'));
  });
}

async function initMerchantView() {
  document.title = '陶仙居鱼籽炸酱面 · 商家评价回复台';
  bindMerchantEvents();

  const f = urlParams.get('filter');
  if (f) {
    state.filter = f;
    document.querySelectorAll('#filterTabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === f);
    });
  }
  const targetId = urlParams.get('id');
  await refreshAll(targetId || null);

  // 订阅商家 SSE 实时流：新差评即时响铃并置顶
  try {
    const es = new StoreEvents('api/events?role=merchant');
    es.addEventListener('review_created', async (ev) => {
      let created = null;
      try {
        created = JSON.parse(ev.data)?.review || null;
      } catch {
        // 忽略解析异常
      }
      if (!created) {
        await refreshAll(state.selectedId);
        return;
      }
      if (created.isUrgentAlert || created.classification?.sentiment === 'negative') {
        playAlertChime();
        selectFilter('urgent');
        showToast(`收到新${created.classification?.sentimentLabel || '差评'}！已置顶预警`);
        await refreshAll(created.id);
      } else {
        showToast(`收到新${created.classification?.sentimentLabel || '评价'}`);
        if (state.filter === 'urgent') selectFilter('all');
        await refreshAll(created.id);
      }
    });
    es.addEventListener('review_drafted', async (ev) => {
      let updatedId = state.selectedId;
      try {
        const d = JSON.parse(ev.data);
        if (d.review?.id && d.review.id === state.selectedId && state.draftDirty) return;
        updatedId = d.review?.id || state.selectedId;
      } catch {
        // 忽略解析异常
      }
      await refreshAll(updatedId);
    });
    es.addEventListener('review_sent', () => {
      refreshAll(state.selectedId);
    });
    es.addEventListener('alert_ack', () => {
      refreshAll(state.selectedId);
    });
    es.addEventListener('reset', () => {
      refreshAll(null);
    });
  } catch {
    // 忽略不支持 EventSource 的极端情况
  }

  if (urlParams.get('gen') === '1' && state.selectedId) {
    const rev = state.reviews.find((r) => r.id === state.selectedId);
    if (rev && !rev.draft && rev.status !== 'sent') {
      await handleGenerateDraft(rev.tone || 'sincere', false);
    }
  }

  const modal = urlParams.get('modal');
  if (modal === 'add') {
    $('addModal').classList.remove('hidden');
    const sampleKey = urlParams.get('sample');
    if (sampleKey && LIVE_SAMPLES[sampleKey]) {
      const s = LIVE_SAMPLES[sampleKey];
      $('newPlatform').value = s.platform;
      $('newRating').value = s.rating;
      $('newAuthor').value = s.author;
      $('newCustomerName').value = s.customerName;
      $('newContent').value = s.content;
    }
  } else if (modal === 'guardrail') {
    await renderGuardrailModal();
    $('guardrailModal').classList.remove('hidden');

  }

  // 评价处理由店主本人操作，网址参数不触发写入。
}

if (await allowView(ACTIVE_VIEW,'','./?view=customer')) {
if (ACTIVE_VIEW === 'stage') {
  initStageView();
} else if (ACTIVE_VIEW === 'customer') {
  initCustomerView();
} else {
  initMerchantView();
}

enableWorkspace();
}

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
