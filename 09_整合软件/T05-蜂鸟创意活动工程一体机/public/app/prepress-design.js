// 印刷设计稿：按当前方案配色与活动名生成矢量稿（只用 PDF 引擎支持的基础 SVG 元素，含出血区）
const esc = v => String(v).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
const f = n => +Number(n).toFixed(2)

export function designSvg(row, theme, title = '活动', kind = '活动') {
  const [, A, B, C, D] = theme
  const b = row.bleed, W = row.w + 2 * b, H = row.h + 2 * b, safe = b + row.safe
  const iw = W - 2 * safe, ih = H - 2 * safe
  const titleChars = [...String(title||'活动').trim()]
  const category = esc(kind||'活动')
  const fam = 'font-family="Noto Sans SC" font-weight="500"'
  const parts = [`<svg id="hn-ai-design" xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="0 0 ${f(W)} ${f(H)}">`]
  parts.push(`<rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="${A}"/>`)
  const wide = iw / ih > 1.6, tall = ih / iw > 1.6
  // 装饰几何（覆盖到出血区，裁切后不留白边）
  parts.push(`<circle cx="${f(W * 0.8)}" cy="${f(H * 0.45)}" r="${f(Math.min(W, H) * 0.38)}" fill="${B}"/>`)
  parts.push(`<circle cx="${f(W * 0.9)}" cy="${f(H * 0.7)}" r="${f(Math.min(W, H) * 0.22)}" fill="${D}"/>`)
  parts.push(`<path d="M0 ${f(H * 0.86)} C${f(W * 0.35)} ${f(H * 0.7)} ${f(W * 0.6)} ${f(H * 1.02)} ${f(W)} ${f(H * 0.78)} L${f(W)} ${f(H)} L0 ${f(H)} Z" fill="${C}"/>`)
  // 依据净印区换行。长标题与物料名不截断，出血与安全边界不变。
  const titleWidth=iw*(wide ? .69 : .92)
  const perLine=wide ? 16 : tall ? 8 : 12
  const n=Math.max(1,Math.ceil(titleChars.length/perLine))
  const count=Math.ceil(titleChars.length/n)
  const fs=Math.min(ih*(wide ? .3 : tall ? .1 : .16), titleWidth/Math.max(3,count), ih*.49/(n*1.26))
  const start=safe+ih*(wide?.49:.43)-(n-1)*fs*.63
  for(let i=0;i<n;i++){
    const line=esc(titleChars.slice(i*count,(i+1)*count).join(''))
    parts.push(`<text x="${f(safe)}" y="${f(start+i*fs*1.26)}" font-size="${f(fs)}" ${fam} fill="${C}">${line}</text>`)
  }
  const foot=start+(n-1)*fs*1.26
  const stripe=Math.min(fs*.065,ih*.02)
  parts.push(`<rect x="${f(safe)}" y="${f(foot+fs*.29)}" width="${f(iw*.114)}" height="${f(stripe)}" fill="${B}"/>`)
  const subtitle=wide?category:category+' · '+esc(row.name||'')
  const captionSize=Math.min(ih*.063,iw*.72/(kind.length+(wide ? 0 : String(row.name||'').length+3)),fs*.68)
  parts.push(`<text x="${f(safe)}" y="${f(foot+fs*.39+captionSize*1.24)}" font-size="${f(captionSize)}" ${fam} fill="${C}">${subtitle}</text>`)
  parts.push('</svg>')
  return parts.join('\n')
}
