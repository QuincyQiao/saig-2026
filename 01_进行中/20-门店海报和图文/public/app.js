const scope=new URL('./',location.href).pathname;
const ownerKey=scope+'owner/session';
const freshKey=()=>Array.from(crypto.getRandomValues(new Uint32Array(6)),n=>n.toString(16).padStart(8,'0')).join('');
const ids=new Map();
let role;
function apiRequest(input,options={}) {
  const url=new URL(input,location.href);
  if (url.origin!==location.origin || !url.pathname.startsWith(scope+'api/')) throw new Error('链接不在本店服务范围内');
  const headers=new Headers(options.headers);
  const isOwner=role==='merchant'||role==='stage';
  const token=isOwner && sessionStorage.getItem(ownerKey);
  if(token)headers.set('Authorization','Bearer '+token);
  headers.set('X-Store-Role',role);
  const method=options.method || 'GET', mutable=method!=='GET' && !url.pathname.endsWith('/owner/session');
  let key;
  if (mutable) {
    key=[method,url.pathname,options.body,token || role].join(' ');
    if(!ids.has(key))ids.set(key,freshKey());
    headers.set('Idempotency-Key',ids.get(key));
  }
  return fetch(url,{...options,headers,cache:'no-store'}).then(res=>{
    if(key && res.status<500)ids.delete(key);
    if(res.status===401 && token && !url.pathname.endsWith('/owner/session')) {
      sessionStorage.removeItem(ownerKey);
      location.reload();
    }
    return res;
  });
}
window.saigStoreRequest=apiRequest;

