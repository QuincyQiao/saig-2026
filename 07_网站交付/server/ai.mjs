import fs from 'node:fs';
import http from 'node:http';

export const features = {
 '11':'整理带饭需求','12':'润色试探问句','13':'解读担保与仲裁','14':'解读信用规则','15':'整理求助需求',
 '16':'写豚豚日记','17':'整理点餐偏好','18':'整理语音记账','19':'拟评价回复',
 '20':'润色门店合规文案','21':'拟老客回访语','22':'设计文创主题','23':'整理老街提问','24':'改写宣传文案',
 '25':'解读AIGC标识合规','26':'读图并策划','27':'整理核价物料','28':'生成整改催办','29':'解读印前规范','30':'整理开店三句话',
 '31':'生成试点清单','32':'整理住客提问','33':'润色信件','34':'解读排班规则'
};
const socketPath=process.env.SAIG_AI_SOCKET||'/run/saig26-ai/ai.sock';
const ttsSocketPath=process.env.SAIG_TTS_SOCKET||'/run/saig26-tts/tts.sock';
const usage = new Map();
const offline = 'AI 暂未连接，请继续使用原功能。';
const CHAT_CSS_TAG = '<link rel="stylesheet" href="/saig26/ai-chat.css?v=20261219a">';
const CHAT_SCRIPT_TAGS = '<script defer src="/saig26/ai-chat-profiles.js?v=20261219a"></script><script defer src="/saig26/ai-voice-call.js?v=20261219a"></script><script defer src="/saig26/ai-chat.js?v=20261219a"></script>';
const isJsonReq = req => req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() === 'application/json';
const isValidAppId = id => typeof id === 'string' && (id === 'portal' || /^T0[1-5]$/.test(id) || /^(?:0[1-9]|[12]\d|3[0-4])$/.test(id));
function verifyReferer(req, appId) {
 const headerApp = String(req.headers['x-saig-app'] || '').trim();
 if (headerApp && headerApp !== appId) return false;
 const ref = req.headers.referer;
 if (typeof ref !== 'string' || !ref) return true;
 let pathname = '';
 try { pathname = new URL(ref).pathname; } catch { return false; }
 if (appId === 'portal') return /^\/saig26\/(?:(?:T0[1-6]|[0-9]{2})\/?)?$/.test(pathname);
 if (/^T0[1-5]$/.test(appId)) return pathname.includes('/saig26/suite/' + appId + '/');
 if (/^(?:0[1-9]|[12]\d|3[0-4])$/.test(appId)) return pathname.includes('/saig26/run/' + appId + '/');
 return false;
}
async function readJsonBody(req, limit) {
 const cl = req.headers['content-length'];
 if (cl !== undefined) {
   const size = Number(cl);
   if (!Number.isInteger(size) || size < 1 || size > limit) return { status: 413 };
 }
 const chunks = [];
 let total = 0;
 try {
   for await (const chunk of req) {
     total += chunk.length;
     if (total > limit) return { status: 413 };
     chunks.push(chunk);
   }
 } catch {
   return { status: 400 };
 }
 if (total < 1) return { status: 400 };
 try {
   return { data: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
 } catch {
   return { status: 400 };
 }
}
export const model=()=>'gpt-6.3-astra';
export const ready=()=>fs.existsSync(socketPath);
export const ttsReady=()=>fs.existsSync(ttsSocketPath)||fs.existsSync(socketPath);
const activeTtsSocket=()=>fs.existsSync(ttsSocketPath)?ttsSocketPath:socketPath;
function budget(key,max,window){
 const now=Date.now(), list=(usage.get(key)||[]).filter(t=>t>now-window);
 if(list.length>=max)return false;
 list.push(now);
 usage.set(key,list);
 return true;
}
setInterval(()=>{for(const [k,v] of usage)if(v.at(-1)<Date.now()-3600000)usage.delete(k)},600000).unref();

export async function aiRequest(req,r,id,review,send){
 const fail=(n,error)=>send(r,n,{error});
 if(!features[id] || req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')
   return fail(400,'请从作品页发起。');
 if(!ready())return fail(503,offline);
 const limit=id==='26'?3200000:6000;
 const size=Number(req.headers['content-length']);
 if(!Number.isInteger(size)||size<1||size>limit)return fail(413,'资料过长，请缩短后再试。');
 const chunks=[];
 for await(const chunk of req)chunks.push(chunk);
 let data;
 try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{return fail(400,'资料格式错误。')}
 if(data?.consent!==true)return fail(403,'请先确认发送范围。');
 if(id==='26'){
   const keys=['engine','consent','change','jpg','points','plan','title','venue','brief','w','d','people','budget'];
   if(data.engine!=='cloud'||typeof data.jpg!=='string'||!data.jpg.startsWith('/9j/')||data.jpg.length>2933336||
      Object.keys(data).some(k=>!keys.includes(k)||(k!=='jpg'&&(typeof data[k]==='object'||String(data[k]).length>1600))))
     return fail(400,'请使用压缩后的场地照和本单需求。');
 }else if(typeof data.text!=='string'||!data.text.trim()||data.text.length>1000||Object.keys(data).some(k=>!['consent','text'].includes(k))){
   return fail(400,'请只发送本题所需文字，最多 1000 字。');
 }
 if(!ready())return fail(503,offline);

 if(!budget((review?'review/':'demo/')+(req.headers['x-real-ip']||req.socket.remoteAddress),review?240:120,600000)||
    !budget(review?'review':'demo',review?1200:600,3600000))return fail(429,'本轮体验次数已用完，请稍后再试。');
 const body=JSON.stringify(data);
 const p=http.request({socketPath,path:'/'+id,method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},signal:AbortSignal.timeout(90000)},up=>{
   let raw='';
   up.setEncoding('utf8');
   up.on('error',()=>fail(503,offline));
   up.on('data',chunk=>raw+=chunk);
   up.on('end',()=>{
     if(up.statusCode===429)return fail(429,'AI 繁忙或本日额度已用完，请继续使用原功能。');
     if(up.statusCode===422)return fail(422,'请移除隐私信息，确认只使用本题的示例资料。');
     if(up.statusCode===200){
       try{return send(r,200,JSON.parse(raw))}catch{}
     }
     return fail(502,'未获取可用的 AI 结果，原内容已保留。');
   });
 });
 p.on('error',()=>fail(503,offline));
 p.end(body);
}
let cachedTtsHealth={at:0,data:null};
export function ttsStatus(req,r,send){
 if(!ttsReady())return send(r,200,{ok:true,available:false,providers:[]});
 const now=Date.now();
 if(cachedTtsHealth.data&&cachedTtsHealth.data.available&&now-cachedTtsHealth.at<15000)return send(r,200,cachedTtsHealth.data);
 const p=http.request({socketPath:activeTtsSocket(),path:'/tts/health',method:'GET',signal:AbortSignal.timeout(3000)},up=>{
   let raw='';up.setEncoding('utf8');
   up.on('data',c=>raw+=c);
   up.on('end',()=>{
     try{const d=JSON.parse(raw);if(d?.available)cachedTtsHealth={at:Date.now(),data:d};return send(r,200,d)}catch{}
     return send(r,200,{ok:true,available:false,providers:[]});
   });
 });
 p.on('error',()=>send(r,200,{ok:true,available:false,providers:[]}));
 p.end();
}
export async function ttsRequest(req,r,review,send){
 return handleTts(req,r,review,send,'/tts',false);
}
export async function ttsStreamRequest(req,r,review,send){
 return handleTts(req,r,review,send,'/tts/stream',true);
}
async function handleTts(req,r,review,send,upstreamPath,stream){
 const fail=(n,error)=>send(r,n,{ok:false,fallback:true,error});
 if(req.method!=='POST'||!isJsonReq(req))return fail(400,'请使用 JSON 请求。');
 if(!ttsReady())return fail(503,'AI 语音暂未连接');
 const parsed=await readJsonBody(req,3200);
 if(parsed.status===413)return fail(413,'朗读文本过长');
 if(parsed.status)return fail(400,'请求格式错误');
 const data=parsed.data;
 const text=typeof data?.text==='string'?data.text.trim():'';
 if(!text||text.length>800)return fail(400,'朗读文本需在 1-800 字内');
 const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
 if(!budget((review?'tts-r/':'tts-d/')+ip,review?360:180,600000)||
    !budget('tts-all',4000,3600000))return fail(429,'语音朗读频率过高，请稍后再试');
 const body=JSON.stringify({
   text,
   lang:data.lang==='en'?'en':'zh',
   role:['default','warm','elder','narrator'].includes(data.role)?data.role:'warm',
   rate:Number.isFinite(Number(data.rate))?Math.max(-50,Math.min(100,Math.round(Number(data.rate)))):0,
 });
 let upStream=null;
 const p=http.request({socketPath:activeTtsSocket(),path:upstreamPath,method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},signal:AbortSignal.timeout(25000)},up=>{
   upStream=up;
   if(up.statusCode===200){
     const headers=stream
       ?{'Content-Type':'audio/mpeg','Cache-Control':'no-cache, no-store, no-transform','X-Accel-Buffering':'no'}
       :{'Content-Type':'audio/mpeg','Cache-Control':'private, max-age=600'};
     if(!stream&&up.headers['content-length'])headers['Content-Length']=up.headers['content-length'];
     if(up.headers['x-tts-provider'])headers['X-TTS-Provider']=up.headers['x-tts-provider'];
     if(up.headers['x-tts-cache'])headers['X-TTS-Cache']=up.headers['x-tts-cache'];
     r.writeHead(200,headers);
     up.on('error',()=>r.destroy());
     up.pipe(r);
     return;
   }
   up.resume();
   if(up.statusCode===429)return fail(429,'AI 语音繁忙，已回退本地朗读');
   if(up.statusCode===422)return fail(422,'包含受限信息，已跳过云端朗读');
   return fail(502,'AI 语音暂不可用');
 });
 const abort=()=>{
   if(upStream&&!upStream.destroyed)upStream.destroy();
   if(!p.destroyed)p.destroy();
 };
 r.on('close',abort);
 req.on('aborted',abort);
 p.on('error',()=>fail(503,'AI 语音服务未就绪'));
 p.end(body);
}
let cachedChatModels={at:0,data:null};
export function chatModels(req,r,send){
 const offlineModels={ok:false,available:false,presets:[],asrAvailable:false};
 if(!ready())return send(r,200,offlineModels);
 const now=Date.now();
 if(cachedChatModels.data&&now-cachedChatModels.at<15000)return send(r,200,cachedChatModels.data);
 const p=http.request({socketPath,path:'/chat/models',method:'GET',signal:AbortSignal.timeout(3000)},up=>{
   let raw='';up.setEncoding('utf8');
   up.on('error',()=>send(r,200,offlineModels));
   up.on('data',c=>raw+=c);
   up.on('end',()=>{
     if(up.statusCode===200){
       try{
         const d=JSON.parse(raw);
         if(d&&typeof d==='object'){
           if(d.available)cachedChatModels={at:Date.now(),data:d};
           return send(r,200,d);
         }
       }catch{}
     }
     return send(r,200,offlineModels);
   });
 });
 p.on('error',()=>send(r,200,offlineModels));
 p.end();
}
export async function chatStreamRequest(req,r,review,send){
 const fail=(n,error)=>send(r,n,{error});
 if(req.method!=='POST'||!isJsonReq(req))return fail(400,'请使用 JSON 请求。');
 if(!ready())return fail(503,offline);
 const parsed=await readJsonBody(req,32768);
 if(parsed.status===413)return fail(413,'对话内容过长，请精简后再试。');
 if(parsed.status)return fail(400,'请求格式错误。');
 const data=parsed.data;
 if(!data||typeof data!=='object'||Array.isArray(data))return fail(400,'请求格式错误。');
 if(typeof data.message!=='string'||!data.message.trim()||data.message.length>2000)return fail(400,'请输入 1-2000 字的对话内容。');
 if(!isValidAppId(data.appId))return fail(400,'无效的应用标识。');
 if(!verifyReferer(req,data.appId))return fail(403,'请求来源与当前页面不一致。');
 if(!ready())return fail(503,offline);
 const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
 if(!budget((review?'chat-r/':'chat-d/')+ip,review?180:90,600000)||
    !budget(review?'chat-all-r':'chat-all-d',review?2000:1000,3600000))return fail(429,'本轮对话次数已用完，请稍后再试。');
 const body=JSON.stringify(data);
 let upStream=null;
 const p=http.request({socketPath,path:'/chat/stream',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},signal:AbortSignal.timeout(95000)},up=>{
   upStream=up;
   if(up.statusCode===200){
     r.writeHead(200,{
       'Content-Type':'text/event-stream; charset=utf-8',
       'Cache-Control':'no-cache, no-store, no-transform',
       'X-Accel-Buffering':'no',
     });
     up.on('error',()=>r.destroy());
     up.pipe(r);
     return;
   }
   let raw='';up.setEncoding('utf8');
   up.on('error',()=>fail(503,offline));
   up.on('data',c=>{if(raw.length<16384)raw+=c});
   up.on('end',()=>{
     const code=[400,422,429,502,503].includes(up.statusCode)?up.statusCode:502;
     try{
       const err=JSON.parse(raw);
       if(err&&typeof err==='object')return send(r,code,err);
     }catch{}
     if(up.statusCode===429)return fail(429,'AI 繁忙或本日额度已用完，请稍后再试。');
     if(up.statusCode===422)return fail(422,'输入包含受限信息，请调整后再试。');
     if(up.statusCode===400)return fail(400,'对话参数有误。');
     return fail(502,'未获取可用的 AI 回复，请稍后再试。');
   });
 });
 const abort=()=>{
   if(upStream&&!upStream.destroyed)upStream.destroy();
   if(!p.destroyed)p.destroy();
 };
 r.on('close',abort);
 req.on('aborted',abort);
 p.on('error',()=>fail(503,offline));
 p.end(body);
}
export async function asrRequest(req,r,review,send){
 const fail=(n,error)=>send(r,n,{error});
 if(req.method!=='POST'||!isJsonReq(req))return fail(400,'请使用 JSON 请求。');
 if(!ready())return fail(503,'语音识别暂未连接。');
 const parsed=await readJsonBody(req,4100000);
 if(parsed.status===413)return fail(413,'录音文件过大，请缩短录音时长后再试。');
 if(parsed.status)return fail(400,'请求格式错误。');
 const data=parsed.data;
 if(!data||typeof data!=='object'||Array.isArray(data))return fail(400,'请求格式错误。');
 const audioB64=typeof data.audio_b64==='string'?data.audio_b64:(typeof data.audio==='string'?data.audio:'');
 if(!audioB64.trim()||audioB64.length>4096000)return fail(400,'音频数据无效或过长。');
 if(typeof data.mime!=='string'||!/^audio\/[\w.+-]+(?:\s*;\s*[\w.-]+=[\w.,+-]+)*$/i.test(data.mime.trim())||data.mime.length>120)return fail(400,'不支持的音频格式。');
 const appId=isValidAppId(data.appId)?data.appId:(isValidAppId(req.headers['x-saig-app'])?String(req.headers['x-saig-app']):'portal');
 if(!verifyReferer(req,appId))return fail(403,'请求来源与当前页面不一致。');
 if(!ready())return fail(503,'语音识别暂未连接。');
 const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
 if(!budget((review?'asr-r/':'asr-d/')+ip,review?120:60,600000)||
    !budget(review?'asr-all-r':'asr-all-d',review?1200:600,3600000))return fail(429,'语音识别频率过高，请稍后再试。');
 const body=JSON.stringify({audio_b64:audioB64,mime:data.mime,lang:data.lang||'zh',appId});
 const p=http.request({socketPath,path:'/asr',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},signal:AbortSignal.timeout(25000)},up=>{
   let raw='';up.setEncoding('utf8');
   up.on('error',()=>fail(503,'语音识别服务未就绪。'));
   up.on('data',c=>raw+=c);
   up.on('end',()=>{
     if(up.statusCode===200){
       try{return send(r,200,JSON.parse(raw))}catch{}
     }
     const code=[400,413,422,429,502,503].includes(up.statusCode)?up.statusCode:502;
     try{
       const err=JSON.parse(raw);
       if(err&&typeof err==='object')return send(r,code,err);
     }catch{}
     if(up.statusCode===429)return fail(429,'语音识别繁忙，请稍后再试。');
     if(up.statusCode===422)return fail(422,'音频内容无法识别或包含受限信息。');
     return fail(502,'语音识别暂不可用，请重试或改用文字输入。');
   });
 });
 p.on('error',()=>fail(503,'语音识别服务未就绪。'));
 p.end(body);
}
export function injectChat(html,appId,opts={}){
 if(opts?.embed||!ready()||html.includes('/saig26/ai-chat.js'))return html;
 let out=/<\/head>/i.test(html)
   ?html.replace(/<\/head>/i,CHAT_CSS_TAG+'</head>')
   :/<body(?=\s|>)/i.test(html)
     ?html.replace(/<body(?=\s|>)/i,m=>CHAT_CSS_TAG+m)
     :CHAT_CSS_TAG+html;
 out=/<\/body>(?![\s\S]*<\/body>)/i.test(out)
   ?out.replace(/<\/body>(?![\s\S]*<\/body>)/i,CHAT_SCRIPT_TAGS+'</body>')
   :out+CHAT_SCRIPT_TAGS;
 return out;
}
export function enhance(text,id,opts={}){
 const ttsTag=ttsReady()?'<script src="/saig26/ai-tts.js"></script>':'';
 let out=text;
 if(!features[id]||!ready()){
   if(ttsTag&&/<\/head>/i.test(out))out=out.replace(/<\/head>/i,ttsTag+'</head>');
   return injectChat(out,id,opts);
 }
 if(id==='26'){
   out=out.replace('if (location.hostname === "127.0.0.1") try {','try {')
     .replaceAll('赛事模型','云端模型').replaceAll('已配置模型','云端模型')
     .replace(/<\/head>/i,ttsTag+'</head>');
   return injectChat(out,id,opts);
 }
 const name='智能助手';
 const module=['11','17','30'].includes(id)?'ai-order':['23','32'].includes(id)?'ai-lookup':['12','13','14','15','18','20','21','25','27','28','29','34'].includes(id)?'ai-extra':'ai-writing';
 out=out.replace('零外部依赖纯本地运行','本地生成图案 · 可选 AI 文案')
   .replace(/<\/head>/i,'<link rel="stylesheet" href="/saig26/ai.css">'+ttsTag+'</head>')
   .replace(/<\/body>\s*<\/html>\s*$/i,
     '<script defer data-model="'+name+'" src="/saig26/ai.js"></script><script defer src="/saig26/'+module+'.js"></script></body></html>');
 return injectChat(out,id,opts);
}
export function enhanceSuite(text,id,opts={}){
 if(!/^T0[1-5]$/.test(id))return text;
 let out=text;
 if(ttsReady()&&!out.includes('/saig26/ai-tts.js')){
   const ttsTag='<script src="/saig26/ai-tts.js"></script>';
   out=/<\/head>/i.test(out)?out.replace(/<\/head>/i,ttsTag+'</head>'):out+ttsTag;
 }
 return injectChat(out,id,opts);
}
