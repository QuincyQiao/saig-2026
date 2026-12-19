// Detect compact rows of text-like strokes with quieter margins across all 4 corners
// (bottom-right, bottom-left, top-right, top-left) and bottom-center.
// Operates strictly on luminance; never reads filenames, metadata, or expected labels.
function scanRegion(gray, w, h, x0, y0, width, height, side, opts) {
  const {
    edgeThresh,
    minEdges,
    strokeRangeThresh,
    vertGradThresh,
    minStrokeRatio,
    minInteriorRatio,
    quietRatio,
    minSnr,
    alignRight,
    centered
  } = opts

  const rows = []
  let nonZeroPixels = 0
  for (let y = 0; y < height; y++) {
    const edges = []
    const base = (y0 + y) * w + x0
    for (let x = 2; x < width; x++) {
      const i = base + x
      const v = gray[i]
      if (v) nonZeroPixels++
      const g2 = Math.abs(v - gray[i - 2])
      const g1 = Math.abs(v - gray[i - 1])
      if (Math.max(g2, g1) < edgeThresh) continue
      edges.push(x)
      x++
    }
    rows.push(edges)
  }
  if (!nonZeroPixels) return null

  const maxGap = Math.max(9, w * 0.027)
  const maxSpan = centered ? w * 0.56 : w * 0.46

  for (let y = 1; y < height - 1; y++) {
    const row = rows[y]
    if (row.length < minEdges || row.length > width * 0.30) continue
    for (let a = 0, b = 0; a < row.length - (minEdges - 1); a = b) {
      b = a + 1
      while (b < row.length && row[b] - row[b - 1] <= maxGap) b++
      const edgeCount = b - a
      const l = row[a]
      const r = row[b - 1]
      const span = r - l + 1
      if (edgeCount < minEdges || span < 9 || span > maxSpan || span > 36 * edgeCount) continue
      if (!centered) {
        const edgeDist = alignRight ? width - r : l
        if (edgeDist > Math.max(w * 0.18, span)) continue
      } else {
        const centerDist = Math.abs((l + r) / 2 - width / 2)
        if (centerDist > width * 0.20) continue
      }

      const countInRow = (i) => {
        if (i < 0 || i >= height) return 0
        let count = 0
        const edges = rows[i]
        let lo = 0
        let hi = edges.length
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (edges[mid] < l - 3) lo = mid + 1
          else hi = mid
        }
        for (let j = lo; j < edges.length; j++) {
          const x = edges[j]
          if (x > r + 3) break
          if (x >= l - 3) count++
        }
        return count
      }
      const active = (i) => countInRow(i) >= Math.max(2, edgeCount * 0.36)
      if (active(y - 1)) continue

      let bottom = y + 1
      while (bottom < height && active(bottom)) bottom++
      const tall = bottom - y
      const minTall = Math.max(4, h * 0.006)
      const maxTall = h * (minSnr ? 0.13 : 0.18)
      if (tall < minTall || tall > maxTall || span < tall * (minSnr ? 1.3 : 0.85) || span > tall * 18) continue

      // Reject blocks spanning all the way from the inner boundary without clear top/bottom separation
      if (y === 0 && bottom === height) continue

      // Verify quiet margins above and below the text band
      let quiet = 0
      const margin = Math.max(2, Math.ceil(tall * 0.25))
      for (let j = 0; j < margin; j++) {
        quiet += Number(!active(y - 1 - j)) + Number(!active(bottom + j))
      }
      if (quiet < margin * quietRatio) continue

      // Prevent hollow rectangles / solid color blocks from falsely passing as text:
      // middle rows of true text always contain multiple horizontal stroke transitions.
      if (tall >= 6) {
        const midTop = y + Math.max(1, Math.floor(tall * 0.2))
        const midBot = bottom - Math.max(1, Math.floor(tall * 0.2))
        let midActive = 0
        let midTotal = 0
        for (let m = midTop; m < midBot; m++) {
          midTotal++
          if (countInRow(m) >= Math.min(minEdges, 4)) midActive++
        }
        if (midTotal > 0 && midActive < midTotal * 0.5) continue
      }

      // Verify vertical stroke contrast and interior vertical transitions
      let strokes = 0
      let interior = 0
      let bandGradSum = 0
      let bandSamples = 0
      for (let x = l; x <= r; x++) {
        let min = 255
        let max = 0
        for (let j = y; j < bottom; j++) {
          const pos = (j + y0) * w + x0 + x
          const v = gray[pos]
          if (v < min) min = v
          if (v > max) max = v
          if (x > l) {
            bandGradSum += Math.abs(v - gray[pos - 1])
            bandSamples++
          }
        }
        if (max - min >= strokeRangeThresh) strokes++
        for (let j = y + 1; j < bottom; j++) {
          const pos = (j + y0) * w + x0 + x
          if (Math.abs(gray[pos] - gray[pos - w]) >= vertGradThresh) {
            interior++
            break
          }
        }
      }
      if (strokes < span * minStrokeRatio || interior < span * minInteriorRatio) continue

      // For softer/semi-transparent watermarks, enforce high local gradient SNR vs surrounding quiet rows
      if (minSnr) {
        let bgGradSum = 0
        let bgSamples = 0
        const checkBgRow = (ry) => {
          if (ry < 0 || ry >= height) return
          const rowBase = (ry + y0) * w + x0
          for (let x = Math.max(1, l); x <= Math.min(width - 1, r); x++) {
            bgGradSum += Math.abs(gray[rowBase + x] - gray[rowBase + x - 1])
            bgSamples++
          }
        }
        for (let j = 1; j <= Math.min(4, margin + 1); j++) {
          checkBgRow(y - j)
          checkBgRow(bottom - 1 + j)
        }
        const bandMean = bandSamples ? bandGradSum / bandSamples : 0
        const bgMean = bgSamples ? bgGradSum / bgSamples : 0
        if (bandMean < 8 || bandMean < Math.max(6, bgMean * minSnr)) continue
      }

      return { side, x: x0 + l, y: y0 + y, width: span, height: tall }
    }
  }
  return null
}

