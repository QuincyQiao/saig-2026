// SAIG 2026 #22 纯净只读客户/印厂选样签样 H5 脚本
const params = new URLSearchParams(window.location.search);
const pathMatch = window.location.pathname.match(/^(.*?)\/proof(?:\/([^/]+))?\/?$/);
const basePrefix = pathMatch ? `${pathMatch[1]}/` : './';
const projectId = params.get('id') || (pathMatch && pathMatch[2] ? decodeURIComponent(pathMatch[2]) : 'latest');

const state = {
  proof: null,
  selectedStyleId: '',
  selectedRole: '客户方'
};

const el = {
  title: document.getElementById('proofTitle'),
  meta: document.getElementById('proofMeta'),
  aiLabel: document.getElementById('proofAiLabel'),
  projectId: document.getElementById('proofProjectId'),
  statusBanner: document.getElementById('proofStatusBanner'),
  statusTitle: document.getElementById('proofStatusTitle'),
  statusSub: document.getElementById('proofStatusSub'),
  patternsGrid: document.getElementById('proofPatternsGrid'),
  activeStyleBadge: document.getElementById('proofActiveStyleBadge'),
  carriersList: document.getElementById('proofCarriersList'),
  paletteName: document.getElementById('proofPaletteName'),
  cmykList: document.getElementById('proofCmykList'),
  provSummary: document.getElementById('proofProvSummary'),
  signoffChoice: document.getElementById('proofSignoffChoice'),
  signoffForm: document.getElementById('proofSignoffForm'),
  signoffProduct: document.getElementById('signoffProduct'),
  signoffSigner: document.getElementById('signoffSigner'),
  signoffNote: document.getElementById('signoffNote'),
  formAlert: document.getElementById('proofFormAlert'),
  btnSubmit: document.getElementById('btnSignoffSubmit'),
  btnBundle: document.getElementById('btnProofBundle')
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let svgScopeSeq = 0;
function scopeSvgIds(svg) {
  const raw = String(svg || '');
  const ids = [...raw.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  if (!ids.length) return raw;
  const suffix = `-p${++svgScopeSeq}`;
  let out = raw;
  for (const idName of new Set(ids)) {
    const esc = idName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`(\\sid=")${esc}(")`, 'g'), `$1${idName}${suffix}$2`)
      .replace(new RegExp(`url\\(#${esc}\\)`, 'g'), `url(#${idName}${suffix})`)
      .replace(new RegExp(`(href=")#${esc}(")`, 'g'), `$1#${idName}${suffix}$2`);
  }
  return out;
}

function showFormAlert(message, type = 'error') {
  el.formAlert.textContent = message;
  el.formAlert.className = `proof-alert ${type === 'ok' ? 'is-ok' : 'is-error'}`;
  el.formAlert.classList.remove('hidden');
}

function renderStatusBanner(signoff) {
  if (signoff && signoff.status === 'SIGNED_OFF') {
    el.statusBanner.classList.add('is-signed');
    el.statusBanner.classList.remove('is-pending');
    const carrier=state.proof.products.find(item=>item.id===signoff.selectedProductId)?.name||'全部载体';
    el.statusTitle.textContent = `已签样定稿 · ${signoff.selectedStyleName} · ${carrier}`;
    document.body.classList.add('signed');
    for(const field of el.signoffForm.querySelectorAll('input,select,.proof-role-pill'))field.disabled=true;
    el.signoffSigner.value=signoff.signerName||'';
    el.signoffNote.value=signoff.note||'';
    for(const b of document.querySelectorAll('#signoffRolePills .proof-role-pill'))b.classList.toggle('is-active',b.dataset.role===signoff.signerRole);
    const ref=document.getElementById('signoff-record');
    ref.textContent='确认范围　'+signoff.selectedStyleName+'　/　'+carrier+'。本单用于试样，批量生产另行确认。';
    const timeText = signoff.signedAt ? new Date(signoff.signedAt).toLocaleString('zh-CN') : '';
    const parts = [
      `确认方：${signoff.signerName || '客户/印厂'}（${signoff.signerRole || '联合确认'}）`,
      timeText,
      signoff.note ? `工艺备注：${signoff.note}` : ''
    ].filter(Boolean);
    el.statusSub.textContent = window.MoyiDisplay.text(parts.join(' · '));
    el.btnSubmit.textContent='本稿已签样';
  } else {
    el.statusBanner.classList.remove('is-signed');
    el.statusBanner.classList.add('is-pending');
    el.statusTitle.textContent = '待客户 / 印厂选样定稿';
    el.statusSub.textContent = '请点选心仪风格主图，核对三大载体打样、出血尺寸与 CMYK 色值后签样。';
    el.btnSubmit.textContent = '确认签样定稿';
  }
}

