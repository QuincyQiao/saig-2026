import {createServer} from 'node:http'
import {readFileSync,realpathSync,existsSync,mkdirSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createEnterpriseKit} from './lib/enterprise-kit.mjs'
import {approvalGate,proof} from './lib/quote-proof.mjs'
import {networkInterfaces} from 'node:os'
import {pathToFileURL} from 'node:url'
import {audit,createReference,immutable,repair,snapshot,validateShape} from './lib/audit.mjs'
import {assist,modelReady} from './lib/model.mjs'
import {draftStore} from './lib/draft.mjs'
import {createAuditStore,judgeQuote,listJudgements,overrideJudgement} from './lib/judge.mjs'
import {createClientQuoteStore,publishClientQuote,respondClientQuote} from './lib/client-quotes.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url))
const base=immutable(JSON.parse(read('data/baseline.json')))
const assets=new Map([
  ['/',['public/index.html','text/html']],
  ['/index.html',['public/index.html','text/html']],
  ['/split',['public/split.html','text/html']],
  ['/split.html',['public/split.html','text/html']],
  ['/brand-logo.png',['public/brand-logo.png','image/png']],
  ...['style.css','ui-theme.js','ui-theme.css','quote.css','dialogue.css','dialogue.js','workbench.mjs','app.mjs','split.mjs','client-quote.mjs','demo-autoplay.css','demo-autoplay.js','agent-simple.css','agent-simple.js','qr.js','dual-shell.css']
    .map(name=>['/'+name,['public/'+name,name.endsWith('.css')?'text/css':'text/javascript']]),
  ...['calc','rmb','audit','csv','assistant'].map(name=>['/lib/'+name+'.mjs',['lib/'+name+'.mjs','text/javascript']])
])

const LOCAL_HOST_RE=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
const PROXY_HOST_RE=/^(?:[a-z0-9-]+\.)*example\.invalid(?::\d+)?$/i
const PROXY_ORIGIN_RE=/^https?:\/\/(?:[a-z0-9-]+\.)*example\.invalid(?::\d+)?$/i
const PROXY_PREFIX_RE=/^(?:\/saig26)?\/run\/27(?:\/~[^/]+)?(?=\/|$)/
const CLIENT_QUOTE_ROUTE_RE=/^\/quote\/([A-Za-z0-9_-]{3,48})\/?$/
const CLIENT_QUOTE_API_RE=/^\/api\/client-quotes\/([A-Za-z0-9_-]{3,48})$/
const CLIENT_QUOTE_RESPOND_RE=/^\/api\/client-quotes\/([A-Za-z0-9_-]{3,48})\/respond$/

export function isPrivateIPv4Host(host='') {
  const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d+)?$/.exec(String(host).trim())
  if(!m) return false
  const octets=m.slice(1,5).map(Number)
  if(octets.some(n=>!Number.isInteger(n)||n<0||n>255)) return false
  const [a,b]=octets
  if(a===10) return true
  if(a===172&&b>=16&&b<=31) return true
  if(a===192&&b===168) return true
  return false
}

