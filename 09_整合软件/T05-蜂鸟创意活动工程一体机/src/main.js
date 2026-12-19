import {itemPhrase,materials,prepareMaterial} from './material.js'
import {trialView} from './compare.js'
import {versionRequest,historicalChange,compareScenes,variantComparison} from './history.js'
import {createRecords,verifyDrawer} from './ui/workflow.js'
import {observe,localPlan,alignPlan,planWindow,drawingReference} from './ui/reference.js'
// 蜂鸟活动 · 一体化工作台：同一场活动在 ① 方案 ② 报价 ③ 打卡 ④ 印刷 之间实时流转
import {
  venues, fresh, venuePreset, generate, bill, materialList, quoteDraft, clone, cash, cashShort, themes, lightings, setLighting, kinds, typeName, GROUPED,
  lockedPoint, setPointQty, addItem, describe, highlights, categoriesOf, schedule,
  inspectProduction, CUSTOM_CAM, WATERMARK, round, errors, yuan, toCents, categoryNames
} from './design.js'
import { parseIntent } from './intent.js'
import { planChange, applyBriefItems, parseRequest, editState, reconcileChange, nextContext } from './changes.js'
import { adviseScene } from './advisor.js'
import { renderScene, drawPlan, planSheet, hitPlan, board, planFrame } from './draw.js'
import { icons } from './ui/icons.js'
import { mountQuote } from './ui/quote.js'
import { mountCheckin, watchCheckins, crewProgress } from './ui/checkin.js'
import { mountPrepress } from './ui/prepress.js'
import { books } from './books.js'
import { zipSync, strToU8 } from './zip.js'
import { buildConstructionDXF } from './cad_dxf.js'

const $ = id => document.getElementById(id)
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const LETTERS = ['A', 'B', 'C', 'D', 'E']
const chipsFor = mode => [
  ['+ 打卡墙', '加拍照打卡墙'], mode==='warm' ? ['去掉暖光', '去掉暖光'] : ['增加暖光', '增加暖光'],
  ['+ 氛围串灯', '加一组氛围串灯'], ['+ 绿植花艺', '加两组绿植花艺'], ['+ LED 大屏', '加LED大屏'],
  ['+ 茶歇台', '加茶歇台'], ['+ 20 把座椅', '加20把座椅'], mode==='stage' ? ['去掉舞台灯光', '去掉舞台灯光'] : ['舞台灯光', '换舞台灯光'], ['压低预算', '压低预算']
]
const COUNT_UNITS = ['项', '次', '人', '天', '人天', '场', '场次', '小时', '套', '件', '个', '张', '组', '台', '把', '块', '座', '盏', '条', '面', '款', '人次', '车次', '米', '辆', '份']
const AREA_UNITS = ['㎡']

// ---------- 状态 ----------
let projectId = '',talk
let P = null // { venueIndex, variants, active, customPhoto, customPhotoUrl, planRefUrl, proposalId }
let meta = null // 项目索引里的客户、场地、日期与最近一次电子签收
let catalog = null // 公司基准价库
const ent = { commercialMode: false, onboardingCompleted: false, brand: {} }
let published = false, crew = { done: 0, total: 0 }, crewRecords = []
let pristine = false // 转正式营业后的空白项目：用户动手之前不把模板写进去
let view = 'render', original = false, step = 'plan', selected = null, calibrating = false
const undoStack = []
const photos = new Map()
let planRef = null, planRefKey = '', model3d = null, lastAdviceKey = '', keptKey = ''
export const cur = () => P.variants[P.active]
export const isOfficial = () => Boolean((projectId && projectId !== 'default') || ent.onboardingCompleted)

// ---------- 小工具 ----------
let toastTimer
export function toast(msg, action, ms = 3600) {
  const t = $('toast')
  const host=Array.from(document.querySelectorAll('dialog[open]')).at(-1)||document.body
  if(t.parentElement!==host)host.append(t)
  t.setAttribute('role','status')
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '')
  t.hidden = false
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.run() }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms)
}
let authPrompted = false
export async function api(url, body, timeout = 15000, raw = false, method) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout)
  try {
    const headers = projectId ? { 'X-Project-Id': projectId } : {}
    const init = { method: method || (body === undefined ? 'GET' : 'POST'), headers, signal: ctl.signal, credentials: 'same-origin' }
    if (body !== undefined) {
      if (typeof Blob !== 'undefined' && body instanceof Blob) { headers['Content-Type'] = body.type || 'application/octet-stream'; init.body = body }
      else { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body) }
    }
    const res = await fetch(url, init)
    if (res.status === 401 && P && !authPrompted) {
      authPrompted = true
      toast('需要员工登录后继续', { label: '登录', run: () => { authPrompted = false; window.SaigEnterprise?.requireAuthIfLocked?.() } }, 8000)
    }
    if (raw) {
      if (!res.ok) throw Object.assign(Error((await res.json().catch(() => ({}))).error || '请求失败'), { status: res.status })
      return res
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw Object.assign(Error(data.error || '请求失败'), { status: res.status, data })
    return data
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(Error('网络较慢，请稍后再试'), { status: 0 })
    throw e
  } finally { clearTimeout(tm) }
}
export function saveFile(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const dataUrlBytes = u => Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0))
function loadImage(src) {
  if (!src) return Promise.reject(Error('没有图片'))
  if (photos.has(src)) return photos.get(src)
  const pr = new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => { photos.delete(src); bad(Error('图片加载失败')) }; im.src = src })
  photos.set(src, pr); return pr
}
const photoSrc = s => s.customPhoto ? (P.customPhotoUrl || P.customPhoto) : s.photo
function readFile(file, max = 2400) {
  return new Promise((ok, bad) => {
    const r = new FileReader()
    r.onload = async () => {
      try {
        const im = await loadImage(r.result); photos.delete(r.result)
        const k = Math.min(1, max / Math.max(im.width, im.height)), c = board(im.width * k, im.height * k)
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
        ok({ url: c.toDataURL('image/jpeg', 0.88), img: c, w: im.width, h: im.height })
      } catch (e) { bad(e) }
    }
    r.onerror = () => bad(Error('读取失败')); r.readAsDataURL(file)
  })
}
// 图片落盘到当前项目目录；服务不可用时退回内嵌，保证不丢图
export async function uploadAsset(payload, pid = projectId, purpose='') {
  if (!pid) throw Error('当前未连接服务')
  const body = typeof payload === 'string' ? { dataUrl: payload } : payload
  return api(`./api/t05/projects/${encodeURIComponent(pid)}/assets${purpose==='prepress'?'?purpose=prepress':''}`, body, 60000)
}
async function persistImage(dataUrl, img) {
  try {
    const out = await uploadAsset(dataUrl)
    if (img) photos.set(out.url, Promise.resolve(img))
    return out.url
  } catch (e) { toast('图片暂存在本页：' + e.message); return dataUrl }
}
async function shareHref(path) {
  const u = new URL(path, location.href)
  if (/^(127\.0\.0\.1|localhost)$/.test(u.hostname)) {
    try { const info = await api('./api/lan-info'); if(info.baseUrl) return new URL(path,info.baseUrl.endsWith('/')?info.baseUrl:info.baseUrl+'/').href } catch {}
  }
  return u.href
}

// ---------- 撤销 ----------
const snap = () => JSON.stringify({ variants: P.variants, active: P.active, venueIndex: P.venueIndex, customPhoto: P.customPhoto, customPhotoUrl: P.customPhotoUrl, planRefUrl: P.planRefUrl, planBounds:P.planBounds||null })
function pushUndo() { editContext=null; pristine = false; undoStack.push(snap()); if (undoStack.length > 60) undoStack.shift() }
function undo() {
  const last = undoStack.pop()
  if (!last) return toast('没有可以撤销的操作')
  Object.assign(P, JSON.parse(last)); selected = null; editContext=null
  $('said').hidden=true
  refresh({ fade: true }); toast('已撤销')
}
export function commit(mutate, msg, opts = {}) {
  pushUndo()
  let out
  try { out = mutate() } catch (e) { undoStack.pop(); toast(e.message); return }
  refresh({ fade: true, ...opts })
  if (msg) toast(msg, { label: '撤销', run: undo })
  return out
}

