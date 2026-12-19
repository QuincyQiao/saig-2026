// 3D 视角：本地 Three.js 实时建模（与效果图同一份方案数据、同一套配色与灯光）
import * as THREE from '../vendor/three/three.module.js'
import { OrbitControls } from '../vendor/three/OrbitControls.js'
import { themes, WATERMARK } from './design.js'
import { artCanvas, stamp } from './draw.js'

export const VIEWS = { entry: '入口', overview: '全景', front: '正面' }

export function mountModel3D(host) {
  const probe = document.createElement('canvas')
  let gl = null
  try { gl = probe.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true }) || probe.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }) } catch {}
  if (!gl) throw new Error('WEBGL_UNAVAILABLE')
  const renderer = new THREE.WebGLRenderer({ canvas: probe, context: gl, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  host.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400)
  const controls = new OrbitControls(camera, renderer.domElement)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const motion = () => { controls.enableDamping = !reduced.matches }
  motion()
  reduced.addEventListener('change',motion)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
   controls.maxPolarAngle = Math.PI * 0.49
  let root = null, s = null, view = 'entry', raf = 0, alive = true

  // 视角静止时不重绘，转动、切换视角或窗口调整时才申请下一帧。
  function requestRender() {
    if(!alive || raf || host.hidden) return
    raf=requestAnimationFrame(()=>{
      raf=0
      if(!alive || host.hidden)return
      controls.update()
      renderer.render(scene,camera)
    })
  }
  controls.addEventListener('change',requestRender)
  function clearScene() {
    if(!root)return
    scene.remove(root)
    const assets=new Set()
    root.traverse(o=>{
      if(o.isInstancedMesh)o.dispose()
      if(o.shadow)o.shadow.dispose()
      if(o.geometry)assets.add(o.geometry)
      if(o.material)for(const m of [].concat(o.material)){
        if(m.map) assets.add(m.map)
        if(m.emissiveMap) assets.add(m.emissiveMap)
        assets.add(m)
      }
    })
    for(const asset of assets)asset.dispose()
  }
  function resize() {
    const w = host.clientWidth || 800, h = host.clientHeight || 450
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'
    camera.aspect = w / h; camera.updateProjectionMatrix(); requestRender()
  }
  const ro = new ResizeObserver(resize); ro.observe(host)

  function setView(v) {
    view = v
    if (!s) return
    const { w, d } = s
    if (v === 'overview') { camera.position.set(w * 0.55, Math.max(w, d) * 0.85, d * 0.95); controls.target.set(0, 0, 0) }
    else if (v === 'front') { camera.position.set(0, 2.6, d * 0.05); controls.target.set(0, 1.8, -d / 2) }
    else { camera.position.set(0, 1.65, d / 2 + 1.5); controls.target.set(0, 1.3, -d / 2) }
    controls.update(); requestRender()
  }

  function build(next) {
    s = next
    clearScene()
    root = new THREE.Group(); scene.add(root)
    const [, A, B, C, D] = themes[s.theme] || themes[0]
    const mode = s.lighting || 'daylight'
    const X = x => x - s.w / 2, Z = y => y - s.d / 2
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...o })
    const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
    const box = (x, y, L, D2, H, elev, m) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(L, H, D2), m); mesh.position.set(X(x), elev + H / 2, Z(y)); root.add(mesh); return mesh }
    const printed = (x, y, L, D2, H, elev, c, side = '#3A3B3E', emissive = 0) => {
      const front = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.6, emissive: emissive ? new THREE.Color('#ffffff') : 0, emissiveMap: emissive ? tex(c) : null, emissiveIntensity: emissive })
      const sm = mat(side)
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(L, H, D2), [sm, sm, sm, sm, front, sm])
      mesh.position.set(X(x), elev + H / 2, Z(y)); root.add(mesh); return mesh
    }
    const cyl = (x, y, r, H, elev, m) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 24), m); mesh.position.set(X(x), elev + H / 2, Z(y)); root.add(mesh); return mesh }
    const sphere = (x, y, h, r, m) => { const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m); mesh.position.set(X(x), h, Z(y)); root.add(mesh); return mesh }

    // 房间
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(s.w + 6, s.d + 6), mat(mode === 'stage' ? '#2A2B30' : '#CFCBC3', { roughness: 0.55 }))
    floor.rotation.x = -Math.PI / 2; root.add(floor)
    const wallM = mat(mode === 'stage' ? '#1C1D24' : '#E7E5E0')
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(s.w + 6, 7), wallM); backWall.position.set(0, 3.5, -s.d / 2 - 0.6); root.add(backWall)
    for (const sx of [-1, 1]) { const wall = new THREE.Mesh(new THREE.PlaneGeometry(s.d + 6, 7), wallM); wall.rotation.y = -sx * Math.PI / 2; wall.position.set(sx * (s.w / 2 + 0.6), 3.5, 0); root.add(wall) }
    const grid = new THREE.GridHelper(Math.max(s.w, s.d), Math.max(s.w, s.d), 0x9a9a92, 0xb9b7b0); grid.position.y = 0.002; grid.material.opacity = 0.25; grid.material.transparent = true; root.add(grid)

    // 灯光氛围
    const hemi = new THREE.HemisphereLight(mode === 'stage' ? '#7A86C8' : mode === 'warm' ? '#FFD9B0' : '#FFFFFF', '#8A8478', mode === 'stage' ? 0.58 : mode === 'warm' ? 0.95 : 2.2)
    root.add(hemi)
    if (mode==='daylight' || mode==='warm') {
      const sun=new THREE.DirectionalLight(mode==='warm'?'#FFD6AA':'#FFF9F2',mode==='warm' ? .78 : 1.65)
      const reach=Math.max(6,Math.hypot(s.w,s.d)*.6)
      sun.position.set(reach*.47,reach*1.4,reach*.54);sun.castShadow=true
      Object.assign(sun.shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:.1,far:reach*4})
      sun.shadow.camera.updateProjectionMatrix()
      const resolution=host.clientWidth<680?512:1024
      sun.shadow.mapSize.set(resolution,resolution)
      sun.shadow.normalBias=.018;sun.shadow.bias=-.0003;sun.shadow.radius=2
      root.add(sun)
    }
    if (mode === 'stage') { const fill = new THREE.DirectionalLight('#DCE4FF', 0.45); fill.position.set(0, 6, s.d * 0.8); root.add(fill) }
    if (mode === 'warm') for (const fx of [-0.3, 0, 0.3]) { const pl = new THREE.PointLight('#FFB066', 18, s.d * 1.2, 1.5); pl.position.set(s.w * fx, 3.6, 0); root.add(pl) }
    scene.background = new THREE.Color(mode === 'stage' ? '#121420' : mode === 'warm' ? '#2B2219' : '#ECEAE5')
    scene.fog = mode === 'stage' ? new THREE.Fog('#121420', 18, 65) : null
    const back = s.pt.find(p => p.type === 'back')
    // 每组灯仍逐盏建模，光照按灯架聚合，避免把整组光通量重复聚到画面中央。
    let sources=0
    const addBeam = (pos,col,power,overhead=false) => {
      if(!overhead && sources++>=6)return
      const target=new THREE.Object3D()
      const span=(back?.length || s.w*.45)*.44,dx=Math.max(-span,Math.min(span,pos.x*.65))
      target.position.set((back?X(back.x):0)+dx,overhead ? .55:1.6,(back?Z(back.y):-s.d/2)+(overhead?2:.38))
      root.add(target)
      const len=Math.max(.1,pos.distanceTo(target.position))
      const sp=new THREE.SpotLight(col,power*len*len,Math.max(8,len*2),Math.PI/6,.68,2)
      sp.position.copy(pos);sp.target=target;root.add(sp)
      if(mode==='stage'){
        const cone=new THREE.Mesh(new THREE.ConeGeometry(len*(overhead ? .13:.10),len,32,1,true),
          new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:overhead ? .092:.043,depthWrite:false,side:THREE.DoubleSide}))
        cone.position.copy(pos).lerp(target.position,.5)
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),pos.clone().sub(target.position).normalize())
        root.add(cone)
      }
    }

    const dark = mat('#1E1F22', { metalness: 0.4, roughness: 0.5 })
    for (const p of s.pt) {
      const { x, y, length: L, depth: Dp, width: H } = p
      const spreadX = n => Array.from({ length: n }, (_, i) => x + (i - (n - 1) / 2) * Math.min(0.6, L / Math.max(1, n)))
      switch (p.type) {
        case 'carpet': { const m = new THREE.Mesh(new THREE.PlaneGeometry(L, Dp), mat(new THREE.Color(A).multiplyScalar(0.85))); m.rotation.x = -Math.PI / 2; m.position.set(X(x), 0.01, Z(y)); root.add(m); break }
        case 'stage': printed(x, y, L, Dp, 0.45, 0, artCanvas(s, 'skirt', 400, 30), '#2A2C30'); break
        case 'back': printed(x, y, L, Dp, H, 0, artCanvas(s, s.pt.some(q => q.type === 'ledscreen' && Math.abs(q.x - x) < L / 3 && q.y >= y && q.y - y < 4) ? 'backplain' : 'back', 900, 900 * H / L), '#3A3B3E', mode === 'daylight' ? 0 : 0.35); break
        case 'truss': { const tm = mat('#B8BDC4', { metalness: 0.7, roughness: 0.3 }); box(x - L / 2 + 0.15, y, 0.3, 0.3, H, 0, tm); box(x + L / 2 - 0.15, y, 0.3, 0.3, H, 0, tm); box(x, y, L, 0.3, 0.3, H - 0.3, tm); break }
        case 'ledscreen': { const elev = p.elev ?? 0.6; box(x, y, L + 0.12, Dp, H + 0.12, elev - 0.06, dark); printed(x, y + Dp / 2 + 0.005, L, 0.01, H, elev, artCanvas(s, 'led', 960, 960 * H / L), '#111', mode === 'daylight' ? 0.9 : 0.6); if (mode !== 'daylight') { const pl = new THREE.PointLight(D, 10, 8); pl.position.set(X(x), elev + H / 2, Z(y) + 1); root.add(pl) } break }
        case 'arch': {
          box(x, y, L, 0.45, 0.3, 0, mat('#D8D2C6'))
          const shape = new THREE.Shape(); const r = (L - 0.3) / 2, h0 = H - 0.3 - r
          shape.moveTo(-r, 0); shape.lineTo(-r, h0); shape.absarc(0, h0, r, Math.PI, 0, true); shape.lineTo(r, 0); shape.lineTo(-r, 0)
          const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false })
          const c = artCanvas(s, 'arch', 600, 600 * (H - 0.3) / (L - 0.3)), t = tex(c)
          geo.computeBoundingBox(); const uv = geo.attributes.uv, pos = geo.attributes.position
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + r) / (2 * r), pos.getY(i) / (H - 0.3))
          const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); m.position.set(X(x), 0.3, Z(y)); root.add(m)
          const flowers = [mat('#F4B8C4'), mat('#FBF6EF'), mat(B), mat('#4F7A4A')]
          for (let i = 0; i <= 26; i++) {
            const tt = i / 26, ang = Math.PI * tt
            const px = tt < 0.25 ? -r : tt > 0.75 ? r : -Math.cos((tt - 0.25) / 0.5 * Math.PI) * r
            const py = tt < 0.25 ? h0 * tt / 0.25 : tt > 0.75 ? h0 * (1 - tt) / 0.25 : h0 + Math.sin((tt - 0.25) / 0.5 * Math.PI) * r
            sphere(x + px, y + 0.1, 0.3 + py, 0.13 + (i % 3) * 0.03, flowers[(i + Math.round(ang)) % 4])
          }
          break
        }
        case 'greenery': { box(x, y, L * 0.75, Dp * 0.7, 0.45, 0, mat('#D9D3C7')); const leaf = [mat('#3E6B3A'), mat('#557F45'), mat('#6E9A57')]; for (let i = 0; i < 9; i++) sphere(x + Math.sin(i * 2.4) * 0.3, y + Math.cos(i * 1.7) * 0.15, 0.75 + (i % 3) * 0.18, 0.26, leaf[i % 3]); sphere(x + 0.15, y + 0.2, 1.1, 0.1, mat(B)); break }
        case 'refreshment': printed(x, y, L, Dp, 0.88, 0, artCanvas(s, 'treat', 600, 220), '#F4F1EA'); for (let i = 0; i < 3; i++) { cyl(x - L * 0.3 + i * L * 0.3, y, 0.2, 0.03, 0.9, mat('#EDE8DE')); cyl(x - L * 0.3 + i * L * 0.3, y, 0.12, 0.12, 0.93, mat(i === 1 ? B : '#F4B8C4')) } break
        case 'fairylight': {
          const bulb = new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFC861', emissiveIntensity: mode === 'daylight' ? 0.6 : 2.5 })
          const n = Math.round(L / 0.3)
          for (const off of [-0.25, 0.25]) for (let i = 0; i <= n; i++) { const t = i / n; sphere(x - L / 2 + L * t, y + off, 3.4 - 0.45 * 4 * t * (1 - t), 0.04, bulb) }
          if (mode !== 'daylight') { const pl = new THREE.PointLight('#FFC861', 6, 7); pl.position.set(X(x), 3.1, Z(y)); root.add(pl) }
          break
        }
        case 'desk': printed(x, y, L, Dp, H, 0, artCanvas(s, 'desk', 500, 500 * H / L), A); break
        case 'table': box(x, y, L, Dp, H, 0, mat('#F7F4EE')); box(x, y + Dp / 2 + 0.005, L, 0.01, H * 0.3, H * 0.7, mat(A)); break
        case 'seating': {
          const rows = p.rows || 2, cols = p.cols || Math.ceil(p.qty / rows), cm = mat(s.kind === '市集' ? '#B48A5E' : '#F1EEE8'), sash = mat(B)
          const g = new THREE.BoxGeometry(0.44, 0.07, 0.42), gb = new THREE.BoxGeometry(0.44, 0.45, 0.05)
          const seat = new THREE.InstancedMesh(g, cm, p.qty), backs = new THREE.InstancedMesh(gb, sash, p.qty), m4 = new THREE.Matrix4()
          const legs=new THREE.InstancedMesh(new THREE.CylinderGeometry(.013,.015,.42,6),mat('#544D46',{metalness:.35}),p.qty*4)
          const ties=new THREE.InstancedMesh(new THREE.BoxGeometry(.442,.075,.052),sash,p.qty)
          backs.material=cm
          let k = 0
          for (let r = 0; r < rows; r++) for (let c = 0; c < cols && k < p.qty; c++, k++) {
            const cx = X(x - L / 2 + (c + 0.5) * L / cols), cz = Z(y - Dp / 2 + (r + 0.5) * Dp / rows)
            m4.makeTranslation(cx, 0.45, cz); seat.setMatrixAt(k, m4)
            m4.makeTranslation(cx, 0.7, cz + 0.185); backs.setMatrixAt(k, m4)
            m4.makeTranslation(cx,.76,cz+.185);ties.setMatrixAt(k,m4)
            for (let n=0;n<4;n++) {
              m4.makeTranslation(cx+(n%2 ? .176 : -.176),.21,cz+(n<2 ? .165 : -.165))
              legs.setMatrixAt(4*k+n,m4)
            }
          }
          seat.count=backs.count=ties.count=k;legs.count=k*4
          root.add(seat, backs, legs, ties); break
        }
        case 'lounge': {
          const linen=mat('#EAE1D4'),band=mat(B)
          cyl(x,y,.445,.73,0,linen);cyl(x,y,.45,.025,.73,mat('#FBF8F1'))
          cyl(x,y,.043,.14,.76,band)
          for(const dx of [-.62,.62])for(const dy of [-.45,.45]){
            const by=y+dy+Math.sign(dy)*.18
            box(x+dx,y+dy,.44,.42,.07,.42,linen)
            box(x+dx,by,.43,.035,.44,.48,linen)
            box(x+dx,by,.435,.04,.065,.69,band)
            for(const a of [-.17,.17])for(const b of [-.17,.17])cyl(x+dx+a,y+dy+b,.015,.42,0,dark)
          }
          break
        }
        case 'vip': {
          const sm=mat(s.theme===4?'#2A2A2D':'#E8E1D4')
          box(x,y+.05,L,.65,.42,0,sm)
          for(let i=-1;i<=1;i++)box(x+i*L/3,y+Dp/2-.15,L/3-.012,.25,.83,.015,sm)
          for(const ax of [x-L/2+.1,x+L/2-.1])box(ax,y+.05,.2,.7,.6,0,sm)
          box(x,y-Dp/2+.25,L*.45,.4,.42,0,mat('#3C3530'))
          break
        }
        case 'podium': printed(x, y, L, Dp, H, 0.45, artCanvas(s, 'podium', 200, 280), C); break
        case 'bench': box(x, y, L, Dp, H, 0, mat('#B08A62')); break
        case 'panel': printed(x, y, L, 0.05, H - 0.2, 0.25, artCanvas(s, 'panel', 360, 360 * (H - 0.2) / L, p.name + '#' + p.id), '#EDEAE3'); break
        case 'sign': printed(x, y, L, 0.04, H - 0.2, 0.2, artCanvas(s, 'sign', 240, 240 * (H - 0.2) / L), A); break
        case 'flag': cyl(x - L / 2, y, 0.02, H, 0, mat('#8F9398')); printed(x, y, L, 0.02, H * 0.78, H * 0.18, artCanvas(s, 'flag', 160, 160 * H * 0.78 / L), A); break
        case 'washlight': {
          for(const fx of spreadX(p.qty)){
            cyl(fx,y,.025,2.3,0,dark)
            box(fx,y,.32,.3,.28,2.3,dark)
            for(let i=0;i<3;i++){
              const a=i*Math.PI*2/3
              const leg=cyl(fx+Math.cos(a)*.11,y+Math.sin(a)*.11,.013,.48,0,dark)
              leg.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-Math.cos(a)*.22,.43,-Math.sin(a)*.22).normalize())
            }
          }
          addBeam(new THREE.Vector3(X(x),2.5,Z(y)),mode==='warm'?'#FFC98A':'#FFF1D8',mode==='daylight' ? .16 : .54)
          break
        }
        case 'parlight': {
          spreadX(p.qty).forEach(fx=>box(fx,y,.26,.26,.3,0,dark))
          if(mode!=='daylight')addBeam(new THREE.Vector3(X(x),.4,Z(y)),mode==='warm'?'#FFB067':(x<s.w/2?D:B),.88)
          break
        }
        case 'tracklight': box(x, y, L, 0.05, 0.05, 3.0, dark); break
        case 'speaker': cyl(x, y, 0.03, 1.0, 0, dark); box(x, y, 0.55, 0.45, 0.9, 1.0, dark); break
        case 'avdesk': box(x, y, L, Dp, 0.75, 0, mat('#2E3033')); break
        case 'power': box(x, y, L, Dp, H, 0, mat('#A5AAB0')); break
        case 'barrier': for (const bx of [x - L / 2, x, x + L / 2]) cyl(bx, y, 0.03, H, 0, mat('#BFC3C8', { metalness: 0.8 })); break
        default: box(x, y, L, Dp, H, 0, mat('#9CA3AF'))
      }
    }
    if (mode === 'stage') {
      const cols = [B, '#FFFFFF', D, B]
      cols.forEach((col, i) => addBeam(new THREE.Vector3((i - 1.5) * Math.min(3, s.w * 0.15), 7, Z(s.d * 0.4)), col, .94, true))
    }
    root.traverse(o=>{
      if(!o.isMesh || o.material?.transparent)return
      o.receiveShadow=true
      o.castShadow=o.geometry.type!=='PlaneGeometry'
    })
    requestRender()
  }
  resize()

  return {
    update(next, keepView = true) {
      const reframe=!s || next.w!==s.w || next.d!==s.d || next.venue!==s.venue
      build(next)
      if (reframe || !keepView) setView(view)
    },
    setView,
    get view() { return view },
    snapshot() {
      renderer.render(scene, camera)
      const src = renderer.domElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height
      const g = c.getContext('2d'); g.drawImage(src, 0, 0); stamp(g, c.width, c.height, WATERMARK)
      return c
    },
    dispose() {
      alive=false;cancelAnimationFrame(raf);ro.disconnect()
      controls.dispose();reduced.removeEventListener('change',motion)
      clearScene();renderer.dispose();renderer.domElement.remove()
    }
  }
}
