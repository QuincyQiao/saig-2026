window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
// SAIG 2026 #07 - Cross-Camera Appearance-Only Trajectory Workbench Frontend
// Zero external dependencies, 100% local offline.

const state = {
  bootstrap: null,
  activeTab: 'presets',
  selectedPresetId: null,
  uploadedDataUrl: null,
  uploadedImg: null,
  uploadCrop: null,
  frameCaptureId: null,
  frameImg: null,
  frameCrop: null,
  session: null,
  highlightedCaptureId: null,
  inspectCaptureId: null,
  replayTimer: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// 品牌站展示层：window.StreetPlate 存在时，把卡通合成帧换成同场景 AI 摄影示意图（仅展示）。
// 检索/框选/上传仍使用原始合成像素与服务端原图；本地无 StreetPlate 时保持原样。
const plateState = { algoLayer: false };
function plateKey(file) {
  return window.StreetPlate?.traceKey(file) || '';
}
function plateSrc(file) {
  const key = plateKey(file);
  if (!key) return file;
  try { return window.StreetPlate.url(key) || file; } catch { return file; }
}
const PLATE_NOTE = 'AI合成演练示意 · 场景按样例匹配 · 框位与得分来自合成像素参数';

function escHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

// ============================================================================
// Interactive Crop Canvas Controller (with live 22% head-mask preview)
// ============================================================================
function attachCropper(canvasEl, getImg, getCrop, setCrop) {
  let dragging = false;
  let startX = 0;
  let startY = 0;

  function render() {
    const img = getImg();
    if (!img) return;
    const maxW = 296;
    const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
    const cw = maxW;
    const ch = Math.max(120, Math.min(240, Math.round(cw * ratio)));
    if (canvasEl.width !== cw || canvasEl.height !== ch) {
      canvasEl.width = cw;
      canvasEl.height = ch;
    }
    const ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(img, 0, 0, cw, ch);

    const crop = getCrop();
    if (crop) {
      const rx = crop.x * cw;
      const ry = crop.y * ch;
      const rw = crop.w * cw;
      const rh = crop.h * ch;
      ctx.fillStyle = 'rgba(8, 16, 28, 0.52)';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(
        img,
        crop.x * img.naturalWidth,
        crop.y * img.naturalHeight,
        crop.w * img.naturalWidth,
        crop.h * img.naturalHeight,
        rx, ry, rw, rh
      );

      // Draw mandatory 22% top head mask preview when person category or tall box
      const cat = $('#categorySelect').value;
      const pixelAR = (crop.h * img.naturalHeight) / Math.max(1, crop.w * img.naturalWidth);
      const showMask = cat === 'person' || (cat === 'auto' && pixelAR >= 1.5);
      if (showMask) {
        const mh = rh * 0.22;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(rx, ry, rw, mh);
        ctx.strokeStyle = '#1d5dbc';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rx, ry + mh);
        ctx.lineTo(rx + rw, ry + mh);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('头部22%遮蔽', rx + 4, ry + Math.max(11, mh * 0.65));
      }

      ctx.strokeStyle = '#1d5dbc';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    }
  }

  function pt(e) {
    const rect = canvasEl.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    };
  }

  canvasEl.addEventListener('mousedown', (e) => {
    if (!getImg()) return;
    dragging = true;
    const p = pt(e);
    startX = p.x;
    startY = p.y;
    setCrop({ x: p.x, y: p.y, w: 0.01, h: 0.01 });
    render();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const p = pt(e);
    const x = Math.min(startX, p.x);
    const y = Math.min(startY, p.y);
    const w = Math.max(0.03, Math.abs(p.x - startX));
    const h = Math.max(0.03, Math.abs(p.y - startY));
    setCrop({ x, y, w: Math.min(1 - x, w), h: Math.min(1 - y, h) });
    render();
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    const c = getCrop();
    if (c && (c.w < 0.04 || c.h < 0.04)) {
      setCrop(null);
    }
    render();
  });

  return { render };
}

let uploadCropper = null;
let frameCropper = null;

// ============================================================================
// Bootstrap & Rendering
// ============================================================================
async function init() {
  const data = await apiJson('/api/bootstrap');
  state.bootstrap = data;

  $('#pillEngine').textContent = '外观检索就绪';

  renderPresets();
  populateFrameSelector();
  populateGalleryFilters();
  renderStaticCameras();

  uploadCropper = attachCropper(
    $('#uploadCanvas'),
    () => state.uploadedImg,
    () => state.uploadCrop,
    (v) => { state.uploadCrop = v; }
  );
  frameCropper = attachCropper(
    $('#frameCanvas'),
    () => state.frameImg,
    () => state.frameCrop,
    (v) => { state.frameCrop = v; }
  );

  bindEvents();
  if (window.StreetPlate && $('#frameCanvas')) {
    const cv = $('#frameCanvas');
    const photo = document.createElement('img');
    photo.id = 'cropScene';
    const initial = state.bootstrap.captures.find(c => c.id === state.frameCaptureId);
    if (initial) photo.src = plateSrc(initial.imageFile);
    photo.alt = 'AI 合成演练 · 选定机位';
    photo.style.cssText = 'width:100%;display:block';
    cv.before(photo);
    const btn = $('#btnClearFrameCrop');
    const hint = btn.parentElement.querySelector('.hint-sm');
    const change = document.createElement('button');
    change.type = 'button';
    change.className = btn.className;
    btn.before(change);
    function showCrop(on) {
      cv.hidden = !on;
      cv.style.display = on ? 'block' : 'none';
      btn.hidden = !on;
      photo.style.display = on ? 'none' : 'block';
      change.textContent = on ? '返回演练图' : '框选原始样本';
      hint.textContent = on ? '在算法输入帧上框选外观' : 'AI 场景示意 · 框选请切换原始样本';
      if (on) frameCropper.render();
    }
    change.onclick = () => showCrop(cv.hidden);
    showCrop(false);
  }

  // 链接只定位待核对的线索。任何复核写入都来自席位按钮。
  const params = new URLSearchParams(window.location.search);
  const handoff = new URLSearchParams(location.hash.slice(1));
  const clues = (handoff.get('clues') || '').split(',').filter(id => /^S\d{3}$/.test(id)).slice(0, 40);
  const stamp = handoff.get('time') || '';
  const camera = Number(handoff.get('point'));
  if (handoff.get('from') === '09' && clues.length && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(stamp) &&
      Number.isInteger(camera) && camera >= 1 && camera <= 4) {
    const note = document.createElement('section');
    note.className = 'clue-note';
    const feature = handoff.get('features') || '';
    const summary = /^[红黄蓝绿黑白紫灰橙色裤子上衣长裙外套双肩包拉杆箱电动车雨伞恤T ·｜]{1,150}$/.test(feature) ? ' · ' + feature : '';
    note.textContent = '收到 ' + clues.length + ' 张合成抓拍的索引。首张编号 ' + Number(clues[0].slice(1)) +
      ' · ' + stamp + ' · ' + ['东门广场','地铁口','沿江步道','社区南门'][camera-1] + summary +
      '。两套样例独立，请在本库选择要核对的画面。';
    $('.workspace').before(note);
  } else {
    const savedId = sessionStorage.getItem(sessionKey);
    const recent = data.recentSessions?.find(item=>item.id===savedId);
    if (recent && !['preset','confirm','reject','inspect'].some(key=>params.has(key))) {
      const {session}=await apiJson(`/api/sessions/${encodeURIComponent(recent.id)}`);
      state.session=session; state.selectedPresetId=session.presetId || null;
      $('#thresholdRange').value=String(session.threshold);
      $('#thresholdVal').textContent=`${session.threshold}%`;
      $('#categorySelect').value=session.category;
      $$('.preset-card').forEach(el=>el.classList.toggle('active',el.dataset.presetId===state.selectedPresetId));
      renderSession();
    } else {
      const initialPreset = data.queryPresets.find(p => p.id === params.get('preset')) || data.queryPresets[0];
      if (initialPreset) await runPresetSearch(initialPreset.id);
    }
  }
  const inspectId = params.get('inspect') || params.get('confirm') || params.get('reject');
  if (inspectId && state.session?.hits?.some(r=>r.imageId===inspectId)) openInspectModal(inspectId);
  if (params.get('gallery') === '1') {
    renderGalleryModal();
    $('#galleryModal').classList.remove('hidden');
  }
}

