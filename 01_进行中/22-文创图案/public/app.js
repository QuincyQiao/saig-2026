const state = {
  meta: null,
  projects: [],
  activeProject: null,
  selectedPresetId: 'bagong_house',
  selectedPaletteId: 'vintage_red_brick',
  selectedStyleId: 'woodcut_engraving',
  selectedProductId: 'postcard',
  postcardSide: 'front',
  printPreviewCache: null,
  dualSplitOpen: false,
  dualLoadedProjectId: '',
  currentProofUrl: ''
};

const el = {
  presetsRow: document.getElementById('presets-row'),
  paletteChips: document.getElementById('palette-chips'),
  themeInput: document.getElementById('theme-input'),
  storyInput: document.getElementById('story-input'),
  colorPrimary: document.getElementById('color-primary'),
  colorAccent: document.getElementById('color-accent'),
  useCustomColor: document.getElementById('use-custom-color'),
  generateForm: document.getElementById('generate-form'),
  btnGenerate: document.getElementById('btn-generate'),
  complianceAlert: document.getElementById('compliance-alert'),
  activeProjectTag: document.getElementById('active-project-tag'),
  patternsGrid: document.getElementById('patterns-grid'),
  productTabs: document.getElementById('product-tabs'),
  printSpecStrip: document.getElementById('print-spec-strip'),
  mockupStage: document.getElementById('mockup-stage'),
  printStage: document.getElementById('print-stage'),
  postcardSideToggle: document.getElementById('postcard-side-toggle'),
  btnDownloadPdf: document.getElementById('btn-download-pdf'),
  btnDownloadPrintSvg: document.getElementById('btn-download-print-svg'),
  btnDownloadBackSvg: document.getElementById('btn-download-back-svg'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnExportMd: document.getElementById('btn-export-md'),
  provenanceTbody: document.getElementById('provenance-tbody'),
  guardrailResult: document.getElementById('guardrail-result'),
  historyList: document.getElementById('history-list'),
  signoffStatusPill: document.getElementById('signoff-status-pill'),
  btnDualSplit: document.getElementById('btn-dual-split'),
  dualPane: document.getElementById('dual-pane'),
  workbenchSplit: document.getElementById('workbench-split'),
  dualPhoneIframe: document.getElementById('dual-phone-iframe'),
  dualOpenLink: document.getElementById('dual-open-link'),
  dualProjectLabel: document.getElementById('dual-project-label'),
  dualNotchStatus: document.getElementById('dual-notch-status'),
  guardrailModal: document.getElementById('guardrail-modal'),
  guardrailDetails: document.getElementById('guardrail-details'),
  proofQrModal: document.getElementById('proof-qr-modal'),
  proofQrCanvas: document.getElementById('proof-qr-canvas'),
  proofQrUrl: document.getElementById('proof-qr-url'),
  qrProjectName: document.getElementById('qr-project-name'),
  qrModalSignoff: document.getElementById('qr-modal-signoff')
};

const PRODUCT_ICONS = { postcard: 'postcard', tote_bag: 'tote', fridge_magnet: 'magnet' };

function ico(name, cls = '') {
  return `<svg class="ico${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}

function setGenerateLabel(text) {
  el.btnGenerate.innerHTML = `${ico('sparkle')}<span>${escapeHtml(text)}</span>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showAlert(message, type = 'error') {
  el.complianceAlert.textContent = window.MoyiDisplay.text(message);
  el.complianceAlert.className = `alert ${type === 'ok' ? 'alert-ok' : 'alert-error'}`;
  el.complianceAlert.classList.remove('hidden');
}

function clearAlert() {
  el.complianceAlert.classList.add('hidden');
}

async function apiJson(url, options = {}) {
  const opts={...options,headers:{'Content-Type':'application/json',...(options.headers||{})}};
  const res=url.endsWith('/projects/generate')
    ?await window.MoyiWork.send(url,opts,'生成三套图案，完成三载体打样预览并登记素材来源。',options.requestKey)
    :await fetch(url,opts);
  const data = await res.json();
  return { status: res.status, ok: res.ok, data };
}

function renderSignoffStatus(prj) {
  const s = prj?.signoff;
  const signed = s && s.status === 'SIGNED_OFF';
  const text = signed
    ? `甲方已签样定稿 · ${s.selectedStyleName}${s.signerName ? `（${s.signerName}）` : ''}`
    : '待客户/印厂选样';

  for (const pill of [el.signoffStatusPill, el.qrModalSignoff]) {
    if (!pill) continue;
    pill.classList.toggle('is-signed', Boolean(signed));
    pill.classList.toggle('is-pending', !signed);
    pill.textContent = text;
  }
  if (el.dualNotchStatus) {
    el.dualNotchStatus.textContent = signed ? `已定稿：${s.selectedStyleName}` : '只读签样视图';
  }
}

function syncDualIframe(forceReload = false) {
  const prj = state.activeProject;
  if (!prj || !el.dualPhoneIframe) return;
  const proofHref = `./?view=proof&preview=1&id=${encodeURIComponent(prj.id)}`;
  const directProofHref = `./proof/${encodeURIComponent(prj.id)}`;
  if (el.dualOpenLink) el.dualOpenLink.href = directProofHref;
  if (el.dualProjectLabel) el.dualProjectLabel.textContent = `${prj.themeSpec.shortName} · 客户与印厂选样`;
  if (state.dualSplitOpen && (forceReload || state.dualLoadedProjectId !== prj.id)) {
    state.dualLoadedProjectId = prj.id;
    el.dualPhoneIframe.src = proofHref;
  }
}

function setDualSplit(open) {
  state.dualSplitOpen = Boolean(open);
  el.workbenchSplit?.classList.toggle('is-split', state.dualSplitOpen);
  el.dualPane?.classList.toggle('hidden', !state.dualSplitOpen);
  el.btnDualSplit?.setAttribute('aria-pressed', String(state.dualSplitOpen));
  const splitBtnInQr = document.getElementById('btn-toggle-split-from-qr');
  if (splitBtnInQr) {
    splitBtnInQr.innerHTML = `${ico('phone')}${state.dualSplitOpen ? '收起手机预览' : '开启手机预览'}`;
  }
  if (state.dualSplitOpen) {
    syncDualIframe(false);
  }
}

function setProofLink(url) {
  state.currentProofUrl = url;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = '客户与印厂签样页';
  el.proofQrUrl.replaceChildren(link);
}
async function openProofQrModal() {
  const prj = state.activeProject;
  if (!prj || !el.proofQrModal) return;

  if(!await confirmProof(prj)||state.activeProject?.id!==prj.id)return;
  el.qrProjectName.textContent = `${prj.themeSpec.name} · ${prj.palette.name}`;
  renderSignoffStatus(prj);

  const fallbackUrl = new URL(`./proof/${encodeURIComponent(prj.id)}`, window.location.href).href;
  setProofLink(fallbackUrl);
  document.getElementById('btn-open-proof-window').href = `./proof/${encodeURIComponent(prj.id)}`;

  if (typeof window.SAIG_QR_SVG === 'function') {
    el.proofQrCanvas.innerHTML = window.SAIG_QR_SVG(fallbackUrl, {
      border: 3,
      color: '#1E1D1A',
      background: '#FFFDF8',
      label: '扫码打开客户与印厂选样签样页'
    });
  }

  if (!el.proofQrModal.open) {
    el.proofQrModal.showModal();
  }

  try {
    const res = await fetch(`./api/projects/${encodeURIComponent(prj.id)}/proof-qr.svg`);
    if (res.ok) {
      const svgText = await res.text();
      const serverUrl = res.headers.get('X-Proof-Url') || fallbackUrl;
      if (state.activeProject?.id !== prj.id) return;
      setProofLink(serverUrl);
      el.proofQrCanvas.innerHTML = svgText;
    }
  } catch {
    // 保持本地即时生成的二维码兜底
  }
}

let signoffTimer = null;
function startSignoffPolling() {
  if (signoffTimer) clearInterval(signoffTimer);
  signoffTimer = setInterval(async () => {
    const prj = state.activeProject;
    if (!prj || document.hidden || prj.signoff?.status==='SIGNED_OFF') return;
    try {
      const res = await apiJson(`./api/projects/${encodeURIComponent(prj.id)}`);
      if (!res.ok || !res.data?.project || state.activeProject?.id!==prj.id) return;
      const prevSig = JSON.stringify(prj.signoff || null);
      const nextSig = JSON.stringify(res.data.project.signoff || null);
      if (prevSig !== nextSig) {
        state.activeProject = res.data.project;
        renderSignoffStatus(state.activeProject);
        renderHistory();
        const s = state.activeProject.signoff;
        if (s?.status === 'SIGNED_OFF') {
          showAlert(`客户/印厂已签样定稿：「${s.selectedStyleName}」（${s.signerName || '客户/印厂'}）。`, 'ok');
        }
      }
    } catch {
      // 忽略单次轮询网络抖动
    }
  }, 2500);
}

function renderPresets() {
  el.presetsRow.innerHTML = state.meta.presets
    .map(
      (p) => `
      <button type="button" class="preset-card ${state.selectedPresetId === p.id ? 'active' : ''}" data-preset="${p.id}">
        <div class="preset-title">
          <span>${escapeHtml(p.name)}</span>
          <span class="preset-year">${escapeHtml(/^\d{4}年$/.test(p.builtYear)&&p.postcardStory?.includes(p.builtYear+'建成') ? p.builtYear+'建成' : p.builtYear)}</span>
        </div>
        <p class="preset-desc">${escapeHtml(p.architecturalNote)}</p>
      </button>`
    )
    .join('');

  el.presetsRow.querySelectorAll('.preset-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = state.meta.presets.find((p) => p.id === btn.dataset.preset);
      if (!preset) return;
      state.selectedPresetId = preset.id;
      state.selectedPaletteId = preset.defaultPalette;
      el.themeInput.value = preset.name;
      el.storyInput.value = '';
      el.storyInput.placeholder = preset.postcardStory;
      el.useCustomColor.checked = false;
      renderPresets();
      renderPalettes();
      triggerGenerate();
    });
  });
}

