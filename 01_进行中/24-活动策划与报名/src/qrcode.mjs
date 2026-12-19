import {encodeQr} from './long-qr.mjs';
/**
 * 零依赖纯本地 ISO/IEC 18004 标准 QR Code 生成器（Byte 模式 · EC Level M · Version 1-7）
 * 输出可被真实手机相机扫描的矢量 SVG 或模块矩阵。
 */

// GF(256) 指数/对数表（本原多项式 x^8 + x^4 + x^3 + x^2 + 1 = 0x11D）
const EXP_TABLE = new Uint8Array(512);
const LOG_TABLE = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP_TABLE[i] = x;
    LOG_TABLE[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    EXP_TABLE[i] = EXP_TABLE[i - 255];
  }
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP_TABLE[LOG_TABLE[a] + LOG_TABLE[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP_TABLE[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return Array.from(res.slice(data.length));
}

// Version 1..7, EC Level M 参数表
// blocks: [[count, dataCodewordsPerBlock], ...], ecPerBlock, alignCenters
const VERSION_SPEC_M = {
  1: { totalData: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
  2: { totalData: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
  3: { totalData: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
  4: { totalData: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
  5: { totalData: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
  6: { totalData: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] },
  7: { totalData: 124, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38] }
};

// Format Info（EC Level M = 00，掩码 0..7 对应预计算 15-bit BCH + 0x5412 异或值）
const FORMAT_INFO_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0
];

// Version 7 的 18-bit 版本信息
const VERSION_INFO_7 = 0x07c94;

function chooseVersion(byteLen) {
  for (let v = 1; v <= 7; v++) {
    // Byte mode header: 4 bits mode + 8 bits len + 4 bits terminator <= 2 bytes
    const capacityBytes = VERSION_SPEC_M[v].totalData - 2;
    if (byteLen <= capacityBytes) return v;
  }
  return 7;
}

function encodeDataCodewords(bytes, version) {
  const spec = VERSION_SPEC_M[version];
  const maxBytes = spec.totalData - 2;
  const payload = bytes.slice(0, maxBytes);

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4);
  // Character count indicator (Version 1-9: 8 bits)
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);

  const totalBits = spec.totalData * 8;
  // Terminator (up to 4 zero bits)
  const term = Math.min(4, totalBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  // Pad bytes alternating 0xEC, 0x11
  let padToggle = true;
  while (codewords.length < spec.totalData) {
    codewords.push(padToggle ? 0xec : 0x11);
    padToggle = !padToggle;
  }

  // Split into RS blocks & interleave
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, dcw] of spec.blocks) {
    for (let i = 0; i < count; i++) {
      const slice = codewords.slice(offset, offset + dcw);
      offset += dcw;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
    }
  }

  const finalBytes = [];
  const maxDcw = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDcw; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalBytes.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      finalBytes.push(blk[i]);
    }
  }
  return finalBytes;
}

function createEmptyGrid(size) {
  return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
}

function drawFinder(grid, isFunc, r0, c0) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r][c] = inOuter && (isBorder || isCenter) ? 1 : 0;
      isFunc[r][c] = 1;
    }
  }
}

function drawAlignment(grid, isFunc, cr, cc) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = cr + dr;
      const c = cc + dc;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      grid[r][c] = dist === 2 || dist === 0 ? 1 : 0;
      isFunc[r][c] = 1;
    }
  }
}

function reserveFormatAndVersion(grid, isFunc, version) {
  const size = grid.length;
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = 1;
    isFunc[size - 1 - i][8] = 1;
  }
  // Dark module
  grid[size - 8][8] = 1;
  isFunc[size - 8][8] = 1;

  if (version === 7) {
    for (let i = 0; i < 18; i++) {
      const bit = (VERSION_INFO_7 >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      grid[a][b] = bit;
      isFunc[a][b] = 1;
      grid[b][a] = bit;
      isFunc[b][a] = 1;
    }
  }
}

function writeFormatInfo(grid, maskId) {
  const size = grid.length;
  const bits = FORMAT_INFO_M[maskId];
  const coords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];
  const coords2 = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
  ];
  for (let i = 0; i < 15; i++) {
    const bit = (bits >>> (14 - i)) & 1;
    const [r1, c1] = coords1[i];
    const [r2, c2] = coords2[i];
    grid[r1][c1] = bit;
    grid[r2][c2] = bit;
  }
}

function maskCondition(maskId, r, c) {
  switch (maskId) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(grid) {
  const n = grid.length;
  let penalty = 0;
  // Adjacent same-color runs
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else run = 1;
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
        if (run === 5) penalty += 3;
        else if (run > 5) penalty += 1;
      } else run = 1;
    }
  }
  // 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }
  return penalty;
}

/**
 * 生成二维码布尔矩阵
 */
export function generateQrMatrix(text) {
  const bytes = Array.from(Buffer.from(String(text || ''), 'utf8'));
  if(bytes.length>106)return encodeQr(String(text));
  const version = chooseVersion(bytes.length);
  const size = 17 + version * 4;
  const spec = VERSION_SPEC_M[version];
  const codewords = encodeDataCodewords(bytes, version);

  const baseGrid = createEmptyGrid(size);
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  drawFinder(baseGrid, isFunc, 0, 0);
  drawFinder(baseGrid, isFunc, 0, size - 7);
  drawFinder(baseGrid, isFunc, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    if (!isFunc[6][i]) {
      baseGrid[6][i] = bit;
      isFunc[6][i] = 1;
    }
    if (!isFunc[i][6]) {
      baseGrid[i][6] = bit;
      isFunc[i][6] = 1;
    }
  }

  // Alignment patterns
  const centers = spec.align;
  for (const r of centers) {
    for (const c of centers) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      drawAlignment(baseGrid, isFunc, r, c);
    }
  }

  reserveFormatAndVersion(baseGrid, isFunc, version);

  // Place data bits zig-zag from bottom-right
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--; // skip vertical timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!isFunc[r][c]) {
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          baseGrid[r][c] = bit;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate masks 0..7 and choose lowest penalty
  let bestGrid = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const cand = baseGrid.map((row) => Int8Array.from(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          cand[r][c] ^= 1;
        }
      }
    }
    writeFormatInfo(cand, mask);
    const score = penaltyScore(cand);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = cand;
    }
  }

  return {
    version,
    size,
    modules: bestGrid.map((row) => Array.from(row, (v) => v === 1))
  };
}

/**
 * 渲染为独立矢量 SVG 字符串（可内嵌到海报 SVG 或 H5 页面）
 */
export function renderQrSvg(text, { sizePx = 160, fg = '#1E1B18', bg = '#FFFFFF', quietZone = 3 } = {}) {
  const qr = generateQrMatrix(text);
  const total = qr.size + quietZone * 2;
  const paths = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        paths.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="本活动专属报名二维码"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${paths.join('')}" fill="${fg}"/></svg>`;
}

/**
 * 生成可嵌入父级 SVG 的 <g> 片段
 */
export function renderQrGroup(text, { x = 0, y = 0, sizePx = 132, fg = '#1E1B18', bg = '#FFFFFF', quietZone = 2 } = {}) {
  const qr = generateQrMatrix(text);
  const total = qr.size + quietZone * 2;
  const scale = sizePx / total;
  const paths = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        paths.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${paths.join('')}" fill="${fg}"/></g>`;
}
