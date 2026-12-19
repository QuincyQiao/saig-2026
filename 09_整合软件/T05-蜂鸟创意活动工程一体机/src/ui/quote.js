import {verifyDrawer} from './workflow.js'
// ② 报价核对：从当前方案自动生成报价单，或导入外部报价单；可改单元格、增删行、切税率、自动核查、一键修正、写回方案
// 注意：render / 自动核查 / 一键修正 三条路径不直接访问 document，便于在无浏览器环境下复用与测试
import { auditQuote,quoteVerdict,importQuote } from '../quote27/evaluation.mjs'
import { auditBase,quoteDraft, cash, round } from '../design.js'
import { lineCents, totals, toCents, yuan, areaText } from '../quote27/calc.mjs'
import { rmbUpper } from '../quote27/rmb.mjs'
import { icons } from './icons.js'

export function mountQuote(root, ctx) {
  const { cur, api, toast, esc } = ctx
  let draft = null, srcKey = '', report = null, edited = false, imported = null, newSeq = 0

  const money=n=>Number.isSafeInteger(n)&&n>=0?cash(n):'—'
  const decimal=n=>Number.isSafeInteger(n)&&n>=0?yuan(n):'—'
  function localAudit(sent){
    const result=auditQuote(auditBase(cur()),sent)
    return {...result,verdict:quoteVerdict(result)}
  }
  const keyOf = s => JSON.stringify([s.id, s.pt.map(p => [p.id, p.qty, p.length, p.width, p.depth]), s.taxRate, s.prices.map(p => p.unitCents), s.services, s.extraItems || [], s.surcharge])
  let auditTimer,pending='',last='',serial=0,disposed=false,error=''
  function auditHash(){return JSON.stringify([keyOf(cur()),draft])}
  function planAudit(){
    if(!root?.ownerDocument||disposed)return
    const key=auditHash()
    clearTimeout(auditTimer)
    if(pending===key||key===last&&(report||error))return
    report=null;error=''
    auditTimer=setTimeout(()=>runAudit(false),230)
  }
  async function runAudit(manual){
    clearTimeout(auditTimer)
    const key=auditHash()
    if(pending===key)return
    const seq=++serial;pending=key
    const sent={...draft,rows:draft.rows.map(({isNew,...r})=>r)}
    try {
      const out=imported?localAudit(sent):await api('./api/t05/quote-audit',{scene:ctx.sceneLite(cur()),draft:sent,variant:cur().id},5000)
      if(disposed||seq!==serial||key!==auditHash())return
      report=out;error='';last=key
      if(manual)toast(out.ok?'核查完成，未发现差异':`发现 ${out.issues.length} 处差异`)
    }catch(err){
      if(disposed||seq!==serial||key!==auditHash())return
      report=null;last=key;error=err.message
    }finally{
      if(seq===serial){
        pending=''
        if(!disposed&&key===auditHash()){
          const active=root.ownerDocument?.activeElement
          if(!manual&&active?.matches('input,select')&&root.contains(active))active.addEventListener('blur',()=>setTimeout(()=>{if(!disposed&&key===auditHash())render()},100),{once:true})
          else render()
        }
      }
    }
  }
  function recalc() {
    for (const r of draft.rows) { try { r.subtotalCents = lineCents(r) } catch { r.subtotalCents = null } }
    try { Object.assign(draft, totals(draft.rows, draft.taxRate)) } catch { draft.subtotalCents = draft.taxCents = draft.totalCents = null }
  }
  function ensure() {
    const s = cur(), k = keyOf(s)
    if (!draft || (k !== srcKey && !edited)) { draft = quoteDraft(s); srcKey = k; report = null; imported = null }
    else if (k !== srcKey && edited) { srcKey = k; report = null; toast('方案有变动：正在重新核对报价明细') }
  }
  const issueRows = () => new Set((report?.issues || []).map(i => i.where))
  const issueCells = () => new Set((report?.issues || []).map(i => `${i.where}:${i.field}`))
  // 报价单里改过的单价与税率，对比方案当前口径
  function diffs() {
    let base
    try { base = quoteDraft(cur()) } catch { return { rows: [], tax: false } }
    const map = new Map(base.rows.map(r => [r.id, r]))
    const rows = draft.rows.filter(r => map.has(r.id) && Number.isSafeInteger(r.unitCents) && r.unitCents > 0 && r.unitCents !== map.get(r.id).unitCents)
    const rate = Number(draft.taxRate)
    const tax = Number.isFinite(rate) && rate >= 0 && rate <= 100 && rate !== Number(cur().taxRate)
    return { rows, tax }
  }

  function render() {
    ensure();planAudit()
    const scroll=root.querySelector?.('.qtable')
    const x=scroll?.scrollLeft||0,y=scroll?.scrollTop||0
    const s = cur(), bad = issueRows(), cells = issueCells()
    const computedUpper = Number.isSafeInteger(draft.totalCents)&&draft.totalCents>=0 ? rmbUpper(draft.totalCents) : '—'
    const upperOk = draft.uppercase === computedUpper
    const official = Boolean(ctx.isOfficial?.())
    const so = !imported&&ctx.signoff?.() || null
    const d = imported?{rows:[],tax:false}:diffs()
    const displayIssue=i=>{
      let line=String(i.message||'')
      for(const r of draft.rows)if(r.id&&/^P\d+$/i.test(r.id))line=line.replace(new RegExp('\\b'+r.id+'\\b','g'),r.name||'该项')
      return line
    }
    const cell = (r, k, v, field = k) => `<td class="n ${cells.has(`${r.id}:${field}`) ? 'badcell' : ''}"><input class="cell" data-id="${esc(r.id)}" data-k="${k}" inputmode="decimal" aria-label="${esc(r.name||'明细')} ${({qty:'数量',unit:'单价',area:'面积',length:'长',width:'宽或高'})[k]}" value="${esc(v ?? '')}" ${r.mode!=='area'&&['area','length','width'].includes(k)?'disabled':''}></td>`
    const text = (r, k, w) => `<td><input class="cell txt" style="width:${w}px" data-id="${esc(r.id)}" data-k="${k}" value="${esc(r[k] ?? '')}"></td>`
    root.innerHTML = `
      <div class="panel quote-detail">
        <div class="phead"><h2>报价核对 · ${esc(s.name)}</h2><span class="muted small">${esc(s.title)} · ${esc(s.venue)}${imported ? ' · 仅本页核对' : ''}</span><span class="grow"></span>
          <button class="btn small" id="qBase">${icons.tag}公司价目表</button><button class="btn small" id="qImport">${icons.upload}导入外部报价单</button><button class="btn small" id="qPaper">${icons.print}报价单</button><button class="btn small" id="qContract">合同及附件</button><button class="btn small" id="qExport">${icons.download}导出报价表（Excel）</button></div>
        ${imported?'<div class="private-quote">历史单仅在当前浏览器核对。不会传给后台、改变项目价目或用于签收。</div>':''}
        <div class="phead sub">
          <span class="muted small">税率</span><div class="seg small" id="qTax">${[0, 6, 9, 13].map(t => `<button data-t="${t}" class="${Number(s.taxRate) === t ? 'on' : ''}">${t}%</button>`).join('')}</div><span class="grow"></span>
          ${official ? '' : '<button class="btn small" id="qSim" hidden aria-hidden="true" tabindex="-1">差异样例</button>'}<button class="btn small primary" id="qAudit">自动核查</button>
          <button class="btn small" id="qFix" ${report && !report.ok ? '' : 'disabled'}>一键修正</button>${imported || edited ? '<button class="btn small" id="qReset">重新按方案生成</button>' : ''}</div>
        ${so ? `<div class="signbar">${icons.sign}<span><b>客户已电子签收</b> ${esc(so.signerName)}（${esc(so.company)}）· 第 ${so.proposalVersion} 版${so.variantName ? ' · ' + esc(so.variantName) : ''} · <span class="num">${cash(so.totalCents)}</span></span>${verifyDrawer(so.sha256,esc)}${draft.totalCents != null && draft.totalCents !== so.totalCents ? '<span class="tag warn">当前报价与签收金额不同，改动需客户重新确认</span>' : ''}</div>` : ''}
        ${d.rows.length || d.tax ? `<div class="wbbar">${icons.alert}<span>报价单里改了 ${d.rows.length ? d.rows.length + ' 处单价' : ''}${d.rows.length && d.tax ? '和' : ''}${d.tax ? '税率' : ''}，方案和发给客户的金额还是旧的</span><span class="grow"></span><button class="btn small primary" id="qWrite">写回当前方案</button></div>` : ''}
        <div class="quote-glance"><span>含税合计 · ${draft.rows.length} 项</span><b>${money(draft.totalCents)}</b><a href="#qVersions">${report?(report.ok?'核对通过':report.issues.length+' 处差异'):'正在核查'}</a></div>
        <div class="qtable"><table><thead><tr><th>序号</th><th>名称</th><th>计价</th><th class="n">长 (米)</th><th class="n">宽/高 (米)</th><th class="n">面积 (㎡)</th><th class="n">数量</th><th class="n">单价 (元)</th><th class="n">小计 (元)</th><th></th></tr></thead><tbody>
          ${draft.rows.map((r,index) => `<tr class="${bad.has(r.id) ? 'bad' : ''} ${r.mode==='area'?'area-line':'unit-line'}">${r.isNew ? text(r, 'id', 56) + text(r, 'name', 140) +
            `<td><select class="cell" data-id="${esc(r.id)}" data-k="mode"><option value="count" ${r.mode === 'count' ? 'selected' : ''}>按数量</option><option value="area" ${r.mode === 'area' ? 'selected' : ''}>按面积</option></select></td>`
            : `<td title="物料编号 · ${esc(r.id)}">${index+1}</td><td title="${esc(r.id)}">${esc(r.name)}</td><td>${r.mode === 'area' ? '按面积' : '按数量'}</td>`}
            ${cell(r, 'length', r.mode === 'area' ? r.length : null, 'spec')}${cell(r, 'width', r.mode === 'area' ? r.width : null, 'spec')}${cell(r, 'area', r.mode === 'area' ? r.area : null)}
            ${cell(r, 'qty', r.qty, 'spec')}${cell(r, 'unit', r.unitCents == null ? '' : Number.isSafeInteger(r.unitCents)&&r.unitCents>=0?yuan(r.unitCents):r.unitCents, 'unitCents')}<td class="n money">${decimal(r.subtotalCents)}</td>
            <td><button class="icon-btn sm" data-rm="${esc(r.id)}" title="删除这一行">${icons.close}</button></td></tr>`).join('')}
        </tbody></table></div>
        <div class="addrow"><button class="btn small" id="qAdd">${icons.plus}新增一行</button><span class="muted small">新增行填物料编码可对照价目表核查</span></div>
        <div class="sums">
          <div><span>不含税小计</span><b>${draft.subtotalCents == null ? '—' : money(draft.subtotalCents)}</b></div>
          <div><span>报价单税点</span><b><input class="cell" id="qRate" value="${esc(draft.taxRate)}" style="width:56px">%</b></div>
          <div><span>税额</span><b>${draft.taxCents == null ? '—' : money(draft.taxCents)}</b></div>
          <div><span>含税总价</span><b>${draft.totalCents == null ? '—' : money(draft.totalCents)}</b></div>
        </div>
        <div class="upper"><span class="muted">大写（按合计自动换算）</span><b>${computedUpper}</b></div>
        <div class="upper"><span class="muted">报价单上写的大写</span><input id="qUpper" value="${esc(draft.uppercase || '')}"><span class="tag ${upperOk ? 'ok' : 'bad'}">${upperOk ? '大小写一致' : '大小写不一致'}</span></div>
        ${official ? '' : '<div class="foot">仅示例价目，不外传历史报价单</div>'}
      </div>
      <div class="panel">
        <div class="phead"><h2>核查结果</h2><span class="grow"></span><button class="btn small" id="qVersions">版本与审批</button></div>
        <div class="quote-summary"><div>含税合计 · ${esc(ctx.flow?.catalogSource||'项目价目表')}</div><b>${draft.totalCents==null?'—':money(draft.totalCents)}</b><p>${computedUpper}</p><span>${draft.rows.length} 项　·　税率 ${esc(draft.taxRate)}%　·　税额 ${draft.taxCents==null?'—':money(draft.taxCents)}</span></div>
        ${imported?.warnings?.length ? `<div class="issues warnings"><div class="who">导入提示</div>${imported.warnings.map(w => `<div class="issue"><span>${esc(w)}</span></div>`).join('')}</div>` : ''}
        ${report ? `<div class="advice ${report.ok ? '' : 'warn'}" style="border:0"><div class="who">${imported?'本页核对结果':'核价判断'}</div><div class="line">${icons.dot}<span>${esc(report.verdict.verdict_label)}</span></div></div>` : ''}
        <div class="issues">${!report ? `<div class="empty">${error?esc(error):'正在逐行核对物料、价目表和税额…'}</div>`
          : report.ok ? '<div class="empty">全部对上了：合计、税点和大写金额一致，没有漏项</div>'
          : report.issues.map(i => `<div class="issue"><b>${esc(i.where==='整单'?'整单':draft.rows.find(r=>r.id===i.where)?.name||cur().pt.find(p=>p.id===i.where)?.name||'待核对物料')} · ${esc(i.label)}</b><span>${esc(displayIssue(i))}</span></div>`).join('')}</div>
      </div>`
    if(imported)for(const el of root.querySelectorAll?.('#qExport,#qPaper,#qContract')||[]){
      el.disabled=true
      el.title='历史单仅供本页核对，恢复方案后方可导出项目单据'
    }
    ctx.shareState?.()
    const scroller=root.querySelector?.('.qtable')
    if(scroller){scroller.scrollTop=y;scroller.scrollLeft=x}
  }

  function writeBack() {
    const d = diffs()
    if (!d.rows.length && !d.tax) return
    const conflict = new Map()
    for (const r of d.rows) { if (conflict.has(r.material) && conflict.get(r.material) !== r.unitCents) return toast(`${r.material} 在多行里填了不同单价，请先统一`); conflict.set(r.material, r.unitCents) }
    ctx.commit(() => {
      const s = cur()
      for (const r of d.rows) {
        const x = (s.extraItems || []).find(e => e.id === r.id)
        if (x && !s.prices.some(p => p.code === x.material)) x.unitCents = r.unitCents
        else { const p = s.prices.find(p => p.code === r.material); if (p) p.unitCents = r.unitCents }
      }
      if (d.tax) s.taxRate = Number(draft.taxRate)
    }, `已写回当前方案：${d.rows.length ? d.rows.length + ' 处单价' : ''}${d.rows.length && d.tax ? '、' : ''}${d.tax ? '税率 ' + draft.taxRate + '%' : ''}，总价、客户预览同步更新`)
    const keep = draft.rows.filter(r => r.isNew)
    edited = keep.length > 0; draft = null; imported = null
    if (keep.length) { ensure(); draft.rows.push(...keep); recalc() }
    render()
  }
  function openImport() {
    let dlg = document.getElementById('quoteImportDlg')
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'quoteImportDlg'; dlg.className = 'dlg'; dlg.style.width = 'min(720px,96vw)'; document.body.appendChild(dlg) }
    dlg.innerHTML = `<div class="dlg-head"><b>导入外部报价单</b><button class="icon-btn" data-x>${icons.close}</button></div>
      <div class="brief"><p>只在当前浏览器内核对，原表及明细不会上传。缺失尺寸和数量需补录。</p><textarea data-text rows="9" placeholder="从 Excel 里选中整张报价表（含表头）复制，直接粘贴到这里；也可以上传 CSV 文件。&#10;表头至少要有：编号、名称、单价；有数量、长、宽、面积、小计、税率、大写的会一起核对。"></textarea></div>
      <div class="dlg-actions"><label class="btn small file">${icons.file}选择 CSV 文件<input type="file" data-file accept=".csv,.txt,text/csv,text/plain" hidden></label><span class="muted small" data-name></span><span class="grow"></span><button class="btn primary" data-go>载入报价单</button></div>`
    dlg.querySelector('[data-x]').onclick = () => dlg.close()
    dlg.querySelector('[data-file]').onchange = async e => {
      const f = e.target.files[0]; if (!f) return
      if(f.size>2*1024*1024)return toast('报价表请控制在 2 兆以内')
      dlg.querySelector('[data-text]').value = (await f.text()).replace(/^﻿/, '')
      dlg.querySelector('[data-name]').textContent = f.name
    }
    dlg.querySelector('[data-go]').onclick = async e => {
      const text = dlg.querySelector('[data-text]').value
      if (!text.trim()) return toast('请先粘贴报价表或选择 CSV 文件')
      const b = e.currentTarget; b.disabled = true
      try {
        if(text.length>2000000)throw Error('报价表过大，请分批核对')
        const base=auditBase(cur())
        const out=importQuote(text,{prices:base.prices,taxRate:cur().taxRate},base.points)
        clearTimeout(auditTimer);serial++;pending=last=error=''
        dlg.querySelector('[data-text]').value=''
        dlg.querySelector('[data-file]').value=''
        draft = { ...out.draft, rows: out.draft.rows.map(r => ({ ...r, area: r.mode === 'area' ? r.area : null })) }
        if (draft.taxRate == null) draft.taxRate = cur().taxRate
        srcKey = keyOf(cur()); edited = true; report = null; imported = { warnings: out.warnings || [] }
        dlg.close(); render()
        toast(`已载入 ${draft.rows.length} 行${out.warnings?.length ? '，有 ' + out.warnings.length + ' 条提示' : ''}，正在逐行核查`, null, 5000)
      } catch (err) { toast(err.message, null, 6000) }
      b.disabled = false
    }
    dlg.showModal()
  }

  root.addEventListener('input',e=>{
    if(!e.target.matches?.('.cell,#qUpper'))return
    last='';report=null;error=''
    ctx.shareState?.()
  })
  root.addEventListener('change', e => {
    const t = e.target
    if (t.id === 'qUpper') { draft.uppercase = t.value.trim(); edited = true; return render() }
    if (t.id === 'qRate') {if(!/^\d{1,3}(?:\.\d{1,4})?$/.test(t.value.trim())||Number(t.value)>100){toast('请输入 0 到 100 的有效税率');return render()}draft.taxRate = Number(t.value.trim()); edited = true; recalc(); return render() }
    if (!t.classList.contains('cell')) return
    const r = draft.rows[t.closest('tr')?.sectionRowIndex]||draft.rows.find(x => x.id === t.dataset.id); if (!r) return
    const v = t.value.trim(), k = t.dataset.k
    if (k === 'unit') { try { r.unitCents = toCents(v) } catch { toast('单价格式不对');return render() } }
    else if (k === 'id') {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(v) || draft.rows.some(x => x !== r && x.id.toUpperCase() === v.toUpperCase())) { toast('编号只能用字母数字且不能重复'); return render() }
      r.id = v; if (!r.material) r.material = v
    } else if (k === 'name') r.name = v
    else if (k === 'mode') { r.mode = v; r.length = r.width = r.area = null }
    else r[k] = v === '' ? null : Number(v)
    if(r.mode==='area'&&['length','width','qty'].includes(k)){
      try{r.area=Number(areaText(r))}catch{r.area=null}
    }
    edited = true; recalc();if(!imported&&draft.totalCents!=null)draft.uppercase=rmbUpper(draft.totalCents); render()
  })
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.t != null && b.closest('#qTax')) {
      const t = Number(b.dataset.t)
      if(imported){draft.taxRate=t;recalc();render();return}
      ctx.commit(() => { cur().taxRate = t }, `税率改为 ${t}%`)
      edited = false; draft = null; imported = null; return render()
    }
    if (b.dataset.rm!=null) {
      const [removed]=draft.rows.splice(b.closest('tr').sectionRowIndex,1)
      edited=true; recalc()
      if(!imported&&draft.totalCents!=null)draft.uppercase=rmbUpper(draft.totalCents)
      render()
      return toast(`已移除${removed?.name||'此项'}，正在检查漏项`)
    }
    if (b.id === 'qAdd') {
      let id; do { id = 'N' + String(++newSeq).padStart(2, '0') } while (draft.rows.some(r => r.id === id))
      draft.rows.push({ id, name: '', material: '', mode: 'count', length: null, width: null, area: null, qty: null, unitCents: null, subtotalCents: null, isNew: true })
      edited=true;recalc();render()
      root.querySelector?.('.qtable tr:last-child .txt[data-k="name"]')?.focus()
      return
    }
    if (b.id === 'qWrite'&&!imported) return writeBack()
    if (b.id === 'qReset') { serial++;pending='';draft = null; edited = false; imported = null; report = null;last='';error=''; return render() }
    if (b.id === 'qBase') return ctx.openBaseline?.()
    if (b.id === 'qImport') return openImport()
    if(b.id==='qVersions')return ctx.records.open()
    if(b.id==='qPaper'||b.id==='qContract')return ctx.records.paper(b.id==='qPaper'?'quote':'contract')
    if (b.id === 'qExport'&&!imported) {
      const d = diffs()
      if (d.rows.length || d.tax) return toast('报价单里改的单价或税率还没写回方案，导出的会是方案金额', { label: '先写回', run: writeBack }, 6000)
      return ctx.exportQuote?.()
    }
    if (b.id === 'qSim') {
      const s = cur(); draft = quoteDraft(s); srcKey = keyOf(s); report = null; imported = null
      const ai = draft.rows.findIndex(r => r.mode === 'area')
      if (ai >= 0) draft.rows[ai].area = round(draft.rows[ai].area * 0.8)
      const pi = draft.rows.findIndex((r, i) => r.mode === 'count' && i !== ai && r.qty > 0)
      if (pi >= 0) draft.rows[pi].unitCents = Math.round(draft.rows[pi].unitCents * 1.2 / 100) * 100
      const mi = draft.rows.findIndex((r, i) => i > Math.max(ai, pi) && /^P/.test(r.id))
      const missing = mi >= 0 ? draft.rows.splice(mi, 1)[0] : null
      draft.taxRate = String(Number(s.taxRate) === 6 ? 3 : 6)
      recalc()
      draft.uppercase = rmbUpper((draft.totalCents || 0) + 10000)
      edited = true; render()
      toast(`已埋入 5 处错漏：面积、单价、漏掉${missing ? missing.id : '一项'}、税点、大写金额`)
    }
    if(b.id==='qAudit')return runAudit(true)
    if (b.id === 'qFix' && report?.fixed) {
      draft = { ...report.fixed, rows: report.fixed.rows.map(r => ({ ...r, area: r.mode === 'area' ? Number(areaText(r)) : null })) }
      recalc(); draft.uppercase = rmbUpper(draft.totalCents); edited = Boolean(imported);if(imported)imported.warnings=[]
      // 只在设计师主动修正后将企业核价应用到当前方案，保持发布报价和签署明细一致。
      if (report.customBaseline&&!imported) {
        const prices = new Map(draft.rows.map(r => [r.material, r.unitCents]))
        ctx.commit(() => {
          cur().taxRate = draft.taxRate
          for (const p of cur().prices) if (prices.has(p.code)) p.unitCents = prices.get(p.code)
        })
      }
      report = null; render()
      await runAudit(false)
      toast('已按价目表和点位清单改正')
    }
  })
  return {render,stale:true,verified:()=>Boolean(!imported&&report?.ok&&last===auditHash()&&!pending&&!diffs().rows.length&&!diffs().tax&&draft.totalCents===quoteDraft(cur()).totalCents),canPrint:()=>!imported&&(!edited||!!report?.ok&&!diffs().rows.length&&!diffs().tax&&draft.totalCents===quoteDraft(cur()).totalCents),
    destroy(){disposed=true;clearTimeout(auditTimer)} }
}
