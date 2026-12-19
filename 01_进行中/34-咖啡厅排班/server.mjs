import {createServer} from 'node:http'
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync,realpathSync,mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {networkInterfaces,tmpdir} from 'node:os'
import {resolveCommand,personalCommand} from './assistant.mjs'
import {createService} from './service.mjs'
import {Problem,check} from './scheduling.mjs'
import {qrSvg} from './lib/qr.mjs'
import {handleTtsRequest} from './lib/tts-proxy.mjs'
import {createEnterpriseKit} from './lib/enterprise-kit.mjs'

export function persistent(dir=process.env.DATA_DIR||fileURLToPath(new URL('./data/',import.meta.url)),clock=Date.now) {
  mkdirSync(dir,{recursive:true})
  const file=join(dir,'cafe.json')
  const initial=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):undefined
  const service=createService({initial,clock,storage:'data/cafe.json',save(db){
    writeFileSync(file+'.tmp',JSON.stringify(db))
    renameSync(file+'.tmp',file)
  }})
  service.dataDir=dir
  return service
}
const assets={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],
  '/commands.mjs':['commands.mjs','text/javascript'],'/billing.mjs':['billing.mjs','text/javascript'],
  '/dialogue.js':['dialogue.js','text/javascript'],
  '/app.mjs':['app.mjs','text/javascript'],'/access.mjs':['access.mjs','text/javascript'],
  '/ui-theme.js':['ui-theme.js','text/javascript'],'/ui-theme.css':['ui-theme.css','text/css'],
  '/qr.js':['qr.js','text/javascript'],
  '/enterprise-console.js':['enterprise-console.js','text/javascript'],
  '/enterprise-console.css':['enterprise-console.css','text/css'],
  '/qr-scanner.js':['qr-scanner.js','text/javascript'],
  '/manifest.json':['manifest.json','application/manifest+json'],
  '/icon.svg':['icon.svg','image/svg+xml'],
  '/demo-autoplay.css':['demo-autoplay.css','text/css'],'/demo-autoplay.js':['demo-autoplay.js','text/javascript'],
  '/cafe.svg':['cafe.svg','image/svg+xml'],'/cup.svg':['cup.svg','image/svg+xml'],'/cafe-bar.webp':['cafe-bar.webp','image/webp']}
