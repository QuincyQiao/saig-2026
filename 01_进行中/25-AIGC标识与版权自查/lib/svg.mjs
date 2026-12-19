// Pure-JS SVG metadata & explicit AI label parser + byte-preserving metadata injector.

const EXPLICIT_AI_TEXT_RE =
  /(?:^|[\s·•|/([【（\-_：:])(?:AIGC|AI\s*MADE|AI[\s-]*GENERATED|AI\s*ART|AI\s*SYNTHESIZED|AI\s*(?:辅助|智能)?(?:生成合成内容|生成|合成|创作|绘制|绘图|出图|制作)(?:矢量图案标识|内容)?|人工智能(?:生成|合成)|由\s*AI\s*(?:生成|合成|制作|创作|绘制)|Generated\s+(?:by|with)\s+AI|Made\s+(?:by|with)\s+AI|Synthetic\s+Media)(?:$|[\s·•|/)\]】）!！。.,，\-_])/i

// Decide each caption clause separately. One work can combine a hand-drawn
// foreground and a generated background. Questions and denials are not labels.
const NEGATED_AI_TEXT_RE = /(?:并非|非|无|未曾?|没有|不)(?:由|使用|用|采用|经|借助|通过)?\s*(?:AI|人工智能)|纯手绘|原创手绘|\b(?:not|never|without|no|non)\b|non[-\s]?ai|human[-\s]?drawn/i
function hasDisclosure(text,isCorner) {
  return text.normalize('NFKC').split(/[，,。;；·•|]/u).some(part=>{
    const s=part.trim()
    if (!s || NEGATED_AI_TEXT_RE.test(s) || /[?？]|是否|教程|展览|\b(?:tutorial|exhibition)\b/i.test(s)) return false
    if (EXPLICIT_AI_TEXT_RE.test(s) || (isCorner && /^AI$/i.test(s))) return true
    return /^(?:(?:本|该|此)?(?:图(?:片|像)?|作品|画面|海报|插画|背景|前景|人物|内容|素材))?(?:部分|全部)?(?:为|由|使用|采用|经)?(?:AI|人工智能)(?:辅助|智能)?(?:生成合成|生成|合成|创作|绘制|制作)(?:的?(?:图像|图片|插画|作品|内容))?[!！.]?$/i.test(s.replace(/\s+/g,''))
  })
}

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

// Read only painted text. A declaration in metadata, comments, <defs> or
// hidden groups is never a visible mark. No external resources are resolved.
function paintState(parent,attrs) {
  const style=attrs.match(/\bstyle\s*=\s*["']([^"']*)["']/i)?.[1]||''
  const read=key=>style.match(new RegExp('(?:^|;)\\s*'+key+'\\s*:\\s*([^;!]+)','i'))?.[1]?.trim() ??
    attrs.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*["\\x27]([^"\\x27]+)','i'))?.[1]?.trim()
  const invisible=parent.invisible || /^(?:none|hidden|collapse)$/i.test(read('display')) ||
    /^(?:hidden|collapse)$/i.test(read('visibility')) ||
    /^(?:transparent|none|#[0-9a-f]{6}00|rgba\([^)]*,\s*0(?:\.0+)?\s*\))$/i.test(read('fill')) ||
    ['opacity','fill-opacity','font-size'].some(key=>parseFloat(read(key))<=0.01)
  const transform=read('transform')||''
  let {tx,ty,sx,sy}=parent
  const rest=transform.replace(/(translate|scale)\(\s*([-+.\deE]+)(?:[,\s]+([-+.\deE]+))?\s*\)/g,(_,type,x,y)=>{
    if(type==='translate'){tx+=sx*Number(x);ty+=sy*Number(y||0)}
    else {sx*=Number(x);sy*=Number(y??x)}
    return ''
  })
  const uncertain=parent.uncertain || Boolean(rest.trim() || read('mask') || read('clip-path') || read('filter'))
  return {invisible:invisible||!sx||!sy,uncertain,tx,ty,sx,sy}
}