// ---------- 渲染 ----------
let renderSeq = 0
async function paintRender(fade) {
  const s = cur(), c = $('renderCanvas'), f = $('fadeCanvas')
  const seq = ++renderSeq
  const img = await loadImage(photoSrc(s)).catch(() => null)
  if (seq !== renderSeq) return
  const W = 1600, H = img ? Math.round(W * img.height / img.width) : 1000
  $('frame').style.aspectRatio = `${W}/${H}`
  if (fade && c.width === W && c.height === H) {
    f.width = W; f.height = H; f.getContext('2d').drawImage(c, 0, 0)
    f.classList.add('show'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('show')))
  }
  c.width = W; c.height = H
  renderScene(s, c, img, { original, calibrate: calibrating })
}
function syncPlanRef() {
  const url = P.planRefUrl || ''
  if (url === planRefKey) return
  planRefKey = url; planRef = null
  if (url) loadImage(url).then(im => { if (planRefKey === url) { planRef = im; if (view === 'plan') paintPlan() } }).catch(() => {})
}
function paintPlan() {
  const c = $('planCanvas')
  c.width = 1600; c.height = Math.round(1600 * ($('frame').clientHeight / Math.max(1, $('frame').clientWidth)) || 1000)
  const bounds=planWindow(P.planBounds,cur(),planRef)
  $('alignPlan').textContent=!P.planRefUrl?'导入底图':bounds?'重校底图':'校准底图'
  $('alignPlan').classList.toggle('needs-align',Boolean(P.planRefUrl&&!bounds))
  drawPlan(cur(), c, { selected, ref: planRef, bounds, interactive:true })
}
async function openAlign(){
  if(!P.planRefUrl)return $('planFile').click()
  const token=projectId,url=P.planRefUrl
  let img
  try{img=await loadImage(url)}catch{return toast('参考图未能载入，请在场地设置中更换图纸')}
  if(token!==projectId||url!==P.planRefUrl)return
  planRef=img;planRefKey=url
  alignPlan(img,cur(),P.planBounds,bounds=>{
    if(token===projectId&&url===P.planRefUrl)commit(()=>{P.planBounds=bounds},'已按实测范围对齐底图')
  })
}
async function paint3d() {
  if (!model3d) {
    const { mountModel3D, VIEWS } = await import('./model3d.js')
    if (model3d) return model3d.update(cur())
    if (view !== '3d') return
    model3d = mountModel3D($('view3d'))
    $('cams').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-cam="${k}" class="${k === 'entry' ? 'on' : ''}">${v}</button>`).join('')
    $('cams').onclick = e => {
      const b = e.target.closest('button'); if (!b) return
      model3d.setView(b.dataset.cam)
      for (const x of $('cams').children) x.classList.toggle('on', x === b)
    }
  }
  model3d.update(cur())
}
function paintView(fade) {
  $('renderCanvas').hidden = view !== 'render'
  $('fadeCanvas').hidden = view !== 'render'
  $('planCanvas').hidden = view !== 'plan'
  $('view3d').hidden = view !== '3d'
  $('frameHint').hidden=view!=='render'||original
  $('alignPlan').hidden=view!=='plan'
  $('origToggle').closest('label').hidden=view==='plan'
  $('origToggle').closest('label').style.visibility = view === 'render' ? 'visible' : 'hidden'
  if (view !== 'render' && calibrating) closeCalib(false)
  if (view === 'render') return paintRender(fade)
  if (view === 'plan') return paintPlan()
  return paint3d().catch(() => toast('这台设备暂时打不开 3D，可先用效果图'))
}
function setView(next) {
  view = next
  for (const x of $('viewSeg').children) x.classList.toggle('on', x.dataset.view === view)
  paintView(false)
}

function paintTabs() {
  const base = bill(P.variants[0]).totalCents
  $('variants').innerHTML = P.variants.map((v, i) => {
    let total = 0; try { total = bill(v).totalCents } catch {}
    const d = total - base
    const delta = i && d ? `<span class="delta ${d < 0 ? 'down' : 'up'}">${d < 0 ? '−' : '+'}${cash(Math.abs(d)).slice(1)}</span>` : ''
    return `<div class="tab ${i === P.active ? 'on' : ''}" data-i="${i}" role="button" tabindex="0"><span>${esc(v.name)}</span><span class="price">${cash(total)}</span>${delta}${P.variants.length > 1 ? `<span class="x" data-del="${i}" title="删除这个方案">${icons.close}</span>` : ''}</div>`
  }).join('') + (P.variants.length < LETTERS.length ? `<button class="tab add" id="addVariant" type="button">${icons.plus}新增方案</button>` : '')
}

const num = v => Number.isFinite(Number(v)) ? Number(v) : ''
function pointEditor(p) {
  const f = (k, label, v, step, min) => `<label>${label}<input data-f="${k}" type="number" inputmode="decimal" step="${step}" min="${min}" value="${num(v)}"></label>`
  return `<div class="it-edit" data-edit="${esc(p.id)}">
    <label class="wide">名称<input data-f="name" maxlength="24" value="${esc(p.name)}"></label>
    <label class="wide check"><input data-f="locked" type="checkbox" ${p.locked?'checked':''}>锁定点位，跳过口语改动和自动减配</label>
    ${f('length', '长 (米)', p.length, 0.1, 0.1)}${f('width', '高/宽 (米)', p.width, 0.05, 0.02)}${f('depth', '深 (米)', p.depth, 0.05, 0.02)}${f('qty', '数量', p.qty, 1, 1)}
  </div>`
}
function paintSide(b) {
  const s = cur()
  $('totalNum').textContent = cash(b.totalCents)
  $('stageStats').innerHTML=`<span>${s.w} × ${s.d} 米</span><span>${s.people} 人</span><span>${s.pt.length} 处布置</span><span>${b.rows.length} 项费用</span>`
  const diff = s.budget * 100 - b.totalCents
  $('budgetDiff').className = 'diff' + (s.budget && diff < 0 ? ' over' : '')
  $('budgetDiff').textContent = s.budget ? (diff >= 0 ? `预算 ${cashShort(s.budget * 100)} · 还剩 ${cash(diff)}` : `预算 ${cashShort(s.budget * 100)} · 超出 ${cash(-diff)}`) : '未设预算'
  $('swatches').innerHTML = themes.map((t, i) => `<button class="sw ${i === s.theme ? 'on' : ''}" data-theme="${i}" title="${t[0]}" style="background:linear-gradient(135deg,${t[1]} 55%,${t[2]} 55%)"></button>`).join('')
  $('chips').innerHTML = chipsFor(s.lighting).map(([l, t]) => `<button class="chip" type="button" data-text="${esc(t)}">${esc(l)}</button>`).join('')
  $('lightSeg').innerHTML = Object.entries(lightings).map(([k, v]) => `<button data-light="${k}" class="${k === s.lighting ? 'on' : ''}">${v}</button>`).join('')
  const rows = new Map(b.rows.map(r => [r.id, r]))
  const money = id => { const r = rows.get(id); return r ? cash(r.subtotalCents) : '' }
  const detail = p => `<div class="it ${p.id === selected ? 'sel' : ''}" data-id="${p.id}" tabindex="0"><div class="nm" title="${esc(p.name)} · ${esc(p.id)}">${esc(p.name)}${selected===p.id?`<small>${esc(p.id)}</small>`:''}</div>
      <div class="stepper"><button data-q="-1" title="减少">${icons.minus}</button><span>${p.qty}</span><button data-q="1" title="增加">${icons.plus}</button></div>
      <div class="money">${money(p.id)}</div><button class="del" data-del="${p.id}" title="删掉">${icons.close}</button></div>` + (p.id === selected ? pointEditor(p) : '')
  const groups=new Map()
  for(const p of s.pt){
    const name=String(p.name).replace(/\s+\d+$/,'')
    const key=JSON.stringify([name,p.type,p.length,p.width,p.depth,rows.get(p.id)?.unitCents])
    if(!groups.has(key))groups.set(key,{name,points:[]})
    groups.get(key).points.push(p)
  }
  const expanded=new Set([...$('items').querySelectorAll('details[open]')].map(el=>el.dataset.group))
  const pts=[...groups.values()].map(({name,points})=>{
    if(points.length===1)return detail(points[0])
    const qty=points.reduce((n,p)=>n+p.qty,0)
    const subtotal=points.reduce((n,p)=>n+(rows.get(p.id)?.subtotalCents||0),0)
    const id=points[0].id
    return `<details class="material-group" data-group="${esc(id)}" ${expanded.has(id)||points.some(p=>p.id===selected)?'open':''}>
      <summary><span>${esc(name)}</span><strong>× ${qty}</strong><b>${cash(subtotal)}</b>${icons.chevron}</summary>${points.map(detail).join('')}</details>`
  }).join('')
  const extras = (s.extraItems || []).map((x, i) => {
    const r = rows.get(x.id)
    const spec = r?.mode === 'area' ? `${num(x.length)}×${num(x.width)} 米` : `${x.qty ?? 1} ${esc(x.unit || '项')}`
    return `<div class="it extra" data-x="${i}"><div class="nm" title="${esc(x.id)}">${esc(x.name)}</div><div class="spec">${spec}</div><div class="money">${money(x.id)}</div><button class="del" data-xdel="${i}" title="删掉">${icons.close}</button></div>`
  }).join('')
  const svc = (s.services || []).map(v => `<div class="it svc" data-svc="${esc(v.id)}"><div class="nm">${esc(v.name)}<small>${esc(v.unit)}</small></div>
      <div class="stepper"><button data-sq="-1" title="减少">${icons.minus}</button><span>${v.qty}</span><button data-sq="1" title="增加">${icons.plus}</button></div><div class="money">${money(v.id)}</div><div></div></div>`).join('')
  const design = b.rows.filter(r => r.id === 'D01' || r.id === 'D02').map(r =>
    `<div class="it fixed"><div class="nm">${esc(r.name)}<small>${r.qty}${esc(r.itemUnit || r.unit)}</small></div><div></div><div class="money">${cash(r.subtotalCents)}</div><div></div></div>`).join('')
  $('items').innerHTML = pts + (extras ? `<div class="it-sec">自定义增项</div>${extras}` : '') +
    `<div class="it-sec">人工、运输与设计</div>${svc}${design}<label class="it toggle"><input type="checkbox" id="surChk" ${s.surcharge ? 'checked' : ''}>含设计服务费</label>`
}

// 布置建议（服务端 AI 优先，离线回落本地判断）
let adviceTimer
function guardsForAdvice(s) {
  const ctx=activeEditContext(s)
  const protectedIds=s.pt.filter(p=>lockedPoint(s,p,ctx,true)).map(p=>p.id)
  const protectedTypes=Object.keys(kinds).filter(type=>lockedPoint(s,{type},ctx))
  return {protectedIds,protectedTypes}
}
const adviceScene=s=>({...sceneLite(s),zones:s.zones,...guardsForAdvice(s)})
function scheduleAdvice() {
  clearTimeout(adviceTimer)
  adviceTimer = setTimeout(async () => {
    const scene=adviceScene(cur()), key = JSON.stringify(scene)
    if (key === lastAdviceKey) return
    lastAdviceKey = key
    let v
    try { v = await api('./api/ai/think', { input: { scene } }, 1450) } catch { v = adviseScene(scene) }
    if (key !== lastAdviceKey||key!==JSON.stringify(adviceScene(cur()))) return
    paintAdvice(v, key)
  }, 500)
}
function paintAdvice(v, key) {
  const el = $('advice'), warn = v.decision !== 'LOOKS_GOOD'
  el.className = 'advice' + (warn ? ' warn' : '')
  const kept = keptKey === key
  const msg=v.verdict_label||v.reasoning
  el.innerHTML = `<div class="who">布置建议</div><div class="line">${icons.dot}<span>${esc(msg)}</span></div>` +
    (warn && !kept ? `<div class="acts">${v.fix ? '<button class="btn small primary" data-fix>一键调整</button>' : ''}<button class="btn small" data-keep>按当前保留</button></div>` : kept ? '<div class="who">已按当前方案保留</div>' : '')
  el.querySelector('[data-fix]')?.addEventListener('click', () => {
    // 建议只是提示。在原场景重算后，仍走相同的差异、版本锁和持久化路径。
    const scene=adviceScene(cur())
    if (key!==JSON.stringify(scene)) return toast('点位已有变化，请等待重新核对')
    const local=adviseScene(scene).fix
    if (!local || JSON.stringify(local.actions)!==JSON.stringify(v.fix?.actions)) return toast('建议已变化，请重新核对')
    return runText('应用布置建议',{quick:true,adjustment:local.actions})
  })
  el.querySelector('[data-keep]')?.addEventListener('click', async () => {
    keptKey = key; paintAdvice(v, key)
    api('./api/ai/override', { proposalId: P.proposalId, decision: 'KEEP_AS_IS', reason: '设计师确认保留：' + v.verdict_label }).catch(() => {})
    toast('已记下：按当前方案保留')
  })
}
export const sceneLite = s => ({ id: s.id, venue: s.venue, title: s.title, kind: s.kind, w: s.w, d: s.d, people: s.people, budget: s.budget, theme: s.theme, lighting: s.lighting, taxRate: s.taxRate, surcharge: s.surcharge, prices: s.prices, pt: s.pt, services: s.services, extraItems: s.extraItems || [] })

// ---------- 持久化与客户端实时同步 ----------
// 先保存本地项目。只有设计师主动发布才变更甲方所见版本。
let saveTimer, syncTimer, lastSync='', saveChain=Promise.resolve(), lastSave='', flow={}, device=false
let sending=null, pendingKey='', pendingContent=''
const unique=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
function updateFlow(f){
  if(!f)return
  const prior=flow.key
  flow=f
  if(prior&&flow.key!==prior){
    if(meta)meta.latestSignoff=flow.signed
    crewRecords=[]
    for(const m of Object.values(stepMods))m.stale=true
  }
  if(meta)meta.latestSignoff=flow.signed||null
  if(f.signed?.variantId&&P&&cur().id!==f.signed.variantId && JSON.stringify(P)===lastSave){
    const n=P.variants.findIndex(v=>v.id===f.signed.variantId)
    if(n>=0){P.active=n;lastSave=JSON.stringify(P);selected=null;refresh()}
  }
  crew=f.progress?.summary||crew
  if(P)paintProject()
}
async function reloadFlow(){
  const pid=projectId
  const f=await api('./api/t05/workflow')
  if(pid!==projectId)throw Error('已切换项目，请重新操作')
  if(flow.key&&f.key!==flow.key)throw Error('项目有新版本，请刷新后操作')
  updateFlow(f)
  return f
}
function saveNow(){
  clearTimeout(saveTimer)
  if(!projectId||!P||pristine)return Promise.resolve()
  const pid=projectId, data=JSON.stringify(P)
  const next=saveChain.catch(()=>{}).then(async()=>{
    if(pid!==projectId||lastSave===data)return
    if(data!==pendingContent){pendingContent=data;pendingKey=unique()}
    const r=await api('./api/t05/project',{project:JSON.parse(data),baseKey:flow.key||'',idempotencyKey:pendingKey})
    if(pid!==projectId)return
    lastSave=data; pendingKey=''; pendingContent=''
    updateFlow(r.workflow)
    if(step==='prepress')stepMods.prepress?.render()
  })
  saveChain=next
  return next
}
function scheduleSave(){
  clearTimeout(saveTimer)
  // 打开尚未保存的示例后，仅预览或询价不应把默认布置写入版本历史。
  if (!flow.key && !lastSave && !undoStack.length) return
  if(pristine||!projectId||JSON.stringify(P)===lastSave)return
  saveTimer=setTimeout(()=>saveNow().catch(e=>toast('保存未完成，'+e.message,{label:'重试',run:scheduleSave},7000)),380)
}
async function shots(s, W = 1280) {
  const img = await loadImage(photoSrc(s)).catch(() => null)
  const H = img ? Math.round(W * img.height / img.width) : Math.round(W * 0.625)
  const rc = board(W, H); renderScene(s, rc, img)
  const pc = board(Math.round(W * 0.9375), Math.round(W * 0.625)); drawPlan(s, pc)
  return { renderImage: rc.toDataURL('image/jpeg', 0.82), mapImage: pc.toDataURL('image/jpeg', 0.86) }
}
async function variantPayload(v) {
  const b = bill(v), img = await shots(v, 960)
  return { id: v.id, name: v.name, lighting: lightings[v.lighting], themeName: themes[v.theme][0], totalCents: b.totalCents,
    concept: describe(v), highlights: highlights(v), categories: categoriesOf(b), ...img }
}
async function clientPayload(live, all) {
  const s = cur(), b = bill(s)
  const prod = inspectProduction(s)
  const out = {
    id: P.proposalId, live, title: s.title, venue: s.venue, kind: s.kind, w: s.w, d: s.d, people: s.people, budget: s.budget,
    variantName: s.name, lighting: lightings[s.lighting], themeName: themes[s.theme][0],
    concept: describe(s), highlights: highlights(s), schedule: schedule(s).map(({ time, action }) => ({ time, action })),
    totalCents: b.totalCents, taxRate: s.taxRate, categories: categoriesOf(b), ...(await shots(s)),
    internal: { quote: quoteDraft(s), powerKw: prod.powerKw, needPowerSpec: prod.needPower, aisleWidth: prod.aisle, prices: b.rows.map(r => ({ code: r.material, unitCents: r.unitCents })) }
  }
  if (all) {
    out.variants = []
    for (const v of P.variants) out.variants.push(await variantPayload(v))
  }
  return out
}
async function publish(live, all = false) {
  if(sending)return sending
  sending=(async()=>{
    await saveNow()
    if(!flow.key||!shareKeys?.clientToken)throw Error('请先保存项目并生成专属链接')
    if(flow.strict&&!flow.approved)throw Error('请先在版本与审批中复核本版')
    const pid=projectId, s=cur(), revisionKey=flow.key, saved=JSON.stringify(P)
    const payload=await clientPayload(live, all)
    if(projectId!==pid||JSON.stringify(P)!==saved||revisionKey!==flow.key)throw Error('方案已经更新，请重新发送')
    const key=revisionKey+'.'+(all?'all':'one')
    const out=await api('./api/proposals',{...payload,revisionKey,idempotencyKey:key},30000)
    published=true
    if(!clientStream)listenClient()
    await reloadFlow()
    paintSign()
    toast(out.duplicate?'甲方链接已是该版本':`已发布提案第 ${out.version} 版，可复制链接或请甲方扫码`)
    return out
  })()
  try{return await sending}finally{sending=null}
}

export function refresh(opts = {}) {
  if(trial&&!trial.current())clearTrial()
  const s = cur()
  let b
  try { b = bill(s) } catch (e) { toast(e.message); return }
  syncPlanRef()
  if (step === 'plan') { paintView(opts.fade); paintSide(b); paintTabs() }
  $('venueSel').value = s.customPhoto || !s.photo ? 'custom' : String(P.venueIndex)
  scheduleAdvice(); scheduleSave()
  for (const m of Object.values(stepMods)) m.stale = true
  if (step !== 'plan') stepMods[step]?.render()
  paintProject(); updateCrew()
}

// ---------- 一句话改方案 ----------
function nextLetter() { return LETTERS.find(l => !P.variants.some(v => v.id === l)) }
let editContext=null, turn=0, savingEdit=false
function activeEditContext(s) {
  return editContext?.scene===s && editContext.receiptId===(flow.signed?.id||'') && editContext.key===(flow.key||'') ? editContext.value : {}
}

// 复用普通编辑的版本锁、幂等键及保存队列。写入完成前不在界面替换方案或新增撤销记录。
async function commitChange(result, current, key, receiptId) {
  const project={...P,variants:[...P.variants]}, pid=projectId
  if (result.mode==='variant') project.active=project.variants.length
  project.variants[project.active]=result.next
  const data=JSON.stringify(project)
  const save=saveChain.catch(()=>{}).then(async()=>{
    if (!current()) throw Error('方案或输入已变化，请重新提交')
    let updated
    if (pid) {
      const out=await api('./api/t05/project',{project,baseKey:key,receiptId,idempotencyKey:unique()})
      if (out.ok!==true || !out.workflow?.key || out.workflow.totalCents!==result.quote.afterCents ||
          out.workflow.activeId!==result.next.id) throw Error('保存结果与试算不符，请刷新核对')
      if (pid!==projectId) return false
      updated=out.workflow
      lastSave=data
      if (!current()) {
        updateFlow(updated)
        throw Error('保存期间方案有其他变化，已保留本页输入，请核对最新版本')
      }
    }
    pushUndo()
    P.variants=project.variants
    P.active=project.active
    selected=null
    if (updated) updateFlow(updated)
    refresh({fade:true})
    return true
  })
  saveChain=save
  return save
}

let trial=null
function clearTrial(){
  trial=null
  const box=$('trial')
  if(box){box.hidden=true;box.replaceChildren?.()}
}
function showTrial(candidate,scene,reason='',voiceStamp=''){
  if(!candidate?.changed)return
  const same=snap(),key=flow.key||'',receiptId=flow.signed?.id||'',pid=projectId
  const ticket={candidate,scene,reason,key,receiptId,voiceStamp}
  const current=()=>trial===ticket && cur()===scene && snap()===same && key===(flow.key||'') &&
    receiptId===(flow.signed?.id||'') && projectId===pid
  ticket.current=current;trial=ticket
  const close=()=>{
    if(trial!==ticket)return
    editContext=null;clearTrial()
    $('said').textContent='已保留当前方案，本次没有变更。'
  }
  trialView($('trial'),{scenes:[scene,candidate.next],quote:candidate.quote,
    photo:loadImage(photoSrc(scene)).catch(()=>null),extra:reason,current,alternate:!!nextLetter(),close,
    accept:variant=>adoptTrial(ticket,variant)})
}
async function adoptTrial(ticket,variant=false){
  if(!ticket||!ticket.current()||savingEdit){clearTrial();return toast('方案已经变化，请重新试算')}
  const letter=variant?nextLetter():null
  if(variant&&!letter)return toast('已有 5 个方案，请先整理方案')
  const result=clone(ticket.candidate)
  if(variant){
    result.mode='variant'
    Object.assign(result.next,{id:letter,name:'方案 '+letter,version:1})
  }
  savingEdit=true
  clearTimeout(saveTimer)
  try{
    if(!await commitChange(result,ticket.current,ticket.key,ticket.receiptId))return
    const message=(projectId?'已保存第 '+flow.revision+' 版':'本页已更新，尚未保存')+' · '+cur().name+'。含税报价 '+cash(bill(cur()).totalCents)+'。可撤销上一步。'
    $('said').textContent=message;$('said').hidden=false
    talk?.finish(message)
    return message
  }catch(error){
    clearTrial()
    const msg=error.status===409?'版本已变化，请刷新后重新试算。':error.message
    $('said').textContent=msg;$('said').hidden=false;talk?.finish(msg)
  }finally{savingEdit=false}
}
function showComparison(result) {
  clearTrial()
  const before=snap(),key=flow.key,pid=projectId
  const ticket={current:()=>trial===ticket && projectId===pid && flow.key===key && snap()===before}
  trial=ticket
  trialView($('trial'),{scenes:result.scenes,labels:result.labels,quote:result.quote,
    photo:result.samePhoto?loadImage(photoSrc(cur())).catch(()=>null):Promise.resolve(null),
    current:ticket.current,close:clearTrial})
}
async function compareHistory(request){
  if(request.error)throw Error(request.error)
  const ids=new Set(request.compare || [request.layout,request.color].filter(Boolean))
  const versions=await Promise.all([...ids].map(async n=>(await api('./api/t05/versions/'+n)).version))
  return historicalChange(P,request,versions,activeEditContext(cur()))
}

function chooseMaterial(item,scene,current,say) {
  const wrap=$('trial')
  const guards=guardsForAdvice(scene)
  const options=materials(item.unit).filter(a=>!guards.protectedTypes.includes(a.type))
  if(!options.length)return say('这个单位没有可变更的物料，请先核对单位和需保留的项目。')
  const msg='「'+item.phrase+'」不在物料表中。请先选一个同类物料试算，当前方案未动。'
  say(msg)
  const root=document.createElement('div')
  root.className='match-material'
  const make=(name,text)=>{const e=document.createElement(name);e.textContent=text;root.append(e);return e}
  make('b',(item.op==='add'?'增加':'减少')+item.qty+item.unit+item.phrase)
  const hint=make('small','可自行选类。使用 AI 时只发送「'+item.phrase+'」和单位「'+item.unit+'」，请勿提交保密词。')
  hint.setAttribute('role','status')
  const pick=make('select','')
  pick.setAttribute('aria-label','按哪种物料试算')
  pick.add(new Option('选择现有物料',''))
  for(const {type,label} of options)pick.add(new Option(label,type))
  const billed=make('input','')
  billed.type='number';billed.min='1';billed.max='500';billed.step='1'
  billed.inputMode='numeric';billed.hidden=true
  let suggested=null
  const unitFor=type=>kinds[type]?.[5]
  function promptUnit(type){
    const u=unitFor(type)
    billed.hidden=!u||u===item.unit
    billed.value=''
    if(!billed.hidden){
      const label='请输入计费数量（'+u+'）'
      billed.setAttribute('aria-label',label);billed.placeholder=label
      hint.textContent=(type===suggested?'AI 建议按「'+typeName(type)+'」试算。':'')+'原话是 '+item.qty+item.unit+'，价目表按「'+u+'」收费，请先核对实际计费数量。'
    }
  }
  const button=(name,fn)=>{const e=make('button',name);e.type='button';e.onclick=fn;return e}
  const valid=()=>current() && root.isConnected && !$('askInput').value.trim()
  function preview(type,auto){
    if(!valid())return toast('方案或输入已变化，请重新说明需求。')
    const count=unitFor(type)===item.unit?item.qty:billed.valueAsNumber
    if(!Number.isSafeInteger(count)||count<1||count>500){hint.textContent='请填写 1 至 500 的整数计费数量。';billed.focus();return}
    const intent=prepareMaterial({...item,qty:count},type,guards)
    if(!intent){hint.textContent='请先选择一种可用的物料。';return}
    const result=planChange(scene,intent)
    if(!result.changed){hint.textContent=result.message;return}
    const reason=(auto?'AI 建议':'已选择')+'按「'+typeName(type)+'」估算「'+item.phrase+'」，不含定制差价。'+(billed.hidden?'':'原话 '+item.qty+item.unit+'，按核对的 '+count+unitFor(type)+' 计费。')
    showTrial(result,scene,reason)
    say(reason+'只作试算。'+result.message)
  }
  const smart=button('让 AI 匹配并试算',async()=>{
    if(!valid())return toast('请先核对当前需求。')
    smart.disabled=true
    hint.textContent='正在查找同类物料，仍可手选。'
    let result
    try{result=await api('./api/ai/material',{phrase:item.phrase,unit:item.unit,consent:true},9500)}catch{}
    if(!valid()||pick.value)return
    smart.disabled=false
    if(!options.some(o=>o.type===result?.type)){hint.textContent='没有找到确定的对应项，请手动选类。';return}
    suggested=result.type
    if(unitFor(suggested)!==item.unit){
      pick.value=suggested;smart.disabled=true;manual.disabled=false
      promptUnit(suggested)
      return
    }
    preview(result.type,true)
  })
  const manual=button('按所选试算',()=>preview(pick.value,pick.value===suggested))
  manual.disabled=true
  pick.onchange=()=>{manual.disabled=!pick.value;smart.disabled=!!pick.value;hint.textContent=pick.value?'仅按现有价目表试算。':'请选择或匹配同类物料。';promptUnit(pick.value)}
  button('取消',()=>{clearTrial();if(current())say('已取消匹配，当前方案未改。')})
  wrap.replaceChildren(root);wrap.hidden=false
  return msg
}

// A phone turn can compare the current scene with a copy. Only the existing
// acceptance buttons may change the project, including signed versions.
function previewCall(text){
  talk?.start()
  const say=message=>{
    $('said').hidden=false;$('said').textContent=message
    talk?.finish(message)
  }
  const scene=cur()
  if(!scene||savingEdit)return say('请等方案准备好后再试。')
  if(!text||text.length>300)return say('请分次说出物料和数量。')
  if(/^(取消|算了|不要了|撤销)(试算|预览)?[。！!]?$/u.test(text)){
    clearTrial();return say('已取消试算，方案未改。')
  }
  const context={...activeEditContext(scene),selected}
  const intent=parseRequest(text,scene,context)
  if(intent.confirmedPreview||intent.mode==='undo'||/确认采用|采用试算|应用试算|确认应用|确认执行|按刚才|恢复版本/.test(text))
    return say('通话只做试算。请在页面上核对并确认。')
  const query=['change','variant'].includes(intent.mode)?{...intent,mode:'preview',preview:intent}:intent
  let copy
  const result=planChange(scene,query,{context,letter:nextLetter()||null,paintPreview:value=>{copy=value}})
  if(copy){
    showTrial({...result,changed:true,next:copy,mode:'change'},scene,'口述试算，核对后再选择是否采用。')
  }else if(query.mode!=='query')clearTrial()
  say(result.message)
}

async function runText(text, { asVariant=false, quick=false, adjustment }={}) {
  text=String(text||'').trim()
  const input=$('askInput'), form=$('askForm'), output=$('said')
  if (!text && !asVariant) { input.focus(); return }
  if (savingEdit) return toast('正在保存上一项，已保留输入，请稍后提交')
  const token=++turn, s=cur(), previous=snap(), pid=projectId, initialInput=input.value
  const key=flow.key||'', receiptId=flow.signed?.id||'', target=selected
  const current=()=>token===turn && pid===projectId && P && s===cur() && previous===snap() &&
    key===(flow.key||'') && receiptId===(flow.signed?.id||'') && target===selected
  const context={...activeEditContext(s),selected}
  const say=(message,clear=true)=>{
    if (token!==turn || pid!==projectId) return
    output.hidden=false
    output.textContent=message
    if (clear && !quick && input.value===initialInput && initialInput.trim()===text) input.value=''
    talk?.finish(message)
    return message
  }
  talk?.start()
  try {
    if (text.length>300) return say('请分批说明修改要求，每次最多 300 字。',false)
    if(trial && /^(?:确认采用|采用试算|应用试算|按刚才的试算执行|确认应用预览)[。！!]?$/u.test(text)){
      if (input.value.trim()===text)input.value=''
      if(!trial.candidate)return say('当前仅对比已保存的方案，没有待采用的试算。')
      return await adoptTrial(trial,asVariant)
    }
    clearTrial()
    const comparison=!quick&&variantComparison(text,P)
    if(comparison){
      if(comparison.error)return say(comparison.error)
      showComparison(comparison)
      return say(comparison.message)
    }
    const historic=!quick&&versionRequest(text,flow.revision)
    if(historic){
      form.classList.add('busy')
      output.hidden=false;output.textContent='正在核对当前项目的版本记录…'
      const restored=await compareHistory(historic)
      if(!current()||input.value!==initialInput)return say('版本或输入已变化，请重新核对。',false)
      if(restored.mode==='compare'){
        showComparison(restored)
        return say(restored.message)
      }
      editContext=null
      showTrial(restored,s,'不替换签收记录。采用后保存为新版本，须重新核对。')
      return say(restored.message)
    }
    const local=adjustment ? {mode:'change',actions:adjustment,...guardsForAdvice(s),subjects:[]} : parseRequest(text,s,context,asVariant)
    const mention=!quick && !asVariant && local.mode==='clarify' && itemPhrase(text)
    if(mention)return chooseMaterial(mention,s,current,say)
    if (local.mode==='undo') {
      if (!undoStack.length) return say('没有可以撤销的操作。')
      undo()
      return say('已撤销上一步。当前含税报价 '+cash(bill(cur()).totalCents)+'。')
    }
    let reply
    const draft=!key || JSON.stringify(P)!==lastSave
    if (pid && text && !quick && !local.confirmedPreview) {
      form.classList.add('busy')
      const line=local.mode==='preview' || local.mode==='query' ? '正在按当前价目表试算。' : '正在核对点位和变更要求。'
      output.textContent=line
      output.hidden=false
      talk?.write(line)
      try {
        reply=await api('./api/ai/modify',{text,state:editState(s,context,draft),draft,asVariant,baseKey:key,receiptId},10000)
      } catch (e) {
        // 掉线和推理超时可在本页复算。权限、项目冲突等业务拒绝不得转成本地写入。
        if (e.status || !(e.status===0 || e instanceof TypeError)) throw e
      }
    }
    if (!current() || !quick && input.value!==initialInput) return say('方案或输入已变化，请重新提交。',false)
    let drawing
    const {intent,result}=reconcileChange(s,local,reply,{letter:nextLetter()||null,context,key,receiptId,draft,paintPreview:next=>{drawing=next}})
    const value=nextContext(s,intent,result,context)
    if (!result.changed) {
      editContext={scene:s,key,receiptId,value}
      if (result.mode==='keep' && (intent.protectedTypes.length || intent.protectedIds.length)) {
        const scene=adviceScene(s)
        lastAdviceKey=JSON.stringify(scene)
        paintAdvice(adviseScene(scene),lastAdviceKey)
      }
      if(drawing)showTrial({...result,changed:true,next:drawing,mode:'change'},s,receiptId?'当前版本已签收。采用后生成新版本，不沿用旧签收。':'')
      if (result.pending && !quick) input.focus()
      return say(result.message+(value.preview?' 可继续说“按刚才的试算执行”。':''))
    }
    savingEdit=true
    clearTimeout(saveTimer)
    if (!await commitChange(result,current,key,receiptId)) return
    editContext={scene:cur(),key:flow.key||'',receiptId:flow.signed?.id||'',value}
    const status=pid ? '已更新 · 第 '+flow.revision+' 版 · '+cur().name+'。' : '本页试改，尚未保存。'
    return say(status+result.message+'可撤销上一步。')
  } catch (error) {
    if (savingEdit && pid===projectId && cur()===s && !pristine) scheduleSave()
    return say('未完成修改。'+(error.status===409?'当前版本有变化，请刷新后核对。':error.message),false)
  } finally {
    if (token===turn) { savingEdit=false; form.classList.remove('busy') }
  }
}

// ---------- 导出（正式项目带公司抬头） ----------
const brandOpt = () => ({ brandName: ent.brand.brandName || '', contactPhone: ent.brand.contactPhone || '', isOfficial: isOfficial() })
async function exportRender() {
  const s = cur()
  if (view === '3d' && model3d) return new Promise(ok => model3d.snapshot().toBlob(b => { saveFile(b, `${s.title}_${s.name}_3D视角.png`); ok() }))
  const img = await loadImage(photoSrc(s)).catch(() => null)
  const c = board(1920, img ? Math.round(1920 * img.height / img.width) : 1200); renderScene(s, c, img)
  c.toBlob(b => saveFile(b, `${s.title}_${s.name}_效果图.png`))
}
async function doExport(kind) {
  if(['paper','contract'].includes(kind))return records.paper(kind==='paper'?'quote':kind)
  await saveNow()
  if(['quote','materials','zip'].includes(kind)&&((flow.strict&&!flow.approved)||!flow.auditOk||!ctx.canPrint()))throw Error('请核对本版报价并完成必要审批后再导出')
  const s = cur(), b = bill(s), name = `${s.title}_${s.name}`
  if (kind === 'render') return exportRender()
  if (kind === 'plan') { const c = planSheet(s,flow.revision,!!planWindow(P.planBounds,s,planRef)); return c.toBlob(x => saveFile(x, `${name}_平面图.png`)) }
  const official = isOfficial()
  const version=flow.revision?'第 '+flow.revision+' 版 · '+s.name:s.name
  const wb = () => books({ ...b, version, materials: materialList(s,b), notes: official ? '' : '仅示例价目，不外传历史报价单' }, zipSync, strToU8, brandOpt())
  if(kind==='materials')return saveFile(wb().materials,`${name}_物料清单.xlsx`,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  if (kind === 'quote') return saveFile(wb().quote, `${name}_报价表.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  if (kind === 'dxf') return saveFile(buildConstructionDXF(s, flow.revision), `${name}_平面图.dxf`, 'application/dxf')
  if (kind === 'zip') {
    const img = await loadImage(photoSrc(s)).catch(() => null)
    const rc = board(1920, img ? Math.round(1920 * img.height / img.width) : 1200); renderScene(s, rc, img)
    const pc = planSheet(s,flow.revision,!!planWindow(P.planBounds,s,planRef))
    const w = wb()
    const readme = [`${s.title} · ${s.name}`, describe(s), `含税总价 ${cash(b.totalCents)}（${b.uppercase}）`, `效果图为示意，${WATERMARK}；尺寸以现场复尺为准。`,
      official ? [ent.brand.brandName, ent.brand.contactPhone].filter(Boolean).join('　') : '报价为示例价目，不外传历史报价单。'].filter(Boolean).join('\n')
    const zip = zipSync({
      [`${name}_效果图.jpg`]: dataUrlBytes(rc.toDataURL('image/jpeg', 0.9)),
      [`${name}_平面图.png`]: dataUrlBytes(pc.toDataURL('image/png')),
      [`${name}_报价表.xlsx`]: w.quote, [`${name}_物料清单.xlsx`]: w.materials,
      [`${name}_平面图.dxf`]: strToU8(buildConstructionDXF(s, flow.revision)), '方案说明.txt': strToU8(readme)
    })
    return saveFile(zip, `${name}_全套文件.zip`, 'application/zip')
  }
}

// ---------- 发给客户：专属令牌链接、多方案对比、电子签收 ----------
let shareKeys = null
async function shareTokens(rotate = false) {
  if (!projectId) return null
  const pid=projectId
  const keys=await api(`./api/projects/${encodeURIComponent(pid)}/share-tokens`,rotate?{rotate:true}:{})
  if(projectId!==pid)throw Error('已切换项目')
  shareKeys=keys
  if(rotate&&published)listenClient()
  return keys
}
async function paintShareLink() {
  const k = shareKeys?.clientToken ? '&k=' + encodeURIComponent(shareKeys.clientToken) : ''
  const path = `./client.html?id=${encodeURIComponent(P.proposalId)}${k}`
  const url = await shareHref(path)
  $('shareUrl').value = url
  $('qrBox').innerHTML = window.SAIG_QR_SVG ? window.SAIG_QR_SVG(url, { border: 2 }) : ''
  $('phoneFrame').dataset.src = new URL(path + '&preview=1', location.href).href
  if (!$('sharePhone').hidden) $('phoneFrame').src = $('phoneFrame').dataset.src
}
function paintSign() {
  const so = meta?.latestSignoff
  $('signBox').innerHTML = so
    ? `<div class="sign ok">${icons.sign}<div><b>客户已电子签收</b><span>${esc(so.signerName)}（${esc(so.company)}）· 第 ${so.proposalVersion} 版${so.variantName ? ' · ' + esc(so.variantName) : ''} · ${cash(so.totalCents)} · ${new Date(so.signedAt).toLocaleString('zh-CN', { hour12: false })}</span>
        ${verifyDrawer(so.sha256,esc)}</div></div>`
    : `<div class="sign">${icons.sign}<div><b>等待客户签收</b><span>客户在手机上确认后，这里显示签署人、版本和防篡改摘要</span></div></div>`
}
async function openShare() {
  if(step==='plan'||!stepMods.quote?.verified?.()){
    setStep('quote')
    return toast('请先完成报价核对')
  }
  if(!isOfficial()){
    try{
      const s=cur(),b=bill(s),shot=await shots(s)
      $('sampleShot').src=shot.renderImage
      $('sampleText').textContent=`${s.title} · ${s.name} · ${cash(b.totalCents)}`
      $('sampleDlg').showModal()
    }catch(e){toast(e.message)}
    return
  }
  try{await saveNow();await reloadFlow()}catch(e){return toast(e.message)}
  if(!flow.key)return toast('请先完成项目录入')
  if(flow.strict&&!flow.approved){await records.open();return toast('本版需先完成人工审批')}
  if(!flow.auditOk)return toast('报价与基准价有差异，请在报价核对中修正')
  const dlg = $('shareDlg')
  const n = P.variants.length
  $('shareAll').disabled = n < 2; $('shareAll').checked = n > 1
  $('shareAllText').textContent = n > 1 ? `同时发送全部 ${n} 个方案，客户手机上可对比选版` : '只有一个方案；多存几个方案即可让客户对比选版'
  $('shareUrl').value='';$('qrBox').replaceChildren()
  $('shareState').textContent = '正在生成项目专属链接'
  $('publishBtn').disabled=true
  paintSign()
  if (!dlg.open) dlg.showModal()
  try { await shareTokens() } catch (e) { shareKeys = null; if (e.status !== 401) toast('专属链接暂时生成不了：' + e.message) }
  if(!shareKeys?.clientToken){$('shareState').textContent='专属链接生成失败，请重试';return}
  await paintShareLink()
  $('publishBtn').disabled=false
  if (published) {
    try {
      const st = await api(`./api/proposals/${encodeURIComponent(P.proposalId)}/status?k=${encodeURIComponent(shareKeys.clientToken)}`)
      published = true
      $('shareState').textContent = `甲方可见提案第 ${st.version} 版 · ${{ pending_review: '待确认', change_requested: '已提修改意见', approved: '已确认' }[st.status] || ''}`
    } catch { $('shareState').textContent = '还没有发给客户，点下面的按钮发送第一版' }
  } else {
    $('shareState').textContent = '还没有发给客户，点下面的按钮发送第一版'
  }
  refreshMeta().then(paintSign)
}

// ---------- 项目：切换、新建、复制、归档 ----------
const projLabel = () => {
  const name = meta?.name && meta.name !== '默认项目' && meta.name !== '空白项目' ? meta.name : cur()?.title || ''
  return [isOfficial() ? '正式' : '样例', name]
}
function paintProject() {
  if (!P) return
  const [state, name] = projLabel()
  $('projPill').innerHTML = `<i class="${isOfficial() ? 'on' : ''}"></i><b>${state}</b><span>${esc(name)}</span>${icons.chevron}`
  $('projPill').title = `${state} · ${name}（点此切换或新建项目）`
  paintGuide()
}
async function refreshMeta() {
  if (!projectId) return
  try{await reloadFlow()}catch{}
  try { const r = await api('./api/projects'); const m = r.projects?.find(p => p.id === projectId); if (m) meta = { ...meta, ...m,latestSignoff:flow.signed||null } } catch {}
  paintProject()
}
async function openProjects() {
  const dlg = $('projDlg')
  $('projDup').disabled = !projectId
  $('projList').innerHTML = '<div class="empty">正在读取项目…</div>'
  if (!dlg.open) dlg.showModal()
  let r
  try { r = await api('./api/projects') } catch (e) { $('projList').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return }
  const all = r.projects || [], live = all.filter(p => !p.archived), done = all.filter(p => p.archived)
  const row = (p, actions) => {
    const sample = p.id === 'default' && !ent.onboardingCompleted
    const name = p.id === projectId && (p.name === '默认项目' || p.name === '空白项目') ? cur().title : p.name
    const sub = [p.clientName, p.venue, p.eventDate].filter(Boolean).join(' · ') || (sample ? '演示样例，随时可以回来参考' : '未填客户信息')
    const tags = [p.id === r.activeProjectId ? '<span class="tag ok">当前</span>' : '', sample ? '<span class="tag">样例</span>' : '',
      p.latestSignoff ? `<span class="tag ok" title="可在版本记录中查阅回执">${icons.check}有签收记录</span>` : ''].join('')
    return `<div class="prow ${p.id === r.activeProjectId ? 'on' : ''}"><div class="pmain"><b>${esc(name)}</b><span>${esc(sub)}</span></div><div class="ptags">${tags}</div>${actions ? `<div class="pacts">${actions(p)}</div>` : ''}</div>`
  }
  $('projList').innerHTML = `<div class="plabel">进行中 ${live.length}</div>` +
    live.map(p => row(p, x => (x.id === r.activeProjectId ? '' : `<button class="btn small primary" data-act="${x.id}">切换</button>`) + `<button class="btn small" data-arc="${x.id}">归档</button>`)).join('') +
    (done.length ? `<details class="parc"><summary>已归档 ${done.length}</summary>${done.map(p => row(p)).join('')}</details>` : '')
}
async function switchProject(id, action = 'activate') {
  await saveNow()
  await stepMods.prepress?.flush?.()
  const out = await api(`./api/projects/${encodeURIComponent(id)}/${action}`, {})
  await loadWorkspace(true)
  return out
}

// ---------- 新建活动：粘贴客户需求 → AI 解析 → 建独立工作区 → 落盘场地照 → 生成方案 ----------
let briefScene=null,newFiles={photo:null,plan:null},readImages={},readTurn=0,previousFields={}
function validateVenue(prefix){
  for(const [suffix,label] of [['W','请填写复尺后的宽度（4 至 80 米）'],['D','请填写复尺后的进深（4 至 80 米）'],['People','请填写预计人数（1 至 3000 人）'],['Budget','请填写正确预算，暂未确定可留空']]){
    const input=$(prefix+suffix)
    if(!input.checkValidity()||(suffix==='Budget'&&Number(input.value)>1e10)){
      input.focus();toast(label);return false
    }
  }
  return true
}
async function scanImages(remote=false){
  const token=++readTurn
  const panel=$('imageRead'), notes=$('imageNotes'), advice=$('imageAdvice')
  panel.hidden=!newFiles.photo&&!newFiles.plan
  if(panel.hidden)return
  const w=+$('nW').value,d=+$('nD').value,people=+$('nPeople').value
  notes.replaceChildren()
  const lines=localPlan($('nBrief').value,w,d,people)
  const localOnly=drawingReference(newFiles.photo,newFiles.plan)
  if(localOnly)lines.unshift('场地照可能是图纸，仅在本机分析。')
  advice.textContent=lines.join('')
  const reads=[]
  for(const k of ['photo','plan']){
    const file=newFiles[k]
    if(!file)continue
    try {
      if(readImages[k]?.file!==file){
        const value=await readFile(file,k==='plan'?1600:2400)
        if(token!==readTurn)return
        readImages[k]={...value,file}
      }
      const {url,img,w:width,h:height}=readImages[k]
      const node=document.createElement('div'), preview=document.createElement('img')
      preview.alt=k==='photo'?'实拍图':'平面图';preview.src=url
      node.append(preview,document.createTextNode(`${preview.alt} · ${width} × ${height} 像素。${observe(img,k==='plan')}`))
      notes.append(node)
      if(k==='photo' && !localOnly && remote && $('imageConsent').checked){
        $('imageConsent').checked=false
        const dim=Math.min(1,1024/Math.max(width,height)),out=board(Math.round(width*dim),Math.round(height*dim))
        out.getContext('2d').drawImage(img,0,0,out.width,out.height)
        reads.push(api('./api/ai/venue',{consent:true,kind:'photo',plan:false,jpg:out.toDataURL('image/jpeg',.76).split(',')[1]},22000).then(r=>r.lines||[]).catch(()=>[]))
      }
    }catch{notes.textContent='图片无法识别，请重新选择清晰的场地照片或平面图';return}
  }
  if(reads.length){
    advice.textContent='正在核对参考图与动线…'
    const suggestions=[...new Set((await Promise.all(reads)).flat())]
    if(token!==readTurn)return
    $('imageConsent').checked=false
    advice.textContent=suggestions.length?[...suggestions,...lines].join(' '):'已使用本机图像分析。'+lines.join('')
  }
}
function openNew() {
  $('projDlg').open && $('projDlg').close()
  briefScene = null; newFiles = { photo: null, plan: null }
  for (const id of ['nBrief', 'nName', 'nClient', 'nDate', 'nVenue', 'nNotes']) $(id).value = ''
  $('nKind').value='市集';previousFields={nKind:'市集'};readImages={};readTurn++
  for(const id of ['nW','nD','nPeople','nBudget','nPhoto','nPlan'])$(id).value=''
  $('imageRead').hidden=true;$('imageConsent').checked=false
  $('newDlg').dataset.theme='';$('newDlg').dataset.lighting=''
  $('nHint').textContent = ''; $('nFiles').textContent = ''
  $('newDlg').showModal()
  setTimeout(() => $('nBrief').focus(), 30)
}
async function parseBrief() {
  const text = $('nBrief').value.trim()
  if (!text) { $('nBrief').focus(); return toast('先把客户的原话粘贴进来') }
  const b = $('nParse'); b.disabled = true; $('nHint').textContent = 'AI 正在读需求…'
  try {
    const r = await api('./api/ai/brief', { text }, 8500)
    const x = r.brief
    if(text!==$('nBrief').value.trim()){$('nHint').textContent='需求已修改，请重新识别';b.disabled=false;return}
    briefScene = r.scene ? { scene: r.scene, w: x.w, d: x.d,text,people:x.people } : null
    const kind=['市集','展览','发布会','快闪','沙龙','年会','论坛','婚礼','庆典','路演','会议','开幕式','展会'].find(k=>String(x.kind).includes(k))
    const parsed={nName:x.title&&x.title!=='活动'?String(x.title).slice(0,60):'',nVenue:x.venue!=='场地待定'?x.venue:'',nKind:kind,nW:x.w,nD:x.d,nPeople:x.people,nBudget:x.budget||''}
    const kept=[]
    for(const [id,value] of Object.entries(parsed)){
      const el=$(id)
      if(el.value&&previousFields[id]!==el.value){kept.push(id);continue}
      el.value=value??(id==='nKind'?'市集':'')
      previousFields[id]=el.value
    }
    $('newDlg').dataset.theme=x.theme??'';$('newDlg').dataset.lighting=x.lighting||''
    $('nHint').textContent=[kept.length?'已保留手填项':'已填入明确数据',r.suggestion,...(r.warnings||[]).filter(x=>x!==r.suggestion).slice(0,1)].filter(Boolean).join(' · ')
    if(newFiles.photo||newFiles.plan)scanImages()
  }catch(e){$('nHint').textContent=e.message}
  b.disabled = false
}
function applyCatalog(v, cat = catalog) {
  if (!cat?.prices?.length) return
  const map = new Map(v.prices.map(p => [p.code, p]))
  for (const c of cat.prices) {
    const p = map.get(c.code)
    if (p) { p.unitCents = c.unitCents; p.name = c.name; if (c.unit) p.unit = c.unit }
    else v.prices.push({ code: c.code, name: c.name, mode: c.mode, unitCents: c.unitCents, unit: c.unit })
  }
  if (cat.taxRate != null && cat.taxRate !== '') v.taxRate = Number(cat.taxRate)
}
async function createProject() {
  const name = $('nName').value.trim()
  if (!name) { $('nName').focus(); return toast('请填写项目名称') }
  if(!validateVenue('n'))return
  const kind=$('nKind').value,w=+$('nW').value,d=+$('nD').value,people=+$('nPeople').value,budget=+$('nBudget').value
  const venue = $('nVenue').value.trim() || '活动场地', notes = $('nNotes').value.trim(), brief = $('nBrief').value.trim()
  const btn = $('nCreate'); btn.disabled = true; btn.textContent = '正在创建…'
  const placeholder = pristine && projectId && projectId !== 'default' ? projectId : null
  try {
    await saveNow()
    for(const k of ['photo','plan'])if(newFiles[k]&&readImages[k]?.file!==newFiles[k])readImages[k]={...await readFile(newFiles[k],k==='photo'?2400:1600),file:newFiles[k]}
    await stepMods.prepress?.flush?.()
    closeStreams();clearTimeout(adviceTimer)
    const { project } = await api('./api/projects', {
      name, clientName: $('nClient').value.trim(), venue: venue.slice(0, 120), eventDate: $('nDate').value || '', eventType: kind,
      people, budget, ...(notes || brief ? { notes: [notes, brief].filter(Boolean).join('\n').slice(0, 2000) } : {})
    })
    projectId = project.id
    const urls = {}
    for (const key of ['photo', 'plan']) {
      const f = newFiles[key]; if (!f) continue
      const {url,img}=readImages[key];urls[key]=await persistImage(url,img)
    }
    let baseCat = catalog
    try { baseCat = await api('./api/t05/baseline.json') } catch {}
    catalog = baseCat
    const r = await api('./api/t05/project')
    const s = fresh(venuePreset(kind))
    Object.assign(s, { title: name, venue, kind, w, d, people, budget, brief: brief || notes })
    const theme = Number($('newDlg').dataset.theme), lighting = $('newDlg').dataset.lighting
    if (Number.isInteger(theme) && $('newDlg').dataset.theme !== '' && themes[theme]) s.theme = theme
    if (lightings[lighting]) s.lighting = lighting
    let scene = s
    if (briefScene && briefScene.w === w && briefScene.d === d && briefScene.people===people && briefScene.text===brief && briefScene.scene.kind===kind) scene = Object.assign(clone(briefScene.scene), { title: s.title, venue: s.venue, people, budget, brief: s.brief, theme: s.theme, lighting: s.lighting })
    else {
      generate(scene)
      const intent=parseIntent(brief,{briefMode:true})
      if(!intent.fallback){
        const [warning]=applyBriefItems(scene,intent)
        if (warning) toast(warning)
        if(intent.theme!=null)scene.theme=intent.theme
        if(intent.lighting)scene.lighting=intent.lighting
      }
    }
    scene.kind = kind; scene.id = 'A'; scene.name = '方案 A'
    scene.photo = ''; scene.credit = ''; scene.customPhoto = Boolean(urls.photo); scene.cam = { ...CUSTOM_CAM }
    applyCatalog(scene, baseCat)
    P = { venueIndex: venuePreset(kind), variants: [scene], active: 0, customPhoto: urls.photo || null, customPhotoUrl: urls.photo || null,
      planRefUrl: urls.plan || null, proposalId: r.proposalId }
    await api('./api/t05/project',{project:P,baseKey:'',idempotencyKey:unique()})
    if (placeholder) await api(`./api/projects/${encodeURIComponent(placeholder)}/archive`, {}).catch(() => {})
    $('newDlg').close()
    await loadWorkspace(true)
    toast(`已创建「${name}」，已按${baseCat?.isCustom?'公司':'示例'}价目表核算`)
    if (urls.photo) setTimeout(() => openCalib(), 300)
    else if (urls.plan){setView('plan');openAlign()}
  } catch (e) { toast(e.message) }
  btn.disabled = false; btn.textContent = '创建项目并生成方案'
}

// ---------- 公司价目表 ----------
let baseRows = [], baseInfo = null
const unitOptions = (mode, unit) => (mode === 'area' ? AREA_UNITS : COUNT_UNITS).concat(unit && !(mode === 'area' ? AREA_UNITS : COUNT_UNITS).includes(unit) ? [unit] : [])
  .map(u => `<option ${u === unit ? 'selected' : ''}>${u}</option>`).join('')
function paintBaseline() {
  $('baseTag').className = 'tag ' + (baseInfo?.isCustom ? 'ok' : '')
  $('baseTag').textContent = baseInfo?.isCustom ? '公司自有价库' : '示例价库'
  $('baseTable').innerHTML = `<table><thead><tr><th>编码</th><th>名称</th><th>计价方式</th><th>单位</th><th class="n">单价（元）</th><th></th></tr></thead><tbody>${baseRows.map((r, i) => `<tr data-i="${i}">
    <td>${r.isNew ? `<input class="cell code" data-k="code" value="${esc(r.code)}" maxlength="40" placeholder="如 Z01">` : `<span class="mono">${esc(r.code)}</span>`}</td>
    <td><input class="cell name" data-k="name" value="${esc(r.name)}" maxlength="100"></td>
    <td>${r.isNew ? `<select data-k="mode"><option value="count" ${r.mode === 'count' ? 'selected' : ''}>按数量</option><option value="area" ${r.mode === 'area' ? 'selected' : ''}>按面积</option></select>` : r.mode === 'area' ? '按面积' : '按数量'}</td>
    <td><select data-k="unit">${unitOptions(r.mode, r.unit)}</select></td>
    <td class="n"><input class="cell" data-k="price" inputmode="decimal" value="${esc(r.price)}"></td>
    <td>${r.isNew ? `<button class="icon-btn" data-rm="${i}" title="移除">${icons.close}</button>` : ''}</td></tr>`).join('')}</tbody></table>`
}
async function openBaseline() {
  if (!$('baseDlg').open) $('baseDlg').showModal()
  $('baseTable').innerHTML = '<div class="empty">正在读取价目表…</div>'
  try {
    baseInfo = await api('./api/t05/baseline.json')
    catalog = baseInfo
    baseRows = baseInfo.prices.map(p => ({ code: p.code, name: p.name, mode: p.mode, unit: p.unit || (p.mode === 'area' ? '㎡' : '项'), price: yuan(p.unitCents) }))
    $('baseRate').value = baseInfo.taxRate
    paintBaseline()
  } catch (e) { $('baseTable').innerHTML = `<div class="empty">${esc(e.message)}</div>` }
}
function syncCatalogToProject(cat, msg) {
  catalog=cat
  if(cat.workflow)updateFlow(cat.workflow)
  for (const v of P.variants) {
    const prices=new Map(v.prices.map(p=>[p.code,p]))
    for(const row of cat.prices)prices.set(row.code,{...prices.get(row.code),...row})
    v.prices=[...prices.values()];v.taxRate=cat.taxRate
  }
  undoStack.length=0
  if(cat.workflow)lastSave=JSON.stringify(P)
  refresh();toast(msg)
}
async function saveBaseline() {
  const prices = []
  for (const r of baseRows) {
    const code = String(r.code || '').trim(), name = String(r.name || '').trim()
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(code)) return toast(`编码「${code || '空'}」只能用字母、数字、- 和 _`)
    if (!name || /^[=+@-]/.test(name)) return toast(`${code} 名称不能为空，也不能以 = + - @ 开头`)
    let unitCents
    try { unitCents = toCents(String(r.price).trim()) } catch { return toast(`${code} 单价格式不对，最多两位小数`) }
    if (!(unitCents > 0)) return toast(`${code} 单价须大于 0`)
    prices.push({ code, name, mode: r.mode, unit: r.unit, unitCents })
  }
  if (new Set(prices.map(p => p.code.toUpperCase())).size !== prices.length) return toast('编码有重复，请检查新增行')
  const rate = String($('baseRate').value).trim()
  if (!/^\d{1,2}(\.\d{1,4})?$|^100$/.test(rate)) return toast('税率须在 0 到 100 之间')
  const b = $('baseSave'); b.disabled = true
  try {
    await saveNow()
    const out = await api('./api/t05/baseline', { prices, taxRate: Number(rate) }, 15000, false, 'PUT')
    $('baseDlg').close()
    syncCatalogToProject({ ...out, isCustom: true }, `价目表已保存（${out.count} 项），${P.variants.length} 个方案已按新价重算`)
  } catch (e) { toast(e.message) }
  b.disabled = false
}