// 兼容官网反代子路径（如 /saig26/run/34/~room/），前端一律使用相对路径。
export const stripBase=path=>path.replace(/^\/saig26\/run\/[^/]+\/[^/]+(?=\/|$)/,'')||'/'
const loopback=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
export function isPrivateIpv4Host(host='') {
  const name=String(host).split(':')[0]
  if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name)) return false
  const parts=name.split('.').map(Number)
  if(parts.some(n=>n<0||n>255)) return false
  if(parts[0]===10) return true
  if(parts[0]===192 && parts[1]===168) return true
  if(parts[0]===172 && parts[1]>=16 && parts[1]<=31) return true
  return false
}
export function getLanIp() {
  const list=[]
  for(const ifaces of Object.values(networkInterfaces())) {
    for(const a of ifaces??[]) {
      if(a.family==='IPv4' && !a.internal && isPrivateIpv4Host(a.address)) list.push(a.address)
    }
  }
  return list.find(ip=>ip.startsWith('192.168.'))||list[0]||'127.0.0.1'
}
// 线上由网关反代并注入 SAIG_AI_SOCKET；或显式 SAIG_TRUST_PROXY=1 时信任反代 Host，其余情况允许回环与局域网私网 IPv4。
const trustProxy=()=>Boolean(process.env.SAIG_AI_SOCKET)||process.env.SAIG_TRUST_PROXY==='1'
const allowedHost=host=>trustProxy()||loopback.test(host)||isPrivateIpv4Host(host)
function memoryDirectory() {
  const dir=mkdtempSync(join(tmpdir(),'cafe34-'))
  process.once('exit',()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
function partnerRoute(method,path) {
  if(method==='GET') return ['/api/state','/api/export/schedule.ics','/api/leave-requests'].includes(path)
  return method==='POST'&&(/^\/api\/(training|sessions|leave-requests|personal-command)$/.test(path)||
    /^\/api\/(sessions\/\d+\/(pause|resume|finish)|shifts\/\d+\/confirm|leave-requests\/\d+\/respond)$/.test(path))
}
export function handler(service,{env=process.env,dataDir=service.dataDir||env.DATA_DIR||memoryDirectory()}={}) {
  const enterpriseKit=createEnterpriseKit({
    appId:'34',appTitle:'无障碍咖啡厅 · 智慧排班与薪酬系统',port:8834,dataDir,
    roles:['manager','partner'],adminRoles:['manager'],syntheticOnly:false,
    webhookEvents:['leave.approved','swap.approved'],getBackupPayload:service.snapshot
  })
  return async (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Type','application/json; charset=utf-8')
    try {
      const reqHost=String(req.headers.host??'')
      check(allowedHost(reqHost),'请从本机或局域网打开服务',403)
      const [rawPath,...query]=req.url.split('?')
      const path=stripBase(rawPath)
      const url=path+(query.length?'?'+query.join('?'):'')
      if(req.method==='GET' && Object.hasOwn(assets,path)){
        const [name,type]=assets[path]
        const asset=readFileSync(new URL('./public/'+name,import.meta.url))
        res.setHeader('Content-Type',/^(?:text\/|application\/json|application\/manifest|image\/svg)/.test(type)?type+'; charset=utf-8':type)
        return res.end(asset)
      }
      if(req.headers.origin){
        const site=[req.headers['x-forwarded-host'],reqHost].filter(Boolean).map(h=>String(h).split(',')[0].trim())
        let origin='',originProto=''
        try{const u=new URL(req.headers.origin);origin=u.host;originProto=u.protocol}catch{}
        const proxySameOrigin=trustProxy()&&(req.headers['sec-fetch-site']==='same-origin'||origin==='example.invalid'||origin.endsWith('.example.invalid'))
        check(proxySameOrigin||(site.includes(origin)&&(trustProxy()||(originProto==='http:'&&origin===reqHost))),'只接受本站操作',403)
      }
      const parsedUrl=new URL(url,'http://localhost')
      check(parsedUrl.pathname===path,'请求路径无效',400)
      if(path.startsWith('/api/enterprise/')) {
        await enterpriseKit.handleRequest(req,res,path,parsedUrl)
        return
      }
      if(req.method==='GET' && path==='/api/qrcode'){
        const q=new URLSearchParams(query.join('?'))
        const role=q.get('role')==='manager'?'manager':'partner'
        const empNum=Number(q.get('emp'))
        const emp=Number.isInteger(empNum)&&empNum>=1&&empNum<=20?empNum:1
        const relay=rawPath!==path || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host']
        const lanIp=relay?'':getLanIp()
        const xfHost=String(req.headers['x-forwarded-host']||'').split(',')[0].trim()
        const rawBase=q.get('base')||''
        let baseUrl=''
        if(rawBase){
          try{
            const parsed=new URL(rawBase)
            const allowedBase=siteMatch(parsed.host,[xfHost,reqHost])
            if(allowedBase && !loopback.test(parsed.host)) baseUrl=parsed.origin+parsed.pathname.replace(/\/+$/,'')+'/'
          }catch{}
        }
        if(!baseUrl){
          if(xfHost && trustProxy()){
            const prefixMatch=rawPath.match(/^(\/saig26\/run\/[^/]+\/[^/]+)/)
            baseUrl=`https://${xfHost}${prefixMatch?prefixMatch[1]:''}/`
          } else if(relay){
            const prefix=rawPath.slice(0,-path.length)
            const proto=req.headers['x-forwarded-proto']==='https'?'https':'http'
            baseUrl=proto+'://'+reqHost+prefix+'/'
          } else if(isPrivateIpv4Host(reqHost)){
            baseUrl=`http://${reqHost}/`
          } else {
            const portPart=reqHost.includes(':')?':'+reqHost.split(':').at(-1):':8834'
            baseUrl=`http://${lanIp}${portPart}/`
          }
        }
        const targetUrl=baseUrl+(role==='partner'?`?role=partner&emp=${emp}`:'?role=manager')
        const svg=qrSvg(targetUrl,{label:role==='manager'?'扫码打开店长端':'扫码打开个人班表'})
        if(q.get('format')==='json') return res.end(JSON.stringify({ok:true,url:targetUrl,lanIp,svg}))
        res.setHeader('Content-Type','image/svg+xml; charset=utf-8')
        return res.end(svg)
      }
      if(await handleTtsRequest(req,res,path,{defaultRole:'warm',defaultLang:'zh'}))return
      let raw=''
      req.setEncoding('utf8')
      for await(const part of req){
        raw+=part
        check(Buffer.byteLength(raw)<=4096,'内容太长',413)
      }
      if(raw) check(/^application\/json\b/i.test(req.headers['content-type']??''),'请使用 JSON',415)
      const body=raw?JSON.parse(raw):{}
      const params=parsedUrl.searchParams
      const session=enterpriseKit.getSession(req)
      const health=req.method==='GET'&&path==='/api/health'
      if(session.commercialMode&&!health) {
        const auth=partnerRoute(req.method,path)
          ?enterpriseKit.enforceRole(req,res,['manager','partner'])
          :enterpriseKit.enforceRole(req,res,['manager'])
        if(!auth.allowed) return
        if(auth.staff.role==='partner') {
          const id=service.partnerId(auth.staff)
          check(!params.has('emp')||Number(params.get('emp'))===id,'只能操作本人的班次',403)
          params.set('emp',id)
        }
        params.set('role',auth.staff.role)
      }
      const actorRole=params.get('role')||String(req.headers['x-cafe-role']||'')
      if(actorRole) params.set('role',actorRole)
      if(path==='/api/personal-command'&&(actorRole!=='partner'||!params.get('emp')))throw new Problem(403,'请先进入本人班表')
      if(path==='/api/command'&&actorRole==='partner') throw new Problem(403,'请使用本人班表内的口令')
      const svcUrl=path+parsedUrl.search
      const meta={role:actorRole,staffId:session.staff?.id,commercialMode:session.commercialMode,
        interactive:session.commercialMode||Boolean(req.headers['idempotency-key']),subsidyCents:env.CAFE_SHIFT_SUBSIDY_CENTS}
      if(req.method!=='GET'){
        const replay=service.receipt([meta.staffId,actorRole,params.get('emp')],req.headers['idempotency-key'],[req.method,path,body])
        if(replay.previous)return res.end(JSON.stringify(replay.previous))
        meta.receipt=replay.receipt
      }
      const data=req.method==='POST'&&path==='/api/personal-command'?await personalCommand(body,env)
        :req.method==='POST'&&path==='/api/command'?await resolveCommand(body,env,fetch,{service,role:actorRole,meta})
        :req.method==='POST'&&path==='/api/ai/judge'?await service.judge(body,meta)
        :req.method==='POST'&&path==='/api/ai/judge/override'?service.override(body,meta)
        :service(req.method,svcUrl,body,meta)
      if(health&&(actorRole==='partner'||(session.commercialMode&&session.staff?.role!=='manager'))) data.events=[]
      if(path==='/api/state'&&session.commercialMode)data.signedRole=actorRole
      if(req.method==='POST'&&/^\/api\/leave-requests\/\d+\/decide$/.test(path)&&data.status==='approved'){
        const {id,type,employeeId,shiftDate,assignments}=data
        const title=type==='swap'?'换班申请已通过':'请假申请已通过'
        data.notifications=await enterpriseKit.dispatchWebhook(type+'.approved',{
          title,summary:shiftDate+' · 同胞编号 '+employeeId+'，请核对最新班表',
          payload:{id,type,employeeId,shiftDate,assignments}
        }).catch(()=>[{ok:false}])
      }
      if(req.method==='GET'&&['/api/settlement.csv','/api/export/payroll.csv','/api/export/schedule.ics'].includes(path)){
        res.setHeader('Content-Type',path.endsWith('.ics')?'text/calendar; charset=utf-8':'text/csv; charset=utf-8')
        res.setHeader('Content-Disposition','attachment; filename="'+path.split('/').at(-1)+'"')
        return res.end(data)
      }
      res.end(JSON.stringify(data))
    } catch(error) {
      res.statusCode=error instanceof Problem?error.status:error instanceof SyntaxError?400:500
      res.end(JSON.stringify({error:error instanceof Problem?error.message:res.statusCode===400?'JSON 格式错误':'本地读写失败'}))
    }
  }
}
function siteMatch(host,sites){return Boolean(host)&&sites.filter(Boolean).includes(host)}
if(process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  const port=Number(process.env.PORT||8834),host=process.env.HOST||'0.0.0.0'
  createServer(handler(persistent())).listen(port,host,()=>{
    const localUrl='http://127.0.0.1:'+port
    const lanUrl='http://'+getLanIp()+':'+port
    console.log('暖屿咖啡  '+localUrl+(lanUrl!==localUrl?'  局域网：'+lanUrl:''))
  })
}
