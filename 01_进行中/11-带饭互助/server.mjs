import { stateFiles, writeTogether } from './sqlite-store.mjs';
import {judgeWithAI} from './ai-judge-client.mjs'
import {delivery} from './delivery.mjs'
import {createDispatch} from './dispatch.mjs'
import http from 'node:http'
import {authorize,preferences,startTalk,desk,protect,visibleMessages} from './negotiation.mjs'
import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,realpathSync,existsSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,basename,dirname} from 'node:path'
import {check,parseTask,fields,students,comments,halls,meals,notes,buildings,points,ruleLimits} from './campus.mjs'
import {fresh,transition,migrate,closeOut,record,stats,terminal} from './order.mjs'
import {schema,validate,report} from './protocol.mjs'

const HISTORY_LIMIT=100
const CSP="manifest-src 'self'; worker-src 'self'; default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
const assets=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/style.css',['style.css','text/css']],['/app.js',['app.js','text/javascript']],['/demo-autoplay.js',['demo-autoplay.js','text/javascript']],['/demo-autoplay.css',['demo-autoplay.css','text/css']]])
for(const size of [192,512])assets.set('/tuntun-'+size+'.png',['tuntun-'+size+'.png','image/png'])
assets.set('/app-manifest.json',['app-manifest.json','application/manifest+json'])
assets.set('/notify.js',['notify.js','text/javascript'])
assets.set('/qr.js',['qr.js','text/javascript'])
assets.set('/ui-theme.js',['ui-theme.js','text/javascript'])
assets.set('/ui-theme.css',['ui-theme.css','text/css'])
for(const img of ['campus-canteen.webp','campus-library.webp','campus-delivery.webp','tuntun-mascot-3d.webp','dish-hot-dry.webp'])assets.set('/img/'+img,['img/'+img,'image/webp'])
const posts=['/api/open','/api/refresh-invites','/api/conditions','/api/ai/judge','/api/pair','/api/join','/api/screen','/api/send','/api/parse-task','/api/action','/api/reset','/api/preview','/api/validate','/api/student-rule']

// 只取 pathname，查询串与锚点一律忽略；兼容未剥离前缀的子路径反向代理（如 /saig26/run/11/~room/）。
export function route(url,base=process.env.BASE_PATH||'') {
  let path
  try{path=new URL(url,'http://127.0.0.1').pathname}catch{return null}
  if(base&&path.startsWith(base.replace(/\/$/,''))) path=path.slice(base.replace(/\/$/,'').length)||'/'
  path=path.replace(/^\/saig26\/run\/11(?:\/~[\w-]+)?(?=\/|$)/,'')||'/'
  const tail=path.match(/(\/api\/(?:ai\/judge|[\w.-]+)|\/(?:index\.html|notify\.js|app-manifest\.json|tuntun-(?:192|512)\.png|qr\.js|style\.css|app\.js|ui-theme\.(?:js|css)|demo-autoplay\.(?:js|css)))$/)
  if(tail) return tail[1]
  return path.endsWith('/')?'/':path
}
// 跨站防护：无 Origin（同源导航、curl）放行；有 Origin 时须与 Host 或反代转发的 X-Forwarded-Host 一致。
function sameOrigin(req) {
  const origin=req.headers.origin
  if(!origin) return true
  if(req.headers['sec-fetch-site']==='same-origin') return true
  let host
  try{host=new URL(origin).host}catch{return false}
  const allowed=[req.headers.host,...String(req.headers['x-forwarded-host']||'').split(',').map(x=>x.trim())].filter(Boolean)
  return allowed.includes(host)
}

