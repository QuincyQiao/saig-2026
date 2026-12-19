// 纯 Node TrueType(glyf) 解析器 + 字体注册表：把文字转成矢量轮廓（转曲），
// 让 SVG / PDF 在任何电脑与印厂 RIP 上显示一致，不依赖目标机字体。
// 仅使用 SIL OFL 1.1 开源字体（Noto Sans SC、朱雀仿宋），找不到时自动回退为系统字体名。
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function parseTTF(buf) {
  const u16 = (o) => buf.readUInt16BE(o);
  const i16 = (o) => buf.readInt16BE(o);
  const u32 = (o) => buf.readUInt32BE(o);
  const tables = {};
  const n = u16(4);
  for (let i = 0; i < n; i++) {
    const p = 12 + 16 * i;
    tables[buf.toString('latin1', p, p + 4)] = { off: u32(p + 8), len: u32(p + 12) };
  }
  for (const t of ['head', 'maxp', 'hhea', 'hmtx', 'loca', 'glyf', 'cmap']) {
    if (!tables[t]) throw new Error(`字体缺少 ${t} 表（仅支持 TrueType glyf 字体）`);
  }
  const head = tables.head.off;
  const upm = u16(head + 18);
  const locFmt = i16(head + 50);
  const numGlyphs = u16(tables.maxp.off + 4);
  const numHM = u16(tables.hhea.off + 34);
  const ascender = i16(tables.hhea.off + 4);
  const descender = i16(tables.hhea.off + 6);
  const hmtx = tables.hmtx.off;
  const loca = tables.loca.off;
  const glyf = tables.glyf.off;

  // cmap：优先 (3,10) format 12，其次 format 4
  const cm = tables.cmap.off;
  let f12 = null, f4 = null;
  for (let i = 0, k = u16(cm + 2); i < k; i++) {
    const pid = u16(cm + 4 + 8 * i), eid = u16(cm + 6 + 8 * i);
    const sub = cm + u32(cm + 8 + 8 * i);
    const fmt = u16(sub);
    if (fmt === 12 && !f12) f12 = sub;
    if (fmt === 4 && !f4 && (pid === 3 || pid === 0)) f4 = sub;
    void eid;
  }
  function cmapLookup(cp) {
    if (f12) {
      const ng = u32(f12 + 12);
      let lo = 0, hi = ng - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, g = f12 + 16 + 12 * mid;
        const s = u32(g), e = u32(g + 4);
        if (cp < s) hi = mid - 1; else if (cp > e) lo = mid + 1; else return u32(g + 8) + (cp - s);
      }
      return 0;
    }
    if (f4 && cp <= 0xffff) {
      const segX2 = u16(f4 + 6), seg = segX2 / 2;
      const ends = f4 + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ros = deltas + segX2;
      for (let i = 0; i < seg; i++) {
        if (cp > u16(ends + 2 * i)) continue;
        const s = u16(starts + 2 * i);
        if (cp < s) return 0;
        const ro = u16(ros + 2 * i);
        if (ro === 0) return (cp + i16(deltas + 2 * i)) & 0xffff;
        const gi = u16(ros + 2 * i + ro + 2 * (cp - s));
        return gi === 0 ? 0 : (gi + i16(deltas + 2 * i)) & 0xffff;
      }
    }
    return 0;
  }
  const advance = (g) => u16(hmtx + 4 * Math.min(g, numHM - 1));
  const glyphRange = (g) => {
    if (locFmt === 0) return [u16(loca + 2 * g) * 2, u16(loca + 2 * g + 2) * 2];
    return [u32(loca + 4 * g), u32(loca + 4 * g + 4)];
  };

  // 返回轮廓点数组：[[{x,y,on}...], ...]
  function contours(g, depth = 0) {
    if (g >= numGlyphs || depth > 8) return [];
    const [a, b] = glyphRange(g);
    if (b <= a) return [];
    const p = glyf + a;
    const nc = i16(p);
    if (nc >= 0) {
      const endPts = [];
      for (let i = 0; i < nc; i++) endPts.push(u16(p + 10 + 2 * i));
      const nPts = nc ? endPts[nc - 1] + 1 : 0;
      let q = p + 10 + 2 * nc;
      q += 2 + u16(q);
      const flags = [];
      while (flags.length < nPts) {
        const f = buf[q++];
        flags.push(f);
        if (f & 8) { let r = buf[q++]; while (r-- > 0) flags.push(f); }
      }
      const xs = [], ys = [];
      let v = 0;
      for (const f of flags) {
        if (f & 2) { const d = buf[q++]; v += f & 16 ? d : -d; }
        else if (!(f & 16)) { v += buf.readInt16BE(q); q += 2; }
        xs.push(v);
      }
      v = 0;
      for (const f of flags) {
        if (f & 4) { const d = buf[q++]; v += f & 32 ? d : -d; }
        else if (!(f & 32)) { v += buf.readInt16BE(q); q += 2; }
        ys.push(v);
      }
      const out = [];
      let s = 0;
      for (const e of endPts) {
        const c = [];
        for (let i = s; i <= e; i++) c.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) });
        out.push(c);
        s = e + 1;
      }
      return out;
    }
    // 复合字形
    const out = [];
    let q = p + 10, more = true;
    while (more) {
      const fl = u16(q), gi = u16(q + 2);
      q += 4;
      let dx, dy;
      if (fl & 1) { dx = buf.readInt16BE(q); dy = buf.readInt16BE(q + 2); q += 4; }
      else { dx = buf.readInt8(q); dy = buf.readInt8(q + 1); q += 2; }
      let a1 = 1, b1 = 0, c1 = 0, d1 = 1;
      const f2 = (o) => buf.readInt16BE(o) / 16384;
      if (fl & 8) { a1 = d1 = f2(q); q += 2; }
      else if (fl & 0x40) { a1 = f2(q); d1 = f2(q + 2); q += 4; }
      else if (fl & 0x80) { a1 = f2(q); b1 = f2(q + 2); c1 = f2(q + 4); d1 = f2(q + 6); q += 8; }
      if (!(fl & 2)) { dx = 0; dy = 0; }
      for (const c of contours(gi, depth + 1)) {
        out.push(c.map((pt) => ({ x: a1 * pt.x + c1 * pt.y + dx, y: b1 * pt.x + d1 * pt.y + dy, on: pt.on })));
      }
      more = !!(fl & 0x20);
    }
    return out;
  }

  // 输出路径指令（字体单位，y 向上）：M/L/Q/Z
  function glyphPath(g) {
    const cmds = [];
    for (const c of contours(g)) {
      if (!c.length) continue;
      const n = c.length;
      let start;
      let startIdx;
      if (c[0].on) { start = c[0]; startIdx = 0; }
      else if (c[n - 1].on) { start = c[n - 1]; startIdx = n - 1; }
      else { start = { x: (c[0].x + c[n - 1].x) / 2, y: (c[0].y + c[n - 1].y) / 2, on: true }; startIdx = -1; }
      cmds.push(['M', start.x, start.y]);
      let ctrl = null;
      const seq = [];
      for (let k = 1; k <= n; k++) {
        const idx = startIdx === -1 ? (k - 1) % n : (startIdx + k) % n;
        seq.push(c[idx]);
      }
      if (startIdx === -1) seq.push(start); // 回到起点
      for (const pt of seq) {
        if (pt.on) {
          if (ctrl) { cmds.push(['Q', ctrl.x, ctrl.y, pt.x, pt.y]); ctrl = null; }
          else cmds.push(['L', pt.x, pt.y]);
        } else {
          if (ctrl) {
            const mx = (ctrl.x + pt.x) / 2, my = (ctrl.y + pt.y) / 2;
            cmds.push(['Q', ctrl.x, ctrl.y, mx, my]);
          }
          ctrl = pt;
        }
      }
      if (ctrl) cmds.push(['Q', ctrl.x, ctrl.y, start.x, start.y]);
      cmds.push(['Z']);
    }
    return cmds;
  }
  return { upm, numGlyphs, ascender, descender, cmapLookup, advance, glyphPath };
}