// ---------- 自定义增项（摄影摄像、主持、异形木作、场地押金等非标项） ----------
let extraIndex = -1
function paintExtraMode() {
  const mode = $('xMode').value
  for (const l of $('extraDlg').querySelectorAll('[data-x]')) l.hidden = l.dataset.x !== mode
  const keep = $('xUnit').value
  $('xUnit').innerHTML = unitOptions(mode, mode === 'area' ? '㎡' : (COUNT_UNITS.includes(keep) ? keep : '项'))
}
function openExtra(i = -1) {
  extraIndex = i
  const x = i >= 0 ? cur().extraItems[i] : null
  $('extraTitle').textContent = x ? '编辑增项 · ' + x.id : '自定义增项'
  $('xName').value = x?.name || ''; $('xCat').value = x?.category || 'X'; $('xMode').value = x?.mode || 'count'
  paintExtraMode(); $('xUnit').value = x?.unit || ($('xMode').value === 'area' ? '㎡' : '项')
  $('xQty').value = x?.qty ?? 1; $('xLen').value = x?.length ?? ''; $('xWid').value = x?.width ?? ''
  $('xPrice').value = x ? yuan(x.unitCents) : ''
  $('xDel').hidden = !x
  $('extraDlg').showModal()
  setTimeout(() => $('xName').focus(), 30)
}
function saveExtra() {
  const name = $('xName').value.trim(), mode = $('xMode').value
  if (!name) { $('xName').focus(); return toast('请填写增项名称') }
  let unitCents
  try { unitCents = toCents(String($('xPrice').value).trim()) } catch { return toast('单价格式不对，最多两位小数') }
  if (!(unitCents > 0)) return toast('单价须大于 0')
  const s = cur(), list = s.extraItems || []
  const old = extraIndex >= 0 ? list[extraIndex] : null
  const taken = new Set([...s.pt.map(p => p.id), ...(s.services || []).map(v => v.id), 'D01', 'D02', ...list.filter(x => x !== old).map(x => x.id)].map(x => String(x).toUpperCase()))
  let id = old?.id, n = 1
  while (!id) { const c = 'X' + String(n++).padStart(2, '0'); if (!taken.has(c)) id = c }
  const codes = new Set([...s.prices.map(p => p.code), ...list.filter(x => x !== old).map(x => x.material)])
  let material = old?.material
  if (!material || codes.has(material)) { n = 1; material = ''; while (!material) { const c = 'XC' + String(n++).padStart(2, '0'); if (!codes.has(c)) material = c } }
  const item = { id, material, name: name.slice(0, 40), category: $('xCat').value, mode, unit: $('xUnit').value, unitCents }
  if (mode === 'area') {
    const L = Number($('xLen').value), W = Number($('xWid').value)
    if (!(L > 0 && W > 0)) return toast('按面积计价请填写长和宽')
    Object.assign(item, { length: round(L), width: round(W), qty: 1 })
  } else {
    const q = Math.round(Number($('xQty').value))
    if (!(q >= 1)) return toast('数量至少为 1')
    item.qty = Math.min(9999, q)
  }
  const test = clone(s); test.extraItems = [...list]; if (old) test.extraItems[extraIndex] = item; else test.extraItems.push(item)
  try { bill(test) } catch (e) { return toast(e.message) }
  commit(() => { s.extraItems = test.extraItems }, old ? `已更新 ${name}` : `已加入 ${name}，总价和报价表已同步`)
  $('extraDlg').close()
}

