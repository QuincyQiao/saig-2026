import http from 'node:http';
import net from 'node:net';
import {aiRequest,asrRequest,chatModels,chatStreamRequest,enhance,enhanceSuite,features,injectChat,model,ready,ttsRequest,ttsStatus,ttsStreamRequest} from './ai.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash, createHmac, timingSafeEqual, randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const root=process.cwd(), base='/saig26/', origin=process.env.SAIG_ORIGIN||'https://example.invalid';
const primary=origin==='https://example.invalid';
const slots=Number(process.env.SAIG_SLOTS||24), roomCap=Number(process.env.SAIG_ROOMS||1800);
const pyBin=process.env.SAIG_PYTHON||'/usr/bin/python3.11', portBase=Number(process.env.SAIG_BASE||19701);
const maxBoot=Number(process.env.SAIG_BOOT||4);
const aiSocketPath=process.env.SAIG_AI_SOCKET||'/run/saig26-ai/ai.sock';
const secureAttr=origin.startsWith('https://')?'; Secure':'';
function injectRecovery(html){
 if(!primary)return html;
 // HTML permits an omitted <head> start tag, as in project 12.
 const anchor=/<head(?:\s[^>]*)?>/i.test(html)?/<head(?:\s[^>]*)?>/i:/<html(?:\s[^>]*)?>/i;
 return html.replace(anchor,'$&<script defer src="/saig26/recover.js"></script>');
}
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',json:'application/json',pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',zip:'application/zip',woff2:'font/woff2',mp3:'audio/mpeg',mp4:'video/mp4',ico:'image/x-icon'};
function send(r,n,data='',mime='application/json; charset=utf-8'){
 if(r.destroyed||r.writableEnded)return;
 r.writeHead(n,{'Content-Type':mime});
 r.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));
}
const deny=(r,n=404)=>send(r,n,{error:n===429?'尝试次数过多，稍后再试':n===401?'完整交付包仅随评审链接提供':'暂不可用'});
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===64&&/^[a-f0-9]+$/.test(a)&&b.length===64&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
function access(req,m){
 const sig=t=>createHmac('sha256',m.key).update(t).digest('hex');
 const jar=Object.fromEntries((req.headers.cookie||'').split(/;\s*/).map(s=>s.split('=')));
 const group=s=>m.auth[s]?s:m.items.find(o=>o.id===s)?.seat;
 const auth=s=>m.auth[group(s)]?.links[s];
 function valid(s){
   const [t,h]=(jar['saig26_'+s]||'').split('.');
   return +t>Date.now()&&auth(s)&&equal(h,sig('session:'+s+':'+t+':'+auth(s)));
 }
 return {sig,group,auth,valid,see:o=>valid(o.seat)||valid(o.id)};
}
const attempts=new Map();
async function login(req,r,m,a){
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return deny(r,405);
 let raw='';
 for await(const chunk of req){raw+=chunk;if(raw.length>800)return deny(r,413)}
 let d;try{d=JSON.parse(raw)}catch{return deny(r,400)}
 const s=d?.scope, v=d?.value;
 if(typeof s!=='string'||!/^(T0[1-6]|[0-9]{2})$/.test(s)||!a.auth(s)||typeof v!=='string')return deny(r,400);
 const seat=a.group(s),key=req.headers['x-real-ip']+'/'+seat;
 let fails=(attempts.get(key)||[]).filter(t=>t>Date.now()-120000);
 const ticket=equal(m.mirror?createHash('sha256').update(s+':'+v).digest('hex'):a.sig(s+':'+v),a.auth(s));
 if(!ticket&&fails.length>=10)return deny(r,429);
 if(!ticket){attempts.set(key,[...fails,Date.now()]);return deny(r,401)}
 attempts.delete(key);
 const t=Date.now()+12*3600000;
 r.setHeader('Set-Cookie','saig26_'+s+'='+t+'.'+a.sig('session:'+s+':'+t+':'+a.auth(s))+'; Path='+base+'; HttpOnly; Secure; SameSite=Lax; Max-Age=43200');
 send(r,200,{ok:true});
}
const running=new Map();
const demoRoot=path.join(root,'runtime',process.env.SAIG_CANARY==='1'?'test-standby':'rooms');
fs.mkdirSync(demoRoot,{recursive:true});
const roomUse=new Map(), draining=new Map();
function retire(w){
 if(running.get(w.key)!==w)return;
 running.delete(w.key);draining.set(w.port,w.key);
 w.p.kill();
}
function pressure(){
 if(!primary)return false;
 for(const [usage,limit] of [['/sys/fs/cgroup/system.slice/saig26.service/memory.current','/sys/fs/cgroup/system.slice/saig26.service/memory.max'],['/sys/fs/cgroup/memory/system.slice/saig26.service/memory.usage_in_bytes','/sys/fs/cgroup/memory/system.slice/saig26.service/memory.limit_in_bytes']]){
   if(fs.existsSync(usage)&&fs.existsSync(limit)){
     // Linux charges file cache to the service. Count the working set, leaving
     // active files and all current processes under the original hard limit.
     const bytes=Number(fs.readFileSync(usage)),cap=Number(fs.readFileSync(limit));
     const stats=fs.readFileSync(path.join(path.dirname(usage),'memory.stat'),'utf8');
     const inactive=stats.match(/^total_inactive_file\s+(\d+)$/m)||stats.match(/^inactive_file\s+(\d+)$/m);
     return Math.max(0,bytes-Number(inactive?.[1]||0))>cap*.84;
   }
 }
 return false;
}

