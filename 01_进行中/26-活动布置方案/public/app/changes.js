// 浏览器与服务端共用同一套试算。只有明确编辑且整单复算成功才返回可提交的副本。
import { applyActions, bill, cash, clone, countType, errors, GROUPED, kinds, lightings, simulateIntent, themes, toCents, typeName } from './design.js'
import { finishIntent, parseIntent, verifiedActions } from './intent.js'

const uniq = values => [...new Set(values)]
const pointCount = (scene, a) => a.pointId ? scene.pt.find(p=>p.id===a.pointId)?.qty || 0 : countType(scene,a.type)
const objectName = a => (a.pointId ? a.pointId+' ' : '')+typeName(a.type)
const mergeGuards = (a,b) => uniq([...(a||[]),...(b||[])])

export function parseRequest(text, scene, context={}, asVariant=false) {
  const request = parseIntent(text,{...scene, ...context,briefMode:false})
  const repeat = context.preview && /^(?:请|那就|就)?(?:这么办|这样办|这么做|按(?:刚才|刚刚|上面|这个|这次|上次|这版)(?:的)?(?:试算|预览|方案|结果)?(?:来|改|执行|应用|另存|另建(?:一版|方案))|确认(?:应用|执行)(?:刚才的)?(?:试算|预览)?|apply (?:it|the preview|those changes))(?:吧|了)?[。.!！]?$/i.test(text)
  if (repeat) {
    Object.assign(request,clone(context.preview))
    request.confirmedPreview=true
    request.evidence=clone(context.preview.evidence || [])
    request.clarification=null
    request.issues=[]
    request.createVariant=Boolean(asVariant || request.createVariant || /另存|另建/.test(text))
    return finishIntent(request,request.createVariant?'variant':'change')
  }
  if ((asVariant || request.continued && context.pending?.createVariant) && (request.mode==='change' || !text.trim())) {
    request.createVariant=true
    request.beautify=text.trim() ? request.beautify : false
    request.clarification=null
    return finishIntent(request,'variant')
  }
  if (request.mode==='clarify' && request.pending && (request.createVariant || asVariant)) request.pending.createVariant=true
  return request
}

// 新项目从自动布局起步，手填场地、人数、预算保持不变。两端按同一套数量与锁定规则加减。
export function applyBriefItems(scene,intent) {
  const notes=[...intent.issues]
  const actions=[]
  for (const a of intent.actions) {
    if (a.op==='set' && a.qty==null) {
      if (countType(scene,a.type)) continue
      if (GROUPED.has(a.type)) {
        notes.push('请补充'+typeName(a.type)+'的数量')
        continue
      }
      actions.push({...a,qty:1})
    } else actions.push(a)
  }
  if (actions.length) {
    try { applyActions(scene,actions,intent) }
    catch (e) { notes.push('物料数量未套用，请核对要求。'+e.message) }
  }
  return uniq(notes)
}

// 已保存项目由服务端按版本读取，本地未保存时仅补齐点位计数与朝向。
export function editState(s,context,draft=false) {
  const {selected,pending,reference,lastChange,protectedTypes,protectedIds}=context
  const state={id:s.id,version:s.version,selected,pending,reference,lastChange,protectedTypes,protectedIds}
  if (draft) Object.assign(state,{people:s.people,budget:s.budget,lighting:s.lighting,previousLighting:s.previousLighting,points:s.pt.map(({id,type,qty,locked,protected:fixed,name})=>
    ({id,type,qty,locked,protected:fixed,side:name?.match(/[左右]/)?.[0]}))})
  return state
}

export function reconcileChange(scene,local,reply,options={}) {
  // 忽略服务端返回的任意自由文本、权限、价格、模型动作或整份场景。仅重放本轮证据可验证的候选。
  const intent=verifiedActions(local,reply?.candidates) || local
  const result=planChange(scene,intent,options)
  // 未保存的前端草稿没有向服务端提交价表。其数量/布局检查也有权拒绝变更。
  const draftBlocked=options.draft && !result.changed && ['keep','clarify'].includes(result.mode)
  if (reply && (reply.ok!==true || !draftBlocked && reply.mode!==result.mode ||
    options.key!=null && reply.baseKey!==options.key || options.receiptId!=null && reply.receiptId!==options.receiptId ||
    result.quote && options.draft===false && !reply.quote ||
    result.quote && reply.quote && ['beforeCents','afterCents','deltaCents','beforeTaxCents','afterTaxCents','taxRate','version','variantId','nextId','nextVersion','budgetCents']
      .some(k=>reply.quote[k]!==result.quote[k]))) {
    throw Error('点位、报价或请求状态已变化，请重新核对')
  }
  return {intent,result}
}

export function differences(s,next) {
  const diff = []
  const after = new Map(next.pt.map(p=>[p.id,p]))
  const before = new Map(s.pt.map(p=>[p.id,p]))
  for (const id of new Set([...before.keys(),...after.keys()])) {
    const p=before.get(id), q=after.get(id)
    if (p?.qty===q?.qty) continue
    const {type,unit}=p||q
    diff.push({pointId:id,type,unit,before:p?.qty||0,after:q?.qty||0})
  }
  for (const field of ['people','lighting','theme','budget']) {
    if (s[field]!==next[field]) diff.push({field,before:s[field],after:next[field]})
  }
  return diff
}

