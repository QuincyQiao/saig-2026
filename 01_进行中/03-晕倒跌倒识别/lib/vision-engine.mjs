import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeImageJSFallback } from './js-pose-fallback.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_BIN = path.join(ROOT, 'vision', 'pose');

export class VisionEngine {
  constructor(options = {}) {
    this.binaryPath = options.binaryPath || DEFAULT_BIN;
    this.forceFallback = Boolean(options.forceFallback);
    this.worker = null;
    this.rl = null;
    this.pending = [];
    this.selfCheckInfo = null;
    this.binaryReady = false;
    this.warmedUp = false;
    this.initBinaryCheck();
  }

  initBinaryCheck() {
    if (this.forceFallback) {
      this.binaryReady = false;
      return;
    }
    try {
      fs.accessSync(this.binaryPath, fs.constants.X_OK);
      const out = execFileSync(this.binaryPath, ['--self-check'], {
        encoding: 'utf8',
        timeout: 4000
      });
      this.selfCheckInfo = JSON.parse(out.trim());
      this.binaryReady = Boolean(this.selfCheckInfo?.ok);
    } catch {
      this.binaryReady = false;
      this.selfCheckInfo = null;
    }
  }

  ensureWorker() {
    if (!this.binaryReady || this.worker) return;
    const child = spawn(this.binaryPath, ['--worker'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });
    this.worker = child;
    this.rl = readline.createInterface({ input: child.stdout });

    this.rl.on('line', (line) => {
      const next = this.pending.shift();
      if (!next) return;
      clearTimeout(next.timer);
      try {
        next.resolve(JSON.parse(line));
      } catch (err) {
        next.reject(err);
      }
    });

    child.on('exit', () => {
      this.worker = null;
      this.rl = null;
      while (this.pending.length > 0) {
        const item = this.pending.shift();
        clearTimeout(item.timer);
        item.reject(new Error('Vision worker exited unexpectedly'));
      }
    });
  }

  async warmup(samplePath) {
    if (!this.binaryReady || this.warmedUp) return;
    if (samplePath && fs.existsSync(samplePath)) {
      try {
        await this.analyzeImage(samplePath);
        this.warmedUp = true;
      } catch {
        // Ignore warmup failure; fallback handles gracefully
      }
    }
  }

  runViaWorker(imagePath, timeoutMs = 15000) {
    this.ensureWorker();
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.worker.stdin.writable) {
        reject(new Error('Vision worker unavailable'));
        return;
      }
      const timer = setTimeout(() => {
        const idx = this.pending.findIndex(p => p.timer === timer);
        if (idx >= 0) this.pending.splice(idx, 1);
        reject(new Error(`Vision inference timeout (${timeoutMs}ms)`));
      }, timeoutMs);

      this.pending.push({ resolve, reject, timer });
      this.worker.stdin.write(`${imagePath}\n`);
    });
  }

  async analyzeImage(imagePath) {
    const absPath = path.resolve(imagePath);
    if (!fs.existsSync(absPath)) {
      return {
        ok: false,
        engine: this.binaryReady ? 'apple_vision_body_pose' : 'js_offline_fallback',
        imagePath: absPath,
        imageWidth: 0,
        imageHeight: 0,
        inferenceMs: 0,
        offlineOnly: true,
        faceApiUsed: false,
        faceLandmarksFiltered: true,
        jointWhitelistCount: 14,
        personCount: 0,
        isFallSuspected: false,
        primaryPostureClass: 'error',
        primaryPostureLabel: '图片文件不存在',
        advisoryNotice: '仅作救助提醒 · 待人工复核',
        persons: [],
        error: `Image file not found: ${absPath}`
      };
    }

    if (this.binaryReady) {
      try {
        const res = await this.runViaWorker(absPath);
        return res;
      } catch {
        // Fallback to pure JS offline analyzer if native worker fails
      }
    }
    return analyzeImageJSFallback(absPath);
  }

  async analyzeBatch(imagePaths) {
    const results = [];
    for (const p of imagePaths) {
      results.push(await this.analyzeImage(p));
    }
    return results;
  }

  getStatus() {
    return {
      mode: this.binaryReady ? 'apple_vision_native' : 'js_offline_fallback',
      binaryPath: this.binaryPath,
      binaryCompiled: this.binaryReady,
      workerActive: Boolean(this.worker),
      warmedUp: this.warmedUp,
      offlineOnly: true,
      faceApiUsed: false,
      faceLandmarksFiltered: true,
      requestClass: this.binaryReady ? 'VNDetectHumanBodyPoseRequest' : 'JSContourInertiaFallback',
      jointWhitelistCount: 14,
      selfCheck: this.selfCheckInfo
    };
  }

  shutdown() {
    if (this.worker) {
      try {
        this.worker.stdin.write('__EXIT__\n');
        this.worker.kill();
      } catch {
        // ignore
      }
      this.worker = null;
      this.rl = null;
    }
  }
}
