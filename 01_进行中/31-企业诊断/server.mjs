import http from 'node:http';
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DiagnosisStore } from './lib/diagnosis-judge.mjs';
import { createEnterpriseKit } from './lib/enterprise-kit.mjs';
import { ClientArchive, dimensions } from './lib/client-archive.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { qrSvg } from './lib/qr.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

// 剥离网关反代子路径（如 /saig26/run/31/~room/）
const roomPrefix=/^(?:\/saig26)?\/run\/31(?:\/~[\w.-]+)?(?=\/|$)/
export function stripBase(rawPath) {
  return String(rawPath || '/').replace(roomPrefix,'') || '/'
}
function validPrefix(value){
  const prefix=String(value||'').split(',')[0].trim().replace(/\/+$/,'')
  return /^\/[\w.~/-]+$/.test(prefix)&&!prefix.includes('..')&&!prefix.includes('//')?prefix:''
}

function isPrivateIpv4Host(host = '') {
  const name = String(host).split(':')[0];
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name)) return false;
  const parts = name.split('.').map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

export function getLanIp() {
  const candidates = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal && isPrivateIpv4Host(a.address)) {
        candidates.push(a.address);
      }
    }
  }
  return candidates.find((ip) => ip.startsWith('192.168.')) || candidates[0] || '127.0.0.1';
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm'
};

function sendJson(res, status, data) {
  const blob = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': blob.length,
    'Cache-Control': 'no-store'
  });
  res.end(blob);
}

async function readJsonBody(req, maxBytes = 131072) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw Object.assign(new Error('Payload too large'), { status: 413 });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}

function serveStatic(res, reqPath) {
  const cleanRel = reqPath === '/' ? 'index.html' : decodeURIComponent(reqPath.replace(/^\/+/, ''));
  const resolved = path.resolve(PUBLIC_DIR, cleanRel);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    res.writeHead(404);
    return res.end('Not Found');
  }
  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    ...(cleanRel==='scan/read.js'?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"}:{}),
    'Cache-Control': /^scan\/(?:core\.(?:js|wasm)|chi-sim\.txt)$/.test(cleanRel)?'private, max-age=86400':'no-store'
  });
  fs.createReadStream(resolved).pipe(res);
}

