import {createServer,request as httpRequest} from 'node:http'
import {randomUUID,createHash} from 'node:crypto'
import {readFileSync as read,writeFileSync,existsSync,mkdirSync,renameSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {setImmediate as yieldTurn} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {analyze,built} from './vision/features.mjs'
import {offerFilter} from './public/appearance.mjs'
import {match,parse,validTime,notice,refusal,cameraId,cameras,describe} from './public/query.mjs'
import {zip} from './archive.mjs'
import {runLiveSynth as runLiveSynth09} from './lib/live-synth.mjs'
import {judgeSearchQuery} from './lib/ai-judge.mjs'

const root=dirname(fileURLToPath(import.meta.url))
const allowed=cameras.map((_,i)=>cameraId(i))
const statuses=['待人工复核','确认线索','排除']
const assets=new Map([['/','index.html'],['/app.mjs','app.mjs'],['/query.mjs','query.mjs'],['/appearance.mjs','appearance.mjs'],['/app.css','app.css'],['/ui-theme.js','ui-theme.js'],['/ui-theme.css','ui-theme.css'],['/live-synth.js','live-synth.js'],['/live-synth.css','live-synth.css']])
function requireInput(ok,msg='参数无效',status=400){
  if(!ok)throw Object.assign(Error(msg),{status})
}
function bodyKeys(obj,keys){
  requireInput(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k)))
}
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
function pushLocalBoard(clues){
  return new Promise(resolve=>{
    const port=Number(process.env.BOARD_PORT||8810)
    if(!Number.isInteger(port)||port<1||port>65535)return resolve({pushedToBoard:false})
    const externalId=createHash('sha256').update(clues.map(c=>c.id+' '+c.time+' '+c.camera).sort().join('|')).digest('hex').slice(0,24)
    const places=[...new Set(clues.map(c=>c.cameraName))]
    const summary=clues.slice(0,2).map(c=>c.cameraName+' '+c.time+' '+c.features).join('、')
    const data=Buffer.from(JSON.stringify({categoryCode:'#09',syntheticOnly:true,externalId,
      regionLabel:places.join('、'),location:places.join('、'),sourceModule:'抓拍图片检索',
      summary:clues.length+' 张人工选定的合成抓拍。'+summary.slice(0,100),
      sceneHint:'仅凭外观与物品条件筛选，待人工复核',confidenceHint:'按检索条件筛选'}))
    const req=httpRequest({
      hostname:'127.0.0.1',
      port,signal:AbortSignal.timeout(1100),
      path:'/api/alerts/ingest',
      method:'POST',
      headers:{'Content-Type':'application/json','Content-Length':data.length,Host:'127.0.0.1:'+(process.env.BOARD_PORT||8810)}
    },res=>{
      const chunks=[]
      res.on('data',c=>chunks.push(c))
      res.on('end',()=>{
        try{
          const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
          resolve({pushedToBoard:res.statusCode>=200&&res.statusCode<300&&body.ok===true&&!!body.alert?.id&&body.alert.externalEventId===externalId,boardAlertId:body.alert?.id||null})
        }catch{resolve({pushedToBoard:false})}
      })
    })
    req.setTimeout(800,()=>{req.destroy();resolve({pushedToBoard:false})})
    req.on('error',()=>resolve({pushedToBoard:false}))
    req.end(data)
  })
}
export function createApp(dir=join(root,'data'),{pushBoard=pushLocalBoard}={}){
  mkdirSync(dir,{recursive:true})
  const db=join(dir,'index.json')
  const sampleFile=id=>join(root,'samples',id+'.png')
  let rows=existsSync(db)?JSON.parse(read(db)):null
  let loading
  function save(records=rows){
    writeFileSync(db+'.tmp',JSON.stringify(records,null,2),{mode:0o600})
    renameSync(db+'.tmp',db)
  }
  // 先让页面和输入框可用。首批查询共享一次建库，逐张分析时让出事件循环。
  async function indexSamples(){
    const records=[]
    for(const row of JSON.parse(read(join(root,'samples/index.json')))){
      await yieldTurn()
      records.push({...row,...analyze(read(sampleFile(row.id)),{sample:true}),source:'AI 合成模拟抓拍图',review:statuses[0],notice})
    }
    save(records)
    rows=records
  }
  const syncing=new Map()
  const image=r=>read(r.id.startsWith('S')?sampleFile(r.id):join(dir,r.id+'.png'))
  function search(body){
    const start=performance.now()
    bodyKeys(body,['q','camera','from','to','review'])
    let filters
    try{filters=parse(body.q)}catch(e){requireInput(false,e.message,e.message===refusal?422:400)}
    for(const key of ['camera','from','to']){
      if(body[key]){
        requireInput(key==='camera'?allowed.includes(body[key]):validTime(body[key]))
        filters[key]=body[key]
      }
    }
    if(body.review)requireInput(statuses.includes(body.review))
    const results=rows.filter(r=>(!body.review||r.review===body.review)&&match(r,filters))
    const {description,...structured}=filters
    const offer=results.length?null:offerFilter(filters,f=>rows.filter(r=>
      (!body.review||r.review===body.review)&&match(r,f)).length,parse)
    const suggestion=offer?.message||''
    return {notice,filters:structured,total:rows.length,results,suggestion,offer,ms:+(performance.now()-start).toFixed(3)}
  }
  async function api(method,path,body={}){
    const key=method+' '+path
    if(method==='GET'&&assets.has(path)){
      const file=assets.get(path)
      return [read(join(root,'public',file)),(file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8']
    }
    if(!rows)await (loading??=indexSamples().finally(()=>{loading=null}))
    if(key==='GET /api/health')return [{ok:true,service:'saig-09-snapshot-search',offline:true,aiSocket:Boolean(process.env.SAIG_AI_SOCKET),total:rows.length,visionBuilt:built(),notice}]
    if(key==='POST /api/search')return [search(body)]
    if(key==='POST /api/ai/judge'){
      const found=search(body)
      const verdict=await judgeSearchQuery({q:body.q||'',filters:found.filters,results:found.results,total:found.total,suggestion:found.suggestion})
      const ovFile=join(dir,'overrides.json')
      const overrides=existsSync(ovFile)?JSON.parse(read(ovFile,'utf8')):[]
      const contextId=createHash('sha256').update(JSON.stringify([found.filters,body.review||''])).digest('hex')
      return [{...verdict,filters:found.filters,total:found.total,hitCount:found.results.length,
        override:overrides.find(o=>o.contextId===contextId&&(!o.clueId||found.results.some(r=>r.id===o.clueId)))||null}]
    }
    if(key==='POST /api/ai/override'){
      bodyKeys(body,['decision','reason','query','clueId','review'])
      const decision=typeof body.decision==='string'?body.decision.trim().slice(0,48):''
      const reason=typeof body.reason==='string'?body.reason.trim().slice(0,200):''
      requireInput(decision.length>=2&&reason.length>=2,'请填写人工覆写结论与依据')
      if(body.query){try{parse(body.query)}catch(e){requireInput(false,e.message,e.message===refusal?422:400)}}
      const ovFile=join(dir,'overrides.json')
      const list=existsSync(ovFile)?JSON.parse(read(ovFile,'utf8')):[]
      requireInput(!/[<>]|[a-z]{3,}|\d{7}|身份|姓名|证件|电话|车牌/i.test(decision+reason),'仅填写外观核对意见，请勿包含身份内容')
      const found=search({q:body.query||'',review:body.review||''})
      requireInput(!body.clueId||found.results.some(r=>r.id===body.clueId),'所选抓拍不在当前结果中')
      const contextId=createHash('sha256').update(JSON.stringify([found.filters,body.review||''])).digest('hex')
      const duplicate=list.find(o=>o.contextId===contextId&&o.clueId===(body.clueId||null))
      if(duplicate?.decision===decision&&duplicate?.reason===reason)return [{ok:true,override:duplicate}]
      const record={contextId,id:'OV09-'+randomUUID().slice(0,8).toUpperCase(),clueId:typeof body.clueId==='string'?body.clueId.slice(0,32):null,decision,reason,at:new Date().toISOString()}
      const next=[record,...list].slice(0,200)
      writeFileSync(ovFile+'.tmp',JSON.stringify(next,null,2),{mode:0o600})
      renameSync(ovFile+'.tmp',ovFile)
      return [{ok:true,override:record}]
    }
    if(key==='POST /api/live-synth'){
      try{return [runLiveSynth09(body)]}
      catch(e){requireInput(false,e.message,e.message===refusal?422:(e.status||400))}
    }
    const route=path.match(/^\/api\/images\/([A-Za-z0-9-]+)(\/review)?$/)
    if(route){
      const row=rows.find(r=>r.id===route[1])
      requireInput(row,'图片不存在',404)
      if(!route[2]&&method==='GET')return [image(row),'image/png']
      if(route[2]&&method==='PATCH'){
        bodyKeys(body,['review']);requireInput(statuses.includes(body.review))
        row.review=body.review;save();return [row]
      }
    }
    if(key==='POST /api/export'){
      bodyKeys(body,['ids','query'])
      const found=search(body.query??{}).results
      const set=body.ids==null?null:new Set(Array.isArray(body.ids)?body.ids:[])
      const chosen=set?found.filter(r=>set.has(r.id)):found
      requireInput(chosen.length&&(!set||set.size===chosen.length),'请先选择本次命中的图片')
      const files=chosen.map(r=>[r.id+'.png',image(r)])
      files.push(['线索清单.json',Buffer.from(JSON.stringify({notice,usage:'平安街区 · 公开模拟版 · 仅使用合成样例',results:chosen},null,2))])
      return [zip(files),'application/zip']
    }
    if(key==='POST /api/sync-board'){
      bodyKeys(body,['ids','query'])
      const found=search(body.query??{}).results
      const set=body.ids==null?null:new Set(Array.isArray(body.ids)?body.ids:[])
      const chosen=set?found.filter(r=>set.has(r.id)):found
      requireInput(chosen.length&&(!set||set.size===chosen.length),'请先选择需要同步的线索图片')
      requireInput(chosen.every(r=>/^S\d{3}$/.test(r.id)&&r.review!=='排除'),'仅支持未排除的内置合成样例')
      const clues=chosen.map(r=>({
        id:r.id,
        time:r.time,
        camera:r.camera,
        cameraName:cameras[Number(r.camera.at(-1))-1]||r.camera,
        review:r.review,
        features:r.people.map(describe).join(' ｜ '),
        source:r.source,
        notice
      }))
      const syncFile=join(dir,'board-sync.json')
      writeFileSync(syncFile+'.tmp',JSON.stringify({categoryCode:'#09',notice,syncedAt:new Date().toISOString(),clues},null,2),{mode:0o600})
      renameSync(syncFile+'.tmp',syncFile)
      const batch=clues.map(c=>c.id).sort().join(',')
      if(!syncing.has(batch))syncing.set(batch,Promise.resolve().then(()=>pushBoard(clues)).catch(()=>null).finally(()=>syncing.delete(batch)))
      const boardRes=await syncing.get(batch)
      const pushedToBoard=!!(boardRes?.pushedToBoard&&boardRes.boardAlertId)
      return [{
        ok:true,
        count:clues.length,
        pushedToBoard,
        boardAlertId:pushedToBoard?boardRes.boardAlertId:null,
        boardUrl:'',
        message:pushedToBoard
          ?'看板已接收 '+clues.length+' 张合成抓拍的摘要，等待人工复核'
          :'已保存 '+clues.length+' 条本机线索，看板尚未确认接收',
        clues
      }]
    }
    requireInput(false,'接口不存在',404)
  }
  return async function handler(req,res){
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    try{
      const {host,origin}=req.headers
      requireInput(isAllowedHost(host)&&(!origin||origin==='http://'+host),'仅允许本机或局域网同源请求',403)
      let body={}
      if(req.method!=='GET'){
        requireInput(req.headers['content-type']?.split(';')[0]==='application/json','需要 JSON',415)
        const reqPath=req.url.split('?')[0]
        const isLiveSynth=reqPath==='/api/live-synth'
        const maxBytes=isLiveSynth?16384:14*1024*1024
        const cl=Number(req.headers['content-length'])
        if(Number.isFinite(cl)&&cl>maxBytes)requireInput(false,isLiveSynth?'请求体超过 16KB 上限':'图片过大',413)
        let size=0
        const parts=[]
        for await(const part of req){
          size+=part.length;requireInput(size<=maxBytes,isLiveSynth?'请求体超过 16KB 上限':'图片过大',413)
          parts.push(part)
        }
        try{body=JSON.parse(Buffer.concat(parts))}catch{requireInput(false)}
      }
      const [payload,type,status=200]=await api(req.method,req.url.split('?')[0],body)
      if(type==='application/zip')res.setHeader('Content-Disposition','attachment; filename="clues.zip"')
      res.writeHead(status,{'Content-Type':type||'application/json; charset=utf-8'})
      res.end(type?payload:JSON.stringify(payload))
    }catch(e){
      res.writeHead(e.status||500,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify({error:e.status?e.message:'本地处理失败，请检查数据目录'}))
    }
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8809)
  createServer(createApp()).listen(port,'127.0.0.1',()=>console.log('本地检索 http://127.0.0.1:'+port))
}
