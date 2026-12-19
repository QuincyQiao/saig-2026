// 生成 5 张关键演示截图到 screenshots/（需本机 Chrome/Edge；使用临时数据目录，不改动正式数据）
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { findChrome } from './build-deliverables.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'saig20-shot-'));
process.env.DELIVERABLES_DIR = join(ROOT, 'deliverables');
const { start } = await import('../server.mjs');
const chrome = findChrome();
if (!chrome) { console.log('未找到 Chrome/Edge，跳过截图'); process.exit(0); }
const server = await start(0);
const port = server.address().port;
const outDir = join(ROOT, 'screenshots');
mkdirSync(outDir, { recursive: true });
const shots = [
  ['01-作品总览-2海报1菜单6图文.png', '/#gallery', 1440, 1300],
  ['02-现场改字-实时预览.png', '/#edit', 1440, 1000],
  ['03-违禁词硬拦截-HTTP422.png', '/?demo=blocked#edit', 1440, 1000],
  ['04-小红书发布-正文与话题.png', '/#xhs', 1440, 1200],
  ['05-AI标识与合规体检-9of9.png', '/#audit', 1440, 1300],
];
for (const [name, path, w, h] of shots) {
  await run(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${w},${h}`, '--virtual-time-budget=15000', `--screenshot=${join(outDir, name)}`, `http://127.0.0.1:${port}${path}`], { timeout: 90000 });
  console.log('✔', name);
}
server.close();
