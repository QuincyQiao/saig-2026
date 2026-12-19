import { SqlState } from './sqlite-store.mjs';
import {readApiBody,parseJson,syntheticMetrics} from './lib/synthetic-input.mjs'
import {createHash,randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {join} from 'node:path'
import {size,encode,clusters,sampleRGB} from './vision/pixels.mjs'
import {defaults,analyze,validateRules,fields,check,inside,active} from './analysis.mjs'
import {runLiveSynth as runLiveSynth05} from './lib/live-synth.mjs'
import {judgeCrowdEvent} from './lib/ai-judge.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const binary=join(root,'vision/crowd')
const times={surge:'09:08',corner:'15:20',queue:'12:00',show:'19:30'}
const cache=new Map()
export function samples(key){
  check(Object.hasOwn(times,key))
  if(!cache.has(key)){
    const start=times[key].split(':').reduce((a,b)=>60*a+Number(b),0)*60
    cache.set(key,Array.from({length:13},(_,i)=>{
      const image='/samples/'+key+'/'+i+'.png'
      const boxes=clusters(sampleRGB(readFileSync(join(root,image))))
      return {time:new Date((start+i*30)*1000).toISOString().slice(11,19),image,boxes,engine:'在线模拟视觉引擎（合成样例）'}
    }))
  }
  return cache.get(key)
}
function native(rgb){
  return new Promise(resolve=>{
    if(!existsSync(binary))return resolve(null)
    const task=execFile(binary,[],{timeout:15000,maxBuffer:512000},(err,out)=>{
      if(err)return resolve(null)
      try {
        const {boxes}=JSON.parse(out)
        resolve(boxes.map(({cx,cy,w,h})=>({cx,cy,w,h})))
      } catch { resolve(null) }
    })
    task.stdin.on('error',()=>{})
    task.stdin.end(encode(rgb))
  })
}
export async function infer(rgb,run=native,countFrame=null){
  check(rgb.length===size,'仅接受 960 × 540 RGB 帧')
  let colored=clusters(rgb)
  if(run===native){
    // Only byte-identical sample drawings bypass inference on import.
    if(colored.length && Object.keys(times).some(key=>samples(key).some(f=>
      f.boxes.length===colored.length && sampleRGB(readFileSync(join(root,f.image))).equals(rgb))))
      return {boxes:colored,engine:'在线模拟视觉引擎（合成样例）'}
    // A photo may contain a few matching colors. Never count them if both models fail.
    colored=[]
    const local=await countFrame?.(rgb)
    if(local){
      check(local.boxes.length<=400,'人数超出单帧处理上限')
      return local
    }
  }
  const detected=await run(rgb)
  // Flat pixel-art characters are outside Vision's photo domain.
  if(colored.length && !detected?.length) return {boxes:colored,engine:'在线模拟视觉引擎（合成样例）'}
  check(detected!==null,'Vision 不可用，离线合成引擎仅支持合成样例图。请在宿主编译并验证 Vision。')
  check(detected.length<=400,'人数超出单帧处理上限')
  return {boxes:detected,engine:'Apple Vision'}
}
const mime={'/':'text/html; charset=utf-8','/app.js':'text/javascript; charset=utf-8','/style.css':'text/css; charset=utf-8','/ui-theme.js':'text/javascript; charset=utf-8','/ui-theme.css':'text/css; charset=utf-8','/live-synth.js':'text/javascript; charset=utf-8','/live-synth.css':'text/css; charset=utf-8'}
const actions=['人工复核确认','设为白名单常态','解除提示']
const sceneNames={surge:'沿江通道',corner:'街角广场',queue:'陶仙居门前',show:'街头演出区',upload:'现场图片 · 匿名示意'}
const octet='(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)'
const origin=new RegExp(`^(?:127\\.0\\.0\\.1|localhost|10\\.${octet}\\.${octet}\\.${octet}|172\\.(?:1[6-9]|2\\d|3[01])\\.${octet}\\.${octet}|192\\.168\\.${octet}\\.${octet}|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])\\.${octet}\\.${octet}|[a-zA-Z0-9-]+\\.local)(?::\\d{1,5})?$`)
export function application(dir=join(root,'data')){
  const file=new SqlState(join(dir,'state.json'))
  const loaded=file.read()??{rules:defaults,reviews:[],reports:[],overrides:[]}
  let state={rules:loaded.rules,reviews:loaded.reviews||[],reports:loaded.reports||[],overrides:loaded.overrides||[]}
  validateRules(state.rules)
  let uploads=[],busy=false,series=''
  const port=Number(process.env.BOARD_PORT)
  const canSync=key=>key!=='upload'&&Object.hasOwn(times,key)&&Number.isInteger(port)&&port>0&&port<=65535
  const sending=new Map()
  // 仅向明确配置的同机看板移交已复核的内置合成摘要，原始图片、笔记及坐标框留在本机。
  async function deliver(report){
    const {eventId,location,frameTime,type,reason,count}=report
    const payload={syntheticOnly:true,sourceOrder:'#05',categoryCode:'#05',
      sourceModule:'异常聚集识别',externalId:eventId,location,regionLabel:location,
      summary:frameTime+' · '+type+' · '+reason+'。参与分析 '+count+' 人，请人工核查。',
      confidenceHint:'上游已人工复核',sceneHint:'已生成巡查核实单，仅移交统计摘要'}
    try{
      const res=await fetch('http://127.0.0.1:'+port+'/api/alerts/ingest',{
        method:'POST',signal:AbortSignal.timeout(1100),redirect:'error',
        headers:{'content-type':'application/json','idempotency-key':eventId},body:JSON.stringify(payload)
      })
      if(!res.ok)return report
      const {ok,alert}=await res.json()
      if(ok!==true||alert?.categoryCode!=='#05'||alert.externalEventId!==eventId||
         !/^ALT-\d{8}-\d+$/.test(alert.id))return report
      const received={...report,boardAlertId:alert.id,receivedAt:new Date().toISOString(),status:'看板已接收摘要'}
      if(!state.reports.includes(report))return report
      commit(state.rules,state.reviews,state.reports.map(r=>r===report?received:r))
      return received
    }catch{return report}
  }
  function notify(report){
    if(!canSync(report.key)||report.boardAlertId)return report
    if(!sending.has(report.eventId)){
      sending.set(report.eventId,deliver(report).finally(()=>sending.delete(report.eventId)))
    }
    return sending.get(report.eventId)
  }
  function commit(rules,reviews=state.reviews,reports=state.reports,overrides=state.overrides){
    const next={rules:validateRules(rules),reviews:reviews.slice(-500),reports:reports.slice(-500),overrides:overrides.slice(-500)}
    try { file.write(next) }
    catch(error) { state=file.read(state); throw error }
    state=next
  }
  function frameStamp(key,index,rules){
    return createHash('sha256').update(JSON.stringify([key,index,rules])).digest('hex').slice(0,24)
  }
  function scene(key){
    const result=analyze(key,key==='upload'?uploads:samples(key),state.rules,key==='upload'?series:'')
    result.canSync=canSync(key)
    for(const event of result.events) {
      const decision=state.reviews.findLast(r=>r.id===event.id)
      if(decision)event.status=decision.action
      const report=state.reports.findLast(r=>r.eventId===event.id)
      if(report)event.report=report
    }
    return result
  }
  return async function handle(req,res){
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    const send=(obj,type='application/json; charset=utf-8',code=200)=>{
      res.writeHead(code,{'Content-Type':type})
      res.end(Buffer.isBuffer(obj)?obj:JSON.stringify(obj))
    }
    try{
      const host=req.headers.host
      check(typeof host==='string' && origin.test(host) && (!req.headers.origin||req.headers.origin==='http://'+host),'仅支持本机或私网局域网同源访问')
      check(!req.headers['sec-fetch-site']||['none','same-origin'].includes(req.headers['sec-fetch-site']))
      const path=req.method==='GET' && req.url.startsWith('/?') ? '/' : req.url
      const route=req.method+' '+path
      const frame=false /* no public image import */ && req.headers['content-type']==='application/octet-stream'
      const limit=frame?size:route==='POST /api/ai/override'?8192:
        ['/api/live-synth','/api/reviews','/api/reports','/api/rules'].includes(path)?16384:65536
      const bytes=(req.method==='POST'&&path.startsWith('/api/'))||route==='PUT /api/rules'
        ?await readApiBody(req,res,limit):null
      function json(){
        check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''),'需要 JSON')
        return parseJson(bytes)
      }
      if(req.method==='GET'){
        if(Object.hasOwn(mime,path))return send(readFileSync(join(root,'public',path==='/'?'index.html':path.slice(1))),mime[path])
        if(/^\/samples\/(surge|corner|queue|show)\/([0-9]|1[0-2])\.png$/.test(path))
          return send(readFileSync(join(root,path)),'image/png')
        if(path==='/api/health')return send({ok:true,service:'saig-05-crowd-gathering',offline:true,syntheticOnly:true,storage:'sqlite', aiSocket:Boolean(process.env.SAIG_AI_SOCKET),visionBinary:existsSync(binary),fallback:'在线模拟视觉引擎（合成样例）'})
        if(path==='/api/rules')return send(state.rules)
        if(path==='/api/reviews')return send(state.reviews)
        if(path==='/api/reports')return send(state.reports)
        if(path==='/api/ai/overrides')return send(state.overrides)
        if(/^\/api\/scenes\/(surge|corner|queue|show|upload)$/.test(path))return send(scene(path.split('/').at(-1)))
      }
      if(route==='PUT /api/rules'){
        const rules=json()
        commit(rules)
        return send(rules)
      }
      if(route==='POST /api/reviews'){
        const input=json(),{key,id,action}=input
        const white=action===actions[1]
        fields(input,white?'key id action zone':'key id action')
        check(actions.includes(action)&&typeof key==='string'&&typeof id==='string')
        const {events,frames}=scene(key),event=events.find(e=>e.id===id)
        check(event&&event.status==='聚集提示 · 待人工复核','该提示已处理或已变化')
        let rules=state.rules
        if(white){
          rules=validateRules({enabled:true,zones:[...rules.zones,input.zone]})
          const f=frames[event.index]
          check(active(input.zone,f.time)&&f.boxes.some(b=>!b.muted&&inside(b,input.zone.points)),'区域与时段须覆盖提示中的人群')
          const muted=analyze(key,key==='upload'?uploads:samples(key),rules)
          check(!muted.events.some(e=>e.type===event.type&&e.index===event.index),'静默后仍触发提示，请调整区域')
        }
        const record={id,key,action,at:new Date().toISOString()}
        commit(rules,[...state.reviews,record])
        return send(record)
      }
      if(route==='POST /api/reports'){
        const input=json(),{key,id}=input
        fields(input,Object.hasOwn(input,'note')?'key id note':'key id')
        check(typeof key==='string'&&typeof id==='string')
        if(Object.hasOwn(input,'note'))check(typeof input.note==='string'&&input.note.length<=200)
        const {events,frames}=scene(key),event=events.find(e=>e.id===id)
        check(event&&event.status==='人工复核确认','请先完成人工复核确认后再上报')
        const existing=state.reports.findLast(r=>r.eventId===id)
        if(existing)return send(await notify(existing))
        const shot=frames[event.index]
        const report={
          reportId:'XJ05-'+event.id.slice(0,8).toUpperCase(),
          targetBoard:'#10 统一预警看板',
          categoryCode:'#05',
          categoryName:'异常聚集识别',
          key,
          location:sceneNames[key]||key,
          eventId:event.id,
          type:event.type,
          reason:event.reason,
          frameTime:shot.time,
          totalBoxes:shot.boxes.length,
          mutedCount:shot.boxes.length-shot.count,
          count:shot.count,
          density:shot.density,
          duration:shot.duration,
          engine:shot.engine,
          reviewStatus:event.status,
          note:typeof input.note==='string'?input.note.trim():'',
          compliance:'仅含匿名人体框统计 · 无身份与人脸信息 · 人工复核确认后生成',
          status:'本机已归档，等待移交',
          createdAt:new Date().toISOString()
        }
        commit(state.rules,state.reviews,[...state.reports,report])
        return send(await notify(report))
      }
      if(route==='POST /api/ai/judge'){
        const payload=json()
        check(payload && typeof payload==='object' && !Array.isArray(payload))
        const {key='surge',eventId,frameIndex,...data}=payload
        check(typeof key==='string' && Object.hasOwn(times,key),'仅支持内置合成场景')
        check(eventId==null || (typeof eventId==='string' && /^[a-f0-9]{24}$/.test(eventId)))
        syntheticMetrics(data,['count','total','density','duration','group']) // 入参只校验，统计量从当前帧复算
        const sc=scene(key)
        const limit=frameIndex??sc.frames.length-1
        check(Number.isInteger(limit)&&limit>=0&&limit<sc.frames.length,'选定画面已变化，请重新选择')
        const available=sc.events.filter(e=>e.index<=limit)
        const ev=eventId?available.find(e=>e.id===eventId):frameIndex==null?available[0]:available.find(e=>e.index===limit)
        check(!eventId||ev,'提示已变化，请重新核对')
        const index=ev?.index??limit
        const rules=state.rules,stamp=frameStamp(key,index,rules)
        const verdict=await judgeCrowdEvent({place:sceneNames[key],event:ev||null,frames:sc.frames.slice(0,index+1),rules})
        check(stamp===frameStamp(key,index,state.rules),'规则已更新，请重新核对')
        const alternative=analyze(key,samples(key).slice(0,index+1),{...rules,enabled:!rules.enabled})
        const counterfactual={
          enabled:!rules.enabled, count:alternative.frames[index].count,
          actualEvents:sc.events.filter(e=>e.index<=index).length,
          events:alternative.events.map(e=>({type:e.type,time:alternative.frames[e.index].time}))
        }
        const lastOverride=state.overrides.findLast(o=>o.key===key && (ev?o.eventId===ev.id && (!o.stamp||o.stamp===stamp):!o.eventId&&o.stamp===stamp))
        return send({...verdict,syntheticOnly:true,key,eventId:ev?.id||null,stamp,frameIndex:index,counterfactual,override:lastOverride||null})
      }
      if(route==='POST /api/ai/override'){
        const payload=json()
        const {key,eventId,frameIndex,stamp}=payload
        check(typeof key==='string'&&Object.hasOwn(times,key),'请先选择合成场景')
        const sc=scene(key)
        const event=eventId?sc.events.find(e=>e.id===eventId):null
        const index=event?.index??frameIndex
        check((eventId==null||event)&&Number.isInteger(index)&&index>=0&&index<sc.frames.length,'提示已变化，请重新核对')
        const currentStamp=frameStamp(key,index,state.rules)
        check((event && stamp==null&&frameIndex==null) || (stamp===currentStamp && index===frameIndex),'画面或规则已变化，请重新预检')
        const decision=typeof payload.decision==='string'?payload.decision.trim().slice(0,48):''
        const reason=typeof payload.reason==='string'?payload.reason.trim().slice(0,200):''
        check(decision.length>=2&&reason.length>=2,'请填写人工覆写结论与依据')
        const record={
          id:'OV05-'+randomUUID().slice(0,8).toUpperCase(),
          key,
          eventId:event?.id||null,frameIndex:index,stamp:currentStamp,
          decision,
          reason,
          operator:typeof payload.operator==='string'&&payload.operator.trim()?payload.operator.trim().slice(0,24):'值班员A',
          at:new Date().toISOString()
        }
        commit(state.rules,state.reviews,state.reports,[...state.overrides,record])
        return send({ok:true,override:record})
      }
      if(route==='POST /api/live-synth'){
        const payload=json()
        return send(runLiveSynth05(payload,state.rules))
      }
      return send({error:'无此接口'},undefined,404)
    }catch(error){return send({error:error.status?error.message:'本机处理失败'},undefined,error.status||500)}
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||8805)
  const research=!process.env.SAIG_AI_SOCKET && (process.argv.includes('--research') || process.env.T01_RESEARCH==='1')
  if(research){process.env.T01_RESEARCH='1';process.env.HOST='127.0.0.1'}
  const host=process.env.HOST||'0.0.0.0'
  createServer(application()).listen(port,host,()=>console.log('平安街区 http://'+(host==='0.0.0.0'?'127.0.0.1':host)+':'+port))
}
