// 发布物只读取随站分发的 AI 演练素材。复核区域以照片为基准单独校准，
// 不把参数样本的几何框、得分当作对摄影画面的实测结果。
import { readFileSync } from 'node:fs'
import { seed } from './core.mjs'
import { eventNumber } from '../public/labels.mjs'

const presets = [
  'crowd', 'scooter', 'fall', 'conflict', 'gather', 'rod', 'track', 'box', 'dress',
  'river', 'circle', 'busy', 'parasol', 'crouch', 'trike', 'argue', 'cargo', 'sidefall',
]
const captures = [
  'red red1 red2 red3 red5 red4', 'blue blue1 blue2 blue3',
  'yellow yellow1 yellow2 yellow3', 'suitcase suitcase1 suitcase2 suitcase3',
  'skirt skirt1 skirt2 skirt3', 'pair1 pair2', 'bike bike1 bike2 bike3 bike5 bike4',
  'white1 white2 white white3', 'gold3 gold gold1 gold2', 'green green1 green3 green2',
  'snow2 snow3 snow snow1', 'pair pair3',
].join(' ').split(' ')
const scenes = new Map([
  ...presets.map((name, i) => ['ALT-20261218-' + String(i+1).padStart(3, '0'), name]),
  ...captures.map((name, i) => ['CAP-' + String(i+1).padStart(3, '0'), name]),
])
const markers = {
  // 左、上、右、下，占画面百分比
  fall:[42,51,61.5,62], sidefall:[50,51,70,64], down:[53,58,75,70], near:[53,58,75,70], help:[53,58,75,70],
  crouch:[29,55,47,89], tie:[44,39,56,69], sit:[23,38,56,87],
  conflict:[36,20,73,71], argue:[37,18,67,77], scooter:[46,29,57.5,69], trike:[35,21,74,68],
  crowd:[24,43,83,92], river:[12,43,88,87], circle:[50,36,90,78], busy:[12,47,92,90],
  gather:[37,40,68,81], queue:[16,31,71,84], box:[41,31,69,81], cargo:[35,33,54,78],
  rod:[38,32,57,76], parasol:[40,56,59,98], prop:[53,61,60,83], selfie:[54,12,61,42],
  bread:[54,30,62,51], fan:[51,27,63,44], helmet:[40,8,53,24],
  nightbox:[40,38,66,72], nightcargo:[26,19,51,72], cars:[38,46,83,75], cycles:[35,11,69,69],
}
const escapeXml = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const text = (x,y,value,size=23,anchor='start') =>
  `<text x="${x}" y="${y}" fill="white" font-size="${size}" text-anchor="${anchor}">${escapeXml(value)}</text>`

function sceneFor(row, f, i) {
  const m = row.metrics || {}
  const known = scenes.get(row.id)
  if (row.module === '#03' && m.postureType === 'fall' && known !== 'sidefall') {
    if (f.aspectRatio < 1) return 'walk'
    const t = i / Math.max(1, (row.timelineFrames?.length || 1) - 1)
    return t < .27 ? 'down' : t < .54 ? 'near' : t < .81 ? 'help' : 'fall'
  }
  if ((row.module === '#07' || row.module === '#09') && f.id) return scenes.get(f.id) || null
  if (known) return known
  switch (row.module) {
    case '#01': return (f.peopleCount ?? m.peopleCount) < 20 ? 'quiet' : (f.peopleCount ?? m.peopleCount) < 55 ? 'busy' : 'crowd'
    case '#02': return ['motor','car'].includes(m.vehicleType) ? 'cars' : ['bike','bicycle'].includes(m.vehicleType) ? 'cycles' : m.vehicleType === 'pedestrian' ? 'quiet' : 'scooter'
    case '#03': return {squat:'crouch',sit:'sit',tie_shoe:'tie'}[m.postureType]
    case '#04': return {conflict:'conflict',hug:'hug',dance:'dance',playful:'playful'}[m.motionType]
    case '#05': return {whitelist_show:'dance',whitelist_queue:'queue',loiter:'circle',surge:'gather'}[m.mode]
    case '#06': return {prop_blade:'prop',umbrella:'parasol',selfie_stick:'selfie',baguette:'bread',fan:'fan'}[m.itemType]
    case '#08': {
      const night = m.captureTime < '06:00' || m.captureTime >= '18:00'
      return {oversize_parcel:night?'nightbox':'box',hanfu:'hanfu',cosplay:'cosplay',cap_mask:'mask',full_mask_stay:'helmet'}[m.caseType]
    }
    default: return null
  }
}