async function allowView(view,id,guestHref) {
  role=view;
  if(role==='customer'||role==='enroll')return true;
  const state=await apiRequest('./api/owner/session').then(r=>r.json()).catch(()=>null);
  if(!state?.active) {
    document.body.classList.add('owner-locked');
    const form=document.createElement('form');
    form.className='owner-door';
    form.innerHTML=`<div class="owner-panel"><div>陶仙居 · 店主工作台</div><h1>解锁门店</h1>
      <label>店主口令<input id="ownerPin" type="password" autocomplete="current-password" maxlength="64" required autofocus></label>
      <p role="alert">${state?'':'未能连接门店，请刷新后重试'}</p>
      <button type="submit">进入工作台</button><a href="${guestHref}">查看已保存的成片</a></div>`;
    document.body.appendChild(form);
    form.onsubmit=async e=>{
      e.preventDefault();
      const response=await apiRequest('./api/owner/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:form.querySelector('input').value})}).then(r=>r.json()).catch(()=>null);
      if(response?.token){
        sessionStorage.setItem(ownerKey,response.token);
        location.reload();
      }else form.querySelector('p').textContent=response?.reason || '解锁失败，请重试';
    };
    return false;
  }
  if (state.locked && !new URLSearchParams(location.search).has('embed')) {
    const b=document.createElement('button');
    b.className='store-lock btn btn-secondary btn-sm';
    b.textContent='锁定';
    b.onclick=async()=>{
      await apiRequest('./api/owner/session',{method:'DELETE'}).catch(()=>{});
      sessionStorage.removeItem(ownerKey);
      location.reload();
    };
    window.addEventListener('store-loaded',()=>{
      const target=[...document.querySelectorAll('.top-right,.stage-actions,.stage-header-actions,.merchant-actions,.top-actions,.stage-top-actions,.header-actions,.stage-toolbar,.merchant-head-actions,.topbar-actions')].find(el=>el.checkVisibility());
      if(target)target.appendChild(b);
      else document.body.appendChild(b);
    },{once:true});
  }
  return true;
}

// 陶仙居工作台前端（原生 JS，零依赖）
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 相对路径：兼容根路径及子路径反代（/saig26/run/20/~room/ 下放行已有前缀，绝不重复拼 ./saig26/ 导致裂图）
const rel = (u) => {
  const s = String(u ?? '');
  if (!s || s.startsWith('/saig26/') || /^(?:https?:|data:|blob:)/i.test(s)) return s;
  return './' + s.replace(/^\.?\/+/, '');
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const IS_PREVIEW = new URLSearchParams(location.search).get('view') === 'preview';
const api = async (url, opt = {}) => {
  const r = await apiRequest(rel(url), { headers: { 'Content-Type': 'application/json' }, ...opt, body: opt.body && typeof opt.body !== 'string' ? JSON.stringify(opt.body) : opt.body });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.text();
  if (r.ok && !data?.previewOnly && data?.copy && data?.rev!=null) savedRev=data.rev;
  return { status: r.status, ok: r.ok, data };
};
const AI_LABEL = 'AI 辅助生成图片 · 合规标识';

let savedRev, ASSETS = [];
let COPY = null;
let bust = Date.now();
const signature = {ref:'dish:yuzi',url:'./art/yuzi-zhajiang.webp',title:'鱼籽炸酱面',tag:'招牌',aigcLabel:'AI 辅助生成'};
let ART_PACK = { curated: [signature], generated: [], activeHeroArt: signature.ref };
let photoDraw=0;
let STAGE_TARGET = 'poster-1';

// ---------- AI 实景美食摄影与海报合成工坊 ----------
const IMG_PRESETS = {
  noodles: '清晨暖阳下的青花瓷碗芝麻酱热干面，配葱花萝卜丁与竹筷，构图顶部留白',
  doupi: '金黄酥脆的武汉三鲜豆皮切块配陶瓷碗蛋酒，老街木桌清晨自然光',
  shop: '老汉口木格窗清晨斜照的原木面馆吧台，粗陶茶壶与竹筷筒，安静温馨',
};

const photoDishes={'dish:yuzi':'yz-classic','art:hot-dry-noodles':'hot-dry','art:doupi-breakfast':'doupi'};
function preferredPhoto(){
  const itemId=COPY?.poster1?.priceItem;
  return Object.keys(photoDishes).find(ref=>photoDishes[ref]===itemId)||'art:noodle-shop-morning';
}
function renderArtPackThumbs() {
  const box = $('#img-thumbs');
  if (!box) return;
  const activeRef = ART_PACK.activeHeroArt || 'art:hot-dry-noodles';
  const items = [...(ART_PACK.generated || []), ...(ART_PACK.curated || [])];
  box.innerHTML = items.map((it) => `
    <button type="button" class="photo-thumb ${it.ref === activeRef ? 'on' : ''}" data-heroref="${esc(it.ref)}">
      <span class="photo-thumb-tag">${esc(it.tag || 'AI实景')}</span>
      <img src="${esc(rel(it.url))}" alt="${esc(it.title)}" loading="lazy">
      <div class="photo-thumb-cap">
        <b>${esc(({'art:hot-dry-noodles':'麻酱热干面','art:doupi-breakfast':'三鲜豆皮','art:noodle-shop-morning':'门店晨光'})[it.ref] || it.title)}</b>
        <span>${esc(it.aigcLabel || 'AI辅助生成')}</span>
      </div>
    </button>
  `).join('');
  if ($('#img-meta') && !$('#img-meta').dataset.locked) {
    const activeItem = items.find((x) => x.ref === activeRef);
    const liveHint = 'AI 辅助生成';
    $('#img-meta').innerHTML = `<span class="jv-badge cg-model-badge">${esc(activeItem?.tag || 'AI实景')}</span><span>已选主图 · <b>${esc(activeItem?.title || '招牌鱼籽炸酱面')}</b></span><span class="jv-tag">${esc(liveHint)}</span>`;
  }
}

async function drawPhotoStage() {
  const cv = $('#photo-stage');
  if (!cv || !COPY) return;
  const ctx = cv.getContext('2d');
  const draw=++photoDraw;
  const W=750, H=STAGE_TARGET==='xhs-01'?1000:Math.round(W*594/420);
  const photo = [...ART_PACK.curated,...ART_PACK.generated].find(x=>x.ref===ART_PACK.activeHeroArt);
  const productId=photoDishes[photo?.ref];
  const product=productId&&COPY.menu.sections.flatMap(s=>s.items).find(i=>i.id===productId);
  if(!photo||productId&&(!product||product.soldOut||product.hidden||product.stock===0)){
    ctx.clearRect(0,0,cv.width,cv.height);
    $('#img-meta').textContent='主图商品不可用，请重新选择在售菜品。';
    return false;
  }
  const url=rel(photo.url);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve) => {
    img.onload = resolve;
    img.onerror = resolve;
    img.src = url;
  });

  if(draw!==photoDraw)return false;
  if(!img.naturalWidth){$('#img-meta').textContent='主图未加载，请重新选择一张。';return false;}
  cv.width=STAGE_TARGET==='xhs-01'?1080:2520;
  cv.height=STAGE_TARGET==='xhs-01'?1440:3564;
  ctx.scale(cv.width/W,cv.height/H);
  const pal = COPY.visualTheme?.palette || { bg: '#BF4B33', bg2: '#7A2519', gold: '#F2B84B', paper: '#FAF6EE', band: '#2B1D16' };
  ctx.fillStyle = pal.bg2 || '#2B1D16';
  ctx.fillRect(0, 0, W, H);
  if (img.naturalWidth > 0) {
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  // 上下温润渐层遮罩：确保文字高对比又不遮挡中间美食主体
  const gTop = ctx.createLinearGradient(0, 0, 0, H * 0.44);
  gTop.addColorStop(0, 'rgba(28, 16, 12, 0.82)');
  gTop.addColorStop(0.6, 'rgba(28, 16, 12, 0.36)');
  gTop.addColorStop(1, 'rgba(28, 16, 12, 0)');
  ctx.fillStyle = gTop;
  ctx.fillRect(0, 0, W, H * 0.44);

  const gBot = ctx.createLinearGradient(0, H * 0.62, 0, H);
  gBot.addColorStop(0, 'rgba(28, 16, 12, 0)');
  gBot.addColorStop(0.5, 'rgba(28, 16, 12, 0.68)');
  gBot.addColorStop(1, 'rgba(22, 12, 9, 0.92)');
  ctx.fillStyle = gBot;
  ctx.fillRect(0, H * 0.62, W, H * 0.38);

  // 细金边框
  ctx.strokeStyle = 'rgba(242, 184, 75, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  const P1 = COPY.poster1 || {};
  const P2 = COPY.poster2 || {};
  const X1 = COPY.xhs?.cards?.[0] || {};
  // 摄影工坊的临时选图不覆盖印刷稿。切换主图时，菜名和价格一同切到对应菜单记录。
  const shop=COPY.store||{};
  const primary=productId===P1.priceItem&&STAGE_TARGET!=='poster-2';
  const alt=primary?null:product?
    ['热干面'===product.name||productId==='hot-dry'?'清晨一碗':productId==='doupi'?'趁热尝一块':'来店尝一碗',
      product.name,product.desc||shop.service,[product.name,'¥'+product.price+' / '+product.unit]]:
    [shop.short||shop.name,shop.style||shop.name,shop.service,[shop.hours?'营业时间 '+shop.hours:'欢迎到店']];
  const kicker = STAGE_TARGET === 'poster-2' ? P2.kicker : STAGE_TARGET === 'xhs-01' ? X1.kicker : P1.kicker;
  const titleA = STAGE_TARGET === 'poster-2' ? P2.titleA : STAGE_TARGET === 'xhs-01' ? (X1.title || '').split('\n')[0] : P1.titleA;
  const titleB = STAGE_TARGET === 'poster-2' ? P2.titleB : STAGE_TARGET === 'xhs-01' ? ((X1.title || '').split('\n')[1] || X1.subtitle) : P1.titleB;
  const subBar = STAGE_TARGET === 'poster-2' ? P2.slogan : STAGE_TARGET === 'xhs-01' ? X1.subtitle : P1.dish;

  ctx.textBaseline = 'top';
  ctx.fillStyle = pal.gold || '#F2B84B';
  ctx.font = '600 22px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.fillText(String(kicker || '陶仙居 · 老汉口风味'), 44, 46);

  ctx.fillStyle = '#FFFBF2';
  ctx.font = '700 54px "Songti SC","Noto Serif SC",serif';
  ctx.fillText(String(alt?.[0] || titleA || ''), 44, 86, W-88);

  ctx.fillStyle = pal.gold || '#F2B84B';
  ctx.font = '700 64px "Songti SC","Noto Serif SC",serif';
  ctx.fillText(String(alt?.[1] || titleB || ''), 44, 152, W-88);

  // 菜品/亮点胶囊条
  const barText = String(alt?.[2] || subBar || '招牌鱼籽炸酱面');
  ctx.font = '700 24px "PingFang SC","Noto Sans SC",sans-serif';
  const bw = Math.min(W - 88, ctx.measureText(barText).width + 44);
  ctx.fillStyle = pal.bg || '#B84327';
  ctx.beginPath();
  ctx.roundRect(44, 234, bw, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#FFFBF2';
  ctx.fillText(barText, 66, 244, W-132);

  // 底部菜品卖点 + 门店落款
  const chips = (alt?.[3] || P1.chips || []).slice(0, 3);
  ctx.font = '600 20px "PingFang SC","Noto Sans SC",sans-serif';
  let cx = 44;
  for (const ch of chips) {
    const cw = ctx.measureText(ch).width + 26;
    if (cx + cw > W - 44) break;
    ctx.fillStyle = 'rgba(255, 251, 242, 0.16)';
    ctx.strokeStyle = 'rgba(242, 184, 75, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx, H - 182, cw, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFBF2';
    ctx.fillText(ch, cx + 13, H - 173);
    cx += cw + 12;
  }

  // 右下店名与服务说明
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.gold || '#F2B84B';
  ctx.font = '700 26px "Songti SC","Noto Serif SC",serif';
  ctx.fillText(COPY.store?.name || '陶仙居鱼籽炸酱面', W - 44, H - 122);
  ctx.fillStyle = 'rgba(255, 251, 242, 0.88)';
  ctx.font = '500 18px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.fillText(COPY.store?.hours || COPY.store?.service || '', W - 44, H - 86, W-430);
  ctx.textAlign = 'left';

  // 左下角显式 AIGC 角标（字高 ≥ 短边 5% ≈ 38px）
  const badgeH = 64;
  ctx.fillStyle = 'rgba(22, 16, 13, 0.84)';
  ctx.beginPath();
  ctx.roundRect(38, H - 106, 325, badgeH, 6);
  ctx.fill();
  ctx.fillStyle = '#FFECC8';
  ctx.font = '700 42px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.fillText('AI辅助生成图片', 52, H - 96, 298);
  return true;
}

async function loadArtPack() {
  const r = await api('./api/art-pack');
  if (r.ok && r.data) {
    ART_PACK = {...r.data, curated:[signature,...r.data.curated]};
    ART_PACK.activeHeroArt = COPY?.visualTheme?.heroArt || preferredPhoto();
    renderArtPackThumbs();
    await drawPhotoStage();
  }
}

document.addEventListener('click', async (e) => {
  const presetBtn = e.target.closest?.('[data-imgpreset]');
  if (presetBtn) {
    const p = IMG_PRESETS[presetBtn.dataset.imgpreset];
    if (p && $('#img-prompt')) $('#img-prompt').value = p;
    return;
  }
  const stageBtn = e.target.closest?.('[data-stage]');
  if (stageBtn) {
    STAGE_TARGET = stageBtn.dataset.stage;
    if (STAGE_TARGET==='poster-2' && ART_PACK.activeHeroArt===signature.ref) ART_PACK.activeHeroArt='art:hot-dry-noodles';
    else if (STAGE_TARGET==='poster-1' && ART_PACK.activeHeroArt==='art:hot-dry-noodles') ART_PACK.activeHeroArt=preferredPhoto();
    renderArtPackThumbs();
    $$('[data-stage]').forEach((b) => b.classList.toggle('on', b.dataset.stage === STAGE_TARGET));
    await drawPhotoStage();
    return;
  }
  const heroBtn = e.target.closest?.('[data-heroref]');
  if (heroBtn) {
    const ref = heroBtn.dataset.heroref;
    ART_PACK.activeHeroArt = ref;
    if (ref===signature.ref && STAGE_TARGET==='poster-2') {
      STAGE_TARGET='poster-1';
      $$('[data-stage]').forEach(b=>b.classList.toggle('on',b.dataset.stage===STAGE_TARGET));
    }
    renderArtPackThumbs();
    await drawPhotoStage();
    // Selecting a photo for this export does not overwrite saved print artwork.
  }
});

$('#img-run')?.addEventListener('click', async () => {
  const prompt = ($('#img-prompt')?.value || '').trim();
  if (!prompt) return;
  const btn = $('#img-run');
  const meta = $('#img-meta');
  if (btn) btn.disabled = true;
  if (meta) {
    meta.dataset.locked = '1';
    meta.innerHTML = '<span class="jv-badge cg-model-badge">生图中</span><span>正在准备海报主图…</span>';
  }
  try {
    const r = await api('./api/ai/generate-image', {
      method: 'POST',
      body: { prompt, style: 'editorial-food', aspect: '3:4', apply: true },
    });
    if (r.ok && r.data?.ok) {
      if (r.data.copy) COPY = r.data.copy;
      await loadArtPack();
      if (meta) {
        meta.dataset.locked = '1';
        const srcText = r.data.fallback_used ? '已选择图库素材' : '已添加主图';
        meta.innerHTML = `<span class="jv-badge cg-model-badge">${esc(srcText)}</span><span>已完成生图并自动合成至右侧海报预览</span><span class="jv-tag">${esc(r.data.aigcLabel || 'AI辅助生成')}</span>`;
      }
    } else if (meta) {
      meta.innerHTML = hitsHtml(r.data || { error: '生图未通过合规校验' });
    }
  } finally {
    if (btn) btn.disabled = false;
  }
});

$('#img-download-png')?.addEventListener('click', async () => {
  const cv = $('#photo-stage');
  if (!cv) return;
  if (!await drawPhotoStage()) return;
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const ihdrEnd = 8 + 8 + 13 + 4;
  const metaJson = JSON.stringify({ ContentPropagator:'陶仙居鱼籽炸酱面', PropagateID:`txj20-${Date.now()}`, Label: '1', ContentProducer: 'SAIG26-taoxianju-image', ProduceID: `saig20-${Date.now()}`, LabelText: AI_LABEL });
  const chunks = [itxt('AIGC', metaJson), itxt('Description', AI_LABEL), itxt('Software', 'SAIG20 陶仙居 AI 实景海报合成台')];
  const out = new Blob([u8.subarray(0, ihdrEnd), ...chunks, u8.subarray(ihdrEnd)], { type: 'image/png' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(out);
  link.download = `taoxianju-${STAGE_TARGET}-ai-photo.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
});

// ---------- 标签页 ----------
$$('#tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(t) {
  $$('#tabs button').forEach((x) => { x.classList.toggle('on', x.dataset.tab === t); x.setAttribute('aria-selected', String(x.dataset.tab === t)); });
  $$('.tab').forEach((x) => x.classList.toggle('on', x.id === 'tab-' + t));
  history.replaceState(null, '', '#' + t);
  if (t === 'audit' && !$('#a-items').children.length) runAudit();
  if (t === 'deliver') loadDeliver();
  if (t === 'xhs') renderPost();
  if (t === 'edit') renderEditor();
}

// ---------- 放大预览 ----------
document.addEventListener('click', (e) => {
  if (e.target.matches('.tile img')) {
    const z = document.createElement('div');
    z.className = 'zoom';
    z.innerHTML = `<img src="${esc(e.target.src)}" alt="${esc(e.target.alt)}">`;
    const close = () => { z.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    z.onclick = close;
    document.addEventListener('keydown', onKey);
    document.body.appendChild(z);
  }
});

// ---------- 总览 ----------
// 画框：尺寸标尺 + 裁切角线 + 悬停显示成品裁切线（出血区）
function framed(a, src, { lazy = true } = {}) {
  const sp = a.spec || {};
  const isX = a.kind === 'xhs';
  const w = isX ? '900 px' : `${sp.trimW} mm`;
  const h = isX ? '1200 px' : `${sp.trimH} mm`;
  return `<div class="frame k-${esc(a.kind)}">
    ${isX ? '' : `<span class="bleed-tag num">+${esc(sp.bleed)}mm</span>`}
    <span class="dim dim-w"><span class="num">${esc(w)}</span></span><span class="dim dim-h"><span class="num">${esc(h)}</span></span>
    <div class="mat"><div class="art"><img${lazy ? ' loading="lazy"' : ''} src="${src}" alt="${esc(a.name)}">${isX ? '' : '<i class="trim" aria-hidden="true"></i>'}</div></div>
  </div>`;
}
function tile(a, { png = false } = {}) {
  const sp = a.spec;
  const size = a.kind === 'xhs' ? '1080×1440 · 3:4' : `成品 ${sp.trimW}×${sp.trimH}mm + ${sp.bleed}mm 出血`;
  return `<figure class="tile">${framed(a, `${rel(a.svg)}?v=${bust}`)}
    <figcaption class="tile-cap"><div class="nm">${esc(a.name)}</div><div class="sp"><span>${size}</span><span class="aigc-mini" title="${AI_LABEL}">${ic('spark')}AIGC 已标识</span></div></figcaption>
    <div class="acts"><a class="btn" href="${rel(a.svg)}?download=1">${ic('down')}SVG</a><a class="btn" href="${rel(a.pdf)}?download=1">${ic('file')}${a.kind === 'xhs' ? 'PDF' : '印刷 PDF'}</a>
    <button data-png="${a.id}">${ic('image')}${png ? '导出 PNG' : 'PNG'}</button></div></figure>`;
}
function renderGallery() {
  $('#g-print').innerHTML = ASSETS.filter((a) => a.kind !== 'xhs').map((a) => tile(a)).join('');
  $('#g-xhs').innerHTML = ASSETS.filter((a) => a.kind === 'xhs').map((a) => tile(a)).join('');
  $('#x-cards').innerHTML = ASSETS.filter((a) => a.kind === 'xhs').map((a) => tile(a, { png: true })).join('');
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-png]');
  const id = b?.dataset.png;
  if (!id) return;
  b.disabled = true;
  try { await exportPng(id); } finally { b.disabled = false; }
});

// ---------- PNG 导出（浏览器栅格化 + 写入 AIGC iTXt 元数据） ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (const b of u8) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function itxt(key, text) {
  const enc = new TextEncoder();
  const data = new Uint8Array([...enc.encode(key), 0, 0, 0, 0, 0, ...enc.encode(text)]);
  const type = enc.encode('iTXt');
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(type, 4); out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
async function exportPng(id) {
  const a = ASSETS.find((x) => x.id === id);
  const svgText = await (await apiRequest(rel(a.svg))).text();
  const meta = (/<aigc:AIGC>([\s\S]*?)<\/aigc:AIGC>/.exec(svgText) || [, '{}'])[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const W = a.kind === 'xhs' ? 1080 : Math.round((a.spec.width / 25.4) * 150);
  const H = a.kind === 'xhs' ? 1440 : Math.round((a.spec.height / 25.4) * 150);
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  const img = new Image();
  img.src = url;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  cv.getContext('2d').drawImage(img, 0, 0, W, H);
  URL.revokeObjectURL(url);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const u8 = new Uint8Array(await blob.arrayBuffer());
  const ihdrEnd = 8 + 8 + 13 + 4;
  const chunks = [itxt('AIGC', meta), itxt('Description', AI_LABEL), itxt('Software', 'SAIG20 陶仙居海报生成器（原创矢量）')];
  const out = new Blob([u8.subarray(0, ihdrEnd), ...chunks, u8.subarray(ihdrEnd)], { type: 'image/png' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(out);
  link.download = `${a.file}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
$('#x-png-all').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { for (const a of ASSETS.filter((x) => x.kind === 'xhs')) await exportPng(a.id); } finally { b.disabled = false; }
});

// ---------- 现场改字 ----------
const FIELDS = {
  'poster-1': [['poster1.kicker', '眉题'], ['poster1.titleA', '主标题首行'], ['poster1.titleB', '主标题第二行（大字）'], ['poster1.dish', '招牌菜名'], ['poster1.dishEn', '英文小字'], ['poster1.slogan', '竖排标语'],
    ...[0, 1, 2, 3].flatMap((i) => [[`poster1.chips.${i}`, `卖点 ${i + 1}`], [`poster1.chipsSub.${i}`, `卖点 ${i + 1} 说明`]]), ['store.name', '店名'], ['store.hours', '营业时间（如 07:00-20:00，未核实留空）'], ['store.service', '服务说明'], ['store.spice', '辣度说明'], ['store.note', '底部提示']],
  'poster-2': [['poster2.kicker', '眉题'], ['poster2.titleA', '主标题'], ['poster2.titleB', '副标题'], ['poster2.intro', '介绍段落', 'textarea'], ['poster2.slogan', '右上标语'], ['store.service', '服务说明']],
  menu: [['menu.title', '菜单标题'], ['menu.subtitle', '副标题'], ['menu.notes.0', '提示 1'], ['menu.notes.1', '提示 2'], ['menu.notes.2', '提示 3'], ['__prices', '价格表']],
};
for (let i = 0; i < 6; i++) {
  FIELDS[`xhs-0${i + 1}`] = [[`xhs.cards.${i}.kicker`, '左上标签'], [`xhs.cards.${i}.title`, '标题（换行用回车）', 'textarea'], [`xhs.cards.${i}.subtitle`, i === 5 ? '底部结语' : '副标题'], [`__points.${i}`]];
}
FIELDS.post = [['xhs.post.title', '笔记标题（≤20 字）'], ['xhs.post.body', '正文', 'textarea'], ['xhs.post.tags', '话题标签（空格分隔）', 'tags']];
const getP = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
const setP = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((x, k) => x[k], o); t[last] = v; };

let draft = null;
let previewTimer = null;
function renderEditor() {
  if (!COPY) return;
  draft ??= structuredClone(COPY);
  const sel = $('#ed-asset');
  if (!sel.options.length) {
    sel.innerHTML = ASSETS.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('') + '<option value="post">小红书正文与话题</option>';
    sel.addEventListener('change', renderEditor);
    const want = sessionStorage.getItem('edit-target');
    if (want) { sel.value = want; sessionStorage.removeItem('edit-target'); }
  }
  const id = sel.value;
  const fs = (FIELDS[id] || []).flatMap((f) => {
    if (!f[0].startsWith('__points.')) return [f];
    const i = Number(f[0].split('.')[1]);
    return (draft.xhs.cards[i].points || []).map((_, k) => [`xhs.cards.${i}.points.${k}`, `要点 ${k + 1}（“标题：说明”）`]);
  });
  $('#ed-fields').innerHTML = fs.map(([p, label, kind]) => {
    if (p === '__prices') {
      const rows = draft.menu.sections.flatMap((s) => s.items.map((it) => `<tr><td>${esc(s.name)}</td><td>${esc(it.name)}</td><td>¥<input type="number" min="1" step="0.01" data-price="${esc(it.id)}" value="${it.price}"></td></tr>`));
      const crow = draft.menu.combos.map((c) => `<tr><td>套餐</td><td>${esc(c.name)}</td><td>¥<input type="number" min="1" step="0.01" data-combo="${esc(c.id)}" value="${c.price}"></td></tr>`);
      return `<label>价格表（改价实时联动海报与小红书）</label><table class="price-table">${rows.join('')}${crow.join('')}</table>`;
    }
    if(p==='poster1.dish'){
      const products=draft.menu.sections.flatMap(s=>s.items).filter(d=>!d.soldOut&&d.stock!==0&&['yz-classic','hot-dry','plum','lu-lotus'].includes(d.id));
      return `<label>主图菜品（选菜单名称，同步价签，另请核对卖点）<input list="ed-products" data-path="poster1.dish" value="${esc(draft.poster1.dish)}"><datalist id="ed-products">${products.map(d=>`<option value="${esc(d.name)}">¥${d.price}/${esc(d.unit)}</option>`).join('')}</datalist></label>`;
    }
    const v = getP(draft, p);
    const val = kind === 'tags' ? (v || []).join(' ') : v ?? '';
    return kind === 'textarea' || kind === 'tags'
      ? `<label>${esc(label)}<textarea rows="${p.endsWith('body') ? 12 : 3}" data-path="${p}" data-kind="${kind || ''}">${esc(val)}</textarea></label>`
      : `<label>${esc(label)}<input data-path="${p}" value="${esc(val)}"></label>`;
  }).join('');
  $$('#ed-fields [data-path]').forEach((el) => el.addEventListener('input', () => {
    const v = el.dataset.kind === 'tags' ? el.value.split(/\s+/).filter(Boolean) : el.value;
    setP(draft, el.dataset.path, v);
    if(el.dataset.path==='poster1.dish'){
      const product=draft.menu.sections.flatMap(s=>s.items).find(d=>d.name===v);
      if(product)draft.poster1.priceItem=product.id;
    }
    schedulePreview();
  }));
  $$('#ed-fields [data-price]').forEach((el) => el.addEventListener('input', () => {
    for (const s of draft.menu.sections) for (const it of s.items) if (it.id === el.dataset.price) it.price = Number(el.value);
    schedulePreview();
  }));
  $$('#ed-fields [data-combo]').forEach((el) => el.addEventListener('input', () => {
    for (const c of draft.menu.combos) if (c.id === el.dataset.combo) c.price = Number(el.value);
    schedulePreview();
  }));
  $('#ed-msg').innerHTML = '';
  $('#pv-title').textContent = id === 'post' ? '小红书正文预览' : '实时预览：' + (ASSETS.find((a) => a.id === id)?.name || '');
  schedulePreview(0);
}
function schedulePreview(delay = 350) {
  clearTimeout(previewTimer);
  $('#pv-state').className = 'pill busy';
  $('#pv-state').textContent = '预览中…';
  previewTimer = setTimeout(doPreview, delay);
}
async function doPreview() {
  const id = $('#ed-asset').value;
  if (id === 'post') {
    const r = await api('/api/compliance/check', { method: 'POST', body: { data: draft.xhs.post } });
    $('#pv-box').innerHTML = `<div class="phone"><div class="ph-title">${esc(draft.xhs.post.title)}</div><pre class="ph-body">${esc(draft.xhs.post.body)}</pre><div class="ph-tags">${esc(draft.xhs.post.tags.join(' '))}</div></div>`;
    return showHits(r);
  }
  const r = await apiRequest(rel('api/preview'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, patch: draft }) });
  if (r.ok) {
    const svg = await r.text();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const a = ASSETS.find((x) => x.id === id) || { kind: 'xhs', name: id, spec: {} };
    const old = $('#pv-box img')?.src;
    $('#pv-box').innerHTML = `<div class="pv-frame">${framed(a, url, { lazy: false })}</div>`;
    if (old && old.startsWith('blob:')) URL.revokeObjectURL(old);
    return showHits({ status: 200, data: { ok: true } });
  }
  const data = await r.json();
  $('#pv-box').innerHTML = `<div class="pv-err"><h3>${ic('ban')}合规校验未通过：图片未生成，门店文案未保存</h3>${hitsHtml(data)}<p class="tips">改掉标红字段后，预览自动恢复。</p></div>`;
  showHits({ status: r.status, data });
}
// 改写方向（仅提示，不自动替换；措辞本身不含极限词/功效词）
const FIX = [
  [/极限|最|第一|顶级|唯一/, '换成可核实的具体描述：做法、食材、产地或出餐时间，如「现点现煮」「江城老味道」'],
  [/医疗|养生|功效|保健/, '普通食品只写口感与做法，如「碱水面筋道」「酸梅汤冰镇解渴」'],
  [/评价|好评|顾客|冒充|虚假/, '改为商家自述口吻，不写顾客评价与星级，如「店里每天现熬炸酱」'],
  [/明星|名人|代言|肖像/, '去掉名人与同款字样，只介绍自家菜品'],
  [/价格|优惠|折|促销/, '写清原价与套餐内容，价格以门店公示为准'],
];
const fixFor = (cat) => (FIX.find(([re]) => re.test(cat || '')) || [, '改为客观、可核实的描述后再保存'])[1];
function fieldName(path){
  const loc=String(path).replace(/\[(\d+)\]/g,'.$1');
  const found=Object.values(FIELDS).flat().find(item=>item?.[0]===loc);
  if (found) return found[1];
  return loc.startsWith('menu')?'菜单':loc.startsWith('xhs')?'图文内容':loc.startsWith('poster')?'海报文字':'送审文案';
}
function hitsHtml(data) {
  if (data.hits) return `<div class="hits"><div class="hits-head">${ic('ban')}<span class="code-tag">门店合规拦截</span><b>规范提示</b><span>有 ${data.hits.length} 处需要调整</span></div><ul>${data.hits.map((h) => `<li><div class="hit-top"><span class="hit-word">请核对</span><span class="hit-cat">${esc(h.category)}</span>${h.where ? `<span class="hit-where">${esc(fieldName(h.where))}</span>` : ''}</div><div class="hit-law">${esc(ruleText(h.law))}</div><div class="hit-fix">${ic('edit')}<span>${esc(fixFor(h.category))}</span></div></li>`).join('')}</ul></div>`;
  if (data.audit) return `<div class="hits"><div class="hits-head">${ic('ban')}<span class="code-tag">体检未通过</span><b>门店合规体检未通过</b><span>${esc(data.message || data.audit.summary || '')}</span></div></div>`;
  return `<div class="hits"><div class="hits-head">${ic('ban')}<b>不能保存</b><span>${esc(/[a-z_]{3,}/i.test(data.error||"")?"请检查输入内容和允许范围":data.error||"")}</span></div>${data.errors ? '<ul>' + data.errors.map((e) => `<li>${esc(e)}</li>`).join('') + '</ul>' : ''}</div>`;
}
function showHits(r) {
  const st = $('#pv-state');
  $$('#ed-fields [data-path]').forEach((el) => el.classList.remove('bad'));
  if (r.status === 200) { st.className = 'pill ok'; st.textContent = '合规 · 可保存'; $('#ed-msg').innerHTML = ''; return; }
  st.className = 'pill bad';
  st.textContent = r.status === 422 ? '已合规拦截' : '数据有误';
  $('#ed-msg').innerHTML = hitsHtml(r.data);
  for (const h of r.data.hits || []) {
    const p = (h.where || '').replace(/\[(\d+)\]/g, '.$1');
    $$('#ed-fields [data-path]').forEach((el) => { if (p && (p === el.dataset.path || p.startsWith(el.dataset.path + '.') || el.dataset.path.endsWith(p))) el.classList.add('bad'); });
  }
}
$('#ed-save').addEventListener('click', async () => {
  const btn=$('#ed-save');
  if (btn.disabled) return;
  btn.disabled=true;
  let r;
  const sent=JSON.stringify(draft);
  try {r = await api('/api/copy', { method: 'PUT', body: { copy: draft, expectedRev:savedRev } });}
  catch { $('#ed-msg').textContent='连接中断，原稿仍保留。恢复后可再次保存。'; return; }
  finally {btn.disabled=false;}
  if (r.ok) {
    COPY=r.data.copy; bust=Date.now(); renderGallery(); drawPhotoStage();
    if(sent!==JSON.stringify(draft)){$('#ed-msg').textContent='已保存上次提交。之后的修改仍保留在编辑器里，请核对后再保存。';return;}
    draft=structuredClone(COPY);renderEditor();
    $('#ed-msg').innerHTML = `<div class="okbox">${ic('check')}<span>已保存（第 <b class="num">${esc(r.data.rev)}</b> 版），全部图片已按新文案重新生成。</span></div>`;
  } else showHits(r);
});
$('#ed-reset').addEventListener('click', async () => {
  if (!confirm('恢复为默认文案、视觉配色与价格？')) return;
  const r = await api('/api/copy/reset', { method: 'POST' });
  COPY = r.data.copy; draft=null; bust = Date.now(); renderGallery(); drawPhotoStage(); renderEditor(); renderCampaignMeta(null);
});

// ---------- AI 自由创意定制海报与图文 ----------
const CAMPAIGN_PRESETS = {
  winter: { prompt: '冬至招牌鱼籽炸酱面 · 暖金国潮风', style: 'guochao', mood: 'festive' },
  summer: { prompt: '毕业季鱼籽双人餐 · 清爽夏日手账风', style: 'journal', mood: 'fresh' },
  sakura: { prompt: '江城樱花季 · 冰镇酸梅汤 · 杂志分栏风', style: 'editorial', mood: 'refined' },
};
const LAYOUT_NAME_MAP = {
  classic_frame: '经典国潮框景',
  editorial_split: '杂志分栏编辑风',
  modern_poster: '现代几何海报',
  warm_card: '温润手账画卡',
};

function renderCampaignMeta(resOrTheme) {
  const box = $('#cg-meta');
  if (!box) return;
  const vt = resOrTheme?.visualTheme || (resOrTheme?.palette ? resOrTheme : null);
  if (!vt) {
    box.innerHTML = '<div class="cg-idle">当前展示：默认老汉口陶砖红经典方案 · 输入任意主题即可动态重绘配色、构图、原创矢量纹样与全部文案。</div>';
    return;
  }
  const src = resOrTheme?.model_source || vt.modelSource || 'local-dynamic-theme-engine';
  const srcText = src === 'local-dynamic-theme-engine' ? '门店配色' : '活动创意';
  const layoutText = LAYOUT_NAME_MAP[vt.layoutStyle] || '经典国潮框景';
  const pal = vt.palette || {};
  const swatches = ['bg', 'bg2', 'accent', 'gold', 'paper', 'band']
    .filter((k) => pal[k])
    .map((k) => `<span class="cg-swatch" title="${({bg:'主底色',bg2:'衬色',accent:'强调色',gold:'金色',paper:'纸色',band:'色带'})[k]} · ${esc(pal[k])}"><i style="background:${esc(pal[k])}"></i><code>${esc(pal[k])}</code></span>`)
    .join('');
  const compNote='已保留 AI 辅助生成标识，请核对活动信息。';
  const motifTag = vt.motifName ? `<span class="jv-tag">定制矢量纹样：<b>${esc(vt.motifName)}</b></span>` : '';
  box.innerHTML = `<div class="cg-active">
    <div class="cg-tags">
      <span class="jv-badge cg-model-badge">${esc(srcText)}</span>
      <span class="jv-tag">版式：<b>${esc(layoutText)}</b></span>
      <span class="jv-tag">活动角标：<b>${esc(vt.promoBadge || '上新')}</b></span>
      ${motifTag}

    </div>
    <div class="cg-swatches">${swatches}</div>
    <div class="cg-comp">${ic('shield')}<span>${esc(compNote)}</span></div>
  </div>`;
}

async function runCampaignGenerate() {
  const prompt = ($('#cg-prompt')?.value || '').trim();
  if (!prompt) {
    $('#cg-meta').innerHTML = '<div class="hits"><div class="hits-head"><b>请输入想要生成的活动或节气创意主题</b></div></div>';
    return;
  }
  const btn = $('#cg-run');
  if(btn?.disabled)return;
  const expectedRev=savedRev;
  const unchanged=()=>!draft||JSON.stringify(draft)===JSON.stringify(COPY);
  if(!unchanged()){$('#cg-meta').textContent='编辑文案中还有未保存的改动，请先核对并保存。';return;}
  if (btn) btn.disabled = true;
  $('#cg-meta').innerHTML = '<div class="cg-idle">AI 正在构思合规文案、专属配色、构图版式与原创矢量纹样，请稍候…</div>';
  try {
    let r = await api('./api/ai/generate-campaign', {
      method: 'POST',
      body: {
        prompt,dryRun:true,expectedRev,
        style: $('#cg-style')?.value || 'auto',
        mood: $('#cg-mood')?.value || 'warm',
      },
    });
    if (r.ok && r.data?.copy) {
      if(prompt!==$('#cg-prompt').value.trim()||!unchanged()||expectedRev!==savedRev){
        $('#cg-meta').textContent='输入或菜单已变化，保留原稿，请重新生成。';return;
      }
      const candidate=r.data.copy;
      const summary=[...(r.data.facts?.warnings||[]),candidate.xhs.post.body,'采用这套海报、封面与笔记文案并保存？仅更新店内版本。'].join('\n');
      if(!confirm(summary)){$('#cg-meta').textContent='未采用，原稿已保留。';return;}
      const old=JSON.stringify(COPY);
      r=await api('/api/copy',{method:'PUT',body:{copy:candidate,expectedRev}});
      if(!r.ok){$('#cg-meta').innerHTML=hitsHtml(r.data);return;}
      COPY = r.data.copy;
      if(!draft||JSON.stringify(draft)===old)draft=null;
      bust = Date.now();
      renderGallery();
      renderPost();
      renderCampaignMeta(r.data);
      drawPhotoStage();
      if ($('#tab-edit')?.classList.contains('on')) renderEditor();
    } else {
      $('#cg-meta').innerHTML = hitsHtml(r.data || { error: '生成失败' });
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

$$('[data-cgpreset]').forEach((b) => b.addEventListener('click', () => {
  const p = CAMPAIGN_PRESETS[b.dataset.cgpreset];
  if (!p) return;
  if ($('#cg-prompt')) $('#cg-prompt').value = p.prompt;
  if ($('#cg-style')) $('#cg-style').value = p.style;
  if ($('#cg-mood')) $('#cg-mood').value = p.mood;
}));
$('#cg-run')?.addEventListener('click', runCampaignGenerate);
$('#cg-prompt')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); runCampaignGenerate(); }
});
$('#cg-reset')?.addEventListener('click', async () => {
  if(!confirm('恢复默认设置会替换当前文案、营业信息和价格，确认继续？'))return;
  const btn = $('#cg-reset');
  if (btn) btn.disabled = true;
  try {
    const r = await api('./api/copy/reset', { method: 'POST' });
    if (r.ok && r.data?.copy) {
      COPY = r.data.copy; draft=null;
      bust = Date.now();
      renderGallery();
      renderPost();
      renderCampaignMeta(null);
      if ($('#tab-edit')?.classList.contains('on')) renderEditor();
    }
  } finally {
    if (btn) btn.disabled = false;
  }
});