function renderPresets() {
  const wrap = $('#presetList');
  wrap.innerHTML = '';
  for (const p of state.bootstrap.queryPresets) {
    const btn = document.createElement('button');
    btn.className = 'preset-card';
    btn.dataset.presetId = p.id;
    const isPerson = p.category === 'person';
    btn.innerHTML = `
      <div class="preset-thumb">
        <img src="${escHtml(plateKey(p.imageFile) ? plateSrc(p.imageFile) : './' + p.imageFile)}" alt="${escHtml(p.anonymousTitle)}"${plateKey(p.imageFile) ? ` title="${PLATE_NOTE}"` : ''} />
        ${isPerson && !plateKey(p.imageFile) ? '<div class="mini-head-mask" title="顶部22%头部主动遮蔽"></div>' : ''}
      </div>
      <div class="preset-info">
        <div class="preset-title">${escHtml(p.anonymousTitle)}</div>
        <div class="preset-tags">
          <span class="tag ${isPerson ? 'tag-person' : 'tag-object'}">${isPerson ? '行人外观' : '物品/车辆'}</span>
          ${p.appearanceTags.slice(0, 2).map((t) => `<span class="tag">${escHtml(t)}</span>`).join('')}
        </div>
      </div>
    `;
    btn.addEventListener('click', () => runPresetSearch(p.id));
    wrap.appendChild(btn);
  }
}

function populateFrameSelector() {
  const sel = $('#frameSelect');
  sel.innerHTML = '';
  for (const cap of state.bootstrap.captures) {
    const opt = document.createElement('option');
    opt.value = cap.id;
    opt.textContent = `${sceneLabel(cap.id)} · ${sceneLabel(cap.cameraId)} ${cap.cameraName} (${cap.timestamp.slice(11)})`;
    sel.appendChild(opt);
  }
  if (state.bootstrap.captures.length) {
    loadFrameForCrop(state.bootstrap.captures[0].id);
  }
}

function loadFrameForCrop(captureId) {
  state.frameCaptureId = captureId;
  state.frameCrop = null;
  const cap = state.bootstrap.captures.find((c) => c.id === captureId);
  if (!cap) return;
  const preview = $('#cropScene');
  if (preview) preview.src = plateSrc(cap.imageFile);
  const img = new Image();
  img.onload = () => {
    if (captureId !== state.frameCaptureId) return;
    state.frameImg = img;
    frameCropper?.render();
  };
  img.src = `./${cap.imageFile}`;
}

function populateGalleryFilters() {
  const sel = $('#galleryCamFilter');
  for (const cam of state.bootstrap.cameras) {
    const opt = document.createElement('option');
    opt.value = cam.id;
    opt.textContent = `${sceneLabel(cam.id)} · ${cam.name}`;
    sel.appendChild(opt);
  }
}

// ============================================================================
// Search Actions
// ============================================================================
async function runPresetSearch(presetId) {
  state.selectedPresetId = presetId;
  $$('.preset-card').forEach((el) => el.classList.toggle('active', el.dataset.presetId === presetId));
  const preset = state.bootstrap.queryPresets.find((p) => p.id === presetId);
  if (preset) {
    $('#categorySelect').value = preset.category;
  }
  const threshold = Number($('#thresholdRange').value);
  await executeSearch({ presetId, threshold });
}

async function runCustomSearch() {
  const threshold = Number($('#thresholdRange').value);
  const category = $('#categorySelect').value;
  const anonymousLabel = $('#anonLabelInput').value.trim();

  if (state.activeTab === 'presets') {
    const pid = state.selectedPresetId || state.bootstrap.queryPresets[0]?.id;
    if (pid) await executeSearch({ presetId: pid, threshold });
    return;
  }
  if (state.activeTab === 'upload') {
    if (!state.uploadedDataUrl) {
      alert('请先上传一张本地目标截图');
      return;
    }
    await executeSearch({
      imageDataUrl: state.uploadedDataUrl,
      crop: state.uploadCrop,
      category,
      threshold,
      anonymousLabel
    });
    return;
  }
  if (state.activeTab === 'framecrop') {
    if (!state.frameCaptureId) return;
    await executeSearch({
      captureId: state.frameCaptureId,
      crop: state.frameCrop || { x: 0.25, y: 0.35, w: 0.22, h: 0.50 },
      category,
      threshold,
      anonymousLabel
    });
  }
}

