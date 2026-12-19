// Pure-JS SVG metadata & explicit AI label parser + byte-preserving metadata injector.

const EXPLICIT_AI_TEXT_RE =
  /(?:^|[\s·•|/([【（\-_：:])(?:AIGC|AI\s*MADE|AI[\s-]*GENERATED|AI\s*ART|AI\s*SYNTHESIZED|AI(?:辅助|智能)?(?:生成|合成|创作|绘制|绘图|出图|制作)|人工智能(?:生成|合成)|由\s*AI\s*(?:生成|合成|制作|创作|绘制)|Generated\s+(?:by|with)\s+AI|Made\s+(?:by|with)\s+AI|Synthetic\s+Media)(?:$|[\s·•|/)\]】）!！。.,，\-_])/i

const NEGATED_AI_TEXT_RE = /非\s*AI|无\s*AI|非人工智能|纯手绘|原创手绘|实拍非\s*AI|non[-\s]?ai|human[-\s]?drawn|not\s+ai/i

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, n) =>
      String.fromCharCode(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n))
    )
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

export function isSvgBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return false
  // Quick binary guard: reject PNG/JPEG or NUL bytes in prefix
  if (buf[0] === 0x89 || (buf[0] === 0xff && buf[1] === 0xd8)) return false
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').replace(/^\ufeff/, '').trimStart()
  if (!head.startsWith('<svg') && !head.startsWith('<?xml') && !head.startsWith('<!--')) return false
  const text = buf.toString('utf8')
  return /<svg\b/i.test(text) && /<\/svg>/i.test(text)
}

function parseLength(val) {
  if (!val) return 0
  const m = String(val).match(/([\d.]+)/)
  return m ? Math.round(Number(m[1])) : 0
}

function parseSvgDimensions(openTag) {
  const vb = openTag.match(/\bviewBox\s*=\s*["']\s*[-+]?[\d.]+\s+[-+]?[\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i)
  const wAttr = openTag.match(/\bwidth\s*=\s*["']([^"']+)["']/i)
  const hAttr = openTag.match(/\bheight\s*=\s*["']([^"']+)["']/i)
  let w = parseLength(wAttr?.[1])
  let h = parseLength(hAttr?.[1])
  if (!w && vb) w = Math.round(Number(vb[1]))
  if (!h && vb) h = Math.round(Number(vb[2]))
  return { w: w > 0 ? w : 480, h: h > 0 ? h : 320 }
}

function parseCoord(attrs, key, fallback) {
  const m = attrs.match(new RegExp(`\\b${key}\\s*=\\s*["']([^"']+)["']`, 'i'))
  if (!m) return fallback
  const raw = m[1].trim()
  const num = parseFloat(raw)
  if (!Number.isFinite(num)) return fallback
  if (raw.endsWith('%')) return (num / 100) * fallback
  return num
}

function inferSide(x, y, w, h) {
  const top = y < h * 0.36
  const right = x >= w * 0.55
  const left = x <= w * 0.45
  if (!top && !right && !left) return '底部居中'
  if (top && !right && !left) return '顶部居中'
  if (top) return right ? '右上' : '左上'
  return right ? '右下' : '左下'
}

export function parseSvg(buf) {
  if (buf.length > 8 * 1024 * 1024) throw Error('SVG 文件超过 8 MB 限制')
  const text = buf.toString('utf8')
  if (!Buffer.from(text).equals(buf)) throw Error('须为 UTF-8 编码 SVG')
  if (/<!ENTITY\b/i.test(text)) throw Error('SVG 含禁用实体声明，暂停处理')
  const openMatch = text.match(/<svg\b[^>]*>/i)
  const closeIdx = text.toLowerCase().lastIndexOf('</svg>')
  if (!openMatch || closeIdx < 0) throw Error('SVG 结构不完整')

  const openTag = openMatch[0]
  const { w, h } = parseSvgDimensions(openTag)
  if (!w || !h || w > 32000 || h > 32000) throw Error('SVG 尺寸超限')

  const metaEntries = []
  // 1. <metadata>...</metadata>
  for (const m of text.matchAll(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/gi)) {
    metaEntries.push({ source: 'SVG/metadata', raw: m[1].trim() })
  }
  // 2. <svg data-*> attributes
  for (const m of openTag.matchAll(/\b(data-(?:aigc|producer|ai[-a-z]*|source|generator|copyright|rights)|xmlns:aigc)\s*=\s*["']([^"']*)["']/gi)) {
    metaEntries.push({ source: 'SVG/attr', raw: `${m[1]}=${decodeXmlEntities(m[2])}` })
  }
  // 3. <desc> and <title>
  for (const m of text.matchAll(/<(desc|title)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const val = decodeXmlEntities(m[2].replace(/<[^>]+>/g, ' ').trim())
    if (val) metaEntries.push({ source: `SVG/${m[1].toLowerCase()}`, raw: val })
  }
  // 4. XML comments (e.g. Inkscape / Illustrator / Figma / AIGC comment)
  for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) {
    const val = m[1].trim()
    if (val) metaEntries.push({ source: 'SVG/comment', raw: val })
  }

  // 5. Visible <text> elements for explicit AI label detection
  const allTexts = []
  let visibleBox = null
  let visibleText = null
  for (const m of text.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    const attrs = m[1] || ''
    if (
      /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?(?:;|["'\s]|$))/i.test(attrs) ||
      /\bdisplay\s*=\s*["']none["']/i.test(attrs) ||
      /\bvisibility\s*=\s*["']hidden["']/i.test(attrs) ||
      /\bopacity\s*=\s*["']0(?:\.0+)?["']/i.test(attrs)
    ) {
      continue
    }
    const content = decodeXmlEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    if (!content) continue
    allTexts.push(content)
    if (NEGATED_AI_TEXT_RE.test(content)) continue
    const x = parseCoord(attrs, 'x', w * 0.85)
    const y = parseCoord(attrs, 'y', h * 0.92)
    const isCorner = (y < h * 0.36 || y > h * 0.64) && (x < w * 0.45 || x > w * 0.55)
    const hitExplicit = EXPLICIT_AI_TEXT_RE.test(content) || (/^AI$/i.test(content) && isCorner)
    if (hitExplicit && !visibleBox) {
      const fontSize = parseCoord(attrs, 'font-size', 14) || 14
      const estW = Math.min(w, Math.max(20, Math.round(content.length * fontSize * 0.72)))
      const estH = Math.max(10, Math.round(fontSize * 1.25))
      visibleText = content
      visibleBox = {
        side: inferSide(x, y, w, h),
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(Math.max(0, y - estH))),
        width: estW,
        height: estH,
        text: content
      }
    }
  }

  return {
    w,
    h,
    metaEntries,
    visible: Boolean(visibleBox),
    box: visibleBox,
    visibleText,
    allTexts,
    insertAt: closeIdx
  }
}

export function appendSvgMark(buf, record) {
  const parsed = parseSvg(buf)
  const json = JSON.stringify(record)
  const escaped = json.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const block = Buffer.from(`<metadata id="aigc-mark">${escaped}</metadata>`, 'utf8')
  const text = buf.toString('utf8')
  const closeIdx = parsed.insertAt
  const byteOffset = Buffer.byteLength(text.slice(0, closeIdx), 'utf8')
  return Buffer.concat([buf.subarray(0, byteOffset), block, buf.subarray(byteOffset)])
}
