import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {fileURLToPath} from 'node:url'
import {readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, realpathSync} from 'node:fs'
import {createHash, randomUUID} from 'node:crypto'
import {requireValid,seed,operate,verdicts,verdictRank,turnLabels,recordFromDiary,recordFromLog,diaryText,judgeRecord,maskPrivate} from './engine.mjs'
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
for (const extra of ['demo-autoplay.js','demo-autoplay.css']) {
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
 requireValid(Object.keys(input).every(k=>keys.includes(k))&&need.every(k=>Object.hasOwn(input,k)),400,'仅接受字段：'+keys.join(' / '))
}
function validOverride(o){
 strictJSON(o,['decision','note'],['decision','note'])
 requireValid(Object.hasOwn(verdicts,o.decision),400,'覆写结论须为 '+Object.keys(verdicts).join(' / '))
 requireValid(typeof o.note==='string'&&o.note.trim().length>=2&&o.note.length<=200,400,'覆写须填写 2–200 字理由，便于留痕审计')
 requireValid(!/(?<!\d)1[3-9]\d{9}(?!\d)|\d{17}[\dXx]|支付宝|微信支付|银行卡/.test(o.note),400,'覆写理由不得包含真实隐私或真实支付信息')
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
 if(verdictRank[out.decision]<verdictRank[local.decision]&&strongLocal){
  out.decision=local.decision
  out.reasoning=local.reasoning
  out.risk_flags=[...new Set([...local.risk_flags,'model_disagreement'])]
  out.needs_human_review=true
 }else if(verdictRank[out.decision]!==verdictRank[local.decision]){
  out.risk_flags=[...new Set([...(out.risk_flags||[]),'model_disagreement'])]
  out.needs_human_review=true
 }
 out.verdict_label='AI 裁决：'+verdicts[out.decision]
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
 const result=await judgeWithAI({orderId:'16',scenario:'豚豚日记纪实核验：协商拐点与未完成风险',
  input:{diary_text:text.slice(0,4000),record:{source:record.source,title:record.title,task:record.task,place:record.place,status:record.status,
   final:record.final,events:record.messages.slice(0,30)}},
  context:{allowed_decisions:Object.keys(verdicts),local_verdict:{decision:local.decision,risk_flags:local.risk_flags},
   rules:['严格忠于原始 A2A 事件，不虚构对话、时间、积分、地点','商定 / 答应 / 在路上 / 待确认不等于已送达 / 已完成 / 已结算','仅虚拟同学与虚拟积分，出现真实隐私或真实支付即拦截']},
  fallbackJudge:()=>local})
 const merged=result.model_source==='local-reasoning-engine'?result:mergeRemote(local,result)
 let rec={id:randomUUID(),at:now,target,
  digest:createHash('sha256').update(text).digest('hex').slice(0,16),excerpt:maskPrivate(text.replace(/\s+/g,' ').slice(0,120)),
  ok:true,decision:merged.decision,verdict_label:merged.verdict_label,confidence:merged.confidence,reasoning:merged.reasoning,
  evidence:merged.evidence,turning_points:local.turning_points,risk_flags:merged.risk_flags,risk_details:local.risk_details,
  suggested_action:merged.suggested_action,auto_executed:merged.auto_executed,needs_human_review:merged.needs_human_review,
  model_source:merged.model_source,fallback_used:Boolean(result.fallback_used),latency_ms:result.latency_ms,
  record_status:local.record_status,record_status_label:local.record_status_label,coverage:local.coverage,
  final_decision:merged.decision,final_label:merged.verdict_label,overridden:false,overrides:[]}
 if(input.override)rec=applyOverride(rec,input.override,now)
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
export function handler(store=disk(),book=ledger(store.dir)){
 const clients=new Set()
 let seq=0
 function broadcast(event,data){
  seq++
  const payload=`id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for(const client of clients){
   if(client.res.writableEnded||client.res.destroyed){clients.delete(client);continue}
   client.res.write(payload)
  }
 }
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
   const exporting=path.includes('/export')||path.endsWith('.svg')
   const hasBody=Number(req.headers['content-length'])>0||req.headers['transfer-encoding']
   requireValid(!exporting||(!req.url.includes('?')&&!hasBody&&method==='GET'),403,notice+'。禁止商用授权、商业用途及去水印。')
   if(method==='GET'&&assets.has(path))return send(200,...assets.get(path))
   if(path==='/api/health'&&method==='GET')return send(200,{ok:true,service:'tuntun-diary',aiSocket:Boolean(process.env.SAIG_AI_SOCKET),
    aiWorkReady:isWorkAiAvailable(),
    aiMode:process.env.SAIG_AI_OFFLINE==='1'?'offline':process.env.SAIG_AI_SOCKET?'socket':'local',judge:'./api/ai/judge',
    verdicts:Object.keys(verdicts),judgements:book.list().length,diaries:store.state.diaries.length,sseClients:clients.size,notice,ai})
   if(path==='/api/lan'&&method==='GET'){
    const port=req.socket?.localPort||Number(process.env.PORT||8816)
    return send(200,{urls:lanUrls(port),local:'http://127.0.0.1:'+port})
   }
   if(path==='/api/events'&&method==='GET'){
    const roleParam=new URLSearchParams(req.url.split('?')[1]??'').get('role')
    const actor=roleParam==='peer'?'peer':'owner'
    res.writeHead(200,{
     'Content-Type':'text/event-stream; charset=utf-8',
     'Cache-Control':'no-store',
     Connection:'keep-alive',
     'X-Accel-Buffering':'no'
    })
    const client={res,role:actor}
    clients.add(client)
    res.write('retry: 1500\n')
    res.write(`id: ${seq}\nevent: hello\ndata: ${JSON.stringify({ok:true,role:actor,profile:{persona:store.state.persona,tune:store.state.tune??defaults},diaries:store.state.diaries.map(view),serverTime:Date.now()})}\n\n`)
    req.on('close',()=>clients.delete(client))
    res.on('close',()=>clients.delete(client))
    return
   }
   requireValid(path.startsWith('/api/'),404,'没有找到该资源')
   requireValid(method==='GET'||!req.url.includes('?'),400)
   const actorRole=String(req.headers['x-actor-role']||'').trim().toLowerCase()
   requireValid(!actorRole||['owner','peer','dual'].includes(actorRole),403,'不支持的操作角色')
   if(actorRole==='peer'&&method!=='GET'){
    if(/^\/api\/diaries\/[a-z0-9-]+\/decision$/.test(path))requireValid(false,403,'仅发单人小禾可拍板决定，互助伙伴不可代为拍板')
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
   if(path==='/api/diaries/compose'&&method==='POST'){
    const composed=await composeDiarySmart(store,input)
    return send(200,composed)
   }
   if(path==='/api/ai/judge'&&method==='POST'){
    const rec=await aiJudge(store,book,input)
    if(rec.target.diaryId)broadcast('judge',{diaryId:rec.target.diaryId,judgement:rec})
    return send(200,rec)
   }
   if(path==='/api/ai/judge/override'&&method==='POST'){
    const rec=overrideJudge(book,input)
    if(rec.target.diaryId)broadcast('judge',{diaryId:rec.target.diaryId,judgement:rec})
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
    requireValid(d.decision,409,'请先拍板')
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
   let data=operate(store,method,path.slice(5),input)
   if(method!=='GET'&&isWorkAiAvailable()&&data?.id&&(path==='/api/diaries'||/^\/api\/diaries\/[a-z0-9-]+(?:\/(?:decision|result))?$/.test(path))){
    const enriched=await enrichDiaryWithWorkAI(store,data.id)
    if(enriched)data=view(enriched)
   }
   if(method!=='GET'){
    if(path==='/api/profile')broadcast('state',{kind:'profile',profile:data,diaries:store.state.diaries.map(view)})
    else if(path==='/api/reset')broadcast('state',{kind:'reset',profile:{persona:store.state.persona,tune:store.state.tune??defaults},diaries:store.state.diaries.map(view)})
    else if(path==='/api/diaries')broadcast('diary',{kind:'created',actor:actorRole||'owner',diary:data})
    else if(path.endsWith('/decision'))broadcast('diary',{kind:'decision',actor:actorRole||'owner',diary:data})
    else if(path.endsWith('/result'))broadcast('diary',{kind:'result',actor:actorRole||'owner',diary:data})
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
 createServer(handler()).listen(port,host,()=>console.log('豚豚日记 http://'+host+':'+port+' · AI '+(process.env.SAIG_AI_SOCKET?'socket':'本地推理引擎')))
}