// ---------- 小红书正文 ----------
async function renderPost() {
  const r = await api('/api/xhs/post');
  $('#x-title').textContent = r.data.title;
  $('#x-body').textContent = r.data.body;
  $('#x-tags').textContent = r.data.tags.join(' ');
  const btn = $('#x-copy');
  const done = () => { btn.innerHTML = `${ic('check')}已复制`; btn.classList.add('is-done'); };
  btn.onclick = async () => {
    try { await navigator.clipboard.writeText(r.data.text); done(); }
    catch { const t = document.createElement('textarea'); t.value = r.data.text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); }
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.innerHTML = `${ic('copy')}一键复制正文 + 话题`; btn.classList.remove('is-done'); }, 1600);
  };
}
$('#x-edit').addEventListener('click', () => { sessionStorage.setItem('edit-target', 'post'); $('#ed-asset').value = 'post'; showTab('edit'); });

// ---------- 合规体检 ----------
function ruleText(law) {
  return String(law||'').replace('普通食品不得宣称疾病预防、治疗功能或保健功效','普通食品只描述实际食材、做法与口感，不得作医疗或保健承诺');
}

async function runAudit() {
  $('#a-run').disabled = true;
  $('#a-summary').textContent = '体检中…';
  const r = await api('/api/audit');
  const d = r.data;
  $('#a-summary').className = 'summary ' + (d.ok ? 'ok' : 'bad');
  $('#a-summary').innerHTML = `${ic(d.ok ? 'check' : 'ban')}<span>${esc(d.summary)}</span>`;
  $('#a-items').innerHTML = d.items.map((it) => {
    const pass = it.checks.filter((c) => c.ok).length;
    return `<div class="ai-card ${it.ok ? 'ok' : 'bad'}"><div class="ai-head"><span class="ai-dot">${ic(it.ok ? 'check' : 'x')}</span><b>${esc(it.name)}</b><span class="ai-count">${pass}/${it.checks.length}</span></div><ul>${it.checks.map((c) => `<li class="${c.ok ? 'yes-row' : 'no'}">${ic(c.ok ? 'check' : 'x')}<span>${esc(c.label.replace(/（Info.*?）/,'').replace('TrimBox / BleedBox / 裁切线','裁切框、出血与裁切线'))} ${/ProduceID|[a-f0-9]{12,}/i.test(c.detail)?`<details><summary>查看标识</summary>${esc(c.detail.replace('ProduceID','生成编号'))}</details>`:`<span class="d">${esc(String(c.detail||'').replace(/^Trim /,'成品 '))}</span>`}</span></li>`).join('')}</ul></div>`;
  }).join('');
  $('#a-run').disabled = false;
  loadLog();
}
$('#a-run').addEventListener('click', runAudit);
$('#c-run').addEventListener('click', async () => {
  const r = await api('/api/compliance/check', { method: 'POST', body: { text: $('#c-text').value } });
  $('#c-out').innerHTML = r.status === 200
    ? `<div class="okbox">${ic('check')}<span>门店合规自检通过 · 未命中违禁表述，可用于宣传。</span></div>`
    : hitsHtml(r.data);
  loadLog();
});
$('#print-gallery').onclick=()=>$('#g-print').previousElementSibling.scrollIntoView({block:'start'});
$('#edit-price').onclick=()=>{showTab('edit');$('#ed-asset').value='menu';$('#ed-asset').dispatchEvent(new Event('change'));};
$('#c-try').addEventListener('click', async () => {
  const input=$('#c-text').value.trim();
  if (!input) {$('#c-out').textContent='请先填写待检查的文案';return;}
  const r=await api('/api/compliance/check',{method:'POST',body:{text:input}});
  if(!r.ok) {$('#c-out').innerHTML=hitsHtml(r.data);loadLog();return;}
  showTab('edit');
  $('#ed-asset').value='poster-1';
  $('#ed-asset').dispatchEvent(new Event('change'));
  const field=$('[data-path="poster1.titleB"]');
  field.value=input;
  field.dispatchEvent(new Event('input'));
  field.focus();
});
async function loadLog() {
  const r = await api('/api/compliance/blocked');
  $('#c-log').innerHTML = r.data.items.map((x) => `<li><time>${esc(new Date(x.at).toLocaleString())}</time><span>文案校验</span><b>${(x.hits || []).length} 处需修改</b></li>`).join('') || '<li>暂无</li>';
}
async function loadRules() {
  const r = await api('/api/compliance/rules');
  $('#c-rules').innerHTML = r.data.rules.map((x) => `<div class="rule"><b>${esc(x.category)}</b> <span class="num">· ${x.words.length + x.patterns.length}</span><p class="rule-law">${esc(ruleText(x.law))}</p></div>`).join('');
}