export function corner(gray, w, h) {
  if (!gray) return null
  const height = Math.floor(h * 0.30)
  const width = Math.ceil(w * 0.50)
  if (height < 5 || width < 10) return false

  const regions = [
    { side: '右下', x0: w - width, y0: h - height, width, height, alignRight: true, centered: false },
    { side: '左下', x0: 0, y0: h - height, width, height, alignRight: false, centered: false },
    { side: '右上', x0: w - width, y0: 0, width, height, alignRight: true, centered: false },
    { side: '左上', x0: 0, y0: 0, width, height, alignRight: false, centered: false },
    {
      side: '底部居中',
      x0: Math.floor(w * 0.20),
      y0: h - Math.max(5, Math.floor(h * 0.22)),
      width: Math.ceil(w * 0.60),
      height: Math.max(5, Math.floor(h * 0.22)),
      alignRight: false,
      centered: true
    }
  ]

  // Pass 1: High-contrast crisp badges (matches standard opaque/high-contrast corner labels)
  for (const reg of regions) {
    const hit = scanRegion(gray, w, h, reg.x0, reg.y0, reg.width, reg.height, reg.side, {
      edgeThresh: 62,
      minEdges: 4,
      strokeRangeThresh: 76,
      vertGradThresh: 48,
      minStrokeRatio: 0.19,
      minInteriorRatio: 0.13,
      quietRatio: 1.6,
      minSnr: 0,
      alignRight: reg.alignRight,
      centered: reg.centered
    })
    if (hit) return hit
  }

  // Pass 2: Semi-transparent / soft anti-aliased watermarks (strict SNR guard against artwork texture)
  for (const reg of regions.slice(0, 4)) {
    const hit = scanRegion(gray, w, h, reg.x0, reg.y0, reg.width, reg.height, reg.side, {
      edgeThresh: 34,
      minEdges: 6,
      strokeRangeThresh: 36,
      vertGradThresh: 24,
      minStrokeRatio: 0.22,
      minInteriorRatio: 0.15,
      quietRatio: 1.85,
      minSnr: 2.35,
      alignRight: reg.alignRight,
      centered: false
    })
    if (hit) return hit
  }

  return false
}
