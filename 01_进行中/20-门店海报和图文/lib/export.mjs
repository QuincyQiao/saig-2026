// 一键导出：SVG + 可印刷 PDF + 小红书合集 PDF + 正文文案 + 清单 + 体检报告 → deliverables/
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ASSETS } from './designs.mjs';
import { svgFor, pdfFor, xhsBundlePdf, xhsPostText } from './render.mjs';
import { auditAll } from './audit.mjs';
import { assertCopy } from './copy.mjs';
import { fontInfo } from './fonts.mjs';
import { AI_LABEL, ORIGINAL_DECLARATION } from './aigc.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const deliverablesDir = () => process.env.DELIVERABLES_DIR || join(ROOT, 'deliverables');
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function exportAll(copy, outDir = deliverablesDir()) {
  assertCopy(copy);
  const audit = auditAll(copy);
  if (!audit.ok) {
    const e = new Error('合规体检未全部通过，已拒绝导出：' + audit.summary);
    e.status = 422; e.audit = audit;
    throw e;
  }
  const files = [];
  const put = (rel, buf, meta = {}) => {
    const p = join(outDir, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, buf);
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    files.push({ path: rel, bytes: b.length, sha256: sha(b), ...meta });
  };
  for (const a of ASSETS) {
    const svg = svgFor(a.id, copy);
    put(`${a.folder}/${a.file}.svg`, svg, { asset: a.id, name: a.name, type: 'svg', aigc: true });
    if (a.kind !== 'xhs') put(`${a.folder}/${a.file}.pdf`, pdfFor(a.id, copy), { asset: a.id, name: a.name, type: 'pdf-print', aigc: true });
  }
  put('小红书/小红书图文-6张合集.pdf', xhsBundlePdf(copy), { asset: 'xhs-bundle', name: '小红书 6 张合集', type: 'pdf', aigc: true });
  put('小红书/小红书正文与话题.txt', xhsPostText(copy), { asset: 'xhs-post', name: '小红书正文与话题标签（可直接复制）', type: 'text' });
  // 保留已有 PNG（由 scripts/build-deliverables.mjs 用本机浏览器栅格化并写入 AIGC iTXt）
  const pngs = [];
  for (const rel of listFiles(outDir)) if (rel.endsWith('.png')) {
    const b = readFileSync(join(outDir, rel));
    pngs.push({ path: rel.split(sep).join('/'), bytes: b.length, sha256: sha(b), type: 'png', aigc: true });
  }
  const report = auditReportMd(audit);
  put('合规体检报告.md', report, { type: 'report' });
  put('预览.html', galleryHtml(), { type: 'html' });
  const manifest = {
    project: 'SAIG 2026 订单 #20 陶仙居鱼籽炸酱面 · 门店海报和图文',
    generatedAt: new Date().toISOString(),
    aiLabel: AI_LABEL,
    original: ORIGINAL_DECLARATION,
    fonts: fontInfo(),
    audit: { summary: audit.summary, ok: audit.ok, passed: audit.passed, total: audit.total },
    files: [...files, ...pngs],
  };
  put('manifest.json', JSON.stringify(manifest, null, 2));
  return manifest;
}

export function readManifest(outDir = deliverablesDir()) {
  const p = join(outDir, 'manifest.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

export function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    if (f.startsWith('.')) continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, base));
    else out.push(relative(base, p));
  }
  return out;
}

function auditReportMd(audit) {
  const lines = [
    '# 合规体检报告（AI 标识 + 极限词/功效词/假评价 + 原创性 + 印刷规格）',
    '',
    `- 生成时间：${audit.at}`,
    `- 结论：**${audit.summary}**`,
    `- 依据：《人工智能生成合成内容标识办法》、GB 45438-2025；《广告法》第九条、第十七条；《反不正当竞争法》第八条`,
    '',
    '| 图片 | 结果 | 检查项 |',
    '|---|---|---|',
    ...audit.items.map((i) => `| ${i.name} | ${i.ok ? '✅ 通过' : '❌ 未通过'} | ${i.checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.label}${c.detail ? `（${c.detail}）` : ''}`).join('<br>')} |`),
    '',
    `- 小红书正文与话题：${audit.post.ok ? '✅ 0 命中' : '❌ ' + audit.post.hits.map((h) => h.word).join('、')}`,
    `- 全部文案数据：${audit.copy.ok ? '✅ 0 命中' : '❌ ' + audit.copy.hits.map((h) => h.word).join('、')}`,
    '',
  ];
  return lines.join('\n');
}

function galleryHtml() {
  const cards = ASSETS.map((a) => `<figure><img src="${a.folder}/${a.file}.svg" alt="${a.name}"><figcaption>${a.name}<br>` +
    `<a href="${a.folder}/${a.file}.svg">SVG</a>${a.kind !== 'xhs' ? ` · <a href="${a.folder}/${a.file}.pdf">印刷 PDF</a>` : ''}</figcaption></figure>`).join('\n');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>陶仙居 · 交付预览</title>
<style>body{font-family:system-ui,'PingFang SC',sans-serif;background:#F4EAD5;color:#2B1D16;margin:24px}h1{color:#8E2F22}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:18px}figure{margin:0;background:#fff;padding:10px;border-radius:10px}
img{width:99.9%;display:block;border-radius:6px}figcaption{font-size:13px;margin-top:6px}a{color:#B5432F}</style>
<h1>陶仙居鱼籽炸酱面 · 门店海报与小红书图文（离线预览）</h1>
<p>${AI_LABEL}｜全部图片在画面角落与文件元数据中加注 AI 生成合成内容标识。<a href="小红书/小红书正文与话题.txt">小红书正文与话题</a> · <a href="小红书/小红书图文-6张合集.pdf">6 张合集 PDF</a> · <a href="合规体检报告.md">合规体检报告</a> · <a href="../guide">一页说明</a> · <a href="../一页说明.pdf">一页说明 PDF</a></p>
<main>${cards}</main></html>`;
}
