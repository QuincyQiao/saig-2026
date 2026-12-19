/**
 * Zero-dependency screenshot capture script using local headless Chrome.
 * Generates 5 key-state high-DPI screenshots into screenshots/.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { createAppServer } from '../server.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'screenshots');

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

function findChrome() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

async function main() {
  const chromeBin = findChrome();
  if (!chromeBin) {
    console.error('[screenshots] 未检测到本机 Chrome/Chromium，已保留脚本供有浏览器环境时执行。');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-chrome-'));

  const { server } = createAppServer({
    dataDir: path.join(rootDir, 'data'),
    seedDemo: true,
    port: 0,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Seed representative 403 red-line audit records so the audit screenshot displays live blocks
    await fetch(`${baseUrl}/api/public/capsules/cap-demo-private`);
    await fetch(`${baseUrl}/api/capsules/cap-demo-private`);
    await fetch(`${baseUrl}/api/capsules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerConfirmed: false, passphrase: 'demo', letterText: 'unconfirmed test' }),
    });

    const shots = [
      {
        file: '01-guided-interview.png',
        url: `${baseUrl}/`,
        windowSize: '1440,1040',
      },
      {
        file: '02-draft-anchors-confirm.png',
        url: `${baseUrl}/?demoStage=review`,
        windowSize: '1440,1480',
      },
      {
        file: '03-nfc-private-gate.png',
        url: `${baseUrl}/capsule/cap-demo-private`,
        windowSize: '1440,1520',
      },
      {
        file: '04-nfc-public-unlocked.png',
        url: `${baseUrl}/capsule/cap-demo-public`,
        windowSize: '1440,1620',
      },
      {
        file: '05-privacy-audit-redline.png',
        url: `${baseUrl}/?view=audit`,
        windowSize: '1440,1040',
      },
    ];

    for (const shot of shots) {
      const targetPath = path.join(outDir, shot.file);
      await execFileAsync(
        chromeBin,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--no-first-run',
          '--no-default-browser-check',
          '--hide-scrollbars',
          `--user-data-dir=${profileDir}`,
          '--virtual-time-budget=2000',
          `--window-size=${shot.windowSize}`,
          `--screenshot=${targetPath}`,
          shot.url,
        ],
        { timeout: 20000 }
      );
      const stat = fs.statSync(targetPath);
      console.log(`[screenshots] 生成成功：screenshots/${shot.file} (${Math.round(stat.size / 1024)} KB)`);
    }
  } finally {
    server.close();
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