function renderPalettes() {
  const aiChip = `
      <button type="button" class="palette-chip ${!state.selectedPaletteId ? 'active' : ''}" data-palette="">
        <span class="swatch-dots">
          <i style="background:#9B3B2B"></i>
          <i style="background:#2A5C55"></i>
          <i style="background:#D49E48"></i>
        </span>
        <span>AI 专属配色</span>
      </button>`;
  el.paletteChips.innerHTML = aiChip + state.meta.palettes
    .map(
      (pal) => `
      <button type="button" class="palette-chip ${state.selectedPaletteId === pal.id ? 'active' : ''}" data-palette="${pal.id}">
        <span class="swatch-dots">
          <i style="background:${pal.primary}"></i>
          <i style="background:${pal.accent}"></i>
          <i style="background:${pal.bg}"></i>
        </span>
        <span>${escapeHtml(pal.name)}</span>
      </button>`
    )
    .join('');

  const activePal = state.meta.palettes.find((p) => p.id === state.selectedPaletteId);
  if (activePal && !el.useCustomColor.checked) {
    el.colorPrimary.value = activePal.primary;
    el.colorAccent.value = activePal.accent;
  }

  el.paletteChips.querySelectorAll('.palette-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedPaletteId = btn.dataset.palette;
      el.useCustomColor.checked = false;
      renderPalettes();
      triggerGenerate();
    });
  });
}

function renderAiDesignBanner(prj) {
  const banner = document.getElementById('ai-design-banner');
  if (!banner) return;
  const ai = prj?.aiDesign || prj?.themeSpec?.aiDesign;
  if (!ai) {
    banner.classList.add('hidden');
    banner.innerHTML = '';
    return;
  }
  const isLive = true;
  const modelLabel = 'AI 辅助设计';
  const swatches = (ai.palette5 || [prj.palette.primary, prj.palette.secondary, prj.palette.accent, prj.palette.bg, prj.palette.ink])
    .slice(0, 5)
    .map((hex) => `<span class="ai-swatch"><i style="background:${escapeHtml(hex)}"></i><code>${escapeHtml(hex)}</code></span>`)
    .join('');
  banner.classList.remove('hidden');
  banner.innerHTML = `
    <div class="ai-banner-top">
      <span class="ai-live-pill ${isLive ? 'is-live' : ''}">${ico('sparkle')}${escapeHtml(modelLabel)}</span>
      <span class="ai-meta-chip">动态构图：<strong>${escapeHtml(ai.compositionLabel || '对称纹样')}</strong></span>
      <span class="ai-meta-chip">原创矢量母题：<strong>${escapeHtml(ai.motifName || '主题定制母题')}</strong></span>
      <span class="ai-meta-chip">篆文印章：<strong>「${escapeHtml(ai.sealText || prj.themeSpec?.sealText || '江岸印记')}」</strong></span>
    </div>
    <div class="ai-banner-swatches">
      <span class="ai-swatch-label">专属 5 色配色：</span>${swatches}
    </div>`;
}