// ---------- 画布顶部透视校准条 ----------
let calibFrame = 0, calibStart = null
const CAL = [['cVy', 'vy', 'oVy', v => Math.round(v * 100) + '%'], ['cVx', 'vx', 'oVx', v => Math.round((v - 0.5) * 200) + '%'], ['cZ0', 'z0', 'oZ0', v => v.toFixed(1) + ' 米'], ['cF', 'f', 'oF', v => v.toFixed(2)]]
function paintCalib() {
  const c = cur().cam || CUSTOM_CAM
  for (const [id, k, out, fmt] of CAL) { $(id).value = c[k]; $(out).textContent = fmt(Number(c[k])) }
}
function openCalib() {
  if (step !== 'plan') setStep('plan')
  if (view !== 'render') setView('render')
  if (original) { original = false; $('origToggle').checked = false }
  $('siteDlg').open && $('siteDlg').close()
  if (!calibrating) { pushUndo(); calibStart = clone(cur().cam || CUSTOM_CAM) }
  calibrating = true
  $('calibBar').hidden = false
  paintCalib(); paintRender(false)
}
function closeCalib(save = true) {
  calibrating = false
  $('calibBar').hidden = true
  if (save) { refresh(); toast('透视已校准，效果图、3D 和客户预览已同步', { label: '撤销', run: undo }) }
  else paintRender(false)
}
function onCalibInput() {
  const cam = {}
  for (const [id, k] of CAL) cam[k] = Number($(id).value)
  for (const v of P.variants) v.cam = { ...(v.cam || CUSTOM_CAM), ...cam }
  paintCalib()
  cancelAnimationFrame(calibFrame)
  calibFrame = requestAnimationFrame(() => paintRender(false))
}

