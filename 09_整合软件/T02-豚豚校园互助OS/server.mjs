import { createServer as httpServer } from 'node:http';
import { existsSync, realpathSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultDataDir, openStore } from './lib/store.mjs';
import { check, permit } from './lib/common.mjs';
import { createEnterpriseKit } from './lib/enterprise-kit.mjs';
import { adminRead, adminWrite, exportLedger, ledgerColumns } from './lib/operations.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { get, identity, mutate, numbers, stats, view } from './lib/api.mjs';

const root=fileURLToPath(new URL('./public/',import.meta.url));
const prefix=/^\/saig26\/suite\/T02(?:\/~[A-Za-z0-9_-]+)?(?=\/|$)/;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml; charset=utf-8','.png':'image/png','.webp':'image/webp',
  '.woff2':'font/woff2','.woff':'font/woff','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.json':'application/json','.mp3':'audio/mpeg'};
const security={
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
};
function send(res,status,data,type='application/json; charset=utf-8') {
  const buf=Buffer.from(type.startsWith('application/json;')?JSON.stringify(data):data);
  res.writeHead(status,{'Content-Type':type,'Content-Length':buf.length});
  res.end(buf);
}
async function body(req) {
  check(req.headers['sec-fetch-site']!=='cross-site','不接受跨站写入',403);
  const chunks=[];
  let count=0;
  for await (const buf of req) {
    count+=buf.length;
    check(count<=32768,'请求过大',413);
    chunks.push(buf);
  }
  if (!count) return {};
  check(/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''),'请发送 JSON',415);
  let result;
  try { result=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { check(false,'JSON 格式错误',400); }
  check(result && typeof result==='object' && !Array.isArray(result),'需要 JSON 对象',400);
  return result;
}
async function asset(res,path) {
  try {path=decodeURIComponent(path);} catch {check(false,'路径无效',400);}
  if (path==='/') path='/index.html';
  const type=mime[extname(path)];
  check(type && !path.split('/').some(x=>x.startsWith('.')) && !/[\\\0]/.test(path),'未找到资源',404);
  const dir=await realpath(root);
  const file=await realpath(join(dir,path)).catch(()=>null);
  check(file && file.startsWith(dir+sep) && (await stat(file)).isFile(),'未找到资源',404);
  send(res,200,await readFile(file),type);
}
function lan(server,base) {
  const address=server.address();
  const port=address?.port ?? Number(process.env.PORT || 8902);
  const hosts=Object.values(networkInterfaces()).flat().filter(x=>!x.internal && x.family==='IPv4' &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address));
  const urls=hosts.filter(h=>address?.address==='0.0.0.0'||address?.address==='::'||address?.address===h.address)
    .map(h=>'http://'+h.address+':'+port+base+'/');
  return {urls,port,lanEnabled:urls.length>0,basePath:base+'/'};
}
export function createServer({dataDir=defaultDataDir()}={}) {
  const streams=new Map();
  let enterpriseKit;
  function enterprise() {
    return enterpriseKit ??= createEnterpriseKit({
      appId:'T02',appTitle:'豚豚校园 · Agent 自主互助 OS',port:8902,dataDir,serviceName:'tuntun-t02',
      roles:['steward','requester','helper'],adminRoles:['steward'],syntheticOnly:false,allowPaymentQr:false,
      webhookEvents:['dispute.opened','dispute.resolved'],
      csvSchemas:[{name:'ledger',headers:ledgerColumns}],
      onGoLiveReset:store.reset,
      getBackupPayload:async()=>{await store.idle();return store.read();},
      applyRestorePayload:store.restore
    });
  }
  function authorizedStream(res,auth) {
    if (auth.role!=='steward' || !enterpriseKit) return true;
    const session=enterpriseKit.getSession(res.req);
    if (!session.commercialMode || session.staff?.role==='steward') return true;
    res.end();
    streams.delete(res);
    return false;
  }
  function push(res,auth,state) {
    if (!authorizedStream(res,auth)) return;
    if (res.destroyed || res.writableLength>1048576) return res.destroy();
    res.write('id: '+state.revision+'\nevent: state\ndata: '+JSON.stringify(view(state,auth))+'\n\n');
  }
  const store=openStore({dataDir,onChange:s=>{
    for(const [res,auth] of streams) {
      try {push(res,auth,s);} catch {res.destroy();}
    }
  }});
  // 未启用企业服务的演示目录仍只需一份业务存档。已锁定的实例启动时立即加载权限。
  if (process.env.ENTERPRISE_LOCK==='1' || process.env.ENTERPRISE_ADMIN_PIN ||
      process.env.ENTERPRISE_API_TOKEN || existsSync(join(dataDir,'enterprise.json'))) enterprise();
  const server=httpServer(async(req,res)=>{
    for(const [k,v] of Object.entries(security)) res.setHeader(k,v);
    try {
      const url=new URL(req.url,'http://localhost');
      const base=url.pathname.match(prefix)?.[0] ?? '';
      const path=url.pathname.slice(base.length) || '/';
      if (path.startsWith('/api/enterprise/')) {
        await enterprise().handleRequest(req,res,path,url);
        if (req.method!=='GET') for (const [stream,auth] of streams) authorizedStream(stream,auth);
        return;
      }
      if (!path.startsWith('/api/')) {
        check(['GET','HEAD'].includes(req.method),'不允许该方法',405);
        return await asset(res,path);
      }
      const name=path.slice(5);
      const write=['PUT','POST'].includes(req.method);
      check(write || req.method==='GET','不允许该方法',405);
      const b=write?await body(req):{};
      const admin=name.startsWith('admin/') || name==='export/ledger.csv';
      const route=req.method+' '+name;
      function authorize(s) {
        const session=enterpriseKit?.getSession(req);
        const governance=route==='PUT escrow/limits' || /^POST credit\/clusters\/.+\/adjudicate$/.test(route) ||
          (name.endsWith('/dispute') && b.action==='settle') ||
          (route==='POST ai/override' && s.judgments.some(j=>j.result.id===(b.judgmentId ?? b.id) && j.effect));
        const auth=identity(req,url,b,admin || governance?session?.staff?.role:undefined);
        if ((admin || governance || auth.role==='steward') && session?.commercialMode) {
          if (!enterpriseKit.enforceRole(req,res,['steward']).allowed) return null;
        }
        if (admin || (governance && session?.commercialMode)) permit(auth.role==='steward');
        auth.staffId=session?.staff?.id ?? auth.actor;
        return auth;
      }
      if (write) {
        let event;
        const output=await store.write(async s=>{
          const auth=authorize(s);
          permit(auth);
          const result=await (admin?adminWrite(s,auth,route,b):mutate(s,auth,route,b));
          const id=result.override?.judgmentId ?? result.judgment?.id;
          event=result.dispute ?? (id && s.disputes.find(d=>d.id===id));
          return result;
        });
        if (event && enterpriseKit) {
          const {id,orderId,status,resolution}=event;
          const closed=status==='resolved';
          const notifications=await enterpriseKit.dispatchWebhook(closed?'dispute.resolved':'dispute.opened',{
            title:closed?'互助申诉已裁决':'互助申诉待处理',summary:orderId+' · '+(resolution ?? '待处理'),
            payload:{id,orderId,status,resolution}
          }).catch(()=>[{ok:false}]);
          if (admin) output.notifications=notifications;
        }
        return send(res,200,{ok:true,...output});
      }
      await store.sweep();
      const s=store.read();
      const auth=authorize(s);
      if (!auth) return;
      if (name==='export/ledger.csv') {
        res.setHeader('Content-Disposition','attachment; filename="tuntun-t02-ledger.csv"');
        return send(res,200,exportLedger(s),'text/csv; charset=utf-8');
      }
      if (admin) return send(res,200,{ok:true,...adminRead(s,auth,name,url)});
      if (name==='health') return send(res,200,{ok:true,service:'t02-tuntun-campus-os',suite:'T02',orders:numbers,
        aiSocket:Boolean(process.env.SAIG_AI_SOCKET),workAiReady:isWorkAiAvailable(),version:'1.0.0',sseClients:streams.size,stats:stats(s)});
      if (name==='lan') return send(res,200,{ok:true,...lan(server,base)});
      if (name==='events') {
        check(streams.size<128,'实时连接已满',503);
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no','Connection':'keep-alive','Cache-Control':'no-cache, no-transform'});
        streams.set(res,auth);
        res.once('close',()=>streams.delete(res));
        push(res,auth,s);
        return;
      }
      const result=get(s,auth,name);
      if (typeof result==='string') return send(res,200,result,mime['.svg']);
      send(res,200,{ok:true,...result});
    } catch(e) {
      if (res.writableEnded) return;
      if (res.headersSent) return res.destroy();
      const status=e.status || 500;
      send(res,status,{ok:false,error:status===500?'暂时无法完成请求':e.message});
    }
  });
  const sweep=setInterval(()=>store.sweep().catch(()=>console.error('自动退款写入失败')),500).unref();
  const heartbeat=setInterval(()=>{for (const [res,auth] of streams) if (authorizedStream(res,auth)) res.write(': keep-alive\n\n');},15000).unref();
  server.stopEvents=()=>{
    clearInterval(sweep);
    clearInterval(heartbeat);
    for (const res of streams.keys()) res.end();
    streams.clear();
  };
  server.once('close',server.stopEvents);
  server.idle=store.idle;
  return server;
}
const isMain = (() => {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return resolve(process.argv[1]) === fileURLToPath(import.meta.url); }
})();
if (isMain) {
  try {
    const app=createServer();
    app.on('error',()=>{console.error('T02 无法监听指定端口');process.exitCode=1;});
    app.listen(Number(process.env.PORT || 8902),process.env.HOST || '127.0.0.1',()=>console.log('T02 已启动，端口 '+app.address().port));
    for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
      app.stopEvents();
      app.close(async()=>{await app.idle();process.exit(0);});
    });
  } catch {console.error('T02 启动失败，请核对存档与目录权限');process.exitCode=1;}
}
