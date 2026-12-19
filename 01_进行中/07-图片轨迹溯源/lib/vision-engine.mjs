import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HEAD_MASK_RATIO, matchFallback } from './appearance-fallback.mjs';

export class VisionEngine {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.binaryPath = path.join(rootDir, 'vision', 'match');
    this.indexPath = path.join(rootDir, 'data', 'vision-index.json');
    this.cachedIndex = null;
    this.visionHealth = null;
  }

  checkSwiftHealth() {
    if (process.env.FORCE_NODE_FALLBACK === '1') {
      return {
        ok: true,
        engine: 'node-hsv-spatial-fallback',
        swiftAvailable: false,
        headMaskRatio: HEAD_MASK_RATIO,
        privacyGuarantee: 'NO_BIOMETRIC_APPEARANCE_ONLY_TOP_22_HEAD_MASKED'
      };
    }
    if (this.visionHealth) return this.visionHealth;
    try {
      if (fs.existsSync(this.binaryPath)) {
        const out = execFileSync(this.binaryPath, ['health'], { timeout: 5000 }).toString('utf8');
        const parsed = JSON.parse(out);
        if (parsed.ok) {
          this.visionHealth = { ...parsed, swiftAvailable: true };
          return this.visionHealth;
        }
      }
    } catch {
      // Fallback gracefully
    }
    return {
      ok: true,
      engine: 'node-hsv-spatial-fallback',
      swiftAvailable: false,
      headMaskRatio: HEAD_MASK_RATIO,
      privacyGuarantee: 'NO_BIOMETRIC_APPEARANCE_ONLY_TOP_22_HEAD_MASKED'
    };
  }

  _computeFingerprint(captures) {
    return captures
      .map((c) => {
        const abs = path.join(this.rootDir, c.imageFile);
        const st = fs.statSync(abs);
        return `${c.id}:${st.size}:${Math.floor(st.mtimeMs)}`;
      })
      .join('|');
  }

  ensureIndex(captures, force = false) {
    const health = this.checkSwiftHealth();
    const fp = this._computeFingerprint(captures);

    if (!force && this.cachedIndex && this.cachedIndex.fingerprint === fp && this.cachedIndex.engine === health.engine) {
      return this.cachedIndex;
    }

    if (!force && fs.existsSync(this.indexPath)) {
      try {
        const disk = JSON.parse(fs.readFileSync(this.indexPath, 'utf8'));
        const hasAbs = Array.isArray(disk.items) && disk.items.some((it) => path.isAbsolute(it.imagePath || ''));
        if (!hasAbs && disk.fingerprint === fp && disk.engine === health.engine && Array.isArray(disk.items)) {
          this.cachedIndex = disk;
          return disk;
        }
      } catch {
        // rebuild
      }
    }

    if (health.swiftAvailable) {
      const req = captures.map((c) => ({
        imageId: c.id,
        imagePath: path.join(this.rootDir, c.imageFile)
      }));
      const out = execFileSync(this.binaryPath, ['index-batch'], {
        input: JSON.stringify(req),
        maxBuffer: 64 * 1024 * 1024,
        timeout: 30000
      }).toString('utf8');
      const parsed = JSON.parse(out);
      const portableItems = (parsed.items || []).map((it) => ({
        ...it,
        imagePath: path.isAbsolute(it.imagePath || '') ? path.relative(this.rootDir, it.imagePath) : it.imagePath
      }));
      const indexObj = {
        fingerprint: fp,
        engine: parsed.engine,
        headMaskRatio: parsed.headMaskRatio,
        indexedAt: new Date().toISOString(),
        elapsedMs: parsed.elapsedMs,
        items: portableItems
      };
      // 系统允许启动 Vision 进程时，模型仍可能不可用。空向量不可覆盖已建好的索引。
      if (portableItems.some(item => item.proposals.some(p => p.featurePrint?.length))) {
        fs.mkdirSync(path.dirname(this.indexPath), { recursive: true });
        fs.writeFileSync(this.indexPath, JSON.stringify(indexObj), 'utf8');
      }
      this.cachedIndex = indexObj;
      return indexObj;
    }

    // Pure-Node fallback index (on-demand lightweight)
    const indexObj = {
      fingerprint: fp,
      engine: 'node-hsv-spatial-fallback',
      headMaskRatio: HEAD_MASK_RATIO,
      indexedAt: new Date().toISOString(),
      elapsedMs: 0,
      items: captures.map((c) => ({
        imageId: c.id,
        imagePath: path.join(this.rootDir, c.imageFile),
        proposals: []
      }))
    };
    this.cachedIndex = indexObj;
    return indexObj;
  }

  search({ queryImagePath, crop = null, category = 'auto', threshold = 74, captures }) {
    const health = this.checkSwiftHealth();
    const index = this.ensureIndex(captures);

    if (health.swiftAvailable && index.engine === 'apple-vision-swift') {
      const payload = {
        queryImage: queryImagePath,
        crop: crop || undefined,
        category,
        gallery: index.items.map((it) => ({
          imageId: it.imageId,
          imagePath: path.isAbsolute(it.imagePath || '') ? it.imagePath : path.join(this.rootDir, it.imagePath),
          proposals: it.proposals
        })),
        minScore: 0
      };
      const out = execFileSync(this.binaryPath, ['match'], {
        input: JSON.stringify(payload),
        maxBuffer: 64 * 1024 * 1024,
        timeout: 15000
      }).toString('utf8');
      const parsed = JSON.parse(out);
      // 空特征在原生比较中恒得中性分，合成 PNG 改用完整的本地颜色和结构匹配。
      if (parsed.queryFeature?.featurePrint?.length || !/\.png$/i.test(queryImagePath)) {
        return this.rank(parsed, threshold, category);
      }
    }

    const fb = matchFallback({
      queryImagePath, crop, category, minScore: 0,
      galleryItems: captures.map(c => ({ imageId: c.id, imagePath: path.join(this.rootDir, c.imageFile) }))
    });
    return this.rank(fb, threshold, category);
  }

  rank(result, threshold, category) {
    const allHits = [...(result.hits || [])].filter(h=>Number.isFinite(h.score)).sort((a,b)=>b.score-a.score);
    const matchedHits = allHits.filter((h) => h.score >= threshold);
    const nearMissHits = allHits.filter((h) => h.score < threshold).slice(0, 6);
    return {
      ok: true,
      engine: result.engine,
      headMaskRatio: result.headMaskRatio,
      elapsedMs: result.elapsedMs,
      queryFeature: {
        headMasked: result.queryFeature?.headMasked ?? (category === 'person'),
        headMaskRatio: result.queryFeature?.headMaskRatio ?? HEAD_MASK_RATIO,
        bbox: result.queryFeature?.bbox,
        effectiveBbox: result.queryFeature?.effectiveBbox,
        aspectRatio: result.queryFeature?.aspectRatio
      },
      threshold,
      hits: matchedHits,
      allRankedCount: allHits.length,
      scoreBands: allHits.map(h=>Math.floor(h.score)),
      nearMissHits
    };
  }
}