const sessionKey = 'appearance-review:'+new URL('./',location.href).pathname;
let searchVersion=0;
async function executeSearch(payload) {
  const ticket=++searchVersion;
  stopReplay();
  const btn = $('#btnRunSearch');
  btn.disabled = true;
  btn.textContent = '正在核对外观…';
  try {
    const { session } = await apiJson('/api/search', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if(ticket!==searchVersion) return;
    sessionStorage.setItem(sessionKey,session.id);
    state.session = session;
    state.highlightedCaptureId = null;
    renderSession();
  } catch (err) {
    if(ticket===searchVersion) alert(`检索失败：${messageFor(err)}`);
  } finally {
    if(ticket===searchVersion) {
      btn.disabled = false;
      btn.textContent = '开始外观检索';
    }
  }
}

async function submitReview(captureId, status, note = '') {
  if (!state.session || state.session.assistCard?.resolvedAt || state.reviewing) return;
  const id=state.session.id;
  state.reviewing=true;
  try {
    const { session } = await apiJson(`/api/sessions/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ captureId, status, note })
    });
    if(state.session?.id!==id) return;
    state.session = session;
    renderSession();
    if (state.inspectCaptureId === captureId && !$('#inspectModal').classList.contains('hidden')) {
      openInspectModal(captureId);
    }
  } catch (err) {
    alert(`复核保存失败：${messageFor(err)}`);
    await pollSessionSync();
  } finally {state.reviewing=false;}
}

// ============================================================================
// Render Active Session (Query Card, KPIs, SVG Map, Timeline, Review List)
// ============================================================================
// 分数来自本次比对的全量分布，仅试算新检索的命中量，保留已有复核记录。
function estimate(s, value) {
  const bands=s.scoreBands;
  if(!Array.isArray(bands)) return '当前记录没有完整分数分布，请重新检索后试算。';
  const count=bands.filter(score=>score>=value).length;
  return `仅试算本次查询。门槛 ${value}% 时将命中 ${count} 张，比原检索${count===s.hits.length?'数量相同':(count>s.hits.length?'多 ':'少 ')+Math.abs(count-s.hits.length)+' 张'}。原复核记录未改。`;
}
function previewThreshold(s) {
  const node=$('#thresholdPreview'),slider=$('#thresholdRange'),value=Number(slider.value);
  node.replaceChildren();
  const next=s.scoreBands?.find(score=>score<s.threshold && score>=Number(slider.min));
  node.hidden=value===s.threshold && (s.hits.length>0||next==null);
  if (node.hidden)return;
  if (value!==s.threshold) {
    node.textContent=estimate(s,value);
    return;
  }
  const button=document.createElement('button');
  button.type='button';
  button.textContent=`试看 ${next}%`;
  button.onclick=()=>{slider.value=next;slider.dispatchEvent(new Event('input',{bubbles:true}));};
  node.append('当前没有命中。',button);
}
function explainCandidate(text) {
  const s=state.session;
  if(!s)return '请先选择合成样例。';
  if(/身份|人脸|姓名|住址|叫什么|是谁|跟踪/.test(text))return '只核对合成图片中的匿名外观，不辨认个人。';
  if(/确认|推送|发给|生成协查|处置|派遣|排除/.test(text)&&!/几|多少|哪个|为什么|依据|怎么/.test(text))return '没有修改记录或生成协查卡。请查看候选图，再手动复核。';
  const n=text.normalize('NFKC').match(/(?:阈值|门槛|调到|改到|相似度|调成|改成|如果是|换成)\D{0,5}(\d{1,3})(?!\d)/);
  if(n){
    const slider=$('#thresholdRange');
    return +n[1]>=+slider.min&&+n[1]<=+slider.max?estimate(s,+n[1]):`当前门槛可在 ${slider.min}% 到 ${slider.max}% 之间试算。`;
  }
  const t=s.trajectory, f=t.reviewFocus;
  if(/下一|去向|去哪|后来|目的地|抵达/.test(text))return t.predictedRoute?.status==='neighbor-review'?t.predictedRoute.headline+'。只供回看，未确认经过。':'没有足够的后续观测，不能判断去向。';
  if(/这张|这幅|本图|当前图/.test(text)&&!$('#inspectModal').classList.contains('hidden')){
    const h=s.hits.find(h=>h.imageId===state.inspectCaptureId);
    if(h)return `当前图的外观相似度为 ${h.score}%，门槛 ${s.threshold}%。请对照局部结构和拍摄时间，相似度不能证明是同一目标。`;
  }
  const lead=f?s.hits.find(h=>h.imageId===f.captureId):null;
  return `保留 ${t.nodeCount} 张候选，已确认关联 ${t.confirmedCount} 张。`+
    (lead?`建议先核对 ${lead.timestamp.slice(11)} 的抓拍，${f.reason}，外观相似度 ${f.score}%。`:'当前没有待核候选。');
}
function renderEvidence(s) {
  const t=s.trajectory, active=s.hits.filter(h=>h.reviewStatus!=='rejected');
  const pending=active.filter(h=>h.reviewStatus==='pending').length;
  const confirmedCameras=new Set(active.filter(h=>h.reviewStatus==='confirmed').map(h=>h.cameraId)).size;
  const box=$('#nextReview'), f=t.reviewFocus;
  box.replaceChildren();box.hidden=!f;
  if(f) {
    const inspect=document.createElement('button');
    inspect.type='button';inspect.id='inspectFocus';inspect.textContent='查看这一张';
    inspect.onclick=()=>openInspectModal(f.captureId);
    box.append(`${f.reason} · ${f.score}%`,inspect);
  }
  previewThreshold(s);
  reviewMetrics(['preset','capture-crop'].includes(s.sourceKind)?{
    active:active.length,pending,confirmed:active.length-pending,rejected:s.hits.length-active.length,
    cameraCount:t.coveredCameraCount,confirmedCameras,threshold:s.threshold,timeConflicts:t.timeConflicts||0,
    ...(active.length?{minScore:Math.min(...active.map(h=>h.score))}:{})
  }:null);
}
function renderSession() {
  const s = state.session;
  if (!s) return;

  // 1. Query preview card
  const qpPlate = s.sourceKind !== 'upload' && plateKey(s.queryPreview);
  $('#qpImg').src = qpPlate ? plateSrc(s.queryPreview) : s.queryPreview;
  $('#qpImg').title = qpPlate ? PLATE_NOTE : '';
  $('#qpLabel').textContent = s.anonymousLabel;
  $('#qpHeadMask').classList.toggle('hidden', !s.headMasked || Boolean(qpPlate));
  $('#qpMaskBadge').textContent = s.headMasked ? '头部22%强制遮蔽' : '物品纯外观特征';
  $('#qpTags').innerHTML = [
    `<span class="tag ${s.headMasked ? 'tag-person' : 'tag-object'}">${s.headMasked ? '行人躯干+背包' : '箱包/车辆外观'}</span>`,
    `<span class="tag tag-privacy">零人脸识别</span>`,
    `<span class="tag">阈值 ≥${s.threshold}%</span>`
  ].join('');
  $('#qpPerf').textContent = ({preset:'内置合成样例','capture-crop':'合成抓拍框选',upload:'本机选图'})[s.sourceKind] || '外观检索';

  // 2. KPI strip
  const traj = s.trajectory;
  renderEvidence(s);
  const confirmedCnt = s.hits.filter((h) => h.reviewStatus === 'confirmed').length;
  const rejectedCnt = s.hits.filter((h) => h.reviewStatus === 'rejected').length;
  const pendingCnt = s.hits.length - confirmedCnt - rejectedCnt;

  $('#kpiLatency').textContent = `${pendingCnt} 张`;
  $('#kpiHits').textContent = `${traj.nodeCount} / ${s.hits.length} 张`;
  $('#kpiCams').textContent = `${traj.coveredCameraCount} / ${state.bootstrap.cameras.length}`;
  $('#kpiTravel').textContent = traj.nodeCount > 1
    ? `${traj.totalDistanceMeters==null?'距离待核':traj.totalDistanceMeters+' 米'} · ${traj.totalDurationText}`
    : traj.nodeCount ? '单点位线索' : '暂无关联点';
  $('#kpiReview').textContent = `✓${confirmedCnt} ✕${rejectedCnt} 待${pendingCnt}`;

  // Update Assist Card (requires >=2 confirmed points) and #10 Push button state
  const btnAssist = $('#btnAssistCard');
  const needBadge = $('#assistNeedBadge');
  const confirmedCams = new Set(s.hits.filter(h=>h.reviewStatus==='confirmed').map(h=>h.cameraId)).size;
  const checked=traj.nodes.filter(n=>n.reviewStatus==='confirmed');
  const overlap=checked.some((n,i)=>i && n.cameraId!==checked[i-1].cameraId && n.epochSec===checked[i-1].epochSec);
  if (btnAssist) {
    btnAssist.disabled = confirmedCams < 2 || overlap;
    btnAssist.title = overlap ? '不同点位时刻重叠，请先核对' : confirmedCams >= 2
      ? `已确认 ${confirmedCams} 个不同点位，点击生成协查卡`
      : `需在中栏核对至少 2 个不同点位（当前已确认 ${confirmedCams}/2）`;
  }
  if (needBadge) needBadge.textContent=overlap?'时间待核':confirmedCams>=2?`已就绪(${confirmedCams})`:`${confirmedCams}/2`;
  const receipt=$('#handoverReceipt');
  const card=s.assistCard;
  receipt.hidden=!card;
  receipt.textContent=card?.resolvedAt
    ? `街面已回传 · ${card.resolutionLabel} · ${actionTime(card.resolvedAt)}。轨迹已归档，另选目标可发起新检索。`
    : card ? '协查卡已生成，等待街面人员现场核对。' : '';
  if (btnAssist?.firstChild) btnAssist.firstChild.textContent=card?'查看协查卡 ':'生成协查卡 ';
  const btnBoard10 = $('#btnPushBoard10');
  if (btnBoard10) {
    btnBoard10.disabled = !['preset','capture-crop'].includes(s.sourceKind) || !traj?.nodeCount;
  }

  $('#trajectoryChainText').textContent = traj.summaryChain
    ? `时间串联：${sceneLabel(traj.summaryChain)}`
    : '当前阈值下无有效轨迹点（可降低阈值或恢复被排除抓拍）';

  if (s.benchmark) {
    $('#benchmarkBadge').textContent = `按本批标注核对：找回 ${s.benchmark.truePositives}/${s.benchmark.expectedCount}（召回率 ${s.benchmark.recallPct}% · 精确率 ${s.benchmark.precisionPct}%）`;
  } else {
    $('#benchmarkBadge').textContent = '现场自定义检索 · 待人工复核';
  }

  // 3. Map & Timeline & Hits & Audit
  renderStaticCameras();
  renderTrajectoryOnMap();
  renderTimeline();
  renderHitsList();
  for (const el of $$('#btnModalConfirm,#btnModalReject,#btnModalPending,#inspectNote')) el.disabled=!!s.assistCard?.resolvedAt;
  renderAuditLog();

  if (!$('#assistQrModal').classList.contains('hidden') && s.assistCard) {
    const base = getLanOrigin();
    renderAssistQrModal(s.assistCard, `${base}/assist.html?session=${encodeURIComponent(s.id)}`);
  }
}

function getLanOrigin() {
  const root=new URL('./',location.href);
  if (root.pathname === '/' && ['localhost','127.0.0.1'].includes(location.hostname) && state.bootstrap?.lanUrl) {
    return state.bootstrap.lanUrl.replace(/\/+$/,'');
  }
  return root.href.replace(/\/+$/,'');
}

function renderAssistQrModal(assistCard, targetUrl, subtitleOverride = '') {
  const current = state.session;
  const qrWrap = $('#assistQrSvg');
  if (typeof window.SAIG_QR_SVG === 'function') {
    qrWrap.innerHTML = window.SAIG_QR_SVG(targetUrl, { border: 2, label: '街面协查手机端' });
  } else {
    qrWrap.textContent = '请使用下方链接进入街面端。';
  }
  $('#assistQrUrl').dataset.target = targetUrl;
  $('#assistQrUrl').textContent = '扫码查看当前协查记录';
  const openHref = current?.id ? `./assist.html?session=${encodeURIComponent(current.id)}` : './assist.html';
  $('#assistOpenLink').setAttribute('href', openHref);

  if (subtitleOverride) {
    $('#assistModalSubtitle').textContent = subtitleOverride;
  } else {
    $('#assistModalSubtitle').textContent = '仅展示强制遮头 22% 后的衣着/箱包外观 + 最后出现点位/时间 + 相邻点位参考';
  }

  if (assistCard) {
    const assistSrc = assistCard.queryPreview || assistCard.lastAppearance?.imageFile || '';
    const assistPlate = assistCard.sourceKind !== 'upload' && current?.sourceKind !== 'upload' && plateKey(assistSrc);
    $('#assistModalImg').src = assistPlate ? plateSrc(assistSrc) : assistSrc;
    $('#assistModalHeadMask').classList.toggle('hidden', !assistCard.headMasked || Boolean(assistPlate));
    $('#assistModalLabel').textContent = assistCard.anonymousLabel || '--';
    const last = assistCard.lastAppearance;
    $('#assistModalLast').textContent = last
      ? `最后出现：${sceneLabel(last.cameraId)} ${last.cameraName} · ${last.timestamp}（已确认 ${assistCard.confirmedCount} 点）`
      : '等待确认点位';
    $('#assistModalRoute').textContent = assistCard.predictedRoute?.status==='neighbor-review' ? sceneLabel(assistCard.predictedRoute.headline) : '没有进一步的观测依据';

    const stEl = $('#assistModalStatus');
    if (assistCard.status === 'intercepted_assist' || assistCard.status === 'item_recovered') {
      stEl.classList.add('is-done');
      stEl.textContent = `✓ 街面民警已回传：【${assistCard.resolutionLabel}】${assistCard.unitLabel ? ` · ${assistCard.unitLabel}` : ''}`;
    } else {
      stEl.classList.remove('is-done');
      stEl.textContent = `已生成协查卡 · 等待街面人员确认`;
    }
  } else {
    const s = state.session;
    const assistPlate = s?.sourceKind !== 'upload' && plateKey(s?.queryPreview);
    $('#assistModalImg').src = assistPlate ? plateSrc(s.queryPreview) : (s?.queryPreview || '');
    $('#assistModalHeadMask').classList.toggle('hidden', !s?.headMasked || Boolean(assistPlate));
    $('#assistModalLabel').textContent = s?.anonymousLabel || '未选择目标';
    $('#assistModalLast').textContent = '当前关联点不足，街面端会等待指挥席签发。';
    $('#assistModalRoute').textContent = s?.trajectory?.predictedRoute?.status==='neighbor-review'?sceneLabel(s.trajectory.predictedRoute.headline):'只根据已核对的不同点位提供相邻参考';
    $('#assistModalStatus').classList.remove('is-done');
    $('#assistModalStatus').textContent = '待在中栏确认 ≥2 个点位以绑定本案专属协查卡';
  }
}

async function generateAssistCard() {
  if (!state.session) return;
  const confirmedCnt = state.session.hits.filter((h) => h.reviewStatus === 'confirmed').length;
  if (confirmedCnt < 2) {
    alert('请先在右侧或详情弹窗确认 ≥2 个轨迹点位，再生成街面协查卡（手机端）');
    return;
  }
  try {
    const data = await apiJson(`/api/sessions/${state.session.id}/assist-card`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    if(state.session?.id!==data.session.id) return;
    state.session = data.session;
    renderSession();
    const targetUrl = `${getLanOrigin()}/assist.html?session=${encodeURIComponent(data.session.id)}`;
    renderAssistQrModal(data.assistCard, targetUrl);
    $('#assistQrModal').classList.remove('hidden');
  } catch (err) {
    alert(`生成协查卡失败：${messageFor(err)}`);
  }
}

async function openQrQuickModal() {
  const s = state.session;
  const confirmedCnt = s ? s.hits.filter((h) => h.reviewStatus === 'confirmed').length : 0;
  if (s && confirmedCnt >= 2) {
    if (s.assistCard) {
      renderAssistQrModal(s.assistCard, `${getLanOrigin()}/assist.html?session=${encodeURIComponent(s.id)}`);
      $('#assistQrModal').classList.remove('hidden');
      return;
    }
    await generateAssistCard();
    return;
  }
  if(!s) return alert('请先选取需要核对的合成样例。');
  const url=`${getLanOrigin()}/assist.html?session=${encodeURIComponent(s.id)}`;
  renderAssistQrModal(null,url,`已确认 ${confirmedCnt}/2 个关联点。街面端仅能等待当前协查卡。`);
  $('#assistQrModal').classList.remove('hidden');
}

async function pushToBoard10() {
  if (!state.session) return;
  const btn = $('#btnPushBoard10');
  const prevText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '正在推送线索...';
  try {
    const data = await apiJson(`/api/sessions/${state.session.id}/push-board10`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    if(state.session?.id!==data.session.id) return;
    state.session = data.session;
    renderSession();
    const clue=data.cluePacket;
    $('#board10ModalSub').textContent = '仅发送合成样例摘要，不传图片或身份信息。';
    $('#board10StatusBanner').textContent = data.deliveredToBoard10
      ? '统一看板已接收摘要，待值班人员核对。'
      : '已在本机保留线索，统一看板尚未回执。可稍后重试。';
    $('#board10JsonPreview').textContent = [
      `保留候选 ${clue.activeNodeCount} 个 · 人工确认 ${clue.confirmedCount} 个`,
      `${clue.confirmedCount?'最后确认':'最后候选'}  ${sceneLabel(clue.lastPointId)} · ${clue.lastPointName}`,
      `抓拍时间  ${sceneLabel(clue.lastTimestamp)}`,
      clue.confirmedCount ? '仅汇总已确认点位。' : '尚未确认任何点位，请先核对。'
    ].join('\n');
    $('#board10Modal').classList.remove('hidden');
  } catch (err) {
    alert(`推送线索失败：${messageFor(err)}`);
  } finally {
    btn.disabled = !['preset','capture-crop'].includes(state.session?.sourceKind) || !state.session.trajectory?.nodeCount;
    btn.textContent = prevText;
  }
}

let lastAuditCountSeen = 0;
async function pollSessionSync() {
  if (!state.session?.id) return;
  try {
    const data = await apiJson(`/api/sessions/${state.session.id}`);
    const next = data.session;
    if (!next || next.id!==state.session?.id || state.reviewing ||
        next.auditLog?.length < state.session.auditLog?.length) return;
    const prevLogLen = state.session.auditLog?.length || 0;
    const nextLogLen = next.auditLog?.length || 0;
    const prevAssistStatus = state.session.assistCard?.status || '';
    const nextAssistStatus = next.assistCard?.status || '';
    if (nextLogLen !== prevLogLen || nextAssistStatus !== prevAssistStatus) {
      state.session = next;
      renderSession();
    }
    lastAuditCountSeen = nextLogLen;
  } catch {
    // ignore transient poll failures
  }
}

function renderStaticCameras() {
  const fovLayer = $('#layerCameraFovs');
  const nodeLayer = $('#layerCameraNodes');
  fovLayer.innerHTML = '';
  nodeLayer.innerHTML = '';

  const hitCountByCam = {};
  if (state.session) {
    for (const n of state.session.trajectory.nodes) {
      hitCountByCam[n.cameraId] = (hitCountByCam[n.cameraId] || 0) + 1;
    }
  }

  for (const cam of state.bootstrap.cameras) {
    // FOV sector cone
    const r = 82;
    const a1 = ((cam.headingDeg - cam.fovDeg / 2) * Math.PI) / 180;
    const a2 = ((cam.headingDeg + cam.fovDeg / 2) * Math.PI) / 180;
    const x1 = cam.mapX + r * Math.cos(a1);
    const y1 = cam.mapY + r * Math.sin(a1);
    const x2 = cam.mapX + r * Math.cos(a2);
    const y2 = cam.mapY + r * Math.sin(a2);
    const d = `M ${cam.mapX} ${cam.mapY} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;

    const cone = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    cone.setAttribute('d', d);
    cone.setAttribute('fill', 'url(#fovGrad)');
    cone.setAttribute('stroke', 'rgba(56,189,248,0.28)');
    cone.setAttribute('stroke-width', '1');
    fovLayer.appendChild(cone);

    // Camera station pin + label
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const hits = hitCountByCam[cam.id] || 0;
    const strokeCol = hits > 0 ? '#1d5dbc' : '#475569';
    g.innerHTML = `
      <circle cx="${cam.mapX}" cy="${cam.mapY}" r="11" fill="white" stroke="${strokeCol}" stroke-width="2.2" />
      <circle cx="${cam.mapX}" cy="${cam.mapY}" r="4" fill="${hits > 0 ? '#1d5dbc' : '#64748b'}" />
      <rect x="${cam.mapX - 66}" y="${cam.mapY + 15}" width="132" height="22" rx="5" fill="white" stroke="${strokeCol}" stroke-width="1" />
      <text x="${cam.mapX}" y="${cam.mapY + 30}" text-anchor="middle" fill="#152e52" font-size="11" font-weight="700">${escHtml(sceneLabel(cam.id))} ${escHtml(cam.name)}</text>
    `;
    nodeLayer.appendChild(g);
  }
}

function renderTrajectoryOnMap() {
  const pathLayer = $('#layerTrajectoryPaths');
  const nodeLayer = $('#layerTrajectoryNodes');
  pathLayer.innerHTML = '';
  nodeLayer.innerHTML = '';

  const traj = state.session?.trajectory;
  if (!traj || !traj.nodes.length) return;

  // Draw curved directional segments
  for (const seg of traj.segments) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    if (seg.isSameCamera) {
      // Loop arc for same-camera stay/re-appearance
      const cx = seg.fromX;
      const cy = seg.fromY;
      const loopD = `M ${cx + 12} ${cy - 8} C ${cx + 58} ${cy - 54}, ${cx - 58} ${cy - 54}, ${cx - 12} ${cy - 8}`;
      g.innerHTML = `
        <path d="${loopD}" fill="none" stroke="#b76d05" stroke-width="2.4" stroke-dasharray="5 4" marker-end="url(#arrowHead)" />
        <rect x="${cx - 46}" y="${cy - 68}" width="92" height="19" rx="4" fill="rgba(15,23,42,0.92)" stroke="#b76d05" stroke-width="1" />
        <text x="${cx}" y="${cy - 55}" text-anchor="middle" fill="#844503" font-size="10" font-weight="700">停留 ${escHtml(seg.deltaText)}</text>
      `;
    } else {
      const mx = (seg.fromX + seg.toX) / 2;
      const my = (seg.fromY + seg.toY) / 2;
      const dx = seg.toX - seg.fromX;
      const dy = seg.toY - seg.fromY;
      const len = Math.max(1, Math.hypot(dx, dy));
      // Slight perpendicular curve offset
      const nx = (-dy / len) * 24;
      const ny = (dx / len) * 24;
      const cpx = mx + nx;
      const cpy = my + ny;
      const d = `M ${seg.fromX} ${seg.fromY} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${seg.toX} ${seg.toY}`;
      const labelX = mx + nx * 0.58;
      const labelY = my + ny * 0.58;
      const pillText = `${seg.distanceMeters==null?'距离待核':seg.distanceMeters+' 米'} · ${seg.deltaText} · ${seg.inferredMode}`;
      const pillW = Math.max(114, pillText.length * 6.8 + 14);

      g.innerHTML = `
        <path d="${d}" fill="none" stroke="rgba(245,158,11,0.22)" stroke-width="8" stroke-linecap="round" />
        <path d="${d}" fill="none" stroke="#b76d05" stroke-width="3" class="traj-flow" marker-end="url(#arrowHead)" />
        <rect x="${(labelX - pillW / 2).toFixed(1)}" y="${(labelY - 11).toFixed(1)}" width="${pillW.toFixed(1)}" height="20" rx="10" fill="#fff7e8" stroke="rgba(245,158,11,0.65)" stroke-width="1" />
        <text x="${labelX.toFixed(1)}" y="${(labelY + 3).toFixed(1)}" text-anchor="middle" fill="#844503" font-size="10" font-weight="700">${escHtml(pillText)}</text>
      `;
    }
    pathLayer.appendChild(g);
  }

  // Group nodes by camera so multiple hits at same camera spread symmetrically with zero label overlap
  const camTotals = {};
  for (const node of traj.nodes) camTotals[node.cameraId] = (camTotals[node.cameraId] || 0) + 1;
  const camSlot = {};
  for (const node of traj.nodes) {
    const total = camTotals[node.cameraId];
    const slot = camSlot[node.cameraId] || 0;
    camSlot[node.cameraId] = slot + 1;
    const offsetX = total === 1 ? 0 : (slot - (total - 1) / 2) * 56;
    const offsetY = -24;
    const nx = node.mapX + offsetX;
    const ny = node.mapY + offsetY;
    const isHL = state.highlightedCaptureId === node.captureId;
    const fillCol = node.reviewStatus === 'confirmed' ? '#0c765b' : '#b76d05';

    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.style.cursor = 'pointer';
    g.innerHTML = `
      ${isHL ? `<circle cx="${nx}" cy="${ny}" r="20" fill="none" stroke="#1d5dbc" stroke-width="2.5" filter="url(#glowSoft)" />` : ''}
      <line x1="${node.mapX}" y1="${node.mapY}" x2="${nx}" y2="${ny + 11}" stroke="${fillCol}" stroke-width="1.5" stroke-dasharray="2 2" />
      <circle cx="${nx}" cy="${ny}" r="${isHL ? 15 : 13}" fill="${fillCol}" stroke="#fff" stroke-width="2.2" />
      <text x="${nx}" y="${ny + 4.5}" text-anchor="middle" fill="#fff" font-size="14" font-weight="900">${node.seq}</text>
      <rect x="${nx - 24}" y="${ny - 31}" width="48" height="15" rx="4" fill="rgba(8,16,28,0.92)" stroke="${fillCol}" stroke-width="1" />
      <text x="${nx}" y="${ny - 20}" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="700">${escHtml(node.shortTime)}</text>
    `;
    g.addEventListener('click', () => {
      highlightCapture(node.captureId);
      openInspectModal(node.captureId);
    });
    nodeLayer.appendChild(g);
  }
}

function renderTimeline() {
  const track = $('#timelineTrack');
  const traj = state.session?.trajectory;
  if (!traj || !traj.nodes.length) {
    track.innerHTML = '<div class="empty-hint">暂无有效轨迹节点</div>';
    return;
  }
  track.innerHTML = '';
  traj.nodes.forEach((n, idx) => {
    const card = document.createElement('div');
    card.className = `tl-node ${n.reviewStatus === 'confirmed' ? 'confirmed' : ''} ${state.highlightedCaptureId === n.captureId ? 'highlighted' : ''}`;
    card.innerHTML = `
      <div class="tl-head">
        <span class="tl-seq">${escHtml(n.circleLabel)}</span>
        <span class="tl-time">${escHtml(n.timestamp.slice(11))}</span>
      </div>
      <div class="tl-cam">${escHtml(sceneLabel(n.cameraId))} · ${escHtml(n.cameraName)}</div>
      <div class="tl-score">外观匹配 ${n.score}% · ${n.reviewStatus === 'confirmed' ? '已确认' : '待复核'}</div>
    `;
    card.addEventListener('click', () => highlightCapture(n.captureId));
    card.addEventListener('dblclick', () => openInspectModal(n.captureId));
    track.appendChild(card);

    if (idx < traj.segments.length) {
      const seg = traj.segments[idx];
      const arrow = document.createElement('div');
      arrow.className = 'tl-arrow';
      arrow.innerHTML = `
        <span>${seg.isSameCamera ? '同点位' : seg.distanceMeters==null?'距离待核':`${seg.distanceMeters}m`}</span>
        <span class="tl-arrow-line">──▶</span>
        <span>${escHtml(seg.deltaText)}</span>
      `;
      track.appendChild(arrow);
    }
  });
}

function renderHitsList() {
  const list = $('#hitsList');
  const s = state.session;
  if (!s || !s.hits.length) {
    list.innerHTML = '<div class="empty-hint">当前阈值下未找到匹配抓拍图，可适当调低相似度阈值再试。</div>';
    return;
  }

  const seqMap = new Map(s.trajectory.nodes.map((n) => [n.captureId, n.circleLabel]));
  const sortMode = $('#sortSelect').value;
  const sorted = [...s.hits].sort((a, b) =>
    sortMode === 'time' ? a.epochSec - b.epochSec : b.score - a.score
  );

  list.innerHTML = '';
  for (const hit of sorted) {
    const seqBadge = seqMap.get(hit.imageId);
    const statusText = hit.reviewStatus === 'confirmed'
      ? '✓ 已确认关联'
      : hit.reviewStatus === 'rejected'
        ? '✕ 已排除误检（不入轨迹）'
        : '● 待人工复核';

    const card = document.createElement('div');
    card.className = `hit-card status-${hit.reviewStatus} ${state.highlightedCaptureId === hit.imageId ? 'highlighted' : ''}`;
    card.dataset.captureId = hit.imageId;

    const bx = (hit.bbox.x * 100).toFixed(2);
    const by = (hit.bbox.y * 100).toFixed(2);
    const bw = (hit.bbox.w * 100).toFixed(2);
    const bh = (hit.bbox.h * 100).toFixed(2);

    card.innerHTML = `
      <div class="hit-top">
        <div class="hit-thumb" title="点击查看大图与特征明细">
          <img src="${escHtml(plateSrc(hit.imageFile))}" alt="${escHtml(sceneLabel(hit.imageId))}"${plateKey(hit.imageFile) ? ` title="${PLATE_NOTE}"` : ''} />
          ${plateKey(hit.imageFile) ? '' : `<div class="thumb-bbox" style="left:${bx}%;top:${by}%;width:${bw}%;height:${bh}%;">
            ${hit.headMasked ? '<div class="thumb-headmask"></div>' : ''}
          </div>`}
          ${seqBadge ? `<span class="hit-seq-badge">${escHtml(seqBadge)}</span>` : ''}
        </div>
        <div class="hit-info">
          <div class="hit-title-row">
            <span class="hit-cam">${escHtml(sceneLabel(hit.cameraId))} · ${escHtml(hit.cameraName)}</span>
            <span class="hit-score">${hit.score}%</span>
          </div>
          <div class="hit-time">${escHtml(hit.timestamp)} · ${escHtml(sceneLabel(hit.imageId))}</div>
          <div class="hit-dims">
            ${hit.dimensions.map((d) => `<span class="tag ${d.includes('遮蔽') ? 'tag-privacy' : ''}">${escHtml(sceneLabel(d))}</span>`).join('')}
          </div>
        </div>
      </div>
      <div class="hit-actions">
        <span class="review-state ${hit.reviewStatus}">${statusText}</span>
        <div class="btn-group">
          <button class="btn btn-confirm btn-xs ${hit.reviewStatus === 'confirmed' ? 'active' : ''}" data-act="confirmed">✓ 确认</button>
          <button class="btn btn-reject btn-xs ${hit.reviewStatus === 'rejected' ? 'active' : ''}" data-act="rejected">✕ 排除</button>
          <button class="btn btn-ghost btn-xs" data-act="inspect">详查</button>
        </div>
      </div>
    `;

    card.querySelector('.hit-thumb').addEventListener('click', () => {
      highlightCapture(hit.imageId);
      openInspectModal(hit.imageId);
    });
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      highlightCapture(hit.imageId);
    });
    for (const button of card.querySelectorAll('[data-act=confirmed],[data-act=rejected]')) button.disabled=Boolean(state.session.assistCard?.resolvedAt);
    card.querySelector('[data-act="confirmed"]').addEventListener('click', () => {
      const next = hit.reviewStatus === 'confirmed' ? 'pending' : 'confirmed';
      submitReview(hit.imageId, next);
    });
    card.querySelector('[data-act="rejected"]').addEventListener('click', () => {
      const next = hit.reviewStatus === 'rejected' ? 'pending' : 'rejected';
      submitReview(hit.imageId, next);
    });
    card.querySelector('[data-act="inspect"]').addEventListener('click', () => openInspectModal(hit.imageId));

    list.appendChild(card);
  }
}

