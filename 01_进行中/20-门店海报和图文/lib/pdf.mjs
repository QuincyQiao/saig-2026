// 纯 Node 二进制 PDF 生成器（零依赖）：
//  - MediaBox（含裁切标记区）/ BleedBox（含 3mm 出血）/ TrimBox（成品尺寸）
//  - 四角裁切线使用 /Separation /All 套准色
//  - 文字转曲：字形轮廓作为 Form XObject 复用（无需嵌入/安装字体）
//  - Info 字典 + XMP 元数据写入 AIGC 隐式标识
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { getFonts } from './fonts.mjs';
import { layoutText, collectText, text as textNode } from './scene.mjs';
import { aigcMeta, AI_LABEL, ORIGINAL_DECLARATION } from './aigc.mjs';

const n3 = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};
function rgb(c) {
  let h = String(c).replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const v = parseInt(h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => n3(x / 255));
}
const utf16hex = (s) => {
  let h = 'FEFF';
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (cp > 0xffff) {
      const v = cp - 0x10000;
      h += (0xd800 + (v >> 10)).toString(16).padStart(4, '0') + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0');
    } else h += cp.toString(16).padStart(4, '0');
  }
  return `<${h.toUpperCase()}>`;
};
const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const UNIT_PT = { mm: 72 / 25.4, px: 0.75 };

