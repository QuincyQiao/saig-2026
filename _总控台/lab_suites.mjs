async function safety({id,x,request:q,check}) {
  const synth = (module,params)=>q('synth/run',{module:'#'+module,seed:37,...params})
  const config = (n,body)=>q('config/'+n,body,{},200,'PUT')
  const before = (await q('report')).stats.total
  if(id==='zone') {
    const polygon=[[.2,.2],[.8,.2]]
    const bad=await q('config/02',{polygon,speedLimit:x},{},400,'PUT')
    check(/3.*顶点/.test(bad.error),bad.error)
    await config('02',{polygon:[...polygon,[.5,.8]],speedLimit:x})
    const ride=inRestrictedZone=>synth('02',{vehicleType:'ebike',speedKmh:x,inRestrictedZone,pushToBoard:true})
    const outside=await ride(false), inside=await ride(true)
    check(!outside.triggered && inside.triggered && inside.metrics.speedKmh===x,
      `${x} 公里/时，区外${outside.triggered?'提示':'无提示'}，区内${inside.triggered?'提示':'无提示'}`)
    const added=(await q('report')).stats.total-before
    return check(added===1 && inside.alert?.status==='pending' && inside.needs_human_review && inside.auto_executed===false,
      `新增 ${added} 条，${inside.alert?.status==='pending'?'待人工复核':'请核对复核状态'}`)
  }
  if(id==='reopen') {
    const event=await synth('03',{postureType:'fall',durationSec:x,pushToBoard:true})
    const path='alerts/'+event.alert.id
    const review=async(action,note)=>{
      await q(path+'/review',{action,note})
      return (await q(path)).alert
    }
    const wrong=await review('false_positive','交班演练，误标')
    check(wrong.status==='false_positive',`倒地 ${x} 秒，${wrong.status==='false_positive'?'被标为误报':wrong.status}`)
    const reset=await review('reopen','取消误标，再看相邻帧')
    check(reset.status==='pending' && reset.id===wrong.id,`原事件${reset.status==='pending'?'回到待复核':'未回到待复核'}`)
    const done=await review('confirm','已人工复核演练画面')
    await q(path+'/review',{action:'confirm',note:'已人工复核演练画面'},{},409)
    const after=(await q(path)).alert, extra=after.auditLog.length-done.auditLog.length
    const count=(await q('report')).stats.total-before
    return check(after.status==='confirmed' && !extra && count===1,`本次共 ${count} 条事件，再次确认新增 ${extra} 条记录`)
  }
  let event
  if (id==='crowd') {
    await config('01',{thresholds:{blue:20,yellow:25,orange:30,red:35}})
    const {metrics} = await synth('01',{peopleCount:x})
    const count = metrics.heatGrid.flat().reduce((a,b)=>a+b,0)
    const level = ['blue','yellow','orange','red'][Math.min(3, Math.floor((x-20)/5))]
    const colors = {blue:'蓝',yellow:'黄',orange:'橙',red:'红'}
    check(metrics.level===level && count===x, `热力图共 ${count} 人，${colors[metrics.level]}色提示`)
    await config('02',{polygon:[[.2,.2],[.8,.2],[.5,.8]],speedLimit:20})
    const bike=await synth('02',{vehicleType:'ebike',speedKmh:26,inRestrictedZone:false})
    const walk=await synth('02',{vehicleType:'pedestrian',speedKmh:5,inRestrictedZone:true})
    check(bike.triggered && !walk.triggered, `电动车${bike.triggered?'触发':'未触发'}，行人${walk.triggered?'触发':'未触发'}`)
    event=await synth('05',{mode:'surge',pushToBoard:true})
    const queue=await synth('05',{mode:'whitelist_queue'})
    check(event.triggered && !queue.triggered, `广场${event.triggered?'提示':'未提示'}，排队区${queue.triggered?'提示':'未提示'}`)
  } else if(id==='motion') {
    const fall=await synth('03',{postureType:'fall',durationSec:x})
    const tie=await synth('03',{postureType:'tie_shoe',durationSec:x})
    check(fall.triggered===(x>10) && !tie.triggered,`${x} 秒倒地${fall.triggered?'触发':'未触发'}，系鞋带${tie.triggered?'触发':'未触发'}`)
    event=await synth('04',{motionType:'conflict',intensity:100,pushToBoard:true})
    const hug=await synth('04',{motionType:'hug',intensity:100})
    const frames=event.timelineFrames.map(f=>f.offsetSec)
    check(event.triggered && !hug.triggered && frames.length===11 && frames.every((v,i)=>v===i-5),
      `冲突${event.triggered?'触发':'未触发'}，${frames.length} 帧，拥抱${hug.triggered?'触发':'未触发'}`)
    const prop=await synth('06',{itemType:'prop_blade',reflectivity:1})
    const umbrella=await synth('06',{itemType:'umbrella',reflectivity:1})
    check(prop.triggered && !umbrella.triggered && prop.metrics.crop.w>0,
      `道具${prop.triggered?'触发':'未触发'}，雨伞${umbrella.triggered?'触发':'未触发'}，放大区域${prop.metrics.crop.w?'可用':'缺失'}`)
  } else {
    const parcel=captureTime=>synth('08',{caseType:'oversize_parcel',durationSec:x,captureTime,pushToBoard:true})
    const off=await parcel('23:00')
    await config('08',{enabled:true,start:'22:30',end:'02:00',minStaySec:30})
    event=await parcel('23:00')
    const late=await parcel('02:01')
    check(off.gate==='off' && event.triggered && late.gate==='outside' && !late.triggered,
      [off,event,late].map(v=>v.triggered?'提示':'未提示').join(' → '))
    const search=await q('search',{q:'巴公房子广场 红色外套 黑裤子',from:'15:00',to:'16:00'})
    const first=search.rankedResults[0]?.id
    check(first==='CAP-001' && search.exportData.records.some(r=>r.id===first),`命中 ${search.total} 条，首条 ${first||'无'}，导出 ${search.exportData.records.length} 条`)
    const trace=await q('trace',{targetId:first,minScore:.99})
    const ordered=trace.trajectory.every((v,i,a)=>!i || v.timestamp>a[i-1].timestamp)
    check(trace.cameraCount>=4 && ordered && trace.syntheticOnly,`${trace.cameraCount} 个机位，时序${ordered?'递增':'异常'}`)
  }
  const alert=event.alert
  if (!alert || alert.status!=='pending' || !event.needs_human_review || event.auto_executed!==false) return check(false,'未取得待人工复核的合成提示')
  const route='alerts/'+alert.id
  if(id==='motion') {
    await q(route+'/review',{action:'confirm',note:'演练中手动复核相邻帧'})
    const seen=(await q(route)).alert
    check(seen.status==='confirmed' && seen.auditLog.length>0, `待复核 → ${seen.status==='confirmed'?'已确认':seen.status}，${seen.auditLog.length} 条记录`)
  } else {
    const report=await q('report')
    const current=(await q(route)).alert
    check(report.stats.total===before+1 && current.status==='pending',`待人工复核，日报事件 ${before} → ${report.stats.total}`)
  }
}