function renderAuditLog() {
  const logs = state.session?.auditLog || [];
  $('#auditCount').textContent = String(logs.length);
  $('#auditLog').innerHTML = logs
    .map((l) => `<div class="audit-entry"><time>${escHtml(actionTime(l.at))}</time>${escHtml(auditText(l))}</div>`)
    .join('');
}

function highlightCapture(captureId) {
  state.highlightedCaptureId = captureId;
  renderTrajectoryOnMap();
  renderTimeline();
  $$('.hit-card').forEach((el) => {
    const active = el.dataset.captureId === captureId;
    el.classList.toggle('highlighted', active);
    if (active) el.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  });
}

// ============================================================================
// Trajectory Replay Animation
// ============================================================================
function stopReplay() {
  if (state.replayTimer) {
    clearInterval(state.replayTimer);
    state.replayTimer = null;
  }
  $('#btnReplay').textContent = matchMedia('(prefers-reduced-motion: reduce)').matches ? '查看下一点' : '▶ 轨迹回放';
}

function toggleReplay() {
  if (state.replayTimer) {
    stopReplay();
    return;
  }
  const nodes = state.session?.trajectory?.nodes || [];
  if (!nodes.length) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const index=nodes.findIndex(n=>n.captureId===state.highlightedCaptureId);
    highlightCapture(nodes[(index+1)%nodes.length].captureId);
    $('#btnReplay').textContent='查看下一点';
    return;
  }
  let i = 0;
  $('#btnReplay').textContent = '⏹ 停止回放';
  highlightCapture(nodes[0].captureId);
  state.replayTimer = setInterval(() => {
    i++;
    if (i >= nodes.length) {
      stopReplay();
      return;
    }
    highlightCapture(nodes[i].captureId);
  }, 1300);
}