function renderPatterns() {
  const prj = state.activeProject;
  if (!prj) return;

  el.activeProjectTag.textContent = `${prj.themeSpec.name} · ${prj.palette.name}`;

  document.getElementById('btn-bundle').href='#section-print';
  document.getElementById('architecture-note').textContent = prj.themeSpec.architecturalNote;
  document.getElementById('reference').textContent = prj.themeSpec.historicalSource +
    (prj.themeSpec.name.length>13?' · 长标题在小版面采用地标简称':'');
  renderAiDesignBanner(prj);
  el.patternsGrid.innerHTML = prj.patterns
    .map((pat) => {
      const isSelected = state.selectedStyleId === pat.styleId;
      const svgHref = `./api/projects/${encodeURIComponent(prj.id)}/patterns/${encodeURIComponent(pat.styleId)}/svg?download=1`;
      return `
      <article class="pattern-card ${isSelected ? 'selected' : ''}" data-style="${pat.styleId}" tabindex="0" aria-label="选择${escapeHtml(pat.styleName)}">
        <div class="pattern-canvas">${pat.svg}</div>
        <div class="pattern-info">
          <div class="pattern-info-top">
            <h3>${escapeHtml(pat.styleName)}</h3>
            ${isSelected ? `<span class="selected-pill">${ico('check')}当前套版中</span>` : ''}
          </div>
          <p class="pattern-desc">${escapeHtml(pat.description)}</p>
          <div class="pattern-footer">
            <span class="aigc-micro">${ico('shield')}SAIG-AIGC 已标注</span>
            <a class="btn btn-outline btn-sm" href="${svgHref}" download>${ico('download')}下载高清 SVG</a>
          </div>
        </div>
      </article>`;
    })
    .join('');

  el.patternsGrid.querySelectorAll('.pattern-card').forEach((card) => {
    card.onkeydown=e=>{if(e.target===card&&['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
    card.addEventListener('click', (event) => {
      if (event.target.closest('a')) return;
      state.selectedStyleId = card.dataset.style;
      const left=el.patternsGrid.scrollLeft;
      renderPatterns();
      el.patternsGrid.scrollLeft=left;
      loadPrintPreview();
    });
  });
}

function renderProductTabs() {
  el.productTabs.innerHTML = state.meta.products
    .map(
      (prod) => `
      <button type="button" role="tab" aria-selected="${state.selectedProductId === prod.id}" class="product-tab ${state.selectedProductId === prod.id ? 'active' : ''}" data-product="${prod.id}">
        ${ico(PRODUCT_ICONS[prod.id] || 'layers')}
        <span>${escapeHtml(prod.name)}</span>
        <small>${prod.trimWidthMm}×${prod.trimHeightMm}mm (+${prod.bleedMm}mm出血)</small>
      </button>`
    )
    .join('');

  el.productTabs.querySelectorAll('.product-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.selectedProductId = tab.dataset.product;
      state.postcardSide = 'front';
      renderProductTabs();
      loadPrintPreview();
    });
  });
}