// ---------- 字体注册表 ----------
const ROLE_FILES = {
  display: ['ZhuqueFangsong-Regular.ttf', 'NotoSerifSC-Regular.ttf', 'NotoSansSC-Medium.ttf', 'NotoSansSC-Regular.ttf'],
  sans: ['NotoSansSC-Regular.ttf'],
  sansMed: ['NotoSansSC-Medium.ttf', 'NotoSansSC-Regular.ttf'],
  sansBold: ['NotoSansSC-Bold.ttf', 'NotoSansSC-Medium.ttf', 'NotoSansSC-Regular.ttf'],
};
export const CSS_FAMILY = {
  display: "'Zhuque Fangsong (technical preview)','ZhuqueFangsong','PingFang SC','Hiragino Sans GB','Noto Serif CJK SC','Source Han Serif SC','Noto Serif SC','Songti SC','Microsoft YaHei',serif",
  sans: "'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Source Han Sans SC','Noto Sans SC','Microsoft YaHei','WenQuanYi Micro Hei',sans-serif",
  sansMed: "'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Source Han Sans SC','Noto Sans SC','Microsoft YaHei','WenQuanYi Micro Hei',sans-serif",
  sansBold: "'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Source Han Sans SC','Noto Sans SC','Microsoft YaHei','WenQuanYi Micro Hei',sans-serif",
};
export const CSS_WEIGHT = { display: 400, sans: 400, sansMed: 500, sansBold: 700 };

function fontDirs() {
  return [
    process.env.SAIG_FONT_DIR,
    join(homedir(), 'Library/Fonts'),
    '/Library/Fonts',
    '/usr/share/fonts/truetype/noto',
    '/usr/share/fonts/opentype/noto',
    '/usr/share/fonts/truetype',
    '/usr/local/share/fonts',
    join(homedir(), '.fonts'),
    join(homedir(), '.local/share/fonts'),
    join(ROOT, 'fonts'),
  ].filter(Boolean);
}