function paintedText(xml,openTag,w,h) {
  const view=openTag.match(/\bviewBox\s*=\s*["']\s*([^"']+)["']/i)?.[1].trim().split(/[\s,]+/).map(Number)
  const [left,top,width,height]=view?.length===4 && view[2]>0 && view[3]>0 ? view : [0,0,w,h]
  const hiddenRules=new Set()
  let uncertainStyles=false
  for (const style of xml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const rule of style[1].matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if(!/(?:opacity|visibility|display|font-size|fill\s*:\s*(?:none|transparent))/i.test(rule[2]))continue
      if(!paintState({sx:1,sy:1},'style="'+rule[2]+'"').invisible)continue
      for(const part of rule[1].split(',')){
        if(/^[.#]?[\w-]+$/.test(part.trim()))hiddenRules.add(part.trim())
        else uncertainStyles=true
      }
    }
  }
  const root={tx:0,ty:0,sx:1,sy:1,uncertain:uncertainStyles}
  const stack=[root],allTexts=[]
  let box=null,uncertain=false
  const tokens=/<(\/?)([\w:-]+)\b([^<>]*)>|[^<]+/g
  let current
  for (const token of xml.matchAll(tokens)) {
    if(!token[2]) {
      if(current && !stack.at(-1).invisible)current.parts.push(token[0])
      continue
    }
    const tag=token[2].toLowerCase()
    if(token[1]){
      if(stack.length===1 || stack.at(-1).tag!==tag)throw Error('SVG 标签不匹配')
      stack.pop()
      if(tag!=='text' || !current)continue
      const {attrs,state,parts}=current
      current=null
      const content=decodeXmlEntities(parts.join('')).replace(/\s+/g,' ').trim()
      if(!content)continue
      allTexts.push(content)
      const coordinate=(key,span)=>{
        const val=attrs.match(new RegExp('(?:^|\\s)'+key+'\\s*=\\s*["\\x27]([^"\\x27]+)','i'))?.[1]
        return val?.endsWith('%')?parseFloat(val)*span/100:parseFloat(val || '0')
      }
      const x=(state.tx+state.sx*coordinate('x',width)-left)*w/width
      const y=(state.ty+state.sy*coordinate('y',height)-top)*h/height
      const isCorner=(y<h*.36||y>h*.64)&&(x<w*.45||x>w*.55)
      if(!hasDisclosure(content,isCorner))continue
      if(state.uncertain) {uncertain=true;continue}
      if(box || !(x>=0&&x<=w&&y>0&&y<=h))continue
      const fontSize=(parseCoord(attrs,'font-size',14)||14)*Math.abs(state.sy)*h/height
      const estW=Math.min(w,Math.max(1,Math.round(content.length*fontSize*.72)))
      const estH=Math.max(1,Math.round(fontSize*1.25))
      const anchor=attrs.match(/\btext-anchor=["'](end|middle)/)?.[1]
      const start=x-(anchor==='end'?estW:anchor==='middle'?estW/2:0)
      if(start>=w || start+estW<=0)continue
      box={side:inferSide(x,y,w,h),x:Math.max(0,Math.round(start)),y:Math.max(0,Math.round(y-estH)),
        width:estW,height:estH,text:content}
      continue
    }
    if(/\/\s*$/.test(token[3]))continue
    if(stack.length>256)throw Error('SVG 层级过深')
    const state={...paintState(stack.at(-1),token[3]),tag}
    if(hiddenRules.size) {
      const id=token[3].match(/\bid=["']([^"']+)["']/)?.[1]
      const classes=token[3].match(/\bclass=["']([^"']+)["']/)?.[1]?.split(/\s+/)||[]
      if(hiddenRules.has(tag)||hiddenRules.has('#'+id)||classes.some(c=>hiddenRules.has('.'+c))) state.invisible=true
    }
    if(/^(?:defs|metadata|title|desc|clippath|mask|pattern|symbol|script|style|marker|foreignobject)$/.test(tag)) state.invisible=true
    stack.push(state)
    if(tag==='text')current={state,attrs:token[3],parts:[]}
    else if(current && (state.uncertain || /\b(?:x|y|dx|dy|transform)\s*=/i.test(token[3])))current.state.uncertain=true
  }
  if(stack.length!==1)throw Error('SVG 标签不完整')
  return {allTexts,box,uncertain}
}

export function parseSvg(buf) {
  if (buf.length > 8 * 1024 * 1024) throw Error('SVG 文件超过 8 MB 限制')
  const text = buf.toString('utf8')
  if (!Buffer.from(text).equals(buf)) throw Error('须为 UTF-8 编码 SVG')
  if (/<!ENTITY\b/i.test(text)) throw Error('SVG 含禁用实体声明，暂停处理')
  const xml = text.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>/g,part=>' '.repeat(part.length))
  const openMatch = xml.match(/<svg\b[^>]*>/i)
  const closeIdx = xml.toLowerCase().lastIndexOf('</svg>')
  if (!openMatch || closeIdx < 0) throw Error('SVG 结构不完整')

  const openTag = openMatch[0]
  const { w, h } = parseSvgDimensions(openTag)
  if (!w || !h || w > 32000 || h > 32000) throw Error('SVG 尺寸超限')

  const metaEntries = []
  // 1. <metadata>...</metadata>
  for (const m of xml.matchAll(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/gi)) {
    metaEntries.push({ source: 'SVG/metadata', raw: text.slice(m.index,m.index+m[0].length).replace(/^<metadata\b[^>]*>|<\/metadata>$/gi,'').trim() })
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

  const painted=paintedText(xml,openTag,w,h)
  return {
    w,h,metaEntries,
    visible:painted.box ? true : painted.uncertain ? null : false,
    box:painted.box,
    visibleText:painted.box?.text || null,
    allTexts:painted.allTexts,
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