// ---------- 推进条与使用指引 ----------
function shareState(){
  const button=$('shareBtn')
  const audited=step!=='plan'&&flow.auditOk&&flow.key&&JSON.stringify(P)===lastSave&&stepMods.quote?.verified?.()
  const reason=!audited?'先完成报价核对':flow.strict&&!flow.approved?'请先完成人工审批':''
  button.disabled=Boolean(reason)
  button.title=reason||(isOfficial()?'核对并发布甲方提案':'仅在本页预览样例')
  button.setAttribute('aria-label',button.title)
  button.innerHTML=icons.send+`<span>${isOfficial()?'发给客户':'样例预览'}</span>`
  if($('shareHint'))$('shareHint').textContent=reason
}
function nextAction() {
  if(step==='plan'&&!flow.signed||!stepMods.quote?.verified?.()&&!flow.signed)return ['核对报价',()=>setStep('quote')]
  if(flow.strict&&!flow.approved)return ['复核报价',records.open]
  if (!published) return ['发给客户确认', () => openShare()]
  if (!meta?.latestSignoff) return ['查看客户签收', () => openShare()]
  if (crew.total && crew.done < crew.total) return ['派发师傅打卡码', () => { setStep('checkin'); stepMods.checkin?.dispatch?.() }]
  if(!flow.safety)return ['现场安全验收',()=>records.check('safety')]
  return ['印前预检', () => setStep('prepress')]
}
let guideNext = null
function paintGuide() {
  const bar = $('guideBar')
  if (!P) return
  shareState()
  const side = `<span class="grow"></span><button class="gbtn" data-g="versions" title="版本与审批">${icons.folder}<span>${flow.revision?'第 '+flow.revision+' 版 · ':''}版本与审批</span></button><button class="gbtn" data-g="baseline" title="公司价目表">${icons.tag}<span>公司价目表</span></button><button class="gbtn" data-g="guide" title="使用指引">${icons.book}<span>使用指引</span></button><button class="gbtn" data-g="more" aria-label="更多工具">更多 ${icons.chevron}</button>`
  if (!isOfficial()) {
    bar.className = 'guide demo'
    bar.innerHTML = `<i class="gdot"></i><b>样例项目 · 仅供预览，不会发给真实客户</b><button class="gbtn primary" data-g="new">${icons.plus}<span>新建活动</span></button>${side}`
    return
  }
  const so = meta?.latestSignoff
  const [label, run] = nextAction(); guideNext = run
  const client = meta?.clientName || meta?.name || cur().title
  bar.className = 'guide'
  bar.innerHTML = `<i class="gdot on"></i><b class="gname">${esc(client)}</b>
    <span class="gstat ${so ? 'ok' : ''}">${so ? icons.check + '已电子签收' : published ? '待客户签收' : '未发客户'}</span>
    <span class="gstat">打卡 <span class="num">${crew.done}/${crew.total}</span></span>
    <button class="gbtn primary" data-g="next">${icons.arrow}<span>${label}</span></button>${side}`
}
const GUIDE = [
  ['准备公司价目表', '填写公司名称、标志和联系人。导入物料编码、未税单价与税率，确认本次变动和适用范围。',
    [['公司价目表', 'baseline'], ['企业白标', 'brand']]],
  ['新建活动并复尺', '粘贴活动需求，补齐实测场地宽度、进深和人数。上传有权使用的照片与平面图，校准透视后核对通道及点位。',
    [['新建活动', 'new'], ['校准透视', 'calib']]],
  ['核对清单和报价', '点位变动会同步重算。可分别导出带实物尺寸的物料清单和按计价面积核算的报价表。外部报价仅留在当前浏览器，核对完请恢复方案。',
    [['去报价核对', 'quote']]],
  ['请甲方选版签收', '核价通过后生成项目专属二维码。启用人工审批的项目需先复核报价。甲方选定版本并本人签收后，可展开回执验真。',
    [['查看签收', 'share']]],
  ['复查现场与印前稿', '施工人员逐点打卡，负责人复查整改并单独确认现场安全。印前仅限同机处理，曾被拦截的物料须修正并人工放行。',
    [['施工打卡', 'checkin'], ['印刷出图', 'prepress'], ['部署面板', 'deploy']]]
]
function openGuide() {
  $('guideSteps').innerHTML = GUIDE.map(([t, d, acts], i) => `<li><span class="gi">${i + 1}</span><div class="gt"><b>${t}</b><p>${d}</p></div><div class="ga">${acts.map(([l, g], k) => `<button class="btn small ${k ? '' : 'primary'}" data-g="${g}">${l}</button>`).join('')}</div></li>`).join('')
  $('guideDlg').showModal()
}
function guideAction(g) {
  $('guideDlg').open && $('guideDlg').close()
  $('moreDlg').open&&$('moreDlg').close()
  const E = window.SaigEnterprise
  const run = {
    new: openNew,more:()=>$('moreDlg').showModal(),site:()=>$('siteBtn').click(), versions:records.open, baseline: openBaseline, guide: openGuide, next: () => guideNext?.(), calib: openCalib, share: openShare,
    quote: () => setStep('quote'), checkin: () => setStep('checkin'), prepress: () => setStep('prepress'),
    brand: () => E?.openTab ? E.openTab('brand') : toast('企业控制台还在加载，请稍后'),
    deploy: () => E?.openTab ? E.openTab('deploy') : toast('企业控制台还在加载，请稍后')
  }[g]
  run?.()
}

