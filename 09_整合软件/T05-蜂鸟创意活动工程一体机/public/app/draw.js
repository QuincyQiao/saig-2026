// 实时实景合成：以场地照为底，按方案点位、尺寸、配色、灯光逐帧透视绘制（无任何写死的效果图）
import { themes, kinds, WATERMARK, GROUPED, typeName, codeCategory, CUSTOM_CAM, errors } from './design.js'

const FONT = '-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif'
export function board(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c }

// ---------- 颜色 ----------
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255] }
const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export const shade = (c, f) => hex(rgb(c).map(v => v * f))
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)) }
export const rgba = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})` }
function rng(seed) {
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
const pal = s => { const [name, A, B, C, D] = themes[s.theme] || themes[0]; return { name, A, B, C, D } }

function txt(g, v, x, y, size, color, weight = 600, align = 'left', max) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color
  max ? g.fillText(v, x, y, max) : g.fillText(v, x, y)
}
function poly(g, pts, fill) { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.fillStyle = fill; g.fill() }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h) }

// ---------- 印刷画面（按配色与活动名实时生成，带缓存） ----------
const artCache = new Map()
function art(s, kind, w, h, extra = '') {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h))
  const key = [kind, s.theme, s.title, s.venue, s.kind, w, h, extra].join('|')
  if (artCache.has(key)) return artCache.get(key)
  if (artCache.size > 400) artCache.clear()
  const c = board(w, h), g = c.getContext('2d'), { A, B, C, D } = pal(s)
  const category = [...String(s.kind||'活动')].join('  ')
  function heading(x,y,width,space,size,color){
    const chars=[...s.title],n=Math.max(1,Math.ceil(chars.length/14)),cols=Math.ceil(chars.length/n)
    const fs=Math.min(size,space/(n*1.18),width/Math.max(1,cols))
    for(let i=0;i<n;i++)txt(g,chars.slice(i*cols,(i+1)*cols).join(''),x,y+(i-(n-1)/2)*fs*1.18,fs,color,800,'left',width)
  }
  if (kind === 'back') {
    g.fillStyle = A; g.fillRect(0, 0, w, h)
    g.fillStyle = B; g.beginPath(); g.arc(w * 0.78, h * 0.46, h * 0.36, 0, Math.PI * 2); g.fill()
    g.fillStyle = rgba(D, 0.55); g.beginPath(); g.arc(w * 0.86, h * 0.62, h * 0.22, 0, Math.PI * 2); g.fill()
    for (let i = 0; i < 9; i++) {
      g.beginPath(); g.moveTo(-w * 0.05, h * (0.82 + i * 0.03)); g.bezierCurveTo(w * 0.3, h * (0.62 + i * 0.03), w * 0.55, h * (1.05 - i * 0.02), w * 1.05, h * (0.5 + i * 0.045))
      g.lineWidth = Math.max(1, h * (i === 3 ? 0.018 : 0.006)); g.strokeStyle = i < 4 ? C : D; g.stroke()
    }
    const L = w * 0.07
    txt(g, category, L, h * 0.17, h * 0.05, rgba(C, 0.85), 600, 'left', w * 0.5)
    heading(L,h*.37,w*.58,h*.29,h*.16,C)
    g.fillStyle = B; g.fillRect(L, h * 0.53, w * 0.07, Math.max(2, h * 0.014))
    txt(g, s.venue, L, h * 0.64, h * 0.055, rgba(C, 0.9), 500, 'left', w * 0.55)
    txt(g, '蜂鸟活动', L, h * 0.88, h * 0.04, rgba(C, 0.6), 600, 'left')
  } else if (kind === 'backplain') {
    g.fillStyle = A; g.fillRect(0, 0, w, h)
    for (const [cx, r, col] of [[0.06, 0.42, B], [0.94, 0.42, B], [0.12, 0.25, D], [0.88, 0.25, D]]) { g.fillStyle = rgba(col, 0.8); g.beginPath(); g.arc(w * cx, h * 0.55, h * r, 0, Math.PI * 2); g.fill() }
    for (let i = 0; i < 7; i++) { g.fillStyle = rgba(C, 0.08); g.fillRect(0, h * (0.1 + i * 0.13), w, Math.max(1, h * 0.006)) }
    txt(g, s.title, w * 0.04, h * 0.1, h * 0.05, rgba(C, 0.8), 600, 'left', w * 0.3)
  } else if (kind === 'panel') {
    const r = rng(extra)
    g.fillStyle = C; g.fillRect(0, 0, w, h)
    g.fillStyle = A; g.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.58)
    for (let i = 0; i < 4; i++) { g.fillStyle = [B, D, C, B][i]; g.beginPath(); g.arc(w * (0.2 + r() * 0.6), h * (0.2 + r() * 0.4), w * (0.08 + r() * 0.18), 0, Math.PI * 2); g.fill() }
    g.fillStyle = rgba(C, 0.25); g.fillRect(w * 0.1, h * 0.5, w * 0.8, h * 0.18)
    txt(g, extra.split('#')[0] || '作品', w * 0.1, h * 0.78, h * 0.06, A, 700, 'left', w * 0.8)
    txt(g, s.title, w * 0.1, h * 0.87, h * 0.035, shade(A, 1.3), 500, 'left', w * 0.8)
  } else if (kind === 'sign') {
    g.fillStyle = A; g.fillRect(0, 0, w, h)
    g.fillStyle = B; g.fillRect(0, 0, w, h * 0.04)
    txt(g, '入口', w / 2, h * 0.28, w * 0.26, C, 700, 'center')
    txt(g, 'ENTRANCE', w / 2, h * 0.38, w * 0.09, rgba(C, 0.7), 600, 'center')
    g.strokeStyle = B; g.lineWidth = w * 0.05; g.lineCap = 'round'
    g.beginPath(); g.moveTo(w * 0.3, h * 0.58); g.lineTo(w * 0.7, h * 0.58); g.moveTo(w * 0.58, h * 0.52); g.lineTo(w * 0.7, h * 0.58); g.lineTo(w * 0.58, h * 0.64); g.stroke()
    txt(g, s.title, w / 2, h * 0.86, w * 0.09, C, 600, 'center', w * 0.86)
  } else if (kind === 'flag') {
    g.fillStyle = A; g.fillRect(0, 0, w, h)
    g.fillStyle = B; g.fillRect(0, h * 0.78, w, h * 0.22)
    const chars = [...s.title].slice(0, 6), fs = Math.min(w * 0.55, h * 0.7 / Math.max(3, chars.length))
    chars.forEach((ch, i) => txt(g, ch, w / 2, h * 0.1 + fs * (i + 0.6), fs, C, 700, 'center'))
  } else if (kind === 'arch') {
    g.fillStyle = C; g.fillRect(0, 0, w, h)
    g.fillStyle = rgba(D, 0.35); for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (i / 5), h, w * 0.22, 0, Math.PI * 2); g.fill() }
    txt(g, s.title, w / 2, h * 0.5, Math.min(h * 0.09, w * 0.11), A, 800, 'center', w * 0.7)
    txt(g, '拍照打卡', w / 2, h * 0.62, Math.min(h * 0.05, w * 0.07), B, 700, 'center')
  } else if (kind === 'desk') {
    g.fillStyle = A; g.fillRect(0, 0, w, h)
    g.fillStyle = B; g.fillRect(0, 0, w, h * 0.06)
    txt(g, '签到处', w * 0.08, h * 0.45, h * 0.26, C, 700, 'left', w * 0.6)
    txt(g, '欢迎莅临', w * 0.08, h * 0.74, h * 0.12, rgba(C, 0.7), 600, 'left',w*.58)
  } else if (kind === 'led') {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, shade(A, 0.8)); gr.addColorStop(1, mix(A, D, 0.6))
    g.fillStyle = gr; g.fillRect(0, 0, w, h)
    const rg = g.createRadialGradient(w * 0.72, h * 0.4, 0, w * 0.72, h * 0.4, h * 0.6); rg.addColorStop(0, rgba(B, 0.95)); rg.addColorStop(1, rgba(B, 0))
    g.fillStyle = rg; g.fillRect(0, 0, w, h)
    heading(w*.08,h*.42,w*.6,h*.34,h*.16,'#ffffff')
    txt(g, category, w * 0.08, h * 0.64, h * 0.07, rgba('#ffffff', 0.75), 600, 'left', w * 0.6)
  } else if (kind === 'skirt') {
    g.fillStyle = shade(A, 0.7); g.fillRect(0, 0, w, h)
    g.fillStyle = B; g.fillRect(0, 0, w, Math.max(2, h * 0.08))
  } else if (kind === 'podium') {
    g.fillStyle = C; g.fillRect(0, 0, w, h)
    g.fillStyle = A; g.beginPath(); g.arc(w / 2, h * 0.32, w * 0.22, 0, Math.PI * 2); g.fill()
    g.fillStyle = B; g.fillRect(w * 0.2, h * 0.62, w * 0.6, h * 0.03)
  } else if (kind === 'treat') {
    g.fillStyle = C; g.fillRect(0, 0, w, h)
    g.fillStyle = A; g.fillRect(0, h * 0.18, w, h * 0.18)
    txt(g, '茶歇', w / 2, h * 0.27, h * 0.12, C, 700, 'center')
  }
  artCache.set(key, c)
  return c
}

// ---------- 相机：针孔透视，地平线与镜头参数按场地照标定 ----------
export function makeCam(s, W, H) {
  const c = s.cam || CUSTOM_CAM
  const fpx = c.f * W, cx = c.vx * W, cy = c.vy * H, camX = s.w / 2, camY = s.d + c.z0, hc = c.hc
  const P = (x, y, h = 0) => { const Z = Math.max(0.35, camY - y), k = fpx / Z; return { x: cx + (x - camX) * k, y: cy + (hc - h) * k, k, z: Z } }
  return { P, fpx, cx, cy, hc, camX, camY }
}

// ---------- 几何体 ----------
function boxFaces(g, cam, x, y, L, D, H, elev, col, o = {}) {
  const { P, hc, camX } = cam
  const x0 = x - L / 2, x1 = x + L / 2, yf = y + D / 2, yb = y - D / 2, h0 = elev, h1 = elev + H
  const fBL = P(x0, yf, h0), fBR = P(x1, yf, h0), fTL = P(x0, yf, h1), fTR = P(x1, yf, h1)
  const bTL = P(x0, yb, h1), bTR = P(x1, yb, h1), bBL = P(x0, yb, h0), bBR = P(x1, yb, h0)
  const top = o.top || shade(col, 1.14), side = o.side || shade(col, 0.74)
  if (h1 < hc) poly(g, [fTL, fTR, bTR, bTL], top)
  else if (h0 > hc) poly(g, [fBL, fBR, bBR, bBL], shade(col, 0.6))
  if (x1 < camX) poly(g, [fTR, fBR, bBR, bTR], side)
  if (x0 > camX) poly(g, [fTL, fBL, bBL, bTL], side)
  const rect = { x: fTL.x, y: fTL.y, w: fTR.x - fTL.x, h: fBL.y - fTL.y }
  if (o.art) {
    g.drawImage(o.art, rect.x, rect.y, rect.w, rect.h)
    const wash = g.createLinearGradient(rect.x,rect.y,rect.x+rect.w*.34,rect.y+rect.h)
    wash.addColorStop(0,'rgba(255,251,241,.11)'); wash.addColorStop(.5,'rgba(255,251,241,0)'); wash.addColorStop(1,'rgba(23,29,43,.12)')
    g.fillStyle=wash;g.fillRect(rect.x,rect.y,rect.w,rect.h)
  }
  else {
    const gr = g.createLinearGradient(0, rect.y, 0, rect.y + rect.h)
    gr.addColorStop(0, shade(col, 1.04)); gr.addColorStop(1, shade(col, 0.88))
    g.fillStyle = gr; g.fillRect(rect.x, rect.y, rect.w, rect.h)
  }
  return rect
}
function shadow(g, cam, x, y, L, D, a = 0.34) {
  const c = cam.P(x, y, 0), f = cam.P(x, y + D / 2, 0), b = cam.P(x, y - D / 2, 0)
  const rx = Math.max(2, L / 2 * c.k * 1.12), ry = Math.max(1.5, (f.y - b.y) / 2 * 1.25 + 2)
  // 接触阴影以投影后的前后沿为准，边缘逐级变软。
  if (L>.3 && D>.25) {
    const k=Math.min(1,(c.k*D)/50)
    floorQuad(g,cam,x-.035,y+.035,L+.09,D+.12,`rgba(31,26,23,${a*.28*k})`,0)
    floorQuad(g,cam,x-.07,y+.065,L+.22,D+.27,`rgba(31,26,23,${a*.13*k})`,0)
  }
  g.save(); g.translate(c.x-.05*c.k, c.y+ry*.21); g.scale(1, ry / rx)
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(20,16,10,${a})`); gr.addColorStop(.58,`rgba(20,16,10,${a*.5})`); gr.addColorStop(1, 'rgba(20,16,10,0)')
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore()
}
function floorQuad(g, cam, x, y, L, D, fill, h = 0.005) {
  const { P } = cam
  poly(g, [P(x - L / 2, y - D / 2, h), P(x + L / 2, y - D / 2, h), P(x + L / 2, y + D / 2, h), P(x - L / 2, y + D / 2, h)], fill)
}
function pole(g, cam, x, y, h0, h1, w, col) {
  const a = cam.P(x, y, h1), b = cam.P(x, y, h0)
  g.fillStyle = col; g.fillRect(a.x - Math.max(1, w * a.k) / 2, a.y, Math.max(1, w * a.k), b.y - a.y)
}
function blobs(g, cam, x, y, h, R, n, colors, r, scaleY = 1) {
  for (let i = 0; i < n; i++) {
    const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * R
    const p = cam.P(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad * 0.3, h + Math.sin(ang) * rad * scaleY)
    const rr2 = (0.06 + r() * 0.08) * p.k * (R / 0.5) * 0.9
    const col = colors[Math.floor(r() * colors.length)]
    const gr = g.createRadialGradient(p.x - rr2 * 0.3, p.y - rr2 * 0.3, 0, p.x, p.y, rr2)
    gr.addColorStop(0, shade(col, 1.18)); gr.addColorStop(1, shade(col, 0.72))
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, Math.max(1, rr2), 0, Math.PI * 2); g.fill()
  }
}
const LEAF = ['#3E6B3A', '#557F45', '#2F5A33', '#6E9A57', '#46703F']