export function createAppServer({ dataDir = process.env.DATA_DIR || path.join(__dirname, 'data') } = {}) {
  const enterprise = createEnterpriseKit({
    appId: '31', appTitle: '中小微企业经营诊断工作台', port: 8831, dataDir,
    roles: ['consultant', 'client'], adminRoles: ['consultant'], syntheticOnly: false
  });
  const archive = new ClientArchive(dataDir);
  const store = new DiagnosisStore(dataDir, () => archive.state.weights);

  function ticket(id){
    if(!store.state.linkKey){store.state.linkKey=randomBytes(32).toString('base64url');store._save()}
    return createHmac('sha256',store.state.linkKey).update(String(id)).digest('base64url')
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      const rawPath = decodeURIComponent(url.pathname);
      const explicit=validPrefix(process.env.PUBLIC_BASE_PATH||req.headers['x-forwarded-prefix'])
      const visiblePrefix=rawPath.match(roomPrefix)?.[0]||''
      const gatewayPrefix=visiblePrefix||explicit
      const pathname=explicit&&(rawPath===explicit||rawPath.startsWith(explicit+'/'))?rawPath.slice(explicit.length)||'/':stripBase(rawPath)
      const method = (req.method || 'GET').toUpperCase()
      const auth=()=>enterprise.getSession(req)
      const clientId=req.headers.cookie?.match(/(?:^|;\s*)zx31guest=([A-Za-z0-9_-]{32})(?:;|$)/)?.[1]
      const clientKey=req.headers['x-client-access']
      const view=(url.searchParams.get('role')==='client'&&pathname!=='/api/qrcode')||req.headers['x-role']==='client'||!!clientId&&!auth().staff||!!clientKey
      const clientMode=()=>view||auth().staff?.role==='client'
      const owner=()=>auth().staff?.id||(clientId?'guest-'+createHash('sha256').update(clientId).digest('hex').slice(0,32):undefined)
      const deny=(message='仅顾问可执行此操作')=>{sendJson(res,403,{ok:false,error:message});return false}
      const consultant=()=>{
        if(clientMode())return deny()
        return enterprise.enforceRole(req,res,['consultant']).allowed
      }
      const canReadRecord=id=>{
        const session=auth(),rec=store.getRecord(id)
        if(!clientMode())return consultant()
        if(session.commercialMode&&!session.authenticated)return deny('请先登录企业账户')
        if(!rec)return deny('无法读取该档案')
        if(rec.sample&&/^sample-\d+$/.test(id))return true
        if(rec.ownerId&&rec.ownerId===owner())return true
        if(store.state.linkKey&&typeof clientKey==='string'&&/^[\w-]{43}$/.test(clientKey)
           &&timingSafeEqual(Buffer.from(clientKey),Buffer.from(ticket(id))))return true
        return deny('请使用本企业的诊断链接')
      }
      const requestId=body=>String(req.headers['idempotency-key']||body.idempotencyKey||'')
      const guard=()=>{
        const initial=auth(),actor=owner()
        return ()=>{
          if(initial.commercialMode!==auth().commercialMode||owner()!==actor)throw Object.assign(Error('登录已变更，请刷新后重试'),{status:403})
        }
      }
      const forRole=out=>clientMode()?{...out,records:[],aiStats:undefined}:out
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('X-Content-Type-Options','nosniff')
      if(pathname==='/'&&method==='GET'&&url.searchParams.get('role')==='client'&&!clientId&&!auth().authenticated){
        res.setHeader('Set-Cookie','zx31guest='+randomBytes(24).toString('base64url')+'; Path='+(gatewayPrefix||'/')+'; HttpOnly; SameSite=Lax; Max-Age=2592000'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''))
      }
      if(pathname.startsWith('/api/enterprise/')){
        if(clientMode()&&!/\/(?:login|logout|session|public)$/.test(pathname))return deny()
        return await enterprise.handleRequest(req,res,pathname,url)
      }
      if (method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site') {
        return sendJson(res, 403, { ok: false, error: '禁止跨站写入' });
      }
      if(pathname==='/api/approval'&&method==='POST'){
        if(!consultant())return
        const body=await readJsonBody(req)
        if(!consultant())return
        return sendJson(res,200,store.requireApproval(body.required))
      }
      if (pathname === '/api/clients' && method === 'GET') {
        if (!consultant()) return;
        return sendJson(res, 200, { ok: true, ...archive.state, dimensions });
      }
      if (pathname === '/api/clients' && method === 'POST') {
        if (!consultant()) return;
        const body = await readJsonBody(req);
        if (!consultant()) return;
        const client = archive.addVisit(body);
        return sendJson(res, 200, { ok: true, client, record: client.history.at(-1) });
      }
      const compare = /^\/api\/clients\/([^/]+)\/compare$/.exec(pathname);
      if (compare && method === 'GET') {
        if (!consultant()) return;
        return sendJson(res, 200, { ok: true, ...archive.compare(compare[1]) });
      }
      if (pathname === '/api/weights' && (method === 'GET' || method === 'PUT')) {
        if (method === 'PUT') {
          if (!consultant()) return;
          const body = await readJsonBody(req);
          if (!consultant()) return;
          archive.setWeights(body?.weights ?? body);
        }
        return sendJson(res, 200, { ok: true, dimensions, weights: archive.state.weights });
      }
      if (pathname === '/api/export/diagnosis.csv' && method === 'GET') {
        if (!consultant()) return;
        const csv = archive.csv(store.state.records);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="diagnosis.csv"',
          'Cache-Control': 'no-store'
        });
        return res.end(csv);
      }

      const activePort = server.address()?.port || Number(process.env.PORT || 8831);
      const lan = getLanIp();

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          storage:'sqlite', service: 'saig31-enterprise-diagnosis',
          mode: 'node',
          port: activePort,
          lan,
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
          aiWorkReady: isWorkAiAvailable(),
          strict:!!store.state.strict,clientView:clientMode(),
          recordCount: clientMode()?undefined:store.listRecords().length,
          aiStats: store.state.aiStats,
          time: new Date().toISOString()
        });
      }

      if (pathname === '/api/qrcode' && method === 'GET') {
        if(clientMode())return deny()
        if(auth().commercialMode&&!enterprise.enforceRole(req,res,['consultant']).allowed)return
        const qrRole = url.searchParams.get('role') === 'consultant' ? 'consultant' : 'client';
        const recParam = String(url.searchParams.get('recordId') || '').trim();
        const safeRec = /^[a-zA-Z0-9_-]{1,40}$/.test(recParam) ? `&recordId=${encodeURIComponent(recParam)}` : '';
        const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
        const reqHost = String(req.headers.host || '').trim();
        const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
        const isLoopback = !reqHost || /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(reqHost);

        let baseUrl = '';
        const rawBase = url.searchParams.get('base') || '';
        if (rawBase) {
          try {
            const parsed = new URL(rawBase);
            const allowedHosts = [xfHost, reqHost].filter(Boolean);
            const isAllowed = allowedHosts.includes(parsed.host) || isPrivateIpv4Host(parsed.host);
            if (isAllowed && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(parsed.host)) {
              baseUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '') + '/';
            }
          } catch {}
        }
        if (!baseUrl) {
          if (xfHost && (gatewayPrefix || process.env.SAIG_AI_SOCKET || process.env.SAIG_TRUST_PROXY === '1')) {
            baseUrl = `${proto}://${xfHost}${gatewayPrefix}/`;
          } else if (gatewayPrefix && reqHost) {
            baseUrl = `${proto}://${reqHost}${gatewayPrefix}/`;
          } else if (!isLoopback && reqHost) {
            baseUrl = `http://${reqHost}/`;
          } else {
            baseUrl = `http://${server.address()?.address==='127.0.0.1'?'127.0.0.1':lan}:${activePort}/`;
          }
        }

        const include=qrRole==='client'&&safeRec&&store.getRecord(recParam)
        const targetUrl = `${baseUrl}?role=${qrRole}${safeRec}`+(include?'#access='+ticket(recParam):'');
        const label = qrRole === 'consultant' ? '知序顾问诊断复核台二维码' : '知序企业负责人诊断端二维码';
        const svg = qrSvg(targetUrl, { label });
        if (url.searchParams.get('format') === 'svg') {
          res.writeHead(200, {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'no-store'
          });
          return res.end(svg);
        }
        return sendJson(res, 200, { ok: true, role: qrRole, url: targetUrl, lan, svg });
      }

      if (pathname === '/api/diagnoses' && method === 'GET') {
        if (!consultant()) return;
        return sendJson(res, 200, {
          ok: true,
          records: store.listRecords(),strict:!!store.state.strict,
          aiStats: store.state.aiStats,
          aiSocketConfigured: Boolean(process.env.SAIG_AI_SOCKET)
        });
      }

      const detailMatch = /^\/api\/diagnoses\/([^/]+)$/.exec(pathname);
      if (detailMatch && method === 'GET') {
        if (!canReadRecord(detailMatch[1])) return;
        const rec = store.getRecord(detailMatch[1]);
        if (!rec) return sendJson(res, 404, { ok: false, error: '未找到诊断档案' });
        const next=store.state.records.find(r=>r.parentId===rec.id)
        const nextRecordId=next&&(!clientMode()||next.ownerId&&next.ownerId===owner())?next.id:null
        return sendJson(res,200,{ok:true,record:rec,nextRecordId})
      }

      const exportMatch = /^\/api\/diagnoses\/([^/]+)\/export$/.exec(pathname);
      if (exportMatch && method === 'GET') {
        if (!canReadRecord(exportMatch[1])) return;
        const format = url.searchParams.get('format') || 'md';
        const out = store.exportRecord(exportMatch[1], format);
        res.writeHead(200, {
          'Content-Type': out.mime,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(out.filename)}`
        });
        return res.end(out.body);
      }

      const metricsMatch=/^\/api\/diagnoses\/([^/]+)\/metrics$/.exec(pathname)
      if(metricsMatch&&method==='POST'){
        const body=await readJsonBody(req)
        if(!canReadRecord(metricsMatch[1]))return
        const rec=store.getRecord(metricsMatch[1])
        if(!rec)return sendJson(res,404,{error:'未找到诊断记录'})
        if(clientMode()&&(!rec.ownerId||rec.ownerId!==owner()))return deny('分享报告仅供查看')
        const out=await store.rejudgeRecord(rec.id,{}, {metrics:body.metrics,key:requestId(body),beforeSave:guard()})
        return sendJson(res,200,forRole(out))
      }
      const rejudgeMatch = /^\/api\/diagnoses\/([^/]+)\/rejudge$/.exec(pathname);
      if (rejudgeMatch && method === 'POST') {
        const body = await readJsonBody(req);
        if (!consultant()) return;
        const out = await store.rejudgeRecord(rejudgeMatch[1], body.patch || body,{key:requestId(body),beforeSave:guard()});
        return sendJson(res, 200, out);
      }

      const overrideMatch = /^\/api\/diagnoses\/([^/]+)\/override$/.exec(pathname);
      if (overrideMatch && method === 'POST') {
        const body = await readJsonBody(req);
        if (!consultant()) return;
        if(auth().staff?.id==='api')return deny('请由顾问本人登录复核')
        if(auth().staff?.name)body.operator=auth().staff.name
        const out = store.overrideRecord(overrideMatch[1], body || {});
        return sendJson(res, 200, out);
      }

      if((pathname.startsWith('/api/chat/')||pathname==='/api/ai/judge')&&!enterprise.enforceRole(req,res,['consultant','client']).allowed)return
      if ((pathname === '/api/diagnose' || pathname === '/api/ai/judge') && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)) {
          const login=enterprise.enforceRole(req,res,['consultant','client'])
          if(!login.allowed)return
          if(clientMode()&&!owner())return deny('请从企业端页面进入')
          const out = await store.runDiagnose({
            answers: body.answers,
            opts: body.opts || {},
            ownerId:owner(),metrics:body.metrics||{},key:requestId(body),beforeSave:guard(),
            skipRemote: body.skipRemote === true
          });
          if(clientMode())out.records=[]
          if (pathname === '/api/diagnose') return sendJson(res,200,forRole(out));
          return sendJson(res, 200, { ...out.aiVerdict, recordId: out.record.id, result: out.result, records: out.records });
        }
        if (pathname === '/api/diagnose') {
          return sendJson(res, 400, { ok: false, error: '缺少诊断问卷 answers' });
        }
        const text = String(body.text || body.input || '').trim();
        if (!text) return sendJson(res, 400, { ok: false, error: '请输入企业现状描述或问卷答案' });
        const out = await store.judgeOral({
          text,
          context: body.context || {},
          skipRemote: body.skipRemote === true
        });
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/chat/analyze' && method === 'POST') {
        const body = await readJsonBody(req);
        const text = String(body.text || body.input || '').trim();
        if (!text) return sendJson(res, 400, { ok: false, error: '请输入企业现状描述' });
        const out = await store.analyzeChat({
          text,
          currentAnswers: body.currentAnswers && typeof body.currentAnswers === 'object' ? body.currentAnswers : {},
          missingDims: Array.isArray(body.missingDims) ? body.missingDims : [],
          hitCount: Number(body.hitCount || 0),
          skipRemote: body.skipRemote === true
        });
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/chat/followup' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.recordId && !canReadRecord(body.recordId)) return;
        const question = String(body.question || body.text || '').trim();
        if (!question) return sendJson(res, 400, { ok: false, error: '请输入追问内容' });
        const out = await store.answerFollowup({
          question,
          answers: body.answers && typeof body.answers === 'object' ? body.answers : {},
          result: body.result && typeof body.result === 'object' ? body.result : null,
          recordId: body.recordId || null,
          skipRemote: body.skipRemote === true
        });
        return sendJson(res, 200, out);
      }

      if (pathname === '/api/reset' && method === 'POST') {
        if (!consultant()) return;
        return sendJson(res, 200, store.reset());
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, error: 'Not Found' });
      }

      return serveStatic(res, pathname);
    } catch (err) {
      if (err.syscall) return sendJson(res, 500, { ok: false, error: '数据存取失败' });
      return sendJson(res, err.status || 400, { ok: false, error: err.message || '请求错误' });
    }
  });
  return server;
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const port = Number(process.env.PORT || 8831);
  const host = process.env.HOST || '0.0.0.0';
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log(`SAIG #31 backend listening on http://${host}:${server.address().port}`);
  });
}