// ---------- 交付 ----------
async function loadDeliver() {
  const r = await api('/api/deliverables');
  const files = r.data.manifest?.files || [];
  $('#d-files').innerHTML = '<tr><th>文件</th><th>类型</th><th>大小</th><th>AI 标识</th></tr>' + files.map((f) => `<tr><td><a href="deliverables/${f.path.split('/').map(encodeURIComponent).join('/')}" target="_blank" rel="noopener">${esc(f.path)}</a></td><td>${esc(({'pdf-print':'印刷稿','pdf':'文档','pdf-xhs':'图文合集','svg':'矢量图','text':'文案','txt':'文案','report':'报告','html':'预览','pdf-bundle':'图文合集','svg-xhs':'图文','svg-print':'印刷源稿'})[f.type] || '文件')}</td><td class="num">${(f.bytes / 1024).toFixed(0)} KB</td><td>${f.aigc ? `<span class="yes">${ic('check')}角标 + 元数据</span>` : '—'}</td></tr>`).join('');
  if (r.data.manifest) $('#d-out').innerHTML = `<div class="okbox">${ic('check')}<span>上次导出：<span class="num">${esc(new Date(r.data.manifest.generatedAt).toLocaleString())}</span> ｜ ${esc(r.data.manifest.audit.summary)}</span></div>`;
}
$('#d-run').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  let r;
  try { r = await api('/api/export', { method: 'POST' }); } finally { b.disabled = false; }
  $('#d-out').innerHTML = r.ok ? `<div class="okbox">${ic('check')}<span>导出完成：<b class="num">${r.data.manifest.files.length}</b> 个文件 ｜ ${esc(r.data.manifest.audit.summary)}</span></div>` : hitsHtml(r.data);
  loadDeliver();
});