// 组内多个灯具/音箱的排布位置
function spread(p, n) { const gap = Math.min(0.6, p.length / Math.max(1, n)); return Array.from({ length: n }, (_, i) => p.x + (i - (n - 1) / 2) * gap) }

// 椅子：四条腿 + 坐面 + 靠背（back=-1 靠背在远侧，面向镜头；1 靠背在近侧）
function chair(g, cam, cx, cy, cover, sash, back = -1) {
  shadow(g, cam, cx, cy, 0.5, 0.5, 0.2)
  const legs = shade(cover, 0.46)
  for (const [dx, dy] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) {
    const pt=cam.P(cx+dx,cy+dy),sz=Math.max(1.2,.042*pt.k)
    g.fillStyle='rgba(38,29,22,.32)';g.beginPath();g.ellipse(pt.x,pt.y,sz,.32*sz,0,0,Math.PI*2);g.fill()
    pole(g, cam, cx + dx, cy + dy, 0, 0.42, 0.028, legs)
  }
  boxFaces(g, cam, cx, cy, 0.44, 0.42, 0.07, 0.42, cover, { top: shade(cover, 1.08) })
  const y=cy+back*.19,pt=cam.P(cx,y,.91),w=.435*pt.k,h=.455*pt.k
  const curve=Math.max(.5,w*.09)
  const mat=g.createLinearGradient(pt.x-w/2,pt.y,pt.x+w/2,pt.y)
  for(const [t,v] of [[0,.68],[.045,.93],[.25,1.04],[.72,.96],[.97,.86],[1,.62]])mat.addColorStop(t,shade(cover,v))
  g.fillStyle=mat;rr(g,pt.x-w/2,pt.y,w,h,curve);g.fill()
  g.strokeStyle='rgba(255,254,232,.58)';g.lineWidth=Math.max(.5,.006*pt.k);g.stroke()
  g.fillStyle=rgba(shade(sash,.82),.95)
  g.fillRect(pt.x-w/2,pt.y+h*.28,w,h*.15)
  g.fillStyle='rgba(63,42,17,.16)';g.fillRect(pt.x-w/2,pt.y+h*.44,w,Math.max(.5,h*.024))
}