function focus(name, row, f) {
  const bounds = markers[name]
  if (!bounds || row.triggered === false) return ''
  const [x,y,r,b] = bounds.map((v,i) => Math.round(v * (i%2 ? 7.2 : 12.8)))
  const ink = ['critical','high'].includes(row.severity) ? '#E32636' : '#C35B00'
  const frame = `M${x} ${y+21}v-21h21 M${r-21} ${y}h21v21 M${r} ${b-21}v21h-21 M${x+21} ${b}h-21v-21`
  const label = f.lowSeconds ? '低姿 ' + f.lowSeconds + ' 秒' : '复核区域'
  return `<g fill="none" stroke="${ink}"><rect x="${x}" y="${y}" width="${r-x}" height="${b-y}" stroke-width="2.5"/>
    <path d="${frame}" stroke-width="6"/></g>
    <rect x="${x-2}" y="${y-40}" width="144" height="38" rx="5" fill="${ink}"/>${text(x+70,y-13,label,22,'middle')}`
}

const cache = new Map()
function plate(name) {
  if (!cache.has(name)) {
    const svg = readFileSync(new URL('../public/street/plates/' + name + '.svg', import.meta.url),'utf8')
    cache.set(name, svg.slice(svg.indexOf('<metadata>'),svg.lastIndexOf('</svg>')))
  }
  return cache.get(name)
}

export function renderShotSvg(row, index) {
  const code = row.module || '#09'
  const frames = row.timelineFrames || []
  const i = index ?? row.metrics?.keyFrame ?? (['#03','#05','#06','#08'].includes(code) ? Math.max(0,frames.length-1) : 0)
  const f = frames[i] || {}
  const name = sceneFor(row, f, i)
  const capture = code === '#07' || code === '#09'
  const source = capture && f.id ? seed.captures.find(c => c.id === f.id) || row : row
  const time = Date.parse(f.timestamp || source.timestamp || source.createdAt)
  const offset = !capture && f.offsetSec ? f.offsetSec * 1000 : 0
  const stamp = Number.isFinite(time) ? new Date(time + offset + 28800000).toISOString().slice(0,19).replace('T',' ') : '合成演练'
  const site = [(source.camera || '').replace(/^CAM-/, '机位 '), source.pointName].filter(Boolean).join('  ·  ')
  const label = [eventNumber(row), seed.categories.find(c => c.code === code)?.shortName, site].filter(Boolean).join('   ')
  const privacy = capture ? `<rect width="1280" height="158.4" fill="#102237"/>${text(28,122,'匿名遮蔽 22%    /    仅比较衣着与随身物品',24)}${text(1252,122,'AI 合成演练',24,'end')}` : ''
  const photo = name ? plate(name) : text(640,378,'未命中合成片段',32,'middle')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1280 720" font-family="PingFang SC, sans-serif" font-weight="500">
    <title>AI 程序合成 · 演练画面 · 仅供人工复核</title>
    <rect width="1280" height="720" fill="#102237"/>${photo}${privacy}
    <rect x="24" y="21" width="${Math.min(1015, label.length * 24+47)}" height="49" rx="10" fill="#07192c" fill-opacity=".79"/>${text(43,54,label,24)}
    ${focus(name,row,f)}
    <rect x="0" y="665" width="1280" height="55" fill="#07192c" fill-opacity=".83"/>
    ${text(26,701,capture ? '外观线索示意  ·  须人工比对' : '演练关键画面  ·  指标按参数推演',22)}
    ${text(1252,701,(frames.length ? '第 '+(i+1)+' / '+frames.length+' 帧     ' : '')+stamp,23,'end')}
  </svg>`
}