export function createApp(directory=fileURLToPath(new URL('./data/',import.meta.url)),clock,transport,{requireDevice=false}={}) {
  mkdirSync(directory,{recursive:true})
  const file=join(directory,'order.json'),historyFile=join(directory,'history.json')
  const controllerFile=join(directory,'controller.json')
  const table=stateFiles()
  let controller=table(controllerFile).read()?.digest??null
  const deviceDigest=req=>{
    const v=req.headers['x-room-key']
    return typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)?createHash('sha256').update(v).digest('hex'):null
  }
  const validFor=()=> (clock?.()??Date.now())+600000
  const recovered=[]
  const write=(target,data)=>table(target).write(data)
  // 只隔离损坏的旧文件。已有数据库异常时停止写入，保留原始证据。
  function load(target,parse,fallback){
    const doc=table(target)
    let raw
    try{raw=doc.read()}catch(e){
      if(!(e instanceof SyntaxError)||doc.revision||!existsSync(target))throw e
      const aside=target+'.corrupt-'+Date.now()
      renameSync(target,aside)
      recovered.push(basename(aside))
    }
    return raw===undefined?fallback():parse(raw)
  }
  let coordinator
  function save(next){
    const result=write(file,next)
    if(next.stage==='negotiating'&&next.mandate)queueMicrotask(()=>coordinator?.wake())
    return result
  }
  let state=load(file,data=>{
    check(data&&typeof data==='object'&&Array.isArray(data.messages))
    data.messages.forEach(validate)
    return migrate(data)
  },()=>save(fresh()))
  let history=load(historyFile,data=>{
    check(Array.isArray(data?.records))
    return data.records
  },()=>[])
  function closeOrder(next,entry,clear=false){
    const freshEntry=entry&&!history.some(r=>r.trace===entry.trace)
    if(!freshEntry&&!clear)return save(next)
    const records=freshEntry?[entry,...history].slice(0,HISTORY_LIMIT):history
    const changes=[[table(file),next],[table(historyFile),{version:1,records:clear?[]:records}]]
    if(clear&&records.length){
      const archive=table(join(directory,'history.bak.json'))
      archive.read()
      changes.push([archive,{version:1,records}])
    }
    writeTogether(changes)
    history=clear?[]:records
    return next
  }
  // 兼容旧版在写完状态、归档前意外中断的互助单。
  if(terminal.includes(state.stage)&&!history.some(r=>r.trace===state.trace))closeOrder(state,record(state))
  function who(key){
    if(!state.pair)return 'demo'
    return key&&Object.keys(state.pair.keys).find(role=>key===state.pair.keys[role])||'guest'
  }
  const newPair=()=>({
    keys:{board:randomUUID()},tickets:{requester:randomUUID(),helper:randomUUID()},expires:validFor(),epoch:0
  })
  function view(requesterKey,key){
    const {privateKey,pair,ranking,demoConditions,...shared}=state,role=who(key)
    if(role==='guest')return {stage:'locked',role}
    if(pair){
      shared.role=role
      shared.epoch=pair.epoch
      shared.joined={requester:!!pair.keys.requester,helper:!!pair.keys.helper}
      if(role==='board')shared.tickets=pair.tickets

    }
    const own=pair?role==='requester':privateKey&&requesterKey===privateKey
    if(state.task&&!state.route&&!own){
      const {pickup,destination,...redacted}=state.task
      shared.task=redacted
    }
    if(state.stage==='settle'&&state.handoff)shared.canReceive=!!own
    if(state.stage==='matching'&&state.handoff)shared.suggestion=suggest(state)
    if(role==='helper'){
      shared.messages=[] // 手机只看到当前邀请，不下发其他候选的问答或旧路线。
      shared.matches=shared.matches.filter(m=>m.id===(state.helper||shared.suggestion?.id))
      delete shared.rules
    }
    if(role==='helper')shared.conditions=pair.conditions
    if(role==='demo')shared.conditions=demoConditions
    return protect(shared,role)
  }
  function propose(text,handoff,revision){
    const draft=transition(state,'/api/parse-task',{text,revision})
    return transition(draft,'/api/action',{action:'dispatch',handoff,revision:draft.revision})
  }
  function eligible(order,p){
    const m=order.matches.find(m=>m.id===p?.id)
    return m?.pass&&!m.declined&&Number.isInteger(p.units)&&p.units>=order.rules[m.id].min&&p.units<=order.task.budget&&
      (order.handoff==='budget'||p.units===order.task.budget)&&typeof p.arrival==='string'&&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(p.arrival)&&p.arrival>=m.earliest&&p.arrival<=order.task.deadline
  }
  function suggest(order,ready=()=>true){
    const top=order.ranking?.find(p=>eligible(order,p)&&ready(p.id))
    if(top)return {...top,source:'DeepSeek'}
    const credit=id=>students.find(p=>p.id===id).credit
    const m=order.matches.filter(m=>m.pass&&!m.declined&&ready(m.id)).sort((a,b)=>a.meters-b.meters||credit(b.id)-credit(a.id)||a.earliest.localeCompare(b.earliest))[0]
    return m?{id:m.id,arrival:order.task.deadline,units:order.handoff==='budget'?order.rules[m.id].min:order.task.budget,source:'本地规则'}:null
  }
  function allowDevice(path,body,role){
    if(role==='demo')return
    if(path==='/api/reset'){
      check(!body.clearHistory&&((role==='board'&&state.stage==='idle')||
        (role==='requester'&&state.stage==='review')||
        (['requester','board'].includes(role)&&terminal.includes(state.stage))),'仅可在联动开始前或订单结束后退出')
      return
    }
    if(path==='/api/screen'||path==='/api/send'){
      check(role==='requester','请由发单人发单')
      return
    }
    if(path==='/api/conditions'){check(role==='helper','请由接单本人设置条件');return}
    check(path==='/api/action'&&['requester','helper'].includes(role),'当前设备不可执行该操作')
    const actions=role==='requester'?['rematch','cancel','confirm','review']:['accept','decline','withdraw','picked','delivered','review']
    check([...actions,'pause','undo','approve'].includes(body.action)&&(!body.role||body.role===role),'此操作属于另一方')
    if(['accept','decline'].includes(body.action)){
      const p=suggest(state)
      check(p&&p.id===body.id&&(body.action==='decline'||(p.units===body.units&&p.arrival===body.arrival)),'邀请已变更，请查看最新方案')
    }
  }
  const brief=({messages,...rest})=>rest
  const catalog={students:students.map(({building,...other})=>({...other,area:building.slice(0,2)})),comments,halls,meals,notes,points,ruleLimits,gardens:[...new Set(buildings.map(x=>x.slice(0,2)))]}
  function protocolLog(trace){
    const source=!trace||trace===state.trace?{kind:'current',trace:state.trace,stage:state.stage,messages:visibleMessages(state)}
      :(r=>r&&{kind:'history',trace:r.trace,stage:r.status,messages:r.messages})(history.find(r=>r.trace===trace))
    check(source,'未找到该追踪号的协议日志')
    const {audit,...summary}=report(source.messages,source.trace)
    return {format:'campus-mutual-aid.protocol-log',protocol_version:'1.0',exported_at:new Date().toISOString(),
      source:source.kind,trace_id:source.trace,stage:source.stage,schema:{title:schema.title,dialect:schema.$schema,endpoint:'api/schema'},
      report:summary,audit,messages:source.messages}
  }
  // 网关回收展示房间时，保留本题虚拟校园的订阅及签名密钥。演示和测试不共享存储。
  const room=dirname(directory)
  const liveDir=/^11-[0-9a-f]{12}-Campus11Live2026$/.test(basename(room))&&basename(dirname(room))==='rooms'?
    join(dirname(dirname(room)),'campus11'):directory
  mkdirSync(liveDir,{recursive:true,mode:0o700})
  const channel=liveDir!==directory?delivery(join(liveDir,'delivery.key')):null
  const liveFile=join(liveDir,'live.json')
  const live=createDispatch(liveFile,write,{suggest,eligible},clock,transport||channel?.transport,table(liveFile))
  function invite(s){
    if(!s.mandate||s.stage!=='matching')return
    const plan=suggest(s)
    if(!plan)return
    const prefs=s.pair?s.pair.conditions:s.demoConditions||{min:s.rules[plan.id].min,manual:false}
    startTalk(s,plan,prefs)
  }
  coordinator=desk(()=>[state],(prev,next)=>{if(prev===state)state=save(next)},clock)
  coordinator.wake()
  const server=http.createServer(async(req,res)=>{
    function send(status,data,type='application/json',extra={}){
      if(res.headersSent) return
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra})
      res.end(req.method==='HEAD'?undefined:type==='application/json'?JSON.stringify(data):data)
    }
    const url=new URL(req.url||'/','http://127.0.0.1')
    const path=route(req.url||'/')
    const key=req.headers['x-device-key'],owner=req.headers['x-requester-key']
    const present=()=>view(owner,key)
    const livePath=path?.match(/^\/api\/live-([a-z.-]+)$/)?.[1]
    const liveKey=req.headers['x-live-key']

    try{
      const guarded=requireDevice||Boolean(controller)
      // Personal campus sessions authenticate separately. The shared desktop
      // cannot assume a QR participant's identity once the desk is paired.
      if(guarded&&!livePath&&path?.startsWith('/api/')&&!['/api/open','/api/campus','/api/health','/api/schema','/api/protocol.md','/api/join'].includes(path)){
        if(!state.pair&&(!controller||controller!==deviceDigest(req)))return send(403,{error:'请使用发起互助的设备，或扫码加入'})
        if(state.pair&&who(key)==='guest'&&path!=='/api/state')return send(403,{error:'请由对应本人操作'})
      }
      if(req.method==='GET'||req.method==='HEAD'){
        if(livePath)return live.read(livePath,liveKey,url,res,send)
        if(assets.has(path)){
          const [name,type]=assets.get(path)
          const assetUrl=new URL('./public/'+name,import.meta.url)
          if(existsSync(assetUrl)){
            let bytes=readFileSync(assetUrl)
            if(type==='application/manifest+json'&&req.headers['x-forwarded-proto']!=='https'){
             bytes=JSON.stringify({...JSON.parse(bytes),id:'./',scope:'./',start_url:'./?mode=campus'})
            }
            return send(200,bytes,type)
          }
          return send(404,{error:'资源不存在'})
        }
        if(path==='/api/health')return send(200,{ok:true,storage:'sqlite',aiSocket:Boolean(process.env.SAIG_AI_SOCKET),protocol:'1.0',online:students.length+1,stage:state.stage,archived:history.length,recovered})
        if(path==='/api/state'){
          if(who(key)!=='guest'&&url.searchParams.get('since')===state.revision+':'+(state.pair?.epoch??0))return send(200,{unchanged:true})
          return send(200,present())
        }
        if(path==='/api/campus')return send(200,catalog)
        if(path==='/api/schema')return send(200,schema)
        if(path==='/api/protocol.md'){
          const content=readFileSync(new URL('./public/protocol.txt',import.meta.url))
          return send(200,content,'text/markdown',{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent('带饭互助消息协议.md')})
        }
        check(['demo','board','requester'].includes(who(key)),'本机不可查看历史或协议')
        if(path==='/api/history'){
          const status=url.searchParams.get('status')
          check(!status||['completed','cancelled'].includes(status),'status 仅支持 completed 或 cancelled')
          return send(200,{stats:stats(history),records:history.filter(r=>!status||r.status===status).map(brief)})
        }
        if(path==='/api/protocol-log.json'){
          const log=protocolLog(url.searchParams.get('trace'))
          return send(200,log,'application/json',{'Content-Disposition':`attachment; filename="a2a-protocol-log-${log.trace_id.slice(0,8)}.json"`})
        }
      }
      if(req.method!=='POST'||(!posts.includes(path)&&!livePath))
        return send(404,{error:'接口不存在'})
      check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'仅接受 JSON')
      check(sameOrigin(req),'禁止跨站操作')
      let size=0,chunks=[]
      for await(const chunk of req){
        size+=chunk.length
        check(size<=8192,'消息过长')
        chunks.push(chunk)
      }
      let body
      try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{check(false,'JSON 无效')}
      if(path==='/api/open'){
        fields(body,[])
        const digest=deviceDigest(req)
        if(!digest||controller&&controller!==digest||state.pair&&!controller&&who(key)!=='board')
          return send(403,{error:'此房间已被其他设备使用，请扫码接力。'})
        if(!controller)controller=write(controllerFile,{digest}).digest
        return send(200,{bound:true})
      }
      if(path==='/api/refresh-invites'){
        if(who(key)!=='board')return send(403,{error:'请在发起接力的设备上刷新邀请'})
        fields(body,['revision'])
        check(state.revision===body.revision&&!terminal.includes(state.stage),'当前状态无法刷新邀请')
        const pair=structuredClone(state.pair)
        for(const k of Object.keys(pair.tickets))pair.tickets[k]=randomUUID()
        pair.expires=validFor();pair.epoch++
        state=save({...state,pair})
        return send(200,present())
      }
      if(path==='/api/ai/judge'){
        check(body && typeof body==='object' && !Array.isArray(body))
        const text=body.input?.text ?? body.text ?? ''
        // 只传虚拟菜单解析后的字段，缺项时不传原文、不建单。
        let task,missing=[]
        try{task=parseTask(text)}catch(err){
          if(text && !err.missing)throw err
          missing=err.missing||['meal','pickup','destination','deadline','budget']
        }
        const verdict=await judgeWithAI({
          orderId:'11',scenario:'虚拟校园带饭互助单完整性检查',input:task||{missing},
          context:{virtualPointsOnly:true,previewOnly:true},
          fallbackJudge:()=>({
            decision:task?'READY_TO_CONFIRM':'NEED_DETAILS',
            verdict_label:task?'信息完整，待确认':'请补齐互助信息',
            confidence:(5-missing.length)/5,reasoning:task?'餐食、取送地点、时限和虚拟积分均符合规则。':'还缺 '+missing.length+' 项必要信息。',
            evidence:task?[task.meal,task.pickup,task.destination,task.deadline,task.budget+' 虚拟积分']:missing,
            risk_flags:task?[]:['incomplete_task'],suggested_action:task?'请确认后再发起互助。':'请补充餐食、食堂、楼栋、时间及虚拟积分。',
            needs_human_review:true,auto_executed:false
          })
        })
        if(verdict.fallback_reason)verdict.fallback_reason='判研服务不可用，已转本地研判'
        const fieldsFound=task?5:5-missing.length
        // 检查结果由本地可验证字段决定，模型只提供建议。
        return send(200,{...verdict,decision:task?'READY_TO_CONFIRM':'NEED_DETAILS',
          verdict_label:task?'信息完整，待确认':'请补齐互助信息',coverage:{found:fieldsFound,total:5},
          missing,auto_executed:false,needs_human_review:true})
      }
      if(livePath==='delivery'){
        check(channel&&body&&typeof body==='object')
        return channel.poll(req.headers['x-delivery-key'],body,res,send)
      }
      if(requireDevice&&(livePath==='practice'||livePath==='send'&&!body?.mandate))
        return send(403,{error:'请使用本人核对的互助单，取送和评价须本人操作'})
      if(livePath)return send(200,live.post(livePath,liveKey,body))
      if(path==='/api/preview'){fields(body,['text']);return send(200,parseTask(body.text))}
      if(path==='/api/validate')return send(200,{valid:validate(body)})
      if(path==='/api/pair'){
        fields(body,['revision'])
        check(!state.pair&&state.revision===body.revision&&(state.stage==='idle'||terminal.includes(state.stage)),'请先结束当前互助单')
        const pair=newPair()
        state=save({...fresh(state.rules),pair})
        return send(200,{...view(null,pair.keys.board),deviceKey:pair.keys.board})
      }
      if(path==='/api/join'){
        const presets=Object.hasOwn(body,'conditions')
        fields(body,presets?['ticket','conditions']:['ticket'])
        const prefs=presets?preferences(body.conditions):null
        const pair=structuredClone(state.pair)
        const role=pair&&Object.keys(pair.tickets).find(r=>pair.tickets[r]===body.ticket)
        if(guarded&&!(pair?.expires>(clock?.()??Date.now())))return send(403,{error:'邀请已过期，请在原设备刷新。'})
        check(role&&!terminal.includes(state.stage)&&who(key)==='guest','邀请已使用或结束，请使用原设备')
        const deviceKey=randomUUID()
        pair.keys[role]=deviceKey
        delete pair.tickets[role]
        pair.epoch++
        if(role==='helper'&&prefs)pair.conditions??=prefs
        const next={...structuredClone(state),pair}
        if(role==='helper')invite(next)
        state=save(next)
        return send(200,{...view(null,deviceKey),deviceKey})
      }
      const role=who(key)
      if(guarded&&['/api/parse-task','/api/practice'].includes(path))return send(403,{error:'请核对条件后再发单'})
      allowDevice(path,body,role)
      if(path==='/api/conditions'){
        fields(body,['revision','conditions'])
        check(['idle','matching'].includes(state.stage)&&state.revision===body.revision&&(!state.task||state.mandate),'仅可在接单前设置')
        const prefs=preferences(body.conditions)
        const updated=structuredClone(state)
        if(updated.pair){updated.pair.conditions=prefs;updated.pair.epoch++}
        else{updated.demoConditions=prefs;updated.revision=randomUUID()}
        invite(updated)
        state=save(updated)
        return send(200,present())
      }
      if(path==='/api/screen'){
        fields(body,['revision','text','handoff'])
        const proposed=propose(body.text,body.handoff,body.revision)
        return send(200,{task:proposed.task,matches:proposed.matches.filter(m=>m.pass)})
      }
      if(path==='/api/send'){
        const delegated=Object.hasOwn(body,'mandate')
        if(guarded&&!delegated)return send(403,{error:'需由本人核对并授权本单'})
        fields(body,['revision','text','handoff','mode','cloud','plans',...(delegated?['mandate']:[])])
        const fingerprint=createHash('sha256').update(JSON.stringify(body)).digest('hex')
        if(delegated&&state.mandate?.id&&state.mandate.id===body.mandate?.id){
          check(state.mandate.receipt===fingerprint,'同一请求不能更换内容')
          return send(200,{...view(state.privateKey,key),...(state.pair?{}:{requesterKey:state.privateKey})})
        }
        check(['self','demo'].includes(body.mode)&&typeof body.cloud==='boolean'&&Array.isArray(body.plans)&&body.plans.length<=24)
        const next=propose(body.text,body.handoff,body.revision)
        check(state.pair||body.mode==='demo','校园互助请使用自动派单入口')
        next.privateKey=randomUUID()
        next.cloud=body.cloud
        next.ranking=body.plans.filter(p=>eligible(next,p)).map(({id,units,arrival})=>({id,units,arrival}))
        if(delegated){
          authorize(next,body.mandate);next.mandate.receipt=fingerprint
          invite(next)
        }
        const deviceKey=next.pair?.keys.requester
        state=save(next)
        return send(200,{...view(next.privateKey,deviceKey),...(deviceKey?{deviceKey}:{requesterKey:next.privateKey})})
      }
      if(path==='/api/parse-task'&&body&&typeof body==='object'&&body.revision===undefined)body={revision:state.revision,...body}
      let clearHistory=false
      if(path==='/api/reset'&&body&&typeof body==='object'&&Object.hasOwn(body,'clearHistory')){
        ({clearHistory,...body}=body)
        check(clearHistory===true||clearHistory===false,'clearHistory 需为布尔值')
      }
      // 同步完成“校验 revision → 迁移 → 落盘”，并发请求中只有第一个能通过 revision 检查。
      if(!state.pair&&path==='/api/action'&&(
        (body?.action==='dispatch'&&Object.hasOwn(body,'handoff'))||
        (body?.action==='confirm'&&body.step==='settle'&&state.handoff)
      ))check(state.privateKey&&req.headers['x-requester-key']===state.privateKey,'须由本单发单方操作')
      if(state.mandate&&!state.pair)check(owner===state.privateKey,'请回到发单的原设备')
      if(state.mandate&&path==='/api/reset')check(terminal.includes(state.stage),'请先完成或撤销本次互助')
      const previous=state
      // 两人可能在同一版结算页同时评价。只合并本单另一方的首次评价。
      const rating=state.pair&&path==='/api/action'&&body.action==='review'&&state.stage==='review'
      if(rating&&!state.reviews[role]&&state.pair.reviewAt&&state.pair.reviewAt===body.revision)
        body.revision=state.revision
      const next=transition(state,path,body,clock?.()??Date.now())
      if(rating&&next.stage==='review')next.pair.reviewAt=state.revision
      if(path==='/api/parse-task'){
        next.privateKey=randomUUID()
        state=save(next)
        return send(200,{...view(state.privateKey),requesterKey:state.privateKey})
      }
      const closed=path==='/api/reset'?closeOut(previous,'重置演示时撤销'):null
      if(path==='/api/reset'&&!previous.pair&&previous.demoConditions)next.demoConditions=previous.demoConditions
      if(next.pair&&path==='/api/action'&&['decline','withdraw','rematch'].includes(body.action)){
        delete next.pair.keys.helper;delete next.pair.conditions
        next.pair.tickets.helper=randomUUID();next.pair.expires=validFor()
        next.pair.epoch++
      }
      if(path==='/api/action')invite(next)
      const entry=closed||(terminal.includes(next.stage)&&previous.stage!==next.stage?record(next):null)
      state=closeOrder(next,entry,clearHistory)
      send(200,present())
    }catch(e){
      if(e.code==='STORE_CONFLICT'){
        state=table(file).read()
        history=table(historyFile).read({records:[]}).records
        controller=table(controllerFile).read()?.digest??null
      }
      if(!e.status) console.error(e)
      send(e.status||500,{error:e.status?e.message:'服务暂不可用',...(e.missing?{missing:e.missing}:{})})
    }
  })
  server.on('close',coordinator.stop)
  server.on('close',live.stop)
  return server
}
if(process.argv[1]&&existsSync(process.argv[1])&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const port=Number(process.env.PORT??8811),host=process.env.HOST||'127.0.0.1'
  const server=createApp(process.env.DATA_DIR||undefined,undefined,undefined,{requireDevice:true})
  server.listen(port,host,()=>console.log('同学互助 http://'+host+':'+server.address().port+'/'))
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(()=>process.exit(0)))
}
