// SAIG 2026 #20 陶仙居鱼籽炸酱面 · 门店海报和图文 —— 零依赖本地服务
// 启动：PORT=8820 node server.mjs
import { ownerSession, digest } from './lib/room-owner.mjs';
const studio = ownerSession(process.env.SAIG_20_OWNER_PIN);
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, realpathSync } from 'node:fs';
import { join, dirname, extname, normalize, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ASSETS, assetById, SPECS } from './lib/designs.mjs';
import { svgFor, pdfFor, xhsBundlePdf, xhsPostText } from './lib/render.mjs';
import { loadCopy, loadMeta, saveCopy, resetCopy, mergePatch, logBlocked, readBlocked, comboDetail, assertCopy, DEFAULT_COPY } from './lib/copy.mjs';
import { checkText, checkDeep, RULES } from './lib/compliance.mjs';
import { copyMenu,storeClaims } from './lib/store-facts.mjs';
import { auditAll } from './lib/audit.mjs';
import { exportAll, readManifest, deliverablesDir, listFiles } from './lib/export.mjs';
import { fontInfo } from './lib/fonts.mjs';
import { AI_LABEL, ORIGINAL_DECLARATION } from './lib/aigc.mjs';
import { JudgeAuditStore, judgeCopy } from './lib/judge.mjs';
import { generateCampaign, LAYOUT_LABELS } from './lib/campaign.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { callImageAI, isImageAiAvailable } from './lib/saig-image-ai.mjs';
import { listArtPack, generatedDir, pickFallbackArt, saveGeneratedImage, sanitizeHeroArtRef } from './lib/artpack.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.pdf': 'application/pdf',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; media-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; object-src 'self'; base-uri 'self'; form-action 'self'",
};

const judgeStore = new JudgeAuditStore();

function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...headers,
  });
  res.end(buf);
}
const json = (res, status, obj) => send(res, status, obj);
const dl = (name) => ({ 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });

export function normalizePathname(rawPathname, base = process.env.BASE_PATH || '') {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname || '/');
  } catch {
    const e = new Error('请求路径编码非法');
    e.status = 400;
    throw e;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    const e = new Error('请求路径非法');
    e.status = 400;
    throw e;
  }
  const cleanBase = String(base || '').replace(/\/$/, '');
  if (cleanBase && decoded.startsWith(cleanBase)) {
    decoded = decoded.slice(cleanBase.length) || '/';
  }
  // 兼容反代子路径：/saig26/run/20/~room/... 与 /saig26/run/20/...
  let stripped = decoded.replace(/^\/saig26\/run\/[^/]+(?:\/~[A-Za-z0-9_-]+)?(?=\/|$)/, '') || '/';
  if (!stripped.startsWith('/deliverables/') && !stripped.startsWith('/art/')) {
    const tail = stripped.match(/(\/api\/[\w./-]+|\/art\/[\w.-]+|\/(?:index\.html|app\.js|style\.css|ui-theme\.(?:js|css)|qr\.js|favicon\.svg|demo-autoplay\.(?:js|css)|guide(?:\.html|\.pdf|\.md)?|docs|readme|一页说明(?:\.html|\.pdf|\.md)?))$/);
    if (tail) return tail[1];
  }
  return stripped || '/';
}

// 兼容 11-带饭互助风格的 route(url, base) 导出：忽略查询串与锚点，剥离反代子路径前缀
export function route(rawUrl, base = process.env.BASE_PATH || '') {
  let pathname;
  try {
    pathname = new URL(rawUrl || '/', 'http://127.0.0.1').pathname;
  } catch {
    return null;
  }
  return normalizePathname(pathname, base);
}

function getLanIps() {
  const nets = networkInterfaces();
  const preferred = [];
  const others = [];
  for (const list of Object.values(nets)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue;
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(info.address)) preferred.push(info.address);
      else others.push(info.address);
    }
  }
  return [...new Set([...preferred, ...others])];
}

