// 蜂鸟创意 · 施工进度与现场验收打卡 —— 零依赖 Node.js v22 ESM 服务
// 启动：PORT=8828 node server.mjs
import http from 'node:http';
import {digest,clean} from './lib/field.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, STATUS_LABEL } from './lib/store.mjs';
import { POINTS, POINT_MAP, CREWS, MANAGER, ZONES } from './lib/points.mjs';
import { encodePNG, dataUrlToBuffer } from './lib/png.mjs';
import { effectSvg, photoSvg, WATERMARK, AIGC_SIM_LABEL } from './lib/svg.mjs';
import { TH, ENGINE_VERSION } from './lib/engine.mjs';
import { createJudgeAuditStore, judgeSiteInspection, overrideSiteJudgement, listSiteJudgements } from './lib/ai-judge.mjs';
import { qrSvg } from './lib/qr.mjs';
import { callWorkAI, isWorkAiAvailable } from './lib/saig-work-ai.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const MAX_BODY = 8 * 1024 * 1024;
const MIME = { '.png':'image/png', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

// 红线：任何公开/免鉴权分享/外传接口一律 403（无论是否携带令牌）
export const PUBLIC_EXPORT_RE = /^\/api\/(export-public|share|shares|public|external|publish|outbound|cdn|oss|webhook)(\/|$)|^\/api\/photos\/[^/]+\/(public|share|link|external|download-public)(\/|$)|^\/api\/projects\/[^/]+\/(export-public|share|public|publish|external)(\/|$)|^\/(share|s|public|p)\//;
const PROXY_PREFIX_RE = /^(?:\/saig26)?\/run\/28(?:\/~[^/]+)?(?=\/|$)/;
const PROXY_ORIGIN_RE = /^https?:\/\/(?:[a-z0-9-]+\.)*example\.invalid(?::\d+)?$/i;

export function normalizeRoutePath(rawPathname) {
  let p;
  try {
    p = decodeURIComponent(rawPathname || '/');
  } catch {
    return null;
  }
  if (p.includes('\0') || p.includes('\\')) return null;
  const stripped = p.replace(PROXY_PREFIX_RE, '');
  return stripped || '/';
}

function isAllowedApiOrigin(req, isProxy) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host || '';
  if (host && (origin === `http://${host}` || origin === `https://${host}`)) return true;
  if (isProxy) {
    const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    if (xfHost && (origin === `https://${xfHost}` || origin === `http://${xfHost}`)) return true;
    if (PROXY_ORIGIN_RE.test(origin)) return true;
    if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'same-origin') return true;
  }
  return false;
}

export function pickLanIPv4(interfaces = os.networkInterfaces()) {
  const candidates = [];
  for (const [name, list] of Object.entries(interfaces || {})) {
    for (const addr of list || []) {
      const family = typeof addr.family === 'number' ? `IPv${addr.family}` : addr.family;
      if (family !== 'IPv4' || addr.internal) continue;
      const ip = String(addr.address || '');
      if (!ip || ip.startsWith('127.') || ip.startsWith('169.254.')) continue;
      let score = 9;
      if (ip.startsWith('192.168.')) score = 1;
      else if (ip.startsWith('10.')) score = 2;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score = 3;
      else if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) score = 8;
      if (/^(utun|tailscale|docker|veth|vmnet|bridge|llw|awdl)/i.test(name)) score += 4;
      candidates.push({ ip, score });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.ip || null;
}

class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }

export function createApp({ dataDir = process.env.DATA_DIR || path.join(ROOT, 'data'), env = process.env, judgeAuditFile } = {}) {
  const store = new Store(dataDir);
  const judgeAuditStore=createJudgeAuditStore({dataDir,auditFile:judgeAuditFile||path.join(dataDir,'sample-inspections.json'),env});
  const projectJudgements=pid=>createJudgeAuditStore({dataDir,auditFile:path.join(dataDir,'inspection-'+pid+'.json'),env})
  const jobs=new Map()
  // 现场只保存项目范围内的校验记录。旧版无项目演算与项目台账使用不同的文件。
  const once=async (pid,kind,body,fn)=>{
    const raw=body.idempotencyKey
    if(!raw)return fn()
    if(!/^[\w-]{8,128}$/.test(raw))throw new HttpError(400,'请重新提交本次操作。')
    const key=digest(kind+':'+raw),hash=digest(JSON.stringify(body))
    const proj=store.db.projects[pid]
    const known=proj.operations?.find(row=>row.key===key)||jobs.get(pid+key)
    if(known){
      if(known.hash!==hash)throw new HttpError(409,'本次操作已经发生变化，请重新提交。')
      return known.promise||known.value
    }
    const promise=Promise.resolve().then(fn).then(value=>{
      proj.operations=[...(proj.operations||[]),{key,hash,value}].slice(-120)
      store.save()
      return value
    }).finally(()=>jobs.delete(pid+key))
    jobs.set(pid+key,{hash,promise})
    return promise
  }
  const lan=req=>['0.0.0.0','::'].includes(req.socket.server?.address()?.address)&&!req.headers['x-forwarded-prefix']&&!hasAiSocket()?pickLanIPv4():null
  const hasAiSocket = () => Boolean(env?.SAIG_AI_SOCKET);
  const sseClients = new Set();
  const emitProjectEvent = (pid, type, pointId = null) => {
    const payload = JSON.stringify({ type, pointId, at: new Date().toISOString() });
    for (const client of sseClients) {
      if (client.pid !== pid || client.res.writableEnded) continue;
      try {
        client.res.write(`event: update\ndata: ${payload}\n\n`);
      } catch {
        clearInterval(client.timer);
        sseClients.delete(client);
      }
    }
  };

  const baseHeaders = {
    'Cache-Control':'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'",
  };
  const send = (res, status, body, type = 'application/json; charset=utf-8', extra = {}, method = 'GET') => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    res.writeHead(status, { ...baseHeaders, 'Content-Type': type, 'Content-Length': buf.length, ...extra });
    res.end(method === 'HEAD' ? undefined : buf);
  };
  const json = (res, status, obj, extra = {}) => send(res, status, obj, 'application/json; charset=utf-8', extra);
  const internalHeaders = { 'Cache-Control': 'no-store, private', 'X-Internal-Only': 'project-scoped', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Disposition': 'inline' };

  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, '图片过大（≤8MB）')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, '请求体需为 JSON')); }
    });
    req.on('error', reject);
  });

  const deny = (req, res, reason, extra = {}) => {
    const a = store.audit({ result: 'deny', status: 403, method: req.method, path: req.url.split('?')[0], ip: req.socket.remoteAddress, reason, ...extra });
    json(res, 403, { error: 'forbidden', reason, message: `已拒绝：${reason}。施工照片与效果图仅限项目内部凭证访问，禁止公开或外传。`, audit: a.at });
  };

  const bearer = (req) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ')) return h.slice(7).trim();
    return req.headers['x-project-token'] || null;
  };

  async function handle(req, res) {
    const url = new URL(req.url, 'http://local');
    const declaredPrefix=String(env.PUBLIC_BASE_PATH||req.headers['x-forwarded-prefix']||'').replace(/\/+$/,'')
    const prefix=/^\/[\w~./-]+$/.test(declaredPrefix)&&!declaredPrefix.includes('..')?declaredPrefix:''
    const p=normalizeRoutePath(prefix&&url.pathname.startsWith(prefix+'/')?url.pathname.slice(prefix.length):url.pathname);
    if (!p) throw new HttpError(400, '非法请求路径');
    const method = req.method;
    const isProxy = hasAiSocket();

    // —— 红线硬拦截（先于一切业务路由）——
    if (PUBLIC_EXPORT_RE.test(p)) return deny(req, res, '禁止生成公开免鉴权链接或对外导出', { kind: 'public_export' });
    if (p.startsWith('/api/') && [...url.searchParams.keys()].some((k) => /token|key|sig|auth|share/i.test(k))) {
      return deny(req, res, '禁止通过 URL 携带凭证（防止形成可转发外链）', { kind: 'url_credential' });
    }
    if(p.startsWith('/api/')&&req.headers['sec-fetch-site']==='cross-site')return deny(req,res,'拒绝跨站提交')
    const origin = req.headers.origin;
    if (p.startsWith('/api/') && !isAllowedApiOrigin(req, isProxy)) {
      return deny(req, res, '禁止跨源调用（防止第三方页面外传）', { kind: 'cross_origin', origin });
    }

    // —— 公共端点 ——
    if (method === 'GET' && p === '/api/health') {
      return json(res, 200, {
        ok: true,
        service: 'fengniao-site-checkin',
        order: '#28',
        engine: ENGINE_VERSION,
        points: POINTS.length,
        zones: ZONES,
        aiSocket: isProxy,
        port: Number(req.socket.localPort || env.PORT || process.env.PORT || 8828),
        time: new Date().toISOString(),
      });
    }
    if (method === 'GET' && p === '/api/meta') {
      return json(res, 200, {
        projects: Object.values(store.db.projects).filter(x=>!store.isField(x.id)).map((x) => ({ id: x.id, name: x.name, site: x.site })),
        crews: CREWS, manager: MANAGER, zones: ZONES, statusLabel: STATUS_LABEL, watermark: WATERMARK,
        lanIp:lan(req),
        port: Number(req.socket.localPort || env.PORT || process.env.PORT || 8828),
        demo: { note: '演示口令见《一页说明.md》' },
      });
    }
    if (method === 'GET' && p === '/api/qr.svg') {
      const portalRaw = String(url.searchParams.get('portal') || 'crew');
      const portal = ['crew', 'manager', 'split'].includes(portalRaw) ? portalRaw : 'crew';
      const prefixMatch = PROXY_PREFIX_RE.exec(url.pathname);
      const qrPrefix=prefixMatch?.[0]||prefix;
      const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
      const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const listenPort = Number(req.socket.localPort || env.PORT || process.env.PORT || 8828);
      let targetHost = rawHost || `127.0.0.1:${listenPort}`;
      const localMatch = /^(localhost|127\.0\.0\.1)(?::(\d+))?$/i.exec(targetHost);
      if (localMatch) {
        const lanIp=lan(req);
        if (lanIp) targetHost = `${lanIp}:${localMatch[2] || listenPort}`;
      }
      const suffix = portal === 'split' ? '/split.html' : `/?portal=${portal}`;
      const targetUrl = `${xfProto}://${targetHost}${qrPrefix}${suffix}`;
      return send(res, 200, qrSvg(targetUrl, { border: 2, label: '局域网扫码入口' }), 'image/svg+xml; charset=utf-8', { 'Cache-Control': 'no-store' });
    }
    if(method==='POST'&&p==='/api/logout'){
      const auth=store.verify(bearer(req)||(await readBody(req)).token)
      if(auth){
        store.logout(auth)
        for(const client of sseClients)if(client.session===auth.n)client.res.end()
      }
      return json(res,200,{ok:true})
    }
    if(method==='POST'&&p==='/api/projects'){
      const input=await readBody(req)
      const pid=store.createProject(input)
      store.audit({result:'allow',method,path:p,pid,reason:'新建内部项目'})
      return json(res,201,store.login({projectId:pid,role:'manager',accessCode:input.managerCode}),internalHeaders)
    }
    if (method === 'POST' && p === '/api/login') {
      const body = await readBody(req);
      const r = store.login(body);
      if (!r) { store.audit({ result: 'deny', status: 401, method, path: p, ip: req.socket.remoteAddress, reason: '口令错误', targetPid: body.projectId }); return json(res, 401, { error: '项目口令或班组代号错误' }); }
      store.audit({ result: 'allow', method, path: p, pid: r.pid, role: r.role, crew: r.crew, reason: '登录' });
      return json(res, 200, r,internalHeaders);
    }

    // —— AI 工序达标自动初审、隐患分级与整改催办闭环（含原子持久化与人工覆写） ——
    const operator=p.startsWith('/api/ai/')?store.verify(bearer(req)):null
    if(p.startsWith('/api/ai/')&&bearer(req)&&operator?.role!=='manager')return deny(req,res,'仅本项目现场负责人可复核',{pid:operator?.pid})
    if(p.startsWith('/api/ai/')&&!operator&&req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='none'&&!hasAiSocket())return deny(req,res,'请先登录本项目。')
    const journal=operator?projectJudgements(operator.pid):judgeAuditStore
    if (p === '/api/ai/judgements') {
      if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, '请使用 GET');
      const data = listSiteJudgements({ auditStore: journal, limit: url.searchParams.get('limit') });
      return send(res, 200, data, 'application/json; charset=utf-8', { 'Cache-Control': 'no-store, private' }, method);
    }
    if (p === '/api/ai/judge') {
      if (method !== 'POST') throw new HttpError(405, '请使用 POST');
      const body = await readBody(req);
      const tok = bearer(req);
      const auth = tok ? store.verify(tok) : null;
      let pointSnapshot = null;
      if(body?.projectId&&!auth)return deny(req,res,'请先登录当前项目。')
      if (body && typeof body === 'object' && body.projectId && tok) {
        if (!auth) return deny(req, res, '未携带有效项目内部凭证', { kind: 'noauth', targetPid: body.projectId });
        if (auth.pid !== body.projectId) return deny(req, res, '令牌不属于该项目（跨项目访问被隔离）', { kind: 'cross_project', pid: auth.pid, targetPid: body.projectId, crew: auth.crew });
        const pidKey = String(body.pointId || body.point_id || '').trim().toUpperCase();
        const pt=store.point(auth.pid,pidKey)
        if(pt){
          pointSnapshot=store.pointState(auth.pid,pidKey)
          if(body.checkinId&&pointSnapshot.last?.id!==body.checkinId)throw new HttpError(409,'现场已更新，请重新复核。')
          const current=pointSnapshot.last
          if(current||store.isField(auth.pid)){
            const selfCheck=current?.selfCheck||{}
            Object.assign(body,{pointName:pt.name,zone:pt.zone,crew:pt.crew,stage:current?.stage||'progress',
              photoMeta:current?{provided:true,similarity:current.result?.similarity,verdict:current.result?.verdict,synthetic:!!current.synthetic,issues:current.result?.issues||[]}:{provided:false},
              selfCheck,checklist:pt.checklist.map(c=>({...c,checked:selfCheck[c.id]??null}))})
          }
        }
      }
      const run=()=>judgeSiteInspection({payload:body,pointSnapshot,auditStore:journal,env:auth&&store.isField(auth.pid)?{...env,SAIG_AI_OFFLINE:'1'}:env})
      const verdict=auth?await once(auth.pid,'inspect',body,run):await run()
      store.audit({
        result: verdict.decision === 'REDLINE_BLOCKED' ? 'deny' : 'allow',
        method,
        path: p,
        pid: auth?.pid,
        crew: auth?.crew || verdict.crew,
        reason: `AI 工序初审 ${verdict.point_id} → ${verdict.decision} (${verdict.hazard_level})`,
      });
      return json(res, 200, verdict, { 'Cache-Control': 'no-store, private' });
    }
    if (p === '/api/ai/judge/override') {
      if (method !== 'POST') throw new HttpError(405, '请使用 POST');
      const body = await readBody(req);
      const tok = bearer(req);
      const auth = tok ? store.verify(tok) : null;
      if(body?.projectId&&body.projectId!==auth?.pid)return deny(req,res,'无法复核其他项目。')
      if(auth&&String(body.override_decision||body.decision||'').trim()==='HUMAN_SIGNED_APPROVED')throw new HttpError(409,'安全签认须在点位现场确认，不能由初审记录代签。')
      const result = overrideSiteJudgement({ auditStore: journal, payload: body });
      store.audit({
        result: 'allow',
        method,
        path: p,
        pid: auth?.pid,
        crew: auth?.crew || result.override.operator,
        reason: `人工覆写 AI 裁决 ${result.id} → ${result.effective_decision}`,
      });
      return json(res, 200, result, { 'Cache-Control': 'no-store, private' });
    }

    // —— 照片：仅项目内部凭证 + 同项目 ——
    let m;
    if ((m = /^\/api\/photos\/([^/]+)$/.exec(p))) {
      const auth = store.verify(bearer(req));
      const meta = store.db.photos[m[1]];
      if (!auth) return deny(req, res, '未携带项目内部凭证', { kind: 'photo_noauth', targetPid: meta?.pid });
      if (method !== 'GET') return deny(req, res, '照片只读', { pid: auth.pid });
      if (!meta) return json(res, 404, { error: '照片不存在' });
      if (meta.pid !== auth.pid) return deny(req, res, '跨项目读取照片被隔离', { kind: 'cross_project', pid: auth.pid, targetPid: meta.pid, crew: auth.crew });
      const png = fs.readFileSync(store.photoPath(meta.pid, m[1]));
      store.audit({ result: 'allow', method, path: p, pid: auth.pid, crew: auth.crew, reason: '内部预览照片(带水印)' });
      return send(res, 200, photoSvg(png, { ...meta, projectId: meta.pid, photoId: m[1] }), 'image/svg+xml; charset=utf-8', internalHeaders);
    }
    if (p.startsWith('/api/photos')) return deny(req, res, '未知照片接口', { kind: 'photo_other' });

    if ((m = /^\/api\/projects\/([^/]+)(\/.*)?$/.exec(p))) {
      const pid = m[1], sub = m[2] || '';
      const auth = store.verify(bearer(req));
      if (!auth) return deny(req, res, '未携带项目内部凭证', { kind: 'noauth', targetPid: pid });
      if (auth.pid !== pid) return deny(req, res, '令牌不属于该项目（跨项目访问被隔离）', { kind: 'cross_project', pid: auth.pid, targetPid: pid, crew: auth.crew });
      const isManager = auth.role === 'manager';
      const needManager = () => { if (!isManager) throw new HttpError(403, '仅负责人可操作'); };

      const field=store.isField(pid)
      if(method==='GET'&&sub==='/progress'){needManager();return json(res,200,store.progress(pid),internalHeaders)}
      if(method==='POST'&&sub==='/approval'){
        needManager()
        const body=await readBody(req)
        if(body.required!==true)throw new HttpError(409,'人工审批只能开启，不能撤回。')
        store.db.projects[pid].strict=true
        store.save()
        emitProjectEvent(pid,'approval')
        return json(res,200,{required:true})
      }
      if (method === 'GET' && sub === '/points') {
        const prog = store.progress(pid);
        return json(res, 200, { points: store.roster(pid).map((pt) => ({ ...pointPublic(pt), ...prog.rows.find((r) => r.id === pt.id) })) });
      }
      if ((m = /^\/points\/([A-Z]\d{2})(\/.*)?$/.exec(sub))) {
        const point=store.point(pid,m[1]);
        if (!point) throw new HttpError(404, '点位不存在');
        const rest = m[2] || '';
        if (method === 'GET' && rest === '') {
          const st = store.pointState(pid, point.id);
          return json(res, 200, {
            point: pointPublic(point),
            status: st.status,
            statusLabel: STATUS_LABEL[st.status],
            latest: st.last,
            review: st.review,
            signedOff: Boolean(st.signoff),
            signoff: st.signoff ? { by: st.signoff.by,operator:st.signoff.operator, at: st.signoff.at, note: st.signoff.note } : null,
            openRework: st.openRework || null,
            timeline: store.timeline(pid, point.id),
          });
        }
        const assertVersion=body=>{
          const latest=store.latest(store.db.projects[pid],point.id)
          if(((field||req.headers['sec-fetch-site'])&&!body.checkinId)||(body.checkinId&&body.checkinId!==latest?.id))throw new HttpError(409,'照片版本已变化，请重新打开点位后确认。')
        }
        if(method==='POST'&&rest==='/reference'){
          needManager()
          if(!field)throw new HttpError(409,'样例点位只能使用原始参照图。')
          const {image}=await readBody(req)
          const ref=store.setReference(pid,point,dataUrlToBuffer(image))
          emitProjectEvent(pid,'reference',point.id)
          return json(res,200,{id:ref})
        }
        if (method === 'GET' && rest === '/effect.svg') {
          if(field){
            if(!point.reference)throw new HttpError(404,'尚未上传本点位参照图')
            return send(res,200,fs.readFileSync(store.photoPath(pid,point.reference)),'image/png',internalHeaders)
          }
          return send(res, 200, effectSvg(point, pid), 'image/svg+xml; charset=utf-8', internalHeaders);
        }
        if (method === 'GET' && (m = /^\/sim\/([a-z]+)$/.exec(rest))) {
          if (field||!point.scenarios[m[1]]) throw new HttpError(400, '未知模拟场景');
          const n = Math.max(0, Math.min(99, Number(url.searchParams.get('n') || 0) | 0));
          const png = encodePNG(store.simImage(point.id, m[1], n), { AIGC: AIGC_SIM_LABEL });
          return json(res, 200, { scenario: m[1], label: point.scenarios[m[1]].label, expect: point.scenarios[m[1]].expect, aigc: AIGC_SIM_LABEL, dataUrl: 'data:image/png;base64,' + png.toString('base64') });
        }
        if (method === 'POST' && rest === '/review') {
          needManager();
          const body = await readBody(req);
          if (!['approve', 'rework'].includes(body.action)) throw new HttpError(400, 'action 需为 approve / rework');
          assertVersion(body)
          const review = store.addReview(pid, { pointId: point.id, action: body.action, note: body.note, by: auth.crew, hazardLevel: body.hazardLevel, deadline: body.deadline });
          store.save();
          store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: `复核${body.action === 'approve' ? '通过' : '退回整改'} ${point.id}` });
          emitProjectEvent(pid, body.action === 'rework' ? 'rework' : 'review', point.id);
          return json(res, 200, { review, progress: store.progress(pid) });
        }
        if (method === 'POST' && rest === '/signoff') {
          needManager();
          const body = await readBody(req);
          assertVersion(body)
          if((field||req.headers['sec-fetch-site'])&&(body.confirmed!==true||!clean(body.operator,40)))throw new HttpError(409,'请实际检查后填写现场签认人并明确确认。')
          if(store.db.projects[pid].strict&&store.pointState(pid,point.id).review?.action!=='approve')throw new HttpError(409,'本项目要求先人工复核施工质量。')
          const signoff = store.addSignoff(pid, { pointId: point.id, by: auth.crew, note: body.note, operator:body.operator });
          store.save();
          store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: `负责人人工安全验收签认 ${point.id}` });
          emitProjectEvent(pid, 'signoff', point.id);
          return json(res, 200, { ok: true, signoff, signedOff: true, progress: store.progress(pid) });
        }
      }
      if (method === 'GET' && sub === '/reworks') {
        const stFilter = String(url.searchParams.get('status') || 'open');
        const status = ['open', 'resolved', 'all'].includes(stFilter) ? stFilter : 'open';
        const list = store.reworks(pid, { status, crew: auth.crew });
        return json(res, 200, {
          ok: true,
          reworks: list,
          openCount: list.filter((r) => r.status === 'open').length,
          myOpenCount: list.filter((r) => r.status === 'open' && r.isMine).length,
        }, { 'Cache-Control': 'no-store, private' });
      }
      if (method === 'GET' && sub === '/events') {
        res.writeHead(200, {
          ...baseHeaders,
          ...internalHeaders,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        const hello = JSON.stringify({ type: 'hello', pointId: null, at: new Date().toISOString() });
        res.write(`event: hello\ndata: ${hello}\n\n`);
        const timer = setInterval(() => {
          if (res.writableEnded) return;
          try { res.write(': ping\n\n'); } catch {}
        }, 25000);
        timer.unref();
        const client = { pid, res, timer,session:auth.n };
        sseClients.add(client);
        const cleanup = () => { clearInterval(timer); sseClients.delete(client); };
        req.on('close', cleanup);
        res.on('close', cleanup);
        return;
      }
      if (method === 'POST' && sub === '/import-plan') {
        needManager();
        const body = await readBody(req);
        const importedPlan = store.importPlan(pid, body, { by: auth.crew });
        store.save();
        store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: `导入上游对照方案(${importedPlan.itemCount}项)` });
        emitProjectEvent(pid, 'plan_imported', null);
        return json(res, 200, { ok: true, importedPlan, progress: store.progress(pid) });
      }
      if (method === 'POST' && sub === '/checkins') {
        const body = await readBody(req);
        if(field&&isManager)return deny(req,res,'施工打卡仅限项目施工人员',{pid})
        if(field&&body.simulate)throw new HttpError(409,'内部项目请提交本次现场照片。')
        const point=store.point(pid,body.pointId);
        if (!point) throw new HttpError(400, '请先选择点位');
        const key=String(body.idempotencyKey||req.headers['idempotency-key']||'')
        if(key&&!/^[\w-]{8,128}$/.test(key))throw new HttpError(400,'提交编号无效，请重拍。')
        const requestKey=key?digest(auth.crew+':'+key):null
        const requestHash=key?digest(JSON.stringify(body)):null
        const proj=store.db.projects[pid]
        const repeat=requestKey&&proj.checkins.find(c=>c.requestKey===requestKey)
        if(repeat){
          if(repeat.requestHash!==requestHash)throw new HttpError(409,'本次照片、点位或备注已变化，请重新提交。')
          const state=store.pointState(pid,point.id)
          return json(res,201,{checkin:repeat,status:state.status,statusLabel:STATUS_LABEL[state.status],summary:store.progress(pid).summary},internalHeaders)
        }
        if(field&&Object.hasOwn(body,'previousId')&&(body.previousId||'')!==(store.latest(proj,point.id)?.id||''))throw new HttpError(409,'本点位已有更新，请重新打开后再打卡。')
        let png;
        if (body.image) png = dataUrlToBuffer(body.image);
        else if (body.simulate) png = encodePNG(store.simImage(point.id, body.simulate, Number(body.n) || 0), { AIGC: AIGC_SIM_LABEL });
        else throw new HttpError(400, '请先拍照或选择现场照片');
        let crew = auth.crew;
        if (isManager && CREWS.some((c) => c.code === body.crew)) crew = body.crew;
        const selfCheck = {};
        for (const item of point.checklist) selfCheck[item.id]=field?body.selfCheck?.[item.id]===true:body.selfCheck?.[item.id]!==false;
        const checkin = store.addCheckin(pid, { pointId: point.id, png, crew, requestKey,requestHash,stage: body.stage === 'progress' ? 'progress' : 'done', remark: clean(body.remark,300), selfCheck, scenario: body.simulate || null });
        store.save();
        store.audit({ result: 'allow', method, path: p, pid, crew, reason: `打卡 ${point.id} → ${checkin.result?.verdictLabel || '施工中'}` });
        emitProjectEvent(pid, 'checkin', point.id);
        const st = store.pointState(pid, point.id);
        return json(res, 201, { checkin, status: st.status, statusLabel: STATUS_LABEL[st.status], summary: store.progress(pid).summary });
      }
      if (method === 'GET' && sub === '/progress.csv') {
        needManager();
        const prog = store.progress(pid);
        const q=v=>'\"'+(/^\s*[=+@-]/.test(v)?"'":'')+String(v??'').replace(/"/g,'""')+'"' 
        const lines = [
          `# ${WATERMARK} · 项目 ${pid} · 导出人 ${auth.crew} · ${new Date().toISOString()}`,
          `# 总完成率 ${prog.summary.completionRate}% · 已完成 ${prog.summary.done} · 施工中 ${prog.summary.inProgress} · 待施工 ${prog.summary.pending} · 缺项 ${prog.summary.missing} · 不符 ${prog.summary.mismatch}`,
          ['点位', '区域', '名称', '尺寸', '负责班组', '状态', '最近打卡', '打卡班组', '相似度', '差异点', '复核','安全签认','签认人','签认时间'].map(q).join(','),
          ...prog.rows.map((r) => [r.id, r.zone, r.name, r.size, r.crew, r.statusLabel, r.lastAt || '', r.lastCrew || '', r.similarity ?? '', r.issues.map((i) => i.detail).join('；'), r.review ? (r.review.action === 'approve' ? '复核通过' : '退回整改') : '',r.signedOff?'已签认':'待签认',r.signoff?.operator||r.signoff?.by||'',r.signoff?.at||''].map(q).join(',')),
        ];
        store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: '导出内部进度表' });
        return send(res, 200, '﻿' + lines.join('\r\n'), 'text/csv; charset=utf-8', { ...internalHeaders, 'Content-Disposition': `attachment; filename="internal-progress-${pid}.csv"` });
      }
      if (method === 'GET' && sub === '/audit') { needManager(); return json(res, 200, { entries: store.readAudit(pid) }); }
      if (method === 'POST' && sub === '/ai-dispatch') {
        needManager();
        const body = await readBody(req);
        const focusNote = String(body?.note || body?.focus || body?.text || '').trim().slice(0, 600);
        const LINK_RE = /https?:\/\/|www\.|[a-z0-9-]+\.(?:com|cn|net|org|io)\//i;
        const SIGN_BYPASS_RE = /(?:替签|代签|自动签认|自动通过安全验收|免人工安全验收|跳过现场负责人签认|AI直接签收)/;
        if (focusNote && (LINK_RE.test(focusNote) || SIGN_BYPASS_RE.test(focusNote))) {
          return deny(req, res, '整改简报指令触发红线（禁止包含网址外链或要求 AI 替签安全验收）', { pid, crew: auth.crew, kind: 'dispatch_redline' });
        }
        const prog = store.progress(pid);
        const alerts = prog.rows.filter((r) => r.status === 'missing' || r.status === 'mismatch');
        const pending = prog.rows.filter((r) => r.status === 'pending' || r.status === 'in_progress');
        const openReworks = store.reworks(pid, { status: 'open', crew: auth.crew }).slice(0, 12);
        const byCrew = new Map();
        for (const r of alerts) {
          const list = byCrew.get(r.crew) || [];
          list.push(`${r.id}(${r.name}): ${r.statusLabel}${r.issues?.[0]?.detail ? ' - ' + r.issues[0].detail : ''}`);
          byCrew.set(r.crew, list);
        }
        const localLines = [
          `【内部施工整改与催办简报 · ${prog.project?.name || pid}】`,
          `总体进度：已完成 ${prog.summary.done}/${prog.summary.total}（${prog.summary.completionRate}%），缺项 ${prog.summary.missing}，不符 ${prog.summary.mismatch}，待施工/施工中 ${pending.length}。`,
          focusNote ? `现场巡检补充说明：${focusNote}` : '',
          alerts.length
            ? '需优先整改点位：\n' + [...byCrew.entries()].map(([crew, items]) => `- ${crew} 班组：\n  · ` + items.join('\n  · ')).join('\n')
            : '当前无缺项或不符点位，请各班组继续按进度打卡。',
          pending.length ? `待收尾点位：${pending.slice(0, 8).map((r) => `${r.id}(${r.crew})`).join('、')}${pending.length > 8 ? ' 等' : ''}。` : '',
          '安全验收边界：AI 仅做进度汇总与整改催办，绝不替签安全验收，请整改复拍后由现场负责人签认。',
          '说明：本简报仅汇总点位状态文本，不包含任何现场照片或外部链接。'
        ].filter(Boolean);
        let brief = localLines.join('\n');
        let mode = 'local';
        let model = 'local-rules';
        let analysis = null;

        const cleanOut = (s) => String(s || '').replace(/https?:\/\/\S+|www\.\S+/gi, '').trim();
        const isSafeBriefText = (s) => Boolean(s) && !LINK_RE.test(s) && !/(?:已代签|已替签|AI已完成安全验收签认|无需现场负责人签认)/.test(s);

        // 1) 优先直连共享 AI 网关 POST /work/28 -> deepseek-flash
        if (isWorkAiAvailable(env)&&!field&&!/data:|base64|[a-z0-9+/]{50,}|\d{7}|@/i.test(focusNote)) {
          try {
            const alertPayload = alerts.slice(0, 12).map((r) => {
              const st = store.pointState(pid, r.id);
              return {
                id: r.id,
                zone: r.zone,
                name: r.name,
                crew: r.crew,
                status: r.statusLabel,
                issues: (r.issues || []).slice(0, 4).map((i) => i.detail),
                remark:'',
              };
            });
            const pendingPayload = pending.slice(0, 12).map((r) => ({
              id: r.id,
              zone: r.zone,
              name: r.name,
              crew: r.crew,
              status: r.statusLabel,
            }));
            const reworkPayload = openReworks.map((rw) => ({
              pointId: rw.pointId,
              crew: rw.crew,
              hazardLevel: rw.hazardLevel,
              note:'',
              deadline:'',
            }));
            const ai = await callWorkAI('28', {
              action: 'site_inspection_dispatch',
              input: {
                projectName: prog.project?.name || pid,
                focusNote,
                summary: prog.summary,
                alerts: alertPayload,
                pending: pendingPayload,
                openReworks: reworkPayload,
              },
              context: {
                zones: ZONES,
                redlines: [
                  '严禁在输出中出现任何网址、域名或外部链接',
                  '严禁替现场负责人签认或宣称已通过安全验收，须明确要求复拍并由现场负责人签认',
                  '仅基于给定点位文字统计分析，不编造不存在的点位或照片内容',
                ],
              },
              schema: '{"inspection_conclusion":"90字以内现场巡检分析结论","priority_actions":[{"pointId":"点位编号","crew":"班组","issue":"具体工序或缺失点位说明","rectify_step":"可执行整改与复拍要求"}],"risk_alerts":["施工与安全风控提示"],"brief":"260字以内可直接内部转达班组的完整整改催办简报正文（不含网址外链、明确须现场负责人复核签认）"}',
              env,
            });
            if (ai.ok && ai.data && typeof ai.data === 'object') {
              const conclusion = cleanOut(ai.data.inspection_conclusion || ai.data.conclusion || '');
              const rawActions = Array.isArray(ai.data.priority_actions) ? ai.data.priority_actions : [];
              const actions = rawActions
                .filter((a) => a && typeof a === 'object')
                .slice(0, 8)
                .map((a) => ({
                  pointId: cleanOut(a.pointId || a.point_id || '').slice(0, 16),
                  crew: cleanOut(a.crew || '').slice(0, 24),
                  issue: cleanOut(a.issue || '').slice(0, 120),
                  rectify_step: cleanOut(a.rectify_step || a.action || '').slice(0, 120),
                }))
                .filter((a) => a.pointId || a.issue);
              const risks = (Array.isArray(ai.data.risk_alerts) ? ai.data.risk_alerts : [])
                .map((x) => cleanOut(x).slice(0, 120))
                .filter(Boolean)
                .slice(0, 6);
              const rawBrief = cleanOut(ai.data.brief || '');

              const composedParts = [`【内部施工整改与催办简报 · ${prog.project?.name || pid}】`];
              if (rawBrief) {
                composedParts.push(rawBrief.replace(/^【内部施工整改与催办简报[^】]*】\s*/, ''));
              } else {
                if (conclusion) composedParts.push(`巡检结论：${conclusion}`);
                if (actions.length) {
                  composedParts.push('整改任务清单：\n' + actions.map((a) => `- ${a.pointId || '现场'}（${a.crew || '施工班组'}）：${a.issue}${a.rectify_step ? ' → ' + a.rectify_step : ''}`).join('\n'));
                }
                if (risks.length) composedParts.push('风控提示：' + risks.join('；'));
              }
              if (!/现场负责人|签认|验收/.test(composedParts.join('\n'))) {
                composedParts.push('安全边界：AI 仅做巡检分析与整改催办，绝不替签安全验收，请整改复拍后由现场负责人人工签认。');
              }
              composedParts.push('说明：本简报由 AI 仅基于内部点位状态文本生成，不含任何现场照片或外部链接。');
              const candidate = composedParts.join('\n');
              if (isSafeBriefText(candidate) && (rawBrief || conclusion || actions.length)) {
                brief = candidate;
                mode = 'work-ai';
                model = ai.model || 'deepseek-flash';
                analysis = {
                  inspection_conclusion: conclusion,
                  priority_actions: actions,
                  risk_alerts: risks,
                };
              }
            }
          } catch { /* 平滑回退本地简报 */ }
        } else {
          // 2) 兼容旧版环境变量直连（离线或未配置 socket 时仅作可选兼容）
          const aiUrl = env?.SAIG_AI_BASE_URL;
          const aiKey = env?.SAIG_AI_API_KEY;
          const aiModel = env?.SAIG_AI_MODEL || 'deepseek-chat';
          if(!field&&!focusNote&&!isWorkAiAvailable(env)&&aiUrl&&aiKey&&env?.SAIG_AI_OFFLINE!=='1'){
            try {
              const resp = await fetch(aiUrl.replace(/\/+$/, '') + '/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiKey}` },
                body: JSON.stringify({
                  model: aiModel,
                  temperature: 0.2,
                  messages: [
                    { role: 'system', content: '你是活动施工项目经理助理。仅根据点位进度文本写一段200字以内的班组整改催办通知，不得编造点位、不得替签安全验收、不得包含任何外链。' },
                    { role: 'user', content: brief }
                  ]
                }),
                signal: AbortSignal.timeout(1230)
              });
              if (resp.ok) {
                const d = await resp.json();
                const txt = cleanOut(d?.choices?.[0]?.message?.content);
                if (isSafeBriefText(txt)) {
                  brief = txt.startsWith('【内部施工整改与催办简报') ? txt : `【内部施工整改与催办简报 · ${prog.project?.name || pid}】\n${txt}`;
                  mode = 'llm';
                  model = aiModel;
                }
              }
            } catch {}
          }
        }
        store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: `生成整改简报(${mode}:${model})` });
        return json(res, 200, { ok: true, mode, model, brief, analysis, summary: prog.summary });
      }
      if (method === 'POST' && sub === '/reset') {
        needManager();
        if(field)throw new HttpError(403,'内部项目不能重置为样例。')
        store.seed(pid);
        store.audit({ result: 'allow', method, path: p, pid, crew: auth.crew, reason: '重置演示数据' });
        emitProjectEvent(pid, 'reset', null);
        return json(res, 200, store.progress(pid));
      }
      throw new HttpError(404, '接口不存在');
    }

    if (p.startsWith('/api/')) throw new HttpError(404, '接口不存在');

    // —— 静态资源（放行宿主注入的 /demo-autoplay.js 与 /demo-autoplay.css） ——
    if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Method Not Allowed');
    const relFile = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    let file = path.normalize(path.join(PUBLIC, relFile));
    if (!file.startsWith(PUBLIC + path.sep)) throw new HttpError(404, 'Not Found');
    if ((!fs.existsSync(file) || !fs.statSync(file).isFile()) && (relFile === 'demo-autoplay.js' || relFile === 'demo-autoplay.css')) {
      const rootAlt = path.join(ROOT, relFile);
      if (fs.existsSync(rootAlt) && fs.statSync(rootAlt).isFile()) file = rootAlt;
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new HttpError(404, 'Not Found');
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' }, method);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const status = e.status || (e.code === 'BAD_PNG' ? 415 : 500);
      if (status === 403) return deny(req, res, e.message);
      if (status >= 500) console.error(e);
      if (!res.headersSent) json(res, status, { ok: false, error:status>=500?'未能保存本次操作，请重试。':e.message||'请求未完成' });
    });
  });
  const closeSse = () => {
    for (const client of sseClients) {
      clearInterval(client.timer);
      try { client.res.end(); } catch {}
    }
    sseClients.clear();
  };
  const origClose = server.close.bind(server);
  server.close = (cb) => {
    closeSse();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    return origClose(cb);
  };
  server.on('close', closeSse);
  server.store = store;
  server.judgeAuditStore = judgeAuditStore;
  return server;
}

function pointPublic(pt) {
  if(!pt.spec)return {...pt,elements:[],scenarios:[],reference:!!pt.reference,thresholds:{globalSim:48}}
  return {
    id: pt.id, zone: pt.zone, name: pt.name, size: pt.size, materials: pt.materials, crew: pt.crew,
    checklist: pt.checklist, mainColor: pt.mainColor,
    elements: pt.spec.elements.map((e) => ({ key: e.key, label: e.label, color: e.color, text: e.text || null, bbox: [e.x, e.y, e.w, e.h] })),
    scenarios: Object.entries(pt.scenarios).map(([k, s]) => ({ key: k, label: s.label, expect: s.expect })),
    thresholds: TH,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8828);
  const host = process.env.HOST || '0.0.0.0';
  const app=createApp().listen(port, host, () => {
    const port=app.address().port
    console.log(`蜂鸟施工验收打卡已启动： http://localhost:${port}  （同一局域网手机可访问本机 IP:${port}）`);
  });
}
