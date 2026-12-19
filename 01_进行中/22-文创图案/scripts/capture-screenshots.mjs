import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { createAppServer } from '../server.mjs';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const screenshotsDir = path.join(rootDir, 'screenshots');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!fs.existsSync(CHROME_PATH)) {
  console.log('未检测到本机 Google Chrome，跳过截图生成。');
  process.exit(0);
}

fs.mkdirSync(screenshotsDir, { recursive: true });

// Ensure all 3 built-in heritage presets exist in data/ so screenshots are instant & rich
const server = createAppServer({ dataDir: path.join(rootDir, 'data') });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  // Ensure Jianghan Customs & Lihuangpi projects are also generated in data/
  const listRes = await fetch(`${baseUrl}/api/projects`);
  const { projects } = await listRes.json();
  const existingPresets = new Set(projects.map((p) => p.presetId));
  for (const [presetId, paletteId] of [
    ['lihuangpi_archway', 'warm_gold_foil'],
    ['jianghan_customs', 'jiangtan_cyan'],
    ['bagong_house', 'vintage_red_brick']
  ]) {
    if (!existingPresets.has(presetId)) {
      await fetch(`${baseUrl}/api/projects/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId, paletteId })
      });
    }
  }

  const shots = [
    {
      file: '01-工作台与3套矢量主图案.png',
      query: '?preset=bagong_house&style=woodcut_engraving',
      windowSize: '1440,1080'
    },
    {
      file: '02-明信片实物与背面邮票故事稿.png',
      query: '?preset=bagong_house&style=flat_geometric&product=postcard&side=back&focus=section-print',
      windowSize: '1440,920'
    },
    {
      file: '03-帆布袋套版与缝份安全线.png',
      query: '?preset=jianghan_customs&style=flat_geometric&product=tote_bag&focus=section-print',
      windowSize: '1440,920'
    },
    {
      file: '04-冰箱贴圆角模切与背磁提示.png',
      query: '?preset=lihuangpi_archway&style=emblem_pattern&product=fridge_magnet&focus=section-print',
      windowSize: '1440,920'
    },
    {
      file: '05-素材来源登记表与红线拦截.png',
      query: '?preset=bagong_house&redline=heritage&focus=section-provenance',
      windowSize: '1440,860'
    }
  ];

  for (const s of shots) {
    const outPath = path.join(screenshotsDir, s.file);
    await execFileAsync(
      CHROME_PATH,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--virtual-time-budget=2500',
        `--window-size=${s.windowSize}`,
        `--screenshot=${outPath}`,
        `${baseUrl}/${s.query}`
      ],
      { timeout: 25000 }
    );
    console.log(`已生成截图: screenshots/${s.file}`);
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}
