// SAIG 2026 #22 墨以文化 · 博物馆级汉口老街文创艺术素材包与实时生图存储
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const ART_DIR = path.join(ROOT, 'public', 'art');

export const CURATED_HERITAGE_ART = [
  {
    id: 'bagong-woodblock',
    file: '22-bagong-woodblock.jpg',
    title: '巴公房子 · 红砖版画纹样',
    tag: '博物馆版画',
    prompt: '巴公房子红砖三角建筑版画纹样，朱砂红砖与青铜深绿窗棂，宣纸象牙底，无文字',
    keywords: ['巴公', '红砖', '三角', '木刻', '版画', '黎黄陂'],
  },
  {
    id: 'jianghan-celadon',
    file: '22-jianghan-celadon.jpg',
    title: '江汉关钟楼 · 青瓷金浪纹',
    tag: '新中式金纹',
    prompt: '江汉关钟楼剪影结合长江卷浪与几何云纹边框，靛蓝青铜与古金配色，新中式平面纹样',
    keywords: ['江汉关', '钟楼', '江滩', '云纹', '青瓷', '鎏金', '古金'],
  },
  {
    id: 'porpoise-waves',
    file: '22-porpoise-waves.jpg',
    title: '长江江豚 · 祥云织锦连纹',
    tag: '江豚吉纹',
    prompt: '长江微笑江豚跃于同心水波与几何回纹之中，江城青绿与淡金织锦纹样，宣纸底色',
    keywords: ['江豚', '豚', '水波', '长江', '梅花', '荷灯', '折扇', '织锦'],
  },
];

export function generatedDir(dataDir = path.join(ROOT, 'data')) {
  const preferred = path.join(dataDir, 'generated');
  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fb = path.join(os.tmpdir(), 'saig22-generated');
    fs.mkdirSync(fb, { recursive: true });
    return fb;
  }
}

export function sanitizeArtRef(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('art:')) {
    const id = s.slice(4);
    return CURATED_HERITAGE_ART.some((x) => x.id === id) ? `art:${id}` : '';
  }
  if (s.startsWith('gen:')) {
    const name = path.basename(s.slice(4));
    return /^[a-f0-9]{12,64}\.(?:jpg|jpeg|png)$/i.test(name) ? `gen:${name}` : '';
  }
  return '';
}

export function saveGeneratedImage(buffer, mime = 'image/jpeg', prompt = '', dataDir) {
  const ext = String(mime).includes('png') ? 'png' : 'jpg';
  const hash = crypto.createHash('sha256').update(buffer.subarray(0, 8192)).update(prompt).digest('hex').slice(0, 24);
  const filename = `${hash}.${ext}`;
  const dir = generatedDir(dataDir);
  fs.writeFileSync(path.join(dir, filename), buffer);
  const meta = {
    filename,
    ref: `gen:${filename}`,
    prompt: String(prompt || '').slice(0, 240),
    mime: ext === 'png' ? 'image/png' : 'image/jpeg',
    createdAt: new Date().toISOString(),
  };
  try {
    fs.writeFileSync(path.join(dir, `${hash}.json`), JSON.stringify(meta, null, 2));
  } catch { /* ignore */ }
  return meta;
}

export function pickFallbackArt(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  for (const item of CURATED_HERITAGE_ART) {
    if (item.keywords.some((kw) => p.includes(kw))) return item;
  }
  return CURATED_HERITAGE_ART[0];
}

export function listArtPack(dataDir) {
  const curated = CURATED_HERITAGE_ART.map((it) => ({
    ...it,
    ref: `art:${it.id}`,
    url: `./art/${it.file}`,
    aigcLabel: 'AI 辅助生成 · SAIG-AIGC',
  }));
  const generated = [];
  try {
    const dir = generatedDir(dataDir);
    const files = fs.readdirSync(dir)
      .filter((f) => /\.(?:jpg|jpeg|png)$/i.test(f))
      .map((f) => ({ f, st: fs.statSync(path.join(dir, f)) }))
      .sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
      .slice(0, 8);
    for (const { f } of files) {
      const stem = f.replace(/\.(?:jpg|jpeg|png)$/i, '');
      let prompt = 'AI 实时生成老街文创画作';
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(dir, `${stem}.json`), 'utf8'));
        if (meta.prompt) prompt = meta.prompt;
      } catch { /* ignore */ }
      generated.push({
        id: stem,
        ref: `gen:${f}`,
        url: `./api/generated/${f}`,
        title: prompt.slice(0, 18) + (prompt.length > 18 ? '…' : ''),
        prompt,
        tag: '实时生图',
        aigcLabel: 'AI 辅助生成 · SAIG-AIGC',
      });
    }
  } catch { /* ignore */ }
  return { curated, generated };
}