export function pickLanIPv4(ifaces=networkInterfaces()) {
  const list=[]
  for(const [name,addrs] of Object.entries(ifaces||{})) {
    for(const addr of addrs||[]) {
      const fam=typeof addr.family==='number'?`IPv${addr.family}`:addr.family
      if(fam!=='IPv4'||addr.internal) continue
      const ip=String(addr.address||'')
      if(!ip||!isPrivateIPv4Host(ip)) continue
      let score=9
      if(ip.startsWith('192.168.')) score=1
      else if(ip.startsWith('10.')) score=2
      else if(/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score=3
      else if(/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) score=8
      if(/^(utun|tailscale|docker|veth|vmnet|bridge|llw|awdl)/i.test(name)) score+=4
      list.push({ip,score})
    }
  }
  list.sort((a,b)=>a.score-b.score)
  return list[0]?.ip||null
}

const QUOTE_ASSET_PREFIX_RE=/^\/quote(?:\/[A-Za-z0-9_-]{3,48})?(?=\/(?:brand-logo\.png|quote\.css|dialogue\.(?:js|css)|workbench\.mjs|style\.css|ui-theme\.(?:css|js)$|app\.mjs|split\.mjs|client-quote\.mjs|qr\.js|dual-shell\.css|agent-simple\.(?:css|js)|demo-autoplay\.(?:css|js)|lib\/(?:calc|rmb|audit|csv|assistant)\.mjs|api\/))/

function normalizeRoutePath(rawPath) {
  let clean=rawPath||'/'
  try {clean=decodeURIComponent(clean)} catch {return null}
  if(clean.includes('\0')||clean.includes('\\')) return null
  const stripped=clean.replace(PROXY_PREFIX_RE,'').replace(QUOTE_ASSET_PREFIX_RE,'')
  return stripped||'/'
}

function isAllowedOrigin(req,isProxy,base='') {
  const host=req.headers.host??''
  const hostOk=LOCAL_HOST_RE.test(host)||isPrivateIPv4Host(host)||(isProxy&&PROXY_HOST_RE.test(host))
  if(!hostOk) return false
  const origin=req.headers.origin
  if(!origin) return true
  if(origin==='http://'+host) return true
  // 无业务网关时也能由本机反代。只接受已知挂载点、转发主机和浏览器来源完全相同的请求。
  const peer=req.socket.remoteAddress
  const forwarded=String(req.headers['x-forwarded-host']||'').split(',')[0].trim()
  const proto=String(req.headers['x-forwarded-proto']||'http').split(',')[0].trim()
  const mount=String(req.headers['x-forwarded-prefix']||'').replace(/\/+$/,'')
  const known=mount&&((mount===base&&/^\/[\w./~-]+$/.test(base)&&!base.includes('..'))||
    /^(?:\/saig26)?\/run\/27(?:\/~[\w-]+)?$/.test(mount))
  if(known&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)&&
      (LOCAL_HOST_RE.test(forwarded)||isPrivateIPv4Host(forwarded)||PROXY_HOST_RE.test(forwarded))&&
      /^(http|https)$/.test(proto)&&origin===proto+'://'+forwarded)return true
  if(isPrivateIPv4Host(host)&&origin==='https://'+host) return true
  if(isProxy) {
    if(origin==='https://'+host) return true
    if(PROXY_ORIGIN_RE.test(origin)) return true
    if(String(req.headers['sec-fetch-site']||'').toLowerCase()==='same-origin') return true
  }
  return false
}

async function readJsonBody(req) {
  const chunks=[]
  let bytes=0
  for await(const chunk of req) {
    if((bytes+=chunk.length)>2097152) {
      const err=Error('文件超过 2 MB')
      err.status=413
      throw err
    }
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    const err=Error('请提交有效的 JSON')
    err.status=400
    throw err
  }
}