async function campus({id,x,text,request:q,check,load}) {
  const role=(name,actor)=>({'x-role':name,...(actor?{'x-actor':actor}:{})})
  const owner=role('requester','p01'), admin=role('steward')
  const call=(path,body,who=owner,code)=>q(path,body,who,code)
  const ledger=()=>call('escrow/ledger',undefined,admin)
  if(id==='unclear') {
    const initial=await ledger(),before=initial.entries.length
    const input={text:`帮我带饭，给 ${x} 积分`}
    // 两版发单页使用同一个业务解析器，部分版本未单独提供预览路由。
    const {parseOrder}=await load('lib/matcher.mjs')
    const task=await parseOrder(input,initial.limits.singleLimit)
    const missing=task.defaults.map(key=>({deadline:'时间',destination:'交接点'}[key]||key))
    check(missing.includes('时间') && missing.includes('交接点'),`待补充${missing.join('、')||'项未识别'}`)
    const body={...input,destination:'图书馆门口',deadline:'12:90'}
    const bad=await call('orders',body,owner,422)
    const delta=(await ledger()).entries.length-before
    check(/时分|时间/.test(bad.error) && delta===0,`${bad.error}，新增流水 ${delta} 笔`)
    const {order}=await call('orders',{...body,deadline:'12:30'})
    const frozen=(await ledger()).entries.filter(e=>e.orderId===order.id && e.type==='FREEZE')
    return check(order.task.deadline==='12:30' && order.task.destination===body.destination && frozen.length===1 && order.escrow.frozen===x,
      `${order.task.deadline} · ${order.task.destination}，冻结 ${frozen.length} 次，共 ${order.escrow.frozen} 积分`)
  }
  if(id==='undo') {
    // 仅压缩本份演练的无人接单等待时间，自动委托版可以直接撤销。
    await q('escrow/limits',{timeoutSeconds:2},admin,200,'PUT')
    const {order}=await call('orders',{text:'送资料到图书馆门口',deadline:'17:30',budget:x,mode:'fixed',pilot:true,freezeConfirmed:true})
    const instant=!!order.pilot
    check(order.escrow.frozen===x && !order.escrow.released,`冻结 ${order.escrow.frozen} 积分，${instant?'可直接撤销':'本版等待超时退款'}`)
    const path='orders/'+order.id+(instant?'/undo':'/timeout-refund')
    if(!instant) {
      await call(path,{},owner,409)
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(order.expiresAt)-Date.now())+80))
    }
    const {order:{escrow:e}}=await call(path,{})
    check(e.status==='REFUNDED' && e.refunded===x && !e.frozen && !e.released,
      `${instant?'即时撤销':'无人接单超时'}，退回 ${e.refunded}，冻结 ${e.frozen}，放款 ${e.released} 积分`)
    await call(path,{},owner,instant?409:200)
    const log=await ledger(),n=log.entries.filter(v=>v.orderId===order.id && ['CANCEL_REFUND','TIMEOUT_REFUND'].includes(v.type)).length
    return check(n===1 && log.balanced,`退款 ${n} 笔，账本${log.balanced?'平衡':'不平'}`)
  }
  if(id==='privacy') {
    const test=await call('privacy/audit-15',{})
    check(test.passed===15 && test.leaks===0,`通过 ${test.passed}/15，泄露 ${test.leaks} 条`)
    await call('orders',{category:'快递',budget:x},owner,422)
    check((await ledger()).balanced,`${x} 积分被拒绝，已核对账本`)
    const {order}=await call('orders',{category:'打印',deadline:'17:30',destination:'图书馆门口',points:8,mode:'fixed'})
    const next=(await call('orders/'+order.id+'/match/expand',{})).order
    const a=order.candidates,b=next.candidates,unique=new Set([...a,...b].map(v=>v.id)).size
    return check(a.length>0 && b.length>0 && Math.max(a.length,b.length)<=3 && unique===a.length+b.length,`两轮分别邀请 ${a.length}、${b.length} 人，共 ${unique} 位`)
  }
  const {order}=await call('orders',{text:text.split('。')[0],mode:'fixed'})
  const path='orders/'+order.id+'/'
  const act=async (route,body={},who)=> (await call(path+route,body,who)).order
  const lunch=id==='lunch'
  if (lunch) check(order.task.deadline==='12:30' && order.escrow.frozen===x,`${order.task.deadline} 前交接，冻结 ${order.escrow.frozen} 积分`)
  const offers=(await act('negotiate')).offers
  const candidate=offers.find(v=>v.eligible)
  if(lunch) check(candidate && offers.length<=3,`邀请 ${offers.length} 位，${offers.filter(v=>v.eligible).length} 位符合条件`)
  const helper=role('helper',candidate.id)
  await call(path+'accept',{},helper,422)
  await act('accept',{confirmed:true},helper)
  const confirmed=await act('owner-confirm',{confirmed:true})
  const delivered=await act('deliver',{},helper)
  check(confirmed.deal.points===x && delivered.status==='DELIVERY_REPORTED',`双方确认 ${confirmed.deal.points} 积分，已报告送达`)
  if (lunch) {
    const paid=await act('confirm-delivery')
    await call(path+'confirm-delivery',{},owner,409)
    const log=await ledger()
    const releases=log.entries.filter(e=>e.type==='RELEASE' && e.orderId===order.id).length
    check(delivered.escrow.frozen===x && releases===1 && paid.escrow.released===x && log.balanced,`放款 ${releases} 次，共 ${paid.escrow.released} 积分，余额${log.balanced?'相符':'异常'}`)
    const first=await act('review',{stars:5,comment:'按时送到'})
    const second=await act('review',{stars:4,comment:'顺利交接'},helper)
    check(!first.revealed && second.revealed,`首评${first.revealed?'公开':'保密'}，双方评价${second.revealed?'已揭示':'未揭示'}`)
  } else {
    const dispute=await act('dispute',{reason:'只收到部分餐食，饮料洒了'})
    await call(path+'confirm-delivery',{},owner,409)
    check(dispute.escrow.status==='DISPUTED' && dispute.escrow.frozen===x,`争议中冻结 ${dispute.escrow.frozen} 积分，直接放款被拒绝`)
    const {escrow:e}=await act('dispute',{action:'settle',decision:'SPLIT',ratio:.25},admin)
    check(e.released===x/4 && e.refunded===x*.75 && !e.frozen && (await ledger()).balanced,`放款 ${e.released}，退还 ${e.refunded}，冻结 ${e.frozen} 积分`)
  }
  const diary=await call(path+'diary')
  check(diary.verified===lunch,diary.verified?'日记标为已履约':'未记为正常收货')
}