// ---------- 单个物品 ----------
function drawItem(g, cam, s, p, ctx) {
  const { A, B, C, D } = pal(s)
  const { x, y, length: L, depth: Dp, width: H } = p
  const lit = ctx.lit
  switch (p.type) {
    case 'carpet': floorQuad(g, cam, x, y, L, Dp, rgba(shade(A, 0.85), 0.92)); break
    case 'stage': {
      shadow(g, cam, x, y, L, Dp, 0.4)
      boxFaces(g, cam, x, y, L, Dp, 0.45, 0, '#2A2C30', { top: '#34363B', art: art(s, 'skirt', L * 60, 0.45 * 60) })
      const a = cam.P(x - L / 2, y + Dp / 2, 0.45), b = cam.P(x + L / 2, y + Dp / 2, 0.45)
      g.fillStyle = rgba(B, 0.9); g.fillRect(a.x, a.y - 1, b.x - a.x, 2)
      break
    }
    case 'back': {
      shadow(g, cam, x, y, L, Dp)
      const led = s.pt.some(q => q.type === 'ledscreen' && Math.abs(q.x - x) < L / 3 && q.y >= y && q.y - y < 4)
      const img = art(s, led ? 'backplain' : 'back', 900, 900 * H / L)
      const r = boxFaces(g, cam, x, y, L, Dp, H, 0, '#3A3B3E', { top: '#55565A', side: '#2E2F31', art: img })
      lit.push({ type: 'back', rect: r, img, p })
      break
    }
    case 'truss': {
      const tc = '#C9CDD2', dark = '#80858C', sec = 0.3, top = H
      for (const px of [x - L / 2 + sec / 2, x + L / 2 - sec / 2]) boxFaces(g, cam, px, y, sec, sec, top, 0, '#9AA0A7', { side: dark, top: tc })
      const r = boxFaces(g, cam, x, y, L, sec, sec, top - sec, '#A7ADB4', { side: dark })
      g.strokeStyle = 'rgba(70,74,80,.65)'; g.lineWidth = Math.max(0.6, r.h / 10)
      const seg = Math.max(4, Math.round(r.w / Math.max(6, r.h)))
      g.beginPath(); for (let i = 0; i < seg; i++) { const a = r.x + r.w * i / seg, b = r.x + r.w * (i + 1) / seg; g.moveTo(a, r.y); g.lineTo(b, r.y + r.h); g.moveTo(b, r.y); g.lineTo(a, r.y + r.h) } g.stroke()
      ctx.trussTop = top
      break
    }
    case 'ledscreen': {
      const elev = p.elev ?? 0.6
      for (const lx of [x - L * 0.3, x + L * 0.3]) pole(g, cam, lx, y, 0, elev, 0.08, '#2A2B2E')
      shadow(g, cam, x, y, L * 0.7, Dp)
      const r = boxFaces(g, cam, x, y, L + 0.12, Dp, H + 0.12, elev - 0.06, '#151618', { side: '#0D0D0F', top: '#232427' })
      const inner = { x: r.x + r.w * 0.012, y: r.y + r.h * 0.02, w: r.w * 0.976, h: r.h * 0.96 }
      const img = art(s, 'led', 960, 960 * H / L)
      g.drawImage(img, inner.x, inner.y, inner.w, inner.h)
      lit.push({ type: 'led', rect: inner, img, p })
      break
    }
    case 'arch': {
      const r0 = rng(p.id)
      shadow(g, cam, x, y, L, Dp)
      boxFaces(g, cam, x, y, L, 0.45, 0.3, 0, '#D8D2C6', { top: '#E6E1D7' })
      const f0 = cam.P(x - L / 2 + 0.15, y, 0.3), f1 = cam.P(x + L / 2 - 0.15, y, H), k = f0.k
      const w = f1.x - f0.x, hpx = f0.y - f1.y, rad = w / 2
      const img = art(s, 'arch', 600, 600 * hpx / Math.max(1, w))
      g.save(); g.beginPath(); g.moveTo(f0.x, f0.y); g.lineTo(f0.x, f1.y + rad); g.arc(f0.x + rad, f1.y + rad, rad, Math.PI, 0); g.lineTo(f1.x, f0.y); g.closePath()
      g.fillStyle = '#F2EEE6'; g.fill(); g.clip(); g.drawImage(img, f0.x, f1.y, w, hpx); g.restore()
      // 花艺沿拱形边缘
      const flowers = ['#F4B8C4', '#FBF6EF', B, '#F7D27A', mix(B, '#ffffff', 0.4)]
      const path = []
      for (let i = 0; i <= 14; i++) path.push([f0.x, f0.y - (f0.y - f1.y - rad) * i / 14])
      for (let i = 0; i <= 18; i++) { const a = Math.PI + Math.PI * i / 18; path.push([f0.x + rad + Math.cos(a) * rad, f1.y + rad + Math.sin(a) * rad]) }
      for (let i = 14; i >= 0; i--) path.push([f1.x, f0.y - (f0.y - f1.y - rad) * i / 14])
      for (const [px, py] of path) {
        for (let j = 0; j < 3; j++) {
          const isLeaf = r0() < 0.4, sz = (isLeaf ? 0.09 : 0.11 + r0() * 0.07) * k
          const col = isLeaf ? LEAF[Math.floor(r0() * LEAF.length)] : flowers[Math.floor(r0() * flowers.length)]
          const gr = g.createRadialGradient(px - sz * 0.3, py - sz * 0.3, 0, px, py, sz)
          gr.addColorStop(0, shade(col, 1.15)); gr.addColorStop(1, shade(col, 0.75))
          g.fillStyle = gr; g.beginPath(); g.arc(px + (r0() - 0.5) * 0.22 * k, py + (r0() - 0.5) * 0.22 * k, sz, 0, Math.PI * 2); g.fill()
        }
      }
      lit.push({ type: 'spot', at: cam.P(x, y + 0.6, 0), k, p })
      break
    }
    case 'greenery': {
      const r0 = rng(p.id)
      shadow(g, cam, x, y, L, Dp)
      boxFaces(g, cam, x, y, L * 0.75, Dp * 0.7, 0.45, 0, '#D9D3C7', { top: '#5B4A3A' })
      blobs(g, cam, x, y, 0.95, 0.5, 70, LEAF, r0, 0.9)
      blobs(g, cam, x, y + 0.1, 0.95, 0.45, 18, ['#F4B8C4', '#FBF6EF', B, '#F7D27A'], r0, 0.8)
      break
    }
    case 'refreshment': {
      shadow(g, cam, x, y, L, Dp)
      boxFaces(g, cam, x, y, L, Dp, 0.88, 0, '#F4F1EA', { top: '#FBFAF6', art: art(s, 'treat', 600, 600 * 0.88 / L) })
      const r0 = rng(p.id)
      for (let i = 0; i < 3; i++) {
        const cx = x - L * 0.3 + i * L * 0.3
        for (const [hh, rr3, col] of [[0.9, 0.22, '#EDE8DE'], [1.08, 0.16, '#EDE8DE'], [1.24, 0.1, '#EDE8DE']]) {
          const c = cam.P(cx, y, hh)
          g.fillStyle = col; g.beginPath(); g.ellipse(c.x, c.y, rr3 * c.k, rr3 * c.k * 0.22, 0, 0, Math.PI * 2); g.fill()
          for (let j = 0; j < 4; j++) {
            const q = cam.P(cx + (j - 1.5) * rr3 * 0.45, y, hh + 0.035)
            g.fillStyle = [B, '#F4B8C4', C, '#8A5A3C'][Math.floor(r0() * 4)]; g.beginPath(); g.arc(q.x, q.y, 0.035 * q.k, 0, Math.PI * 2); g.fill()
          }
        }
        pole(g, cam, cx, y, 0.9, 1.24, 0.02, '#C9C3B6')
      }
      break
    }
    case 'fairylight': ctx.overhead.push(p); break
    case 'desk': {
      shadow(g, cam, x, y, L, Dp)
      boxFaces(g, cam, x, y, L, Dp, H, 0, A, { top: '#F3F0E8', art: art(s, 'desk', 500, 500 * H / L) })
      const v = cam.P(x + L * 0.3, y, H + 0.18); g.fillStyle = mix(B, '#ffffff', 0.2); g.beginPath(); g.arc(v.x, v.y, 0.12 * v.k, 0, Math.PI * 2); g.fill()
      break
    }
    case 'table': {
      shadow(g, cam, x, y, L, Dp)
      boxFaces(g, cam, x, y, L, Dp, H, 0, mix(C, A, 0.08), { top: '#FBF9F4', side: shade(C, 0.8) })
      const f = cam.P(x - L / 2, y + Dp / 2, H), e = cam.P(x + L / 2, y + Dp / 2, H * 0.55)
      g.fillStyle = A; g.fillRect(f.x, f.y, e.x - f.x, (e.y - f.y) * 0.35)
      const r0 = rng(p.id)
      for (let i = 0; i < 4; i++) {
        const bx = x - L * 0.35 + i * L * 0.22, hgt = 0.1 + r0() * 0.18
        boxFaces(g, cam, bx, y - 0.05, 0.18, 0.18, hgt, H, [B, D, A, '#E8D9C2'][i], {})
      }
      break
    }
    case 'seating': {
      const rows = p.rows || Math.max(1, Math.ceil(p.qty / Math.max(2, Math.floor(L / 0.55)))), cols = p.cols || Math.ceil(p.qty / rows)
      const cover = s.kind === '市集' ? '#B48A5E' : '#F1EEE8', sash = s.kind === '市集' ? '#8C6744' : B
      let left = p.qty
      for (let r = 0; r < rows; r++) {
        const cy = y - Dp / 2 + (r + 0.5) * (Dp / rows)
        const n = Math.min(cols, left); left -= n
        for (let c = 0; c < n; c++) {
          const cx = x - L / 2 + (c + 0.5) * (L / cols)
          chair(g, cam, cx, cy, cover, sash, 1)
        }
      }
      break
    }
    case 'lounge': {
      shadow(g, cam, x, y, L, Dp, 0.3)
      const lc = s.theme === 4 ? '#2E2E31' : '#EDE7DC'
      chair(g, cam, x - 0.62, y - 0.45, lc, B, -1); chair(g, cam, x + 0.62, y - 0.45, lc, B, -1)
      const t = cam.P(x, y, 0.75), bt = cam.P(x, y, 0)
      const r=.45*t.k,base=.45*bt.k
      const cloth=g.createLinearGradient(t.x-r,0,t.x+r,0)
      for(const [pos,col]of [[0,'#B1A798'],[.17,'#CBC2B5'],[.38,'#EFE9DF'],[.66,'#E1D7C8'],[1,'#AEA699']])cloth.addColorStop(pos,col)
      g.fillStyle=cloth;g.beginPath();g.moveTo(t.x-r,t.y);g.lineTo(t.x+r,t.y)
      g.ellipse(bt.x,bt.y,base,base*.22,0,0,Math.PI);g.closePath();g.fill()
      for(let i=-7;i<=7;i++){
        const u=i/8, lens=Math.sqrt(1-u*u)
        g.lineWidth=1.25;g.strokeStyle=i%2?'rgba(255,255,249,.32)':'rgba(73,59,44,.1)'
        g.beginPath();g.moveTo(t.x+u*r,t.y+r*.21*lens);g.lineTo(bt.x+u*base,bt.y+base*.21*lens);g.stroke()
      }
      g.fillStyle='#FBF8F1';g.beginPath();g.ellipse(t.x,t.y,r,r*.25,0,0,Math.PI*2);g.fill()
      g.strokeStyle='#D3CBBF';g.lineWidth=Math.max(.6,r*.021);g.stroke()
      const pot=cam.P(x,y,.89)
      g.fillStyle=mix(B,'#ffffff',.18);rr(g,pot.x-.042*t.k,pot.y,.084*t.k,.145*t.k,.018*t.k);g.fill()
      const seed=rng(p.id)
      blobs(g,cam,x,y,.964,.087,14,LEAF,seed,.84)
      blobs(g,cam,x,y,.98,.065,9,['#FCF0D9',B,'#FEFCF6'],seed,.72)
      chair(g, cam, x - 0.62, y + 0.45, lc, B, 1); chair(g, cam, x + 0.62, y + 0.45, lc, B, 1)
      break
    }
    case 'vip': {
      shadow(g, cam, x, y, L, Dp)
      const sofa = s.theme === 4 ? '#2A2A2D' : '#E8E1D4'
      boxFaces(g,cam,x,y-Dp/2+.25,L*.45,.4,.42,0,'#3C3530',{top:'#4A423C'})
      boxFaces(g,cam,x,y+.05,L,.65,.42,0,sofa)
      for (const ax of [x-L/2+.1,x+L/2-.1])boxFaces(g,cam,ax,y+.05,.2,.7,.6,0,shade(sofa,.95))
      for(let i=-1;i<=1;i++)boxFaces(g,cam,x+i*L/3,y+Dp/2-.15,L/3-.012,.25,.83,.015,shade(sofa,.94))
      break
    }
    case 'podium': shadow(g, cam, x, y, L, Dp); boxFaces(g, cam, x, y, L, Dp, H, ctx.onStage(p) ? 0.45 : 0, C, { art: art(s, 'podium', 200, 200 * H / L) }); break
    case 'bench': shadow(g, cam, x, y, L, Dp); boxFaces(g, cam, x, y, L, Dp, H, 0, '#B08A62', { top: '#C59D72' }); break
    case 'panel': {
      shadow(g, cam, x, y, L, Dp)
      for (const lx of [x - L * 0.4, x + L * 0.4]) pole(g, cam, lx, y, 0, 0.25, 0.04, '#3A3A3C')
      const img = art(s, 'panel', 360, 360 * (H - 0.2) / L, p.name + '#' + p.id)
      const r = boxFaces(g, cam, x, y, L, 0.05, H - 0.2, 0.25, '#EDEAE3', { art: img })
      lit.push({ type: 'panel', rect: r, img, p })
      break
    }
    case 'sign': {
      for (const lx of [x - L * 0.35, x + L * 0.35]) pole(g, cam, lx, y, 0, 0.2, 0.04, '#3A3A3C')
      shadow(g, cam, x, y, L, Dp, 0.25)
      boxFaces(g, cam, x, y, L, 0.04, H - 0.2, 0.2, A, { art: art(s, 'sign', 240, 240 * (H - 0.2) / L) })
      break
    }
    case 'flag': {
      shadow(g, cam, x, y, 0.5, 0.4, 0.25)
      pole(g, cam, x - L / 2, y, 0, H, 0.035, '#8F9398')
      boxFaces(g, cam, x, y, L, 0.02, H * 0.78, H * 0.18, A, { art: art(s, 'flag', 160, 160 * H * 0.78 / L) })
      break
    }
    case 'washlight': {
      for (const fx of spread(p, p.qty)) {
        pole(g, cam, fx, y, 0, 2.3, 0.04, '#2C2D30')
        const a = cam.P(fx - 0.35, y, 0), b = cam.P(fx + 0.35, y, 0), t = cam.P(fx, y, 0.6)
        g.strokeStyle = '#2C2D30'; g.lineWidth = Math.max(1, 0.025 * t.k); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(t.x, t.y); g.lineTo(b.x, b.y); g.stroke()
        boxFaces(g, cam, fx, y, 0.32, 0.3, 0.28, 2.3, '#1E1F22')
        ctx.lights.push({ kind: 'wash', at: [fx, y, 2.42] })
      }
      break
    }
    case 'parlight': {
      for (const fx of spread(p, p.qty)) {
        boxFaces(g, cam, fx, y, 0.26, 0.26, 0.3, 0, '#1E1F22')
        ctx.lights.push({ kind: 'par', at: [fx, y, 0.3] })
      }
      break
    }
    case 'tracklight': {
      const a = cam.P(x - L / 2, y, 3.0), b = cam.P(x + L / 2, y, 3.0)
      g.fillStyle = '#2C2D30'; g.fillRect(a.x, a.y - 1, b.x - a.x, Math.max(2, 0.05 * a.k))
      for (const fx of spread(p, p.qty)) { boxFaces(g, cam, fx, y, 0.14, 0.18, 0.18, 2.82, '#1E1F22'); ctx.lights.push({ kind: 'track', at: [fx, y, 2.85] }) }
      break
    }
    case 'speaker': {
      shadow(g, cam, x, y, 0.6, 0.6, 0.25)
      pole(g, cam, x, y, 0, 1.0, 0.05, '#2C2D30')
      const r = boxFaces(g, cam, x, y, 0.55, 0.45, 0.9, 1.0, '#202124')
      g.fillStyle = '#34363A'; for (const fy of [0.3, 0.72]) { g.beginPath(); g.arc(r.x + r.w / 2, r.y + r.h * fy, r.w * 0.28, 0, Math.PI * 2); g.fill() }
      break
    }
    case 'avdesk': shadow(g, cam, x, y, L, Dp); boxFaces(g, cam, x, y, L, Dp, 0.75, 0, '#2E3033'); boxFaces(g, cam, x, y - 0.1, L * 0.8, Dp * 0.5, 0.12, 0.75, '#1B1C1E', { top: '#3D4046' }); break
    case 'power': shadow(g, cam, x, y, L, Dp, 0.25); { const r = boxFaces(g, cam, x, y, L, Dp, H, 0, '#A5AAB0'); g.fillStyle = '#E3B341'; g.fillRect(r.x, r.y + r.h * 0.12, r.w, r.h * 0.06) } break
    case 'barrier': {
      for (const bx of [x - L / 2, x, x + L / 2]) pole(g, cam, bx, y, 0, H, 0.05, '#BFC3C8')
      const a = cam.P(x - L / 2, y, H * 0.9), b = cam.P(x + L / 2, y, H * 0.9)
      g.strokeStyle = shade(A, 0.9); g.lineWidth = Math.max(1.5, 0.05 * a.k); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke()
      break
    }
    default: boxFaces(g, cam, x, y, L, Dp, H, 0, '#9CA3AF')
  }
}

