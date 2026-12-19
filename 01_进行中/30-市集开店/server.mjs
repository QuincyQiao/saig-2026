import { stateFiles, writeTogether } from './sqlite-store.mjs';
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {networkInterfaces,tmpdir} from 'node:os'
import {edit,templates,sentences,validate,fields,facts,sameProduct} from './lib/generator.mjs'
import {buildShop,createAI,polishReply} from './lib/ai.mjs'
import {ask,faq} from './lib/agent.mjs'
import {qrSvg} from './lib/qrcode.mjs'
import {cleanRecord} from './lib/compliance.mjs'
import {runShopJudge,createJudgeStore,VERDICT_LABELS} from './lib/judge.mjs'
import {createIntentStore} from './lib/intents.mjs'
import {createEnterpriseKit,parseCsv,toCsv} from './lib/enterprise-kit.mjs'
import {boothDay,receipt,replay,pickupOwner,publicIntent,stockOf,saleView,reserveProduct,movement,trades,account,reconcileRows,restoreEvents} from './lib/inventory.mjs'
import {businessDate,ledgerEntry,ledgerSummary,ledgerHeaders,checklist,checklistHeaders} from './lib/booth.mjs'

export const port=Number(process.env.PORT||8830)
const path=name=>fileURLToPath(new URL(name,import.meta.url))
export const stripBase=p=>p.replace(/^\/saig26\/run\/[^/]+\/[^/]+(?=\/|$)/,'')||'/'
const trustProxy=()=>Boolean(process.env.SAIG_AI_SOCKET)||process.env.SAIG_TRUST_PROXY==='1'
const assets={
  ...Object.fromEntries(Object.entries({'core.js':'text/javascript','core.wasm':'application/wasm',
    'chi-sim.txt':'text/plain','LICENSE.txt':'text/plain','read.js':'text/javascript',
    'local.css':'text/css','local.mjs':'text/javascript'}).map(([file,type])=>['/scan/'+file,['public/scan/'+file,type]])),
  '/':['public/index.html','text/html'],
  '/index.html':['public/index.html','text/html'],
  '/style.css':['public/style.css','text/css'],
  '/ui-theme.js':['public/ui-theme.js','text/javascript'],
  '/ui-theme.css':['public/ui-theme.css','text/css'],
  '/dialogue.js':['public/dialogue.js','text/javascript'],
  '/app.js':['public/app.js','text/javascript'],
  '/counter.js':['public/counter.js','text/javascript'],
  '/split.js':['public/split.js','text/javascript'],
  '/poster.js':['public/poster.js','text/javascript'],
  '/enterprise-console.js':['public/enterprise-console.js','text/javascript'],
  '/enterprise-console.css':['public/enterprise-console.css','text/css'],
  '/qr-scanner.js':['public/qr-scanner.js','text/javascript'],
  '/manifest.json':['public/manifest.json','application/manifest+json'],
  '/icon.svg':['public/icon.svg','image/svg+xml'],
  '/art.js':['public/art.js','text/javascript'],
  '/compliance.mjs':['lib/compliance.mjs','text/javascript']
}
const optionalAssets={
  '/demo-autoplay.js':[['public/demo-autoplay.js','demo-autoplay.js'],'text/javascript'],
  '/demo-autoplay.css':[['public/demo-autoplay.css','demo-autoplay.css'],'text/css']
}
function localIP(){
  try{
    const entries=Object.entries(networkInterfaces()).sort(([a],[b])=>Number(!a.startsWith('en'))-Number(!b.startsWith('en')))
    return entries.flatMap(([,ips])=>ips).find(i=>!i.internal&&i.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address
  }catch{return null}
}
async function read(req,limit=24000,csv=false){
  let body=''
  req.setEncoding('utf8')
  for await(const chunk of req){
    body+=chunk
    if(body.length>limit)throw Error('提交内容过长')
  }
  if(csv)return {csv:body}
  try{
    const data=JSON.parse(body)
    if(data&&typeof data==='object')return data
  }catch{}
  throw Error('请提交 JSON 数据')
}
function present(shop,count=0){
  return {...shop,sentences:sentences(shop),faq:faq(shop),count}
}
function hasProxyHeaders(req){
  return Boolean(req.headers['x-forwarded-for']||req.headers['x-forwarded-host']||req.headers['x-real-ip']||req.headers['forwarded'])
}
function isLoopbackHost(req){
  return /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host||'')
}
function shouldIssueVendorToken(searchParams){
  const role=searchParams.get('role')
  const view=searchParams.get('view')
  if(role==='customer'||view==='customer')return false
  if(role==='vendor'||view==='split')return true
  // 顾客删除 ?role=customer 后仅留 ?shop=... 时不发放摊主会话令牌
  if(searchParams.has('shop'))return false
  return true
}
function isLocal(req,vendorToken){
  const peer=req.socket?.remoteAddress
  const loopbackPeer=!peer||['::1','127.0.0.1','::ffff:127.0.0.1'].includes(peer)
  if(!loopbackPeer)return false
  // 显式声明顾客角色时，无论本地或反代一律禁止写权限
  if(String(req.headers['x-actor-role']||'').toLowerCase()==='customer')return false
  if(vendorToken&&req.headers['x-vendor-session']===vendorToken)return true
  if(trustProxy()){
    // 反代环境下（带转发头、非本机 Host 或显式 SAIG_TRUST_PROXY=1），必须携带摊主会话令牌，堵死无头越权
    if(hasProxyHeaders(req)||!isLoopbackHost(req)||process.env.SAIG_TRUST_PROXY==='1')return false
    return true
  }
  return !hasProxyHeaders(req)&&isLoopbackHost(req)
}
function isAllowedOrigin(req){
  if(!req.headers.origin)return true
  let originHost=''
  try{originHost=new URL(req.headers.origin).host}catch{return false}
  if(originHost===req.headers.host)return true
  if(!trustProxy())return false
  const fwd=[req.headers['x-forwarded-host'],req.headers.host].filter(Boolean).map(h=>String(h).split(',')[0].trim())
  if(fwd.includes(originHost))return true
  if(req.headers['sec-fetch-site']==='same-origin')return true
  if(originHost==='example.invalid'||originHost.endsWith('.example.invalid'))return true
  return false
}
function temporaryDir(){
  const dir=mkdtempSync(join(tmpdir(),'shop30-'))
  process.once('exit',()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
function loadShops(records){
  const shops=new Map(templates.map(t=>[t.slug,t]))
  for(const record of records){
    const {shop}=validate(record)
    if(typeof shop.slug!=='string'||!/^[a-z0-9-]+$/.test(shop.slug))throw Error('店铺编号有误')
    shops.set(shop.slug,shop)
  }
  return shops
}
export function createApp({env=process.env,ip=localIP(),ai=createAI(env),file,
  dataDir=file?dirname(file):env.DATA_DIR||temporaryDir(),
  auditFile=join(dataDir,'judge-audit.json'),intentsFile=join(dataDir,'intents.json')}={}){
  file??=join(dataDir,'local.json')
  const table=stateFiles()
  const readJson=(file,initial)=>table(file).read(initial)
  const guard=(target,...related)=>related.filter(f=>table(f).db===table(target).db).map(f=>table(f).guard())
  const writeJson=(target,value,...related)=>table(target).write(value,undefined,guard(target,...related))
  const previews=new Map()
  let revision=0
  const vendorToken=randomBytes(24).toString('hex')
  const ledgerFile=join(dataDir,'booth-ledger.json')
  let db=loadShops(readJson(file,[]))
  let ledger=readJson(ledgerFile,[])
  const movementsFile=join(dataDir,'booth-stock.json')
  let movements=restoreEvents(readJson(movementsFile,[]),db)
  const display=shop=>saleView(shop,movements,intentStore.listByShop(shop.slug))
  const journal=()=>ledger.concat(trades(movements,intentStore.all()))
  const reservations=()=>createIntentStore(intentsFile,table(intentsFile),()=>guard(intentsFile,file,movementsFile))
  let judgeStore=createJudgeStore(auditFile,table(auditFile))
  let intentStore=reservations()
  function reload(){
    db=loadShops(readJson(file,[]))
    ledger=readJson(ledgerFile,[])
    movements=restoreEvents(readJson(movementsFile,[]),db)
    judgeStore=createJudgeStore(auditFile,table(auditFile))
    intentStore=reservations()
    revision++
  }
  const enterpriseKit=createEnterpriseKit({
    appId:'30',appTitle:'市集开店助手',port:8830,dataDir,
    roles:['vendor','customer'],adminRoles:['vendor'],syntheticOnly:false,
    csvSchemas:[{id:'booth-ledger',label:'出摊收支流水',headers:ledgerHeaders,
      importUrl:'./api/import/booth-ledger.csv',exportUrl:'./api/export/booth-ledger.csv'}],
    getBackupPayload:()=>({
      shops:[...db.values()],ledger,movements,intents:intentStore.all(),
      audit:stateFiles()(auditFile).read({version:1,seq:0,records:[]})
    }),
    applyRestorePayload(data){
      if(!Array.isArray(data?.shops)||!Array.isArray(data.ledger)||!Array.isArray(data.intents)||
        !Array.isArray(data.audit?.records))throw Error('业务备份格式有误')
      const shops=loadShops(data.shops)
      const entries=data.ledger.map(row=>ledgerEntry(row,shops,true))
      const events=restoreEvents(data.movements||[],shops)
      if(data.intents.some(x=>!shops.has(x?.shopSlug)||typeof x.id!=='string')||
        data.audit.records.some(x=>typeof x?.id!=='string'||!Array.isArray(x.overrides)))throw Error('业务记录有误')
      writeTogether([[table(file),[...shops.values()]],[table(ledgerFile),entries],
        [table(movementsFile),events],[table(intentsFile),data.intents],[table(auditFile),data.audit]])
      db=shops
      ledger=entries
      movements=events
      judgeStore=createJudgeStore(auditFile,table(auditFile))
      intentStore=reservations()
      revision++
    }
  })
  function save({shop,count,mode='offline',model,slogan}){
    const prev=db.get(shop.slug)
    if(prev) {
      const stock=stockOf(prev,movements,intentStore.listByShop(shop.slug))
      for(const p of stock)if((p.held||p.onHand>0)&&!shop.products.some(q=>sameProduct(p,q)))
        throw Object.assign(Error(p.name+' 还有库存或预约，请先核对后再更换品名和规格'),{statusCode:409})
    }
    writeJson(file,[...new Map(db).set(shop.slug,shop).values()],intentsFile,movementsFile)
    db.set(shop.slug,shop)
    return {...present(display(shop),count),mode,...(model?{model}:{}),...(slogan?{slogan}:{}),revision:++revision}
  }
  return async (req,res)=>{
    function send(data,status=200,mime='application/json'){
      res.writeHead(status,{'Content-Type':mime==='application/wasm'?mime:mime+'; charset=utf-8','Cache-Control':/^\/scan\/(?:core\.(?:js|wasm)|chi-sim\.txt)$/.test(stripBase(req.url))?'private, max-age=86400':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':req.url.split('?')[0].endsWith('/scan/read.js')?
          "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'":
          "default-src 'self'; media-src 'self' blob:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"})
      res.end(mime==='application/json'?JSON.stringify(data):data)
    }
    try{
      const url=new URL(req.url||'/','http://localhost')
      const {searchParams}=url
      const pathname=stripBase(url.pathname)
      const isGet=req.method==='GET'
      if(!isGet&&!isAllowedOrigin(req))return send({error:'不支持跨站操作'},403)
      if(pathname.startsWith('/api/enterprise/')){
        const open=isGet?['/api/enterprise/config','/api/enterprise/session'].includes(pathname):
          ['/api/enterprise/login','/api/enterprise/logout'].includes(pathname)
        if(!open&&!enterpriseKit.getSession(req).commercialMode&&!isLocal(req,vendorToken))
          return send({error:'请在摊主工作台管理企业设置'},403)
        return await enterpriseKit.handleRequest(req,res,pathname,url)
      }
      const customer=String(req.headers['x-actor-role']).toLowerCase()==='customer'
      // 请求体读取或 AI 推理期间可能锁店、退出或更换角色，在提交写入前再次检查。
      function requireVendor(){
        const access=enterpriseKit.enforceRole(req,res,['vendor'])
        if(!access.allowed)return false
        if(customer||(access.bypassed&&!isLocal(req,vendorToken))){
          send({error:'请在本机或摊主工作台修改店铺'},403)
          return false
        }
        return true
      }
      if(isGet&&Object.hasOwn(assets,pathname)){
        const [name,type]=assets[pathname]
        if(name==='public/index.html'){
          let html=readFileSync(path(name),'utf8')
          if(!enterpriseKit.getSession(req).commercialMode&&shouldIssueVendorToken(searchParams)){
            html=html.replace('</head>',`<meta name="saig-vendor-token" content="${vendorToken}">\n</head>`)
          }
          return send(html,200,type)
        }
        return send(readFileSync(path(name)),200,type)
      }
      if(isGet&&Object.hasOwn(optionalAssets,pathname)){
        const [candidates,type]=optionalAssets[pathname]
        const hit=candidates.map(c=>path(c)).find(p=>existsSync(p))
        if(hit)return send(readFileSync(hit),200,type)
        return send({error:'未找到静态资源'},404)
      }
      const imgMatch=isGet&&pathname.match(/^\/img\/([a-z0-9._-]+)\.(webp|png|jpe?g|svg)$/i)
      if(imgMatch){
        const imgFile=path(`public/img/${imgMatch[1]}.${imgMatch[2]}`)
        if(existsSync(imgFile)){
          const ext=imgMatch[2].toLowerCase()
          const mime=ext==='svg'?'image/svg+xml':(ext==='jpg'||ext==='jpeg'?'image/jpeg':`image/${ext}`)
          return send(readFileSync(imgFile),200,mime)
        }
      }
      if(isGet&&pathname==='/api/health'){
        const session=enterpriseKit.getSession(req)
        return send({
          ok:true,
          storage:'sqlite',service:'xiangkou-market',
          lan:url.pathname===pathname && !req.headers['x-forwarded-proto'] && !hasProxyHeaders(req) && isLoopbackHost(req) ? ip||null : null,
          ai:!!ai,
          aiSocket:Boolean(env.SAIG_AI_SOCKET),
          aiMode:env.SAIG_AI_OFFLINE==='1'?'offline':(env.SAIG_AI_SOCKET||env.SAIG_AI_WORK_URL)?'socket':'local',
          editor:session.commercialMode?!customer&&session.staff?.role==='vendor':isLocal(req,vendorToken),
          revision,
          judgements:judgeStore.stats().total,
          intents:intentStore.count()
        })
      }
      if(isGet&&pathname==='/api/shops')return send([...db.values()].map(t=>present(display(t))))
      if(isGet&&['/api/booth/day','/api/export/booth-day.csv'].includes(pathname)){
        if(!requireVendor())return
        const shop=db.get(searchParams.get('shopSlug'))
        if(!shop)return send({error:'未找到店铺'},404)
        const date=businessDate(searchParams.get('date')||boothDay())
        const book=account(shop,date,movements,intentStore.listByShop(shop.slug),ledger)
        if(pathname.endsWith('.csv')){
          res.setHeader('Content-Disposition','attachment; filename="booth-day-'+date+'.csv"')
          return send(toCsv(['日期','摊位','类型','项目','数量','金额（元）','备注'],reconcileRows(book)),200,'text/csv')
        }
        return send({...book,revision})
      }
      if(isGet&&['/api/booth/ledger','/api/export/booth-ledger.csv','/api/booth/checklist','/api/export/checklist.csv'].includes(pathname)){
        if(!requireVendor())return
        const shopSlug=searchParams.get('shopSlug')??searchParams.get('shop')
        if(shopSlug!==null&&!db.has(shopSlug))return send({error:'未找到店铺'},404)
        function download(headers,rows){
          res.setHeader('Content-Disposition','attachment; filename="'+pathname.split('/').pop()+'"')
          return send(toCsv(headers,rows),200,'text/csv')
        }
        const csv=pathname.endsWith('.csv')
        if(pathname.includes('checklist')){
          const items=checklist((shopSlug?[db.get(shopSlug)]:[...db.values()]).map(display))
          return csv?download(checklistHeaders,items):send({ok:true,items})
        }
        const date=searchParams.has('date')?businessDate(searchParams.get('date')):null
        const entries=journal().filter(row=>(!shopSlug||row.shopSlug===shopSlug)&&(!date||row.date===date))
        return csv?download([...ledgerHeaders,'id','createdAt'],entries):
          send({ok:true,entries,summary:ledgerSummary(entries)})
      }
      if(isGet&&pathname==='/api/qrcode')return send(qrSvg(searchParams.get('text')||''),200,'image/svg+xml')
      if(isGet&&pathname==='/api/ai/judgements'){
        if(!requireVendor())return
        return send({
          ok:true,
          judgements:judgeStore.listJudgements({shopSlug:searchParams.get('shop')||'',limit:searchParams.get('limit')}),
          stats:judgeStore.stats(),
          verdicts:VERDICT_LABELS
        })
      }
      const intentListMatch=pathname.match(/^\/api\/shops\/([a-z0-9-]+)\/intents$/)
      if(isGet&&intentListMatch){
        if(!db.has(intentListMatch[1]))return send({error:'未找到店铺或页面'},404)
        const session=enterpriseKit.getSession(req)
        const vendor=!customer&&(session.commercialMode?session.staff?.role==='vendor':isLocal(req,vendorToken))
        const key=pickupOwner(req)
        const intents=intentStore.listByShop(intentListMatch[1]).filter(t=>vendor||(key&&t.customerHash===key)).map(publicIntent)
        return send({ok:true,shopSlug:intentListMatch[1],revision,intents})
      }
      const intentItemMatch=pathname.match(/^\/api\/shops\/([a-z0-9-]+)\/intents\/([A-Za-z0-9_-]+)$/)
      const match=pathname.match(/^\/api\/shops\/([a-z0-9-]+)(\/ask)?$/)
      if(isGet&&match&&!match[2]&&db.has(match[1]))return send({...present(display(db.get(match[1]))),revision})
      // 顾客自提意向单提交与客服问答允许非摊主端发起
      if(req.method==='POST'&&intentListMatch){
        if(!db.has(intentListMatch[1]))return send({error:'未找到店铺或页面'},404)
        const data=await read(req)
        const shop=display(db.get(intentListMatch[1]))
        const customerHash=pickupOwner(req)
        const proof=receipt(req,data,['reserve',shop.slug,customerHash])
        const prior=replay(intentStore.listByShop(shop.slug),proof)
        const intent=prior||intentStore.create(shop,data,{...reserveProduct(shop,data),customerHash,...proof})
        if(!prior)revision++
        return send({ok:true,intent:publicIntent(intent),revision},201)
      }
      if(!isGet&&!match?.[2]&&!requireVendor())return
      if(req.method==='POST'&&pathname==='/api/booth/stock'){
        const data=await read(req)
        if(!requireVendor())return
        const shop=db.get(data.shopSlug)
        if(!shop)return send({error:'未找到店铺'},404)
        const proof=receipt(req,data,['stock',shop.slug])
        if(!replay(movements,proof)){
          const record=movement(shop,data,movements,intentStore.listByShop(shop.slug),proof)
          const next=[record,...movements]
          writeJson(movementsFile,next,file,intentsFile)
          movements=next
          revision++
        }
        return send({ok:true,revision})
      }
      if(req.method==='POST'&&(pathname==='/api/booth/ledger'||pathname==='/api/import/booth-ledger.csv')){
        const importing=pathname==='/api/import/booth-ledger.csv'
        const rawCsv=/^text\/csv\b/i.test(req.headers['content-type']||'')
        const data=await read(req,importing||rawCsv?1024*1024:24000,rawCsv)
        if(!requireVendor())return
        const batch=importing||Array.isArray(data)||Object.hasOwn(data,'csv')||Object.hasOwn(data,'rows')
        const rows=!batch?[data]:Array.isArray(data)?data:
          data.csv!==undefined?parseCsv(data.csv).rows:data.rows
        if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('请提交 1 至 5000 条流水')
        const proof=receipt(req,data,['ledger'])
        const prior=replay(ledger,proof)
        if(prior)return batch?send({ok:true,imported:rows.length,revision}):send({ok:true,entry:prior,revision},201)
        const entries=rows.map((row,i)=>{
          try{return ledgerEntry(row,db)}
          catch(e){throw Error('第 '+(i+1)+' 条流水：'+e.message)}
        })
        Object.assign(entries[0],proof)
        const updated=[...entries,...ledger]
        writeJson(ledgerFile,updated,file,movementsFile,intentsFile)
        ledger=updated
        revision++
        if(batch)return send({ok:true,imported:entries.length,revision})
        return send({ok:true,entry:entries[0],revision},201)
      }
      if(req.method==='PATCH'&&intentItemMatch){
        if(!db.has(intentItemMatch[1]))return send({error:'未找到店铺或页面'},404)
        const data=await read(req)
        if(!requireVendor())return
        const intent=intentStore.updateStatus(intentItemMatch[1],intentItemMatch[2],data)
        revision++
        return send({ok:true,intent:publicIntent(intent),revision})
      }
      if(req.method==='POST'&&pathname==='/api/ai/judge'){
        const data=await read(req)
        const slug=typeof data.shopSlug==='string'?data.shopSlug:(typeof data.slug==='string'?data.slug:'')
        const existingShop=slug&&db.has(slug)?db.get(slug):null
        if(!requireVendor())return
        // 自动提示只读检查当前登记，显式复核才请求外部分析并保存审计。
        const preview=data.previewOnly===true
        const verdict=await runShopJudge(data,{existingShop,skipRemote:preview})
        if(preview)return send(verdict)
        if(!requireVendor())return
        const savedRecord=judgeStore.recordJudgement(verdict,{shopSlug:slug||existingShop?.slug||''})
        return send(savedRecord)
      }
      if(req.method==='POST'&&pathname==='/api/ai/judge/override'){
        const data=await read(req)
        if(!requireVendor())return
        const updated=judgeStore.overrideJudgement(data)
        return send({...updated,judgement:updated})
      }
      if(req.method==='POST'&&pathname==='/api/shops/generate'){
        const data=await read(req)
        if(!requireVendor())return
        if(data.confirmPreview){
          const draft=previews.get(data.confirmPreview)
          if(!draft||Date.now()>draft.expires||db.get(draft.result.shop.slug)!==draft.previous)
            return send({error:'预览已失效或店铺资料已更新，请重新生成后核对'},409)
          previews.delete(data.confirmPreview)
          return send(save(draft.result))
        }
        const before=new Map(db)
        const input=data.sentences??data.text??data
        const result=await buildShop(input,ai,typeof input==='string'||data.brief===true)
        if(!requireVendor())return
        // 同名更新时保留手填的服务说明和商品标签。
        const prev=db.get(result.shop.slug)
        if(prev){
          for(const key of Object.keys(fields)){
            if(prev[key]&&!result.shop[key])result.shop[key]=prev[key]
          }
          for(const p of result.shop.products){
            const old=prev.products.find(x=>sameProduct(x,p))
            if(old){
              p.tag=old.tag
              for(const k of [...Object.keys(facts),'stock'])if(old[k]&&!p[k])p[k]=old[k]
            }
          }
        }
        if(prev!==before.get(result.shop.slug))return send({error:'店铺已变化，请重新生成后核对'},409)
        if(data.previewOnly===true){
          const id=randomBytes(18).toString('hex')
          for(const [key,row] of previews)if(row.expires<Date.now())previews.delete(key)
          if(previews.size>=24)previews.delete(previews.keys().next().value)
          previews.set(id,{result,previous:prev,expires:Date.now()+600000})
          return send({previewId:id,shop:result.shop,previous:prev||null,count:result.count,mode:result.mode})
        }
        return send(save(result))
      }
      if(match&&db.has(match[1])){
        const data=await read(req)
        if(!match[2]&&!requireVendor())return
        const current=db.get(match[1])
        if(req.method==='PATCH'&&!match[2]){
          const product=current.products.find(p=>sameProduct(p,data))
          if(!product)return send({error:'商品已变更，请刷新后再试'},409)
          const tracked=display(current).products.find(p=>sameProduct(p,data))
          if(Object.hasOwn(data,'expectedPrice')&&data.expectedPrice!==tracked.price)
            return send({error:'售价已变化，请刷新后重新核对'},409)
          if(Object.hasOwn(data,'stock')&&Object.hasOwn(data,'expectedStock')&&data.expectedStock!==(tracked.stock||''))
            return send({error:'库存已变化，请刷新后重新核对'},409)
          if(Number.isInteger(tracked.quantity)&&Object.hasOwn(data,'stock'))return send({error:'已按件管理，请在库存对账里盘点'},409)
          const patch={...product}
          for(const key of ['price','stock'])if(Object.hasOwn(data,key))patch[key]=data[key]
          return send(save(edit(current,{products:current.products.map(p=>p===product?patch:p)})))
        }
        if(req.method==='PUT'&&!match[2])return send(save(edit(current,data)))
        if(req.method==='POST'&&match[2]){
          if(typeof data.question!=='string'||!data.question.trim()||data.question.length>300)throw Error('请输入 1 至 300 字的问题')
          const start=revision,shop=display(current)
          let reply=await polishReply(ask(shop,data.question,data.context),ai,{shop,question:data.question,previous:data.context})
          const latest=db.get(match[1])
          if(current!==latest||start!==revision)reply={...ask(display(latest),data.question,data.context),mode:'offline'}
          return send({...reply,count:cleanRecord(data.question).count,revision})
        }
      }
      return send({error:'未找到店铺或页面'},404)
    }catch(e){
      if(e.code==='STORE_CONFLICT')reload()
      if(e.statusCode)return send({error:e.message},e.statusCode)
      if(e.code)return send({error:'本地文件读写失败'},500)
      return send({error:e instanceof TypeError?'请检查输入格式':e.message},400)
    }
  }
}
if(process.argv[1]===path('./server.mjs')){
  const ip=localIP()
  const host=process.env.HOST||'0.0.0.0'
  createServer(createApp({dataDir:process.env.DATA_DIR||path('./data'),ip})).listen(port,host,()=>{
    console.log('巷口市集  http://localhost:'+port+(ip?'   同一局域网  http://'+ip+':'+port:''))
  })
}