async function kitchen({id,x,request:q,check}) {
  const owner={'x-role':'owner'},guest={'x-role':'customer'}
  const shop=(path,body,status,method)=>q(path,body,owner,status,method)
  const itemId='yuzi-zhajiang'
  const meal={tableNo:'A1',diningType:id==='takeout'?'takeout':'dine_in',items:[{itemId,qty:x}]}
  const yuan=cents=>(cents/100).toFixed(2)+' 元'
  if(id==='voice') {
    const before=await shop('state'), net=s=>s.reports.daily.netCents
    const bad=await shop('ledger/voice',{transcript:'采购五花肉三斤',previewOnly:false},422)
    const unchanged=(await shop('state')).ledger.length===before.ledger.length
    check(/补全|金额/.test(bad.error) && unchanged,bad.error)
    const transcript=`采购五花肉三斤花了${x}元`
    const preview=await shop('ledger/voice',{transcript,previewOnly:true})
    const diff=net(await shop('state'))-net(before)
    check(preview.entries.length===1 && net(preview)===net(before)-100*x && !diff,
      `预览 ${preview.entries.length} 笔，实际净额变动 ${yuan(diff)}`)
    await shop('ledger/voice',{transcript,previewOnly:false})
    const after=await shop('state'),cost=net(before)-net(after),rows=after.ledger.length-before.ledger.length
    return check(cost===x*100 && rows===1,`确认后新增 ${rows} 笔，支出 ${yuan(cost)}`)
  }
  if(id==='rush') {
    const before=await shop('state')
    const bad=await q('orders',{...meal,items:[...meal.items,{itemId,qty:1}]},guest,400)
    check(/重复提交菜品/.test(bad.error) && (await shop('state')).orders.length===before.orders.length,bad.error)
    const submit=()=>q('orders',meal,{...guest,'idempotency-key':'lunch-A1'})
    const revenue=s=>s.reports.daily.revenueCents-before.reports.daily.revenueCents
    const first=await submit(),once=await shop('state')
    check(first.ticket.orderId===first.order.id && once.orders.length===before.orders.length+1 && revenue(once)===x*1800,
      `后厨新增 ${once.orders.length-before.orders.length} 单，营业额增加 ${yuan(revenue(once))}`)
    const retry=await submit(),after=await shop('state')
    const count=after.orders.length-before.orders.length,same=retry.ticket.orderId===first.ticket.orderId
    let detail=`重发后共 ${count} 单，计入 ${yuan(revenue(after))}，应为 ${yuan(x*1800)}`
    // 保留重复出单的失败结果。退菜仅在隔离门店中演练，绝不抵消前面的错误。
    if(!same && count===2) {
      await shop('orders/'+retry.ticket.orderId+'/refund-item',{itemId,qty:x,reason:'演练重复出单'})
      detail+=`。模拟店主退掉重复单后为 ${yuan(revenue(await shop('state')))}`
    }
    return check(same && count===1 && revenue(after)===x*1800,detail)
  }
  if (id==='dine') {
    const before=await shop('state')
    const {order,ticket,memberUpdate}=await q('orders',{...meal,memberId:'M1001'},guest)
    await shop('orders/'+order.id+'/status',{status:'ready'},200,'PATCH')
    const receipt=(await q('state?table=A1&memberId=M1001',undefined,guest)).myOrders.find(o=>o.id===ticket.orderId)
    check(ticket.orderId===order.id && receipt?.status==='ready' && order.totalCents===x*1800,`${x} 碗共 ${yuan(order.totalCents)}，回执${receipt?.status==='ready'?'已出餐':'未出餐'}`)
    const after=await shop('state')
    const revenue=after.reports.daily.revenueCents-before.reports.daily.revenueCents
    const qty=after.forecast.liveOrderQty-before.forecast.liveOrderQty
    check(revenue===order.totalCents && qty===x,`营业额增加 ${yuan(revenue)}，销量增加 ${qty} 份`)
    const points=s=>s.members.find(m=>m.id==='M1001').points
    const earned=points(after)-points(before)
    check(memberUpdate.pointsEarned===x*18 && earned===x*18,`会员新增 ${earned} 积分`)
  } else if(id==='takeout') {
    const change=b=>shop('menu/'+itemId,b,200,'PATCH')
    await change({soldOut:true})
    await q('orders',meal,guest,409)
    await change({soldOut:false,priceCents:1935})
    await q('orders',{...meal,items:[{...meal.items[0],unitPriceCents:1800}]},guest,409)
    const {order}=await q('orders',meal,guest)
    check(order.totalCents===2035*x,`拦截 2 次，含餐盒 ${yuan(order.totalCents)}`)
    const {review}=await q('reviews',{orderId:order.id,rating:1,content:'等了四十分钟，面都坨了。'},guest)
    const path='reviews/'+review.id
    const draft=(await shop(path+'/draft',{tone:'warm'})).review
    await shop(path+'/publish',{replyText:draft.draftReply,ownerConfirmed:false},400)
    const seen=(await shop('state')).reviews.find(v=>v.id===review.id)
    check(seen.urgentAlert && draft.draftReply && seen.status!=='published',`${seen.urgentAlert?'已提醒':'未提醒'}，草稿 ${draft.draftReply?.length||0} 字，状态${seen.status==='published'?'已发布':'未发布'}`)
    const posters=(await shop('posters')).posters
    const p=posters.find(v=>v.highlightDishId===itemId)
    const svg=await shop('posters/'+p.id+'/svg')
    const marks=svg.includes('AIGC') && /AI\s*辅助生成/.test(svg)
    check(marks && svg.includes('19.35'),`海报价${svg.includes('19.35')?' 19.35 元':'未同步'}，双标识${marks?'完整':'缺失'}`)
  } else {
    const {reports}=await shop('ledger/voice',{transcript:`采购五花肉三斤花了${x}元`,previewOnly:false})
    const {forecast}=await shop('forecast/recalc',{weather:'rainy',isWeekend:false})
    check(reports.daily.netCents===-100*x && forecast.items.length && forecast.items.every(i=>i.reason),
      `当日净额 ${yuan(reports.daily.netCents)}，${forecast.items.length} 项备料建议`)
    const audit=await shop('posters/audit-copy',{headline:'全城第一',autoRewrite:true})
    const again=await shop('posters/audit-copy',audit.rewritten)
    check(!audit.passed && again.passed,`原文${audit.passed?'通过':'被拦截'}，改写${again.passed?'通过':'未通过'}`)
    const {member}=await q('members/join',{nickname:'测试街坊',consent:true,consentChannel:'sms'},guest)
    const included=async()=> (await shop('loyalty/recommend',{segment:'all'})).plan.memberIds.includes(member.id)
    const before=await included()
    await q('members/'+member.id+'/consent',{consent:false,reason:'暂停'},guest)
    const after=await included()
    check(before && !after,`名单中该会员记录 ${Number(before)} → ${Number(after)} 条，未发送消息`)
  }
}

