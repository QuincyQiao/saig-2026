import {relay} from './lib/relay.mjs';
import {assignment,candidateRole,isCandidate,projected} from './lib/assignment.mjs';
import { judgeWithAI } from './lib/ai-judge-client.mjs';
// 豚豚需求匹配 · 生产服务（零依赖，Node.js v22 ESM）
// 启动：PORT=8815 node server.mjs   （HOST 默认 127.0.0.1；兼容反代子路径，如 /saig26/run/15/~room/）
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Engine, HttpError } from './lib/engine.mjs';
import {parseRequestText} from './lib/parse.mjs';
import { BUILDINGS, CAMPUS_NAME } from './lib/campus.mjs';
import { CATEGORIES, WEIGHTS, WEIGHT_LABELS, WEIGHT_KEYS, LEVELS, MAX_CANDIDATES_PER_ROUND, MAX_POINTS_PER_REQUEST, MAX_ROUNDS, COOLDOWN_LIMIT } from './lib/domain.mjs';
import { exportReport } from './lib/report.mjs';
import { MAX_STRESS_LINES, PENDING_TTL_MS } from './lib/engine.mjs';
import { DEMO_REQUESTS } from './lib/scenarios.mjs';
import { guardRequestText } from './lib/guard.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { parseRequestWithWorkAI, enrichRoundWithWorkAI } from './lib/work-ai.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon', '.png': 'image/png', '.webp': 'image/webp' };
const STARTED = Date.now();

export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-opener-policy': 'same-origin'
};

// 静态白名单：只放行这些文件（含宿主注入的 demo-autoplay.* 与本地二维码库 qr.js），杜绝目录穿越
const STATIC = new Set(['index.html', 'app.js', 'style.css', 'ui-theme.js', 'ui-theme.css', 'qr.js', 'demo-autoplay.js', 'demo-autoplay.css', 'favicon.ico', 'favicon.svg', 'brand-logo.png', 'campus-library.webp']);

function getLanHosts() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

/**
 * 反代前缀兼容：/saig26/run/15/~room/api/meta → /api/meta；/x/y/app.js → app.js；/x/y/ → index.html。
 * query string 已由 URL 解析剥离；对编码异常的路径返回 null。
 */
export function resolveRoute(rawPathname) {
  let p;
  try {
    p = decodeURIComponent(rawPathname || '/');
  } catch {
    return null;
  }
  if (p.includes('\0') || p.includes('\\')) return null;
  const i = p.lastIndexOf('/api/');
  if (i >= 0) return { api: p.slice(i) };
  if (p === '/api') return { api: '/api' };
  if (p.split('/').includes('..')) return null;
  if (p.endsWith('/')) return { file: 'index.html' };
  const base = p.slice(p.lastIndexOf('/') + 1);
  if (STATIC.has(base)) return { file: base };
  return null;
}

function send(res, status, body, headers = {}) {
  const data = JSON.stringify(body, (k, v) => (v === Infinity ? null : v));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS, ...headers });
  res.end(data);
}