function catenary(cam, x0, x1, y, h, sag, n) {
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return cam.P(x0 + (x1 - x0) * t, y, h - sag * 4 * t * (1 - t)) })
}

// ---------- 主渲染 ----------
// opts: { original, bg:'photo'|'studio', watermark:true }
export function renderScene(s, c, photo, opts = {}) {
  const g = c.getContext('2d'), W = c.width, H = c.height
  if (photo && opts.bg !== 'studio') {
    const ir = photo.width / photo.height, cr = W / H
    let sw = photo.width, sh = photo.height, sx = 0, sy = 0
    if (ir > cr) { sw = photo.height * cr; sx = (photo.width - sw) / 2 } else { sh = photo.width / cr; sy = (photo.height - sh) / 2 }
    g.drawImage(photo, sx, sy, sw, sh, 0, 0, W, H)
  } else studio(g, W, H, s)
  if (opts.original) { if (opts.watermark !== false) stamp(g, W, H, '场地原图'); return }
  const cam = makeCam(s, W, H)
  const { A, B, D } = pal(s)
  const mode = s.lighting || 'daylight'
  const stage = s.pt.find(p => p.type === 'stage')
  const ctx = {
    lit: [], lights: [], overhead: [],
    onStage: p => stage && Math.abs(p.x - stage.x) < stage.length / 2 && Math.abs(p.y - stage.y) < stage.depth / 2
  }
  // 地面层先画，其余按远近排序（远的先画）
  const floor = s.pt.filter(p => p.type === 'carpet' || p.type === 'stage')
  const rest = s.pt.filter(p => !floor.includes(p)).sort((a, b) => (a.y + (a.type === 'truss' ? -0.3 : 0)) - (b.y + (b.type === 'truss' ? -0.3 : 0)))
  for (const p of [...floor, ...rest]) { g.save(); drawItem(g, cam, s, p, ctx); g.restore() }
  // 串灯电线
  for (const p of ctx.overhead) {
    for (const off of [-0.25, 0.25]) {
      const pts = catenary(cam, p.x - p.length / 2, p.x + p.length / 2, p.y + off, 3.4, 0.45, 40)
      g.strokeStyle = 'rgba(40,36,30,.55)'; g.lineWidth = Math.max(0.6, 0.012 * pts[20].k)
      g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke()
    }
  }

  // ---- 灯光氛围：先整体调色，再把被照亮/自发光的部分“点亮” ----
  g.save()
  if (mode === 'daylight') {
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, H)
  } else if (mode === 'warm') {
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(232,170,105,.55)'; g.fillRect(0, 0, W, H)
    g.fillStyle = 'rgba(70,52,38,.38)'; g.fillRect(0, 0, W, H)
  } else {
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(22,24,44,.86)'; g.fillRect(0, 0, W, H)
    const hz = g.createLinearGradient(0, 0, 0, H * 0.6); hz.addColorStop(0, rgba(D, 0.25)); hz.addColorStop(1, rgba(D, 0))
    g.globalCompositeOperation = 'screen'; g.fillStyle = hz; g.fillRect(0, 0, W, H)
  }
  g.restore()

  const strength = { daylight: 0, warm: 0.62, stage: 0.92 }[mode]
  const back = s.pt.find(p => p.type === 'back')
  // 被灯照亮的画面重新提亮
  if (strength) {
    for (const L of ctx.lit) {
      g.save(); g.globalAlpha = L.type === 'led' ? 1 : L.type === 'back' ? strength : L.type === 'panel' ? strength * 0.8 : 0
      if (g.globalAlpha > 0 && L.img) g.drawImage(L.img, L.rect.x, L.rect.y, L.rect.w, L.rect.h)
      g.restore()
    }
  }
  g.save(); g.globalCompositeOperation = 'lighter'
  const beam = (from, to, halfW0, halfW1, col, a) => {
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len
    const gr = g.createLinearGradient(from.x, from.y, to.x, to.y)
    gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0))
    g.fillStyle = gr; g.beginPath()
    g.moveTo(from.x + nx * halfW0, from.y + ny * halfW0); g.lineTo(to.x + nx * halfW1, to.y + ny * halfW1)
    g.lineTo(to.x - nx * halfW1, to.y - ny * halfW1); g.lineTo(from.x - nx * halfW0, from.y - ny * halfW0); g.closePath(); g.fill()
  }
  const glow = (pt, r, col, a) => { const gr = g.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(pt.x - r, pt.y - r, r * 2, r * 2) }
  const tgt = back ? [back.x, back.y + 0.3, back.width * 0.55] : [s.w / 2, s.d * 0.3, 1.2]
  const warmCol = '#FFC98A', whiteCol = '#FFF1D8'
  for (const Lt of ctx.lights) {
    const from = cam.P(...Lt.at)
    if (Lt.kind === 'wash') {
      const to = cam.P(tgt[0] + (Lt.at[0] - tgt[0]) * 0.25, tgt[1], tgt[2])
      const a = mode === 'stage' ? 0.14 : mode === 'warm' ? 0.12 : 0.04
      beam(from, to, 0.08 * from.k, 0.9 * to.k, mode === 'warm' ? warmCol : whiteCol, a)
      glow(from, 0.22 * from.k, whiteCol, mode === 'daylight' ? 0.2 : 0.7)
    } else if (Lt.kind === 'par') {
      const col = Lt.at[0] < s.w / 2 ? B : D
      const to = cam.P(Lt.at[0] + (tgt[0] - Lt.at[0]) * 0.2, Lt.at[1] - 0.3, 3.6)
      const a = mode === 'stage' ? 0.42 : mode === 'warm' ? 0.18 : 0.05
      beam(from, to, 0.1 * from.k, 0.9 * to.k, mode === 'warm' ? '#FFB067' : col, a)
      glow(from, 0.3 * from.k, mode === 'warm' ? '#FFB067' : col, mode === 'daylight' ? 0.3 : 0.9)
    } else if (Lt.kind === 'track') {
      const to = cam.P(Lt.at[0], Lt.at[1] + 0.9, 0.3)
      beam(from, to, 0.05 * from.k, 0.6 * to.k, warmCol, mode === 'daylight' ? 0.08 : 0.28)
    }
  }
  if (mode === 'stage') {
    // 追光：从高处打向舞台区的多道光柱 + 地面光斑
    const cx = back ? back.x : s.w / 2, fy = stage ? stage.y + stage.depth / 2 : (back ? back.y + 2 : s.d * 0.3)
    const cols = [B, '#FFFFFF', D, B, D]
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * Math.min(2.2, s.w * 0.11)
      const from = cam.P(cx + off * 1.6, fy - 1.5, 7.5), to = cam.P(cx + off * 0.7, fy - 0.6, stage ? 0.45 : 0)
      beam(from, to, 0.08 * from.k, 0.75 * to.k, cols[i], 0.26)
      g.save(); g.translate(to.x, to.y); g.scale(1, 0.28); glow({ x: 0, y: 0 }, 1.1 * to.k, cols[i], 0.55); g.restore()
    }
  }
  if (mode === 'warm' && back) {
    const c0 = cam.P(back.x, back.y + 0.2, back.width * 0.6)
    glow(c0, back.length * 0.65 * c0.k, '#FFB36B', 0.26)
    for (const p of s.pt.filter(q => ['table', 'refreshment', 'lounge', 'desk'].includes(q.type))) {
      const q = cam.P(p.x, p.y, 0.9); g.save(); g.translate(q.x, q.y); g.scale(1, 0.45); glow({ x: 0, y: 0 }, 1.3 * q.k, '#FFC27E', 0.22); g.restore()
    }
  }
  for (const L of ctx.lit) {
    if (L.type === 'led') {
      const c0 = { x: L.rect.x + L.rect.w / 2, y: L.rect.y + L.rect.h / 2 }
      glow(c0, L.rect.w * 0.75, D, mode === 'daylight' ? 0.12 : 0.3)
      const fl = cam.P(L.p.x, L.p.y + 1.2, 0)
      g.save(); g.translate(fl.x, fl.y); g.scale(1, 0.22); glow({ x: 0, y: 0 }, L.rect.w * 0.6, mix(D, B, 0.4), mode === 'daylight' ? 0.06 : 0.22); g.restore()
    }
    if (L.type === 'spot' && strength) { g.save(); g.translate(L.at.x, L.at.y); g.scale(1, 0.35); glow({ x: 0, y: 0 }, 2.2 * L.k, '#FFD9A0', 0.3 * strength); g.restore() }
  }
  // 串灯灯泡
  for (const p of ctx.overhead) {
    for (const off of [-0.25, 0.25]) {
      const pts = catenary(cam, p.x - p.length / 2, p.x + p.length / 2, p.y + off, 3.4, 0.45, Math.round(p.length / 0.3))
      for (const q of pts) {
        glow(q, Math.max(3, 0.16 * q.k), '#FFD27A', mode === 'daylight' ? 0.35 : 0.85)
        g.fillStyle = mode === 'daylight' ? 'rgba(255,240,200,.6)' : 'rgba(255,248,225,.95)'
        g.beginPath(); g.arc(q.x, q.y, Math.max(0.8, 0.025 * q.k), 0, Math.PI * 2); g.fill()
      }
    }
  }
  g.restore()
  // 暗角
  const vg = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75)
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, mode === 'stage' ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.22)')
  g.fillStyle = vg; g.fillRect(0, 0, W, H)
  if (opts.calibrate) calibrateGuides(g, cam, s, W, H)
  if (opts.watermark !== false) stamp(g, W, H, WATERMARK)
}

