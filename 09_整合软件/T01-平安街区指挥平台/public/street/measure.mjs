// Street safety target classes only, deliberately excluding identity, faces and personal attributes.
export const INPUT_SIZE = 640
const CLASSES = [
  { kind: 'person', label: '行人', min: 0.25 },
  { kind: 'vehicle', label: '自行车', min: 0.30 },
  { kind: 'vehicle', label: '汽车', min: 0.38 },
  { kind: 'vehicle', label: '摩托车', min: 0.36 },
  { kind: 'vehicle', label: '公交车', min: 0.50 },
  { kind: 'vehicle', label: '货车', min: 0.50 },
  { kind: 'item', label: '双肩包', min: 0.28 },
  { kind: 'item', label: '雨伞', min: 0.28 },
  { kind: 'item', label: '手提包', min: 0.28 },
  { kind: 'item', label: '行李箱', min: 0.32 },
]

export function letterboxMeta(w, h, size = INPUT_SIZE) {
  const scale = Math.min(size / Math.max(1, w), size / Math.max(1, h))
  const nw = Math.max(1, Math.round(w * scale))
  const nh = Math.max(1, Math.round(h * scale))
  const pw = Math.floor((size - nw) / 2)
  const ph = Math.floor((size - nh) / 2)
  return { scale, nw, nh, pw, ph, size }
}

// Multi-scale overlapping tiling tailored for 640x640 aspect-preserving letterbox inference.
export function planTiles(w, h, mode = 'balanced') {
  const tiles = [[0, 0, 1, 1]]
  if (mode === 'fast') return tiles
  if (w > 1.25 * h) {
    if (mode === 'fine') {
      tiles.push(
        [0, .32, .44, .68], [.28, .32, .44, .68], [.56, .32, .44, .68],
        [.20, .25, .34, .45], [.46, .25, .34, .45],
      )
    } else {
      tiles.push([0, .24, .48, .76], [.26, .24, .48, .76], [.52, .24, .48, .76])
    }
  } else {
    tiles.push([0, 0, .58, .58], [.42, 0, .58, .58], [0, .42, .58, .58], [.42, .42, .58, .58])
  }
  return tiles
}

export function selectBoxes(scores, coords, lb = { pw: 0, ph: 0, nw: INPUT_SIZE, nh: INPUT_SIZE, size: INPUT_SIZE }) {
  const n = Math.floor(coords.length / 4)
  const numClasses = CLASSES.length
  const { pw, ph, nw, nh, size } = lb
  const candidates = []
  for (let i = 0; i < n; i++) {
    let best = -1, score = 0
    const off = i * numClasses
    for (let c = 0; c < numClasses; c++) {
      const value = scores[off + c]
      if (value >= CLASSES[c].min && value > score) { best = c; score = value }
    }
    if (best < 0) continue
    const bo = i * 4
    const x1 = Math.max(0, Math.min(1, (coords[bo] * size - pw) / nw))
    const y1 = Math.max(0, Math.min(1, (coords[bo + 1] * size - ph) / nh))
    const x2 = Math.max(0, Math.min(1, (coords[bo + 2] * size - pw) / nw))
    const y2 = Math.max(0, Math.min(1, (coords[bo + 3] * size - ph) / nh))
    if (x2 > x1 && y2 > y1) {
      const cls = CLASSES[best]
      const bw = x2 - x1, bh = y2 - y1
      // Low-score square/wide architectural textures (e.g. dormer windows) need stronger confidence as person.
      if (cls.kind === 'person' && score < 0.35 && bw * nw > bh * nh * 0.78) continue
      candidates.push({ kind: cls.kind, label: cls.label, score, x: x1, y: y1, w: bw, h: bh })
    }
  }
  if (candidates.length <= 1) return candidates
  // Per-tile NMS before cross-tile merge keeps candidate volume tight.
  candidates.sort((a, b) => b.score - a.score)
  const kept = []
  for (const a of candidates) {
    if (kept.some(b => a.kind === b.kind && iou(a, b) > .48)) continue
    kept.push(a)
    if (kept.length >= 200) break
  }
  return kept
}

