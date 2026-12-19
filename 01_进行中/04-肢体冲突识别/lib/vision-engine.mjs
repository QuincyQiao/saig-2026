import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeImageJSFallback } from './vision-fallback.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_BIN = path.join(ROOT, 'vision', 'conflict');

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
        item.reject(new Error('Vision conflict worker exited unexpectedly'));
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
        // Ignore warmup error; fallback remains ready
      }
    }
  }

  runViaWorker(imagePath, timeoutMs = 15000) {
    this.ensureWorker();
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.worker.stdin.writable) {
        reject(new Error('Vision conflict worker unavailable'));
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
        facialPointsFiltered: true,
        jointWhitelistCount: 14,
        personCount: 0,
        isConflictSuspected: false,
        conflictScore: 0,
        sceneClass: 'error',
        sceneLabel: '图片文件不存在',
        advisoryStatus: '冲突提示 · 待人工复核',
        advisoryNotice: '识别结果仅作「冲突提示 · 待人工复核」',
        autoDisposition: false,
        reason: `Image file not found: ${absPath}`,
        summaryMetrics: {
          maxConflictScore: 0, minTorsoDistNorm: 9.99, maxWristIntrusion: 0,
          maxArmAggression: 0, maxCollisionOverlap: 0, maxHugSymmetry: 0,
          maxPoseSync: 0, maxSpectatorOrder: 0, activeClashPairs: 0
        },
        persons: [],
        pairInteractions: [],
        error: `Image file not found: ${absPath}`
      };
    }

    if (this.binaryReady) {
      try {
        return await this.runViaWorker(absPath);
      } catch {
        // Fall back seamlessly to pure-Node offline analyzer
      }
    }
    return analyzeImageJSFallback(absPath);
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
      facialPointsFiltered: true,
      requestClass: this.binaryReady ? 'VNDetectHumanBodyPoseRequest' : 'JSOfflineMultiPersonFallback',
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
