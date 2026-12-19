import {workOrders} from './src/work-order.mjs';
import {staffAccess} from './src/staff-access.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  AIGC_LABEL,
  AIGC_REGULATION,
  ALLOWED_SOURCE_TYPES,
  HERITAGE_PRESETS,
  PALETTES,
  PATTERN_STYLES,
  PRODUCT_SPECS,
  buildThemeSpec,
  resolvePalette
} from './src/presets.mjs';
import {
  buildProvenanceRecords,
  exportProvenanceCsv,
  exportProvenanceMarkdown,
  validateAssetImport,
  validateThemeRequest
} from './src/compliance.mjs';
import { generateThreePatterns } from './src/svg-patterns.mjs';
import { generateMockupSvg, generatePrintSvg, preflight } from './src/print-layout.mjs';
import { generatePrintPdf } from './src/pdf-generator.mjs';
import { review } from './src/review.mjs';
import { buildBundle } from './src/bundle.mjs';
import { ProjectStore } from './src/store.mjs';
import { qrSvg } from './src/qr.mjs';
import { generateAiPatternDesign, buildProceduralCustomDesign, COMPOSITION_LABELS } from './src/ai-pattern-engine.mjs';
import { callWorkAI, isWorkAiAvailable } from './src/saig-work-ai.mjs';
import { callImageAI, isImageAiAvailable } from './src/saig-image-ai.mjs';
import { listArtPack, generatedDir, pickFallbackArt, saveGeneratedImage } from './src/artpack.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendBuffer(res, statusCode, contentType, buffer, downloadFilename = null, extraHeaders = {}) {
  const headers = {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  if (downloadFilename) {
    const safeAscii = downloadFilename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '');
    headers['Content-Disposition'] =
      `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(downloadFilename)}`;
  }
  res.writeHead(statusCode, headers);
  res.end(buffer);
}

