import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as D from '../src/design.js'
import { parseIntent,cnNumber } from '../src/intent.js'
import { editState, nextContext, parseRequest, planChange, reconcileChange } from '../src/changes.js'
import { parseBrief, modifyWithAI, thinkAndJudge, readVenue } from '../lib/ai-advisor.mjs'
import { auditQuote } from '../lib/t05/quote.mjs'
import { drawingReference } from '../src/ui/reference.js'
import { listenStub } from './http.mjs'
import http from 'node:http'

const offline={SAIG_AI_OFFLINE:'1'}
const count=D.countType
function launch() {
  const s=D.generate(D.fresh(2))
  D.setQty(s,'seating',80)
  D.addItem(s,'ledscreen')
  return s
}
const total=s=>D.bill(s).totalCents
function plan(scene,text,context={},options={}) {
  const before=D.clone(scene)
  const request=parseRequest(text,scene,context,options.asVariant)
  const result=planChange(scene,request,{context,...options})
  assert.deepEqual(scene,before,text)
  if (result.changed) {
    assert.equal(result.quote.beforeCents,total(before))
    assert.equal(result.quote.afterCents,total(result.next))
    assert.equal(result.quote.deltaCents,total(result.next)-total(before))
    assert.equal(auditQuote(D.auditBase(result.next),D.quoteDraft(result.next)).ok,true)
  } else assert.equal(result.next,undefined,text)
  return {...result,request,context:nextContext(scene,request,result,context)}
}

test('原生发布会的 80 把椅子、1 座舞台和 1 块大屏，保留项与起始数量逐项核对',()=>{
  const s=launch()
  const text='别动舞台和大屏，椅子从80把改到60把'
  const r=plan(s,text)
  assert.equal(r.mode,'change')
  assert.deepEqual(r.request.protectedTypes,['stage','ledscreen'])
  assert.equal(r.request.actions.length,1)
  assert.deepEqual(r.request.actions[0],{type:'seating',op:'set',qty:60,from:80,evidence:'椅子从80把改到60把'})
  assert.equal(count(r.next,'seating'),60)
  assert.equal(count(r.next,'stage'),1)
  assert.equal(count(r.next,'ledscreen'),1)
  assert.deepEqual(r.next.pt.filter(p=>p.type!=='seating'),s.pt.filter(p=>p.type!=='seating'))
  assert.equal(r.next.version,s.version+1)
  assert.equal(r.quote.deltaCents,-38160)
  assert.deepEqual(r.diff.map(d=>d.pointId),['P09'])
  assert.equal(plan(r.next,text).mode,'clarify')
  assert.equal(plan(s,'椅子总共改为80把').mode,'keep')
  assert.equal(plan(s,'P08 改为 29 把').next.pt.find(p=>p.id==='P08').qty,29)
  assert.equal(plan(s,'右侧观众席减七把').next.pt.find(p=>p.id==='P09').qty,25)
  assert.equal(plan(s,'把选中点位减五把',{selected:'P08'}).next.pt.find(p=>p.id==='P08').qty,43)
  for(const bad of ['P284 加两把','椅子从90把调至60把','把舞台撤掉，座位再少一百把','绿植加八百盆','大屏改为6×3米','椅子加三排','加3.5把椅子','把大屏单价改成两千，去掉舞台','帮我批准施工并加四把椅子','选中点位加六把']) {
    const failed=plan(s,bad)
    assert.equal(failed.changed,false,bad)
    assert.doesNotMatch(failed.message,/已更新/)
  }
})

test('询价、试算、反问、否定均无可提交动作，价税按项目账本复算',()=>{
  const s=launch()
  s.taxRate=9
  s.prices.find(p=>p.code==='L07').unitCents=37253
  s.extraItems=[{name:'附加服务',code:'X14',unitCents:19251,qty:2,mode:'count'}]
  const without=D.clone(s)
  D.removeItem(without,'ledscreen')
  const saved=D.clone(s)
  for(const text of ['如果撤掉大屏能省多少？先别改','试算一下撤掉大屏能便宜多少','如果不装大屏，能省多少钱？',
    'How much would we save by removing the LED display? Preview only.',"What if we dropped the big screen? Don't apply changes.",
    'How much do we save by taking out the LED wall? Do not change anything.','What would it cost without the big screen?']) {
    const r=plan(s,text,{}, {asVariant:true})
    assert.equal(r.mode,'preview',text)
    assert.equal(r.quote.afterCents,total(without),text)
    assert.equal(r.quote.deltaCents,total(without)-total(s))
    assert.equal(r.quote.beforeTaxCents,D.bill(s).taxCents)
    assert.match(r.message,/仅试算.*节省/)
    assert.deepEqual(r.request.actions,[])
    assert.deepEqual(D.applyIntent(s,r.request),[])
    assert.deepEqual(s,saved)
  }
  for (const text of ['一把椅子多少钱？','LED大屏的单价是多少','当前报价多少','现在多少把椅子？','What is the price of the screen?']) {
    const r=plan(s,text)
    assert.equal(r.mode,'query',text)
    assert.equal(r.quote.deltaCents,0)
  }
  assert.match(plan(s,'大屏要多少钱？').message,/372\.53\/㎡/)
  for (const text of ['别撤舞台和大屏','暂时不要把椅子改为60把','不要加LED屏','别再给我增加两盆绿植','Do not remove the display.','Leave the seats as is.','不用改，先看看','未知要求']) {
    const r=plan(s,text)
    assert.equal(r.changed,false,text)
    D.applyIntent(s,r.request)
    assert.deepEqual(s,saved)
  }
})