// ============================================================================
// Inspect Capture Modal & 28-Capture Gallery Modal
// ============================================================================
function openInspectModal(captureId) {
  const hit = state.session?.hits.find((h) => h.imageId === captureId);
  if (!hit) return;
  state.inspectCaptureId = captureId;

  $('#modalTitle').textContent = `${sceneLabel(hit.imageId)} · ${sceneLabel(hit.cameraId)} ${hit.cameraName}`;
  $('#modalSubtitle').textContent = `抓拍时间：${hit.timestamp} ｜ ${sceneLabel(hit.description)} ｜ 辅助线索待人工复核`;
  const inspectPlate = Boolean(plateKey(hit.imageFile)) && !plateState.algoLayer;
  $('#inspectImg').src = inspectPlate ? plateSrc(hit.imageFile) : hit.imageFile;
  $('#inspectImg').title = inspectPlate ? PLATE_NOTE : '';
  $('#inspectBbox').style.display = inspectPlate ? 'none' : '';
  syncInspectLayerToggle(hit);
  $('#inspectScore').textContent = `${hit.score}%`;

  const box = $('#inspectBbox');
  box.style.left = `${(hit.bbox.x * 100).toFixed(2)}%`;
  box.style.top = `${(hit.bbox.y * 100).toFixed(2)}%`;
  box.style.width = `${(hit.bbox.w * 100).toFixed(2)}%`;
  box.style.height = `${(hit.bbox.h * 100).toFixed(2)}%`;
  $('#inspectHeadMask').classList.toggle('hidden', !hit.headMasked);
  $('#inspectBboxTag').textContent = `外观 ${hit.score}%`;

  const bd = hit.breakdown;
  const rows = [
    ['整体外观相似度', bd.deepAppearance],
    [hit.headMasked ? '上衣/躯干主色直方图' : '物品主体色彩直方图', bd.upperColor],
    [hit.headMasked ? '下装/背包配饰结构' : '底部轮毂/局部结构', bd.lowerAccessory],
    ['2×3 空间区块色彩与边缘', bd.spatialStructure],
    ['外观轮廓宽高比例兼容度', bd.aspectCompat]
  ];
  $('#inspectBreakdown').innerHTML = rows
    .map(([label, val]) => `
      <div class="bar-row">
        <div class="bar-label"><span>${label}</span><strong>${val}%</strong></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, val)}%"></div></div>
      </div>
    `)
    .join('');

  $('#inspectNote').value = hit.reviewNote || '';
  $('#btnModalConfirm').classList.toggle('active', hit.reviewStatus === 'confirmed');
  $('#btnModalReject').classList.toggle('active', hit.reviewStatus === 'rejected');
  $('#inspectModal').classList.remove('hidden');
}

