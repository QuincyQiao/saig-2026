/* SAIG 2026 #24 墨以文化 · 对话策划前端引擎（纯离线 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  const PRESET_CHIPS = [
    {
      icon: 'camera',
      label: '巴公房子 · 冬日老照片沙龙',
      prompt: '这周日在巴公房子门口办一场20人的冬日老照片沙龙，预算内要有打卡和小红书文案'
    },
    {
      icon: 'brush',
      label: '汉口江滩 · 非遗手作微市集',
      prompt: '下周六下午在汉口江滩三阳广场办一场35人的非遗手作市集，包含汉绣和漆扇体验，需要集章打卡和市集风海报'
    },
    {
      icon: 'landmark',
      label: '八七会址 · 红色剧本微研学',
      prompt: '本周六上午在鄱阳街八七会址办一场18人的红色历史剧本微研学，要求史实严谨、展陈风设计并生成报名签到码'
    }
  ];

  const LANDMARK_MAP = [
    { key: '巴公房子', full: '江岸区黎黄陂路巴公房子门口广场' },
    { key: '黎黄陂路', full: '江岸区黎黄陂路街头博物馆及周边里份' },
    { key: '咸安坊', full: '江岸区咸安坊民国里份文化空间' },
    { key: '三阳广场', full: '江岸区汉口江滩三阳广场林荫步道' },
    { key: '汉口江滩', full: '江岸区汉口江滩三阳广场林荫步道' },
    { key: '八七会址', full: '江岸区鄱阳街139号八七会议会址纪念馆及周边街区' },
    { key: '鄱阳街', full: '江岸区鄱阳街历史文化街区' },
    { key: '古德寺', full: '江岸区工农兵路古德寺外广场及文创咖啡馆' },
    { key: '同兴里', full: '江岸区同兴里老里份创意街区' },
    { key: '江汉路', full: '江岸区江汉路步行街历史建筑广场' },
    { key: '解放公园', full: '江岸区解放公园湿地科普与文化长廊' }
  ];

  // 内联 SVG 图标（线宽 1.65，圆角线帽），替代 emoji
  const ICON_PATHS = {
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2.2h5.6L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="12.8" r="3.4"/>',
    brush: '<path d="M14.5 4.5 19.5 9.5 11 18a3 3 0 0 1-4.2 0l-.8-.8a3 3 0 0 1 0-4.2l8.5-8.5Z"/><path d="M6 17.2c-1 .4-1.8 1.3-2 2.8 1.5-.2 2.4-1 2.8-2"/>',
    landmark: '<path d="M3.5 20.5h17M5 17.5h14M6.5 17.5v-7M10 17.5v-7M14 17.5v-7M17.5 17.5v-7M3.5 10.5 12 4l8.5 6.5h-17Z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.8c1.6.6 2.7 2.1 3 4.7"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    shield: '<path d="M12 3.2 5 6v5.4c0 4.3 2.9 8 7 9.4 4.1-1.4 7-5.1 7-9.4V6l-7-2.8Z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
    clipboard: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 4.5V3.5h6v1M9 10h6M9 13.5h6M9 17h3.5"/>',
    pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h.01M20 14h.01"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    spark: '<path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8L12 3.5Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>',
    chat: '<path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4 20.5l1.4-4.6A7.5 7.5 0 1 1 20 12.5Z"/>',
    layout: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9.5 9.5v10"/>',
    clip: '<path d="m20 11.5-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>',
    file: '<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8L14 3.5Z"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h4"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.3h.01"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M10 10h4v4h-4zM9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
    calendarCheck: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
    userCheck: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.7-3.6 3.3-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9"/><path d="m15.5 18 2 2 3.5-4"/>'
  };

  function svgIcon(name, cls = '') {
    return `<svg class="saig-ico${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
  }

  function setIconLabel(el, iconName, text) {
    if (!el) return;
    el.innerHTML = `${svgIcon(iconName)}<span>${escapeHtml(text)}</span>`;
  }

  const copyStore = new Map();
  let cardSeq = 0;
  let isBusy = false;
  let attachedFile = null; // { name, size, content }
  let cachedPresets = [];
  let cachedActivities = [];
  let recognition = null;
  let isRecording = false;
  let wasDemoRunning = false;

  let modeBarEl;
  let simpleBtnEl;
  let proBtnEl;
  let shellEl;
  let chatFeedEl;
  let statusCountEl;
  let textareaEl;
  let sendBtnEl;
  let fileInputEl;
  let filePillEl;
  let fileLabelEl;
  let noticeEl;
  let voiceBtnEl,voice;
  let clearBtnEl;
  let composerCardEl;

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function hasProOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:autodemo=1|manual=1|embed(?:=|&|$)|mode=pro|pro=1)/i.test(combined);
  }

  function isDemoActiveNow() {
    const bar = document.getElementById('saig-demo-bar');
    if (bar && !bar.hidden) return true;
    if (window.__SAIG_DEMO__ && typeof window.__SAIG_DEMO__.isRunning === 'function') {
      return Boolean(window.__SAIG_DEMO__.isRunning());
    }
    return false;
  }

  function setMode(mode) {
    const isSimple = mode === 'simple';
    if(isSimple)document.body.prepend(modeBarEl);
    else {
      document.querySelector('.topbar-controls').prepend(modeBarEl);
      voice?.hangup();
      voice?.stop();
    }
    document.body.classList.toggle('saig-mode-simple', isSimple);
    if (simpleBtnEl && proBtnEl) {
      simpleBtnEl.classList.toggle('is-active', isSimple);
      proBtnEl.classList.toggle('is-active', !isSimple);
    }
    if (isSimple) {
      refreshLiveContext();
    }
  }

  function showNotice(msg) {
    if (!noticeEl) return;
    if (!msg) {
      noticeEl.textContent = '';
      noticeEl.hidden = true;
      return;
    }
    noticeEl.textContent = msg;
    noticeEl.hidden = false;
  }

  function flashButtonText(btn, nextText, delay = 1600) {
    if (!btn) return;
    if (btn._origHtml === undefined) btn._origHtml = btn.innerHTML;
    btn.dataset.origText = btn.dataset.origText || btn.textContent.trim();
    btn.innerHTML = `${svgIcon('check')}<span>${escapeHtml(nextText)}</span>`;
    clearTimeout(btn._resetTimer);
    btn._resetTimer = setTimeout(() => {
      btn.innerHTML = btn._origHtml;
    }, delay);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }

  async function refreshLiveContext() {
    try {
      const [actRes, presetRes] = await Promise.all([
        apiJson('api/activities'),
        apiJson('api/presets')
      ]);
      if (actRes.ok) {
        cachedActivities = actRes.data.activities || [];
      }
      if (presetRes.ok) {
        cachedPresets = presetRes.data.presets || [];
      }
      if (statusCountEl) {
        statusCountEl.textContent = `活动簿 · ${cachedActivities.length} 场`;
      }
    } catch {
      if (statusCountEl) {
        statusCountEl.textContent = '暂时无法连接，请稍后再试';
      }
    }
  }

  function formatDateWithWeekday(dateObj) {
    const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const w = weekNames[dateObj.getDay()];
    return `${y}年${m}月${d}日（周${w}）`;
  }

  function resolveRelativeDate(text) {
    const iso=text.match(/(\d{4}[-.]\d{1,2}[-.]\d{1,2}\s+\d{1,2}:\d{2}(?:\s*[-~至到]\s*\d{1,2}:\d{2})?)/);
    if(iso)return iso[1];
    const explicitFull = text.match(/(\d{4}年\d{1,2}月\d{1,2}日(?:\s*[（(]周[一二三四五六日天][）)])?(?:\s*\d{1,2}[:：]\d{2}(?:\s*[-~至到]\s*\d{1,2}[:：]\d{2})?)?)/);
    if (explicitFull) return explicitFull[1].replace(/\s+/g, ' ').trim();

    const explicitShort = text.match(/(\d{1,2})月(\d{1,2})[日号]/);
    let slot = '14:30 - 17:00';
    if (/上午|早上|早间/.test(text)) slot = '09:30 - 12:00';
    else if (/晚上|夜间|夜场|傍晚/.test(text)) slot = '19:00 - 21:00';
    else if (/全天/.test(text)) slot = '10:00 - 16:30';

    const now = new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Shanghai'}));
    if (explicitShort) {
      const m = Number(explicitShort[1]) - 1;
      const d = Number(explicitShort[2]);
      const candidate = new Date(now.getFullYear(), m, d);
      if (candidate.getTime() < now.getTime() - 24 * 3600 * 1000) {
        candidate.setFullYear(now.getFullYear() + 1);
      }
      return `${formatDateWithWeekday(candidate)} ${slot}`;
    }

    const cnWeekdayMap = { '日': 0, '天': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
    const relWeek = text.match(/(这|本|下)?周([一二三四五六日天])/);
    if (relWeek) {
      const prefix = relWeek[1] || '这';
      const targetDay = cnWeekdayMap[relWeek[2]];
      const curDay = now.getDay();
      let diff = (targetDay - curDay + 7) % 7;
      if (prefix === '下') {
        diff += diff === 0 ? 7 : (targetDay <= curDay ? 0 : 7);
        if (curDay === 0) diff = targetDay === 0 ? 7 : targetDay;
      }
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
      return `${formatDateWithWeekday(target)} ${slot}`;
    }

    if (/周末/.test(text)) {
      const curDay = now.getDay();
      const diff = (6 - curDay + 7) % 7 || 7;
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
      return `${formatDateWithWeekday(target)} ${slot}`;
    }

    if (/元旦/.test(text)) {
      const y = now.getMonth() === 0 && now.getDate() <= 3 ? now.getFullYear() : now.getFullYear() + 1;
      const target = new Date(y, 0, 1);
      return `${formatDateWithWeekday(target)} ${slot}`;
    }

    if (/明天/.test(text)) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      return `${formatDateWithWeekday(target)} ${slot}`;
    }

    if (/后天/.test(text)) {
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
      return `${formatDateWithWeekday(target)} ${slot}`;
    }

    // 默认取本周末周日
    const curDay = now.getDay();
    const sundayDiff = (7 - curDay) % 7 || 7;
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + sundayDiff);
    return `${formatDateWithWeekday(target)} ${slot}`;
  }

  function extractFieldLine(text, keys) {
    for (const key of keys) {
      const re = new RegExp(`(?:^|\\n)\\s*(?:[-*]\\s*)?${key}\\s*[：:]\\s*([^\\n]+)`, 'i');
      const m = text.match(re);
      if (m && m[1]) return m[1].trim();
    }
    return '';
  }

  function detectIntent(rawText) {
    const t = rawText.trim();
    const asksCreate = /(?:办一场|办个|办一个|举办|策划|新建|生成|创建|组织|做一场|发起)/.test(t) || /\d+\s*(?:人|位|名|席)/.test(t);
    const asksInspect = /^(?:查看|查询|看看|打开|切换到|调出|汇总)/.test(t) && !asksCreate;
    if (asksInspect && cachedActivities.length > 0) {
      const matched = cachedActivities.find((a) => {
        const keywords = [a.title, a.location].join(' ');
        return t.split(/[\s，。,.]+/).some((tok) => tok.length >= 2 && keywords.includes(tok));
      });
      if (matched) return { type: 'inspect', activity: matched };
    }
    return { type: 'create' };
  }

  function parseBossPrompt(rawText) {
    const text = String(rawText || '').trim();

    // 1. 优先识别结构化 Markdown / TXT 字段
    const fieldTitle = extractFieldLine(text, ['活动主题', '主题', '名称', '标题']) ||
      (text.match(/^#\s+([^\n]+)/m)?.[1] || '').trim();
    const fieldDate = extractFieldLine(text, ['活动时间', '时间', '日期']);
    const fieldLoc = extractFieldLine(text, ['活动地点', '地点', '场地', '地址']);
    const fieldCap = extractFieldLine(text, ['人数上限', '人数', '规模']);
    const fieldNotes = extractFieldLine(text, ['特别说明', '预算与需求', '预算', '需求', '备注']);

    // 2. 人数解析
    const capSource = fieldCap || text;
    const capMatch = capSource.match(/(\d{1,3})\s*(?:人|位|名|席)/) || (fieldCap ? fieldCap.match(/(\d{1,3})/) : null);
    const capacity = capMatch ? Math.max(5, Math.min(200, Number(capMatch[1]))) : 24;

    // 3. 地点解析
    let location = fieldLoc;
    let matchedLandmark = '';
    for (const item of LANDMARK_MAP) {
      if (text.includes(item.key)) {
        matchedLandmark = item.key;
        if (!location) location = item.full;
        break;
      }
    }
    if (!location) {
      const locMatch = text.match(/在([^，。；！？\n]{2,18}?)(?:门口|举办|办一场|办个|办|开展|举行)/);
      if (locMatch && locMatch[1]) {
        const rawLoc = locMatch[1].trim();
        location = rawLoc.startsWith('江岸') ? rawLoc : `江岸区${rawLoc}`;
      } else {
        location = '江岸区黎黄陂路巴公房子周边文化空间';
      }
    }

    // 4. 时间解析
    const dateText = fieldDate || resolveRelativeDate(text);

    // 5. 海报风格与调性解析
    let posterStyle = 'magazine';
    let styleLabel = '杂志风（红砖人文）';
    if (/展陈风|美术馆|红色|八七|研学|史实|思辨/.test(text)) {
      posterStyle = 'exhibition';
      styleLabel = '展陈风（深靛纪实）';
    } else if (/市集|手绘|非遗|手作|摆摊|漆扇|汉绣|剪纸/.test(text)) {
      posterStyle = 'market';
      styleLabel = '市集手绘风（印章票根）';
    }

    // 6. 主题解析
    let title = fieldTitle;
    if (!title) {
      const actMatch = text.match(/(?:办一场|举办一场|策划一场|组织一场|开展一场|来一场|发起一场|办个|办一个|做一场|办)\s*([^，。；！？\n]+)/);
      if (actMatch && actMatch[1]) {
        title = actMatch[1]
          .replace(/^(?:大约|约|限额|限定)?\s*\d+\s*(?:人|位|名|席)(?:左右)?的?/, '')
          .replace(/^(?:一场|一次|一个)/, '')
          .trim();
      }
    }
    if (!title) {
      const firstLine = text.split('\n')[0].replace(/^[#*\-\s]+/, '').trim();
      title = firstLine.split(/[，。；！？]/)[0].slice(0, 26);
    }
    title = title.replace(/(?:，.*|要求.*|预算.*)$/, '').trim();
    if (!title || title.length < 3) {
      title = matchedLandmark ? `${matchedLandmark}在地文化沙龙` : '江岸冬日文化共创沙龙';
    }
    if (matchedLandmark && !title.includes(matchedLandmark) && title.length <= 12) {
      title = `${matchedLandmark}${title}`;
    }

    // 7. 预算与特别需求抽取
    const noteParts = [];
    if (fieldNotes) noteParts.push(fieldNotes);
    if (/预算内|控预算|低成本|性价比/.test(text)) {
      noteParts.push('严控单场预算，优先轻量化复用物料');
    }
    if (/打卡|拍照|出片|机位/.test(text)) {
      noteParts.push('设置现场光影打卡位与出片动线');
    }
    if (/小红书|种草|宣传文案/.test(text)) {
      noteParts.push('配套可直接发布的小红书与朋友圈预热文案');
    }
    if (/集章|明信片|印章/.test(text)) {
      noteParts.push('含现场集章打卡与文创纪念兑换');
    }
    if (/史实|严谨|静默/.test(text)) {
      noteParts.push('史实严谨、馆内静默导览');
    }
    if (/零基础|新手/.test(text)) {
      noteParts.push('零基础友好');
    }
    if (/亲子/.test(text)) {
      noteParts.push('亲子家庭友好');
    }

    const customNotes = Array.from(new Set(noteParts)).join('；') || '轻量化筹备，报名信息严格仅限本次活动使用';

    return {
      title,
      dateText,
      location,
      capacity,
      posterStyle,
      styleLabel,
      host: '江岸区墨以文化',
      customNotes
    };
  }

  async function selectExistingInProWorkbench(activityId) {
    return window.EventDesk.selectActivity(activityId);
  }

  function createUserBubble(text, fileMeta) {
    const msg = document.createElement('div');
    msg.className = 'saig-msg saig-msg-user';

    const bubble = document.createElement('div');
    bubble.className = 'saig-bubble-user';
    if (fileMeta) {
      const meta = document.createElement('div');
      meta.className = 'saig-bubble-meta';
      setIconLabel(meta, 'clip', `已附带文档：${fileMeta.name}`);
      bubble.appendChild(meta);
    }
    const content = document.createElement('div');
    content.textContent = text;
    bubble.appendChild(content);

    msg.appendChild(bubble);
    chatFeedEl.appendChild(msg);
    msg.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'end' });
  }

  function renderResultCard(container, activity, summary, modeLabel) {
    cardSeq += 1;
    const cardId = `card-${cardSeq}`;
    const draft=activity.publication?.state==='draft';
    const plan = activity.plan || {};
    const pos = plan.positioning || {};
    const xhs = plan.copywriting?.xiaohongshu || { title: '', body: '' };
    const moments = plan.copywriting?.moments || { body: '' };
    // 先用相对当前页面的地址兜底（子路径部署也正确），再向服务端取局域网 / 网关分享地址
    const shareUrl = new URL(`register/${encodeURIComponent(activity.id)}`, document.baseURI).href;
    const qrSrc = `api/activities/${encodeURIComponent(activity.id)}/qrcode.svg?t=${Date.now()}`;
    const exportMdUrl = `api/activities/${encodeURIComponent(activity.id)}/export/plan?format=md`;
    const posterSvgUrl = `api/activities/${encodeURIComponent(activity.id)}/poster.svg?style=${encodeURIComponent(activity.posterStyle || 'magazine')}`;

    copyStore.set(`${cardId}:xhs`, `${xhs.title}\n\n${xhs.body}`);
    copyStore.set(`${cardId}:moments`, moments.body);
    copyStore.set(`${cardId}:url`, shareUrl);

    const highlights = (pos.highlights || []).slice(0, 3);
    const timelineBrief = (plan.timeline || []).slice(0, 4).map((t) => t.stage.split('·')[0].trim());
    const materialsCount = (plan.materials || []).length;
    const risksCount = (plan.risks || []).length;
    const m = summary?.metrics || {
      registeredCount: activity.stats?.registeredCount || 0,
      capacity: activity.capacity,
      checkedInCount: activity.stats?.checkedInCount || 0,
      attendanceRate: 0
    };
    const firstRisk = (plan.risks || [])[0];

    const card = document.createElement('div');
    card.className = 'saig-result-card';
    card.dataset.cardId = cardId;
    card.dataset.activityId = activity.id;

    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag">${escapeHtml(pos.categoryLabel || '在地文化活动')}</span>
            <span class="saig-tag saig-tag-green">${escapeHtml(modeLabel)}</span>
            <span class="saig-tag saig-tag-brick">${svgIcon('lock')}${draft?"草稿 · 仅主办方可见":activity.sample?"样例活动":"已发布"}</span>
          </div>
          <h2 class="saig-result-title">${escapeHtml(activity.title)}</h2>
          <div class="saig-result-meta">
            <span>${svgIcon('calendar')}${escapeHtml(activity.dateText)}</span>
            <span>${svgIcon('pin')}${escapeHtml(activity.location)}</span>
            <span>${svgIcon('users')}限额 ${escapeHtml(String(activity.capacity))} 人</span>
          </div>
        </div>
      </div>

      <div class="saig-quad-grid">
        <!-- 1. 策划案亮点 -->
        <section class="saig-quad-box">
          <div class="saig-quad-head">
            <h3 class="saig-quad-title">${svgIcon('clipboard')}策划案亮点</h3>
            <span class="saig-tag">${escapeHtml(pos.tone || '定制版式')}</span>
          </div>
          <p class="saig-core-val">${escapeHtml(pos.coreValue || '')}</p>
          <ul class="saig-list-clean">
            ${highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
          </ul>
          <div class="saig-timeline-mini">
            ${timelineBrief.map((s) => `<span class="saig-timeline-pill">${escapeHtml(s)}</span>`).join('')}
            <span class="saig-timeline-pill">T+1 复盘</span>
          </div>
        </section>

        <!-- 2. 宣传文案节选 -->
        <section class="saig-quad-box">
          <div class="saig-quad-head">
            <h3 class="saig-quad-title">${svgIcon('pen')}宣传文案节选</h3>
            <div class="saig-copy-tabs">
              <button type="button" class="saig-copy-tab is-active" data-copy-tab="xhs">小红书</button>
              <button type="button" class="saig-copy-tab" data-copy-tab="moments">朋友圈</button>
            </div>
          </div>

          <div class="saig-copy-panel is-active" data-copy-panel="xhs">
            <div class="saig-copy-title">${escapeHtml(xhs.title)}</div>
            <div class="saig-copy-excerpt">${escapeHtml(xhs.body)}</div>
            <div class="saig-btn-row">
              <button type="button" class="saig-btn saig-btn-sm" data-copy-key="${escapeHtml(cardId)}:xhs">${svgIcon('copy')}<span>复制小红书全文</span></button>
            </div>
          </div>

          <div class="saig-copy-panel" data-copy-panel="moments">
            <div class="saig-copy-title">朋友圈配文（适配海报九宫格）</div>
            <div class="saig-copy-excerpt">${escapeHtml(moments.body)}</div>
            <div class="saig-btn-row">
              <button type="button" class="saig-btn saig-btn-sm" data-copy-key="${escapeHtml(cardId)}:moments">${svgIcon('copy')}<span>复制朋友圈文案</span></button>
            </div>
          </div>
        </section>

        <!-- 3. 报名二维码与独立链接 -->
        <section class="saig-quad-box">
          <div class="saig-quad-head">
            <h3 class="saig-quad-title">${svgIcon('qr')}报名二维码与独立链接</h3>
            <span class="saig-tag saig-tag-brick">仅限本活动</span>
          </div>
          <div class="saig-qr-row">
            <img class="saig-qr-img" src="${escapeHtml(qrSrc)}" alt="本活动独立报名二维码" />
            <div class="saig-qr-info">
              <div class="saig-url-box" data-share-url>${escapeHtml(shareUrl)}</div>
              <div class="saig-btn-row">
                <button type="button" class="saig-btn saig-btn-sm" data-copy-key="${escapeHtml(cardId)}:url">${svgIcon('copy')}<span>复制报名链接</span></button>
                <a class="saig-btn saig-btn-sm saig-btn-primary" href="${escapeHtml(shareUrl)}" target="_blank" rel="noopener">打开报名页${svgIcon('external')}</a>
              </div>
            </div>
          </div>
          <div class="saig-redline-box">
            ${svgIcon('shield')}<span><strong>报名信息只用于本活动</strong>：仅作签到核验与行前通知，各场名单分别保存，不做二次营销。</span>
          </div>
        </section>

        <!-- 4. 筹备与复盘摘要 -->
        <section class="saig-quad-box">
          <div class="saig-quad-head">
            <h3 class="saig-quad-title">${svgIcon('chart')}筹备与复盘摘要</h3>
            <span class="saig-tag saig-tag-green">已同步工作台</span>
          </div>
          <div class="saig-kpi-grid">
            <div class="saig-kpi-cell">
              <strong>${escapeHtml(String(m.registeredCount))}/${escapeHtml(String(m.capacity))} 席</strong>
              <span>当前报名 / 名额上限</span>
            </div>
            <div class="saig-kpi-cell">
              <strong>${escapeHtml(String(materialsCount))} 项 · ${escapeHtml(String(risksCount))} 预案</strong>
              <span>标准物料与应急预案</span>
            </div>
          </div>
          ${firstRisk ? `<div class="saig-summary-note"><strong>重点风控（${escapeHtml(firstRisk.risk)}）：</strong>${escapeHtml(firstRisk.plan)}</div>` : ''}
          <div class="saig-summary-note">${escapeHtml(summary?.complianceStatement || '活动结束后，可单独导出本场名单与复盘。')}</div>
        </section>
      </div>

      ${renderReviewSection(activity)}

      <div class="saig-result-footer">
        <div class="saig-footer-links">
          <a class="saig-btn saig-btn-sm" href="${escapeHtml(exportMdUrl)}" target="_blank" rel="noopener">${svgIcon('download')}下载策划案</a>
          <a class="saig-btn saig-btn-sm" href="${escapeHtml(posterSvgUrl)}" target="_blank" rel="noopener">${svgIcon('external')}矢量海报</a>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="${escapeHtml(activity.id)}" data-pro-tab="poster">调整海报版式</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="${escapeHtml(activity.id)}" data-pro-tab="registration">查看本场签到</button>
        </div>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="${escapeHtml(activity.id)}" data-pro-tab="plan">
          回到活动台${svgIcon('arrowRight')}
        </button>
      </div>
    `;

    if(draft){
      card.querySelector('.saig-qr-row').hidden=true;
      card.querySelector('.saig-qr-row').before('策划案和海报已就绪。请在活动台核对本场安排，确认发布后开放报名。');
      card.querySelector('.saig-footer-links a:nth-child(2)').hidden=true;
      card.querySelector('[data-pro-tab="registration"]').textContent='核对并发布';
    }
    container.appendChild(card);
    apiJson(`api/activities/${encodeURIComponent(activity.id)}/share`)
      .then((r) => {
        if (!r.ok || !r.data.registerUrl) return;
        copyStore.set(`${cardId}:url`, r.data.registerUrl);
        const box = card.querySelector('[data-share-url]');
        if (box) box.textContent = r.data.registerUrl;
      })
      .catch(() => {});
    card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'nearest' });
  }

  // 活动核查（与活动台同一套本地规则口径）
  function renderReviewSection(activity) {
    const engine = window.__MOYI_REVIEW__;
    if (!engine || typeof engine.run !== 'function') return '';
    let checks = [];
    try {
      checks = engine.run(activity, { activities: cachedActivities, registrations: null });
    } catch {
      return '';
    }
    if (!checks.length) return '';
    const tone = { pass: 'saig-tag-green', warn: 'saig-tag-amber', risk: 'saig-tag-brick' };
    const open = checks.filter((c) => c.level !== 'pass').length;
    return `
      <section class="saig-review" aria-label="活动核查">
        <div class="saig-review-head">
          <h3 class="saig-quad-title">${svgIcon('spark')}活动核查</h3>
          <span class="saig-review-source">${svgIcon('cpu')}发布前核对</span>
        </div>
        <div class="saig-review-list">
          ${checks
            .map(
              (c) => `
            <div class="saig-review-item" data-review-key="${escapeHtml(c.key)}">
              <div class="saig-review-top">
                <span class="saig-review-name">${svgIcon(c.icon)}${escapeHtml(c.title)}</span>
                <span class="saig-tag ${tone[c.level] || ''}">${svgIcon(c.level === 'pass' ? 'check' : 'alert')}${escapeHtml(c.label)}</span>
              </div>
              <p class="saig-review-reason">${escapeHtml(c.reasoning)}</p>
              <div class="saig-review-conf"><span class="saig-review-bar"><i style="--fill:${(c.confidence / 100).toFixed(2)}"></i></span><span>${c.confidence}%</span></div>
            </div>`
            )
            .join('')}
        </div>
        ${open > 0 ? `<button type="button" class="saig-btn saig-btn-sm saig-review-cta" data-open-pro="${escapeHtml(activity.id)}" data-pro-tab="plan">${svgIcon('pen')}查看待确认事项</button>` : ''}
      </section>`;
  }

  async function handleBossSubmit(rawInput, attachedMeta) {
    const combinedText = [rawInput.trim(), attachedMeta ? attachedMeta.content.trim() : '']
      .filter(Boolean)
      .join('\n\n');

    if (!combinedText || isBusy) return;
    isBusy = true;
    sendBtnEl.disabled = true;
    showNotice('');

    const displayUserText = rawInput.trim() || `请根据上传的需求文档「${attachedMeta.name}」生成完整活动策划与报名方案。`;
    createUserBubble(displayUserText, attachedMeta);

    const intent = detectIntent(combinedText);
    const parsed = parseBossPrompt(combinedText);

    const turn=voice.begin();
    const block=document.createElement('div'),reply=document.createElement('p');
    reply.className='saig-response typing';
    reply.textContent=intent.type==='inspect'?'正在核对本场报名情况…':'正在整理活动草稿…';
    block.append(reply);chatFeedEl.append(block);
    try {
      const inspecting=intent.type==='inspect';
      const activity=inspecting ? await selectExistingInProWorkbench(intent.activity.id) :
        await window.EventDesk.createDraft(parsed);
      if(!activity)throw Error('本场活动已切换，请重新选择。');
      const pos=activity.plan.positioning;
      const intro=inspecting? '「'+activity.title+'」已报名 '+activity.stats.registeredCount+' 人，已签到 '+activity.stats.checkedInCount+' 人。' :
        '已为「'+activity.title+'」拟好 '+activity.capacity+' 人的活动草稿。';
      const detail=(pos.coreValue||'')+'。'+(activity.publication?.state==='draft'?'请核对拟定的日期和地点，确认发布后即可报名。':'您可在活动台查看本场人员名单和现场安排。');
      reply.textContent='';
      for(const part of window.SaigDialog.parts(window.MoyiDisplay.text((intro+detail).replace(/。+/g,'。')),'zh')){
        reply.append(part);
        if(document.body.classList.contains('saig-mode-simple'))voice.say(part,'zh','',turn);
        await new Promise(done=>setTimeout(done,24));
      }
      reply.classList.remove('typing');
      renderResultCard(block,activity,null,inspecting?'本场进展':'活动草稿');
      refreshLiveContext();
    } catch(err) {
      reply.className='saig-error-card';
      reply.textContent=window.MoyiDisplay.text(err.message || '活动暂时无法保存，请稍后再试。');
      if(!textareaEl.value)textareaEl.value=rawInput;
    } finally {
      voice.finish(turn);
      isBusy=false;sendBtnEl.disabled=false;
      if(!textareaEl.value)clearAttachment();
    }
  }

  function clearAttachment() {
    attachedFile = null;
    if (filePillEl) filePillEl.hidden = true;
    if (fileInputEl) fileInputEl.value = '';
  }

  async function attachLocalFile(file) {
    if (!file) return;
    const okExt = /\.(txt|md|markdown|text)$/i.test(file.name) || file.type.startsWith('text/');
    if (!okExt) {
      showNotice('请拖入或选择 .txt / .md 纯文本活动需求文件（纯本地解析，不上传外网）。');
      return;
    }
    if (file.size > 256 * 1024) {
      showNotice('需求文件请控制在 256KB 以内。');
      return;
    }
    const content = await file.text();
    attachedFile = { name: file.name, size: file.size, content };
    if (fileLabelEl && filePillEl) {
      setIconLabel(fileLabelEl, 'file', `${file.name}（${Math.max(1, Math.round(file.size / 1024))} KB）`);
      filePillEl.hidden = false;
    }
    showNotice(`已读取本地需求文档「${file.name}」，点击右侧发送即可直接生成完整策划与报名方案。`);
  }

  async function jumpToProWorkbench(activityId, tabName) {
    if (activityId) {
      await selectExistingInProWorkbench(activityId);
    }
    setMode('pro');
    const targetTab = tabName || 'plan';
    const tabBtn = document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);
    if (tabBtn) tabBtn.click();
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' });
  }

  function buildUI() {
    // 1. 顶部模式切换胶囊（直接挂载在 body 下）
    modeBarEl = document.createElement('div');
    modeBarEl.className = 'saig-mode-bar';
    modeBarEl.setAttribute('role', 'navigation');
    modeBarEl.setAttribute('aria-label', '双视图模式切换');

    simpleBtnEl = document.createElement('button');
    simpleBtnEl.type = 'button';
    simpleBtnEl.className = 'saig-mode-btn';
    simpleBtnEl.dataset.mode = 'simple';
    setIconLabel(simpleBtnEl, 'chat', '对话策划');

    proBtnEl = document.createElement('button');
    proBtnEl.type = 'button';
    proBtnEl.className = 'saig-mode-btn';
    proBtnEl.dataset.mode = 'pro';
    setIconLabel(proBtnEl, 'layout', '活动台');

    modeBarEl.append(simpleBtnEl, proBtnEl);
    document.body.appendChild(modeBarEl);

    // 2. 极简对话舞台（直接挂载在 body 下）
    shellEl = document.createElement('section');
    shellEl.className = 'saig-simple-shell';
    shellEl.setAttribute('aria-label', '对话策划界面');

    const stage = document.createElement('div');
    stage.className = 'saig-simple-stage';

    const welcomeCard = document.createElement('div');
    welcomeCard.className = 'saig-welcome-card';
    welcomeCard.innerHTML = `
      <div class="saig-welcome-head">
        <img class="saig-brand-seal codex-brand-icon" src="./art/brand-logo.png" alt="">
        <div>
          <div class="saig-welcome-eyebrow">江岸区墨以文化 · 活动策划与报名助手</div>
          <h1 class="saig-welcome-title">今天想办一场什么活动？</h1>
          <p class="saig-welcome-sub">说出时间、地点、人数与风格，策划案、文案、海报与报名表同步起草，确认发布后开放报名。</p>
        </div>
      </div>
      <div class="saig-quick-row">
        <div class="saig-quick-label">从主题开始</div>
        <div class="saig-chips">
          ${PRESET_CHIPS.map((c, idx) => `<button type="button" class="saig-chip" data-chip-idx="${idx}">${svgIcon(c.icon)}<span>${escapeHtml(c.label)}</span></button>`).join('')}
        </div>
      </div>
      <div class="saig-status-strip">
        <span class="saig-status-pill" id="saigSimpleStatusCount">正在读取活动簿…</span>
        <span class="saig-status-pill saig-status-pill-red">${svgIcon('shield')}报名信息只用于本活动</span>
      </div>
    `;

    chatFeedEl = document.createElement('div');
    chatFeedEl.className = 'saig-chat-feed';
    chatFeedEl.setAttribute('aria-live', 'polite');

    const composerWrap = document.createElement('div');
    composerWrap.className = 'saig-composer-wrap';

    composerCardEl = document.createElement('div');
    composerCardEl.className = 'saig-composer-card';

    const dropHint = document.createElement('div');
    dropHint.className = 'saig-drop-hint';
    dropHint.textContent = '松开鼠标即可导入本地 .txt / .md 活动需求文档';

    filePillEl = document.createElement('div');
    filePillEl.className = 'saig-file-pill';
    filePillEl.hidden = true;
    fileLabelEl = document.createElement('span');
    const fileRemoveBtn = document.createElement('button');
    fileRemoveBtn.type = 'button';
    fileRemoveBtn.className = 'saig-file-remove';
    fileRemoveBtn.setAttribute('aria-label', '移除已选文档');
    fileRemoveBtn.innerHTML = svgIcon('x');
    filePillEl.append(fileLabelEl, fileRemoveBtn);

    noticeEl = document.createElement('div');
    noticeEl.className = 'saig-composer-notice';
    noticeEl.hidden = true;

    textareaEl = document.createElement('textarea');
    textareaEl.className = 'saig-textarea';
    textareaEl.rows = 2;
    textareaEl.placeholder = '例如：这周日在巴公房子门口办一场20人的冬日老照片沙龙，预算内要有打卡和小红书文案';
    textareaEl.setAttribute('aria-label', '描述你的活动想法，Enter 发送，Shift+Enter 换行');

    fileInputEl = document.createElement('input');
    fileInputEl.type = 'file';
    fileInputEl.className = 'saig-file-input';
    fileInputEl.accept = '.txt,.md,.markdown,.text,text/plain,text/markdown';
    fileInputEl.hidden = true;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'saig-composer-actions';

    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'saig-composer-tools';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'saig-btn saig-btn-sm';
    setIconLabel(fileBtn, 'clip', '导入 .txt / .md');

    voiceBtnEl = document.createElement('button');
    voiceBtnEl.type = 'button';
    voiceBtnEl.className = 'saig-btn saig-btn-sm saig-btn-voice';
    setIconLabel(voiceBtnEl, 'mic', '语音输入');

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'saig-btn saig-btn-sm';
    setIconLabel(clearBtnEl, 'trash', '清空对话');

    toolsGroup.append(fileBtn, voiceBtnEl, clearBtnEl);

    sendBtnEl = document.createElement('button');
    sendBtnEl.type = 'button';
    sendBtnEl.className = 'saig-btn saig-btn-primary';
    sendBtnEl.innerHTML = `<span>生成活动草稿</span>${svgIcon('arrowUp')}`;

    actionsRow.append(toolsGroup, sendBtnEl);
    composerCardEl.append(dropHint, filePillEl, noticeEl, textareaEl, fileInputEl, actionsRow);
    composerWrap.appendChild(composerCardEl);

    stage.append(welcomeCard, chatFeedEl, composerWrap);
    shellEl.appendChild(stage);
    document.body.appendChild(shellEl);

    statusCountEl = document.getElementById('saigSimpleStatusCount');

    // 事件绑定（全部使用 addEventListener，严禁内联 onclick）
    simpleBtnEl.addEventListener('click', () => setMode('simple'));
    proBtnEl.addEventListener('click', () => setMode('pro'));

    welcomeCard.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-chip-idx]');
      if (!chip) return;
      const item = PRESET_CHIPS[Number(chip.dataset.chipIdx)];
      if (!item) return;
      textareaEl.value = item.prompt;
      handleBossSubmit(item.prompt, attachedFile);
      textareaEl.value = '';
    });

    fileBtn.addEventListener('click', () => fileInputEl.click());
    fileInputEl.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) attachLocalFile(file);
    });
    fileRemoveBtn.addEventListener('click', () => {
      clearAttachment();
      showNotice('');
    });

    voiceBtnEl.hidden=true;
    voice=window.makeStudioVoice(textareaEl,toolsGroup,()=>sendBtnEl.click());

    clearBtnEl.addEventListener('click', () => {
      if(isBusy)return;
      voice.hangup();voice.stop();chatFeedEl.replaceChildren();
      copyStore.clear();
      clearAttachment();
      showNotice('');
    });

    const submitNow = () => {
      const val = textareaEl.value;
      if (!val.trim() && !attachedFile) {
        showNotice('请输入活动想法，或点击上方活动主题 / 拖入 .txt 或 .md 需求文档。');
        return;
      }
      textareaEl.value = '';
      handleBossSubmit(val, attachedFile);
    };

    sendBtnEl.addEventListener('click', submitNow);
    textareaEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitNow();
      }
    });

    // 拖放支持
    ['dragenter', 'dragover'].forEach((ev) => {
      composerCardEl.addEventListener(ev, (e) => {
        e.preventDefault();
        composerCardEl.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      composerCardEl.addEventListener(ev, (e) => {
        e.preventDefault();
        composerCardEl.classList.remove('is-dragover');
      });
    });
    composerCardEl.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) attachLocalFile(file);
    });

    // 对话区结果卡按钮事件委托
    chatFeedEl.addEventListener('click', async (e) => {
      const tabBtn = e.target.closest('[data-copy-tab]');
      if (tabBtn) {
        const box = tabBtn.closest('.saig-quad-box');
        const target = tabBtn.dataset.copyTab;
        if (box) {
          box.querySelectorAll('[data-copy-tab]').forEach((b) => {
            b.classList.toggle('is-active', b.dataset.copyTab === target);
          });
          box.querySelectorAll('[data-copy-panel]').forEach((p) => {
            p.classList.toggle('is-active', p.dataset.copyPanel === target);
          });
        }
        return;
      }

      const copyBtn = e.target.closest('[data-copy-key]');
      if (copyBtn) {
        const content = copyStore.get(copyBtn.dataset.copyKey) || '';
        try {
          await navigator.clipboard.writeText(content);
          flashButtonText(copyBtn, '已复制');
        } catch {
          flashButtonText(copyBtn, '请手动复制');
        }
        return;
      }

      const proBtn = e.target.closest('[data-open-pro]');
      if (proBtn) {
        await jumpToProWorkbench(proBtn.dataset.openPro, proBtn.dataset.proTab);
      }
    });
  }

  function init() {
    buildUI();
    setMode('pro');
    refreshLiveContext();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