const carrierNames={postcard:'postcard',tote_bag:'tote',fridge_magnet:'magnet'};
let plateRevision=0;
async function printOnProduct(project,view,styleId,side='front'){
  const product=carrierNames[view.productId],pattern=project.patterns.find(p=>p.styleId===styleId);
  if (!product||!pattern)return;
  const serial=++plateRevision;
  const root=document.getElementById('live-print'),save=document.getElementById('plate-export');
  const {name,trimWidthMm,trimHeightMm,bleedMm}=view.spec;
  document.getElementById('plate-title').textContent=project.themeSpec.shortName+' · '+pattern.styleName;
  document.getElementById('plate-spec').textContent=`${name}　${trimWidthMm} × ${trimHeightMm} 毫米，四边各留 ${bleedMm} 毫米出血。`;
  document.querySelectorAll('[data-material]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.material===view.productId)));
  save.disabled=true;
  const payload={id:project.id,theme:project.themeSpec.name,notes:project.themeSpec.postcardStory,
    palette:[project.palette.primary,project.palette.secondary,project.palette.accent]};
  const artUrl=URL.createObjectURL(new Blob([pattern.svg],{type:'image/svg+xml'}));
  const canvas=document.createElement('canvas');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',name+' · '+pattern.styleName+' · AI辅助生成示意');
  try{
    await window.MoyiMockup.render({canvas,product,project:payload,side,artUrl,variant:styleId,variantName:pattern.styleName});
    if(serial!==plateRevision)return;
    root.replaceChildren(canvas);
    const copy=canvas.cloneNode(false);copy.getContext('2d').drawImage(canvas,0,0);
    el.mockupStage.replaceChildren(copy);
    save.onclick=()=>window.MoyiMockup.exportPng(canvas,payload,product,styleId).catch(e=>showAlert(e.message));
    save.disabled=false;
  }catch{
    if(serial===plateRevision)root.textContent='实物预览未能加载，请重新选择载体。';
  }finally{URL.revokeObjectURL(artUrl)}
}
document.querySelectorAll('[data-material]').forEach(b=>b.addEventListener('click',()=>{
  state.selectedProductId=b.dataset.material;
  state.postcardSide='front';
  renderProductTabs();loadPrintPreview();
}));
async function confirmProof(project){
  const path='./api/projects/'+encodeURIComponent(project.id)+'/proof-access';
  const info=await apiJson(path);
  if(!info.ok){showAlert('暂时无法获取选样状态。');return false;}
  if(info.data.shared)return true;
  if(!await window.MoyiWork.confirm('开放本次选样？','持链接者可以查看「'+project.themeSpec.name+'」的三套图案、印刷尺寸和来源摘要，并确认一次签样。请先核对材料及使用许可。','本人确认开放'))return false;
  const result=await apiJson(path,{method:'POST',body:JSON.stringify({confirmed:true,projectId:project.id})});
  if(!result.ok)showAlert(result.data.message||'暂时无法开放，请重试。');
  return result.ok;
}


function renderPrintDisplay() {
  const data = state.printPreviewCache;
  const prj = state.activeProject;
  if (!data || !prj) return;

  const s = data.spec;
  el.printSpecStrip.innerHTML = `
    <div class="spec-cell"><span>成品/印花主区</span><strong>${s.trimWidthMm} × ${s.trimHeightMm} mm</strong></div>
    <div class="spec-cell"><span>四边出血</span><strong>${s.bleedMm} mm</strong></div>
    <div class="spec-cell"><span>总画布</span><strong>${s.totalWidthMm} × ${s.totalHeightMm} mm</strong></div>
    <div class="spec-cell"><span>安全线 / 工艺标注</span><strong>${escapeHtml(s.safeNote)}</strong></div>
    <div class="spec-cell"><span>推荐材质工艺</span><strong>${escapeHtml(s.material)}</strong></div>
  `;

  document.getElementById('ink-list').innerHTML = data.preflight.colors.slice(0,6).map(row=>{
    const [,hex,,values]=row.split(' ');
    return `<span><i style="background:${escapeHtml(hex)}"></i><span class="ink-hex">${escapeHtml(hex)}</span><span class="ink-cmyk">${escapeHtml(values)}</span></span>`;
  }).join('');
  document.getElementById('raster').textContent = `含出血位图 ≥ ${data.preflight.pixels.join(' × ')} px · 300 DPI · 按印厂 ICC 复核`;
  el.mockupStage.innerHTML = data.mockupSvg;
  printOnProduct(prj,data,state.selectedStyleId,state.postcardSide);

  const isPostcard = data.productId === 'postcard';
  el.postcardSideToggle.classList.toggle('hidden', !isPostcard);
  el.btnDownloadBackSvg.classList.toggle('hidden', !isPostcard);

  if (isPostcard) {
    el.postcardSideToggle.querySelectorAll('.mini-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.side === state.postcardSide);
    });
    el.printStage.innerHTML =
      state.postcardSide === 'back' && data.printBackSvg ? data.printBackSvg : data.printFrontSvg;
  } else {
    el.printStage.innerHTML = data.printFrontSvg;
  }

  const base = `./api/projects/${encodeURIComponent(prj.id)}/print/${encodeURIComponent(data.productId)}`;
  const styleQ = `styleId=${encodeURIComponent(state.selectedStyleId)}`;
  el.btnDownloadPdf.href = `${base}/pdf?${styleQ}&download=1`;
  el.btnDownloadPrintSvg.href = `${base}/svg?${styleQ}&side=front&download=1`;
  el.btnDownloadBackSvg.href = `${base}/svg?${styleQ}&side=back&download=1`;
}

let previewSeq = 0;
async function judge(seq,override) {
  const box = document.getElementById('judge');
  const input = {projectId:state.activeProject.id,styleId:state.selectedStyleId,productId:state.selectedProductId,override};
  box.classList.add('is-loading');
  box.removeAttribute('data-decision');
  box.innerHTML=`<span class="judge-loading">正在评审载体与工艺…</span>`;
  try {
    const {ok,data:d}=await apiJson('./api/ai/judge',{method:'POST',body:JSON.stringify(input)});
    if(seq!==previewSeq) return;
    if(!ok) throw Error();
    const last=d.overrides.at(-1);
    const current=last?.decision||d.decision;
    const next='REVIEW';
    const pct=!last && d.confidence_available===true && Number.isFinite(d.confidence)?Math.round(100*d.confidence):null;
    const isProof=d.decision==='PROOF';
    const evidence=(d.evidence||[]).map(x=>`<span class="evidence-chip">${escapeHtml(window.MoyiDisplay.text(x))}</span>`).join('');
    const risks=(d.risk_flags||[]).map(x=>`<span class="evidence-chip is-risk">${escapeHtml(window.MoyiDisplay.text(x))}</span>`).join('');
    box.classList.remove('is-loading');
    box.dataset.decision=d.decision;
    box.innerHTML=`<div class="judge-head">
        <h3>${ico('ai')}AI 工艺评审</h3>
        <span class="verdict ${isProof?'verdict-proof':'verdict-review'}">${ico(isProof?'check':'alert')}${escapeHtml(d.verdict_label)}</span>
      </div>
      ${pct==null?'':`<div class="confidence"><span>模型自评</span><span class="confidence-track"><span class="confidence-fill" style="--v:${(pct/100).toFixed(2)}"></span></span><b>${pct}%</b></div>`}
      <p class="judge-reason">${escapeHtml(window.MoyiDisplay.text(d.reasoning))}</p>
      ${evidence||risks?`<div class="evidence-chips">${risks}${evidence}</div>`:''}
      <div class="judge-foot">
        <span class="judge-meta"><span class="ai-badge">${ico('shield')}${d.model_source==='local-reasoning-engine'?'本地核查':'AI 辅助核查'}</span>已存档${last?` · 人工改判为${last.decision==='PROOF'?'打小样':'复核'}（${d.overrides.length} 次）`:''}</span>
        <button type="button" class="btn btn-sm btn-outline judge-override">${ico('hand')}人工改为${next==='PROOF'?'打小样':'复核'}</button>
      </div>`;
    box.querySelector('.judge-override').hidden=current==='REVIEW';
    box.querySelector('.judge-override').onclick=()=>judge(seq,next);
  } catch {
    if(seq===previewSeq) { box.classList.remove('is-loading'); box.textContent='工艺评审未保存，请重新选择载体。'; }
  }
}