function renderPatterns() {
  const proof = state.proof;
  if (!proof) return;

  el.patternsGrid.innerHTML = proof.patterns
    .map((pat) => {
      const selected = pat.styleId === state.selectedStyleId;
      return `
        <button type="button" class="proof-pattern-card ${selected ? 'is-selected' : ''}" data-style="${escapeHtml(pat.styleId)}">
          <div class="proof-pattern-canvas">${scopeSvgIds(pat.svg)}</div>
          <div class="proof-pattern-body">
            <div class="proof-pattern-top">
              <span class="proof-pattern-name">${escapeHtml(pat.styleName)}</span>
              <span class="proof-pick-pill">${selected ? '已选方案' : '点击选样'}</span>
            </div>
            <p class="proof-pattern-desc">${escapeHtml(pat.description)}</p>
          </div>
        </button>`;
    })
    .join('');

  const activePat = proof.patterns.find((p) => p.styleId === state.selectedStyleId) || proof.patterns[0];
  el.activeStyleBadge.textContent = `当前预览：${activePat.styleName}`;
  el.signoffChoice.textContent = `拟定稿：${activePat.styleName}`;

  el.patternsGrid.querySelectorAll('[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if(state.proof?.signoff)return;
      state.selectedStyleId = btn.dataset.style;
      renderPatterns();
      renderCarriers();
    });
  });
}

function renderCarriers() {
  const proof = state.proof;
  if (!proof) return;
  const styleId = state.selectedStyleId;

  el.carriersList.innerHTML = proof.products
    .map((prod) => {
      const mockup = prod.mockupsByStyle?.[styleId] || '';
      const px = prod.preflight?.pixels?.join(' × ') || '—';
      return `
        <article class="proof-carrier-item">
          <div class="proof-carrier-head">
            <strong>${escapeHtml(prod.name)}</strong>
            <span class="proof-carrier-dim">${prod.trimWidthMm}×${prod.trimHeightMm}mm · +${prod.bleedMm}mm出血</span>
          </div>
          <div class="proof-carrier-mockup">${scopeSvgIds(mockup)}</div>
          <div class="proof-carrier-specs">
            <div class="proof-spec-row"><span>成品 / 总画布</span><b>${prod.trimWidthMm}×${prod.trimHeightMm}mm / ${prod.totalWidthMm}×${prod.totalHeightMm}mm</b></div>
            <div class="proof-spec-row"><span>300 DPI 位图最低</span><b>${px} px</b></div>
            <div class="proof-spec-row is-wide"><span>材质与安全区工艺</span><b>${escapeHtml(prod.material)} · ${escapeHtml(prod.safeNote)}</b></div>
          </div>
        </article>`;
    })
    .join('');

  const pattern=proof.patterns.find(item=>item.styleId===styleId);
  if(pattern)el.carriersList.querySelectorAll('.proof-carrier-mockup').forEach(async (box,i)=>{
    const product=({postcard:'postcard',tote_bag:'tote',fridge_magnet:'magnet'})[proof.products[i].id];
    const artUrl=URL.createObjectURL(new Blob([pattern.svg],{type:'image/svg+xml'}));
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-label','AI 辅助生成实物预览');
    try{
      await window.MoyiMockup.render({canvas,product,variant:styleId,variantName:pattern.styleName,artUrl,
        project:{theme:proof.themeSpec.name,notes:proof.themeSpec.postcardStory,palette:[proof.palette.primary,proof.palette.secondary,proof.palette.accent]}});
      if(box.isConnected&&styleId===state.selectedStyleId)box.replaceChildren(canvas);
    }catch{ /* The original vector mockup remains available. */ }
    finally{URL.revokeObjectURL(artUrl)}
  });
  const firstPreflight = proof.products[0]?.preflight;
  el.paletteName.textContent = `${proof.palette?.name || ''} · ${proof.palette?.subtitle || ''}`;
  if (firstPreflight?.colors) {
    el.cmykList.innerHTML = firstPreflight.colors
      .slice(0, 6)
      .map((row) => {
        const [, hex, , values] = row.split(' ');
        return `<div class="proof-cmyk-chip"><i style="background:${escapeHtml(hex)}"></i><b>${escapeHtml(hex)}</b><span>${escapeHtml(values)}</span></div>`;
      })
      .join('');
  }
}