function syncInspectLayerToggle(hit) {
  const boxEl = $('#inspectImgBox');
  if (!boxEl) return;
  let bar = document.getElementById('inspectLayerBar');
  if (!plateKey(hit.imageFile)) { if (bar) bar.hidden = true; return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'inspectLayerBar';
    bar.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:12px;opacity:.85';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn btn-ghost btn-xs'; btn.id = 'inspectLayerBtn';
    btn.addEventListener('click', () => {
      plateState.algoLayer = !plateState.algoLayer;
      if (state.inspectCaptureId) openInspectModal(state.inspectCaptureId);
    });
    const note = document.createElement('span'); note.id = 'inspectLayerNote';
    bar.append(btn, note);
    boxEl.after(bar);
  }
  bar.hidden = false;
  $('#inspectLayerBtn').textContent = plateState.algoLayer ? '切回 AI 摄影示意' : '切到算法图层核对框位';
  $('#inspectLayerNote').textContent = plateState.algoLayer
    ? '算法图层：合成像素原帧 + 检出框（检索实际输入）'
    : PLATE_NOTE;
}

function renderGalleryModal() {
  const filter = $('#galleryCamFilter').value;
  const caps = state.bootstrap.captures.filter((c) => filter === 'ALL' || c.cameraId === filter);
  const grid = $('#galleryGrid');
  grid.innerHTML = '';
  for (const cap of caps) {
    const card = document.createElement('div');
    card.className = 'gal-card';
    card.setAttribute('role','button'); card.tabIndex=0;
    card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}});
    card.innerHTML = `
      <img src="${escHtml(plateKey(cap.imageFile) ? plateSrc(cap.imageFile) : './' + cap.imageFile)}" alt="${escHtml(sceneLabel(cap.id))}" loading="lazy"${plateKey(cap.imageFile) ? ` title="${PLATE_NOTE}；点击后框选仍用合成像素原帧"` : ''} />
      <div class="gal-meta">
        <strong>${escHtml(sceneLabel(cap.id))} · ${escHtml(sceneLabel(cap.cameraId))} ${escHtml(cap.cameraName)}</strong>
        <p>${escHtml(cap.timestamp)} · ${escHtml(sceneLabel(cap.description))}</p>
      </div>
    `;
    card.addEventListener('click', () => {
      $('#galleryModal').classList.add('hidden');
      switchTab('framecrop');
      $('#frameSelect').value = cap.id;
      loadFrameForCrop(cap.id);
    });
    grid.appendChild(card);
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tabName));
  $$('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `pane-${tabName}`));
}

