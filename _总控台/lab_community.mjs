async function market({scenario:s,x,text,request:q,check}) {
  const buyer={'x-actor-role':'customer'}
  const seller={'x-actor-role':'owner'}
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
  const {draft:d}=await q('drafts/compose',{
    authorAlias:'虚拟旅人',step1_moment:s.moment,step2_smallThing:s.thing,step3_keywords:[x,'江城','十年'],
    step4_question:s.question,step5_tone:s.tone,moodTag:'calm',seasonTag:'autumn',elapsedSeconds:135
  })
  const score=d.fidelityReport.fidelityScore
  check(score===100 && [s.moment,s.thing,s.question,x].every(t=>d.fullLetter.includes(t)),`保真评分 ${score} 分，关键词「${x}」${d.fullLetter.includes(x)?'已保留':'缺失'}`)
  const passphrase=secret()
  const form={passphrase,title:d.title,salutation:d.salutation,authorAlias:d.authorAlias,elapsedSeconds:d.elapsedSeconds,
    tone:d.tone,toneLabel:d.toneLabel,moodTag:d.moodTag,seasonTag:d.seasonTag,keywords:d.keywords,answers:d.answers,letterText:d.fullLetter}
  await q('capsules',{...form,ownerConfirmed:false},{},403)
  const sealed=await q('capsules',{...form,ownerConfirmed:true},{},201)
  const path='capsules/'+sealed.capsule.id
  const locked=sealed.capsule.visibility==='private' && sealed.capsule.publicConsent===false
  check(locked && sealed.capsule.ownerConfirmed,`首次被拒绝，确认后${locked?'私密封存':'可见性异常'}`)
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
