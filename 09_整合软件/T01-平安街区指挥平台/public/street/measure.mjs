// COCO class ids, deliberately excluding identity, faces and attributes of people.
const types = {1:'行人',2:'自行车',3:'汽车',4:'摩托车',6:'公交车',8:'货车',27:'双肩包',28:'雨伞',31:'手提包',33:'行李箱'}

// Near-square multi-scale tiling preserves aspect ratio and small-target pixels for 300x300 inference.
export function planTiles(w, h, mode = 'balanced') {
  const tiles = [[0, 0, 1, 1]]
  if (w > 1.25 * h) {
    if (mode === 'fast') {
      tiles.push([0, .12, .42, .80], [.29, .12, .42, .80], [.58, .12, .42, .80])
    } else {
      tiles.push(
        [0, .08, .42, .56], [.29, .08, .42, .56], [.58, .08, .42, .56],
        [0, .44, .42, .56], [.29, .44, .42, .56], [.58, .44, .42, .56],
      )
      if (mode === 'fine') {
        tiles.push([.15, .26, .28, .44], [.36, .26, .28, .44], [.57, .26, .28, .44])
      }
    }
  } else if (mode !== 'fast') {
    tiles.push([0, 0, .58, .58], [.42, 0, .58, .58], [0, .42, .58, .58], [.42, .42, .58, .58])
  }
  return tiles
}

export function selectBoxes(scores, coords) {
  const candidates = []
  for (let i = 0; i < coords.length / 4; i++) {
    let id = 0, score = 0
    for (const k in types) {
      const cls = Number(k)
      const value = scores[i * 90 + cls - 1]
      const min = cls === 1 ? 0.30 : 0.34
      if (value > min && value > score) { id = cls; score = value }
    }
    if (!id) continue
    const [y, x, b, r] = Array.from(coords.subarray(i * 4, i * 4 + 4), v => Math.min(1, Math.max(0, v)))
    if (r > x && b > y) candidates.push({kind: id === 1 ? 'person' : id <= 8 ? 'vehicle' : 'item', label: types[id], score, x, y, w: r - x, h: b - y})
  }
  return candidates
}

export function mergeTiles(results, tiles) {
  const candidates = results.flatMap((rows, i) => {
    const [x, y, w, h] = tiles[i]
    return rows
      .filter(b => !(x > 0 && b.x < .015 || x + w < .999 && b.x + b.w > .985 || y > 0 && b.y < .015 || y + h < .999 && b.y + b.h > .985))
      .map(b => ({...b, x: x + w * b.x, y: y + h * b.y, w: w * b.w, h: h * b.h}))
  })
  const keep = []
  for (const a of candidates.sort((a, b) => b.score - a.score)) {
    const areaA = a.w * a.h
    if (keep.some(b => {
      if (a.kind !== b.kind) return false
      const inter = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
                    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
      if (!inter) return false
      const areaB = b.w * b.h
      if (inter > .42 * (areaA + areaB - inter)) return true
      const minArea = Math.min(areaA, areaB)
      if (a.kind === 'vehicle' && inter / minArea > .72) return true
      if (a.kind === 'person' && inter / areaA > .82 && a.w >= b.w * .65) return true
      return false
    })) continue
    keep.push(a)
    if (keep.length >= 160) break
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
