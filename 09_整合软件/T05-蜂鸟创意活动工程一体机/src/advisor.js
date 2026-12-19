// AI 核对建议（本地判断引擎）：只说人话，给出可一键执行的调整动作
import { bill, venuePreset, inspectProduction, trimPlan, describeActions, countType, cashShort, kinds, markedAisles, lockedPoint } from './design.js'

const yuanText = cents => cashShort(cents)

// 只有数字时（旧接口 / 手机端）的简版判断
export function adviseNumbers(n = {}) {
  const budget = Number(n.budget) || 0
  const total = Math.round((Number(n.totalYuan) || 0) * 100)
  const aisle = Number(n.aisleWidth ?? n.aisle) || 0
  const people = Number(n.people) || 0
  const seats = Number(n.seats) || 0
  const evidence = [], flags = []
  let decision = 'LOOKS_GOOD', label = '', action = '可以直接发给客户确认'
  if (Number.isFinite(n.aisleWidth ?? n.aisle) && aisle === 0) {
    decision = 'AISLE_NARROW'; flags.push('aisle_narrow')
    label = '未留出连续通道，请检查落位并现场复核'
    action = '调整占道物品'
  } else if (budget > 0 && total > budget * 100) {
    decision = 'OVER_BUDGET'; flags.push('over_budget')
    label = `超出预算 ${yuanText(total - budget * 100)}，建议先减几盏灯或少做一两块展板`
    action = '一键调整到预算内'
  } else if (aisle > 0 && aisle < 1.5) {
    decision = 'AISLE_NARROW'; flags.push('aisle_narrow')
    label = `主通道只有 ${aisle} 米，人多时会挤，建议拿掉一组桌椅`
  } else if (venuePreset(n.kind)===2 && people && seats < people * 0.85) {
    decision = 'SEATS_SHORT'; flags.push('seats_short')
    label = `座位 ${seats} 个，比来宾少 ${people - seats} 个，建议补椅子`
  } else {
    label = `空间够用${aisle ? `、主通道 ${aisle} 米` : ''}${budget ? (total <= budget * 100 ? `，总价在预算内（还剩 ${yuanText(budget * 100 - total)}）` : '') : ''}`
  }
  if (aisle) evidence.push(`主通道 ${aisle} 米`)
  if (budget) evidence.push(`预算 ${yuanText(budget * 100)}，当前 ${yuanText(total)}`)
  if (seats) evidence.push(`座位 ${seats} 个，来宾 ${people} 人`)
  return { decision, verdict_label: label, reasoning: label, evidence, risk_flags: flags, suggested_action: action, fix: null }
}

// 同一场地也可能有完全不同的任务。只引用当前布置中出现过的数量。
export function layoutNotes(s,prod=inspectProduction(s)){
  const n=type=>countType(s,type)
  const rows=s.pt.filter(p=>p.type==='seating').map(p=>p.rows).filter(Number.isFinite)
  const seats=prod.seats?`${prod.seats} 席${rows.length?'，最多 '+Math.max(...rows)+' 排':''}`:'尚未布置座席'
  const tables=n('table')?`${n('table')} 张展桌`:'尚未布置展桌'
  const panels=n('panel')?`${n('panel')} 块展板`:'尚未布置展板'
  const sign=n('sign')?`${n('sign')} 处导视`:'入口导视待补'
  const checks={
    市集:`${tables}，先沿两侧复核外摆后能否并行通行`,
    快闪:`${tables}，把排队和取货分开，试走出口回路`,
    展览:`${panels}，在转角逐块检查反光与参观视线`,
    展会:`${panels}、${tables}，洽谈区与观展动线分开`,
    沙龙:`${seats}，交流席与签到区分开，先复核后排视线`,
    发布会:`${seats}，分别从两侧末排检查主视觉是否被挡`,
    论坛:`${seats}，让发言人上下台路线避开观众区`,
    会议:`${seats}，按参会名单复核席签和末排听音`,
    年会:`${seats}，分区入座，先走一遍上台与返席路线`,
    路演:`${seats}，检查换场时演示设备与候场人员的交叉动线`,
    婚礼:`${seats}，沿仪式路线复核花艺和摄影机位的净空`,
    庆典:`${sign}，核对迎宾队列与仪式区是否相互遮挡`,
    开幕式:`${sign}，先核对候场人数与仪式队列的入场顺序`
  }
  const note=checks[s.kind]||`${s.pt.length} 处布置，按来宾抵达顺序复核入口与签到位置`
  const hints=[`${note}。`]
  if(prod.seats && prod.seats<s.people && (s.kind==='沙龙'||venuePreset(s.kind)===2))hints.unshift(`${s.people} 位来宾、${prod.seats} 个座位，全员入座还差 ${s.people-prod.seats} 席。`)
  if(prod.perPerson<1.5)hints.push(`${prod.area} 平方米预计 ${s.people} 人，先核对分流与等候区。`)
  if(s.d>s.w)hints.push('场地进深大于面宽，核对远端导视与转弯位置。')
  if(s.w>s.d*1.45)hints.push('横向场地可分散签到与主背景，复核两侧视线。')
  if(prod.powerKw)hints.push(`设备合计约 ${prod.powerKw} 千瓦，分列用电回路交电工核对。`)
  return [...new Set(hints)]
}