export function describeDiff(s,next,diff) {
  const notes=[]
  for (const type of uniq(diff.map(x=>x.type).filter(Boolean))) {
    const points=diff.filter(d=>d.type===type)
    const ids=points.length<=4 ? points.map(p=>p.pointId+' '+p.before+' → '+p.after).join('、') : points.length+' 个点位'
    const before=countType(s,type), after=countType(next,type)
    if (before===after) {
      notes.push(typeName(type)+' '+ids)
    } else notes.push(typeName(type)+' '+before+' → '+after+' '+kinds[type][5]+'（'+ids+'）')
  }
  if (s.people!==next.people) notes.push('人数 '+s.people+' → '+next.people)
  if (s.theme!==next.theme) notes.push('配色 '+themes[s.theme][0]+' → '+themes[next.theme][0])
  if (s.lighting!==next.lighting) notes.push('灯光 '+lightings[s.lighting]+' → '+lightings[next.lighting])
  if (s.budget!==next.budget) notes.push('预算 '+(s.budget ? cash(toCents(s.budget)) : '未设')+' → '+cash(toCents(next.budget)))
  return notes
}

export function quoteDelta(s,before,next,after) {
  const deltaCents=after.totalCents-before.totalCents
  return { beforeCents:before.totalCents, afterCents:after.totalCents, deltaCents,
    beforeTaxCents:before.taxCents, afterTaxCents:after.taxCents,
    taxRate:s.taxRate, variantId:s.id, version:s.version, nextId:next.id, nextVersion:next.version,
    budgetCents:next.budget ? toCents(next.budget) : null }
}

export function quoteText(q) {
  const delta=q.deltaCents
  return '含税报价 '+cash(q.beforeCents)+' → '+cash(q.afterCents)+'，'+
    (delta===0 ? '金额不变' : (delta<0?'节省 ':'增加 ')+cash(Math.abs(delta)))+'。'
}

function currentQuote(s,b,intent) {
  const notes = new Set()
  if (intent.capacity) {
    const chairs=countType(s,'seating')
    const seats=s.pt.reduce((n,p)=>n+(kinds[p.type]?.[8]||0)*p.qty,0)
    const delta=seats-intent.capacity
    return '现有座椅 '+chairs+' 把，其他座位 '+(seats-chairs)+' 个，合计 '+seats+' 个。按 '+intent.capacity+' 人计算，'+
      (delta<0?'还差 '+(-delta)+' 个座位。':delta===0?'刚好坐满。':'还余 '+delta+' 个座位。')
  }
  for (const obj of intent.subjects) {
    const rows=b.rows.filter(r=>r.type===obj.type && (!obj.pointId || obj.pointId===r.id))
    const n=pointCount(s,obj)
    const name=objectName(obj)
    const price=s.prices?.find(p=>p.code===kinds[obj.type][1])
    const unit=kinds[obj.type][5]
    const detail=n ? n+' '+unit+'，税前小计 '+cash(rows.reduce((sum,r)=>sum+r.subtotalCents,0)) : '尚未布置'
    const rate=price ? '，基准单价 '+cash(price.unitCents)+'/'+(price.mode==='area'?'㎡':price.unit||unit) : ''
    notes.add(name+' '+detail+rate+'。')
  }
  notes.add('当前含税报价 '+cash(b.totalCents)+'。')
  if (s.budget) {
    const balance=toCents(s.budget)-b.totalCents
    notes.add('预算 '+cash(toCents(s.budget))+'，'+(balance>=0?'结余 ':'超出 ')+cash(Math.abs(balance))+'。')
  }
  return [...notes].join('')
}

function unchanged(mode,message,extra={}) {
  return {mode,changed:false,diff:[],message,...extra}
}

