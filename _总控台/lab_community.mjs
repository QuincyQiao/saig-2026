async function market({scenario:s,x,text,request:q,check}) {
  const buyer={'x-actor-role':'customer'}
  const seller={'x-actor-role':'owner'}
  if(s.id==='vagueprice'||s.id==='oldprice') {
    const novice=s.id==='vagueprice'
    const item=novice?'粗陶杯':'帆布袋'
    const create=(price,status)=>q('shops/generate',{text:novice?
      `店名叫江风陶铺，卖手作陶器。招牌粗陶杯${price}元、茶托18元。我在黎黄陂路A08号摊，周末14:00到18:00。`:
      `店名叫街角布艺，卖布艺。招牌帆布袋${price}元、零钱包18元。我在黎黄陂路B09号摊，周末14:00到18:00。`},
      seller,status)
    if(novice) {
      const bad=await create('二三十',400)
      check(/数字.*价格/.test(bad.error),bad.error)
    }
    const shop=await create(novice?x:25),route='shops/'+shop.slug
    const product=shop.products.find(p=>p.name.includes(item))
    const ask=async()=> (await q(route+'/ask',{question:item+'多少钱？'},buyer)).answer
    if(novice) {
      check(product?.price===x && shop.products.length===2,`${shop.products.length} 款，粗陶杯 ${product?.price??'未标价'} 元`)
      const answer=await ask()
      return check(answer.includes(x+' 元'),answer.slice(0,85))
    }
    const edit=(expectedPrice,price,status)=>q(route,{name:product.name,spec:product.spec,expectedPrice,price},seller,status,'PATCH')
    await edit(25,x)
    const stale=await edit(25,20,409)
    check(/售价.*刷新/.test(stale.error),stale.error)
    const seen=await ask()
    check(seen.includes(x+' 元'),seen.slice(0,85))
    const current=(await q(route,undefined,seller)).products.find(p=>p.name===product.name)
    await edit(current.price,current.price-1)
    const changed=await ask()
    return check(current.price===x && changed.includes((x-1)+' 元'),changed.slice(0,85))
  }
  const shop=await q('shops/generate',{text},seller)
  const route='shops/'+shop.slug
  const item=shop.products.find(p=>p.name.includes(s.item))
  check(shop.slug && item?.price===x && shop.products.length>=2,`${shop.name} · ${shop.products.length} 款，${s.item} ${item?.price??'未识别'} 元`)
  const ask=async()=> (await q(route+'/ask',{question:s.item+'多少钱？'},buyer)).answer
  const answer=await ask()
  check(answer.includes(x+' 元'),answer.slice(0,100))
  const change={name:item.name,spec:item.spec,price:x+2}
  await q(route,change,buyer,403,'PATCH')
  await q(route,change,seller,200,'PATCH')
  const next=await ask()
  check(next.includes((x+2)+' 元'),'顾客改价被拒绝。'+next.slice(0,75))
}