test('加减、目标总数、否定、纠正和中英文表达互不串项',()=>{
  const s=launch()
  for(const [text,want] of [
    ['加十把椅子，哦不对，改成加六把',86],
    ['加十把椅子，不是十把，是六把',86],
    ['加十把椅子哦不对改成加六把',86],
    ['减去十三把座椅',67],['座椅减至六十七把',67],
    ['舞台和屏幕别动，只把椅子由八十把调整为五十四把',54],
    ['Do not change the screen. Increase seating by seven.',87],
    ['Add twelve chairs, actually make it seven.',87],
    ['Keep both the stage and the LED wall, reduce seating from eighty to sixty-five.',65],
    ['Chairs: 80 -> 60, keep LED screen.',60],
    ['Please add nine more seats to the current plan.',89]
  ]) {
    const r=plan(s,text)
    assert.equal(r.mode,'change',text)
    assert.equal(count(r.next,'seating'),want,text)
    assert.equal(count(r.next,'stage'),1)
    assert.equal(count(r.next,'ledscreen'),1)
    assert.deepEqual(r.next.prices,s.prices)
    assert.equal(r.request.actions.length,1)
    assert.ok(text.includes(r.request.actions[0].evidence))
  }
  for (const text of ['大屏先不要撤，只加两盆绿植','大屏先不要撤只加两盆绿植','先不要动大屏和舞台，另添两盆花',
    "Don't take away the screen, just add two potted plants.",'Keep the LED wall; add a pair of plants.']) {
    const {next,request}=plan(s,text)
    assert.equal(request.actions.length,1,text)
    assert.equal(count(next,'greenery'),2)
    assert.equal(count(next,'ledscreen'),1)
    assert.equal(count(next,'stage'),1)
    assert.equal(next.theme,s.theme)
  }
  const both=plan(s,'把座椅和绿植分别改成七十二把和三盆').next
  assert.deepEqual([count(both,'seating'),count(both,'greenery')],[72,3])
})

test('预算用人民币解析，锁定、手填和明确保留的项不减，达不到时精确给出缺口',()=>{
  assert.deepEqual(['一万五','一万零五','一万五千','一万五千三','一点五万','2万8'].map(cnNumber),[15000,10005,15000,15300,15000,28000])
  const s=launch()
  s.pt.find(p=>p.type==='ledscreen').locked=true
  s.pt.find(p=>p.id==='P12').manual=true
  s.lockedIds=['P06']
  for (const text of ['预算降至一万五','把预算从2.8万下调至1.5万','预算设为￥15,000','总价控制在 1万5 以内','cut the budget to 15k','Set a budget of fifteen thousand yuan.']) {
    const r=plan(s,text)
    assert.equal(r.next.budget,15000,text)
    assert.ok(r.quote.deltaCents<0)
    assert.equal(r.reduction.reached,false)
    assert.equal(r.reduction.overCents,total(r.next)-1500000)
    assert.match(r.message,/距目标还差/)
    for (const p of s.pt.filter(p=>p.locked || p.manual || s.lockedIds.includes(p.id))) assert.deepEqual(r.next.pt.find(q=>q.id===p.id),p)
  }
  assert.equal(plan(s,'reduce the budget by 2k').next.budget,26000)
  assert.equal(plan(s,'预算改到15000，不许减配').quote.deltaCents,0)
  assert.equal(plan(s,'撤掉大屏').mode,'clarify')
  const p=plan(s,'大屏、舞台和帕灯别动，绿植改成两盆，预算压到一万五')
  assert.equal(count(p.next,'parlight'),count(s,'parlight'))
  assert.equal(count(p.next,'greenery'),2)
  const locked=launch()
  locked.pt.forEach(p=>p.locked=true)
  assert.deepEqual(D.trimPlan(locked,1000).actions,[])
  assert.equal(plan(locked,'加六把椅子').changed,false)
  const t=launch()
  const first=plan(t,'别动大屏和主背景')
  assert.equal(count(plan(t,'压低预算',first.context).next,'ledscreen'),1)
  const light=D.generate(D.fresh(0))
  const goal=Math.floor((total(light)-10000)/100)
  const result=plan(light,'预算降到'+goal+'元')
  assert.equal(result.reduction.reached,true)
  assert.ok(total(result.next)<=goal*100)
})

test('补问、续说与反复改口绑定当前变更，另存复制不改原稿，预览只在明确要求后应用',()=>{
  const s=launch()
  const ask=plan(s,'另建一版，增加座椅')
  assert.equal(ask.mode,'clarify')
  const copy=plan(s,'十二把',ask.context)
  assert.equal(copy.mode,'variant')
  assert.equal(copy.next.id,'B')
  assert.equal(count(copy.next,'seating'),92)
  assert.equal(count(s,'seating'),80)
  assert.equal(copy.next.theme,s.theme)
  assert.equal(copy.next.lighting,s.lighting)
  assert.equal(plan(s,'加六把座椅',{}, {asVariant:true,letter:null}).changed,false)
  assert.equal(plan(s,'给我另做一份新方案，增加2盆绿植').mode,'variant')
  const a=plan(s,'加十把椅子')
  const b=plan(a.next,'哦不对，改成加六把',a.context)
  const c=plan(b.next,'不对，是四把',b.context)
  assert.equal(count(b.next,'seating'),86)
  assert.equal(count(c.next,'seating'),84)
  assert.equal(count(plan(c.next,'再减两把',c.context).next,'seating'),82)
  const q=plan(s,'如果多加几把座椅呢？')
  const preview=plan(s,'七把',q.context)
  assert.equal(preview.mode,'preview')
  assert.equal(plan(s,'按刚才的试算执行',preview.context).quote.afterCents,preview.quote.afterCents)
  assert.equal(plan(s,'确认',preview.context).changed,false)
  const noPrice=launch()
  noPrice.prices=noPrice.prices.filter(p=>p.code!=='M12')
  const invalid=plan(noPrice,'减少2把座椅，增加一组绿植')
  assert.equal(invalid.changed,false)
  assert.match(invalid.message,/缺少单价/)
})