export function planChange(scene, intent, {letter='B',context={},paintPreview}={}) {
  if (intent.mode==='clarify' || intent.fallback) return unchanged('clarify',intent.clarification || '请补充具体变更要求。',{pending:intent.pending})
  if (intent.mode==='undo') return unchanged('undo','请撤销上一步。')
  if (intent.mode==='keep') return unchanged('keep',(intent.heard.join('、') || '保留现有布置')+'，方案未修改。')
  try {
    const s=clone(scene)
    const before=bill(s)
    if (intent.mode==='query') return unchanged('query',currentQuote(s,before,intent),{quote:quoteDelta(s,before,s,before)})
    const preview=intent.mode==='preview'
    const variant=intent.mode==='variant'
    if (!['change','variant','preview'].includes(intent.mode)) return unchanged('clarify','请说明要操作的物料或点位。')
    if (variant && (!letter || letter===s.id)) return unchanged('clarify','最多保留 5 个方案，请先整理已有方案。')
    const spec=preview ? intent.preview : intent
    const guards={...spec,protectedTypes:intent.protectedTypes,protectedIds:intent.protectedIds}
    // 之前要求保留的物料对后续自动优化仍然生效。新的明确数量指令可以更改口头要求，不能跳过点位锁。
    if (spec.trim || spec.beautify) {
      const explicit=spec.actions.map(a=>a.type)
      guards.protectedTypes=mergeGuards(guards.protectedTypes,context.protectedTypes?.filter(t=>!explicit.includes(t)))
      guards.protectedIds=mergeGuards(guards.protectedIds,context.protectedIds?.filter(id=>!spec.actions.some(a=>a.pointId===id)))
    }
    const {next,plan}=simulateIntent(s,guards)
    const diff=differences(s,next)
    if (variant) {
      next.id=letter
      next.name='方案 '+letter
      next.version=1
    }
    const previous=new Set(errors(s))
    const problem=errors(next).find(v=>!previous.has(v))
    if (problem) {
      const seats=spec.actions.some(a=>a.type==='seating')?'目标座椅 '+countType(next,'seating')+' 把。':''
      return unchanged('clarify',seats+problem+'，请调整数量或先手动安排点位。本次未修改。')
    }
    const after=bill(next)
    const quote=quoteDelta(s,before,next,after)
    const notes=describeDiff(s,next,diff)
    const shortfall=plan?.overCents ? '保留必要用量和受保护项后，距目标还差 '+cash(plan.overCents)+'。' : ''
    const reduction=plan && {targetCents:plan.targetCents,overCents:plan.overCents,reached:plan.reached,actions:plan.actions}
    if (!diff.length && !variant) return unchanged(preview?'preview':'keep','当前方案无需变更。含税报价 '+cash(before.totalCents)+'。'+shortfall,{quote,reduction})
    const message=(preview?(intent.confirmReason || '')+(context.preview?'本轮从当前方案重新试算，未叠加上轮试算。':'仅试算，当前方案未改。'):variant?'另建'+next.name+'。':'')+
      (notes.length?notes.join('，')+'。':'')+quoteText(quote)+shortfall
    if(preview && diff.length)paintPreview?.(clone(next))
    return {mode:intent.mode,changed:!preview,diff,quote,reduction,message,...(!preview && {next})}
  } catch (error) {
    const message=error instanceof TypeError ? '请核对当前点位与价目表后重试' : error.message
    const pending=error.pending && {...error.pending,preview:intent.mode==='preview',createVariant:intent.mode==='variant'}
    return unchanged('clarify',message+'，方案未修改。',{pending})
  }
}

// 只保留一次指代需要的字段。对话不写入项目、历史版本或客户提案。
export function nextContext(before,intent,result,prior={}) {
  const retain=result.mode==='keep'||result.changed||result.pending
  const context={
    protectedTypes:mergeGuards(prior.protectedTypes,retain?intent.protectedTypes:[]),
    protectedIds:mergeGuards(prior.protectedIds,retain?intent.protectedIds:[])
  }
  if (result.mode==='keep' && intent.replaceHold?.held) {
    const {type,pointId}=intent.replaceHold
    if(pointId && !intent.protectedIds.includes(pointId))context.protectedIds=context.protectedIds.filter(id=>id!==pointId)
    if(!pointId && !intent.protectedTypes.includes(type))context.protectedTypes=context.protectedTypes.filter(t=>t!==type)
  }
  if (result.pending) context.pending=clone(result.pending)
  if (result.mode==='preview' && result.diff.length && intent.preview) {
    context.preview={...clone(intent.preview),protectedTypes:intent.protectedTypes,protectedIds:intent.protectedIds}
    for(const a of context.preview.actions) delete a.evidence
  }
  if (['keep','query'].includes(result.mode) && intent.subjects.length===1) context.reference={...intent.subjects[0],held:result.mode==='keep'}
  const latest=(intent.preview || intent).actions.at(-1)
  if (latest && (result.changed || context.preview)) {
    const {type,pointId,op,qty}=latest
    context.lastChange={type,pointId,op,qty,applied:result.changed,before:pointCount(before,latest),after:result.changed ? pointCount(result.next,latest) : pointCount(before,latest),...latest.correction}
    if (result.changed) {
      if(intent.actions.length>1)context.lastChange.multiple=true
      const added=result.diff.filter(d=>d.type===type && d.after>d.before)
      if (added.length===1 && !pointId && added[0].after-added[0].before===context.lastChange.after-context.lastChange.before)
        context.lastChange.addedAt=added[0].pointId
      for(const a of intent.actions.filter(a=>a.op!=='remove')) {
        if (a.pointId) context.protectedIds=mergeGuards(context.protectedIds,[a.pointId])
        else context.protectedTypes=mergeGuards(context.protectedTypes,[a.type])
      }
    }
  } else if (result.changed && intent.lighting && !intent.restoreLighting && result.diff.length===1 && result.diff[0].field==='lighting')
    context.lastChange={field:'lighting',after:result.next.lighting}
  else if (result.changed && intent.budget!=null) context.lastChange={field:'budget'}
  else if (!result.changed && prior.lastChange) context.lastChange=prior.lastChange
  return context
}