export function iou(a, b) {
  const iw = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const ih = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const inter = iw * ih
  if (!inter) return 0
  return inter / (a.w * a.h + b.w * b.h - inter)
}

export function mergeTiles(results, tiles) {
  const candidates = results.flatMap((rows, i) => {
    const [x, y, w, h] = tiles[i]
    return rows
      .filter(b => !(x > 0 && b.x < .012 || x + w < .999 && b.x + b.w > .988 || y > 0 && b.y < .012 || y + h < .999 && b.y + b.h > .988))
      .map(b => ({ ...b, x: x + w * b.x, y: y + h * b.y, w: w * b.w, h: h * b.h }))
  })
  const keep = []
  for (const a of candidates.sort((a, b) => b.score - a.score)) {
    const areaA = a.w * a.h
    if (keep.some(b => {
      if (a.kind !== b.kind) return false
      const iw = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
      const ih = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
      const inter = iw * ih
      if (!inter) return false
      const areaB = b.w * b.h
      if (inter > .45 * (areaA + areaB - inter)) return true
      const minArea = Math.min(areaA, areaB)
      if (a.kind === 'vehicle' && inter / minArea > .72) return true
      if (a.kind === 'person' && inter / areaA > .82 && a.w >= b.w * .65) return true
      return false
    })) continue
    keep.push(a)
    if (keep.length >= 200) break
  }
  // Drop false-positive crowd-blob boxes that enclose multiple smaller independent persons.
  const persons = keep.filter(b => b.kind === 'person')
  const smallCount = persons.filter(b => b.w * b.h < .03).length
  return keep.filter(big => {
    if (big.kind !== 'person') return true
    const bigArea = big.w * big.h
    if (bigArea < .025) return true
    let enclosed = 0
    for (const p of persons) {
      if (p === big || p.w * p.h > bigArea * .42) continue
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2
      if (cx >= big.x && cx <= big.x + big.w && cy >= big.y && cy <= big.y + big.h) enclosed++
    }
    if (enclosed >= 2) return false
    if (big.w > .62 && big.h > .45 && big.score < .55 && smallCount >= 3) return false
    return true
  })
}

// Anonymous frame-to-frame box smoothing (pure geometry, zero identity tracking).
export function smoothBoxes(prev, next, alpha = .65) {
  if (!prev?.length) return next.map(b => ({ ...b, hits: 1, missed: 0 }))
  const pairs = []
  for (let i = 0; i < prev.length; i++) {
    for (let j = 0; j < next.length; j++) {
      if (prev[i].kind !== next[j].kind) continue
      const score = iou(prev[i], next[j])
      if (score >= .24) pairs.push({ i, j, score })
    }
  }
  pairs.sort((a, b) => b.score - a.score)
  const usedPrev = new Set(), usedNext = new Set(), out = []
  const beta = 1 - alpha
  for (const { i, j } of pairs) {
    if (usedPrev.has(i) || usedNext.has(j)) continue
    usedPrev.add(i); usedNext.add(j)
    const p = prev[i], n = next[j]
    out.push({
      ...n,
      x: alpha * n.x + beta * p.x,
      y: alpha * n.y + beta * p.y,
      w: alpha * n.w + beta * p.w,
      h: alpha * n.h + beta * p.h,
      hits: Math.min(30, (p.hits || 1) + 1),
      missed: 0,
    })
  }
  for (let j = 0; j < next.length; j++) {
    if (!usedNext.has(j)) out.push({ ...next[j], hits: 1, missed: 0 })
  }
  // Hold stable boxes for at most 1 missed frame to eliminate flicker on small distant targets.
  for (let i = 0; i < prev.length; i++) {
    if (usedPrev.has(i)) continue
    const p = prev[i]
    if ((p.hits || 1) >= 2 && (p.missed || 0) === 0) {
      out.push({ ...p, score: p.score * .85, missed: 1 })
    }
  }
  return out.sort((a, b) => b.score - a.score)
}
