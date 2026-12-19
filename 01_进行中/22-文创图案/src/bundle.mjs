import { crc32 } from 'node:zlib';
import { PRODUCT_SPECS } from './presets.mjs';
import { generatePrintPdf } from './pdf-generator.mjs';
import { generatePrintSvg } from './print-layout.mjs';
import { exportProvenanceCsv, exportProvenanceMarkdown } from './compliance.mjs';

// ZIP32, Store method. Only fixed product/style IDs are used as paths.
export function buildBundle(project) {
  const files = [], directory = [];
  let offset = 0;
  function add(name, bytes) {
    const path = Buffer.from(name);
    const data = Buffer.from(bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20,4);
    header.writeUInt16LE(0x800,6);
    const date = new Date(project.createdAt);
    header.writeUInt16LE(((date.getUTCFullYear()-1980)<<9) | ((date.getUTCMonth()+1)<<5) | date.getUTCDate(),12);
    header.writeUInt32LE(crc32(data),14);
    header.writeUInt32LE(data.length,18);
    header.writeUInt32LE(data.length,22);
    header.writeUInt16LE(path.length,26);
    files.push(header,path,data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    entry.writeUInt16LE(20,4);
    header.copy(entry,6,4);
    entry.writeUInt32LE(offset,42);
    directory.push(entry,path);
    offset += header.length+path.length+data.length;
  }

  for (const pattern of project.patterns) {
    for (const product of Object.values(PRODUCT_SPECS)) {
      const key = `${pattern.styleId}/${product.id}-${product.trimWidthMm}x${product.trimHeightMm}mm`;
      const args = [product.id,pattern,project.themeSpec,project.palette];
      add(key+'.svg',generatePrintSvg(...args,{showGuides:false}));
      if (product.id==='postcard') add(key+'-back.svg',generatePrintSvg(...args,{side:'back',showGuides:false}));
      add(key+'.pdf',generatePrintPdf(...args));
    }
  }
  add('素材来源与版权自查表.csv',exportProvenanceCsv(project.provenance));
  add('素材来源与版权自查表.md',exportProvenanceMarkdown(project,project.provenance));
  const central=Buffer.concat(directory);
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length/2,8);
  end.writeUInt16LE(directory.length/2,10);
  end.writeUInt32LE(central.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...files,central,end]);
}
