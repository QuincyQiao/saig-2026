/**
 * Mark印时间胶囊：写给十年后的自己 — Pure zero-dependency Node.js v22 ESM server.
 * Respects process.env.PORT (default 8833).
 */

import os from 'node:os';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { coach } from './lib/coach.mjs';
import { INTERVIEW_STEPS, VIRTUAL_SAMPLE_SCRIPTS, composeLetterDraft, composeLetterDraftAsync, evaluateFidelity } from './lib/letterComposer.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { generateCommemorativeSvg, generateSealedCoverSvg } from './lib/svgArt.mjs';
import { buildNfcNdefPackage } from './lib/nfcNdef.mjs';
import { renderQRCodeSvg } from './lib/qrcode.mjs';
import { createCapsuleStore, RedLineError } from './lib/store.mjs';
import { createEnterpriseKit, toCsv } from './lib/enterprise-kit.mjs';
import { renderCapsulePage } from './lib/capsulePage.mjs';
import {
  judgeTimeCapsuleLetter,
  createJudgeStore,
  JudgeHttpError,
  VERDICT_LABELS,
} from './lib/aiJudge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const GATEWAY_PREFIX_RE = /^\/saig26\/run\/[^/]+\/~[^/]+(?=\/|$)/;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
};

function trustProxy() {
  return Boolean(process.env.SAIG_AI_SOCKET) || process.env.SAIG_TRUST_PROXY === '1';
}

export function stripGatewayPrefix(pathname) {
  const raw = String(pathname || '/');
  const match = raw.match(GATEWAY_PREFIX_RE);
  if (!match) return { prefix: '', path: raw };
  return { prefix: match[0], path: raw.slice(match[0].length) };
}

function isAllowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  if (originHost === req.headers.host) return true;
  if (!trustProxy()) return false;

  const forwardedHosts = [req.headers['x-forwarded-host'], req.headers.host]
    .filter(Boolean)
    .map((h) => String(h).split(',')[0].trim());
  if (forwardedHosts.includes(originHost)) return true;
  if (req.headers['sec-fetch-site'] === 'same-origin') return true;
  if (req.headers.referer) {
    try {
      if (new URL(req.headers.referer).host === originHost) return true;
    } catch {
      // ignore malformed referer
    }
  }
  if (originHost === 'example.invalid' || originHost.endsWith('.example.invalid')) return true;
  return false;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

function sendSvg(res, statusCode, svg) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Content-Length': Buffer.byteLength(svg),
    'Cache-Control': 'no-store',
  });
  res.end(svg);
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new RedLineError(413, 'PAYLOAD_TOO_LARGE', '请求体超出大小限制');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new RedLineError(400, 'INVALID_JSON', '请求 JSON 格式不正确');
  }
}