export function makeServer({env=process.env,provider,auditFile,clientQuotesFile,dataDir}={}) {
  const dir=dataDir||env.DATA_DIR||dirname(clientQuotesFile||env.SAIG_CLIENT_QUOTES_FILE||auditFile||env.SAIG_JUDGE_AUDIT_FILE||env.SAIG_QUOTE_FILE||fileURLToPath(new URL('data/baseline.json',import.meta.url)))
  if(env.DATA_DIR||dataDir||env.SAIG_DEMO_PORT){
    mkdirSync(dir,{recursive:true,mode:0o700})
    env={...env,SAIG_QUOTE_FILE:env.SAIG_QUOTE_FILE||join(dir,'draft.json')}
  }
  auditFile=auditFile||env.SAIG_JUDGE_AUDIT_FILE||join(dir,'judge-audit.json')
  clientQuotesFile=clientQuotesFile||env.SAIG_CLIENT_QUOTES_FILE||join(dir,'client-quotes.json')
  let kit
  const enterprise=()=>kit??=createEnterpriseKit({env,appId:'27',appTitle:'蜂鸟创意 · 物料报价',dataDir:dir,
    roles:['staff','client'],adminRoles:['staff'],port:8827,syntheticOnly:false})
  if(env.ENTERPRISE_LOCK==='1'||env.ENTERPRISE_ADMIN_PIN||env.ENTERPRISE_API_TOKEN||existsSync(join(dir,'enterprise.json')))enterprise()
  const approval=approvalGate(dir,env)
  const store=draftStore(env.SAIG_QUOTE_FILE,base.prices)
  const judgeStore=createAuditStore({auditFile,env})
  const clientQuoteStore=createClientQuoteStore({clientQuotesFile,env})
  const isProxy=Boolean(env.SAIG_AI_SOCKET)
  const quoteSubscribers=new Set()

  const emitQuoteEvent=(type,quote)=>{
    if(!quote) return
    const payload=JSON.stringify({type,id:quote.id,status:quote.status,updatedAt:quote.updatedAt})
    for(const client of quoteSubscribers) {
      if(client.id&&client.id!==quote.id)continue
      if(client.res.writableEnded) {
        clearInterval(client.timer)
        quoteSubscribers.delete(client)
        continue
      }
      try {
        client.res.write(`event: quote\ndata: ${payload}\n\n`)
      } catch {
        clearInterval(client.timer)
        quoteSubscribers.delete(client)
      }
    }
  }

  const securityHeaders={
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'"
  }

  return createServer(async(req,res)=>{
    const send=(status,value,type='application/json')=>{
      res.writeHead(status,{
        'Content-Type':type+'; charset=utf-8',
        'Cache-Control':'no-store',
        ...securityHeaders
      })
      res.end(Buffer.isBuffer(value)?value:JSON.stringify(value))
    }

    const [rawPath,queryString='']=(req.url||'/').split('?')
    try{
    const prefix=String(env.PUBLIC_BASE_PATH||req.headers['x-forwarded-prefix']||'').replace(/\/$/,'')
    const path=normalizeRoutePath(prefix&&rawPath.startsWith(prefix+'/')?rawPath.slice(prefix.length):rawPath)
    if(!path) return send(400,{error:'非法请求路径'})
    if(!isAllowedOrigin(req,isProxy,String(env.PUBLIC_BASE_PATH||'').replace(/\/+$/,''))) return send(403,{error:'仅允许本机或局域网同源访问'})

    if(req.headers['sec-fetch-site']==='cross-site'&&req.method!=='GET')return send(403,{error:'禁止跨站提交'})
    const params=new URLSearchParams(queryString)
    const quotePage=CLIENT_QUOTE_ROUTE_RE.exec(path)
    const routeId=quotePage?.[1]||params.get('id')||''
    const staff=kit?.getSession(req).staff
    const readerId=req.headers.cookie?.match(/(?:^|;\s*)q27view=([\w-]{1,48})(?:;|$)/)?.[1]||''
    const isReader=!!readerId&&!staff||staff?.role==='client'||req.headers['x-role']==='client'
    const deny=()=>send(403,{ok:false,error:'仅限获得授权的本单人员访问'})
    if((quotePage||path==='/'&&params.get('view')==='quote')&&req.method==='GET'&&
       !staff&&(!params.has('embed')||isReader)&&params.get('preview')!=='1'){
      const scope=rawPath.match(PROXY_PREFIX_RE)?.[0]||(/^\/[\w/~.-]+$/.test(prefix)?prefix:'')
      const id=/^[\w-]{3,48}$/.test(routeId)?routeId:'none'
      res.setHeader('Set-Cookie','q27view='+id+'; Path='+(scope||'/')+'; HttpOnly; SameSite=Lax; Max-Age=2592000'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''))
    }
    if(path.startsWith('/api/enterprise/')){
      if(isReader&&!/\/(?:login|logout|session)$/.test(path))return deny()
      if(isReader&&path==='/api/enterprise/session'&&req.method==='GET')return send(200,{ok:true,...enterprise().getSession(req),clientView:true})
      return await enterprise().handleRequest(req,res,path,new URL(req.url,'http://127.0.0.1'))
    }
    const quoteAccess=CLIENT_QUOTE_API_RE.exec(path)||CLIENT_QUOTE_RESPOND_RE.exec(path)
    const quoteId=path==='/api/client-quotes/events'?params.get('id'):quoteAccess?.[1]
    const publicQuote=(quoteAccess&&!['latest','events','binding'].includes(quoteAccess[1]))||path==='/api/client-quotes/events'&&quoteId
    const edge=['/api/health'].includes(path)
    if(path.startsWith('/api/')&&!edge){
      if(isReader){
        if(!publicQuote||!quoteId||readerId&&readerId!==quoteId)return deny()
        if(!readerId&&kit?.getSession(req)?.commercialMode&&staff?.role!=='client')return deny()
        if(staff&&staff.role!=='client'&&req.method!=='GET')return deny()
      }else if(kit&&!kit.enforceRole(req,res,['staff']).allowed)return
    }
    if(path==='/api/approval'){
      if(req.method==='POST'){
        const input=await readJsonBody(req)
        if(input.required!==true)return send(409,{error:'人工审批只能开启，不能关闭'})
        approval.enable()
      }else if(req.method!=='GET')return send(405,{error:'不支持此操作'})
      return send(200,{ok:true,required:approval.required()})
    }
    if(path==='/api/draft'&&!store) return send(404,{error:'未开启本机草稿'})
    if(path==='/api/draft'&&req.method==='GET') {
      try {return send(200,store.read())} catch {return send(409,{error:'草稿无法读取，请检查文件格式'})}
    }

    if(path==='/api/ai/judgements') {
      if(!['GET','HEAD'].includes(req.method)) return send(405,{error:'请使用 GET'})
      const params=new URLSearchParams(queryString)
      return send(200,listJudgements({store:judgeStore,limit:params.get('limit')}))
    }

    if(path==='/api/ai/judge'||path==='/api/ai/judge/override') {
      if(req.method!=='POST') return send(405,{error:'请使用 POST'})
      let data
      try {data=await readJsonBody(req)}
      catch(e) {return send(e.status||400,{ok:false,error:e.message})}

      if(path==='/api/ai/judge/override') {
        if(staff?.id==='api')return deny()
        if(staff?.name)data.operator=staff.name
        try {return send(200,overrideJudgement({store:judgeStore,payload:data}))}
        catch(e) {return send(e.status||400,{ok:false,error:e.message})}
      }

      try {
        let activeBase=base
        if(data&&typeof data==='object'&&data.reference&&typeof data.reference==='object') {
          const refQuote=data.reference.quote||data.reference
          const extraCatalog=Array.isArray(data.reference.prices)?[...data.reference.prices,...base.prices]:base.prices
          activeBase=createReference(refQuote,extraCatalog)
        }
        data.idempotencyKey=data.idempotencyKey||req.headers['idempotency-key']
        const verdict=await judgeQuote({base:activeBase,payload:data,store:judgeStore,env})
        return send(200,verdict)
      } catch(e) {
        return send(e.status||400,{ok:false,error:e.message||'请提交有效的审价请求 JSON'})
      }
    }

    if(path==='/api/client-quotes/events') {
      if(!['GET','HEAD'].includes(req.method)) return send(405,{error:'请使用 GET'})
      res.writeHead(200,{
        'Content-Type':'text/event-stream; charset=utf-8',
        'Cache-Control':'no-store',
        'Connection':'keep-alive',
        ...securityHeaders
      })
      if(req.method==='HEAD') return res.end()
      res.write(': ok\n\n')
      const timer=setInterval(()=>{
        if(!res.writableEnded) res.write(': ping\n\n')
      },25000)
      timer.unref?.()
      const client={res,timer,id:isReader?quoteId:null}
      quoteSubscribers.add(client)
      const cleanup=()=>{
        clearInterval(timer)
        quoteSubscribers.delete(client)
      }
      req.on('close',cleanup)
      res.on('close',cleanup)
      return
    }

    if(path==='/api/client-quotes/binding'&&req.method==='POST'){
      if(isReader)return deny()
      const data=await readJsonBody(req)
      const ref=data.reference
      const source=ref?createReference(ref.quote||ref,[...(ref.prices||[]),...base.prices]):base
      return send(200,{quote:clientQuoteStore.matches(data.id,proof(source,data))?clientQuoteStore.getById(data.id):null})
    }
    if(path==='/api/client-quotes') {
      if(req.method==='GET'||req.method==='HEAD') {
        const params=new URLSearchParams(queryString)
        return send(200,{ok:true,...clientQuoteStore.list(params.get('limit'))})
      }
      if(req.method!=='POST') return send(405,{error:'请使用 GET 或 POST'})
      if(!/^application\/json\b/i.test(req.headers['content-type']??'')) {
        return send(415,{ok:false,error:'请使用 JSON'})
      }
      let data
      try {data=await readJsonBody(req)}
      catch(e) {return send(e.status||400,{ok:false,error:e.message})}
      try {
        let activeBase=base
        if(data&&typeof data==='object'&&data.reference&&typeof data.reference==='object') {
          const refQuote=data.reference.quote||data.reference
          const extraCatalog=Array.isArray(data.reference.prices)?[...data.reference.prices,...base.prices]:base.prices
          activeBase=createReference(refQuote,extraCatalog)
        }
        data.idempotencyKey=data.idempotencyKey||req.headers['idempotency-key']
        if((kit?.getSession(req).commercialMode||req.headers['sec-fetch-mode'])&&!data.judgementId)return send(409,{error:'请先核对当前版本'})
        const created=publishClientQuote({base:activeBase,payload:data,store:clientQuoteStore,judgeStore,required:approval.required()})
        emitQuoteEvent('published',created.quote)
        return send(200,created)
      } catch(e) {
        return send(e.status||400,{ok:false,error:e.message||'生成对外正式报价单失败'})
      }
    }

    if(path==='/api/client-quotes/latest') {
      if(!['GET','HEAD'].includes(req.method)) return send(405,{error:'请使用 GET'})
      return send(200,{ok:true,quote:clientQuoteStore.getLatest()})
    }

    const cqRespondMatch=CLIENT_QUOTE_RESPOND_RE.exec(path)
    if(cqRespondMatch) {
      if(req.method!=='POST') return send(405,{error:'请使用 POST'})
      if(!/^application\/json\b/i.test(req.headers['content-type']??'')) {
        return send(415,{ok:false,error:'请使用 JSON'})
      }
      let data
      try {data=await readJsonBody(req)}
      catch(e) {return send(e.status||400,{ok:false,error:e.message})}
      try {
        if(staff&&staff.role!=='client')return deny()
        if((isReader||req.headers['sec-fetch-mode'])&&data.action==='confirm'&&data.confirmed!==true)return send(409,{error:'请由甲方代表本人核对金额并勾选签认'})
        if(staff?.name)data.clientName=staff.name
        const result=respondClientQuote({store:clientQuoteStore,id:cqRespondMatch[1],payload:data})
        emitQuoteEvent('responded',result.quote)
        return send(200,result)
      } catch(e) {
        return send(e.status||400,{ok:false,error:e.message||'提交响应失败'})
      }
    }

    const cqGetMatch=CLIENT_QUOTE_API_RE.exec(path)
    if(cqGetMatch) {
      if(!['GET','HEAD'].includes(req.method)) return send(405,{error:'请使用 GET'})
      const quote=clientQuoteStore.getById(cqGetMatch[1])
      if(!quote) return send(404,{ok:false,error:'未找到对应的对外正式报价单'})
      return send(200,{ok:true,quote})
    }

    if(['/api/audit','/api/repair','/api/assistant','/api/draft'].includes(path)) {
      if(req.method!=='POST') return send(405,{error:'请使用 POST'})
      if(['assistant','draft'].includes(path.split('/').pop())&&!/^application\/json\b/i.test(req.headers['content-type']??''))
        return send(415,{error:'请使用 JSON'})
      try {
        const data=await readJsonBody(req)
        if(path==='/api/draft') {
          try {return send(200,store.save(data))}
          catch(e) {return send(409,{error:e.message.startsWith('草稿已更新')?e.message:'未能保存，请检查草稿路径及内容'})}
        }
        if(path==='/api/assistant') {
          if(!data||typeof data!=='object') return send(400,{error:'请提供物料描述或报价单'})
          try {return send(200,await assist(base,data,env,provider))}
          catch(e) {return send(400,{error:e.message})}
        }
        validateShape(data)
        if(path==='/api/repair') return send(200,snapshot(base,repair(base,data)))
        return send(200,audit(base,data))
      } catch(e) {
        if(e.status===413) return send(413,{error:e.message})
        return send(400,{error:'请提交有效的报价单 JSON，最多 1000 行'})
      }
    }

    if(!['GET','HEAD'].includes(req.method)) return send(405,{error:'不支持此方法'})
    if(path==='/api/health') {
      judgeStore.list(1)
      return send(200,{
        ok:true,
        local:true,
        storage:'sqlite', service:'fengniao-quote-audit',
        aiSocket:isProxy
      })
    }
    if(path==='/api/meta') {
      return send(200,{
        ok:true,
        lanIp:!['0.0.0.0','::'].includes(req.socket.server?.address()?.address)||req.headers['x-forwarded-prefix']||isProxy?null:pickLanIPv4(),
        port:Number(req.socket?.localPort||env.PORT||8827)
      })
    }
    if(path==='/api/options') return send(200,{model:modelReady(env),draft:Boolean(store)})
    if(path==='/api/baseline') return send(200,base)
    if(CLIENT_QUOTE_ROUTE_RE.test(path)) {
      try {return send(200,read('public/index.html'),'text/html')} catch {return send(500,{error:'资源不可用'})}
    }
    if(assets.has(path)) {
      const [file,type]=assets.get(path)
      try {return send(200,read(file),type)} catch {return send(500,{error:'资源不可用'})}
    }
    send(404,{error:'无此资源'})
    }catch(e){if(!res.headersSent)return send(e.status||500,{ok:false,error:e.status?e.message:'服务未完成本次操作，请稍后重试'})}
  })
}

if(process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url) {
  const host=process.env.HOST||'0.0.0.0'
  const port=Number(process.env.PORT||8827)
  const lanIp=pickLanIPv4()
  const app=makeServer({dataDir:process.env.DATA_DIR||fileURLToPath(new URL('data',import.meta.url))})
  app.listen(port,host,()=>{
    const port=app.address().port
    console.log('http://127.0.0.1:'+port)
    if(lanIp) console.log('LAN split: http://'+lanIp+':'+port+'/split | quote: http://'+lanIp+':'+port+'/?view=quote')
  })
}
