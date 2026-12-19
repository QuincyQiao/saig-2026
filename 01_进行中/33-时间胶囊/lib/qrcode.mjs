/**
 * Pure zero-dependency ISO/IEC 18004 QR Code encoder (Versions 1-10, Byte mode, EC Level M).
 * Outputs deterministic module matrices and clean SVG markup.
 */

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

// Version specs for EC Level M (ISO/IEC 18004 Table 9)
// [version, totalCodewords, ecPerBlock, blocksGroup1, dataPerBlock1, blocksGroup2, dataPerBlock2]
const VERSION_SPECS_M = [
  null,
  [1, 26, 10, 1, 16, 0, 0],
  [2, 44, 16, 1, 28, 0, 0],
  [3, 70, 26, 1, 44, 0, 0],
  [4, 100, 18, 2, 32, 0, 0],
  [5, 134, 24, 2, 43, 0, 0],
  [6, 172, 16, 4, 27, 0, 0],
  [7, 196, 18, 4, 31, 0, 0],
  [8, 242, 22, 2, 38, 2, 39],
  [9, 292, 22, 3, 36, 2, 37],
  [10, 346, 26, 4, 43, 1, 44],
];

const ALIGNMENT_CENTERS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

function selectVersion(byteLength) {
  for (let v = 1; v <= 10; v++) {
    const [, , , g1, d1, g2, d2] = VERSION_SPECS_M[v];
    const dataCapBytes = g1 * d1 + g2 * d2;
    const countBits = v <= 9 ? 8 : 16;
    const headerBits = 4 + countBits;
    const neededBytes = Math.ceil((headerBits + byteLength * 8) / 8);
    if (neededBytes <= dataCapBytes) return v;
  }
  throw new Error(`QR payload too long (${byteLength} bytes; max 213 bytes for v10-M)`);
}

function buildCodewords(bytes, version) {
  const [, , ecPerBlock, g1, d1, g2, d2] = VERSION_SPECS_M[version];
  const totalDataBytes = g1 * d1 + g2 * d2;
  const bits = [];

  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  // Terminator up to 4 zeros
  const capBits = totalDataBytes * 8;
  const termLen = Math.min(4, capBits - bits.length);
  pushBits(0, termLen);

  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataBytes.push(val);
  }

  // Pad bytes 0xEC, 0x11 alternating
  let padToggle = true;
  while (dataBytes.length < totalDataBytes) {
    dataBytes.push(padToggle ? 0xec : 0x11);
    padToggle = !padToggle;
  }

  // Split into blocks and compute RS error correction
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1; i++) {
    const blk = dataBytes.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }
  for (let i = 0; i < g2; i++) {
    const blk = dataBytes.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }

  // Interleave data codewords then EC codewords
  const out = [];
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }
  return out;
}

function createMatrix(size) {
  return Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 light, 2 dark (function or data)
}

function setModule(modules, isFunc, r, c, dark, func = false) {
  modules[r][c] = dark ? 1 : 0;
  if (func) isFunc[r][c] = 1;
}

function drawFinder(modules, isFunc, r0, c0) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      setModule(modules, isFunc, r, c, inside && (border || core), true);
    }
  }
}

function drawAlignment(modules, isFunc, r0, c0) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setModule(modules, isFunc, r0 + dr, c0 + dc, dark, true);
    }
  }
}

