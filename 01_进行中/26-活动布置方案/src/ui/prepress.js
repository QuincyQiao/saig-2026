// ④ 印刷出图：方案里的印刷物料 + 标准尺寸表 → 按需勾选、自定义规格、批量传稿、印前预览、低清拦截 → 带出血与裁切线的印刷 PDF（本机生成，不外传）
import { printItems, themes } from '../design.js'
import { designSvg } from '../prepress-design.js'
import { icons } from './icons.js'

const KEYS = ['id', 'name', 'w', 'h', 'bleed', 'safe', 'material', 'process', 'min']
const MINS = [72, 100, 120, 150, 300]
const HEADER = '编号,物料,宽mm,高mm,出血mm,安全mm,材质,工艺,最低DPI,数量'
const clean = r => ({ ...Object.fromEntries(KEYS.map(k => [k, r[k]])), qty: Math.max(1, Math.round(Number(r.qty) || 1)) })
const NAME_RE = /^[\p{Script=Han}a-zA-Z0-9 ·]{1,12}$/u
const MAT_RE = /^[\p{Script=Han}a-zA-Z0-9()（） ·+\-]{1,18}$/u

// 与服务端尺寸表同一口径的前置校验，给出能看懂的提示
export function checkSpec(r) {
  if (!/^HN-\d{2}$/.test(r.id)) return '编号应为 HN-两位数字'
  if (!NAME_RE.test(r.name || '')) return '名称限 1–12 个汉字、字母或数字'
  for (const k of ['material', 'process']) if (!MAT_RE.test(r[k] || '') || /^[+-]/.test(r[k])) return (k === 'material' ? '材质' : '工艺') + '限 1–18 字，不能以 + - 开头'
  for (const k of ['w', 'h']) if (!(r[k] >= 50 && r[k] <= 50000)) return '宽高应在 50–50000 mm'
  for (const k of ['bleed', 'safe']) if (!(r[k] >= 0.1 && r[k] <= 500)) return '出血和安全线应在 0.1–500 mm'
  for (const k of ['w', 'h', 'bleed', 'safe']) if (Math.abs(r[k] * 100 - Math.round(r[k] * 100)) > 1e-6) return '尺寸最多保留两位小数'
  if (Math.max(r.bleed, r.safe) > 0.25 * Math.min(r.w, r.h)) return '出血或安全线过大（不超过短边的 1/4）'
  if (!MINS.includes(r.min)) return '最低分辨率只能选 72 / 100 / 120 / 150 / 300'
  if (!(Number.isSafeInteger(r.qty) && r.qty >= 1)) return '数量须为正整数'
  return ''
}