// ============================================================================
// Event Bindings
// ============================================================================
function bindEvents() {
  for (const input of $$('#inspectNote,#anonLabelInput,#noteInput')) input.saigAnswer=explainCandidate;
  $$('.tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('#thresholdRange').addEventListener('input', (e) => {
    $('#thresholdVal').textContent = `${e.target.value}%`;
    if(state.session)previewThreshold(state.session);
  });

  $('#categorySelect').addEventListener('change', () => {
    uploadCropper?.render();
    frameCropper?.render();
  });

  $('#btnRunSearch').addEventListener('click', runCustomSearch);
  $('#sortSelect').addEventListener('change', renderHitsList);
  $('#btnReplay').addEventListener('click', toggleReplay);
  $('#enlargeRoute').addEventListener('click',()=>{
    const panel=$('#routeSheet');
    const root=$('#streetMap').parentElement;
    const origin=root.parentNode;
    const after=root.nextSibling;
    // 始终使用同一张地图及事件引用，避免复制 DOM 标识符。
    panel.append(root);
    panel.addEventListener('close',()=>{origin.insertBefore(root,after);},{once:true});
    panel.showModal();
  });
  $('#closeRoute').addEventListener('click',()=>$('#routeSheet').close());
  $('#btnResetMap').addEventListener('click', () => {
    stopReplay();
    state.highlightedCaptureId = null;
    renderTrajectoryOnMap();
    renderTimeline();
    $$('.hit-card').forEach((el) => el.classList.remove('highlighted'));
  });

  // Upload image handler
  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.uploadedDataUrl = reader.result;
      state.uploadCrop = null;
      const img = new Image();
      img.onload = () => {
        state.uploadedImg = img;
        $('#uploadCropStage').classList.remove('hidden');
        uploadCropper?.render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  $('#fileInput').addEventListener('change', (e) => handleFile(e.target.files[0]));
  const dz = $('#uploadDropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    handleFile(e.dataTransfer.files[0]);
  });

  $('#btnResetUploadCrop').addEventListener('click', () => {
    state.uploadCrop = null;
    uploadCropper?.render();
  });

  $('#frameSelect').addEventListener('change', (e) => loadFrameForCrop(e.target.value));
  $('#btnClearFrameCrop').addEventListener('click', () => {
    state.frameCrop = null;
    frameCropper?.render();
  });

  // Modals
  $('#btnCloseInspect').addEventListener('click', () => $('#inspectModal').classList.add('hidden'));
  $('#inspectModal').addEventListener('click', (e) => {
    if (e.target.id === 'inspectModal') $('#inspectModal').classList.add('hidden');
  });
  $('#btnModalConfirm').addEventListener('click', () => submitReview(state.inspectCaptureId, 'confirmed', $('#inspectNote').value));
  $('#btnModalReject').addEventListener('click', () => submitReview(state.inspectCaptureId, 'rejected', $('#inspectNote').value));
  $('#btnModalPending').addEventListener('click', () => submitReview(state.inspectCaptureId, 'pending', $('#inspectNote').value));

  $('#btnOpenGallery').addEventListener('click', () => {
    renderGalleryModal();
    $('#galleryModal').classList.remove('hidden');
  });
  $('#btnCloseGallery').addEventListener('click', () => $('#galleryModal').classList.add('hidden'));
  $('#galleryModal').addEventListener('click', (e) => {
    if (e.target.id === 'galleryModal') $('#galleryModal').classList.add('hidden');
  });
  $('#galleryCamFilter').addEventListener('change', renderGalleryModal);

  // Assist Card & #10 Push Modals
  $('#btnAssistCard')?.addEventListener('click', generateAssistCard);
  $('#qrBtn')?.addEventListener('click', openQrQuickModal);
  $('#btnCloseAssistQr')?.addEventListener('click', () => $('#assistQrModal').classList.add('hidden'));
  $('#assistQrModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'assistQrModal') $('#assistQrModal').classList.add('hidden');
  });
  $('#btnCopyAssistUrl')?.addEventListener('click', async () => {
    const url = $('#assistQrUrl').dataset.target;
    try {
      await navigator.clipboard.writeText(url);
      $('#btnCopyAssistUrl').textContent = '已复制 ✓';
      setTimeout(() => { $('#btnCopyAssistUrl').textContent = '复制链接'; }, 1500);
    } catch {
      alert('浏览器未允许复制，请扫码或打开街面端。');
    }
  });

  $('#btnPushBoard10')?.addEventListener('click', pushToBoard10);
  $('#btnCloseBoard10')?.addEventListener('click', () => $('#board10Modal').classList.add('hidden'));
  $('#board10Modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'board10Modal') $('#board10Modal').classList.add('hidden');
  });

  setInterval(pollSessionSync, 2500);
}