export function renderPDF(docs, opts = {}) {
  const fonts = getFonts();
  const objs = []; // index = objnum-1, value = Buffer | string
  const alloc = () => { objs.push(null); return objs.length; };
  const set = (num, v) => { objs[num - 1] = v; };
  const stream = (dict, data, compress = true) => {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1');
    const body = compress ? deflateSync(raw) : raw;
    return Buffer.concat([
      Buffer.from(`<< ${dict} /Length ${body.length}${compress ? ' /Filter /FlateDecode' : ''} >>\nstream\n`, 'latin1'),
      body,
      Buffer.from('\nendstream', 'latin1'),
    ]);
  };

  const catalog = alloc();
  const pagesNum = alloc();
  const infoNum = alloc();
  const xmpNum = alloc();
  const gsMap = new Map(); // alpha -> {name, num}
  const glyphForms = new Map(); // key -> {name,num}
  const shadings = []; // {name,num}
  let fontNum = null;
  let sepNum = null;

  const gsName = (a) => {
    const k = n3(a);
    if (!gsMap.has(k)) { const num = alloc(); set(num, `<< /Type /ExtGState /ca ${k} /CA ${k} >>`); gsMap.set(k, { name: `GS${gsMap.size}`, num }); }
    return gsMap.get(k).name;
  };
  const glyphForm = (gl, bold) => {
    const key = gl.id + (bold ? 'B' : '');
    if (!glyphForms.has(key)) {
      const num = alloc();
      let ops = '';
      let cx = 0, cy = 0;
      for (const c of gl.path) {
        if (c[0] === 'M') { ops += `${c[1]} ${c[2]} m\n`; cx = c[1]; cy = c[2]; }
        else if (c[0] === 'L') { ops += `${c[1]} ${c[2]} l\n`; cx = c[1]; cy = c[2]; }
        else if (c[0] === 'Q') {
          const [qx, qy, x, y] = c.slice(1);
          ops += `${n3(cx + (2 / 3) * (qx - cx))} ${n3(cy + (2 / 3) * (qy - cy))} ${n3(x + (2 / 3) * (qx - x))} ${n3(y + (2 / 3) * (qy - y))} ${x} ${y} c\n`;
          cx = x; cy = y;
        } else if (c[0] === 'Z') ops += 'h\n';
      }
      ops += bold ? 'B\n' : 'f\n';
      const u = gl.upm || 1000;
      set(num, stream(`/Type /XObject /Subtype /Form /BBox [${-u} ${-u} ${u * 3} ${u * 3}] /Resources << >>`, ops));
      glyphForms.set(key, { name: `G${glyphForms.size}`, num });
    }
    return glyphForms.get(key).name;
  };
  const emitDotGlyph = (out, p, n) => {
    const r = Math.max(0.25, n.size * 0.088);
    const cx = p.x + p.gl.adv * n.size * 0.5;
    const cy = p.y - n.size * 0.34;
    const k = 0.5522847498 * r;
    out.push(
      `${n3(cx + r)} ${n3(cy)} m\n`
      + `${n3(cx + r)} ${n3(cy + k)} ${n3(cx + k)} ${n3(cy + r)} ${n3(cx)} ${n3(cy + r)} c\n`
      + `${n3(cx - k)} ${n3(cy + r)} ${n3(cx - r)} ${n3(cy + k)} ${n3(cx - r)} ${n3(cy)} c\n`
      + `${n3(cx - r)} ${n3(cy - k)} ${n3(cx - k)} ${n3(cy - r)} ${n3(cx)} ${n3(cy - r)} c\n`
      + `${n3(cx + k)} ${n3(cy - r)} ${n3(cx + r)} ${n3(cy - k)} ${n3(cx + r)} ${n3(cy)} c\n`
      + 'h f\n'
    );
  };
  const emitFallbackGlyphs = (out, list, n) => {
    const textGlyphs = [];
    for (const p of list) {
      if (p.ch === '·' || p.ch === '•') {
        emitDotGlyph(out, p, n);
        continue;
      }
      const cp = p.ch.codePointAt(0);
      if (cp <= 0xffff) textGlyphs.push({ p, cp });
    }
    if (!textGlyphs.length) return;
    if (!fontNum) fontNum = makeFallbackFont();
    out.push(`BT /F1 1 Tf ${n.wt ? `2 Tr ${n3(n.wt * n.size)} w ` : ''}\n`);
    for (const { p, cp } of textGlyphs) {
      out.push(`${n3(n.size)} 0 0 ${n3(-n.size)} ${n3(p.x)} ${n3(p.y)} Tm <${cp.toString(16).padStart(4, '0')}> Tj\n`);
    }
    out.push('ET\n');
  };
  const shading = (p) => {
    let stops = p.stops.map((s) => [s[0], s[1]]);
    if (stops[0][0] > 0) stops = [[0, stops[0][1]], ...stops];
    if (stops[stops.length - 1][0] < 1) stops = [...stops, [1, stops[stops.length - 1][1]]];
    const fn = (a, b) => `<< /FunctionType 2 /Domain [0 1] /C0 [${rgb(a).join(' ')}] /C1 [${rgb(b).join(' ')}] /N 1 >>`;
    let func;
    if (stops.length === 2) func = fn(stops[0][1], stops[1][1]);
    else {
      const fs = [], bounds = [], enc = [];
      for (let i = 0; i < stops.length - 1; i++) {
        fs.push(fn(stops[i][1], stops[i + 1][1]));
        if (i > 0) bounds.push(n3(stops[i][0]));
        enc.push('0 1');
      }
      func = `<< /FunctionType 3 /Domain [0 1] /Functions [${fs.join(' ')}] /Bounds [${bounds.join(' ')}] /Encode [${enc.join(' ')}] >>`;
    }
    const coords = p.grad === 'linear'
      ? `/ShadingType 2 /Coords [${[p.x1, p.y1, p.x2, p.y2].map(n3).join(' ')}]`
      : `/ShadingType 3 /Coords [${[p.cx, p.cy, 0, p.cx, p.cy, p.r].map(n3).join(' ')}]`;
    const num = alloc();
    set(num, `<< ${coords} /ColorSpace /DeviceRGB /Function ${func} /Extend [true true] >>`);
    const name = `Sh${shadings.length}`;
    shadings.push({ name, num });
    return name;
  };
  const pathOps = (cmds) => {
    let s = '', cx = 0, cy = 0;
    for (const c of cmds) {
      if (c[0] === 'M') { s += `${n3(c[1])} ${n3(c[2])} m\n`; cx = c[1]; cy = c[2]; }
      else if (c[0] === 'L') { s += `${n3(c[1])} ${n3(c[2])} l\n`; cx = c[1]; cy = c[2]; }
      else if (c[0] === 'C') { s += `${c.slice(1).map(n3).join(' ')} c\n`; cx = c[5]; cy = c[6]; }
      else if (c[0] === 'Q') {
        const [qx, qy, x, y] = c.slice(1);
        s += `${n3(cx + (2 / 3) * (qx - cx))} ${n3(cy + (2 / 3) * (qy - cy))} ${n3(x + (2 / 3) * (qx - x))} ${n3(y + (2 / 3) * (qy - y))} ${n3(x)} ${n3(y)} c\n`;
        cx = x; cy = y;
      } else if (c[0] === 'Z') s += 'h\n';
    }
    return s;
  };

  function emit(n, alpha, out) {
    if (!n) return;
    const a = alpha * (n.op ?? 1);
    if (n.t === 'g') {
      out.push('q\n');
      if (n.tf) out.push(`${n.tf.map(n3).join(' ')} cm\n`);
      if (n.clip) out.push(pathOps(n.clip) + (n.clipRule === 'evenodd' ? 'W* n\n' : 'W n\n'));
      for (const c of n.children) emit(c, a, out);
      out.push('Q\n');
      return;
    }
    if (n.t === 'rawSvg') {
      out.push('q\n');
      if (n.tf) out.push(`${n.tf.map(n3).join(' ')} cm\n`);
      for (const c of n.children || []) emit(c, a, out);
      out.push('Q\n');
      return;
    }
    if (n.t === 'path') {
      out.push('q\n');
      if (a < 0.999) out.push(`/${gsName(a)} gs\n`);
      const po = pathOps(n.d);
      const fill = n.fill && n.fill !== 'none' ? n.fill : null;
      const eo = n.rule === 'evenodd' ? '*' : '';
      if (fill && typeof fill === 'object') {
        out.push(`q\n${po}W${eo} n\n/${shading(fill)} sh\nQ\n`);
      }
      if (n.stroke) {
        out.push(`${rgb(n.stroke).join(' ')} RG ${n3(n.sw ?? 1)} w\n`);
        if (n.cap === 'round') out.push('1 J\n');
        if (n.join === 'round') out.push('1 j\n');
        if (n.dash) out.push(`[${n.dash.map(n3).join(' ')}] 0 d\n`);
      }
      if (fill && typeof fill === 'string') out.push(`${rgb(fill).join(' ')} rg\n` + po + (n.stroke ? `B${eo}\n` : `f${eo}\n`));
      else if (n.stroke) out.push(po + 'S\n');
      out.push('Q\n');
      return;
    }
    if (n.t === 'text') {
      const { glyphs } = layoutText(n);
      const col = rgb(typeof n.fill === 'string' ? n.fill : '#000000').join(' ');
      out.push('q\n');
      if (a < 0.999) out.push(`/${gsName(a)} gs\n`);
      out.push(`${col} rg\n`);
      if (n.wt) out.push(`${col} RG 1 j\n`);
      if (fonts.outline) {
        const missing = [];
        for (const p of glyphs) {
          if (p.gl.key && p.gl.path.length) {
            const s = n.size / p.gl.upm;
            out.push(`q ${n3(s)} 0 0 ${n3(-s)} ${n3(p.x)} ${n3(p.y)} cm ${n.wt ? `${n3(n.wt * p.gl.upm)} w ` : ''}/${glyphForm(p.gl, !!n.wt)} Do Q\n`);
          } else if (p.ch.trim()) {
            // 极端生僻字绝不丢弃：自动切回 CJK 字体绘制该单字
            missing.push(p);
          }
        }
        if (missing.length) emitFallbackGlyphs(out, missing, n);
      } else {
        emitFallbackGlyphs(out, glyphs, n);
      }
      out.push('Q\n');
    }
  }
  function makeFallbackFont() {
    const desc = alloc(), cid = alloc(), f = alloc();
    set(desc, `<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>`);
    set(cid, `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor ${desc} 0 R /DW 1000 /W [1 95 500 814 939 500 7712 7716 500] >>`);
    set(f, `<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light-UniGB-UCS2-H /Encoding /UniGB-UCS2-H /DescendantFonts [${cid} 0 R] >>`);
    return f;
  }
  function separationAll() {
    if (!sepNum) {
      sepNum = alloc();
      set(sepNum, `[/Separation /All /DeviceCMYK << /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [1 1 1 1] /N 1 >>]`);
    }
    return sepNum;
  }

  const pageNums = [];
  const allText = [];
  for (const doc of docs) {
    const k = UNIT_PT[doc.unit] || 1;
    const b = doc.bleed || 0;
    const slug = b ? (doc.unit === 'mm' ? 12 : 30) : 0;
    const W = doc.width, H = doc.height;
    const PW = (W + 2 * slug) * k, PH = (H + 2 * slug) * k;
    const out = [`q ${n3(k)} 0 0 ${n3(-k)} ${n3(slug * k)} ${n3(PH - slug * k)} cm\n`];
    out.push(`q 0 0 ${n3(W)} ${n3(H)} re W n\n`); // 仅保留出血范围内的画面
    for (const n of doc.nodes) emit(n, 1, out);
    out.push('Q\n');
    if (b) {
      // 裁切线：距成品线 b+0.5mm 起，长 7mm，套准色 0.25pt
      separationAll();
      const off = b + 0.5, len = 7;
      const lw = 0.25 / k;
      const T = b, L = b, R = b + doc.trimW, B = b + doc.trimH;
      let m = `q /CSAll CS 1 SCN ${n3(lw)} w\n`;
      for (const [x, y, sx, sy] of [[L, T, -1, -1], [R, T, 1, -1], [L, B, -1, 1], [R, B, 1, 1]]) {
        m += `${n3(x + sx * off)} ${n3(y)} m ${n3(x + sx * (off + len))} ${n3(y)} l S\n`;
        m += `${n3(x)} ${n3(y + sy * off)} m ${n3(x)} ${n3(y + sy * (off + len))} l S\n`;
      }
      m += 'Q\n';
      out.push(m);
      const info = `${doc.title} ｜ 成品 ${doc.trimW}×${doc.trimH}${doc.unit} ｜ 出血 ${b}${doc.unit} ｜ ${AI_LABEL}`;
      emit(textNode(L, -4.2, info, { size: doc.unit === 'mm' ? 2.6 : 8, font: 'sans', fill: '#333333' }), 1, out);
    }
    out.push('Q\n');
    const content = alloc();
    set(content, stream('', out.join('')));
    const pn = alloc();
    pageNums.push({ pn, content, box: { PW, PH, slug, k, b, W, H, doc } });
    allText.push(...collectText(doc.nodes));
  }

  // 资源（所有页共享）
  const res = [];
  if (gsMap.size) res.push(`/ExtGState << ${[...gsMap.values()].map((x) => `/${x.name} ${x.num} 0 R`).join(' ')} >>`);
  if (glyphForms.size) res.push(`/XObject << ${[...glyphForms.values()].map((x) => `/${x.name} ${x.num} 0 R`).join(' ')} >>`);
  if (shadings.length) res.push(`/Shading << ${shadings.map((x) => `/${x.name} ${x.num} 0 R`).join(' ')} >>`);
  if (fontNum) res.push(`/Font << /F1 ${fontNum} 0 R >>`);
  if (sepNum) res.push(`/ColorSpace << /CSAll ${sepNum} 0 R >>`);
  const resNum = alloc();
  set(resNum, `<< /ProcSet [/PDF /Text] ${res.join(' ')} >>`);

  for (const { pn, content, box } of pageNums) {
    const { PW, PH, slug, k, b, W, H, doc } = box;
    const bb = [slug * k, slug * k, (slug + W) * k, (slug + H) * k].map(n3).join(' ');
    const tb = [(slug + b) * k, (slug + b) * k, (slug + W - b) * k, (slug + H - b) * k].map(n3).join(' ');
    set(pn, `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${n3(PW)} ${n3(PH)}] /BleedBox [${bb}] /TrimBox [${tb}] /ArtBox [${tb}] /Resources ${resNum} 0 R /Contents ${content} 0 R >>`);
    void doc;
  }
  set(pagesNum, `<< /Type /Pages /Kids [${pageNums.map((p) => `${p.pn} 0 R`).join(' ')}] /Count ${pageNums.length} >>`);

  const first = docs[0];
  const title = opts.title || first.title;
  const meta = aigcMeta({ id: opts.id || first.id }, allText.join('\n'));
  const now = new Date(opts.date || Date.now());
  const pad = (v) => String(v).padStart(2, '0');
  const pdfDate = `D:${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  set(infoNum, `<< /Title ${utf16hex(title)} /Author ${utf16hex('陶仙居鱼籽炸酱面（自拟菜品素材 · 原创矢量）')} /Subject ${utf16hex(AI_LABEL + '｜' + ORIGINAL_DECLARATION)} /Keywords ${utf16hex('AIGC; AI生成; AI辅助生成; 人工智能生成合成内容标识; GB 45438-2025')} /Creator ${utf16hex(meta.ContentProducer)} /Producer (SAIG20 pure-node-pdf 1.0) /AIGC ${utf16hex(JSON.stringify(meta))} /CreationDate (${pdfDate}) /ModDate (${pdfDate}) /Trapped /False >>`);
  const iso = now.toISOString();
  const xmp = `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:aigc="urn:gb45438:aigc">
<dc:format>application/pdf</dc:format>
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(title)}</rdf:li></rdf:Alt></dc:title>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(AI_LABEL)}</rdf:li></rdf:Alt></dc:description>
<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xmlEsc(ORIGINAL_DECLARATION)}</rdf:li></rdf:Alt></dc:rights>
<pdf:Keywords>AIGC; AI生成; AI辅助生成; 人工智能生成合成内容标识</pdf:Keywords>
<pdf:Producer>SAIG20 pure-node-pdf 1.0</pdf:Producer>
<xmp:CreatorTool>${xmlEsc(meta.ContentProducer)}</xmp:CreatorTool>
<xmp:CreateDate>${iso}</xmp:CreateDate>
<aigc:AIGC>${xmlEsc(JSON.stringify(meta))}</aigc:AIGC>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  set(xmpNum, stream('/Type /Metadata /Subtype /XML', Buffer.from(xmp, 'utf8'), false));
  set(catalog, `<< /Type /Catalog /Pages ${pagesNum} 0 R /Metadata ${xmpNum} 0 R /Lang (zh-CN) /ViewerPreferences << /DisplayDocTitle true >> >>`);

  // 序列化
  const parts = [Buffer.from('%PDF-1.6\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let pos = parts[0].length;
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(pos);
    const body = Buffer.isBuffer(o) ? o : Buffer.from(String(o ?? 'null'), 'latin1');
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), body, Buffer.from('\nendobj\n', 'latin1')]);
    parts.push(chunk);
    pos += chunk.length;
  });
  const id = createHash('md5').update(title + allText.join('')).digest('hex');
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${infoNum} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${pos}\n%%EOF\n`;
  parts.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(parts);
}

// 读取 PDF 中 Info 字典的 UTF-16 字符串（供测试/体检）
export function pdfInfo(buf) {
  const s = buf.toString('latin1');
  const out = {};
  const re = /\/(Title|Author|Subject|Keywords|Creator|AIGC) <FEFF([0-9A-F]*)>/g;
  let m;
  while ((m = re.exec(s))) {
    const hex = m[2];
    const b = Buffer.from(hex, 'hex');
    out[m[1]] = b.swap16().toString('utf16le');
  }
  const boxes = {};
  for (const k of ['MediaBox', 'BleedBox', 'TrimBox']) {
    const bm = new RegExp(`/${k} \\[([^\\]]+)\\]`).exec(s);
    if (bm) boxes[k] = bm[1].trim().split(/\s+/).map(Number);
  }
  const xmp = /<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/.exec(buf.toString('utf8'));
  return { info: out, boxes, xmp: xmp ? xmp[0] : '', pages: (s.match(/\/Type \/Page\b/g) || []).length };
}
