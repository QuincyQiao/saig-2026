// 生成全部交付物到 deliverables/：SVG + 印刷 PDF + 合集 PDF + 正文 + 清单 + 体检报告
// 若本机有 Chrome / Edge / Chromium（系统自带浏览器，非 npm 依赖），额外栅格化 PNG 并写入 AIGC iTXt 元数据。
// 用法：node scripts/build-deliverables.mjs   （--no-png 跳过 PNG）
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { exportAll, deliverablesDir } from '../lib/export.mjs';
import { loadCopy, loadMeta, saveCopy } from '../lib/copy.mjs';
import { ASSETS } from '../lib/designs.mjs';
import { pngInjectText, pngSize } from '../lib/aigc.mjs';
import { svgAigc } from '../lib/audit.mjs';
import { AI_LABEL } from '../lib/aigc.mjs';

export function findChrome() {
  const c = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].filter(Boolean);
  return c.find((p) => existsSync(p)) || null;
}

export function rasterize(chrome, svgPath, outPng, cssW, cssH, scale) {
  const dir = mkdtempSync(join(tmpdir(), 'saig20-'));
  const html = join(dir, 'r.html');
  writeFileSync(html, `<html><body style="margin:0;overflow:hidden"><img src="${pathToFileURL(svgPath)}" style="width:${cssW}px;height:${cssH}px;display:block"></body></html>`);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--force-device-scale-factor=${scale}`, `--window-size=${cssW},${cssH}`, `--screenshot=${outPng}`, pathToFileURL(html).href], { stdio: 'ignore', timeout: 60000 });
  rmSync(dir, { recursive: true, force: true });
}

async function main() {
  const out = deliverablesDir();
  if (!loadMeta().rev) saveCopy(loadCopy()); // 首次运行：把默认文案落盘到 data/copy.json
  let man = exportAll(loadCopy(), out);
  console.log(`✔ 已导出 ${man.files.length} 个文件 → ${out}\n  ${man.audit.summary}`);
  const chrome = process.argv.includes('--no-png') ? null : findChrome();
  if (!chrome) { console.log('ℹ 未找到本机 Chrome/Edge，跳过 PNG（可在网页端「导出 PNG」）'); return; }
  for (const a of ASSETS) {
    const svgPath = join(out, a.folder, `${a.file}.svg`);
    const png = join(out, a.folder, `${a.file}.png`);
    const [w, h, s] = a.kind === 'xhs' ? [900, 1200, 1.2] : a.kind === 'poster' ? [852, 1200, 2] : [606, 852, 2];
    rasterize(chrome, svgPath, png, w, h, s);
    const meta = svgAigc(readFileSync(svgPath, 'utf8'));
    writeFileSync(png, pngInjectText(readFileSync(png), { AIGC: JSON.stringify(meta), Description: AI_LABEL, Software: 'SAIG20 陶仙居海报生成器（原创矢量）' }));
    const sz = pngSize(readFileSync(png));
    console.log(`  PNG ${a.folder}/${a.file}.png ${sz.width}×${sz.height}（含 AIGC 元数据）`);
  }
  man = exportAll(loadCopy(), out); // 重新生成清单（含 PNG 校验和）
  console.log(`✔ 清单已更新：${man.files.length} 个文件`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