// 有完整方案时：算出具体问题和可执行的调整
export function adviseScene(s) {
  const b = bill(s)
  const prod = inspectProduction(s)
  const total = b.totalCents, budgetCents = (Number(s.budget) || 0) * 100
  const evidence = [
    `场地 ${s.w}×${s.d} 米，${s.people} 人，人均 ${prod.perPerson} 平米`,
    `主通道约 ${prod.aisle} 米`,
    budgetCents ? `预算 ${yuanText(budgetCents)}，当前含税 ${yuanText(total)}` : `当前含税 ${yuanText(total)}`,
    `用电约 ${prod.powerKw} kW（${prod.needPower}）`
  ]
  const flags = []
  const editable=type=>s.pt.filter(p=>p.type===type && !lockedPoint(s,p,{},true))
  const canAdd=type=>!lockedPoint(s,{type}) && (!countType(s,type)||editable(type).length>0)
  let decision = 'LOOKS_GOOD', label, fix = null, action = '可以直接发给客户确认'

  const hasBack = s.pt.some(p => p.type === 'back')
  const lights = countType(s, 'washlight') + countType(s, 'parlight')
  const occupied = markedAisles(s).find(path => path.blocks.length)
  if (occupied) {
    decision = 'AISLE_NARROW'; flags.push('aisle_narrow')
    const q = occupied.blocks[0]
    label = `${q.id} ${q.name} 占用通道，连续净宽约 ${occupied.clear} 米。请移动物品，再现场复核。`
    action = '调整占道物品'
  } else if (budgetCents && total > budgetCents) {
    const plan = trimPlan(s, budgetCents / 100)
    decision = 'OVER_BUDGET'; flags.push('over_budget')
    const what = describeActions(plan.actions)
    label = `超出预算 ${yuanText(total - budgetCents)}` + (what ? `，建议${what.replace(/、/g, '，')}` : '，没有可自动减配的点位，请核对预算与保留项')
    if (what && !plan.reached) label+='，减配后仍超出 '+yuanText(plan.overCents)
    if (plan.actions.length) fix = { actions: plan.actions, label: what, afterCents: plan.totalCents }
    action = plan.reached ? '一键调整到预算内' : '先减配，剩余差额需要和客户沟通'
  } else if (prod.aisle < 1.5) {
    decision = 'AISLE_NARROW'; flags.push('aisle_narrow')
    const type = ['lounge','table','bench'].find(t=>editable(t).length)
    label = `主通道约 ${prod.aisle} 米，请先调整两侧落位，再复核现场净宽`
    action = '复核通道'
    if(type){
      const item=`1 ${kinds[type][5]}${kinds[type][0]}`
      label+=`，可先试减 ${item}`
      const p=editable(type).at(-1)
      fix = { actions: [{ op:'remove', type, qty:1, pointId:p.id, from:p.qty }], label: `去掉 ${item}` }
    }
  } else if (venuePreset(s.kind)===2 && prod.seats < Math.ceil(s.people * 0.85)) {
    const gap = Math.ceil(s.people * 0.96) - countType(s, 'seating')
    decision = 'SEATS_SHORT'; flags.push('seats_short')
    label = `座位 ${prod.seats} 个，比来宾少 ${s.people - prod.seats} 个，建议加 ${gap} 把椅子`
    if (canAdd('seating') && gap<=500) fix = { actions: [{ op: 'add', type: 'seating', qty: gap }], label: `加 ${gap} 把椅子` }
  } else if (hasBack && lights === 0) {
    decision = 'NEEDS_LIGHT'; flags.push('backdrop_dark')
    label = '主视觉前面没有灯，拍照会偏暗，建议加 2 盏面光灯'
    if (canAdd('washlight')) fix = { actions: [{ op: 'add', type: 'washlight', qty: 2 }], label: '加 2 盏面光灯' }
  } else if (prod.perPerson < 1) {
    decision = 'CROWDED'; flags.push('crowded')
    label = `人均不到 1 平米（${prod.perPerson}），建议分批入场或换更大的场地`
  } else {
    const notes=layoutNotes(s,prod)
    const room=budgetCents?budgetCents-total:null
    const headline=room!=null && room<budgetCents*.05
      ? `余量 ${yuanText(room)}，复核进场搬运与加班费用。`
      : notes[0]
    label=`主通道 ${prod.aisle} 米（估算）。${headline}`
    for(const note of notes)if(!evidence.includes(note))evidence.push(note)
    action='复核现场条件'
  }
  return {
    decision, verdict_label: label, reasoning: label, evidence, risk_flags: flags,
    suggested_action: action, fix, totalCents: total, aisle: prod.aisle, seats: prod.seats
  }
}