function checkSameOrigin(req) {
  const method = req.method || 'GET';
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (site && !['same-origin', 'none'].includes(site)) {
    const e = new Error('仅允许同源访问');
    e.status = 403;
    throw e;
  }
  const origin = req.headers.origin;
  if (!origin) return;
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    const e = new Error('请求来源非法');
    e.status = 403;
    throw e;
  }
  const allowedHosts = [req.headers['x-forwarded-host'], req.headers.host]
    .filter(Boolean)
    .map((h) => String(h).split(',')[0].trim().toLowerCase());
  if (allowedHosts.includes(originHost)) return;

  // 线上反代（gate.mjs 注入 SAIG_AI_SOCKET）时允许合法同源反代访问
  if (Boolean(process.env.SAIG_AI_SOCKET) || process.env.SAIG_TRUST_PROXY === '1') {
    if (!site || site === 'same-origin' || site === 'none') {
      if (originHost === 'example.invalid' || originHost.endsWith('.example.invalid')) return;
      const ref = req.headers.referer;
      if (!ref) return;
      try {
        if (new URL(ref).host.toLowerCase() === originHost) return;
      } catch { /* ignore */ }
    }
  }
  const e = new Error('仅允许同源访问');
  e.status = 403;
  throw e;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 2 * 1024 * 1024) { const e = new Error('请求体过大'); e.status = 413; throw e; }
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { const e = new Error('JSON 格式错误'); e.status = 400; throw e; }
}

function handleError(res, e, ctx = '') {
  if (e?.code==='STORE_CONFLICT') return json(res,409,{ok:false,error:e.message});
  if (e.status === 422 && e.hits) {
    logBlocked({ ctx, hits: e.hits.map((h) => ({ word: h.word, category: h.category, where: h.where })) });
    return json(res, 422, { ok: false, error: 'COMPLIANCE_BLOCKED', message: e.message, hits: e.hits });
  }
  if (e.status === 422 && e.audit) return json(res, 422, { ok: false, error: 'AUDIT_FAILED', message: e.message, audit: e.audit });
  if (e.status) return json(res, e.status, { ok: false, error: e.message, errors: e.errors });
  console.error(e);
  return json(res, 500, { ok: false, error: '服务器内部错误：' + e.message });
}