function getBaseUrl(req, fallbackPort) {
  const host = req.headers.host || `127.0.0.1:${fallbackPort}`;
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

// The gateway patches getBaseUrl above. Keep its room path and any public origin intact.
export function getShareBaseUrl(req, fallbackPort) {
  const base = getBaseUrl(req, fallbackPort);
  const loopback = /^http:\/\/(?:127\.0\.0\.1|localhost)(?=[:/]|$)/;
  if (!loopback.test(base)) return base;

  const addresses = Object.entries(os.networkInterfaces())
    .filter(([name]) => !/^(utun|tun|tap|tailscale|docker|veth|bridge|awdl|llw)/i.test(name))
    .flatMap(([, entries]) => entries || [])
    .filter(({ family, internal, address }) =>
      family === 'IPv4' && !internal && !/^(127\.|169\.254\.)/.test(address))
    .map(({ address }) => address);
  const lan = addresses.find(ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) || addresses[0];
  return lan ? base.replace(loopback, `http://${lan}`) : base;
}

function extractAuth(req) {
  return {
    passphrase: req.headers['x-capsule-passphrase'] || '',
    token: req.headers['x-capsule-token'] || '',
  };
}

function getRequestMeta(req, pathname) {
  return {
    ip: req.socket?.remoteAddress || 'local',
    path: pathname,
  };
}

export function createAppServer(options = {}) {
  const dataDir = options.dataDir || process.env.CAPSULE_DATA_DIR || process.env.DATA_DIR || path.join(__dirname, 'data');
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const fallbackPort = Number(options.port || process.env.PORT || 8833);
  const judgeAuditFile =
    options.judgeAuditFile ||
    process.env.CAPSULE_JUDGE_AUDIT_FILE ||
    path.join(dataDir, 'judge-audit.json');

  const adminRoles = ['admin'];
  const roles = ['admin', 'writer'];
  const enterpriseKit = createEnterpriseKit({
    appId: '33', appTitle: 'Mark印 · 企业与校园时间胶囊平台', port: 8833,
    dataDir, roles, adminRoles, syntheticOnly: false,
    webhookEvents: ['capsule.sealed', 'capsule.due'],
    getBackupPayload: () => ({ campaigns: store.listCampaigns() }),
  });
  // The standalone and gateway entry point requires a private room. Embedded
  // non-commercial clients retain the two-grant exhibit contract for legacy
  // letters only. An explicit private seal is irrevocable on every path.
  const ownerOnly = () => options.ownerOnly === true || enterpriseKit.getSession({}).commercialMode;
  const store = createCapsuleStore(dataDir, {
    seedDemo: !ownerOnly() && Boolean(options.seedDemo),
    get ownerOnly() { return ownerOnly(); },
  });
  const judgeStore = createJudgeStore(judgeAuditFile);

  // Only server-generated identifiers cross the integration boundary.
  function notify(event, { campaignId, maskedAlias, deliveredTo }) {
    return enterpriseKit.dispatchWebhook(event, {
      title: event === 'capsule.sealed' ? '胶囊已封存' : '胶囊已到期',
      summary: campaignId + ' · ' + maskedAlias,
      payload: { campaignId, maskedAlias },
    }, { skipWebhookIds: deliveredTo });
  }

  let pendingReminders;
  function sendDueReminders() {
    pendingReminders ??= deliverReminders().finally(() => { pendingReminders = null; });
    return pendingReminders;
  }

  async function deliverReminders() {
    const deliveries = new Map();
    for (const reminder of store.dueReminders()) {
      const results = await notify('capsule.due', reminder);
      const successes = results.filter(result => result.ok).map(result => result.webhookId);
      if (successes.length || (!results.length && reminder.deliveredTo.length)) {
        deliveries.set(reminder.id, successes.length === results.length
          ? { complete: true }
          : { deliveredTo: [...reminder.deliveredTo, ...successes] });
      }
    }
    if (deliveries.size) store.recordReminderDeliveries(deliveries);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(urlObj.pathname);
      } catch {
        return sendJson(res, 400, { error: '无效的请求路径' });
      }
      const { prefix, path: strippedPath } = stripGatewayPrefix(decodedPath);
      if (prefix && strippedPath === '') {
        res.writeHead(301, { ...SECURITY_HEADERS, Location: `${prefix}/${urlObj.search}` });
        return res.end();
      }
      const pathname = strippedPath || '/';
      const method = (req.method || 'GET').toUpperCase();
      const reqMeta = getRequestMeta(req, pathname);
      const shareBase = () => {
        const origin = getShareBaseUrl(req, fallbackPort);
        return prefix && !origin.endsWith(prefix) ? origin + prefix : origin;
      };

      if (method !== 'GET' && method !== 'HEAD' && !isAllowedOrigin(req)) {
        return sendJson(res, 403, {
          error: '红线拦截：不支持跨站写请求',
          code: 'ORIGIN_NOT_ALLOWED',
          redLineBlocked: true,
        });
      }

      if (await enterpriseKit.handleRequest(req, res, pathname, urlObj)) return;

      if (method === 'GET' && pathname === '/api/campaigns') {
        if (!enterpriseKit.enforceRole(req, res, roles).allowed) return;
        return sendJson(res, 200, { ok: true, campaigns: store.listCampaigns() });
      }
      if (method === 'POST' && pathname === '/api/campaigns') {
        const input = await readJsonBody(req);
        if (!enterpriseKit.enforceRole(req, res, adminRoles).allowed) return;
        return sendJson(res, 201, { ok: true, campaign: store.createCampaign(input) });
      }
      if (method === 'GET' && pathname === '/api/export/campaigns.csv') {
        if (!enterpriseKit.enforceRole(req, res, adminRoles).allowed) return;
        const rows = store.listCampaigns().map(({ id, quota, sealedCount, remaining }) =>
          [id, quota, sealedCount, remaining]);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="campaigns.csv"',
          'Cache-Control': 'no-store',
        });
        return res.end(toCsv(['活动编号', '名额', '已封存数', '剩余名额'], rows));
      }
      if (method === 'GET' && ['/api/admin/ledger', '/api/audit', '/api/ai/judgements'].includes(pathname)
          && !enterpriseKit.enforceRole(req, res, adminRoles).allowed) return;

      // 1. Health endpoint
      if (method === 'GET' && pathname === '/api/health') {
        const aiSocket = Boolean(process.env.SAIG_AI_SOCKET);
        const aiWorkReady = isWorkAiAvailable();
        const aiOffline = ['1', 'true'].includes(process.env.SAIG_AI_OFFLINE);
        return sendJson(res, 200, {
          ok: true,
          storage:'sqlite', service: 'markyin-time-capsule',
          version: '1.0.0',
          zeroExternalDeps: true,
          aiSocket,
          aiWorkReady,
          aiOffline,
          aiMode: aiSocket || aiWorkReady ? 'socket' : (aiOffline ? 'offline' : 'local'),
          stats: store.getStats(),
          judgeStats: judgeStore.getStats(),
          timestamp: new Date().toISOString(),
        });
      }

      // 1b. AI Pre-seal Judgement (Sensitive PII / Owner Confirmation Gate / Tone & Readability)
      if (method === 'POST' && pathname === '/api/ai/judge') {
        const body = await readJsonBody(req);
        let text = String(body.letterText ?? body.text ?? body.letter ?? '').trim();
        if (!text && body.answers && typeof body.answers === 'object') {
          const parts = [
            body.answers.step1_moment,
            body.answers.step2_smallThing,
            Array.isArray(body.answers.step3_keywords) ? body.answers.step3_keywords.join('、') : body.answers.step3_keywords,
            body.answers.step4_question,
          ].filter(Boolean);
          text = parts.join('\n').trim();
        }
        if (!text) {
          return sendJson(res, 400, {
            ok: false,
            error: '请先提供待核检的模拟信件正文或访谈摘要',
            code: 'LETTER_TEXT_REQUIRED',
          });
        }
        const verdict = await judgeTimeCapsuleLetter({ ...body, letterText: text });
        const saved = judgeStore.recordJudgement(verdict, {
          capsuleRef: /^cap-[a-f0-9]{24}$/.test(body.capsuleId) ? body.capsuleId : 'draft-session',
        });

        if (saved.decision === 'REDLINE_BLOCKED') {
          store.appendAudit({
            action: 'AI_JUDGE_REDLINE_BLOCKED',
            capsuleId: saved.id,
            statusCode: 200,
            allowed: false,
            ip: reqMeta.ip,
            path: pathname,
            reason: `AI 封存前核检拦截敏感隐私或高危词（风险标记：${saved.risk_flags.join('、') || 'redline'}；未外发模型且不落盘原文）`,
          });
        } else if (saved.decision === 'CONFIRM_REQUIRED') {
          store.appendAudit({
            action: 'AI_JUDGE_CONFIRM_REQUIRED',
            capsuleId: saved.id,
            statusCode: 200,
            allowed: false,
            ip: reqMeta.ip,
            path: pathname,
            reason: 'AI 封存前核检拦阻未勾选本人确认（auto_executed=false），禁止自动封存',
          });
        }

        return sendJson(res, 200, saved);
      }

      // 1c. Human Override with Sanitized Audit Trail
      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        const body = await readJsonBody(req);
        const updated = judgeStore.overrideJudgement(body);
        store.appendAudit({
          action: 'AI_JUDGE_HUMAN_OVERRIDE',
          capsuleId: updated.id,
          statusCode: 200,
          allowed: true,
          ip: reqMeta.ip,
          path: pathname,
          reason: `人工一键覆写留痕：${updated.override.previous_decision} -> ${updated.decision}（${updated.override.reason}）`,
        });
        return sendJson(res, 200, { ...updated, judgement: updated });
      }

      // 1d. List Sanitized AI Judgements (zero raw letter text)
      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const limit = urlObj.searchParams.get('limit') || 30;
        const decision = urlObj.searchParams.get('decision') || '';
        return sendJson(res, 200, {
          ok: true,
          judgements: judgeStore.listJudgements({ limit, decision }),
          stats: judgeStore.getStats(),
          verdicts: VERDICT_LABELS,
        });
      }

      // 2. Interview guide & fictional virtual samples
      if (method === 'POST' && pathname === '/api/guide/followup') {
        return sendJson(res, 200, await coach(await readJsonBody(req)));
      }
      if (method === 'GET' && pathname === '/api/guide') {
        return sendJson(res, 200, {
          steps: INTERVIEW_STEPS,
          virtualSamples: VIRTUAL_SAMPLE_SCRIPTS,
          shareBaseUrl: shareBase(),
          redLines: [
            '只有写信人凭口令或专属凭证可以读信。触碰卡片只会打开信封。',
            '访谈整理的信件须经本人核对改写并点击「本人确认并封存」后才正式落盘与生成 NFC 卡',
            '配图带有生成标识，只有本人可以查看随信内容。',
          ],
        });
      }

      // 3. Ephemeral draft composition (NEVER persists to capsules.json!)
      if (method === 'POST' && pathname === '/api/drafts/compose') {
        const body = await readJsonBody(req);
        const draft = await composeLetterDraftAsync(ownerOnly() || body.ownerOnly === true ? { ...body, preferLocal: true } : body);
        const previewSvg = generateCommemorativeSvg({
          capsuleId: 'DRAFT-UNSAVED',
          title: draft.title,
          authorAlias: draft.authorAlias,
          sealYear: draft.sealYear,
          unlockYear: draft.unlockYear,
          dateLabel: draft.dateLabel,
          moodTag: draft.moodTag,
          seasonTag: draft.seasonTag,
          keywords: draft.keywords,
        });
        return sendJson(res, 200, {
          draft,
          previewSvg,
          model_source: draft.model_source || 'local-composer',
          usedAi: Boolean(draft.usedAi),
        });
      }

      // 4. Live fidelity evaluation for user-edited draft letter (ephemeral)
      if (method === 'POST' && pathname === '/api/drafts/fidelity') {
        const body = await readJsonBody(req);
        const report = evaluateFidelity(body.letterText || '', body.answers || {});
        return sendJson(res, 200, { fidelityReport: report });
      }

      // 5. Formal seal & persist (Red Line #2: ownerConfirmed === true required!)
      if (method === 'POST' && pathname === '/api/capsules') {
        const body = await readJsonBody(req);
        if (!enterpriseKit.enforceRole(req, res, roles).allowed) return;
        const base = shareBase();
        // Fail before writing if the URL cannot fit our largest QR (v10-M).
        if (body.ownerConfirmed === true && Buffer.byteLength(base + '/capsule/cap-') + 24 > 213) {
          throw new RedLineError(400, 'SHARE_URL_TOO_LONG', '地址过长，无法生成二维码。请使用较短的房间地址。');
        }
        const { capsule, ownerToken, notification, replayed } = store.sealCapsule(body, {
          ...reqMeta, idempotencyKey: req.headers['idempotency-key'],
        });
        if (notification) {
          notify('capsule.sealed', notification).catch(() => console.warn('胶囊封存通知失败'));
        }
        const nfcUrl = `${base}/capsule/${encodeURIComponent(capsule.id)}`;
        const ndef = buildNfcNdefPackage(nfcUrl, {
          capsuleId: capsule.id,
          sealYear: capsule.sealYear,
          unlockYear: capsule.unlockYear,
        });
        const qrSvg = renderQRCodeSvg(nfcUrl, {
          fg: '#1F3A4D',
          bg: '#FFFDF8',
          pixelSize: 200,
          title: `Mark印时间胶囊 ${capsule.id} 二维码`,
        });
        const artSvg = generateCommemorativeSvg({
          capsuleId: capsule.id,
          title: capsule.title,
          authorAlias: capsule.authorAlias,
          sealYear: capsule.sealYear,
          unlockYear: capsule.unlockYear,
          dateLabel: capsule.dateLabel,
          moodTag: capsule.moodTag,
          seasonTag: capsule.seasonTag,
          keywords: capsule.keywords,
        });

        return sendJson(res, 201, {
          capsule,
          ownerToken,
          ...(replayed && { replayed }),
          nfcUrl,
          ndef,
          qrSvg,
          artSvg,
        });
      }

      // 6. Public Plaza List (ONLY publicConsent === true && visibility === 'public')
      if (method === 'GET' && pathname === '/api/public/capsules') {
        return sendJson(res, 200, {
          capsules: store.listPublicCapsules(),
          policy: ownerOnly() ? '私人信件仅供写信人开启。' : '只展示已获授权的虚拟样例。',
        });
      }

      // 7. Public Plaza Detail (HTTP 403 hard block + audit log if private!)
      const publicDetailMatch = pathname.match(/^\/api\/public\/capsules\/([a-zA-Z0-9_-]+)$/);
      if (method === 'GET' && publicDetailMatch) {
        const capsule = store.readPublicCapsule(publicDetailMatch[1], reqMeta);
        return sendJson(res, 200, { capsule });
      }

      // 8. Share Preview API (HTTP 403 hard block + audit log if private!)
      const previewMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)\/preview$/);
      if (method === 'GET' && previewMatch) {
        const capsule = store.readPublicCapsule(previewMatch[1], reqMeta);
        return sendJson(res, 200, {
          preview: {
            id: capsule.id,
            title: capsule.title,
            authorAlias: capsule.authorAlias,
            excerpt: capsule.letterText.slice(0, 80),
            publicConsent: true,
          },
        });
      }

      // 9. Unlock private capsule by passphrase
      const unlockMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)\/unlock$/);
      if (method === 'POST' && unlockMatch) {
        const body = await readJsonBody(req);
        const capsule = store.unlockCapsule(unlockMatch[1], body.passphrase || '', reqMeta);
        const nfcUrl = `${shareBase()}/capsule/${encodeURIComponent(capsule.id)}`;
        const ndef = buildNfcNdefPackage(nfcUrl, {
          capsuleId: capsule.id,
          sealYear: capsule.sealYear,
          unlockYear: capsule.unlockYear,
        });
        const qrSvg = renderQRCodeSvg(nfcUrl, { fg: '#1F3A4D', bg: '#FFFDF8', pixelSize: 192 });
        const artSvg = generateCommemorativeSvg({
          capsuleId: capsule.id,
          title: capsule.title,
          authorAlias: capsule.authorAlias,
          sealYear: capsule.sealYear,
          unlockYear: capsule.unlockYear,
          dateLabel: capsule.dateLabel,
          moodTag: capsule.moodTag,
          seasonTag: capsule.seasonTag,
          keywords: capsule.keywords,
        });
        return sendJson(res, 200, {
          capsule,
          nfcUrl,
          ndef,
          qrSvg,
          artSvg,
          auditLogs: store.getAuditLogs(capsule.id, 20),
        });
      }

      // 10. Owner-only visibility & public consent toggle
      const visibilityMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)\/visibility$/);
      if (method === 'POST' && visibilityMatch) {
        const body = await readJsonBody(req);
        const auth = extractAuth(req);
        if (!auth.passphrase && body.passphrase) auth.passphrase = body.passphrase;
        if (!auth.token && body.ownerToken) auth.token = body.ownerToken;
        const capsule = store.updateVisibility(visibilityMatch[1], body, auth, reqMeta);
        return sendJson(res, 200, { capsule });
      }

      // 11. Capsule SVG artwork (zero leakage when private & unauthenticated)
      const svgMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)\/svg$/);
      if (method === 'GET' && svgMatch) {
        const id = svgMatch[1];
        const header = store.getSafeCapsuleHeader(id);
        if (!header) {
          return sendJson(res, 404, { error: '未找到对应的时间胶囊' });
        }
        const auth = extractAuth(req);
        if (!header.locked) {
          const c = header.publicCapsule;
          return sendSvg(
            res,
            200,
            generateCommemorativeSvg({
              capsuleId: c.id,
              title: c.title,
              authorAlias: c.authorAlias,
              sealYear: c.sealYear,
              unlockYear: c.unlockYear,
              dateLabel: c.dateLabel,
              moodTag: c.moodTag,
              seasonTag: c.seasonTag,
              keywords: c.keywords,
            })
          );
        }
        if (auth.passphrase || auth.token) {
          const c = store.readCapsule(id, auth, reqMeta);
          return sendSvg(
            res,
            200,
            generateCommemorativeSvg({
              capsuleId: c.id,
              title: c.title,
              authorAlias: c.authorAlias,
              sealYear: c.sealYear,
              unlockYear: c.unlockYear,
              dateLabel: c.dateLabel,
              moodTag: c.moodTag,
              seasonTag: c.seasonTag,
              keywords: c.keywords,
            })
          );
        }
        if (urlObj.searchParams.get('full') === '1') {
          // Triggers 403 + audit log if trying to fetch full private artwork unauthenticated
          store.readCapsule(id, {}, reqMeta);
        }
        return sendSvg(
          res,
          200,
          generateSealedCoverSvg({
            capsuleId: header.meta.id,
            sealYear: header.meta.sealYear,
            unlockYear: header.meta.unlockYear,
          })
        );
      }

      // 12. Capsule NFC NDEF + QR package (safe metadata only — zero private letter text)
      const nfcMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)\/nfc$/);
      if (method === 'GET' && nfcMatch) {
        const header = store.getSafeCapsuleHeader(nfcMatch[1]);
        if (!header) {
          return sendJson(res, 404, { error: '未找到对应的时间胶囊' });
        }
        const nfcUrl = `${shareBase()}/capsule/${encodeURIComponent(header.meta.id)}`;
        const ndef = buildNfcNdefPackage(nfcUrl, {
          capsuleId: header.meta.id,
          sealYear: header.meta.sealYear,
          unlockYear: header.meta.unlockYear,
        });
        const qrSvg = renderQRCodeSvg(nfcUrl, { fg: '#1F3A4D', bg: '#FFFDF8', pixelSize: 192 });
        return sendJson(res, 200, {
          capsuleId: header.meta.id,
          locked: header.locked,
          nfcUrl,
          ndef,
          qrSvg,
        });
      }

      // 13. Direct Capsule Read (Red Line #1: 403 + audit log if private & unauthenticated!)
      const capsuleDetailMatch = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)$/);
      if (method === 'GET' && capsuleDetailMatch) {
        const auth = extractAuth(req);
        const capsule = store.readCapsule(capsuleDetailMatch[1], auth, reqMeta);
        return sendJson(res, 200, { capsule });
      }

      // 14. Privacy & Red-Line Audit Log (sanitized metadata only, never exposes letter contents)
      if (method === 'GET' && pathname === '/api/audit') {
        const capsuleId = urlObj.searchParams.get('capsuleId') || null;
        return sendJson(res, 200, {
          logs: store.getAuditLogs(capsuleId, 40).map(({ ip, ...entry }) => entry),
          stats: store.getStats(),
        });
      }

      // 14b. Admin Desensitized Notarization Ledger (strict whitelist — ZERO plaintext leakage)
      if (method === 'GET' && pathname === '/api/admin/ledger') {
        return sendJson(res, 200, {
          items: store.listAdminLedger(),
          stats: store.getStats(),
        });
      }

      // 15. Standalone NFC Card Page (/capsule/:id)
      const capsulePageMatch = pathname.match(/^\/capsule\/([a-zA-Z0-9_-]+)$/);
      if (method === 'GET' && capsulePageMatch) {
        const header = store.getSafeCapsuleHeader(capsulePageMatch[1]);
        if (!header) {
          return sendHtml(
            res,
            404,
            `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>未找到胶囊</title><link rel="stylesheet" href="../styles.css"></head><body class="nfc-page-body"><main class="nfc-container"><section class="card-panel"><h1>未找到该时间胶囊</h1><p>请确认链接或 NFC 卡编号是否正确，或未确认封存的草稿不会生成 NFC 卡片页面。</p><a class="btn-primary" href="../">返回 Mark印时间胶囊</a></section></main></body></html>`
          );
        }
        const html = renderCapsulePage({ header, baseUrl: shareBase() });
        return sendHtml(res, 200, html);
      }

      // 16. Static frontend files (GET/HEAD / and /public/* including /demo-autoplay.js /demo-autoplay.css)
      if (method === 'GET' || method === 'HEAD') {
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        if (relPath.includes('\0')) {
          return sendJson(res, 403, { error: 'Forbidden' });
        }
        const resolved = path.resolve(publicDir, relPath);
        if (!resolved.startsWith(path.resolve(publicDir) + path.sep)) {
          return sendJson(res, 403, { error: 'Forbidden' });
        }
        let targetFile = fs.existsSync(resolved) && fs.statSync(resolved).isFile() ? resolved : null;
        if (!targetFile && (relPath === 'demo-autoplay.js' || relPath === 'demo-autoplay.css')) {
          const rootFallback = path.resolve(__dirname, relPath);
          if (fs.existsSync(rootFallback) && fs.statSync(rootFallback).isFile()) {
            targetFile = rootFallback;
          }
        }
        if (targetFile) {
          const ext = path.extname(targetFile).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          const content = fs.readFileSync(targetFile);
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': mime,
            'Content-Length': content.length,
            'Cache-Control': 'no-cache',
          });
          return res.end(method === 'HEAD' ? undefined : content);
        }
      }

      return sendJson(res, 404, { error: 'Not Found', path: pathname });
    } catch (err) {
      if (err instanceof JudgeHttpError) {
        return sendJson(res, err.statusCode, {
          ok: false,
          error: err.message,
          code: err.code,
          redLineBlocked: err.statusCode === 403,
        });
      }
      if (err instanceof RedLineError) {
        if (err.extra.retryAfter) res.setHeader('Retry-After', err.extra.retryAfter);
        return sendJson(res, err.statusCode, {
          error: err.message,
          code: err.code,
          redLineBlocked: err.statusCode === 403,
        });
      }
      return sendJson(res, 400, {
        error: err.message || '请求处理失败',
      });
    }
  });

  // Catch up after restarts. Due dates never grant read access or public consent.
  const checkDue = () => sendDueReminders().catch(() => console.warn('到期提醒处理失败'));
  server.on('listening', () => {
    checkDue();
    const timer = setInterval(checkDue, 60_000);
    timer.unref();
    server.once('close', () => clearInterval(timer));
  });
  return { server, store, judgeStore, enterpriseKit, sendDueReminders };
}

// Direct CLI invocation
const isMain = process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT || 8833);
  const host = process.env.HOST || '0.0.0.0';
  const { server } = createAppServer({ port, ownerOnly: true });
  server.listen(port, host, () => {
    console.log(`[Mark印时间胶囊] 服务已启动：http://${host}:${server.address().port}`);
    console.log(`[Mark印时间胶囊] 健康检查：http://${host}:${server.address().port}/api/health`);
  });
}
