// ③ 施工打卡：派发师傅打卡码 → 师傅手机扫码逐点拍照 → 桌面实时回传进度，自动对照效果图标出 已装好 / 缺项 / 与效果图不符
import { checkPoints } from '../design.js'
import { pointThumb, demoSitePhoto, toAnalysisPng, board } from '../draw.js'
import { icons } from './icons.js'

const STATUS = { done: ['已装好', 'ok'], missing: ['缺项', 'warn'], mismatch: ['与效果图不符', 'bad'], todo: ['待安装', ''] }
const when = at => at ? new Date(at).toLocaleString('zh-CN', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''

function latestOf(records, s) {
  const m = new Map()
  for (const r of records) if ((!r.variant || r.variant === s.id) && !m.has(r.pointId)) m.set(r.pointId, r)
  return m
}
export function crewProgress(records, s) {
  const pts = checkPoints(s), last = latestOf(records || [], s)
  return { done: pts.filter(p => last.get(p.id)?.status === 'done').length, total: pts.length }
}
// 师傅手机端一打卡，服务端推 checkin_updated；返回关闭函数，切换项目时断开
export function watchCheckins(projectId, onEvent) {
  if (typeof EventSource === 'undefined' || !projectId) return () => {}
  const es = new EventSource('./api/t05/checkins/events?project=' + encodeURIComponent(projectId))
  es.addEventListener('checkin_updated', e => { let d = {}; try { d = JSON.parse(e.data) } catch {} onEvent(d) })
  return () => es.close()
}

export function mountCheckin(root, ctx) {
  const { cur, api, toast, esc, saveFile } = ctx
  let records = [], sel = null, photo = null, result = null, loaded = false, loading = null
  const thumbs = new Map()
  const thumb = (s, p, w = 160, h = 120) => {
    const k = [s.theme, p.type, p.qty, p.length, p.width, p.depth, p.name, s.title, w].join('|')
    if (!thumbs.has(k)) thumbs.set(k, pointThumb(s, p, w, h).toDataURL('image/jpeg', 0.85))
    return thumbs.get(k)
  }
  let operator='',turn=0
  const valid=r=>(!ctx.flow?.key||r.revisionKey===ctx.flow.key)&&(!official()||r.realPhoto)
  const latest = () => latestOf(records.filter(valid), cur())
  const official = () => Boolean(ctx.isOfficial?.())
  const imgOf = r => r?.photoUrl || r?.photo || ''
  async function load() {
    if (loading) return loading
    const pid=ctx.projectId,n=++turn
    loading = (async () => {
      try {
        await ctx.saveNow?.()
        const r=await api('./api/t05/checkins')
        if(pid!==ctx.projectId||turn!==n)return
        await ctx.reloadFlow?.()
        records=r.records||[];ctx.onCheckins?.(records)
      }catch(e){toast(e.message)}
      loaded = true; loading = null
      if (root.isConnected !== false && document.getElementById('view-checkin')?.classList.contains('on')) render()
    })()
    return loading
  }

  function historyHtml(s, p) {
    const list = records.filter(r => valid(r)&&r.pointId === p.id && (!r.variant || r.variant === s.id)).slice(0, 8)
    if (!list.length) return '<div class="empty small">这个点位还没有打卡记录</div>'
    return list.map(r => {
      const [lab, cls] = STATUS[r.status] || STATUS.todo, src = imgOf(r)
      const who = [r.operatorName, when(r.at), r.overridden ? '已人工改判' : r.realPhoto ? '师傅手机' : ''].filter(Boolean).join(' · ')
      return `<div class="rec" data-rec="${esc(r.id)}">
        ${src ? `<button class="rec-img" data-view="${esc(r.id)}" title="查看大图"><img alt="" src="${esc(src)}"></button>` : '<div class="rec-img ph"></div>'}
        <div class="rec-main"><div><span class="tag ${cls}">${lab}</span> <span class="muted small">${esc(who)}</span></div>
          ${r.note ? `<div class="small">施工备注：${esc(r.note)}</div>` : ''}${r.remark ? `<div class="small warnline">整改意见：${esc(r.remark)}</div>` : ''}
          <div class="rec-acts"><input class="remark" data-remark="${esc(r.id)}" maxlength="200" placeholder="整改意见（可选）">
            <select data-over="${esc(r.id)}" aria-label="改判"><option value="">改判为…</option>${['done', 'missing', 'mismatch'].filter(k => k !== r.status).map(k => `<option value="${k}">${STATUS[k][0]}</option>`).join('')}</select>
            <button class="btn small ghost-bad" data-delrec="${esc(r.id)}">${icons.trash}删除</button></div></div></div>`
    }).join('')
  }

  function render() {
    if (!loaded) { load(); return }
    const s = cur(), pts = checkPoints(s), last = latest()
    if (!sel || !pts.some(p => p.id === sel)) sel = pts[0]?.id || null
    const count = { done: 0, missing: 0, mismatch: 0, todo: 0 }
    for (const p of pts) count[last.get(p.id)?.status || 'todo']++
    const n = pts.length || 1, pct = k => (count[k] / n * 100).toFixed(1) + '%'
    const p = s.pt.find(x => x.id === sel)
    root.innerHTML = `
      <div class="panel">
        <div class="phead"><h2>施工打卡 · ${esc(s.name)}</h2><span class="muted small">现场照片仅限项目内部使用</span><span class="grow"></span>
          <button class="btn small primary" id="cDispatch">${icons.qr}派发师傅打卡码</button>
          <button class="btn small" id="cLabels">${icons.label}打印点位标贴</button>
          <button class="btn small" id="cSafety" ${ctx.flow?.safety?'disabled':''}>${ctx.flow?.safety?'已验收':'安全验收'}</button>
          <button class="btn small" id="cTable">${icons.print}现场进度表</button>
          ${official() ? '' : '<button class="btn small" id="cReset">清空打卡</button>'}</div>
        <div class="progress"><div class="bar-track"><i style="width:${pct('done')};background:var(--accent)"></i><i style="width:${pct('mismatch')};background:var(--bad)"></i><i style="width:${pct('missing')};background:var(--warn)"></i></div>
          <div class="counts"><span>已装好 <b class="num">${count.done}</b></span><span>不符 <b class="num">${count.mismatch}</b></span><span>缺项 <b class="num">${count.missing}</b></span><span>待安装 <b class="num">${count.todo}</b></span><span>共 <b class="num">${pts.length}</b></span></div></div>
        <div class="plist">${pts.map(q => {
          const r = last.get(q.id), [lab, cls] = STATUS[r?.status || 'todo'], sp = s.pt.find(x => x.id === q.id)
          return `<div class="pt ${q.id === sel ? 'sel' : ''}" data-id="${q.id}"><img alt="" src="${imgOf(r) || thumb(s, sp)}"><div class="meta"><b>${esc(q.id)} ${esc(q.name)}</b><div>${q.qty} ${esc(q.unit)} · ${esc(r ? [r.operatorName, r.detail].filter(Boolean).join(' · ') : q.size)}</div></div><span class="tag ${cls}">${lab}</span></div>`
        }).join('') || '<div class="empty">方案里还没有点位</div>'}</div>
      </div>
      <div class="panel">${p ? `
        <div class="flow">
          <div class="stepbox"><div class="h"><span class="n">1</span>选点位</div><div><b>${esc(p.id)} ${esc(p.name)}</b> <span class="muted">× ${p.qty} · ${p.length}×${p.width}×${p.depth} 米 · 坐标 ${p.x}, ${p.y}</span></div></div>
          <div class="stepbox"><div class="h"><span class="n">2</span>拍现场照</div>
            <div class="btns"><label class="btn small primary file">${icons.camera}拍照 / 上传<input type="file" id="cFile" accept="image/*" capture="environment" hidden></label></div>
            ${official() ? '' : '<details class="sample-pictures"><summary>比对样例 · 不计入正式验收</summary><div class="btns"><button class="btn small" data-demo="ok">匹配现场照</button><button class="btn small" data-demo="missing">缺件少装照</button><button class="btn small" data-demo="mismatch">颜色样式不符照</button></div></details>'}
            <div class="pair"><figure><img alt="" src="${thumb(s, p, 320, 240)}"><figcaption>效果图参考</figcaption></figure>
              <figure>${photo ? `<img alt="" src="${photo.url}">` : '<div class="ph">还没有照片</div>'}<figcaption>现场照</figcaption></figure></div></div>
          <div class="stepbox"><div class="h"><span class="n">3</span>提交</div>
            <label class="crew-operator">打卡人 <input id="cOperator" placeholder="填写实际施工人" maxlength="60" value="${esc(operator)}"></label>
            <button class="btn primary" id="cSubmit" ${photo ? '' : 'disabled'}>${icons.check}提交打卡</button>
            ${result ? `<div class="result ${result.status}"><b>${esc(result.label)}</b>　${esc(result.detail)}
              <div class="btns"><span class="muted small">现场复核</span>${['done','missing','mismatch'].filter(k=>k!==result.status).map(k=>`<button class="btn small" data-over="${k}">${STATUS[k][0]}</button>`).join('')}</div></div>` : ''}
          </div>
          <div class="stepbox"><div class="h">${icons.camera}现场记录</div>${historyHtml(s, p)}</div>
        </div>` : '<div class="empty">请先在左侧选一个点位</div>'}
      </div>`
  }

  async function submit() {
    const s = cur(), p = s.pt.find(x => x.id === sel)
    if (!p || !photo) return
    const ref = pointThumb(s, p, 320, 240)
    const btn = root.querySelector('#cSubmit'); btn.disabled = true
    try {
      await ctx.saveNow?.()
      if(official()&&!operator.trim())throw Error('请填写现场打卡人')
      if(!photo.requestId)photo.requestId=crypto.randomUUID()
      const out = await api('./api/t05/checkins', {
        revisionKey:ctx.flow?.key,realPhoto:!photo.sample,operatorName:operator,idempotencyKey:photo.requestId,
        variant: s.id, pointId: p.id, pointName: p.name,
        photo160: toAnalysisPng(photo.canvas), ref160: toAnalysisPng(ref),
        photo: photo.canvas.toDataURL('image/jpeg', 0.7)
      }, 30000)
      if (!records.some(r => r.id === out.record.id)) records.unshift(out.record)
      ctx.onCheckins?.(records)
      result = out.record; photo = null
      const pts = checkPoints(s), last = latest(), next = pts.find(q => !last.has(q.id))
      toast(`${p.name}：${out.record.label}` + (next ? '，已切到下一个待安装点位' : ''))
      render()
      if (next && out.record.status === 'done') { sel = next.id; result = null; setTimeout(render, 900) }
    } catch (err) { toast(err.message); btn.disabled = false }
  }

  // ---- 派发师傅打卡码 ----
  let crewHref = ''
  function dlgOf(id, width = 'min(720px,96vw)') {
    let dlg = document.getElementById(id)
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = id; dlg.className = 'dlg'; dlg.style.width = width; document.body.appendChild(dlg) }
    return dlg
  }
  async function crewLink(rotate = false) {
    await ctx.saveNow?.()
    const keys = await ctx.shareTokens?.(rotate)
    if (!keys?.crewPath) throw Error('请先连接服务后再派发')
    crewHref = await (ctx.shareHref ? ctx.shareHref(keys.crewPath) : new URL(keys.crewPath, location.href).href)
    return crewHref
  }
  async function dispatch() {
    const dlg = dlgOf('crewDlg')
    dlg.innerHTML = `<div class="dlg-head"><b>派发师傅打卡码</b><button class="icon-btn" data-x>${icons.close}</button></div><div class="empty">正在生成专属链接…</div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    if (!dlg.open) dlg.showModal()
    try { await crewLink() } catch (e) { dlg.querySelector('.empty').textContent = e.message; return }
    const paint = () => {
      const s = cur(), pts = checkPoints(s)
      dlg.innerHTML = `<div class="dlg-head"><b>派发师傅打卡码 · ${esc(s.title)}</b><button class="icon-btn" data-x>${icons.close}</button></div>
        <div class="seg small crew-seg"><button data-tab="qr" class="on">二维码</button><button data-tab="phone">手机预览</button></div>
        <div class="share-qr" data-pane="qr"><div class="qr">${window.SAIG_QR_SVG ? window.SAIG_QR_SVG(crewHref, { border: 2 }) : ''}</div>
          <div class="share-side"><div class="field"><input readonly value="${esc(crewHref)}" aria-label="师傅打卡链接"><button class="btn small" data-copy>${icons.copy}复制</button></div>
            <p class="muted">师傅用手机扫码即可打开本项目 ${pts.length} 个点位，逐点拍照提交，这里实时更新进度。不用装 App，也不用登录。</p>
            <div class="btns"><button class="btn small primary" data-labels>${icons.label}打印点位标贴</button><button class="btn small" data-rotate>${icons.refresh}重置链接</button></div>
            <p class="muted small">重置后旧码立即失效，客户链接也会同步更新。</p></div></div>
        <div class="share-phone" data-pane="phone" hidden><iframe title="师傅手机预览" src="${esc(crewHref)}"></iframe></div>`
      dlg.querySelector('[data-x]').onclick = () => dlg.close()
      dlg.querySelector('.crew-seg').onclick = e => {
        const b = e.target.closest('button'); if (!b) return
        for (const x of b.parentNode.children) x.classList.toggle('on', x === b)
        for (const pane of dlg.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== b.dataset.tab
      }
      dlg.querySelector('[data-copy]').onclick = () => navigator.clipboard?.writeText(crewHref).then(() => toast('链接已复制，可直接发到施工群'), () => toast('请手动复制链接'))
      dlg.querySelector('[data-labels]').onclick = () => printLabels()
      dlg.querySelector('[data-rotate]').onclick = async e => {
        const b = e.currentTarget
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.lastChild.textContent = '确认重置'; return }
        try { await crewLink(true); paint(); toast('已换新打卡码，旧码失效') } catch (err) { toast(err.message) }
      }
    }
    paint()
  }

  // ---- 打印点位标贴：编号、名称、尺寸、坐标 + 二维码，师傅扫标贴直达对应点位 ----
  async function printLabels() {
    const s = cur(), pts = s.pt
    if (!pts.length) return toast('方案里还没有点位')
    try { if (!crewHref) await crewLink() } catch (e) { return toast(e.message) }
    const base = new URL(crewHref)
    const href = id => { const q = new URLSearchParams(base.search); const u = new URL(base.href); u.search = '?' + new URLSearchParams([['point', id], ...q]).toString(); return u.href }
    const qr = t => window.SAIG_QR_SVG ? window.SAIG_QR_SVG(t, { border: 1 }) : ''
    const labels = pts.map(p => `<div class="lb"><div class="q">${qr(href(p.id))}</div><div class="t"><div class="id">${esc(p.id)}</div><div class="nm">${esc(p.name)}${p.qty > 1 ? ' × ' + p.qty : ''}</div>
      <div class="sz">长 ${p.length} · 高 ${p.width} · 深 ${p.depth} 米</div><div class="sz">坐标 X ${p.x} / Y ${p.y} 米</div><div class="ev">${esc(s.title)} · ${esc(s.name)}</div></div></div>`).join('')
    const w = window.open('', '_blank'); if (!w) return toast('浏览器拦截了打印窗口，请允许弹出窗口')
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(s.title)} 点位标贴</title><style>
      @page{size:A4;margin:10mm}body{margin:0;font:12px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#18181B}
      h1{font-size:14px;margin:0 0 8px}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6mm}
      .lb{display:flex;gap:4mm;border:1px dashed #9CA3AF;border-radius:3mm;padding:4mm;break-inside:avoid;font-variant-numeric:tabular-nums}
      .q{width:30mm;height:30mm;flex:none}.q svg{width:100%;height:100%}.id{font-size:22px;font-weight:700;color:#1F5C4E}.nm{font-size:14px;font-weight:600;margin:1mm 0}
      .sz{color:#3F3F46}.ev{color:#6B7280;margin-top:1mm}</style><h1>${esc(s.title)} · 施工点位标贴（共 ${pts.length} 张，贴在对应物料上，师傅扫码直达该点位）</h1><div class="grid">${labels}</div>`)
    w.document.close(); setTimeout(() => w.print(), 300)
  }

  function tableHtml() {
    const s = cur(), last = latest()
    const rows = checkPoints(s).map(q => { const r = last.get(q.id); return [q.id, q.name, `${q.qty} ${q.unit}`, STATUS[r?.status || 'todo'][0], r?.operatorName || '', [r?.detail, r?.note, r?.remark && '整改：' + r.remark].filter(Boolean).join('；'), r ? new Date(r.at).toLocaleString('zh-CN', { hour12: false }) : ''] })
    return { rows, html: `<table><thead><tr><th>编号</th><th>点位</th><th>数量</th><th>状态</th><th>师傅</th><th>说明</th><th>打卡时间</th></tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` }
  }
  function openTable() {
    const s = cur(), { rows, html } = tableHtml()
    const dlg = dlgOf('progressDlg', 'min(960px,96vw)')
    dlg.innerHTML = `<div class="dlg-head"><b>现场进度表 · ${esc(s.title)} ${esc(s.name)}</b><button class="icon-btn" data-x>${icons.close}</button></div><div class="printable">${html}<p class="muted small">现场照片仅限项目内部使用</p></div>
      <div class="dlg-actions"><span class="grow"></span><button class="btn small" data-csv>${icons.download}导出表格</button><button class="btn small primary" data-print>${icons.print}打印</button></div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    dlg.querySelector('[data-csv]').onclick = () => saveFile('﻿' + [['编号', '点位', '数量', '状态', '师傅', '说明', '打卡时间'], ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), `${s.title}_现场进度表.csv`, 'text/csv')
    dlg.querySelector('[data-print]').onclick = () => {
      const w = window.open('', '_blank'); if (!w) return toast('浏览器拦截了打印窗口')
      w.document.write(`<!doctype html><meta charset="utf-8"><title>现场进度表</title><style>body{font:13px -apple-system,"PingFang SC",sans-serif;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 8px;text-align:left}</style><h3>${esc(s.title)} · 现场进度表</h3>${html}<p>现场照片仅限项目内部使用</p>`)
      w.document.close(); setTimeout(() => w.print(), 200)
    }
    dlg.showModal()
  }
  function viewPhoto(id) {
    const r = records.find(x => x.id === id); if (!r) return
    const dlg = dlgOf('photoDlg', 'min(1100px,96vw)')
    const [lab, cls] = STATUS[r.status] || STATUS.todo
    dlg.innerHTML = `<div class="dlg-head"><b>${esc(r.pointId)} ${esc(r.pointName || '')} · 现场实拍</b><button class="icon-btn" data-x>${icons.close}</button></div>
      <div class="photo-big"><img alt="" src="${esc(imgOf(r))}"></div>
      <div class="dlg-actions"><span class="tag ${cls}">${lab}</span><span class="muted small">${esc([r.operatorName, when(r.at), r.detail].filter(Boolean).join(' · '))}</span>
        ${r.note ? `<span class="small">备注：${esc(r.note)}</span>` : ''}${r.remark ? `<span class="small warnline">整改：${esc(r.remark)}</span>` : ''}</div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    dlg.showModal()
  }

  async function override(id, status) {
    const remark = root.querySelector(`[data-remark="${CSS.escape(id)}"]`)?.value.trim() || ''
    const amend=async(data={})=>{
      const out = await api(`./api/t05/checkins/${encodeURIComponent(id)}/override`, { status, remark:data.note||remark,operator:data.operator,confirmed:data.confirmed })
      const r = records.find(x => x.id === id); if (r) Object.assign(r, out.record)
      if (result?.id === id) Object.assign(result, out.record)
      ctx.onCheckins?.(records)
      toast('已改判为：' + out.record.label + (remark ? '，整改意见已同步到师傅手机' : '')); render()
    }
    if(status==='done'&&official())return ctx.records.manual('correction','请确认整改完成，补充本次现场复核的依据。',amend)
    try{await amend()}catch(err){toast(err.message);render()}
  }
  async function remove(b) {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.lastChild.textContent = '确认删除'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.lastChild.textContent = '删除' } }, 4000); return }
    const id = b.dataset.delrec
    b.disabled = true
    try {
      await api(`./api/t05/checkins/${encodeURIComponent(id)}`, undefined, 15000, false, 'DELETE')
      records = records.filter(r => r.id !== id)
      if (result?.id === id) result = null
      ctx.onCheckins?.(records)
      toast('已删除这条打卡'); render()
    } catch (err) { toast(err.message); b.disabled = false }
  }

  root.addEventListener('input',e=>{if(e.target.id==='cOperator')operator=e.target.value})
  root.addEventListener('click', async e => {
    const row = e.target.closest('.pt'); if (row) { sel = row.dataset.id; photo = null; result = null; return render() }
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.demo) {
      const s = cur(), p = s.pt.find(x => x.id === sel)
      const c = demoSitePhoto(s, p, b.dataset.demo)
      photo = { sample:true,canvas: c, url: c.toDataURL('image/jpeg', 0.85) }; result = null; return render()
    }
    if(b.dataset.over&&result)return override(result.id,b.dataset.over)
    if (b.dataset.view) return viewPhoto(b.dataset.view)
    if (b.dataset.delrec) return remove(b)
    if (b.id === 'cSafety')return ctx.records.check('safety')
    if (b.id === 'cSubmit') return submit()
    if (b.id === 'cDispatch') return dispatch()
    if (b.id === 'cLabels') return printLabels()
    if (b.id === 'cTable') return openTable()
    if (b.id === 'cReset') {
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = '确认清空'; return }
      try{
        await api('./api/t05/checkins/reset', {})
        records=[];result=null;ctx.onCheckins?.(records);toast('已清空打卡记录')
      }catch(err){toast(err.message)}
      render()
    }
  })
  root.addEventListener('change', async e => {
    if (e.target.dataset.over) { if (e.target.value) override(e.target.dataset.over, e.target.value); return }
    if (e.target.id !== 'cFile') return
    const f = e.target.files[0]; if (!f) return
    const url = URL.createObjectURL(f)
    try {
      const img = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = url })
      const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = board(img.width * k, img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      photo = { canvas: c, url: c.toDataURL('image/jpeg', 0.85) }; result = null; render()
    } catch { toast('照片读取失败，请换一张') } finally { URL.revokeObjectURL(url) }
  })
  return {
    render, stale: true, dispatch,
    reload: async () => { loaded = false; loading = null; await load() },
    destroy() { turn++;for (const id of ['crewDlg', 'photoDlg', 'progressDlg']) document.getElementById(id)?.close?.() }
  }
}