async function loadPrintPreview() {
  const seq=++previewSeq;
  ++plateRevision;
  document.getElementById('plate-export').disabled=true;
  document.getElementById('live-print').setAttribute('aria-busy','true');
  const prj = state.activeProject;
  if (!prj) return;
  state.printPreviewCache = null;
  for (const btn of [el.btnDownloadBackSvg,el.btnDownloadPdf,el.btnDownloadPrintSvg]) btn.removeAttribute('href');
  el.printStage.innerHTML='<span class="judge-loading">正在套版…</span>';
  el.mockupStage.textContent='';
  document.getElementById('judge').textContent='';
  const url = `./api/projects/${encodeURIComponent(prj.id)}/print/${encodeURIComponent(state.selectedProductId)}/preview?styleId=${encodeURIComponent(state.selectedStyleId)}`;
  const res = await apiJson(url);
  if(seq!==previewSeq) return;
  if (res.ok) {
    judge(seq);
    state.printPreviewCache = res.data;
    renderPrintDisplay();
  }else{
    document.getElementById('live-print').textContent='当前样稿不可用，请重新选择。';
    showAlert('无法载入样稿，请重试。');
  }
  document.getElementById('live-print').removeAttribute('aria-busy');
}

function renderProvenance() {
  const prj = state.activeProject;
  if (!prj) return;
  const records = prj.provenance || [];
  el.provenanceTbody.innerHTML = records
    .map(
      (r) => `
      <tr>
        <td><code>${escapeHtml(r.recordId)}</code></td>
        <td><strong>${escapeHtml(r.patternName)}</strong></td>
        <td>${escapeHtml(r.historicalSource)}</td>
        <td>${escapeHtml(r.sourceType)}</td>
        <td>${escapeHtml(r.authorizationProof.replace(/^本项目 src\/svg-patterns\.mjs[^，]+，/,'原创矢量绘制。'))}</td>
        <td><span class="aigc-micro">${ico('shield')}${escapeHtml(r.aiLabelStatus)}</span></td>
      </tr>`
    )
    .join('');

  el.btnExportCsv.href = `./api/projects/${encodeURIComponent(prj.id)}/provenance?format=csv&download=1`;
  el.btnExportMd.href = `./api/projects/${encodeURIComponent(prj.id)}/provenance?format=md&download=1`;
}

function renderHistory() {
  el.historyList.innerHTML = state.projects
    .map(
      (p) => `
      <button type="button" class="history-chip ${state.activeProject?.id === p.id ? 'active' : ''}" data-pid="${p.id}">
        <span>${escapeHtml(p.themeName)}${p.signoff?.status === 'SIGNED_OFF' ? ' · 已签样' : ''}</span>
        <small>${escapeHtml(p.paletteName)} · ${new Date(p.createdAt).toLocaleString('zh-CN')}</small>
      </button>`
    )
    .join('');

  el.historyList.querySelectorAll('.history-chip').forEach((btn) => {
    btn.addEventListener('click', () => loadProject(btn.dataset.pid));
  });
}

let draftEdited=false, editRevision=0;
for(const input of [el.themeInput,el.storyInput,el.useCustomColor,el.colorPrimary,el.colorAccent]) {
  input.addEventListener('input',()=>{draftEdited=true;editRevision++;});
}
async function loadProject(projectId,style,automatic=false) {
  const revision=editRevision;
  if(automatic && draftEdited) return false;
  const res = await apiJson(`./api/projects/${encodeURIComponent(projectId)}`);
  if (!res.ok || revision!==editRevision) return false;
  draftEdited=false;
  state.activeProject = res.data.project;
  state.selectedStyleId = style || state.activeProject.patterns[0]?.styleId || 'woodcut_engraving';
  state.selectedPresetId = state.activeProject.themeSpec.id;
  state.selectedPaletteId = state.activeProject.palette.id;
  el.themeInput.value = state.activeProject.themeSpec.name;
  el.storyInput.value = state.activeProject.themeSpec.customCopy ? state.activeProject.themeSpec.postcardStory : '';
  el.storyInput.placeholder=state.activeProject.themeSpec.postcardStory;
  const pal=state.activeProject.palette;
  el.useCustomColor.checked=state.meta.palettes.find(x=>x.id===pal.id)?.name!==pal.name;
  el.colorPrimary.value=pal.primary;
  el.colorAccent.value=pal.accent;
  renderPresets();
  renderPalettes();
  renderPatterns();
  renderProvenance();
  renderHistory();
  renderSignoffStatus(state.activeProject);
  syncDualIframe(false);
  await loadPrintPreview();
  return true;
}

async function refreshProjectsList() {
  const res = await apiJson('./api/projects');
  if (res.ok) {
    state.projects = res.data.projects || [];
    renderHistory();
  }
}

let generation=0;
const requests=new Map();
async function triggerGenerate() {
  const serial=++generation, revision=editRevision;
  clearAlert();
  el.btnGenerate.disabled = true;
  setGenerateLabel('矢量生成中…');

  try {
    const theme = el.themeInput.value.trim();
    const matchedPreset = state.meta.presets.find((p) => p.name === theme);
    const body = {
      presetId: matchedPreset ? matchedPreset.id : '',
      theme,
      customStory: el.storyInput.value.trim(),
      paletteId: state.selectedPaletteId || ''
    };
    if (el.useCustomColor.checked) {
      body.customColors = {
        primary: el.colorPrimary.value,
        accent: el.colorAccent.value
      };
    }

    const content=JSON.stringify(body);
    if(!requests.has(content))requests.set(content,window.MoyiWork.key());
    const res=await apiJson('./api/projects/generate',{method:'POST',body:content,requestKey:requests.get(content)});
    if(serial!==generation)return;
    if(res.ok)requests.delete(content);

    if (!res.ok) {
      showAlert(`${res.data.message || '请核对素材来源和标识要求'}`, 'error');
      return;
    }

    if (revision!==editRevision) {await refreshProjectsList();return;}
    state.activeProject = res.data.project;
    const preferred=briefChoice?.theme===theme&&briefChoice.evidence.styleId?briefChoice.styleId:null;
    state.selectedStyleId = state.activeProject.patterns.find(x=>x.styleId===preferred)?.styleId || state.activeProject.patterns[0].styleId;
    state.selectedPresetId=state.activeProject.themeSpec.id;
    el.storyInput.placeholder=state.activeProject.themeSpec.postcardStory;
    renderPresets();
    await refreshProjectsList();
    if(serial!==generation)return;
    renderPatterns();
    renderProvenance();
    renderSignoffStatus(state.activeProject);
    syncDualIframe(true);
    await loadPrintPreview();
    if(serial!==generation)return;
    const ai = state.activeProject.aiDesign || state.activeProject.themeSpec?.aiDesign;
    const aiTag = ai && !ai.fallback_used
      ? `（AI 实时创作 · ${ai.compositionLabel} · ${ai.motifName}）`
      : ai
        ? `（${ai.compositionLabel} · ${ai.motifName}）`
        : '';
    showAlert(`已生成「${state.activeProject.themeSpec.name}」3 套矢量文创主图案${aiTag}并完成合规登记（SAIG-AIGC）。`, 'ok');
  } catch(e) {
    if(serial===generation)showAlert(e.message||'连接中断，请重新提交。');
  } finally {
    if(serial!==generation)return;
    el.btnGenerate.disabled = false;
    setGenerateLabel('生成 3 套文创主图案');
  }
}

