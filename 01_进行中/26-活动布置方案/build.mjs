// 零依赖构建：src/ → public/app/，拼出 public/index.html，并把场地照复制到 public/assets/venue/（缺 素材/ 时沿用已有图片）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const PUBLIC = path.join(ROOT, 'public');
const APP = path.join(PUBLIC, 'app');
const VENUE = path.join(PUBLIC, 'assets', 'venue');
const PHOTOS = [['展厅.jpg', 'hall.jpg'], ['画廊.jpg', 'gallery.jpg'], ['会场.jpg', 'conf.jpg']];

function copyScripts(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, e.name), d = path.join(to, e.name);
    if (e.isDirectory()) copyScripts(s, d);
    else if (/\.(js|mjs)$/i.test(e.name)) fs.copyFileSync(s, d);
  }
}

export function buildPublic() {
  fs.rmSync(APP, { recursive: true, force: true });
  copyScripts(SRC, APP);
  fs.mkdirSync(VENUE, { recursive: true });
  // 素材目录只在原始工作区存在；线上与精简包里已带好压缩后的场地照，缺源文件时沿用现有图片
  for (const [from, to] of PHOTOS) {
    const src = path.join(ROOT, '素材', from), dest = path.join(VENUE, to);
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
    else if (!fs.existsSync(dest)) throw new Error('缺少场地照：' + to);
  }
  const html = fs.readFileSync(path.join(SRC, 'app.html'), 'utf8');
  const css = fs.readFileSync(path.join(SRC, 'app.css'), 'utf8');
  const page = html.replace('/* app-style */', () => css)
    .replace('<script>/* inject */</script>', '<script defer src="./qr.js"></script><script type="module" src="./app/main.js"></script>');
  fs.writeFileSync(path.join(PUBLIC, 'index.html'), page, 'utf8');
  return path.join(PUBLIC, 'index.html');
}

const isEntry = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isEntry) console.log('Built:', path.relative(ROOT, buildPublic()));