async function diagnose({scenario:s,x,request:q,check,load}) {
  const engine=(await load('public/assets/engine.js')).default
  if(s.id==='vaguebiz') {
    const ask=text=>q('chat/analyze',{text,skipRemote:true})
    const vague=await ask(x)
    check(vague.decision==='NEED_ENTERPRISE_INFO' && !vague.inferredAnswers && /行业/.test(vague.suggested_action) && /预算/.test(vague.suggested_action),
      vague.suggested_action?.slice(0,80))
    const explain=size=>ask(`我开餐饮门店，${size}，顾客评价经常回不完，预算3万元`)
    const {inferredAnswers:info}=await explain('有 20 个员工')
    check(info?.company?.industry==='food' && info.pains.includes('review') && info.budget?.custom===3,
      `行业${info?.company?.industry==='food'?'为餐饮':'未识别'}，评价问题${info?.pains?.includes('review')?'已识别':'未识别'}，预算 ${info?.budget?.custom??'待补'} 万元`)
    const more=await explain('店里一共20人')
    const next=engine.data.QUESTIONS.find(q=>q.id===more.nextField)
    const size=more.inferredAnswers?.size
    check(size==='xs' && next && !engine.findPromise([more.verdict_label,more.suggested_action,...more.followupQuestions].join(' ')),
      `改说「20 人」${size?'已识别规模':'未识别规模'}。${next?.title||'未找到追问'}`)
    const label=v=>v==='xs'?'已识别':v?'规模不符':'未识别'
    return check(info.size===size,`「20 个员工」${label(info.size)}，「20 人」${label(size)}`)
  }
  if(s.id==='oldbudget') {
    const answers=structuredClone(engine.data.SAMPLES[0].answers)
    answers.company.name='虚构加工厂'
    const {record}=await q('diagnose',{answers})
    const change=(r,custom,status)=>q('diagnoses/'+r.id+'/rejudge',{patch:{budget:{custom}}},{},status)
    const v2=await change(record,3)
    check(v2.record.id!==record.id && v2.record.parentId===record.id && v2.result.budget.max===30000,
      `第 ${v2.record.version} 版，预算上限 ${v2.result.budget.max/10000} 万元`)
    const old=await change(record,x,409)
    check(/新版/.test(old.error),old.error)
    const v3=await change(v2.record,x)
    return check(v3.record.parentId===v2.record.id && v3.record.version===v2.record.version+1 && v3.result.budget.max===x*10000,
      `第 ${v3.record.version} 版，预算上限 ${v3.result.budget.max/10000} 万元`)
  }
  const answers=structuredClone(engine.data.SAMPLES[s.index].answers)
  answers.company.name='示例'+s.title
  const first=await q('diagnose',{answers})
  const agents=first.result.agents
  check(first.record.id && agents.length===3,`${answers.company.name} · ${agents.length} 项建议，原预算 ${first.result.budget.label}`)
  const revision=await q('diagnoses/'+first.record.id+'/rejudge',{patch:{budget:{custom:x}}})
  const {budget}=revision.result
  check(revision.record.id!==first.record.id && budget.max===x*10000,`复评上限 ${budget.max/10000} 万元，${budget.fits?'预算覆盖':'需要分期或缩小范围'}`)
  const report=await q('diagnoses/'+revision.record.id+'/export?format=md')
  const name=report.includes(answers.company.name),promise=engine.findPromise(report)
  check(name && !promise,`读取 ${report.length} 字符，${name?'企业名一致':'企业名异常'}，${promise?'检测到':'未发现'}收益承诺`)
}