function sendFile(res, status, { body, contentType, filename }) {
  res.writeHead(status, {
    'content-type': contentType,
    'cache-control': 'no-store',
    'content-disposition': `attachment; filename="${filename}"`,
    ...SECURITY_HEADERS
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) {
        reject(new HttpError(413, '请求体过大'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, name, publicDir = PUBLIC, rootDir = ROOT) {
  // public/ 优先；宿主也可能把 demo-autoplay.* 放在项目根目录
  const candidates = [path.join(publicDir, name)];
  if (name.startsWith('demo-autoplay.')) candidates.push(path.join(rootDir, name));
  const file = candidates.find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) return false;
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', ...SECURITY_HEADERS });
  if (req.method === 'HEAD') return res.end(), true;
  fs.createReadStream(file).pipe(res);
  return true;
}

export function createApp({ dataDir = process.env.DATA_DIR || path.join(ROOT, 'data'), publicDir = PUBLIC, rootDir = ROOT, requireDevice = false } = {}) {
  const engine = new Engine({ dataDir });
  const sseClients = new Set();
  let sseSeq = 0;
  const room=relay(dataDir?path.join(dataDir,'dispatch_room.json'):null,(role,target)=>{
    if(role==='requester'){
      const sid=engine.resolveStudentId(target);
      return sid?{role,target:sid}:null;
    }
    const {studentId,requestId}=target||{};
    if(!studentId||role!==candidateRole(studentId))return null;
    const r=engine.state.requests.find(row=>row.id===requestId);
    if(r?.pilot?.manual&&r.status==='open'&&r.rounds.at(-1)?.candidates.some(c=>c.studentId===studentId&&c.status==='pending'))
      return {role,target:{studentId,requestId}};
  },()=>{for(const c of sseClients)c.res.end();sseClients.clear()},requireDevice);
  const agent=assignment(engine,broadcast,room);
  const sweep=setInterval(()=>{
    for(const r of engine.state.requests)if(r.status==='open'&&r.pilot){
      try{agent.tick(r)}catch(e){
        // Pause rather than advancing past a failed write.
        r.pilot.manual=true;r.pilot.phase='waiting';r.pilot.until=Date.now()+PENDING_TTL_MS;
        console.error('自动询问已暂停',r.id,e.message);
      }
    }
  },100);
  sweep.unref();


  // 向所有在线端广播状态变化；候选端只收脱敏通知，不泄露其他同学或全校池
  function broadcast(type, payload = {}) {
    sseSeq++;
    const ts = new Date().toISOString();
    const fullData = JSON.stringify({ type, ...payload, ts });
    for (const client of sseClients) {
      if (client.res.writableEnded || client.res.destroyed || client.res.writableLength > 2 * 1024 * 1024) {
        sseClients.delete(client);
        try { client.res.destroy(); } catch {}
        continue;
      }
      if(isCandidate(client.seat)&&payload.requestId!==client.seat.target.requestId&&payload.studentId!==client.seat.target.studentId)continue;
      if(client.seat?.role==='requester'){
        const own=engine.state.requests.find(r=>r.id===payload.requestId&&r.requesterId===client.seat.target);
        if(!own)continue;
      }
      let out = client.seat?.role==='requester'?JSON.stringify({type,requestId:payload.requestId,ts}):fullData;
      if (client.role === 'candidate') {
        const safe = {
          type,
          requestId: payload.requestId || null,
          roundNo: payload.roundNo ?? null,
          action: payload.action || null,
          requestStatus: payload.requestStatus || null,
          released: Array.isArray(payload.releasedIds) && client.studentId ? payload.releasedIds.includes(client.studentId) : false,
          mine: Boolean(client.studentId && payload.studentId === client.studentId),
          ts
        };
        out = JSON.stringify(safe);
      }
      try {
        client.res.write(`id: ${sseSeq}\nevent: ${type}\ndata: ${out}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const client of sseClients) {
      if (client.res.writableEnded || client.res.destroyed) {
        sseClients.delete(client);
        continue;
      }
      try {
        client.res.write(`event: ping\ndata: ${now}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }, 15000);
  heartbeat.unref();

  // 解析并校验候选人请求头（仅当 X-Actor-Role: candidate 时强制约束）
  function resolveCandidateActor(req) {
    const role = String(req.headers['x-actor-role'] || '').trim().toLowerCase();
    if (role !== 'candidate') return null;
    const rawId = String(req.headers['x-actor-id'] || '').trim();
    const actorId = engine.resolveStudentId(rawId);
    if (!actorId) throw new HttpError(403, '候选端请求缺少或无效的 X-Actor-Id');
    return actorId;
  }

  const routes = {
    'GET /api/health': () => ({
      ok: true, storage: engine.file?'sqlite':'memory', service: 'tuntun-demand-match', order: '#15 需求匹配', version: '2.1.0',
      students: engine.state.students.length, requests: engine.state.requests.length, maxCandidatesPerRound: MAX_CANDIDATES_PER_ROUND,
      sseClients: sseClients.size,
      aiSocket: Boolean(process.env.SAIG_AI_SOCKET), workAiAvailable: isWorkAiAvailable(), persisted: Boolean(engine.file), uptimeSec: Math.round((Date.now() - STARTED) / 1000), time: new Date().toISOString()
    }),
    'GET /api/meta': () => ({
      campus: CAMPUS_NAME, buildings: BUILDINGS, categories: CATEGORIES.map(({ id, name }) => ({ id, name })),
      weights: WEIGHTS, weightLabels: WEIGHT_LABELS, levels: LEVELS, maxCandidates: MAX_CANDIDATES_PER_ROUND,
      maxPoints: MAX_POINTS_PER_REQUEST, maxRounds: MAX_ROUNDS, cooldownLimit: COOLDOWN_LIMIT, demoRequests: DEMO_REQUESTS,
      weightKeys: WEIGHT_KEYS, currentWeights: engine.state.weights, maxStressLines: MAX_STRESS_LINES,
      lanHosts: getLanHosts()
    }),
    'GET /api/candidate-inbox': (b, res, url, actorId) => {
      const qSid = url.searchParams.get('studentId') || url.searchParams.get('student') || '';
      if (actorId) {
        if (qSid && qSid.toLowerCase() !== 'auto') {
          const resolved = engine.resolveStudentId(qSid);
          if (resolved !== actorId) throw new HttpError(403, '候选端禁止查看他人任务收件箱');
        }
        return engine.getCandidateInbox(actorId);
      }
      return engine.getCandidateInbox(qSid);
    },
    'GET /api/students': () => ({ students: engine.listStudents() }),
    'POST /api/students': (b) => {
      const student = engine.addStudent(b);
      broadcast('student_added', { studentId: student.id });
      return { student };
    },
    'GET /api/requests': (b, res, url) => ({ requests: engine.listRequests({ status: url.searchParams.get('status'), q: url.searchParams.get('q'), limit: url.searchParams.get('limit') }) }),
    'POST /api/requests': async (b) => {
      const rawText = String(b.text || '').trim();
      let payload = { ...b };
      let aiMeta = { aiMode: 'local-fallback', aiModel: 'local-fallback', skills: [], urgency: 'normal', summary: '' };
      if (rawText && rawText.length <= 200 && guardRequestText(rawText).ok && isWorkAiAvailable()) {
        const ai = await parseRequestWithWorkAI({
          text: rawText,
          students: engine.listStudents(),
          weights: engine.state.weights,
          includeCandidates: false
        });
        if (ai.usedAI) {
          if (!payload.category && ai.parsed.category) payload.category = ai.parsed.category;
          if (!payload.pilot && !payload.building && ai.parsed.building) payload.building = ai.parsed.building;
          if (!payload.pilot && !payload.start && ai.parsed.window?.source === 'AI语义解析') {
            payload.start = ai.parsed.window.start;
            if (!payload.end && ai.parsed.window.end) payload.end = ai.parsed.window.end;
          }
          if ((payload.points === undefined || payload.points === null || payload.points === '') && ai.parsed.points !== null) {
            payload.points = ai.parsed.points;
          }
          aiMeta = {
            aiMode: ai.aiMode,
            aiModel: ai.aiModel,
            skills: ai.parsed.skills || [],
            urgency: ai.parsed.urgency || 'normal',
            summary: ai.summary || ''
          };
        }
      }
      const request = engine.createRequest(payload);
      request.skills = aiMeta.skills;
      request.urgency = aiMeta.urgency;
      if (aiMeta.summary) request.aiSummary = aiMeta.summary;
      request.aiMode = aiMeta.aiMode;
      request.aiModel = aiMeta.aiModel;
      engine.save();
      broadcast('request_created', { requestId: request.id });
      return { request, aiMode: aiMeta.aiMode, aiModel: aiMeta.aiModel };
    },
    'POST /api/dispatch-round': async (b, res) => {
      const r = engine.dispatchRound(String(b.requestId || ''), b.max_candidates ?? b.maxCandidates, { expectRound: b.expectRound ?? b.expect_round });
      if (r.round.clamped) res.setHeader('x-max-candidates-clamped', `${r.round.requestedMax}->${r.round.cap}`);
      const ai = await enrichRoundWithWorkAI({
        request: r.request,
        round: r.round,
        students: engine.state.students
      });
      if (ai.usedAI) engine.save();
      broadcast('round_dispatched', {
        requestId: r.request.id,
        roundNo: r.round.no,
        requestStatus: r.request.status,
        candidateIds: r.round.candidates.map((c) => c.studentId)
      });
      return { ...r, aiMode: ai.aiMode, aiModel: ai.aiModel };
    },
    'POST /api/respond': (b, res, url, actorId) => {
      const rawSid = String(b.studentId || '').trim();
      if (actorId) {
        const targetSid = engine.resolveStudentId(rawSid);
        if (!targetSid || targetSid !== actorId) throw new HttpError(403, '候选端禁止代他人回复或越权接单');
      }
      const r = engine.respond(String(b.requestId || ''), rawSid, String(b.action || ''));
      broadcast('candidate_responded', {
        requestId: r.request.id,
        roundNo: r.round.no,
        studentId: r.candidate.studentId,
        action: r.candidate.status,
        requestStatus: r.request.status,
        matched: r.request.matched,
        releasedIds: r.round.candidates.filter((c) => c.status === 'released').map((c) => c.studentId)
      });
      return r;
    },
    'POST /api/simulate-round': (b) => {
      const r = engine.simulateRound(String(b.requestId || ''));
      broadcast('round_simulated', {
        requestId: r.request.id,
        roundNo: r.round.no,
        requestStatus: r.request.status,
        matched: r.request.matched,
        releasedIds: r.round.candidates.filter((c) => c.status === 'released').map((c) => c.studentId)
      });
      return r;
    },
    'POST /api/auto-match': (b) => {
      const r = engine.autoMatch(String(b.requestId || ''), b.max_candidates ?? b.maxCandidates);
      const last = r.request.rounds[r.request.rounds.length - 1];
      broadcast('auto_matched', {
        requestId: r.request.id,
        roundNo: last?.no ?? null,
        requestStatus: r.request.status,
        matched: r.request.matched,
        releasedIds: last ? last.candidates.filter((c) => c.status === 'released').map((c) => c.studentId) : []
      });
      return r;
    },
    'POST /api/stress-test': (b) => {
      const lines = b.lines || b.requests;
      if (lines !== undefined && !Array.isArray(lines)) throw new HttpError(400, 'lines 必须是数组（每行一条求助）');
      const rep = engine.stressTest(lines, { maxCandidates: b.max_candidates, busy: !!b.busy, weights: b.weights, label: b.label });
      broadcast('stress_tested', { reportId: rep.id });
      return rep;
    },
    'GET /api/stress-reports': () => ({ reports: engine.listReports() }),
    'GET /api/weights': () => engine.getWeights(),
    'POST /api/weights': (b) => {
      const w = engine.setWeights(b);
      broadcast('weights_changed', { weights: w.weights });
      return w;
    },
    'POST /api/weights/preview': (b) => engine.weightLab({ requestId: b.requestId, text: b.text, weights: b.weights }),
    'POST /api/ai/judge': async (b) => {
      // 无编号时只做输入预检，不能借巡检派单、写日志或广播。
      if (!String(b.requestId ?? '').trim() && ('scenario' in b || 'input' in b)) {
        const text = typeof b.input === 'string' ? b.input : b.input?.text;
        const message = typeof text === 'string' ? text.trim() : '';
        const guard = guardRequestText(message);
        const verdict = await judgeWithAI({
          orderId: '15', scenario: '校园互助需求匹配预检',
          input: { hasText: Boolean(message), violations: guard.violations.map(v => v.code) },
          context: { previewOnly: true, maxCandidates: MAX_CANDIDATES_PER_ROUND },
          fallbackJudge: () => ({
            decision: guard.ok ? 'PREVIEW_ONLY' : 'BLOCKED',
            verdict_label: guard.ok ? '需求预检，未派单' : '需求未通过合规检查',
            confidence: 1, reasoning: '未指定需求编号，仅检查示例输入，不联系候选人。',
            evidence: [message ? '已检查需求文本' : '未提供需求文本'],
            risk_flags: guard.violations.map(v => v.code),
            suggested_action: guard.ok ? '请选择待匹配需求后再派单。' : '请移除个人信息或真实支付内容。',
            needs_human_review: true, auto_executed: false
          }),
          skipRemote: !guard.ok
        });
        if (verdict.fallback_reason) verdict.fallback_reason = '判研服务不可用，已转本地研判';
        return { ...verdict, auto_executed: false, needs_human_review: true };
      }
      const r = await engine.judge(String(b.requestId || ''), { execute: b.execute !== false, maxCandidates: b.max_candidates });
      broadcast('ai_judged', { requestId: r.request.id, roundNo: r.executedRound, requestStatus: r.request.status });
      return r;
    },
    'POST /api/ai/judge/override': (b) => {
      const r = engine.overrideJudge(String(b.requestId || ''), { decision: String(b.decision || ''), note: b.note, by: b.by });
      broadcast('ai_overridden', { requestId: String(b.requestId || '') });
      return r;
    },
    'GET /api/ai/judge-log': () => ({ log: engine.state.judgeLog.slice(0, 50) }),
    'POST /api/guard-check': (b) => guardRequestText(String(b.text || '')),
    'POST /api/terms': async b=>{
      const text=String(b.text||'').trim();
      if(!text||text.length>200||!guardRequestText(text).ok)throw new HttpError(400,'请只写虚拟校园需求，不含身份、联系或支付信息。');
      const local=parseRequestText(text)
      if(local.conflict)throw new HttpError(400,local.conflict)
      const {parsed}=await parseRequestWithWorkAI({text,includeCandidates:false})
      const {category,building,categoryName,buildingName,window,points}=parsed
      return {ok:true,parsed:{category,building,categoryName,buildingName,window,points}}
    },
    'POST /api/ai/parse-request': async (b) => {
      const raw = String(b.text || '').trim();
      const g = guardRequestText(raw);
      if (!g.ok) return { ok: false, blocked: true, reason: g.reason || '红线拦截：含真实个人信息或支付措辞', hits: g.hits || g.violations, violations: g.violations };
      return await parseRequestWithWorkAI({
        text: raw,
        students: engine.listStudents(),
        weights: engine.state.weights,
        includeCandidates: true
      });
    },
    'GET /api/stats': () => ({ stats: engine.stats() }),
    'GET /api/privacy-audit': () => engine.audit(),
    'POST /api/reset': () => {
      engine.reset();
      broadcast('system_reset', {});
      return { ok: true, students: engine.state.students.length };
    }
  };

  const CANDIDATE_ALLOWED_STATIC = new Set(['GET /api/health', 'GET /api/meta', 'GET /api/candidate-inbox', 'POST /api/respond']);

  const knownPaths = new Set([...Object.keys(routes).map((k) => k.split(' ')[1]), '/api/events']);
  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost'); // query string 在此剥离，仅经 searchParams 读取
    } catch {
      return send(res, 400, { error: '非法 URL' });
    }
    try {
      const route = resolveRoute(url.pathname);
      if (route?.api) {
        const p = route.api.replace(/\/+$/, '') || '/api';
        engine.rollover();
        const seat=await room.route(req,res,p);
        if(seat===false){
          if(p==='/api/link'&&res.statusCode===200)broadcast('link_updated');
          return;
        }
        const deny=()=>{throw new HttpError(403,'请在本人设备上操作。')};
        const isReq=seat?.role==='requester';
        const candidate=isCandidate(seat);
        const own=(id)=>{const r=engine.getRequest(id);if(isReq&&r.requesterId!==seat.target)deny();return r};
        if(seat){
          if(candidate){
            const {studentId}=seat.target;
            if((req.headers['x-actor-role']&&req.headers['x-actor-role']!=='candidate')||
              (req.headers['x-actor-id']&&engine.resolveStudentId(req.headers['x-actor-id'])!==studentId))deny();
            req.headers['x-actor-role']='candidate';req.headers['x-actor-id']=studentId;
          }
          if(isReq&&(req.headers['x-actor-id']||(!['/api/meta','/api/requests','/api/guard-check','/api/terms','/api/events','/api/pause'].includes(p)&&!/^\/api\/requests\/[\w-]+(?:\/cancel)?$/.test(p))))deny();
          if(['/api/reset','/api/simulate-round','/api/auto-match','/api/students'].includes(p)&&req.method==='POST')deny();
          if(req.method==='POST'&&seat.role==='desk'&&seat.linked.includes('requester')&&p==='/api/requests')deny();
        }
        const actorId = resolveCandidateActor(req);


        // SSE 实时推送长连接
        if (req.method === 'GET' && p === '/api/events') {
          req.socket?.setTimeout(0);
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-store',
            connection: 'keep-alive',
            'x-accel-buffering': 'no',
            ...SECURITY_HEADERS
          });
          const qRole = actorId ? 'candidate' : String(url.searchParams.get('role') || '').toLowerCase();
          const qStudent = actorId || engine.resolveStudentId(url.searchParams.get('student') || '');
          const client = { res, seat, role: qRole || 'dual', studentId: qStudent };
          sseClients.add(client);
          sseSeq++;
          res.write(`id: ${sseSeq}\nevent: hello\ndata: ${JSON.stringify({ type: 'hello', role: client.role, ts: new Date().toISOString() })}\n\n`);
          req.on('close', () => sseClients.delete(client));
          return;
        }

        let m;
        if (req.method === 'GET' && (m = /^\/api\/requests\/([\w-]+)$/.exec(p))) {
          if (actorId) throw new HttpError(403, '候选端无权访问全量工单详情');
          const r=own(m[1]);return send(res,200,{request:isReq?projected(r):r});
        }
        if (req.method === 'POST' && (m = /^\/api\/requests\/([\w-]+)\/cancel$/.exec(p))) {
          if (actorId) throw new HttpError(403, '候选端禁止撤回他人求助');
          const item=own(m[1]);
          if(seat?.role==='desk'&&seat.linked.includes('requester'))deny();
          if(seat&&item.status==='cancelled')return send(res,200,{request:isReq?projected(item):item,replayed:true});
          const rq = engine.cancelRequest(m[1]);
          const last = rq.rounds[rq.rounds.length - 1];
          broadcast('request_cancelled', {
            requestId: rq.id,
            requestStatus: rq.status,
            releasedIds: last ? last.candidates.filter((c) => c.status === 'released').map((c) => c.studentId) : []
          });
          return send(res, 200, { request: isReq?projected(rq):rq });
        }
        if(seat&&req.method==='POST'&&p==='/api/receiving'){
          if(!actorId||isReq||seat.role==='desk'&&seat.linked.includes(candidateRole(actorId)))deny();
          const b=await readBody(req);
          if(b?.studentId!==actorId)deny();
          const result=agent.setAuto(actorId,b.automatic);
          broadcast('receiving_changed',{studentId:actorId});
          return send(res,200,result);
        }
        if (req.method === 'POST' && (m = /^\/api\/students\/([\w-]+)\/dnd$/.exec(p))) {
          if (actorId) {
            const targetSid = engine.resolveStudentId(m[1]);
            if (!targetSid || targetSid !== actorId) throw new HttpError(403, '候选端禁止修改他人免打扰状态');
          }
          const b = await readBody(req);
          if(seat?.role==='desk'&&seat.linked.includes(candidateRole(engine.resolveStudentId(m[1]))))deny();
          const student = engine.setDnd(m[1], b.on !== false);
          broadcast('dnd_changed', { studentId: student.id, dnd: student.dnd });
          return send(res, 200, { student });
        }
        if (req.method === 'GET' && (m = /^\/api\/stress-reports\/([\w-]+?)(?:\.(json|csv))?$/.exec(p))) {
          if (actorId) throw new HttpError(403, '候选端无权访问压测报告');
          const rep = engine.getReport(m[1]);
          const fmt = m[2] || url.searchParams.get('format');
          if (fmt) return sendFile(res, 200, exportReport(rep, fmt));
          return send(res, 200, { report: rep });
        }
        if(seat&&req.method==='POST'&&p==='/api/pause'){
          if(candidate||actorId||seat.role==='desk'&&seat.linked.includes('requester'))deny();
          const b=await readBody(req);
          const item=agent.pause(own(b.requestId));
          return send(res,200,{request:isReq?projected(item):item});
        }
        const routeKey = `${req.method} ${p}`;
        const handler = routes[routeKey];
        if (!handler) {
          if (knownPaths.has(p)) throw new HttpError(405, `方法 ${req.method} 不被允许`);
          throw new HttpError(404, '接口不存在');
        }
        if (actorId && !CANDIDATE_ALLOWED_STATIC.has(routeKey)) {
          throw new HttpError(403, '候选端无权调用发单/派单/权重/压测接口');
        }
        const body = req.method === 'POST' ? await readBody(req) : {};
        if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, '请求体必须是 JSON 对象');
        delete body.pilot;
        const run=(b=body)=>handler(b,res,url,actorId);
        if(seat){
          if(routeKey==='GET /api/meta'){
            const data=run();
            if(seat.role!=='desk'||!/^localhost:|^127\.0\.0\.1:/.test(req.headers.host))data.lanHosts=[];
            data.linked=seat.role==='desk'?room.participants():[];
            if(isReq)data.identity=engine.state.students.find(s=>s.id===seat.target)?.name;
            return send(res,200,data);
          }
          if(routeKey==='GET /api/requests'){
            const data=run();
            data.linked=seat.role==='desk'?room.participants():[];
            if(isReq)data.requests=data.requests.filter(r=>r.requesterId===seat.target).map(projected);
            return send(res,200,data);
          }
          if(routeKey==='POST /api/requests'){
            const result=await agent.create(body,seat,run);
            return send(res,200,isReq?{request:projected(result.request)}:result);
          }
          if(routeKey==='GET /api/candidate-inbox'&&seat.role==='desk'){
            const data=run();
            if(seat.linked.includes(candidateRole(data.student.id)))deny();
            return send(res,200,data);
          }
          if(routeKey==='GET /api/candidate-inbox'&&candidate){
            const data=run();
            data.inbox=data.inbox.filter(x=>x.requestId===seat.target.requestId);
            data.pendingCount=data.inbox.filter(x=>x.canRespond).length;
            return send(res,200,data);
          }
          if(routeKey==='POST /api/respond'){
            if(actorId&&engine.resolveStudentId(body.studentId)!==actorId)deny();
            const result=agent.respond(body,seat,run);
            return send(res,200,candidate?{ok:true,request:{id:result.request.id,status:result.request.status},myStatus:result.candidate.status,replayed:!!result.replayed}:result);
          }
          if(routeKey==='POST /api/dispatch-round'){
            const r=own(body.requestId);
            if(r.rounds.at(-1)?.candidates.some(c=>c.status==='pending'))throw new HttpError(409,'本轮仍有人未答复，请等待本人回复或到期。');
            if(r.pilot){agent.tick(r);return send(res,200,{request:r,round:r.rounds.at(-1)})}
          }
          if(routeKey==='POST /api/ai/judge')body.execute=false;
          if(routeKey==='POST /api/guard-check'){
            const g=run();return send(res,200,{ok:g.ok,violations:g.violations.map(({code,label})=>({code,label}))});
          }
        }
        return send(res, 200, await run());
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && route?.file && serveStatic(req, res, route.file, publicDir, rootDir)) return;
      send(res, 404, { error: 'Not Found' });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      send(res, status, { error: e.message, ...(e.extra || {}) });
    }
  });
  server.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(sweep);
    for (const c of sseClients) {
      try { c.res.end(); } catch {}
    }
    sseClients.clear();
  });
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  return { server, engine };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const port = process.env.PORT === '0' ? 0 : Number(process.env.PORT) || 8815;
  const host = process.env.HOST || '127.0.0.1';
  const { server, engine } = createApp({requireDevice:true});
  server.listen(port, host, () => console.log(`豚豚需求匹配已启动：http://${host === '0.0.0.0' ? 'localhost' : host}:${server.address().port}`));
  const stop = () => {
    try {
      engine.save();
    } finally {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 2000).unref();
    }
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