// ---------- AI 广告法合规审核与一键改写裁决 ----------
const JUDGE_PRESETS = {
  redline: {
    channel: 'poster',
    text: '',
  },
  'missing-ai': {
    channel: 'xhs',
    text: '武汉陶仙居招牌鱼籽炸酱面 18 元一碗，现煮碱水面配手炒肉丁炸酱与金黄鱼籽，热面趁热拌，欢迎到店品尝。',
  },
  clean: {
    channel: 'xhs',
    text: '陶仙居老汉口风味面馆：招牌鱼籽炸酱面 18 元一碗，现煮碱水面配手炒肉丁炸酱与金黄鱼籽，辣度可选。注：本图文含AI辅助生成元素，实物与价格以门店公示为准。',
  },
};

let LAST_JUDGEMENT = null;

function humanDecision(value) {
  return ({COPY_APPROVED:'审核通过',REWRITE_REQUIRED:'需要调整',REDLINE_BLOCKED:'暂停采用'})[value] || '待复核';
}
function verdictTone(decision) {
  if (decision === 'COPY_APPROVED') return 'v-ok';
  if (decision === 'REWRITE_REQUIRED') return 'v-warn';
  return 'v-bad';
}

function renderJudgement(v) {
  LAST_JUDGEMENT = v;
  const tone = verdictTone(v.decision);
  const reviewed=$('#j-text').value;
  
  const evHtml=(v.evidence||[]).map(line=>`<li>${esc(line)}</li>`).join('');
  const flagHtml = v.risk_flags?.length ? `<span class="jv-flag">共 ${v.risk_flags.length} 项风险提示</span>` : '';
  const ovInfo = v.overridden && v.override
    ? `<div class="okbox">${ic('check')}<span>已由 <b>${esc(v.override.operator)}</b> 人工覆写为 <code>${humanDecision(v.override.decision)}</code>：${esc(v.override.reason)}</span></div>`
    : '';
  const hasRewrite = typeof v.rewritten_copy === 'string' && v.rewritten_copy.trim().length > 0;
  $('#j-result').innerHTML = `<div class="judge-verdict ${tone}">
    <div class="jv-top">
      <span class="jv-badge">${humanDecision(v.decision)}</span>
      <span class="jv-label">${esc(v.verdict_label)}</span>
    </div>
    <div class="jv-metrics">

      <span class="jv-tag">${v.needs_human_review ? '需人工复核/采纳改写' : (v.auto_executed ? '已自动检查' : '待确认')}</span>
    </div>
    <p class="jv-reason">${esc(v.reasoning)}</p>
    ${evHtml ? `<ul class="jv-ev">${evHtml}</ul>` : ''}
    ${flagHtml ? `<div class="jv-flags">${flagHtml}</div>` : ''}
    ${hasRewrite ? `<div class="jv-rewrite">
      <div class="jv-rewrite-head"><span>建议改写稿 · 含 AI 辅助生成声明</span><span></span></div>
      <pre id="j-rewritten">${esc(v.rewritten_copy)}</pre>
      <div class="jv-actions">
        <button type="button" class="primary" id="j-adopt">${ic('check')}一键采纳合规版</button>
        <button type="button" id="j-copy-rw">${ic('copy')}复制合规文案</button>
      </div>
    </div>` : ''}
    ${ovInfo}
    <details class="jv-override">
      <summary>记录人工复核意见</summary>
      <div class="jv-ov-form">
        <select id="j-ov-dec" aria-label="人工覆写结论">
          <option value="COPY_APPROVED">合规通过</option>
          <option value="REWRITE_REQUIRED">需改写完善</option>
          <option value="REDLINE_BLOCKED">红线拦截</option>
        </select>
        <input id="j-ov-op" placeholder="复核人（如：陶仙居店长）" value="门店运营复核员">
        <input id="j-ov-reason" class="ov-full" placeholder="填写复核原因（必填）">
        <div class="ov-full row" style="margin:2px 0 0"><button type="button" id="j-ov-submit">${ic('shield')}保存复核意见</button><span id="j-ov-msg"></span></div>
      </div>
    </details>
  </div>`;

  const adoptBtn = $('#j-adopt');
  if (adoptBtn) {
    adoptBtn.addEventListener('click', () => {
      if($('#j-text').value!==reviewed){adoptBtn.textContent='文案已修改，请重新核查';return;}
      $('#j-text').value = v.rewritten_copy;
      adoptBtn.classList.add('is-done');
      adoptBtn.innerHTML = `${ic('check')}已采纳至审核框（可再次校验通过）`;
    });
  }
  const copyBtn = $('#j-copy-rw');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(v.rewritten_copy); }
      catch {
        const t = document.createElement('textarea'); t.value = v.rewritten_copy;
        document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
      }
      copyBtn.classList.add('is-done');
      copyBtn.innerHTML = `${ic('check')}已复制`;
      setTimeout(() => { copyBtn.classList.remove('is-done'); copyBtn.innerHTML = `${ic('copy')}复制合规文案`; }, 1500);
    });
  }
  const ovBtn = $('#j-ov-submit');
  if (ovBtn) {
    ovBtn.addEventListener('click', async () => {
      ovBtn.disabled = true;
      try {
        const r = await api('./api/ai/judge/override', {
          method: 'POST',
          body: {
            id: v.id,
            decision: $('#j-ov-dec').value,
            operator: $('#j-ov-op').value,
            reason: $('#j-ov-reason').value,
            adopted_copy: v.rewritten_copy || '',
          },
        });
        if (r.ok && r.data.judgement) {
          renderJudgement(r.data.judgement);
          loadJudgeHistory();
        } else {
          $('#j-ov-msg').innerHTML = `<span style="color:var(--bad)">${esc(r.data.message || r.data.error || '覆写失败')}</span>`;
        }
      } finally {
        ovBtn.disabled = false;
      }
    });
  }
}