// 透视校准参考：地面 1 米网格、墙角边界与地平线，半透明叠在实景上，对齐地砖或墙脚即可
function calibrateGuides(g, cam, s, W, H) {
  const line = (a, b) => { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke() }
  g.save()
  g.lineWidth = Math.max(1, W / 1100); g.strokeStyle = 'rgba(255,255,255,.42)'
  for (let x = 0; x <= s.w + 1e-6; x += 1) line(cam.P(x, 0), cam.P(x, s.d))
  for (let y = 0; y <= s.d + 1e-6; y += 1) line(cam.P(0, y), cam.P(s.w, y))
  g.lineWidth = Math.max(2, W / 520); g.strokeStyle = 'rgba(134,239,200,.95)'
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 4
  const c = [cam.P(0, 0), cam.P(s.w, 0), cam.P(s.w, s.d), cam.P(0, s.d)]
  for (let i = 0; i < 4; i++) line(c[i], c[(i + 1) % 4])
  const wallH = 3
  line(cam.P(0, 0), cam.P(0, 0, wallH)); line(cam.P(s.w, 0), cam.P(s.w, 0, wallH))
  line(cam.P(0, 0, wallH), cam.P(s.w, 0, wallH))
  g.shadowBlur = 0
  g.setLineDash([W / 90, W / 120]); g.strokeStyle = 'rgba(255,214,120,.95)'
  line({ x: 0, y: cam.cy }, { x: W, y: cam.cy })
  g.setLineDash([])
  const fs = Math.max(12, Math.round(W * 0.011))
  txt(g, '地平线', W - fs * 0.8, cam.cy - fs * 0.7, fs, 'rgba(255,214,120,.98)', 600, 'right')
  const o = cam.P(0, s.d)
  txt(g, `地面 1 米网格 · ${s.w}×${s.d} 米`, Math.max(fs, o.x + fs * 0.5), Math.min(H - fs, o.y - fs * 0.6), fs, 'rgba(255,255,255,.95)', 600, 'left')
  g.restore()
}

