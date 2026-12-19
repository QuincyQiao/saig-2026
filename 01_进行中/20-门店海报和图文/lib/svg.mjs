// 场景图 -> SVG（文字转曲，字形复用 <defs>/<use>；保留 data-text 便于检索与合规扫描）
import { getFonts, CSS_FAMILY, CSS_WEIGHT } from './fonts.mjs';
import { layoutText, collectText } from './scene.mjs';
import { aigcMeta, AI_LABEL, ORIGINAL_DECLARATION } from './aigc.mjs';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (v) => +(+v).toFixed(3);

export function cmdsToD(cmds) {
  return cmds.map((c) => c[0] + (c.length > 1 ? c.slice(1).map(f).join(' ') : '')).join('');
}

export function renderSVG(doc) {
  const fonts = getFonts();
  const defs = [];
  const glyphDefs = new Map();
  let gid = 0;
  const newId = (p) => `${p}${++gid}`;

  function paint(p) {
    if (!p || p === 'none') return 'none';
    if (typeof p === 'string') return p;
    const id = newId('gr');
    const stops = p.stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');
    if (p.grad === 'linear') defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}">${stops}</linearGradient>`);
    else defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f(p.r)}">${stops}</radialGradient>`);
    return `url(#${id})`;
  }
  function style(n) {
    const a = [];
    a.push(`fill="${paint(n.fill ?? (n.t === 'text' ? '#000' : 'none'))}"`);
    if (n.rule === 'evenodd') a.push('fill-rule="evenodd"');
    if (n.stroke) {
      a.push(`stroke="${paint(n.stroke)}" stroke-width="${f(n.sw ?? 1)}"`);
      if (n.cap) a.push(`stroke-linecap="${n.cap}"`);
      if (n.join) a.push(`stroke-linejoin="${n.join}"`);
      if (n.dash) a.push(`stroke-dasharray="${n.dash.map(f).join(' ')}"`);
    }
    if (n.op != null && n.op !== 1) a.push(`opacity="${f(n.op)}"`);
    return a.join(' ');
  }
  function extra(n) {
    return n.attrs ? ' ' + Object.entries(n.attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ') : '';
  }
  function node(n) {
    if (!n) return '';
    if (n.t === 'path') return `<path d="${cmdsToD(n.d)}" ${style(n)}${extra(n)}/>`;
    if (n.t === 'g') {
      const a = [];
      if (n.tf) a.push(`transform="matrix(${n.tf.map(f).join(' ')})"`);
      if (n.op != null && n.op !== 1) a.push(`opacity="${f(n.op)}"`);
      if (n.clip) {
        const id = newId('cp');
        defs.push(`<clipPath id="${id}"><path d="${cmdsToD(n.clip)}"${n.clipRule === 'evenodd' ? ' clip-rule="evenodd"' : ''}/></clipPath>`);
        a.push(`clip-path="url(#${id})"`);
      }
      return `<g ${a.join(' ')}${extra(n)}>${n.children.map(node).join('')}</g>`;
    }
    if (n.t === 'rawSvg') {
      const a = [];
      if (n.tf) a.push(`transform="matrix(${n.tf.map(f).join(' ')})"`);
      if (n.op != null && n.op !== 1) a.push(`opacity="${f(n.op)}"`);
      return `<g ${a.join(' ')}${extra(n)}>${n.svg || ''}</g>`;
    }
    if (n.t === 'image') {
      if (!n.href) return '';
      const op = n.op != null && n.op !== 1 ? ` opacity="${f(n.op)}"` : '';
      return `<image x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="${f(n.h)}" href="${esc(n.href)}" preserveAspectRatio="${esc(n.preserveAspectRatio || 'xMidYMid slice')}"${op}${extra(n)}/>`;
    }
    if (n.t === 'text') return textNode(n);
    return '';
  }
  function textNode(n) {
    const common = `data-text="${esc(n.text)}" data-size="${f(n.size)}" data-font="${n.font}"${n.role ? ` data-role="${n.role}"` : ''}`;
    const fill = paint(n.fill);
    const op = n.op != null && n.op !== 1 ? ` opacity="${f(n.op)}"` : '';
    if (fonts.outline) {
      const { glyphs } = layoutText(n);
      const uses = [];
      const fam = CSS_FAMILY[n.font] || CSS_FAMILY.sans;
      const fallbackAttr = `font-family="${esc(fam)}" font-weight="${n.wt ? 700 : CSS_WEIGHT[n.font] || 400}" font-size="${f(n.size)}"`;
      for (const p of glyphs) {
        if (p.gl.key && p.gl.path.length) {
          if (!glyphDefs.has(p.gl.id)) glyphDefs.set(p.gl.id, `<path id="${p.gl.id}" d="${cmdsToD(p.gl.path)}"/>`);
          const s = n.size / p.gl.upm;
          uses.push(`<use href="#${p.gl.id}" transform="matrix(${f(s)} 0 0 ${f(-s)} ${f(p.x)} ${f(p.y)})"/>`);
        } else if (p.ch.trim()) {
          // 极端生僻字兜底：绝不静默丢字，改用全平台安全中文字体回退链绘制单字
          uses.push(`<text x="${f(p.x)}" y="${f(p.y)}" ${fallbackAttr} fill="${fill}">${esc(p.ch)}</text>`);
        }
      }
      const wt = n.wt ? ` stroke="${fill}" stroke-width="${f(n.wt * 1000)}" stroke-linejoin="round"` : '';
      return `<g ${common} aria-label="${esc(n.text)}" fill="${fill}"${wt}${op}>${uses.join('')}</g>`;
    }
    const fam = CSS_FAMILY[n.font] || CSS_FAMILY.sans;
    const base = `font-family="${esc(fam)}" font-weight="${n.wt ? 700 : CSS_WEIGHT[n.font] || 400}" font-size="${f(n.size)}" fill="${fill}"${op}`;
    if (n.dir === 'v') {
      const { glyphs } = layoutText(n);
      return `<g ${common}>${glyphs.map((p) => `<text x="${f(n.x)}" y="${f(p.y)}" text-anchor="middle" ${base}>${esc(p.ch)}</text>`).join('')}</g>`;
    }
    const anchor = n.anchor && n.anchor !== 'start' ? ` text-anchor="${n.anchor}"` : '';
    const ls = n.ls ? ` letter-spacing="${f(n.ls)}"` : '';
    return `<text x="${f(n.x)}" y="${f(n.y)}" ${common}${anchor}${ls} ${base}>${esc(n.text)}</text>`;
  }

  const body = doc.nodes.map(node).join('\n');
  const allText = collectText(doc.nodes).join('\n');
  const meta = aigcMeta(doc, allText);
  const unit = doc.unit === 'mm' ? 'mm' : '';
  const W = doc.width, H = doc.height;
  const trimInfo = doc.bleed
    ? `成品 ${doc.trimW}×${doc.trimH}${doc.unit} · 四边出血 ${doc.bleed}${doc.unit} · 含出血 ${W}×${H}${doc.unit}`
    : `${W}×${H}${doc.unit}`;
  const marks = doc.bleed ? trimGuides(doc) : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}${unit}" height="${H}${unit}" viewBox="0 0 ${W} ${H}" data-aigc="${esc(AI_LABEL)}" data-doc="${doc.id}" data-kind="${doc.kind}" data-trim="${doc.trimW}x${doc.trimH}" data-bleed="${doc.bleed || 0}" data-unit="${doc.unit}">
