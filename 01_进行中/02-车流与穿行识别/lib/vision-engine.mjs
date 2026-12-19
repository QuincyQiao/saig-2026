import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detectImageFallback } from './vision-fallback.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BINARY_PATH = path.join(ROOT, 'vision', 'detect');

let cachedHealth = null;

export function getVisionHealth(forceRefresh = false) {
  if (cachedHealth && !forceRefresh) return cachedHealth;

  if (process.env.FORCE_FALLBACK === '1') {
    cachedHealth = {
      ok: true,
      engine: 'pure-node-fallback',
      apis: ['Pure-Node PNG Decoder', 'Adaptive Row-Background Morphology'],
      classes: ['motor_vehicle', 'non_motor_vehicle', 'pedestrian'],
      offlineOnly: true,
      biometricApiCount: 0,
      binaryAvailable: fs.existsSync(BINARY_PATH)
    };
    return cachedHealth;
  }

  if (fs.existsSync(BINARY_PATH)) {
    try {
      const raw = execFileSync(BINARY_PATH, ['health'], {
        timeout: 5000,
        encoding: 'utf8'
      });
      const parsed = JSON.parse(raw);
      cachedHealth = {
        ...parsed,
        binaryAvailable: true
      };
      return cachedHealth;
    } catch {
      // fall through to Pure-Node fallback
    }
  }

  cachedHealth = {
    ok: true,
    engine: 'pure-node-fallback',
    apis: ['Pure-Node PNG Decoder', 'Adaptive Row-Background Morphology'],
    classes: ['motor_vehicle', 'non_motor_vehicle', 'pedestrian'],
    offlineOnly: true,
    biometricApiCount: 0,
    binaryAvailable: false
  };
  return cachedHealth;
}

export function detectImage(imagePath, options = {}) {
  const useFallback = options.forceFallback || process.env.FORCE_FALLBACK === '1';
  const health = getVisionHealth();

  if (!useFallback && health.engine === 'apple-vision-swift' && fs.existsSync(BINARY_PATH)) {
    try {
      const raw = execFileSync(BINARY_PATH, ['detect', imagePath], {
        timeout: 15000,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024
      });
      return JSON.parse(raw);
    } catch {
      // gracefully fallback
    }
  }
  return detectImageFallback(imagePath);
}

export function detectBatch(items, options = {}) {
  const useFallback = options.forceFallback || process.env.FORCE_FALLBACK === '1';
  const health = getVisionHealth();

  if (!useFallback && health.engine === 'apple-vision-swift' && fs.existsSync(BINARY_PATH)) {
    const tmpFile = path.join(os.tmpdir(), `saig02-batch-${process.pid}-${Date.now()}.json`);
    try {
      fs.writeFileSync(tmpFile, JSON.stringify(items));
      const raw = execFileSync(BINARY_PATH, ['batch', tmpFile], {
        timeout: 60000,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024
      });
      return JSON.parse(raw);
    } catch {
      // fallback below
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }

  const t0 = performance.now();
  const outItems = items.map((it) => {
    const r = detectImageFallback(it.imagePath);
    return {
      id: it.id,
      imagePath: it.imagePath,
      width: r.width,
      height: r.height,
      counts: r.counts,
      detections: r.detections,
      elapsedMs: r.elapsedMs
    };
  });
  return {
    ok: true,
    engine: 'pure-node-fallback',
    items: outItems,
    totalElapsedMs: Math.round((performance.now() - t0) * 100) / 100
  };
}
