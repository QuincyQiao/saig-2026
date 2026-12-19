// SAIG 2026 #24 墨以文化 · 汉口老街策展活动插画素材包与实时生图存储
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

export const CURATED_EVENT_ART = [
  {
    id: 'salon-lhuangpi',
    file: '24-salon-lhuangpi.jpg',
    title: '黎黄陂路 · 梧桐老里份水彩',
    tag: '建筑沙龙',
    prompt: '黎黄陂路梧桐树影下的红砖老里份建筑水彩插画，上方宣纸天空留白，策展杂志风',
    keywords: ['黎黄陂', '里份', '摄影', '建筑', '沙龙', '漫步', 'citywalk', '红砖'],
  },
  {
    id: 'riverfront-market',
    file: '24-riverfront-market.jpg',
    title: '汉口江滩 · 华灯非遗市集长卷',
    tag: '江滩市集',
    prompt: '汉口江滩黄昏灯光下的露天非遗手作市集与历史石砌建筑，水彩长卷插画，顶部留白',
    keywords: ['江滩', '市集', '非遗', '手作', '八七', '研学', '夜游', '灯'],
  },
];

export function generatedDir(dataDir = path.join(ROOT, 'data')) {
  const preferred = path.join(dataDir, 'generated');
  try {
    mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fb = path.join(os.tmpdir(), 'saig24-generated');
    mkdirSync(fb, { recursive: true });
    return fb;
  }
}

export function saveGeneratedImage(buffer, mime = 'image/jpeg', prompt = '', dataDir) {
  const ext = String(mime).includes('png') ? 'png' : 'jpg';
  const hash = crypto.createHash('sha256').update(buffer.subarray(0, 8192)).update(prompt).digest('hex').slice(0, 24);
  const filename = `${hash}.${ext}`;
  const dir = generatedDir(dataDir);
  writeFileSync(path.join(dir, filename), buffer);
  const meta = {
    filename,
    ref: `gen:${filename}`,
    prompt: String(prompt || '').slice(0, 240),
    mime: ext === 'png' ? 'image/png' : 'image/jpeg',
    createdAt: new Date().toISOString(),
  };
  try {
    writeFileSync(path.join(dir, `${hash}.json`), JSON.stringify(meta, null, 2));
  } catch { /* ignore */ }
  return meta;
}

export function pickFallbackArt(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  for (const item of CURATED_EVENT_ART) {
    if (item.keywords.some((kw) => p.includes(kw))) return item;
  }
  return CURATED_EVENT_ART[0];
}

export function listArtPack(dataDir) {
  const curated = CURATED_EVENT_ART.map((it) => ({
    ...it,
    ref: `art:${it.id}`,
    url: `./art/${it.file}`,
    aigcLabel: 'AI 辅助生成 · 墨以文化',
  }));
  const generated = [];
  try {
    const dir = generatedDir(dataDir);
    const files = readdirSync(dir)
      .filter((f) => /\.(?:jpg|jpeg|png)$/i.test(f))
      .map((f) => ({ f, st: statSync(path.join(dir, f)) }))
      .sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
      .slice(0, 8);
    for (const { f } of files) {
      const stem = f.replace(/\.(?:jpg|jpeg|png)$/i, '');
      let prompt = 'AI 实时生成活动主视觉';
      try {
        const meta = JSON.parse(readFileSync(path.join(dir, `${stem}.json`), 'utf8'));
        if (meta.prompt) prompt = meta.prompt;
      } catch { /* ignore */ }
      generated.push({
        id: stem,
        ref: `gen:${f}`,
        url: `./api/generated/${f}`,
        title: prompt.slice(0, 18) + (prompt.length > 18 ? '…' : ''),
        prompt,
        tag: '实时生图',
        aigcLabel: 'AI 辅助生成 · 墨以文化',
      });
    }
  } catch { /* ignore */ }
  return { curated, generated };
}