function reap(){
 const t=Date.now();
 for(const name of fs.readdirSync(demoRoot)){
   if(!/^(?:[0-9]{2}|T0[1-5])-[0-9a-f]{12}-[A-Za-z0-9_-]{16}$/.test(name)||running.has(name)||[...draining.values()].includes(name))continue;
   const dir=path.join(demoRoot,name);
   const stats=fs.statSync(dir,{throwIfNoEntry:false});
   if(stats&&t-(roomUse.get(name)||stats.mtimeMs)>7200000){
     fs.rmSync(dir,{recursive:true,force:true});roomUse.delete(name);
   }
 }
}
reap();setInterval(reap,60000).unref();
function admitRoom(){
 const space=fs.statfsSync(demoRoot);
 // Never discard a current order. Return a busy response for the standby instead.
 if(space.bavail*space.bsize<3*1024**3)throw Error('storage');
 if(fs.readdirSync(demoRoot).length>=roomCap){
   reap();
   if(fs.readdirSync(demoRoot).length>=roomCap)throw Error('room capacity');
 }
}
// Check the loopback bind without sending requests to someone else's listener.
function canBind(port){
 return new Promise((resolve,reject)=>{
   const probe=net.createServer(socket=>socket.destroy());
   probe.once('error',e=>e.code==='EADDRINUSE'?resolve(false):reject(e));
   probe.listen(port,'127.0.0.1',()=>probe.close(()=>resolve(true)));
 });
}
async function service(id,ver,dir,mode,room,mount){
 const key=id+'-'+ver.slice(0,12)+'-'+room;
 const previous=roomUse.get(key);
 roomUse.set(key,Date.now());
 if(!previous||Date.now()-previous>60000){
   const now=new Date();
   try{fs.utimesSync(path.join(demoRoot,key),now,now)}catch{}
 }
 let old=running.get(key);
 if(old){old.last=Date.now();return old.ready}
 // Bound cold starts. Never evict a booting, in-use or recently used room.
 for(let tries=0;;tries++){
    old=running.get(key);
    if(old){old.last=Date.now();return old.ready}
    const workers=[...running.values()];
    if(![...draining.values()].includes(key)&&workers.filter(w=>!w.started).length<maxBoot){
      if(running.size+draining.size<slots&&!pressure())break;
      if(!draining.size){
        const free=workers.filter(w=>w.started&&!w.busy&&Date.now()-w.last>900).sort((a,b)=>a.last-b.last)[0];
        if(free)retire(free);
      }
    }
    if(tries>=100)throw Error('capacity');
    await sleep(60);
 }
 // Reserve this room before the first await so concurrent opens share one boot.
 const worker={id,key,mount,ver,last:Date.now(),busy:0,feeds:new Set()};
 running.set(key,worker);
 worker.ready=startWorker(worker,dir,mode).catch(error=>{
   if(!worker.p&&running.get(key)===worker)running.delete(key);
   throw error;
 });
 return worker.ready;
}
async function startWorker(worker,dir,mode){
 const {id,key,mount}=worker;
 let port;
 for(let candidate=portBase;candidate<portBase+slots+4;candidate++){
   if(draining.has(candidate)||[...running.values()].some(w=>w.port===candidate))continue;
   worker.port=candidate;
   if(await canBind(candidate)){port=candidate;break}
 }
 if(!port)throw Error('ports');
 const isSuite=/^T0[1-5]$/.test(id);
 const cwd=path.join(demoRoot,key);
 if(!fs.existsSync(cwd)){
   admitRoom();
   fs.cpSync(dir+'/app',cwd,{recursive:true,filter:f=>!(id==='11'&&f.endsWith('/data/order.json'))&&!['演示截图','screenshots','tests','一页说明.pdf'].includes(path.basename(f))});
   if(id==='24'||id==='33'||isSuite){
     const entry=path.join(cwd,'server.mjs');
     if(fs.existsSync(entry)){
       const original=fs.readFileSync(entry,'utf8');
       const adjusted=original.replace('return `${proto}://${host}`;','return '+JSON.stringify(origin+mount)+';');
       if(adjusted!==original)fs.writeFileSync(entry,adjusted);
     }
   }
 }
 const py=mode==='python';
 const cmd=py?[pyBin,'-B','启动智能版.command','--quiet']:[process.execPath,isSuite?'--max-old-space-size=128':'--max-old-space-size=96','--require',root+'/loopback.cjs','server.mjs'];
 const env={PATH:process.env.SAIG_CHILD_PATH||'/usr/bin:/bin',LANG:'C.UTF-8',UV_THREADPOOL_SIZE:'2',PORT:String(port),SAIG_DEMO_PORT:String(port),HOST:'127.0.0.1',SAIG_AI_SOCKET:aiSocketPath};
 if(isSuite){env.SAIG_SUITE=id;env.SAIG_ORIGIN=origin;env.SAIG_MOUNT=mount;}
 const p=spawn(cmd[0],cmd.slice(1),{cwd,env,stdio:'ignore'});
 worker.p=p;
 const forget=()=>{if(running.get(key)===worker)running.delete(key);draining.delete(port)};
 p.once('exit',forget);p.once('error',forget);
 for(let i=0;i<(isSuite?65:48);i++){
     await sleep(90);
     if(p.exitCode!=null||p.signalCode)break;
     try{
      const res=await fetch('http://127.0.0.1:'+port+'/',{signal:AbortSignal.timeout(1000)});
      await res.arrayBuffer();
      if(res.status===200){worker.started=true;worker.last=Date.now();return worker}
     }catch{}
 }
 p.kill();throw Error('startup '+id);
}
setInterval(()=>{
 for(const w of running.values()){
   if(!w.started||Date.now()-w.last<=2*60000)continue;
   if(!w.busy)retire(w);
   // An edge proxy can retain a feed long after the browser left. Active
   // EventSource clients reconnect. Never interrupt orders, chat or uploads.
   else if(w.busy===w.feeds.size)for(const feed of w.feeds)feed.end();
 }
 for(const [k,v] of attempts)if(v.at(-1)<Date.now()-120000)attempts.delete(k);
},30000).unref();
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,()=>{for(const w of running.values())try{w.p?.kill()}catch{}process.exit(0)});
function rewrite(text,id,mime,mount=base+'run/'+id,opts={}){
 // Adapt root-relative client references. Keep the original ZIP byte-for-byte.
 if(/html|javascript|css/.test(mime)){
  text=text.replace(/(["'`(])\/(?!\/|saig26\/)(?=(?:api(?:[/?'"`])|deliverables\/|samples\/|generated\/|lib\/|assets\/|images\/|fonts\/|audio\/|register\/|capsule\/|mode["'`]|strategy["'`]|materials["'`]|[\w.-]+\.(?:[cm]?js|css|json|svg|ico|png|webp|html|woff2)\b))/g,'$1'+mount+'/');
  if(id==='17'||id==='24')text=text.replace(/\b(?:window\.)?location\.origin\b/g,'(window.location.origin+"'+mount+'")');
  if(id==='24')text=text.replaceAll('window.location.pathname.split','window.location.pathname.slice('+mount.length+').split');
 }
 if(['24','33'].includes(id))text=text.replaceAll(origin+'/register/',origin+mount+'/register/').replaceAll(origin+'/capsule/',origin+mount+'/capsule/');
 if(mime.startsWith('text/html')){text=text.replace(/(<iframe\b[^>]*\bsrc=)(["'])\/\2/gi,'$1$2'+mount+'/$2').replace(/<script>window\.addEventListener\("DOMContentLoaded",\(\)=>\{\n\/\* SAIG 2026[\s\S]*?<\/script>/,'<script defer src="'+mount+'/demo-autoplay.js"></script>');text=injectRecovery(/^T0[1-5]$/.test(id)?enhanceSuite(text,id,opts):enhance(text,id,opts));}
 return text;
}
function file(req,r,name,id,opts={}){
 const st=fs.statSync(name,{throwIfNoEntry:false});
 if(!st?.isFile())return deny(r);
 const ext=name.split('.').at(-1).toLowerCase(),mime=types[ext]||'application/octet-stream';
 if(name==='site/index.html')return send(r,200,injectRecovery(injectChat(fs.readFileSync(name,'utf8'),'portal',opts)),mime);
 if(id&&/html|javascript|css/.test(mime))return send(r,200,rewrite(fs.readFileSync(name,'utf8'),id,mime,undefined,opts),mime);
 const part=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
 const start=part?+part[1]:0, end=part&&part[2]?Math.min(+part[2],st.size-1):st.size-1;
 if(start>end)return deny(r,416);
 if(part)r.setHeader('Content-Range',`bytes ${start}-${end}/${st.size}`);
 r.writeHead(part?206:200,{'Content-Type':mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes'});
 fs.createReadStream(name,{start,end}).on('error',()=>r.destroy()).pipe(r);
}
function allowBlobMedia(csp){
 if(!csp)return csp;
 let out=csp;
 if(/\bmedia-src\b/i.test(out)){if(!/\bblob:/i.test(out))out=out.replace(/(\bmedia-src\b[^;]*)/i,'$1 blob:');}
 else out=out.replace(/;\s*$/,'')+"; media-src 'self' blob:";
 if(/\bimg-src\b/i.test(out)){
   if(!/\bdata:/i.test(out))out=out.replace(/(\bimg-src\b[^;]*)/i,'$1 data:');
   if(!/\bblob:/i.test(out))out=out.replace(/(\bimg-src\b[^;]*)/i,'$1 blob:');
 }else{
   out=out.replace(/;\s*$/,'')+"; img-src 'self' data: blob:";
 }
 if(/\bdefault-src\s+'none'/i.test(out)&&!/\bconnect-src\b/i.test(out)){
   out=out.replace(/;\s*$/,'')+"; connect-src 'self'";
 }
 return out;
}
async function proxy(req,r,id,w,route,opts={}){
 if(id==='17'&&route.split('?')[0]==='/api/lan')return send(r,200,{urls:[],local:origin+w.mount});
 const host='127.0.0.1:'+w.port;
 const headers={host, 'x-forwarded-proto':'https'};
 for(const [k,v] of Object.entries(req.headers))if(/^(accept|range|content-type|content-length|authorization|idempotency-key|x-(?!real|forwarded)[\w-]+)$/.test(k))headers[k]=v;
 if(req.headers.origin)headers.origin='http://'+host;
 if(r.destroyed||r.writableEnded)return;
 w.busy++;
 const fail=()=>r.headersSent?r.destroy():deny(r,502);
 const p=http.request({host:'127.0.0.1',port:w.port,path:route,method:req.method,headers,agent:false},up=>{
   const mime=up.headers['content-type']||'application/octet-stream';
   for(const k of ['content-type','content-range','accept-ranges','content-length','content-disposition','content-security-policy','x-frame-options','x-tts-provider','x-tts-cache'])
     if(up.headers[k]){let v=k==='content-security-policy'?allowBlobMedia(up.headers[k]):up.headers[k];if(id==='01'&&k==='content-security-policy')v=v.replace("style-src 'self';","style-src 'self' 'unsafe-inline';");r.setHeader(k,v);}
   if(up.headers.location?.startsWith('/'))r.setHeader('Location',w.mount+up.headers.location);
   r.statusCode=up.statusCode;
   up.on('error',fail);
   if(!primary&&req.method==='GET'&&/^text\/event-stream\b/i.test(mime))w.feeds.add(r);
   const isSuite=/^T0[1-5]$/.test(id);
   if(req.method==="HEAD"||up.statusCode===206){r.flushHeaders();up.pipe(r)}
   else if(/javascript|html|css/.test(mime)||((isSuite||['02','03','04','05','07','20','22','24','25','26','30','33'].includes(id))&&/json|svg/.test(mime))){
     let s='';up.setEncoding('utf8');up.on('data',x=>s+=x);up.on('end',()=>{
       if(['24','33'].includes(id))s=s.replaceAll('https://'+host+'/',origin+'/');
       if(id==='30')s=s.replace(/"lan":"[\d.]+"/g,'"lan":null');
       if((isSuite||['02','03','04','05','07'].includes(id))&&/json/.test(mime))s=s.replaceAll('"/samples/','"'+w.mount+'/samples/');
       if((isSuite||['20','22','24','25','26','30','33'].includes(id))&&/json/.test(mime))s=s.replace(/"(\/(?:api\/assets|api\/generated|generated|deliverables|samples)\/[^"]+)"/g,'"'+w.mount+'$1"');
       r.removeHeader('content-length');
       r.end(rewrite(s,id,mime,w.mount,opts));
     });
   }else{r.flushHeaders();up.pipe(r)}
 });
 p.on('error',fail);
 r.on('close',()=>{p.destroy();w.busy--;if(!w.feeds.delete(r))w.last=Date.now()});
 req.pipe(p);
}
async function handle(req,r){
 r.setHeader('Cache-Control','private, no-store');
 r.setHeader('Referrer-Policy','no-referrer');
 r.setHeader('X-Content-Type-Options','nosniff');
 r.setHeader('X-Frame-Options','SAMEORIGIN');
 r.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 if(!primary){
   req.headers['x-real-ip']=req.headers['cf-connecting-ip']||req.socket.remoteAddress;
   if(Number(req.headers['content-length']||0)>12582912)return deny(r,413);
 }
 const rawPath=String(req.url||'').split('?')[0];
 if(/(?:^|\/)\.\.(?:\/|$)|%(?:2e|2f|5c|00)/i.test(rawPath))return deny(r);
 const url=new URL(req.url,origin),pathname=url.pathname;
 if(!pathname.startsWith(base)||url.origin!==origin||/%(2f|5c|00)/i.test(pathname))return deny(r);
 const sub=pathname.slice(base.length);
 const read=['GET','HEAD'].includes(req.method);
 if(!read&&req.headers.origin!==origin)return deny(r,403);
 const m=json('active.json'),a=access(req,m);
 if(read&&sub==='health'){
   const online=Object.keys(m.online);
   const suiteMap=m.suites||{};
   const suiteIds=Object.keys(suiteMap);
   const worksOk=online.every(i=>fs.existsSync('packages/'+i+'/'+m.online[i]+'/info.json'));
   const suitesOk=suiteIds.every(s=>fs.existsSync('packages/'+s+'/'+suiteMap[s]+'/info.json'));
   const ok=([24,34].includes(online.length)||process.env.SAIG_ALLOW_PARTIAL==='1')&&worksOk&&suitesOk;
   return send(r,ok?200:503,{ok,works:online.length,suites:suiteIds.length});
 }
 if(primary&&read&&['recover.js','fallback-sw.js'].includes(sub))return file(req,r,'site/'+sub);
 if(sub==='auth')return login(req,r,m,a);
 if(sub==='exit'&&req.method==='POST'){
   r.setHeader('Set-Cookie',[...Object.keys(m.auth),...m.items.map(x=>x.id)].map(s=>'saig26_'+s+'=; Secure; HttpOnly; SameSite=Lax; Path='+base+'; Max-Age=0'));
   return send(r,200,{ok:true});
 }
 const ai=/^ai\/(\d\d)$/.exec(sub);
 if(ai){
    const id=ai[1],o=m.items.find(x=>x.id===id);
    if(!o||!m.online[id]||!features[id]||id==='26')return deny(r);
    return aiRequest(req,r,id,a.see(o),send);
 }
 if(sub==='tts'&&req.method==='POST')return ttsRequest(req,r,Object.keys(m.auth).some(a.valid),send);
 if(sub==='tts/status'&&read)return ttsStatus(req,r,send);
 if(sub==='chat/models'&&read)return chatModels(req,r,send);
 if(sub==='chat/stream'&&req.method==='POST')return chatStreamRequest(req,r,Object.keys(m.auth).some(a.valid),send);
 if(sub==='asr'&&req.method==='POST')return asrRequest(req,r,Object.keys(m.auth).some(a.valid),send);
 if(sub==='tts/stream'&&req.method==='POST')return ttsStreamRequest(req,r,Object.keys(m.auth).some(a.valid),send);
 if(!read&&!sub.startsWith('run/')&&!sub.startsWith('suite/'))return deny(r,405);
 if(!sub||/^(?:T0[1-6]|[0-9]{2})\/?$/.test(sub)){
   r.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
   return file(req,r,'site/index.html',undefined,{embed:url.searchParams.get('embed')==='1'});
 }
 if(['style.css','app.js','river.svg','mark.svg','ai.js','ai.css','ai-tts.js','ai-order.js','ai-lookup.js','ai-writing.js','ai-extra.js','ai-chat.css','ai-chat-profiles.js','ai-voice-call.js','ai-chat.js'].includes(sub))return file(req,r,'site/'+sub);
 if(sub==='catalog'){
   const suiteMap=m.suites||{};
   const seenSuites=new Set();
   const suites=[];
   for(const s of (Array.isArray(m.suiteItems)?m.suiteItems:[])){
     if(!s?.id||!/^T0[1-5]$/.test(s.id))continue;
     seenSuites.add(s.id);
     const ver=suiteMap[s.id]||'';
     suites.push({...s,seat:s.seat||s.id,live:!!ver,ver:ver.slice(0,8),url:base+'suite/'+s.id+'/'});
   }
   for(const [sid,ver] of Object.entries(suiteMap)){
     if(seenSuites.has(sid)||!/^T0[1-5]$/.test(sid))continue;
     const ip='packages/'+sid+'/'+ver+'/info.json';
     if(!fs.existsSync(ip))continue;
     const info=json(ip);
     suites.push({id:sid,seat:sid,title:info.title,subtitle:info.subtitle||'',tagline:info.tagline||'',orders:info.orders||[],roles:info.roles||[],workflow:info.workflow||[],syntheticOnly:!!info.syntheticOnly,live:true,ver:ver.slice(0,8),url:base+'suite/'+sid+'/'});
   }
   suites.sort((a,b)=>a.id.localeCompare(b.id));
   return send(r,200,{items:m.items.map(o=>({...o,live:!!m.online[o.id],open:o.seat!=='T01'&&a.see(o),ai:m.online[o.id]&&ready()?features[o.id]:undefined})),seats:Object.keys(m.auth).filter(a.valid),suites});
 }
 const suiteInfo=/^suite-info\/(T0[1-5])$/.exec(sub);
 if(suiteInfo&&read){
   const sid=suiteInfo[1],ver=(m.suites||{})[sid];
   if(!ver)return deny(r);
   const dir='packages/'+sid+'/'+ver;
   if(!fs.existsSync(dir+'/info.json'))return deny(r);
   const info=json(dir+'/info.json');
   return send(r,200,{...info,shots:(info.shots||[]).length,ver:ver.slice(0,8),url:base+'suite/'+sid+'/'});
 }
 const suiteParts=/^suite\/(T0[1-5])(?:\/(.*))?$/.exec(sub);
 if(suiteParts){
   const [,sid,rel='']=suiteParts,ver=(m.suites||{})[sid];
   if(!ver)return deny(r);
   const dir='packages/'+sid+'/'+ver;
   if(!fs.existsSync(dir+'/info.json'))return deny(r);
   const info=json(dir+'/info.json');
   if(sid==='T01'){
     if(!info.syntheticOnly||info.mode!=='node')return deny(r);
     if(!read){
       if(Number(req.headers['content-length']||0)>65536||req.headers['transfer-encoding'])return deny(r,413);
       if(req.headers['content-type']&&!/^(application\/json|text\/plain)(;|$)/i.test(req.headers['content-type']))return deny(r,415);
     }
   }
   if(!sub.endsWith('/')&&!rel){r.writeHead(302,{Location:base+'suite/'+sid+'/'+url.search});return r.end()}
   const rid=/^~([a-zA-Z0-9_-]{16})\/(.*)$/.exec(rel);
   if(!rid){
     const jar=Object.fromEntries((req.headers.cookie||'').split(/;\s*/).map(x=>x.split('=')));
     const name='exhibit'+sid;
     const room=/^[a-zA-Z0-9_-]{16}$/.test(jar[name]||'')?jar[name]:randomBytes(12).toString('base64url');
     const prefix=base+'suite/'+sid+'/';
     r.setHeader('Set-Cookie',name+'='+room+'; Path='+prefix+'; Max-Age=7200'+secureAttr+'; HttpOnly; SameSite=Lax');
     r.writeHead(307,{Location:prefix+'~'+room+'/'+rel+url.search});return r.end();
   }
   const [,room]=rid;
   const mount=base+'suite/'+sid+'/~'+room;
   let resource=rid[2];
   while(resource.startsWith(mount.slice(1)+'/'))resource=resource.slice(mount.length);
   if(/(^|\/)(?:\.\.?|server\.mjs|package\.json|tests|data|node_modules|\.env)(?:\/|$)/i.test(decodeURIComponent(resource)))return deny(r);
   const w=await service(sid,ver,dir,info.mode,room,mount);
   return proxy(req,r,sid,w,'/'+resource+url.search,{embed:url.searchParams.get('embed')==='1'});
 }
 const parts=/^(project|file|run)\/(\d\d)(?:\/(.*))?$/.exec(sub);
 if(!parts)return deny(r);
 const [,action,id,rel='']=parts,o=m.items.find(x=>x.id===id);
 if(!o||!m.online[id]||(o.seat==='T01'&&action==='file'))return deny(r);
 if(action==='file'&&rel==='zip'&&!a.see(o))return deny(r,403);
 const ver=m.online[id],dir='packages/'+id+'/'+ver,info=json(dir+'/info.json');
 if(o.seat==='T01'){
    if(!info.syntheticOnly||info.name!==id+'-demo'||info.mode!=='node')return deny(r);
    if(!read){
      if(Number(req.headers['content-length']||0)>65536||req.headers['transfer-encoding'])return deny(r,413);
      if(req.headers['content-type']&&!/^(application\/json|text\/plain)(;|$)/i.test(req.headers['content-type']))return deny(r,415);
    }
 }
 if(action==='project')return send(r,200,{...info,shots:info.shots.length,ver:ver.slice(0,8)});
 if(action==='file'){
  if(rel==='pdf')return file(req,r,dir+'/app/一页说明.pdf');
  if(rel==='zip'){r.setHeader('Content-Disposition',"attachment; filename=SAIG-"+id+".zip; filename*=UTF-8''"+encodeURIComponent(info.name)+".zip");return file(req,r,dir+'/package.zip')}
  if(/^\d{1,3}$/.test(rel)&&info.shots[+rel])return file(req,r,dir+'/app/'+info.shots[+rel]);
  return deny(r);
 }
 if(!sub.endsWith('/')&&!rel){r.writeHead(302,{Location:base+'run/'+id+'/'+url.search});return r.end()}
 if(info.mode==='static'){
  if(!read||!/^([\w-]+\/)*[\w-]+\.(?:html|css|js|mjs|json|svg|webp|png|jpe?g|woff2|ico|mp3)$/i.test(rel||'index.html')||rel.startsWith('tests/'))return deny(r);
  return file(req,r,dir+'/app/'+(rel||'index.html'),id,{embed:url.searchParams.get('embed')==='1'});
 }
 const rid=/^~([a-zA-Z0-9_-]{16})\/(.*)$/.exec(rel);
 if(!rid){
    const jar=Object.fromEntries((req.headers.cookie||'').split(/;\s*/).map(x=>x.split('=')));
    const name='exhibit'+id;
    const room=/^[a-zA-Z0-9_-]{16}$/.test(jar[name]||'')?jar[name]:randomBytes(12).toString('base64url');
    const prefix=base+'run/'+id+'/';
    r.setHeader('Set-Cookie',name+'='+room+'; Path='+prefix+'; Max-Age=7200; Secure; HttpOnly; SameSite=Lax');
    r.writeHead(307,{Location:prefix+'~'+room+'/'+rel+url.search});return r.end();
 }
 const [,room]=rid;
 const mount=base+'run/'+id+'/~'+room;
 let resource=rid[2];
 // Some clients convert all API URLs to relative paths after the gateway has mounted them.
 // Only collapse the exact same work and room, never a different room or external path.
 while(resource.startsWith(mount.slice(1)+'/'))resource=resource.slice(mount.length);
 if(read&&/^demo-autoplay[.](?:js|css)$/.test(resource)){
   const script=dir+'/app/public/'+resource;
   if(fs.statSync(script,{throwIfNoEntry:false})?.isFile()){
     const mime=types[resource.split('.').pop()];
     return send(r,200,rewrite(fs.readFileSync(script,'utf8'),id,mime,mount),mime);
   }
 }
 if(/(^|\/)(?:\.\.?|server\.mjs|package\.json|tests|data|node_modules|\.env)(?:\/|$)/i.test(decodeURIComponent(resource)))return deny(r);
 if(id==='26'){
   if(resource==='mode'&&read&&ready())return send(r,200,{model:model(),local:false,cloud:model(),app:'venue26',contest:false,finder:false});
   if(!primary&&resource==='mode'&&read)return send(r,200,{model:'',local:false,cloud:'',app:'venue26',contest:false,finder:false});
   if(!primary&&['strategy','materials'].includes(resource))return deny(r,403);
   if(resource==='strategy')return aiRequest(req,r,id,a.see(o),send);
 }
 const w=await service(id,ver,dir,info.mode,room,mount);
 return proxy(req,r,id,w,'/'+resource+url.search,{embed:url.searchParams.get('embed')==='1'});
}
http.createServer((req,r)=>handle(req,r).catch(e=>{
 console.error(e.name,e.code||String(e.message).slice(0,70));
 const dest=req.headers['sec-fetch-dest']||'';
 const topLevel=(!dest||dest==='document')&&!/[?&]embed=1(?:&|$)/.test(req.url);
 // Only read-only top-level entries can start a session at another installation.
 if(primary&&!r.headersSent&&topLevel&&(req.method==='GET'||req.method==='HEAD')&&
    /^\/saig26\/(?:run\/(?:1[1-9]|2\d|3[0-4])|suite\/T0[1-5])\/(?:~[a-zA-Z0-9_-]{16}\/)?(?:\?[^#]*)?$/.test(req.url)){
   r.writeHead(302,{'Location':'https://saig26.example.invalid'+req.url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
   return r.end();
 }
 if(r.headersSent)r.destroy();else if(dest==='iframe')send(r,200,'<!doctype html><meta charset=utf-8><meta name=viewport content=width=device-width><meta http-equiv=refresh content=2><body style="font:14px/1.6 system-ui,sans-serif;padding:20px;color:#555"><p>子端正在重连，2 秒后自动刷新…</p></body>',types.html);else if(dest==='document')send(r,503,'<!doctype html><meta charset=utf-8><meta name=viewport content=width=device-width><p>当前体验人数较多，请稍后刷新。 <a href=/saig26/>返回作品展</a></p>',types.html);else send(r,503,{error:'服务暂忙，请稍后重试'});
})).listen(Number(process.env.SAIG_PORT||18900),'127.0.0.1');
