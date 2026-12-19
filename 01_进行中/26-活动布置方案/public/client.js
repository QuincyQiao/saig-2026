// 客户手机端：只看效果图、平面图、总价与分类占比；可点标签或写一句提修改，也可一键确认。与设计师工作台实时同步。
(function () {
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const preview=qs.get('preview')==='1'||window.top!==window
  const headers = qs.get('k') ? { 'X-Client-Token': qs.get('k') } : {};
  let projectId, original, selected, receipt, signing, revision = 0;
  let id = qs.get('id') || 'P26-001';
  let data = null, view = 'render', es = null;
  const picked = new Set();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c) => '¥' + (Number(c || 0) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let tt;
  function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 3000); }
  const img = (src) => (!src ? '' : src.startsWith('data:') ? src : src.startsWith('./') ? src : '');

  function paintShot() {
    if (!data) return;
    const src = img(view === 'map' ? data.mapImage : data.renderImage);
    $('shot').style.opacity = src ? 1 : 0;
    if (src) $('shot').src = src;
    $('wait').hidden = Boolean(src);
    $('wm').hidden = false;
    $('wm').textContent = view === 'map' ? '平面示意 · 尺寸以复尺为准' : (data.watermark || '效果图示意 · AI 生成合成');
    for (const b of $('viewSeg').children) b.classList.toggle('on', b.dataset.v === view);
  }
  function brand(info) {
    const rawName = (info.brandName || '').trim();
    $('companyName').textContent = (!rawName || rawName === '蜂鸟创意 · 活动工程四步一体机') ? '蜂鸟活动' : rawName;
    const col = (info.accentColor || '').trim();
    if (col && col.toLowerCase() !== '#2563eb') document.documentElement.style.setProperty('--accent', col);
    $('logo').hidden = false;
    document.querySelector('.brand svg').style.display = 'none';
    $('logo').src=info.logoDataUrl||'./img/brand-logo.png';
    $('contact').hidden = !info.contactPhone;
    $('contact').textContent = info.contactPhone;
    if (info.contactPhone) $('contact').href = 'tel:' + info.contactPhone.replace(/[^\d+]/g,'');
  }
  function showReceipt(r) {
    receipt = r;
    $('receipt').hidden = !r;
    if (!r) return;
    if(r.variantId)selected=r.variantId;
    $('signedVersion').textContent = ['第 ' + r.proposalVersion + ' 版', r.variantName, money(r.totalCents)].filter(Boolean).join(' · ');
    $('signer').textContent = r.company + '　' + r.signerName;
    $('signedAt').textContent = new Date(r.signedAt).toLocaleString('zh-CN');
    $('digest').textContent = r.sha256;
  }
  function paint(base) {
    original = base;
    const variants = base.variants || [];
    const v = variants.find(v => v.id === selected) || variants.find(v => v.name === base.variantName) || variants[0];
    selected = v?.id;
    const p = v ? { ...base, ...v, id: base.id, variantName: v.name } : base;
    $('options').hidden = variants.length < 2;
    $('options').innerHTML = variants.map(opt =>
      '<button data-id="' + esc(opt.id) + '" aria-pressed="' + (opt.id === selected) + '">' + esc(opt.name) +
      '<small>' + esc(opt.totalFormatted) + '</small></button>').join('');
    data = p; id = p.id;
    const pill = $('statusPill');
    pill.textContent = `第 ${p.version} 版 · ${p.statusLabel}`;
    pill.className = 'pill' + (p.status === 'approved' ? ' ok' : p.status === 'change_requested' ? ' change' : '');
    $('title').textContent = p.title;
    $('meta').textContent = [p.venue, p.w&&p.d?`${p.w}×${p.d} 米`:'尺寸待复尺', p.people?`${p.people} 人`:'人数待确认', p.kind, p.variantName, p.themeName && p.themeName + '配色', p.lighting].filter(Boolean).join(' · ');
    $('total').textContent = p.totalFormatted || money(p.totalCents);
    $('budgetNote').textContent = p.budgetNote || '';
    $('budgetNote').className = 'note' + (/超/.test(p.budgetNote || '') ? ' over' : '');
    $('cats').innerHTML = (p.categories || []).map((c) => `<div class="cat"><span>${esc(c.name)}</span><i style="width:${Math.max(2, c.percent)}%"></i><span>${c.percent}%</span></div>`).join('');
    $('concept').textContent = p.concept || '';
    $('highlights').innerHTML = (p.highlights || []).map((h) => `<span class="chip">${esc(h)}</span>`).join('');
    $('sched').innerHTML = (p.schedule || []).map((s) => `<li><b>${esc(s.time)}</b><span>${esc(s.action)}</span></li>`).join('');
    $('tags').innerHTML = (p.quickTags || []).map((t) => `<button class="chip ${picked.has(t.text) ? 'on' : ''}" data-text="${esc(t.text)}">${esc(t.label)}</button>`).join('');
    $('hist').innerHTML = (p.feedbackHistory || []).slice(-4).reverse().map((h) => `<div>${esc(new Date(h.at).toLocaleTimeString('zh-CN', { hour12: false }))}　${esc(h.action === 'approve' ? '已确认第 ' + h.version + ' 版' : h.mergedText || h.comment || '')}</div>`).join('');
    const signed = receipt?.proposalVersion === p.version;
    $('okBtn').disabled = preview||signed||!qs.get('k')&&!data?.totalCents;
    $('sendBtn').disabled=preview
    $('comment').disabled=preview
    $('viewOnly').hidden=!preview
    $('viewOnly').textContent='手机预览 · 请由甲方本人打开专属链接签收'
    if(signed)for(const el of $('options').querySelectorAll('button'))el.disabled=el.dataset.id!==receipt.variantId
    $('okBtn').textContent = signed ? '本版已签收' : '确认这版方案';
    paintShot();
  }
  async function load() {
    const turn = ++revision;
    try {
      const r = await fetch(`./api/proposals/${encodeURIComponent(id)}/client`, { headers });
      const j = await r.json();
      if (!r.ok||!j.proposal) throw new Error(j.error || '加载失败');
      if (turn !== revision) return;
      projectId = j.projectId;
      brand(j.brand || {});
      showReceipt(j.latestSignoff);
      paint(j.proposal)
      return true
    } catch (e) {
      if(turn!==revision)return false
      data=null;es?.close()
      $('statusPill').textContent='暂不可用';$('wait').hidden=false
      $('wait').textContent=e.message||'请向设计方索取最新链接'
      $('shot').removeAttribute('src');$('title').textContent='无法查看本版方案'
      for(const el of document.querySelectorAll('.card,#options,#viewSeg,#meta,#wm'))el.hidden=true
      return false
    }
  }
  function listen() {
    if (!window.EventSource) return setInterval(load, 5000);
    es = new EventSource(`./api/proposals/${encodeURIComponent(id)}/events${qs.get('k')?'?k='+encodeURIComponent(qs.get('k')):''}`);
    es.addEventListener('proposal_updated', (e) => {
      const d = JSON.parse(e.data);
      const bumped = data && d.version > data.version;
      ++revision;
      if(bumped)showReceipt(null);
      paint(d.clientView);
      if (bumped) toast(`设计师发来了第 ${d.version} 版`);
    });
    es.addEventListener('client_feedback', load);
    es.addEventListener('client_approved', load);
    es.addEventListener('client_signed', load);
    es.addEventListener('open', load);
  }
  async function post(route, body) {
    const r = await fetch('./api/' + route, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || '提交失败');
    return j;
  }
  const send = body => post('proposals/' + encodeURIComponent(id) + '/feedback', body);
  const current = () => ({ proposalVersion: data.version, variantId: selected, updatedAt: data.updatedAt });
  $('options').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (button) { selected = button.dataset.id; paint(original); }
  });
  $('viewSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { view = b.dataset.v; paintShot(); } });
  $('tags').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const t = b.dataset.text; picked.has(t) ? picked.delete(t) : picked.add(t); b.classList.toggle('on');
  });
  $('sendBtn').addEventListener('click', async () => {
    if (!data) return;
    const comment = $('comment').value.trim();
    if (!picked.size && !comment) return toast('点一个标签或写一句想改的地方');
    $('sendBtn').disabled = true;
    try { await send({ ...current(), action: 'request_change', tags: [...picked], comment }); picked.clear(); $('comment').value = ''; await load(); toast('已发给设计师，改好会自动刷新'); } catch (e) { toast(e.message); }
    $('sendBtn').disabled = false;
  });
  $('okBtn').addEventListener('click', () => {
    if (!data || !projectId || preview) return;
    $('signConfirm').checked=false
    signing = { ...current(), proposalId: id, totalCents: data.totalCents };
    $('signSummary').textContent = [data.title, data.variantName, '第 ' + data.version + ' 版', money(data.totalCents)].filter(Boolean).join(' · ');
    $('signError').textContent = '';
    $('signature').showModal();
  });
  $('cancel').onclick = () => $('signature').close();
  $('signForm').onsubmit = async event => {
    event.preventDefault();
    if ($('sign').disabled||preview||!$('signConfirm').checked) return;
    const fields = Object.fromEntries(new FormData(event.target));
    if (!fields.signerName.trim() || !fields.company.trim()) {
      $('signError').textContent = '请填写签署人及公司名称';
      return;
    }
    $('sign').disabled = true;
    $('cancel').disabled = true;
    try {
      const { signoff } = await post('projects/' + encodeURIComponent(projectId) + '/client-signoff', { ...fields, ...signing,confirmed:true });
      showReceipt(signoff);
      $('signature').close();
      $('signForm').reset();
      try { await send({ ...signing, action: 'approve' }); }
      catch { toast('回执已保存，方案状态同步失败，请联系设计师'); }
      await load();
      $('receipt').scrollIntoView({ block: 'center' });
    } catch (error) { $('signError').textContent = error.message; await load(); }
    finally { $('sign').disabled = false; $('cancel').disabled = false; }
  };
  load().then(ok=>{if(ok)listen()});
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
