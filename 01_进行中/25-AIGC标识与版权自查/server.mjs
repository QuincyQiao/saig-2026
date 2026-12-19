import {closest,visualKey} from './lib/visual.mjs'
import { SqlLog, batch, dbPath } from './sqlite-store.mjs';
import {workOrders} from './lib/work-order.mjs';
import {staffAccess} from './lib/staff-access.mjs';
import {createServer} from 'node:http'
import {existsSync,readFileSync,mkdirSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash,randomUUID} from 'node:crypto'
import {inspect,appendMark,metadata,Denied,classifyArtwork} from './lib/image.mjs'
import {judgeCompliance,createJudgeAuditStore,registeredInput} from './lib/judge.mjs'
import {samples} from './generate.mjs'
import {qrSvg} from './lib/qr.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const sha=b=>createHash('sha256').update(b).digest('hex')
const now=()=>new Date().toISOString()
const sampleFile=name=>readFileSync(join(root,'samples',name))
const columns={id:'作品编号',name:'文件名',sha256:'文件 SHA-256',type:'作品类型',source:'素材来源声明',license:'版权许可类型',visible:'显式角标',implicit:'隐式标识',conclusion:'自查结论',compliance_conclusion:'合规分级',format:'格式',action:'操作',parent:'原件 SHA-256',time:'登记时间'}

export function stripBasePath(rawPath){
  const cleanPath=String(rawPath||'/').split('?')[0]
  return cleanPath.replace(/^\/saig26\/run\/[^/]+(?:\/~[^/]+)?(?=\/|$)/,'')||'/'
}

function extractBasePrefix(rawPath){
  const cleanPath=String(rawPath||'/').split('?')[0]
  const m=cleanPath.match(/^(\/saig26\/run\/[^/]+\/~[^/]+)(?=\/|$)/)
  return m?m[1]:''
}

function normalizeHost(h){
  return String(h||'').trim().toLowerCase()
}

function isAllowedOrigin(req){
  if(!req.headers.origin)return true
  let originUrl
  try{originUrl=new URL(req.headers.origin)}catch{return false}
  const originHost=normalizeHost(originUrl.host)
  const originHostname=normalizeHost(originUrl.hostname)
  const allowedHosts=new Set(
    [
      req.headers.host,
      ...(req.headers['x-forwarded-host']?String(req.headers['x-forwarded-host']).split(','):[])
    ].filter(Boolean).map(normalizeHost)
  )
  if(allowedHosts.has(originHost))return true
  // 兼容反代剥离默认端口（:443 / :80）后的 host 比对
  for(const h of allowedHosts){
    if(h===originHostname&&(originUrl.port===''||originUrl.port==='443'||originUrl.port==='80'))return true
  }
  const trustProxy=Boolean(process.env.SAIG_AI_SOCKET)||process.env.SAIG_TRUST_PROXY==='1'
  if(trustProxy&&(req.headers['sec-fetch-site']==='same-origin'||originHost==='example.invalid'||originHost.endsWith('.example.invalid'))){
    return true
  }
  return false
}