// ---------- 施工进度（顶栏推进条用） ----------
let crewTimer
function updateCrew() {
  if (!P) return
  const next = crewProgress(crewRecords.filter(r=>(!flow.key||r.revisionKey===flow.key)&&(!isOfficial()||r.realPhoto)), cur())
  if (next.done !== crew.done || next.total !== crew.total) { crew = next; paintGuide() }
}
async function loadCrew() {
  if (!projectId) return
  const pid=projectId
  try {const r=await api('./api/t05/checkins'); if(pid!==projectId)return;crewRecords=r.records||[]; await reloadFlow()}catch{}
  updateCrew()
}

// ---------- 步骤 ----------
const stepMods = {}
const ctx = {
  cur, api, toast, esc, saveFile, commit, refresh, sceneLite, loadImage, photoSrc, isOfficial, uploadAsset, shareHref,
  get flow(){return flow},get meta(){return meta},get brand(){return ent.brand},get device(){return device},
  saveNow,reloadFlow,updateFlow,shareState,canPrint:()=>stepMods.quote?.canPrint?.()??true,
  get records(){return records},
  get project() { return P }, get projectId() { return projectId },
  signoff: () => meta?.latestSignoff || null,
  openBaseline, exportQuote: () => doExport('quote').catch(e => toast(e.message)),
  shareTokens: rotate => shareTokens(rotate),
  onCheckins: records => { crewRecords = records; updateCrew() }
}
const records=createRecords(ctx)
function setStep(next) {
  step = next
  if(step!=='plan')talk?.stop()
  if (step !== 'plan' && calibrating) closeCalib(false)
  for (const b of $('steps').children) b.classList.toggle('on', b.dataset.step === step)
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('on', v.id === 'view-' + step)
  if (step === 'plan') refresh()
  else {
    if(!pristine&&projectId)saveNow().catch(e=>toast(e.message))
    if (!stepMods[step]) stepMods[step] = { quote: mountQuote, checkin: mountCheckin, prepress: mountPrepress }[step]($('view-' + step), ctx)
    stepMods[step].render()
  }
  paintGuide()
  history.replaceState(null, '', step === 'plan' ? location.pathname : `?step=${step}`)
}
// 切换项目时彻底卸下三个步骤模块（含事件监听与实时订阅），避免串单
function resetSteps() {
  for (const [k, m] of Object.entries(stepMods)) {
    m.destroy?.()
    const old = $('view-' + k), fresh = old.cloneNode(false)
    old.replaceWith(fresh)
    delete stepMods[k]
  }
}