async function culture({scenario:s,x,request:q,check}) {
  const visitor={'x-t04-role':'visitor'},curator={'x-t04-role':'curator'}
  const desk=(path,body,status)=>q(path,body,curator,status)
  if(s.id==='wrongticket'||s.id==='lastseat') {
    const create=async(title,time,capacity)=>{
      const dateText=new Date(Date.now()+30*86400000).toISOString().slice(0,10)+' '+time
      const {activity}=await desk('events/activities',{title,capacity,dateText,buildingIds:['xianan'],location:'咸安坊走读集合点'})
      return 'events/activities/'+activity.id
    }
    const read=async path=>(await desk(path)).activity
    const register=(path,n,status)=>q(path+'/register',{name:'模拟来客'+n,contact:'demo-'+n,consent:true},visitor,status)
    if(s.id==='wrongticket') {
      const morning=await create('走读上午场','09:00',4), afternoon=await create('走读下午场','16:00',4)
      const [right,wrong]=x==='上午场'?[morning,afternoon]:[afternoon,morning]
      const {ticketCode}=await register(right,1)
      const first=await read(right)
      check(ticketCode && first.registered===1 && !first.checkedIn,`${x}报名 ${first.registered} 人，已签到 ${first.checkedIn} 人`)
      const bad=await desk(wrong+'/checkin',{code:ticketCode},404)
      check(/本活动无此凭证/.test(bad.error) && !(await read(wrong)).checkedIn && !(await read(right)).checkedIn,bad.error)
      const accepted=await desk(right+'/checkin',{code:ticketCode.toLowerCase()})
      const a=await read(right),b=await read(wrong)
      return check(!accepted.alreadyCheckedIn && a.checkedIn===1 && b.checkedIn===0,`原场签到 ${a.checkedIn} 人，另一场 ${b.checkedIn} 人`)
    }
    const path=await create('周六同行走读','14:00',x)
    const codes=new Set([(await register(path,1)).ticketCode])
    const repeat=await register(path,1,409)
    check(/重复报名/.test(repeat.error) && (await read(path)).remaining===x-1,repeat.error)
    for(let i=2;i<=x;i++) codes.add((await register(path,i)).ticketCode)
    const full=await read(path)
    check(codes.size===x && !codes.has(undefined) && full.remaining===0,`${codes.size} 张独立票，剩余 ${full.remaining} 个名额`)
    const bad=await register(path,x+1,409),count=(await read(path)).registered
    return check(/已满/.test(bad.error) && count===x,`${bad.error}，共报名 ${count} 人`)
  }
  const buildingId=s.building
  await desk('workspace/focus',{buildingId})
  const answer=await q('heritage/ask',{buildingId,question:'这里的建筑风格'},visitor)
  const unknown=await q('heritage/ask',{buildingId:'bagong',question:'巴公房子有什么野史'},visitor)
  check(answer.matchedBuildings[0]?.id===buildingId && answer.sources.length && unknown.unverified && !unknown.sources.length,
    `${s.site}引用 ${answer.sources.length} 条，未证实传闻${unknown.unverified?'拒答':'未拒答'}`)
  const {project}=await desk('craft/generate',{buildingId})
  check(project.variants.length===3 && project.sources.length,`生成 ${project.variants.length} 套，附 ${project.sources.length} 条来源`)
  const input={craftProjectId:project.id,variant:s.variant,product:s.carrier}
  const inspect=await desk('compliance/inspect',input)
  const stamp=await desk('compliance/stamp',{inspectionId:inspect.id,approvedForEvent:true})
  const assets=(await desk('compliance/ledger')).ledger
  const approved=assets.some(m=>m.id===stamp.id && m.approvedForEvent)
  check(inspect.code==='LABEL_REQUIRED' && approved,`需补标 → ${approved?'已登记为活动素材':'未登记'}`)
  const path='events/activities'
  const day=new Date(Date.now()+30*86400000).toISOString().slice(0,10)
  const data={title:s.title,buildingIds:[buildingId],location:s.site+'入口',dateText:day+' 14:00',capacity:x}
  await desk(path,{...data,approvedAssetIds:[inspect.id]},422)
  const {activity}=await desk(path,{...data,approvedAssetIds:[stamp.id]})
  const base=path+'/'+activity.id
  await q(base+'/register',{name:'来客甲',consent:false},visitor,422)
  const {ticketCode}=await q(base+'/register',{name:'来客甲',consent:true},visitor)
  const first=await desk(base+'/checkin',{code:ticketCode})
  const again=await desk(base+'/checkin',{code:ticketCode})
  check(activity.capacity===x && !first.alreadyCheckedIn && again.alreadyCheckedIn && activity.plan.materials.some(m=>m.assetId===stamp.id),
    `核定 ${activity.capacity} 人，首次${first.alreadyCheckedIn?'重复':'核销'}，再次${again.alreadyCheckedIn?'去重':'未去重'}`)
}

