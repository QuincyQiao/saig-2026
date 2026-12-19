import {ownerSession,digest} from './src/room-owner.mjs';
import { exportCsv } from './src/csv.mjs';
import { shopMonth, shopYear } from './src/time.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { StoreManager } from './src/store.mjs';
import { MENU_ITEMS, POINTS_RULES } from './src/seed.mjs';
import {
  CHANNEL_LABELS,
  FREQUENCY_LABELS,
  validateCopyCompliance
} from './src/compliance.mjs';
import {
  computeAnalytics,
  createMessageTemplate,
  createOrderAndRedeem,
  enrollMember,
  getMemberDetail,
  handleCustomerReply,
  issueBirthdayCouponsForMonth,
  resubscribeMember,
  memberFacts,sendReminder,sendBatch,sendEligibility,
  unsubscribeMember,
  verifyCoupon
} from './src/domain.mjs';
import {messageProblem} from './lib/member-facts.mjs';
import { JudgeAuditStore, judgeRepurchase } from './lib/ai-judge.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { generatePersonalizedOutreach } from './lib/ai-copy.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function isAllowedWriteRequest(req) {
  const site = req.headers['sec-fetch-site'];
  if (site === 'cross-site') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  const allowedHosts = new Set(
    [
      req.headers.host,
      ...(req.headers['x-forwarded-host'] ? String(req.headers['x-forwarded-host']).split(',') : [])
    ]
      .filter(Boolean)
      .map((h) => String(h).trim())
  );
  if (allowedHosts.has(originUrl.host)) return true;
  // 线上反代（gate.mjs 注入 SAIG_AI_SOCKET）时放行同源反代写请求
  if (Boolean(process.env.SAIG_AI_SOCKET) && (!site || site === 'same-origin' || site === 'none')) {
    const ref = req.headers.referer;
    if (!ref) return true;
    try {
      if (new URL(ref).origin === originUrl.origin) return true;
    } catch {}
  }
  return false;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    const MAX_BYTES = 256 * 1024;
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BYTES) {
        reject(Object.assign(new Error('请求体过大'), { status: 413 }));

        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        const body = JSON.parse(raw);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
        resolve(body);
      } catch {
        reject(Object.assign(new Error('JSON 请求体格式无效'), { status: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  const safePath = decoded === '/' ? '/index.html' : decoded;
  let resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  const isAutoplayAsset = safePath === '/demo-autoplay.js' || safePath === '/demo-autoplay.css';
  if (!resolved.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (isAutoplayAsset && (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory())) {
    const rootCandidate = path.join(__dirname, safePath.slice(1));
    if (fs.existsSync(rootCandidate) && fs.statSync(rootCandidate).isFile()) {
      resolved = rootCandidate;
    }
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(resolved);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60'
  });
  res.end(req.method === 'HEAD' ? undefined : data);
}

function buildStateSnapshot(state, now, windowDays = 30) {
  const nowMs = now.getTime();
  const analytics = computeAnalytics(state, { windowDays }, now);
  const membersEnriched = state.members
    .map((m) => {
      const mCoupons = state.coupons.filter((c) => c.memberId === m.id);
      const unusedValidCoupons = mCoupons.filter(
        (c) => c.status === 'unused' && new Date(c.expiresAt).getTime() >= nowMs
      );
      const eligibility = sendEligibility(state, m, now);
      return {
        ...m,
        canSendReminder: eligibility.allowed,
        sendBlockReason: eligibility.allowed ? null : eligibility.reason,
        unusedCouponsCount: unusedValidCoupons.length,
        unusedCoupons: unusedValidCoupons,
        allCoupons: mCoupons.map((c) => ({
          ...c,
          effectiveStatus:
            c.status === 'unused' && new Date(c.expiresAt).getTime() < nowMs ? 'expired' : c.status
        }))
      };
    })
    .sort((a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime());

  const recentOrders = [...state.orders]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 60);

  const recentReminders = [...state.reminders]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 60);

  const complianceLogs = [...state.complianceLogs]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 120);

  return {
    meta: {
      ...state.meta,
      currentMonth: shopMonth(now),
      currentYear: shopYear(now),
      serverTime: now.toISOString(),
      pointsRules: POINTS_RULES,
      channelLabels: CHANNEL_LABELS,
      frequencyLabels: FREQUENCY_LABELS
    },
    menu: MENU_ITEMS,
    members: membersEnriched,
    templates: state.templates,
    recentOrders,
    recentReminders,
    complianceLogs,
    analytics
  };
}

function getLanAddresses() {
  const addrs = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const info of list || []) {
      if (info && info.family === 'IPv4' && !info.internal) {
        addrs.push(info.address);
      }
    }
  }
  return Array.from(new Set(addrs));
}

