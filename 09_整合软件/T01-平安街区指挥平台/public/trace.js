// 视图 3：#07 跨镜轨迹溯源 & #09 自然语言抓拍检索
import { sampleQuery } from './labels.mjs'
import { S, api, showId, url, subscribe, esc, ic, pct, fix, hms, dur, toast, report, badge, setBusy, todayCST, download } from './core.js'
import { mountMap } from './map.js'
import { meter, filterTags } from './widgets.js'

const $ = (s) => document.querySelector(s)
const T = { tab: 'trace', mode: 'ref', result: null, search: null, inited: false, tracedOnce: false, searchedOnce: false }
let tmap
const COLORS = [...'红蓝黄白黑绿灰橙紫']
const REVIEW = { pending: '待复核', relevant: '相关线索', irrelevant: '已排除', confirmed: '已确认', rejected: '已驳回', false_positive: '误报', reviewed: '已复核' }
const REV_TONE = { relevant: 'sky', irrelevant: 'muted', confirmed: 'green', rejected: 'muted', false_positive: 'muted', reviewed: 'green', pending: 'amber' }
const COMP = [['upper', '上衣色', 0.32], ['garment', '上衣款', 0.14], ['lower', '下装色', 0.22], ['bottom', '下装款', 0.1], ['items', '随身物品', 0.22]]

function opts(list, v, any = '不限') {
  return `<option value="">${any}</option>` + list.map((x) => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')
}
function fillControls() {
  const caps = S.state.captures
  const uniq = (k) => [...new Set(caps.flatMap((c) => c.people.map((p) => p[k])))]
  $('#traceRef').innerHTML = caps.map((c) => `<option value="${c.id}">${esc(showId(c.id))} · ${c.time} · ${esc(c.pointName)} · ${esc(c.upper + c.garment)}</option>`).join('')
  $('#traceRef').value = 'CAP-001'
  $('#lkUpper').innerHTML = opts(uniq('upper'), '红')
  $('#lkGarment').innerHTML = opts(uniq('garment'), '外套')
  $('#lkLower').innerHTML = opts(uniq('lower'), '黑')
  $('#lkBottom').innerHTML = opts(uniq('bottom'), '裤子')
  $('#lkItem').innerHTML = opts(['双肩包', '拉杆箱', '雨伞', '电动车'], '双肩包')
  $('#lkItemColor').innerHTML = opts(COLORS, '黑')
  $('#sfCamera').innerHTML = `<option value="">全部摄像头</option>` + S.state.points.map((p) => `<option value="${p.cameras[0]}">${esc(showId(p.cameras[0]))} · ${esc(p.name)}</option>`).join('')
  $('#sfReview').innerHTML = `<option value="all">全部状态</option>` + Object.entries(REVIEW).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')
  $('#searchExamples').innerHTML = (S.state.examples || []).map((q) => `<button type="button" class="chip" data-q="${esc(q)}">${esc(sampleQuery(q))}</button>`).join('')
  refThumb()
}
function refThumb() {
  const c = S.state.captures.find((x) => x.id === $('#traceRef').value)
  $('#traceRefThumb').innerHTML = c
    ? `<img ${window.DutyNet.attr()}="${esc(url(c.shotUrl))}" alt="${esc(showId(c.id))}" decoding="async"><div class="ref-meta"><b class="mono">${esc(showId(c.id))}</b><span>${esc(c.pointName)} · <span class="mono">${esc(showId(c.camera))}</span> · <span class="num">${esc(c.time)}</span></span><div class="chips">${[c.upper + c.garment, c.lower + c.bottom, ...c.items.map((i) => i.color + i.kind)].map((t) => `<span class="chip chip-ev">${esc(t)}</span>`).join('')}</div></div>`
    : ''
}

function setTab(tab) {
  T.tab = tab
  document.querySelectorAll('#traceTabs [data-ttab]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.ttab === tab)
    b.setAttribute('aria-selected', String(b.dataset.ttab === tab))
  })
  $('#paneTrace').hidden = tab !== 'trace'
  $('#paneSearch').hidden = tab !== 'search'
  const u = new URL(location.href)
  u.searchParams.set('tab', tab)
  history.replaceState(null, '', u)
  if (tab === 'trace' && !T.tracedOnce) {
    T.tracedOnce = true
    trace()
  }
  if (tab === 'search' && !T.searchedOnce) {
    T.searchedOnce = true
    $('#searchInput').value = S.state.examples?.[0] || ''
    search()
  }
}
function setMode(m) {
  T.mode = m
  document.querySelectorAll('#traceMode [data-tmode]').forEach((b) => b.classList.toggle('is-on', b.dataset.tmode === m))
  $('#traceRefBlock').hidden = m !== 'ref'
  $('#traceLookBlock').hidden = m !== 'look'
}