function computeFormatBits(ecLevelBits, mask) {
  const data = (ecLevelBits << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
  let rem = version;
  for (let i = 0; i < 12; i++) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  return (version << 12) | rem;
}

function drawFormatBits(modules, isFunc, mask) {
  const size = modules.length;
  // EC Level M = 00
  const bits = computeFormatBits(0b00, mask);
  for (let i = 0; i <= 5; i++) setModule(modules, isFunc, 8, i, ((bits >>> (14 - i)) & 1) === 1, true);
  setModule(modules, isFunc, 8, 7, ((bits >>> 8) & 1) === 1, true);
  setModule(modules, isFunc, 8, 8, ((bits >>> 7) & 1) === 1, true);
  setModule(modules, isFunc, 7, 8, ((bits >>> 6) & 1) === 1, true);
  for (let i = 9; i < 15; i++) setModule(modules, isFunc, 14 - i, 8, ((bits >>> (14 - i)) & 1) === 1, true);

  for (let i = 0; i < 7; i++) setModule(modules, isFunc, size - 1 - i, 8, ((bits >>> (14 - i)) & 1) === 1, true);
  for (let i = 7; i < 15; i++) setModule(modules, isFunc, 8, size - 15 + i, ((bits >>> (14 - i)) & 1) === 1, true);
  // Dark module
  setModule(modules, isFunc, size - 8, 8, true, true);
}

function drawVersionBits(modules, isFunc, version) {
  if (version < 7) return;
  const size = modules.length;
  const bits = computeVersionBits(version);
  for (let i = 0; i < 18; i++) {
    const bit = ((bits >>> i) & 1) === 1;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setModule(modules, isFunc, a, b, bit, true);
    setModule(modules, isFunc, b, a, bit, true);
  }
}

function drawFunctionPatterns(modules, isFunc, version) {
  const size = modules.length;
  // Timing patterns
  for (let i = 0; i < size; i++) {
    setModule(modules, isFunc, 6, i, i % 2 === 0, true);
    setModule(modules, isFunc, i, 6, i % 2 === 0, true);
  }
  // Finder patterns
  drawFinder(modules, isFunc, 0, 0);
  drawFinder(modules, isFunc, 0, size - 7);
  drawFinder(modules, isFunc, size - 7, 0);

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version];
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const r = centers[i];
      const c = centers[j];
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0)
      ) {
        continue;
      }
      drawAlignment(modules, isFunc, r, c);
    }
  }

  // Reserve format & version areas
  drawFormatBits(modules, isFunc, 0);
  drawVersionBits(modules, isFunc, version);
}

function placeDataBits(modules, isFunc, codewords) {
  const size = modules.length;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          modules[r][c] = dark ? 1 : 0;
        }
      }
    }
    upward = !upward;
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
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

function applyMask(baseModules, isFunc, mask) {
  const size = baseModules.length;
  const out = baseModules.map((row) => Int8Array.from(row));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && maskCondition(mask, r, c)) {
        out[r][c] ^= 1;
      }
    }
  }
  drawFormatBits(out, isFunc, mask);
  return out;
}

function computePenalty(modules) {
  const size = modules.length;
  let score = 0;

  // Rule 1: adjacent modules in row/col
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === modules[r][c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === modules[r - 1][c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 4: balance of dark modules
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += modules[r][c];
  }
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return score;
}

/**
 * Encode UTF-8 text into a QR code matrix.
 */
export function encodeQRMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  const version = selectVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const base = createMatrix(size);
  const isFunc = createMatrix(size);
  drawFunctionPatterns(base, isFunc, version);
  placeDataBits(base, isFunc, codewords);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = null;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMask(base, isFunc, mask);
    const penalty = computePenalty(candidate);
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return {
    version,
    size,
    mask: bestMask,
    ecLevel: 'M',
    modules: bestMatrix,
  };
}

/**
 * Render a QR code as crisp standalone SVG markup.
 */
export function renderQRCodeSvg(text, options = {}) {
  const {
    fg = '#1F3A4D',
    bg = '#FFFDF8',
    quietZone = 4,
    pixelSize = 220,
    title = 'Mark印时间胶囊专属二维码',
  } = options;

  const qr = encodeQRMatrix(text);
  const total = qr.size + quietZone * 2;
  const paths = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        paths.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }

  const safeTitle = String(title).replace(/[<>&"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" role="img" aria-label="${safeTitle}" data-qr-version="${qr.version}" data-qr-ec="${qr.ecLevel}">
  <title>${safeTitle}</title>
  <rect width="${total}" height="${total}" fill="${bg}" rx="1.2"/>
  <path d="${paths.join('')}" fill="${fg}"/>
</svg>`;
}
