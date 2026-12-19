// 蜂鸟活动 · T05 一体化工作台服务（活动方案 / 报价核对 / 施工打卡 / 印刷出图），零外部依赖 Node.js 22
// 启动：node server.mjs（默认 127.0.0.1:8826，可用 HOST / SAIG_BIND_HOST / PORT 覆盖）
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeForClient, WATERMARK_TEXT } from './lib/proposals.mjs';
import { resolveMaterial } from './lib/semantic.mjs'
import { thinkAndJudge, modifyWithAI, sceneFrom, parseBrief, readVenue } from './lib/ai-advisor.mjs';
import { aiAvailable, judge, merge } from './lib/ai-socket.mjs';
import { createEnterpriseKit } from './lib/enterprise-kit.mjs';
import { catalogCsv, columns, defaultCatalog, importCatalog, updateCatalog } from './lib/t05/baseline.mjs';
import { createWorkspaces, requireField } from './lib/t05/workspaces.mjs';
import { auditQuote, quoteVerdict, importQuote } from './lib/t05/quote.mjs';
import { decodeAsset, MAX_ASSET } from './lib/t05/assets.mjs';
import { toCsv } from './lib/enterprise-kit.mjs';
import { assess, statusLabels, crewTasks, notice } from './lib/t05/checkin.mjs';
import { auditBase, printItems, billPoints } from './src/design.js';
import { onDevice } from './lib/loopback.mjs'
import { workflow, entries, currentSign, selectedProject, versionList, versionAt, storeRevision, reprice, confirmAction, bindPublication, logPublication, bindRecord, printReview, digest } from './lib/t05/workflow.mjs'
import { zipSync } from './src/zip.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC = path.join(ROOT, 'public');
const DEFAULT_DATA = path.join(ROOT, 'data');
const MAX_BODY = 16 * 1024 * 1024;
const PROXY_PREFIX_RE = /^(?:\/saig26)?\/(?:run\/26|suite\/T05)(?:\/~[^/]+)?(?=\/|$)/;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon'
};

function cleanPrefix(input) {
  const value = String(input || '').split(',')[0].trim().replace(/\/+$/, '');
  return /^\/[a-zA-Z0-9_~./-]+$/.test(value) && !value.includes('..') && !value.includes('//') ? value : '';
}