// ---------- 初始化 ----------
function newProject(index) {
  const s = generate(fresh(index))
  applyCatalog(s)
  return { venueIndex: index, variants: [s], active: 0, customPhoto: null, customPhotoUrl: null, planRefUrl: null, proposalId: 'P26-001' }
}
// 企业控制台出厂值（蓝色主题、应用标题）视为“未配置”，保持松绿默认样式与“蜂鸟活动”品牌
const KIT_ACCENT = '#2563eb', KIT_TITLE = '蜂鸟创意 · 活动工程四步一体机'
function applyBrand(c = {}) {
  const next = { ...c }
  if (String(next.accentColor || '').toLowerCase() === KIT_ACCENT) next.accentColor = ''
  if (next.brandName === KIT_TITLE) next.brandName = ''
  ent.brand = { ...ent.brand, ...next }
  const b = ent.brand
  $('brandName').textContent = b.brandName || '蜂鸟活动'
  document.title = b.brandName ? `${b.brandName} · 活动工作台` : '蜂鸟活动'
  $('logo').innerHTML = /^data:image\//.test(b.logoDataUrl || '') ? `<img alt="" src="${esc(b.logoDataUrl)}">` : '<img src="./img/brand-logo.png" alt="">' 
  if (/^#[0-9a-f]{6}$/i.test(b.accentColor || '')) {
    const st = document.documentElement.style
    st.setProperty('--accent', b.accentColor)
    st.setProperty('--accent-soft', `color-mix(in srgb, ${b.accentColor} 11%, #fff)`)
    st.setProperty('--accent-deep', `color-mix(in srgb, ${b.accentColor} 82%, #000)`)
  } else for (const k of ['--accent', '--accent-soft', '--accent-deep']) document.documentElement.style.removeProperty(k)
}
function bind() {
  $('logo').innerHTML = '<img src="./img/brand-logo.png" alt="">'
  $('openPaper').onclick=()=>{setStep('quote')}
  $('undoBtn').innerHTML = icons.undo
  $('shareBtn').innerHTML = icons.send + '<span>发给客户</span>'
  $('exportBtn').setAttribute('aria-label','导出')
  $('exportBtn').innerHTML = icons.download + '<span>导出</span>'
  $('items').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.it[data-id]'))e.target.click()})
  $('extraBtn').innerHTML = icons.plus + '<span>自定义增项</span>'
  for (const b of document.querySelectorAll('[data-close]')) { b.innerHTML = icons.close; b.setAttribute('aria-label','关闭');b.onclick = () => b.closest('dialog').close() }
  $('venueSel').innerHTML = venues.map((v, i) => `<option value="${i}">${v.label}</option>`).join('') + '<option value="custom">自有场地照</option>'
  $('addSel').innerHTML = '<option value="">添加物品</option>' + Object.keys(kinds).map(k => `<option value="${k}">${typeName(k)}</option>`).join('')

  $('steps').onclick = e => { const b = e.target.closest('button'); if (b) setStep(b.dataset.step) }
  $('viewSeg').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view) }
  $('origToggle').onchange = e => { original = e.target.checked; $('frameHint').hidden=original;if (original && calibrating) closeCalib(false); paintRender(true) }
  talk=window.SaigDialogue?.setup({input:$('askInput'),before:$('undoBtn'),send:text=>runText(text),onCall:previewCall,notice:toast})
  $('askInput').addEventListener('input',()=>{if(trial)clearTrial()})
  $('askForm').onsubmit = e => { e.preventDefault(); runText($('askInput').value) }
  $('saveVariantBtn').onclick = () => runText($('askInput').value, { asVariant: true })
  $('undoBtn').onclick = undo
  $('chips').onclick = e => { const b = e.target.closest('.chip'); if (b) runText(b.dataset.text, { quick: true }) }
  $('variants').onclick = e => {
    const del = e.target.closest('[data-del]')
    if (del) {
      e.stopPropagation()
      const i = Number(del.dataset.del), name = P.variants[i].name
      return commit(() => { P.variants.splice(i, 1); P.active = Math.min(P.active, P.variants.length - 1) }, `已删除${name}`)
    }
    if (e.target.closest('#addVariant')) return runText('再出一版对比方案', { quick: true })
    const t = e.target.closest('.tab'); if (!t) return
    const i=Number(t.dataset.i)
    if (flow.signed && P.active!==i) {
      const result=compareScenes([cur(),P.variants[i]])
      showComparison(result)
      $('said').hidden=false
      $('said').textContent='已签收，保留当前执行方案。'+result.message
      return
    }
    P.active = i; selected = null; refresh({ fade: true })
  }
  $('swatches').onclick = e => { const b = e.target.closest('[data-theme]'); if (b) commit(() => { cur().theme = Number(b.dataset.theme) }, '配色换成' + themes[b.dataset.theme][0]) }
  $('lightSeg').onclick = e => { const b = e.target.closest('[data-light]'); if (b && b.dataset.light !== cur().lighting) commit(() => { setLighting(cur(),b.dataset.light) }, '灯光换成' + lightings[b.dataset.light]) }
  $('items').onclick = e => {
    if (e.target.closest('.it-edit') || e.target.closest('.toggle')) return
    const xd = e.target.closest('[data-xdel]')
    if (xd) { const i = Number(xd.dataset.xdel), x = cur().extraItems[i]; return commit(() => cur().extraItems.splice(i, 1), `已删掉 ${x.name}`) }
    const xr = e.target.closest('.it.extra'); if (xr) return openExtra(Number(xr.dataset.x))
    const sv = e.target.closest('.it.svc')
    if (sv) {
      const q = e.target.closest('[data-sq]'); if (!q) return
      const v = cur().services.find(x => x.id === sv.dataset.svc)
      const n = Math.max(0, Math.min(99, v.qty + Number(q.dataset.sq)))
      if (n === v.qty) return
      return commit(() => { v.qty = n }, `${v.name}：${n} ${v.unit}`)
    }
    const row = e.target.closest('.it[data-id]'); if (!row) return
    const id = row.dataset.id, p = cur().pt.find(x => x.id === id)
    if (e.target.closest('[data-del]')) return commit(() => setPointQty(cur(), id, 0), `已删掉 ${p.name}`)
    const q = e.target.closest('[data-q]')
    if (q) { const st = GROUPED.has(p.type) && p.type === 'seating' ? 4 : 1; return commit(() => { p.manual=true; setPointQty(cur(), id, p.qty + Number(q.dataset.q) * st) }) }
    selected = selected === id ? null : id; paintSide(bill(cur())); if (view === 'plan') paintPlan()
  }
  $('items').onchange = e => {
    const t = e.target
    if (t.id === 'surChk') return commit(() => { cur().surcharge = t.checked }, t.checked ? '已计入设计服务费' : '已去掉设计服务费')
    const k = t.dataset.f; if (!k) return
    const id = t.closest('[data-edit]').dataset.edit, s = cur(), p = s.pt.find(x => x.id === id); if (!p) return
    if (k === 'locked') return commit(()=>{p.locked=t.checked},id+(t.checked?' 已锁定':' 已解除锁定'))
    if (k === 'name') { const v = t.value.trim().slice(0, 24); if (!v) return paintSide(bill(s)); return commit(() => { p.name = v; p.manual=true }, `${id} 改名为 ${v}`) }
    const v = Number(t.value)
    const lim = { length: [0.1, Math.max(0.1, s.w)], width: [0.02, 20], depth: [0.02, Math.max(0.02, s.d)], qty: [1, 500] }[k]
    if (!Number.isFinite(v) || v < lim[0]) { toast(`请输入不小于 ${lim[0]} 的数`); return paintSide(bill(s)) }
    const val = k === 'qty' ? Math.round(Math.min(lim[1], v)) : round(Math.min(lim[1], v))
    commit(() => {
      p.manual=true
      if (k === 'qty') setPointQty(s, id, val)
      else {
        p.manualSize=true
        p[k] = val
        p.x = round(Math.min(s.w - p.length / 2, Math.max(p.length / 2, p.x)))
        p.y = round(Math.min(s.d - p.depth / 2, Math.max(p.depth / 2, p.y)))
      }
    }, `${p.name} 已更新，效果图、3D、报价和印刷尺寸同步`)
    const bad = errors(s).filter(m => m.includes(id)); if (bad.length) setTimeout(() => toast(bad[0]), 1200)
  }
  $('addSel').onchange = e => { const t = e.target.value; e.target.value = ''; if (t) commit(() => {
    const counts=new Map(cur().pt.map(p=>[p.id,p.qty]))
    addItem(cur(),t)
    for(const p of cur().pt)if(counts.get(p.id)!==p.qty)p.manual=true
  }, null) }
  $('extraBtn').onclick = () => openExtra(-1)
  $('xMode').onchange = paintExtraMode
  $('xSave').onclick = saveExtra
  $('xDel').onclick = () => { const i = extraIndex, x = cur().extraItems[i]; $('extraDlg').close(); commit(() => cur().extraItems.splice(i, 1), `已删掉 ${x.name}`) }
  // 平面图拖动
  const pc = $('planCanvas'); let drag = null
  const pos = e => { const r = pc.getBoundingClientRect(), k = Math.min(r.width / pc.width, r.height / pc.height), ox = (r.width - pc.width * k) / 2, oy = (r.height - pc.height * k) / 2; return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k] }
  pc.onpointerdown = e => {
    const [x, y] = pos(e), { hit, x: mx, y: my } = hitPlan(cur(), pc, x, y)
    selected = hit?.id || null
    if (hit) { pushUndo(); drag = { p: hit, dx: hit.x - mx, dy: hit.y - my, moved: false }; pc.setPointerCapture(e.pointerId); pc.classList.add('drag') }
    paintPlan(); paintSide(bill(cur()))
  }
  pc.onpointermove = e => {
    if (!drag) return
    const [x, y] = pos(e), { u, ox, oy } = planFrame(cur(), pc), s = cur(), p = drag.p
    p.x = round(Math.min(s.w - p.length / 2, Math.max(p.length / 2, (x - ox) / u + drag.dx)))
    p.y = round(Math.min(s.d - p.depth / 2, Math.max(p.depth / 2, (y - oy) / u + drag.dy)))
    p.manual=true; drag.moved = true; paintPlan()
  }
  pc.onpointerup = () => {
    if (!drag) return
    pc.classList.remove('drag')
    if (!drag.moved) undoStack.pop()
    else { const bad = errors(cur()).filter(m => m.includes(drag.p.id)); refresh(); toast(bad.length ? bad[0] : `已移动 ${drag.p.name}，效果图和 3D 已同步`, { label: '撤销', run: undo }) }
    drag = null
  }
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && calibrating && !document.querySelector('dialog[open]')) return closeCalib(true)
    if (e.target.closest('input,textarea,select')) return
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo() }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected && step === 'plan') { const id = selected; selected = null; commit(() => setPointQty(cur(), id, 0), '已删掉 ' + id) }
  })
  // 场地
  $('venueSel').onchange = e => {
    const v = e.target.value
    if (v === 'custom') { $('venueSel').value = cur().customPhoto || !cur().photo ? 'custom' : String(P.venueIndex); return $('photoFile').click() }
    commit(() => {
      const keep = { proposalId: P.proposalId, planRefUrl:null,planBounds:null, customPhotoUrl: P.customPhotoUrl, customPhoto: P.customPhoto }
      P = { ...newProject(Number(v)), ...keep }; selected = null
    }, '已切换到' + venues[v].venue)
  }
  $('siteBtn').onclick = () => {
    const s = cur()
    $('fTitle').value = s.title; $('fVenue').value = s.venue; $('fW').value = s.w; $('fD').value = s.d; $('fPeople').value = s.people; $('fBudget').value = s.budget
    $('fHorizon').value=s.cam.vy;$('fDist').value=s.cam.z0
    $('siteDlg').showModal()
  }
  $('calibOpen').onclick = openCalib
  $('siteApply').onclick = () => {
    if(!validateVenue('f'))return
    const s=cur(), w=+$('fW').value,d=+$('fD').value
    commit(() => {
      for (const v of P.variants) {
        v.title = $('fTitle').value.trim() || v.title; v.venue = $('fVenue').value.trim() || v.venue
        v.cam={...v.cam,vy:+$('fHorizon').value,z0:+$('fDist').value}
        v.people = Number($('fPeople').value); v.budget = Math.max(0, Number($('fBudget').value) || 0)
      }
      if (w !== s.w || d !== s.d) P.planBounds=null
      if (w !== s.w || d !== s.d) for (const v of P.variants) {
        const t = v.theme, l = v.lighting, extra = v.extraItems, kind = v.kind
        v.w = w; v.d = d; v.kind = kind; generate(v); v.theme = t; v.lighting = l; v.extraItems = extra
      }
    }, '场地信息已更新')
    $('siteDlg').close()
  }
  $('photoFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    try {
      const { url, img } = await readFile(f)
      toast('正在保存场地照…')
      const saved = await persistImage(url, img)
      commit(() => {
        P.customPhoto = saved; P.customPhotoUrl = saved
        for (const v of P.variants) { v.customPhoto = true; if (!isOfficial()) v.venue = '自有场地'; v.cam = { ...CUSTOM_CAM } }
      }, '已换成你的场地照，拖动顶部滑块对齐地面网格')
      $('venueSel').value = 'custom'
      $('siteDlg').open && $('siteDlg').close()
      openCalib()
    } catch (err) { toast(err.message) }
  }
  $('alignPlan').onclick=openAlign
  $('planFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    try {
      const { url, img } = await readFile(f, 1600)
      const saved = await persistImage(url, img)
      planRefKey = saved; planRef = img
      commit(() => { P.planRefUrl=saved;P.planBounds=null }, '请标出平面图对应的场地边界')
      $('siteDlg').open && $('siteDlg').close()
      setView('plan');openAlign()
    } catch (err) { toast(err.message) }
  }
  for (const [id] of CAL) $(id).oninput = onCalibInput
  $('calibDone').onclick = () => {
    closeCalib(true)
    if(P.planRefUrl&&!planWindow(P.planBounds,cur(),planRef)){setView('plan');openAlign()}
  }
  $('calibReset').onclick = () => {
    const base = cur().customPhoto || !cur().photo ? CUSTOM_CAM : (venues[P.venueIndex]?.cam || CUSTOM_CAM)
    for (const v of P.variants) v.cam = { ...(v.cam || {}), ...base }
    paintCalib(); paintRender(false)
  }
  // 导出与分享
  $('exportBtn').onclick = e => { e.stopPropagation(); $('exportPop').hidden = !$('exportPop').hidden }
  addEventListener('click', () => ($('exportPop').hidden = true))
  $('exportPop').onclick = e => { const b = e.target.closest('[data-export]'); if (b) doExport(b.dataset.export).catch(err => toast(err.message)) }
  $('shareBtn').onclick = () => openShare()
  $('copyBtn').onclick = () => { navigator.clipboard?.writeText($('shareUrl').value).then(() => toast('链接已复制'), () => { $('shareUrl').select(); toast('请手动复制链接') }) }
  $('rotateBtn').onclick = async e => {
    const b = e.currentTarget
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = '确认重置'; setTimeout(() => { delete b.dataset.armed; b.textContent = '重置链接' }, 4000); return }
    delete b.dataset.armed; b.textContent = '重置链接'
    try { await shareTokens(true); await paintShareLink(); toast('已换新链接，旧链接立即失效；施工师傅码也已同步更新') } catch (err) { toast(err.message) }
  }
  $('publishBtn').onclick = async () => {
    const b = $('publishBtn'); b.disabled = true; b.textContent = '正在生成…'
    try {
      const out = await publish(false, $('shareAll').checked)
      $('shareState').textContent=`甲方可见提案第 ${out.version} 版 · ${flow.signed?'已签收':'待确认'}`
      if (!$('sharePhone').hidden) $('phoneFrame').contentWindow?.location.reload()
    } catch (err) { toast(err.message) }
    b.disabled = false; b.textContent = '发布当前提案'
  }
  $('shareSeg').onclick = e => {
    const b = e.target.closest('button'); if (!b) return
    for (const x of $('shareSeg').children) x.classList.toggle('on', x === b)
    $('shareQr').hidden = b.dataset.tab !== 'qr'; $('sharePhone').hidden = b.dataset.tab !== 'phone'
    if (b.dataset.tab === 'phone' && $('phoneFrame').dataset.src && $('phoneFrame').src !== $('phoneFrame').dataset.src) $('phoneFrame').src = $('phoneFrame').dataset.src
  }
  // 项目
  $('projPill').onclick = () => openProjects()
  $('projNew').onclick = openNew
  $('projDup').onclick = async () => {
    const b = $('projDup'); b.disabled = true
    try { await switchProject(projectId, 'duplicate'); $('projDlg').close(); toast('已用当前案例开出新单，方案结构全部保留，可直接改客户信息') } catch (e) { toast(e.message) }
    b.disabled = false
  }
  $('projList').onclick = async e => {
    const a = e.target.closest('[data-act]'), r = e.target.closest('[data-arc]')
    if (a) {
      a.disabled = true
      try { await switchProject(a.dataset.act); $('projDlg').close(); toast('已切换项目') } catch (err) { toast(err.message); a.disabled = false }
    }
    if (r) {
      if (!r.dataset.armed) { r.dataset.armed = '1'; r.textContent = '确认归档'; r.classList.add('danger'); return }
      r.disabled = true
      try {
        const id = r.dataset.arc
        await saveNow()
        await api(`./api/projects/${encodeURIComponent(id)}/archive`, {})
        if (id === projectId) await loadWorkspace(true)
        toast('已归档'); openProjects()
      } catch (err) { toast(err.message); r.disabled = false }
    }
  }
  $('readVenue').onclick=()=>scanImages(true)
  $('nParse').onclick = parseBrief
  $('nCreate').onclick = createProject
  $('nPhoto').onchange = e => { newFiles.photo = e.target.files[0] || null; paintNewFiles() }
  $('nPlan').onchange = e => { newFiles.plan = e.target.files[0] || null; paintNewFiles() }
  // 价目表
  $('baseTable').oninput = e => {
    const tr = e.target.closest('tr[data-i]'), k = e.target.dataset.k; if (!tr || !k) return
    const r = baseRows[Number(tr.dataset.i)]
    r[k] = e.target.value
    if (k === 'mode') { r.unit = r.mode === 'area' ? '㎡' : '项'; paintBaseline() }
  }
  $('baseTable').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { baseRows.splice(Number(b.dataset.rm), 1); paintBaseline() } }
  $('baseAdd').onclick = () => {
    baseRows.push({ code: '', name: '', mode: 'count', unit: '项', price: '', isNew: true }); paintBaseline()
    const t = $('baseTable'); t.scrollTop = t.scrollHeight; t.querySelector('tr:last-child input')?.focus()
  }
  $('baseSave').onclick = saveBaseline
  $('baseExport').onclick = async () => {
    try { const res = await api('./api/t05/baseline.csv', undefined, 15000, true); saveFile(await res.blob(), '公司价目表.csv') } catch (e) { toast(e.message) }
  }
  $('baseCsv').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    try {
      await saveNow()
      const out = await api('./api/t05/baseline/import-csv', { csv: await f.text() })
      await openBaseline()
      syncCatalogToProject({...catalog,workflow:out.workflow}, `已导入 ${out.count} 项价目，方案已按新价重算`)
    } catch (err) { toast(err.message) }
  }
  $('baseReset').onclick = async e => {
    const b = e.currentTarget
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = '确认恢复'; setTimeout(() => { delete b.dataset.armed; b.textContent = '恢复示例价库' }, 4000); return }
    delete b.dataset.armed; b.textContent = '恢复示例价库'
    try {
      await saveNow()
      const out = await api('./api/t05/baseline', undefined, 15000, false, 'DELETE')
      await openBaseline()
      syncCatalogToProject(out, '已恢复示例价库，方案已按示例价重算')
    } catch (err) { toast(err.message) }
  }
  // 推进条与使用指引
  $('moreDlg').onclick=e=>{const b=e.target.closest('[data-g]');if(b)guideAction(b.dataset.g)}
  $('guideBar').onclick = e => { const b = e.target.closest('[data-g]'); if (b) guideAction(b.dataset.g) }
  $('guideSteps').onclick = e => { const b = e.target.closest('[data-g]'); if (b) guideAction(b.dataset.g) }
  new ResizeObserver(() => { if (view === 'plan' && step === 'plan') paintPlan() }).observe($('frame'))
}
function paintNewFiles() {
  $('imageConsent').checked=false
  $('imageConsent').disabled=!newFiles.photo || drawingReference(newFiles.photo,newFiles.plan)
  scanImages()
  const names = [newFiles.photo && '场地照：' + newFiles.photo.name, newFiles.plan && '平面图：' + newFiles.plan.name].filter(Boolean)
  $('nFiles').textContent = names.join('　')
}