let registry = null;
export function getFonts() {
  if (registry) return registry;
  const cache = new Map();
  const roles = {};
  const disabled = process.env.SAIG_NO_FONT_OUTLINE === '1';
  if (!disabled) {
    for (const [role, files] of Object.entries(ROLE_FILES)) {
      for (const f of files) {
        let hit = null;
        for (const d of fontDirs()) {
          const p = join(d, f);
          if (existsSync(p)) { hit = p; break; }
        }
        if (!hit) continue;
        try {
          if (!cache.has(hit)) cache.set(hit, { file: f, path: hit, bundled: hit.startsWith(join(ROOT, 'fonts')), ...parseTTF(readFileSync(hit)) });
          roles[role] = cache.get(hit);
          break;
        } catch { /* 非 glyf 字体，跳过 */ }
      }
    }
    // 只要至少加载到一个开源 TrueType 字体，缺失角色平滑复用已有角色，避免因少单个字重而整体退回缺字模式
    const anySans = roles.sans || roles.sansMed || roles.sansBold || roles.display;
    if (anySans) {
      roles.sans ??= anySans;
      roles.sansMed ??= roles.sans;
      roles.sansBold ??= roles.sansMed || roles.sans;
      roles.display ??= roles.sans;
    }
  }
  const outline = Boolean(roles.sans);
  registry = { outline, roles, glyphCache: new Map() };
  return registry;
}
export function resetFonts() { registry = null; }

export function fontInfo() {
  const r = getFonts();
  const bundled = Object.values(r.roles).some((v) => v.bundled);
  return {
    mode: r.outline ? 'outline' : 'fallback',
    bundled,
    roles: Object.fromEntries(Object.entries(r.roles).map(([k, v]) => [k, v.file])),
    note: r.outline
      ? (bundled
        ? '文字已转曲（项目内置 SIL OFL 1.1 常用字库轮廓），跨平台与印厂零缺字'
        : '文字已转曲（SIL OFL 1.1 开源字体轮廓），印厂无需安装字体')
      : '未找到开源字体文件，SVG 使用全平台安全中文字体栈、PDF 使用 STSong-Light 标准 CJK 字体',
  };
}

const isWide = (cp) => cp >= 0x2e80 || (cp >= 0x3000 && cp <= 0x303f);
// 字形：返回 {adv(em 比例), key, path(字体单位), upm}，缺字时尝试其它角色
export function glyphFor(role, ch) {
  const r = getFonts();
  const cp = ch.codePointAt(0);
  if (!r.outline) return { adv: isWide(cp) ? 1 : (ch === ' ' ? 0.3 : 0.55), key: null };
  const order = [role, 'sans', 'sansMed', 'sansBold', 'display'];
  const tried = new Set();
  for (const ro of order) {
    const f = r.roles[ro];
    if (!f || tried.has(f.path)) continue;
    tried.add(f.path);
    const g = f.cmapLookup(cp);
    if (!g && ch !== ' ') continue;
    const key = `${f.file}#${g}`;
    let ent = r.glyphCache.get(key);
    if (!ent) {
      ent = { key, id: 'g' + (f.file.startsWith('Zhuque') ? 'z' : f.file.includes('Bold') ? 'b' : f.file.includes('Medium') ? 'm' : 'r') + g, upm: f.upm, adv: f.advance(g) / f.upm, path: f.glyphPath(g) };
      r.glyphCache.set(key, ent);
    }
    return ent;
  }
  return { adv: isWide(cp) ? 1 : 0.55, key: null, missing: true };
}

export function checkGlyphCoverage(texts, role = 'sans') {
  const r = getFonts();
  const seen = new Set();
  const missing = [];
  for (const t of [].concat(texts || [])) {
    for (const ch of [...String(t ?? '')]) {
      if (!ch.trim() || seen.has(ch)) continue;
      seen.add(ch);
      if (r.outline) {
        const gl = glyphFor(role, ch);
        if (gl.missing || !gl.key || !gl.path?.length) missing.push(ch);
      }
    }
  }
  return {
    ok: missing.length === 0,
    mode: r.outline ? 'outline' : 'fallback',
    totalChars: seen.size,
    coveredChars: seen.size - missing.length,
    missingChars: missing,
  };
}

export function measure(text, role, size, ls = 0) {
  let w = 0;
  const chars = [...String(text)];
  for (const ch of chars) w += glyphFor(role, ch).adv * size;
  return w + ls * Math.max(0, chars.length - 1);
}

// 按宽度断行（中文逐字、英文按词）
export function wrap(text, role, size, maxW, ls = 0) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    const tokens = para.match(/[A-Za-z0-9¥%.\-+/:]+|\s|./gu) || [''];
    for (const tk of tokens) {
      const cand = line + tk;
      if (line && measure(cand.trimEnd(), role, size, ls) > maxW && !/^[，。、；：！？）」』》,.!?;:]$/.test(tk)) {
        out.push(line.trimEnd());
        line = tk.trimStart();
      } else line = cand;
    }
    out.push(line.trimEnd());
  }
  return out;
}
