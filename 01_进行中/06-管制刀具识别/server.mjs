import { SqlLog } from './sqlite-store.mjs';
import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {analyze,DEFAULT,NOTICE} from './lib/blade-fallback.mjs'
import {runLiveSynth as runLiveSynth06} from './lib/live-synth.mjs'
import {
  createDispatchStore,
  isAllowedHost,
  listLanUrls,
  pointForSample,
  pushToBoard10
} from './lib/patrol-store.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const samples=JSON.parse(readFileSync(join(root,'samples/index.json'))).map(({id,label,group})=>({id,label,group,point:pointForSample(id)}))
const assets=new Map([
  ['/',['public/index.html','text/html']],
  ['/index.html',['public/index.html','text/html']],
  ['/app.js',['public/app.js','text/javascript']],
  ['/style.css',['public/style.css','text/css']],
  ['/ui-theme.js',['public/ui-theme.js','text/javascript']],
  ['/ui-theme.css',['public/ui-theme.css','text/css']],
  ['/patrol.html',['public/patrol.html','text/html']],
  ['/patrol.js',['public/patrol.js','text/javascript']],
  ['/patrol.css',['public/patrol.css','text/css']],
  ['/split.html',['public/split.html','text/html']],
  ['/split.js',['public/split.js','text/javascript']],
  ['/split.css',['public/split.css','text/css']],
  ['/qr.js',['public/qr.js','text/javascript']],
  ['/live-synth.js',['public/live-synth.js','text/javascript']],
  ['/live-synth.css',['public/live-synth.css','text/css']]
])
for(const {id} of samples) assets.set('/samples/'+id+'.png',['samples/'+id+'.png','image/png'])
const verbs=['check','false','clear']
export function port(env=process.env){
  const p=Number(env.PORT??8806)
  if(!Number.isInteger(p)||p<1||p>65535)throw Error('PORT 超出范围')
  return p
}
async function body(req,max,tooLargeStatus=413){
  const cl=Number(req.headers['content-length'])
  if(Number.isFinite(cl)&&cl>max){
    req.resume()
    throw Object.assign(Error(max<=16384?'请求体超过 16KB 上限':'请求体过大'),{status:tooLargeStatus})
  }
  const chunks=[]
  let size=0
  for await(const chunk of req){
    if((size+=chunk.length)>max)throw Object.assign(Error(max<=16384?'请求体超过 16KB 上限':'请求体过大'),{status:tooLargeStatus})
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
export function application(dir=join(root,'data')){
  const ledger=new SqlLog(join(dir,'reviews.jsonl'))
  const history=ledger.read().map(({ref,decision,confidence,threshold,time})=>{
    if(!/^(s\d\d|upload-[0-9a-f-]{36})$/.test(ref)||!verbs.includes(decision)||![confidence,threshold,time].every(Number.isInteger))throw Error('复核记录格式异常')
    return {ref,decision,confidence,threshold,time}
  })
  const cache=new Map(),issued=new Map()
  const dispatches=createDispatchStore(dir,()=>ledger.guard(history.length))
  const ensureSample=ref=>{
    if(!cache.has(ref)&&samples.some(s=>s.id===ref)){
      const result=analyze(readFileSync(join(root,'samples',ref+'.png')))
      cache.set(ref,{ref,...result})
      issued.set(ref,result.confidence)
    }
    return cache.get(ref)
  }
  const boardPayload=(eventType,info)=>{
    const meta=samples.find(s=>s.id===info.ref)
    if(!meta||!info.id)return null
    return {
      syntheticOnly:true, sourceOrder:'#06', sourceModule:'疑似器物核查', categoryCode:'#06',
      externalId:info.id, eventType, pointName:meta.point||pointForSample(info.ref),
      severity:info.confidence>=85?'high':'medium', confidence:info.confidence,
      summary:`疑似刀具轮廓，检测参考值 ${info.confidence}%，提示线 ${info.threshold}%。请结合局部画面排除伞柄等相似物。`
    }
  }
  return async function handle(req,res){
    const {method,url,headers}=req
    const reqUrl=new URL(url||'/','http://127.0.0.1/')
    const pathname=reqUrl.pathname
    const send=(status,value,type='application/json')=>{
      res.writeHead(status,{
        'Content-Type':type+(type==='image/png'?'':'; charset=utf-8'),
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
        'Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'
      })
      res.end(Buffer.isBuffer(value)?value:JSON.stringify(value))
    }
    const host=headers.host||''
    if(!isAllowedHost(host)||headers.origin&&headers.origin!=='http://'+host)
      return send(403,{error:'仅允许本机或局域网同源访问'})
    if (req.method === 'POST' && ['/api/ai/judge', '/api/upload', '/api/test'].includes(pathname)) {
      try {
        const raw = await readApiBody(req, res);
        if (pathname !== '/api/ai/judge') return send(404, { ok: false, error: '接口不存在' });
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
          throw Object.assign(new Error('仅接受 JSON'), { status: 415 });
        }
        const payload = parseJson(raw);
        const verdict = await judgeSynthetic(payload, '06', '疑似刀具提示', { bladeScore: ['轮廓评分', 0.7], aspectRatio: ['长宽比', 4], confidence: ['置信度', 0.75] });
        return send(200, verdict);
      } catch (err) {
        return send(err.status || 500, { ok: false, error: err.message });
      }
    }

    if(method==='GET'){
      if(pathname==='/'&&reqUrl.searchParams.has('patrol.html')){
        return send(200,readFileSync(join(root,'public/patrol.html')),'text/html')
      }
      if(assets.has(pathname)){
        const [path,type]=assets.get(pathname)
        return send(200,readFileSync(join(root,path)),type)
      }
      if(pathname==='/api/health'){
        const activePort=req.socket?.localPort||Number(host.match(/:(\d+)$/)?.[1])||port()
        const lanUrls=listLanUrls(activePort)
        const c=dispatches.counts()
        return send(200,{
          storage:'sqlite', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: true, ok:true,
          service:'SAIG-2026-06-Blade-Review',
          mode:'100%-local-offline',
          port:activePort,
          lanUrls,
          lanUrl:lanUrls[0]||('http://127.0.0.1:'+activePort+'/'),
          dispatchCount:c.total,
          activeDispatchCount:c.active,
          notice:NOTICE
        })
      }
      if(pathname==='/api/set')return send(200,{samples,notice:NOTICE,threshold:DEFAULT,history})
      if(pathname==='/api/dispatches'||pathname==='/api/dispatch'){
        const items=dispatches.list()
        return send(200,{ok:true,dispatches:items,activeCount:dispatches.counts().active,serverTime:Date.now()})
      }
      const ref=pathname.match(/^\/api\/sample\/(s\d{2})$/)?.[1]
      if(ref && samples.some(s=>s.id===ref)){
        return send(200,ensureSample(ref))
      }
    }
    if(method==='POST'&&pathname==='/api/live-synth'){
      try{
        if(!String(headers['content-type']||'').startsWith('application/json'))return send(400,{ok:false,error:'需要 JSON 参数'})
        const raw=await body(req,16384,413)
        let payload={}
        if(raw.length){
          try{payload=JSON.parse(raw.toString('utf8'))}catch{return send(400,{ok:false,error:'JSON 格式错误'})}
        }
        return send(200,runLiveSynth06(payload))
      }catch(e){return send(e?.status||400,{ok:false,error:e?.message||'压测参数无效'})}
    }
    if(method==='POST'&&pathname==='/api/review'){
      let entry
      try{
        if(headers['content-type']!=='application/json')throw Error()
        const input=JSON.parse(await body(req,512))
        if(Object.keys(input).sort().join()!=='decision,ref,threshold')throw Error()
        const {ref,decision,threshold}=input,confidence=issued.get(ref)
        if(!Number.isInteger(threshold)||threshold<20||threshold>99||!issued.has(ref)||
           confidence<threshold||!verbs.includes(decision))throw Error()
        entry={ref,confidence,threshold,decision,time:Date.now()}
      }catch{return send(400,{error:'仅可复核本次服务已出具的提示'})}
      const prior=history.findLast(row=>row.ref===entry.ref)
      if(prior && prior.decision===entry.decision && prior.threshold===entry.threshold)return send(201,prior)
      if(dispatches.findLatestByRef(entry.ref)?.status==='dispatched')return send(409,{error:'已派发，请等待现场回传'})
      try{
        ledger.append(entry,[ledger.guard(history.length),dispatches.guard()])
       }catch(error){
        if(error.code==='STORE_CONFLICT')return send(409,{error:'复核或派单记录已更新，请重新核对'})
        return send(500,{error:'无法保存，请检查 data 目录权限'})}
      history.push(entry)
      return send(201,entry)
    }
    if(method==='POST'&&pathname==='/api/dispatch'){
      let input
      try{
        if(headers['content-type']!=='application/json')throw Error('bad-type')
        input=JSON.parse(await body(req,4500000))
      }catch{return send(400,{error:'派单请求格式错误'})}
      if(input?.auto===true||input?.humanConfirmed===false)return send(403,{error:'红线拦截：系统不自动派单核查，须值班席人工确认下发'})
      const ref=String(input?.ref||'')
      if(!/^(s\d\d|upload-[0-9a-f-]{36})$/.test(ref))return send(400,{error:'无效的目标编号'})
      const result=ref.startsWith('s')?ensureSample(ref):cache.get(ref)
      const threshold=input?.threshold===undefined?DEFAULT:Number(input.threshold)
      if(!result||!issued.has(ref)||!Number.isInteger(threshold)||threshold<20||threshold>99||result.confidence<threshold){
        return send(400,{error:'仅可下发达到当前阈值的已分析提示'})
      }
      const sampleMeta=samples.find(s=>s.id===ref)
      const review=history.findLast(x=>x.ref===ref)
      if(review&&review.decision!=='check')return send(409,{error:'该提示已被排除或解除，请先重新人工复核'})
      if(dispatches.findLatestByRef(ref)?.status==='dispatched')
        return send(409,{error:'该提示已派发，待一线核查回传'})
      let item
      try{
        item=dispatches.add({
          ref,
          label:sampleMeta?.label||'现场换图目标',
          group:sampleMeta?.group||'upload',
          point:input.point||sampleMeta?.point||pointForSample(ref),
          result,
          threshold,
          notice:NOTICE,
          note:input.note||'',
          operator:input.operator||'指挥席-01',
          sceneDataUrl:sampleMeta?null:input.sceneDataUrl||null
        })
       }catch(error){
        if(error.code==='STORE_CONFLICT')return send(409,{error:'复核或派单记录已更新，请重新核对'})
        return send(500,{error:'无法保存派单记录，请检查 data 目录权限'})}
      const board10=await pushToBoard10(boardPayload('dispatch_patrol',{
        ...item,
        status:'confirmed',
        statusText:'指挥席已确认下发街面安全核查',
        fieldStatus:'dispatched',
        fieldStatusText:item.statusText
      }))
      return send(201,{ok:true,dispatch:item,board10})
    }
    if(method==='POST'&&pathname==='/api/patrol-report'){
      let input
      try{
        if(headers['content-type']!=='application/json')throw Error('bad-type')
        input=JSON.parse(await body(req,16384))
      }catch{return send(400,{error:'核查回传请求格式错误'})}
      if(input?.auto===true)return send(403,{error:'红线拦截：须街面一线人员人工点击回传'})
      let dispatchId=String(input?.dispatchId||'')
      if(!dispatchId&&input?.ref){
        const found=dispatches.findLatestByRef(String(input.ref))
        if(found)dispatchId=found.id
      }
      if(!dispatchId)return send(404,{error:'请指定有效的下发核查单编号'})
      let outcomeRes
      try{
        outcomeRes=dispatches.addReport(dispatchId,{
          outcome:input?.outcome,
          note:input?.note,
          unit:input?.unit
        })
       }catch(error){
        if(error.code==='STORE_CONFLICT')return send(409,{error:'复核或派单记录已更新，请重新核对'})
        return send(500,{error:'无法保存核查回传，请检查 data 目录权限'})}
      if(outcomeRes.error)return send(outcomeRes.statusCode||400,{error:outcomeRes.error})
      const {dispatch,report}=outcomeRes
      const board10=await pushToBoard10(boardPayload('patrol_'+report.code,{
        ...dispatch,
        status:report.code==='false_alarm'?'false_positive':'resolved',
        statusText:dispatch.statusText,
        fieldStatus:dispatch.status,
        fieldStatusText:dispatch.statusText
      }))
      return send(200,{ok:true,dispatch,report,board10})
    }
    send(404,{error:'没有该资源'})
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const p=process.env.PORT==='0'?0:port()
  const bindHost=process.env.HOST==='127.0.0.1'?'127.0.0.1':(process.env.HOST||'0.0.0.0')
  if(bindHost==='127.0.0.1')createServer(application()).listen(p,'127.0.0.1',()=>console.log('平安街区 · http://127.0.0.1:'+p+'/'))
  else createServer(application()).listen(p,bindHost,()=>console.log('平安街区 · http://127.0.0.1:'+p+'/'))
}
