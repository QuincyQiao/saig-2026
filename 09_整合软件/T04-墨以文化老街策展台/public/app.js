/* 墨以文化 · 汉口老街数字策展与文创工坊 —— 前端
 * 一镜到底：01 史料导览 → 02 文创工坊 → 03 合规自查 → 04 活动核销
 * 所有请求均相对当前房间路径，并显式携带 X-T04-Role。
 */
(function () {
  'use strict';

  // 网关房间路径缺尾斜杠时补齐，保证相对路径落在当前房间
  if (/\/~[A-Za-z0-9_-]+$/.test(location.pathname)) {
    location.replace(location.pathname + '/' + location.search + location.hash);
    return;
  }

  const params = new URLSearchParams(location.search);
  const ROLE = params.get('role') === 'visitor' ? 'visitor' : 'curator';
  const EMBED = params.get('embed') === '1';
  // 取 HTML 内联图标表的命名空间，避免在脚本里写死任何 URL
  const SVGNS = document.querySelector('svg.sprite').namespaceURI;

  // ---------------------------------------------------------------- 工具
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const rel = p => new URL('./' + String(p).replace(/^\.?\//, ''), location.href);
  const roomBase = () => new URL('./', location.href);
  const pad2 = n => String(n).padStart(2, '0');

  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k === 'tap' && typeof v === 'function') el.addEventListener('click', v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(k => add(el, k)); return; }
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  function icon(name, cls) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(SVGNS, 'use');
    u.setAttribute('href', '#i-' + name);
    s.append(u);
    return s;
  }
  const clear = el => { el.replaceChildren(); return el; };
  const L = (o, lang) => (o && (o[lang] || o.zh)) || '';
  function debounce(fn, ms) {
    let t;
    return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(null, a), ms); };
  }
  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function fmtBytes(n) {
    if (!Number.isFinite(n)) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }
  function mask(contact) {
    const c = String(contact || '').trim();
    if (!c) return '—';
    if (/@/.test(c)) { const [u, d] = c.split('@'); return (u[0] || '') + '***@' + d; }
    const digits = c.replace(/\D/g, '');
    if (digits.length >= 7) return digits.slice(0, 3) + '****' + digits.slice(-4);
    return c[0] + '***';
  }
  function busy(btn, on) {
    if (!btn) return;
    btn.classList.toggle('busy', on);
    btn.disabled = on;
  }
  let toastTimer;
  function toast(msg, kind) {
    const t = $('#toast');
    t.textContent = cleanText(msg);
    t.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast' + (kind ? ' ' + kind : ''); }, 2600);
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 回退 */ }
    const ta = h('textarea', { class: 'sr', readonly: true });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  const isLocalHost = () => /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname);
  const byteLen = s => new TextEncoder().encode(s).length;
  function qrSrc(text) {
    // Preserve the existing short-code endpoint. Long room URLs stay on this device.
    if (byteLen(text)>213) {
      const svg=window.SAIG_QR_SVG(text,{border:4});
      return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    }
    const u=rel('api/qr');
    u.searchParams.set('text',text);
    return u.href;
  }

  // ---------------------------------------------------------------- 接口
  async function api(path, opts) {
    const o = opts || {};
    const headers = { 'X-T04-Role': ROLE, ...o.headers };
    const init = { method: o.method || 'GET', headers, cache: 'no-store' };
    if (o.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.body); }
    let res;
    try { res = await fetch(rel(path), init); } catch (e) { throw new Error('网络连接中断，请稍后重试'); }
    if (o.raw) {
      if (!res.ok) {
        let msg = '请求失败（' + res.status + '）';
        try { const d = await res.json(); if (d && d.error) msg = d.error; } catch (e) { /* 非 JSON */ }
        throw new Error(msg);
      }
      return res;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.error) || '服务暂不可用（' + res.status + '）');
      err.status = res.status;
      throw err;
    }
    return data;
  }
  const post = (path, body) => api(path, { method: 'POST', body: body || {} });

  // A retry keeps its operation key. Confirmations never carry over to different content.
  const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const retries = new Map();
  function review(detail) {
    const dlg = $('#review-dialog');
    if (dlg.open) return Promise.resolve(false);
    dlg.returnValue = '';
    $('#review-detail').textContent = detail;
    return new Promise(resolve => {
      dlg.addEventListener('close', () => resolve(dlg.returnValue === 'approve'), {once:true});
      dlg.showModal();
    });
  }
  async function command(path, body, detail, key) {
    const signature = path + JSON.stringify(body);
    const token = key || retries.get(signature) || nonce();
    const headers = {'Idempotency-Key':token};
    const perform = () => api(path, {method:'POST', headers, body});
    try {
      let data = await perform();
      if (data.pending) {
        if (!await review(detail || '请确认这次操作。')) throw new Error('已暂停，未执行此操作');
        headers['X-Approval-Id'] = data.approvalId;
        data = await perform();
        if (data.pending) throw new Error('审批已变更，请重新核对');
      }
      retries.delete(signature);
      return data;
    } catch(err) {
      if (!err.status && err.message.includes('网络')) retries.set(signature,token);
      else retries.delete(signature);
      throw err;
    }
  }
  async function refreshCatalog(buildingId) {
    try {
      const {buildings, meta} = await api('api/heritage/buildings');
      S.meta = meta;
      S.buildings = buildings;
      S.byId = new Map(buildings.map(b => [b.id,b]));
      if (ROLE === 'visitor') {
        if (Visitor.bId===buildingId) {window.T04Voice.stop(); clear($('#v-answer')); Visitor.renderGuide();}
      } else {
        Act1.renderList();
        if (S.bId===buildingId) {S.guideRef=null;guideFocus.delete(Act1.dialog);window.T04Voice.stop(); clear($('#qa-answer')); Act1.renderStage();}
      }
    } catch(e){toast(e.message,'bad');}
  }
  async function openEditor() {
    const dialog=$('#edition-dialog'), target=S.bId, site=B(target);
    const root=clear($('#edition-body'));
    $('#edition-title').textContent = L(site.name,'zh')+' · 双语导览';
    dialog.showModal();
    root.textContent='读取馆藏摘录…';
    try {
      let entry=await api('api/heritage/editor?buildingId='+encodeURIComponent(target));
      if(!dialog.open)return;
      clear(root);
      let selected = [...(entry.draft?.keys || entry.published?.keys || entry.passages.slice(0,1).map(r=>r.key))];
      const list=h('div',{class:'edition-list'});
      const preview=h('div',{class:'edition-preview'});
      const status=h('p',{class:'edition-status',role:'status'});
      const agree=h('input',{type:'checkbox',id:'edition-confirm'});
      const save=h('button',{class:'btn btn-quiet',id:'edition-save',type:'button'},'保存草稿');
      const publish=h('button',{class:'btn btn-primary',id:'edition-publish',type:'button'},'发布并打样',icon('arrow'));
      const update=()=>{
        const rows=selected.map(k=>entry.passages.find(p=>p.key===k)).filter(Boolean);
        const compose=lang=>[...new Set(rows.map(r=>r[lang]))].join(lang==='en'?' ':'\n');
        clear(preview).append(h('span',{class:'kicker'},'导览预览 · '+rows.length+' 条出处'),h('p',null,compose('zh')||'请在上方选择一条或多条双语摘录'),h('p',{lang:'en'},compose('en')));
        save.disabled=!rows.length;
        publish.disabled=!agree.checked||!rows.length;
        list.querySelectorAll('input').forEach(box=>{
          const i=selected.indexOf(box.value);
          box.nextElementSibling.textContent=i===-1?'—':pad2(i+1);
        });
      };
      for (const p of entry.passages) {
        const pick=h('input',{type:'checkbox',value:p.key,checked:selected.includes(p.key)});
        pick.addEventListener('change',()=>{
          selected=selected.filter(x=>x!==p.key);
          if(pick.checked)selected.push(p.key);
          agree.checked=false;
          status.textContent='草稿有改动';
          update();
        });
        list.append(h('label',{class:'edition-row'},pick,h('span',{class:'edition-rank'}),h('span',null,h('strong',null,p.label),h('span',null,p.zh),h('span',{lang:'en'},p.en))));
      }
      root.append(h('p',{class:'sec-note'},'按勾选顺序编排讲解，取消后再选可移至末尾。中英文引用同一份馆藏。'),list,preview,
        h('label',{class:'check-line'},agree,'我已核对双语摘录和出处，确认向游客发布'),status,
        h('div',{class:'sheet-foot'},save,publish));
      status.textContent=entry.draft?'已恢复未发布的草稿':entry.published?'当前第 '+entry.published.version+' 版':'当前为馆藏原版';
      const persist=async()=>{
        if(entry.draft && JSON.stringify(selected)===JSON.stringify(entry.draft.keys))return;
        entry=await command('api/heritage/draft',{buildingId:target,keys:selected,previousId:entry.draft?.id||entry.published?.id||null});
        status.textContent='草稿已保存，游客仍看原版';
      };
      save.addEventListener('click',async()=>{
        busy(save,true);
        try{ await persist(); }catch(e){status.textContent=e.message;}finally{busy(save,false);update();}
      });
      agree.addEventListener('change',update);
      publish.addEventListener('click',async()=>{
        if(!agree.checked||!selected.length)return;
        busy(publish,true);
        root.querySelectorAll('input,button').forEach(b=>b.disabled=true);
        try {
          await persist();
          const r=await command('api/heritage/publish',{buildingId:target,draftId:entry.draft.id,confirmed:true});
          dialog.close();
          S.bId=target;
          await refreshCatalog(target);
          toast('第 '+r.published.version+' 版已发布，正在准备实物效果预览','ok');
          if(S.bId===target) Act2.enterFromBuilding(true);
        }catch(e){status.textContent=e.message;}
        finally{busy(publish,false);root.querySelectorAll('input,button').forEach(b=>b.disabled=false);update();}
      });
      update();
    }catch(e){root.textContent=e.message;}
  }


  const blobCache = new Map();
  function blobUrl(path) {
    if (blobCache.has(path)) return blobCache.get(path);
    const p = api(path, { raw: true }).then(r => r.blob()).then(b => URL.createObjectURL(b));
    blobCache.set(path, p);
    p.catch(() => blobCache.delete(path));
    return p;
  }
  async function download(path, name, btn) {
    busy(btn, true);
    try {
      const res = await api(path, { raw: true });
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const m = /filename="([^"]+)"/.exec(cd);
      const a = h('a', { href: URL.createObjectURL(blob), download: name || (m && m[1]) || 'moyi-download' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('已下载 ' + a.download, 'ok');
    } catch (e) {
      toast(e.message, 'bad');
    } finally {
      busy(btn, false);
    }
  }
  const safeName = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').slice(0, 40);

  // ---------------------------------------------------------------- 词表
  const cleanText = window.MoyiDisplay.text;
  const CAT = {
    custom: {zh: '自编展签', en: 'Exhibits'},
    lifen: { zh: '里分', en: 'Lilong' },
    industrial: { zh: '工业遗存', en: 'Industrial' },
    museum: { zh: '博物馆', en: 'Museum' },
    red: { zh: '红色记忆', en: 'Revolutionary' }
  };
  const CODE = {
    COMPLIANT_PASS: { t: '两项标识齐全', c: 'b-pass', i: 'check', color: '#234B45' },
    ORIGINAL_VERIFIED: { t: '原创待核源', c: 'b-orig', i: 'eye', color: '#6E8F86' },
    LABEL_REQUIRED: { t: '待补标', c: 'b-label', i: 'alert', color: '#9A5B13' },
    HIGH_RISK_BLOCKED: { t: '高风险拦截', c: 'b-block', i: 'x', color: '#9E3B2E' }
  };
  const VARIANT = { line: '线稿版画', flat: '扁平几何', seal: '纹样印章' };
  const DEFAULT_PRODUCTS = [
    { id: 'postcard', name: '明信片', widthMm: 148, heightMm: 100, bleedMm: 3, fullWidthMm: 154, fullHeightMm: 106 },
    { id: 'tote', name: '帆布袋', widthMm: 340, heightMm: 380, bleedMm: 5, fullWidthMm: 350, fullHeightMm: 390 },
    { id: 'magnet', name: '冰箱贴', widthMm: 70, heightMm: 50, bleedMm: 3, fullWidthMm: 76, fullHeightMm: 56 }
  ];
  const PLACEMENTS = { PNG: ['iTXt', 'tEXt', 'zTXt'], JPEG: ['COM', 'APP1'], SVG: ['metadata'] };
  const FIELDS7 = ['Label', 'ContentProducer', 'ProduceID', 'ReservedCode1', 'ContentPropagator', 'PropagateID', 'ReservedCode2'];
  const RISK = { LOW: '低', MEDIUM: '中', HIGH: '高' };

  const T = {
    zh: {
      year: '建造年代', address: '地址', hours: '开放时间', price: '门票', metro: '交通', duration: '建议游览',
      builder: '营建', architect: '设计', nearby: '步行可达', sources: n => `已核验史料出处（${n} 条）`,
      checked: '核验', page: p => `第 ${p} 页`, ask: '向这栋建筑提问', askTitle: '问问这栋建筑',
      listen: '聆听双语语音故事', stopListen: '停止讲述', story: '本栋故事',
      verified: n => `已核验 · ${n} 条出处`, guard: '史实边界守卫 · 暂无确切资料',
      guardWhy: { not_in_verified_archive: '已核验档案库未收录此项细节，不作推测。' },
      read: '朗读', stop: '停止', q: '问', scope: '核验范围',
      ref: '街景参考，非本建筑实景', photo: '实景',
      tabGuide: '老街语音导览', tabEvent: '活动报名 · 我的核销票',
      evKicker: '江岸老街文化活动', seats: '余位', of: '共', full: '名额已满',
      nick: '昵称', contact: '联系方式（选填）', consent: '已知悉：报名信息仅用于本活动的签到核验与行前提醒',
      submit: '提交报名', ticket: '电子入场核销凭证', pending: '待核销', done: '已核销入场',
      notes: '策展方行前提醒', forget: '更换凭证', localOnly: '凭证仅保存在本机',
      more: '更多老街活动', none: '暂无进行中的活动', back: '切换策展工作台',
      synced: n => `已同步策展台：${n}`, checkedIn: '已核销入场，欢迎来到老街', registered: '报名成功，凭证已保存在本机'
    },
    en: {
      year: 'Built', address: 'Address', hours: 'Hours', price: 'Admission', metro: 'Getting there', duration: 'Visit time',
      builder: 'Builder', architect: 'Architect', nearby: 'Nearby', sources: n => `Verified sources (${n})`,
      checked: 'checked', page: p => `p. ${p}`, ask: 'Ask about this building', askTitle: 'Ask this building',
      listen: 'Listen to the story', stopListen: 'Stop narration', story: 'Story',
      verified: n => `Verified · ${n} source${n === 1 ? '' : 's'}`, guard: 'Fact guard · No verified record',
      guardWhy: { not_in_verified_archive: 'The verified archive does not record this detail. No guessing.' },
      read: 'Read aloud', stop: 'Stop', q: 'Q', scope: 'Checked',
      ref: 'Street reference, not this building', photo: 'Photo',
      tabGuide: 'Audio guide', tabEvent: 'Events & my ticket',
      evKicker: 'Old-street culture event', seats: 'Seats left', of: 'of', full: 'Fully booked',
      nick: 'Nickname', contact: 'Contact (optional)', consent: 'I understand my details are used only for check-in and reminders for this event',
      submit: 'Register', ticket: 'Admission ticket', pending: 'Not checked in', done: 'Checked in',
      notes: 'Reminders from the curator', forget: 'Use another ticket', localOnly: 'Ticket stored on this device only',
      more: 'More events', none: 'No events at the moment', back: 'Curator desk',
      synced: n => `Synced: ${n}`, checkedIn: 'Checked in. Welcome to the old street', registered: 'Registered. Ticket saved on this device'
    }
  };

  // ---------------------------------------------------------------- 共享状态
  const S = {
    buildings: [], byId: new Map(), meta: null, ws: null,
    lang: 'zh', bId: null, cat: 'all',
    projects: [], project: null, variant: 'line', product: 'postcard',
    ledger: [], asset: null, sample: null, batch: null, batchFilter: 'all',
    activities: [], aId: null, tab: 'plan', act: 1, view: 'curator',
    judges: new Map(), summary: null
  };
  const B = id => S.byId.get(id);
  const bName = (id, lang) => { const b = B(id); return b ? L(b.name, lang || 'zh') : (id || ''); };

  // ---------------------------------------------------------------- 语音条
  function printColours(palette) {
    const card=h('div',{class:'print-swatches'});
    for (const colour of palette) {
      const nums=colour.match(/[0-9a-f]{2}/gi)?.map(n=>parseInt(n,16)/255);
      if(nums?.length!==3) continue;
      const max=Math.max(...nums);
      const cmyk=[...nums.map(c=>max?1-c/max:0),1-max].map(n=>Math.round(100*n));
      const dot=h('i',{class:'swatch'}); dot.style.background=colour;
      card.append(h('span',{class:'num'},dot,colour.toUpperCase()+' · '+cmyk.join(' / ')));
    }
    card.append(h('small',{class:'ref-date'},'CMYK 估算值（%）· 未指定 ICC，印前请按印厂配置校色'));
    return card;
  }
  function voiceBar(root, cfg) {
    clear(root);
    const lang = () => (cfg.lang ? cfg.lang() : 'zh');
    const play = h('button', { type: 'button', class: 'vb-btn play', 'aria-label': '播放' }, icon('play'));
    const pause = h('button', { type: 'button', class: 'vb-btn', 'aria-label': '暂停', disabled: true }, icon('pause'));
    const stop = h('button', { type: 'button', class: 'vb-btn', 'aria-label': '停止', disabled: true }, icon('stop'));
    const label = h('span', { class: 'vb-label' });
    const wave = h('span',{class:'story-clock num'});
    // Local narration corpus: 384 characters / 86.616 s, 218 words / 87.72 s.
    let elapsed=0,start=0,last=0,clock=null;
    const timing=s=>{
      const txt=cfg.payload()?.text||'';
      const english=lang()==='en';
      const units=english?txt.trim().split(/\s+/).length:txt.replace(/[^\p{L}\d]/gu,'').length;
      const total=Math.max(1,Math.round(units/(english?2.485:4.433)/s.rate));
      const time=n=>Math.floor(n/60)+':'+pad2(Math.floor(n%60));
      const mine=s.owner===cfg.owner&&s.speaking;
      if (!mine) { elapsed=0;start=0; }
      else if (!s.paused && !start) start=performance.now();
      else if (s.paused && start) {elapsed+=(performance.now()-start)/1000;start=0;}
      last = Math.floor(elapsed+(start?(performance.now()-start)/1000:0));
      wave.textContent=(mine?time(last)+' / ':'')+(english?'≈ ':'约 ')+time(total);
      wave.title=english?'Estimated from the narration archive at the selected speed':'依据馆藏录音语速估算，播放时显示实际进度';
      if (clock) clearTimeout(clock);
      if (mine&&!s.paused) clock=setTimeout(()=>timing(window.T04Voice.state()),500);
    };
    root.timeStory=()=>timing(window.T04Voice.state());
    const rates = h('div', { class: 'seg seg-sm vb-rate', role: 'group', 'aria-label': '语速' });
    [0.85, 1, 1.2].forEach(r => rates.append(h('button', { type: 'button', 'data-rate': r, 'aria-pressed': String(window.T04Voice ? window.T04Voice.state().rate === r : r === 1) }, (r === 1 ? '1.0' : String(r)) + '×')));
    const provider = h('span', { class: 'vb-provider' });
    const caption = h('p', { class: 'vb-caption' });
    if (cfg.showPlay !== false) root.append(play);
    root.append(pause, stop);
    if (cfg.label) root.append(label);
    root.append(wave, rates, provider, caption);

    const V = window.T04Voice;
    if (!V) { root.classList.add('off'); play.disabled = true; return; }
    play.addEventListener('click', () => {
      const s = V.state();
      if (s.speaking && s.owner === cfg.owner) { if (s.paused) V.togglePause(); return; }
      Act1.dialog?.hangup();
      V.speak(Object.assign({ owner: cfg.owner }, cfg.payload()));
    });
    pause.addEventListener('click', () => V.togglePause());
    stop.addEventListener('click', () => V.stop());
    rates.addEventListener('click', e => {
      const b = e.target.closest('button[data-rate]');
      if (!b) return;
      V.setRate(Number(b.dataset.rate));
    });
    function sync(s) {
      const mine = s.speaking && s.owner === cfg.owner;
      timing(s);
      root.classList.toggle('on', mine);
      root.classList.toggle('paused', mine && s.paused);
      pause.disabled = !mine;
      stop.disabled = !mine;
      pause.replaceChildren(icon(mine && s.paused ? 'play' : 'pause'));
      pause.setAttribute('aria-label', mine && s.paused ? '继续' : '暂停');
      provider.textContent = mine ? V.providerLabel(s.provider, lang()) : '';
      caption.textContent = mine ? s.caption : '';
      label.textContent = cfg.label ? cfg.label() : '';
      $$('button[data-rate]', rates).forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === s.rate)));
      if (cfg.onSync) cfg.onSync(mine, s);
    }
    V.onChange(sync);
    sync(V.state());
  }

  // ---------------------------------------------------------------- 建筑志通用渲染
  function reference(b,field) {
    const refs=b.sources;
    if (b.custom) return Math.max(0,refs.findIndex(r=>r.factSummary?.includes(b[field]?.zh)));
    const id=b[field]?.ref;
    if (id) return refs.findIndex(s=>s.id===id);
    if (field==='year' && b.yearNum) {
      const idx=refs.findIndex(s=>s.factSummary?.includes(String(b.yearNum)));
      if (idx>=0) return idx;
    }
    if (field==='duration') return refs.findIndex(s=>s.page===185);
    return 0;
  }
  function sourceButton(prefix,i,lang) {
    return h('button',{type:'button',class:'ref-note num','aria-label':(lang==='en'?'See source ':'查看出处 ')+(i+1),tap:()=>{
      const panel=$('#'+prefix+'-sources');
      panel.open=true;
      const ref=$('#'+prefix+'-ref-'+i);
      if (!ref) return;
      if (ref.hidden) panel.querySelector('.more-sources')?.click();
      ref.focus({preventScroll:true});
      ref.scrollIntoView({block:'center'});
    }},'['+(i+1)+']');
  }
  function renderFacts(dl,b,lang,onNear) {
    const t=T[lang], en=lang==='en', prefix=dl.id[0];
    clear(dl);
    function row(field,k,v,wide=false) {
      if (!v) return;
      const i=reference(b,field), source=b.sources[i];
      const date=['price','hours','metro','address'].includes(field) && source?.checkedAt;
      dl.append(h('div',{class:wide?'wide':null}, h('dt',null,k), h('dd',{class:b[field]?.raw===null?'null':null},
        v,source?sourceButton(prefix,i,lang):null,date?h('small',{class:'ref-date num'},(en?'Checked ':'核验于 ')+date):null)));
    }
    for (const field of ['year','address','hours','price','duration','builder','architect','metro']) {
      if (b[field]) row(field,t[field],L(b[field],lang),['builder','architect','metro'].includes(field));
    }
    if (b.nearby?.length) {
      const dd=h('span',{class:'near-strip'});
      for (const n of b.nearby) {
        const other=B(n.id);
        if (other) dd.append(h('button',{type:'button',class:'near-link',tap:()=>onNear(n.id)},L(other.name,lang),
          h('span',{class:'muted num'},' '+n.distanceM+'\u00a0m')));
      }
      row('nearby',en?'Straight line':'附近 · 直线',dd,true);
    }
  }
  function renderSources(list,title,b,lang) {
    const t=T[lang],src=b.sources||[], prefix=list.id[0], en=lang==='en';
    title.textContent=t.sources(src.length);
    clear(list);
    list.parentElement.querySelector('.more-sources')?.remove();
    const lead=$('#'+prefix+'-summary');
    const indexes=b.edition?.sourceIndexes || src.map((_,i)=>i).filter(i=>src[i].id!=='G-14'&&src[i].page!==185);
    const refs=h('span',{class:'summary-note'});
    for (const i of indexes) refs.append(sourceButton(prefix,i,lang));
    const dates=[...new Set(indexes.map(i=>src[i]?.checkedAt).filter(Boolean))].sort();
    if(dates.length) refs.append(h('small',{class:'ref-date num'},(en?'Checked ':'摘录核验于 ')+dates.join(' · ')));
    lead.append(refs);
    src.forEach((s,i)=>{
      const meta=[s.checkedAt&&t.checked+' '+s.checkedAt,s.page&&!/PDF第/.test(s.label||'')&&t.page(s.page)].filter(Boolean);
      list.append(h('li',{id:prefix+'-ref-'+i,tabindex:'-1',hidden:i>1},
        h('span',{class:'src-tag'},'['+(i+1)+']'),
        h('span',{class:'src-doc'},sourceTitle(s,en)),
        h('span',{class:'src-fact'},en?(s.factSummaryEn||s.factSummary):s.factSummary),
        h('span',{class:'src-meta num'},meta.join(' · '))));
    });
    if (src.length>2) {
      const more=h('button',{type:'button',class:'btn btn-text more-sources','aria-expanded':'false'},
        en?'Show all sources':'展开其余 '+(src.length-2)+' 条出处');
      more.onclick=()=>{
        const expand=more.getAttribute('aria-expanded')==='false';
        more.setAttribute('aria-expanded',String(expand));
        Array.from(list.children).slice(2).forEach(item=>item.hidden=!expand);
        more.textContent=expand?(en?'Show fewer':'收起更多出处'):(en?'Show all sources':'展开其余 '+(src.length-2)+' 条出处');
      };
      list.after(more);
    }
  }
  function sourceTitle(s,en) {
    return String(s.label||s.doc||'').replace(/^(.+?)\s*·\s*PDF第(\d+)页$/,(_,name,page)=>
      en?'Wuhan Tourism Handbook 2026, p. '+page:'《'+name+'》第 '+page+' 页');
  }
  function figCaption(cap,site,lang) {
    cap.textContent=lang==='en'?'AI-assisted illustration · Not a photograph':'AI辅助生成示意 · 非实景';
    cap.hidden=!site.image;
  }
  function storyPayload(b, lang) {
    const name = L(b.name, lang), summary = L(b.summary, lang).trim();
    const text = summary.startsWith(name) ? summary : name + (lang === 'en' ? '. ' : '。') + summary;
    return { text, lang, clips: (b.audio && b.audio[lang]) || [] };
  }

  // 回答：出处编号渲染为标签，未收录走史实边界守卫
  function guidedConversation(input, send, language) {
    const V=window.T04Voice;
    return window.SaigDialog.bind({input,send,lang:language,stop:()=>V.stop(),
      speak:(text,lang,owner)=>new Promise(resolve=>{
        let started=false;
        const end=()=>{ off(); resolve(); };
        const off=V.onChange(s=>{
          if (s.owner===owner && s.speaking) started=true;
          else if (started) end();
        });
        V.speak({text,lang,owner}).then(()=>{if (!started) end();},end);
      })
    });
  }
  function withoutRefs(txt) {
    return String(txt ?? '').replace(/\[(?:SRC|CMS|G)-[^\]]+\]/g,'').replace(/[ \t]+/g,' ').trim();
  }
  const recentQuestions = new Map();
  // Only the current page's guide keeps a focus. Never replay another visitor's log.
  const guideFocus = new WeakMap();
  async function askArchive(dialog,slot,question,buildingId,lang,owner) {
    const d=window.SaigDialog, turn=dialog.begin();
    const key=JSON.stringify([buildingId,lang,question.trim().toLowerCase()]);
    const check=()=>dialog.current(turn) && (ROLE==='visitor' ? Visitor.bId===buildingId && Visitor.lang===lang : S.bId===buildingId && S.lang===lang);
    try {
      const response=await api('api/heritage/ask',{method:'POST',headers:{Accept:d.channel},raw:true,
        body:{question,buildingId,lang,context:guideFocus.get(dialog),repeat:recentQuestions.get(key)||0}});
      const preview=h('p',{class:'answer-text'});
      let started=false;
      const result=await d.receive(response,(text,language)=>{
        if (!check()) return;
        const sentence=withoutRefs(text);
        if (!sentence) return;
        if (!started) {clear(slot).append(h('div',{class:'answer'},preview));started=true;}
        preview.append(sentence+(language==='en'?' ':''));
        dialog.say(sentence,language,owner,turn);
      });
      if (!check()) return;
      guideFocus.set(dialog,result.context||null);
      if (recentQuestions.size>80) recentQuestions.clear();
      recentQuestions.set(key,(recentQuestions.get(key)||0)+1);
      if (!started) for(const s of d.parts(withoutRefs(result.answer),lang)) dialog.say(s,lang,owner,turn);
      return result;
    } finally {dialog.finish(turn);}
  }
  function renderAnswer(slot, ans, question, lang, owner, onFollow) {
    const t = T[lang === 'en' ? 'en' : 'zh'];
    clear(slot);
    const V = window.T04Voice;
    const readBtn = h('button', { type: 'button', class: 'btn btn-text btn-sm' }, icon('headphones'), h('span', null, t.read));
    readBtn.addEventListener('click', () => {
      const s = V.state();
      if (s.speaking && s.owner === owner) { (ROLE==='visitor'?Visitor:Act1).dialog?.hangup(); return; }
      (ROLE==='visitor'?Visitor:Act1).dialog?.hangup();
      V.speak({ text: withoutRefs(ans.answer), lang: ans.lang || lang, clips: ans.audio || [], owner });
    });
    if (slot.offVoice) slot.offVoice();
    if (V) slot.offVoice = V.onChange(s => {
      const mine = s.speaking && s.owner === owner;
      const span = readBtn.querySelector('span');
      if (span) span.textContent = mine ? t.stop : t.read;
    });
    const qLine = h('p', { class: 'answer-q' }, t.q + '：' + question);
    if (ans.unverified) {
      const why = t.guardWhy[ans.guardReason] || (ans.guardReason ? cleanText(ans.guardReason) : '');
      const box = h('div', { class: 'answer guard' },
        h('div', { class: 'guard-title' }, icon('alert'), t.guard, h('span', { style: 'margin-left:auto' }, readBtn)),
        qLine,
        h('p', { class: 'answer-text' }, ans.answer),
        why ? h('p', { class: 'answer-q', style: 'margin-top:8px' }, why) : null,
        Array.isArray(ans.checkScope) && ans.checkScope.length ? h('p', { class: 'answer-q num' }, t.scope + ' · ' + (lang==='en'?'Wuhan Tourism Handbook 2026':'《武汉旅游产品手册2026》')) : null);
      slot.append(box);
    } else {
      const text = h('p', { class: 'answer-text' });
      text.textContent=withoutRefs(ans.answer);
      const srcList = h('ul', { class: 'answer-src' });
      (ans.sources || []).forEach((s,i) => srcList.append(h('li', null, h('span', { class: 'src-tag' }, '['+(i+1)+']'), ' ', sourceTitle(s,ans.lang==='en'), h('span', { class: 'muted' }, ' — ' + ((ans.lang === 'en' ? s.factSummaryEn : s.factSummary) || '')))));
      const names = (ans.matchedBuildings || []).map(m => (ans.lang === 'en' ? m.nameEn : m.name)).join(' · ');
      slot.append(h('div', { class: 'answer' },
        h('div', { class: 'answer-head' }, h('span', { class: 'badge b-pass' }, icon('check'), t.verified((ans.sources || []).length)), names ? h('span', null, names) : null, readBtn),
        qLine, text, (ans.sources || []).length ? srcList : null));
    }
    if (onFollow && Array.isArray(ans.followUps)) onFollow(ans.followUps);
  }

  // ---------------------------------------------------------------- AI 裁决卡
  function tone(decision) {
    const d = String(decision || '').toUpperCase();
    if (/BLOCK|REJECT|DENY|STOP/.test(d)) return 'block';
    if (/REVIEW|HUMAN|HOLD|PENDING|WARN/.test(d)) return 'review';
    return 'pass';
  }
  const TONE_BADGE = { pass: 'b-pass', review: 'b-label', block: 'b-block' };

  function renderJudge(slot, v, title) {
    clear(slot);
    const tn = tone(v.decision);
    const ev = h('div', { class: 'chips' });
    (v.evidence || []).forEach(e => ev.append(h('span', { class: 'chip ev-chip', title: cleanText(e) }, cleanText(e))));
    const rk = h('div', { class: 'chips' });
    (v.risk_flags || []).forEach(r => rk.append(h('span', { class: 'chip risk-chip' }, icon('alert'), cleanText(r))));

    const sel = h('select', { 'aria-label': '人工复核意见' },
      h('option', { value: 'AUTO_ALLOW' }, '记录复核通过'),
      h('option', { value: 'REVIEW' }, '转人工复核'),
      h('option', { value: 'AUTO_BLOCK' }, '人工拦截'));
    sel.options[0].disabled = tn === 'block';
    sel.value = 'REVIEW';
    const reason = h('input', { maxlength: 240, placeholder: '填写复核依据', 'aria-label': '复核依据' });
    const go = h('button', { type: 'submit', class: 'btn btn-ink btn-sm' }, '登记意见');
    const log = h('div');
    const form = h('form', { class: 'ov-form' }, sel, reason, go);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      busy(go, true);
      try {
        const r = await post('api/ai/judge/' + encodeURIComponent(v.audit_id) + '/override', { decision: sel.value, reason: reason.value.trim() || '人工复核' });
        const o = r.override;
        log.append(h('div', { class: 'ov-log' }, icon('check'), h('span', null,
          `${cleanText(o.actor)} · 原结论「${cleanText(o.original_decision)}」 · 复核意见「${cleanText(o.decision)}」 · ${cleanText(o.reason)} · ${fmtTime(o.at)}`)));
        reason.value = '';
        toast('复核意见已登记', 'ok');
      } catch (err) {
        toast(err.message, 'bad');
      } finally {
        busy(go, false);
      }
    });

    slot.append(h('div', { class: 'judge' },
      h('div', { class: 'judge-head' },
        h('span', { class: 'judge-title' }, icon('spark'), title),
        h('span', { class: 'badge ' + TONE_BADGE[tn] }, cleanText(v.verdict_label || v.decision))),
      v.reasoning ? h('p', { class: 'judge-reason' }, cleanText(v.reasoning)) : null,
      (v.evidence || []).length ? ev : null,
      (v.risk_flags || []).length ? rk : null,
      h('div', { class: 'judge-foot' },
        h('span', null, v.needs_human_review ? '建议人工复核' : (v.auto_executed ? '已记录' : '')),
        v.suggested_action ? h('span', { class: 'judge-action' }, cleanText(v.suggested_action)) : null),
      h('details', { class: 'override' }, h('summary', null, icon('edit'), '登记人工复核意见'),
        h('p', { class: 'judge-reason' }, '意见仅供追溯，不能解除拦截，也不能代替素材授权或发布确认。'), form),
      log));
  }
  async function runJudge(stage, input, slot, title, key) {
    slot.judgeKey=key;
    const request=slot.judgeRequest=Symbol();
    clear(slot).append(h('div', { class: 'judge-loading' }, icon('spark'), '正在核对'+title+'…'));
    try {
      const v = await post('api/ai/judge', { stage, input });
      if (slot.judgeRequest!==request || slot.judgeKey!==key) return null;
      if (key) S.judges.set(key, v);
      if (slot.judgeKey===key) renderJudge(slot, v, title);
      return v;
    } catch (e) {
      if (slot.judgeRequest!==request || slot.judgeKey!==key) return null;
      clear(slot).append(h('div', { class: 'judge-loading err' }, icon('alert'), '裁决暂不可用：' + e.message));
      return null;
    }
  }
  function judgeOrButton(slot, key, title, run) {
    slot.judgeKey=key;
    slot.runWhenShown=()=>{
      if (slot.judgeKey!==key || slot.closest('.act[hidden]')) return;
      const cached=S.judges.get(key);
      if (cached) { renderJudge(slot,cached,title);return; }
      if (slot.pending===key) return;
      slot.pending=key;
      Promise.resolve(run()).finally(()=>{if(slot.pending===key) slot.pending=null;});
    };
    slot.runWhenShown();
  }

  // ---------------------------------------------------------------- 扫码弹窗
  let qrKind = 'guide';
  let qrCurrentActivity = () => null;
  function qrLinks() {
    const guide = new URL('./?role=visitor', location.href).href;
    const a = qrCurrentActivity();
    const event = a && a.registrationPath ? new URL(a.registrationPath, roomBase()).href : null;
    return { guide, event, activity: a };
  }
  function renderQr() {
    const links = qrLinks();
    const href = qrKind === 'event' ? links.event : links.guide;
    $$('#qr-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.qr === qrKind)));
    const box = clear($('#qr-box'));
    const address = clear($('#qr-url'));
    $('#qr-copy').disabled = !href;
    $('#qr-cap').textContent = '';
    if (href) address.append(h('a', { href, target: '_blank', rel: 'noopener' },
      qrKind === 'event' ? '打开手机报名页' : '打开双语导览页'));
    if (!href) {
      box.append(h('span', { class: 'muted' }, '尚无已发布活动'));
      $('#qr-cap').textContent = '';
      $('#qr-url').textContent = '';
    } else if (byteLen(href) > 450) {
      box.append(h('span', { class: 'err' }, '链接过长，无法生成二维码'));
    } else {
      box.append(h('img', { src: qrSrc(href), alt: '二维码', width: 216, height: 216 }));
      $('#qr-cap').textContent = qrKind === 'event' ? (links.activity ? links.activity.title : '') : '游客双语导览端';
    }
    const note = $('#qr-note');
    note.hidden = !isLocalHost();
    note.textContent = '当前为本机地址，手机无法直接访问；请改用同一局域网 IP 或线上地址打开本页后再扫码。';
  }
  function openQr(kind) {
    qrKind = kind || qrKind;
    renderQr();
    const d = $('#qr-dialog');
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
  }
  function bindQr() {
    const d = $('#qr-dialog');
    $('#qr-seg').addEventListener('click', e => { const b = e.target.closest('button[data-qr]'); if (b) { qrKind = b.dataset.qr; renderQr(); } });
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    $('#qr-copy').addEventListener('click', async () => {
      const text = $('#qr-url a')?.href;
      if (text) toast((await copyText(text)) ? '链接已复制' : '请长按或右键复制入口链接', 'ok');
    });
  }

  // ---------------------------------------------------------------- 实时流
  function stream(handlers) {
    let es;
    const liveEl = $('#live');
    const set = (on, text) => {
      if (!liveEl) return;
      liveEl.classList.toggle('on', on);
      $('#live-text').textContent = text;
    };
    function open() {
      try { es = new EventSource(rel('api/events?role=' + ROLE)); } catch (e) { set(false, '离线'); return; }
      es.addEventListener('open', () => set(true, '实时同步'));
      es.addEventListener('error', () => set(false, '重连中'));
      Object.keys(handlers).forEach(type => es.addEventListener(type, ev => {
        let data = {};
        try { data = JSON.parse(ev.data); } catch (e) { data = {}; }
        handlers[type](data, type);
      }));
    }
    open();
    return { state: () => (es ? es.readyState : 2) };
  }

  // ================================================================ 策展端
  const Curator = {
    async init() {
      const [ws, pj, lg, ac, hl] = await Promise.allSettled([
        api('api/workspace'), api('api/craft/projects'), api('api/compliance/ledger'), api('api/events/activities'), api('api/health')
      ]);
      S.imageAi = hl.status === 'fulfilled' ? Boolean(hl.value.imageAi) : false;
      S.ws = ws.status === 'fulfilled' ? ws.value.workspace : {};
      S.projects = pj.status === 'fulfilled' ? pj.value.projects : [];
      S.ledger = lg.status === 'fulfilled' ? lg.value.ledger : [];
      S.activities = ac.status === 'fulfilled' ? ac.value.activities : [];
      const pb = params.get('building');
      S.bId = (pb && B(pb) ? pb : null) || (S.ws.buildingId && B(S.ws.buildingId) ? S.ws.buildingId : S.buildings[0].id);
      S.project = S.projects.find(p => p.id === S.ws.craftProjectId) || S.projects[0] || null;
      if (S.project && S.ws.assetId) {
        const row = S.ledger.find(r => r.id === S.ws.assetId);
        if (row && row.origin && row.origin.variant) { S.variant = row.origin.variant; S.product = row.origin.product || S.product; }
      }
      S.asset = S.ledger.find(r => r.id === S.ws.assetId) || null;
      const pa = params.get('activity') || params.get('activityId');
      S.aId = (pa && S.activities.some(a => a.id === pa) ? pa : null) ||
        (S.activities.some(a => a.id === S.ws.activityId) ? S.ws.activityId : (S.activities[0] && S.activities[0].id));
      qrCurrentActivity = () => S.activities.find(a => a.id === S.aId) || null;

      this.bindShell();
      Act1.init();
      Act2.init();
      Act3.init();
      Act4.init();
      const act = Number(params.get('act'));
      setAct(act >= 1 && act <= 4 ? act : 1, false);
      this.connect();
    },

    bindShell() {
      $('#steps').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) setAct(Number(b.dataset.act)); });
      $('#flowline').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) setAct(Number(b.dataset.act)); });
      document.addEventListener('click', e=>{ if(!e.target.closest('.view-menu')) $('.view-menu').open=false; });
      $('#view-seg').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
      $('#open-qr').addEventListener('click', () => openQr(S.act === 4 ? 'event' : 'guide'));
      $('#dock-qr').addEventListener('click', () => openQr('guide'));
      const want = params.get('view') === 'split' ? 'split' : 'curator';
      setView(want, false);
      matchMedia('(min-width: 1181px)').addEventListener('change', () => setView(S.view, false));
    },

    connect() {
      const reloadActivities = debounce(async (changedId, type) => {
        try {
          const { activities } = await api('api/events/activities');
          S.activities = activities;
          if (!S.activities.some(a => a.id === S.aId)) S.aId = S.activities[0] && S.activities[0].id;
          Act4.refresh(changedId, type);
          updateFlow();
        } catch (e) { /* 下次事件再取 */ }
      }, 120);
      const reloadLedger = debounce(async () => {
        try {
          const { ledger } = await api('api/compliance/ledger');
          S.ledger = ledger;
          if (S.asset) S.asset = S.ledger.find(r => r.id === S.asset.id) || S.asset;
          Act3.renderLedger();
          updateFlow();
        } catch (e) { /* 忽略 */ }
      }, 250);
      const reloadProjects = debounce(async () => {
        try {
          const { projects } = await api('api/craft/projects');
          S.projects = projects;
          if (S.project) {
            const fresh = projects.find(p => p.id === S.project.id);
            if (fresh) {
              const changed = fresh.variants.filter(v => {
                const old = S.project.variants.find(x => x.id === v.id);
                if (old?._painting) v._painting = true;
                return !v._painting && v.artFile !== old?.artFile;
              });
              S.project = fresh;
              changed.forEach(v => Act2.refreshVariantCard(v.id));
              if (changed.length) Act2.renderProvenance();
              if (changed.some(v => v.id === S.variant)) Act2.renderProof();
            }
          }
          Act2.renderHistory();
        } catch (e) { /* 忽略 */ }
      }, 250);
      const onActivity = (d, type) => {
        reloadActivities(d.activityId, type);
        if (S.act === 4 && d.activityId === S.aId) {
          if (type === 'registration_created') toast('新报名已同步 · 余位 ' + d.remaining, 'ok');
        }
      };
      stream({
        connected: d => { S.ws = d; reloadActivities(); reloadLedger(); },
        workspace_updated: d => { S.ws = d; },
        activity_updated: onActivity,
        registration_created: onActivity,
        checkin_updated: onActivity,
        compliance_updated: reloadLedger,
        craft_created: reloadProjects,
        catalog_published: d => refreshCatalog(d.buildingId),
        craft_art_updated: reloadProjects
      });
    }
  };

  function setView(v, push) {
    $('.view-menu').open=false;
    if (v === 'visitor') { location.assign(new URL('./?role=visitor', location.href).href); return; }
    S.view = v === 'split' ? 'split' : 'curator';
    const wide = matchMedia('(min-width: 1181px)').matches;
    const split = S.view === 'split' && wide;
    document.body.classList.toggle('mode-split', split);
    document.body.classList.toggle('mode-curator', !split);
    $('#phone-dock').hidden = !split;
    if (split) {
      const f = $('#phone-frame');
      if (!f.getAttribute('src')) f.setAttribute('src', new URL('./?role=visitor&embed=1', location.href).href);
    }
    $$('#view-seg [data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === S.view)));
    if (push !== false) setParam('view', S.view === 'split' ? 'split' : null);
  }
  function setParam(k, v) {
    const u = new URL(location.href);
    if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v);
    history.replaceState(null, '', u.href);
  }
  function setAct(n, push) {
    if (n!==1) Act1.dialog?.hangup();
    S.act = n;
    document.body.dataset.stage=String(n);
    $$('.act').forEach(s => { s.hidden = Number(s.dataset.act) !== n; });
    $$('#steps .step').forEach(b => { if (Number(b.dataset.act) === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $$('#flowline .flow-node').forEach(b => b.classList.toggle('current', Number(b.dataset.act) === n));
    if (push !== false) { setParam('act', n > 1 ? String(n) : null); window.scrollTo(0, 0); }
    if (n === 2) Act2.onShow();
    if (n === 3) Act3.onShow();
    if (n === 4) Act4.onShow();
    $$('.act:not([hidden]) .judge-slot').forEach(slot=>slot.runWhenShown?.());
  }
  function approvedRows() { return S.ledger.filter(r => r.approvedForEvent); }
  function updateFlow() {
    const fb = $('#flow-building'), fc = $('#flow-craft'), fa = $('#flow-asset'), fe = $('#flow-activity');
    fb.textContent = bName(S.bId);
    if (S.project) {
      fc.textContent = (S.project.motif && S.project.motif.name ? S.project.motif.name : S.project.theme) + ' · ' + VARIANT[S.variant];
      fc.className = 'flow-v';
    } else { fc.textContent = '待生成'; fc.className = 'flow-v pending'; }
    const asset = S.asset && S.asset.approvedForEvent ? S.asset : (S.asset || null);
    if (asset) {
      fa.textContent = (asset.meta && asset.meta.name ? asset.meta.name : '作品') + ' · ' + ((CODE[asset.code] || {}).t || asset.code) + (asset.approvedForEvent ? ' · 已入库' : '');
      fa.className = 'flow-v' + (asset.approvedForEvent ? ' ok' : '');
    } else { fa.textContent = '待送检'; fa.className = 'flow-v pending'; }
    const a = S.activities.find(x => x.id === S.aId && (!S.asset||x.approvedAssetIds.includes(S.asset.id)) && (!S.bId||x.buildingIds.includes(S.bId)));
    if (a) { fe.textContent = a.title; fe.className = 'flow-v'; } else { fe.textContent = '待发布'; fe.className = 'flow-v pending'; }
    const done = [Boolean(S.bId), Boolean(S.project&&S.project.buildingId===S.bId), Boolean(S.asset?.approvedForEvent&&S.asset.origin.buildingId===S.bId), Boolean(a)];
    $$('#steps .step').forEach((b, i) => b.classList.toggle('done', done[i]));
  }

  // ---------------------------------------------------------------- 幕一
  const Act1 = {
    init() {
      $('#b-count').textContent = S.buildings.length + ' 栋';
      const m = S.meta || {};
      $('#b-meta').textContent = `档案：${m.sourceDocument || ''} · 摘录核验 ${m.checkedAt || ''} · 复核 ${m.reviewedAt || ''}`;
      this.renderFilter();
      $('#cat-filter').addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        S.cat = b.dataset.cat;
        this.renderFilter();
        this.renderList();
      });
      $('#b-list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) this.select(b.dataset.id, true); });
      $('#lang-seg').addEventListener('click', e => {
        const b = e.target.closest('[data-lang]');
        if (!b || b.dataset.lang === S.lang) return;
        this.dialog?.hangup();
        S.lang = b.dataset.lang;
        this.dialog?.refresh();clear($('#qa-answer'));clear($('#qa-judge'));
        if (window.T04Voice && window.T04Voice.state().owner === 'story') window.T04Voice.stop();
        this.renderStage();
      });
      voiceBar($('#b-voice'), {
        owner: 'story', lang: () => S.lang, label: () => T[S.lang].story,
        payload: () => storyPayload(B(S.bId), S.lang)
      });
      this.dialog=guidedConversation($('#qa-input'),q=>this.ask(q),()=>S.lang);
      $('#qa-form').addEventListener('submit', e => { e.preventDefault(); this.ask($('#qa-input').value.trim()); });
      $('#qa-chips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { $('#qa-input').value = b.dataset.q; this.ask(b.dataset.q); } });
      $('#guide-to-event').addEventListener('click',()=>Act4.enterFromBuilding(S.bId,null,S.guideRef));
      $('#to-craft').addEventListener('click', () => Act2.enterFromBuilding());
      $('#cms-open').addEventListener('click', openEditor);
      $('#manual-review').checked = Boolean(S.ws.requireApproval);
      api('api/workflow/policy').then(r=>{ $('#manual-review').checked = r.requireApproval; }).catch(()=>{ $('#manual-review').disabled=true; });
      $('#manual-review').addEventListener('change', async e=>{
        const box=e.currentTarget;
        box.disabled=true;
        try {
          await post('api/workflow/policy',{requireApproval:box.checked});
          toast(box.checked ? '常规操作须人工审批' : '自动流转已开启，发布和授权仍须本人确认','ok');
        } catch(err){box.checked=!box.checked;toast(err.message,'bad');} finally {box.disabled=false;}
      });
      $('#b-img').addEventListener('load', e => e.target.classList.remove('swap'));
      this.renderList();
      this.renderStage();
      updateFlow();
    },
    renderFilter() {
      const root = clear($('#cat-filter'));
      const counts = {};
      S.buildings.forEach(b => { counts[b.category] = (counts[b.category] || 0) + 1; });
      root.append(h('button', { type: 'button', class: 'chip', 'data-cat': 'all', 'aria-pressed': String(S.cat === 'all') }, '全部 ', h('span', { class: 'num muted' }, S.buildings.length)));
      Object.keys(CAT).filter(k => counts[k]).forEach(k => root.append(
        h('button', { type: 'button', class: 'chip', 'data-cat': k, 'aria-pressed': String(S.cat === k) }, CAT[k].zh + ' ', h('span', { class: 'num muted' }, counts[k]))));
    },
    renderList() {
      const ol = clear($('#b-list'));
      S.buildings.filter(b => S.cat === 'all' || b.category === S.cat).forEach(b => {
        ol.append(h('li', null, h('button', { type: 'button', class: 'b-item', title:L(b.name,'zh'), 'data-id': b.id, 'aria-current': String(b.id === S.bId) },
          h('span', { class: 'b-item-no num' }, pad2(b.order)),
          b.image ? h('span',{class:'index-thumb',title:'AI辅助生成示意'},h('img', {src:rel(b.image).href, alt:'AI辅助生成示意', class:'index-photo', loading:'lazy'}),h('span',{'aria-hidden':'true'},'AI')) : h('span',{class:'index-photo'},icon('book')),
          h('span', { class: 'b-item-name' }, L(b.name, 'zh')),
          h('span', { class: 'b-item-sub num' }, [b.yearNum, L(b.street, 'zh'), (CAT[b.category] || {}).zh].filter(Boolean).join(' · ')))));
      });
    },
    async select(id, focus) {
      if (!B(id)) return;
      const changed = id !== S.bId;
      S.bId = id;
      if (changed) {S.guideRef=null;guideFocus.delete(this.dialog); this.dialog?.hangup();}
      if (changed && window.T04Voice && window.T04Voice.state().owner === 'story') window.T04Voice.stop();
      $$('#b-list .b-item').forEach(b => b.setAttribute('aria-current', String(b.dataset.id === id)));
      this.renderStage();
      if (changed) { clear($('#qa-answer')); clear($('#qa-judge')); $('#qa-judge').judgeRequest=null; $('#qa-input').value = ''; }
      updateFlow();
      if (focus) {
        try { const r = await post('api/workspace/focus', { buildingId: id }); S.ws = r.workspace; }
        catch (e) { toast('同步游客端失败：' + e.message, 'bad'); }
      }
    },
    renderStage() {
      const b = B(S.bId);
      const lang = S.lang;
      const t = T[lang];
      $$('#lang-seg [data-lang]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.lang === lang)));
      $('#folio-index').textContent = pad2(b.order);
      $('#b-eyebrow').textContent = [lang === 'zh' && b.district, L(b.street, lang), L(CAT[b.category], lang)].filter(Boolean).join(' · ');
      $('#edition-info').textContent = b.edition ? '已发布 · 第 ' + b.edition.version + ' 版' : '';
      $('#b-name').classList.toggle('is-long', L(b.name, lang).length > 7);
      $('#ask-guide').lastChild.data = lang === 'en' ? 'Ask a guide' : '问导览员';
      $('#b-name').textContent = L(b.name, lang);
      $('#b-name-en').textContent = lang === 'en' ? L(b.name, 'zh') : L(b.name, 'en');
      const img = $('#b-img');
      img.closest('figure').hidden = !b.image;
      const src = b.image ? rel(b.image).href : '';
      if (src && img.src !== src) { img.classList.add('swap'); img.src = src; }
      img.alt = L(b.name, lang);
      figCaption($('#b-caption'), b, lang);
      $('#b-summary').textContent = L(b.summary, lang);
      renderFacts($('#b-facts'), b, lang, id => this.select(id, true));
      renderSources($('#b-source-list'), $('#b-sources-title'), b, lang);
      const mp = clear($('#motif-peek'));
      if (b.motif) {
        const sw = h('span', { class: 'swatches lg' });
        (b.motif.palette || []).forEach(c => { const s = h('i', { class: 'swatch', title: c }); s.style.background = c; sw.append(s); });
        mp.append(sw, h('span', null, h('span', { class: 'kicker', style: 'display:block' }, '可提取纹样母题'), h('span', { class: 'motif-name' }, b.motif.name)));
      }
      $('#qa-input').placeholder = t.ask;
      this.renderChips((b.followUps && b.followUps[lang]) || []);
      $('#b-voice').querySelector('.vb-label').textContent = t.story;
      $('#b-voice').timeStory?.();
    },
    renderChips(list) {
      const root = clear($('#qa-chips'));
      list.slice(0, 3).forEach(q => root.append(h('button', { type: 'button', class: 'chip', 'data-q': q }, q)));
    },
    async ask(q) {
      if (!q) return;
      const b = B(S.bId);
      const slot = $('#qa-answer');
      const btn = $('#qa-form button[type=submit]');
      busy(btn, true);
      clear(slot).append(h('div', { class: 'judge-loading' }, icon('archive'), '检索已核验档案…'));
      const context=guideFocus.get(this.dialog);
      const judgeSlot=clear($('#qa-judge'));
      judgeSlot.judgeRequest=null;
      try {
        const ans = await askArchive(this.dialog,slot,q,b.id,S.lang,'answer-c');
        if(!ans) return;
        S.guideRef=ans.guideRef||null;
        const focus=ans.context?.buildingId;
        if(focus && B(focus) && focus!==S.bId){
          S.bId=focus;S.cat='all';
          this.renderFilter();this.renderList();this.renderStage();updateFlow();
        }
        renderAnswer(slot, ans, q, ans.lang || S.lang, 'answer-c', list => this.renderChips(list));
        // Recheck the same locally normalized request that produced the answer.
        runJudge('heritage', {question:ans.reviewQuestion||q,buildingId:b.id,lang:ans.lang,context},
          judgeSlot,'史料出处核验','heritage');
      } catch (e) {
        clear(slot).append(h('p', { class: 'err' }, e.message));
      } finally {
        busy(btn, false);
      }
    }
  };

  // ---------------------------------------------------------------- 幕二
  const Act2 = {
    view: 'mockup',
    side: 'front',
    init() {
      const sel = clear($('#craft-building'));
      S.buildings.forEach(b => sel.append(h('option', { value: b.id }, L(b.name, 'zh'))));
      sel.append(h('option', { value: '' }, '自定义主题 · 不绑定建筑'));
      sel.value = (S.project && S.project.buildingId) || S.bId;
      $('#craft-notes').value = S.project?.notes || '';
      for (const el of [sel,$('#craft-theme'),$('#craft-notes')]) el.addEventListener('input',()=>{
        this.dirty=true;this.editVersion=(this.editVersion||0)+1;
      });
      $('#craft-notes').addEventListener('input', debounce(() => {
        if (S.product === 'postcard' && this.view === 'mockup' && this.side === 'back') this.renderProof();
      }, 200));
      $('#proof-view').addEventListener('click', e => {
        const b = e.target.closest('[data-view]');
        if (!b || this.view === b.dataset.view) return;
        this.view = b.dataset.view;
        this.renderProof();
      });
      $('#postcard-side').addEventListener('click', e => {
        const b = e.target.closest('[data-side]');
        if (!b || this.side === b.dataset.side) return;
        this.side = b.dataset.side;
        this.renderProof();
      });
      new ResizeObserver(([entry]) => {
        const canvas = $('#proof-stage canvas[data-side]');
        if (canvas && entry.contentRect.width * window.devicePixelRatio > canvas.width + 2) this.renderProof();
      }).observe($('#proof-stage'));
      $('#craft-form').addEventListener('submit', e => { e.preventDefault(); this.generate(); });
      $('#craft-history').addEventListener('change', e => {
        const p = S.projects.find(x => x.id === e.target.value);
        if (p) {this.setProject(p);this.queueCheck();}
      });
      $('#product-seg').addEventListener('click', e => {
        const b = e.target.closest('[data-product]');
        if (!b) return;
        if(S.product===b.dataset.product)return;
        S.product = b.dataset.product;
        this.queueCheck();
        this.renderProof();
        if (S.project) judgeOrButton($('#craft-judge'), 'craft:' + S.project.id + ':' + S.product, '工艺可行性', () => this.judge());
        updateFlow();
      });
      $('#variant-gallery').addEventListener('click', e => {
        const redrawBtn = e.target.closest('[data-redraw]');
        if (redrawBtn) {
          e.stopPropagation();
          this.redrawVariant(redrawBtn.dataset.redraw, redrawBtn);
          return;
        }
        const b = e.target.closest('[data-variant]');
        if (!b) return;
        if(S.variant===b.dataset.variant)return;
        S.variant = b.dataset.variant;
        this.queueCheck();
        $$('#variant-gallery [data-variant]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.variant === S.variant)));
        this.renderProof();
        updateFlow();
      });
      $('#dl-mockup').addEventListener('click', e => this.downloadMockup(e.currentTarget));
      $('#dl-svg').addEventListener('click', e => this.dl('svg', e.currentTarget));
      $('#dl-pdf').addEventListener('click', e => this.dl('pdf', e.currentTarget));
      $('#dl-csv').addEventListener('click', e => {
        if (!S.project) return;
        download(`api/craft/projects/${encodeURIComponent(S.project.id)}/provenance.csv`, `墨以-素材来源-${safeName(S.project.theme)}.csv`, e.currentTarget);
      });
      $('#to-compliance').addEventListener('click', e => this.sendToCompliance(e.currentTarget));
      $('#preflight').addEventListener('click', e => this.sendToCompliance(e.currentTarget));
      this.renderHistory();
      this.render();
    },
    onShow() {
      if (!S.project && !this.dirty) $('#craft-building').value = S.bId;
    },
    products() { return (S.project && S.project.products) || DEFAULT_PRODUCTS; },
    renderHistory() {
      const sel = clear($('#craft-history'));
      if (!S.projects.length) { sel.append(h('option', { value: '' }, '暂无')); sel.disabled = true; return; }
      sel.disabled = false;
      S.projects.slice(0, 30).forEach(p => sel.append(h('option', { value: p.id }, `${fmtTime(p.createdAt)} · ${p.theme}`)));
      if (S.project) sel.value = S.project.id;
    },
    async enterFromBuilding(published = false) {
      const target=S.bId;
      if (this.dirty && !await review('当前文创有手填内容。确认用「'+bName(target)+'」的导览选题替换主题和备注？取消可保留原稿。')) return;
      if (target!==S.bId) return;
      this.dirty=false;
      setAct(2);
      $('#craft-building').value = S.bId;
      $('#craft-theme').value = '';
      $('#craft-notes').value = '';
      const existing = !published && S.projects.find(p => p.buildingId===S.bId && !p.notes && p.theme===bName(S.bId) &&
        (!S.guideRef || JSON.stringify(S.guideRef.keys)===JSON.stringify(p.guideRef?.keys)) &&
        (p.editionId || null)===(B(S.bId).edition?.id || null));
      if(existing) { this.setProject(existing); this.queueCheck(); }
      else this.generate();
    },
    async generate() {
      const buildingId=$('#craft-building').value||undefined;
      const theme=$('#craft-theme').value.trim()||undefined;
      const notes=$('#craft-notes').value.trim()||undefined;
      if(!buildingId && !theme){toast('请选择建筑或填写主题','bad');$('#craft-theme').focus();return;}
      this.skeleton('正在编排纹样…');
      const guideRef=S.guideRef?.buildingId===buildingId?S.guideRef:undefined;
      await this.prepare({buildingId,theme,notes,guideRef});
    },
    queueCheck() {
      if(!S.project)return;
      clearTimeout(this.timer);
      this.sequence=(this.sequence||0)+1;
      S.asset=null;
      S.sample=null;
      Act3.renderReport();
      Act3.renderEventNote();
      Act3.renderIntake();
      this.setCheck('预检中…',true);
      this.timer=setTimeout(()=>this.prepare({craftProjectId:S.project.id}),160);
    },
    setCheck(text,disabled) {
      $('#preflight').textContent=text;
      $('#preflight').disabled=disabled;
      $('#to-compliance').disabled=disabled;
    },
    async prepare(input) {
      clearTimeout(this.timer);
      this.sequence=(this.sequence||0)+1;
      const seq=this.sequence;
      const fresh=!input.craftProjectId;
      const editVersion=this.editVersion;
      const btn=$('#craft-go');
      if(fresh)busy(btn,true);
      this.setCheck('预检中…',true);
      const product=S.product,variant=S.variant;
      const pr=this.products().find(x=>x.id===product);
      const subject=input.theme||bName(input.buildingId)||S.project?.theme;
      try{
        const {project,original,asset}=await command('api/workflow/prepare',{...input,variant,product},
          '准备「'+subject+'」的'+VARIANT[variant]+' · '+pr.name+'，并查验版权标识。不会授权或对外发布。');
        if(seq!==this.sequence)return;
        S.projects=[project,...S.projects.filter(x=>x.id!==project.id)];
        if (fresh && editVersion!==this.editVersion) {
          this.renderHistory();this.render();toast('新稿已存入历史，保留您刚刚编辑的内容');return;
        }
        if(fresh && project.buildingId && project.buildingId!==S.bId){S.guideRef=null;S.bId=project.buildingId;Act1.renderList();Act1.renderStage();}
        if(fresh)this.setProject(project);
        Act3.upsert(original);
        Act3.upsert(asset);
        S.sample=null;
        Act3.select(asset);
        this.judge();
        Act3.judge(asset);
        this.setCheck((CODE[asset.code]?.t || '已预检')+' · 查看报告',false);
        updateFlow();
      }catch(e){
        if(seq!==this.sequence)return;
        if(fresh)this.render();
        this.setCheck('重新预检',!S.project);
        toast(e.message,'bad');
      }finally{if(fresh)busy(btn,false);}
    },
    async paintAllVariants(project, { force = false } = {}) {
      const targetId = project.id;
      let okCount = 0;
      await Promise.all(project.variants.map(async v => {
        try {
          const res = await post(`api/craft/projects/${encodeURIComponent(targetId)}/art/${encodeURIComponent(v.id)}`, { force });
          v._painting = false;
          if (res.project) {
            const idx = S.projects.findIndex(x => x.id === targetId);
            if (idx >= 0) S.projects[idx] = res.project;
            if (S.project && S.project.id === targetId) {
              const prevPainting = new Map(S.project.variants.map(x => [x.id, Boolean(x._painting)]));
              res.project.variants.forEach(x => { x._painting = x.id === v.id ? false : Boolean(prevPainting.get(x.id)); });
              S.project = res.project;
            }
          }
          if (res.generated || !res.fallback) okCount++;
          if (S.project && S.project.id === targetId) {
            this.refreshVariantCard(v.id);
            this.renderProvenance();
            this.updateMeta();
            if (S.variant === v.id) this.renderProof();
          }
        } catch (e) {
          v._painting = false;
          if (S.project?.id === targetId) {
            S.project.variants.find(x => x.id === v.id)._painting = false;
            this.refreshVariantCard(v.id);
            if (S.variant === v.id) this.renderProof();
          }
        }
      }));
      if (S.project && S.project.id === targetId && okCount > 0) {
        toast(`AI 已完成 ${okCount} 套原画绘制`, 'ok');
      }
    },
    async redrawVariant(variantId, btn) {
      const p = S.project;
      if (!p) return;
      const v = p.variants.find(x => x.id === variantId);
      if (!v || v._painting) return;
      v._painting = true;
      if (btn) btn.disabled = true;
      this.refreshVariantCard(variantId);
      if (S.variant === variantId) this.renderProof();
      toast(`AI 正在重新绘制「${VARIANT[variantId] || variantId}」…`, 'ok');
      try {
        const res = await post(`api/craft/projects/${encodeURIComponent(p.id)}/art/${encodeURIComponent(variantId)}`, { force: true });
        if (res.project) {
          const idx = S.projects.findIndex(x => x.id === p.id);
          if (idx >= 0) S.projects[idx] = res.project;
          if (S.project && S.project.id === p.id) S.project = res.project;
        }
        toast(res.generated ? `「${VARIANT[variantId]}」重绘完成` : '已保持当前精修原画', 'ok');
      } catch (e) {
        toast(e.message, 'bad');
      } finally {
        const cur = S.project && S.project.variants.find(x => x.id === variantId);
        if (cur) cur._painting = false;
        this.refreshVariantCard(variantId);
        this.renderProvenance();
        this.updateMeta();
        if (S.variant === variantId) this.renderProof();
      }
    },
    updateMeta() {
      const p = S.project;
      if (!p) { $('#craft-meta').textContent = ''; return; }
      const unique = 'AI辅助生成';
      $('#craft-meta').textContent = window.MoyiMockup.formatCaption(p.theme, fmtTime(p.createdAt)) + (unique ? ' · ' + unique : '');
    },
    setProject(p) {
      this.dirty=false;
      S.project = p;
      if(p.buildingId && B(p.buildingId) && p.buildingId!==S.bId){S.guideRef=null;S.bId=p.buildingId;Act1.renderList();Act1.renderStage();}
      $('#craft-building').value=p.buildingId||'';
      $('#craft-theme').value=p.theme===bName(p.buildingId)?'':p.theme;
      $('#craft-notes').value = p.notes || '';
      if (!p.variants.some(v => v.id === S.variant)) S.variant = 'line';
      this.renderHistory();
      this.render();
      updateFlow();
      Act3.renderIntake();
    },
    judge() {
      const p = S.project;
      if (!p) return;
      const prod = this.products().find(x => x.id === S.product) || DEFAULT_PRODUCTS[0];
      return runJudge('craft', { craftProjectId: p.id, buildingId: p.buildingId || undefined, product: prod.id, widthMm: prod.widthMm, heightMm: prod.heightMm, bleedMm: prod.bleedMm },
        $('#craft-judge'), '工艺可行性', 'craft:' + p.id + ':' + prod.id);
    },
    skeleton(hint) {
      const g = clear($('#variant-gallery'));
      ['line', 'flat', 'seal'].forEach((v, i) => g.append(h('div', { class: 'variant' },
        h('div', { class: 'variant-art skeleton' }, hint ? h('span', { class: 'paint-status' }, hint) : null),
        h('div', { class: 'variant-cap' }, h('span', { class: 'variant-no' }, pad2(i + 1)), h('span', { class: 'variant-name' }, VARIANT[v])))));
    },
    refreshVariantCard(variantId) {
      const p = S.project;
      if (!p) return;
      const v = p.variants.find(x => x.id === variantId);
      const card = $(`#variant-gallery [data-variant="${variantId}"]`);
      if (!v || !card) return;
      const art = card.querySelector('.variant-art');
      const modelEl = card.querySelector('.variant-model');
      const redrawBtn = card.querySelector('[data-redraw]');
      if (modelEl) modelEl.textContent = v._painting ? '绘稿中…' : (v.artFile||v.presetBuildingId ? 'AI辅助生成' : '原创纹样');
      if (redrawBtn) redrawBtn.disabled = Boolean(v._painting);
      if (!art) return;
      if (v._painting) {
        clear(art);
        art.classList.add('skeleton', 'painting');
        art.append(h('span', { class: 'paint-status' }, `AI 正在绘制「${VARIANT[v.id] || v.name}」…`));
        return;
      }
      art.classList.remove('painting');
      art.classList.add('skeleton');
      const wantId = p.id;
      const targetUrl = v.artFile || v.presetBuildingId ? this.originalUrl(p, v) : v.svgUrl;
      blobUrl(targetUrl).catch(() => blobUrl(v.svgUrl)).then(u => {
        if (!S.project || S.project.id !== wantId || v._painting) return;
        art.classList.remove('skeleton');
        clear(art).append(h('img', { src: u, alt: window.MoyiMockup.formatCaption(p.theme, VARIANT[v.id] || v.name) }));
      }).catch(() => {
        if (!S.project || S.project.id !== wantId) return;
        art.classList.remove('skeleton');
        clear(art).append(h('span', { class: 'empty' }, '预览加载失败'));
      });
    },
    renderProvenance() {
      const p = S.project;
      const tbl = clear($('#prov-table'));
      if (!p) return;
      tbl.append(h('thead', null, h('tr', null, h('th', null, '素材'), h('th', null, '来源'), h('th', null, '许可'), h('th', null, '用途'))));
      const tb = h('tbody');
      (p.provenance || []).forEach(r => tb.append(h('tr', null, h('td', { class: 'name' }, r.material), h('td', null, cleanText(r.source)), h('td', null, cleanText(r.license)), h('td', null, r.use))));
      tbl.append(tb);
      $('#prov-count').textContent = (p.provenance || []).length + ' 项';
    },
    render() {
      const p = S.project;
      const g = clear($('#variant-gallery'));
      this.updateMeta();
      ['dl-mockup', 'dl-svg', 'dl-pdf', 'dl-csv', 'to-compliance'].forEach(id => { $('#' + id).disabled = !p; });
      this.setCheck(S.asset?.origin?.craftProjectId===p?.id?'查看版权报告':'版权预检',!p);
      $('#proof-view').hidden = !p;
      if (!p) {
        $('#postcard-side').hidden = true;
        g.append(h('p', { class: 'empty', style: 'grid-column:1/-1' }, '选择一栋老街建筑，由 AI 生成三套博物馆级文创画作'));
        clear($('#proof-stage'));
        clear($('#proof-spec'));
        clear($('#prov-table'));
        clear($('#craft-judge'));
        clear($('#product-seg'));
        return;
      }
      p.variants.forEach((v, i) => {
        const art = h('div', { class: 'variant-art skeleton' });
        const sw = h('span', { class: 'swatches' });
        (p.palette || []).forEach(c => { const s = h('i', { class: 'swatch', title: c }); s.style.background = c; sw.append(s); });
        const modelTag = h('span', { class: 'variant-model mono' }, v._painting ? '绘稿中…' : (v.artFile||v.presetBuildingId ? 'AI辅助生成' : '原创纹样'));
        const redrawBtn = S.imageAi ? h('button', { type: 'button', class: 'redraw-btn', 'data-redraw': v.id, title: '调用 AI 重新绘制此套原画', disabled: Boolean(v._painting) }, '重绘') : null;
        const card = h('div', { role: 'button', tabindex: '0', class: 'variant', 'data-variant': v.id, 'aria-pressed': String(v.id === S.variant) },
          art,
          h('span', { class: 'variant-cap' }, h('span', { class: 'variant-no' }, pad2(i + 1)), h('span', { class: 'variant-name' }, VARIANT[v.id] || v.name), modelTag),
          h('span', { class: 'variant-foot' }, sw, redrawBtn));
        card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); card.click(); } });
        g.append(card);
        this.refreshVariantCard(v.id);
      });
      const seg = clear($('#product-seg'));
      this.products().forEach(pr => seg.append(h('button', { type: 'button', 'data-product': pr.id, 'aria-pressed': String(pr.id === S.product), title: `${pr.widthMm}×${pr.heightMm}mm · 出血${pr.bleedMm}mm` }, pr.name)));
      this.renderProof();
      this.renderProvenance();
      judgeOrButton($('#craft-judge'), 'craft:' + p.id + ':' + S.product, '工艺可行性', () => this.judge());
    },
    originalUrl(p, v) {
      const url = v.artUrl || `api/craft/projects/${encodeURIComponent(p.id)}/art/${v.id}`;
      return v.artUpdatedAt ? url + '?t=' + encodeURIComponent(v.artUpdatedAt) : url;
    },
    async drawMockup(canvas) {
      const { project, variant, product } = S;
      const v = project.variants.find(x => x.id === variant);
      let artBlobUrl = null;
      if (product !== 'postcard' || this.view !== 'mockup' || this.side !== 'back') {
        try { artBlobUrl = await blobUrl(this.originalUrl(project, v)); } catch { artBlobUrl = null; }
      }
      return window.MoyiMockup.render({
        canvas, product, variant, variantName: VARIANT[variant], artUrl: artBlobUrl || this.originalUrl(project, v),
        side: this.view === 'mockup' ? this.side : 'front',
        project: { ...project, notes: $('#craft-notes').value }
      });
    },
    async downloadMockup(btn) {
      const { project, product, variant } = S;
      if (!project) return;
      busy(btn, true);
      try {
        let canvas = $('#proof-stage canvas');
        // 印前模式单独生成实物正面。背面导出前同步尚在防抖中的短注。
        if (!canvas || canvas.dataset.side === 'back') canvas = await this.drawMockup(canvas || h('canvas'));
        const name = await window.MoyiMockup.exportPng(canvas, project, product, variant);
        toast('已下载 ' + name, 'ok');
      } catch (e) {
        toast(e.message, 'bad');
      } finally {
        busy(btn, false);
        btn.disabled = $('#proof-stage').classList.contains('skeleton') || !S.project;
      }
    },
    async renderStage(p, pr, v) {
      const stage = clear($('#proof-stage'));
      const mockup = this.view === 'mockup';
      const dl = $('#dl-mockup');
      dl.disabled = true;
      stage.classList.toggle('print-view', !mockup);
      stage.classList.add('skeleton');
      if (v._painting) {
        stage.append(h('span', { class: 'paint-status' }, `AI 正在绘制「${VARIANT[v.id]}」原画，完成后自动装裱打样…`));
        return;
      }
      const face = pr.id === 'postcard' && mockup ? (this.side === 'back' ? '背面' : '正面') : '';
      const label = `${pr.name}${face}${mockup ? '实物效果预览' : '印前展开稿'} · ${VARIANT[v.id]}`;
      const preview = mockup ? h('canvas', { class: 'mockup-canvas', role: 'img', 'aria-label': label }) : h('img', { alt: label });
      stage.append(preview);
      try {
        if (mockup) await this.drawMockup(preview);
        else {
          const url = `api/craft/projects/${encodeURIComponent(p.id)}/print/${pr.id}?variant=${v.id}&format=svg`;
          preview.src = await blobUrl(v.artUpdatedAt ? url + '&t=' + encodeURIComponent(v.artUpdatedAt) : url);
          await preview.decode();
        }
        // 快速切换后，旧异步任务只持有已移出舞台的预览元素。
        if (!stage.contains(preview)) return;
        stage.classList.remove('skeleton');
        dl.disabled = dl.classList.contains('busy');
      } catch (e) {
        if (!stage.contains(preview)) return;
        stage.classList.remove('skeleton');
        clear(stage).append(h('p', { class: 'err' }, mockup ? e.message : '印前展开稿加载失败'));
        dl.disabled = mockup;
      }
    },
    renderProof() {
      const p = S.project;
      if (!p) return;
      $$('#product-seg [data-product]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.product === S.product)));
      $$('#proof-view [data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === this.view)));
      $$('#postcard-side [data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === this.side)));
      $('#postcard-side').hidden = this.view !== 'mockup' || S.product !== 'postcard';
      const pr = this.products().find(x => x.id === S.product) || DEFAULT_PRODUCTS[0];
      const curV = p.variants.find(x => x.id === S.variant);
      this.renderStage(p, pr, curV);
      const spec = clear($('#proof-spec'));
      const sw = h('span', { class: 'swatches' });
      (p.palette || []).forEach(c => { const s = h('i', { class: 'swatch', title: c }); s.style.background = c; sw.append(s); });
      const rows = [
        ['载体', `${pr.name} · ${VARIANT[S.variant]}`],
        ['成品尺寸', `${pr.widthMm} × ${pr.heightMm} mm`],
        ['出血', `单边 ${pr.bleedMm} mm · 含出血 ${pr.fullWidthMm} × ${pr.fullHeightMm} mm`],
        ['画稿来源', curV?.artFile || curV?.presetBuildingId ? '馆藏原画 · AI辅助生成' : '原创几何纹样 · AI辅助生成'],
        ['三色卡', printColours(p.palette || [])],
        ['合规标识', h('span', { class: 'muted' }, '右下角「AI辅助生成」角标，实物效果预览 PNG 含 AIGC 元数据')],
        ['PDF 页框', '页面、裁切与出血尺寸已分设']
      ];
      rows.forEach(r => spec.append(h('tr', null, h('th', null, r[0]), h('td', { class: 'num' }, r[1]))));
    },
    dl(format, btn) {
      const p = S.project;
      if (!p) return;
      const pr = this.products().find(x => x.id === S.product) || DEFAULT_PRODUCTS[0];
      download(`api/craft/projects/${encodeURIComponent(p.id)}/print/${pr.id}?variant=${S.variant}&format=${format}`,
        `墨以-${safeName(p.theme)}-${pr.name}-${VARIANT[S.variant]}.${format}`, btn);
    },
    async sendToCompliance() {
      if (!S.project) return;
      const match = () => S.asset?.origin?.craftProjectId===S.project.id && S.asset.origin.variant===S.variant && S.asset.origin.product===S.product;
      if(!match())await this.prepare({craftProjectId:S.project.id});
      if(match()){setAct(3);Act3.renderReport();}
    }
  };

  // ---------------------------------------------------------------- 幕三
  const Act3 = {
    init() {
      $('#inspect-craft').addEventListener('click', () => Act2.sendToCompliance());
      $('#print-audit').addEventListener('click', ()=>window.MoyiReport.print());
      const dz = $('#dropzone');
      $('#file-input').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) this.upload(f); e.target.value = ''; });
      ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('drag'); }));
      ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('drag'); }));
      dz.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) this.upload(f); });
      $('#run-batch').addEventListener('click', e => this.batch(e.currentTarget));
      $('#batch-filter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { S.batchFilter = b.dataset.f; this.renderBatch(); } });
      $('#batch-list').addEventListener('click', e => {
        const b = e.target.closest('[data-sample]');
        if (!b) return;
        S.sample = S.batch.rows.find(r => r.sampleName === b.dataset.sample);
        S.asset = null;
        this.renderBatch();
        this.renderLedger();
        this.renderReport();
      });
      $('#ledger-table').addEventListener('click', e => {
        const tr = e.target.closest('tr[data-id]');
        if (!tr) return;
        const row = S.ledger.find(r => r.id === tr.dataset.id);
        if (row) { S.sample = null; this.select(row); }
      });
      $('#ledger-table').addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        const tr = e.target.closest('tr[data-id]');
        const row = tr && S.ledger.find(r => r.id === tr.dataset.id);
        if (row) { S.sample = null; this.select(row); }
      });
      $('#dl-ledger').addEventListener('click', e => download('api/compliance/ledger.csv', '墨以-版权登记台账.csv', e.currentTarget));
      $('#to-event').addEventListener('click', () => Act4.enterFromAsset());
      this.renderIntake();
      this.renderLedger();
      this.renderReport();
    },
    onShow() { this.renderIntake(); this.renderEventNote(); },
    renderIntake() {
      const p = S.project;
      const pr = (p && p.products ? p.products : DEFAULT_PRODUCTS).find(x => x.id === S.product);
      $('#inspect-craft-sub').textContent = p ? `${p.theme} · ${VARIANT[S.variant]} · ${pr ? pr.name : S.product}` : '尚无文创作品';
      $('#inspect-craft').disabled = !p;
    },
    renderEventNote() {
      const a = this.pickApproved();
      $('#to-event').disabled=!a;
      $('#to-event-note').textContent = a ? '将带入：' + ((a.meta && a.meta.name) || '已登记授权的物料') : '尚无已授权入库的物料';
    },
    pickApproved() {
      if (S.asset && S.asset.approvedForEvent) return S.asset;
      return null;
    },
    upsert(row) {
      const i = S.ledger.findIndex(r => r.id === row.id);
      if (i >= 0) S.ledger[i] = row; else S.ledger.push(row);
    },
    select(row) {
      S.asset = row;
      this.renderLedger();
      this.renderReport();
      this.renderBatch();
      this.renderEventNote();
      updateFlow();
    },
    judge(row) {
      return runJudge('compliance', { assetId: row.id }, $('#comp-judge') || h('div'), '版权风险定级', 'compliance:' + row.id).then(() => {
        if (S.asset && S.asset.id === row.id && !$('#comp-judge')) this.renderReport();
      });
    },
    upload(file) {
      const okType = /\.(png|jpe?g|svg)$/i.test(file.name) || /image\/(png|jpeg|svg\+xml)/.test(file.type);
      if (!okType) { toast('仅支持 PNG、JPEG、SVG', 'bad'); return; }
      if (file.size > 8 * 1024 * 1024) { toast('文件超过 8 MiB', 'bad'); return; }
      const dz = $('#dropzone');
      dz.classList.add('busy');
      const reader = new FileReader();
      reader.addEventListener('load', async () => {
        try {
          const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || '上传作品';
          const row = await command('api/compliance/inspect', { base64: String(reader.result), fileName: file.name.slice(0, 120), name },'只读查验「'+name+'」并登记到本馆台账。');
          this.upsert(row);
          S.sample = null;
          this.select(row);
          toast('已登记 · ' + ((CODE[row.code] || {}).t || row.code), 'ok');
        } catch (e) {
          toast(e.message, 'bad');
        } finally {
          dz.classList.remove('busy');
        }
      });
      reader.addEventListener('error', () => { dz.classList.remove('busy'); toast('读取文件失败', 'bad'); });
      reader.readAsDataURL(file);
    },
    async batch(btn) {
      btn.classList.add('busy');
      try {
        S.batch = await post('api/compliance/batch-samples', {});
        S.batchFilter = 'all';
        $('#batch').hidden = false;
        $('#batch-sub').textContent = `${S.batch.correct}/${S.batch.scored} 与预期一致 · 只计分，不写台账`;
        this.renderBatch();
      } catch (e) { toast(e.message, 'bad'); } finally { btn.classList.remove('busy'); }
    },
    renderBatch() {
      const d = S.batch;
      if (!d) return;
      const counts = {};
      d.rows.forEach(r => { counts[r.code] = (counts[r.code] || 0) + 1; });
      const stat = clear($('#batch-stat'));
      const bar = h('div', { class: 'bs-bar', role: 'img', 'aria-label': '四态分布' });
      const legend = h('div', { class: 'bs-legend' });
      Object.keys(CODE).forEach(k => {
        if (!counts[k]) return;
        const seg = h('i');
        seg.style.width = (counts[k] / d.rows.length * 100) + '%';
        seg.style.background = CODE[k].color;
        bar.append(seg);
        const lg = h('span', { class: 'num' }, `${CODE[k].t} ${counts[k]}`);
        lg.style.setProperty('--c', CODE[k].color);
        legend.append(lg);
      });
      stat.append(h('div', { class: 'bs-line' }, h('span', { class: 'bs-acc num' }, (Math.round(d.accuracy * 1000) / 10) + '%'),
        h('span', null, `判定准确率 · ${d.correct}/${d.scored} 件与预期一致 · 共 ${d.total} 件`)), bar, legend);
      const f = clear($('#batch-filter'));
      f.append(h('button', { type: 'button', class: 'chip', 'data-f': 'all', 'aria-pressed': String(S.batchFilter === 'all') }, '全部 ', h('span', { class: 'num muted' }, d.rows.length)));
      Object.keys(CODE).filter(k => counts[k]).forEach(k => f.append(h('button', { type: 'button', class: 'chip', 'data-f': k, 'aria-pressed': String(S.batchFilter === k) }, CODE[k].t + ' ', h('span', { class: 'num muted' }, counts[k]))));
      const ul = clear($('#batch-list'));
      d.rows.filter(r => S.batchFilter === 'all' || r.code === S.batchFilter).forEach(r => {
        const c = CODE[r.code] || { t: r.code, c: '' };
        ul.append(h('li', null, h('button', { type: 'button', 'data-sample': r.sampleName, 'aria-selected': String(Boolean(S.sample && S.sample.sampleName === r.sampleName)) },
          h('img', { src: rel('samples/' + encodeURIComponent(r.sampleName)).href, alt: '', loading: 'lazy' }),
          h('span', { class: 'mono' }, r.sampleName),
          h('span', { class: 'badge ' + c.c }, c.t),
          h('span', { class: r.correct ? 'yes' : 'err', title: r.correct ? '与预期一致' : '与预期不符' }, icon(r.correct ? 'check' : 'x')))));
      });
    },
    renderLedger() {
      const tbl = clear($('#ledger-table'));
      tbl.append(h('thead', null, h('tr', null, h('th', null, '作品名'), h('th', null, '格式'), h('th', null, '显式'), h('th', null, '隐式'), h('th', null, '分级'), h('th', null, '入库'))));
      const tb = h('tbody');
      const yes = (v, ok, no) => v === true ? h('span', { class: 'tick yes' }, icon('check'), ok) : v === null || v === undefined ? h('span', { class: 'no' }, '待判定') : h('span', { class: 'no' }, no);
      S.ledger.slice().reverse().forEach(r => {
        const c = CODE[r.code] || { t: r.code, c: '' };
        const name = (r.meta && r.meta.name) || (r.origin && r.origin.sampleName) || '未命名';
        tb.append(h('tr', { 'data-id': r.id, tabindex: 0, 'aria-selected': String(Boolean(S.asset && S.asset.id === r.id)) },
          h('td', { class: 'name', title: name }, name, r.action === 'stamp' ? h('span', { class: 'muted', style: 'font:12px var(--sans)' }, ' · 补标副本') : null),
          h('td', { class: 'mono' }, r.format),
          h('td', null, yes(r.visible, '有', '无')),
          h('td', null, yes(r.implicit, r.complete ? '完整' : '待复核', '无')),
          h('td', null, h('span', { class: 'badge ' + c.c }, c.t)),
          h('td', null, r.approvedForEvent ? h('span', { class: 'tick yes' }, icon('check'), '已入库') : h('span', { class: 'no' }, '—'))));
      });
      if (!S.ledger.length) tb.append(h('tr', null, h('td', { colspan: 6, class: 'empty' }, '暂无登记')));
      tbl.append(tb);
    },
    renderReport() {
      const root = clear($('#report'));
      const row = S.asset || S.sample;
      $('#print-audit').disabled=true;
      window.MoyiReport.report(row);
      if (!row) {
        root.append(h('div', { class: 'report-empty' }, icon('scan'), '送检作品或选择台账记录，即可查看原件检测报告。'));
        return;
      }
      const isSample = !S.asset;
      const c = CODE[row.code] || { t: row.code, c: '', i: 'info' };
      const fig = h('figure', { class: 'rp-fig' });
      const sampleName = isSample ? row.sampleName : (row.origin && row.origin.sampleName);
      const show = u => {
        fig.append(h('img',{src:u, alt:row.meta?.name || sampleName || '作品预览'}));
        if (row===(S.asset||S.sample)) {window.MoyiReport.report(row,u);$('#print-audit').disabled=false;}
      };
      if (isSample) show(rel('samples/' + encodeURIComponent(sampleName)).href);
      else blobUrl(row.downloadUrl).then(show).catch(() => {fig.append(h('span', {class:'muted'}, '预览不可用'));if(row===S.asset)$('#print-audit').disabled=false;});
      const name = isSample ? row.sampleName : ((row.meta && row.meta.name) || sampleName || '未命名作品');
      const cls = row.classification || {};
      const sub = h('div', { class: 'rp-sub' }, h('span', { class: 'badge lg ' + c.c }, icon(c.i), c.t),
        cls.risk_level ? h('span', { class: 'badge' }, '风险 ' + (RISK[cls.risk_level] || cls.risk_level)) : null,
        !isSample && row.action === 'stamp' ? h('span', { class: 'badge b-pass' }, icon('stamp'), '补标副本') : null,
        !isSample && row.approvedForEvent ? h('span', { class: 'badge b-pass' }, icon('check'), '已入活动物料库') : null,
        isSample ? h('span', { class: 'badge' }, '示范样本 · 未登记') : null);

      const kv = h('dl', { class: 'kv' });
      const kvRow = (k, v, wide) => kv.append(h('div', { class: wide ? 'wide' : null }, h('dt', null, k), h('dd', null, v)));
      kvRow('格式', h('span', { class: 'mono' }, row.format || '—'));
      kvRow('分辨率', row.width ? h('span', { class: 'num' }, `${row.width} × ${row.height} px`) : '—');
      kvRow('文件大小', h('span', { class: 'num' }, fmtBytes(row.bytes)));
      kvRow('登记', isSample ? '—' : h('span', { class: 'num' }, fmtTime(row.at)));
      if (!isSample && row.meta) {
        if (row.origin?.guideRef) kvRow('导览出处',row.origin.guideRef.citations.join('、'));
        if (row.meta.source) kvRow('素材来源', cleanText(row.meta.source));
        if (row.meta.license) kvRow('权属声明（待核实）', window.MoyiReport.claim(row.meta.license),true);
      }
      let markText;
      if (row.visible === true) {
        const bx = row.box;
        markText = h('span', { class: 'yes num' }, '已检出' + (bx ? ` · ${bx.side} · 坐标 (${bx.x}, ${bx.y}) · ${bx.width}×${bx.height} px` : ''));
      } else if (row.visible === false) markText = h('span', { class: 'err' }, '未检出画面显式角标');
      else markText = h('span', { class: 'muted' }, '当前解码无法判定');
      kvRow('显式角标', markText, true);

      const rec = row.record || {};
      const f7 = h('dl', { class: 'f7' });
      FIELDS7.forEach(k => {
        const v = rec[k];
        f7.append(h('div', null, h('dt', null, cleanText(k)), h('dd', { class: v ? null : 'empty-v' }, window.MoyiReport.field(k,v))));
      });
      const implicitState = row.implicit ? (row.complete ? h('span', { class: 'yes' }, '已检出 · 必填项已核对') : h('span', { style: 'color:var(--amber)' }, '已检出 · 字段待复核')) : h('span', { class: 'muted' }, '未检出隐式标识');

      const sig = h('div', { class: 'signals' });
      const sigRow = (k, list, cls) => {
        if (!list || !list.length) return;
        const r = h('div', { class: 'row' }, h('span', null, k));
        list.forEach(s => r.append(h('span', { class: 'chip ' + (cls || 'ev-chip') }, cleanText(s))));
        sig.append(r);
      };
      sigRow('元数据', row.sources);
      sigRow('AI 信号', row.ai_signals);
      sigRow('非 AI 信号', row.non_ai_signals);
      sigRow('版权提示', row.copyright_flags, 'risk-chip');

      root.append(h('div', { class: 'report' },
        h('div', { class: 'rp-head' }, fig, h('div', null, h('h3', { class: 'rp-title' }, name), sub, window.MoyiReport.judgement(row))),
        kv,
        h('div', { class: 'f7-title' }, h('span', null, '隐式标识 · 七个字段'), implicitState),
        window.MoyiReport.verification(row),
        h('details',{class:'field-detail'},h('summary',null,'查看标识字段与证据'),f7, sig),
        this.panels(row, isSample),
        h('div', { id: 'comp-judge', class: 'judge-slot' })));
      if (!isSample) judgeOrButton($('#comp-judge'), 'compliance:' + row.id, '版权风险定级', () => this.judge(row));
    },
    panels(row, isSample) {
      const wrap = h('div');
      if (isSample) {
        const btn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('file'), '登记送检此样本');
        btn.addEventListener('click', async () => {
          busy(btn, true);
          try {
            const r = await command('api/compliance/inspect', { sampleName: row.sampleName },'登记查验这份馆藏样本。');
            this.upsert(r);
            S.sample = null;
            this.select(r);
          } catch (e) { toast(e.message, 'bad'); } finally { busy(btn, false); }
        });
        wrap.append(h('div', { class: 'rp-actions' }, btn, h('span', { class: 'sec-note', style: 'align-self:center' }, row.expected ? `预期：显式 ${row.expected.visible ? '有' : '无'} · 隐式 ${row.expected.implicit ? '有' : '无'}` : '')));
        return wrap;
      }
      if (row.action === 'stamp') {
        const dl = h('button', { type: 'button', class: 'btn btn-bronze' }, icon('download'), '下载补标副本');
        dl.addEventListener('click', () => download(row.downloadUrl, `墨以-合规副本-${safeName(row.meta && row.meta.name)}.${String(row.format).toLowerCase() === 'jpeg' ? 'jpg' : String(row.format).toLowerCase()}`, dl));
        wrap.append(h('div', { class: 'panel panel-ok' },
          h('h4', null, icon('check'), '已另存副本 · 标识读回校验通过'),
          h('div', { class: 'rp-actions', style: 'margin-top:4px' }, dl, row.approvedForEvent ? h('span', { class: 'badge b-pass lg' }, icon('shield'), '已登记活动授权') : null)));
      }
      const canApprove = ['COMPLIANT_PASS', 'ORIGINAL_VERIFIED'].includes(row.code) && !row.approvedForEvent;
      if (row.code === 'HIGH_RISK_BLOCKED') {
        wrap.append(h('div', { class: 'panel panel-block' }, icon('x'), '命中版权红线：禁止补标、禁止入库为活动物料。'));
      } else if (row.protected) {
        wrap.append(h('div', { class: 'panel panel-lock' }, icon('lock'), '已有标识只读保护，严禁覆盖或去除'));
      } else if (row.code === 'LABEL_REQUIRED') {
        wrap.append(this.stampPanel(row));
      } else if (row.code === 'ORIGINAL_VERIFIED') {
        wrap.append(h('div', { class: 'panel panel-warn' }, icon('info'), '未检出 AI 信号，入库前仍须核实原创来源与许可。'));
      }
      const parent = S.ledger.find(x=>x.id===row.parentId);
      if(parent){
        const orig=S.ledger.find(x=>x.id===parent.parentId&&x.action==='inspect')||parent;
        const save=h('button',{type:'button',class:'btn btn-quiet btn-sm'},icon('download'),'下载未改原件');
        save.addEventListener('click',()=>download(orig.downloadUrl,null,save));
        wrap.append(h('div',{class:'rp-actions'},save));
      }
      if (canApprove) {
        const source=h('input',{placeholder:'注明作者或馆藏出处',maxlength:200,'aria-label':'素材来源'});
        const license=h('input',{placeholder:'授权范围及凭据',maxlength:120,'aria-label':'许可依据'});
        if(!row.meta.source) wrap.append(h('label',{class:'field'},h('span',null,'素材来源'),source));
        if(!row.meta.license) wrap.append(h('label',{class:'field'},h('span',null,'许可依据'),license));
        const authorize=h('input',{type:'checkbox',id:'authorize-asset'});
        const ap = h('button', { type: 'button', class: 'btn btn-bronze', disabled:true, id:'authorize-continue' }, icon('check'), '确认授权并策划活动');
        authorize.addEventListener('change',()=>ap.disabled=!authorize.checked);
        for(const field of [source,license])field.addEventListener('input',()=>{
          authorize.checked=false;ap.disabled=true;
        });
        wrap.append(h('label',{class:'check-line'},authorize,'我已核对来源和许可，确认此作品可用于活动'));
        ap.addEventListener('click', async () => {
          busy(ap, true);
          try {
            if(!authorize.checked)return;
            const r = await command('api/compliance/inspect', { inspectionId: row.id, source:source.value,license:license.value, approvedForEvent:true,confirmed:true });
            this.upsert(r);
            this.select(r);
            Act4.enterFromAsset();
            toast('授权已登记，请确认活动安排', 'ok');
          } catch (e) { toast(e.message, 'bad'); } finally { busy(ap, false); }
        });
        wrap.append(h('div', { class: 'rp-actions' }, ap));
      }
      if (row.action !== 'stamp') {
        const dlo = h('button', { type: 'button', class: 'btn btn-quiet btn-sm' }, icon('download'), '下载原件字节');
        dlo.addEventListener('click', () => download(row.downloadUrl, null, dlo));
        wrap.append(h('div', { class: 'rp-actions' }, dlo));
      }
      return wrap;
    },
    stampPanel(row) {
      const fmt = String(row.format || '').toUpperCase();
      const opts = PLACEMENTS[fmt] || [];
      const places = h('div', { class: 'place-row', role: 'radiogroup', 'aria-label': '写入位置' });
      opts.forEach((p, i) => places.append(h('label', null, h('input', { type: 'radio', name: 'placement', value: p, checked: i === 0 }), h('span', { class: 'mono' }, `${fmt} ${p === 'APP1' ? 'APP1 · XMP' : p}`))));
      const visible = row.visible === true;
      const approve = h('input', { type: 'checkbox', disabled: !visible||!row.meta.source||!row.meta.license });
      const btn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('stamp'), '确认有权处理并另存补标副本');
      btn.addEventListener('click', async () => {
        const pick = places.querySelector('input:checked');
        busy(btn, true);
        try {
          const body = { inspectionId: row.id, owned:true, approvedForEvent: approve.checked && visible, confirmed:approve.checked };
          if (pick) body.placement = pick.value;
          const copy = await command('api/compliance/stamp', body,'对已确认有权使用的文件另存补标副本。');
          this.upsert(copy);
          this.select(copy);
          this.judge(copy);
          if(copy.approvedForEvent)Act4.enterFromAsset();
          toast('已生成补标副本', 'ok');
        } catch (e) { toast(e.message, 'bad'); } finally { busy(btn, false); }
      });
      return h('div', { class: 'panel panel-stamp' },
        h('h4', null, icon('stamp'), '原字节合规补标'),
        h('p', { class: 'sec-note', style: 'margin:0 0 8px' }, '仅向副本追加标识，保留原件及原始像素'),
        places,
        h('label', { class: 'check-line' }, approve, h('span', null, '补标后直接授权入库为活动物料')),
        visible ? null : h('p', { class: 'sec-note', style: 'margin:-6px 0 10px;color:var(--amber)' }, '画面缺显式角标：追加隐式标识不会改变画面，也不会自动过审'),
        btn);
    }
  };

  // ---------------------------------------------------------------- 幕四
  const Act4 = {
    init() {
      $('#activity-select').addEventListener('change', e => this.choose(e.target.value, true));
      $('#toggle-new-activity').addEventListener('click', () => this.toggleForm());
      $('#new-activity').addEventListener('input',e=>{
        if(e.target.id!=='publish-consent'){this.dirty=true;$('#publish-consent').checked=false;}
      });
      for(const [id,target] of [['jump-ck','#ck-title'],['jump-roster','#roster-title']]){
        $('#'+id).addEventListener('click',()=>{
          $(target).closest('section').scrollIntoView({block:'start'});
          $(target).tabIndex=-1;
          $(target).focus({preventScroll:true});
        });
      }
      $('#na-buildings').addEventListener('change',()=>this.renderGuideRef());
      $('#na-cancel').addEventListener('click', () => this.toggleForm(false));
      $('#new-activity').addEventListener('submit', e => { e.preventDefault(); this.create(); });
      $('#event-tabs').addEventListener('click', e => {
        const b = e.target.closest('[data-tab]');
        if (!b) return;
        S.tab = b.dataset.tab;
        this.renderTabs();
      });
      $('#checkin-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(this.codeTimer); this.checkin($('#checkin-input').value); });
      $('#checkin-input').addEventListener('input',e=>{
        clearTimeout(this.codeTimer);
        const value=e.target.value.trim(),eventId=S.aId;
        if(/^MY-[A-Z0-9]{4}$/i.test(value))this.codeTimer=setTimeout(()=>{
          if(S.aId===eventId&&$('#checkin-input').value.trim()===value)this.checkin(value);
        },350);
      });
      $('#scan-ticket').addEventListener('click',()=>{
        const current=S.aId;
        window.SaigEnterprise.openScanner({title:'本场扫码核销',onScan:value=>{
          if(S.aId===current)this.checkin(value);
        }});
      });
      $('#export-roster').addEventListener('click',e=>{
        const a=this.cur();
        if(a)download('api/events/activities/'+encodeURIComponent(a.id)+'/registrations.csv',safeName(a.title)+'-签到表.csv',e.currentTarget);
      });
      $$('[data-remind]').forEach(b => b.addEventListener('click', () => this.remind(b.dataset.remind, b)));
      $('#roster').addEventListener('click', e => { const b = e.target.closest('[data-ck]'); if (b) this.checkin(b.dataset.ck, b); });
      this.render();
    },
    onShow() { this.renderAssetsPick(); if (!this.cur()) this.renderMasthead(); },
    cur() { return S.activities.find(a => a.id === S.aId) || null; },
    renderSelect() {
      const sel = clear($('#activity-select'));
      if (!S.activities.length) { sel.append(h('option', { value: '' }, '尚无活动')); sel.disabled = true; return; }
      sel.disabled = false;
      S.activities.forEach(a => sel.append(h('option', { value: a.id }, `${a.title} · ${a.dateText} · 余 ${a.remaining}`)));
      sel.value = S.aId || '';
    },
    async choose(id, focus) {
      S.aId = id;
      S.summary = null;
      this.render();
      updateFlow();
      if (focus && id) {
        try { const r = await post('api/workspace/focus', { activityId: id }); S.ws = r.workspace; }
        catch (e) { toast('同步游客端失败：' + e.message, 'bad'); }
      }
    },
    refresh(changedId, type) {
      this.renderSelect();
      this.renderMasthead();
      this.renderDesk(changedId === S.aId && type === 'checkin_updated');
      if (S.tab === 'summary' && changedId === S.aId) this.renderTabs();
    },
    render() {
      this.renderSelect();
      this.renderMasthead();
      this.renderTabs();
      this.renderDesk();
      const a = this.cur();
      if (a) judgeOrButton($('#event-judge'), 'event:' + a.id, '排期与合规', () => this.judge());
      else clear($('#event-judge'));
    },
    judge() {
      const a = this.cur();
      if (a) return runJudge('event', { activityId: a.id }, $('#event-judge'), '排期与合规', 'event:' + a.id);
    },
    assetName(id) {
      const r = S.ledger.find(x => x.id === id);
      return r ? ((r.meta && r.meta.name) || id.slice(0, 12)) : id.slice(0, 12);
    },
    renderMasthead() {
      const m = clear($('#masthead'));
      const a = this.cur();
      $('#act-4').classList.toggle('no-events', !a);
      if (!a) {
        const entry = S.buildings.find(b => b.id === S.bId) || S.buildings[0];
        const name = entry ? L(entry.name, 'zh') : '';
        const photo = entry?.image ? activityImage({ title: name, buildingIds: [entry.id] }) : null;
        m.append(h('div', { class: 'empty event-start' },
          photo,
          h('div', { class: 'event-start-text' },
            h('p', { class:'kicker' }, name ? '导览选址 · ' + name : '江岸老街'),
            h('h3', null, '还没有已发布的活动'),
            h('p', null, '新建主题活动，选好导览建筑，填写时间和集合地点。若要使用文创作品，请先登记活动授权。'),
            h('p', null, '确认发布后，这里会显示专属报名码、行前提醒和核销名单。'))));
        return;
      }
      const bRow = h('div', { class: 'mh-row' }, h('span', { class: 'kicker' }, '联动建筑'));
      (a.buildingIds || []).forEach(id => bRow.append(h('span', { class: 'chip chip-static' }, icon('pin'), bName(id))));
      if (!(a.buildingIds || []).length) bRow.append(h('span', { class: 'muted' }, '—'));
      const aRow = h('div', { class: 'mh-row' }, h('span', { class: 'kicker' }, '活动物料'));
      (a.approvedAssetIds || []).forEach(id => aRow.append(h('span', { class: 'badge b-pass' }, icon('shield'), this.assetName(id))));
      if (!(a.approvedAssetIds || []).length) aRow.append(h('span', { class: 'muted' }, '—'));
      m.append(
        activityImage(a),
        h('p', { class: 'kicker' }, [a.sample?'示例场次 · 报名为演示数据':'江岸老街 · 主题活动', a.plan && a.plan.subtitle].filter(Boolean).join(' · ')),
        h('h3', { class: 'mh-title' }, a.title),
        h('div', { class: 'mh-meta' },
          h('span', null, icon('calendar'), a.dateText),
          h('span', null, icon('pin'), a.location),
          h('span', { class: 'num' }, icon('users'), `报名 ${a.registered ?? '—'} / ${a.capacity} · 余位 ${a.remaining}`)),
        bRow, aRow,
        h('span', { class: 'privacy' }, icon('lock'), '报名信息仅用于本活动，按活动独立隔离存储'));
    },
    renderTabs() {
      $$('#event-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)));
      const panel = clear($('#event-panel'));
      const a = this.cur();
      if (!a) return;
      if (S.tab === 'plan') panel.append(this.planView(a));
      if (S.tab === 'copy') panel.append(this.copyView(a));
      if (S.tab === 'poster') panel.append(this.posterView(a));
      if (S.tab === 'summary') this.summaryView(a, panel);
    },
    planView(a) {
      const p = a.plan || {};
      const pos = p.positioning || {};
      const root = h('div');
      if (pos.coreValue) root.append(h('p', { class: 'lede' }, pos.coreValue));
      const meta = h('dl', { class: 'facts', style: 'max-width:none' });
      [['定位', pos.tone], ['人群', pos.targetAudience], ['规模', pos.scale], ['类别', pos.categoryLabel]].forEach(r => { if (r[1]) meta.append(h('div', null, h('dt', null, r[0]), h('dd', null, r[1]))); });
      root.append(meta);
      if ((pos.highlights || []).length) {
        const ol = h('ol', { class: 'hl-list' });
        pos.highlights.forEach(x => ol.append(h('li', null, x)));
        root.append(h('section', { class: 'plan-sec' }, h('h4', null, '体验亮点'), ol));
      }
      if ((p.route || []).length) {
        const ul = h('ul', { class: 'route-list' });
        p.route.forEach((r, i) => ul.append(h('li', null, h('span', { class: 'idx' }, pad2(i + 1)), h('span', null, h('strong', { style: 'font-family:var(--serif);font-weight:500' }, r.name), h('span', { class: 'muted' }, ' · ' + (r.address || '') + (r.observation ? ' · ' + r.observation : '')+(r.guideRef?.citations?.length?' · 出处 '+r.guideRef.citations.join('、'):''))))));
        root.append(h('section', { class: 'plan-sec' }, h('h4', null, '走读路线'), ul));
      }
      if ((p.timeline || []).length) {
        const ol = h('ol', { class: 'timeline' });
        p.timeline.forEach(s => {
          const tasks = h('ul', { class: 'tl-tasks' });
          (s.tasks || []).forEach(t => tasks.append(h('li', null, t)));
          ol.append(h('li', null, h('div', null, h('div', { class: 'tl-stage' }, s.stage), h('div', { class: 'tl-focus' }, s.focus)), tasks));
        });
        root.append(h('section', { class: 'plan-sec' }, h('h4', null, '筹备时间线'), ol));
      }
      const table = (title, cols, rows) => {
        if (!rows || !rows.length) return;
        const t = h('table', { class: 'ledger' }, h('thead', null, h('tr', null, cols.map(c => h('th', null, c[1])))));
        const tb = h('tbody');
        rows.forEach(r => tb.append(h('tr', null, cols.map(c => h('td', {dataset:{term:c[1]}}, r[c[0]] == null ? '' : cleanText(r[c[0]]))))));
        t.append(tb);
        root.append(h('section', { class: 'plan-sec' }, h('h4', null, title), h('div', { class: 'table-wrap' }, t)));
      };
      table('流程分工', [['zone', '环节'], ['flow', '流程'], ['staff', '人员']], p.routeAndRoles);
      table('物料清单', [['category', '类别'], ['item', '物料'], ['quantity', '数量'], ['owner', '负责'], ['note', '备注']], p.materials);
      table('风险预案', [['risk', '风险'], ['level', '等级'], ['trigger', '触发'], ['plan', '预案']], p.risks);
      root.append(h('p', { class: 'sec-note' }, 'AI辅助生成 · 以主办方确认的排期为准'));
      return root;
    },
    copyView(a) {
      const root = h('div');
      const xhsTitle = a.plan && a.plan.copywriting && a.plan.copywriting.xiaohongshu && a.plan.copywriting.xiaohongshu.title;
      [['微信社群', a.copy && a.copy.wechat], ['小红书', (xhsTitle ? xhsTitle + '\n\n' : '') + ((a.copy && a.copy.xiaohongshu) || '')], ['线下展板', a.copy && a.copy.board]].forEach(([name, text]) => {
        if (!text) return;
        const btn = h('button', { type: 'button', class: 'btn btn-quiet btn-sm' }, icon('copy'), '一键复制');
        btn.addEventListener('click', async () => toast((await copyText(text)) ? `已复制${name}文案` : '复制失败', 'ok'));
        root.append(h('section', { class: 'copy-block' }, h('div', { class: 'copy-head' }, h('strong', null, name), h('span', { class: 'sec-note num' }, text.length + ' 字'), btn), h('p', { class: 'copy-text' }, text)));
      });
      return root;
    },
    posterView(a) {
      const u = rel(a.posterUrl);
      u.searchParams.set('r', a.updatedAt || Date.now());
      const dl = h('button', { type: 'button', class: 'btn btn-quiet' }, icon('download'), '下载海报 SVG');
      dl.addEventListener('click', () => download(a.posterUrl, `墨以-活动海报-${safeName(a.title)}.svg`, dl));
      return h('div', { class: 'poster-wrap' },
        h('img', { src: u.href, alt: a.title + ' 活动海报', loading: 'lazy' }),
        h('div', { class: 'poster-side' },
          h('span', { class: 'badge b-ai' }, a.posterLabel || 'AI辅助生成'),
          h('p', { style: 'margin:0' }, '杂志版海报含建筑纹样、主题、时间地点、用途声明与本房间报名码。'),
          dl));
    },
    async summaryView(a, panel) {
      panel.append(h('div', { class: 'judge-loading' }, icon('refresh'), '汇总中…'));
      try {
        const { summary: s } = await api(`api/events/activities/${encodeURIComponent(a.id)}/summary`);
        if (S.tab !== 'summary' || S.aId !== a.id) return;
        clear(panel);
        const stat = h('div', { class: 'stat-line' });
        [['报名', s.registered], ['已核销', s.checkedIn], ['到场率', Math.round((s.attendanceRate || 0) * 100) + '%'], ['余位', s.remaining], ['行前提醒', s.reminderCount]]
          .forEach(([k, v]) => stat.append(h('div', null, h('b', { class: 'num' }, v), h('span', null, k))));
        panel.append(stat, h('p', { class: 'lede' }, s.recap || ''));
        if ((s.route || []).length) {
          const ul = h('ul', { class: 'route-list' });
          s.route.forEach((r, i) => ul.append(h('li', null, h('span', { class: 'idx' }, pad2(i + 1)), h('span', null, r.name, h('span', { class: 'muted' }, ' · ' + (r.observation || r.address || ''))))));
          panel.append(h('section', { class: 'plan-sec' }, h('h4', null, '联动建筑路线'), ul));
        }
        if ((s.assets || []).length) {
          const ul = h('ul', { class: 'route-list' });
          s.assets.forEach((x, i) => ul.append(h('li', null, h('span', { class: 'idx' }, pad2(i + 1)), h('span', null, x.name, ' ', h('span', { class: 'badge b-pass' }, '已核对')))));
          panel.append(h('section', { class: 'plan-sec' }, h('h4', null, '文创物料'), ul));
        }
        if (s.next) panel.append(h('div', { class: 'panel panel-warn' }, icon('info'), h('span', null, '复盘建议：' + s.next)));
      } catch (e) { clear(panel).append(h('p', { class: 'err' }, e.message)); }
    },
    renderDesk(flashCheckin) {
      const a = this.cur();
      const counter = $('#ck-counter');
      const qr = clear($('#event-qr'));
      const rl = clear($('#rm-list'));
      const tbl = clear($('#roster'));
      $$('[data-remind]').forEach(b => { b.disabled = !a; });
      for(const el of $$('#checkin-input,#checkin-form button,#scan-ticket,#export-roster,[data-remind]'))el.disabled = !a;
      for(const btn of $$('.event-jump button'))btn.disabled=!a;
      if (!a) { counter.textContent = ''; $('#rm-count').textContent = ''; return; }
      clear(counter).append('已签到 ', h('b', null, a.checkedIn ?? 0), ' / 报名 ', h('b', null, a.registered ?? 0), ' · 余位 ', h('b', null, a.remaining));
      const link = new URL(a.registrationPath, roomBase()).href;
      const copyBtn = h('button', { type: 'button', class: 'btn btn-quiet btn-sm' }, icon('copy'), '复制链接');
      copyBtn.addEventListener('click', async () => toast((await copyText(link)) ? '报名链接已复制' : '复制失败', 'ok'));
      const bigBtn = h('button', { type: 'button', class: 'btn btn-quiet btn-sm' }, icon('qr'), '放大');
      bigBtn.addEventListener('click', () => openQr('event'));
      qr.append(
        byteLen(link) <= 450 ? h('img', { src: qrSrc(link), alt: '活动报名二维码', width: 132, height: 132 }) : h('span', { class: 'err' }, '链接过长'),
        h('div', { class: 'eqr-side' }, h('span', null, '游客扫码进入手机报名页'), h('span', { class: 'eqr-url' }, a.title),
          isLocalHost() ? h('span', { style: 'color:var(--amber);font-size:11.5px' }, '本机地址仅限本机访问，手机请用局域网或线上地址') : null,
          h('div', { class: 'eqr-btns' }, copyBtn, bigBtn)));
      const rms = (a.reminders || []).slice().reverse();
      $('#rm-count').textContent = rms.length ? `已写入 ${rms.length} 次` : '';
      rms.slice(0, 4).forEach(r => rl.append(h('li', null, h('time', { class: 'num' }, `${fmtTime(r.at)} · ${r.kind === 'before2h' ? '出发提醒' : '行前提醒'} · 写入 ${r.count ?? '—'} 张票`), r.message)));
      tbl.append(h('thead', null, h('tr', null, h('th', null, '昵称'), h('th', null, '联系方式'), h('th', null, '核销码'), h('th', null, '状态'), h('th', null, ''))));
      const tb = h('tbody');
      const regs = (a.registrations || []).slice().sort((x, y) => String(y.registeredAt).localeCompare(String(x.registeredAt)));
      regs.forEach((r, i) => {
        const tr = h('tr', { class: flashCheckin && r.checkedIn && i < 50 && r.checkedInAt && Date.now() - new Date(r.checkedInAt) < 4000 ? 'flash' : null },
          h('td', { style: 'font-family:var(--serif)' }, r.name),
          h('td', { class: 'num muted' }, mask(r.contact)),
          h('td', { class: 'code' }, r.ticketCode),
          h('td', null, h('span', { class: 'badge ' + (r.checkedIn ? 'b-pass' : 'b-label') }, r.checkedIn ? '已核销入场' : '待核销')),
          h('td', null, r.checkedIn ? h('span', { class: 'muted num', style: 'font-size:12px' }, fmtTime(r.checkedInAt)) : h('button', { type: 'button', class: 'btn btn-quiet btn-sm', 'data-ck': r.ticketCode }, '一键核销')));
        tb.append(tr);
      });
      if (!regs.length) tb.append(h('tr', null, h('td', { colspan: 5, class: 'empty' }, '暂无报名')));
      tbl.append(tb);
    },
    async checkin(code, btn) {
      const a = this.cur();
      const ticketCode = String(code || '').trim().toUpperCase();
      const out = $('#checkin-result');
      if(!a||!ticketCode||this.checking)return;
      this.checking=true;
      const b = btn || $('#checkin-form button');
      busy(b, true);
      try {
        const r = await command(`api/events/activities/${encodeURIComponent(a.id)}/checkin`, { ticketCode }, '核销「'+a.title+'」的入场凭证 '+ticketCode+'。', 'gate-'+ticketCode);
        if(S.aId!==a.id)return;
        clear(out).className = 'ck-result ' + (r.alreadyCheckedIn ? 'warn' : 'ok');
        out.append(icon(r.alreadyCheckedIn ? 'info' : 'check'), h('span', null, r.alreadyCheckedIn ? `${r.ticketCode} 已核销过，不重复计数` : `${r.ticketCode} 核销成功 · 已核销入场`));
        $('#checkin-input').value = '';
        const { activity } = await api(`api/events/activities/${encodeURIComponent(a.id)}`);
        const i = S.activities.findIndex(x => x.id === activity.id);
        if (i >= 0) S.activities[i] = activity;
        this.refresh(a.id, 'checkin_updated');
      } catch (e) {
        clear(out).className = 'ck-result bad';
        out.append(icon('x'), h('span', null, e.message));
      } finally { this.checking=false; busy(b, false); }
    },
    async remind(kind, btn) {
      const a = this.cur();
      if (!a) return;
      busy(btn, true);
      try {
        const { reminder } = await command(`api/events/activities/${encodeURIComponent(a.id)}/reminders`, { kind },'向本场未签到报名者的票夹发送提醒。');
        toast(`已向 ${reminder.count} 张未核销票写入提醒`, 'ok');
        const { activity } = await api(`api/events/activities/${encodeURIComponent(a.id)}`);
        const i = S.activities.findIndex(x => x.id === activity.id);
        if (i >= 0) S.activities[i] = activity;
        this.renderDesk();
      } catch (e) { toast(e.message, 'bad'); } finally { busy(btn, false); }
    },
    toggleForm(force) {
      const f = $('#new-activity');
      const open = force === undefined ? f.hidden : force;
      f.hidden = !open;
      $('#toggle-new-activity').setAttribute('aria-expanded', String(open));
      $('#publish-consent').checked=false;
      if (open) {
        if(!this.dirty)this.renderBuildingsPick(); this.renderAssetsPick();
        if(!$('#na-date').value)$('#na-date').value=this.nextSaturday();
        $('#na-title').focus();
      }
    },
    renderBuildingsPick(preset) {
      const root = clear($('#na-buildings'));
      const pick = new Set(preset || [S.bId]);
      S.buildings.forEach(b => root.append(h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: b.id, checked: pick.has(b.id) }), L(b.name, 'zh'))));
    },
    renderAssetsPick(preset) {
      const root = $('#na-assets');
      const prev = new Set($$('input:checked', root).map(i => i.value));
      clear(root);
      const list = approvedRows();
      if (!list.length) { root.append(h('span', { class: 'muted', style: 'font-size:13px' }, '尚无已授权入库的物料，可先在 03 合规自查中补标入库')); return; }
      const pick = preset ? new Set(preset) : prev;
      list.slice().reverse().forEach(r => root.append(h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: r.id, checked: pick.has(r.id) }), icon('shield'), (r.meta && r.meta.name) || r.id.slice(0, 12), h('span', { class: 'mono muted', style: 'font-size:11px' }, r.format))));
    },
    nextSaturday() {
      const d = new Date(Date.now()+8*3600000);
      d.setUTCDate(d.getUTCDate()+((6 - d.getUTCDay() + 7) % 7 || 7));
      return d.toISOString().slice(0,10)+' 14:30';
    },
    enterFromAsset() {
      const asset = Act3.pickApproved();
      if(!asset){toast('请先核实并授权当前物料','bad');return;}
      const bId=asset.origin?.buildingId || S.bId;
      this.enterFromBuilding(bId,asset,asset.origin?.guideRef);
    },
    async enterFromBuilding(bId,asset,ref) {
      const b=B(bId);
      if (!b) {toast('该地标已变动，请重新选取','bad');return;}
      const label=L(b.name,'zh');
      const selected=group=>$$('#na-'+group+' input:checked').map(i=>i.value);
      const route=this.dirty?selected('buildings'):[];
      const assets=this.dirty?selected('assets'):[];
      if (this.dirty && !await review('把「'+label+'」'+(asset?'和这件已授权作品':'')+'加入现有活动草稿？已填写的主题、地点及其他选项均保留。')) return;
      setAct(4);
      this.toggleForm(true);
      this.renderBuildingsPick([...route,bId]);
      this.renderAssetsPick(asset ? [...assets,asset.id] : assets);
      this.guideRef=ref?.buildingId===bId?ref:null;
      if (!$('#na-title').value) $('#na-title').value=(label+' · '+(asset?'纹样走读':'建筑走读')).slice(0,48);
      if (!$('#na-location').value && b.address?.raw!==null) $('#na-location').value=L(b.address,'zh').slice(0,64);
      this.dirty=true;
      this.renderGuideRef();
    },
    renderGuideRef() {
      const ref=this.guideRef;
      const active=ref && $$('#na-buildings input:checked').some(i=>i.value===ref.buildingId);
      $('#na-references').textContent=active?'导览出处 · '+bName(ref.buildingId)+' · '+ref.citations.join('、'):'';
      $('#na-references').hidden=!active;
    },
    async create() {
      const title = $('#na-title').value.trim();
      if (!title) { $('#na-title').focus(); return; }
      const body = {
        title,
        dateText: $('#na-date').value.trim() || undefined,
        location: $('#na-location').value.trim() || undefined,
        capacity: Number($('#na-capacity').value) || 24,
        audience: $('#na-audience').value.trim() || undefined,
        buildingIds: $$('#na-buildings input:checked').map(i => i.value),
        approvedAssetIds: $$('#na-assets input:checked').map(i => i.value)
      };
      if(this.guideRef && body.buildingIds.includes(this.guideRef.buildingId)) body.guideRef=this.guideRef;
      if(!$('#publish-consent').checked)return;
      body.confirmed=true;
      const btn = $('#na-submit');
      busy(btn, true);
      try {
        const { activity } = await command('api/events/activities', body);
        S.activities = [activity].concat(S.activities.filter(a => a.id !== activity.id));
        S.aId = activity.id;
        S.tab = 'plan';
        this.toggleForm(false);
        $('#new-activity').reset();this.dirty=false;this.guideRef=null;this.renderGuideRef();
        this.render();
        $('#act4-title').scrollIntoView({block:'start'});
        updateFlow();
        toast('活动已发布 · 游客端已同步', 'ok');
        this.judge();
      } catch (e) { toast(e.message, 'bad'); } finally { busy(btn, false); }
    }
  };

  // ================================================================ 游客端
  function activityImage(a, visitor=false, en=false) {
    const subject = a.title+' '+(a.location||'');
    const src = /市集|江滩/.test(subject)?'img/event-riverfront-market.webp':
      /八七|会址/.test(subject)?'img/event-bayi-study.webp':
      /黎黄陂路.*摄影/.test(subject)?'img/event-lihuangpi-salon.webp':
      a.buildingIds?.map(B).find(b=>b?.image)?.image;
    if (!src) return document.createDocumentFragment();
    return h('figure',{class:'ev-photo'},
      h('img',{class:'ev-cover-photo'+(visitor?' v-ev-photo':''),src:rel(src).href,alt:a.title,loading:'lazy'}),
      h('figcaption',null,en?'AI-assisted illustration · Not a photograph':'AI辅助生成示意 · 非实景'));
  }
  const Visitor = {
    lang: 'zh', bId: null, tab: 'guide', activities: [], aId: null, pinned: false, ticket: null, lastWsB: null, lastWsA: null, es: null,
    key(aId) { return 't04.ticket.' + location.pathname + '.' + aId; },
    storedCode(aId) { try { return localStorage.getItem(this.key(aId)); } catch (e) { return null; } },
    async init() {
      document.body.classList.add('mode-visitor');
      $('#visitor').hidden = false;
      if (EMBED) document.body.classList.add('embed');
      try { this.lang = localStorage.getItem('t04.v.lang') === 'en' ? 'en' : 'zh'; } catch (e) { this.lang = 'zh'; }
      if (params.get('lang') === 'en' || params.get('lang') === 'zh') this.lang = params.get('lang');
      const back = $('#v-back');
      back.hidden = EMBED || !matchMedia('(hover: hover) and (min-width: 761px)').matches;
      back.href = new URL('./', location.href).href;
      let ws = {};
      try { ws = (await api('api/workspace')).workspace; } catch (e) { ws = {}; }
      const pb = params.get('building');
      this.bId = (pb && B(pb) ? pb : null) || (ws.buildingId && B(ws.buildingId) ? ws.buildingId : S.buildings[0].id);
      this.lastWsB = ws.buildingId;
      this.lastWsA = ws.activityId;
      const pa = params.get('activityId') || params.get('activity');
      this.pinned = Boolean(pa);
      this.aId = pa || ws.activityId || null;
      if (this.pinned) this.tab = 'event';
      qrCurrentActivity = () => this.activities.find(a => a.id === this.aId) || null;
      this.bind();
      this.renderChrome();
      this.renderGuide();
      await this.loadActivities();
      await this.refreshTicket();
      this.setTab(this.tab);
      this.connect();
      setInterval(() => {
        if (this.ticket && !this.ticket.checkedIn && (!this.es || this.es.state() !== 1)) this.refreshTicket();
      }, 1400);
    },
    t() { return T[this.lang]; },
    bind() {
      $('#v-lang').addEventListener('click', e => {
        const b = e.target.closest('[data-lang]');
        if (!b || b.dataset.lang === this.lang) return;
        this.dialog?.hangup();
        this.lang = b.dataset.lang;
        this.dialog?.refresh();clear($('#v-answer'));
        try { localStorage.setItem('t04.v.lang', this.lang); } catch (err) { /* 隐私模式 */ }
        if (window.T04Voice) window.T04Voice.stop();
        this.renderChrome();
        this.renderGuide();
        this.renderEvent();
      });
      $('#v-tabs').addEventListener('click', e => { const b = e.target.closest('[data-vtab]'); if (b) this.setTab(b.dataset.vtab); });
      $('#v-strip').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) this.select(b.dataset.id); });
      $('#v-listen').addEventListener('click', () => {
        const V = window.T04Voice;
        if (!V) return;
        const s = V.state();
        if (s.speaking && s.owner === 'v-story') { V.stop(); return; }
        this.dialog?.hangup();
        V.speak(Object.assign({ owner: 'v-story' }, storyPayload(B(this.bId), this.lang)));
      });
      voiceBar($('#v-voice'), {
        owner: 'v-story', showPlay: false, lang: () => this.lang,
        payload: () => storyPayload(B(this.bId), this.lang),
        onSync: mine => {
          $('#v-listen-text').textContent = mine ? this.t().stopListen : this.t().listen;
          $('#v-listen').replaceChildren(icon(mine ? 'stop' : 'headphones'), $('#v-listen-text'));
          $('#v-voice').hidden = !mine;
        }
      });
      this.dialog=guidedConversation($('#v-ask-input'),q=>this.ask(q),()=>this.lang);
      $('#v-ask-form').addEventListener('submit', e => { e.preventDefault(); this.ask($('#v-ask-input').value.trim()); });
      $('#v-ask-chips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { $('#v-ask-input').value = b.dataset.q; this.ask(b.dataset.q); } });
      $('#v-img').addEventListener('load', e => e.target.classList.remove('swap'));
    },
    renderChrome() {
      const t = this.t();
      document.documentElement.lang = this.lang === 'en' ? 'en' : 'zh-CN';
      $$('#v-lang [data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === this.lang)));
      $('#v-tab-guide').textContent = t.tabGuide;
      $('#v-tab-event').textContent = t.tabEvent;
      $('#v-ask-title').textContent = t.askTitle;
      $('#v-ask-input').placeholder = t.ask;
      $('#v-listen-text').textContent = t.listen;
      $('#v-back').querySelector('span').textContent = t.back;
    },
    setTab(tab) {
      if(tab==='event') this.dialog?.hangup();
      this.tab = tab;
      $$('#v-tabs [data-vtab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.vtab === tab)));
      $('#v-guide').hidden = tab !== 'guide';
      $('#v-event').hidden = tab !== 'event';
      if (tab === 'event') this.renderEvent();
      window.scrollTo(0, 0);
    },
    select(id, synced) {
      if (!B(id)) return;
      if (window.T04Voice && window.T04Voice.state().owner === 'v-story') window.T04Voice.stop();
      this.dialog?.hangup();
      guideFocus.delete(this.dialog);
      this.bId = id;
      clear($('#v-answer'));
      $('#v-ask-input').value = '';
      this.renderGuide();
      if (synced && this.tab === 'guide') toast(this.t().synced(L(B(id).name, this.lang)));
    },
    renderGuide() {
      const b = B(this.bId);
      const lang = this.lang;
      const t = this.t();
      $('#v-no').textContent = pad2(b.order);
      $('#v-name').textContent = L(b.name, lang);
      $('#v-voice').timeStory?.();
      $('#v-sub').textContent = [L(b.street, lang), b.yearNum].filter(Boolean).join(' · ');
      const img = $('#v-img');
      img.closest('figure').hidden = !b.image;
      const src = b.image ? rel(b.image).href : '';
      if (src && img.src !== src) { img.classList.add('swap'); img.src = src; }
      img.alt = L(b.name, lang);
      figCaption($('#v-caption'), b, lang);
      $('#v-eyebrow').textContent = [`No.${pad2(b.order)}`, lang==='zh' && b.district, L(CAT[b.category], lang)].filter(Boolean).join(' · ');
      $('#v-h1').textContent = L(b.name, lang);
      $('#v-summary').textContent = L(b.summary, lang);
      const strip = clear($('#v-strip'));
      S.buildings.forEach(x => strip.append(h('button', { type: 'button', role: 'listitem', class: 'v-chip', 'data-id': x.id, 'aria-current': String(x.id === this.bId) }, h('b', { class: 'num' }, pad2(x.order)), L(x.name, lang).replace(/（.*?）|\s·\s.*$/g, ''))));
      const cur = strip.querySelector('[aria-current="true"]');
      if (cur) strip.scrollLeft = Math.max(0, cur.offsetLeft - 16);
      renderFacts($('#v-facts'), b, lang, id => this.select(id));
      renderSources($('#v-source-list'), $('#v-sources-title'), b, lang);
      this.renderChips((b.followUps && b.followUps[lang]) || []);
      $('#v-listen-text').textContent = window.T04Voice && window.T04Voice.state().owner === 'v-story' ? t.stopListen : t.listen;
    },
    renderChips(list) {
      const root = clear($('#v-ask-chips'));
      list.slice(0, 3).forEach(q => root.append(h('button', { type: 'button', class: 'chip', 'data-q': q }, q)));
    },
    async ask(q) {
      if (!q) return;
      const slot = $('#v-answer');
      const btn = $('#v-ask-form button[type=submit]');
      busy(btn, true);
      clear(slot).append(h('div', { class: 'judge-loading' }, icon('archive'), this.lang === 'en' ? 'Checking the verified archive…' : '检索已核验档案…'));
      try {
        const ans = await askArchive(this.dialog,slot,q,this.bId,this.lang,'answer-v');
        if(!ans) return;
        const focus=ans.context?.buildingId;
        if(focus && B(focus) && focus!==this.bId){this.bId=focus;this.renderGuide();}
        renderAnswer(slot, ans, q, ans.lang || this.lang, 'answer-v', list => this.renderChips(list));
      } catch (e) { clear(slot).append(h('p', { class: 'err' }, e.message)); } finally { busy(btn, false); }
    },
    async loadActivities() {
      try {
        const { activities } = await api('api/events/activities');
        this.activities = activities;
        if (!this.pinned && !this.activities.some(a => a.id === this.aId)) this.aId = this.activities[0] ? this.activities[0].id : null;
      } catch (e) { this.activities = []; }
    },
    cur() { return this.activities.find(a => a.id === this.aId) || null; },
    async refreshTicket() {
      const a = this.cur();
      const code = a && (this.storedCode(a.id) || (this.ticket?.activityId===a.id&&this.ticket.ticketCode));
      if (!a || !code) { this.ticket = null; this.renderEvent(); return; }
      try {
        const r = await api(`api/events/activities/${encodeURIComponent(a.id)}/ticket/${encodeURIComponent(code)}`);
        if(this.aId!==a.id) return;
        const was = this.ticket;
        this.ticket = r;
        if (was && was.ticketCode === r.ticketCode && !was.checkedIn && r.checkedIn) { this.flip = true; toast(this.t().checkedIn, 'ok'); }
      } catch (e) {
        if (e.status === 404) { try { localStorage.removeItem(this.key(a.id)); } catch (err) { /* 忽略 */ } this.ticket = null; }
      }
      this.renderEvent();
    },
    renderEvent() {
      const t = this.t();
      const previous=$('#v-event-body .v-form');
      const retain=previous && previous.dataset.eventId===this.aId && previous.dataset.lang===this.lang && !this.ticket ? previous : null;
      const focused=retain?.contains(document.activeElement)?document.activeElement:null;
      const root = clear($('#v-event-body'));
      const tabBtn = $('#v-tabs [data-vtab="event"]');
      const dot = tabBtn.querySelector('.dot');
      if (this.ticket && !dot) tabBtn.append(h('i', { class: 'dot', 'aria-hidden': 'true' }));
      if (!this.ticket && dot) dot.remove();
      const a = this.cur();
      if (!a) { root.append(h('p', { class: 'empty' }, t.none)); return; }
      if (this.ticket) root.append(this.ticketCard(a, this.ticket));
      const poster = rel(a.posterUrl);
      poster.searchParams.set('r', a.updatedAt || a.id);
      const seats = h('div', { class: 'seats' + (a.remaining <= 0 ? ' full' : '') }, h('span', null, t.seats), h('b', { class: 'num' }, a.remaining), h('span', { class: 'num' }, `/ ${a.capacity}`));
      const card = h('article', { class: 'v-card' },
        activityImage(a,true,this.lang==='en'),
        h('img', { class: 'v-poster', src: poster.href, alt: a.title, loading: 'lazy' }),
        h('div', { class: 'v-card-body' },
          h('p', { class: 'kicker' }, a.sample?(this.lang==='en'?'Sample event · Use fictional details':'示例活动 · 请用虚构昵称体验'):t.evKicker),
          h('h2', { class: 'v-ev-title' }, a.title),
          h('div', { class: 'v-ev-meta' }, h('span', null, icon('calendar'), a.dateText), h('span', null, icon('pin'), a.location)),
          seats,
          h('span', { class: 'privacy' }, icon('lock'), a.purpose || '报名信息仅用于本活动'),
          this.ticket ? null : (retain && a.remaining>0 && a.accepting!==false ? retain : this.form(a))));
      root.append(card);
      if (focused?.isConnected) focused.focus({preventScroll:true});
      const others = this.activities.filter(x => x.id !== a.id);
      if (others.length && !this.pinned) {
        const ul = h('div', { class: 'chips', style: 'margin-top:4px' });
        others.forEach(o => ul.append(h('button', { type: 'button', class: 'chip', style: 'min-height:44px', tap: () => { this.aId = o.id; this.ticket = null; this.refreshTicket(); } }, o.title)));
        root.append(h('h3', { class: 'sec-title', style: 'margin-top:8px' }, t.more), ul);
      }
    },
    form(a) {
      const t = this.t();
      if (a.remaining <= 0) return h('p', { class: 'v-msg' }, t.full);
      if (a.accepting===false) return h('p',{class:'v-msg'},this.lang==='en'?'Registration has closed.':'活动已开始，停止报名。');
      const name = h('input', { maxlength: 32, required: true, autocomplete: 'nickname', name: 'nickname' });
      const contact = h('input', { maxlength: 64, autocomplete: 'tel', inputmode: 'tel', name: 'contact' });
      const consent = h('input', { type: 'checkbox', required: true, name: 'consent' });
      const msg = h('p', { class: 'v-msg', 'aria-live': 'polite' });
      const btn = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, icon('ticket'), t.submit);
      const f = h('form', { class: 'v-form', autocomplete: 'on',dataset:{eventId:a.id,lang:this.lang} },
        h('label', { class: 'field' }, h('span', null, t.nick), name),
        h('label', { class: 'field' }, h('span', null, t.contact), contact),
        h('label', { class: 'consent' }, consent, h('span', null, t.consent)),
        msg, btn);
      f.addEventListener('submit', async e => {
        e.preventDefault();
        msg.textContent = '';
        if (!consent.checked) { msg.textContent = t.consent; return; }
        busy(btn, true);
        try {
          const body = { name: name.value.trim(), consent: true };
          if (contact.value.trim()) body.contact = contact.value.trim();
          const r = await command(`api/events/activities/${encodeURIComponent(a.id)}/register`, body);
          try { localStorage.setItem(this.key(a.id), r.ticketCode); } catch (err) { /* 隐私模式 */ }
          this.ticket = { activityId: r.activityId, ticketCode: r.ticketCode, checkedIn: r.checkedIn, checkedInAt: r.checkedInAt, status: r.status, reminders: [] };
          a.remaining = r.remaining;
          this.pinned=true;
          toast(t.registered, 'ok');
          this.renderEvent();
          await this.refreshTicket();
          window.scrollTo(0, 0);
        } catch (err) { msg.textContent = err.message; } finally { busy(btn, false); }
      });
      return f;
    },
    ticketCard(a, tk) {
      const t = this.t();
      const done = Boolean(tk.checkedIn);
      const forget = h('button', { type: 'button', class: 'btn btn-text btn-sm' }, t.forget);
      forget.addEventListener('click', () => {
        try { localStorage.removeItem(this.key(a.id)); } catch (e) { /* 忽略 */ }
        this.ticket = null;
        this.renderEvent();
      });
      const notes = h('div', { class: 'ticket-notes' });
      (tk.reminders || []).slice().reverse().forEach(r => notes.append(h('div', { class: 'rm-item' }, icon('bell'), h('span', null, h('span', { class: 'num muted', style: 'display:block;font-size:11.5px' }, t.notes + ' · ' + fmtTime(r.at)), r.message))));
      const card = h('section', { class: 'ticket' + (done ? ' done' : '') + (this.flip ? ' flip' : ''), 'aria-label': t.ticket },
        h('div', { class: 'ticket-top' },
          h('p', { class: 'kicker' }, h('span', null, t.ticket), h('span', { class: 'badge lg ' + (done ? 'b-pass' : 'b-label') }, icon(done ? 'check' : 'clock'), done ? t.done : t.pending)),
          h('h3', { class: 'ticket-title' }, a.title),
          h('span', { class: 'sec-note num' }, a.dateText + ' · ' + a.location)),
        h('div', { class: 'ticket-perf' }),
        h('div', { class: 'ticket-main' },
          h('div', { class: 'ticket-status' }, h('span', { class: 'ticket-code' }, tk.ticketCode), done && tk.checkedInAt ? h('span', { class: 'sec-note num' }, fmtTime(tk.checkedInAt)) : null),
          h('img', { class: 'ticket-qr', src: qrSrc(tk.ticketCode), alt: tk.ticketCode, width: 112, height: 112 })),
        (tk.reminders || []).length ? notes : null,
        h('div', { class: 'ticket-foot' }, h('span', null, t.localOnly), forget));
      this.flip = false;
      return card;
    },
    connect() {
      const onAct = d => {
        if (d.activityId !== this.aId) {
          this.loadActivities().then(() => { if (this.tab === 'event') this.renderEvent(); });
          return;
        }
        const a = this.cur();
        if (a && Number.isFinite(d.remaining)) a.remaining = d.remaining;
        this.refreshTicket();
      };
      this.es = stream({
        connected: d => { this.applyWs(d); this.loadActivities().then(() => this.refreshTicket()); },
        workspace_updated: d => this.applyWs(d),
        catalog_published: d => refreshCatalog(d.buildingId),
        activity_updated: onAct,
        registration_created: onAct,
        checkin_updated: onAct
      });
    },
    applyWs(ws) {
      if (ws.buildingId && ws.buildingId !== this.lastWsB) {
        this.lastWsB = ws.buildingId;
        if (ws.buildingId !== this.bId) this.select(ws.buildingId, true);
      }
      if (ws.activityId && ws.activityId !== this.lastWsA) {
        this.lastWsA = ws.activityId;
        if (!this.pinned && !this.ticket && !$('#v-event-body .v-form input:valid:not(:placeholder-shown)[required]:not([type=checkbox])') && ws.activityId !== this.aId) {
          this.aId = ws.activityId;
          this.ticket = null;
          this.loadActivities().then(() => this.refreshTicket());
        }
      }
    }
  };

  // ================================================================ 启动
  async function openCurator() {
    const session=await api('api/enterprise/session');
    const canEdit=s=>!s.commercialMode || s.staff?.role==='curator';
    if(canEdit(session)) {
      if(session.commercialMode) {
        const recheck=async()=>{
          if(document.hidden)return;
          const fresh=await api('api/enterprise/session').catch(()=>null);
          if(fresh&&(!canEdit(fresh)||fresh.staff?.id!==session.staff?.id)) {
            document.body.hidden=true;
            location.reload();
          }
        };
        document.addEventListener('visibilitychange',recheck);
        window.addEventListener('pageshow',e=>{ if(e.persisted)recheck(); });
      }
      return true;
    }
    const gate=$('#curator-access'),form=$('#curator-login'),error=$('#access-error');
    document.body.classList.add('needs-staff');
    gate.hidden=false;
    const cover=$('img[data-cover]',gate);
    cover.src=cover.dataset.cover;
    if(session.authenticated)error.textContent='该账号只能访问游客导览，请使用策展员工账号。';
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const pin=form.elements.pin, name=form.elements.account.value.trim(), submit=$('button',form);
      if(submit.disabled)return;
      submit.disabled=true;
      error.textContent='';
      try {
        const next=await post('api/enterprise/login',{pin:pin.value,...(name && name!=='admin'?{name}:{})});
        if(!canEdit(next)){error.textContent='账号无策展权限，请使用游客入口。';return;}
        location.reload();
      } catch(err) {error.textContent=err.status===401?'姓名或值守口令不正确，请重新输入。':err.message;}
      finally {pin.value='';submit.disabled=false;}
    });
    return false;
  }
  async function boot() {
    bindQr();
    try {
      if(ROLE==='curator' && !await openCurator())return;
      $('#curator-access').remove();
      const { buildings, meta } = await api('api/heritage/buildings');
      S.buildings = buildings.slice().sort((a, b) => a.order - b.order);
      S.buildings.forEach(b => S.byId.set(b.id, b));
      S.meta = meta;
      if (ROLE === 'visitor') await Visitor.init();
      else await Curator.init();
    } catch (e) {
      const main = ROLE === 'visitor' ? $('#v-guide') : $('#act-1');
      if (ROLE === 'visitor') { document.body.classList.add('mode-visitor'); $('#visitor').hidden = false; }
      main.prepend(h('p', { class: 'empty err' }, '加载失败：' + e.message));
    } finally {
      document.body.classList.remove('booting');
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1' || sp.get('role') === 'visitor') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: '#topbar .top-actions',
      hideFloatingTrigger: true,
      showProviderSettings: false,
      onSignedOut: function () { document.body.hidden=true; location.reload(); },
      onGoLiveCompleted: function () { location.reload(); },
      csvActions: [
      { id: 'compliance', label: '版权合规审计流水', exportUrl: './api/compliance/ledger.csv' }
      ]
    });
  };
  if (window.SaigEnterprise) bootEnt();
  else window.addEventListener('DOMContentLoaded', bootEnt, { once: true });
})();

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