export function mountPrepress(root, ctx) {
  const { cur, api, toast, esc, saveFile } = ctx
  let state = { customRows: [], selectedIds: [], designAssets: {} }, loaded = false, loading = null
  const checks = new Map() // id -> { assetId, dpi, ok, type, pending }
  const bad = new Set()
  const previews = new Map()
  const pid = () => ctx.projectId || ''
  const assetUrl = id => `./api/t05/projects/${encodeURIComponent(pid())}/assets/${encodeURIComponent(id)}`
  const ctxOf = s => ({ theme: s.theme, title: s.title, kind: s.kind })
  const genPreview = (row, s) => {
    const svg = designSvg(row, themes[s.theme], s.title, s.kind)
    if (!previews.has(svg)) {
      if (previews.size > 80) { for (const u of previews.values()) URL.revokeObjectURL(u); previews.clear() }
      previews.set(svg, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })))
    }
    return previews.get(svg)
  }
  const preview = (row, s) => state.designAssets[row.id] ? assetUrl(state.designAssets[row.id]) : genPreview(row, s)

  // 方案物料 + 已保存的自定义规格（同编号覆盖，新编号追加）
  function rows() {
    const base = printItems(cur()), over = new Map(state.customRows.map(r => [r.id, r]))
    const out = base.map(r => over.has(r.id) ? { ...r, ...over.get(r.id), edited: true } : r)
    for (const r of state.customRows) if (!base.some(b => b.id === r.id)) out.push({ ...r, linked: null, custom: true })
    return out.filter(r=>!pid()||pid()==='default'||r.linked||r.edited||r.custom).sort((a,b)=>a.id.localeCompare(b.id))
  }
  // selectedIds 为空表示全选（与服务端口径一致）；全不选只在本页生效
  let none = false, disposed=false, failed='',dirty=false
  const allSelected = () => !none && !state.selectedIds.length
  const isSel = id => !none && (allSelected() || state.selectedIds.includes(id))
  const selectedRows = () => rows().filter(r => isSel(r.id))

  async function load() {
    if (loading) return loading
    loading = (async () => {
      try {
        await ctx.saveNow?.()
        const st = await api('./api/t05/prepress/state')
        state = { customRows: st.customRows || [], selectedIds: st.selectedIds || [], designAssets: st.designAssets || {} }
      }catch(e){failed=e.message}
      loaded = true; loading = null
      render()

    })()
    return loading
  }
  let saveTimer, saving = Promise.resolve()
  function persist() {
    dirty=true
    clearTimeout(saveTimer)
    saveTimer=setTimeout(()=>flush().catch(e=>toast(e.message)),120)
  }
  function flush() {
    clearTimeout(saveTimer)
    if (!pid()||!ctx.device||!loaded||failed||disposed) return saving
    const body = { customRows: state.customRows.map(clean), selectedIds: state.selectedIds, designAssets: state.designAssets }
    const target=pid()
    dirty=false
    saving=saving.catch(()=>{}).then(()=>{
      if(target!==pid()||disposed)throw Error('项目已切换，请重新核对印刷设置')
      return api('./api/t05/prepress/state',body,15000,false,'PUT')
    }).catch(e=>{dirty=true;throw e})
    return saving
  }
  const spec=(row)=>({row:clean(row),ctx:ctxOf(cur()),assetId:state.designAssets[row.id]})
  const keyOf=row=>JSON.stringify([ctx.flow?.key,ctx.flow?.strict,ctx.flow?.signed?.variantId,spec(row)])
  async function inspect(row){
    if(disposed||!ctx.device)return
    const key=keyOf(row),assetId=state.designAssets[row.id]
    const old=checks.get(row.id)
    if(old?.key===key)return old.promise||old
    const check={assetId,pending:true,key}
    checks.set(row.id,check)
    check.promise=(async()=>{
      try {
        const out=await api('./api/t05/prepress/check',spec(row),10000)
        if(disposed||checks.get(row.id)!==check)return
        checks.set(row.id,{key,assetId,...out.result})
        if(out.result.ok)bad.delete(row.id)
        else bad.add(row.id)
      }catch(e){
        if(!disposed&&checks.get(row.id)===check)checks.set(row.id,{key,assetId,ok:false,error:e.message})
      }
    })()
    return check.promise
  }
  async function requirePass(list){
    await ctx.saveNow?.()
    await ctx.reloadFlow?.()
    await Promise.all(list.map(inspect))
    if(blockLow(list))return false
    if(list.some(r=>!checks.get(r.id)?.ok))throw Error('有物料尚未通过预检，请检查文件及规格')
    if(list.some(r=>checks.get(r.id).needsReview))throw Error('仍有待放行的物料，请由印前负责人复核')
    if(dirty)await flush()
    await saving
    return true
  }
  function resTag(r) {
    const c = checks.get(r.id)
    if(c?.ok&&c.needsReview)return `<button class="btn small" data-release="${esc(r.id)}">复核放行</button>`
    if (!c || c.pending) return '<span class="tag">核验中</span>'
    if (c.error) return `<span class="tag bad">${esc(c.error)}</span>`
    if (c.type === 'svg' || !c.dpi) return c.ok ? '<span class="tag ok">矢量 · 清晰</span>' : '<span class="tag bad">无法核验</span>'
    return c.ok ? `<span class="tag ok">${c.dpi} dpi · 够印</span>` : `<span class="tag bad">${c.dpi} dpi · 低于 ${r.min}</span>`
  }
  function render() {
    if(disposed)return
    if(!ctx.device||location.hostname!=='127.0.0.1'){
      root.innerHTML='<div class="panel device-only"><h2>印前文件仅限本机</h2><p>请在存放设计稿的同一台电脑上，通过 127.0.0.1 打开工作台。此处禁止上传、读取和导出设计稿。</p></div>'
      return
    }
    if (!loaded) { load(); return }
    if(failed){
      root.innerHTML=`<div class="panel device-only"><p>${esc(failed)}</p><button id="pRetry" class="btn">重试</button></div>`
      return
    }
    const s = cur(), list = rows(), nSel = list.filter(r => isSel(r.id)).length
    const pending=list.filter(r=>checks.get(r.id)?.key!==keyOf(r))
    if(pending.length)Promise.all(pending.map(inspect)).then(render)
    const gates=list.filter(r=>checks.get(r.id)?.needsReview).length
    const count=list.filter(r=>checks.get(r.id)?.ok&&!checks.get(r.id)?.needsReview).length
    const gateText=pid()&&pid()!=='default'&&(!ctx.flow?.signed||!ctx.flow?.safety)?(!ctx.flow?.signed?'尚待甲方签收':'尚待现场安全验收'):''
    const x=root.querySelector('.qtable')?.scrollLeft||0,y=root.querySelector('.qtable')?.scrollTop||0
    root.innerHTML = `<div class="panel drop"  id="pDrop">
      <div class="phead"><h2>印刷出图 · ${esc(s.name)}</h2><span class="muted small">仅本机处理 · ${count} / ${list.length} 预检就绪${gates?' · '+gates+' 件待复核':''}${gateText?' · '+gateText:''}</span><span class="grow"></span>
        <button class="btn small" id="pReview">审批设置</button><button class="btn small" id="pAdd">${icons.plus}新增印刷项</button>
        <label class="btn small file">${icons.file}导入尺寸表 CSV<input type="file" id="pCsv" accept=".csv,text/csv" hidden></label>
        <label class="btn small file">${icons.upload}批量传稿<input type="file" id="pMulti" multiple accept="image/png,image/jpeg,.svg,image/svg+xml" hidden></label>
        <button class="btn small primary" id="pBatch" ${nSel&&!gateText ? '' : 'disabled'}>${icons.download}批量打包 ${nSel} 份印刷 PDF</button></div>
      <div class="pbar"><label class="check"><input type="checkbox" id="pAll" ${nSel === list.length ? 'checked' : ''}>全选</label>
        <button class="linkbtn" id="pLinked">仅选方案关联物料</button><span class="muted small">已选 <b class="num">${nSel}</b> / ${list.length} · 文件名带编号（如 HN-01_主背景.png）可拖进来自动配对</span>
        <span class="grow"></span><button class="linkbtn" id="pTpl">下载尺寸表模板</button></div>
      <div class="qtable"><table><thead><tr><th class="ck"></th><th>设计稿</th><th>编号</th><th>名称</th><th class="n">成品尺寸 (mm)</th><th class="n">出血 (mm)</th><th class="n">数量</th><th>材质 / 工艺</th><th>分辨率</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr class="${bad.has(r.id) ? 'bad' : ''} ${isSel(r.id) ? '' : 'off'}">
          <td class="ck"><input type="checkbox" data-sel="${r.id}" ${isSel(r.id) ? 'checked' : ''} aria-label="选择 ${esc(r.id)}"></td>
          <td><button class="thumbbtn" data-pv="${r.id}" title="印前预览"><img class="pthumb" alt="" src="${esc(preview(r, s))}"></button></td><td>${esc(r.id)}</td>
          <td>${esc(r.name)} ${r.linked ? `<span class="tag" title="对应物料 ${esc(r.linked)}">随方案</span>` : ''}${r.custom ? '<span class="tag">自定义</span>' : r.edited ? '<span class="tag">已改规格</span>' : ''}${state.designAssets[r.id] ? '<span class="tag ok">已传稿</span>' : ''}</td>
          <td class="n num">${r.w} × ${r.h}</td><td class="n num">${r.bleed}</td><td class="n num">${r.qty ?? 1}</td><td>${esc(r.material)}<div class="muted small">${esc(r.process)}</div></td><td>${resTag(r)}</td>
          <td><div class="btns nowrap"><button class="btn small" data-edit="${r.id}">${icons.edit}编辑规格</button>
            <label class="btn small file">${icons.upload}${state.designAssets[r.id] ? '换稿' : '传稿'}<input type="file" data-up="${r.id}" accept="image/png,image/jpeg,.svg,image/svg+xml" hidden></label>
            <button class="btn small" data-pdf="${r.id}" ${!gateText&&checks.get(r.id)?.ok&&!checks.get(r.id)?.needsReview?'':'disabled'}>${icons.file}PDF</button></div></td></tr>`).join('')}</tbody></table></div>
      ${list.length?'':'<div class="empty">方案中暂无印刷面，可导入经复核的尺寸表或新增印刷项。</div>'}
      <div class="foot">${pid()==='default'?'未关联物料仅展示标准规格。':'已关联方案的印刷面按规格归类，同名不同尺寸分行。'}生产前请核对成品宽高、材质和出血。预检不通过的稿件须修正，再由印前负责人放行。</div></div>`
    root.querySelector('.qtable').scrollLeft=x;root.querySelector('.qtable').scrollTop=y
  }

  // ---- 规格编辑 ----
  function dlgOf(id, width = 'min(640px,96vw)') {
    let dlg = document.getElementById(id)
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = id; dlg.className = 'dlg'; dlg.style.width = width; document.body.appendChild(dlg) }
    return dlg
  }
  function nextId() {
    const used = new Set(rows().map(r => r.id))
    for (let n = 11; n < 100; n++) { const id = 'HN-' + String(n).padStart(2, '0'); if (!used.has(id)) return id }
    return null
  }
  function editSpec(row, isNew = false) {
    const dlg = dlgOf('specDlg')
    const base = printItems(cur()).find(r => r.id === row.id)
    const f = (k, label, v, extra = '') => `<label>${label}<input data-k="${k}" value="${esc(v ?? '')}" ${extra}></label>`
    dlg.innerHTML = `<div class="dlg-head"><b>${isNew ? '新增印刷项' : '编辑规格'} · ${esc(row.id)}</b><button class="icon-btn" data-x>${icons.close}</button></div>
      <div class="form three">${f('name', '名称', row.name, 'maxlength="12"')}${f('w', '宽 (mm)', row.w, 'type="number" step="0.01" min="50"')}${f('h', '高 (mm)', row.h, 'type="number" step="0.01" min="50"')}
        ${f('bleed', '出血 (mm)', row.bleed, 'type="number" step="0.01" min="0.1"')}${f('safe', '安全线 (mm)', row.safe, 'type="number" step="0.01" min="0.1"')}${f('qty', '数量', row.qty ?? 1, 'type="number" step="1" min="1"')}
        ${f('material', '材质', row.material, 'maxlength="18"')}${f('process', '工艺', row.process, 'maxlength="18"')}
        <label>最低 DPI<select data-k="min">${MINS.map(m => `<option ${m === row.min ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
      <div class="dlg-actions">${!isNew && row.custom ? '<button class="btn small ghost-bad" data-rm>删除此项</button>' : ''}${!isNew && row.edited && base ? '<button class="btn small" data-restore>恢复方案尺寸</button>' : ''}
        <span class="muted small" data-err></span><span class="grow"></span><button class="btn primary" data-ok>保存</button></div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    dlg.querySelector('[data-ok]').onclick = () => {
      const v = k => dlg.querySelector(`[data-k="${k}"]`).value.trim()
      const next = { id: row.id, name: v('name'), w: Number(v('w')), h: Number(v('h')), bleed: Number(v('bleed')), safe: Number(v('safe')), material: v('material'), process: v('process'), min: Number(v('min')), qty: Number(v('qty')) }
      const err = checkSpec(next)
      if (err) { dlg.querySelector('[data-err]').textContent = err; return }
      state.customRows = [...state.customRows.filter(r => r.id !== row.id), next]
      if (!allSelected() && !state.selectedIds.includes(row.id)) state.selectedIds.push(row.id)
      none=false
      dlg.close(); persist(); render()
      if (state.designAssets[row.id]) inspect(next).then(render)
      toast(isNew ? `已新增 ${next.id} ${next.name}` : `${next.id} 规格已更新`)
    }
    dlg.querySelector('[data-rm]')?.addEventListener('click', () => {
      state.customRows = state.customRows.filter(r => r.id !== row.id)
      state.selectedIds = state.selectedIds.filter(id => id !== row.id)
      delete state.designAssets[row.id]; checks.delete(row.id)
      dlg.close(); persist(); render(); toast(`已删除 ${row.id}`)
    })
    dlg.querySelector('[data-restore]')?.addEventListener('click', () => {
      state.customRows = state.customRows.filter(r => r.id !== row.id)
      dlg.close(); persist(); render(); toast(`${row.id} 已恢复为方案尺寸`)
    })
    dlg.showModal()
  }

  // ---- 印前预览：成品（蓝实线）、出血（红虚线）、安全线（绿虚线）与尺寸标尺 ----
  function proof(row) {
    const s = cur(), b = row.bleed, W = row.w + 2 * b, H = row.h + 2 * b
    const pad = Math.max(W, H) * 0.09, k = Math.max(W, H) / 560, fs = 11 * k
    const c = checks.get(row.id)
    const box = (x, y, w, h, col, dash) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke" ${dash ? 'stroke-dasharray="6 4"' : ''}/>`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}" class="proof-svg" role="img" aria-label="印前预览">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#F3F3F0"/>
      <image href="${esc(preview(row, s))}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>
      <path d="M${-pad} ${-pad}h${W + 2 * pad}v${H + 2 * pad}h${-(W + 2 * pad)}z M0 0v${H}h${W}v${-H}z" fill="rgba(251,251,249,.72)" fill-rule="evenodd"/>
      ${box(0, 0, W, H, '#C53929', true)}${box(b, b, row.w, row.h, '#2563EB', false)}${box(b + row.safe, b + row.safe, row.w - 2 * row.safe, row.h - 2 * row.safe, '#1F8A5B', true)}
      <g font-size="${fs}" fill="#3F3F46" font-family="-apple-system,PingFang SC,sans-serif" text-anchor="middle">
        <path d="M${b} ${-pad * 0.45}h${row.w}M${b} ${-pad * 0.6}v${pad * 0.3}M${b + row.w} ${-pad * 0.6}v${pad * 0.3}" stroke="#6B7280" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <text x="${b + row.w / 2}" y="${-pad * 0.58}">${row.w} mm</text>
        <path d="M${-pad * 0.45} ${b}v${row.h}M${-pad * 0.6} ${b}h${pad * 0.3}M${-pad * 0.6} ${b + row.h}h${pad * 0.3}" stroke="#6B7280" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <text transform="translate(${-pad * 0.58} ${b + row.h / 2}) rotate(-90)">${row.h} mm</text></g></svg>`
    const dlg = dlgOf('proofDlg', 'min(900px,96vw)')
    dlg.innerHTML = `<div class="dlg-head"><b>印前预览 · ${esc(row.id)} ${esc(row.name)}</b><button class="icon-btn" data-x>${icons.close}</button></div>
      <div class="proof"><div class="proof-art">${svg}</div><dl class="proof-info">
        <dt>成品尺寸</dt><dd class="num">${row.w} × ${row.h} mm</dd><dt>出血</dt><dd class="num">${b} mm（含出血 ${W} × ${H}）</dd><dt>安全线</dt><dd class="num">内缩 ${row.safe} mm</dd>
        <dt>材质</dt><dd>${esc(row.material)}</dd><dt>工艺</dt><dd>${esc(row.process)}</dd><dt>数量</dt><dd class="num">${row.qty ?? 1}</dd>
        <dt>最低分辨率</dt><dd class="num">${row.min} dpi</dd><dt>当前设计稿</dt><dd>${state.designAssets[row.id] ? (c?.dpi ? `${c.dpi} dpi${c.ok ? '' : '（不够印）'}` : '矢量') : '方案自动生成（矢量）'}</dd>
        <dt>图例</dt><dd class="legend"><span><i class="lg blue"></i>成品裁切线</span><span><i class="lg red"></i>出血边</span><span><i class="lg green"></i>安全线（文字别出界）</span></dd></dl></div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    dlg.showModal()
  }

  // ---- 上传与批量传稿 ----
  async function upload(file, row) {
    const isSvg = /svg/.test(file.type) || /\.svg$/i.test(file.name)
    const blob = new Blob([await file.arrayBuffer()], { type: isSvg ? 'image/svg+xml' : file.type || 'application/octet-stream' })
    if(!ctx.device||location.hostname!=='127.0.0.1')throw Error('仅能在本机处理印前稿')
    const out = await ctx.uploadAsset(blob,pid(),'prepress')
    state.designAssets[row.id] = out.assetId
    await inspect(row)
    return checks.get(row.id)
  }
  async function uploadMany(files) {
    const list = rows(), done = [], skipped = [], low = []
    for (const f of files) {
      const m = f.name.toUpperCase().match(/HN[-_ ]?(\d{1,2})(?!\d)/)
      const id = m ? 'HN-' + m[1].padStart(2, '0') : null
      const row = id && list.find(r => r.id === id)
      if (!row) { skipped.push(f.name); continue }
      try { const c = await upload(f, row); done.push(id); if (c && c.ok === false) low.push(`${id}${c.dpi ? ' ' + c.dpi + ' dpi' : ''}`) } catch (e) { skipped.push(`${f.name}（${e.message}）`) }
      render()
    }
    await flush()
    render()
    const parts = [`已配对 ${done.length} 份`]
    if (low.length) parts.push(`分辨率不够：${low.join('、')}`)
    if (skipped.length) parts.push(`未配对：${skipped.slice(0, 3).join('、')}${skipped.length > 3 ? ' 等' : ''}`)
    toast(parts.join('；'), null, 6000)
  }

  async function download(url, body, fallback) {
    const res = await api(url, body, 120000, true)
    const name = decodeURIComponent(res.headers.get('X-File-Name') || '') || fallback
    const chars = decodeURIComponent(res.headers.get('X-Fallback-Chars') || '')
    saveFile(await res.blob(), name)
    return { name, chars }
  }
  function blockLow(list) {
    const low = list.filter(r => state.designAssets[r.id] && checks.get(r.id)?.ok === false)
    if (!low.length) return false
    for (const r of low) bad.add(r.id)
    render()
    const dlg = dlgOf('lowDlg', 'min(520px,94vw)')
    dlg.innerHTML = `<div class="dlg-head"><b>有 ${low.length} 份设计稿未通过预检，已暂停出片</b><button class="icon-btn" data-x>${icons.close}</button></div>
      <div class="lowlist">${low.map(r => { const c = checks.get(r.id); return `<div><b>${esc(r.id)} ${esc(r.name)}</b><span>${c?.dpi ? `${c.dpi} dpi，最低需要 ${r.min} dpi` : esc(c?.error || '无法核验')}</span></div>` }).join('')}</div>
      <p class="muted small" style="padding:0 18px">请按提示更换设计稿，或取消选中这些物料。</p>
      <div class="dlg-actions"><span class="grow"></span><button class="btn small" data-skip>取消勾选这些行</button><button class="btn small primary" data-x2>去换稿</button></div>`
    dlg.querySelector('[data-x]').onclick = dlg.querySelector('[data-x2]').onclick = () => dlg.close()
    dlg.querySelector('[data-skip]').onclick = () => {
      const ids = new Set(low.map(r => r.id))
      state.selectedIds = rows().filter(r => isSel(r.id) && !ids.has(r.id)).map(r => r.id)
      for (const id of ids) bad.delete(id)
      if (!state.selectedIds.length) { none = true; toast('已全部取消勾选') }
      dlg.close(); persist(); render()
    }
    dlg.showModal()
    return true
  }

  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return
    if(b.id==='pRetry'){failed='';loaded=false;return render()}
    if(b.id==='pReview')return ctx.records.open()
    const s = cur(), list = rows()
    if(b.dataset.release){
      const row=list.find(r=>r.id===b.dataset.release),proof=checks.get(row.id)
      if(!proof?.ok||proof.key!==keyOf(row))return toast('规格已变更，请重新预检')
      if(dirty)await flush()
      await saving
      return ctx.records.manual('release',`${row.id} · ${row.name} · ${row.w} × ${row.h} 毫米 · ${row.material} · 出血 ${row.bleed} 毫米`,async data=>{
        const out=await api('./api/t05/prepress/release',{...spec(row),...data,proofKey:proof.proofKey})
        checks.set(row.id,{...proof,...out.result})
        render()
      })
    }
    if (b.dataset.pv) return proof(list.find(r => r.id === b.dataset.pv))
    if (b.dataset.edit) return editSpec(list.find(r => r.id === b.dataset.edit))
    if (b.id === 'pAdd') {
      const id = nextId(); if (!id) return toast('编号已用完（最多到 HN-99）')
      return editSpec({id,name:'',w:'',h:'',bleed:'',safe:'',material:'',process:'',min:300,qty:'',custom:true},true)
    }
    if (b.id === 'pLinked') {
      const ids = list.filter(r => r.linked).map(r => r.id)
      if (!ids.length) return toast('当前方案里没有关联印刷物料')
      none = false; state.selectedIds = ids.length === list.length ? [] : ids; persist(); render(); return toast(`已选方案关联的 ${ids.length} 项`)
    }
    if (b.id === 'pTpl') {
      const csv = '﻿' + [HEADER, ...list.map(r => [r.id, r.name, r.w, r.h, r.bleed, r.safe, r.material, r.process, r.min, r.qty ?? 1].join(','))].join('\r\n') + '\r\n'
      return saveFile(csv, '印刷尺寸表.csv', 'text/csv')
    }
    if (b.dataset.pdf) {
      const row = list.find(r => r.id === b.dataset.pdf)
      try{if(!await requirePass([row]))return}catch(e){return toast(e.message)}
      b.disabled = true
      try {
        const { name, chars } = await download('./api/t05/prepress/pdf', { row: clean(row), ctx: ctxOf(s), ...(state.designAssets[row.id] ? { assetId: state.designAssets[row.id] } : {}) }, row.id + '.pdf')
        toast('已生成 ' + name + (chars ? `；示例含缺字「${chars}」，仅供校样，请转曲后复检` : ''))
      } catch (err) { toast(err.message) }
      b.disabled = false
    }
    if (b.id === 'pBatch') {
      const sel = selectedRows()
      if (!sel.length) return toast('请先勾选要打包的物料')
      try{if(!await requirePass(sel))return}catch(e){return toast(e.message)}
      b.disabled=true
      try{
        const { name, chars } = await download('./api/t05/prepress/batch', { rows: sel.map(clean), ctx: ctxOf(s), designAssets: state.designAssets }, '印刷文件.zip')
        bad.clear(); render()
        toast(`已打包 ${name}，ZIP 内附生产下单汇总.csv` + (chars ? `；示例含缺字「${chars}」，仅供校样，请转曲后复检` : ''), null, 6000)
      } catch (err) {
        for (const id of err.data?.failedIds || []) bad.add(id)
        render(); toast(err.message, null, 6000)
      }
      b.disabled = false
    }
  })
  root.addEventListener('change', async e => {
    const t = e.target
    if (t.dataset.sel) {
      const ids = rows().filter(r => isSel(r.id)).map(r => r.id)
      none = false
      state.selectedIds = t.checked ? [...new Set([...ids, t.dataset.sel])] : ids.filter(id => id !== t.dataset.sel)
      none = state.selectedIds.length===0
      if (state.selectedIds.length === rows().length) state.selectedIds = []
      persist(); return render()
    }
    if (t.id === 'pAll') { none = !t.checked; state.selectedIds = []; if (t.checked) persist(); return render() }
    if (t.id === 'pCsv') {
      const f = t.files[0]; t.value = ''; if (!f) return
      try {
        const out = await api('./api/t05/prepress/import-csv', { csv: await f.text() })
        const map = new Map(state.customRows.map(r => [r.id, r]))
        for (const r of out.rows) map.set(r.id, { ...r, qty: r.qty ?? 1 })
        state.customRows = [...map.values()]
        persist(); render(); toast(`已导入 ${out.rows.length} 项尺寸`)
      } catch (err) { toast(err.message, null, 6000) }
      return
    }
    if (t.id === 'pMulti') { const files = [...t.files]; t.value = ''; if (files.length) uploadMany(files); return }
    const id = t.dataset.up; if (!id) return
    const f = t.files[0]; t.value = ''; if (!f) return
    const row = rows().find(r => r.id === id)
    try {
      toast(`正在上传 ${id} 设计稿…`)
      const c = await upload(f, row)
      await flush(); render()
      toast(c?.error|| (c?.ok === false ? `${id} 设计稿只有 ${c.dpi ?? '?'} dpi，低于 ${row.min} dpi，请换稿后复核` : `${id} 设计稿已替换并保存`))
    } catch (err) { toast(err.message) }
  })
  // 拖拽多个文件到面板
  root.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); root.querySelector('#pDrop')?.classList.add('over') } })
  root.addEventListener('dragleave', e => { if (e.target.id === 'pDrop') e.target.classList.remove('over') })
  root.addEventListener('drop', e => {
    if (!e.dataTransfer?.files?.length||!ctx.device||location.hostname!=='127.0.0.1')return
    e.preventDefault(); root.querySelector('#pDrop')?.classList.remove('over')
    uploadMany([...e.dataTransfer.files].filter(f => /image\/(png|jpeg|svg)|\.svg$/i.test(f.type || f.name)))
  })
  return {
    render, stale: true,
    async flush(){if(dirty)await flush();return saving},
    destroy() { disposed=true;clearTimeout(saveTimer); for(const u of previews.values())URL.revokeObjectURL(u); for (const id of ['specDlg', 'proofDlg', 'lowDlg']) document.getElementById(id)?.close?.() }
  }
}
