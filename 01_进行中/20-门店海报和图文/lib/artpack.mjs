// SAIG 2026 #20 陶仙居 · AI 美食实景视觉素材包与实时生图存储
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dataDir } from './copy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = join(ROOT, 'public', 'art');

export const CURATED_ART = [
  {
    id: 'hot-dry-noodles',
    file: '20-hot-dry-noodles.jpg',
    title: '招牌芝麻酱热干面实景',
    tag: '主推招牌',
    prompt: '一碗冒着热气的武汉芝麻酱热干面，青花瓷碗配葱花萝卜丁，清晨木桌暖光',
    keywords: ['热干面', '炸酱', '面', '芝麻酱', '招牌', 'noodle', '冬至', '热汤'],
  },
  {
    id: 'doupi-breakfast',
    file: '20-doupi-breakfast.jpg',
    title: '三鲜豆皮与晨起蛋酒',
    tag: '过早搭档',
    prompt: '金黄酥脆的武汉三鲜豆皮配温润蛋酒，老街清晨木桌早点实景',
    keywords: ['豆皮', '蛋酒', '过早', '早餐', '小吃', '套餐', '双人'],
  },
  {
    id: 'noodle-shop-morning',
    file: '20-noodle-shop-morning.jpg',
    title: '老汉口木窗暖阳门店',
    tag: '门店烟火',
    prompt: '老汉口格窗晨光斜照的小面馆原木吧台，粗陶茶壶与竹筷筒，温馨市井烟火氛围',
    keywords: ['门店', '小店', '樱花', '夜宵', '汉口', '打卡', '环境', '毕业', '夏日'],
  },
];

const HERO_CACHE = new Map();

export function generatedDir() {
  const preferred = join(dataDir(), 'generated');
  try {
    mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fb = join(tmpdir(), 'saig20-generated');
    mkdirSync(fb, { recursive: true });
    return fb;
  }
}

export function sanitizeHeroArtRef(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('art:')) {
    const id = s.slice(4);
    if (CURATED_ART.some((x) => x.id === id)) return `art:${id}`;
    return '';
  }
  if (s.startsWith('gen:')) {
    const name = basename(s.slice(4));
    if (/^[a-f0-9]{12,64}\.(?:jpg|jpeg|png)$/i.test(name)) return `gen:${name}`;
    return '';
  }
  return '';
}

export function resolveHeroArtPath(ref) {
  const clean = sanitizeHeroArtRef(ref);
  if (!clean) return null;
  if (clean.startsWith('art:')) {
    const item = CURATED_ART.find((x) => x.id === clean.slice(4));
    if (!item) return null;
    const p = join(ART_DIR, item.file);
    return existsSync(p) ? { path: p, mime: 'image/jpeg', item, ref: clean } : null;
  }
  const file = clean.slice(4);
  const p = join(generatedDir(), file);
  if (!existsSync(p)) return null;
  const mime = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return { path: p, mime, file, ref: clean };
}

export function resolveHeroDataUrl(ref) {
  const clean = sanitizeHeroArtRef(ref);
  if (!clean) return '';
  if (HERO_CACHE.has(clean)) return HERO_CACHE.get(clean);
  const info = resolveHeroArtPath(clean);
  if (!info) return '';
  try {
    const b64 = readFileSync(info.path).toString('base64');
    const url = `data:${info.mime};base64,${b64}`;
    if (HERO_CACHE.size > 24) {
      const firstKey = HERO_CACHE.keys().next().value;
      HERO_CACHE.delete(firstKey);
    }
    HERO_CACHE.set(clean, url);
    return url;
  } catch {
    return '';
  }
}

export function saveGeneratedImage(buffer, mime = 'image/jpeg', prompt = '') {
  const ext = String(mime).includes('png') ? 'png' : 'jpg';
  const hash = createHash('sha256').update(buffer.subarray(0, 8192)).update(prompt).digest('hex').slice(0, 24);
  const filename = `${hash}.${ext}`;
  const dir = generatedDir();
  const full = join(dir, filename);
  writeFileSync(full, buffer);
  const meta = {
    filename,
    ref: `gen:${filename}`,
    prompt: String(prompt || '').slice(0, 240),
    mime: ext === 'png' ? 'image/png' : 'image/jpeg',
    createdAt: new Date().toISOString(),
  };
  try {
    writeFileSync(join(dir, `${hash}.json`), JSON.stringify(meta, null, 2));
  } catch { /* ignore meta write error */ }
  HERO_CACHE.delete(meta.ref);
  return meta;
}

export function pickFallbackArt(prompt = '') {
  const p = String(prompt || '').toLowerCase();
  for (const item of CURATED_ART) {
    if (item.keywords.some((kw) => p.includes(kw))) return item;
  }
  return CURATED_ART[0];
}

export function listArtPack() {
  const curated = CURATED_ART.map((it) => ({
    ...it,
    ref: `art:${it.id}`,
    url: `./art/${it.file}`,
    aigcLabel: 'AI辅助生成',
  }));
  const generated = [];
  try {
    const dir = generatedDir();
    const files = readdirSync(dir)
      .filter((f) => /\.(?:jpg|jpeg|png)$/i.test(f))
      .map((f) => ({ f, st: statSync(join(dir, f)) }))
      .sort((a, b) => b.st.mtimeMs - a.st.mtimeMs)
      .slice(0, 8);
    for (const { f } of files) {
      const stem = f.replace(/\.(?:jpg|jpeg|png)$/i, '');
      let prompt = 'AI 实时生成门店主视觉';
      try {
        const meta = JSON.parse(readFileSync(join(dir, `${stem}.json`), 'utf8'));
        if (meta.prompt) prompt = meta.prompt;
      } catch { /* ignore */ }
      generated.push({
        id: stem,
        ref: `gen:${f}`,
        url: `./api/generated/${f}`,
        title: prompt.slice(0, 18) + (prompt.length > 18 ? '…' : ''),
        prompt,
        tag: '实时生图',
        aigcLabel: 'AI辅助生成',
      });
    }
  } catch { /* ignore */ }
  return { curated, generated };
}