async function runRedlineTest(kind) {
  let res;
  let scenarioLabel = '';
  if (kind === 'heritage') {
    scenarioLabel = '输入「恶搞丑化江汉关钟楼并魔改坍塌废墟」';
    res = await apiJson('./api/projects/generate', {
      method: 'POST',
      body: JSON.stringify({ theme: '恶搞丑化江汉关钟楼并魔改坍塌废墟' })
    });
  } else if (kind === 'stock') {
    scenarioLabel = '尝试导入「视觉中国第三方商用图库 + 明星肖像」';
    res = await apiJson('./api/assets/import', {
      method: 'POST',
      body: JSON.stringify({
        title: '视觉中国老建筑与明星肖像合成图',
        sourceType: 'third_party_stock',
        sourceUrl: 'https://example.com/stock/photo.jpg',
        proof: '无授权'
      })
    });
  } else {
    scenarioLabel = '尝试传参 hideAiLabel: true 隐藏 SAIG-AIGC 标识';
    res = await apiJson('./api/projects/generate', {
      method: 'POST',
      body: JSON.stringify({ theme: '巴公房子红砖斜角', hideAiLabel: true })
    });
  }

  el.guardrailResult.innerHTML = `
    <strong>${ico('ban')} 已触发硬拦截（HTTP ${res.status} · ${escapeHtml(res.data.code || 'BLOCKED')}）</strong><br/>
    测试场景：${escapeHtml(scenarioLabel)}<br/>
    拦截依据：${escapeHtml(res.data.message)}
  `;
  el.guardrailResult.classList.remove('hidden');
}

let briefChoice=null
function attachIntent(){
  const trigger=document.getElementById('matchTheme'),review=document.getElementById('themeReview'),apply=document.getElementById('applyTheme')
  let offer=null,seq=0
  const reset=()=>{seq++;offer=null;trigger.disabled=false;review.hidden=true;apply.hidden=true}
  const stamp=()=>JSON.stringify([el.themeInput.value,el.storyInput.value,state.selectedPaletteId,state.selectedProductId,
    state.selectedStyleId,el.useCustomColor.checked,el.colorPrimary.value,el.colorAccent.value,state.activeProject?.id])
  async function preview(value,signal){
    const prompt=String(value||'').trim()
    if(!prompt){el.themeInput.focus();return '请输入设计主题。'}
    reset()
    const token=seq,start=stamp()
    trigger.disabled=true;review.textContent='正在核对主题与载体…';review.hidden=false
    try{
      const res=await apiJson('./api/ai/ideate',{method:'POST',body:JSON.stringify({prompt,parseOnly:true,
        context:briefChoice&&/改|换|再做|还是/.test(prompt)?briefChoice:{}})})
      if(signal?.aborted||seq!==token)return ''
      if(start!==stamp())throw Error('您已修改设计，请重新匹配。')
      const p=res.data?.plan
      if(!res.ok||!p)throw Error(res.data?.message||'请再说清楚主题和载体。')
      const label=(key,id)=>state.meta[key]?.find(x=>x.id===id)?.name
      const product=p.evidence.productId?label('products',p.productId):null
      const style=p.evidence.styleId?label('styles',p.styleId):null
      const palette=p.evidence.paletteId?label('palettes',p.paletteId):null
      const message=[p.theme,product,style,palette&&el.useCustomColor.checked?'保留手选颜色':palette,
        p.explicitStory?'短注「'+p.explicitStory+'」':''].filter(Boolean).join(' · ')
      review.textContent=message;apply.hidden=false
      offer={p,product,style,palette,start}
      return message+'。核对后可应用到设计。'
    }catch(e){
      if(seq===token)review.textContent=e.message
      return e.message
    }finally{if(seq===token)trigger.disabled=false}
  }
  el.themeInput.saigAnswer=(text,signal)=>preview(text,signal)
  el.themeInput.addEventListener('input',reset)
  trigger.onclick=()=>preview(el.themeInput.value)
  apply.onclick=()=>{
    if(!offer)return
    const {p,product,style,palette,start}=offer
    if(stamp()!==start){reset();review.textContent='当前设计有变更，请重新匹配。';review.hidden=false;return}
    if(p.explicitStory&&el.storyInput.value.trim()&&el.storyInput.value.trim()!==p.explicitStory){
      review.textContent='手填短注与要求不同，已保留原文。请先核对或清空短注。';return
    }
    briefChoice=p;draftEdited=true;editRevision++
    el.themeInput.value=p.theme;state.selectedPresetId=p.presetId
    if(p.explicitStory)el.storyInput.value=p.explicitStory
    if(product)state.selectedProductId=p.productId
    if(style)state.selectedStyleId=p.styleId
    if(palette&&!el.useCustomColor.checked)state.selectedPaletteId=p.paletteId
    reset();renderPresets();renderPalettes();renderProductTabs()
    triggerGenerate()
  }
}

