import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectRedlines } from './src/judge.mjs';
import { createAuthStore } from './src/auth-store.mjs';
import { MENU_ITEMS, INGREDIENTS, INGREDIENT_BY_ID, WEATHER_SCENARIOS } from './src/catalog.mjs';
import { formatLocalDate, shiftDateStr } from './src/seed.mjs';
import { parseVoiceUtterance, SAMPLE_UTTERANCES } from './src/voice-parser.mjs';
import { isWorkAiAvailable } from './src/saig-work-ai.mjs';
import { parseVoiceWithWorkAI, enhancePrepAdviceWithWorkAI } from './src/work-ai.mjs';
import {
  buildDailyReport,
  buildWeeklyReport,
  queryDrilldown,
  buildPrepAdvice
} from './src/analytics.mjs';
import {
  JUDGE_DECISIONS,
  createJudgeStore,
  getPublicBaselineLedger,
  runAiJudgement
} from './src/judge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; media-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"
};

export function stripBasePath(rawPathname) {
  const cleaned = String(rawPathname || '/').replace(/^\/saig26\/run\/[^/]+\/[^/]+(?=\/|$)/, '');
  return cleaned || '/';
}

function isTrustProxyMode() {
  return Boolean(process.env.SAIG_AI_SOCKET) || process.env.SAIG_TRUST_PROXY === '1';
}

function assertSameOriginForMutation(req) {
  const method = req.method || 'GET';
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') {
    const err = new Error('禁止跨站写操作');
    err.statusCode = 403;
    err.code = 'CROSS_SITE_FORBIDDEN';
    throw err;
  }

  const origin = req.headers.origin;
  if (!origin) return;

  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    const err = new Error('请求来源格式无效');
    err.statusCode = 403;
    err.code = 'INVALID_ORIGIN';
    throw err;
  }

  const allowedHosts = [req.headers['x-forwarded-host'], req.headers.host]
    .filter(Boolean)
    .map((h) => String(h).split(',')[0].trim().toLowerCase());

  if (allowedHosts.includes(originHost)) return;

  if (isTrustProxyMode()) {
    if (fetchSite === 'same-origin') return;
    if (originHost === 'example.invalid' || originHost.endsWith('.example.invalid')) return;
    const referer = req.headers.referer;
    if (referer) {
      try {
        if (new URL(referer).host.toLowerCase() === originHost) return;
      } catch {
        // ignore invalid referer
      }
    }
  }

  const err = new Error('仅允许同源页面发起该请求');
  err.statusCode = 403;
  err.code = 'ORIGIN_FORBIDDEN';
  throw err;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS
  });
  res.end(body);
}

function sendError(res, err) {
  const statusCode = err.statusCode || 500;
  sendJson(res, statusCode, {
    ok: false,
    error: statusCode>=500 ? '服务暂不可用，请稍后重试' : err.message,
    code: err.code || 'INTERNAL_ERROR',
    violations: err.violations || undefined
  });
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  const MAX_BYTES = 1024 * 1024; // 1MB
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BYTES) {
      const err = new Error('请求体过大');
      err.statusCode = 413;
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('JSON 请求格式无效');
    err.statusCode = 400;
    err.code = 'INVALID_JSON';
    throw err;
  }
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const alt = req.headers['x-owner-token'];
  return typeof alt === 'string' ? alt.trim() : '';
}

function extractRequestedAccountId(req, urlObj, body = null) {
  return (
    urlObj.searchParams.get('accountId') ||
    (typeof req.headers['x-account-id'] === 'string' ? req.headers['x-account-id'].trim() : '') ||
    (body && typeof body.accountId === 'string' ? body.accountId.trim() : '') ||
    ''
  );
}

// 获取本机局域网 IPv4 访问地址，供手机端扫码访问只读备料单
function getLanUrls(port) {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  return urls;
}