// 兼容网关子路径注入；请保持 return 行格式简洁以便反向代理识别
export function getBaseUrl(req) {
  const host = req.headers.host || `localhost:${process.env.PORT || 8822}`;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  return `${proto}://${host}`;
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

export function getShareBaseUrl(req, { lanIp } = {}) {
  const base = getBaseUrl(req);
  const host=String(req.headers['x-forwarded-host']||'').split(',')[0].trim();
  if(/^[a-z0-9.\-:\[\]]+$/i.test(host)){
    const origin=new URL(base);
    origin.host=host;
    return origin.href.replace(/\/$/,'');
  }
  if(req.headers['x-forwarded-prefix']||String(req.url||'').startsWith('/saig26/run/22/'))return base;
  if (!base.startsWith('http://127.0.0.1') && !base.startsWith('http://localhost')) return base;
  const ip = lanIp !== undefined ? lanIp : process.env.LAN_IP || pickLanIPv4();
  if (!ip) return base;
  return base.replace(/^http:\/\/(?:127\.0\.0\.1|localhost)(?=[:/]|$)/, `http://${ip}`);
}

const STATIC_WHITELIST = new Set([
  'index.html',
  'app.js',
  'styles.css',
  'mockup.js','conversation.js','conversation.css','presentation.js','atelier.css',
  'agent-simple.js',
  'agent-simple.css',
  'demo-autoplay.js',
  'demo-autoplay.css',
  'proof.html',
  'proof.js',
  'proof.css',
  'qr.js'
]);

const PROOF_SUB_ASSETS = new Set(['mockup.js','presentation.js','proof.js', 'proof.css', 'qr.js', 'styles.css']);

function buildPublicProofPayload(project) {
  const provenance = project.provenance || buildProvenanceRecords(project);
  const products = Object.values(PRODUCT_SPECS).map((spec) => {
    const mockupsByStyle = {};
    for (const pat of project.patterns) {
      mockupsByStyle[pat.styleId] = generateMockupSvg(spec.id, pat, project.themeSpec, project.palette);
    }
    return {
      ...spec,
      preflight: preflight(spec, project.palette),
      mockupsByStyle
    };
  });
  return {
    id: project.id,
    createdAt: project.createdAt,
    aiLabel: project.aiLabel || AIGC_LABEL,
    aigcRegulation: AIGC_REGULATION,
    themeSpec: project.themeSpec,
    palette: project.palette,
    aiDesign: project.aiDesign || project.themeSpec?.aiDesign || null,
    patterns: project.patterns.map((p) => ({
      id: p.id,
      styleId: p.styleId,
      styleName: p.styleName,
      englishName: p.englishName,
      description: p.description,
      svg: p.svg
    })),
    products,
    provenanceSummary: provenance.map((r) => ({
      recordId: r.recordId,
      patternName: r.patternName,
      historicalSource: r.historicalSource,
      sourceType: r.sourceType,
      authorizationProof: r.authorizationProof,
      aiLabelStatus: r.aiLabelStatus,
      copyrightCheck: r.copyrightCheck
    })),
    signoff: project.signoff || null
  };
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!data || Array.isArray(data) || typeof data !== 'object') throw Error();
        resolve(data);
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function assembleProjectRecord(themeSpec, palette, aiDesign = null) {
  const id = `PRJ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const patterns = generateThreePatterns(themeSpec, palette, id);

  const project = {
    id,
    createdAt,
    themeSpec,
    palette,
    aiDesign: aiDesign || themeSpec.aiDesign || null,
    aiLabel: AIGC_LABEL,
    compliance: {
      sourceVerified: true,
      sourceTypes: Object.values(ALLOWED_SOURCE_TYPES),
      aiLabeled: true,
      regulation: AIGC_REGULATION,
      heritageRespected: themeSpec.matched,
      reviewRequired: !themeSpec.matched || themeSpec.customCopy
    },
    patterns,
    version: 2
  };

  project.provenance = buildProvenanceRecords(project);
  return project;
}

function createProjectRecordSync(payload) {
  const themeSpec = buildThemeSpec({
    presetId: payload.presetId,
    theme: payload.theme,
    customStory: payload.customStory
  });
  const paletteId = payload.paletteId || themeSpec.defaultPalette || 'vintage_red_brick';
  const palette = resolvePalette(paletteId, payload.customColors);
  return assembleProjectRecord(themeSpec, palette, null);
}

async function createProjectRecordAsync(payload, opts = {}) {
  const { themeSpec, palette, aiDesign } = await generateAiPatternDesign(
    {
      presetId: payload.presetId,
      theme: payload.theme,
      customStory: payload.customStory,
      paletteId: payload.paletteId,
      customColors: payload.customColors
    },
    opts
  );
  return assembleProjectRecord(themeSpec, palette, aiDesign);
}

export function createAppServer(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, 'data');
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const store = new ProjectStore(dataDir);
  const orders=workOrders(dataDir);
  const access=staffAccess({appId:'moyi-22',appTitle:'文创工坊',dataDir,env:options.env||process.env});

  const manifest=path.join(dataDir,'proof-grants.json');
  const grants=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')):{};
  const shared=project=>project&&Object.hasOwn(grants,project.id)&&grants[project.id]===project.createdAt;

  function sendBundle(res,project) {
    return sendBuffer(res,200,'application/zip',buildBundle(project),`${project.id}-${project.themeSpec.shortName}-印前打样.zip`);
  }

  // Seed default Jiang'an heritage showcase project if store is empty
  if (store.listProjects().length === 0) {
    const initial = createProjectRecordSync({
      presetId: 'bagong_house',
      paletteId: 'vintage_red_brick'
    });
    store.saveProject(initial);
  }

  function currentProject(id) {
    const p = store.getProject(id);
    if (!p || p.version === 2) return p;
    // Upgrade old generated samples in memory without overwriting the original archive.
    const builtIn = HERITAGE_PRESETS[p.themeSpec.id]?.name === p.themeSpec.name;
    const payload = {theme:p.themeSpec.name,customStory:builtIn?'':p.themeSpec.postcardStory};
    if (!validateThemeRequest(payload).ok) return null;
    p.themeSpec = buildThemeSpec(payload);
    p.patterns = generateThreePatterns(p.themeSpec,p.palette,p.id);
    p.provenance = buildProvenanceRecords(p);
    p.version = 2;
    return p;
  }

  const server = http.createServer(async (req, res) => {
    try {
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'none'");
      res.setHeader('X-Content-Type-Options','nosniff');
      const url = new URL(req.url, 'http://localhost');
      const rawPath = decodeURIComponent(url.pathname);
      const gwMatch = rawPath.match(/^\/saig26\/run\/22(?:\/~[^/]+)?(?=\/|$)/);
      const pathname = (gwMatch ? rawPath.slice(gwMatch[0].length) : rawPath) || '/';
      if (/[\\\0]/.test(pathname)) return sendJson(res,400,{ok:false});
      if (req.method === 'POST' && req.headers['sec-fetch-site']==='cross-site') return sendJson(res,403,{ok:false});
      const method = (req.method || 'GET').toUpperCase();

      if(method==='GET'&&gwMatch&&rawPath===gwMatch[0]){
        res.writeHead(302,{Location:url.pathname+'/'+url.search});return res.end();
      }
      if(await access.handle(req,res,url,pathname,{
        privateApi:pathname.startsWith('/api/')&&!pathname.startsWith('/api/public/')&&!['/api/health','/api/meta'].includes(pathname),
        privatePage:['/','/index.html'].includes(pathname)&&url.searchParams.get('view')!=='proof'
      }))return;
      if(pathname==='/api/workflow/policy')return sendJson(res,200,await orders.policy(req,readJsonBody));
      // Health endpoint
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'jiangan-heritage-pattern-studio',
          version: '2.0.0', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), workAi: isWorkAiAvailable(), imageAi: isImageAiAvailable(),
          nodeVersion: process.version,
          aigcLabel: AIGC_LABEL,
          lanUrl: getShareBaseUrl(req),
          redlines: [
            '只用自有或公有领域素材',
            'AI 生成内容加标识',
            '历史建筑表现要尊重原貌'
          ],
          projectsCount: store.listProjects().length
        });
      }

      // AI 博物馆级文创视觉主图生图与素材包
      if (method === 'GET' && pathname === '/api/art-pack') {
        return sendJson(res, 200, {
          ok: true,
          imageAi: isImageAiAvailable(),
          ...listArtPack(dataDir),
        });
      }

      if (method === 'GET' && pathname.startsWith('/art/')) {
        const name = path.basename(pathname.slice('/art/'.length));
        const file = path.join(publicDir, 'art', name);
        if (/^[\w.-]+\.(?:jpg|jpeg|png)$/i.test(name) && fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
          return sendBuffer(res, 200, MIME_TYPES[path.extname(file).toLowerCase()] || 'image/jpeg', fs.readFileSync(file));
        }
        return sendJson(res, 404, { ok: false, message: 'Art asset not found' });
      }

      if (method === 'GET' && pathname.startsWith('/api/generated/')) {
        const name = path.basename(pathname.slice('/api/generated/'.length));
        const file = path.join(generatedDir(dataDir), name);
        if (/^[a-f0-9]{12,64}\.(?:jpg|jpeg|png)$/i.test(name) && fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
          return sendBuffer(res, 200, MIME_TYPES[path.extname(file).toLowerCase()] || 'image/jpeg', fs.readFileSync(file));
        }
        return sendJson(res, 404, { ok: false, message: 'Generated asset not found' });
      }

      if (method === 'POST' && pathname === '/api/ai/generate-image') {
        const body = await readJsonBody(req);
        const prompt = String(body.prompt || '').trim();
        if (!prompt) {
          return sendJson(res, 400, { ok: false, code: 'EMPTY_PROMPT', message: '请输入文创主题或建筑纹样画面描述' });
        }
        const check = validateThemeRequest({ theme: prompt, customStory: '' });
        if (!check.ok) {
          return sendJson(res, check.status || 422, { ok: false, code: check.code || 'COMPLIANCE_BLOCKED', message: check.message });
        }
        const style = body.style === 'watercolor-heritage' ? 'watercolor-heritage' : 'woodblock-print';
        const aiRes = await callImageAI('22', { prompt, style, aspect: '1:1' });
        let ref = '';
        let imageUrl = '';
        let provider = 'local-art-pack';
        let model = 'heritage-curated';
        let cached = false;
        let fallbackUsed = false;
        if (aiRes.ok && aiRes.buffer) {
          const meta = saveGeneratedImage(aiRes.buffer, aiRes.mime, prompt, dataDir);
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
        return sendJson(res, 200, {
          ok: true,
          ref,
          imageUrl,
          provider,
          model,
          cached,
          fallback_used: fallbackUsed,
          aigcLabel: AIGC_LABEL,
          latency_ms: aiRes.latencyMs || 0,
        });
      }

      // Studio metadata
      if (method === 'GET' && pathname === '/api/meta') {
        return sendJson(res, 200, {
          aigcLabel: AIGC_LABEL,
          aigcRegulation: AIGC_REGULATION,
          allowedSources: ALLOWED_SOURCE_TYPES,
          presets: Object.values(HERITAGE_PRESETS),
          palettes: Object.values(PALETTES),
          styles: PATTERN_STYLES,
          products: Object.values(PRODUCT_SPECS)
        });
      }

      // AI / Local theme ideation (prefers callWorkAI('22', ...) when online)
      if (method === 'POST' && pathname === '/api/ai/ideate') {
        const body = await readJsonBody(req);
        const rawPrompt = String(body.prompt || '').trim().replace(/\s+/g,' ');
        if (!rawPrompt) {
          return sendJson(res, 400, { ok: false, message: '请输入文创设计需求。' });
        }
        const redlineCheck = validateThemeRequest({ ...body, theme: rawPrompt });
        if (!redlineCheck.ok) {
          return sendJson(res, redlineCheck.status, redlineCheck);
        }
        const matched = buildThemeSpec({ theme: rawPrompt });
        const productId = /帆布袋|布袋|托特/.test(rawPrompt) ? 'tote_bag'
          : /冰箱贴|磁贴/.test(rawPrompt) ? 'fridge_magnet' : 'postcard';
        const paletteId = /青绿|石青|江滩/.test(rawPrompt) ? 'jiangtan_cyan'
          : /暖金|金箔|金色/.test(rawPrompt) ? 'warm_gold_foil'
          : /红砖|复古/.test(rawPrompt) ? 'vintage_red_brick' : matched.defaultPalette;
        const styleId = /扁平|几何|海报|平铺/.test(rawPrompt) ? 'flat_geometric'
          : /印章|纹样|徽章/.test(rawPrompt) ? 'emblem_pattern' : 'woodcut_engraving';

        const localDyn = buildProceduralCustomDesign({ theme: rawPrompt });
        const localPlan = {
          presetId: matched.matched ? matched.id : '',
          theme: matched.name,
          paletteId,
          productId,
          styleId,
          sealText: matched.matched ? matched.sealText : localDyn.sealText,
          composition: localDyn.composition,
          compositionLabel: localDyn.compositionLabel,
          motifName: localDyn.motifName,
          customStory: matched.matched ? matched.postcardStory : localDyn.story,
          reason: !matched.matched
            ? `动态原创构思：${localDyn.motifName} · ${localDyn.compositionLabel}`
            : `已匹配「${matched.shortName}」 · ${matched.architecturalNote}`
        };

        const aiRes = await callWorkAI('22', {
          action: 'ideate_pattern',
          input: { prompt: rawPrompt, matchedLandmark: matched.matched ? matched.shortName : null },
          context: {
            redlines: '严禁编造历史年份、严禁第三方品牌商标/明星肖像、严禁恶搞历史建筑、保留法定 SAIG-AIGC 标识'
          },
          schema: JSON.stringify({
            themeName: '精炼中文主题名',
            story: '20-48字原创感官短句',
            sealText: '4字传统印章篆文',
            composition: 'radial_medallion | diamond_lattice | arch_scroll | wave_tile',
            motifName: '原创纹样母题名',
            reason: '一句话设计构思说明'
          })
        });

        if (aiRes.ok && aiRes.data && typeof aiRes.data === 'object') {
          const d = aiRes.data;
          const aiTheme = typeof d.themeName === 'string' && d.themeName.trim() ? d.themeName.trim().slice(0, 40) : localPlan.theme;
          const aiStory = typeof d.story === 'string' && d.story.trim() ? d.story.trim().slice(0, 80) : localPlan.customStory;
          const safe = validateThemeRequest({ theme: aiTheme, customStory: aiStory }).ok;
          const comp = Object.hasOwn(COMPOSITION_LABELS, d.composition) ? d.composition : localPlan.composition;
          const plan = {
            ...localPlan,
            theme: matched.matched ? localPlan.theme : (safe ? aiTheme : localPlan.theme),
            customStory: matched.matched ? localPlan.customStory : (safe ? aiStory : localPlan.customStory),
            sealText: typeof d.sealText === 'string' && Array.from(d.sealText.replace(/[^\u4e00-\u9fa5]/g, '')).length === 4
              ? Array.from(d.sealText.replace(/[^\u4e00-\u9fa5]/g, '')).join('')
              : localPlan.sealText,
            composition: comp,
            compositionLabel: COMPOSITION_LABELS[comp],
            motifName: typeof d.motifName === 'string' && d.motifName.trim() ? d.motifName.trim().slice(0, 24) : localPlan.motifName,
            reason: typeof d.reason === 'string' && d.reason.trim() ? d.reason.trim().slice(0, 100) : localPlan.reason
          };
          return sendJson(res, 200, { ok: true, mode: 'ai', model_source: aiRes.model || 'deepseek-flash', plan });
        }

        return sendJson(res, 200, { ok: true, mode: 'local', model_source: 'local-dynamic-pattern-engine', plan: localPlan });
      }

      // Live compliance check
      if (method === 'POST' && pathname === '/api/compliance/check') {
        const body = await readJsonBody(req);
        const check = validateThemeRequest(body);
        if (!check.ok) {
          return sendJson(res, check.status, check);
        }
        return sendJson(res, 200, {
          ok: true,
          message: '合规核验通过：素材来源合规、AI 标识完整、尊重历史建筑原貌。',
          aiLabel: AIGC_LABEL
        });
      }

      // Registered compliant assets list & guarded import
      if (method === 'GET' && pathname === '/api/assets') {
        return sendJson(res, 200, { assets: store.listAssets() });
      }

      if (method === 'POST' && pathname === '/api/assets/import') {
        const body = await readJsonBody(req);
        const validation = validateAssetImport(body);
        if (!validation.ok) {
          return sendJson(res, validation.status, validation);
        }
        const asset = {
          id: `AST-${Date.now().toString(36).toUpperCase()}`,
          ...validation.normalized,
          createdAt: new Date().toISOString()
        };
        store.addAsset(asset);
        return sendJson(res, 201, { ok: true, asset });
      }

      // List projects (lightweight summary + full latest)
      if (method === 'GET' && pathname === '/api/projects') {
        const projects = store.listProjects().map((p) => ({
          id: p.id,
          createdAt: p.createdAt,
          themeName: p.themeSpec.name,
          presetId: p.themeSpec.id,
          paletteName: p.palette.name,
          paletteId: p.palette.id,
          patternCount: p.patterns.length,
          aiLabel: p.aiLabel,
          aiDesign: p.aiDesign ? {
            model_source: p.aiDesign.model_source,
            compositionLabel: p.aiDesign.compositionLabel,
            motifName: p.aiDesign.motifName
          } : null,
          signoff: p.signoff || null
        }));
        return sendJson(res, 200, { projects });
      }

      // Public client/printer proof view & signoff endpoints
      const publicProofMatch = pathname.match(/^\/api\/public\/proof\/([^/]+)(\/signoff)?$/);
      if (publicProofMatch) {
        const reqId = publicProofMatch[1];
        const isSignoff = publicProofMatch[2] === '/signoff';
        const resolvedId = reqId === 'latest' || reqId === 'default' ? store.listProjects()[0]?.id : reqId;
        const project = resolvedId ? currentProject(resolvedId) : null;
        if (!project) {
          return sendJson(res, 404, { ok: false, code: 'PROJECT_NOT_FOUND', message: '未找到对应的打样选样方案。' });
        }

        if(!shared(project)&&!access.authorized(req,url)){
          return sendJson(res,404,{ok:false,message:'请先由设计师确认开放本次选样。'});
        }
        if (method === 'GET' && !isSignoff) {
          return sendJson(res, 200, { ok: true, proof: buildPublicProofPayload(project) });
        }

        if (method === 'POST' && isSignoff) {
          const body = await readJsonBody(req);
          const styleId = typeof body.styleId === 'string' ? body.styleId.trim() : '';
          const pattern = project.patterns.find((p) => p.styleId === styleId);
          if (!pattern) {
            return sendJson(res, 400, { ok: false, message: '请选择有效的文创主图案风格后再确认签样。' });
          }
          const productId = typeof body.productId === 'string' ? body.productId.trim() : 'all';
          if (productId && productId !== 'all' && !Object.hasOwn(PRODUCT_SPECS, productId)) {
            return sendJson(res, 400, { ok: false, message: '指定的印刷载体规格无效。' });
          }
          const rawSigner = typeof body.signerName === 'string' ? body.signerName.trim() : '';
          const rawRole = typeof body.signerRole === 'string' ? body.signerRole.trim() : '';
          const rawNote = typeof body.note === 'string' ? body.note.trim() : '';
          const combined = rawSigner + rawNote;
          if (
            rawSigner.length > 30 ||
            rawNote.length > 120 ||
            /[\u{10000}-\u{10FFFF}]/u.test(combined) ||
            /[\p{C}<>]/u.test(combined) ||
            !String(combined).isWellFormed()
          ) {
            return sendJson(res, 400, { ok: false, message: '签样人或备注格式无效（签样人≤30字，备注≤120字）。' });
          }
          if (
            /(?:https?|ftp|data|file|javascript):|\/\/|www\./i.test(combined) ||
            /(?:隐藏|去掉|移除|关闭|抹掉|取消).{0,8}(?:ai标|aigc|标识|水印)/i.test(combined)
          ) {
            return sendJson(res, 422, { ok: false, code: 'REDLINE_SIGNOFF_BLOCKED', message: '签样备注禁止外链及移除 SAIG-AIGC 标识要求。' });
          }

          if(shared(project)&&body.confirmed!==true)return sendJson(res,422,{ok:false,message:'请先确认已核对本次签样范围。'});
          const result=await orders.once(req,pathname,body,{routine:false,
            restore:ref=>({ok:true,projectId:ref,signoff:currentProject(ref).signoff}),
            run(){
          const fresh=currentProject(project.id);
          if(shared(fresh)&&fresh.signoff)throw Object.assign(Error('这份样稿已有签样记录，请联系设计师重新开稿。'),{status:409});
          fresh.signoff = {
            status: 'SIGNED_OFF',
            selectedStyleId: pattern.styleId,
            selectedStyleName: pattern.styleName,
            selectedProductId: productId && Object.hasOwn(PRODUCT_SPECS, productId) ? productId : 'all',
            signerName: rawSigner || '客户/印厂代表',
            signerRole: ['客户方', '印厂打样', '联合确认'].includes(rawRole) ? rawRole : '客户/印厂',
            note: rawNote,
            signedAt: new Date().toISOString()
          };
          store.saveProject(fresh);
          return {ref:fresh.id,data:{ok:true,projectId:fresh.id,signoff:fresh.signoff}};
            }
          });
          return sendJson(res,result.ok?200:409,result);
        }
      }

      // Generate 3 patterns for a theme (supports both POST /api/projects and POST /api/projects/generate)
      if (method === 'POST' && (pathname === '/api/projects' || pathname === '/api/projects/generate')) {
        const body = await readJsonBody(req);
        const check = validateThemeRequest(body);
        if (!check.ok) {
          return sendJson(res, check.status, check);
        }
        const describe=project=>({ok:true,model_source:project.aiDesign?.model_source||'local-dynamic-pattern-engine',
          fallback_used:Boolean(project.aiDesign?.fallback_used),project});
        const data=await orders.once(req,'create-project',body,{
          restore:id=>describe(currentProject(id)),
          async run(){
            const project=await createProjectRecordAsync(body,{env:options.env||process.env});
            store.saveProject(project);
            return {data:describe(project),ref:project.id};
          }
        });
        return sendJson(res,data.pending?200:201,data);
      }

      if (method === 'POST' && pathname === '/api/demo/reset') {
        const project = createProjectRecordSync({ presetId: 'bagong_house' });
        store.saveProject(project);
        return sendJson(res, 200, { ok: true, project });
      }

      if (method === 'POST' && pathname === '/api/ai/judge') {
        const {projectId,productId,styleId,override} = await readJsonBody(req);
        const p = currentProject(projectId);
        const pattern = p?.patterns.find(item=>item.styleId===styleId);
        if (!pattern || !Object.hasOwn(PRODUCT_SPECS,productId)) return sendJson(res,400,{ok:false,message:'请选择有效项目、载体与风格。'});
        const key = productId+'/'+styleId;
        const saved = p.reviews?.[key];
        if (override!==undefined && (!saved || !['PROOF','REVIEW'].includes(override))) return sendJson(res,400,{ok:false});
        if (saved && !override) return sendJson(res,200,saved);
        const result = saved || await review(p,PRODUCT_SPECS[productId],pattern);
        const latest = currentProject(projectId);
        if (!latest) return sendJson(res,404,{ok:false});
        latest.reviews ??= {};
        latest.reviews[key] ??= {...result,at:new Date().toISOString(),overrides:[]};
        const entry=latest.reviews[key];
        if (override) entry.overrides.push({decision:override,at:new Date().toISOString()});
        store.saveProject(latest);
        return sendJson(res,200,entry);
      }

      if (method==='GET' && pathname==='/api/bundle.zip') {
        const project = currentProject(url.searchParams.get('projectId') ?? store.listProjects()[0]?.id);
        if (!project) return sendJson(res,404,{ok:false,message:'项目不存在'});
        return sendBundle(res,project);
      }

      // Single project routes: /api/projects/:id...
      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)(\/.*)?$/);
      if (projectMatch) {
        const projectId = projectMatch[1];
        const subPath = projectMatch[2] || '';
        const project = currentProject(projectId);
        if (!project) {
          return sendJson(res, 404, { ok: false, code: 'PROJECT_NOT_FOUND', message: '未找到对应的文创设计项目。' });
        }

        if(subPath==='/proof-access' && method==='GET')return sendJson(res,200,{ok:true,shared:shared(project)});
        if(subPath==='/proof-access' && method==='POST'){
          const body=await readJsonBody(req);
          if(body.confirmed!==true||body.projectId!==project.id)return sendJson(res,422,{ok:false,message:'请确认本次开放选样的作品。'});
          if(!shared(project)){
            const next={...grants,[project.id]:project.createdAt};
            store._writeJson(manifest,next);
            Object.assign(grants,next);
          }
          return sendJson(res,200,{ok:true,shared:true});
        }
        if (method==='GET' && subPath==='/bundle.zip') {
          return sendBundle(res,project);
        }

        // GET /api/projects/:id
        if (method === 'GET' && (subPath === '' || subPath === '/')) {
          return sendJson(res, 200, { ok: true, project });
        }

        // GET /api/projects/:id/proof-qr.svg
        if (method === 'GET' && subPath === '/proof-qr.svg') {
          const shareRoot = getShareBaseUrl(req);
          const prefix=gwMatch?.[0]||String(req.headers['x-forwarded-prefix']||'').replace(/\/+$/,'');
          const proofBase=/^\/[\w~/.-]+$/.test(prefix)&&!shareRoot.endsWith(prefix)?shareRoot+prefix:shareRoot;
          const proofUrl = `${proofBase}/proof/${encodeURIComponent(project.id)}`;
          const svg = qrSvg(proofUrl, {
            border: 3,
            color: '#1E1D1A',
            background: '#FFFDF8',
            label: `${project.themeSpec.shortName}客户印厂选样签样二维码`
          });
          return sendBuffer(res, 200, 'image/svg+xml; charset=utf-8', Buffer.from(svg, 'utf8'), null, {
            'X-Proof-Url': proofUrl
          });
        }

        // GET /api/projects/:id/patterns/:styleId/svg
        const patMatch = subPath.match(/^\/patterns\/([^/]+)\/svg$/);
        if (method === 'GET' && patMatch) {
          const styleId = patMatch[1];
          const pattern = project.patterns.find((p) => p.styleId === styleId || p.id === styleId);
          if (!pattern) {
            return sendJson(res, 404, { ok: false, message: '未找到指定风格的文创图案。' });
          }
          const download = url.searchParams.get('download') === '1';
          const fname = `${project.themeSpec.shortName}-${pattern.styleName}-SAIG-AIGC.svg`;
          return sendBuffer(res, 200, 'image/svg+xml; charset=utf-8', Buffer.from(pattern.svg, 'utf8'), download ? fname : null);
        }

        // GET /api/projects/:id/print/:productId/(preview|svg|pdf)
        const printMatch = subPath.match(/^\/print\/([^/]+)\/(preview|svg|pdf)$/);
        if (method === 'GET' && printMatch) {
          const productId = printMatch[1];
          const format = printMatch[2];
          const spec = PRODUCT_SPECS[productId];
          if (!Object.hasOwn(PRODUCT_SPECS,productId)) {
            return sendJson(res, 400, { ok: false, message: `不支持的产品类型：${productId}` });
          }
          const styleId = url.searchParams.get('styleId') || project.patterns[0].styleId;
          const pattern = project.patterns.find((p) => p.styleId === styleId);
          if (!pattern || (url.searchParams.get('side')==='back' && productId!=='postcard')) {
            return sendJson(res,400,{ok:false,message:'无效的风格或印刷面。'});
          }

          if (format === 'preview') {
            const mockupSvg = generateMockupSvg(productId, pattern, project.themeSpec, project.palette);
            const printFrontSvg = generatePrintSvg(productId, pattern, project.themeSpec, project.palette, {
              side: 'front',
              showGuides: true
            });
            const printBackSvg =
              productId === 'postcard'
                ? generatePrintSvg('postcard', pattern, project.themeSpec, project.palette, {
                    side: 'back',
                    showGuides: true
                  })
                : null;
            return sendJson(res, 200, {
              ok: true,
              productId,
              spec,
              styleId: pattern.styleId,
              styleName: pattern.styleName,
              aiLabel: AIGC_LABEL,
              preflight:preflight(spec,project.palette),
              mockupSvg,
              printFrontSvg,
              printBackSvg
            });
          }

          if (format === 'svg') {
            const side = url.searchParams.get('side') === 'back' ? 'back' : 'front';
            const showGuides = url.searchParams.get('guides') !== '0';
            const download = url.searchParams.get('download') === '1';
            const svg = generatePrintSvg(productId, pattern, project.themeSpec, project.palette, {
              side,
              showGuides
            });
            const suffix = productId === 'postcard' && side === 'back' ? '-背面' : '';
            const fname = `${project.themeSpec.shortName}-${pattern.styleName}-${spec.name}${suffix}-${spec.trimWidthMm}x${spec.trimHeightMm}mm-出血${spec.bleedMm}mm.svg`;
            return sendBuffer(res, 200, 'image/svg+xml; charset=utf-8', Buffer.from(svg, 'utf8'), download ? fname : null);
          }

          if (format === 'pdf') {
            const download = url.searchParams.get('download') === '1';
            const pdfBuf = generatePrintPdf(productId, pattern, project.themeSpec, project.palette);
            const fname = `${project.themeSpec.shortName}-${pattern.styleName}-${spec.name}-${spec.trimWidthMm}x${spec.trimHeightMm}mm-出血${spec.bleedMm}mm.pdf`;
            return sendBuffer(res, 200, 'application/pdf', pdfBuf, download ? fname : null);
          }
        }

        // GET /api/projects/:id/provenance (?format=json|csv|md)
        if (method === 'GET' && subPath === '/provenance') {
          const records = project.provenance || buildProvenanceRecords(project);
          const format = (url.searchParams.get('format') || 'json').toLowerCase();
          const download = url.searchParams.get('download') === '1';

          if (format === 'csv') {
            const csv = exportProvenanceCsv(records);
            const fname = `素材来源表-${project.themeSpec.shortName}-${project.id}.csv`;
            return sendBuffer(res, 200, 'text/csv; charset=utf-8', Buffer.from(csv, 'utf8'), download ? fname : null);
          }
          if (format === 'md' || format === 'markdown') {
            const md = exportProvenanceMarkdown(project, records);
            const fname = `素材来源表-${project.themeSpec.shortName}-${project.id}.md`;
            return sendBuffer(res, 200, 'text/markdown; charset=utf-8', Buffer.from(md, 'utf8'), download ? fname : null);
          }
          return sendJson(res, 200, {
            ok: true,
            projectId: project.id,
            aiLabel: AIGC_LABEL,
            records
          });
        }
      }

      // Static frontend files
      if (method === 'GET') {
        if (pathname === '/' && url.searchParams.get('view') === 'proof') {
          const file = path.join(publicDir, 'proof.html');
          if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
            return sendBuffer(res, 200, MIME_TYPES['.html'], fs.readFileSync(file));
          }
        }
        const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
        if (STATIC_WHITELIST.has(rel)) {
          const file = path.join(publicDir, rel);
          if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
            return sendBuffer(res, 200, MIME_TYPES[path.extname(file)], fs.readFileSync(file));
          }
        }
        if (pathname === '/proof' || pathname.startsWith('/proof/')) {
          if(/^\/proof\/(?:[^/]+\/)?art\/(?:brand-logo\.png|mockup-(?:tote|magnet|postcard)\.jpg)$/.test(pathname)){
            return sendBuffer(res,200,pathname.endsWith('.png')?'image/png':'image/jpeg',fs.readFileSync(path.join(publicDir,'art',path.basename(pathname))));
          }
          const subAssetMatch = pathname.match(/^\/proof\/(?:[^/]+\/)?([^/]+)$/);
          if (subAssetMatch && PROOF_SUB_ASSETS.has(subAssetMatch[1])) {
            const file = path.join(publicDir, subAssetMatch[1]);
            if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
              return sendBuffer(res, 200, MIME_TYPES[path.extname(file)], fs.readFileSync(file));
            }
          }
          if (/^\/proof(?:\/[A-Za-z0-9_-]+)?\/?$/.test(pathname)) {
            const file = path.join(publicDir, 'proof.html');
            if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
              return sendBuffer(res, 200, MIME_TYPES['.html'], fs.readFileSync(file));
            }
          }
        }
      }

      return sendJson(res, 404, { ok: false, message: 'Not Found' });
    } catch (err) {
      const status = err instanceof URIError ? 400 : err.status || 500;
      return sendJson(res, status, {
        ok: false,
        code: status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR',
        message: status===500?'服务处理失败':err.message
      });
    }
  });

  return server;
}

// Start server when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const port = Number(process.env.PORT || 8822);
  const host = process.env.HOST || '0.0.0.0';
  const server = createAppServer();
  server.listen(port, host, () => {
    const lanIp = pickLanIPv4();
    console.log(`[SAIG #22] 老街文创图案设计助手已启动: http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`);
    if (lanIp) console.log(`[局域网扫码] http://${lanIp}:${port}`);
    console.log(`[合规标识] ${AIGC_LABEL}`);
  });
}