// 无照片时的“影棚”背景（自有场地未上传照片 / 点位缩略图）
function studio(g, W, H, s) {
  const c = makeCam(s, W, H), hy = c.cy
  const wall = g.createLinearGradient(0, 0, 0, hy + H * 0.05); wall.addColorStop(0, '#E9E8E4'); wall.addColorStop(1, '#DAD8D2')
  g.fillStyle = wall; g.fillRect(0, 0, W, H)
  const fl = g.createLinearGradient(0, hy, 0, H); fl.addColorStop(0, '#CFCBC3'); fl.addColorStop(1, '#BDB8AE')
  const back = c.P(0, -0.6, 0)
  g.fillStyle = fl; g.fillRect(0, back.y, W, H - back.y)
}

// 永久水印：右下角，克制清晰
export function stamp(g, W, H, text = WATERMARK) {
  const fs = Math.max(11, Math.round(W * 0.0125))
  g.save(); g.font = `600 ${fs}px ${FONT}`
  const tw = g.measureText(text).width, pad = fs * 0.75, bw = tw + pad * 2, bh = fs * 2
  const x = W - bw - fs, y = H - bh - fs
  g.fillStyle = 'rgba(24,24,27,.72)'; rr(g, x, y, bw, bh, fs * 0.4); g.fill()
  g.fillStyle = '#FFFFFF'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x + pad, y + bh / 2)
  g.restore()
}