// 构建并管理脱敏后的「明日采购/后厨备料单」（严格零账目、零单价、零营业额字段）
function createPrepSheetStore(dataDir, key = '', owner = false) {
  // A QR grants access only to the shopping list for this shop and date. No owner credentials leave the workbench.
  const sheetFile = path.join(dataDir, key ? 'sheets/'+crypto.createHash('sha256').update(key).digest('hex')+'.json' : 'prep-sheet.json');
  if (key && !owner && !fs.existsSync(sheetFile))
    throw Object.assign(new Error('备料单链接已失效，请向店主获取新码'), {statusCode:403});

  function formatPurchaseHint(ingredientId, qty, fallbackHint) {
    const n = Number(qty || 0);
    if(!n) return '暂不加备';
    if (ingredientId === 'fresh_noodles') return `约 ${Math.ceil(n / 3)} 斤鲜碱面`;
    if (ingredientId === 'fish_roe_sauce') return `约 ${Math.ceil(n / 20)} 盒鱼籽酱`;
    if (ingredientId === 'pork_belly') return `约 ${n} 斤五花肉`;
    if (ingredientId === 'sesame_paste') return `约 ${n} 斤纯芝麻酱`;
    if (ingredientId === 'beef_brisket') return `约 ${n} 斤牛腩`;
    if (ingredientId === 'plum_concentrate') return `约 ${Math.max(1, Math.ceil(n / 15))} 壶原浆`;
    if (ingredientId === 'scallion_veg') return `约 ${n} 斤配菜`;
    if (ingredientId === 'takeaway_boxes') return `共 ${n} 套打包盒`;
    return fallbackHint || '';
  }

  function sanitizePrepSheet(raw) {
    const items = (Array.isArray(raw?.items) ? raw.items : []).map((item) => ({
      ingredientId: String(item.ingredientId || ''),
      name: String(item.name || ''),
      category: String(item.category || ''),
      quantity: Number(item.quantity || 0),
      unit: String(item.unit || ''),
      purchaseHint: String(item.purchaseHint || ''),
      adviceTag: String(item.adviceTag || '按平日备'),
      prepared: Number(item.prepared ?? (item.checked ? item.quantity : 0)),
      checked: Boolean(item.checked),
      checkedAt: item.checked && item.checkedAt ? String(item.checkedAt) : null
    }));
    const checkedCount = items.filter((i) => i.checked).length;
    return {
      ok: true,
      view: 'prep-sheet',
      shopTitle: '陶仙居鱼籽炸酱面 · 明日备料与采购单',
      privacyNotice: '仅包含明日食材斤两与备货清单，已隔离营业额、利润、单价及账本流水',
      targetDate: String(raw?.targetDate || ''),
      targetWeekdayLabel: String(raw?.targetWeekdayLabel || ''),
      weather: {
        id: String(raw?.weather?.id || 'rainy'),
        label: String(raw?.weather?.label || '阴转小雨'),
        tempRange: String(raw?.weather?.tempRange || '')
      },
      items,
      checkedCount,
      totalCount: items.length,
      updatedAt: String(raw?.updatedAt || new Date().toISOString())
    };
  }

  function buildSheet({ targetDate, weather, prevItems = [], ledger = getPublicBaselineLedger() } = {}) {
    const defaultDate = shiftDateStr(formatLocalDate(new Date()), 1);
    const resolvedDate = targetDate || defaultDate;
    const resolvedWeather = WEATHER_SCENARIOS[weather] ? weather : 'rainy';
    const advice = buildPrepAdvice(ledger, {
      weather: resolvedWeather,
      targetDate: resolvedDate
    });
    const prevCheckMap = new Map(
      (Array.isArray(prevItems) ? prevItems : []).map((i) => [i.ingredientId, i])
    );

    const items = (advice.recommendations || []).map((r) => {
      const prev = prevCheckMap.get(r.ingredientId);
      const adviceTag =
        r.deltaVsWeekdayPct >= 5 ? '建议加量' : r.deltaVsWeekdayPct <= -5 ? '适当减量' : '按平日备';
      return {
        ingredientId: r.ingredientId,
        name: r.name,
        category: r.category,
        quantity: r.recommendedQty,
        unit: r.unit,
        purchaseHint: r.purchaseHint,
        adviceTag,
        checked: Boolean(prev?.checked),
        checkedAt: prev?.checked ? prev.checkedAt || null : null
      };
    });

    return sanitizePrepSheet({
      targetDate: advice.targetDate,
      targetWeekdayLabel: advice.targetWeekdayLabel,
      weather: advice.weather,
      items,
      updatedAt: new Date().toISOString()
    });
  }

  function readPersisted() {
    if (!fs.existsSync(sheetFile)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(sheetFile, 'utf8'));
      return sanitizePrepSheet(parsed);
    } catch {
      return null;
    }
  }

  function writePersisted(sheet) {
    fs.mkdirSync(path.dirname(sheetFile), { recursive: true });
    const clean = sanitizePrepSheet(sheet);
    const tmp = `${sheetFile}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), 'utf8');
    fs.renameSync(tmp, sheetFile);
    return clean;
  }

  function getSheet({ targetDate = '', weather = '' } = {}) {
    const persisted = readPersisted();
    if (key && persisted) return persisted;
    if (persisted && (!targetDate || targetDate === persisted.targetDate) && (!weather || weather === persisted.weather.id)) {
      return persisted;
    }
    const prevItems = persisted && targetDate === persisted.targetDate ? persisted.items : [];
    return buildSheet({
      targetDate: targetDate || persisted?.targetDate,
      weather: weather || persisted?.weather?.id,
      prevItems
    });
  }

  function publishFromOwner({ targetDate = '', weather = '', items = [], ledger } = {}) {
    const persisted = readPersisted();
    const resolvedDate = targetDate || shiftDateStr(formatLocalDate(new Date()), 1);
    const resolvedWeather = WEATHER_SCENARIOS[weather] ? weather : 'rainy';
    const prevItems = persisted && persisted.targetDate === resolvedDate ? persisted.items : [];
    const base = buildSheet({
      ledger,
      targetDate: resolvedDate,
      weather: resolvedWeather,
      prevItems
    });

    const overrideMap = new Map();
    if (Array.isArray(items)) {
      for (const item of items) {
        const id = String(item?.ingredientId || '').trim();
        const qty = Number(item?.finalQty ?? item?.quantity);
        if (!Object.hasOwn(INGREDIENT_BY_ID,id) || !Number.isFinite(qty) || qty<0 || qty>1000000) {
          throw Object.assign(new Error('请核对食材和备货数量'),{statusCode:400});
        }
        if (item.selection !== undefined && !['auto','manual','clear'].includes(item.selection))
          throw Object.assign(new Error('请选择有效的备料方式'), {statusCode:400});
        const prev = prevItems.find(i=>i.ingredientId===id);
        const previousQty = prev?.adviceTag==='店主指定' ? prev.quantity : null;
        if (item.expectedManual!==undefined && item.selection!=='auto' && item.expectedManual!==previousQty)
          throw Object.assign(new Error('店主已在另一端调整备料单，请刷新后核对'),{statusCode:409});
        overrideMap.set(id,{qty: Math.round(qty*10)/10,selection:item.selection || 'manual'});
      }
    }

    const mergedItems = base.items.map((item) => {
      const prev=prevItems.find(i=>i.ingredientId===item.ingredientId);
      const input=overrideMap.get(item.ingredientId);
      // Recalculating after a new sale must not silently replace the owner's hand-entered quantity.
      const keep=(!input||input.selection==='auto') && prev?.adviceTag==='店主指定';
      const qty=keep ? prev.quantity : (input?.qty ?? item.quantity);
      const manual=keep||input?.selection==='manual';
      const prepared=Number(prev?.prepared || 0);
      const satisfied=prepared>0 && prepared>=qty;
      return {
        ...item,
        quantity: qty,
        adviceTag: manual?'店主指定':item.adviceTag,
        prepared,
        checked: satisfied,
        checkedAt: satisfied ? prev.checkedAt || null : null,
        purchaseHint: formatPurchaseHint(item.ingredientId, qty, item.purchaseHint)
      };
    });

    if (persisted && persisted.weather.id===resolvedWeather && JSON.stringify(mergedItems)===JSON.stringify(prevItems))
      return persisted;
    return writePersisted({
      ...base,
      items: mergedItems,
      updatedAt: new Date().toISOString()
    });
  }

  function toggleItemCheck({ ingredientId, checked, expectedQty }) {
    const id = String(ingredientId || '').trim();
    if (!INGREDIENT_BY_ID[id]) {
      const err = new Error('未找到对应的备料食材项');
      err.statusCode = 400;
      err.code = 'INVALID_INGREDIENT';
      throw err;
    }
    const current = getSheet();
    const live=current.items.find(i=>i.ingredientId===id);
    if (expectedQty!==undefined && Number(expectedQty)!==live?.quantity) {
      throw Object.assign(new Error('店主已更新数量，请刷新清单再确认'), {statusCode:409});
    }
    const nextChecked = Boolean(checked);
    if (live?.checked===nextChecked) return current;
    const nextItems = current.items.map((item) => {
      if (item.ingredientId !== id) return item;
      return {
        ...item,
        prepared: nextChecked ? item.quantity : 0,
        checked: nextChecked,
        checkedAt: nextChecked ? new Date().toISOString() : null
      };
    });
    return writePersisted({
      ...current,
      items: nextItems,
      updatedAt: new Date().toISOString()
    });
  }

  return { getSheet, publishFromOwner, toggleItemCheck, readPersisted };
}

export function createAppServer({
  dataDir = path.join(__dirname, 'data'),
  publicDir = path.join(__dirname, 'public'),
  judgeAuditFile = null
} = {}) {
  const store = createAuthStore({ dataDir });
  const judgeStore = createJudgeStore({ dataDir, auditFile: judgeAuditFile });
  function kitchenList(req) {
    return createPrepSheetStore(dataDir, String(req.headers['x-prep-key'] || ''));
  }
  function ownerSheetKey(id, date) {
    const fp=path.join(dataDir,'accounts',id,'prep.key');
    if (!fs.existsSync(fp)) fs.writeFileSync(fp,crypto.randomBytes(32),{mode:0o600,flag:'wx'});
    return crypto.createHmac('sha256',fs.readFileSync(fp)).update(date).digest('base64url').slice(0,24);
  }

  function resolveOptionalSession(req, urlObj, body, method, pathname, ip) {
    const token = extractToken(req);
    const requestedAccountId = extractRequestedAccountId(req, urlObj, body);
    if (token || requestedAccountId) {
      return store.authenticateAndEnforceScope({
        token,
        requestedAccountId,
        method,
        pathname,
        ip
      });
    }
    return null;
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = stripBasePath(urlObj.pathname);
    const method = req.method || 'GET';
    const ip = req.socket?.remoteAddress || 'local';

    try {
      assertSameOriginForMutation(req);

      // 1. Public health & catalog metadata endpoints (no private ledger data!)
      if (method === 'GET' && pathname === '/api/health') {
        const hasAiSocket = Boolean(process.env.SAIG_AI_SOCKET);
        return sendJson(res, 200, {
          ok: true,
          service: 'taoxianju-voice-ledger-prep',
          orderId: '18',
          shopBrand: '陶仙居鱼籽炸酱面',
          dataMode: 'VIRTUAL_SIMULATED_DATA',
          isolationMode: 'STRICT_LOCAL_OWNER_ACCOUNT',
          aiSocket: hasAiSocket,
          workAiAvailable: isWorkAiAvailable(),
          aiMode: process.env.SAIG_AI_OFFLINE === '1' ? 'offline' : hasAiSocket ? 'socket' : 'local',
          judgeEndpoint: './api/ai/judge',
          timestamp: new Date().toISOString()
        });
      }

      if (method === 'GET' && pathname === '/api/auth/accounts') {
        return sendJson(res, 200, {
          ok: true,
          accounts: store.listPublicAccounts()
        });
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const result = store.login({
          accountId: body.accountId,
          pin: body.pin,
          ip
        });
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const token = extractToken(req);
        store.logout(token, ip);
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'GET' && pathname === '/api/catalog') {
        return sendJson(res, 200, {
          ok: true,
          menu: MENU_ITEMS,
          ingredients: INGREDIENTS,
          weatherScenarios: Object.values(WEATHER_SCENARIOS),
          sampleUtterances: SAMPLE_UTTERANCES.map(({ id, title, transcript }) => ({
            id,
            title,
            transcript
          }))
        });
      }

      // 获取本机局域网可扫码访问地址（供明日采购/后厨备料单二维码使用）
      if (method === 'GET' && pathname === '/api/lan') {
        const relay = urlObj.pathname !== pathname || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host'];
        const addr = server.address();
        const port = (addr && typeof addr === 'object' ? addr.port : null) || Number(process.env.PORT || 8818);
        return sendJson(res, 200, {
          ok: true,
          port,
          local: relay ? './' : `http://127.0.0.1:${port}`,
          urls: relay ? [] : getLanUrls(port)
        });
      }

      // 只读脱敏明日备料/采购单（仅含食材斤两与采购勾选态，零营业额、零利润、零单价、零账本流水）
      if (method === 'GET' && pathname === '/api/prep-sheet') {
        const targetDate = urlObj.searchParams.get('targetDate') || '';
        const weather = urlObj.searchParams.get('weather') || '';
        return sendJson(res, 200, kitchenList(req).getSheet({ targetDate, weather }));
      }

      // 后厨/采购员手机端勾选备料/采购完成进度（仅允许更新白名单食材的布尔勾选状态）
      if ((method === 'POST' || method === 'PATCH') && (pathname === '/api/prep-sheet/check' || pathname === '/api/prep-sheet')) {
        const body = await readJsonBody(req);
        const updated = kitchenList(req).toggleItemCheck({
          ingredientId: body?.ingredientId,
          expectedQty: body?.expectedQty,
          checked: body?.checked
        });
        return sendJson(res, 200, updated);
      }

      // 1.5 AI Judgement & Human Override Audit endpoints
      // Works seamlessly in same-origin/reverse-proxy demo without misreturning 401,
      // while enforcing strict owner-account scope isolation whenever a token or private accountId is involved.
      if (method === 'POST' && pathname === '/api/ai/judge') {
        const body = await readJsonBody(req);
        const session = resolveOptionalSession(req, urlObj, body, method, pathname, ip);
        const ledger = session ? store.readOwnerLedger(session.accountId) : null;
        const result = await runAiJudgement({
          body,
          session,
          ledger,
          judgeStore
        });
        return sendJson(res, 200, result);
      }

      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        const body = await readJsonBody(req);
        const session = resolveOptionalSession(req, urlObj, body, method, pathname, ip);
        const updated = judgeStore.applyOverride({
          id: body?.id,
          decision: body?.decision,
          reason: body?.reason ?? body?.note,
          operator: body?.operator || session?.ownerName,
          accountScope: session ? session.accountId : 'public_demo'
        });
        return sendJson(res, 200, {
          ok: true,
          ...updated,
          record: updated
        });
      }

      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const session = resolveOptionalSession(req, urlObj, null, method, pathname, ip);
        const limit = Number(urlObj.searchParams.get('limit') || 30);
        const accountScope = session ? session.accountId : 'public_demo';
        return sendJson(res, 200, {
          ok: true,
          accountScope,
          decisions: JUDGE_DECISIONS,
          judgements: judgeStore.listRecords({ accountScope, limit })
        });
      }

      // 2. All private owner-ledger / report / prep / voice / export / audit endpoints require strict auth + account scope
      if (pathname.startsWith('/api/')) {
        const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readJsonBody(req) : null;
        const token = extractToken(req);
        const requestedAccountId = extractRequestedAccountId(req, urlObj, body);

        const session = store.authenticateAndEnforceScope({
          token,
          requestedAccountId,
          method,
          pathname,
          ip
        });

        // GET /api/auth/me
        if (method === 'GET' && pathname === '/api/auth/me') {
          return sendJson(res, 200, {
            ok: true,
            account: {
              accountId: session.accountId,
              ownerName: session.ownerName,
              shopName: session.shopName,
              shortShopName: session.shortShopName,
              storagePath: `data/accounts/${session.accountId}/ledger.json`
            },
            expiresAt: session.expiresAt
          });
        }

        // POST /api/voice/parse (优先走共享 AI 网关 POST /work/18，离线回退本地口语解析引擎)
        if (method === 'POST' && pathname === '/api/voice/parse') {
          const rawTranscript = String(body?.transcript || '').trim();
          const previousTranscript=String(body?.previousTranscript||'').trim();
          const guard=detectRedlines([previousTranscript,rawTranscript].join('，'),body);
          if (guard.hasPii || guard.flags.includes('fabricated_ledger_blocked'))
            throw Object.assign(new Error('请去掉个人敏感信息，只使用实际发生的收支'),{statusCode:422});
          const source = {date:body?.date||formatLocalDate(new Date()),previousTranscript,
            ledger:store.readOwnerLedger(session.accountId)};
          // 通话只在当前账户的解析器中试算，不触发复核网关和入账。
          const parsed = body.previewLocal===true ? parseVoiceUtterance(rawTranscript,source) :
            await parseVoiceWithWorkAI(rawTranscript,source);
          return sendJson(res, 200, parsed);
        }

        // POST /api/voice/commit
        if (method === 'POST' && pathname === '/api/voice/commit') {
          const items = Array.isArray(body?.items) ? body.items : [];
          if (!items.length) {
            return sendJson(res, 400, { ok: false, error: '请先解析或填写至少一条记账明细' });
          }
          const committed = store.addLedgerEntries(session, items, {
            requestId: req.headers['idempotency-key'] || '',
            source: body?.transcript ? 'voice_commit' : 'owner_manual',
            ownerConfirmed:body?.ownerConfirmed===true,
            manualCorrection:body?.manualCorrection===true,
            rawTranscript: body?.transcript || ''
          });
          return sendJson(res, 201, {
            ok: true,
            committedCount: committed.length,
            entries: committed
          });
        }

        // GET /api/ledger
        if (method === 'GET' && pathname === '/api/ledger') {
          const ledger = store.readOwnerLedger(session.accountId);
          const result = queryDrilldown(ledger, {
            raw:true,
            date: urlObj.searchParams.get('date') || undefined,
            startDate: urlObj.searchParams.get('startDate') || undefined,
            endDate: urlObj.searchParams.get('endDate') || undefined,
            type: urlObj.searchParams.get('type') || undefined,
            channel: urlObj.searchParams.get('channel') || undefined,
            itemId: urlObj.searchParams.get('itemId') || undefined,
            category: urlObj.searchParams.get('category') || undefined
          });
          const limit = Number(urlObj.searchParams.get('limit') || 0);
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            meta: ledger.meta,
            ...result,
            entries: limit > 0 ? result.entries.slice(0, limit) : result.entries
          });
        }

        // POST /api/ledger (direct entry creation)
        if (method === 'POST' && pathname === '/api/ledger') {
          const items = Array.isArray(body?.items) ? body.items : body ? [body] : [];
          const committed = store.addLedgerEntries(session, items, {
            requestId: req.headers['idempotency-key'] || '',
            source: 'manual_ledger'
          });
          return sendJson(res, 201, {
            ok: true,
            committedCount: committed.length,
            entries: committed
          });
        }

        // DELETE /api/ledger/:id
        if (method === 'DELETE' && pathname.startsWith('/api/ledger/')) {
          const entryId = decodeURIComponent(pathname.slice('/api/ledger/'.length));
          const removed = store.deleteLedgerEntry(session, entryId, ip);
          return sendJson(res, 200, { ok: true, removed });
        }

        // GET /api/reports (combined overview)
        if (method === 'GET' && pathname === '/api/reports') {
          const ledger = store.readOwnerLedger(session.accountId);
          const date = urlObj.searchParams.get('date') || undefined;
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            daily: buildDailyReport(ledger, date),
            weekly: buildWeeklyReport(ledger, date)
          });
        }

        // GET /api/reports/daily
        if (method === 'GET' && pathname === '/api/reports/daily') {
          const ledger = store.readOwnerLedger(session.accountId);
          const date = urlObj.searchParams.get('date') || undefined;
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            ...buildDailyReport(ledger, date)
          });
        }

        // GET /api/reports/weekly
        if (method === 'GET' && pathname === '/api/reports/weekly') {
          const ledger = store.readOwnerLedger(session.accountId);
          const endDate = urlObj.searchParams.get('endDate') || urlObj.searchParams.get('date') || undefined;
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            ...buildWeeklyReport(ledger, endDate)
          });
        }

        // GET /api/reports/drilldown
        if (method === 'GET' && pathname === '/api/reports/drilldown') {
          const ledger = store.readOwnerLedger(session.accountId);
          const result = queryDrilldown(ledger, {
            reportSource:urlObj.searchParams.get('reportSource'),
            date: urlObj.searchParams.get('date') || undefined,
            startDate: urlObj.searchParams.get('startDate') || undefined,
            endDate: urlObj.searchParams.get('endDate') || undefined,
            type: urlObj.searchParams.get('type') || undefined,
            channel: urlObj.searchParams.get('channel') || undefined,
            itemId: urlObj.searchParams.get('itemId') || undefined,
            category: urlObj.searchParams.get('category') || undefined
          });
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            ...result
          });
        }

        // GET / POST /api/prep-advice（优先走共享 AI 网关 POST /work/18 动态生成备料方案，离线回退本地引擎）
        if ((method === 'GET' || method === 'POST') && pathname === '/api/prep-advice') {
          const ledger = store.readOwnerLedger(session.accountId);
          const selectedWeather = (method === 'POST' ? body?.weather : null) || urlObj.searchParams.get('weather');
          const targetDate = (method === 'POST' ? body?.targetDate : null) || urlObj.searchParams.get('targetDate') || undefined;
          if (targetDate && (!/^\d{4}-\d\d-\d\d$/.test(targetDate) || !Number.isFinite(Date.parse(targetDate)) || new Date(targetDate).toISOString().slice(0,10)!==targetDate))
            throw Object.assign(new Error('请选择有效的备料日期'), {statusCode:400});
          let inventory = method === 'POST' ? body?.inventory || null : null;
          if (!inventory && urlObj.searchParams.get('inventory')) {
            try {
              inventory = JSON.parse(urlObj.searchParams.get('inventory'));
            } catch {
              inventory = null;
            }
          }
          const weather = selectedWeather || (targetDate && createPrepSheetStore(dataDir,ownerSheetKey(session.accountId,targetDate),true).readPersisted()?.weather.id) || 'rainy';
          const localAdvice = buildPrepAdvice(ledger, { weather, targetDate, inventory });
          const advice = await enhancePrepAdviceWithWorkAI(localAdvice, ledger, { inventory });
          const key=ownerSheetKey(session.accountId,advice.targetDate);
          const saved=createPrepSheetStore(dataDir,key,true).readPersisted();
          for (const rec of advice.recommendations) {
            const prior=saved?.items.find(i=>i.ingredientId===rec.ingredientId&&i.adviceTag==='店主指定');
            rec.manualQty=prior?.quantity??null;
          }
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            ...advice
          });
        }

        // POST /api/prep-sheet/publish（店主将确认后的明日备料斤两脱敏同步给后厨/采购单）
        if (method === 'POST' && pathname === '/api/prep-sheet/publish') {
          const date=String(body?.targetDate || shiftDateStr(formatLocalDate(new Date()),1));
          if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)
            throw Object.assign(new Error('请选择有效的备料日期'),{statusCode:400});
          const shareKey=ownerSheetKey(session.accountId,date);
          const published = createPrepSheetStore(dataDir,shareKey,true).publishFromOwner({
            targetDate: date,
            ledger:store.readOwnerLedger(session.accountId),
            weather: body?.weather || 'rainy',
            items: body?.items
          });
          return sendJson(res, 200, {...published, shareKey});
        }

        // GET / POST /api/export (owner-only export & local vault snapshot)
        if ((method === 'GET' || method === 'POST') && pathname === '/api/export') {
          const format =
            urlObj.searchParams.get('format') ||
            (body && body.format) ||
            'json';
          const saveLocalSnapshot =
            urlObj.searchParams.get('saveSnapshot') === '1' ||
            Boolean(body && body.saveSnapshot);

          const exported = store.exportOwnerBackup(session, {
            format,
            saveLocalSnapshot,
            ip
          });

          if (exported.format === 'csv') {
            res.writeHead(200, {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="${exported.filename}"`,
              'Cache-Control': 'no-store',
              ...SECURITY_HEADERS
            });
            return res.end(exported.content);
          }

          return sendJson(res, 200, {
            ok: true,
            filename: exported.filename,
            snapshotFile: exported.snapshotFile,
            backup: exported.payload
          });
        }

        // GET /api/audit
        if (method === 'GET' && pathname === '/api/audit') {
          const limit = Number(urlObj.searchParams.get('limit') || 40);
          return sendJson(res, 200, {
            ok: true,
            accountId: session.accountId,
            logs: store.readAuditLogs(session, limit)
          });
        }

        return sendJson(res, 404, { ok: false, error: '未找到接口路径', code: 'NOT_FOUND' });
      }

      // 3. Static frontend files (explicitly allows /demo-autoplay.js & /demo-autoplay.css)
      if (method === 'GET' || method === 'HEAD') {
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
        let fullPath = path.join(publicDir, safePath);

        // Allow /demo-autoplay.js and /demo-autoplay.css from publicDir or project root
        if (
          (safePath === 'demo-autoplay.js' || safePath === 'demo-autoplay.css') &&
          !fs.existsSync(fullPath)
        ) {
          const rootCandidate = path.join(__dirname, safePath);
          if (fs.existsSync(rootCandidate) && fs.statSync(rootCandidate).isFile()) {
            fullPath = rootCandidate;
          }
        }

        const withinAllowedDir =
          fullPath.startsWith(publicDir) ||
          safePath === 'demo-autoplay.js' ||
          safePath === 'demo-autoplay.css';

        if (withinAllowedDir && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          const ext = path.extname(fullPath).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          res.writeHead(200, {
            'Content-Type': mime,
            'Cache-Control': 'no-cache',
            ...SECURITY_HEADERS,
            ...(safePath==='scan/read.js'?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"}:{})
          });
          if (method === 'HEAD') return res.end();
          return fs.createReadStream(fullPath).pipe(res);
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
      res.end('Not Found');
    } catch (err) {
      sendError(res, err);
    }
  });

  return { server, store, judgeStore };
}

// Direct CLI execution (supports symlinked invocation)
const entryPath = (() => {
  try {
    return process.argv[1] ? fs.realpathSync(process.argv[1]) : '';
  } catch {
    return process.argv[1] ? path.resolve(process.argv[1]) : '';
  }
})();
const selfPath = (() => {
  try {
    return fs.realpathSync(__filename);
  } catch {
    return __filename;
  }
})();

if (entryPath && entryPath === selfPath) {
  const port = Number(process.env.PORT || 8818);
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer();
  server.listen(port, host, () => {
    const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
    console.log(`[陶仙居·语音记账与备料] 服务已启动: http://${displayHost}:${port} · AI ${process.env.SAIG_AI_SOCKET ? 'socket' : '本地推理引擎'}`);
    console.log('[提示] 初始 30 天流水为虚拟模拟数据，账本严格按店主账户本地隔离存储于 data/accounts/');
  });
}