export function createAppServer({
  dataDir = process.env.DATA_DIR || path.join(__dirname, 'data'),
  judgeAuditFile = process.env.JUDGE_AUDIT_FILE || null,
  nowFn = () => new Date(),
  ownerPin = process.env.SAIG_21_OWNER_PIN
} = {}) {
  const access=ownerSession(ownerPin);
  const store = new StoreManager({ dataDir, nowFn });
  const auditFile = judgeAuditFile || path.join(dataDir, 'judge-audit.json');
  const judgeStore = new JudgeAuditStore({ auditFile });
  const sseClients = new Set();
  function stillAllowed(client) {
    if (!client.authorized || client.authorized()) return true;
    sseClients.delete(client);
    client.res.end();
    return false;
  }
  let sseSeq = 0;

  function sendSse(client, event, payload) {
    if(!stillAllowed(client))return;
    if (!client.res || client.res.destroyed || client.res.writableEnded) {
      sseClients.delete(client);
      return;
    }
    if (client.res.writableLength > 2 * 1024 * 1024) {
      sseClients.delete(client);
      try { client.res.destroy(); } catch {}
      return;
    }
    try {
      client.res.write(`id: ${sseSeq}\nevent: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }

  function broadcastEvent(event, payload = {}) {
    sseSeq += 1;
    const ts = Date.now();
    for (const client of sseClients) {
      if (client.role === 'enroll') continue;
      if (client.role === 'customer') {
        if (!client.memberId) continue;
        if (event === 'coupons_issued' || event === 'demo_reset') {
          sendSse(client, event, { event, memberId: client.memberId, ts });
          continue;
        }
        if (event === 'reminders_batch') {
          if (Array.isArray(payload.memberIds) && payload.memberIds.includes(client.memberId)) {
            sendSse(client, 'reminder_sent', { event: 'reminder_sent', memberId: client.memberId, ts });
          }
          continue;
        }
        if (
          ['member_unsubscribed', 'member_resubscribed', 'member_replied', 'order_created', 'reminder_sent'].includes(event) &&
          payload.memberId === client.memberId
        ) {
          sendSse(client, event, { event, memberId: client.memberId, action: payload.action || null, ts });
        }
        continue;
      }
      sendSse(client, event, { event, ...payload, ts });
    }
  }

  const sseHeartbeat = setInterval(() => {
    const ts = Date.now();
    for (const client of sseClients) {
      sendSse(client, 'ping', { ts });
    }
  }, 15000);
  sseHeartbeat.unref();

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', 'http://localhost');
      const room = urlObj.pathname.match(/^\/saig26\/run\/21(?:\/~[^/]+)?(?=\/|$)/)?.[0] || '';
      if (room && room === urlObj.pathname) {
        res.writeHead(308, { ...SECURITY_HEADERS, Location: room + '/' + urlObj.search });
        return res.end();
      }
      const pathname = urlObj.pathname.slice(room.length) || '/';
      const method = (req.method || 'GET').toUpperCase();
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !isAllowedWriteRequest(req)) {
        return sendJson(res, 403, { ok: false, code: 'CROSS_SITE_FORBIDDEN', reason: '禁止跨站写入' });
      }
      const body = method === 'POST' ? await readJsonBody(req) : {};
      const now = nowFn();
      if (pathname==='/api/owner/session') {
        const info=access.session(req,body);
        if (method==='DELETE') for (const client of sseClients) stillAllowed(client);
        return sendJson(res,info.status,info);
      }
      const roleHint=req.headers['x-store-role'] || '';
      const queryRole=urlObj.searchParams.get('role');
      const isGuest=['customer','enroll'].includes(queryRole)||['customer','enroll'].includes(roleHint);
      const cardKey=String(req.headers['x-member-key'] || '');
      const validCard=/^[a-zA-Z0-9_-]{32,128}$/.test(cardKey);
      const digestKey=validCard ? digest(cardKey) : '';
      const enroll=method==='POST'&&pathname==='/api/members/enroll';
      const ownPath=pathname.match(/^\/api\/members\/([^/]+)(?:\/(unsubscribe|resubscribe|reply))?$/);
      const ownEvent=method==='GET' && pathname==='/api/events' && queryRole==='customer';
      const ownRead=method==='GET' && queryRole==='customer' && ownPath && !ownPath[2];
      const ownWrite=method==='POST' && ownPath?.[2];
      const publicRead=method==='GET' && (['/api/health','/api/enroll-meta'].includes(pathname) ||
                         (pathname==='/api/events' && queryRole==='enroll'));
      const denied=(reason='仅可访问自己的会员卡，请在入会设备上打开') =>
        sendJson(res,403,{ok:false,code:'FORBIDDEN_ROLE',reason});
      const merchant=['stage','merchant'].includes(roleHint) || Boolean(req.headers.authorization);
      if(enroll) {
        if (merchant) return denied('请顾客本人扫码入会并决定是否订阅');
        if ((access.locked || isGuest || cardKey) && !validCard) return denied('请重新打开入会页');
      } else if(ownRead || ownEvent || ownWrite) {
        const member=ownEvent ? (urlObj.searchParams.get('member')||urlObj.searchParams.get('memberId')||'').trim()
                              : decodeURIComponent(ownPath[1]);
        const bound=store.getState().cardKeys?.[member];
        const preview=!ownWrite && queryRole==='customer' && urlObj.searchParams.get('preview')==='1' &&
                      roleHint==='stage' && access.active(req);
        if (ownWrite && merchant) return denied('提醒授权及退订必须由顾客本人操作');
        if (!preview && (access.locked || bound || cardKey || (ownWrite && isGuest)) && (!bound || bound!==digestKey))
          return denied();
      } else if(pathname.startsWith('/api/') && !publicRead) {
        if(isGuest || cardKey) return denied('顾客端不能访问店内台账或执行店主操作');
        if(!access.active(req)) return sendJson(res,401,{ok:false,reason:'请由店主解锁后操作'});
        if(access.locked && pathname==='/api/admin/reset-demo')return denied('正式门店不提供重置');
      }
      // Commit the receipt in the same atomic write as the business operation.
      const commit = (change, onAfter) => {
        if(!ownWrite && !enroll && !access.active(req)) return sendJson(res,401,{ok:false,reason:'登录已失效，请重新解锁'});
        let replayed=false;
        const result = store.transaction((state,at)=>{
          const key=req.headers['idempotency-key'];
          const id=key && digest([digestKey||'owner',pathname,key].join('|'));
          const fingerprint=id && digest(JSON.stringify(body));
          const stored=id && state.receipts?.[id];
          if(stored){
            replayed=true;
            return stored.digest===fingerprint?stored.result:{ok:false,status:409,reason:'提交的内容已变更，请重新核对'};
          }
          if(enroll && digestKey && Object.values(state.cardKeys||{}).includes(digestKey))
            return {ok:false,status:409,reason:'请勿重复入会'};
          const value=change(state,at);
          if (enroll && value?.ok && digestKey) {
            state.cardKeys??={};
            state.cardKeys[value.member.id]=digestKey;
          }
          if (id && value?.ok){
            state.receipts??={};
            state.receipts[id]={digest:fingerprint,result:value};
            const keys=Object.keys(state.receipts);
            if(keys.length>256)delete state.receipts[keys[0]];
          }
          return value;
        });
        if (onAfter && !replayed) onAfter(result);
        return sendJson(res, result.status, result);
      };
      const csv = pathname.match(/^\/api\/export\/(members|redemptions|repurchase)\.csv$/);
      if (method === 'GET' && csv) {
        const data = exportCsv(csv[1], store.getState(), now, Number(urlObj.searchParams.get('windowDays')) || 30);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="' + csv[1] + '.csv"',
          'Cache-Control': 'no-store'
        });
        return res.end(data);
      }

      // --- Health Check ---
      if (method === 'GET' && pathname === '/api/health') {
        const state = store.getState();
        return sendJson(res, 200, {
          ok: true,
          service: 'taoxianju-repurchase-assistant', storage:'sqlite',
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
          aiWorkReady: isWorkAiAvailable(),
          shopName: state.meta.shopName,
          orderRef: state.meta.orderRef,
          membersCount: state.members.length,
          ordersCount: state.orders.length,
          judgementsCount: judgeStore.count(),
          simulatedDataNotice: state.meta.simulatedDataNotice,
          serverTime: now.toISOString()
        });
      }

      // 异步拟稿期间发生退订、消费或核销，旧快照不能再标为可用。
      const unchangedMember=(before,id)=>{
        if(!id||id==='SIM-EVAL')return true;
        const card=state=>{
          const member=state.members.find(m=>m.id===id);
          return member&&[member,sendEligibility(state,member,nowFn()),memberFacts(state,member,nowFn())];
        };
        return JSON.stringify(card(before))===JSON.stringify(card(store.getState()));
      };
      const changed=()=>sendJson(res,409,{ok:false,canSend:false,code:'MEMBER_CHANGED',reason:'会员资料、权益或授权已变更，请重新核对。'});
      if (method === 'POST' && pathname === '/api/ai/judge') {
        const state=store.getState();
        const verdict=await judgeRepurchase({state,body,now});
        if(!access.active(req))return denied();
        if(!unchangedMember(state,verdict.member_id))return changed();
        return sendJson(res,200,judgeStore.record(verdict));
      }

      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        const previous=judgeStore.get(body.id);
        if(previous&&previous.member_id!=='SIM-EVAL'&&body.decision==='REACH_RECOMMENDED'){
          const state=store.getState();
          const member=state.members.find(m=>m.id===previous.member_id);
          if(!member||!sendEligibility(state,member,now).allowed)return sendJson(res,403,{ok:false,code:'CONSENT_OVERRIDE_FORBIDDEN',reason:'当前授权或提醒频次不允许触达'});
        }
        const result = judgeStore.applyOverride(body, now);
        if (!result.ok) {
          return sendJson(res, result.status, result);
        }
        return sendJson(res, 200, {
          ...result.judgement,
          ok: true,
          overridden: true,
          judgement: result.judgement,
          override: result.override
        });
      }

      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const id = urlObj.searchParams.get('id');
        if (id) {
          const item = judgeStore.get(id);
          if (!item) {
            return sendJson(res, 404, { ok: false, code: 'JUDGEMENT_NOT_FOUND', reason: '未找到对应的 AI 裁决记录' });
          }
          return sendJson(res, 200, { ok: true, judgement: item });
        }
        const limit = urlObj.searchParams.get('limit') || 50;
        const memberId = urlObj.searchParams.get('memberId') || '';
        return sendJson(res, 200, {
          ok: true,
          total: judgeStore.count(),
          overrideCount: judgeStore.overrideCount(),
          judgements: judgeStore.list({ limit, memberId })
        });
      }

      const singleJudgeMatch = pathname.match(/^\/api\/ai\/judgements\/([A-Za-z0-9_-]{1,64})$/);
      if (method === 'GET' && singleJudgeMatch) {
        const item = judgeStore.get(singleJudgeMatch[1]);
        if (!item) {
          return sendJson(res, 404, { ok: false, code: 'JUDGEMENT_NOT_FOUND', reason: '未找到对应的 AI 裁决记录' });
        }
        return sendJson(res, 200, { ok: true, judgement: item });
      }

      // --- LAN IP Discovery for QR Code ---
      if (method === 'GET' && pathname === '/api/lan') {
        const relay = room || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host'];
        const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
        const hostPortMatch = hostHeader.match(/:(\d+)$/);
        const actualPort = server.address()?.port || (hostPortMatch ? Number(hostPortMatch[1]) : (Number(process.env.PORT || 8821)));
        const ips = relay ? [] : getLanAddresses();
        return sendJson(res, 200, {
          ok: true,
          port: actualPort,
          ips,
          urls: ips.map((ip) => `http://${ip}:${actualPort}`)
        });
      }

      // --- Public Enroll Config (No Member Privacy) ---
      if (method === 'GET' && pathname === '/api/enroll-meta') {
        const state = store.getState();
        return sendJson(res, 200, {
          ok: true,
          shopName: state.meta.shopName,
          currentMonth: shopMonth(now),
          currentYear: shopYear(now),
          menu: MENU_ITEMS,
          pointsRules: POINTS_RULES,
          channelLabels: CHANNEL_LABELS,
          frequencyLabels: FREQUENCY_LABELS
        });
      }

      // --- Role-Isolated SSE Stream ---
      if (method === 'GET' && pathname === '/api/events') {
        const role = urlObj.searchParams.get('role') || 'merchant';
        const memberId = (urlObj.searchParams.get('member') || urlObj.searchParams.get('memberId') || '').trim();
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
          'X-Content-Type-Options': 'nosniff'
        });
        const client = { res, role, memberId };
        if (access.locked && ((role!=='customer'&&role!=='enroll')||Boolean(req.headers.authorization))) client.authorized=()=>access.active(req);
        sseClients.add(client);
        req.on('close', () => sseClients.delete(client));
        res.on('close', () => sseClients.delete(client));

        const state = store.getState();
        if (role === 'customer') {
          const detail = memberId ? getMemberDetail(state, memberId, now) : null;
          sendSse(client, 'hello', {
            ok: true,
            role: 'customer',
            memberId: detail ? detail.member.id : null,
            member: detail ? detail.member : null,
            sendEligibility: detail ? detail.sendEligibility : null,
            serverTime: now.toISOString()
          });
        } else if (role === 'enroll') {
          sendSse(client, 'hello', {
            ok: true,
            role: 'enroll',
            currentMonth: shopMonth(now),
            serverTime: now.toISOString()
          });
        } else {
          sendSse(client, 'hello', {
            ok: true,
            role,
            membersCount: state.members.length,
            serverTime: now.toISOString()
          });
        }
        return;
      }

      // --- Full State Snapshot ---
      if (method === 'GET' && pathname === '/api/state') {
        if (urlObj.searchParams.get('role') === 'customer') {
          return sendJson(res, 403, { ok: false, code: 'FORBIDDEN_ROLE', reason: '顾客端不可访问全店会员台账' });
        }
        const windowDays = Number(urlObj.searchParams.get('windowDays') || 30);
        return sendJson(res, 200, buildStateSnapshot(store.getState(), now, windowDays));
      }

      // --- Members List ---
      if (method === 'GET' && pathname === '/api/members') {
        if (urlObj.searchParams.get('role') === 'customer') {
          return sendJson(res, 403, { ok: false, code: 'FORBIDDEN_ROLE', reason: '顾客端不可查看全店会员名册' });
        }
        const state = store.getState();
        const filter = urlObj.searchParams.get('filter') || 'all';
        const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const nowMs = now.getTime();
        const currentMonth = shopMonth(now);

        let list = state.members.map((m) => {
          const eligibility = sendEligibility(state, m, now);
          const unusedCoupons = state.coupons.filter(
            (c) => c.memberId === m.id && c.status === 'unused' && new Date(c.expiresAt).getTime() >= nowMs
          );
          return {
            ...m,
            canSendReminder: eligibility.allowed,
            unusedCouponsCount: unusedCoupons.length,
            unusedCoupons
          };
        });

        if (filter === 'consented') list = list.filter((m) => m.canSendReminder);
        else if (filter === 'unsubscribed') list = list.filter((m) => m.status === 'unsubscribed');
        else if (filter === 'no_consent') list = list.filter((m) => m.status === 'active' && !m.consent);
        else if (filter === 'birthday') list = list.filter((m) => m.birthdayMonth === currentMonth);

        if (q) {
          list = list.filter(
            (m) =>
              m.nickname.toLowerCase().includes(q) ||
              m.mockPhone.toLowerCase().includes(q) ||
              m.favoriteDish.toLowerCase().includes(q) ||
              m.id.toLowerCase().includes(q)
          );
        }

        return sendJson(res, 200, { ok: true, count: list.length, members: list });
      }

      // --- 1-Step Voluntary Enrollment ---
      if (method === 'POST' && pathname === '/api/members/enroll') {
        return commit(
          (state, now) => enrollMember(state, body, now),
          (resData) => {
            if (resData.ok && resData.member) {
              broadcastEvent('member_enrolled', { memberId: resData.member.id });
            }
          }
        );
      }

      // --- Single Member Detail / Actions ---
      const memberDetailMatch = pathname.match(/^\/api\/members\/([^/]+)$/);
      if (method === 'GET' && memberDetailMatch) {
        const memberId = decodeURIComponent(memberDetailMatch[1]);
        const state = store.getState();
        const detail = getMemberDetail(state, memberId, now);
        if (!detail) {
          return sendJson(res, 404, { ok: false, code: 'MEMBER_NOT_FOUND', reason: '未找到该会员' });
        }
        const role = urlObj.searchParams.get('role') || '';
        if (role === 'customer') {
          return sendJson(res, 200, {
            ok: true,
            role: 'customer',
            member: detail.member,
            sendEligibility: detail.sendEligibility,
            coupons: detail.coupons,
            orders: detail.orders,
            pointsLedger: detail.pointsLedger,
            reminders: detail.reminders,
            menu: MENU_ITEMS,
            meta: {
              shopName: state.meta.shopName,
              currentMonth: shopMonth(now),
              currentYear: shopYear(now),
              serverTime: now.toISOString(),
              pointsRules: POINTS_RULES,
              channelLabels: CHANNEL_LABELS,
              frequencyLabels: FREQUENCY_LABELS
            }
          });
        }
        return sendJson(res, 200, { ok: true, ...detail });
      }

      const unsubMatch = pathname.match(/^\/api\/members\/([^/]+)\/unsubscribe$/);
      if (method === 'POST' && unsubMatch) {
        const memberId = decodeURIComponent(unsubMatch[1]);
        return commit(
          (state, now) => unsubscribeMember(state, memberId, body, now),
          (resData) => {
            if (resData.ok) broadcastEvent('member_unsubscribed', { memberId });
          }
        );
      }

      const resubMatch = pathname.match(/^\/api\/members\/([^/]+)\/resubscribe$/);
      if (method === 'POST' && resubMatch) {
        const memberId = decodeURIComponent(resubMatch[1]);
        return commit(
          (state, now) => resubscribeMember(state, memberId, body, now),
          (resData) => {
            if (resData.ok) broadcastEvent('member_resubscribed', { memberId });
          }
        );
      }

      const replyMatch = pathname.match(/^\/api\/members\/([^/]+)\/reply$/);
      if (method === 'POST' && replyMatch) {
        const memberId = decodeURIComponent(replyMatch[1]);
        return commit(
          (state, now) => handleCustomerReply(state, memberId, body.text, now),
          (resData) => {
            if (resData.ok) {
              broadcastEvent('member_replied', { memberId, action: resData.action || null });
            }
          }
        );
      }

      // --- Orders & Atomic Coupon Redemption ---
      if (method === 'POST' && pathname === '/api/orders') {
        return commit(
          (state, now) => createOrderAndRedeem(state, body, now),
          (resData) => {
            if (resData.ok && resData.member) {
              broadcastEvent('order_created', { memberId: resData.member.id, orderId: resData.order?.id });
            } else if (!resData.ok) {
              broadcastEvent('compliance_logged', { code: resData.code || 'COUPON_REDEEM_BLOCKED' });
            }
          }
        );
      }

      // --- Coupon Verify Pre-check ---
      if (method === 'POST' && pathname === '/api/coupons/verify') {
        const result = verifyCoupon(store.getState(), body, now);
        return sendJson(res, result.status, result);
      }

      // --- Issue Current-Month Birthday Coupons ---
      if (method === 'POST' && pathname === '/api/coupons/issue-birthday') {
        return commit(
          (state, now) => issueBirthdayCouponsForMonth(state, now),
          (resData) => {
            if (resData.ok && resData.issuedCount > 0) {
              broadcastEvent('coupons_issued', { issuedCount: resData.issuedCount });
            }
          }
        );
      }

      // --- Compliance Copy Check ---
      if (method === 'POST' && pathname === '/api/compliance/check') {
        const result = validateCopyCompliance(body.text);
        if(result.ok&&body.memberId){
          const state=store.getState();
          const member=state.members.find(m=>m.id===body.memberId);
          const guard=sendEligibility(state,member,now,body.channel);
          const problem=guard.allowed?messageProblem(body.text,memberFacts(state,member,now)):guard.reason;
          if(problem)Object.assign(result,{ok:false,message:problem,violations:[{category:'MEMBER_FACTS',label:problem}]});
        }
        return sendJson(res, 200, result);
      }

      // --- Compliance Audit Logs ---
      if (method === 'GET' && pathname === '/api/compliance/logs') {
        const logs = [...store.getState().complianceLogs].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        return sendJson(res, 200, { ok: true, count: logs.length, logs });
      }

      // --- Message Templates ---
      if (method === 'GET' && pathname === '/api/templates') {
        return sendJson(res, 200, { ok: true, templates: store.getState().templates });
      }

      if (method === 'POST' && pathname === '/api/templates') {
        return commit(
          (state, now) => createMessageTemplate(state, body, now),
          (resData) => {
            broadcastEvent(resData.ok ? 'template_updated' : 'compliance_logged', { code: resData.code || null });
          }
        );
      }

      // --- AI Personalized Outreach Copy & Wakeup Strategy Draft ---
      if (method === 'POST' && pathname === '/api/reminders/draft') {
        const state=store.getState();
        const result=await generatePersonalizedOutreach({state,body,now,
          ...(body.interactive===true && body.requireConsent===true && {timeoutMs:6500})});
        if(!access.active(req))return denied();
        if(result.ok&&!unchangedMember(state,body.memberId))return changed();
        return sendJson(res, result.status || 200, result);
      }

      // --- Send Personalized Reminder (Dual Red-Line Hard Guard) ---
      if (method === 'POST' && pathname === '/api/reminders/send') {
        let effectiveBody = body;
        let aiMeta = null;
        if (body.useAi === true && !String(body.customMessage || '').trim()) {
          const snapshot = store.getState();
          const targetMember = snapshot.members.find((m) => m.id === body.memberId);
          const preGuard = targetMember ? sendEligibility(snapshot, targetMember, now, body.channel || null) : { allowed: false };
          if (preGuard.allowed) {
            if(access.locked)return sendJson(res,409,{ok:false,code:'REVIEW_DRAFT_FIRST',reason:'请先拟稿，店主确认正文后再写入站内收件箱。'});
            const generated = await generatePersonalizedOutreach({ state: snapshot, body, now });
            if(!unchangedMember(snapshot,body.memberId))return changed();
            if (generated.ok && generated.message) {
              effectiveBody = { ...body, customMessage: generated.message };
              aiMeta = {
                usedAi: Boolean(generated.usedAi),
                model_source: generated.model_source,
                strategy: generated.strategy,
                couponAdvice: generated.couponAdvice
              };
            }
          }
        }
        return commit(
          (state, now) => {
            const resData = sendReminder(state, effectiveBody, now);
            return aiMeta && resData.ok ? { ...resData, aiMeta } : resData;
          },
          (resData) => {
            if (resData.ok && resData.reminder) {
              broadcastEvent('reminder_sent', { memberId: resData.reminder.memberId, reminderId: resData.reminder.id });
            } else if (resData.complianceLog) {
              broadcastEvent('compliance_logged', {
                memberId: resData.complianceLog.memberId,
                code: resData.code || null
              });
            }
          }
        );
      }

      if (method === 'POST' && pathname === '/api/reminders/batch') {
        return commit(
          (state, now) => sendBatch(state, body, now),
          (resData) => {
            if (resData.ok && Array.isArray(resData.reminders)) {
              broadcastEvent('reminders_batch', { memberIds: resData.reminders.map((r) => r.memberId) });
            } else if (Array.isArray(resData.blocked) && resData.blocked.length > 0) {
              broadcastEvent('compliance_logged', { code: resData.code || 'BATCH_BLOCKED' });
            }
          }
        );
      }

      // --- Repurchase Analytics & Drill-Down ---
      if (method === 'GET' && pathname === '/api/analytics') {
        const windowDays = Number(urlObj.searchParams.get('windowDays') || 30);
        const dormantThresholdDays = Number(urlObj.searchParams.get('dormantThresholdDays') || 21);
        const analytics = computeAnalytics(store.getState(), { windowDays, dormantThresholdDays }, now);
        return sendJson(res, 200, { ok: true, ...analytics });
      }

      // --- Reset Simulated Demo Data ---
      if (method === 'POST' && pathname === '/api/admin/reset-demo') {
        store.reset();
        broadcastEvent('demo_reset', {});
        return sendJson(res, 200, {
          ok: true,
          message: '模拟演示数据已重置为初始 36 名老顾客状态',
          snapshot: buildStateSnapshot(store.getState(), now, 30)
        });
      }

      // --- Unknown API route ---
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, code: 'API_NOT_FOUND', reason: `接口不存在：${method} ${pathname}` });
      }

      // --- Static Frontend Assets ---
      if (method === 'GET' || method === 'HEAD') {
        return serveStatic(req, res, pathname);
      }

      res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
    } catch (err) {
      const status = err instanceof URIError ? 400 : err?.status || 500;
      sendJson(res, status, {
        ok: false,
        code: err?.code || (status === 503 ? 'STORE_BUSY' : status < 500 ? 'BAD_REQUEST' : 'INTERNAL_ERROR'),
        reason: status === 500 ? '服务内部错误，操作未完成' : err.message
      });
    }
  });

  const rawClose = server.close.bind(server);
  server.close = (cb) => {
    clearInterval(sseHeartbeat);
    for (const c of sseClients) {
      try {
        c.res.end();
        c.res.destroy();
      } catch {}
    }
    sseClients.clear();
    return rawClose(cb);
  };

  return { server, store, judgeStore };
}

const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 8821);
if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === __filename) {
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`[陶仙居·老顾客复购助手] http://${host}:${port} · 全模拟数据`);
  });
}