function csv(rows){
  function quote(v){
    let s=v==null?'待复核':typeof v==='boolean'?(v?'已检出':'未检出'):String(v)
    if(/^\s*[=+@-]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  return '\ufeff'+[Object.values(columns),...rows.map(r=>Object.keys(columns).map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n'
}
function clean(s,fallback='待确认'){
  return typeof s==='string'&&s.trim()?s.replace(/[\x00-\x1f]/g,' ').trim().slice(0,180):fallback
}
const forbidden=/strip|remove|eras|delet|overwrit|replac|clear|wipe|mask.mark|去除|删除|擦除|抹掉|覆盖/i
function checkIntent(data){
  if(!data||typeof data!=='object')return
  const pending=[data]
  while(pending.length){
    const obj=pending.pop()
    for(const [key,value] of Object.entries(obj)){
      if(forbidden.test(key)||(/^(action|operation|mode|method|intent|op)$/i.test(key)&&forbidden.test(String(value))))throw new Denied('禁止去除或覆盖标识')
      if(value&&typeof value==='object')pending.push(value)
    }
  }
}
async function readRequest(req){
  const chunks=[]
  let total=0
  for await(const chunk of req){
    if((total+=chunk.length)>40*1024*1024)throw Error('请求超过大小限制')
    chunks.push(chunk)
  }
  const data=JSON.parse(Buffer.concat(chunks).toString()||'{}')
  checkIntent(data)
  return data
}

const STATIC_ASSETS=new Map([
  ['/',['index.html','text/html']],
  ['/index.html',['index.html','text/html']],
  ['/app.js',['app.js','text/javascript']],
  ...['ui-theme.js','ui-theme.css','audit-paper.js','presentation.js','audit-paper.css','registry.css'].map(f=>['/'+f,[f,f.endsWith('.css')?'text/css':'text/javascript']]),
  ['/style.css',['style.css','text/css']],
  ['/qr-browser.js',['qr-browser.js','text/javascript']],
  ['/demo-autoplay.js',['demo-autoplay.js','text/javascript']],
  ['/demo-autoplay.css',['demo-autoplay.css','text/css']],
  ['/brand-logo.png',['brand-logo.png','image/png']]
])

const SEAL_META={
  COMPLIANT_PASS:{title:'检出画面角标与文件标识',subtitle:'请核对字段完整性，来源登记不证明使用许可'},
  ORIGINAL_VERIFIED:{title:'未检出明确生成信号',subtitle:'未检出标识不代表权属或原创性已获确认'},
  LABEL_REQUIRED:{title:'标识不完整 · 建议补齐合规副本',subtitle:'请回到工作台补全显隐双标后再交付出版/印刷'},
  HIGH_RISK_BLOCKED:{title:'版权高危拦截 · 禁止发布',subtitle:'存在版权或授权红线风险，暂不予合规放行'}
}

function buildPublicCredential(row,allRecords){
  const code=row.classification?.code||(row.visible&&row.implicit&&row.complete?'COMPLIANT_PASS':'LABEL_REQUIRED')
  const sealBase=SEAL_META[code]||SEAL_META.LABEL_REQUIRED
  const all=[...allRecords.values()]
  const parentRow=row.parent?all.find(r=>r.sha256===row.parent):null
  const childRow=!row.parent?all.find(r=>r.parent===row.sha256):null
  const nodes=[]
  if(row.parent){
    nodes.push({
      role:'原始作品底稿',
      sha256:row.parent,
      name:parentRow?.name||row.name.replace(/-AIGC(\.[^.]+)$/i,'$1'),
      action:parentRow?.action||'原件登记',
      time:parentRow?.time||row.time
    })
    nodes.push({
      role:'补标合规副本',
      sha256:row.sha256,
      name:row.name,
      action:row.action||'补标副本',
      time:row.time
    })
  }else if(childRow){
    nodes.push({
      role:'原始作品底稿',
      sha256:row.sha256,
      name:row.name,
      action:row.action||'原件登记',
      time:row.time
    })
    nodes.push({
      role:'补标合规副本',
      sha256:childRow.sha256,
      name:childRow.name,
      action:childRow.action||'补标副本',
      time:childRow.time
    })
  }else{
    nodes.push({
      role:row.implicit?'已标合规登记件':'待补标登记件',
      sha256:row.sha256,
      name:row.name,
      action:row.action||'查验登记',
      time:row.time
    })
  }
  const sampleHit=samples.find(s=>s.name===row.name)
  const meta=row.record?{
    Label:row.record.Label??'',
    ContentProducer:row.record.ContentProducer??'',
    ProduceID:row.record.ProduceID??'',
    ReservedCode1:row.record.ReservedCode1??'',
    ContentPropagator:row.record.ContentPropagator??'',
    PropagateID:row.record.PropagateID??'',
    ReservedCode2:row.record.ReservedCode2??''
  }:null
  return {
    ok:true,
    readonly:true,
    id:row.id,
    title:row.name,
    format:row.format,
    width:row.width,
    height:row.height,
    type:row.type,
    source:row.source,
    license:row.license,
    action:row.action,
    time:row.time,
    samplePreviewUrl:sampleHit?'./samples/'+encodeURIComponent(sampleHit.name):null,
    seal:{
      status:code,
      title:sealBase.title,
      subtitle:sealBase.subtitle,
      issuer:'江岸区墨以文化 · AIGC 版权与标识核验平台',
      verifiedAt:row.time
    },
    visible:row.visible,
    visibleSide:row.box?.side||null,
    implicit:row.implicit,
    complete:Boolean(row.complete),
    sources:Array.isArray(row.sources)?row.sources:[],
    metadata:meta,
    lineage:{
      currentSha256:row.sha256,
      parentSha256:row.parent||null,
      childSha256:childRow?.sha256||null,
      nodes
    }
  }
}

export function makeServer(dir=join(root,'data'),options={}){
  mkdirSync(dir,{recursive:true})
  const orders=workOrders(dir);
  const access=staffAccess({appId:'moyi-25',appTitle:'标识与版权自查',dataDir:dir,env:options.env||process.env});
  const streams=new Map()
  function stream(key){
    if(!streams.has(key))streams.set(key,new SqlLog(join(dir,key+'.jsonl')))
    return streams.get(key)
  }
  const read=key=>stream(key).read()
  const save=(key,row)=>stream(key).append(row)
  function disclose(entry,audit){
    const many=[[stream('disclosures').name,JSON.stringify(entry)],[stream('audit').name,JSON.stringify(audit)]]
    batch(dbPath(dir),[{sql:'INSERT INTO events(stream,value) VALUES(?,?)',many}],{write:true})
    disclosures.set(entry.id,entry)
  }
  const records=new Map(read('records').map(row=>[row.id,row]))
  const file=dbPath(dir)
  batch(file,[],{setup:[
    'CREATE TABLE IF NOT EXISTS marked_artwork(id TEXT PRIMARY KEY, ratio REAL NOT NULL, pattern TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS by_ratio ON marked_artwork(ratio)'
  ],write:true})
  const judgeStore=createJudgeAuditStore(options.judgeAuditPath||join(dir,'judge-audit.json'))

  const disclosures=new Map(read('disclosures').map(item=>[item.id,item]))
  // Publishing is an explicit, per-version action. A change to a declaration invalidates the old grant.
  const version=row=>sha(JSON.stringify([row.id,row.time,row.sha256,row.name,row.source,row.type,row.license]))
  const publicRow=row=>/^MY-\d+$/.test(row.id)||disclosures.get(row.id)?.version===version(row)
  function resolvePublicRecord(rawId,preview=false){
    const id=clean(String(rawId||''),'')
    if(!id)return null
    const existing=records.get(id)
    if(existing){
      if(!publicRow(existing)&&!preview)return null
      const visible=preview?records:new Map([...records].filter(([,row])=>publicRow(row)))
      const credential=buildPublicCredential(existing,visible)
      // A coincident filename alone is not evidence of identical bytes.
      const sample=samples.find(s=>s.name===existing.name)
      if(!sample||sha(sampleFile(sample.name))!==existing.sha256)credential.samplePreviewUrl=null
      return credential
    }
    const m=id.match(/^(?:sample|MY)-(\d{1,2})$/i)
    if(m){
      const idx=Number(m[1])-1
      if(idx>=0&&idx<samples.length){
        const s=samples[idx]
        const b=sampleFile(s.name)
        const sourceHint=s.visible||s.implicit?'AI 辅助合成':'自制程序绘图'
        const info=inspect(b,null,false,{name:s.name,type:'插画',source:sourceHint,license:'自有版权'})
        const virtualRow={
          id,
          name:s.name,
          sha256:sha(b),
          type:'插画',
          source:sourceHint,
          license:'自有版权',
          ...info,
          action:'样本公示查验',
          parent:'',
          time:'2026-12-18T08:00:00.000Z'
        }
        return buildPublicCredential(virtualRow,records)
      }
    }
    return null
  }

  function register(b,input,info,action='查验',parent='',id=randomUUID(),sample=false){
    const existing=records.get(id)
    const row={id,name:clean(input.name,'未命名'),sha256:sha(b),type:clean(input.type,'数字图像'),source:clean(input.source),license:clean(input.license),declaration:clean(input.declaration,''),...info,action,parent,time:now()}
    if(sample&&existing?.sha256===row.sha256&&existing.conclusion===row.conclusion)return existing
    const pattern=!sample&&info[visualKey]
    if(pattern && (row.implicit||row.visible===true)){
      batch(file,[
        {sql:'INSERT INTO events(stream,value) VALUES(?,?)',args:[stream('records').name,JSON.stringify(row)]},
        {sql:'INSERT INTO marked_artwork VALUES(?,?,?)',args:[id,info.width/info.height,pattern.toString('hex')]}
      ],{write:true})
    }else{
      if(pattern){
        const ratio=info.width/info.height
        const [matches]=batch(file,[{sql:'SELECT id,pattern FROM marked_artwork WHERE ratio BETWEEN ? AND ? ORDER BY rowid DESC',
          args:[ratio*.98,ratio*1.02],read:true}])
        const previous=closest(pattern,matches)
        if(previous){
          // This comparison is a private lead, not a recovered label or proof of ownership.
          row.historyMatch=previous
          row.classification=classifyArtwork({...info,historyMatch:previous},input)
          row.compliance_conclusion=row.classification.label
          row.copyright_flags=row.classification.risk_flags
        }
      }
      save('records',row)
    }
    records.set(id,row)
    return row
  }

  return createServer(async(req,res)=>{
    const method=req.method
    let path='',fingerprint=''
    function send(body,type='application/json; charset=utf-8',status=200){
      res.writeHead(status,{
        'Content-Type':type,
        'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
      })
      if(method==='HEAD')return res.end()
      res.end(Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body))
    }
    try{
      const url=new URL(req.url,'http://localhost')
      path=stripBasePath(decodeURIComponent(url.pathname))
      if(method==='DELETE'||forbidden.test(path)||forbidden.test(url.search))throw new Denied('禁止删除、擦除或覆盖标识')
      checkIntent(Object.fromEntries(url.searchParams))
      if(!isAllowedOrigin(req))throw new Denied('仅允许本机同源操作')
      if(method==='GET'&&path==='/'&&!url.pathname.endsWith('/')){
        res.writeHead(302,{Location:url.pathname+'/'+url.search});return res.end()
      }
      if(await access.handle(req,res,url,path,{
        privateApi:path.startsWith('/api/')&&!path.startsWith('/api/public/')&&path!=='/api/health'&&!/^\/api\/records\/[^/]+\/verify-qr\.svg$/.test(path),
        privatePage:['/','/index.html'].includes(path)&&url.searchParams.get('view')!=='verify'
      }))return

      if(path==='/api/workflow/policy')return send(await orders.policy(req,readRequest))
      if(method==='GET'||method==='HEAD'){
        if(path==='/api/health'){
          return send({
            ok:true,
            storage:'sqlite', service:'25-aigc-copyright-selfcheck',
            samples:samples.length,
            aiSocket:Boolean(process.env.SAIG_AI_SOCKET),
            records:records.size,
            judgements:judgeStore.count(),
            overrides:judgeStore.overrideCount()
          })
        }
        if(path==='/api/audit')return send(read('audit').reverse())
        const scope=path.match(/^\/api\/records\/([^/]+)\/publication$/)
        if(scope){
          const row=records.get(scope[1])
          return row?send({ok:true,public:publicRow(row),version:version(row)}):send({error:'无此凭证'},undefined,404)
        }
        if(path==='/api/ai/judgements'){
          const limit=Number(url.searchParams.get('limit')||20)
          return send({
            ok:true,
            total:judgeStore.count(),
            overrideCount:judgeStore.overrideCount(),
            items:judgeStore.list(limit)
          })
        }
        if(['/api/records','/api/export.json','/api/export.csv'].includes(path)){
          const rows=[...records.values()].reverse()
          if(path.startsWith('/api/export'))res.setHeader('Content-Disposition','attachment; filename="copyright.'+path.split('.').pop()+'"')
          return path.endsWith('csv')?send(csv(rows),'text/csv; charset=utf-8'):send(rows)
        }
        const pubMatch=path.match(/^\/api\/public\/verify\/([^/]+)$/)
        if(pubMatch){
          const cred=resolvePublicRecord(decodeURIComponent(pubMatch[1]),access.authorized(req,url))
          if(!cred)return send({ok:false,error:'未找到对应的公开查验凭证'},undefined,404)
          return send(cred)
        }
        const qrMatch=path.match(/^\/api\/records\/([^/]+)\/verify-qr\.svg$/)
        if(qrMatch){
          const recId=decodeURIComponent(qrMatch[1])
          const cred=resolvePublicRecord(recId)
          if(!cred)return send({ok:false,error:'作品登记记录不存在'},undefined,404)
          const prefix=extractBasePrefix(url.pathname)||(req.headers['x-forwarded-prefix']?String(req.headers['x-forwarded-prefix']).replace(/\/+$/,''):'')
          const fwdHost=req.headers['x-forwarded-host']?String(req.headers['x-forwarded-host']).split(',')[0].trim():''
          const reqHost=fwdHost||req.headers.host||''
          const proto=(req.headers['x-forwarded-proto']?String(req.headers['x-forwarded-proto']).split(',')[0].trim():'')||(reqHost.includes('example.invalid')?'https':'http')
          const queryPart='/?view=verify&id='+encodeURIComponent(recId)
          const fullUrl=reqHost?`${proto}://${reqHost}${prefix}${queryPart}`:`${prefix}${queryPart}`
          let svg
          try{
            svg=qrSvg(fullUrl,{border:3,color:'#1E1D1A',background:'#FFFDF8',label:'扫码验真 '+recId})
          }catch{
            svg=qrSvg(queryPart,{border:3,color:'#1E1D1A',background:'#FFFDF8',label:'扫码验真 '+recId})
          }
          return send(svg,'image/svg+xml; charset=utf-8')
        }
        if(path==='/verify'||/^\/verify\/[^/]+$/.test(path)){
          let html=readFileSync(join(root,'public','index.html'),'utf8')
          if(path.startsWith('/verify/'))html=html.replace(/(href|src)="\.\//g,'$1="../')
          return send(html,'text/html; charset=utf-8')
        }
        const asset=STATIC_ASSETS.get(path)||STATIC_ASSETS.get(path.replace(/^\/verify(?=\/)/,''))
        if(asset)return send(readFileSync(join(root,'public',asset[0])),asset[1].startsWith('image/png')?asset[1]:asset[1]+'; charset=utf-8')
        const samplePath=path.replace(/^\/verify(?=\/samples\/)/,'')
        const sample=samples.find(s=>'/samples/'+s.name===samplePath)
        if(sample)return send(sampleFile(sample.name),sample.name.endsWith('.png')?'image/png':'image/jpeg')
      }

      if(method==='POST'||method==='PATCH'||method==='PUT'){
        const input=await readRequest(req)

        const disclosure=path.match(/^\/api\/records\/([^/]+)\/publish$/)
        if(method==='POST'&&disclosure){
          const row=records.get(disclosure[1])
          if(!row)return send({error:'凭证不存在'},undefined,404)
          if(input.confirmed!==true||input.version!==version(row))return send({error:'请核对当前版本并本人确认公示'},undefined,409)
          if(row.classification?.code==='HIGH_RISK_BLOCKED')throw new Denied('存在版权风险，暂不公示')
          if(!publicRow(row)){
            const entry={id:row.id,version:version(row),at:now()}
            disclose(entry,{time:entry.at,method,path,status:200,sha256:row.sha256,reason:'经本人确认，公示只读凭证'})
          }
          return send({ok:true,public:true})
        }
        if(method==='POST'&&path==='/api/batch'){
          const batch=()=>{
          const rows=samples.map((s,i)=>{
            const b=sampleFile(s.name)
            const sourceHint=s.visible||s.implicit?'AI 辅助合成':'自制程序绘图'
            const info=inspect(b,null,false,{name:s.name,type:'插画',source:sourceHint,license:'自有版权'})
            const row=register(b,{name:s.name,type:'插画',source:sourceHint,license:'自有版权'},info,'样本查验','','MY-'+String(i+1).padStart(2,'0'),true)
            return {...row,expected:{visible:s.visible,implicit:s.implicit},correct:info.visible===s.visible&&info.implicit===s.implicit}
          })
          return {rows,correct:rows.filter(r=>r.correct).length,total:rows.length}
          }
          return send(await orders.once(req,path,input,{
            run:()=>({ref:'samples',data:batch()}),
            restore:batch
          }))
        }

        if(method==='POST'&&path==='/api/ai/judge'){
          // Bind both single and batch checks to the same server-side evidence.
          const versions=[]
          function bind(item) {
            if(!item || typeof item!=='object' || Array.isArray(item))throw Error('作品格式不正确')
            const id=item.recordId??item.scan?.id
            if(id===undefined)return item
            const rec=typeof id==='string'&&records.get(id.trim())
            if(!rec)throw Object.assign(Error('登记记录不存在'),{statusCode:404})
            versions.push(version(rec))
            return registeredInput(rec)
          }
          let payload
          if(Array.isArray(input.items)){
            if(!input.items.length || input.recordId || input.scan?.id)throw Error('请提供独立的批量查验列表')
            payload={items:input.items.map(bind)}
          }else payload=bind(input)
          return send(await orders.once(req,path,{input,versions},{routine:false,
            restore:id=>judgeStore.get(id),
            async run(){
              const verdict=await judgeCompliance(payload)
              const saved=judgeStore.recordJudgement(verdict,{
                name:payload.name||payload.filename||payload.sampleName||verdict.inspection?.name,
                source:payload.source, license:payload.license
              })
              return {ref:saved.id,data:saved}
            }
          }))
        }

        if(method==='POST'&&path==='/api/ai/judge/override'){
          const result=judgeStore.applyOverride(input)
          if(!result.ok){
            if(result.statusCode===403)save('audit',{time:now(),method,path,status:403,sha256:'',reason:result.error})
            return send({ok:false,error:result.error},undefined,result.statusCode)
          }
          save('audit',{
            time:now(),
            method,
            path,
            status:200,
            sha256:result.judgement.id,
            reason:`人工覆写留痕：${result.judgement.overrides.at(-1).from} → ${result.judgement.decision}`
          })
          return send({ok:true,judgement:result.judgement})
        }

        if(method==='PATCH'&&path.startsWith('/api/records/')){
          const r=records.get(path.split('/').at(-1))
          if(!r)return send({error:'记录不存在'},undefined,404)
          if(Object.keys(input).some(k=>!['source','license','type'].includes(k)))throw new Denied('只允许更新来源、许可和作品类型')
          const row={...r}
          for(const k of Object.keys(input))row[k]=clean(input[k],r[k])
          // Updating a description is not a means of removing an existing redline.
          const cls=r.classification?.code==='HIGH_RISK_BLOCKED'?r.classification:
            classifyArtwork(row,{name:row.name,type:row.type,source:row.source,license:row.license,declaration:row.declaration})
          row.classification=cls
          row.compliance_conclusion=cls.label
          row.copyright_flags=cls.risk_flags
          save('records',row);records.set(r.id,row)
          return send(row)
        }

        if(method==='POST'&&['/api/inspect','/api/mark'].includes(path)){
          const b=Buffer.from(input.image??'','base64')
          if(!b.length||b.length>24*1024*1024)throw Error('请选择 24 MB 以内的图片')
          fingerprint=sha(b)
          const meta={name:clean(input.name,'未命名'),type:clean(input.type,'数字图像'),source:clean(input.source),license:clean(input.license),declaration:clean(input.declaration||'','')}
          const info=inspect(b,input.preview,path==='/api/mark',meta)
          const replay={fingerprint,...meta,placement:input.placement,owned:input.owned,producer:input.producer,
            preview:input.preview&&sha(JSON.stringify(input.preview))}
          if(path==='/api/inspect')return send(await orders.once(req,path,replay,{
            run(){const row=register(b,input,info);return {data:row,ref:row.id}},
            restore:id=>records.get(id)
          }))
          if(info.classification?.code==='HIGH_RISK_BLOCKED')throw new Denied('命中版权高危红线，禁止补标为自有作品')
          if(input.owned!==true||input.license!=='自有版权'||['待确认','公有领域','已获授权'].includes(clean(input.source))||!clean(input.producer,''))throw new Denied('仅可为已确认自有的作品补标，请填写来源、许可和生成服务提供者')
          function marked(id,existing){
            const record=existing?.record||metadata(clean(input.producer),id)
            const output=appendMark(b,record,input.placement)
            const after=inspect(output,input.preview,false,meta)
            if(existing&&sha(output)!==existing.sha256)throw new Denied('本次读回与原记录不一致，已中止')
            const ext=after.format==='PNG'?'png':after.format==='SVG'?'svg':'jpg'
            const name=clean(input.name,'作品').replace(/\.(png|jpe?g|svg)$/i,'')+'-AIGC.'+ext
            const row=existing||register(output,{...input,name},after,'补标副本',fingerprint,id)
            if(!existing)save('audit',{time:now(),method,path,status:200,sha256:fingerprint,reason:'仅新增隐式标识，原字节未篡改且读回一致',result:row.sha256})
            return {row,record,verified:true,image:output.toString('base64')}
          }
          return send(await orders.once(req,path,replay,{
            run(){const id=randomUUID();return {ref:id,data:marked(id)}},
            restore(id){
              const existing=records.get(id)
              if(!existing)throw new Denied('无法核对原登记记录')
              return marked(id,existing)
            }
          }))
        }
      }
      send({error:'未提供该操作'},undefined,404)
    }catch(e){
      const status=e instanceof Denied?403:(e?.statusCode||400)
      if(status===403)save('audit',{time:now(),method,path:path.slice(0,200),status,sha256:fingerprint,reason:e.message})
      send({error:status===403||/[\u4e00-\u9fff]/.test(e.message)?e.message:'图片或请求格式异常，未写入'},undefined,status)
    }
  })
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const port=Number(process.env.PORT||8825)
  const host=process.env.HOST||'0.0.0.0'
  makeServer().listen(port,host,()=>console.log('墨以 · http://'+(host==='0.0.0.0'?'127.0.0.1':host)+':'+port))
}