async function runAiJudge() {
  const text = ($('#j-text')?.value || '').trim();
  if (!text) {
    $('#j-result').innerHTML = '<div class="hits"><div class="hits-head"><b>请输入待审核文案</b></div></div>';
    return;
  }
  const btn = $('#j-run');
  btn.disabled = true;
  $('#j-result').innerHTML = '<div class="judge-empty">AI 正在核查广告法极限词、功效词、假评价与 AI 辅助生成标识…</div>';
  try {
    const r = await api('./api/ai/judge', {
      method: 'POST',
      body: { text, channel: $('#j-channel')?.value || 'poster', requireAiLabel: true },
    });
    if (r.ok) {
      if(text!==$('#j-text').value.trim()){$('#j-result').textContent='原稿已改，请再次核查。';return;}
      renderJudgement(r.data);
      loadJudgeHistory();
    } else {
      $('#j-result').innerHTML = hitsHtml(r.data);
    }
  } finally {
    btn.disabled = false;
  }
}

async function loadJudgeHistory() {
  const r = await api('./api/ai/judgements?limit=12');
  if (!r.ok) return;
  const items = r.data.items || [];
  if ($('#j-hist-count')) $('#j-hist-count').textContent = `${r.data.total ?? items.length} 条`;
  const ul = $('#j-history');
  if (!ul) return;
  ul.innerHTML = items.length
    ? items.map((x) => `<li><span class="jh-code">${humanDecision(x.decision)}</span><span class="jh-txt">${esc(x.verdict_label || '文案审核')}</span><span>${x.overridden ? '人工覆写' : x.model_source && x.model_source !== 'local-reasoning-engine' ? '在线复核' : '店内复核'}</span></li>`).join('')
    : '<li>还没有审核记录。</li>';
}

$$('[data-jpreset]').forEach((btn) => btn.addEventListener('click', () => {
  const p = JUDGE_PRESETS[btn.dataset.jpreset];
  if (!p) return;
  if ($('#j-channel')) $('#j-channel').value = p.channel;
  if ($('#j-text')) $('#j-text').value = p.text;
  runAiJudge();
}));
$('#j-run')?.addEventListener('click', runAiJudge);
$('#j-load-xhs')?.addEventListener('click', async () => {
  const r = await api('./api/xhs/post');
  if (r.ok && $('#j-text')) {
    if ($('#j-channel')) $('#j-channel').value = 'xhs';
    $('#j-text').value = r.data.text || '';
    runAiJudge();
  }
});

// ---------- 通用复制工具 ----------
async function copyText(text, btn, defaultHtml) {
  const val = String(text || '');
  try { await navigator.clipboard.writeText(val); }
  catch {
    const t = document.createElement('textarea');
    t.value = val;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  if (btn) {
    btn.classList.add('is-done');
    btn.innerHTML = `${ic('check')}已复制`;
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.classList.remove('is-done');
      btn.innerHTML = defaultHtml;
    }, 1600);
  }
}