function renderProvenance() {
  const proof = state.proof;
  if (!proof) return;
  const first = proof.provenanceSummary?.[0] || {};
  el.provSummary.innerHTML = `
    <div class="proof-prov-block">
      <strong>显式 AI 生成标识</strong>
      <div>${escapeHtml(proof.aiLabel)} · 依据${escapeHtml(proof.aigcRegulation || '《人工智能生成合成内容标识办法》')}全程保留</div>
    </div>
    <div class="proof-prov-block">
      <strong>建筑史实与原貌参考</strong>
      <div>${escapeHtml(proof.themeSpec.historicalSource)} · ${escapeHtml(proof.themeSpec.architecturalNote)}</div>
    </div>
    <div class="proof-prov-block">
      <strong>素材来源与版权自查</strong>
      <div>${escapeHtml(first.sourceType || '选手原创程序矢量绘制')} · ${escapeHtml(first.copyrightCheck || '签样前核对字体与材质后投产。')}</div>
    </div>
  `;
}

async function loadProof() {
  const preview=params.has('preview');
  const res = await fetch(`${basePrefix}api/public/proof/${encodeURIComponent(projectId)}`,{headers:preview?{}:{'X-Saig-Role':'proof'}});
  if(preview)el.signoffForm.hidden=true;
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.proof) {
    el.title.textContent = '未找到可供签样的稿件';
    document.querySelectorAll('.proof-card,.proof-status-banner').forEach(e=>e.hidden=true);
    el.meta.textContent = data.message || '请确认扫码链接是否有效。';
    return;
  }

  const proof = data.proof;
  state.proof = proof;
  state.selectedStyleId = proof.signoff?.selectedStyleId || proof.patterns[0]?.styleId || 'woodcut_engraving';

  el.title.textContent = proof.themeSpec.name;
  el.meta.textContent = `${proof.themeSpec.location}（${proof.themeSpec.builtYear}） · ${proof.palette.name}`;
  el.aiLabel.textContent = proof.aiLabel;
  el.projectId.textContent = proof.id;
  el.btnProofBundle = document.getElementById('btnProofBundle');
  el.btnBundle.onclick=e=>{e.preventDefault();window.print()};
  if(proof.signoff){el.btnSubmit.disabled=true;el.btnSubmit.textContent='本稿已签样';document.getElementById('confirm-proof').hidden=true;}

  if (proof.signoff?.selectedProductId) {
    el.signoffProduct.value = proof.signoff.selectedProductId;
  }

  renderStatusBanner(proof.signoff);
  renderPatterns();
  renderCarriers();
  renderProvenance();
}

document.querySelectorAll('#signoffRolePills .proof-role-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.selectedRole = btn.dataset.role;
    document.querySelectorAll('#signoffRolePills .proof-role-pill').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
  });
});

let pendingSignature=null;
el.signoffForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.proof || !document.getElementById('confirm-signoff').checked) return;
  const input=JSON.stringify([state.selectedStyleId,el.signoffProduct.value,state.selectedRole,el.signoffSigner.value,el.signoffNote.value]);
  if(pendingSignature?.input!==input)pendingSignature={input,key:Array.from(crypto.getRandomValues(new Uint8Array(16))).join('-')};
  el.formAlert.classList.add('hidden');
  el.btnSubmit.disabled = true;
  el.btnSubmit.textContent = '正在提交签样确认…';

  try {
    const res = await fetch(`${basePrefix}api/public/proof/${encodeURIComponent(state.proof.id)}/signoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json','X-Saig-Role':'proof','Idempotency-Key':pendingSignature.key },
      body: JSON.stringify({
        confirmed:true,
        styleId: state.selectedStyleId,
        productId: el.signoffProduct.value,
        signerRole: state.selectedRole,
        signerName: el.signoffSigner.value.trim(),
        note: el.signoffNote.value.trim()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      showFormAlert(data.message || '签样提交失败，请重试。', 'error');
      return;
    }
    state.proof.signoff = data.signoff;
    renderPatterns();
    renderStatusBanner(data.signoff);
    showFormAlert(`已确认签样定稿：「${data.signoff.selectedStyleName}」，设计师工作台将实时同步状态。`, 'ok');
  } catch {
    showFormAlert('网络连接失败，请确认与工作台处于同一局域网。', 'error');
  } finally {
    el.btnSubmit.disabled = false;
    if (state.proof?.signoff?.status === 'SIGNED_OFF') {
      el.btnSubmit.disabled=true;el.btnSubmit.textContent='本稿已签样';document.getElementById('confirm-proof').hidden=true;
    } else {
      el.btnSubmit.textContent = '确认签样定稿';
    }
  }
});

loadProof();