init().catch(() => {
  document.getElementById('pillEngine').textContent = '样例未载入';
  document.getElementById('btnOpenGallery').disabled = true;
  document.getElementById('qrBtn').disabled = true;
  const main = document.querySelector('main.workspace');
  main.replaceChildren();
  const box = document.createElement('section');
  box.className = 'load-error';
  box.setAttribute('role', 'alert');
  const title = document.createElement('h2');
  title.textContent = '未能载入抓拍记录';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn btn-primary';
  retry.textContent = '重新加载';
  retry.onclick = () => location.reload();
  box.append(title, '请检查连接，恢复后再核对关联点。', retry);
  main.append(box);
});

// 只将内置合成样例的统计量用于研判。状态、派遣和处置完全由原有人工操作写入。
async function reviewMetrics(input) {
  const box = document.getElementById('reviewGuide');
  if (!box) return;
  const payload = input && JSON.stringify({syntheticOnly:true,metrics:input});
  if (payload && box.requestBody === payload) return;
  box.requestBody = payload;
  box.hidden = !payload;
  box.replaceChildren();
  if (!payload) return;
  const marker = document.createElement('span');
  const sample=`本次检索　门槛 ${input.threshold}%，保留 ${input.active} 张，覆盖 ${input.cameraCount} 个点位。已核对关联 ${input.confirmed} 张、待核 ${input.pending} 张、排除 ${input.rejected} 张。`;
  marker.textContent = sample+' 正在补充复核建议…';
  box.append(marker);
  try {
    const res = await fetch('./api/ai/judge', {method:'POST', headers:{'Content-Type':'application/json'},
      body:payload, signal:AbortSignal.timeout(12000)});
    const advice = await res.json();
    if (!res.ok || !advice.needs_human_review || advice.auto_executed !== false || !advice.syntheticOnly) throw Error();
    if (!box.contains(marker)) return;
    const label = document.createElement('b');
    label.textContent = advice.model_source==='local-reasoning-engine'?'本次检索　':'检索与 AI 建议　';
    box.replaceChildren(label,document.createTextNode([advice.reasoning,advice.suggested_action].filter(Boolean).join(' ')));
  } catch {
    if (!box.contains(marker)) return;
    box.requestBody = null;
    marker.textContent = sample+' 暂未取得补充建议。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重试';
    retry.onclick = () => reviewMetrics(input);
    box.append(retry);
  }
}

function sceneLabel(value) {
  return String(value??'')
    .replace(/CAM-?(\d+)/gi,'机位 $1')
    .replace(/CAP-?(\d+)/gi,'抓拍 $1')
    .replace(/SEQ-?(\d+)/gi,'序列 $1')
    .replace(/(?:TRK|TRACK)-?(\d+)/gi,'轨迹 $1')
    .replace(/(?:CLUE-07|AST|CARD|ASSIST|SES)-[0-9A-Za-z-]+/g,'本次记录')
    .replace(/(?:IMG|SHOT|FRAME)-?(\d+)/gi,'画面 $1')
    .replace(/no_entry/g,'禁行区').replace(/pedestrian/g,'行人')
    .replace(/non_motor_vehicle/g,'非机动车').replace(/motor_vehicle/g,'机动车')
    .replace(/high_speed_weaving/g,'高速穿行').replace(/(?:non_)?motor_intrusion/g,'进入禁行区')
    .replace(/(\d+)\s*km\/h/gi,'$1 千米/时')
    .replace(/(\d+)\s*m\b/g,'$1 米').replace(/(\d+)\s*s\b/g,'$1 秒')
    .replace(/(\d\d:\d\d:\d\d)\.\d{3}/g,'$1');
}

function auditText(entry) {
  if (entry.action === 'SEARCH_CREATED') {
    return entry.detail?.match(/命中 \d+ 张候选抓拍图/)?.[0] || '完成外观检索，候选点待人工核对';
  }
  if (entry.action === 'ASSIST_CARD_GENERATED') return '已生成协查卡，仅保留人工确认的关联点。';
  if (entry.action === 'PUSH_TO_BOARD_10') return /已实时送达/.test(entry.detail) ? '统一看板已接收合成线索摘要。' : '已在本机保留线索，统一看板尚未回执。';
  return sceneLabel(entry.detail);
}
function messageFor(error){
  const message = String(error?.message || '');
  return /^[\u4e00-\u9fff]/.test(message) && !/(?:[a-z]{3,}|\/|毫秒|引擎)/i.test(message)
    ? message : '连接中断，请刷新核对当前记录后重试。';
}

window.addEventListener('beforeprint',()=>{
  stopReplay();
  if($('#routeSheet').open) $('#routeSheet').close();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') $$('.modal-backdrop:not(.hidden)').at(-1)?.classList.add('hidden');
});

function actionTime(value) {
  if (!Number.isFinite(Date.parse(value))) return '待核对';
  return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(value));
}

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