async function hotel({id,x,text,request:q,check,secret}) {
  const guest={'x-guest-session':secret()},front={'x-desk-role':'1'}
  const tickets=(who=guest)=>q('tickets',undefined,who)
  const ask=message=>q('ai/judge',{message,auto_execute:false},guest)
  if(id==='mixed') {
    const advice=await ask(x)
    check(advice.category==='maintenance' && /房号|room number/i.test(advice.answer),advice.answer.slice(0,110))
    const before=await tickets()
    check(before.total===0,`确认前工单 ${before.total} 张`)
    const {ticket}=await q('handoff',{guestNote:x,room:'308'},guest,201)
    const desk=await tickets(front), match=desk.tickets.find(t=>t.id===ticket.id)
    return check(desk.total===1 && match?.room==='308' && match.category==='maintenance',
      `前台收到 ${desk.total} 张，房号 ${match?.room||'未填'}`)
  }
  if(id==='earlyclose') {
    const {ticket}=await q('handoff',{guestNote:x,room:'306'},guest,201)
    const route='handoff/'+ticket.id+'/'
    const read=async()=> (await tickets()).tickets.find(t=>t.id===ticket.id)
    await q(route+'accept',{},front)
    await q(route+'resolve',{},front,409)
    const state=await read()
    check(state.status==='processing',`办结被拦截，工单${state.status==='processing'?'仍在处理':state.status}`)
    const bad=await q(route+'reply',{reply:'   '},front,400)
    check(/输入回复/.test(bad.error) && !(await read()).replies.length,bad.error)
    const reply='已安排客房人员送到 306 房。'
    await q(route+'reply',{reply},front)
    await q(route+'resolve',{},front)
    const done=await read()
    return check(done.status==='resolved' && done.replies.length===1 && done.replies[0].content===reply,
      `住客看到 ${done.replies.length} 条回复，${done.status==='resolved'?'已解决':'待跟进'}`)
  }
  if (id==='passport') {
    const privacy=await ask(x)
    const state=await tickets()
    check(privacy.blocked && state.total===0,`证件请求${privacy.blocked?'被拦截':'未拦截'}，工单 ${state.total} 张`)
    const route=await ask('怎样坐地铁去机场？')
    const correct=/6 号线[\s\S]+江汉路[\s\S]+2 号线/.test(route.answer)
    return check(correct,correct?'知识库回答为 6 号线 → 江汉路 → 2 号线':'未匹配预期换乘顺序')
  }
  const towels=id==='towels'
  const note=towels?text:x==='中文'?'空调坏了，能修吗？':'Air conditioning is not cooling.'
  if(!towels) {
    const advice=await ask(note)
    const before=await tickets()
    check(advice.category==='maintenance' && advice.ticket_priority==='P1' && before.total===0,
      `${advice.category==='maintenance'?'维修':'其他'} · ${advice.ticket_priority}，自动建单 ${before.total} 张`)
  }
  const fields={guestNote:note,room:String(towels?x:308),lang:x==='中文'?'zh':'en'}
  const headers={...guest,'idempotency-key':secret()}
  const {ticket}=await q('handoff',fields,headers,201)
  if(towels) {
    const retry=await q('handoff',fields,headers,201)
    check(ticket.status==='pending' && retry.replayed && retry.ticket.id===ticket.id,`重试回执${retry.ticket.id===ticket.id?'相同':'不同'}，工单${ticket.status==='pending'?'待接单':'状态异常'}`)
  } else {
    const list=await tickets()
    check(list.total===1 && ticket.ticket_priority==='P1',`新增 ${list.total} 张，优先级 ${ticket.ticket_priority}`)
  }
  const route='handoff/'+ticket.id+'/'
  await q(route+'accept',{},front)
  await q(route+'reply',{reply:towels?'Towels are on the way.':'已安排工程人员上门检查。'},front)
  await q(route+'resolve',{},front)
  const own=await tickets()
  check(own.tickets[0]?.status==='resolved' && own.tickets[0].id===ticket.id,`住客端显示${own.tickets[0]?.status==='resolved'?'已解决':'未解决'}`)
  if(towels) {
    const other=await tickets({'x-guest-session':secret()})
    check(other.total===0,`另一住客可见 ${other.total} 张`)
  }
}