// ---------- 手机扫码看成片弹窗 ----------
function initQrModal() {
  const modal = $('#qrModal');
  if (!modal) return;
  const fallbackBase = `${location.origin}${location.pathname.replace(/\/$/, '')}`;
  let currentBase = fallbackBase;

  const previewUrlFor = (base) => `${String(base || fallbackBase).replace(/\/$/, '')}/?view=preview`;
  const renderQr = () => {
    const targetUrl = previewUrlFor(currentBase);
    const draw = typeof window.SAIG_QR_SVG === 'function' ? window.SAIG_QR_SVG : null;
    if (draw) {
      $('#qrModalSvg').innerHTML = draw(targetUrl, { border: 2, label: '手机扫码看陶仙居门店成片' });
    }
    $('#qrModalUrl').textContent = targetUrl;
    $('#qrOpenLink')?.setAttribute('href', './?view=preview');
  };

  renderQr();
  if (location.pathname==='/' && /^(localhost|127\.0\.0\.1)$/i.test(location.hostname)) api('./api/lan').then(({ ok, data }) => {
    if (!ok || !Array.isArray(data?.urls) || !data.urls.length) return;
    if (/^(localhost|127\.0\.0\.1)$/i.test(location.hostname)) {
      currentBase = data.urls[0];
    }
    const sel = $('#qrLanSelect');
    const opts = [];
    if (!/^(localhost|127\.0\.0\.1)$/i.test(location.hostname)) {
      opts.push({ label: `当前访问地址（${fallbackBase}）`, value: fallbackBase });
    }
    data.urls.forEach((u, i) => opts.push({ label: `局域网地址 ${i + 1}（${u}）`, value: u }));
    if (opts.length > 0 && sel) {
      sel.innerHTML = opts.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
      sel.value = currentBase;
      $('#qrLanRow')?.classList.remove('hidden');
    }
    renderQr();
  });

  $('#qrLanSelect')?.addEventListener('change', (e) => {
    currentBase = e.target.value;
    renderQr();
  });
  const openQr = () => {
    renderQr();
    modal.classList.remove('hidden');
  };
  const closeQr = () => modal.classList.add('hidden');
  $('#qrBtn')?.addEventListener('click', openQr);
  $('#x-qr-btn')?.addEventListener('click', openQr);
  $$('[data-qr-close]').forEach((el) => el.addEventListener('click', closeQr));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeQr();
  });
  const copyBtn = $('#qrCopyBtn');
  if (copyBtn) {
    const def = copyBtn.innerHTML;
    copyBtn.addEventListener('click', () => copyText($('#qrModalUrl').textContent, copyBtn, def));
  }
}

// ---------- 独立手机成片预览路由 /?view=preview ----------
function buildPostFullText(copy) {
  const p = copy?.xhs?.post || {};
  return [p.title || '', '', p.body || '', '', (p.tags || []).join(' ')].join('\n').trim();
}

function buildMomentsText(copy) {
  const p = copy?.xhs?.post || {};
  const lines = String(p.body || '').split('\n').filter(Boolean);
  const picked = lines.slice(0, 5).join('\n');
  return `【${copy?.store?.name || '陶仙居'}】${p.title || ''}\n${picked}\n注：图片为 AI 辅助生成示意，实物与价格以门店公示为准。`;
}