export function normalizeRoutePath(rawPathname, forwarded = '', base = process.env.PUBLIC_BASE_PATH) {
  let p;
  try { p = decodeURIComponent(rawPathname || '/'); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  for (const prefix of [cleanPrefix(forwarded), cleanPrefix(base)].sort((a,b) => b.length - a.length))
    if (prefix && (p === prefix || p.startsWith(prefix + '/'))) p = p.slice(prefix.length);
  return p.replace(PROXY_PREFIX_RE, '') || '/';
}

export function getBaseUrl(req) {
  const host = req.headers['x-forwarded-host']?.split(',')[0].trim() || req.headers.host || `127.0.0.1:${process.env.PORT || 8826}`;
  const proto = req.headers['x-forwarded-proto']?.split(',')[0] === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

export function pickLanIPv4(interfaces = os.networkInterfaces()) {
  const list = [];
  for (const [name, addrs] of Object.entries(interfaces || {})) {
    for (const addr of addrs || []) {
      const fam = typeof addr.family === 'number' ? `IPv${addr.family}` : addr.family;
      if (fam !== 'IPv4' || addr.internal) continue;
      const ip = String(addr.address || '');
      if (!ip || ip.startsWith('127.') || ip.startsWith('169.254.')) continue;
      let score = 9;
      if (ip.startsWith('192.168.')) score = 1;
      else if (ip.startsWith('10.')) score = 2;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score = 3;
      else if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) score = 8;
      if (/^(utun|tailscale|docker|veth|vmnet|bridge|llw|awdl)/i.test(name)) score += 4;
      list.push({ ip, score });
    }
  }
  return list.sort((a, b) => a.score - b.score).map((x) => x.ip);
}

export function getShareBaseUrl(req, { lanIp } = {}) {
  const base = getBaseUrl(req);
  if (!/^https?:\/\/(?:127\.0\.0\.1|localhost)(?=[:/]|$)/.test(base)) return base;
  const ip = lanIp !== undefined ? lanIp : (process.env.LAN_IP || pickLanIPv4()[0]);
  if (!ip) return base;
  return base.replace(/^(https?:\/\/)(?:127\.0\.0\.1|localhost)(?=[:/]|$)/, `$1${ip}`);
}

const contentName = (name) => `attachment; filename="${encodeURIComponent(name).replace(/%/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

export function createAppServer({ dataDir = process.env.DATA_DIR || DEFAULT_DATA, publicDir = DEFAULT_PUBLIC, env = process.env } = {}) {
  const sseClients = new Map();
  const offline = env.SAIG_AI_OFFLINE === '1';
  const workspaces = createWorkspaces(dataDir, (projectId) => {
    for (const [id, clients] of sseClients) {
      if (projectId && id !== 'crew:' + projectId && !id.startsWith('P26-' + projectId + '-') &&
          !(projectId === 'default' && /^P26-\d+$/.test(id))) continue;
      for (const client of clients) client.end();
      sseClients.delete(id);
    }
  });
  const deploymentFiles = {};
  for (const file of ['Dockerfile', 'docker-compose.yml', '.env.example', 'start-enterprise.sh']) {
    const filename = path.join(ROOT, file);
    if (fs.existsSync(filename)) deploymentFiles[file] = fs.readFileSync(filename, 'utf8');
  }
  // 精简部署可能不含隐藏的示例文件。只提供与本项目启动器一致的空白示例。
  deploymentFiles['.env.example'] ??= `# 蜂鸟创意 · 活动工程四步一体机 (fengniao-t05) · 8826
PORT=8826
HOST=127.0.0.1
DATA_DIR=./data
ENTERPRISE_LOCK=1
# 必填，设置独立的 4 至 16 位数字 PIN
ENTERPRISE_ADMIN_PIN=
ENTERPRISE_API_TOKEN=
SAIG_AI_OFFLINE=1
ENTERPRISE_AI_BASE_URL=
ENTERPRISE_AI_MODEL=
ENTERPRISE_AI_API_KEY=
ENTERPRISE_ALLOW_LAN_AI=0
ENTERPRISE_ALLOW_LAN_WEBHOOK=0
`
  const enterpriseKit = createEnterpriseKit({
    appId: 'T05', appTitle: '蜂鸟创意 · 活动工程四步一体机', dataDir, port: 8826, env, deploymentFiles,
    roles: ['designer', 'crew', 'client'], adminRoles: ['designer'], syntheticOnly: false,
    webhookEvents: ['client.signoff', 'client.feedback'],
    csvSchemas: [{ id: 'baseline', name: '物料基准价（单价分，税率 %）', columns,
      exportPath: '/api/t05/baseline.csv', importPath: '/api/t05/baseline/import-csv' }],
    onGoLiveReset: workspaces.onGoLiveReset, getBackupPayload: workspaces.getBackupPayload,
    applyRestorePayload: workspaces.applyRestorePayload
  });
  const ai = { env, callEnterpriseAi: input => enterpriseKit.callEnterpriseAi(input) };
  function branding() {
    const { config, commercialMode } = JSON.parse(fs.readFileSync(path.join(dataDir, 'enterprise.json'), 'utf8'));
    const { brandName, subtitle, contactPhone, address, accentColor, logoDataUrl, paymentQrDataUrl, onboardingCompleted } = config;
    return { commercialMode, onboardingCompleted, brand: { brandName, subtitle, contactPhone, address, accentColor, logoDataUrl, paymentQrDataUrl } };
  }
  let prepress = null;
  const loadPrepress = async () => (prepress ||= await import('./lib/prepress/index.mjs'));

  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; frame-ancestors 'self'"
  };

  function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}, method = 'GET') {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    res.writeHead(status, { ...securityHeaders, 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Length': buf.length, ...extra });
    res.end(method === 'HEAD' ? undefined : buf);
  }
  const json = (res, status, data, method = 'GET') => send(res, status, data, 'application/json; charset=utf-8', {}, method);

  function readJson(req, csv = false, limit = MAX_BODY, raw = false) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > limit) { reject(Object.assign(new Error('内容太大，请换一张小一点的图片'), { status: 413 })); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        if (size > limit) return;
        if (raw) return resolve(Buffer.concat(chunks));
        if (!chunks.length) return resolve({});
        const text = Buffer.concat(chunks).toString('utf8');
        if (csv && (/^text\/csv/i.test(req.headers['content-type'] || '') || !/^\s*[{"]/.test(text))) return resolve({ csv: text });
        try { resolve(JSON.parse(text)); } catch { reject(Object.assign(new Error('请求内容格式不对'), { status: 400 })); }
      });
      req.on('error', reject);
    });
  }

  function broadcast(id, eventName, payload) {
    const set = sseClients.get(id);
    if (!set?.size) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of [...set]) { try { res.write(frame); } catch { set.delete(res); } }
  }

  function subscribe(res, id, initial) {
    res.writeHead(200, { ...securityHeaders, 'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    if (!sseClients.has(id)) sseClients.set(id, new Set());
    const clients = sseClients.get(id);
    clients.add(res);
    res.write('event: connected\ndata: ' + JSON.stringify(initial) + '\n\n');
    const hb = setInterval(() => res.write(': ping\n\n'), 20000);
    res.once('close', () => {
      clearInterval(hb);
      clients.delete(res);
      if (!clients.size && sseClients.get(id) === clients) sseClients.delete(id);
    });
  }

  function serveStatic(res, relPath, method = 'GET') {
    const target = path.resolve(publicDir, relPath.replace(/^\/+/, ''));
    const root = path.resolve(publicDir);
    if (!target.startsWith(root + path.sep) && target !== root) return json(res, 403, { error: '禁止访问' }, method);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) return json(res, 404, { error: '资源不存在' }, method);
    return send(res, 200, fs.readFileSync(target), MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', {}, method);
  }

  const port = () => { const a = server.address(); return typeof a === 'object' && a ? a.port : Number(env.PORT || 8826); };

  async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const forwarded = cleanPrefix(req.headers['x-forwarded-prefix']);
    const base = cleanPrefix(env.PUBLIC_BASE_PATH || process.env.PUBLIC_BASE_PATH);
    const p = normalizeRoutePath(url.pathname, forwarded, base);
    if (!p) return json(res, 400, { error: '路径不对' });
    const method = req.method || 'GET';
    const device = onDevice(req)
    const tokenHeader = req.headers['x-client-token'] || req.headers['x-crew-token'] || url.searchParams.get('k')
    const declaredRole = url.searchParams.get('role') || req.headers['x-role']
    const peer=req.socket.remoteAddress
    const localProxy=(peer==='127.0.0.1'||peer==='::1'||peer==='::ffff:127.0.0.1')&&
      !!(env.SAIG_AI_SOCKET||base||forwarded&&PROXY_PREFIX_RE.test(forwarded))
    const originScope=forwarded||base||cleanPrefix(decodeURIComponent(url.pathname).slice(0,-p.length))||''
    const scopeName='fnWorkspace'+String(server.address()?.port||'')
    const browse=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(scopeName+'='))?.split('=')[1]
    const shared=/^\/(?:crew|client)(?:\.html)?$/.test(p)||p==='/'&&['crew','client'].includes(declaredRole)
    if(method==='GET'&&(shared||p==='/'||p==='/index.html')&&!browse)
      res.setHeader('Set-Cookie',scopeName+'='+(shared?'viewer':'desk')+'; HttpOnly; SameSite=Lax; Path='+originScope+'/')
    if(browse==='viewer'&&!enterpriseKit.getSession(req).authenticated&&p.startsWith('/api/')&&!tokenHeader&&
        !['/api/health','/api/enterprise/login','/api/enterprise/session'].includes(p))
      return json(res,403,{error:'当前浏览器为项目分享端，请从对应链接进入'})
    if(req.headers['x-client-token']&&req.headers['x-crew-token'])return json(res,403,{error:'每次请求仅能使用一个项目身份'})
    if(p==='/api/t05/quote-import'&&!device)return json(res,403,{error:'历史报价单仅在本机核对'})
    if (p.startsWith('/api/t05/prepress/') && !device) return json(res,403,{error:'印前文件仅能在本机回环地址处理'})
    if (p.startsWith('/api/enterprise/')) {
      if(!device&&!localProxy&&!enterpriseKit.getSession(req).commercialMode)return json(res,403,{error:'请在工作台主机设置企业访问权限'})
      if (tokenHeader || ['crew','client'].includes(declaredRole)) return json(res,403,{error:'分享端无管理权限'})
      if (!device && /\/(backup|restore|go-live|deploy-kit)/.test(p)) return json(res,403,{error:'含本地项目文件，仅限本机操作'})
      return enterpriseKit.handleRequest(req, res, p, url)
    }

    const reading = method === 'GET' || method === 'HEAD';
    const asClient = url.searchParams.get('role') === 'client';
    const publicView = reading && (p === '/api/health' ||
      /^\/api\/proposals\/[^/]+\/(client|status|events)$/.test(p) ||
      (asClient && /^\/api\/proposals(?:\/[^/]+)?$/.test(p)));
    const clientWrite = method === 'POST' && /^\/api\/(?:projects\/[^/]+\/client-signoff|proposals\/[^/]+\/feedback)$/.test(p);
    const pid = p.match(/^\/api\/proposals\/([^/]+)/)?.[1];
    const asset = p.match(/^\/api\/t05\/projects\/([^/]+)\/assets(?:\/([^/]+))?$/);
    const photoRoute = p.match(/^\/api\/t05\/checkins\/([^/]+)\/photo$/);
    const crewRoute = (reading && (p === '/api/t05/crew/tasks' || p === '/api/t05/checkins/events' || photoRoute))
      || (method === 'POST' && p === '/api/t05/checkins');
    const assetRead = reading && asset?.[2];
    const explicit = asset?.[1] || p.match(/^\/api\/projects\/([^/]+)\/(?:client-signoff|share-tokens)$/)?.[1] ||
      (crewRoute && url.searchParams.get('project'));
    const resolveSpace = () => pid ? workspaces.forProposal(pid) : explicit ? workspaces.byId(explicit) : workspaces.active();
    const clientKey = req.headers['x-client-token'] || url.searchParams.get('k');
    const crewKey = req.headers['x-crew-token'] || url.searchParams.get('k');
    const authorize = () => {
      if (!p.startsWith('/api/') || p==='/api/health') return { allowed: true }
      const session=enterpriseKit.getSession(req)
      const deny=(status=403)=>{ json(res,status,{error:'该角色不能访问这里，请使用有效的项目链接'}); return {allowed:false} }
      if (publicView) {
        if (tokenHeader && !workspaces.accepts(resolveSpace(),'client',clientKey)) return deny(401)
        if (declaredRole==='crew' || session.staff?.role==='crew'&&!clientKey) return deny()
        if (pid && !session.authenticated && !clientKey && (resolveSpace().id!=='default' && resolveSpace().tokens.read() || resolveSpace().store.getRaw(pid)?.internal?.revisionKey)) {
          if (p.endsWith('/client')) {
            json(res,200,{ok:false,role:'client',proposal:null,latestSignoff:null,error:'请使用甲方专属链接查看此项目'})
            return {allowed:false}
          }
          return deny(401)
        }
        if (p==='/api/proposals' && !session.authenticated && (resolveSpace().id!=='default'||resolveSpace().tokens.read())) return deny(401)
        return { allowed:true }
      }
      if (['client','crew'].includes(declaredRole) && ((declaredRole==='client'&&!clientWrite)||(declaredRole==='crew'&&!crewRoute)))return deny(session.authenticated?403:401)
      if (tokenHeader && !clientWrite && !crewRoute && !assetRead) return deny(401)
      const roles = clientWrite ? ['client'] :
        crewRoute || assetRead || reading && p === '/api/t05/checkins' ? ['designer','crew'] : ['designer'];
      const clientAccess = (clientWrite || assetRead && !asset[2].startsWith('site-')) && clientKey;
      const crewAccess = (crewRoute || assetRead) && crewKey;
      if (clientAccess || crewAccess) {
        try {
          const target = resolveSpace();
          if (clientAccess && workspaces.accepts(target, 'client', clientKey)) return { allowed: true, via: 'client' };
          if (crewAccess && workspaces.accepts(target, 'crew', crewKey)) return { allowed: true, via: 'crew' };
        } catch (err) { if (![404,409].includes(err.status)) throw err; }
        if (tokenHeader) {
          json(res, 401, { error: '分享链接无效或已更新' });
          return { allowed: false };
        }
      }
      if (tokenHeader) return deny(401)
      if (!session.commercialMode && clientWrite && (resolveSpace().tokens.read()||resolveSpace().store.getRaw(pid||resolveSpace().store.db.latestId)?.internal?.revisionKey)) return deny(401)
      if (!session.commercialMode&&!device&&!localProxy&&!session.authenticated&&!clientWrite)return deny(401)
      if (session.staff && !roles.includes(session.staff.role)) return deny()
      return enterpriseKit.enforceRole(req, res, roles);
    };
    if (!authorize().allowed) return;
    if (!reading && req.headers['sec-fetch-site'] === 'cross-site') return json(res, 403, { error: '禁止跨站写入' });
    const space = resolveSpace();
    if (req.headers['x-project-id'] && p.startsWith('/api/') && req.headers['x-project-id'] !== space.id)
      return json(res, 409, { error: '项目已切换，请刷新' });
    const { store, project: projectFile, quotes: quoteFile, checkins: checkinFile, audit: auditLog, print: printFile } = space;
    const current = () => {
      requireField(space === resolveSpace(), '项目已切换，请刷新', 409);
      return authorize();
    };
    const meta = () => workspaces.find(space.id);
    const publicFlow=state=>device?state:{...state,preflight:[]}
    const markArt=assetId=>{
      const history=entries(space)
      if(!history.some(r=>r.type==='localArt'&&r.assetId===assetId))
        space.ledger.write([...history,{type:'localArt',assetId,at:new Date().toISOString()}])
    }
    const activeScene = () => {
      const project = selectedProject(space);
      return sceneFrom({ scene: project?.variants[project.active || 0] });
    };
    const baseline = () => {
      const custom = workspaces.catalog.read();
      return { ...(custom || defaultCatalog()), isCustom: Boolean(custom) };
    };
    const commitCatalog = catalog => {
      const project=projectFile.read()
      const revised=project?.variants?.length ? storeRevision(space,reprice(project,catalog||defaultCatalog()),{catalog,device,source:catalog?'更新价目表':'恢复示例价表'}) : null
      workspaces.catalog.write(catalog)
      if(revised&&!revised.duplicate)progress('revision')
      return revised&&{...revised,workflow:publicFlow(revised.workflow)}
    }
    const proposalId = store.db.latestId || store.prefix + '001';
    const routePrefix = decodeURIComponent(url.pathname).slice(0, -p.length);
    const prefix = forwarded || base || cleanPrefix(routePrefix);
    const shareBase = () => getShareBaseUrl(req,server.address()?.address==='127.0.0.1'?{lanIp:''}:{}) + (prefix && routePrefix.startsWith(prefix + '/') ? cleanPrefix(routePrefix) : prefix);
    const paths = (keys, id = proposalId) => ({
      clientPath: './client.html?id=' + encodeURIComponent(id) + (keys ? '&k=' + keys.clientToken : ''),
      crewPath: './crew.html?project=' + space.id + (keys ? '&k=' + keys.crewToken : '')
    });
    const channel = 'crew:' + space.id;
    const progress = (action, record) => broadcast(channel, 'checkin_updated',
      { projectId: space.id, action, id: record?.id, pointId: record?.pointId, status: record?.status });
    const withPhoto = r => {
      if (!r.assetId) return r;
      const photoUrl = './api/t05/checkins/' + r.id + '/photo?project=' + space.id;
      if (r.realPhoto) return { ...r, photoUrl };
      const { bytes, mime } = space.assets.read(r.assetId);
      return { ...r, photoUrl, photo: 'data:' + mime + ';base64,' + bytes.toString('base64') };
    };
    const appendAudit = (entry) => {
      const list = auditLog.read();
      auditLog.write([{ ...entry, at: new Date().toISOString() }, ...(Array.isArray(list) ? list : [])].slice(0, 80));
    };

    if (method === 'GET' || method === 'HEAD') {
      if (p === '/') {
        if (url.searchParams.get('role')==='crew') return serveStatic(res,'crew.html',method)
        const client = url.searchParams.has('client.html') || url.searchParams.get('role') === 'client';
        return serveStatic(res, client ? 'client.html' : 'index.html', method);
      }
      if (p === '/crew' || p === '/crew.html') return serveStatic(res, 'crew.html', method);
      if (p === '/client' || p === '/client.html') return serveStatic(res, 'client.html', method);
      if (p === '/favicon.ico') return send(res, 204, Buffer.alloc(0), 'image/x-icon', {}, method);
      if (p === '/api/health') {
        return json(res, 200, {
          ok: true, service: 'fengniao-t05', suite: 'T05', order: '#26', orders: ['#26', '#27', '#28', '#29'], port: port(),
          ...(!enterpriseKit.getSession(req).commercialMode && {
            proposalsCount: Object.keys(store.db.proposals).length, latestProposalId: proposalId }),
          watermark: WATERMARK_TEXT, aiSocket: aiAvailable(env), offline,
          capabilities: ['live-render', '3d-view', 'variants', 'ai-modify', 'quote-audit', 'checkins', 'prepress-pdf', 'dxf']
        }, method);
      }
      if (p === '/api/projects') return json(res, 200, { ok: true, ...workspaces.index }, method);
      if (p === '/api/t05/baseline.csv') {
        return send(res, 200, catalogCsv(workspaces.catalog.read() ?? defaultCatalog()), 'text/csv; charset=utf-8',
          { 'Content-Disposition': contentName('baseline.csv') }, method);
      }
      if (p === '/api/ai/audit') { const list = auditLog.read(); return json(res, 200, { ok: true, records: (Array.isArray(list) ? list : []).slice(0, 30) }, method); }
      if (p === '/api/lan-info') {
        const lanIps = device && server.address()?.address!=='127.0.0.1' ? pickLanIPv4() : [];
        const baseUrl = shareBase();
        const links = paths();
        return json(res, 200, { port: port(), lanIps, baseUrl, clientUrl: baseUrl + links.clientPath.slice(1),
          crewUrl: baseUrl + links.crewPath.slice(1), defaultProposalId: proposalId }, method);
      }
      if (p === '/api/t05/workflow') return json(res,200,{ok:true,...publicFlow(workflow(space))},method)
      if (p === '/api/t05/versions') return json(res,200,{ok:true,versions:versionList(space).filter(r=>r.type!=='localArt'&&(device||!['block','release'].includes(r.type)))},method)
      const historyMatch=p.match(/^\/api\/t05\/versions\/(\d+)$/)
      if(historyMatch){
        const version=versionAt(space,historyMatch[1])
        if(!device){version.preflight=[];version.printItems=[]}
        return json(res,200,{ok:true,version},method)
      }
      if (p === '/api/t05/project') return json(res, 200, { ok: true, project: selectedProject(space), projectId: space.id, proposalId,
        hasProposal: Boolean(store.getRaw(proposalId)), device, workflow:publicFlow(workflow(space)), projectMeta: { latestSignoff: null, ...meta() }, baseline: baseline(), enterprise: branding() }, method);
      if (p === '/api/t05/baseline.json') return json(res, 200, { ok: true, ...baseline(), columns }, method);
      if (p === '/api/t05/prepress/state') return json(res, 200, { ok: true, ...space.prepress.read() }, method);
      if (p === '/api/t05/crew/tasks') {
        const key=workflow(space).key
        const records=checkinFile.read().filter(r=>key?r.revisionKey===key:!r.revisionKey)
        return json(res,200,{...crewTasks(meta(),activeScene(),records),revisionKey:key},method)
      }
      if (p === '/api/t05/checkins/events' && method === 'GET') return subscribe(res, channel, { projectId: space.id });
      if (assetRead || photoRoute) {
        let image;
        if (photoRoute) {
          const rec = checkinFile.read().find(r => r.id === photoRoute[1]);
          requireField(rec?.assetId || rec?.photo, '没有找到照片', 404);
          image = rec.assetId ? space.assets.read(rec.assetId) : decodeAsset(rec.photo);
        } else {
          if(entries(space).some(r=>r.type==='localArt'&&r.assetId===asset[2])&&(!device||tokenHeader))return json(res,403,{error:'本机印前稿禁止分享'})
          const protectedFile=asset[2].endsWith('.svg')||Object.values(space.prepress.read().designAssets||{}).includes(asset[2])
          if(protectedFile&&(!device||Object.values(space.prepress.read().designAssets||{}).includes(asset[2])&&tokenHeader))return json(res,403,{error:'印前源文件仅限本机工作台'})
          image = space.assets.read(asset[2])
        }
        return send(res, 200, image.bytes, image.mime, { 'Content-Security-Policy': "default-src 'none'; sandbox" }, method);
      }
      if (p === '/api/t05/quote-audit') { const l = quoteFile.read(); return json(res, 200, { ok: true, records: (Array.isArray(l) ? l : []).slice(0, 20) }, method); }
      if (p === '/api/t05/checkins') {
        const l = checkinFile.read();
        return json(res, 200, { ok: true, records: Array.isArray(l) ? l.map(withPhoto) : [], notice }, method);
      }
      if (p === '/api/t05/prepress/items') {
        const pp = await loadPrepress();
        return json(res, 200, { ok: true, standard: pp.defaults, notice: '设计稿仅在本地生成，不外传' }, method);
      }
      if (p === '/api/proposals') {
        const role = url.searchParams.get('role') === 'client' ? 'client' : 'designer';
        return json(res, 200, { ok: true, proposals: store.listSummaries({ role }), latestId: store.db.latestId }, method);
      }
      let m;
      if ((m = p.match(/^\/api\/proposals\/([^/]+)\/client$/))) {
        const view = store.getClientView(m[1]);
        if (!view) return json(res, 404, { error: '没有找到这份方案' }, method);
        const { brandName, logoDataUrl, contactPhone, accentColor } = branding().brand;
        const last = workflow(space).signed;
        const session = enterpriseKit.getSession(req);
        const privateView = !session.commercialMode || ['client','designer'].includes(session.staff?.role) ||
          workspaces.accepts(space, 'client', clientKey);
        const latestSignoff = last?.proposalId === view.id && privateView ? {
          proposalId: last.proposalId, proposalVersion: last.proposalVersion, variantId: last.variantId,
          variantName: last.variantName, totalCents: last.totalCents, signedAt: last.signedAt,
          signerName: last.signerName, company: last.company, sha256: last.sha256 } : null;
        return json(res, 200, { ok: true, role: 'client', projectId: space.id, proposal: view,
          brand: { brandName, logoDataUrl, contactPhone, accentColor }, latestSignoff }, method);
      }
      if ((m = p.match(/^\/api\/proposals\/([^/]+)\/status$/))) {
        const rec = store.getRaw(m[1]);
        if (!rec) return json(res, 404, { error: '没有找到这份方案' }, method);
        return json(res, 200, { ok: true, id: rec.id, version: rec.version, status: rec.status, latestFeedback: rec.latestFeedback, updatedAt: rec.updatedAt, approvedAt: rec.approvedAt }, method);
      }
      if ((m = p.match(/^\/api\/proposals\/([^/]+)\/events$/))) {
        const id = m[1];
        const rec = store.getRaw(id);
        if (!rec) return json(res, 404, { error: '没有找到这份方案' });
        return subscribe(res, id, { id: rec.id, version: rec.version, status: rec.status, latestFeedback: rec.latestFeedback });
      }
      if ((m = p.match(/^\/api\/proposals\/([^/]+)$/))) {
        const rec = store.getRaw(m[1]);
        if (!rec) return json(res, 404, { error: '没有找到这份方案' }, method);
        if (url.searchParams.get('role') === 'client') return json(res, 200, { ok: true, role: 'client', projectId: space.id, proposal: sanitizeForClient(rec) }, method);
        return json(res, 200, { ok: true, role: 'designer', proposal: rec }, method);
      }
      return serveStatic(res, p, method);
    }

    if (method === 'POST' || method === 'PUT') {
      const upload = method === 'POST' && asset && !asset[2];
      const mime = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
      const raw = upload && mime !== 'application/json';
      const large = upload || p === '/api/t05/checkins';
      const body = await readJson(req, p.endsWith('/import-csv'), raw ? MAX_ASSET : large ? 45 * 1024 ** 2 : MAX_BODY, raw);
      const auth = current();
      if (!auth.allowed) return;
      requireField(body && typeof body === 'object' && !Array.isArray(body), '请求内容须为对象', 400);
      if (p === '/api/t05/workflow' && method==='POST') return json(res,200,{ok:true,...publicFlow(confirmAction(space,body,auth.staff))})
      if (upload) {
        if(!device && url.searchParams.get('purpose')==='prepress') return json(res,403,{error:'设计稿只能在本机处理'})
        const image = raw ? decodeAsset(body, mime) : decodeAsset(body.base64 ?? body.dataUrl ?? body.data, body.mime);
        if(!device && image.ext==='svg') return json(res,403,{error:'矢量稿只能在本机处理'})
        const saved = space.assets.save(image);
        if(url.searchParams.get('purpose')==='prepress')markArt(saved.assetId)
        return json(res, 200, { ok: true, ...saved, url: './api/t05/projects/' + space.id + '/assets/' + saved.assetId });
      }
      if (method === 'POST' && /^\/api\/projects\/[^/]+\/share-tokens$/.test(p)) {
        const keys = workspaces.tokens(space, body.rotate === true);
        return json(res, 200, { ok: true, ...keys, proposalId, ...paths(keys) });
      }
      if (method === 'PUT' && p === '/api/t05/baseline') {
        const catalog = updateCatalog(body, workspaces.catalog.read() ?? defaultCatalog());
        const change=commitCatalog(catalog)
        return json(res, 200, { ok: true, workflow:change?.workflow, count: catalog.prices.length, ...catalog });
      }
      if(method==='POST'&&p==='/api/ai/venue'){
        const result=await readVenue(body,env)
        if(current().allowed)return json(res,200,result)
        return
      }
      if (method === 'POST' && p === '/api/ai/brief') {
        const result = await parseBrief({ text: body.text, catalog: workspaces.catalog.read() ?? defaultCatalog(), ...ai });
        if (!current().allowed) return;
        return json(res, 200, result);
      }
      if (method === 'POST' && p === '/api/t05/quote-import') {
        const scene = activeScene();
        return json(res, 200, importQuote(body.text, baseline(), scene ? billPoints(scene) : []));
      }
      if (method === 'POST' && p === '/api/t05/baseline/import-csv') {
        const catalog = importCatalog(body.csv, workspaces.catalog.read() ?? defaultCatalog());
        const change=commitCatalog(catalog)
        return json(res, 200, { ok: true, workflow:change?.workflow, count: catalog.prices.length, taxRate: catalog.taxRate });
      }
      const projectAction = p.match(/^\/api\/projects\/([^/]+)\/(activate|duplicate|archive|client-signoff)$/);
      if (method === 'POST' && (p === '/api/projects' || projectAction)) {
        const [, id, action] = projectAction ?? [];
        if (action === 'client-signoff') {
          const proposal=space.store.getRaw(body.proposalId||space.store.db.latestId)
          const wf=workflow(space)
          if(proposal?.internal?.revisionKey){
            requireField(auth.via==='client'||auth.staff?.role==='client','需要甲方本人从专属链接签收',403)
            requireField(body.confirmed===true,'请确认本人已核对本版方案和报价',422)
            requireField(!proposal.variants?.length||body.variantId,'请选择需要签收的方案',422)
            requireField(proposal.internal.revisionKey===wf.key,'该版已被修改，请联系设计方重新发送',409)
            requireField(!wf.strict||wf.approved,'该版正在等待内部审批',409)
          }
          const previous=space.signoffs.read().length
          const signoff = workspaces.sign(id, body, auth.staff);
          if(space.signoffs.read().length===previous)return json(res,200,{ok:true,signoff,duplicate:true})
          progress('revision')
          broadcast(signoff.proposalId, 'client_signed', { version: signoff.proposalVersion });
          await enterpriseKit.dispatchWebhook('client.signoff', { title: '甲方已确认报价',
            summary: `${signoff.proposalId} 第 ${signoff.proposalVersion} 版已签署`,
            payload: { projectId: id, proposalId: signoff.proposalId, proposalVersion: signoff.proposalVersion, sha256: signoff.sha256 } });
          return json(res, 200, { ok: true, signoff });
        }
        const project = !id || action === 'duplicate' ? workspaces.create(body, id) : workspaces.change(id, action);
        if(action==='duplicate'){
          const copy=workspaces.byId(project.id)
          if(copy.project.read()?.variants?.length&&entries(workspaces.byId(id)).some(r=>r.type==='revision'))
            storeRevision(copy,copy.project.read(),{catalog:workspaces.catalog.read(),device,source:'从原方案复制'})
        }
        return json(res, 200, { ok: true, project, activeProjectId: workspaces.index.activeProjectId });
      }
      if (p === '/api/proposals') {
        if (body.id) requireField(store.ownsId(body.id), '方案编号与项目不符', 409);
        if (body.totalCents != null) requireField(Number.isSafeInteger(Number(body.totalCents)) && Number(body.totalCents) >= 0, '报价金额无效');
        if (body.version != null) requireField(Number.isSafeInteger(Number(body.version)) && Number(body.version) > 0, '方案版本无效');
        if (!body.revisionKey && body.live && body.id && space.signoffs.read().some(s =>
          s.proposalId === body.id && s.proposalVersion === store.getRaw(body.id)?.version)) body.live = false;
        bindPublication(space,body)
        const key=String(req.headers['idempotency-key'] || body.idempotencyKey || '').slice(0,128)
        const prior=body.id&&store.getRaw(body.id)
        if(key && prior?.internal?.requestKey===key){
          requireField(prior.internal.requestHash===digest(body),'重复请求内容冲突',409)
          return json(res,200,{ok:true,id:prior.id,version:prior.version,proposal:sanitizeForClient(prior),duplicate:true})
        }
        if(key)body.internal={...body.internal,requestKey:key,requestHash:digest(body)}
        const rec = store.publishProposal(body);
        if(!body.live)logPublication(space,rec)
        const clientView = sanitizeForClient(rec);
        broadcast(rec.id, 'proposal_updated', { proposalId: rec.id, version: rec.version, status: rec.status, live: Boolean(body.live), clientView, updatedAt: rec.updatedAt });
        return json(res, 200, { ok: true, id: rec.id, version: rec.version, proposal: clientView, clientUrl: shareBase() + paths(null, rec.id).clientPath.slice(1) });
      }
      let m;
      if ((m = p.match(/^\/api\/proposals\/([^/]+)\/feedback$/))) {
        const published=store.getRaw(m[1])
        if (body.action==='approve' && published?.internal?.revisionKey)
          requireField(space.signoffs.read().some(r=>r.proposalId===published.id&&r.proposalVersion===published.version),'请先完成本版甲方签收',409)
        const result = store.submitFeedback(m[1], body);
        if (!result) return json(res, 404, { error: '没有找到这份方案' });
        broadcast(result.record.id, result.event.type, result.event);
        await enterpriseKit.dispatchWebhook('client.feedback', { title: '甲方反馈',
          summary: `${result.record.id} 第 ${result.record.version} 版${result.record.status === 'approved' ? '已确认' : '有修改意见'}`,
          payload: { projectId: space.id, proposalId: result.record.id, version: result.record.version, status: result.record.status } });
        return json(res, 200, { ok: true, id: result.record.id, version: result.record.version, status: result.record.status, proposal: sanitizeForClient(result.record), event: result.event });
      }
      if (p === '/api/ai/think' || p === '/api/ai/judge') {
        const input = body?.input && typeof body.input === 'object' ? body.input : body;
        const verdict = await thinkAndJudge({ input, ...ai });
        if (!current().allowed) return;
        appendAudit({ type: 'ai_think', decision: verdict.decision, label: verdict.verdict_label, confidence: verdict.confidence, model_source: verdict.model_source });
        return json(res, 200, verdict);
      }
      if (method==='POST' && p==='/api/ai/material') {
        const matched=await resolveMaterial(body,ai)
        if(!current().allowed)return
        return json(res,200,matched)
      }
      if (p === '/api/ai/modify') {
        requireField(method==='POST' && typeof body.text==='string' && body.text.length<=300,'请提供有效的变更要求',400)
        const state=body.state || {}
        requireField(typeof state==='object' && !Array.isArray(state),'请核对当前点位信息',400)
        const basis=()=>{
          const log=entries(space)
          return [log.findLast(r=>r.type==='revision')?.key||'',currentSign(space,log)?.id||'']
        }
        const [key,receipt]=basis()
        requireField(body.baseKey==null || body.baseKey===key,'版本已变更，请核对新方案',409)
        requireField(body.receiptId==null || body.receiptId===receipt,'签收记录已变更，请核对新方案',409)
        const project=selectedProject(space)
        const saved=project?.variants?.[project.active||0]
        // 已保存方案从本项目读取价表。尚在本地编辑时，前端只传必要的数量和锁定信息。
        const scene=body.draft===true ? undefined : saved || body.scene || state.scene
        if (scene) {
          requireField(state.id==null || state.id===scene.id,'所选方案已变更，请重新选择',409)
          requireField(state.version==null || state.version===scene.version,'点位已经更新，请重新核对',409)
        }
        const letter=['A','B','C','D','E'].find(id=>!project?.variants?.some(v=>v.id===id) && id!==(scene||state).id)
        const result = await modifyWithAI({ text:body.text,state,scene,letter:letter||null,asVariant:body.asVariant===true,...ai })
        if (!current().allowed) return;
        const [latest,signed]=basis()
        requireField(key===latest && receipt===signed,'推理期间方案或签收已变更，请重新核对',409)
        if (!result.readOnly) appendAudit({ type:'ai_modify',decision:result.decision,model_source:result.model_source,
          items:result.actions.map(({op,type,qty})=>({op,type,qty})),status:'proposed' })
        return json(res, 200, {...result,baseKey:key,receiptId:receipt});
      }
      if (p === '/api/ai/override') {
        const record = {
          type: 'human_override',
          proposalId: String(body?.proposalId || proposalId).slice(0, 80),
          decision: String(body?.decision || 'KEEP_AS_IS').slice(0, 64),
          reason: String(body?.reason || '设计师确认按当前方案保留').slice(0, 200),
          operator: String(body?.operator || '设计师').slice(0, 32)
        };
        appendAudit(record);
        return json(res, 200, { ok: true, record });
      }
      if (p === '/api/t05/project') {
        if (!body?.project || !Array.isArray(body.project.variants)) return json(res, 400, { error: '缺少方案数据' });
        if (body.receiptId!=null) requireField(body.receiptId===(currentSign(space)?.id||''),'签收已变化，请核对最新方案',409)
        if (body.project.proposalId) requireField(store.ownsId(body.project.proposalId), '方案编号与项目不符', 409);
        const revision=storeRevision(space,body.project,{catalog:workspaces.catalog.read(),device,baseKey:body.baseKey,
          requestKey:String(req.headers['idempotency-key']||body.idempotencyKey||'').slice(0,128)})
        if(!revision.duplicate)progress('revision')
        return json(res,200,{ok:true,...revision,workflow:publicFlow(revision.workflow)})
      }
      if (p === '/api/t05/quote-audit') {
        const started = Date.now();
        const s = sceneFrom({ scene: body?.scene });
        if (!s || !body?.draft) return json(res, 400, { error: '缺少方案或报价单' });
        const catalog = workspaces.catalog.read();
        if (catalog) Object.assign(s, catalog);
        let result;
        try { result = auditQuote(auditBase(s), body.draft); }
        catch { return json(res, 422, { error: '请检查点位、物料编码、单价和报价单格式' }); }
        const key=digest([space.id,s,body.draft])
        const cached=quoteFile.read().find(r=>r.idempotencyKey===key)
        if(cached)return json(res,200,{...result,customBaseline:Boolean(catalog),verdict:cached.verdict||quoteVerdict(result),record:cached,duplicate:true})
        const local = { ...quoteVerdict(result), reasoning: result.ok ? '逐行按价目表复算，结果一致' : '逐行按价目表和点位清单复算后发现差异', evidence: result.issues.slice(0, 6).map((i) => `${i.where} ${i.label}：${i.message}`), confidence: 0.95, auto_executed: false, needs_human_review: !result.ok };
        const remote = await judge('27', { scenario: '活动报价单核对（合计、税点、大小写、漏项）', input: { groups: result.groups, count: result.issues.length }, context: {} }, env);
        const verdict = merge(local, remote, started);
        const rec = { id: 'Q' + Date.now().toString(36), at: new Date().toISOString(), variant: String(body.variant || ''), issues: result.issues.length, groups: result.groups, decision: verdict.decision, model_source: verdict.model_source };
        if (!current().allowed) return;
        const list = quoteFile.read();
        const prior=list.find(r=>r.idempotencyKey===key)
        if(prior)return json(res,200,{...result,customBaseline:Boolean(catalog),verdict,record:prior,duplicate:true})
        rec.idempotencyKey=key
        rec.verdict=verdict
        quoteFile.write([rec, ...(Array.isArray(list) ? list : [])].slice(0, 30));
        appendAudit({ type: 'quote_audit', decision: verdict.decision, label: verdict.verdict_label, model_source: verdict.model_source });
        return json(res, 200, { ...result, customBaseline: Boolean(catalog), verdict, record: rec });
      }
      if (p === '/api/t05/checkins/reset') {
        const list = checkinFile.read();
        requireField(!list.some(r=>r.realPhoto&&r.revisionKey),'正式现场记录请逐条复核，不能批量清空',409)
        checkinFile.write([]);
        for (const r of list) space.assets.remove(r.assetId);
        progress('reset');
        return json(res, 200, { ok: true });
      }
      if ((m = p.match(/^\/api\/t05\/checkins\/([^/]+)\/override$/))) {
        const list = checkinFile.read();
        const rec = list.find(r => r.id === m[1]);
        requireField(rec, '没有找到这条打卡', 404);
        const status = body.status ?? 'done';
        if(space.id!=='default'&&projectFile.read()?.variants?.length&&status==='done'){
          requireField(body.confirmed===true&&String(body.remark||'').trim()&&String(auth.staff?.name||body.operator||'').trim(),'请填写现场复核人及整改依据，并本人确认')
          rec.confirmedBy=auth.staff?.name||body.operator
        }
        requireField(Object.hasOwn(statusLabels, status), '状态无效', 400);
        Object.assign(rec, { status, label: statusLabels[status], overridden: true, detail: '负责人现场确认后改判',
          remark: String(body.remark || '').trim().slice(0,500) });
        checkinFile.write(list);
        progress('override', rec);
        appendAudit({ type: 'human_override', scope: 'checkin', id: rec.id, decision: status });
        return json(res, 200, { ok: true, record: withPhoto(rec) });
      }
      if (p === '/api/t05/checkins') {
        const started = Date.now();
        const pointId = String(body.pointId || '').trim().slice(0, 32);
        requireField(pointId, '请先选点位', 400);
        const local = assess(body);
        if (space.id!=='default' && projectFile.read()?.variants?.length && (body.realPhoto||auth.via==='crew'||auth.staff||space.tokens.read())){
          requireField(body.realPhoto===true && body.photo && String(body.operatorName||'').trim(),'正式项目请上传现场实拍并填写打卡人',422)
          if(local.difference&&local.status==='done')Object.assign(local,local.difference)
        }
        const photo = body.photo ? decodeAsset(body.photo) : null;
        const manual = body.realPhoto === true && Boolean(body.manualStatus);
        const remote = manual ? null : await judge('28', { scenario: '施工现场照与效果图比对（照片仅限项目内部）',
          input: { metrics: local.metrics, local: local.label }, context: {} }, env);
        const verdict = merge({ ...local, verdict_label: local.label + '：' + local.detail, reasoning: local.detail,
          evidence: local.metrics ? ['覆盖 ' + Math.round(local.metrics.coverage * 100) + '%', '颜色相似 ' + Math.round(local.metrics.colorSim * 100) + '%'] : [],
          risk_flags: local.status === 'done' ? [] : [local.status], confidence: 0.88,
          auto_executed: !manual, needs_human_review: local.status !== 'done' }, remote, started);
        if (!current().allowed) return;
        const scene = activeScene();
        const point = scene?.pt.find(p => p.id === pointId);
        if ((auth.via === 'crew' || space.id!=='default' && body.realPhoto) && scene) {
          requireField(point, '当前方案没有此点位', 400);
          requireField(!body.variant || body.variant === scene.id, '施工方案已更换，请刷新', 409);
        }
        const revisionKey=entries(space).findLast(r=>r.type==='revision')?.key
        requireField(!body.revisionKey||body.revisionKey===revisionKey,'施工版本已更换，请刷新',409)
        const rec = {
          sample:body.realPhoto!==true,
          id: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: new Date().toISOString(),
          variant: String(body.variant || scene?.id || '').slice(0, 32), pointId, pointName: String(point?.name || body.pointName || '').slice(0,60),
          ...local, realPhoto: body.realPhoto === true, manualStatus: manual ? body.manualStatus : null,
          note: String(body.note || '').trim().slice(0,500), operatorName: String(body.operatorName || '').trim().slice(0,60),
          photo: '', assetId: photo ? space.assets.save(photo, true).assetId : null, model_source: verdict.model_source
        };
        bindRecord(space,rec)
        const requestId=req.headers['idempotency-key']||body.idempotencyKey
        if(requestId){
          rec.requestKey=digest([rec.revisionKey,pointId,requestId])
          const prior=checkinFile.read().find(c=>c.requestKey===rec.requestKey)
          if(prior){
            if(rec.assetId)space.assets.remove(rec.assetId)
            requireField(prior.fingerprint===digest(body),'重复请求内容不一致',409)
            return json(res,200,{ok:true,record:withPhoto(prior),verdict,notice,duplicate:true})
          }
          rec.fingerprint=digest(body)
        }
        const list = [rec, ...checkinFile.read()];
        checkinFile.write(list.slice(0, 300));
        for (const r of list.slice(300)) space.assets.remove(r.assetId);
        progress('create', rec);
        appendAudit({ type: 'checkin', point: pointId, decision: verdict.decision, model_source: verdict.model_source });
        return json(res, 200, { ok: true, record: withPhoto(rec), verdict, notice });
      }
      if (p.startsWith('/api/t05/prepress/')) {
        const pp = await loadPrepress();
        if (!current().allowed) return;
        if (p.endsWith('/import-csv')) return json(res, 200, { ok: true, rows: pp.parseFlexibleCsv(body.csv ?? body.text) });
        if (p.endsWith('/state') && method === 'PUT') {
          const state = pp.validateState(body, id => {
            try { return !id.startsWith('site-') && fs.existsSync(space.assets.file(id)); } catch { return false; }
          });
          for(const id of Object.values(state.designAssets))markArt(id)
          return json(res, 200, { ok: true, ...space.prepress.write(state) });
        }
        const state=space.prepress.read(),projectScene=space.id!=='default'&&space.project.read()?activeScene():null
        const sceneContext=projectScene?{theme:projectScene.theme,title:projectScene.title,kind:projectScene.kind}:null
        const ctx=body.ctx||sceneContext||{}
        function verifyPrintTarget(row){
          if(!projectScene)return
          const match=state.customRows.find(x=>x.id===row.id)||printItems(projectScene).find(x=>x.linked&&x.id===row.id)
          requireField(match&&['name','w','h','bleed','safe','material','process','min','qty'].every(k=>
            k==='qty'?(match[k]??1)===(row[k]??1):match[k]===row[k]),'该物料与当前项目规格不符，请重新核对',409)
          requireField(['theme','title','kind'].every(k=>ctx[k]===sceneContext[k]),'活动方案已变更，请按最新方案重新预检',409)
          const link=body.designs?.[row.id]??body.design
          const art=link?.assetId??row.assetId??body.assetId??body.designAssets?.[row.id]??state.designAssets[row.id]
          requireField((!link||typeof link==='object')&&art===state.designAssets[row.id],'请先保存本项目的本版设计稿',409)
        }
        const resolveDesign = row => {
          const inline = body.designs?.[row.id] ?? body.design;
          const id = inline?.assetId ?? row.assetId ?? body.assetId ?? body.designAssets?.[row.id] ??
            (inline == null ? state.designAssets[row.id] : null);
          if (id != null) {
            requireField(typeof id === 'string' && !id.startsWith('site-'), '设计稿编号无效');
            const design=space.assets.read(id).bytes
            markArt(id)
            return { design, source: '项目设计稿 ' + id };
          }
          requireField(inline == null || typeof inline === 'string' && inline.trim(), '替换稿不能为空');
          return { design: inline, source: inline ? '上传替换稿' : '方案生成' };
        };
        const logPrint = (file, bytes) => printFile.write([{ at: new Date().toISOString(), file, bytes }, ...printFile.read()].slice(0,100));
        const download = (name, bytes, type, fallbackChars) => {
          logPrint(name, bytes.length);
          return send(res, 200, bytes, type, { 'Content-Disposition': contentName(name), 'X-File-Name': encodeURIComponent(name),
            'X-Fallback-Chars': encodeURIComponent([...fallbackChars].slice(0,200).join('')) });
        };
        const review=(row,design,action)=>{
          if(action!=='check')verifyPrintTarget(row)
          let result
          try{result=pp.checkRow(row,ctx,design)}catch(e){
            printReview(space,row,ctx,design,{ok:false},'check',body,auth.staff)
            throw e
          }
          return printReview(space,row,ctx,design,result,action,body,auth.staff)
        }
        if (p.endsWith('/check') || p.endsWith('/pdf') || p.endsWith('/release')) {
          requireField(body.row, '请选择物料', 400);
          const { design } = resolveDesign(body.row);
          try {
            const result=review(body.row,design,p.endsWith('/check')?'check':p.endsWith('/release')?'release':'export')
            if (!p.endsWith('/pdf')) return json(res,200,{ok:true,result})
            const { name, pdf, fallbackChars } = pp.makePdf(body.row, ctx, design);
            return download(name, pdf, 'application/pdf', fallbackChars);
          } catch (err) { throw Object.assign(err, { status: err.status || 422 }); }
        }
        if (p.endsWith('/batch')) {
          const scene = sceneFrom({ scene: body.scene });
          let rows = body.rows ?? (state.customRows.length ? state.customRows : projectScene?printItems(projectScene).filter(x=>x.linked):scene ? printItems(scene) : pp.defaults);
          if (!body.rows && state.selectedIds.length) rows = rows.filter(r => state.selectedIds.includes(r.id));
          try { pp.validate(rows); } catch (err) { return json(res, 422, { error: err.message, failed: rows?.map?.(r => r?.id) || [] }); }
          const files = {}, failed = [], summary = [], missing = new Set();
          let bytes = 0;
          for (const row of rows) {
            try {
              const { design, source } = resolveDesign(row);
              review(row,design,'export')
              const { name, pdf, fallbackChars } = pp.makePdf(row, ctx, design);
              bytes += pdf.length;
              requireField(bytes <= 192 * 1024 ** 2, '文件过大，请分批出图');
              files[name] = pdf;
              for (const ch of fallbackChars) missing.add(ch);
              summary.push([row.id, row.name, row.w + '×' + row.h, row.bleed, row.material, row.process, row.qty ?? 1,
                Number((row.w * row.h / 1e6).toFixed(10)), source]);
            } catch (err) { failed.push({ id: row.id, error: err.message }); }
          }
          if (failed.length) {
            const failedIds = failed.map(f => f.id);
            return json(res, 422, { ok: false, failed, failedIds, error: '未生成：' + failedIds.join('、') });
          }
          files['生产下单汇总.csv'] = Buffer.from(toCsv(['编号','名称','成品尺寸mm','出血mm','材质','工艺','数量','单件面积㎡','设计稿来源'], summary));
          const name = '印刷文件_' + Array.from(String(ctx.title || '活动')).slice(0, 12).join('') + '_' + rows.length + '份.zip';
          return download(name, Buffer.from(zipSync(files)), 'application/zip', missing);
        }
      }
    }
    if (method === 'DELETE') {
      if (p === '/api/t05/baseline') {
        const change=commitCatalog(null)
        return json(res, 200, { ok: true, workflow:change?.workflow, ...baseline() });
      }
      const match = p.match(/^\/api\/t05\/checkins\/([^/]+)$/);
      if (match) {
        const records = checkinFile.read();
        const rec = records.find(r => r.id === match[1]);
        requireField(rec, '没有找到这条打卡', 404);
        checkinFile.write(records.filter(r => r !== rec));
        space.assets.remove(rec.assetId);
        progress('delete', rec);
        return json(res, 200, { ok: true, id: rec.id });
      }
    }
    return json(res, 404, { error: '接口不存在' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) json(res, err?.status || 500, { error: err?.status < 500 ? err.message : '服务出错了' });
    });
  });
  return { server, get store() { return workspaces.active().store; }, enterpriseKit };
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  const port = Number(process.env.PORT || process.env.SAIG_DEMO_PORT || 8826);
  const host = process.env.SAIG_BIND_HOST || process.env.HOST || process.env.SAIG_DEMO_HOST || '127.0.0.1';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    const a = server.address();
    const actual = typeof a === 'object' && a ? a.port : port;
    console.log(`[蜂鸟活动] 工作台：http://127.0.0.1:${actual}/`);
  });
}