async function event({id,x,text,request:q,check,load}) {
  const D=await load('src/design.js')
  const briefText=id==='decimal'||id==='resend'?'展览，场地宽 24 米，进深 18 米，预计 60 人':text.split('。')[0]
  const {scene,brief}=await q('ai/brief',{text:briefText})
  const {encodePNG}=await load('lib/t05/png.mjs')
  // #28 原项目的像素差测试专用样本。仅传给本地端点。
  function sample(mode) {
    const data=new Uint8Array(160*120*3)
    for(let y=0;y<120;y++) for(let i=0;i<160;i++) {
      const inside=i>=40 && i<(mode==='exhibit'?70:120) && y>=30 && y<95
      data.set(inside ? (mode==='forum'?[200,70,40]:[31,92,78]) : [220,218,212],(y*160+i)*3)
    }
    return 'data:image/png;base64,'+encodePNG({width:160,height:120,data}).toString('base64')
  }
  if(id==='resend') {
    const path='t05/checkins',photo=sample()
    const body={variant:'A',photo,ref160:photo,photo160:photo,note:'已安装'}
    const bad=await q(path,body,{},400)
    check(/选点位/.test(bad.error) && !(await q(path)).records.length,bad.error)
    body.pointId=scene.pt[x==='第一个点位'?0:1].id
    const headers={'idempotency-key':'crew-retry'}
    const initial=await q(path,body,headers), retry=await q(path,body,headers)
    check(initial.record.status==='done' && retry.duplicate && retry.record.id===initial.record.id,
      `${body.pointId} · ${initial.record.label}，重试${retry.duplicate?'复用原记录':'未去重'}`)
    const conflict=await q(path,{...body,note:'尚未安装'},headers,409)
    const {records}=await q(path)
    return check(records.length===1 && records[0].id===initial.record.id && records[0].note===body.note,
      `${conflict.error}，保留 ${records.length} 条，原备注「${records[0]?.note||'无'}」`)
  }
  if(id==='decimal') {
    const {lineCents,totals}=await load('src/quote27/calc.mjs')
    const {rmbUpper}=await load('src/quote27/rmb.mjs')
    const draft=D.quoteDraft(scene),row=draft.rows.find(r=>r.mode==='count' && r.unitCents>0)
    const expected=row.unitCents
    row.unitCents=Math.round(expected*(x==='放大 10 倍'?10:.1))
    row.subtotalCents=lineCents(row)
    Object.assign(draft,totals(draft.rows,draft.taxRate))
    draft.uppercase=rmbUpper(draft.totalCents)
    const path='t05/quote-audit',audit=draft=>q(path,{scene,draft,variant:'A'})
    const found=await audit(draft)
    check(!found.ok && found.groups.includes('单价偏离价目表'),`误填 ${(row.unitCents/100).toFixed(2)} 元，${found.groups.join('、')||'未识别'}`)
    const clean=await audit(found.fixed),total=D.bill(scene)
    check(clean.ok && found.fixed.rows[draft.rows.indexOf(row)]?.unitCents===expected &&
      clean.upperCheck.expected===total.uppercase && clean.computed.totalCents===total.totalCents,
      `标准单价 ${(expected/100).toFixed(2)} 元，复算合计 ${(clean.computed.totalCents/100).toFixed(2)} 元`)
    const again=await audit(found.fixed),count=(await q(path)).records.length
    return check(again.duplicate && again.record.id===clean.record.id && count===2,`提交 3 次，核价记录 ${count} 版`)
  }
  check(scene?.pt?.length>0 && brief.w===24 && brief.d===18 && brief.people===x,
    `${brief.w} × ${brief.d} 米，${brief.people} 人，${scene?.pt?.length||0} 个点位`)
  let draft=D.quoteDraft(scene)
  const audit=entry=>q('t05/quote-audit',{scene,draft:entry,variant:'A'})
  let fixes=0
  if(id==='exhibit') {
    const {lineCents,totals}=await load('src/quote27/calc.mjs')
    const {rmbUpper}=await load('src/quote27/rmb.mjs')
    const area=draft.rows.find(r=>r.mode==='area'),unit=draft.rows.find(r=>r.mode==='count')
    area.area=Number((area.area*.8).toFixed(3))
    unit.unitCents=Math.round(unit.unitCents*1.2)
    unit.subtotalCents=lineCents(unit)
    draft.rows.splice(draft.rows.findIndex(r=>r!==area && r!==unit),1)
    draft.taxRate=3
    Object.assign(draft,totals(draft.rows,3))
    draft.uppercase=rmbUpper(draft.totalCents+10000)
    const found=await audit(draft)
    fixes=['面积或尺寸算错','单价偏离价目表','漏掉点位','税点不对','大小写金额不一致'].filter(g=>found.groups.includes(g)).length
    if(fixes!==5) return check(false,`五类错漏命中 ${fixes} 类`)
    draft=found.fixed
  }
  const result=await audit(draft)
  const total=D.bill(scene)
  check(result.ok && result.upperCheck.expected===total.uppercase && result.computed.totalCents===total.totalCents,
    `${fixes?'已修正 5 类错漏，':''}总额 ${(result.computed.totalCents/100).toFixed(2)} 元，大小写${result.ok?'一致':'待核'}`)
  const photo=sample(id),point=scene.pt[0]
  const {record}=await q('t05/checkins',{variant:'A',pointId:point.id,pointName:point.name||'测试点位',photo160:photo,ref160:sample(),photo})
  check(record.status===({stage:'done',exhibit:'missing',forum:'mismatch'})[id],`${point.id} · ${record.label}`)
  const row=D.printItems(scene)[0]
  if(id==='forum') {
    const low=await q('t05/prepress/pdf',{row,design:photo},{},422)
    check(!!low.error,`低清稿被拦截，${String(low.error||'').slice(0,50)}`)
  } else {
    const data=await q('t05/prepress/pdf',{row,ctx:{theme:scene.theme,title:scene.title,kind:scene.kind}})
    check(data.startsWith('%PDF-') && data.includes('/TrimBox') && data.includes('/BleedBox') && data.includes('% Crop Marks'),
      `${row.name} · ${data.includes('/TrimBox')?'含裁切框':'缺裁切框'}，${data.includes('/BleedBox')?'含出血框':'缺出血框'}`)
  }
}
export const integrated={T01:safety,T02:campus,T03:kitchen,T04:culture,T05:event}