// ---------- 平面图 ----------
const CAT_STYLE = { M: ['#E6EFEC', '#1F5C4E'], F: ['#ECEEF6', '#3B4A7A'], L: ['#FBF1E3', '#B45309'], S: ['#EFEFEC', '#6B7280'], D: ['#EFEFEC', '#6B7280'] }
export function planFrame(s, c) {
  const padX = 90, padTop = 80, padBottom = 90
  const u = Math.min((c.width - padX * 2) / s.w, (c.height - padTop - padBottom) / s.d)
  return { u, ox: (c.width - u * s.w) / 2, oy: padTop + (c.height - padTop - padBottom - u * s.d) / 2 }
}
export function drawPlan(s, c, opts = {}) {
  const g = c.getContext('2d'), W = c.width, H = c.height
  const { u, ox, oy } = planFrame(s, c), RW = s.w * u, RH = s.d * u
  g.fillStyle = '#FBFBF9'; g.fillRect(0, 0, W, H)
  if(opts.ref&&opts.bounds){g.globalAlpha=.38;g.drawImage(opts.ref,...opts.bounds,ox,oy,RW,RH);g.globalAlpha=1}
  g.strokeStyle = '#ECECE6'; g.lineWidth = 1
  g.beginPath()
  for (let i = 1; i < s.w; i++) { g.moveTo(ox + i * u, oy); g.lineTo(ox + i * u, oy + RH) }
  for (let i = 1; i < s.d; i++) { g.moveTo(ox, oy + i * u); g.lineTo(ox + RW, oy + i * u) }
  g.stroke()
  g.strokeStyle = '#18181B'; g.lineWidth = 3; g.strokeRect(ox, oy, RW, RH)
  // 入口方向仅供布置讨论，不能将建议位置画成实测门洞。
  const ex = ox + RW / 2
  txt(g, '建议入口方向', ex, oy + RH + 30, 19, '#1F5C4E', 600, 'center')
  // 尺寸
  g.font = `500 14px ${FONT}`
  txt(g, `${s.w} 米`, ox + RW / 2, oy - 30, 20, '#6B7280', 500, 'center')
  g.save(); g.translate(ox - 30, oy + RH / 2); g.rotate(-Math.PI / 2); txt(g, `${s.d} 米`, 0, 0, 20, '#6B7280', 500, 'center'); g.restore()
  g.strokeStyle = '#C9C9C2'; g.lineWidth = 1
  g.beginPath(); g.moveTo(ox, oy - 12); g.lineTo(ox + RW, oy - 12); g.moveTo(ox - 14, oy); g.lineTo(ox - 14, oy + RH); g.stroke()

  const bad = new Set(errors(s).flatMap(e => e.match(/P\d+/g) || []))
  const order = { carpet: 0, stage: 1, fairylight: 9, truss: 8 }
  const items = [...s.pt].sort((a, b) => (order[a.type] ?? 4) - (order[b.type] ?? 4))
  const { A, B } = pal(s), labels = []
  for (const p of items) {
    const cx = ox + p.x * u, cy = oy + p.y * u, w = Math.max(6, p.length * u), h = Math.max(6, p.depth * u)
    const [fill, stroke] = CAT_STYLE[codeCategory(p.material)] || CAT_STYLE.M
    const sel = p.id === opts.selected
    const sc = bad.has(p.id) ? '#C53929' : sel ? '#1F5C4E' : stroke
    g.lineWidth = sel ? 2.5 : 1.4; g.strokeStyle = sc
    if (p.type === 'fairylight') { g.setLineDash([6, 6]); g.beginPath(); g.moveTo(cx - w / 2, cy); g.lineTo(cx + w / 2, cy); g.stroke(); g.setLineDash([]) }
    else if (p.type === 'truss') { g.setLineDash([4, 4]); g.strokeRect(cx - w / 2, cy - h / 2, w, h); g.setLineDash([]) }
    else if (p.type === 'lounge') {
      g.fillStyle = fill; g.beginPath(); g.arc(cx, cy, Math.min(w, h) * 0.26, 0, Math.PI * 2); g.fill(); g.stroke()
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; g.beginPath(); g.arc(cx + Math.cos(a) * w * 0.36, cy + Math.sin(a) * h * 0.36, Math.min(w, h) * 0.09, 0, Math.PI * 2); g.fillStyle = stroke; g.fill() }
    } else if (p.type === 'greenery') {
      g.fillStyle = '#DDEBD7'; g.beginPath(); g.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = bad.has(p.id) ? '#C53929' : '#3E6B3A'; g.stroke()
    } else if (p.type === 'arch') {
      g.fillStyle = mix(B, '#ffffff', 0.7); g.fillRect(cx - w / 2, cy - h / 2, w, h); g.strokeRect(cx - w / 2, cy - h / 2, w, h)
      g.beginPath(); g.arc(cx, cy + h / 2, w / 2 * 0.8, Math.PI, 0); g.stroke()
    } else {
      g.fillStyle = p.type === 'stage' ? '#E4E4E0' : p.type === 'carpet' ? rgba(A, 0.18) : p.type === 'ledscreen' ? '#2A2B2E' : p.type === 'back' ? A : fill
      g.fillRect(cx - w / 2, cy - h / 2, w, h); g.strokeRect(cx - w / 2, cy - h / 2, w, h)
      if (p.type === 'seating') {
        const rows = p.rows || 2, cols = p.cols || Math.ceil(p.qty / rows)
        g.fillStyle = stroke
        let left = p.qty
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols && left > 0; k++, left--) {
          const sx = cx - w / 2 + (k + 0.5) * w / cols, sy = cy - h / 2 + (r + 0.5) * h / rows, sz = Math.min(w / cols, h / rows) * 0.5
          g.fillRect(sx - sz / 2, sy - sz / 2, sz, sz)
        }
      }
    }
    labels.push({ p, cx, cy, w, h, sel })
  }
  // 细长构件与同轴叠放的灯架也有独立点号。编号优先，再放附近能容下的品名。
  const seen = [], placed = []
  const gap = 5, fs = opts.indexed ? 21 : 17, hh = opts.indexed ? 16 : 13
  const available = (x,y,a,b) => x-a>=14 && x+a<=W-14 && y-b>=oy-4 && y+b<=oy+RH+4 &&
    seen.every(r => Math.abs(r.x-x)>=a+r.a+gap || Math.abs(r.y-y)>=b+r.b+gap)
  for (const { p,cx,cy,w,h,sel } of labels.sort((a,b) => a.w*a.h - b.w*b.h)) {
    g.font = `600 ${fs}px ${FONT}`
    const a = g.measureText(p.id).width / 2 + 9, b = hh
    const y0 = Math.max(oy+b,Math.min(cy,oy+RH-b))
    const candidates = [[cx,y0],[cx+w*.32,y0],[cx-w*.32,y0],[cx,y0+h*.32],[cx,y0-h*.32]]
    for (let k=1;k<=4;k++) {
      const dx=(2*a+gap+1)*k,dy=(2*b+gap+1)*k
      candidates.push([cx,y0+dy],[cx,y0-dy],[cx+dx,y0],[cx-dx,y0],[cx+dx,y0+dy],[cx-dx,y0+dy],[cx+dx,y0-dy],[cx-dx,y0-dy])
    }
    const pos=candidates.find(([x,y])=>available(x,y,a,b))
    if (!pos && !sel) continue
    const [x,y]=pos||[cx,y0], color=bad.has(p.id)?'#BB3C30':sel?'#167865':'#1D3048'
    if (Math.abs(x-cx)>w/2 || Math.abs(y-cy)>h/2) {
      g.strokeStyle=color;g.lineWidth=1.4;g.beginPath();g.moveTo(cx,cy);g.lineTo(x,y);g.stroke()
    }
    seen.push({x,y,a,b})
    placed.push({p,x,y,a,b,color,sel})
  }
  if (opts.interactive) planLabels.set(c,placed)
  for (const {p,x,y,a,b,color,sel} of placed.sort((a,b)=>Number(b.sel)-Number(a.sel))) {
    g.fillStyle = color
    rr(g,x-a,y-b,2*a,2*b,5);g.fill()
    txt(g,p.id,x,y+.5,fs,'#FFFFFF',600,'center')
    if (opts.indexed || (!sel && u<=40)) continue
    const name=GROUPED.has(p.type)?`${p.name} ×${p.qty}`:p.name
    g.font=`500 16px ${FONT}`
    const half=Math.min(110,g.measureText(name).width/2)
    const ly=[y+b+15,y-b-15].find(v=>available(x,v,half,9))
    if (!ly) continue
    seen.push({x,y:ly,a:half,b:9})
    g.lineWidth=5;g.strokeStyle='#FBFBF9';g.textAlign='center'
    g.strokeText(name,x,ly,220);txt(g,name,x,ly,16,'#3F3F46',500,'center',220)
  }
  const note=opts.interactive?'1 格 = 1 米 · 可拖动点位':'1 格 = 1 米'
  txt(g,note,W-32,oy+RH+(W<680?58:30),17,'#69798C',500,'right')
  return { u, ox, oy }
}
const planLabels = new WeakMap()