async function trace() {
  const btn = $('#btnTrace')
  const body = { minScore: +$('#traceMin').value }
  if (T.mode === 'ref') body.targetId = $('#traceRef').value
  else {
    const a = {}
    for (const [id, k] of [['lkUpper', 'upper'], ['lkGarment', 'garment'], ['lkLower', 'lower'], ['lkBottom', 'bottom']]) if ($('#' + id).value) a[k] = $('#' + id).value
    if ($('#lkItem').value) a.items = [{ kind: $('#lkItem').value, ...($('#lkItemColor').value ? { color: $('#lkItemColor').value } : {}) }]
    if (!Object.keys(a).length) return toast('请至少选择一项外观特征', 'warn')
    body.appearance = a
  }
  if ($('#traceFrom').value) body.timeFrom = $('#traceFrom').value
  if ($('#traceTo').value) body.timeTo = $('#traceTo').value
  setBusy(btn, true)
  try {
    T.result = await api('api/trace', { method: 'POST', body })
    T.label = showId(body.targetId) || '外观条件'
    renderTrace()
  } catch (e) {
    report(e)
  } finally {
    setBusy(btn, false)
  }
}

function renderTrace() {
  const r = T.result
  if (!r) return
  const ids = new Set(r.trajectory.map((t) => t.pointId))
  tmap.points(S.state.points, { risk: (id) => ({ tone: ids.has(id) ? 'sky' : 'idle', pending: 0 }) })
  tmap.trajectory(r.trajectory, { labels: true })
  $('#traceAssess').textContent = r.assessment
  const tile = (k, v, tone = '') => `<div class="sum-tile${tone ? ' tone-' + tone : ''}"><span>${k}</span><b class="num">${v}</b></div>`
  $('#traceSum').innerHTML =
    tile('命中镜数', r.cameraCount) + tile('经过时长', dur(r.elapsedSec)) + tile('总距离', Math.round(r.distanceM) + ' m') + tile('平均速度', fix(r.avgSpeedMps) + ' m/s') + tile('连续性', r.continuous ? '连续' : '存在断点', r.continuous ? 'green' : 'amber') + tile('轨迹置信', pct(r.confidence) + '%')
  $('#traceSegs').innerHTML = r.trajectory.length
    ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>时刻</th><th>点位 · 镜头</th><th>耗时</th><th>距离</th><th>速度</th><th>状态</th></tr></thead><tbody>${r.trajectory
        .map(
          (t, i) =>
            `<tr class="${t.continuous ? '' : 'is-broken'}"><td class="num">${i + 1}</td><td class="num">${hms(t.timestamp)}</td><td>${esc(t.pointName)} · <span class="mono">${esc(showId(t.camera))}</span></td><td class="num">${i ? dur(t.elapsedSec) : '—'}</td><td class="num">${i ? Math.round(t.distanceM) + ' m' : '—'}</td><td class="num">${i ? fix(t.speedMps) + ' m/s' : '—'}</td><td>${i ? (t.continuous ? badge('连续', 'green') : badge('断点', 'red')) : badge('起点', 'sky')}</td></tr>`,
        )
        .join('')}</tbody></table></div>`
    : `<div class="empty-mini">没有满足条件的合成片段</div>`
  $('#traceCandCount').textContent = r.candidates.length + ' 条 · 按外观加权相似度'
  $('#traceCands').innerHTML =
    r.candidates
      .map(
        (c, i) => `<article class="cand">
        <img ${window.DutyNet.attr()}="${esc(url(c.shotUrl))}" alt="${esc(showId(c.id))}" loading="lazy" decoding="async">
        <div class="cand-body">
          <div class="cand-l1"><span class="rank num">${i + 1}</span><b class="mono">${esc(showId(c.id))}</b><span class="cand-score num tone-${c.score >= 0.9 ? 'sky' : 'amber'}">${fix(c.score)}</span></div>
          <div class="cand-l2">${esc(c.pointName)} · <span class="mono">${esc(showId(c.camera))}</span> · <time class="num">${esc(c.time)}</time></div>
          <div class="comp">${COMP.filter(([k]) => c.components?.[k] != null).map(([k, l, w]) => `<div class="comp-row"><span>${l}</span>${meter(c.components[k] / w, c.components[k] >= w ? 'sky' : 'amber')}<b class="num">${fix(c.components[k] / w)}</b></div>`).join('')}</div>
          <div class="chips">${(c.chips || []).map((t) => `<span class="chip chip-ev">${esc(t)}</span>`).join('')}</div>
          <button type="button" class="link-btn" data-ref="${esc(c.id)}">${ic('target')}设为参考重新溯源</button>
        </div>
      </article>`,
      )
      .join('') || `<div class="empty">${ic('search')}<span>无候选，可降低最低相似度</span></div>`
  overlayBtn()
}
function overlayBtn() {
  const b = $('#btnTraceOverlay2')
  const on = !!S.traceOverlay && S.traceOverlay.source === 'trace'
  b.setAttribute('aria-pressed', String(on))
  b.classList.toggle('is-on', on)
  b.lastChild.textContent = on ? '已叠加到指挥态势图' : '叠加到指挥态势图'
}

function searchBody() {
  const b = { q: $('#searchInput').value.trim() }
  if ($('#sfCamera').value) b.camera = $('#sfCamera').value
  if ($('#sfFrom').value) b.from = $('#sfFrom').value
  if ($('#sfTo').value) b.to = $('#sfTo').value
  b.review = $('#sfReview').value || 'all'
  return b
}
function notice(kind, msg) {
  const n = $('#searchNotice')
  if (!kind) return (n.hidden = true)
  n.hidden = false
  n.className = 'notice notice-' + kind
  n.innerHTML = ic(kind === 'block' ? 'lock' : 'alert') + `<div><b>${kind === 'block' ? '合规拦截' : '条件有误'}</b><span>${esc(msg)}</span></div>`
}
let searchVersion = 0, originalSearch = null
function applySearch({q,camera,from,to}){
  $('#searchInput').value=q
  for(const [name,value] of Object.entries({sfCamera:camera,sfFrom:from,sfTo:to}))$('#'+name).value=value||''
  search()
}
function clearSearch() {
  ++searchVersion
  T.search = T.conditions = null
  $('#btnExport').disabled = true
  $('#searchGrid').innerHTML = ''
  $('#searchParsed').innerHTML = ''
  notice(null)
  setBusy($('#btnSearch'), false)
}
async function search() {
  clearSearch()
  const version = searchVersion
  const conditions = searchBody()
  if(originalSearch&&(conditions.q!==originalSearch.next||conditions.review!==originalSearch.review||
     conditions.from||conditions.to||conditions.camera))originalSearch=null
  const btn = $('#btnSearch')
  setBusy(btn, true)
  try {
    const result = await api('api/search', { method: 'POST', body: conditions })
    if (version !== searchVersion) return
    T.search = result
    T.conditions = conditions
    $('#btnExport').disabled = !result.total
    notice(null)
    renderSearch()
  } catch (e) {
    if (version !== searchVersion) return
    T.search = null
    $('#searchParsed').innerHTML = ''
    $('#searchGrid').innerHTML = ''
    if (e.status === 422) notice('block', e.message)
    else if (e.status === 400) notice('warn', e.message)
    else report(e)
  } finally {
    if (version === searchVersion) setBusy(btn, false)
  }
}
function renderSearch() {
  const r = T.search
  if (!r) return
  $('#searchParsed').innerHTML = `<div class="parsed-in"><span class="parsed-k">${ic('filter')}解析条件</span>${filterTags(r.parsedFilters)}<span class="parsed-n">命中 <b class="num">${r.total}</b> 条</span></div>`
  $('#searchGrid').innerHTML =
    r.rankedResults
      .map((c) => {
        const live = S.state.captures.find((x) => x.id === c.id)
        const rv = live?.review || c.review
        return `<article class="scard">
        <figure><img ${window.DutyNet.attr()}="${esc(url(c.shotUrl))}" alt="${esc(showId(c.id))}" loading="lazy" decoding="async"><figcaption><b class="num">${c.matching} 个目标符合</b></figcaption></figure>
        <div class="scard-body">
          <div class="cand-l1"><b class="mono">${esc(showId(c.id))}</b>${badge(REVIEW[rv] || rv, REV_TONE[rv] || 'muted')}</div>
          <div class="chips">${(c.chips || []).map((t) => `<span class="chip chip-ev">${esc(t)}</span>`).join('')}</div>
          <div class="scard-act"><button type="button" class="btn btn-sm${rv === 'relevant' ? ' is-on' : ''}" data-rev="relevant" data-cap="${c.id}">${ic('check')}相关线索</button><button type="button" class="btn btn-sm${rv === 'irrelevant' ? ' is-on' : ''}" data-rev="irrelevant" data-cap="${c.id}">${ic('x')}排除</button></div>
        </div>
      </article>`
      })
      .join('') || `<div class="empty">${ic('search')}<span>没有符合条件的合成抓拍。${esc(r.suggestion||"")}</span></div>`
  if (r.offer?.query){
    const btn=document.createElement('button')
    btn.className='btn btn-sm';btn.type='button';btn.id='applyFilter'
    btn.textContent='放宽'+r.offer.label+'，查看 '+r.offer.hits+' 张'
    btn.onclick=()=>{
      originalSearch={...T.conditions,next:r.offer.query}
      applySearch({q:r.offer.query})
    }
    $('#searchGrid .empty')?.append(btn)
  }
  if(originalSearch){
    const btn=document.createElement('button')
    btn.className='btn btn-sm';btn.type='button';btn.id='undoFilter'
    btn.textContent='恢复原条件'
    btn.onclick=()=>{const prior=originalSearch;originalSearch=null;applySearch(prior)}
    $('#searchParsed .parsed-in').append(btn)
  }
}
async function review(btn) {
  const current = S.state.captures.find(x => x.id === btn.dataset.cap)
  if (!current || current.review === btn.dataset.rev || T.reviewing) return
  T.reviewing = true
  const version = searchVersion
  setBusy(btn, true)
  try {
    await api(`api/captures/${btn.dataset.cap}/review`, { method: 'PATCH', body: { review: btn.dataset.rev } })
    const c = S.state.captures.find((x) => x.id === btn.dataset.cap)
    if (c) c.review = btn.dataset.rev
    if (version === searchVersion) {
      if (T.conditions?.review !== 'all') await search()
      else renderSearch()
    }
    toast(showId(btn.dataset.cap) + ' · ' + REVIEW[btn.dataset.rev], 'ok')
  } catch (e) {
    report(e)
    setBusy(btn, false)
  } finally { T.reviewing = false }
}
async function exportMd(btn) {
  if (!T.search?.total || !T.conditions || T.reviewing) return
  const version = searchVersion
  setBusy(btn, true)
  try {
    const md = await api('api/search/export?format=md', { method: 'POST', body: T.conditions, text: true })
    if (version !== searchVersion) return
    download('合成抓拍线索包-' + todayCST() + '.md', md)
    toast('线索包已导出', 'ok')
  } catch (e) {
    if (e.status === 422) notice('block', e.message)
    else report(e)
  } finally {
    setBusy(btn, false)
    btn.disabled = !T.search?.total
  }
}

export function initTrace() {
  tmap = mountMap($('#traceMap'), { id: 'tm' })
  $('#traceTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ttab]')
    if (b) setTab(b.dataset.ttab)
  })
  $('#traceMode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tmode]')
    if (b) setMode(b.dataset.tmode)
  })
  $('#traceRef').addEventListener('change', refThumb)
  $('#traceMin').addEventListener('input', (e) => ($('#traceMinVal').textContent = (+e.target.value).toFixed(2)))
  $('#btnTrace').addEventListener('click', trace)
  $('#btnTraceOverlay2').addEventListener('click', () => {
    if (S.traceOverlay?.source === 'trace') S.traceOverlay = null
    else if (T.result?.trajectory?.length) {
      S.traceOverlay = { nodes: T.result.trajectory, label: T.label, source: 'trace' }
      toast('轨迹已叠加到综合指挥台态势图', 'ok')
    } else toast('当前没有可叠加的轨迹', 'warn')
    overlayBtn()
  })
  $('#traceCands').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ref]')
    if (!b) return
    setMode('ref')
    $('#traceRef').value = b.dataset.ref
    refThumb()
    trace()
  })
  $('#searchInput').addEventListener('input', () => {
    clearSearch()
    $('#searchParsed').textContent = '条件已修改，请重新检索。'
  })
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault()
    if (!$('#searchInput').value.trim() && !$('#sfCamera').value && !$('#sfFrom').value && !$('#sfTo').value && $('#sfReview').value === 'all') return toast('请输入外观描述或筛选条件', 'warn')
    search()
  })
  $('#searchExamples').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]')
    if (!b) return
    $('#searchInput').value = sampleQuery(b.dataset.q)
    $('#exampleList').open = false
    search()
  })
  for (const id of ['sfCamera', 'sfReview', 'sfFrom', 'sfTo']) $('#' + id).addEventListener('change', () => T.searchedOnce && search())
  $('#searchGrid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rev]')
    if (b) review(b)
  })
  $('#btnExport').addEventListener('click', (e) => exportMd(e.currentTarget))
  subscribe(() => {
    if ($('#view-trace').hidden || !T.inited) return
    if (T.tab === 'search') renderSearch()
  })
}
export function enterTrace() {
  if (!S.state) return
  if (!T.inited) {
    T.inited = true
    fillControls()
    setMode('ref')
    setTab(new URLSearchParams(location.search).get('tab') === 'search' ? 'search' : 'trace')
  } else {
    overlayBtn()
    if (T.result) renderTrace()
  }
}
