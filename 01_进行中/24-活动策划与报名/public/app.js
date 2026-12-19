import {artFor,isDraft,eventLabel,localTime,download,paint,savePoster} from './event.js';
const state = {
  activities: [],
  presets: [],
  current: null,
  registrations: [],
  reminders: [],
  reminderTiming: 'before24h',
  summary: null,
  posterStyle: 'magazine',
  reviewOverrides: {},
  latestJudgement: null,
  judgeHistory: [],
  knownRegIdsByActivity: new Map(),
  newHighlightIds: new Set(),
  dualOpen: false,
  dualLoadedActivityId: null,
  dualQrActivityId: null,
  regPollTimer: null,
  regPollInFlight: false,
  lastRegSignature: ''
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// ---------- 内联 SVG 图标（线宽 1.65，圆角线帽） ----------
const ICON_PATHS = {
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  shield: '<path d="M12 3.2 5 6v5.4c0 4.3 2.9 8 7 9.4 4.1-1.4 7-5.1 7-9.4V6l-7-2.8Z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.3h.01"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  userCheck: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.7-3.6 3.3-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9"/><path d="m15.5 18 2 2 3.5-4"/>',
  calendarCheck: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M10 10h4v4h-4zM9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
  undo: '<path d="M9 14 4.5 9.5 9 5"/><path d="M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-3"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'
};

function icon(name, cls = '') {
  return `<svg class="ico${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

// ---------- AI 策划核查：纯本地规则引擎（不调用外部模型，不读取跨活动名单） ----------
const REVIEW_SOURCE='本场核查';

// 二次营销 / 引流措辞（与后端红线词表同口径）→ 合规替换
const MARKETING_REWRITES = [
  ['下期活动', '本场活动'], ['下一期', '本场'], ['其他活动', '本活动'], ['新活动推荐', '本场亮点'],
  ['跨活动', '本活动'], ['促销', '体验'], ['优惠券', '到场纪念卡'], ['折扣', '体验名额'],
  ['加微信群领', '到场领取'], ['转发集赞', '现场打卡'], ['买一送一', '现场共创'], ['新品上线', '新作展陈'],
  ['商业推广', '文化分享'], ['年卡', '活动名额'], ['会员充值', '免费报名'], ['拉新', '邀约'],
  ['导流', '分享'], ['拼团', '结伴']
];

// 广告法极限词 → 克制表述
const ABSOLUTE_REWRITES = [
  ['最佳', '优选'], ['最美', '动人'], ['最好', '很好'], ['最强', '扎实'], ['最全', '丰富'], ['最低价', '公益价'],
  ['顶级', '精选'], ['极致', '用心'], ['绝无仅有', '难得'], ['史上', ''], ['全网', ''], ['首选', '推荐'],
  ['100%', '尽力'], ['绝对', '尽量'], ['万能', '实用'], ['国家级', ''], ['唯一', '独特']
];

const XHS_TITLE_LIMIT = 20;

function parseSchedule(dateText) {
  const text = String(dateText || '').normalize('NFKC');
  const d = text.match(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?/);
  if (!d) return null;
  const date = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]));
  const t = text.match(/(\d{1,2})[:：](\d{2})\s*[-~—–至到]\s*(\d{1,2})[:：](\d{2})/);
  const single=text.match(/(\d{1,2}):(\d{2})/);
  const w = text.match(/[（(]\s*(?:周|星期)([一二三四五六日天])\s*[）)]/);
  return {
    key: `${d[1]}-${String(d[2]).padStart(2, '0')}-${String(d[3]).padStart(2, '0')}`,
    date,
    start: single ? Number(single[1])*60+Number(single[2]) : null,
    end: t ? Number(t[3]) * 60 + Number(t[4]) : null,
    weekdayText: w ? w[1] : null
  };
}

function venueKey(location) {
  return String(location || '').replace(/^江岸区/, '').replace(/[（(].*?[）)]/g, '').slice(0, 6);
}

function fmtMinutes(m) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function reviewSchedule(activity, activities) {
  const own = parseSchedule(activity.dateText);
  const evidence = [];
  if (!own) {
    return {
      key: 'schedule', title: '活动冲突核查', icon: 'calendarCheck', level: 'warn', label: '时间待规范',
      reasoning: '活动时间未按「YYYY年MM月DD日（周X）HH:MM - HH:MM」书写，无法自动比对排期。',
      evidence: [{ text: activity.dateText || '未填写时间', hit: true }]
    };
  }
  const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
  const realWeek = weekNames[own.date.getDay()];
  const issues = [];
  if (own.weekdayText && own.weekdayText.replace('天', '日') !== realWeek) {
    issues.push(`星期标注为「周${own.weekdayText}」，实为「周${realWeek}」`);
    evidence.push({ text: `${own.key} 实为周${realWeek}`, hit: true });
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (own.date < today) {
    issues.push('活动日期早于今天');
    evidence.push({ text: '排期已过', hit: true });
  }
  if (own.start !== null && own.end !== null && own.end <= own.start) {
    issues.push('结束时间不晚于开始时间');
    evidence.push({ text: `${fmtMinutes(own.start)}-${fmtMinutes(own.end)}`, hit: true });
  }

  let sameDay = 0;
  for (const other of activities || []) {
    if (!other || other.id === activity.id || other.sample || other.publication?.state==='draft') continue;
    const o = parseSchedule(other.dateText);
    if (!o || o.key !== own.key) continue;
    sameDay += 1;
    const overlap = own.start !== null && o.start !== null && own.start < (o.end??o.start+1) && o.start < (own.end??own.start+1);
    const sameVenue = venueKey(other.location) && venueKey(other.location) === venueKey(activity.location);
    if (overlap && sameVenue) {
      issues.push(`与「${other.title}」同场地同时段`);
      evidence.push({ text: `场地重叠：${other.title}`, hit: true });
    } else if (overlap) {
      issues.push(`与「${other.title}」时段重叠，人手需错峰`);
      evidence.push({ text: `时段重叠：${other.title}`, hit: true });
    }
  }

  if (evidence.length === 0) {
    evidence.push({ text: `${own.key} 周${realWeek}` });
    if (own.start!==null&&own.end===null)evidence.push({text:fmtMinutes(own.start)+' 开始，未填结束时间'});
    if (own.start !== null && own.end!==null) evidence.push({ text: `${fmtMinutes(own.start)}-${fmtMinutes(own.end)}` });
    evidence.push({ text: sameDay ? `同日另有 ${sameDay} 场 · 无重叠` : '同日无其他活动' });
  }

  const hard = issues.some((x) => x.includes('同场地') || x.includes('早于今天') || x.includes('不晚于'));
  return {
    key: 'schedule', title: '活动冲突核查', icon: 'calendarCheck',
    level: issues.length === 0 ? 'pass' : hard ? 'risk' : 'warn',
    label: issues.length === 0 ? '排期无冲突' : hard ? '排期冲突' : `需留意 ${issues.length} 处`,
    reasoning: issues.length === 0
      ? `已比对 ${Math.max(0, (activities || []).length - 1)} 场在办活动的日期、时段与场地，并校验星期标注。`
      : `${issues.join('；')}。`,
    evidence
  };
}

function collectCopyHits(text) {
  const hits = [];
  for (const [word, rep] of [...MARKETING_REWRITES, ...ABSOLUTE_REWRITES]) {
    if (text.includes(word)) hits.push({ word, rep, kind: MARKETING_REWRITES.some((m) => m[0] === word) ? '二次营销' : '极限词' });
  }
  return hits;
}

function rewriteCopyText(text) {
  let out = String(text || '');
  for (const [word, rep] of [...MARKETING_REWRITES, ...ABSOLUTE_REWRITES]) {
    out = out.split(word).join(rep);
  }
  return out;
}

function suggestXhsTitle(activity) {
  const base = String(activity.title || '').trim();
  const withTag = `${base}｜江岸周末`;
  if (withTag.length <= XHS_TITLE_LIMIT) return withTag;
  return base.length <= XHS_TITLE_LIMIT ? base : base.slice(0, XHS_TITLE_LIMIT);
}

function reviewCopy(activity, copy) {
  const c = copy || {
    xhsTitle: activity.plan?.copywriting?.xiaohongshu?.title || '',
    xhsBody: activity.plan?.copywriting?.xiaohongshu?.body || '',
    momentsBody: activity.plan?.copywriting?.moments?.body || ''
  };
  const all = `${c.xhsTitle}\n${c.xhsBody}\n${c.momentsBody}`;
  const hits = collectCopyHits(all);
  const titleLen = Array.from(String(c.xhsTitle || '')).length;
  const titleTooLong = titleLen > XHS_TITLE_LIMIT;
  const hasPrivacy = /仅用于本(?:次|场)?活动|只用于本(?:次|场)?活动/.test(all);
  const evidence = [];
  hits.slice(0, 4).forEach((h) => evidence.push({ text: `${h.kind}「${h.word}」→「${h.rep || '删去'}」`, hit: true }));
  if (titleTooLong) evidence.push({ text: `标题 ${titleLen}/${XHS_TITLE_LIMIT} 字`, hit: true });
  evidence.push(hasPrivacy ? { text: '含「仅用于本次活动」声明', ok: true } : { text: '缺少隐私用途声明', hit: true });

  const count = hits.length + (titleTooLong ? 1 : 0) + (hasPrivacy ? 0 : 1);
  const hasMarketing = hits.some((h) => h.kind === '二次营销');
  const reasons = [];
  if (hits.length) reasons.push(`命中 ${hits.length} 个${hasMarketing ? '二次营销 / 极限' : '极限'}措辞，已给出替换`);
  if (titleTooLong) reasons.push(`小红书标题超出 ${XHS_TITLE_LIMIT} 字上限，建议改为「${suggestXhsTitle(activity)}」`);
  if (!hasPrivacy) reasons.push('文案未声明报名信息用途');
  return {
    key: 'copy', title: '文案合规改写', icon: 'pen',
    level: count === 0 ? 'pass' : hasMarketing || !hasPrivacy ? 'risk' : 'warn',
    label: count === 0 ? '文案合规' : `建议改写 ${count} 处`,
    reasoning: count === 0
      ? '已逐句比对二次营销词表与广告法极限词，标题长度适配小红书，隐私用途声明完整。'
      : `${reasons.join('；')}。`,
    evidence,
    canRewrite: hits.length > 0 || titleTooLong
  };
}

function reviewRegistration(activity, registrations) {
  const cap = Number(activity.capacity) || 0;
  const list = Array.isArray(registrations) ? registrations : null;
  const count = list ? list.length : Number(activity.stats?.registeredCount || 0);
  const ratio = cap > 0 ? count / cap : 0;
  const evidence = [{ text: `报名 ${count}/${cap}` }];
  const issues = [];
  let hard = false;

  if (list) {
    const noConsent = list.filter((r) => r.consentCurrentActivityOnly !== true).length;
    const nonVirtual = list.filter((r) => r.isVirtualParticipant === false).length;
    const hashes = list.map((r) => r.contactHash).filter(Boolean);
    const dup = hashes.length - new Set(hashes).size;
    const foreign = list.filter((r) => r.activityId && r.activityId !== activity.id).length;
    evidence.push(noConsent ? { text: `${noConsent} 人未授权`, hit: true } : { text: '授权 100%', ok: true });
    if (noConsent) { issues.push(`${noConsent} 条报名缺少「仅限本活动」授权`); hard = true; }
    if (dup > 0) { issues.push(`疑似重复报名 ${dup} 条（同一联系方式）`); evidence.push({ text: `重复 ${dup}`, hit: true }); }
    if (foreign > 0) { issues.push(`${foreign} 条记录不属于本活动`); evidence.push({ text: '跨活动记录', hit: true }); hard = true; }
    if (nonVirtual > 0) evidence.push({ text: `真实报名 ${nonVirtual}` });
  }

  if (cap > 0 && count > cap) { issues.push('报名人数超过名额上限'); hard = true; }
  else if (cap > 0 && count === cap) { issues.push('名额已满，建议开启现场候补'); }
  else if (ratio >= 0.85) { issues.push(`名额已用 ${Math.round(ratio * 100)}%，接近上限`); }
  evidence.push({ text: `余位 ${Math.max(0, cap - count)}` });

  return {
    key: 'registration', title: '报名风险筛查', icon: 'userCheck',
    level: issues.length === 0 ? 'pass' : hard ? 'risk' : 'warn',
    label: issues.length === 0 ? '报名低风险' : hard ? '需立即处理' : `需留意 ${issues.length} 处`,
    reasoning: issues.length === 0
      ? `已逐条核对授权勾选、联系方式去重与活动归属，名额使用 ${Math.round(ratio * 100)}%。`
      : `${issues.join('；')}。`,
    evidence
  };
}

function runActivityReview(activity, { activities = [], registrations = null, copy = null } = {}) {
  if (!activity) return [];
  return [
    reviewSchedule(activity, activities),
    reviewCopy(activity, copy),
    reviewRegistration(activity, registrations)
  ];
}

// 供极简对话视图复用同一套核查口径
window.__MOYI_REVIEW__ = { run: runActivityReview, icon };

function showToast(msg) {
  const el = $('toast');
  el.textContent = window.MoyiDisplay.text(msg);
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2800);
}

const requests=new Map();
const retryIds=new Map();
async function apiJson(url,options={}){
  const opts={...options,headers:{'Content-Type':'application/json',...options.headers}};
  const write=options.method && options.method!=='GET';
  const key=write?[url,options.method,options.body].join('|'):'';
  if(write&&requests.has(key))return requests.get(key);
  const go=async()=>{
    let res;
    try{
      if(write){
        const id=retryIds.get(key)||MoyiWork.key();retryIds.set(key,id);
        const action=url.includes('/ai/judge')?'保存本场核查意见':url.endsWith('/checkin')?'核验本场电子票':url.endsWith('/reminders')?'为本场已授权参与者写入提醒':'生成活动草稿与报名页';
        res=await MoyiWork.send(url,opts,action+'。请核对当前活动后继续。',id);
      }else res=await fetch(url,opts);
      const data=await res.json();
      if(write && res.status<500)retryIds.delete(key);
      if(res.status===403&&/登录|工作人员/.test(data.error||''))location.reload();
      return {status:res.status,ok:res.ok,data};
    }catch(err){
      return {status:0,ok:false,data:{error:err.message==='本次操作未执行'?err.message:'连接中断，请重试。'}};
    }
  };
  const result=go();
  if(write)requests.set(key,result);
  try{return await result}finally{if(write)requests.delete(key)}
}

async function fileFromEvent(tail,name){
  const a=state.current;
  try{
    const res=await fetch('api/activities/'+encodeURIComponent(a.id)+'/'+tail,{headers:scopedHeaders(a)});
    if(!res.ok||state.current.id!==a.id)throw Error();
    download(await res.blob(),name);
  }catch{showToast('未能下载，请核对本场权限后重试。')}
}

function scopedHeaders(activity = state.current) {
  return activity ? { 'X-Activity-Scope-Token': activity.scopeToken } : {};
}

async function loadInitial() {
  const [actRes, presetRes] = await Promise.all([
    apiJson('api/activities'),
    apiJson('api/presets')
  ]);
  if(!actRes.ok||!presetRes.ok)throw Error('无法读取活动');
  state.activities = actRes.data.activities || [];
  state.presets = presetRes.data.presets || [];
  renderActivitySelect();
  if (state.activities.length > 0) {
    const last=sessionStorage.getItem('moyiEvent:'+location.pathname);
    await selectActivity(state.activities.find(a=>a.id===last)?.id||state.activities[0].id);
  }
  startRegistrationsPolling();
}

function renderActivitySelect() {
  const sel = $('activitySelect');
  sel.innerHTML = state.activities
    .map(
      (a) =>
        `<option value="${escapeHtml(a.id)}">${escapeHtml(a.title)}</option>`
    )
    .join('');
  if (state.current) {
    sel.value = state.current.id;
  }
}

function unsavedActivity() {
  const a=state.current;
  if(!a) return false;
  return [$('posterTitle').value!==a.title,$('posterDate').value!==a.dateText,
      $('posterSubtitle').value!==(a.subtitle||''),$('posterLocation').value!==a.location,Number($('posterCapacity').value)!==a.capacity,
      $('editXhsBody').value!==a.plan.copywriting.xiaohongshu.body,$('editMomentsBody').value!==a.plan.copywriting.moments.body,
      $('editXhsTitle').value!==a.plan.copywriting.xiaohongshu.title,$('editCoreValue').value!==a.plan.positioning.coreValue,
      $('editAudience').value!==a.plan.positioning.targetAudience].some(Boolean);
}

let switchIndex=0;
async function selectActivity(activityId,fromChat=false) {
  const index=++switchIndex;
  const before=state.current;
  if(fromChat && unsavedActivity()) {
    const res=await apiJson('api/activities/'+encodeURIComponent(activityId));
    return res.data.activity;
  }
  window.SaigQrScanner?.close();
  $('quickTicketInput').value='';
  $('releaseState').textContent='正在读取本场安排';
  $('publishEvent').hidden=true;
  const detail = await apiJson(`api/activities/${encodeURIComponent(activityId)}`);
  if(index!==switchIndex)return;
  if (!detail.ok) {
    showToast(detail.data.error || '加载活动失败');
    return;
  }
  if(fromChat && (state.current!==before || unsavedActivity())) {
    if(state.current)renderHero();
    return detail.data.activity;
  }
  state.current = detail.data.activity;
  resetScenario(true);
  sessionStorage.setItem('moyiEvent:'+location.pathname,activityId);
  state.summary=null;
  state.registrations=[];state.reminders=[];
  $('summarySheet').replaceChildren();$('registrationsBody').replaceChildren();
  $('auditLogList').replaceChildren();$('usageLedger').replaceChildren();
  state.lastRegSignature='';state.dualLoadedActivityId=null;
  artPack24.activeUrl=state.current.artUrl||artFor(state.current.posterStyle);
  renderArtThumbs24();
  state.posterStyle = state.current.posterStyle || 'magazine';
  $('activitySelect').value = state.current.id;

  renderHero();
  renderPlanView();
  renderPosterView();
  await Promise.all([loadScopedRegistrations(),loadAuditLogs(),loadSummary(false)]);
  if(index===switchIndex)return state.current;
}

function pulseStatFor(elId) {
  const el = $(elId);
  const pill = el ? el.closest('.stat-pill') : null;
  if (!pill) return;
  pill.classList.remove('is-pulsing');
  void pill.offsetWidth;
  pill.classList.add('is-pulsing');
  clearTimeout(pill._pulseTimer);
  pill._pulseTimer = setTimeout(() => pill.classList.remove('is-pulsing'), 1400);
}

function renderHero(prevStats = null) {
  const a = state.current;
  $('heroTitle').textContent = MoyiDisplay.text(a.title);
  $('heroArt').src=a.artUrl||artFor(a.posterStyle);
  const draft=isDraft(a);
  $('publishEvent').hidden=!draft;
  $('visitDesk').hidden=draft;
  $('releaseState').textContent=a.sample?'样例活动':draft?'草稿已保存':'报名页已发布';
  $('releaseHint').textContent=a.sample?'体验报名、核销和复盘时请使用示例资料。':draft?'核对日期、地点和名额。确认后开放本场报名与票内提醒。':'报名后凭电子票入场，票内提醒只对本场本人可见。';
  $('btnCopyRegUrl').disabled=draft;
  if ($('btnCopyDualUrl')) $('btnCopyDualUrl').disabled=draft;
  $('regQrImg').hidden=$('regShareUrl').hidden=draft;
  $('btnOpenRegPage').textContent=draft?'预览报名页':'打开报名页';
  $('btnSendReminder').disabled=draft||!a.stats.registeredCount;
  $('dueInfo').textContent=a.sample?'样例提醒只在本场样例票页显示。':$('manual-review')?.checked?'已开启审批，请主办方核对后写入票内提醒。':'开场前 24 小时和 2 小时自动写入本场电子票，报名人打开票页即可查看。';

  $('heroCategory').textContent = a.plan?.positioning?.categoryLabel || '文化活动';
  $('heroScopeBadge').innerHTML = `${icon('lock', 'ico-sm')}${eventLabel(a)}`;
  $('heroDate').innerHTML = `${icon('calendar')}<span>${escapeHtml(a.dateText)}</span>`;
  $('heroLocation').innerHTML = `${icon('pin')}<span>${escapeHtml(a.location)}</span>`;
  $('statRegistered').textContent = `${a.stats.registeredCount}/${a.capacity}`;
  $('statCheckedIn').textContent = String(a.stats.checkedInCount);
  $('statReminders').textContent = String(a.stats.reminderBatches);
  if (prevStats) {
    if (prevStats.registeredCount !== a.stats.registeredCount) pulseStatFor('statRegistered');
    if (prevStats.checkedInCount !== a.stats.checkedInCount) pulseStatFor('statCheckedIn');
    if (prevStats.reminderBatches !== a.stats.reminderBatches) pulseStatFor('statReminders');
  }
  const meter = $('statRegisteredMeter');
  if (meter) {
    const ratio = a.capacity > 0 ? Math.min(1, a.stats.registeredCount / a.capacity) : 0;
    meter.style.setProperty('--fill', ratio.toFixed(3));
    meter.classList.toggle('is-full', ratio >= 1);
  }
}

// ---------- AI 策划核查卡 ----------
function currentCopyDraft() {
  return {
    xhsTitle: $('editXhsTitle').value,
    xhsBody: $('editXhsBody').value,
    momentsBody: $('editMomentsBody').value
  };
}

function renderAiReview() {
  const a = state.current;
  const list = $('aiReviewList');
  if (!a || !list) return;
  const checks = runActivityReview(a, {
    activities: state.activities,
    registrations: state.registrationsFor === a.id ? state.registrations : null,
    copy: currentCopyDraft()
  });
  const overrides = state.reviewOverrides[a.id] || {};
  const verdictIcon = { pass: 'check', warn: 'alert', risk: 'alert', human: 'user' };

  list.innerHTML = checks
    .map((c) => {
      const human = Boolean(overrides[c.key]) && c.level !== 'pass';
      const level = human ? 'human' : c.level;
      const label = human ? '已人工复核' : c.label;
      const actions = [];
      if (c.key === 'copy' && c.canRewrite && !human) {
        actions.push(`<button type="button" class="btn btn-sm btn-indigo" data-review-rewrite>${icon('pen', 'ico-sm')}应用改写</button>`);
      }
      if (c.level !== 'pass') {
        actions.push(
          human
            ? `<button type="button" class="btn btn-sm btn-ghost" data-review-override="${c.key}" data-state="off">${icon('undo', 'ico-sm')}撤销复核</button>`
            : `<button type="button" class="btn btn-sm" data-review-override="${c.key}" data-state="on">${icon('user', 'ico-sm')}人工复核通过</button>`
        );
      }
      return `
        <article class="ai-check" data-review-key="${c.key}" data-verdict="${level}">
          <div class="ai-check-top">
            <span class="ai-check-name">${icon(c.icon)}${escapeHtml(c.title)}</span>
            <span class="verdict verdict-${level}">${icon(verdictIcon[level] || 'check', 'ico-sm')}${escapeHtml(label)}</span>
          </div>
          <p class="ai-reason">${escapeHtml(c.reasoning)}</p>
          <div class="ai-evidence">${c.evidence
            .map((e) => `<span class="chip${e.hit ? ' chip-hit' : ''}${e.ok ? ' chip-ok' : ''}">${e.ok ? icon('check', 'ico-sm') : ''}${escapeHtml(e.text)}</span>`)
            .join('')}</div>
          ${actions.length ? `<div class="ai-actions">${actions.join('')}</div>` : ''}
          <div class="ai-check-foot">
            <span class="model-source">${icon('cpu', 'ico-sm')}${REVIEW_SOURCE}</span>
          </div>
        </article>`;
    })
    .join('');

  const open = checks.filter((c) => c.level !== 'pass' && !overrides[c.key]).length;
  $('aiReviewSummary').innerHTML = open === 0
    ? `<span class="verdict verdict-pass">${icon('check', 'ico-sm')}三项核查通过</span>`
    : `<span class="verdict verdict-warn">${icon('alert', 'ico-sm')}${open} 项待处理</span>`;
}

let reviewTimer = null;
function scheduleAiReview() {
  clearTimeout(reviewTimer);
  reviewTimer = setTimeout(renderAiReview, 220);
}

// ---------- 后端 AI 活动场地冲突与报名合规裁决卡（./api/ai/judge） ----------
function judgeVerdictMeta(decision) {
  switch (decision) {
    case 'EVENT_APPROVED':
      return { cls: 'verdict-pass', ico: 'check', label: '合规通过' };
    case 'COPY_FIX_REQUIRED':
      return { cls: 'verdict-warn', ico: 'pen', label: '文案待整改' };
    case 'CONFLICT_ADJUST_NEEDED':
      return { cls: 'verdict-warn', ico: 'alert', label: '冲突需调整' };
    case 'REDLINE_BLOCKED':
      return { cls: 'verdict-risk', ico: 'ban', label: '红线硬拦截' };
    default:
      return { cls: 'verdict-human', ico: 'shield', label: '待复核' };
  }
}

function renderJudgeHistory() {
  const host = $('aiJudgeHistory');
  if (!host) return;
  const rows = state.judgeHistory || [];
  if (!rows.length) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = rows
    .slice(0, 3)
    .map((r) => {
      const m = judgeVerdictMeta(r.decision);
      const ovTag = r.overridden
        ? `<span class="badge badge-indigo">已复核 (${(r.overrides || []).length})</span>`
        : '';
      const when = new Date(r.updatedAt || r.createdAt);
      const timeText = Number.isNaN(+when) ? '' : when.toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hourCycle:'h23'});
      return `
        <div class="ai-judge-history-row">
          <span>${escapeHtml(MoyiDisplay.text(r.input_summary?.title || '活动核查'))}</span>
          <span class="ai-judge-badges">
            <span class="verdict ${m.cls}">${icon(m.ico, 'ico-sm')}${escapeHtml(m.label)}</span>
            ${ovTag}
            <span class="num">${escapeHtml(timeText)}</span>
          </span>
        </div>`;
    })
    .join('');
}

function renderBackendAiJudge() {
  const j = state.latestJudgement;
  const body = $('aiJudgeBody');
  const badge = $('aiJudgeVerdictBadge');
  if (!body || !badge) return;

  if (!j) {
    badge.className = 'verdict verdict-pass';
    badge.textContent = '等待试算';
    body.innerHTML = '<div class="muted-line">留空可检查当前草稿。试算不改活动、不发布，也不会给报名人发消息。</div>';
    return;
  }

  const pending=j.decision==='CONFLICT_ADJUST_NEEDED' && j.checks?.conflict?.status==='pending' && !j.overridden;
  const meta = pending ? {cls:'verdict-warn',ico:'alert',label:'请补充资料'} : judgeVerdictMeta(j.decision);
  badge.className = `verdict ${j.overridden ? 'verdict-human' : meta.cls}`;
  badge.innerHTML = `${icon(j.overridden ? 'user' : meta.ico, 'ico-sm')}${escapeHtml(j.overridden ? `人工复核 · ${meta.label}` : meta.label)}`;

  const {capacity,venueSafeCapacity}=j.checks?.conflict||{};
  const gap=capacity-venueSafeCapacity;
  const overload=j.decision==='CONFLICT_ADJUST_NEEDED' && !j.overridden && venueSafeCapacity && gap>0;
  const headline=overload?`拟来 ${capacity} 人，超过限额 ${gap} 人`:
    pending?'还有资料未确认':MoyiDisplay.text(j.verdict_label||meta.label).replace(/^AI 裁决[：:]\s*/,'');
  const confPct = j.confidence_available===true && Number.isFinite(j.confidence) && !j.overridden ? Math.round(j.confidence*100) : null;
  const consulted=j.source==='assisted'||j.model_source&&j.model_source!=='local-reasoning-engine';
  const execTag = j.previewOnly ? '<span class="badge badge-neutral">试算 · 未保存</span>' : j.overridden
    ? '<span class="badge badge-indigo">已记录复核意见</span>'
    : '<span class="badge badge-green">核查结果已保存</span>';
  const reviewTag = j.needs_human_review
    ? '<span class="badge badge-brick">需人工复核</span>'
    : '<span class="badge badge-neutral">发布前请确认</span>';

  const evidenceHtml = (j.evidence || [])
    .map((ev) => {
      const hit = j.decision !== 'EVENT_APPROVED' && /超出|超容|冲突|极限词|保票|缺失|红线|拦截|超范围|外发|重叠|矛盾|无效/.test(ev);
      const ok = !hit && /合规|无冲突|已标注|备选/.test(ev);
      return `<span class="chip${hit ? ' chip-hit' : ''}${ok ? ' chip-ok' : ''}">${ok ? icon('check', 'ico-sm') : ''}${escapeHtml(MoyiDisplay.text(ev))}</span>`;
    })
    .join('');

  const flagsHtml = (j.risk_flags || [])
    .filter(f=>MoyiDisplay.actions[f]&&f!=='venue_capacity_overload')
    .map((f) => `<span class="chip chip-hit">${escapeHtml(MoyiDisplay.text(f))}</span>`)
    .join('');

  const rewriteHtml = j.rewritten_copy
    ? `<div class="ai-judge-rewrite"><strong>AI 合规改写建议：</strong>\n${escapeHtml(MoyiDisplay.text(j.rewritten_copy))}</div>`
    : '';

  body.innerHTML = `
    <div class="ai-judge-summary-row">
      <div class="ai-judge-headline">${escapeHtml(headline)}</div>
      <div class="ai-judge-badges">
        <span class="badge badge-neutral">${consulted?'AI 辅助核查':'本地核查'}</span>
        ${execTag}
        ${reviewTag}
      </div>
    </div>
    <p class="ai-reason">${escapeHtml(MoyiDisplay.text(j.reasoning))}</p>
    <div class="ai-evidence">${evidenceHtml}${flagsHtml}</div>
    <div class="ai-judge-action-box${j.decision === 'REDLINE_BLOCKED' ? ' is-redline' : ''}">
      <strong>建议　</strong>${escapeHtml(MoyiDisplay.text(j.suggested_action))}
    </div>
    ${rewriteHtml}
    <div class="ai-judge-meta-bar">
      ${confPct===null?'':`<div class="ai-judge-conf-wrap" title="模型对自身建议的评分，仅供参考">
        <span>模型自评</span>
        <span class="ai-conf-bar"><i style="--fill:${(confPct / 100).toFixed(2)}"></i></span>
        <strong>${confPct}%</strong>
      </div>`}
      <div class="ai-judge-meta-tags">
        <span>${j.checks?.conflict?.referenceCapacity?'类型参考值不能替代场地方核定限额。':''}发布仍须主办方确认。</span>
      </div>
    </div>`;

  const sel = $('aiJudgeOverrideSelect');
  if (sel) {
    const blocked = j.decision === 'REDLINE_BLOCKED';
    for (const option of sel.options) option.disabled=blocked && option.value!=='REDLINE_BLOCKED';
    sel.value=blocked?'REDLINE_BLOCKED':j.decision==='COPY_FIX_REQUIRED'?'COPY_FIX_REQUIRED':'CONFLICT_ADJUST_NEEDED';
  }
}

async function loadJudgeHistory() {
  try {
    const id=state.current?.id;
    if(!id)return;
    const res = await apiJson('./api/ai/judgements?limit=5&activityId='+encodeURIComponent(id));
    if (res.ok && state.current?.id===id) {
      state.judgeHistory = res.data.judgements || [];
      renderJudgeHistory();
    }
  } catch {
    // ignore background history errors
  }
}

let scenarioTurn=0, pendingReview=null;
function resetScenario(switching=false) {
  scenarioTurn++;pendingReview=null;state.latestJudgement=null;
  $('btnRunAiJudge').hidden=true;
  $('btnRunAiJudge').disabled=false;
  $('btnRunCustomJudge').disabled=false;
  $('aiJudgeOverrideBar').hidden=true;
  $('aiJudgeOverrideNote').value='';
  if(switching) {
    $('aiJudgeCustomInput').value='';
    $('aiJudgeHistory').replaceChildren();
    if($('aiJudgeCard').open)loadJudgeHistory();
  }
  renderBackendAiJudge();
}
function scenarioPayload(text) {
  const a=state.current;
  return {activityId:a.id,scenarioReview:true,text,
    title:$('posterTitle').value.trim(),dateText:$('posterDate').value.trim(),
    location:$('posterLocation').value.trim(),capacity:Number($('posterCapacity').value),
    audience:$('editAudience').value.trim(),copy:currentCopyDraft()};
}
async function reviewCurrent(text,save=false,signal) {
  const activity=state.current;
  if(!activity)return '请先选择本场活动。';
  const payload=scenarioPayload(text);
  const signature=JSON.stringify(payload);
  if(!payload.title||!payload.location||!payload.dateText||!Number.isInteger(payload.capacity)||payload.capacity<5||payload.capacity>200){
    resetScenario();
    const hint='请先在海报中核对本场名称、时间、地点与人数。';
    $('aiJudgeBody').textContent=hint;return hint;
  }
  if(save && pendingReview?.signature!==signature){resetScenario();return '草稿已变化，请重新试算。'}
  resetScenario();
  const ticket=scenarioTurn;
  const changed=()=>ticket!==scenarioTurn||state.current!==activity||signature!==JSON.stringify(scenarioPayload(text));
  const button=$('btnRunCustomJudge');
  button.disabled=true;
  $('aiJudgeVerdictBadge').textContent=save?'正在核查并留存':'正在试算';
  $('aiJudgeBody').textContent='';
  try {
    const res=await apiJson('./api/ai/judge',{method:'POST',body:JSON.stringify({...payload,previewOnly:!save})});
    if(signal?.aborted||changed()){
      if(ticket===scenarioTurn)resetScenario();
      return '活动或输入已变化，请重新核对。';
    }
    if(!res.ok){
      const message=res.data.error||'暂时无法完成核查。';
      $('aiJudgeVerdictBadge').textContent='待补充';
      $('aiJudgeBody').textContent=MoyiDisplay.text(message);
      return message;
    }
    const j=res.data;
    state.latestJudgement=j;
    const canSave=!save && j.decision!=='REDLINE_BLOCKED' && $('aiJudgeCustomInput').value.trim()===text;
    if(canSave)pendingReview={signature,text};
    $('btnRunAiJudge').hidden=!canSave;
    $('aiJudgeOverrideBar').hidden=!save;
    renderBackendAiJudge();
    if(save){await loadJudgeHistory();return '本场核查记录已保存。'}
    return MoyiDisplay.text(`${j.reasoning}${j.suggested_action}本次仅试算，活动未改动。`);
  } finally {
    if(ticket===scenarioTurn)button.disabled=false;
  }
}

function renderPlanView() {
  const a = state.current;
  const plan = a.plan;

  $('btnExportMd').href = `api/activities/${encodeURIComponent(a.id)}/export/plan?format=md`;
  $('btnExportHtml').href = `api/activities/${encodeURIComponent(a.id)}/export/plan?format=html`;

  $('editCoreValue').value = plan.positioning.coreValue || '';
  $('editAudience').value=plan.positioning.targetAudience||'';

  $('highlightsList').innerHTML = (plan.positioning.highlights || [])
    .map((h, i) => `<span class="badge badge-indigo"><span class="num">亮点 ${i + 1}</span>${escapeHtml(h)}</span>`)
    .join('');

  $('timelineGrid').innerHTML = (plan.timeline || [])
    .map(
      (t) => `
      <div class="timeline-item">
        <div class="timeline-stage">${escapeHtml(t.stage)}</div>
        <div class="timeline-focus">${escapeHtml(t.focus)}</div>
        <ul>${(t.tasks || []).map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
      </div>`
    )
    .join('');

  $('materialsBody').innerHTML = (plan.materials || [])
    .map(
      (m) => `
      <tr>
        <td><span class="badge badge-indigo">${escapeHtml(m.category)}</span></td>
        <td><strong>${escapeHtml(m.item)}</strong><div class="cell-sub">${escapeHtml(m.note)}</div></td>
        <td class="num">${escapeHtml(m.quantity)}</td>
        <td>${escapeHtml(m.owner)}</td>
      </tr>`
    )
    .join('');

  $('routeList').innerHTML = (plan.routeAndRoles || [])
    .map(
      (r, idx) => `
      <div class="route-item">
        <span class="route-no">${idx + 1}</span>
        <div class="route-zone">${escapeHtml(r.zone)}</div>
        <div class="route-line"><b>动线</b>${escapeHtml(r.flow)}</div>
        <div class="route-line"><b>分工</b>${escapeHtml(r.staff)}</div>
      </div>`
    )
    .join('');

  $('risksBody').innerHTML = (plan.risks || [])
    .map(
      (r) => `
      <tr>
        <td><strong>${escapeHtml(r.risk)}</strong></td>
        <td><span class="badge ${r.level === '高' ? 'badge-brick' : 'badge-amber'}">${escapeHtml(r.level)}</span></td>
        <td>${escapeHtml(r.trigger)}</td>
        <td>${escapeHtml(r.plan)}</td>
      </tr>`
    )
    .join('');

  $('editXhsTitle').value = plan.copywriting?.xiaohongshu?.title || '';
  $('editXhsBody').value = plan.copywriting?.xiaohongshu?.body || '';
  $('editMomentsBody').value = plan.copywriting?.moments?.body || '';
  renderAiReview();
}

function renderPosterView() {
  const a = state.current;
  $('posterTitle').value = a.title;
  $('posterSubtitle').value = a.subtitle || '';
  $('posterDate').value = a.dateText;
  $('posterLocation').value = a.location;
  $('posterCapacity').value = a.capacity;

  document.querySelectorAll('#posterStyleCards .style-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.style === state.posterStyle);
  });

  refreshPosterImage();
}

function getPosterUrl() {
  const a = state.current;
  return `api/activities/${encodeURIComponent(a.id)}/poster.svg?style=${encodeURIComponent(state.posterStyle)}&t=${Date.now()}`;
}

function refreshPosterImage() {
  const img = $('posterPreview');
  img.classList.add('is-loading');
  img.src = getPosterUrl();
  drawPosterComposite24();
}

let artPack24 = { curated: [], generated: [], activeUrl: './art/24-salon-lhuangpi.jpg', mode: 'ai-art' };

function setPosterMode24(mode) {
  artPack24.mode = mode;
  const cv = $('posterCompositeCanvas');
  const img = $('posterPreview');
  const bAi = $('btnModeAiArt');
  const bVec = $('btnModeVector');
  if (cv) cv.hidden = mode !== 'ai-art';
  if (img) img.hidden = mode === 'ai-art';
  if (bAi) bAi.classList.toggle('btn-primary', mode === 'ai-art');
  if (bVec) bVec.classList.toggle('btn-primary', mode !== 'ai-art');
}

function renderArtThumbs24() {
  const box = $('posterArtThumbs');
  if (!box) return;
  const items = [...(artPack24.generated || []), ...(artPack24.curated || [])];
  if(items.length)items.push({title:'街区研读 · 展陈插画',url:artFor('exhibition')});
  if (!items.some((x) => x.url === artPack24.activeUrl) && items[0]) {
    artPack24.activeUrl = items[0].url;
  }
  box.innerHTML = items.map((it) => `
    <button type="button" class="poster-art-thumb ${it.url === artPack24.activeUrl ? 'on' : ''}" data-art24-url="${escapeHtml(it.url)}">
      <img src="${escapeHtml(it.url)}" alt="${escapeHtml(it.title)}" loading="lazy" />
      <span>${escapeHtml(it.title)} · AI 插画</span>
    </button>
  `).join('');
}

let paintNumber=0;
async function drawPosterComposite24() {
  const a=state.current;
  if(!a)return false;
  const number=++paintNumber;
  const buffer=document.createElement('canvas');
  try{
    await paint(buffer,a,state.posterStyle,artPack24.activeUrl);
    if(number!==paintNumber||state.current!==a)return false;
    const canvas=$('posterCompositeCanvas');
    canvas.width=buffer.width;canvas.height=buffer.height;
    canvas.getContext('2d').drawImage(buffer,0,0);
    $('posterArtStatus').textContent=isDraft(a)?'草稿预览 · 报名码将在确认发布后开放':'已匹配本场专属报名码 · 图片由 AI 辅助生成';
    return true;
  }catch{
    if(number===paintNumber)$('posterArtStatus').textContent='插画或报名码未能载入，请重新选择主图。';
    return false;
  }
}

async function initArtStudio24() {
  const res = await apiJson('api/art-pack');
  if (res.ok && res.data) {
    artPack24.curated = res.data.curated || [];
    artPack24.generated = res.data.generated || [];
    renderArtThumbs24();
    const st = $('posterArtStatus');
    if (st) st.textContent='馆藏插画可用';
    drawPosterComposite24();
  }
  $('btnModeAiArt')?.addEventListener('click', () => { setPosterMode24('ai-art'); drawPosterComposite24(); });
  $('btnModeVector')?.addEventListener('click', () => setPosterMode24('vector'));
  $('posterArtThumbs')?.addEventListener('click',async e=>{
    const b=e.target.closest('[data-art24-url]');
    if(!b)return;
    const a=state.current,artUrl=b.dataset.art24Url;
    const res=await apiJson('api/activities/'+encodeURIComponent(a.id),{method:'PATCH',body:JSON.stringify({artUrl})});
    if(!res.ok)return showToast(res.data.error);
    if(a.id!==state.current.id)return;
    state.current=res.data.activity;
    artPack24.activeUrl=artUrl;
    renderArtThumbs24();renderHero();setPosterMode24('ai-art');drawPosterComposite24();
  });
}

function syncDualPane(forceReloadIframe = false) {
  const a = state.current;
  if (!a) return;
  const titleEl = $('dualActivityTitle');
  const openLink = $('dualOpenCitizenLink');
  const qrImg = $('dualLanQrImg');
  const iframe = $('dualPhoneIframe');
  const citizenPath = `register/${encodeURIComponent(a.id)}`;

  if (titleEl) titleEl.textContent = a.title;
  if(openLink)openLink.href=citizenPath+(isDraft(a)?'?preview=1':'');

  if (state.dualOpen) {
    if(qrImg)qrImg.hidden=isDraft(a);
    if (qrImg && (forceReloadIframe || state.dualQrActivityId !== a.id)) {
      state.dualQrActivityId = a.id;
      qrImg.src = `api/activities/${encodeURIComponent(a.id)}/qrcode.svg?t=${Date.now()}`;
    }
    if (iframe && (forceReloadIframe || state.dualLoadedActivityId !== a.id)) {
      state.dualLoadedActivityId = a.id;
      iframe.src = `${citizenPath}?embed=1${isDraft(a)?'&preview=1':''}${forceReloadIframe ? `&r=${Date.now()}` : ''}`;
    }
  }
}

function toggleDualSplit(nextOpen) {
  state.dualOpen = nextOpen !== undefined ? Boolean(nextOpen) : !state.dualOpen;
  const pane = $('dualPane');
  const toggleBtn = $('btnDualToggle');
  const regBtn = $('btnOpenDualFromReg');
  if (pane) pane.hidden = !state.dualOpen;
  document.body.classList.toggle('is-dual-open', state.dualOpen);
  if (toggleBtn) {
    toggleBtn.classList.toggle('btn-indigo', state.dualOpen);
    toggleBtn.setAttribute('aria-pressed', String(state.dualOpen));
  }
  if (regBtn) {
    regBtn.textContent = state.dualOpen ? '收起预览' : '预览报名页';
  }
  if (state.dualOpen) {
    syncDualPane(false);
  }
}

function toggleComplianceDrawer(nextOpen) {
  const drawer = $('complianceDrawer');
  const btn = $('btnComplianceDrawer');
  if (!drawer) return;
  const open = nextOpen !== undefined ? Boolean(nextOpen) : drawer.hidden;
  drawer.hidden = !open;
  if (btn) {
    btn.classList.toggle('btn-indigo', open);
    btn.setAttribute('aria-expanded', String(open));
  }
}

function renderRegistrationLink(url, draft) {
  for (const id of ['regShareUrl','dualLanUrl']) {
    const box = $(id);
    if (!box) continue;
    if (draft) { box.textContent = '草稿仅供预览，确认发布后可分享。'; continue; }
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = '本场手机报名页';
    box.replaceChildren(link);
  }
}

async function loadScopedRegistrations({ silentPoll = false } = {}) {
  const a = state.current;
  if (!a) return;

  if (!silentPoll) {
    // 打开按钮用相对地址（本机 / 网关子路径都可达）；复制与二维码用服务端给的局域网或网关地址
    const localUrl = new URL(`register/${encodeURIComponent(a.id)}`, document.baseURI).href;
    renderRegistrationLink(localUrl,isDraft(a));
    $('btnOpenRegPage').href=localUrl+(isDraft(a)?'?preview=1':'');
    if (!isDraft(a)) apiJson(`api/activities/${encodeURIComponent(a.id)}/share`)
      .then((r) => {
        if (r.ok && r.data.registerUrl && state.current && state.current.id === a.id) {
          renderRegistrationLink(r.data.registerUrl,isDraft(state.current));
        }
      })
      .catch(() => {});
    $('regQrImg').src = `api/activities/${encodeURIComponent(a.id)}/qrcode.svg?t=${Date.now()}`;
    syncDualPane(false);
  }

  const res = await apiJson(`api/activities/${encodeURIComponent(a.id)}/registrations`, {
    headers: scopedHeaders(a)
  });
  if (!state.current || state.current.id !== a.id) return;
  if (!res.ok) {
    $('regLiveBadge').textContent='名单暂未同步';
    if (!silentPoll) showToast(res.data.error || '读取本活动报名名单失败');
    return;
  }

  if($('regLiveBadge').textContent.includes('暂未'))$('regLiveBadge').textContent='自动更新';
  const incoming = res.data.registrations || [];
  const incomingReminders = res.data.reminders || [];
  const nextSignature = `${incoming.map((r) => `${r.id}:${r.checkedIn}:${r.checkInType || ''}`).join('|')}#${incomingReminders.length}`;

  let knownSet = state.knownRegIdsByActivity.get(a.id);
  if (!knownSet || !silentPoll) {
    knownSet = new Set(incoming.map((r) => r.id));
    state.knownRegIdsByActivity.set(a.id, knownSet);
  } else {
    const added = incoming.filter((r) => !knownSet.has(r.id));
    if (added.length > 0) {
      added.forEach((r) => {
        knownSet.add(r.id);
        state.newHighlightIds.add(r.id);
        setTimeout(() => {
          state.newHighlightIds.delete(r.id);
          const row = document.querySelector(`tr[data-reg-id="${CSS.escape(r.id)}"]`);
          if (row) row.classList.remove('row-new-highlight');
        }, 4200);
      });
      showToast(
        added.length === 1
          ? `本场新增 1 位报名者`
          : `本场新增 ${added.length} 位报名者`
      );
      loadAuditLogs();
    } else if (nextSignature === state.lastRegSignature) {
      return;
    }
  }

  state.lastRegSignature = nextSignature;
  state.registrations = incoming;
  state.registrationsFor = a.id;
  state.reminders = incomingReminders;

  if (!silentPoll) {
    setReminderTiming(state.reminderTiming);
  }
  renderRegistrationsTable();
  renderReminderHistory();
  renderAiReview();

  const prevStats = {
    registeredCount: a.stats.registeredCount,
    checkedInCount: a.stats.checkedInCount,
    reminderBatches: a.stats.reminderBatches
  };
  a.stats.registeredCount = state.registrations.length;
  a.stats.checkedInCount = state.registrations.filter((r) => r.checkedIn).length;
  a.stats.reminderBatches = state.reminders.length;
  a.stats.remainingSlots = Math.max(0, Number(a.capacity) - a.stats.registeredCount);

  const listItem = state.activities.find((x) => x.id === a.id);
  if (listItem) {
    listItem.stats = { ...listItem.stats, ...a.stats };
  }

  renderHero(silentPoll ? prevStats : null);
  if(silentPoll&&$('panel-summary').classList.contains('active')&&$('summaryNoteInput').value===(a.summaryNote||''))await loadSummary(false);
  renderActivitySelect();
}

function startRegistrationsPolling() {
  if (state.regPollTimer) clearInterval(state.regPollTimer);
  state.regPollTimer = setInterval(async () => {
    if (!state.current || state.regPollInFlight) return;
    state.regPollInFlight = true;
    try {
      await loadScopedRegistrations({ silentPoll: true });
    } catch {
      // 轮询失败时静默等待下个周期
    } finally {
      state.regPollInFlight = false;
    }
  }, 2500);
}

function setReminderTiming(timing) {
  state.reminderTiming = timing;
  const templates = state.current?.plan?.copywriting?.reminderTemplates || {};
  $('reminderMessage').value =
    timing === 'before2h'
      ? templates.before2h || `【${state.current.host}】「${state.current.title}」将于2小时后在${state.current.location}开场，期待相见！本通知仅用于本次活动。`
      : templates.before24h || `【${state.current.host}】您报名的「${state.current.title}」将于 ${state.current.dateText} 在${state.current.location}举行，请准时到场签到。本通知仅用于本次活动。`;

  $('btnTiming24h').classList.toggle('btn-indigo', timing === 'before24h');
  $('btnTiming2h').classList.toggle('btn-indigo', timing === 'before2h');
  $('btnTiming24h').setAttribute('aria-pressed', String(timing === 'before24h'));
  $('btnTiming2h').setAttribute('aria-pressed', String(timing === 'before2h'));
}

function renderRegistrationsTable() {
  const tbody = $('registrationsBody');
  if (state.registrations.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">暂无报名</td></tr>`;
    return;
  }

  tbody.innerHTML = state.registrations
    .map((r) => {
      const statusBadge = r.checkedIn
        ? `<span class="badge ${r.checkInType === 'late' ? 'badge-amber' : 'badge-green'}">${r.checkInType === 'late' ? '迟到补录' : '已准点签到'}</span>`
        : `<span class="badge badge-neutral">待签到</span>`;

      const actionButtons = r.checkedIn
        ? `<button class="btn btn-sm" data-checkin="${escapeHtml(r.id)}" data-state="false">取消签到</button>`
        : `<button class="btn btn-sm btn-indigo" data-checkin="${escapeHtml(r.id)}" data-state="true" data-type="ontime">准点签到</button>
           <button class="btn btn-sm" data-checkin="${escapeHtml(r.id)}" data-state="true" data-type="late">补录</button>`;

      const isNew = state.newHighlightIds.has(r.id);
      return `
        <tr data-reg-id="${escapeHtml(r.id)}" class="${isNew ? 'row-new-highlight' : ''}">
          <td><span class="ticket-mono">${escapeHtml(r.ticketCode)}</span></td>
          <td>
            <div class="reg-name-line">${escapeHtml(MoyiDisplay.text(r.name))}${isNew ? ' <span class="badge badge-green">新报名</span>' : ''}</div>
            ${r.note ? `<div class="cell-sub">${escapeHtml(MoyiDisplay.text(r.note))}</div>` : ''}
          </td>
          <td class="num">${escapeHtml(r.contactMasked)}</td>
          <td><span class="badge badge-brick">${icon('lock', 'ico-sm')}仅限本活动</span></td>
          <td>${statusBadge}</td>
          <td class="cell-actions">${actionButtons}</td>
        </tr>`;
    })
    .join('');
}

function renderReminderHistory() {
  const el = $('reminderHistory');
  if (state.reminders.length === 0) {
    el.innerHTML = `<div class="muted-line">本活动尚未发送行前提醒</div>`;
    return;
  }
  el.innerHTML = state.reminders
    .slice(0, 4)
    .map(
      (b) => `
      <div class="reminder-item">
        <div class="reminder-item-head">
          <strong>${escapeHtml(b.timingLabel)} · 写入 <span class="num">${b.recipientCount}</span> 位本场报名人</strong>
          <span class="reminder-time">${localTime(b.sentAt)}</span>
        </div>
        <div class="reminder-msg">${escapeHtml(b.message)}</div>
        <div class="receipt-list" aria-label="票内通知">${(b.receipts || []).map((x) => `<span class="chip">${icon('check', 'ico-sm')}${escapeHtml(x.name)}</span>`).join('')}</div>
      </div>`
    )
    .join('');
}

async function loadAuditLogs() {
  const a = state.current;
  const res = await apiJson(`api/audit?activityId=${encodeURIComponent(a.id)}`);
  if(state.current!==a)return;
  const logs=res.data.logs||[];
  $('auditLogList').innerHTML = logs
    .slice(0, 8)
    .map(
      (l) => `
      <div class="audit-row">
        <span class="badge ${l.outcome === 'BLOCKED' ? 'badge-brick' : 'badge-green'}">${icon(l.outcome === 'BLOCKED' ? 'ban' : 'check', 'ico-sm')}${l.outcome === 'BLOCKED' ? '红线拦截' : '合规放行'}</span>
        <span>${escapeHtml(MoyiDisplay.actions[l.code] || (l.outcome==='BLOCKED'?'未满足活动使用条件':'本场操作已记录'))} · ${localTime(l.timestamp)}</span>
      </div>`
    )
    .join('');
  $('usageLedger').innerHTML=$('auditLogList').innerHTML;
}

async function loadSummary(useInputNote = true) {
  const a = state.current;
  const noteInput = $('summaryNoteInput');
  if (!useInputNote) {
    noteInput.value = a.summaryNote || '';
  }
  const save=useInputNote&&noteInput.value!==(a.summaryNote||'');
  const res=await apiJson(`api/activities/${encodeURIComponent(a.id)}/summary`,{
    method:save?'POST':'GET',headers:scopedHeaders(a),
    ...(save?{body:JSON.stringify({organizerNote:noteInput.value})}:{})
  });
  if(state.current!==a)return;
  if(!res.ok){showToast(res.data.error||'无法读取本场复盘');return}
  if(save){a.summaryNote=noteInput.value;const detail=await apiJson('api/activities/'+encodeURIComponent(a.id));if(detail.ok)a.updatedAt=detail.data.activity.updatedAt}
  state.summary = res.data.summary;
  renderSummarySheet();return true;
}

function renderSummarySheet() {
  const s = state.summary;
  if (!s) return;
  const m = s.metrics;
  const total = Math.max(1, m.registeredCount);
  const pOn = Math.round((m.onTimeCount / total) * 100);
  const pLate = Math.round((m.lateCount / total) * 100);
  const pAbs = m.registeredCount ? Math.max(0, 100 - pOn - pLate) : 0;

  $('summarySheet').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid var(--brick);padding-bottom:14px;gap:12px;flex-wrap:wrap;">
      <div style="min-width:0;">
        <div style="font-size:12px;color:var(--brick);font-weight:700;letter-spacing:0.16em;">${escapeHtml(s.host)} · 一页活动复盘小结</div>
        <h2 style="font-size:clamp(22px,2.4vw,28px);margin-top:6px;line-height:1.3;">${escapeHtml(s.title)}</h2>
      </div>
      <div class="num" style="font-size:13px;color:var(--ink-secondary);text-align:right;">
        <div>${escapeHtml(s.dateText)}</div>
        <div>${escapeHtml(s.location)}</div>
      </div>
    </div>

    <div class="summary-kpis">
      <div class="summary-kpi"><strong>${m.registeredCount}/${m.capacity}</strong><span>报名人数 / 名额上限</span></div>
      <div class="summary-kpi"><strong>${m.checkedInCount} 人</strong><span>现场实际签到</span></div>
      <div class="summary-kpi"><strong>${m.attendanceRate}%</strong><span>签到率（签到÷报名）</span></div>
      <div class="summary-kpi"><strong>${m.conversionRate === null || m.conversionRate === undefined ? '—' : `${m.conversionRate}%`}</strong><span>报名转化率（${m.publicViews || 0} 次访问）</span></div>
      <div class="summary-kpi"><strong>${m.reminderBatchCount} 轮</strong><span>活动前提醒（${m.totalReceipts}人次）</span></div>
    </div>

    <div>
      <h3 style="font-size:16px;color:var(--ink-primary);">签到分布</h3>
      <div class="dist-bar">
        <div class="dist-ontime" style="width:${pOn}%"></div>
        <div class="dist-late" style="width:${pLate}%"></div>
        <div class="dist-absent" style="width:${pAbs}%"></div>
      </div>
      <div class="dist-legend">
        <span><i class="dist-ontime"></i>准点签到 ${m.onTimeCount} 人（${pOn}%）</span>
        <span><i class="dist-late"></i>迟到补录 ${m.lateCount} 人（${pLate}%）</span>
        <span><i class="dist-absent"></i>未签到 ${m.absentCount} 人（${pAbs}%）</span>
      </div>
    </div>

    <div class="grid-2" style="margin-top:18px;">
      <div>
        <h3 style="font-size:16px;color:var(--ink-primary);margin-bottom:8px;">现场执行亮点</h3>
        <ul style="margin:0;padding-left:18px;font-size:13.5px;">${s.highlights.map((x) => `<li style="margin-bottom:6px;">${escapeHtml(x)}</li>`).join('')}</ul>
      </div>
      <div>
        <h3 style="font-size:16px;color:var(--ink-primary);margin-bottom:8px;">改进与沉淀建议</h3>
        <ul style="margin:0;padding-left:18px;font-size:13.5px;">${s.improvements.map((x) => `<li style="margin-bottom:6px;">${escapeHtml(x)}</li>`).join('')}</ul>
      </div>
    </div>

    <div style="margin-top:18px;padding:12px 16px;background:var(--bg-paper);border-left:3px solid var(--indigo);border-radius:0 8px 8px 0;font-size:13.5px;">
      <strong>主理人现场观察：</strong>${escapeHtml(s.organizerNote)}
    </div>
    <div style="margin-top:18px;padding-top:12px;border-top:1px dashed var(--border);font-size:12px;color:var(--ink-muted);display:flex;gap:6px;align-items:flex-start;">
      ${icon('shield', 'ico-sm')}<span>${escapeHtml(s.complianceStatement)}</span>
    </div>
  `;
}

// 事件绑定
function bindEvents() {
  // 标签切换
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      $(`panel-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'summary') {
        loadSummary(true);
      }
    });
  });

  // 海报加载完成后淡入
  $('posterPreview').addEventListener('load', () => $('posterPreview').classList.remove('is-loading'));
  $('posterPreview').addEventListener('error', () => $('posterPreview').classList.remove('is-loading'));

  // AI 核查：文案编辑时实时复核
  ['editXhsTitle', 'editXhsBody', 'editMomentsBody'].forEach((id) => $(id).addEventListener('input', scheduleAiReview));

  // AI 核查：应用改写 / 人工复核覆写（只改文案框，点「保存微调内容」后才落库）
  $('aiReviewList').addEventListener('click', (e) => {
    const rewriteBtn = e.target.closest('[data-review-rewrite]');
    if (rewriteBtn) {
      const a = state.current;
      const title = $('editXhsTitle').value;
      let nextTitle = rewriteCopyText(title);
      if (Array.from(nextTitle).length > XHS_TITLE_LIMIT) nextTitle = suggestXhsTitle(a);
      $('editXhsTitle').value = nextTitle;
      $('editXhsBody').value = rewriteCopyText($('editXhsBody').value);
      $('editMomentsBody').value = rewriteCopyText($('editMomentsBody').value);
      renderAiReview();
      showToast('已写入改写建议，点「保存微调内容」后生效');
      return;
    }
    const overrideBtn = e.target.closest('[data-review-override]');
    if (overrideBtn) {
      const id = state.current.id;
      const bucket = state.reviewOverrides[id] || (state.reviewOverrides[id] = {});
      const on = overrideBtn.dataset.state === 'on';
      bucket[overrideBtn.dataset.reviewOverride] = on;
      renderAiReview();
      showToast(on ? '已记录人工复核通过' : '已撤销人工复核');
    }
  });

  // 切换活动
  $('activitySelect').addEventListener('change', (e) => selectActivity(e.target.value));

  // 保存策划与文案微调
  $('btnSavePlan').addEventListener('click', async () => {
    const a = state.current;
    const plan = structuredClone(a.plan);
    plan.positioning.coreValue = $('editCoreValue').value.trim();
    plan.positioning.targetAudience = $('editAudience').value.trim();
    plan.copywriting.xiaohongshu.title = $('editXhsTitle').value.trim();
    plan.copywriting.xiaohongshu.body = $('editXhsBody').value.trim();
    plan.copywriting.moments.body = $('editMomentsBody').value.trim();

    const res = await apiJson(`api/activities/${encodeURIComponent(a.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ plan })
    });
    if (res.ok) {
      state.current = res.data.activity;
      showToast('策划案与宣传文案已保存');
      renderHero();renderAiReview();
    } else {
      showToast(res.data.error || '保存失败');
    }
  });

  const extra=$('aiJudgeCustomInput');
  const preview=()=>{if(!$('btnRunCustomJudge').disabled)reviewCurrent(extra.value.trim())};
  extra.saigAnswer=(text,signal)=>reviewCurrent(text,false,signal);
  extra.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();preview();}
  });
  for(const id of ['aiJudgeCustomInput','posterTitle','posterDate','posterLocation','posterCapacity','editAudience','editXhsTitle','editXhsBody','editMomentsBody']){
    $(id).addEventListener('input',()=>resetScenario());
  }
  $('aiJudgeCard').addEventListener('toggle',()=>{if($('aiJudgeCard').open)loadJudgeHistory()});
  $('btnRunCustomJudge').addEventListener('click',preview);
  $('btnRunAiJudge').addEventListener('click',()=>{
    if(pendingReview)reviewCurrent(pendingReview.text,true).then(showToast);
  });

  $('btnAiJudgeOverride').addEventListener('click', async () => {
    if (!state.latestJudgement?.id) {
      showToast('请先核查本场活动');
      return;
    }
    const prior=state.latestJudgement;
    const decision = $('aiJudgeOverrideSelect').value;
    const note = $('aiJudgeOverrideNote').value.trim() || '主办方登记复核意见';
    const res = await apiJson('./api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({
        id: state.latestJudgement.id,
        decision,
        note,
        operator: '墨以文化主理人'
      })
    });
    if (!res.ok) {
      showToast(res.data.error || '未能保存复核意见');
      return;
    }
    if(state.latestJudgement!==prior)return;
    state.latestJudgement = res.data.judgement || res.data;
    $('aiJudgeOverrideNote').value = '';
    renderBackendAiJudge();
    await Promise.all([loadJudgeHistory(), loadAuditLogs()]);
    showToast(`复核意见已登记 · ${judgeVerdictMeta(decision).label}`);
  });

  // 复制文案
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const type = btn.dataset.copy;
      const text =
        type === 'xhs'
          ? `${$('editXhsTitle').value}\n\n${$('editXhsBody').value}`
          : $('editMomentsBody').value;
      try {
        await navigator.clipboard.writeText(text);
        showToast(type === 'xhs' ? '已复制小红书文案' : '已复制朋友圈文案');
      } catch {
        showToast('请手动全选复制文本框内容');
      }
    });
  });

  // 海报版式切换
  document.querySelectorAll('#posterStyleCards .style-card').forEach((card) => {
    card.addEventListener('click', async () => {
      state.posterStyle = card.dataset.style;
      document.querySelectorAll('#posterStyleCards .style-card').forEach((b) => b.classList.remove('active'));
      card.classList.add('active');
      const a=state.current;
      const artUrl=artFor(state.posterStyle);
      const res=await apiJson(`api/activities/${encodeURIComponent(a.id)}`,{
        method:'PATCH',body:JSON.stringify({posterStyle:state.posterStyle,artUrl})
      });
      if(a.id!==state.current.id)return;
      if(!res.ok){state.posterStyle=a.posterStyle;renderPosterView();return showToast(res.data.error)}
      state.current=res.data.activity;artPack24.activeUrl=artUrl;
      renderArtThumbs24();renderHero();refreshPosterImage();
      showToast(`已切换为「${card.querySelector('strong').textContent}」`);
    });
  });

  // 刷新并保存海报文字信息
  $('btnUpdatePoster').addEventListener('click', async () => {
    const res = await apiJson(`api/activities/${encodeURIComponent(state.current.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: $('posterTitle').value.trim(),
        subtitle: $('posterSubtitle').value.trim(),
        dateText: $('posterDate').value.trim(),
        location: $('posterLocation').value.trim(),
        capacity: Number($('posterCapacity').value) || 24,
        posterStyle: state.posterStyle
      })
    });
    if (res.ok) {
      state.current = res.data.activity;
      renderHero();renderPlanView();renderPosterView();
      setReminderTiming(state.reminderTiming);
      await loadScopedRegistrations();
      showToast('已同步本场安排和海报');
    }else showToast(res.data.error||'保存失败');
  });

  $('btnDownloadSvg').addEventListener('click',async()=>{
    const response=await fetch(getPosterUrl());
    if(!response.ok)return showToast('无法载入矢量稿');
    download(await response.blob(),'墨以文化-矢量海报.svg');
  });
  $('btnDownloadPng').addEventListener('click',async()=>{
    const vector=artPack24.mode==='vector';
    try{
      if(!vector&&!await drawPosterComposite24())return;
      await savePoster($('posterCompositeCanvas'),getPosterUrl(),'墨以文化-活动海报',vector);
      showToast('已导出带标识的高清海报');
    }catch{showToast('导出失败，请重新载入海报。')}
  });
  $('btnPrintPoster').onclick=async()=>{
    if(artPack24.mode==='ai-art'&&!await drawPosterComposite24())return;
    window.print();
  };

  // 复制报名链接
  $('btnCopyRegUrl').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('regShareUrl').querySelector('a').href);
      showToast('已复制本场报名链接');
    } catch {
      showToast('请长按或右键复制报名页链接');
    }
  });

  // 顶部双端联调分屏 & 合规审计抽屉
  $('btnDualToggle')?.addEventListener('click', () => toggleDualSplit());
  $('btnOpenDualFromReg')?.addEventListener('click', () => toggleDualSplit());
  $('btnRefreshDual')?.addEventListener('click', () => {
    syncDualPane(true);
    showToast('已刷新市民手机端预览');
  });
  $('btnCopyDualUrl')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('dualLanUrl').querySelector('a').href);
      showToast('已复制市民端扫码链接');
    } catch {
      showToast('请长按或右键复制报名页链接');
    }
  });
  $('btnComplianceDrawer')?.addEventListener('click', () => toggleComplianceDrawer());
  $('btnCloseComplianceDrawer')?.addEventListener('click', () => toggleComplianceDrawer(false));

  // 提醒时段切换
  $('btnTiming24h').addEventListener('click', () => setReminderTiming('before24h'));
  $('btnTiming2h').addEventListener('click', () => setReminderTiming('before2h'));

  // 发送提醒
  $('btnSendReminder').addEventListener('click', async () => {
    const a = state.current;
    const res = await apiJson(`api/activities/${encodeURIComponent(a.id)}/reminders`, {
      method: 'POST',
      headers: scopedHeaders(a),
      body: JSON.stringify({
        timing: state.reminderTiming,
        message: $('reminderMessage').value.trim()
      })
    });
    if (res.ok) {
      showToast(`已向本活动 ${res.data.batch.recipientCount} 位报名人写入票内提醒`);
      await Promise.all([loadScopedRegistrations(), loadAuditLogs()]);
    } else {
      showToast(res.data.code==='SECONDARY_MARKETING_BLOCKED'?'提醒仅限本场安排，已拦截营销或其他活动内容。':res.data.error || '提醒发送被拦截');
      await loadAuditLogs();
    }
  });

  // 签到操作（表内按钮委托）
  $('registrationsBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-checkin]');
    if (!btn) return;
    const registrationId = btn.dataset.checkin;
    const checkedIn = btn.dataset.state === 'true';
    const checkInType = btn.dataset.type || 'ontime';
    const res = await apiJson(`api/activities/${encodeURIComponent(state.current.id)}/checkin`, {
      method: 'POST',
      headers: scopedHeaders(),
      body: JSON.stringify({ registrationId, checkedIn, checkInType })
    });
    if (res.ok) {
      showToast(checkedIn ? '已完成现场签到' : '已取消签到状态');
      await Promise.all([loadScopedRegistrations(), loadAuditLogs()]);
    } else {
      showToast(res.data.error || '签到失败');
    }
  });

  // 凭证号快捷签到（兼容直接输入凭证号或扫电子票二维码 URL）
  $('scanPass').onclick=()=>{
    const eventId=state.current.id;
    SaigQrScanner.open({title:'核验本场电子票',placeholder:'输入票号或粘贴票页链接',onScan:code=>{
      if(eventId!==state.current?.id)return;
      $('quickTicketInput').value=code;
      $('btnQuickCheckIn').click();
    }});
  };
  $('quickTicketInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('btnQuickCheckIn').click()}};
  $('btnQuickCheckIn').addEventListener('click', async () => {
    const rawInput = $('quickTicketInput').value.trim();
    if (!rawInput) return showToast('请输入报名凭证号');
    let ticketCode = rawInput;
    const ticketMatch = rawInput.match(/[?&]ticket=([^&#]+)/i);
    if (ticketMatch && ticketMatch[1]) {
      try{
        const url=new URL(rawInput,location.href);
        const id=decodeURIComponent(url.pathname.match(/\/register\/([^/]+)\/?$/)?.[1]||'');
        if(id!==state.current.id)return showToast('这张电子票不属于当前场次');
        ticketCode=decodeURIComponent(ticketMatch[1]).trim();
      }catch{return showToast('无法读取这张票，请核对票号')}
    }
    const res = await apiJson(`api/activities/${encodeURIComponent(state.current.id)}/checkin`, {
      method: 'POST',
      headers: scopedHeaders(),
      body: JSON.stringify({ ticketCode, checkedIn: true, checkInType: 'ontime' })
    });
    if (res.ok) {
      $('quickTicketInput').value = '';
      showToast('电子票已核销');
      await Promise.all([loadScopedRegistrations(), loadAuditLogs()]);
    } else {
      showToast(res.data.error || '未在本活动找到该凭证');
    }
  });

  $('btnRefreshRegs').addEventListener('click', async () => {
    await Promise.all([loadScopedRegistrations(), loadAuditLogs()]);
    showToast('已刷新本活动报名与签到状态');
  });

  $('btnExportCsv').onclick=()=>fileFromEvent('registrations/export?format=csv','本场签到核验单.csv');

  // 导入签到表：只回填本活动签到状态，其他活动的 CSV 会被后端整单拒绝
  $('btnImportCsv').addEventListener('click', () => $('csvImportInput').click());
  $('csvImportInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) {
      showToast('CSV 超过 512KB，请拆分后导入');
      return;
    }
    const a = state.current;
    const text = await file.text();
    const res = await MoyiWork.send(`api/activities/${encodeURIComponent(a.id)}/checkin/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv; charset=utf-8', ...scopedHeaders(a) },
      body: text
    },'导入当前场次的签到表，仅更新已存在的凭证。').catch(()=>null);
    if(!res)return showToast('本次导入未完成');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data.error || '导入失败');
    } else {
      const rej = data.rejected?.length ? `，拒收 ${data.rejected.length} 行` : '';
      showToast(`已回填 ${data.applied} 人签到${rej}`);
    }
    await Promise.all([loadScopedRegistrations(), loadAuditLogs()]);
  });

  // 红线验真按钮：模拟跨活动合并导出
  $('btnTestCrossExport').addEventListener('click', async () => {
    const other = state.activities.find((x) => x.id !== state.current.id);
    const out = $('securityTestOutput');
    out.style.display = 'block';
    if (!other) {
      out.textContent = '请至少存在 2 个活动以演示跨活动导出拦截。';
      return;
    }
    const a = state.current;
    const res = await apiJson(
      `api/activities/${encodeURIComponent(a.id)}/registrations/export?format=json&activityIds=${encodeURIComponent(`${a.id},${other.id}`)}`,
      { headers: scopedHeaders(a) }
    );
    out.textContent = `[实测请求] 用本活动令牌合并导出「${a.id}」+「${other.id}」名单\n[HTTP 状态] ${res.status}\n[后端拦截] ${res.data.code}\n[说明] ${res.data.error}`;
    await loadAuditLogs();
  });

  // 红线验真按钮 1：模拟跨活动越权读取
  $('btnTestCrossAccess').addEventListener('click', async () => {
    const other = state.activities.find((x) => x.id !== state.current.id);
    const out = $('securityTestOutput');
    out.style.display = 'block';
    if (!other) {
      out.textContent = '请至少存在 2 个活动以演示跨活动越权拦截。';
      return;
    }
    // 故意使用当前活动的 scopeToken 去读取另一个活动的报名表
    const res = await apiJson(`api/activities/${encodeURIComponent(other.id)}/registrations`, {
      headers: scopedHeaders(state.current)
    });
    out.textContent = `[实测请求] 用活动「${state.current.id}」令牌访问活动「${other.id}」名单\n[HTTP 状态] ${res.status}\n[后端拦截] ${res.data.code}\n[说明] ${res.data.error}`;
    await loadAuditLogs();
  });

  // 红线验真按钮 2：模拟二次营销群发
  $('btnTestMarketingBlock').addEventListener('click', async () => {
    const out = $('securityTestOutput');
    out.style.display = 'block';
    const res = await apiJson(`api/activities/${encodeURIComponent(state.current.id)}/reminders`, {
      method: 'POST',
      headers: scopedHeaders(state.current),
      body: JSON.stringify({
        timing: 'before24h',
        message: '下期活动早鸟优惠券上线啦，加微信群领折扣，欢迎报名其他活动推荐！'
      })
    });
    out.textContent = `[实测请求] 发送含「下期活动/优惠券/加微信群」的二次营销内容\n[HTTP 状态] ${res.status}\n[后端拦截] ${res.data.code}\n[说明] ${res.data.error}`;
    await loadAuditLogs();
  });

  // 一页复盘操作
  $('btnGenerateSummary').addEventListener('click', async () => {
    if(await loadSummary(true))showToast('已刷新一页活动复盘小结');
  });

  $('btnDownloadSummaryMd').onclick=async()=>{if(await loadSummary(true))await fileFromEvent('summary?format=md','本场小结.md')};
  $('btnDownloadSummaryHtml').onclick=async()=>{if(await loadSummary(true))await fileFromEvent('summary?format=html&download=1','本场小结.html')};
  $('btnPrintSummary').onclick=async()=>{if(await loadSummary(true))window.print()};

  // 新建活动弹窗控制
  const modal = $('newActivityModal');
  // 同一张活动单可分几次补充。未采纳的建议只在弹窗里保留。
  const idea=$('eventRequest'),prep=$('readRequest'),review=$('briefReview'),apply=$('useRequest')
  const slots={title:['newTitle','主题'],dateText:['newDate','日期与时段'],location:['newLocation','集合地点'],
    capacity:['newCapacity','人数上限'],audience:['newAudience','面向人群'],host:['newHost','主办方'],
    posterStyle:['newStyle','海报风格'],customNotes:['newNotes','说明']}
  const readValues=()=>Object.fromEntries(Object.entries(slots).map(([k,[id]])=>[k,$(id).value.trim()]))
  const display=(k,v)=>k==='posterStyle'?[...$('newStyle').options].find(o=>o.value===v)?.textContent||v:v
  let memory={},pending=null,seq=0
  function clearProposal(clearContext=false){
    seq++;pending=null;apply.hidden=true;review.hidden=true;prep.disabled=false
    if(clearContext){memory={};idea.value=''}
  }
  async function previewRequest(text,signal){
    const prompt=String(text||'').trim()
    if(!prompt){idea.focus();return '请先说说准备办一场什么活动。'}
    clearProposal()
    const token=seq,base=readValues(),raw=idea.value
    const valid=()=>!signal?.aborted&&seq===token&&modal.classList.contains('open')&&idea.value===raw
    prep.disabled=true;review.textContent='正在整理活动信息…';review.hidden=false
    try{
      const reset=/^(?:另办|换个活动|重来|重新开始)/.test(prompt)
      const {ok,data}=await apiJson('api/activities/interpret',{method:'POST',body:JSON.stringify({prompt,context:reset?{}:memory})})
      if(!valid())return ''
      if(!ok)throw Error(data?.error||'请核对活动信息。')
      memory=data.context
      const fields={...memory,dateText:memory.day&&memory.time?memory.day+' '+memory.time:''}
      const updates=Object.keys(slots).filter(k=>fields[k] && String(fields[k])!==base[k])
      const changes=updates.map(k=>slots[k][1]+' '+(base[k]?display(k,base[k])+' → ':'')+display(k,fields[k]))
      const missing=!data.ready?[data.question]:[]
      const extra=!fields.dateText?[memory.day,memory.time].filter(Boolean):[]
      const message=[...changes,...extra,...missing].join('。')||'没有新的变更，原表单已保留。'
      review.textContent=message
      if(updates.length){
        pending={updates,base,fields}
        apply.textContent='采用这 '+updates.length+' 项'
        apply.hidden=false
      }
      return message
    }catch(e){
      if(valid())review.textContent=e.message
      return e.message
    }finally{if(seq===token)prep.disabled=false}
  }
  prep.onclick=()=>previewRequest(idea.value)
  idea.saigAnswer=(text,signal)=>previewRequest(text,signal)
  idea.addEventListener('input',()=>clearProposal())
  apply.onclick=()=>{
    if(!pending)return
    const current=readValues()
    if(pending.updates.some(k=>current[k]!==pending.base[k])){
      clearProposal();review.hidden=false;review.textContent='您刚修改了表单，请重新整理后再采用。';return
    }
    for(const k of pending.updates)$(slots[k][0]).value=String(pending.fields[k])
    clearProposal();idea.value=''
    review.hidden=false;review.textContent='已填入草稿，可继续补充或修改。尚未创建活动。'
  }
  $('newActivityForm').addEventListener('reset',()=>clearProposal(true))
  $('presetFillChips').addEventListener('click',()=>clearProposal(true))

  const closeModal = () => {clearProposal(true);modal.classList.remove('open');};
  $('btnOpenNew').addEventListener('click', () => {
    modal.classList.add('open');
    setTimeout(() => $('eventRequest').focus({ preventScroll: true }), 60);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });
  $('btnCloseModal').addEventListener('click', closeModal);
  $('btnCancelModal').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // 一键填入样例场景
  $('presetFillChips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    if (btn.dataset.preset === 'custom') {
      $('newTitle').value = '古德寺建筑水彩写生沙龙';
      $('newDate').value = suggestDate(10,'14:00 - 16:30');
      $('newLocation').value = '江岸区工农兵路古德寺外广场及文创咖啡馆';
      $('newCapacity').value = 20;
      $('newStyle').value = 'magazine';
      $('newNotes').value = '提供便携水彩卡与画板，零基础友好';
      return;
    }
    const p = state.presets[Number(btn.dataset.preset)];
    if (!p) return;
    $('newTitle').value = `${p.title}（新场次）`;
    $('newDate').value=suggestDate(7+Number(btn.dataset.preset),p.dateText.match(/\d+:\d+\s*-\s*\d+:\d+/)?.[0]||'14:00 - 16:00');
    $('newLocation').value = p.location;
    $('newCapacity').value = p.capacity;
    $('newStyle').value = p.posterStyle;
    $('newNotes').value = p.customNotes || '';
  });

  $('newActivityForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const submit=e.target.querySelector('[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    try{
      await createDraft({title:$('newTitle').value.trim(),dateText:$('newDate').value.trim(),
        location:$('newLocation').value.trim(),capacity:Number($('newCapacity').value),posterStyle:$('newStyle').value,
        host:$('newHost').value.trim()||'江岸区墨以文化',audience:$('newAudience').value.trim(),customNotes:$('newNotes').value.trim()});
      closeModal();e.target.reset();
      document.querySelector('[data-tab=plan]').click();
      showToast('已备好方案、海报和报名页，请核对后发布。');
    }catch(err){showToast(err.message)}
    finally{submit.disabled=false}
  });
  $('visitDesk').onclick=()=>document.querySelector('[data-tab=registration]').click();
  $('publishEvent').onclick=async()=>{
    const a=state.current;
    if(!isDraft(a))return;
    if(unsavedActivity())return showToast('请先保存修改后的文案或海报。');
    if(!await MoyiWork.confirm('确认开放本场报名',`${a.title}\n${a.dateText}\n${a.location} · 限 ${a.capacity} 席\n报名页和海报码将对持链接者开放。已授权参与者可收到本场票内提醒。`,'确认发布'))return;
    if(a!==state.current)return;
    const r=await apiJson(`api/activities/${encodeURIComponent(a.id)}/publish`,
      {method:'POST',headers:scopedHeaders(a),body:JSON.stringify({confirmed:true,version:a.updatedAt})});
    if(!r.ok)return showToast(r.data.error);
    await selectActivity(a.id);
    $('visitDesk').click();showToast('报名已开放，电子票与提醒已接通。');
  };
  document.addEventListener('change',e=>{if(e.target.id==='manual-review'&&state.current)renderHero()});
}

function suggestDate(days,time){
  const date=new Date(Date.now()+days*86400000+28800000);
  return date.toISOString().slice(0,10)+' '+time;
}
async function createDraft(input,fromChat=false) {
  const original=state.current;
  const repeat=state.activities.filter(row=>row.title===input.title).length;
  const res=await apiJson('api/activities',{method:'POST',body:JSON.stringify({...input,draft:true,repeat})});
  if(!res.ok)throw Error(res.data.error||'创建草稿失败');
  const item=res.data.activity;
  state.activities=[item,...state.activities.filter(a=>a.id!==item.id)];
  renderActivitySelect();
  if(!fromChat || (state.current===original && !unsavedActivity())) await selectActivity(item.id,fromChat);
  return item;
}

window.EventDesk={createDraft,selectActivity};
bindEvents();
loadInitial().then(()=>initArtStudio24()).catch(()=>{
  $('heroTitle').textContent='活动暂时无法载入';
  $('releaseHint').textContent='请检查连接后重新载入。';
  $('releaseState').textContent='未能同步';
  $('visitDesk').textContent='重新载入';$('visitDesk').onclick=()=>location.reload()
});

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