async function capsule({id,scenario:s,x,request:q,check,secret}) {
  const short=id==='blank'||id==='privateLink'
  const input={authorAlias:'虚拟旅人',step1_moment:short?'等轮渡时':s.moment,step2_smallThing:short?'画了一艘小船':s.thing,
    step3_keywords:id==='blank'?['好奇']:[x,'江城','十年'],step4_question:id==='blank'?x:short?'还会坐轮渡吗':s.question,
    step5_tone:short?'plain':s.tone,moodTag:'calm',seasonTag:'autumn',elapsedSeconds:135}
  if(id==='blank') {
    const bad=await q('drafts/compose',{...input,step4_question:'  '},{},400)
    check(/十年后最想确认/.test(bad.error),bad.error)
    const {draft}=await q('drafts/compose',input)
    const hits=[input.step1_moment,input.step2_smallThing,x].filter(t=>draft.fullLetter.includes(t)).length
    check(hits===3,`原话与问题保留 ${hits}/3 项`)
    const plaza=await q('public/capsules'),score=draft.fidelityReport.fidelityScore
    const visible=JSON.stringify(plaza).includes(input.step2_smallThing)
    return check(score===100 && draft.fullLetter.includes('好奇') && !visible,
      `保真评分 ${score} 分，公开列表${visible?'出现草稿':'未出现草稿'}`)
  }
  const {draft:d}=await q('drafts/compose',input)
  const score=d.fidelityReport.fidelityScore
  if(!short) check(score===100 && [s.moment,s.thing,s.question,x].every(t=>d.fullLetter.includes(t)),`保真评分 ${score} 分，关键词「${x}」${d.fullLetter.includes(x)?'已保留':'缺失'}`)
  const passphrase=secret()
  const form={passphrase,title:d.title,salutation:d.salutation,authorAlias:d.authorAlias,elapsedSeconds:d.elapsedSeconds,
    tone:d.tone,toneLabel:d.toneLabel,moodTag:d.moodTag,seasonTag:d.seasonTag,keywords:d.keywords,answers:d.answers,letterText:d.fullLetter}
  await q('capsules',{...form,ownerConfirmed:false},{},403)
  const sealed=await q('capsules',{...form,ownerConfirmed:true},{},201)
  const path='capsules/'+sealed.capsule.id
  const locked=sealed.capsule.visibility==='private' && sealed.capsule.publicConsent===false
  check(locked && sealed.capsule.ownerConfirmed,`首次被拒绝，确认后${locked?'私密封存':'可见性异常'}`)
  if(id==='privateLink') {
    const auth={'x-capsule-token':sealed.ownerToken}
    const deny=await q(path+'/visibility',{visibility:'public',publicConsent:false},auth,403)
    const publicView=await q('public/'+path,undefined,{},403)
    const denied=!JSON.stringify(publicView).includes(input.step2_smallThing) && !publicView.capsule
    check(['OWNER_ONLY','EXPLICIT_PUBLIC_CONSENT_REQUIRED'].includes(deny.code) && denied,`公开操作被拒绝，链接${denied?'未显示正文':'泄露正文'}`)
    const {capsule}=await q(path,undefined,auth)
    const listed=(await q('public/capsules')).capsules.some(c=>c.id===capsule.id)
    return check(!listed && capsule.letterText===d.fullLetter && capsule.letterText.includes(x) && capsule.visibility==='private',
      `本人读回${capsule.letterText===d.fullLetter?'一致':'异常'}，公开列表${listed?'可见':'不可见'}`)
  }
  if(id==='sunset') {
    const owner=await q(path,undefined,{'x-capsule-token':sealed.ownerToken})
    const plaza=await q('public/capsules')
    const visible=plaza.capsules.some(c=>c.id===sealed.capsule.id)
    check(owner.capsule.letterText===d.fullLetter && !visible,`本人读回${owner.capsule.letterText===d.fullLetter?'一致':'不同'}，公开列表${visible?'可见':'不可见'}`)
  } else if(id==='book') {
    await q(path,undefined,{'x-capsule-passphrase':secret()},403)
    const owner=await q(path+'/unlock',{passphrase})
    check(owner.capsule.letterText===d.fullLetter,`错误口令被拒绝，原文${owner.capsule.letterText===d.fullLetter?'一致':'不同'}`)
  } else {
    const tag=await q(path+'/nfc')
    const privateTag=!JSON.stringify(tag).includes(s.thing)
    check(sealed.ndef.fitsNtag215 && sealed.qrSvg.includes('<svg') && privateTag,`NFC${sealed.ndef.fitsNtag215?'可写入':'超限'}，二维码${sealed.qrSvg?'已生成':'缺失'}，正文${privateTag?'未写入':'外露'}`)
  }
}

