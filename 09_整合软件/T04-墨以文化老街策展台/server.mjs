import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, find, id, now, root, sha } from './lib/common.mjs';
import { defaultDir, openStore } from './lib/store.mjs';
import { seed } from './lib/seed.mjs';
import { qrSvg } from './lib/qr.mjs';
import { answerStream } from './lib/sentence-stream.mjs';
import { ask, buildings as originals, catalogSources, customBuilding, meta } from './lib/heritage.mjs';
import { createEnterpriseKit, toCsv } from './lib/enterprise-kit.mjs';
import { generate, generateVariantArt, art, provenanceCsv, isImageAiAvailable } from './lib/craft.mjs';
import { resolveArtwork } from './lib/art.mjs';
import { processFile, batchSamples, ledgerCsv, removalIntent, samples } from './lib/compliance.mjs';
import { editor, saveEdition } from './lib/editions.mjs';
import { once, policy, prepare, prepared } from './lib/workflow.mjs';
import { createActivity, validateSession, dueReminders, registrationReceipt, eventScope, eventView, lookup, poster, register, remind, summary } from './lib/events.mjs';
import { judge, audit, override } from './lib/judge.mjs';

const suite=JSON.parse(fs.readFileSync(path.join(root,'suite.json')));
const {version}=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',png:'image/png',
  jpg:'image/jpeg',jpeg:'image/jpeg',mp3:'audio/mpeg',json:'application/json',pdf:'application/pdf',csv:'text/csv'};