function serveStatic(res, base, rel) {
  const p = normalize(join(base, rel));
  if (!p.startsWith(base + sep) && p !== base) return json(res, 403, { ok: false, error: '禁止访问' });
  if (!existsSync(p) || statSync(p).isDirectory()) return json(res, 404, { ok: false, error: '文件不存在' });
  return send(res, 200, readFileSync(p), MIME[extname(p)] || 'application/octet-stream');
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMarkdownInline(s) {
  return escapeHtml(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function renderGuideHtml(mdText) {
  const lines = String(mdText || '').split(/\r?\n/);
  const out = [];
  let inUl = false;
  let inCode = false;
  let tableRows = [];
  const flushUl = () => { if (inUl) { out.push('</ul>'); inUl = false; } };
  const flushTable = () => {
    if (!tableRows.length) return;
    out.push('<table>');
    tableRows.forEach((cells, idx) => {
      if (idx === 1 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()))) return;
      const tag = idx === 0 ? 'th' : 'td';
      out.push(`<tr>${cells.map((c) => `<${tag}>${renderMarkdownInline(c.trim())}</${tag}>`).join('')}</tr>`);
    });
    out.push('</table>');
    tableRows = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('```')) {
      flushUl(); flushTable();
      if (!inCode) { out.push('<pre><code>'); inCode = true; }
      else { out.push('</code></pre>'); inCode = false; }
      continue;
    }
    if (inCode) { out.push(escapeHtml(line) + '\n'); continue; }
    if (line.startsWith('|') && line.endsWith('|')) {
      flushUl();
      tableRows.push(line.slice(1, -1).split('|'));
      continue;
    }
    flushTable();
    if (!line.trim()) { flushUl(); continue; }
    if (/^---+$/.test(line.trim())) { flushUl(); out.push('<hr>'); continue; }
    const hm = /^(#{1,3})\s+(.+)$/.exec(line);
    if (hm) { flushUl(); out.push(`<h${hm[1].length}>${renderMarkdownInline(hm[2])}</h${hm[1].length}>`); continue; }
    if (line.startsWith('>')) { flushUl(); out.push(`<blockquote>${renderMarkdownInline(line.replace(/^>\s*/, ''))}</blockquote>`); continue; }
    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      if (!inUl) { out.push('<ul>'); inUl = true; }
      out.push(`<li>${renderMarkdownInline(line.replace(/^(?:[-*]|\d+\.)\s+/, ''))}</li>`);
      continue;
    }
    flushUl();
    out.push(`<p>${renderMarkdownInline(line)}</p>`);
  }
  flushUl(); flushTable();
  if (inCode) out.push('</code></pre>');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>陶仙居鱼籽炸酱面 · 一页说明与合规手册</title>
<style>
  :root{--bg:#FAF6EE;--surface:#FFFDF9;--red:#B84327;--ink:#1E1B18;--ink2:#5A5149;--line:#E6DEC8}
  *{box-sizing:border-box}
  body{margin:0;padding:24px 16px 48px;background:var(--bg);color:var(--ink);font:14.5px/1.7 'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif}
  .doc{max-width:880px;margin:0 auto;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:28px clamp(18px,4vw,36px);box-shadow:0 6px 24px -16px rgba(30,27,24,.18)}
  .bar{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid var(--line)}
  .bar a{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:7px;border:1px solid var(--line);background:var(--bg);color:var(--ink);text-decoration:none;font-size:13px;font-weight:600}
  .bar a.primary{background:var(--red);border-color:var(--red);color:#FFF8EE}
  h1{margin:0 0 12px;font-size:22px;color:var(--red);line-height:1.35}
  h2{margin:20px 0 8px;font-size:16.5px;border-left:3px solid var(--red);padding-left:10px}
  blockquote{margin:10px 0;padding:10px 14px;border-left:3px solid #B88635;background:#F5EFE3;color:var(--ink2);border-radius:0 6px 6px 0}
  table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}
  th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}
  th{background:#F5EFE3}
  pre{background:#221D19;color:#FAF6EE;padding:12px 14px;border-radius:8px;overflow-x:auto;font-size:12.5px;line-height:1.55}
  code{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;background:#F3EAD6;padding:1px 5px;border-radius:4px;font-size:.9em}
  pre code{background:none;padding:0;color:inherit}
  ul{padding-left:20px;margin:8px 0}
  hr{border:0;border-top:1px solid var(--line);margin:16px 0}
</style>
</head>
<body>
<article class="doc">
  <div class="bar">
    <a href="./">← 返回门店海报与图文工作台</a>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="primary" href="./一页说明.pdf" target="_blank" rel="noopener">下载一页说明 PDF</a>
      <a href="./一页说明.md" target="_blank" rel="noopener">查看 Markdown 原文</a>
    </div>
  </div>
  ${out.join('\n')}
</article>
</body>
</html>`;
}

function readGuideMd() {
  const mdPath = join(ROOT, '一页说明.md');
  if (existsSync(mdPath)) return readFileSync(mdPath, 'utf8');
  return '# SAIG 2026 #20 陶仙居鱼籽炸酱面 · 门店海报和图文一页说明\n\n本地服务运行正常，请使用工作台查看海报、菜单与小红书图文。';
}

function serveOnepagePdf(res, download = false) {
  const pdfPath = join(ROOT, '一页说明.pdf');
  const h = download ? dl('一页说明.pdf') : {};
  if (existsSync(pdfPath)) {
    return send(res, 200, readFileSync(pdfPath), MIME['.pdf'], h);
  }
  // 兜底：若部署包尚未生成一页说明.pdf，自动返回合规打印版 PDF，绝不 404
  return send(res, 200, pdfFor('menu', loadCopy()), MIME['.pdf'], h);
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const m = req.method;
  try {
    const path = route(req.url || '/') || '/';
    checkSameOrigin(req);
    if (path === '/api/owner/session') {
      const result = studio.session(req, m === 'POST' ? await readBody(req) : {});
      return json(res, result.status, { ok:result.status===200, ...result });
    }
    // 手机只读成片，审核记录、内网地址与写操作留在门店。
    if (path.startsWith('/api/')) {
      const viewing = req.headers['x-store-role']==='customer';
      const privateRead = /^\/api\/(lan|ai\/judgements|compliance\/blocked|deliverables)(\/|$)/.test(path);
      if ((m!=='GET'||privateRead) && (viewing || !studio.active(req))) {
        return json(res, viewing ? 403 : 401, { ok:false,error:'请使用店主身份解锁后操作' });
      }
    }

    if (m === 'GET' && (path === '/' || path === '/index.html')) return serveStatic(res, PUBLIC, 'index.html');
    if (m === 'GET' && /^\/(app\.js|style\.css|ui-theme\.(?:js|css)|qr\.js|favicon\.svg|demo-autoplay\.js|demo-autoplay\.css)$/.test(path)) {
      return serveStatic(res, PUBLIC, path.slice(1));
    }

    // 说明文档路由（根路径及 /saig26/run/20/~room/ 反代子路径均 200，绝不 404）
    if (m === 'GET' && (path === '/一页说明.pdf' || path === '/guide.pdf' || path === '/deliverables/一页说明.pdf')) {
      return serveOnepagePdf(res, Boolean(url.searchParams.get('download')));
    }
    if (m === 'GET' && (path === '/一页说明.md' || path === '/guide.md' || path === '/deliverables/一页说明.md')) {
      const h = url.searchParams.get('download') ? dl('一页说明.md') : {};
      return send(res, 200, readGuideMd(), MIME['.md'], h);
    }
    if (m === 'GET' && ['/guide', '/guide.html', '/docs', '/readme', '/一页说明', '/一页说明.html'].includes(path)) {
      return send(res, 200, renderGuideHtml(readGuideMd()), MIME['.html']);
    }
    if (m === 'GET' && (path === '/api/guide' || path === '/api/docs')) {
      return json(res, 200, {
        ok: true,
        title: 'SAIG 2026 订单 #20「陶仙居鱼籽炸酱面 · 门店海报和图文」一页说明',
        htmlUrl: './guide',
        pdfUrl: './一页说明.pdf',
        mdUrl: './一页说明.md',
        pdfReady: existsSync(join(ROOT, '一页说明.pdf')),
        markdown: readGuideMd(),
      });
    }

    if (m === 'GET' && path.startsWith('/deliverables/')) return serveStatic(res, deliverablesDir(), path.slice('/deliverables/'.length));
    if (m === 'GET' && path.startsWith('/art/')) return serveStatic(res, join(PUBLIC, 'art'), path.slice('/art/'.length));
    if (m === 'GET' && path.startsWith('/api/generated/')) return serveStatic(res, generatedDir(), path.slice('/api/generated/'.length));

    if (m === 'GET' && path === '/api/health') {
      const actualPort = req.socket?.localPort || Number(process.env.PORT || 8820);
      return json(res, 200, {
        ok: true,
        service: 'saig20-taoxianju-poster', storage:'sqlite',
        port: actualPort,
        aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
        workAi: isWorkAiAvailable(),
        imageAi: isImageAiAvailable(),
        assets: ASSETS.length,
        fonts: fontInfo(),
        aiLabel: AI_LABEL,
        onepagePdf: existsSync(join(ROOT, '一页说明.pdf')),
        judgeAuditCount: judgeStore.count(),
        time: new Date().toISOString(),
      });
    }

    if (m === 'GET' && path === '/api/lan') {
      const relay = url.pathname !== path || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host'];
      const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
      const hostPortMatch = hostHeader.match(/:(\d+)$/);
      const actualPort = req.socket?.localPort || (hostPortMatch ? Number(hostPortMatch[1]) : Number(process.env.PORT || 8820));
      const ips = relay ? [] : getLanIps();
      const urls = ips.map((ip) => `http://${ip}:${actualPort}`);
      return json(res, 200, {
        ok: true,
        port: actualPort,
        ips,
        urls,
        previewUrl: urls[0] ? `${urls[0]}/?view=preview` : '',
      });
    }

    // ---------- AI 实景美食摄影主视觉生图 ----------
    if (m === 'GET' && path === '/api/art-pack') {
      const copy = loadCopy();
      return json(res, 200, {
        ok: true,
        activeHeroArt: sanitizeHeroArtRef(copy?.visualTheme?.heroArt || '') || 'art:hot-dry-noodles',
        imageAi: isImageAiAvailable(),
        ...listArtPack(),
      });
    }

    if (m === 'POST' && path === '/api/ai/hero-art') {
      const body = await readBody(req);
      const ref = sanitizeHeroArtRef(body.ref || '');
      const copy = loadCopy();
      if (!ref) {
        if (copy.visualTheme) delete copy.visualTheme.heroArt;
      } else {
        copy.visualTheme = { ...(copy.visualTheme || {}), heroArt: ref };
      }
      const rec = saveCopy(copy);
      return json(res, 200, { ok: true, rev: rec.rev, activeHeroArt: ref, copy: rec.copy });
    }

    if (m === 'POST' && path === '/api/ai/generate-image') {
      const body = await readBody(req);
      const prompt = String(body.prompt || '').trim();
      if (!prompt) return json(res, 400, { ok: false, error: '请输入想要生成的美食摄影画面描述' });
      if (prompt.length > 300) return json(res, 400, { ok: false, error: '画面描述请控制在 300 字以内' });
      const hits = checkText(prompt, 'generate-image');
      if (hits.length) {
        logBlocked({ ctx: 'AI生图合规拦截', hits: hits.map((h) => ({ word: h.word, category: h.category })) });
        return json(res, 422, { ok: false, error: 'COMPLIANCE_BLOCKED', message: `命中 ${hits.length} 处违禁表述`, hits });
      }
      const style = String(body.style || 'editorial-food').slice(0, 48);
      const aspect = ['3:4', '1:1', '4:3', '16:9'].includes(body.aspect) ? body.aspect : '3:4';
      const aiRes = await callImageAI('20', { prompt, style, aspect });
      let ref = '';
      let imageUrl = '';
      let provider = 'local-art-pack';
      let model = 'art-pack-curated';
      let cached = false;
      let fallbackUsed = false;
      if (aiRes.ok && aiRes.buffer) {
        const meta = saveGeneratedImage(aiRes.buffer, aiRes.mime, prompt);
        ref = meta.ref;
        imageUrl = `./api/generated/${meta.filename}`;
        provider = aiRes.provider || 'minimax';
        model = aiRes.model || 'image-01';
        cached = Boolean(aiRes.cached);
      } else {
        const fb = pickFallbackArt(prompt);
        ref = `art:${fb.id}`;
        imageUrl = `./art/${fb.file}`;
        fallbackUsed = true;
      }
      let copyRec = null;
      if (body.apply !== false) {
        const copy = loadCopy();
        copy.visualTheme = { ...(copy.visualTheme || {}), heroArt: ref };
        copyRec = saveCopy(copy);
      }
      return json(res, 200, {
        ok: true,
        ref,
        imageUrl,
        provider,
        model,
        cached,
        fallback_used: fallbackUsed,
        aigcLabel: AI_LABEL,
        latency_ms: aiRes.latencyMs || 0,
        rev: copyRec?.rev,
        copy: copyRec?.copy,
      });
    }

    // ---------- AI 自由创意定制海报与图文 ----------
    if (m === 'POST' && path === '/api/ai/generate-campaign') {
      const body = await readBody(req);
      try {
        const rev=loadMeta().rev;
        const stale=()=>json(res,409,{ok:false,error:'菜单或文案已更新，请保留原稿并重新预览。'});
        if(body.expectedRev!=null&&body.expectedRev!==rev)return stale();
        const result=await generateCampaign({...body,dryRun:true},{currentCopy:loadCopy()});
        if(loadMeta().rev!==rev)return stale();
        result.rev=rev;
        // 兼容旧版一键生成。编辑器先预览，再由店主按版本确认保存。
        if(!body.dryRun)Object.assign(result,saveCopy(result.copy,null,rev),{previewOnly:false});
        return json(res, 200, { ...result, layoutLabels: LAYOUT_LABELS });
      } catch (e) {
        return handleError(res, e, 'AI 创意海报生成');
      }
    }

    // ---------- AI 广告法合规审核与一键改写裁决 ----------
    if (m === 'POST' && path === '/api/ai/judge') {
      const body = await readBody(req);
      const verdict = await judgeCopy(body, { store: judgeStore });
      return json(res, 200, verdict);
    }
    let ovMatch;
    if (m === 'POST' && (path === '/api/ai/judge/override' || (ovMatch = /^\/api\/ai\/judgements\/([^/]+)\/override$/.exec(path)))) {
      const body = await readBody(req);
      const id = ovMatch ? ovMatch[1] : String(body.id || body.judgementId || '').trim();
      if (!id) return json(res, 400, { ok: false, error: '请提供待覆写的裁决记录 id' });
      const result = judgeStore.override(id, {
        decision: body.decision,
        reason: body.reason || body.note,
        operator: body.operator || body.by,
        adoptedCopy: body.adopted_copy || body.adoptedCopy || '',
      });
      return json(res, 200, { ok: true, ...result });
    }
    if (m === 'GET' && path === '/api/ai/judgements') {
      const limit = Number(url.searchParams.get('limit') || 30);
      return json(res, 200, {
        ok: true,
        aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
        total: judgeStore.count(),
        items: judgeStore.list(limit),
      });
    }

    if (m === 'GET' && path === '/api/assets') {
      return json(res, 200, {
        ok: true, aiLabel: AI_LABEL, original: ORIGINAL_DECLARATION,
        assets: ASSETS.map((a) => {
          const sp = a.kind === 'poster' ? SPECS.A2 : a.kind === 'menu' ? SPECS.A3 : SPECS.XHS;
          return { id: a.id, name: a.name, kind: a.kind, file: a.file, spec: { ...sp, width: sp.trimW + 2 * sp.bleed, height: sp.trimH + 2 * sp.bleed }, svg: `/api/assets/${a.id}.svg`, pdf: `/api/assets/${a.id}.pdf` };
        }),
      });
    }
    let mm;
    if (m === 'GET' && (mm = /^\/api\/assets\/([\w-]+)\.(svg|pdf)$/.exec(path))) {
      const a = assetById(mm[1]);
      if (!a) return json(res, 404, { ok: false, error: '未知图片' });
      const copy = loadCopy();
      const h = url.searchParams.get('download') ? dl(`${a.file}.${mm[2]}`) : {};
      if (mm[2] === 'svg') return send(res, 200, svgFor(a.id, copy), MIME['.svg'], h);
      return send(res, 200, pdfFor(a.id, copy), MIME['.pdf'], h);
    }
    if (m === 'GET' && path === '/api/xhs/bundle.pdf') return send(res, 200, xhsBundlePdf(loadCopy()), MIME['.pdf'], url.searchParams.get('download') ? dl('小红书图文-6张合集.pdf') : {});
    if (m === 'GET' && path === '/api/xhs/post') {
      const c = loadCopy();
      return json(res, 200, { ok: true, ...c.xhs.post, text: xhsPostText(c), hits: checkText(xhsPostText(c)) });
    }
    if (m === 'GET' && path === '/api/menu') {
      const c = loadCopy();
      return json(res, 200, { ok: true, sections: c.menu.sections, combos: c.menu.combos.map((cb) => comboDetail(c, cb)), notes: c.menu.notes });
    }
    if (m === 'GET' && path === '/api/copy') return json(res, 200, { ok: true, copy: loadCopy(), meta: loadMeta() });
    if (m === 'GET' && path === '/api/copy/default') return json(res, 200, { ok: true, copy: DEFAULT_COPY });
    if ((m === 'PUT' || m === 'PATCH') && path === '/api/copy') {
      const body = await readBody(req);
      const current = loadMeta(true), id = String(req.headers['idempotency-key'] || '');
      const key = id && digest(id);
      const fingerprint = key && digest(m+JSON.stringify(body));
      if (key && current.write?.key===key) {
        if(current.write.fingerprint!==fingerprint) return json(res,409,{ok:false,error:'本次保存内容已变化，请重新检查'});
        return json(res,200,{ok:true,rev:current.rev,updatedAt:current.updatedAt,copy:loadCopy(),replayed:true});
      }
      if(body.expectedRev!=null && body.expectedRev!==current.rev) return json(res,409,{ok:false,error:'已有新版本。请先保留改动，刷新后核对再保存。'});
      const next = m === 'PUT' ? (body.copy || body) : mergePatch(loadCopy(), body.patch || body);
      try { const rec = saveCopy(next, key ? {key, fingerprint} : null,current.rev); return json(res, 200, { ok: true, rev: rec.rev, updatedAt: rec.updatedAt, copy: rec.copy }); }
      catch (e) { return handleError(res, e, `保存文案（${m}）`); }
    }
    if (m === 'POST' && path === '/api/copy/reset') { const rec = resetCopy(); return json(res, 200, { ok: true, rev: rec.rev, copy: rec.copy }); }
    if (m === 'POST' && path === '/api/preview') {
      // 现场改字实时预览：不落盘，命中违禁词同样 422
      const body = await readBody(req);
      const a = assetById(body.id);
      if (!a) return json(res, 404, { ok: false, error: '未知图片' });
      const c = mergePatch(loadCopy(), body.patch || {});
      try { assertCopy(c,loadCopy()); return send(res, 200, svgFor(a.id, c), MIME['.svg']); }
      catch (e) { return handleError(res, e, `实时预览 ${a.id}`); }
    }
    if (m === 'POST' && path === '/api/compliance/check') {
      const body = await readBody(req);
      const hits = body.data !== undefined ? checkDeep(body.data) : checkText(body.text ?? '', 'text');
      const live=loadCopy(),menu=copyMenu(live);
      const inspect=(value,where)=>{
        if(typeof value==='string'){
          hits.push(...storeClaims(value,menu,live.store).hits.map(h=>({...h,where})));
        }else if(value&&typeof value==='object'){
          for(const [key,child] of Object.entries(value))inspect(child,where+'.'+key);
        }
      };
      inspect(body.data??body.text,'text');
      if (hits.length) { logBlocked({ ctx: '文案自检', hits: hits.map((h) => ({ word: h.word, category: h.category })) }); return json(res, 422, { ok: false, error: 'COMPLIANCE_BLOCKED', message: `有 ${hits.length} 处表述或门店资料需要核实`, hits }); }
      return json(res, 200, { ok: true, hits: [] });
    }
    if (m === 'GET' && path === '/api/compliance/rules') return json(res, 200, { ok: true, rules: RULES.map((r) => ({ category: r.category, law: r.law, words: r.words, patterns: (r.patterns || []).map((p) => p.label) })) });
    if (m === 'GET' && path === '/api/compliance/blocked') return json(res, 200, { ok: true, items: readBlocked(30) });
    if (m === 'GET' && path === '/api/audit') return json(res, 200, { ok: true, ...auditAll(loadCopy()) });
    if (m === 'POST' && path === '/api/export') {
      try { const man = exportAll(loadCopy()); return json(res, 200, { ok: true, manifest: man }); }
      catch (e) { return handleError(res, e, '导出'); }
    }
    if (m === 'GET' && path === '/api/deliverables') return json(res, 200, { ok: true, manifest: readManifest(), files: listFiles(deliverablesDir()) });
    return json(res, 404, { ok: false, error: '未找到：' + path });
  } catch (e) {
    return handleError(res, e, req.url || '');
  }
}

export function start(port = Number(process.env.PORT || 8820), host = process.env.HOST || '0.0.0.0') {
  const server = createServer((req, res) => { handle(req, res); });
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}

const isEntry = (() => {
  if (!process.argv[1]) return false;
  try { return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]); }
  catch { return fileURLToPath(import.meta.url) === process.argv[1]; }
})();

if (isEntry) {
  const server = await start();
  const { port } = server.address();
  const ips = getLanIps();
  const lanHint = ips[0] ? ` · 手机扫码预览：http://${ips[0]}:${port}/?view=preview` : '';
  console.log(`陶仙居门店海报与图文 已启动：http://localhost:${port}${lanHint}  （fonts: ${fontInfo().mode}, aiSocket: ${Boolean(process.env.SAIG_AI_SOCKET)}）`);
}
