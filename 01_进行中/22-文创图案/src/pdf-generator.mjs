import { printParts } from './print-layout.mjs';
import { drawVectors } from './pdf-art.mjs';

import {
  AIGC_LABEL,
  AIGC_SHORT,
  PRODUCT_SPECS
} from './presets.mjs';

export const MM_TO_PT = 72 / 25.4;

function pt(mm) {
  return Number((mm * MM_TO_PT).toFixed(3));
}

function encodeInfoUtf16(str) {
  return `<FEFF${Buffer.from(str,'utf16le').swap16().toString('hex')}>`;
}

export function generatePrintPdf(productId, pattern, themeSpec, palette) {
  const spec = PRODUCT_SPECS[productId];
  if (!spec) {
    throw new Error(`Unsupported productId: ${productId}`);
  }

  const wPt = pt(spec.totalWidthMm);
  const hPt = pt(spec.totalHeightMm);
  const bPt = pt(spec.bleedMm);
  const sPt = pt(spec.bleedMm + spec.safeInsetMm);
  const mediaBox = `[0 0 ${wPt} ${hPt}]`;
  const bleedBox = `[0 0 ${wPt} ${hPt}]`;
  const trimBox = `[${bPt} ${bPt} ${pt(spec.totalWidthMm - spec.bleedMm)} ${pt(spec.totalHeightMm - spec.bleedMm)}]`;
  const artBox = `[${sPt} ${sPt} ${pt(spec.totalWidthMm - spec.bleedMm - spec.safeInsetMm)} ${pt(spec.totalHeightMm - spec.bleedMm - spec.safeInsetMm)}]`;

  const pages = (productId === 'postcard' ? ['front','back'] : ['front'])
    .map(side => printParts(productId,pattern,themeSpec,palette,side));

  // Build PDF objects with exact byte-offset tracking
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length; // 1-based object number
  };

  // Obj 1: Catalog (placeholder updated after Pages obj known)
  const catalogId = addObj('');
  // Obj 2: Pages (placeholder updated after Page objs known)
  const pagesId = addObj('');
  // Obj 3: document metadata
  const stream = (data, dict='') => addObj(`<< ${dict} /Length ${Buffer.byteLength(data)} >>\nstream\n${data}\nendstream`);
  const metadataId = stream(pages[0].metadata, '/Type /Metadata /Subtype /XML');
  // Obj 4: CJK Type0 font referencing CIDFont Obj 5 (renders Chinese natively in Preview/Acrobat/Chrome)
  const fontCjkId = addObj('<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [5 0 R] >>');
  // Obj 5: CIDFontType0
  addObj(
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /DW 1000 /W [1 95 500] /FontDescriptor 6 0 R >>'
  );
  // Obj 6: FontDescriptor
  addObj(
    '<< /Type /FontDescriptor /FontName /STSong-Light /Flags 4 /FontBBox [-250 -143 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 750 /StemV 80 >>'
  );

  // Page & Content objects
  const pageIds = [];
  for (const page of pages) {
    const opacities = new Map();
    const render = svg => drawVectors(svg,hPt,MM_TO_PT,opacities,palette);
    const contentId = stream(render(page.art));
    const guides = render(page.guides);
    const states = Array.from(opacities, ([key,value])=>`/${key} << /ca ${value} /CA ${value} >>`).join(' ');
    const resources = `/Resources << /Font << /F2 ${fontCjkId} 0 R >> /ExtGState << ${states} >> >>`;
    // Print flag is unset. Production artwork contains no crop marks or proof labels.
    const form = stream(guides, `/Type /XObject /Subtype /Form /BBox ${mediaBox} ${resources}`);
    const notes = encodeInfoUtf16([page.note,...page.colors].join('\n'));
    const annotation = addObj(`<< /Type /Annot /Subtype /Stamp /F 0 /Rect ${mediaBox} /Contents ${notes} /AP << /N ${form} 0 R >> >>`);
    pageIds.push(addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${mediaBox} /BleedBox ${bleedBox} /TrimBox ${trimBox} /ArtBox ${artBox} ${resources} /Contents ${contentId} 0 R /Annots [${annotation} 0 R] >>`));
  }

  // Info metadata object (includes explicit AIGC label and provenance)
  const infoId = addObj(
    `<< /Title ${encodeInfoUtf16(`${themeSpec.name} - ${spec.name}印刷稿`)} /Author ${encodeInfoUtf16('SAIG 2026 老街文创图案设计助手')} /Subject ${encodeInfoUtf16(`${spec.printNote} | ${AIGC_LABEL}`)} /Keywords ${encodeInfoUtf16(`${AIGC_LABEL}, 选手原创程序矢量绘制, ${AIGC_SHORT}`)} /Creator (SAIG-2026-22-Local-PDF-Engine) >>`
  );

  objects[catalogId - 1] = `<< /Type /Catalog /Metadata ${metadataId} 0 R /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  // Assemble PDF binary buffer with exact UTF-8 byte offsets
  const chunks = [];
  let offset = 0;
  const push = (strOrBuf) => {
    const buf = Buffer.isBuffer(strOrBuf) ? strOrBuf : Buffer.from(strOrBuf, 'utf8');
    chunks.push(buf);
    offset += buf.length;
  };

  // Standard PDF 1.4 binary header + readable compliance comment
  push('%PDF-1.4\n');
  push(Buffer.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // % binary comment
  push(`% ${AIGC_LABEL} | ${AIGC_SHORT} | Trim ${spec.trimWidthMm}x${spec.trimHeightMm}mm + Bleed ${spec.bleedMm}mm\n`);

  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    push(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = offset;
  push(`xref\n0 ${objects.length + 1}\n`);
  push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  push(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return Buffer.concat(chunks);
}