<title>${esc(doc.title)}</title>
<desc>${esc(AI_LABEL)}｜${esc(trimInfo)}｜${esc(ORIGINAL_DECLARATION)}</desc>
<metadata>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:aigc="urn:gb45438:aigc">
<rdf:Description rdf:about="">
<dc:title>${esc(doc.title)}</dc:title>
<dc:creator>${esc(meta.ContentProducer)}</dc:creator>
<dc:rights>${esc(ORIGINAL_DECLARATION)}</dc:rights>
<dc:description>${esc(AI_LABEL)}</dc:description>
<aigc:AIGC>${esc(JSON.stringify(meta))}</aigc:AIGC>
</rdf:Description>
</rdf:RDF>
</metadata>
<defs>${[...glyphDefs.values()].join('')}${defs.join('')}</defs>
${body}
${marks}
</svg>
`;
}

// SVG 中用非打印辅助层标注成品线（id=trim-guides，默认隐藏，可在 Illustrator/Inkscape 中显示）
function trimGuides(doc) {
  const b = doc.bleed;
  return `<g id="trim-guides" data-role="trim-guides" display="none" fill="none" stroke="#00AEEF" stroke-width="0.3"><rect x="${b}" y="${b}" width="${doc.trimW}" height="${doc.trimH}"/></g>`;
}