async function initPreviewMode() {
  document.body.classList.add('is-preview');
  document.title = '陶仙居鱼籽炸酱面 · 手机成片预览';
  $('#desk-top')?.setAttribute('hidden', '');
  $('#tabs')?.setAttribute('hidden', '');
  $('main')?.setAttribute('hidden', '');
  $('#desk-footer')?.setAttribute('hidden', '');
  const root = $('#preview-root');
  root.hidden = false;

  const [aRes, cRes] = await Promise.all([api('./api/assets'), api('./api/copy')]);
  ASSETS = aRes.data?.assets || [];
  COPY = cRes.data?.copy || {};
  const initMeta = cRes.data?.meta || {};
  const pv = {
    mode: 'xhs',
    xhsIdx: 0,
    lbId: 'poster-1',
    lbZoom: 100,
    showBleed: true,
    rev: initMeta.rev ?? 0,
    updatedAt: initMeta.updatedAt || '',
    fingerprint: JSON.stringify(COPY),
    flashSync: false,
  };

  const renderPreview = () => {
    const xhsAssets = ASSETS.filter((a) => a.kind === 'xhs');
    const printAssets = ASSETS.filter((a) => a.kind !== 'xhs');
    const post = COPY.xhs?.post || {};
    const curXhs = xhsAssets[pv.xhsIdx] || xhsAssets[0];
    const curLb = printAssets.find((a) => a.id === pv.lbId) || printAssets[0];

    let paneHtml = '';
    let barHtml = '';

    if (pv.mode === 'xhs') {
      paneHtml = `
        <div class="xhs-carousel-wrap">
          <div class="xhs-carousel" id="pv-xhs-track" aria-label="小红书 6 张成图轮播">
            ${xhsAssets.map((a, idx) => `<div class="xhs-slide" data-idx="${idx}"><img src="${esc(rel(a.svg))}?v=${bust}" alt="${esc(a.name)}"></div>`).join('')}
          </div>
          <span class="xhs-counter" id="pv-xhs-counter">${pv.xhsIdx + 1} / ${xhsAssets.length}</span>
          <button type="button" class="xhs-nav-btn prev" id="pv-xhs-prev" aria-label="上一张">‹</button>
          <button type="button" class="xhs-nav-btn next" id="pv-xhs-next" aria-label="下一张">›</button>
        </div>
        <div class="xhs-dots" id="pv-xhs-dots">
          ${xhsAssets.map((_, idx) => `<button type="button" class="xhs-dot ${idx === pv.xhsIdx ? 'on' : ''}" data-dot="${idx}" aria-label="第 ${idx + 1} 张"></button>`).join('')}
        </div>
        <article class="xhs-note-card">
          <div class="xhs-author">
            <div class="xhs-author-left">
              <img class="xhs-avatar codex-brand-icon" src="./art/brand-logo.png" alt="">
              <span class="xhs-author-name">${esc(COPY.store?.name || '陶仙居鱼籽炸酱面')}</span>
            </div>
            <span class="xhs-author-tag">商家自营 · 武汉</span>
          </div>
          <h2 class="xhs-note-title">${esc(post.title || '')}</h2>
          <pre class="xhs-note-body">${esc(post.body || '')}</pre>
          <div class="xhs-note-tags">${(post.tags || []).map((t) => `<span class="xhs-tag-pill">${esc(t)}</span>`).join('')}</div>
        </article>
        <div class="xhs-ai-footer">
          ${ic('spark')}
          <div><b>内容含 AI 生成</b> · 6 张成图左下角均带显式 AI 标识（≥ 最短边 5%）及 AIGC 元数据，实物与价格以门店公示为准。</div>
        </div>`;
      barHtml = `
        <button type="button" class="primary" id="pv-copy-post">${ic('copy')}复制正文 + 话题</button>
        <button type="button" id="pv-save-cur">${ic('down')}保存当前第 ${pv.xhsIdx + 1} 张 PNG</button>`;
    } else if (pv.mode === 'moments') {
      paneHtml = `
        <article class="moments-card">
          <img class="moments-avatar codex-brand-icon" src="./art/brand-logo.png" alt="">
          <div class="moments-main">
            <div class="moments-nick">${esc(COPY.store?.name || '陶仙居鱼籽炸酱面')}</div>
            <div class="moments-text">${esc(buildMomentsText(COPY))}</div>
            <div class="moments-grid">
              ${xhsAssets.map((a, idx) => `<button type="button" class="moments-cell" data-mzoom="${esc(rel(a.svg))}?v=${bust}" data-malt="${esc(a.name)}" title="点击放大查看"><img src="${esc(rel(a.svg))}?v=${bust}" alt="${esc(a.name)}"><span class="moments-cell-idx">${idx + 1}/6</span></button>`).join('')}
            </div>
            <div class="moments-meta">
              <span>武汉 · 老汉口风味面馆</span>
              <span class="moments-ai-tag">${ic('spark')}内容含 AI 生成</span>
            </div>
            <div class="moments-note-box">点击上方任意 6 宫格图片可全屏放大核对；门店自营发布，价格以店内公示为准。</div>
          </div>
        </article>`;
      barHtml = `
        <button type="button" class="primary" id="pv-copy-moments">${ic('copy')}复制朋友圈文案</button>
        <button type="button" id="pv-save-all-xhs">${ic('down')}保存 6 张成图 PNG</button>`;
    } else if (curLb) {
      const sp = curLb.spec || {};
      const insetY = ((sp.bleed / (sp.trimH + 2 * sp.bleed)) * 100).toFixed(3);
      const insetX = ((sp.bleed / (sp.trimW + 2 * sp.bleed)) * 100).toFixed(3);
      paneHtml = `
        <div class="lb-controls">
          <div class="lb-asset-pills">
            ${printAssets.map((a) => `<button type="button" class="lb-pill ${a.id === curLb.id ? 'on' : ''}" data-lb="${esc(a.id)}">${esc(a.id === 'menu' ? 'A3 门店菜单' : a.id === 'poster-1' ? 'A2 海报 1' : 'A2 海报 2')}</button>`).join('')}
          </div>
          <div class="lb-zoom-row">
            <div class="lb-zoom-btns">
              ${[75, 100, 150, 200].map((z) => `<button type="button" class="${pv.lbZoom === z ? 'on' : ''}" data-zoom="${z}">${z}%</button>`).join('')}
            </div>
            <label class="lb-bleed-toggle">
              <input type="checkbox" id="pv-bleed-chk" ${pv.showBleed ? 'checked' : ''}>
              <span>显示 3mm 出血裁切线</span>
            </label>
          </div>
        </div>
        <div class="lb-stage">
          <div class="lb-canvas" style="width:${pv.lbZoom}%">
            <img src="${esc(rel(curLb.svg))}?v=${bust}" alt="${esc(curLb.name)}">
            <div class="lb-trim-line ${pv.showBleed ? '' : 'hidden'}" style="top:${insetY}%;bottom:${insetY}%;left:${insetX}%;right:${insetX}%">
              <span class="lb-bleed-label">成品裁切线（外扩 ${sp.bleed}mm 出血）</span>
            </div>
          </div>
        </div>
        <div class="lb-spec-grid">
          <div class="lb-spec-item"><span>成品裁切尺寸</span><b>${sp.trimW} × ${sp.trimH} mm</b></div>
          <div class="lb-spec-item"><span>含出血尺寸</span><b>${sp.width} × ${sp.height} mm（+${sp.bleed}mm）</b></div>
          <div class="lb-spec-item"><span>字体与印刷保障</span><b>SIL OFL 1.1 矢量转曲零缺字</b></div>
          <div class="lb-spec-item"><span>AIGC 合规标识</span><b>显式角标 ≥ 5% + 元数据</b></div>
        </div>`;
      barHtml = `
        <a class="btn primary" href="${esc(rel(curLb.pdf))}?download=1">${ic('file')}下载印刷 PDF</a>
        <button type="button" id="pv-save-lb">${ic('down')}保存 PNG</button>`;
    }

    root.innerHTML = `
      <div class="pv-shell">
        <header class="pv-topbar">
          <div class="pv-brand">
            <img class="pv-seal codex-brand-icon" src="./art/brand-logo.png" alt="">
            <div class="pv-brand-text">
              <div class="pv-brand-title">${esc(COPY.store?.name || '陶仙居')} · 成片预览</div>
              <div class="pv-sync-pill ${pv.flashSync ? 'flash' : ''}" id="pv-sync-pill">
                <span class="pv-sync-dot"></span>
                <span>${pv.flashSync ? `已同步第 ${pv.rev} 版成片` : `第 ${pv.rev} 版 · 每 2 秒同步`}</span>
              </div>
            </div>
          </div>
          <a class="pv-back" href="./">返回工作台</a>
        </header>
        <div class="pv-mode-tabs" role="tablist" aria-label="投放场景切换">
          <button type="button" class="pv-mode-btn ${pv.mode === 'xhs' ? 'on' : ''}" data-pvmode="xhs">① 小红书笔记</button>
          <button type="button" class="pv-mode-btn ${pv.mode === 'moments' ? 'on' : ''}" data-pvmode="moments">② 朋友圈 6 宫格</button>
          <button type="button" class="pv-mode-btn ${pv.mode === 'lightbox' ? 'on' : ''}" data-pvmode="lightbox">③ 灯箱验出血</button>
        </div>
        <section class="pv-pane">${paneHtml}</section>
      </div>
      <div class="pv-sticky-bar">${barHtml}</div>`;

    pv.flashSync = false;

    $$('[data-pvmode]', root).forEach((b) => b.addEventListener('click', () => {
      pv.mode = b.dataset.pvmode;
      renderPreview();
    }));

    if (pv.mode === 'xhs') {
      const track = $('#pv-xhs-track', root);
      const syncDots = (idx) => {
        pv.xhsIdx = idx;
        const c = $('#pv-xhs-counter', root);
        if (c) c.textContent = `${idx + 1} / ${xhsAssets.length}`;
        $$('.xhs-dot', root).forEach((d, i) => d.classList.toggle('on', i === idx));
        const saveBtn = $('#pv-save-cur', root);
        if (saveBtn) saveBtn.innerHTML = `${ic('down')}保存当前第 ${idx + 1} 张 PNG`;
      };
      const goSlide = (idx, instant = false) => {
        const clamped = Math.max(0, Math.min(xhsAssets.length - 1, idx));
        syncDots(clamped);
        if (track) track.scrollTo({ left: clamped * track.clientWidth, behavior: instant ? 'auto' : 'smooth' });
      };
      if (track && pv.xhsIdx > 0) requestAnimationFrame(() => goSlide(pv.xhsIdx, true));
      let scTimer = null;
      track?.addEventListener('scroll', () => {
        clearTimeout(scTimer);
        scTimer = setTimeout(() => {
          if (!track.clientWidth) return;
          const idx = Math.round(track.scrollLeft / track.clientWidth);
          if (idx !== pv.xhsIdx) syncDots(Math.max(0, Math.min(xhsAssets.length - 1, idx)));
        }, 70);
      });
      $('#pv-xhs-prev', root)?.addEventListener('click', () => goSlide(pv.xhsIdx - 1));
      $('#pv-xhs-next', root)?.addEventListener('click', () => goSlide(pv.xhsIdx + 1));
      $$('[data-dot]', root).forEach((d) => d.addEventListener('click', () => goSlide(Number(d.dataset.dot))));

      const cp = $('#pv-copy-post', root);
      if (cp) {
        const def = cp.innerHTML;
        cp.addEventListener('click', () => copyText(buildPostFullText(COPY), cp, def));
      }
      const sv = $('#pv-save-cur', root);
      sv?.addEventListener('click', async () => {
        const target = xhsAssets[pv.xhsIdx] || xhsAssets[0];
        if (!target) return;
        sv.disabled = true;
        try { await exportPng(target.id); } finally { sv.disabled = false; }
      });
    } else if (pv.mode === 'moments') {
      $$('[data-mzoom]', root).forEach((cell) => cell.addEventListener('click', () => {
        const z = document.createElement('div');
        z.className = 'zoom';
        z.innerHTML = `<img src="${esc(cell.dataset.mzoom)}" alt="${esc(cell.dataset.malt)}">`;
        z.onclick = () => z.remove();
        document.body.appendChild(z);
      }));
      const cp = $('#pv-copy-moments', root);
      if (cp) {
        const def = cp.innerHTML;
        cp.addEventListener('click', () => copyText(buildMomentsText(COPY), cp, def));
      }
      const sa = $('#pv-save-all-xhs', root);
      sa?.addEventListener('click', async () => {
        sa.disabled = true;
        try { for (const a of xhsAssets) await exportPng(a.id); } finally { sa.disabled = false; }
      });
    } else if (pv.mode === 'lightbox') {
      $$('[data-lb]', root).forEach((b) => b.addEventListener('click', () => { pv.lbId = b.dataset.lb; renderPreview(); }));
      $$('[data-zoom]', root).forEach((b) => b.addEventListener('click', () => { pv.lbZoom = Number(b.dataset.zoom); renderPreview(); }));
      $('#pv-bleed-chk', root)?.addEventListener('change', (e) => { pv.showBleed = e.target.checked; renderPreview(); });
      const sl = $('#pv-save-lb', root);
      sl?.addEventListener('click', async () => {
        if (!curLb) return;
        sl.disabled = true;
        try { await exportPng(curLb.id); } finally { sl.disabled = false; }
      });
    }
  };

  renderPreview();

  // 2s 轮询自动刷新最新成片
  const pollTimer = setInterval(async () => {
    try {
      const r = await api('./api/copy');
      if (!r.ok || !r.data?.copy) return;
      const nextMeta = r.data.meta || {};
      const nextRev = nextMeta.rev ?? 0;
      const nextUpdated = nextMeta.updatedAt || '';
      const nextFp = JSON.stringify(r.data.copy);
      if (nextRev !== pv.rev || nextUpdated !== pv.updatedAt || nextFp !== pv.fingerprint) {
        COPY = r.data.copy;
        pv.rev = nextRev;
        pv.updatedAt = nextUpdated;
        pv.fingerprint = nextFp;
        pv.flashSync = true;
        bust = Date.now();
        renderPreview();
      }
    } catch { /* 网络瞬断忽略，下个周期重试 */ }
  }, 2000);
  window.addEventListener('beforeunload', () => clearInterval(pollTimer));
}

// ---------- 启动 ----------
(async () => {
  if(!await allowView(IS_PREVIEW?'customer':'merchant',null,'?view=preview')) return;
  window.dispatchEvent(new Event('store-loaded'));
  if (IS_PREVIEW) {
    await initPreviewMode();
    return;
  }
  const [h, a, c] = await Promise.all([api('./api/health'), api('./api/assets'), api('./api/copy')]);
  $('#status').className = 'status ' + (h.ok ? 'ok' : 'bad');
  $('#status').innerHTML = h.ok
    ? `<span class="dot"></span>在线 · <span class="num">${esc(h.data.assets)}</span> 张图 · 字体${h.data.fonts.mode === 'outline' ? '已转曲' : '回退模式'}${h.data.aiSocket ? ' · AI在线' : ''}`
    : '<span class="dot"></span>离线';
  ASSETS = a.data.assets;
  COPY = c.data.copy; savedRev=c.data.meta.rev;
  renderCampaignMeta(COPY?.visualTheme || null);
  renderGallery();
  loadArtPack();
  loadRules();
  loadJudgeHistory();
  initQrModal();
  const t = location.hash.slice(1);
  if (t) showTab(t);
  // 浏览器前进/后退或手动改 hash 时同步切换
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1);
    if ($('#tab-' + h) && !$('#tab-' + h).classList.contains('on')) showTab(h);
  });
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