let clientStream = null, stopCrew = () => {}
function closeStreams() {
  clientStream?.close(); clientStream = null
  stopCrew(); stopCrew = () => {}
}
function listenClient() {
  if (!window.EventSource) return
  clientStream?.close()
  const es = clientStream = new EventSource(`./api/proposals/${encodeURIComponent(P.proposalId)}/events${shareKeys?.clientToken?'?k='+encodeURIComponent(shareKeys.clientToken):''}`)
  const note = $('clientNote')
  es.addEventListener('client_feedback', e => {
    const d = JSON.parse(e.data), text = d.feedback?.mergedText || ''
    note.hidden = false
    note.innerHTML = `<span class="grow"><b>客户留言</b>　${esc(text)}</span><button class="btn small primary" data-apply>按这条改</button><button class="icon-btn" data-x>${icons.close}</button>`
    note.querySelector('[data-apply]').onclick = () => { note.hidden = true; if (step !== 'plan') setStep('plan'); runText(text) }
    note.querySelector('[data-x]').onclick = () => (note.hidden = true)
  })
  es.addEventListener('client_approved', e => { const d = JSON.parse(e.data); toast(`客户已确认第 ${d.version} 版`) })
  es.addEventListener('client_signed', async e => {
    const d = JSON.parse(e.data)
    await refreshMeta()
    if ($('shareDlg').open) paintSign()
    stepMods.quote && (stepMods.quote.stale = true)
    if (step === 'quote') stepMods.quote.render()
    if (step === 'checkin')stepMods.checkin?.reload()
    if (step === 'prepress')stepMods.prepress?.render()
    toast(`客户已电子签收第 ${d.version} 版`)
  })
}

function showLocked(retry) {
  document.body.classList.add('is-locked')
  const bar = $('guideBar')
  bar.className = 'guide demo'
  bar.innerHTML = `<i class="gdot warn"></i><b>已开启商用锁权，员工登录后进入工作台</b><span class="grow"></span><button class="gbtn primary" data-login>${icons.arrow}<span>员工登录</span></button>`
  bar.querySelector('[data-login]').onclick = () => retry(true)
  $('projPill').innerHTML = `<i></i><b>未登录</b><span>请先登录</span>`
}
let lockTries = 0
async function requireLogin(fromUser) {
  if (fromUser === true) lockTries = 0
  const E = window.SaigEnterprise
  showLocked(requireLogin)
  if (!E?.requireAuthIfLocked) return toast('登录组件未加载，请刷新页面')
  const ok = await E.requireAuthIfLocked()
  if (!ok) return
  E.close?.()
  if (++lockTries > 3) return
  await loadWorkspace()
}

async function loadWorkspace(changed=false) {
  editContext=null
  clearTimeout(saveTimer);clearTimeout(syncTimer);clearTimeout(adviceTimer); closeStreams()
  if(changed){projectId='';shareKeys=null;step='plan';history.replaceState(null,'',location.pathname)}
  let r = null
  try { r = await api('./api/t05/project', undefined, 8000) } catch (e) {
    if (e.status === 401) return requireLogin()
    if(P){showLocked(()=>loadWorkspace(true));return toast(e.message)}
    if(e.status===403){showLocked(requireLogin);return toast('请使用授权设计人员账号登录')}
    toast('暂时连不上服务，先在本机查看样例')
  }
  document.body.classList.remove('is-locked'); lockTries = 0
  closeStreams()
  projectId = r?.projectId || ''
  meta = r?.projectMeta || null
  flow=r?.workflow||{}; device=r?.device===true
  if(meta)meta.latestSignoff=flow.signed||null
  if (r?.enterprise) {
    ent.commercialMode = Boolean(r.enterprise.commercialMode)
    ent.onboardingCompleted = Boolean(r.enterprise.onboardingCompleted)
    applyBrand(r.enterprise.brand || {})
  }
  catalog = r?.baseline || catalog
  const blank = !r?.project?.variants?.length
  P = blank ? newProject(0) : r.project
  P.proposalId = r?.project?.proposalId || r?.proposalId || 'P26-001'
  if (!P.customPhotoUrl && typeof P.customPhoto === 'string' && P.customPhoto.startsWith('./api/')) P.customPhotoUrl = P.customPhoto
  for (const v of P.variants) if (!v.cam) v.cam = { ...(venues[P.venueIndex]?.cam || CUSTOM_CAM) }
  P.active = Math.min(P.active || 0, P.variants.length - 1)
  lastSave=flow.key?JSON.stringify(P):''; pendingContent='';pendingKey=''
  pristine = blank && Boolean(projectId) && projectId !== 'default'
  undoStack.length = 0; selected = null; lastSync = ''; lastAdviceKey = ''; keptKey = ''; shareKeys = null
  crewRecords = []; crew = { done: 0, total: 0 }; published = false
  if (calibrating) { calibrating = false; $('calibBar').hidden = true }
  $('clientNote').hidden = true; $('said').hidden = true
  resetSteps()
  const qs = new URLSearchParams(location.search).get('step')
  setStep(['quote', 'checkin', 'prepress'].includes(step) ? step : ['quote', 'checkin', 'prepress'].includes(qs) ? qs : 'plan')
  paintProject()
  if (!projectId) return
  stopCrew = watchCheckins(projectId, event => {
    // 新建前的保存已返回旧工程版本。切换期间不用这条通知再读取旧工程。
    if (event.action === 'revision' && $('nCreate').disabled) return
    loadCrew()
    stepMods.checkin?.reload?.()
  })
  loadCrew()
  if (r?.hasProposal) {
    published = true
    if(flow.revision)try{await shareTokens()}catch{}
    listenClient()
    paintGuide()
  }
  if (blank && projectId !== 'default') setTimeout(openNew, 400)
}

function bootEnterprise() {
  const E = window.SaigEnterprise
  if (!E || new URLSearchParams(location.search).get('embed') === '1') return
  E.init({
    appId: 'T05', mountSelector: 'header.top .tools', hideFloatingTrigger: true,
    csvActions: [{
      id: 'baseline', label: '公司物料基准价库', headers: ['code', 'name', 'unit', 'unitCents', 'taxRate'],
      exportUrl: './api/t05/baseline.csv', templateUrl: './api/t05/baseline.csv',
      onImport: async (_rows, m) => {
        await saveNow()
        const out = await api('./api/t05/baseline/import-csv', { csv: m.text })
        try { const cat = await api('./api/t05/baseline.json'); if (P) syncCatalogToProject({...cat,workflow:out.workflow}, `价目表已导入 ${out.count} 项，方案已按新价重算`) } catch {}
        return out
      }
    }],
    // 转正式营业：演示数据已清空，重载项目并直接进入新建向导
    onGoLiveCompleted: async () => {
      ent.onboardingCompleted = true
      E.close?.()
      await loadWorkspace(true)
      if (!$('newDlg').open) openNew()
    },
    // 白标：公司名、Logo、主题色实时更新顶栏
    onBrandApplied: c => { applyBrand(c); paintGuide() }
  })
}

async function start() {
  bind()
  bootEnterprise()
  await loadWorkspace()
}
start();