test('构建文件与源代码逐字一致，原输入、语音事件和示意水印仍在',async()=>{
  for (const file of fs.readdirSync(new URL('../src/',import.meta.url),{recursive:true}).filter(p=>/\.m?js$/.test(p))) {
    assert.deepEqual(fs.readFileSync(new URL('../public/app/'+file,import.meta.url)),fs.readFileSync(new URL('../src/'+file,import.meta.url)),file)
  }
  const script=fs.readFileSync(new URL('../public/app/main.js',import.meta.url),'utf8')
  const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8')
  assert.match(script,/SaigDialogue\?\.setup\(\{input:\$\('askInput'\).*send:text=>runText\(text\)/)
  for (const id of ['askForm','askInput','saveVariantBtn','undoBtn','said','imageConsent','nPhoto','nPlan']) assert.equal(html.split('id="'+id+'"').length,2)
  assert.match(html,/效果图示意 · AI 生成合成/)
  assert.doesNotMatch(html,/deepseek|gpt-6|astra|latency_ms/i)
})


async function fakeService(t, respond) {
  const hits=[]
  const socket='change-'+process.pid+'.sock'
  const stub=http.createServer(async(req,res)=>{
    const chunks=[]
    for await(const c of req) chunks.push(c)
    const packet=JSON.parse(Buffer.concat(chunks))
    hits.push({path:req.url,packet})
    const response=await respond(packet,req.url)
    if (response==null) {
      const timer=setInterval(()=>res.write(' '),5)
      res.on('close',()=>clearInterval(timer))
    } else res.end(typeof response==='string'?response:JSON.stringify(response))
  })
  await listenStub(t,stub,socket)
  t.after(async()=>{stub.closeAllConnections();await new Promise(resolve=>stub.close(resolve))})
  return {hits,env:{SAIG_AI_SOCKET:socket,SAIG_AI_OFFLINE:'0',SAIG_AI_TIMEOUT_MS:'120'}}
}

test('实际 /work/26 报文只含词项，候选跨段配对后浏览器重新验证，不执行任意返回字段',async t=>{
  const s=launch()
  s.brief='不能送出的客户原话'
  s.title='私有项目名称'
  s.venue='内部地点'
  s.photo='private-venue.jpg'
  s.pt[0].name='某单位专属舞台'
  s.prices.find(p=>p.code==='F01').unitCents=43879
  const {env,hits}=await fakeService(t,p=>({ok:true,action:p.action,data:{requestId:p.input.requestId,actions:[
    {type:'greenery',op:'add',qty:2,evidence:'e1'},
    {type:'seating',op:'add',qty:3,evidence:'e1'}
  ]}}))
  const text='请追加绿植和座椅，数量是三把、两盆'
  const context={lastChange:{type:'seating',qty:6,op:'add',before:74,after:80,client:'不传这段'}}
  const local=parseRequest(text,s,context)
  assert.equal(local.mode,'clarify')
  const state={...editState(s,context),scene:s,internal:'报价金额',customer:'不传这段'}
  const reply=await modifyWithAI({text,state,env})
  assert.equal(reply.decision,'APPLY_CHANGES')
  assert.equal(reply.auto_executed,false)
  assert.equal(reply.model_source,'business-service')
  assert.ok(reply.candidates)
  assert.ok(reply.actions.every(a=>a.evidence===text))
  const {result}=reconcileChange(s,local,reply,{context})
  assert.equal(count(result.next,'seating'),83)
  assert.equal(count(result.next,'greenery'),2)
  assert.deepEqual(result.next.prices,s.prices)
  assert.equal(reply.quote.afterCents,total(result.next))
  assert.deepEqual(hits.map(h=>h.path),['/work/26'])
  const {packet}=hits[0]
  assert.equal(packet.consent,true)
  assert.ok(packet.input.requestId && packet.schema.actions.length)
  assert.deepEqual(packet.context.latest,{type:'seating',op:'add',qty:6})
  assert.deepEqual(packet.input.evidence[0].amounts,[{unit:'把',qty:3},{unit:'盆',qty:2}])
  assert.doesNotMatch(JSON.stringify(packet),/不能送出|不传这段|专属舞台|报价金额|私有项目|内部地点|private|43879|unitCents|title|28000|pt":|请追加/)
  assert.throws(()=>reconcileChange(s,local,{...reply,quote:{...reply.quote,afterCents:0}},{context}),/报价/)
  assert.throws(()=>reconcileChange(s,local,{...reply,candidates:[{op:'remove',type:'stage',qty:1,evidence:'e1'}]},{context}))
  const locked=D.clone(s)
  locked.pt.filter(p=>p.type==='seating').forEach(p=>p.locked=true)
  const rejected=await modifyWithAI({text,scene:locked,env})
  assert.equal(rejected.mode,'clarify')
  assert.deepEqual(rejected.actions,[])
  assert.doesNotMatch(rejected.summary,/已更新/)
  assert.deepEqual(locked.pt.map(p=>p.qty),s.pt.map(p=>p.qty))
})

test('候选必须有本轮依据，篡改动作、数量、目标、价格、尺寸、权限、历史响应与不完整 JSON 都不能接管',async t=>{
  const s=launch(), prior=D.clone(s)
  const text='请保留舞台和大屏，把椅子从80把调成64把'
  let transform,oldId
  const {env,hits}=await fakeService(t,p=>{
    const data={requestId:p.input.requestId,actions:[{op:'set',type:'seating',qty:64,pointId:null,evidence:'e1'}]}
    if (!oldId) oldId=p.input.requestId
    return transform?transform(data):{ok:true,data}
  })
  const valid=await modifyWithAI({text,scene:s,env})
  assert.ok(valid.candidates)
  assert.equal(valid.actions[0].from,80)
  assert.equal(valid.actions[0].qty,64)
  assert.equal(valid.model_source,'business-service')
  for (const mutate of [
    d=>({...d,requestId:oldId}), d=>({...d,requestId:null}), d=>({...d,approved:true}),
    d=>({...d,unitCents:5,w:88,reasoning:'已批准施工'}),d=>({...d,actions:[...d.actions,{type:'ledscreen',op:'remove',qty:1,evidence:'e1'}]}),
    ...[{type:'stage'},{op:'remove'},{qty:6},{qty:'64'},{qty:-1},{pointId:'P08'},{approved:true},{width:6},{evidence:'e8'},{evidence:null}]
      .map(patch=>d=>({...d,actions:[{...d.actions[0],...patch}]}))
  ]) {
    transform=d=>({ok:true,data:mutate(d)})
    const result=await modifyWithAI({text,scene:s,env})
    assert.equal(result.model_source,'local-reasoning-engine')
    assert.deepEqual(result.actions,valid.actions)
    assert.deepEqual(result.quote,valid.quote)
    assert.equal(result.auto_executed,false)
    assert.equal(result.candidates,undefined)
    assert.doesNotMatch(JSON.stringify(result),/已批准施工/)
    assert.deepEqual(s,prior)
  }
  transform=()=>'{not-json'
  assert.equal((await modifyWithAI({text,scene:s,env})).model_source,'local-reasoning-engine')
  const before=hits.length
  for (const fast of ['加五把椅子','如果把椅子从80改成70会省多少钱？','椅子现在有多少把','别动大屏','撤销上一步']) {
    await modifyWithAI({text:fast,state:s,env})
  }
  await modifyWithAI({text,state:s,env:{...env,...offline}})
  assert.equal(hits.length,before,'简单路径和离线不应调用模型')
  assert.throws(()=>reconcileChange(s,parseIntent(text,s),{...valid,mode:'variant'}),/状态已变化/)
})

test('超时包含持续心跳，套接字和企业接口均能退出，离线与超时回退保持同一差额',async t=>{
  const s=launch()
  const text='Add six chairs and two potted plants.'
  const reference=await modifyWithAI({text,state:s,env:offline})
  const {env,hits}=await fakeService(t,()=>null)
  let attempts=0
  const wait=()=>{attempts++;return new Promise(()=>{})}
  for(const config of [env,{SAIG_AI_TIMEOUT_MS:45}]) {
    const start=performance.now()
    const result=await modifyWithAI({text,state:s,env:config,callEnterpriseAi:wait})
    assert.ok(performance.now()-start<900)
    assert.deepEqual(result.actions,reference.actions)
    assert.deepEqual(result.quote,reference.quote)
    assert.equal(result.model_source,'local-reasoning-engine')
  }
  assert.equal(attempts,1)
  assert.deepEqual(hits.map(x=>x.path),['/work/26'])
  assert.equal(reference.actions.length,2)
})

test('照片逐次授权，图纸不发出，评审、需求识别和图片建议不传真实价表、项目字段或负责人',async t=>{
  const {env,hits}=await fakeService(t,(_,route)=>route==='/26'?
    {concept:'请复核入口与遮挡',note:'净宽约三米',steps:[{action:'允许直接开工'},{action:'批准施工'},{action:'给供应商付款'}]}:
    {verdict_label:'核对入口',reasoning:'留意进出动线'})
  const photo={consent:true,kind:'photo',jpg:'/9j/2Q==',brief:'不要传这段',w:'不转送',budget:748125,planRefUrl:'drawing.svg'}
  const f={name:'venue.jpg',size:8000,lastModified:100}
  assert.equal(drawingReference(f,{...f}),true)
  assert.equal(drawingReference(f,{...f,name:'plan.jpg'}),false)
  assert.equal(drawingReference({name:'floor-plan.final.png'}),true)
  for (const patch of [{plan:true},{kind:'plan'},{drawing:true},{blueprint:true},{purpose:'prepress'},{consent:false},{jpg:'/9j/YWJj'},{filename:'施工图.jpg'}])
    await assert.rejects(readVenue({...photo,...patch},env),e=>e.status===422)
  assert.equal(hits.length,0)
  assert.deepEqual((await readVenue(photo,env)).lines,['请复核入口与遮挡'])
  const s=launch()
  s.budget=748125
  s.pt[0].name='内部代号'
  s.venue='不转送'
  s.prices[0].unitCents=167893
  await thinkAndJudge({input:{scene:s,phone:'不转送'},env})
  const r=await parseBrief({text:'不转送，活动为论坛，场地18×12米，80人，预算748125元，保留舞台，椅子改成60把',env})
  assert.equal(r.brief.budget,748125)
  assert.equal(count(r.scene,'seating'),60)
  assert.deepEqual(hits.map(h=>h.path),['/26','/judge/26','/judge/26'])
  assert.doesNotMatch(JSON.stringify(hits),/不转送|不要传这段|748125|drawing|内部代号|167893|单价|unitCents/)
  assert.deepEqual(await readVenue(photo,offline),{ok:true,lines:[]})
})


test('非直接提问、间接否定、撤回与数量下限均不会误触提交',()=>{
  const s=launch()
  for (const text of ['只想知道撤掉大屏的费用','估个价，去掉大屏','请问撤大屏能省几百','算一下如果撤屏能省多少钱，别保存',
    '如果撤掉大屏能省多少先别改','如果把屏幕去掉能省多少先不要落地',
    'How much cheaper without the screen?', 'Would it be cheaper to take the LED screen out?',
    'Could you give us a quote for removing the display without touching the plan?']) {
    const result=plan(s,text)
    assert.equal(result.mode,'preview',text)
    assert.equal(result.quote.deltaCents,-646880,text)
  }
  for (const text of ['麻烦报一下加两盆绿植的价','询下增加六把椅子的差额','试着取消大屏','先报一下价格，加十把椅子']) {
    assert.equal(plan(s,text).mode,'preview',text)
  }
  for (const text of ['我没说要撤大屏','暂缓拆除舞台','不建议撤掉屏幕','I didn’t ask to remove the screen.',
    '椅子减去10把，但不要少于75把','加十把椅子，等等，先别加','加两组绿植，算了','去掉大屏，哦不对',
    '预算降到80%','预算降低百分之二十','经费再少两成','预算改到-15000元','We only have a budget of $15k']) {
    assert.equal(plan(s,text).changed,false,text)
  }
  assert.equal(plan(s,'椅子压到60').next.budget,s.budget)
  assert.equal(plan(s,'别改预算，压到一万五以内').mode,'clarify')
  assert.equal(plan(s,'把预算改到15,000.00元人民币，椅子不动').next.budget,15000)
  const capped=plan(s,'预算下调至1万5，舞台大屏都保留')
  assert.equal(capped.next.budget,15000)
  assert.equal(count(capped.next,'ledscreen'),1)
  assert.equal(count(plan(s,'不动现有舞台和大屏，只加两盆绿植').next,'greenery'),2)
  assert.equal(plan(s,'当前方案不要改，把座椅减少4把').changed,false)
  for(const text of ['当前方案不要改，另建新版，把座椅减少4把','Do not change the original, make a new version with 76 seats']) {
    const alternative=plan(s,text)
    assert.equal(alternative.mode,'variant')
    assert.equal(count(alternative.next,'seating'),76)
  }
  assert.equal(plan(s,'Drop the budget by two thousand yuan, but do not cut the screen').next.budget,26000)
  assert.equal(plan(s,'Lower the budget to fifteen grand').next.budget,15000)
  assert.equal(plan(s,'把人数从100人调到80人，座位别动').next.people,80)
  assert.equal(plan(s,'Change 100 guests to 80 guests and leave the chairs alone').next.people,80)
  assert.equal(plan(s,'人数从90人调至70人').changed,false)
  assert.equal(plan(s,'减少十人').next.people,90)
  const byPoint=plan(s,'左边座椅减2把，右边的加3把')
  assert.deepEqual(byPoint.diff.map(d=>[d.pointId,d.after]),[['P08',46],['P09',35]])
  const each=plan(s,'把左边的座椅和右边的座椅都改成30把')
  assert.deepEqual(each.diff.map(d=>[d.pointId,d.after]),[['P08',30],['P09',30]])
  assert.equal(plan(s,'P08和P09改成20把').mode,'clarify')
  assert.equal(count(plan(s,'加1块LED显示屏').next,'ledscreen'),2)
  assert.equal(count(plan(s,'增加2把观众席座椅').next,'seating'),82)
  for (const [text,n] of [
    ['把80把椅子减掉20把',60],['从现有80把座椅里面拿掉8把',72],
    ['Trim twenty off the current eighty seats.',60],['Remove 4 of the 80 existing chairs.',76],
    ['加十把座椅，算了，只增加六把',86],['Add 10 chairs, or rather 6.',86],
    ['不要把椅子改成六十，改成五十',50],['不要加10把椅子，改成加6把',86],
    ['请保留现有舞台，把椅子由80缩减为60把',60]
  ])assert.equal(count(plan(s,text).next,'seating'),n,text)
})

test('缺物料、缺动作、缺金额可在原输入续说，跨对象不沿用试算及另存状态',async()=>{
  const s=launch()
  for (const [first,second,qty] of [['加四把','是椅子',84],['座椅六十把','总数',60],['椅子五把','减少',75],['座椅改成几把？','62把',62]]) {
    const pending=plan(s,first)
    assert.equal(pending.mode,'clarify',first)
    const result=plan(s,second,pending.context)
    const reply=await modifyWithAI({text:second,scene:s,state:editState(s,pending.context),env:offline})
    assert.equal(reply.mode,result.mode)
    assert.equal(reply.quote?.afterCents,result.quote?.afterCents)
    assert.equal(result.diff.reduce((n,d)=>n+d.after-d.before,80),qty,first)
  }
  assert.equal(plan(s,'绿植',plan(s,'增加六把').context).mode,'clarify')
  assert.equal(plan(s,'增加六把，预算改成一万五').changed,false)
  assert.equal(plan(s,'只加三盆绿植',plan(s,'如果加几把座椅呢？').context).mode,'change')
  assert.equal(plan(s,'大屏撤掉',plan(s,'另建一版，加座椅').context).mode,'change')
  assert.equal(plan(s,'那撤掉能省多少',plan(s,'大屏现在多少钱？').context).quote.deltaCents,-646880)
  assert.equal(plan(s,'一万五',plan(s,'预算要调到').context).next.budget,15000)
  const raised=plan(s,'增加七把椅子')
  assert.equal(count(plan(raised.next,'不对，改成五把',raised.context).next,'seating'),85)
  const q=plan(s,'内部备注应只留本轮，试算加八把椅子')
  assert.doesNotMatch(JSON.stringify(q.context),/内部备注/)
  assert.doesNotMatch(JSON.stringify(editState(s,q.context)),/内部备注|evidence|preview":\{/)
})


test('原生空场 fresh(2) 只放三种物料，连续改口、试算、降预算按原始账本重新计算',async()=>{
  const s=D.fresh(2)
  for(const [type,qty] of [['seating',80],['stage',1],['ledscreen',1]])D.addItem(s,type,qty)
  const initial=D.clone(s)
  const q=plan(s,'如果撤掉大屏能省多少？先别改')
  const without=D.clone(s)
  D.removeItem(without,'ledscreen')
  assert.equal(q.quote.deltaCents,total(without)-total(s))
  assert.deepEqual(s,initial)
  const a=plan(s,'别动舞台和大屏，椅子从80把改到60把')
  const b=plan(a.next,'大屏先不要撤，只加两盆绿植',a.context)
  const c=plan(b.next,'加十把椅子，哦不对，改成加六把',b.context)
  const d=plan(c.next,'预算降至一万五',c.context)
  assert.deepEqual(['seating','stage','ledscreen','greenery'].map(t=>count(d.next,t)),[66,1,1,2])
  assert.equal(d.next.budget,15000)
  assert.equal(d.quote.deltaCents,0)
  assert.equal(d.reduction.reached,true)
  assert.equal((await modifyWithAI({text:'大屏先别动，只加2盆绿植',scene:a.next,env:offline})).quote.afterCents,total(b.next))
})

test('新建需求沿用加减与总数语义，否定、范围、排数和物件尺寸不作为实测值',async()=>{
  const run=text=>parseBrief({text,env:offline})
  const base='发布会，场地18×12米，100人，'
  const natural=await run(base+'布置')
  const n=count(natural.scene,'seating')
  assert.equal(count((await run(base+'座椅增加六把')).scene,'seating'),n+6)
  assert.equal(count((await run(base+'撤掉两把椅子')).scene,'seating'),n-2)
  assert.equal(count((await run(base+'要七十把座椅')).scene,'seating'),70)
  assert.equal((await run('场地18×12米，人数不是80人')).scene,null)
  assert.equal((await run('场地18×12米，预计80到100人')).brief.people,null)
  const odd=await run(base+'椅子多三排，屏幕6×3米')
  assert.equal(count(odd.scene,'seating'),n)
  assert.equal(odd.brief.w,18)
  assert.equal(odd.brief.d,12)
  assert.ok(odd.warnings.some(w=>w.includes('单位')))
})


test('未保存草稿只上传必要字段，错误基数补问后能继续，跨版本及签收回包被拒绝',async()=>{
  const s=launch()
  s.pt.find(p=>p.id==='P08').locked=true
  const state=editState(s,{selected:'P08'},true)
  assert.doesNotMatch(JSON.stringify(state),/prices|unitCents|photo|title|planRef|name|address|note/i)
  const response=await modifyWithAI({text:'给选中点位加六把',state,env:offline})
  assert.equal(response.mode,'clarify')
  assert.equal(response.candidates,undefined)
  assert.deepEqual(response.actions,[])
  assert.match(response.summary,/锁定/)
  const mismatch=plan(s,'如果椅子从90把改为70把，省多少钱？')
  assert.equal(mismatch.mode,'clarify')
  assert.equal(mismatch.pending.op,'set')
  const fixed=plan(s,'那就60把',mismatch.context)
  assert.equal(fixed.mode,'preview')
  assert.equal(fixed.quote.deltaCents,-38160)
  assert.match(fixed.message,/P09 32 → 12/)
  const unset=launch()
  unset.budget=0
  const question=plan(unset,'压低预算')
  assert.equal(question.pending.field,'budget')
  assert.equal(plan(unset,'两万元',question.context).next.budget,20000)
  const text='P09减少三把'
  const req=parseRequest(text,s)
  const reply=await modifyWithAI({text,scene:s,env:offline})
  for(const patch of [{baseKey:'old'}, {receiptId:'expired'}, {quote:null}, {quote:{...reply.quote,nextVersion:99}}])
    assert.throws(()=>reconcileChange(s,req,{...reply,baseKey:'k',receiptId:'r',...patch},{draft:false,key:'k',receiptId:'r'}),/已变化/)
})


test('三个场地逐项回放减配，覆盖锁定、非标费用、设计费、临界预算和不同税率',async()=>{
  const built=await import('../public/app/changes.js')
  for(const venue of [0,1,2]) for (const rate of [0,3,6,9,13]) for(const surcharge of [false,true]) for(const protectedMode of [0,1,2,3,4]) {
    const s=D.generate(D.fresh(venue))
    for(const t of ['ledscreen','greenery','arch'])D.addItem(s,t)
    s.taxRate=rate
    s.surcharge=surcharge
    s.prices.forEach((p,i)=>{p.unitCents+=i%7})
    s.extraItems=[{id:'Z10',name:'额外物料',code:'ZX10',unitCents:1807,qty:3,mode:'count'}]
    s.pt.forEach((p,i)=>{if(protectedMode===4 || protectedMode===1&&i%3===0)p.locked=true;if(protectedMode===2&&i%2===1)p.manual=true})
    if(protectedMode===3){s.lockedTypes=['ledscreen','table'];s.protectedIds=s.pt.filter((_,i)=>i%5===0).map(p=>p.id)}
    const guards={protectedTypes:['stage','back','arch']}
    const old=D.clone(s)
    const now=D.bill(s).totalCents
    for(const factor of [0.4,0.7,0.9,0.999,1.01]){
      const target=Math.floor(now*factor)/100
      const plan=D.trimPlan(s,target,guards)
      const work=D.clone(s)
      D.applyActions(work,plan.actions,guards)
      const after=D.bill(work).totalCents
      assert.equal(after,plan.totalCents)
      assert.ok(after<=now)
      assert.equal(plan.reached,after<=D.toCents(target))
      assert.equal(plan.overCents,Math.max(0,after-D.toCents(target)))
      for (const p of s.pt.filter(p=>D.lockedPoint(s,p,guards,true)))assert.deepEqual(work.pt.find(q=>q.id===p.id),p)
      assert.deepEqual(work.extraItems,s.extraItems)
      assert.deepEqual(work.prices,s.prices)
      assert.deepEqual(work.services,s.services)
      const intent=built.parseRequest('保留舞台和主背景和打卡墙，预算降至'+target+'元',s)
      const result=built.planChange(s,intent)
      assert.equal(result.quote?.afterCents,after,result.message)
      assert.equal(result.quote.deltaCents,after-now)
      assert.deepEqual(result.next.pt,work.pt)
      assert.equal(auditQuote(D.auditBase(work),D.quoteDraft(work)).ok,true)
      assert.deepEqual(s,old)
    }
    for(const text of ['如果撤掉大屏能省多少？先别改','现有报价是多少','预算降为10000只做试算','保留大屏不撤除']){
      const intent=built.parseRequest(text,s)
      assert.ok(intent.readOnly,text)
      const result=built.planChange(s,intent)
      assert.equal(result.changed,false)
      assert.equal(result.next,undefined)
      assert.deepEqual(s,old)
    }
  }
})

test('灯光按指令方向切换，关掉效果保留点位、串灯和报价，重复关闭不新增版本',async()=>{
  const s=launch()
  D.addItem(s,'fairylight',2)
  const on=plan(s,'增加暖光')
  assert.equal(on.next.lighting,'warm')
  assert.equal(on.quote.deltaCents,0)
  for (const text of ['去掉暖光','把暖光去掉','撤销刚才加的暖光','关闭暖光','暖光不要了','不要暖光了',
    '恢复原来的灯光','把暖光换成之前的灯光','把它关了','去掉刚才的效果','暖光改回去','暖光去掉其他不变','去掉暖光换成自然光','Turn off the warm lights']) {
    const off=plan(on.next,text,on.context)
    assert.equal(off.next?.lighting,'daylight',text)
    assert.deepEqual(off.next,{...s,version:s.version+2},text)
    assert.equal(off.quote.deltaCents,0)
    const again=plan(off.next,'去掉暖光',off.context)
    assert.equal(again.mode,'keep')
    assert.match(again.message,/未开启暖光/)
    const server=await modifyWithAI({text,state:editState(on.next,on.context),scene:on.next,env:offline})
    assert.deepEqual(server.diff,off.diff,text)
  }
  for(const text of ['不要去掉暖光','不要修改暖光','别把暖光关了','暖光不变','不要再加暖光','别关暖光','不要取消暖光','Do not remove the warm lights']) {
    for(const scene of [s,on.next])assert.equal(plan(scene,text).mode,'keep',text)
  }
  const preview=plan(on.next,'如果去掉暖光呢？')
  assert.equal(preview.mode,'preview')
  assert.deepEqual(preview.diff,[{field:'lighting',before:'warm',after:'daylight'}])
  assert.equal(plan(on.next,'按刚才的试算执行',preview.context).next.lighting,'daylight')
  assert.equal(plan(on.next,'去掉暖光改用舞台灯光').next.lighting,'stage')
  assert.equal(plan(on.next,'去掉暖光，再好看一点').next.lighting,'daylight')
  const remove=plan(on.next,'去掉暖光氛围灯')
  assert.equal(remove.next.lighting,'daylight')
  assert.equal(count(remove.next,'fairylight'),0)
  assert.ok(remove.quote.deltaCents<0)
  assert.deepEqual(plan(on.next,'去掉暖光和串灯').next,remove.next)
  assert.equal(count(plan(s,'加暖光和一组串灯').next,'fairylight'),3)
})

test('原为舞台灯光时跨编辑和重载只恢复灯光，草稿两端识别一致',async()=>{
  const stage=plan(launch(),'换成舞台灯光').next
  assert.equal(plan(stage,'去掉暖光').mode,'keep')
  const warm=plan(stage,'增加暖光').next
  const saved=JSON.parse(JSON.stringify(plan(warm,'加两组绿植').next))
  const text='去掉暖光'
  const result=plan(saved,text)
  assert.equal(result.next.lighting,'stage')
  assert.deepEqual(result.next.pt,saved.pt)
  assert.equal(result.quote.deltaCents,0)
  assert.equal(plan(result.next,'去掉舞台灯光').next.lighting,'daylight')
  const draft=editState(saved,{},true)
  const reply=await modifyWithAI({text,state:draft,env:offline})
  assert.equal(reply.lighting,'stage')
  assert.deepEqual(reconcileChange(saved,parseRequest(text,saved),reply,{draft:true}).result.next,result.next)
  const mixed=plan(stage,'去掉大屏并加暖光')
  assert.equal(mixed.next.lighting,'warm')
  assert.equal(count(mixed.next,'ledscreen'),0)
  const next=plan(mixed.next,'去掉暖光加两盆绿植').next
  assert.equal(next.lighting,'stage')
  assert.equal(count(next,'greenery'),2)
})

test('改口和回撤以刚加的数量为准，不能清空整类或误删另一侧',async()=>{
  const s=launch(),add=plan(s,'加十把椅子')
  const half=plan(add.next,'刚加的椅子撤掉一半',add.context)
  assert.equal(count(half.next,'seating'),85)
  assert.equal(count(plan(add.next,'刚才加的椅子不要了',add.context).next,'seating'),80)
  assert.equal(half.next.pt.find(p=>p.id==='P08').qty,48)
  assert.equal(count(plan(add.next,'撤销刚才加的椅子',add.context).next,'seating'),80)
  assert.equal(plan(s,'撤销刚才加的椅子').mode,'clarify')
  assert.match(plan(add.next,'不要了',add.context).message,/撤销上一步/)
  const mixed=plan(s,'加两盆绿植和一张签到台')
  assert.equal(plan(mixed.next,'撤销刚才加的',mixed.context).changed,false)
  const first=plan(s,'加两盆绿植')
  const correction=plan(first.next,'不对，是加两组串灯',first.context)
  assert.equal(count(correction.next,'greenery'),0)
  assert.equal(count(correction.next,'fairylight'),2)
  const reply=await modifyWithAI({text:'刚加的椅子撤掉一半',scene:add.next,state:editState(add.next,add.context),env:offline})
  assert.equal(reply.quote.afterCents,half.quote.afterCents)
})

test('含糊范围、用途、规格和租期不能触发按件增减。礼貌询问和省略指代先预览',()=>{
  const s=launch()
  for(const text of ['除了舞台其他都撤掉','面光灯加两三盏','大屏改成租两天','大屏循环播放宣传片','大屏换成P2.5的','背景板换成布的','把椅子换成沙发','大屏撤了，省下的钱全加到绿植上','做两个方案，一个省钱一个豪华','椅子多了二十把'])
    assert.equal(plan(s,text).mode,'clarify',text)
  for(const text of ['大屏是不是可以撤了','能不能帮我把大屏撤了'])
    assert.equal(plan(s,text).mode,'preview',text)
  assert.equal(plan(s,'那就撤掉吧',plan(s,'椅子多少钱？').context).mode,'preview')
  assert.equal(plan(s,'撤掉大屏',plan(s,'大屏锁定，不许动').context).mode,'preview')
  const held=plan(s,'不对，我是说别动舞台',plan(s,'别动大屏').context)
  assert.deepEqual(held.context.protectedTypes,['stage'])
  const trial=plan(s,'如果撤掉大屏能省多少？')
  assert.match(plan(s,'那再加两盆绿植呢',trial.context).message,/未叠加/)
  assert.equal(count(plan(s,'那就这么办',trial.context).next,'ledscreen'),0)
  assert.equal(count(plan(s,'演讲台不要了').next,'podium'),0)
  assert.equal(plan(s,'增加暖光，再去掉暖光').changed,false)
  assert.equal(count(plan(s,'绿植别加太多，两盆就行').next,'greenery'),2)
})

test('预算区分增额、比例、单人和含税总额，保留家具与指定物料',()=>{
  const s=launch()
  for(const text of ['预算压一半','预算压到一半']){
    const r=plan(s,text)
    assert.equal(r.mode,'preview')
    assert.equal(r.quote.budgetCents,1400000)
  }
  for(const text of ['预算降到2.5','预算按每人200元算','预算两万八是不含税的','预算两万不变，加两盆绿植'])
    assert.equal(plan(s,text).mode,'clarify',text)
  const up=plan(s,'预算提高五千')
  assert.equal(up.next.budget,33000)
  assert.deepEqual(up.next.pt,s.pt)
  assert.deepEqual(plan(s,'预算一万二，不要更改物料').next.pt,s.pt)
  assert.deepEqual(plan(s,'保留现有物料，预算改为20000').next.pt,s.pt)
  const trimmed=plan(s,'预算压到两万，家具一件都别减')
  assert.equal(count(trimmed.next,'vip'),count(s,'vip'))
})

test('人数、席位、左右灯区和点位冲突按实数核对',()=>{
  const s=launch()
  assert.match(plan(s,'椅子80把够不够100人坐').message,/89 个.*还差 11 个/)
  assert.equal(plan(s,'嘉宾多了20位').next.people,120)
  assert.equal(count(plan(s,'人数改为90人，座椅按人数配齐').next,'seating'),90)
  assert.match(plan(s,'人数改为120，椅子加到120').message,/120 把.*重叠/)
  assert.equal(count(plan(s,'椅子少了点再补十把').next,'seating'),90)
  assert.equal(count(plan(s,'加六把椅子，顺便告诉我现在总价多少').next,'seating'),86)
  assert.equal(count(plan(s,'椅子减一半').next,'seating'),40)
  const lights=text=>plan(s,text).next.pt.filter(p=>p.type==='washlight').map(p=>p.qty)
  assert.deepEqual(lights('面光灯每侧加1盏'),[4,4])
  assert.deepEqual(lights('两边各加2盏面光灯'),[5,5])
  assert.deepEqual(lights('右边那组面光灯别动，面光灯一共减到4盏'),[1,3])
})