// 导出只包含按实测尺寸生成的点位和索引，不嵌入用户原始底图。
export function planSheet(s,revision,aligned=false) {
  const frame=board(1690,1220)
  drawPlan(s,frame,{indexed:true})
  const top=208, row=49, first=22, rest=Math.max(0,s.pt.length-first)
  const extra=rest ? 108+row*Math.ceil(rest/3) : 0
  const out=board(2700,1590+extra),g=out.getContext('2d')
  const ink='#142A43',muted='#4C6177',green='#137763',line='#D8E0E9'
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  const text=(t,x,y,size,color=ink,weight=500,align='left',max)=>txt(g,String(t),x,y,size,color,weight,align,max)
  const warnings=errors(s)
  box(0,0,out.width,out.height,'#FFFFFF')
  box(0,0,2700,162,ink)
  box(0,0,17,162,'#49B8A1')
  text(s.title+' · 点位布置图',64,60,45,'#FFF',650,'left',1770)
  text(`${s.venue}   /   ${s.kind}   /   ${s.w} × ${s.d} 米   /   ${s.people} 人`,66,119,26,'#D0DFE9',500,'left',1770)
  text(`${s.name}  ·  第 ${revision || 1} 版`,2630,63,33,'#FFF',600,'right',740)
  text(aligned?'已按实测场地校准 · 省略原始底图':'按场地尺寸布置 · 现场复尺后实施',2630,119,24,'#C8DDE8',500,'right')
  g.drawImage(frame,58,top)
  const cols=[0,106,362,551,795], labels=['点号','物料名称','中心坐标','占地长 × 深','数量']
  const table=(points,x,y)=>{
    const width=826
    box(x,y,width,row,ink)
    labels.forEach((l,i)=>text(l,x+18+cols[i],y+row/2,23,'#FFF',600,i===4?'right':'left'))
    points.forEach((p,i)=>{
      const Y=y+(i+1)*row
      box(x,Y,width,row,i%2?'#F2F6F9':'#FFF')
      box(x,Y+row-1,width,1,line)
      const values=[p.id,p.name,p.x+' , '+p.y,p.length+' × '+p.depth,p.qty+(p.unit||'')]
      values.forEach((v,j)=>text(v,x+18+cols[j],Y+row/2,22,j===0?green:ink,j===0?650:500,j===4?'right':'left',[83,232,171,159,81][j]))
    })
  }
  text(`点位索引   /   ${s.pt.length} 处`,1815,top+25,31,ink,650)
  text('单位 · 米',2642,top+25,24,muted,500,'right')
  table(s.pt.slice(0,first),1815,top+71)
  for(let j=0;j<3&&rest>j;j++){
    const n=Math.ceil(rest/3), pts=s.pt.slice(first+n*j,first+n*(j+1))
    if(pts.length)table(pts,58+j*879,top+1260)
  }
  const y=out.height-124
  box(58,y,2583,2,line)
  text('定位基准',60,y+54,25,green,650)
  text('图内左上角为原点，横向向右、纵向向下。坐标取物料中心。',195,y+54,24,muted)
  text(warnings.length?`请调整 ${warnings.length} 处 · ${warnings[0]}`:'布置示意 · 出入口、净空及安全条件须由现场负责人复核',2640,y+54,24,warnings.length?'#BB3C30':muted,550,'right',1320)
  return out
}

export function hitPlan(s, c, px, py) {
  const { u, ox, oy } = planFrame(s, c)
  const x = (px - ox) / u, y = (py - oy) / u
  const mark=planLabels.get(c)?.find(l=>Math.abs(px-l.x)<=l.a&&Math.abs(py-l.y)<=l.b)
  if (mark && s.pt.includes(mark.p)) return {hit:mark.p,x,y}
  const order = { carpet: 0, stage: 1, truss: 2, fairylight: 3 }
  const cand = s.pt.filter(p => Math.abs(p.x - x) <= Math.max(0.25, p.length / 2) && Math.abs(p.y - y) <= Math.max(0.25, p.depth / 2))
  cand.sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9) || a.length * a.depth - b.length * b.depth)
  return { hit: cand.pop() || null, x, y }
}

// ---------- 施工打卡：点位参考图与演示现场照 ----------
function soloScene(s, p) {
  const L = Math.max(p.length, 1.2), D = Math.max(p.depth, 1)
  const w = Math.max(L + 1.6, 3), d = D + 2.4
  const q = { ...p, x: w / 2, y: 1.2 + D / 2, elev: p.elev }
  if (p.type === 'fairylight') q.length = Math.min(p.length, w - 0.4)
  const camZ = Math.max(1.5, L * 0.9)
  return { ...s, w, d, pt: [q], cam: { vx: 0.5, vy: 0.38, f: 0.9, hc: 1.5, z0: camZ }, lighting: 'daylight' }
}
export function pointThumb(s, p, W = 320, H = 240, opts = {}) {
  const c = board(W, H)
  renderScene({ ...soloScene(s, p), theme: opts.theme ?? s.theme }, c, null, { bg: 'studio', watermark: opts.watermark ?? false })
  return c
}
// kind: ok 合格 / missing 缺件少装 / mismatch 颜色样式不符（本地生成，仅用于现场零素材演示）
export function demoSitePhoto(s, p, kind = 'ok', W = 640, H = 480) {
  const r = rng(p.id + kind)
  let q = { ...p }
  if (kind === 'missing' && GROUPED.has(p.type)) q.qty = Math.max(1, Math.round(p.qty * 0.35))
  const c = pointThumb(s, q, W, H, { theme: kind === 'mismatch' ? (s.theme + 2) % themes.length : s.theme })
  const g = c.getContext('2d')
  if (kind === 'mismatch') {
    // 颜色样式不符：把装置本体换成明显不同的颜色（背景不动）
    const tint = rgb(s.theme === 3 ? '#2563EB' : '#C2410C'), id0 = g.getImageData(0, 0, W, H), d0 = id0.data
    for (let yy = 0; yy < H; yy++) {
      const ref = [0, 1, 2].map(ch => { const v = [0, 2, 4, 6, 8, W - 9, W - 7, W - 5, W - 3, W - 1].map(xx => d0[(yy * W + xx) * 4 + ch]).sort((a, b) => a - b); return v[5] })
      for (let xx = 0; xx < W; xx++) {
        const i = (yy * W + xx) * 4
        if (Math.hypot(d0[i] - ref[0], d0[i + 1] - ref[1], d0[i + 2] - ref[2]) > 36) for (let ch = 0; ch < 3; ch++) d0[i + ch] = d0[i + ch] * 0.35 + tint[ch] * 0.65
      }
    }
    g.putImageData(id0, 0, 0)
  }
  if (kind === 'missing' && !GROUPED.has(p.type)) {
    // 少装一半：用背景遮掉右半部分
    const img = g.getImageData(4, 4, 1, H - 8)
    for (let yy = 0; yy < H; yy++) {
      const k = Math.min(H - 9, yy) * 4
      g.fillStyle = `rgb(${img.data[k]},${img.data[k + 1]},${img.data[k + 2]})`; g.fillRect(W * 0.46, yy, W * 0.54, 1)
    }
  }
  // 现场感：光线、噪点、拍摄时间
  g.fillStyle = `rgba(${200 + r() * 40},${180 + r() * 40},${150 + r() * 40},.08)`; g.fillRect(0, 0, W, H)
  const id = g.getImageData(0, 0, W, H), dt = id.data
  for (let i = 0; i < dt.length; i += 4) { const n = (r() - 0.5) * 14; dt[i] += n; dt[i + 1] += n; dt[i + 2] += n }
  g.putImageData(id, 0, 0)
  txt(g, '现场 · 演示样图', 14, H - 18, 13, 'rgba(255,255,255,.9)', 600, 'left')
  return c
}
// 统一压成 160×120 PNG 供服务端比对
export function toAnalysisPng(img) {
  const c = board(160, 120), g = c.getContext('2d')
  const ir = img.width / img.height, cr = 160 / 120
  let sw = img.width, sh = img.height, sx = 0, sy = 0
  if (ir > cr) { sw = img.height * cr; sx = (img.width - sw) / 2 } else { sh = img.width / cr; sy = (img.height - sh) / 2 }
  g.drawImage(img, sx, sy, sw, sh, 0, 0, 160, 120)
  return c.toDataURL('image/png')
}
export { typeName, kinds }
export { art as artCanvas }
