// Configuration around the unmodified enterprise session API. Public pages never receive staff data.
import fs from 'node:fs';
import path from 'node:path';
import {createEnterpriseKit} from './enterprise-kit.mjs';

export function staffAccess({appId,appTitle,dataDir,env=process.env}) {
  const enabled=env.ENTERPRISE_LOCK==='1'||env.ENTERPRISE_ADMIN_PIN||
    fs.existsSync(path.join(dataDir,'enterprise.json'));
  const kit=enabled ? createEnterpriseKit({appId,appTitle,dataDir,env,roles:['curator','visitor'],adminRoles:['curator']}) : null;
  const guest=(req,url)=>[req.headers['x-saig-role'],req.headers['x-client-role'],req.headers['x-t04-role'],...url.searchParams.getAll('role')]
    .some(v=>/(?:^|,\s*)(?:visitor|guest|tour|citizen|public|verify|proof|client)(?:,|$)/i.test(v||'')) || url.searchParams.get('public')==='1';
  const authorized=(req,url)=>!guest(req,url) && (!kit?.getSession(req).commercialMode || kit.getSession(req).staff?.role==='curator');

  async function handle(req,res,url,pathname,{privateApi=false,privatePage=false}) {
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));return true;};
    if (pathname.startsWith('/api/enterprise/')) {
      if (pathname==='/api/enterprise/session' && !kit) return json(200,{ok:true,commercialMode:false,authenticated:false,staff:null});
      if (!kit || !/^\/api\/enterprise\/(?:session|login|logout)$/.test(pathname)) return json(403,{ok:false,error:'此入口限工作人员登录使用'});
      await kit.handleRequest(req,res,pathname,url);
      return true;
    }
    if (pathname==='/staff-login.js' && req.method==='GET') {
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
      res.end(fs.readFileSync(new URL('../public/staff-login.js',import.meta.url)));
      return true;
    }
    if (!['GET','HEAD'].includes(req.method) && req.headers['sec-fetch-site']==='cross-site') return json(403,{ok:false,error:'请从本站操作'});
    if (authorized(req,url)) return false;
    if (privateApi) {
      if (kit?.getSession(req).commercialMode && !guest(req,url) && !kit.enforceRole(req,res,['curator']).allowed) return true;
      return json(403,{ok:false,error:'此操作仅对授权的工作人员开放'});
    }
    if (privatePage && kit?.getSession(req).commercialMode) {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'self'"});
      res.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>${appTitle} · 工作人员登录</title><style>
        *{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#f5f1e7;color:#2a241e;font:15px/1.65 system-ui}
        main{width:min(88vw,420px);border-top:3px solid #963626;padding:32px 0}h1{font:600 29px/1.4 "Songti SC",serif}small{letter-spacing:.12em;color:#823328}
        input,button{display:block;width:100%;font:inherit;border:1px solid #c6b9a7;border-radius:5px;padding:12px;margin:8px 0 22px;background:#fffdfa}button{background:#224b44;color:white;cursor:pointer}
        [role=alert]{color:#802a26}</style><main><small>墨以文化　/　工作人员</small><h1>${appTitle}</h1>
        <form id="staff-auth"><label>值守口令<input name="pin" type="password" autocomplete="current-password" inputmode="numeric" required maxlength="16"></label>
        <button>登录工作台</button><p role="alert"></p></form></main><script src="./staff-login.js"></script></html>`);
      return true;
    }
    return false;
  }
  return {handle,authorized,hasSession:req=>kit?.getSession(req).staff?.role==='curator'};
}
