import {relay} from './lib/relay.mjs'
import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, realpathSync} from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'
import {requireValid,revision,seed,operate,advanceAutomatic,verdicts,verdictRank,turnLabels,recordFromDiary,recordFromLog,diaryText,judgeRecord,maskPrivate} from './engine.mjs'
import {judgeWithAI} from './lib/ai-judge-client.mjs'
import {isWorkAiAvailable} from './lib/saig-work-ai.mjs'
import {composeDiarySmart,enrichDiaryWithWorkAI} from './lib/ai-diary-composer.mjs'
import {notice,ai,markdown,exportJSON,defaults,view} from './public/model.mjs'
import {card} from './public/art.mjs'

const assets=new Map(['index.html','style.css','dual-shell.css','app.mjs','model.mjs','art.mjs','png.mjs','sw.mjs','qr.js'].map(file=>[
 '/'+file,[readFileSync(new URL('./public/'+file,import.meta.url)),file.endsWith('css')?'text/css':file.endsWith('html')?'text/html':'text/javascript']]))
assets.set('/',assets.get('/index.html'))
assets.set('/engine.mjs',[readFileSync(new URL('./engine.mjs',import.meta.url)),'text/javascript'])
assets.set('/public/model.mjs',assets.get('/model.mjs'))
for (const extra of ['demo-autoplay.js','demo-autoplay.css','ui-theme.js','ui-theme.css']) {
 const u=new URL('./public/'+extra,import.meta.url)
 if (existsSync(u)) assets.set('/'+extra,[readFileSync(u),extra.endsWith('css')?'text/css':'text/javascript'])
}
for (const img of ['campus-canteen.webp','campus-library.webp','campus-delivery.webp','tuntun-mascot-3d.webp','brand-logo.webp']) {
 const u=new URL('./public/img/'+img,import.meta.url)
 if (existsSync(u)) assets.set('/img/'+img,[readFileSync(u),'image/webp'])
}
function lanUrls(port){
 const out=[]
 for(const list of Object.values(networkInterfaces())){
  for(const a of list??[])if(a.family==='IPv4'&&!a.internal)out.push('http://'+a.address+':'+port)
 }
 return out
}
export function disk(dir=new URL('./data/',import.meta.url)){
 const file=new URL('diaries.json',dir), tmp=new URL('diaries.tmp',dir)
 mkdirSync(dir,{recursive:true})
 const save=state=>{writeFileSync(tmp,JSON.stringify(state,null,2),{flush:true});renameSync(tmp,file)}
 if(!existsSync(file))save(seed())
 return {state:JSON.parse(readFileSync(file,'utf8')),save,dir}
}
// AI 裁决台账：每次裁决与人工覆写都原子写入 data/ai-judgements.json，重启不丢。
const LEDGER_MAX=500
export function ledger(dir){
 let state={version:1,judgements:[]}
 let save=()=>{}
 if(dir){
  const file=new URL('ai-judgements.json',dir),tmp=new URL('ai-judgements.tmp',dir)
  mkdirSync(dir,{recursive:true})
  if(existsSync(file)){
   try{state=JSON.parse(readFileSync(file,'utf8'))}catch{renameSync(file,new URL('ai-judgements.corrupt-'+Date.now()+'.json',dir))}
  }
  save=()=>{writeFileSync(tmp,JSON.stringify(state,null,1),{flush:true});renameSync(tmp,file)}
 }
 return {
  list:()=>state.judgements,
  get:id=>state.judgements.find(j=>j.id===id),
  latest:diaryId=>state.judgements.find(j=>j.target.diaryId===diaryId)??null,
  add(rec){state.judgements=[rec,...state.judgements].slice(0,LEDGER_MAX);save();return rec},
  update(rec){state.judgements=state.judgements.map(j=>j.id===rec.id?rec:j);save();return rec}
 }
}
const strictJSON=(input,keys,need=[])=>{
 requireValid(input&&typeof input==='object'&&!Array.isArray(input),400,'请求须为 JSON 对象')
 requireValid(Object.keys(input).every(k=>keys.includes(k))&&need.every(k=>Object.hasOwn(input,k)),400,'请核对输入的日记或日志格式')
}
function validOverride(o){
 strictJSON(o,['decision','note'],['decision','note'])
 requireValid(Object.hasOwn(verdicts,o.decision),400,'请选择有效的核验结论')
 requireValid(typeof o.note==='string'&&o.note.trim().length>=2&&o.note.length<=200,400,'覆写须填写 2–200 字理由，便于留痕审计')
 requireValid(maskPrivate(o.note)===o.note&&!/(?<!\d)1[3-9]\d{9}(?!\d)|\d{17}[\dXx]|支付宝|微信支付|银行卡/.test(o.note),400,'覆写理由不得包含真实隐私或真实支付信息')
}
function applyOverride(rec,o,at=Date.now()){
 const entry={at,from:rec.final_decision,to:o.decision,note:o.note.trim(),operator:'主人（虚拟同学小禾）'}
 return {...rec,final_decision:o.decision,final_label:(o.decision===rec.decision?'人工确认：':'人工覆写：')+verdicts[o.decision],
  overridden:o.decision!==rec.decision,overrides:[...(rec.overrides??[]),entry]}
}
// 线上 deepseek-flash 结论只能在本地证据之上「更严」，不能把有硬证据的拦截放宽。
function mergeRemote(local,merged){
 const out={...merged}
 if(!Object.hasOwn(verdicts,out.decision)){out.decision=local.decision;out.risk_flags=[...new Set([...local.risk_flags,...(merged.risk_flags||[])])]}
 const strongLocal=local.risk_flags.some(f=>f!=='task_unfinished'&&f!=='missing_outcome')
 if(verdictRank[out.decision]<verdictRank[local.decision]&&(strongLocal||local.record_status!=='delivered')){
  out.decision=local.decision
  out.reasoning=local.reasoning
  out.risk_flags=[...new Set([...local.risk_flags,'model_disagreement'])]
  out.needs_human_review=true
 }else if(verdictRank[out.decision]!==verdictRank[local.decision]){
  out.risk_flags=[...new Set([...(out.risk_flags||[]),'model_disagreement'])]
  out.needs_human_review=true
 }
 out.verdict_label='AI 裁决：'+verdicts[out.decision]
 if(local.needs_human_review)out.needs_human_review=true
 out.auto_executed=!out.needs_human_review
 return out
}
export async function aiJudge(store,book,input,now=Date.now()){
 strictJSON(input,['diaryId','diaryText','log','override'])
 requireValid(Object.hasOwn(input,'diaryId')!==Object.hasOwn(input,'log'),400,'请提供 diaryId（内置日记）或 log（自定义 A2A 日志）其一')
 let record,text,target
 if(Object.hasOwn(input,'diaryId')){
  requireValid(typeof input.diaryId==='string'&&/^[a-z0-9-]{1,60}$/.test(input.diaryId),400)
  const d=store.state.diaries.find(x=>x.id===input.diaryId)
  requireValid(d,404,'找不到这篇日记')
  record=recordFromDiary(d)
  text=input.diaryText??diaryText(d)
  target={kind:'diary',diaryId:d.id,title:record.title,source:input.diaryText===undefined?'generated':'custom'}
 }else{
  record=recordFromLog(input.log)
  requireValid(input.diaryText!==undefined,400,'自定义日志须同时提供 diaryText 日记正文')
  text=input.diaryText
  target={kind:'custom',diaryId:null,title:record.title,source:'custom'}
 }
 requireValid(typeof text==='string'&&text.trim().length>0&&text.length<=4000,400,'日记正文须为 1–4000 字')
 if(input.override!==undefined)validOverride(input.override)
 const local=judgeRecord(record,text)
 const snapshot=target.diaryId?revision(store.state.diaries.find(d=>d.id===target.diaryId)):null
 const result=await judgeWithAI({orderId:'16',skipRemote:Boolean(input.log)||maskPrivate(text)!==text||local.risk_flags.some(f=>f==='real_privacy'||f==='real_payment'),scenario:'豚豚日记纪实核验：协商拐点与未完成风险',
  input:{diary_text:text.slice(0,4000),record:{source:record.source,title:record.title,task:record.task,place:record.place,status:record.status,
   final:record.final,events:record.messages.slice(0,30)}},
  context:{allowed_decisions:Object.keys(verdicts),local_verdict:{decision:local.decision,risk_flags:local.risk_flags},
   rules:['严格忠于原始 A2A 事件，不虚构对话、时间、积分、地点','商定 / 答应 / 在路上 / 待确认不等于已送达 / 已完成 / 已结算','仅虚拟同学与虚拟积分，出现真实隐私或真实支付即拦截']},
  fallbackJudge:()=>local})
 const merged=result.model_source==='local-reasoning-engine'?result:mergeRemote(local,result)
 let rec={id:randomUUID(),at:now,target,
  revision:snapshot,sha256:createHash('sha256').update(text).digest('hex'),digest:createHash('sha256').update(text).digest('hex').slice(0,16),excerpt:maskPrivate(text.replace(/\s+/g,' ').slice(0,120)),
  ok:true,decision:merged.decision,verdict_label:merged.verdict_label,confidence:merged.confidence,reasoning:merged.reasoning,
  evidence:merged.evidence.map(maskPrivate),turning_points:local.turning_points.map(row=>({...row,label:maskPrivate(row.label)})),risk_flags:merged.risk_flags,risk_details:local.risk_details.map(row=>({...row,hits:row.hits.map(maskPrivate)})),
  suggested_action:merged.suggested_action,auto_executed:merged.auto_executed,needs_human_review:merged.needs_human_review,
  model_source:merged.model_source,fallback_used:Boolean(result.fallback_used),latency_ms:result.latency_ms,
  record_status:local.record_status,record_status_label:local.record_status_label,coverage:local.coverage,facts:local.facts.map(f=>({...f,label:maskPrivate(f.label)})),
  final_decision:merged.decision,final_label:merged.verdict_label,overridden:false,overrides:[]}
 if(input.override)rec=applyOverride(rec,input.override,now)
 if(snapshot){
  const current=store.state.diaries.find(d=>d.id===target.diaryId)
  requireValid(current&&revision(current)===snapshot,409,'日记已更新，请重新核对')
  if(current.submission&&!current.result){
   rec.record_status_label='伙伴已回报，待本人核对'
   if(rec.decision==='UNFINISHED_RISK'&&target.source==='generated'){
    rec.reasoning='伙伴已回报，发单人尚未核对。日记保留了这一步。'
    rec.suggested_action='请发单人核对实际结果，核对前不计完成。'
   }
  }
 }
 return book.add(rec)
}
export function overrideJudge(book,input,now=Date.now()){
 strictJSON(input,['id','decision','note'],['id','decision','note'])
 requireValid(typeof input.id==='string'&&input.id.length<=64,400)
 const rec=book.get(input.id)
 requireValid(rec,404,'找不到这条裁决记录')
 validOverride({decision:input.decision,note:input.note})
 return book.update(applyOverride(rec,{decision:input.decision,note:input.note},now))
}
export function handler(store=disk(),book=ledger(store.dir),{requireDevice=false}={}){
 const clients=new Set()
 const room=relay(store.dir?fileURLToPath(new URL('relay.json',store.dir)):null,(role,target)=>
  ['owner','peer'].includes(role)&&store.state.diaries.some(d=>d.id===target)?{role,target}:null,
  ()=>{for(const c of clients)c.res.end();clients.clear()},requireDevice)
 const visible=seat=>store.state.diaries.filter(d=>!seat?.target||seat.target===d.id)
 const desk=seat=>seat?.role==='desk'
 const profileFor=seat=>{
  const d=seat?.target&&visible(seat)[0]
  return {persona:d?.persona??store.state.persona,tune:d?.tune??store.state.tune??defaults}
 }
 const jobs=new Map()
 async function check(input){
  if(input?.diaryId&&Object.keys(input).length===1){
   const d=store.state.diaries.find(x=>x.id===input.diaryId)
   if(d){
    const key=d.id+':'+revision(d)
    if(!jobs.has(key))jobs.set(key,aiJudge(store,book,input).finally(()=>jobs.delete(key)))
    return jobs.get(key)
   }
  }
  return aiJudge(store,book,input)
 }
 function allow(ok,msg='请在对应同学的设备上操作'){requireValid(ok,403,msg)}
 let seq=0
 function broadcast(event,data){
  seq++
  const payload=`id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for(const client of clients){
   if(client.res.writableEnded||client.res.destroyed){clients.delete(client);continue}
   if(client.target){
    if(event==='state'||event==='link'||(data.diaryId||data.diary?.id)!==client.target)continue
    if(event==='judge'&&(data.judgement?.target.source!=='generated'||client.role==='peer'&&data.judgement?.overrides?.length))continue
   }
   client.res.write(payload)
  }
 }
 // Drive the deadline on the server even with no open page. On restart only
 // still-valid agreements can mature and each transition is persisted once.
 let timer,attached=false,stopped=false
 function schedule(){
  clearTimeout(timer)
  const next=store.state.diaries.reduce((t,d)=>!d.decision&&d.delegation&&!d.delegation.pausedAt?Math.min(t,d.delegation.until):t,Infinity)
  if(!stopped&&Number.isFinite(next)){
   timer=setTimeout(()=>{
    try{advance();schedule()}
    catch{console.error('日记写入失败，已暂停自动约定。')}
   },Math.max(0,next-Date.now()))
   timer.unref()
  }
 }
 function advance(){
  for(const d of advanceAutomatic(store)){
   broadcast('diary',{kind:d.decision?'decision':'updated',actor:'mandate',diary:view(d)})
  }
 }
 schedule()
 const heartbeat=setInterval(()=>{
  for(const client of clients){
   if(client.res.writableEnded||client.res.destroyed)clients.delete(client)
   else client.res.write(`event: ping\ndata: ${Date.now()}\n\n`)
  }
 },15000)
 heartbeat.unref()
 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'")
  function send(status,body,type='application/json'){
   res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
   res.end(type==='application/json'&&typeof body!=='string'?JSON.stringify(body):body)
  }
  try{
   const method=req.method, path=req.url.split('?')[0].replace(/^\/saig26\/run\/16\/~[\w-]+\//,'/')
   if(!attached&&req.socket?.server?.once){
    attached=true
    req.socket.server.once('close',()=>{stopped=true;clearTimeout(timer);clearInterval(heartbeat)})
   }
   const exporting=path.includes('/export')||path.endsWith('.svg')
   const hasBody=Number(req.headers['content-length'])>0||req.headers['transfer-encoding']
   requireValid(!exporting||(!req.url.includes('?')&&!hasBody&&method==='GET'),403,notice+'。禁止商用授权、商业用途及去水印。')
   if(method==='GET'&&assets.has(path))return send(200,...assets.get(path))
   if(path==='/api/health'&&method==='GET')return send(200,{ok:true,service:'tuntun-diary',aiSocket:Boolean(process.env.SAIG_AI_SOCKET),
    aiWorkReady:isWorkAiAvailable(),
    aiMode:process.env.SAIG_AI_OFFLINE==='1'?'offline':process.env.SAIG_AI_SOCKET?'socket':'local',judge:'./api/ai/judge',
    verdicts:Object.keys(verdicts),judgements:book.list().length,diaries:store.state.diaries.length,sseClients:clients.size,notice,ai})
   const seat=await room.route(req,res,path)
   if(path.startsWith('/api/'))advance()
   if(seat===false){
    if(path==='/api/link'&&res.statusCode===200)broadcast('link',{linked:room.participants()})
    return
   }
   if(path==='/api/lan'&&method==='GET'){
    const port=req.socket?.localPort||Number(process.env.PORT||8816)
    return send(200,{urls:lanUrls(port),local:'http://127.0.0.1:'+port})
   }
   if(path==='/api/events'&&method==='GET'){
    const roleParam=new URLSearchParams(req.url.split('?')[1]??'').get('role')
    const actor=seat?.target?seat.role:roleParam==='peer'?'peer':'owner'
    res.writeHead(200,{
     'Content-Type':'text/event-stream; charset=utf-8',
     'Cache-Control':'no-store',
     Connection:'keep-alive',
     'X-Accel-Buffering':'no'
    })
    const client={res,role:actor,target:seat?.target}
    clients.add(client)
    res.write('retry: 1500\n')
    res.write(`id: ${seq}\nevent: hello\ndata: ${JSON.stringify({ok:true,role:actor,linked:desk(seat)?room.participants():[],profile:profileFor(seat),diaries:visible(seat).map(view),serverTime:Date.now()})}\n\n`)
    req.on('close',()=>clients.delete(client))
    res.on('close',()=>clients.delete(client))
    return
   }
   requireValid(path.startsWith('/api/'),404,'没有找到该资源')
   requireValid(method==='GET'||!req.url.includes('?'),400)
   const actorRole=String(req.headers['x-actor-role']||'').trim().toLowerCase()
   requireValid(!actorRole||['owner','peer','dual'].includes(actorRole),403,'不支持的操作角色')
   if(actorRole==='peer'&&method!=='GET'){
    if(/^\/api\/diaries\/[a-z0-9-]+\/decision$/.test(path))requireValid(false,403,'仅发单人小禾可更改约定，伙伴不能代为确认')
    if(path==='/api/profile')requireValid(false,403,'互助伙伴端不可修改发单人小禾的豚豚性格')
    if(path==='/api/diaries'||/^\/api\/diaries\/[a-z0-9-]+$/.test(path))requireValid(false,403,'仅发单人小禾可发起或修改互助方案')
    if(path==='/api/reset')requireValid(false,403,'互助伙伴端不可重置服务端演示数据')
    if(path==='/api/ai/judge/override')requireValid(false,403,'仅发单人或核验台可人工覆写裁决')
   }
   let input
   if(method!=='GET'){
    requireValid(req.headers['sec-fetch-site']!=='cross-site',403)
    requireValid(req.headers['content-type']?.split(';')[0]==='application/json',415,'请使用 JSON')
    let raw=''
    req.setEncoding('utf8')
    const limit=(path.startsWith('/api/ai/')||path==='/api/diaries/compose')?24000:2048
    for await(const chunk of req){raw+=chunk;requireValid(raw.length<=limit,413)}
    try{input=JSON.parse(raw)}catch{requireValid(false,400,'无效 JSON')}
   }
   // 已有接力的房间，以设备及服务端指派的日记为准。桌面可旁观，不可代签。
   const write=method!=='GET'
   if(write)advance()
   const target=path.match(/^\/api\/diaries\/([a-z0-9-]+)(?:\/|$)/)?.[1]
   const actual=seat?.target?seat.role:actorRole||'owner'
   if(seat){
    if(write)allow(room.active(req,seat))
    if(seat.target){
     allow(!actorRole||actorRole===actual)
     if(target)allow(target===seat.target)
     if(path==='/api/profile'&&method==='GET')return send(200,profileFor(seat))
     if(path==='/api/diaries'&&method==='GET')return send(200,visible(seat).map(view))
     if(path==='/api/ai/judgements'&&method==='GET'){
      allow(new URLSearchParams(req.url.split('?')[1]).get('diary')===seat.target)
      const last=book.latest(seat.target)
      return send(200,{judgement:last?.target.source==='generated'&&!(actual==='peer'&&last.overrides?.length)?last:null})
     }
     if(path.startsWith('/api/ai/'))allow(path==='/api/ai/judge'&&input?.diaryId===seat.target&&Object.keys(input).length===1)
     if(write&&!path.startsWith('/api/ai/'))allow(target&&(actual==='owner'&&/\/(decision|ack)$/.test(path)||actual==='peer'&&path.endsWith('/result')))
    }
    if(write){
     allow(!path.endsWith('/submission'))
     const automaticCheck=path==='/api/ai/judge'&&input?.diaryId&&Object.keys(input).length===1
     if(!automaticCheck){
      if(desk(seat)){
       const linked=room.participants()
       const role=path.endsWith('/result')?'peer':'owner'
       allow(!linked.includes(role)&&actual===role,'该操作需由对应同学本人完成')
       if(linked.length&&(['/api/reset','/api/profile','/api/diaries'].includes(path)||method==='PUT'))allow(false,'请先结束手机接力')
      }
      if(target&&target!=='compose'){
       const d=store.state.diaries.find(x=>x.id===target)
       requireValid(d,404,'未找到日记')
       requireValid(req.headers['x-diary-version']===revision(d),412,'日记已更新，请刷新核对')
      }
      if(path.startsWith('/api/ai/')){
       allow(!room.participants().length,'接力期间请仅核对原文')
       const ref=path.endsWith('/override')?book.get(input?.id):null
       const d=ref?.target.diaryId&&store.state.diaries.find(x=>x.id===ref.target.diaryId)
       requireValid(!ref?.target.diaryId||d&&revision(d)===ref.revision,412,'日记已更新，请重新核验')
       const decision=input?.override?.decision||input?.decision
       if(decision==='FAITHFUL_DELIVERED')allow(d?.result?.ok,'本人核对之前不能标为已达')
      }
     }
    }
   }
   if(path==='/api/diaries/compose'&&method==='POST'){
    const composed=await composeDiarySmart(store,input)
    return send(200,composed)
   }
   if(path==='/api/ai/judge'&&method==='POST'){
    const rec=await check(input)
    if(rec.target.diaryId&&rec.target.source==='generated')broadcast('judge',{diaryId:rec.target.diaryId,judgement:rec})
    return send(200,rec)
   }
   if(path==='/api/ai/judge/override'&&method==='POST'){
    const rec=overrideJudge(book,input)
    if(rec.target.diaryId&&rec.target.source==='generated')broadcast('judge',{diaryId:rec.target.diaryId,judgement:rec})
    return send(200,rec)
   }
   if(path==='/api/ai/judgements'&&method==='GET'){
    const diary=new URLSearchParams(req.url.split('?')[1]??'').get('diary')
    if(diary)return send(200,{judgement:book.latest(diary)})
    return send(200,{judgements:book.list().slice(0,50),verdicts,turnLabels})
   }
   const one=path.match(/^\/api\/ai\/judgements\/([\w-]{1,64})$/)
   if(one&&method==='GET'){const rec=book.get(one[1]);requireValid(rec,404,'找不到这条裁决记录');return send(200,rec)}
   const match=path.match(/^\/api\/diaries\/([a-z0-9-]+)\/export(?:\.(svg|md|json))?$/)
   if(match){
    const d=operate(store,'GET','diaries/'+match[1])
    requireValid(d.decision,409,'请先等约定生效')
    const ext=match[2]||'svg'
    const [type,render]={svg:['image/svg+xml',card],md:['text/markdown',markdown],json:['application/json',exportJSON]}[ext]
    res.setHeader('Content-Disposition',(ext==='svg'?'inline':'attachment')+'; filename="tuntun-'+d.id+'.'+ext+'"')
    return send(200,render(d),type)
   }
   const version=req.headers['if-match']
   if(method!=='GET'&&version){
    const id=path.split('/')[3]
    requireValid(version==='"'+operate(store,'GET','diaries/'+id).start+'"',412,'方案已更新，请刷新后重新核对')
   }
   const op=seat&&path.endsWith('/result')?path.slice(5,-6)+'submission':path.slice(5)
   let data
   if(seat&&method==='POST'&&path==='/api/diaries'){
    const key=req.headers['x-idempotency-key']
    requireValid(typeof key==='string'&&/^[\w-]{16,96}$/.test(key),400,'请重新打开日记编辑页')
    const hash=createHash('sha256').update(key).digest('hex')
    const bodyHash=createHash('sha256').update(JSON.stringify(input)).digest('hex')
    const prior=store.state.receipts?.[hash]
    if(prior){
     requireValid(prior.bodyHash===bodyHash,409,'上次提交的内容不同，请核对')
     return send(200,operate(store,'GET','diaries/'+prior.id))
    }
    const id=randomUUID()
    const ctx={state:store.state,save(next){
     next.receipts={...store.state.receipts,[hash]:{id,bodyHash}}
     store.save(next)
     store.state=next
    }}
    data=operate(ctx,method,op,input,Date.now(),()=>id)
   }else data=operate(store,method,op,input)
   if(write)schedule()
   if(!seat&&method!=='GET'&&!data?.delegation&&isWorkAiAvailable()&&data?.id&&(path==='/api/diaries'||/^\/api\/diaries\/[a-z0-9-]+(?:\/(?:decision|result))?$/.test(path))){
    const enriched=await enrichDiaryWithWorkAI(store,data.id)
    if(enriched)data=view(enriched)
   }
   if(method!=='GET'){
    if(path==='/api/profile')broadcast('state',{kind:'profile',profile:data,diaries:store.state.diaries.map(view)})
    else if(path==='/api/reset')broadcast('state',{kind:'reset',profile:{persona:store.state.persona,tune:store.state.tune??defaults},diaries:store.state.diaries.map(view)})
    else if(path==='/api/diaries')broadcast('diary',{kind:'created',actor:actorRole||'owner',diary:data})
    else if(path.endsWith('/decision'))broadcast('diary',{kind:data.decision?'decision':'updated',actor:actorRole||'owner',diary:data})
    else if(path.endsWith('/result')||path.endsWith('/ack'))broadcast('diary',{kind:data.result?'result':'submission',actor:actorRole||'owner',diary:data})
    else broadcast('diary',{kind:'updated',actor:actorRole||'owner',diary:data})
   }
   send(path==='/api/diaries'&&method==='POST'?201:200,data)
  }catch(e){send(e.status||500,{error:e.status?e.message:'保存失败，请检查本地数据目录'})}
 }
}
// 经符号链接路径启动时 argv[1] 未解析软链，需比较真实路径。
const entry=(()=>{try{return realpathSync(process.argv[1]??'')}catch{return ''}})()
if(entry===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||8816),host=process.env.HOST||'127.0.0.1'
 const dir=process.env.DATA_DIR?pathToFileURL(process.env.DATA_DIR+'/'):undefined
 const app=createServer(handler(disk(dir),undefined,{requireDevice:true}))
 app.listen(port,host,()=>console.log('豚豚日记 http://'+host+':'+app.address().port))
}