const roomPath=/^\/saig26\/(?:suite|run)\/T04\/~([a-zA-Z0-9_-]{1,128})(?=\/|$)/;
export function stripBasePath(pathname) {return pathname.replace(roomPath,'')||'/';}
export function getBaseUrl(req) {
  const proto=req.headers['x-forwarded-proto']?.split(',')[0]==='https'||req.socket.encrypted?'https':'http';
  const host=String(req.headers['x-forwarded-host']||req.headers.host||'127.0.0.1').split(',')[0].trim();
  check(/^(?:[a-z\d.-]+|\[[\da-f:]+\])(?::\d{1,5})?$/i.test(host),'Host 无效');
  return `${proto}://${host}`;
}
async function readBody(req,max) {
  let total=0;const chunks=[];
  for await(const chunk of req){
    total+=chunk.length;
    check(total<=max,'请求过大',413);
    chunks.push(chunk);
  }
  if(!total)return {};
  let body;
  try {body=JSON.parse(Buffer.concat(chunks).toString());}catch{check(false,'JSON 无效');}
  check(body&&typeof body==='object'&&!Array.isArray(body),'请输入 JSON 对象');
  return body;
}
function send(res,format,content,filename,status=200) {
  const charset=['html','js','css','svg','json','csv'].includes(format)?'; charset=utf-8':'';
  res.setHeader('Content-Type',types[format]+charset);
  if(filename)res.setHeader('Content-Disposition',`attachment; filename="${filename}"`);
  res.setHeader('Content-Length',Buffer.byteLength(content));
  res.writeHead(status);res.end(content);
}
function staticFile(req,res,route) {
  const rel=route==='/'?'index.html':route.slice(1);
  const sample=rel.startsWith('samples/');
  const folder=path.join(root,sample?'samples':'public');
  const name=sample?rel.slice(8):rel;
  const ext=path.extname(name).slice(1).toLowerCase();
  check(!sample||samples.includes(name),'未找到样本',404);
  check(['html','css','js','svg','webp','png','jpg','jpeg','mp3','json'].includes(ext),'未找到文件',404);
  check(name.split('/').every(p=>p&&!p.startsWith('.')),'路径无效',404);
  const file=path.resolve(folder,name);
  check(file.startsWith(folder+path.sep)&&fs.existsSync(file)&&fs.realpathSync(file).startsWith(fs.realpathSync(folder)+path.sep)
    &&fs.statSync(file).isFile(),'未找到文件',404);
  const bytes=fs.readFileSync(file);
  if(ext==='mp3'){
    res.setHeader('Accept-Ranges','bytes');
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    if(range){
      const start=Number(range[1]),end=Math.min(Number(range[2]||bytes.length-1),bytes.length-1);
      check(start<=end,'音频区间无效',416);
      res.setHeader('Content-Range',`bytes ${start}-${end}/${bytes.length}`);
      return send(res,ext,bytes.subarray(start,end+1),null,206);
    }
  }
  send(res,ext,bytes);
}
function visitorRole(req,q,body,route,enterpriseKit) {
  const roles=[req.headers['x-t04-role'],...q.getAll('role'),body.role].filter(v=>v!==undefined);
  if(roles.some(r=>r!=='curator'))return true;
  const {commercialMode,staff}=enterpriseKit.getSession(req);
  if(commercialMode||process.env.T04_CURATOR_TOKEN||staff)return staff?.role!=='curator';
  // 未指定端别时，不能读取报名、问答或实时私有数据，也不能代签。
  return !roles.length && (route==='/api/heritage/qa-log'||route==='/api/events'||route.startsWith('/api/events/activities'));
}
function activityChange(db,a,type='activity_updated') {
  const {remaining}=eventView(db,a,true);
  const patch=type==='activity_updated'?{activityId:a.id,...(a.buildingIds.length?{buildingId:a.buildingIds[0]}:{})}:{};
  db.change(type,{activityId:a.id,remaining},patch);
}
function notify(enterpriseKit,db,a,event) {
  const {registered,checkedIn,remaining}=eventView(db,a,false);
  // 群内只发送本活动统计，不附票码、姓名或联系方式。
  enterpriseKit.dispatchWebhook(event,{
    title:event==='registration_created'?'活动新报名':'现场核销',
    summary:`${a.title} · 已报名 ${registered} 人，已核销 ${checkedIn} 人，剩余 ${remaining} 个名额`,
    payload:{activityId:a.id,registered,checkedIn,remaining}
  }).catch(()=>console.warn('活动群通知未能写入推送日志'));
}
function deploymentFiles() {
  const names=['Dockerfile','docker-compose.yml','.env.example','start-enterprise.sh'];
  return Object.fromEntries(names.filter(n=>fs.existsSync(path.join(root,n))).map(n=>[n,fs.readFileSync(path.join(root,n),'utf8')]));
}
export function createServer({dataDir=defaultDir(),heartbeatMs=15000}={}) {
  const rooms=new Map();
  function load(room='') {
    if(!rooms.has(room)){
      const dbDir=room?path.join(dataDir,'rooms',sha(room)):dataDir;
      const db=openStore(dbDir,heartbeatMs);
      if(!db.data.workspace)seed(db);
      const enterpriseKit=createEnterpriseKit({
        appId:suite.id,appTitle:suite.title,port:8904,dataDir:dbDir,
        roles:suite.roles,adminRoles:['curator'],syntheticOnly:false,
        legacyToken:()=>process.env.T04_CURATOR_TOKEN,deploymentFiles,
        webhookEvents:['registration_created','checkin_updated'],
        onGoLiveReset:db.goLive,getBackupPayload:db.backup,applyRestorePayload:db.restore
      });
      rooms.set(room,{db,enterpriseKit});
    }
    return rooms.get(room);
  }
  load();
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Content-Security-Policy',csp);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    const ok=value=>send(res,'json',JSON.stringify({ok:true,...value}));
    const download=(format,data,key)=>send(res,format,data,key+'.'+format);
    const {method}=req;
    let db,compliance=false;
    try {
      const raw=req.url.split('?')[0];
      let pathname;
      try{pathname=decodeURIComponent(raw);}catch{check(false,'URL 编码无效');}
      check(!/[\\\0]/.test(pathname)&&!pathname.split('/').some(s=>s==='..'||s==='.'),'路径无效',404);
      const forwarded=String(req.headers['x-forwarded-prefix']||'').replace(/\/$/,'');
      const match=forwarded.match(roomPath);
      const prefix=pathname.match(roomPath) || (match?.[0]===forwarded?match:null);
      const route=stripBasePath(pathname);
      const q=new URLSearchParams(req.url.includes('?')?req.url.slice(req.url.indexOf('?')+1):'');
      const get=method==='GET',post=method==='POST',patch=method==='PATCH';
      if((get||method==='HEAD')&&pathname===prefix?.[0]){
        // 相对资源必须在房间内解析，不能等 app.js 加载后才补斜杠。
        res.writeHead(302,{Location:pathname+'/'+req.url.slice(raw.length)});
        return res.end();
      }
      if(!route.startsWith('/api/')){
        check(get||method==='HEAD','只读资源',405);
        if(route==='/manifest.json')return send(res,'json',JSON.stringify({
          name:suite.title,short_name:'墨以文化',start_url:'./',display:'standalone'
        }));
        return staticFile(req,res,route);
      }
      if(get&&route==='/api/health')return ok({storage:'sqlite',service:suite.title,suite:suite.id,version,aiSocket:Boolean(process.env.SAIG_AI_SOCKET),imageAi:isImageAiAvailable()});
      const room=load(prefix?.[1]);
      db=room.db;
      const {enterpriseKit}=room;
      if(route.startsWith('/api/enterprise/')){
        const open=get&&['/api/enterprise/config','/api/enterprise/session'].includes(route)
          ||post&&['/api/enterprise/login','/api/enterprise/logout'].includes(route);
        if(!open){
          const roles=[req.headers['x-t04-role'],...q.getAll('role')];
          check(roles.every(r=>r===undefined||r==='curator')&&enterpriseKit.getSession(req).staff?.role!=='visitor','仅限策展端',403);
        }
        return enterpriseKit.handleRequest(req,res,route,{searchParams:q});
      }
      const data=db.data;
      compliance=route.startsWith('/api/compliance/');
      const b=post||patch||method==='DELETE'?await readBody(req,compliance?12*1024*1024:65536):{};
      const isVisitor=()=>visitorRole(req,q,b,route,enterpriseKit);
      const visitor=isVisitor();
      const session=enterpriseKit.getSession(req);
      const interactive=Boolean(req.headers.origin || req.headers['idempotency-key'] || req.headers['sec-fetch-site']);
      const mustConfirm=Boolean(session.commercialMode || session.authenticated || interactive);
      const buildings=db.buildings;
      const curator=()=>check(!visitor&&(get||req.headers['sec-fetch-site']!=='cross-site'),'仅限策展端',403);
      if(compliance&&(method==='DELETE'||removalIntent(b,route+JSON.stringify([...q]))))check(false,'禁止移除、抹除或覆盖原有标识',403);
      if(get&&route==='/api/events')return db.stream(res,isVisitor);
      if(get&&route==='/api/qr'){
        const text=q.get('text');
        check(text&&Buffer.byteLength(text)<=213,'二维码内容为空或过长');
        return send(res,'svg',qrSvg(text,{border:4}));
      }
      if(get&&route==='/api/workspace')return ok({workspace:db.workspace(visitor)});
      if(post&&route==='/api/workspace/focus'){
        curator();
        const update={};
        if(b.activityId!==undefined)update.activityId=b.activityId===null?null:find(data.activities,b.activityId).id;
        if(b.buildingId!==undefined)update.buildingId=b.buildingId===null?null:find(buildings,b.buildingId).id;
        check(Object.keys(update).length,'需要建筑或活动编号');
        db.change('workspace_updated',{},update);
        return ok({workspace:data.workspace});
      }
      if(post&&route==='/api/workspace/reset'){
        curator();check(b.confirm===true,'须明确确认重置');
        seed(db);return ok({workspace:data.workspace});
      }
      const command=(options)=>once(db,req,route,b,options).then(ok);
      if(route==='/api/workflow/policy'){
        curator();
        if(get)return ok({requireApproval:data.flow.requireApproval});
        if(post)return ok(policy(db,b));
      }
      if(post&&route==='/api/workflow/prepare'){
        curator();
        return await command({routine:true,required:true,run:()=>prepare(db,b),restore:r=>prepared(db,r)});
      }
      if(route==='/api/heritage/editor'){
        curator();
        if(get)return ok(editor(db,q.get('buildingId')));
      }
      if(post&&['/api/heritage/draft','/api/heritage/publish'].includes(route)){
        curator();
        const publish=route.endsWith('/publish');
        return await command({required:true,run:()=>{
          const result=saveEdition(db,b,publish);
          return {...result,ref:(publish?result.published:result.draft).id};
        },restore:ref=>{
          const result=editor(db,b.buildingId);
          check([result.draft?.id,result.published?.id].includes(ref),'版次已更新，请重新打开编辑',409);
          return {...result,building:find(db.buildings,b.buildingId)};
        }});
      }
      const buildingPath='/api/heritage/buildings';
      const catalogMeta={...meta,buildingCount:buildings.length};
      if(get&&route===buildingPath)return ok({buildings,meta:catalogMeta});
      if(get&&route==='/api/heritage/sources')return ok({sources:catalogSources(buildings),meta:catalogMeta});
      const item=route.match(/^\/api\/heritage\/buildings\/([^/]+)$/);
      if((post&&route===buildingPath)||(item&&(patch||method==='DELETE'))){
        curator();
        if(interactive)check(b.confirmed===true,'请确认向游客发布展签变更',422);
        const key=item?item[1]:b.id??id('site');
        const previous=item?find(buildings,key):null;
        if(method==='DELETE'){
          check(previous.custom,'内置档案只允许撤销自定义修改',409);
          const override=originals.some(x=>x.id===key);
          check(override||!data.activities.some(a=>a.buildingIds.includes(key)),'活动仍在使用该点位',409);
          db.save('customBuildings',data.customBuildings.filter(x=>x.id!==key));
          db.change('workspace_updated',{},!override&&data.workspace.buildingId===key?{buildingId:null}:{});
          return ok({id:key,deleted:true});
        }
        check(item||!buildings.some(x=>x.id===key),'点位编号重复',409);
        const row=customBuilding(b,key,previous);
        const index=data.customBuildings.findIndex(x=>x.id===key);
        const updated=[...data.customBuildings];
        updated[index<0?updated.length:index]=row;
        db.save('customBuildings',updated);
        db.change('workspace_updated');
        return ok({building:find(db.buildings,key)});
      }
      if(post&&route==='/api/heritage/ask'){
        const result=await ask(b,buildings);
        // 被拒问题可能含姓名或住址，日志仅保留分类。命中时也不保存原始自由文本。
        const entry={id:id('qa'),at:now(),lang:result.lang,buildingIds:result.matchedBuildings.map(x=>x.id),
          question:result.unverified?'[未核验提问]':result.matchedBuildings.map(x=>x.name).join('、')+' · '+result.intents.join(','),
          unverified:result.unverified,guardReason:result.guardReason,model_source:result.model_source};
        db.append('qa',entry);
        db.change('qa_logged',{id:entry.id,unverified:entry.unverified});
        return await answerStream(req,res,{ok:true,...result},(_res,_status,data)=>ok(data));
      }
      if(get&&route==='/api/heritage/qa-log'){curator();return ok({entries:data.qa});}
      if(route.startsWith('/api/craft/')){
        curator();
        const match=route.match(/^\/api\/craft\/projects\/([^/]+)(?:\/(.+))?$/);
        if((post&&route==='/api/craft/generate')||(patch&&match&&!match[2])){
          const prev=patch&&find(data.projects,match[1]);
          return await command({routine:true,restore:ref=>({project:find(data.projects,ref)}),run:async()=>{
          const project=await generate(prev?{theme:prev.theme,buildingId:prev.buildingId,notes:prev.notes,...b}:b,buildings);
          if(prev){
            check(data.projects.includes(prev),'项目已变动',409);
            project.previousId=prev.id;
          }
          db.save('projects',[project,...data.projects]);
          db.change('craft_created',{craftProjectId:project.id},{craftProjectId:project.id,assetId:null,buildingId:project.buildingId});
          return {project,ref:project.id};
          }});
        }
        if(get&&route==='/api/craft/projects')return ok({projects:data.projects});
        if(match){
          const p=find(data.projects,match[1]),action=match[2];
          if(get&&!action)return ok({project:p});
          if(get&&action==='provenance.csv')return download('csv',provenanceCsv(p),p.id);
          if(get&&action?.startsWith('svg/'))return send(res,'svg',art(p,action.slice(4),'postcard','svg',true,db));
          if(get&&action?.startsWith('art/')){
            const vid=action.slice(4);
            const r=resolveArtwork(p,vid,db);
            check(r&&r.svgBuf,'尚无原画，请生成',404);
            return send(res,r.svgMime==='image/jpeg'?'jpg':'png',r.svgBuf);
          }
          if(post&&action?.startsWith('art/')){
            const vid=action.slice(4);
            const result=await generateVariantArt(p,vid,db,{force:b.force===true});
            return ok(result);
          }
          if(get&&action?.startsWith('print/')){
            const format=q.get('format')||'svg';
            check(['svg','pdf'].includes(format),'印刷稿仅支持 SVG 和 PDF');
            return download(format,art(p,q.get('variant')??undefined,action.slice(6),format,true,db),p.id);
          }
          if(post&&action==='render-png'){
            check(!removalIntent(b)&&b.aiLabel!==false,'禁止隐藏角标',403);
            return download('png',art(p,b.variant,b.product,'png',b.implicit===true||b.includeImplicit===true,db),p.id);
          }
        }
      }
      if(compliance){
        curator();
        if(post&&route==='/api/compliance/batch-samples')return ok(batchSamples());
        if(get&&route==='/api/compliance/ledger')return ok({ledger:data.ledger});
        if(get&&route==='/api/compliance/ledger.csv')return download('csv',ledgerCsv(data.ledger),'moyi-ledger');
        const vault=route.match(/^\/api\/compliance\/vault\/([^/]+)\/download$/);
        if(get&&vault){
          const row=find(data.ledger,vault[1]);
          if(row.format==='SVG')res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
          return download(row.format.toLowerCase(),db.vault(row),row.id);
        }
        if(post&&['/api/compliance/inspect','/api/compliance/stamp'].includes(route)){
          if(b.approvedForEvent && mustConfirm)check(b.confirmed===true,'须本人确认授权',422);
          if(route.endsWith('/stamp') && mustConfirm)check(b.owned===true,'请本人确认有权制作补标副本',403);
          return await command({routine:!b.approvedForEvent,restore:ref=>find(data.ledger,ref),run:()=>{
          const row=processFile(db,b,route.split('/').pop());
          db.change('compliance_updated',{assetId:row.id,code:row.code,approvedForEvent:row.approvedForEvent},
            {assetId:row.id,...(row.origin.craftProjectId?{craftProjectId:row.origin.craftProjectId}:{})});
          return {ref:row.id,...row};
          }});
        }
      }
      if(route==='/api/events/activities'){
        if(get)return ok({activities:data.activities.map(a=>eventView(db,a,visitor,q.get('ticketCode')))});
        if(post){
          curator();
          if(mustConfirm)check(b.confirmed===true,'须本人确认活动发布',422);
          return await command({restore:ref=>({activity:eventView(db,find(data.activities,ref),false)}),run:async()=>{
            if(mustConfirm)validateSession({dateText:b.dateText??b.date??b.startAt});
            const activity=await createActivity(db,b);
            activityChange(db,activity);
            return {ref:activity.id,activity:eventView(db,activity,false)};
          }});
        }
      }
      const event=route.match(/^\/api\/events\/activities\/([^/]+)(?:\/(.+))?$/);
      if(event) {
        const a=find(data.activities,event[1]),action=event[2];
        if(get&&!action)return ok({activity:eventView(db,a,visitor,q.get('ticketCode'))});
        if(get&&action==='poster.svg'){
          const base=getBaseUrl(req).replace(/\/$/,'')+(prefix?.[0]||'')+'/';
          check(Buffer.byteLength(base+a.registrationPath)<=450,'报名链接超过二维码容量',422);
          return send(res,'svg',poster(db,a,base+a.registrationPath));
        }
        if(post&&action==='register'){
          check(req.headers['sec-fetch-site']!=='cross-site','仅限本活动报名页',403);
          eventScope(b,a.id);
          check((b.consent??b.agreePurpose)===true,'请勾选本活动用途声明',422);
          return await command({restore:code=>registrationReceipt(db,a,code),run:()=>{
            if(mustConfirm&&a.dateText!=='时间待定')validateSession(a);
            const row=register(db,a,b);
            activityChange(db,a,'registration_created');
            dueReminders(db);
            notify(enterpriseKit,db,a,'registration_created');
            return {ref:row.ticketCode,...row};
          }});
        }
        if(get&&action?.startsWith('ticket/'))return ok(lookup(db,a,action.slice(7)));
        curator();
        if(get&&action==='registrations.csv'){
          const rows=db.registrations(a.id).registrations.map(r=>[
            a.title,r.name,r.contact,r.ticketCode,r.registeredAt,db.ticket(r).status,r.checkedInAt
          ]);
          return download('csv',toCsv(['活动','姓名','联系方式','票码','报名时间','签到状态','核销时间'],rows),a.id+'-registrations');
        }
        if(patch&&!action){
          if(mustConfirm)check(b.confirmed===true,'须本人确认活动变更',422);
          if(mustConfirm)validateSession({dateText:b.dateText??b.date??b.startAt??a.dateText});
          const updated=await createActivity(db,b,a);
          activityChange(db,updated);return ok({activity:eventView(db,updated,false)});
        }
        if(post&&action==='checkin'){
          eventScope(b,a.id);
          const code=b.ticketCode??b.code??b.qrData;
          lookup(db,a,code);
          return await command({routine:true,restore:ref=>({...lookup(db,a,ref),alreadyCheckedIn:true}),run:()=>{
            const ticket=lookup(db,a,code,true);
            if(!ticket.alreadyCheckedIn){
              activityChange(db,a,'checkin_updated');
              notify(enterpriseKit,db,a,'checkin_updated');
            }
            return {ref:ticket.ticketCode,...ticket};
          }});
        }
        if(post&&action==='reminders'){
          return await command({routine:true,restore:ref=>{
            const {codes,...reminder}=find(db.registrations(a.id).reminders,ref);
            return {reminder};
          },run:()=>{
            const reminder=remind(db,a,b);
            db.change('activity_updated',{activityId:a.id,remaining:eventView(db,a,true).remaining});
            return {ref:reminder.id,reminder};
          }});
        }
        if(get&&action==='summary')return ok({summary:summary(db,a)});
      }
      if(route.startsWith('/api/ai/judge')){
        curator();
        if(post&&route==='/api/ai/judge'){
          if(b.stage==='compliance'&&removalIntent(b)){compliance=true;check(false,'禁止去标',403);}
          return ok(await judge(db,b));
        }
        if(get&&route==='/api/ai/judge/audits')return ok({audits:data.audits});
        const target=route.match(/^\/api\/ai\/judge\/([^/]+)\/override$/);
        if(post&&target)return ok({override:override(db,target[1],b)});
      }
      check(false,'未找到接口',404);
    } catch(error) {
      if(res.headersSent)return res.destroy();
      const status=error.status||500;
      if(compliance&&db&&status===403){
        try {audit(db,{type:'denied',stage:'compliance',decision:'AUTO_BLOCK',reason:error.message});}
        catch{return send(res,'json',JSON.stringify({ok:false,error:'审计写入失败'}),null,500);}
      }
      send(res,'json',JSON.stringify({ok:false,error:status===500?'服务处理失败':error.message}),null,status);
    }
  });
  let reminderTimer;
  server.on('listening',()=>{
    reminderTimer=setInterval(()=>{
      for(const {db} of rooms.values()) {
        try { dueReminders(db); } catch { console.warn('本场票夹提醒暂不可用'); }
      }
    },30000);
    reminderTimer.unref();
  });
  server.on('close',()=>clearInterval(reminderTimer));
  return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const port=Number(process.env.PORT || 8904);
  const host=process.env.HOST || '127.0.0.1';
  createServer().listen(port,host,()=>console.log(`T04 · ${host}:${port}`));
}
