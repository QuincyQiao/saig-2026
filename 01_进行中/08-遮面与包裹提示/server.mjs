import { SqlState } from './sqlite-store.mjs';
import {createServer,request as httpRequest} from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {canReview,defaults,exact,limits,measure,newEvent,validWindows,windowAt} from './lib/rules.mjs'
import {infer} from './lib/vision-fallback.mjs'
import {runLiveSynth as runLiveSynth08} from './lib/live-synth.mjs'
import {judgeMaskParcel} from './lib/ai-judge.mjs'


const here=fileURLToPath(new URL('.',import.meta.url))
const assets={'/':'index.html','/app.mjs':'app.mjs','/view.mjs':'view.mjs','/style.css':'style.css','/ui-theme.js':'ui-theme.js','/ui-theme.css':'ui-theme.css','/live-synth.js':'live-synth.js','/live-synth.css':'live-synth.css'}
const types={html:'text/html; charset=utf-8',mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png'}
function isAllowedHost(host){
  if(typeof host!=='string'||!/^[^:]+(:\d{1,5})?$|^\[::1\](:\d{1,5})?$/.test(host))return false
  const h=host.replace(/:\d+$/,'').toLowerCase()
  if(h==='localhost'||h==='127.0.0.1'||h==='[::1]'||/^[a-z0-9-]+\.local$/.test(h))return true
  const m=h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if(!m)return false
  const o=m.slice(1).map(Number)
  if(o.some(n=>n>255))return false
  return o[0]===10||o[0]===127||(o[0]===192&&o[1]===168)||(o[0]===172&&o[1]>=16&&o[1]<=31)||(o[0]===100&&o[1]>=64&&o[1]<=127)
}
function pushLocalBoard(record){
  return new Promise(resolve=>{
    const boardPort=Number(process.env.BOARD_PORT||8810)
    if (!Number.isInteger(boardPort)||boardPort<1||boardPort>65535)return resolve({pushedToBoard:false})
    const data=Buffer.from(JSON.stringify({
      categoryCode:'#08',sourceModule:'遮面与包裹提示',syntheticOnly:true,
      externalId:record.event,regionLabel:record.place,location:record.place,
      summary:record.time+' · '+record.summary+'，值班人员已确认需进一步人工核查。',
      sceneHint:record.dispatchMode,confidenceHint:'上游人工核查记录'
    }))
    const req=httpRequest({
      hostname:'127.0.0.1',
      port:boardPort,
      path:'/api/alerts/ingest', signal:AbortSignal.timeout(1100),
      method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':data.length,Host:'127.0.0.1:'+boardPort}
    },res=>{
      const chunks=[]
      res.on('data',c=>chunks.push(c))
      res.on('end',()=>{
        try{
          const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
          resolve({pushedToBoard:res.statusCode>=200&&res.statusCode<300&&body.ok===true&&!!body.alert?.id&&body.alert.externalEventId===record.event,boardAlertId:body.alert?.id||null})
        }catch{resolve({pushedToBoard:false})}
      })
    })
    req.setTimeout(800,()=>{req.destroy();resolve({pushedToBoard:false})})
    req.on('error',()=>resolve({pushedToBoard:false}))
    req.end(data)
  })
}
async function input(req,max){
  const cl=Number(req.headers['content-length'])
  if(Number.isFinite(cl)&&cl>max)throw Object.assign(Error(max<=16384?'请求体超过 16KB 上限':'请求体过大'),{status:413})
  const chunks=[]
  let size=0
  for await(const part of req){
    if((size+=part.length)>max)throw Object.assign(Error(max<=16384?'请求体超过 16KB 上限':'请求体过大'),{status:413})
    chunks.push(part)
  }
  return Buffer.concat(chunks)
}
export function application(dir=join(here,'data'),analyzer=infer,pushBoard=pushLocalBoard){
  mkdirSync(dir,{recursive:true})
  const file=new SqlState(join(dir,'state.json'))
  const pending=new SqlState(join(dir,'board-sync.json'))
  const stored=file.read({})
  let state={...defaults,enabled:false,windows:validWindows(stored.windows)?stored.windows:defaults.windows,events:stored.events||[],overrides:Array.isArray(stored.overrides)?stored.overrides:[]}
  // 跨重启仅记内置样例序号与提示时刻。现场换图不留图片、指纹和目标框。
  const sampleEvents=stored.sampleEvents||{}
  const boardReceipts=stored.boardReceipts||{}
  const syncing=new Map()
  let version=randomUUID()
  function save(next){
    file.write({...next,sampleEvents,boardReceipts})
    state=next
  }
  if(stored.enabled!==false)save(state)
  const runs=new Map(),reported=new Map(),observed=new Map()
  const snapshot=()=>({...state,version,limits,boardReceipts,sampleIds:Object.values(sampleEvents)})
  const sampleSite=id=>id<=16?'东门廊下':id<=22||id>=53&&id<=55?'江畔巷口':id<=37||id>=56&&id<=64?'步行街中段':'沿江路口'
  const remember=(map,key,item)=>{map.set(key,item);if(map.size>256)map.delete(map.keys().next().value)}
  return async function handler(req,res){
    const {method,headers}=req
    const url=method==='GET' && req.url.startsWith('/?') ? '/' : req.url
    function send(code,value,mime='application/json; charset=utf-8'){
      res.writeHead(code,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; connect-src 'self'; img-src 'self' blob: data:; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'})
      res.end(Buffer.isBuffer(value)?value:JSON.stringify(value))
    }
    const bad=()=>send(400,{error:'请检查图片、抓拍时间或设置项'})
    const stale=()=>send(409,{error:'设置或复核状态已变化，请刷新后重试'})
    try{
      if(!isAllowedHost(headers.host)||headers.origin&&headers.origin!=='http://'+headers.host)return send(403,{error:'仅限本机或局域网同源访问'})
      if(method==='GET'){
        if(url==='/api/health')return send(200,{ok:true,service:'saig-08-mask-parcel',offline:true,storage:'sqlite', aiSocket:Boolean(process.env.SAIG_AI_SOCKET),enabled:state.enabled,windowsCount:state.windows.length,eventsCount:state.events.length})
        if(url==='/api/state')return send(200,snapshot())
        const path=Object.hasOwn(assets,url)?'public/'+assets[url]:/^\/samples\/(0[1-9]|[1-6]\d|7[0-3])\.png$/.test(url)?url.slice(1):null
        if(path)return send(200,readFileSync(join(here,path)),types[path.split('.').pop()])
      }
      if(method==='POST'&&url==='/api/frame'){
        const time=headers['x-time'],prev=headers['x-prev'],rev=headers['x-version']
        if(rev!==version)return stale()
        let processImage=analyzer
        const id=String(await input(req,8))
        if(!/^(0[1-9]|[1-6]\d|7[0-3])$/.test(id)||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time))return bad()
        const bytes=readFileSync(join(here,'samples',id+'.png'))
        if(rev!==version)return stale()
        const prior=runs.get(prev)
        if(prev&&!prior)return stale()
        runs.delete(prev)
        const slot=windowAt(state,time)
        if(slot<0)return send(200,{time,gate:state.enabled?'outside':'off',findings:[],marks:[],ms:0})
        const sample=headers['x-sample']
        const verified=!!sample && /^(0[1-9]|[1-6]\d|7[0-3])$/.test(sample)
          && bytes.equals(readFileSync(join(here,'samples',sample+'.png')))
        const result=await processImage(bytes)
        const {bodies,digest,engine,ms}=result
        if(rev!==version)return stale()
        let previous=prior
        if(result.observation || prior?.photo)previous=null
        const {memory,report}=measure(bodies,time,slot,digest,previous)
        if(result.observation){
          memory.photo=true
          report.observation=result.observation
        }
        const token=randomUUID()
        memory.verified=verified&&(!prior||prior.verified)
        runs.set(token,memory)
        if(runs.size>128)runs.delete(runs.keys().next().value)
        let event=null
        if(report.findings.length){
          const key=[time,digest,...report.findings].join('/')
          const sampleKey=memory.verified?[sample,time,...report.findings].join('/'):''
          event=state.events.find(e=>e.event===(memory.event||reported.get(key)||sampleEvents[sampleKey]))
          if(!event){
            event=newEvent(time,report.findings)
            if(sampleKey)sampleEvents[sampleKey]=event.event
            save({...state,events:[event,...state.events]})
          }
          memory.event=event.event
          remember(reported,key,event.event)
        }
        if(event)remember(observed,token,{...report,time,event:event.event,verifiedSynthetic:memory.verified})
        return send(200,{...report,time,gate:'inside',engine,ms,event,token})
      }
      if(method==='POST'&&url==='/api/ai/judge'){
        if(!String(headers['content-type']||'').startsWith('application/json'))return bad()
        const body=JSON.parse((await input(req,16384)).toString('utf8')||'{}')
        const keys=['enabled','gate','findings','duration','count','coverage','area','volume','time','event','token','version','syntheticOnly']
        if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(k=>!keys.includes(k))||
          (body.syntheticOnly!==undefined&&body.syntheticOnly!==true)||
          (body.enabled!==undefined&&typeof body.enabled!=='boolean')||
          (body.gate!==undefined&&!['inside','outside','off'].includes(body.gate))||
          (body.findings!==undefined&&(!Array.isArray(body.findings)||body.findings.length>2||body.findings.some(x=>!['stay','load'].includes(x))))||
          (body.time!==undefined&&(typeof body.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(body.time)))||
          ['duration','count','coverage','area','volume'].some(k=>body[k]!==undefined&&(!Number.isFinite(body[k])||body[k]<0||body[k]>({coverage:1,area:1,volume:100,count:1024,duration:86400})[k])))return bad()
        const epoch=version
        const measured=observed.get(body.token)
        if(body.event||body.token||body.version){
          if(body.version!==epoch||!measured||measured.event!==body.event||windowAt(state,measured.time)<0||
             !state.events.some(e=>e.event===measured.event))return stale()
        }
        // 原有独立数值试算只返回本地建议，不触发检测、外发或建单。
        const enabled=measured?state.enabled:body.enabled===true
        const gate=measured?'inside':!enabled?'off':!body.time||windowAt({...state,enabled},body.time)<0?'outside':body.gate||'inside'
        const verdict=await judgeMaskParcel(measured?{...measured,enabled,gate}:{...body,enabled,gate,verifiedSynthetic:false})
        if(epoch!==version)return stale()
        const lastOverride=body.event?state.overrides.find(o=>o.event===body.event)||null:null
        return send(200,{...verdict,source:measured?'observation':'simulation',
          time:measured?.time||body.time||null,started:measured?.started||null,override:lastOverride})
      }
      if(method==='POST'&&url==='/api/ai/override'){
        if(!String(headers['content-type']||'').startsWith('application/json'))return bad()
        const body=JSON.parse((await input(req,4096)).toString('utf8')||'{}')
        const decision=typeof body.decision==='string'?body.decision.trim().slice(0,48):''
        const reason=typeof body.reason==='string'?body.reason.trim().slice(0,200):''
        if(decision.length<2||reason.length<2||Object.keys(body).some(k=>!['event','decision','reason','version','token','status'].includes(k))||
          /[<>]|[a-z]{3,}|\d{7}/i.test(decision+reason)||
          (body.event!==undefined&&!state.events.some(e=>e.event===body.event)))return bad()
        if(body.event&&(!state.enabled||body.version!==version||observed.get(body.token)?.event!==body.event||
          state.events.find(e=>e.event===body.event)?.status!==body.status))return stale()
        const existing=state.overrides.find(o=>o.event===(body.event||null))
        if(existing&&existing.decision===decision&&existing.reason===reason)return send(200,{ok:true,override:existing})
        const record={
          id:'OV08-'+randomUUID().slice(0,8).toUpperCase(),
          event:typeof body.event==='string'?body.event.slice(0,64):null,
          decision,
          reason,
          at:Date.now()
        }
        save({...state,overrides:[record,...state.overrides].slice(0,200)})
        return send(200,{ok:true,override:record})
      }
      if(method==='POST'&&url==='/api/live-synth'){
        try{
          if(!String(headers['content-type']||'').startsWith('application/json'))return send(400,{ok:false,error:'需要 JSON 参数'})
          const raw=await input(req,16384)
          let body={}
          if(raw.length){
            try{body=JSON.parse(raw.toString('utf8'))}catch{return send(400,{ok:false,error:'JSON 格式错误'})}
          }
          return send(200,runLiveSynth08(body))
        }catch(e){return send(e?.status||400,{ok:false,error:e?.message||'压测参数无效'})}
      }
      if(method==='POST'&&url==='/api/sync-board'){
        if(headers['content-type']!=='application/json')return bad()
        const body=JSON.parse(await input(req,2048))
        if(body.version!==version)return stale()
        if(!exact(body,['event','version']))return bad()
        const e=state.events.find(item=>item.event===body.event)
        if(!e||e.status!=='confirm')return send(400,{error:'仅可同步已确认人工核查的关注记录'})
        const ref=Object.keys(sampleEvents).find(key=>sampleEvents[key]===e.event)
        if(!ref)return send(400,{error:'只有经核对的内置合成样例可以移交看板'})
        if(boardReceipts[e.event])return send(200,boardReceipts[e.event])
        const summary=e.findings.map(v=>v==='stay'?'全脸遮挡持续停留':'携带超大件包裹').join('、')
        const record={
          sourceOrder:'#08',
          place:sampleSite(Number(ref.split('/')[0])), 
          categoryCode:'#08',
          event:e.event,
          time:e.time,
          findings:e.findings,
          summary,
          reviewStatus:'已确认人工核查',
          dispatchMode:'仅人工关注同步，不自动派警、不定性',
          syncedAt:new Date().toISOString()
        }
        const existing=pending.read({records:[]})
        const records=[record,...(Array.isArray(existing.records)?existing.records.filter(r=>r.event!==record.event):[])].slice(0,50)
        pending.write({categoryCode:'#08',updatedAt:record.syncedAt,records},undefined,[file.guard()])
        if(!syncing.has(e.event)){
          const job=Promise.resolve().then(()=>pushBoard(record)).catch(()=>null).then(boardRes=>{
            const pushedToBoard=!!(boardRes?.pushedToBoard&&boardRes.boardAlertId)
            const result={ok:true,pushedToBoard,boardAlertId:pushedToBoard?boardRes.boardAlertId:null,
              boardUrl:'',message:pushedToBoard?'已同步关注记录至 #10 看板，仅供人工复核':'已保存本机同步单，看板尚未确认接收',record}
            if(pushedToBoard){
              boardReceipts[e.event]=result
              save(state)
            }
            return result
          }).finally(()=>syncing.delete(e.event))
          syncing.set(e.event,job)
        }
        return send(200,await syncing.get(e.event))
      }
      if(method==='POST'&&['/api/switch','/api/windows','/api/review'].includes(url)){
        if(headers['content-type']!=='application/json')return bad()
        const body=JSON.parse(await input(req,2048))
        if(body.version!==version)return stale()
        if(url==='/api/review'){
          if(!exact(body,['event','action','version']))return bad()
          const e=state.events.find(e=>e.event===body.event)
          if(!e||!canReview(e.status,body.action))return bad()
          if(syncing.has(e.event))return stale()
          const updated={...e,status:body.action,actions:[...e.actions,{action:body.action,at:Date.now()}]}
          save({...state,events:state.events.map(item=>item===e?updated:item)})
        }else{
          if(url==='/api/switch'){
            if(!exact(body,['enabled','version'])||typeof body.enabled!=='boolean')return bad()
            save({...state,enabled:body.enabled})
          }else{
            if(!exact(body,['windows','version'])||!validWindows(body.windows))return bad()
            save({...state,windows:body.windows})
          }
          version=randomUUID()
          runs.clear();observed.clear()
        }
        return send(200,snapshot())
      }
      send(404,{error:'路径不可用'})
    }catch{bad()}
  }
}
export function start(env=process.env,server=createServer(application())){
  const port=Number(env.PORT||8808)
  const host=env.HOST||'127.0.0.1'
  if(!Number.isInteger(port)||port<0||port>65535)throw Error('PORT 无效')
  return server.listen(port,host,()=>console.log('平安街区 · http://'+host+':'+port+'/'))
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))start()