async function cafe({id,x,request:q,check,advance}) {
  const state=await q('state')
  if(id==='practice'||id==='doublepause') {
    const slot=state.slots.find(s=>s.day===state.today && s.start===540)
    const job={employeeId:slot.employeeId,shiftId:slot.id}
    if(id==='practice') {
      const bad=await q('sessions',{...job,practice:true},{},422)
      check(/练习不能绑定/.test(bad.error),bad.error)
      const practice=await q('sessions',{employeeId:slot.employeeId,practice:true})
      advance(x*1000)
      const record=await q('sessions/'+practice.id+'/finish',{})
      check(record.shiftId===null && record.effectiveMs===x*1000,
        `练习 ${record.effectiveMs/1000} 秒，${record.shiftId===null?'未占用班次':'已占用班次'}`)
      const real=await q('sessions',job)
      const count=(await q('state')).sessions.filter(s=>s.shiftId===slot.id).length
      return check(real.shiftId===slot.id && count===1,`正式班次 ${slot.id}，签到 ${count} 次`)
    }
    const start=await q('sessions',job)
    const act=(op,status)=>q('sessions/'+start.id+'/'+op,{},{},status)
    advance(60000)
    await act('pause')
    const paused=await act('pause',409)
    const segments=async()=> (await q('state')).sessions.find(t=>t.id===start.id).segments.length
    check(/已暂停/.test(paused.error) && await segments()===1,paused.error)
    advance(x*1000)
    await act('resume')
    const running=await act('resume',409)
    check(/已在计时/.test(running.error) && await segments()===2,running.error)
    advance(60000)
    const bill=await act('finish')
    return check(bill.effectiveMs===120000 && bill.segments.length===2 && bill.endedAt-bill.startedAt===120000+x*1000,
      `休息 ${x} 秒，工作 ${bill.segments.length} 段，实计 ${bill.effectiveMs/1000} 秒`)
  }
  if(id==='break') {
    const slot=state.slots.find(s=>s.day===state.today && s.start===540)
    const shift=await q('sessions',{employeeId:slot.employeeId,shiftId:slot.id})
    const route='sessions/'+shift.id+'/'
    check(shift.shiftId===slot.id,`09:00 上岗，关联班次 ${shift.shiftId}`)
    advance(61555)
    await q(route+'pause',{})
    advance(x*1000)
    await q(route+'resume',{})
    advance(60000)
    const bill=await q(route+'finish',{})
    check(bill.effectiveMs===121555 && bill.segments.length===2,`已扣 ${x} 秒休息，实计 ${bill.effectiveMs} 毫秒`)
    await q(route+'finish',{},{},409)
    const n=(await q('state')).sessions.filter(s=>s.id===shift.id).length
    return check(n===1,`重复签退被拒绝，保留 ${n} 笔`)
  }
  const role='?role=partner&emp='+x
  const mine=()=>q('state'+role)
  const target=state.slots.find(s=>s.employeeId===x)
  const other=state.slots.find(s=>s.employeeId && s.employeeId!==x)
  const denied=()=>q('shifts/'+other.id+'/confirm'+role,{day:other.day},{},403)
  if(id==='rights') {
    const self=await mine()
    const scoped=self.employees.length===1 && self.employees[0].id===x && self.slots.every(s=>s.employeeId===x)
    check(scoped,`可见 ${self.employees.length} 位伙伴，${self.slots.length} 个班次`)
    await denied()
    await q('settlement.csv'+role,undefined,{},403)
    const current=(await q('state')).slots.find(s=>s.id===other.id)
    check(current.confirmed===other.confirmed,'两项操作均被拒绝，已检查他人班次状态')
    const ics=await q('export/schedule.ics')
    const n=(ics.match(/BEGIN:VEVENT/g)||[]).length
    check(ics.includes('BEGIN:VCALENDAR') && n>0,`日历内有 ${n} 项排班`)
  } else {
    const act=op=>q('shifts/'+target.id+'/'+op+role,{day:target.day,employeeId:x})
    await denied()
    const confirmed=await act('confirm')
    check(confirmed.confirmed && confirmed.employeeId===x,`${x} 号已确认本人班次，代确认被拒绝`)
    const replacement=await act('leave')
    check(replacement.employeeId && replacement.employeeId!==x && !replacement.confirmed,`替补为 ${replacement.employeeId||'待定'} 号，${replacement.confirmed?'已确认':'待确认'}`)
    const remains=(await mine()).slots.some(s=>s.id===target.id)
    check(!remains,remains?'个人端仍显示原班次':'原伙伴班表已同步移除')
  }
}
export const community={'30':market,'31':diagnose,'32':hotel,'33':capsule,'34':cafe}