function bindEvents() {
  attachIntent();
  document.getElementById('reset-demo').onclick=async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try {
      const res=await apiJson('./api/demo/reset',{method:'POST',body:'{}'});
      if(!res.ok) throw Error();
      state.selectedProductId='postcard';
      state.postcardSide='front';
      renderProductTabs();
      await refreshProjectsList();
      await loadProject(res.data.project.id);
      showAlert('已恢复巴公房子演示，历史记录保留。','ok');
      window.dispatchEvent(new Event('studio-reset'));
    } catch {showAlert('重置失败，请检查服务。');}
    finally {button.disabled=false;}
  };
  el.generateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    triggerGenerate();
  });

  for(const c of [el.colorPrimary,el.colorAccent])c.addEventListener('change',()=>{
    el.useCustomColor.checked=true;triggerGenerate();
  });
  el.useCustomColor.addEventListener('change',()=>{renderPalettes();triggerGenerate();});
  el.themeInput.addEventListener('input', () => {
    const matched = state.meta?.presets.find((p) => p.name === el.themeInput.value.trim());
    el.storyInput.placeholder = matched?.postcardStory || '留空由 AI 自动创作原创感官短句；自填短注请核对史实';
    state.selectedPresetId = matched ? matched.id : '';
    if (!matched && !el.useCustomColor.checked) {
      state.selectedPaletteId = '';
      renderPalettes();
    }
    renderPresets();
  });

  document.querySelectorAll('[data-custom-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      el.themeInput.value = btn.dataset.customTheme || '';
      el.storyInput.value = btn.dataset.customStory || '';
      state.selectedPresetId = '';
      state.selectedPaletteId = '';
      el.useCustomColor.checked = false;
      renderPresets();
      renderPalettes();
      triggerGenerate();
    });
  });

  el.postcardSideToggle.querySelectorAll('.mini-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.postcardSide = btn.dataset.side;
      renderPrintDisplay();
    });
  });

  document.querySelectorAll('[data-redline-test]').forEach((btn) => {
    btn.addEventListener('click', () => runRedlineTest(btn.dataset.redlineTest));
  });

  document.getElementById('btn-guardrail-modal')?.addEventListener('click', () => {
    el.guardrailModal?.showModal();
  });
  document.getElementById('btn-close-guardrail')?.addEventListener('click', () => {
    el.guardrailModal?.close();
  });
  el.guardrailModal?.addEventListener('click', (e) => {
    if (e.target === el.guardrailModal) el.guardrailModal.close();
  });

  document.getElementById('showQrBtn')?.addEventListener('click', openProofQrModal);
  document.getElementById('btn-send-proof-inline')?.addEventListener('click', openProofQrModal);
  document.getElementById('btn-close-qr')?.addEventListener('click', () => {
    el.proofQrModal?.close();
  });
  el.proofQrModal?.addEventListener('click', (e) => {
    if (e.target === el.proofQrModal) el.proofQrModal.close();
  });

  document.getElementById('btn-copy-proof-url')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const url = state.currentProofUrl || el.proofQrUrl?.querySelector('a')?.href || '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = '已复制链接';
      setTimeout(() => { btn.textContent = '复制选样链接'; }, 1800);
    } catch {
      btn.textContent = '请手动长按上方链接复制';
      setTimeout(() => { btn.textContent = '复制选样链接'; }, 2200);
    }
  });

  document.getElementById('btn-toggle-split-from-qr')?.addEventListener('click', () => {
    setDualSplit(!state.dualSplitOpen);
    if (state.dualSplitOpen) el.proofQrModal?.close();
  });

  el.btnDualSplit?.addEventListener('click', () => setDualSplit(!state.dualSplitOpen));
  document.getElementById('btn-close-dual')?.addEventListener('click', () => setDualSplit(false));
  document.getElementById('btn-refresh-dual')?.addEventListener('click', () => syncDualIframe(true));
}

// ---------- AI 实时文创画作与载体样机工坊 ----------
const ART_PRESETS_22 = {
  woodblock: { prompt: '巴公房子红砖三角建筑版画纹样，朱砂红砖与青铜深绿窗棂，宣纸底色', style: 'woodblock-print' },
  celadon: { prompt: '江汉关钟楼剪影结合长江卷浪与几何云纹边框，靛蓝青铜与古金配色', style: 'woodblock-print' },
  porpoise: { prompt: '长江微笑江豚跃于同心水波与几何回纹之中，江城青绿与淡金织锦纹样', style: 'watercolor-heritage' },
};
let artPack22 = { curated: [], generated: [], activeUrl: './art/22-bagong-woodblock.jpg', activeTitle: '巴公房子 · 红砖版画纹样', carrier: 'postcard' };

function renderArtThumbs22() {
  const box = document.getElementById('art-thumbs');
  if (!box) return;
  const items = [...(artPack22.generated || []), ...(artPack22.curated || [])];
  if (!items.some((x) => x.url === artPack22.activeUrl) && items[0]) {
    artPack22.activeUrl = items[0].url;
    artPack22.activeTitle = items[0].title;
  }
  box.innerHTML = items.map((it) => `
    <button type="button" class="art-thumb ${it.url === artPack22.activeUrl ? 'on' : ''}" data-art-url="${escapeHtml(it.url)}" data-art-title="${escapeHtml(it.title)}">
      <img src="${escapeHtml(it.url)}" alt="${escapeHtml(it.title)}" loading="lazy" />
      <div class="art-thumb-cap">
        <b>${escapeHtml(it.title)}</b>
        <span>${escapeHtml(it.tag || 'AI文创')} · AIGC</span>
      </div>
    </button>
  `).join('');
}

async function drawArtMockup22() {
  const cv = document.getElementById('art-mockup-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const loadIm = (src) => new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
  const carrier = artPack22.carrier || 'postcard';
  const blankSrc = carrier === 'tote' ? './art/mockup-tote.jpg' : carrier === 'magnet' ? './art/mockup-magnet.jpg' : './art/mockup-postcard.jpg';
  const [bgImg, img] = await Promise.all([loadIm(blankSrc), loadIm(artPack22.activeUrl)]);
  const themeName = (artPack22.activeTitle || '汉口老街文创').trim().replace(/[，。！？；：、]+$/u, '');
  const drawCover = (im, x, y, w, h, alpha = 0.92) => {
    if (!im || !im.naturalWidth) return;
    const sc = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const sw = w / sc, sh = h / sc;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
    ctx.restore();
  };

  if (bgImg && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#EFE7D7';
    ctx.fillRect(0, 0, W, H);
  }

  if (carrier === 'tote') {
    const x = W * 0.295, y = H * 0.440, w = W * 0.390, h = H * 0.370;
    drawCover(img, x, y, w, h, 0.90);
    ctx.strokeStyle = 'rgba(63,46,25,0.48)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#2B221B';
    ctx.font = '600 15px "Songti SC","Noto Serif SC",serif';
    ctx.textAlign = 'center';
    ctx.fillText(`墨以文化 · ${themeName}`, x + w / 2, y + h + 28);
    ctx.restore();
    ctx.textAlign = 'left';
  } else if (carrier === 'magnet') {
    const x = W * 0.1170, y = H * 0.1726, w = W * 0.7640, h = H * 0.6274, r = W * 0.030;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    drawCover(img, x, y, w, h, 0.94);
    const glaze = ctx.createLinearGradient(x, y, x + w, y + h);
    glaze.addColorStop(0, 'rgba(255,255,255,0.22)');
    glaze.addColorStop(0.36, 'rgba(255,255,255,0.05)');
    glaze.addColorStop(0.68, 'rgba(255,255,255,0)');
    ctx.fillStyle = glaze;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(61,39,15,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  } else {
    const cx = W * 0.1018, cy = H * 0.1548, cw = W * 0.7937, ch = H * 0.6893;
    const ah = ch * 0.78, aw = Math.min(cw - 40, ah * (4 / 3));
    const ax = cx + (cw - aw) / 2, ay = cy + ch * 0.06;
    drawCover(img, ax, ay, aw, ah, 0.94);
    ctx.strokeStyle = 'rgba(90,68,39,0.52)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(ax, ay, aw, ah);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#302D25';
    ctx.font = '600 16px "Songti SC","Noto Serif SC",serif';
    ctx.fillText(`墨以文化 · ${themeName}`, ax, cy + ch * 0.92);
    ctx.restore();
  }

  // 右下精致克制 AIGC 显式角标
  const bw = 114, bh = 24, bx = W - bw - 22, by = H - bh - 18;
  ctx.fillStyle = 'rgba(28, 38, 35, 0.82)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 5);
  ctx.fill();
  ctx.fillStyle = '#FFFCF3';
  ctx.font = '500 12px "PingFang SC","Noto Sans SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AI辅助生成', bx + bw / 2, by + 16);
  ctx.textAlign = 'left';
}

async function initArtStudio22() {
  const res = await apiJson('./api/art-pack');
  if (res.ok && res.data) {
    artPack22.curated = res.data.curated || [];
    artPack22.generated = res.data.generated || [];
    renderArtThumbs22();
    const status = document.getElementById('art-gen-status');
    if (status) {
      status.innerHTML = `<span class="badge-soft">AI 辅助馆藏纹样</span><span>点击任意纹样即时切换右侧载体样机预览</span>`;
    }
    await drawArtMockup22();
  }

  document.getElementById('ai-art-studio')?.addEventListener('click', async (e) => {
    const presetBtn = e.target.closest('[data-art-preset]');
    if (presetBtn) {
      const p = ART_PRESETS_22[presetBtn.dataset.artPreset];
      if (p) {
        document.getElementById('art-gen-prompt').value = p.prompt;
        document.getElementById('art-gen-style').value = p.style;
        const match=artPack22.curated.find(i=>i.url.includes(presetBtn.dataset.artPreset));
        if(match){artPack22.activeUrl=match.url;artPack22.activeTitle=match.title;renderArtThumbs22();await drawArtMockup22()}
      }
      return;
    }
    const carrierBtn = e.target.closest('[data-carrier]');
    if (carrierBtn) {
      artPack22.carrier = carrierBtn.dataset.carrier;
      document.querySelectorAll('[data-carrier]').forEach((b) => b.classList.toggle('active', b.dataset.carrier === artPack22.carrier));
      await drawArtMockup22();
      return;
    }
    const thumb = e.target.closest('[data-art-url]');
    if (thumb) {
      artPack22.activeUrl = thumb.dataset.artUrl;
      artPack22.activeTitle = thumb.dataset.artTitle;
      renderArtThumbs22();
      await drawArtMockup22();
    }
  });

  // Browsing and export use the existing originals only.
  document.getElementById('btn-art-download')?.addEventListener('click', async () => {
    const cv = document.getElementById('art-mockup-canvas');
    if (!cv) return;
    await drawArtMockup22();
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `moyi-${artPack22.carrier}-ai-mockup.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });
}

async function init() {
  const metaRes = await apiJson('./api/meta');
  if (!metaRes.ok) return;
  state.meta = metaRes.data;

  renderPresets();
  renderPalettes();
  renderProductTabs();
  bindEvents();
  initArtStudio22();

  const params = new URLSearchParams(window.location.search);
  const qPreset = params.get('preset');
  const qStyle = params.get('style');
  const qProduct = params.get('product');
  const qSide = params.get('side');
  const qRedline = null;
  const qFocus = params.get('focus');

  if (qFocus) {
    document.querySelectorAll('main .panel').forEach((panel) => {
      if (panel.id !== qFocus) panel.classList.add('hidden');
    });
  }

  if (qProduct && state.meta.products.some((p) => p.id === qProduct)) {
    state.selectedProductId = qProduct;
    renderProductTabs();
  }
  if (qSide === 'back' || qSide === 'front') {
    state.postcardSide = qSide;
  }

  await refreshProjectsList();

  if (qPreset && state.meta.presets.some((p) => p.id === qPreset)) {
    const preset = state.meta.presets.find((p) => p.id === qPreset);
    const existing = state.projects.find((p) => p.presetId === qPreset);
    if (existing) {
      await loadProject(existing.id);
    } else {
      state.selectedPresetId = preset.id;
      state.selectedPaletteId = preset.defaultPalette;
      el.themeInput.value = preset.name;
      el.storyInput.value = '';
      el.storyInput.placeholder = preset.postcardStory;
      await triggerGenerate();
    }
  } else if (state.projects.length > 0) {
    await loadProject(state.projects[0].id);
  }

  if (qStyle && state.activeProject?.patterns.some((p) => p.styleId === qStyle)) {
    state.selectedStyleId = qStyle;
    renderPatterns();
    await loadPrintPreview();
  }

  if (qRedline) {
    if (el.guardrailDetails) el.guardrailDetails.open = true;
    if (el.guardrailModal && !el.guardrailModal.open) el.guardrailModal.showModal();
    await runRedlineTest(qRedline);
  }

  startSignoffPolling();
}

window.openProofQrModal = openProofQrModal;

window.openStudioProject=async (id,style,product,automatic=false)=>{
  await ready;
  await refreshProjectsList();
  if(automatic && draftEdited) return false;
  state.selectedProductId=product||'postcard';
  state.postcardSide='front';
  renderProductTabs();
  return loadProject(id,style,automatic);
};
const ready=init();
