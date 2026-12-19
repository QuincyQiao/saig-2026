// T01 平安街区 · 合成写实街景生图服务（仅内置模块）
// 只把固定模板文字发给共享网关 SAIG_AI_SOCKET 的 POST /image，不接收也不外传任何图片或自定义文字。
// 生成画面为虚构人物远景背影的合成样例，前端负责显式 AIGC 标识；网关写入的隐式元数据原样保留，不重编码。
import http from 'node:http'

export const SCENES = Object.freeze(['crowd', 'traffic', 'fall', 'tie_shoe', 'conflict', 'queue', 'umbrella', 'backpack', 'parcel', 'bicycle'])
export const PLACES = Object.freeze(['bagong', 'lihuang', 'river'])
export const LIGHTS = Object.freeze(['day', 'rain', 'dusk'])
export const DENSITIES = Object.freeze(['low', 'medium', 'high'])

const BODY_KEYS = Object.freeze(['scene', 'place', 'light', 'density', 'consent'])
const ORDER = 'T01'
const ASPECT = '16:9'
const PROMPT_MAX = 800
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MIN_IMAGE_BYTES = 1024

const SCENE_TEXT = {
  crowd: '步行道上人流明显聚集，行人向同一方向缓慢移动',
  traffic: '路口车辆与行人交汇通行，车流在斑马线前排队等候',
  fall: '一位年长路人在人行道上不慎跌坐在地，附近两位路人正上前搀扶',
  tie_shoe: '一位路人在人行道边蹲下整理鞋带，身旁行人正常绕行',
  conflict: '两位路人在街角相隔一臂距离发生口角，手势激动，旁人驻足观望，无肢体接触',
  queue: '早点摊前路人沿人行道排成一列等候',
  umbrella: '多位路人撑伞沿街行走，伞面颜色各异',
  backpack: '一只深色双肩背包无人看管地放在街边长椅旁',
  parcel: '几只纸箱快递包裹堆放在店铺门口台阶边',
  bicycle: '多辆共享单车在人行道边成排停放，部分略显凌乱',
}
const PLACE_TEXT = {
  bagong: '武汉汉口老租界历史街区，红砖清水墙与券廊外立面的百年老公寓沿街展开，转角弧形立面，里分式拱门入口，铺装人行道',
  lihuang: '武汉汉口黎黄陂路一带历史街区，两侧法国梧桐成荫，欧式老洋房与铁艺阳台，石材铺装窄街',
  river: '武汉汉口江滩滨江步道，宽阔亲水平台与绿化带，远处长江江面与对岸城市天际线',
}
const LIGHT_TEXT = {
  day: '晴朗白天，通透柔和的暖色日光',
  rain: '小雨天气，地面湿润反光，空气微带雾气，路灯暖光点缀',
  dusk: '黄昏黄金时刻，低角度暖橙色斜阳，店铺暖光初亮',
}
const DENSITY_TEXT = {
  low: '画面中行人稀少',
  medium: '画面中行人适中',
  high: '画面中行人较多但互不遮挡',
}

export class StreetImageError extends Error {
  constructor(status, message, code) {
    super(message)
    this.name = 'StreetImageError'
    this.status = status
    this.code = code
    this.expose = true
  }
}

const fail = (status, message, code) => { throw new StreetImageError(status, message, code) }

/** 严格校验入参：只允许 {scene,place,light,density,consent:true} 五个字段。 */
export function validateStreetBody(body) {
  const proto = body && typeof body === 'object' ? Object.getPrototypeOf(body) : undefined
  if (!body || typeof body !== 'object' || Array.isArray(body) || (proto !== Object.prototype && proto !== null)) {
    fail(400, '请求格式不正确，请从页面选项生成街景样例', 'bad-body')
  }
  const keys = Reflect.ownKeys(body)
  if (keys.length !== BODY_KEYS.length || keys.some(k => typeof k !== 'string' || !BODY_KEYS.includes(k))) {
    fail(400, '只接受场景、地点、光线、人流四项选项与使用确认，不接受其他内容', 'unknown-field')
  }
  if (body.consent !== true) fail(400, '请先确认仅生成虚构合成样例', 'no-consent')
  const pick = (value, list, label) => {
    if (typeof value !== 'string' || !list.includes(value)) fail(400, `${label}选项不在可选范围内`, 'bad-enum')
    return value
  }
  return {
    scene: pick(body.scene, SCENES, '场景'),
    place: pick(body.place, PLACES, '地点'),
    light: pick(body.light, LIGHTS, '光线'),
    density: pick(body.density, DENSITIES, '人流'),
  }
}

/** 由枚举拼出固定模板文字，不含任何用户自由文本。 */
export function buildStreetPrompt({ scene, place, light, density }) {
  const prompt = [
    '写实街景摄影合成样例，横向宽画幅，固定高机位俯视远景，广角静态构图。',
    `地点：${PLACE_TEXT[place]}。`,
    `情景：${SCENE_TEXT[scene]}。`,
    `${DENSITY_TEXT[density]}，所有人物均为虚构路人，远景全身背影或侧后方，身形较小，无法辨认任何具体个人。`,
    `光线：${LIGHT_TEXT[light]}，暖调写实质感，细腻的建筑材质与光影。`,
    '画面纯净：无任何可读字符、招牌字样、标志或水印，车辆尾部素净；单张完整实景，不做拼贴分屏，不加边框、时间戳或界面元素。',
  ].join('')
  if (prompt.length > PROMPT_MAX) fail(500, '街景模板异常，请稍后再试', 'prompt-too-long')
  return prompt
}

const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/

function imageSize(buf, mime) {
  if (mime === 'image/png') {
    const sig = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    if (!sig || buf.toString('latin1', 12, 16) !== 'IHDR') return null
    if (buf.toString('latin1', buf.length - 8, buf.length - 4) !== 'IEND') return null
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  }
  if (mime === 'image/jpeg') {
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue }
      const marker = buf[i + 1]
      if (marker === 0xff) { i++; continue }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
      const len = buf.readUInt16BE(i + 2)
      if (len < 2) return null
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) }
      }
      i += 2 + len
    }
  }
  return null
}

/** 校验网关回包：只接受 PNG/JPEG、大小受限、横向画幅。返回 data URL。 */
export function parseGatewayReply(statusCode, contentType, raw) {
  if (statusCode === 429) fail(429, '生图服务繁忙，请稍后再试', 'upstream-busy')
  if (statusCode === 422 || statusCode === 400) fail(422, '该组合暂时无法生成，请换一组选项', 'upstream-rejected')
  if (statusCode !== 200) fail(502, '生图服务暂时不可用，请改用内置合成样例', 'upstream-error')
  if (!/^application\/json\b/i.test(String(contentType || ''))) fail(502, '生图服务返回格式异常', 'bad-content-type')
  let data
  try { data = JSON.parse(raw) } catch { fail(502, '生图服务返回格式异常', 'bad-json') }
  if (!data || typeof data !== 'object' || data.ok !== true || typeof data.b64 !== 'string') fail(502, '生图服务返回格式异常', 'bad-payload')
  const mime = data.mime === 'image/png' || data.mime === 'image/jpeg' ? data.mime : null
  if (!mime) fail(502, '生图结果类型不受支持', 'bad-mime')
  if (data.b64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 || data.b64.length % 4 !== 0 || !B64_RE.test(data.b64)) {
    fail(502, '生图结果大小或编码异常', 'bad-b64')
  }
  const buf = Buffer.from(data.b64, 'base64')
  if (buf.length < MIN_IMAGE_BYTES || buf.length > MAX_IMAGE_BYTES) fail(502, '生图结果大小异常', 'bad-size')
  const size = imageSize(buf, mime)
  if (!size || !size.width || !size.height) fail(502, '生图结果类型与内容不符', 'bad-magic')
  if (size.width <= size.height || size.width > 8192 || size.height > 8192) fail(502, '生图结果不是横向画幅', 'bad-aspect')
  // 原样转发网关字节，保留其写入的 AIGC 隐式元数据
  return { image: `data:${mime};base64,${data.b64}`, cached: data.cached === true }
}

function postImage(socketPath, payload, timeoutMs) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8')
  return new Promise((resolve, reject) => {
    let settled = false
    const done = (fn, v) => { if (!settled) { settled = true; fn(v) } }
    const req = http.request({
      socketPath,
      path: '/image',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': buf.length },
      timeout: timeoutMs,
    }, res => {
      const declared = Number(res.headers['content-length'] || 0)
      if (declared > MAX_RESPONSE_BYTES) {
        res.destroy()
        return done(reject, new StreetImageError(502, '生图结果大小异常', 'too-large'))
      }
      const chunks = []
      let total = 0
      res.on('data', c => {
        total += c.length
        if (total > MAX_RESPONSE_BYTES) {
          res.destroy()
          req.destroy()
          done(reject, new StreetImageError(502, '生图结果大小异常', 'too-large'))
          return
        }
        chunks.push(c)
      })
      res.on('end', () => {
        try { done(resolve, parseGatewayReply(res.statusCode, res.headers['content-type'], Buffer.concat(chunks).toString('utf8'))) }
        catch (err) { done(reject, err) }
      })
      res.on('error', () => done(reject, new StreetImageError(502, '生图服务连接中断，请稍后再试', 'net-error')))
    })
    req.on('timeout', () => {
      req.destroy()
      done(reject, new StreetImageError(504, '生图等待超时，请稍后再试', 'timeout'))
    })
    req.on('error', () => done(reject, new StreetImageError(503, '生图服务暂时不可用，请改用内置合成样例', 'net-error')))
    req.end(buf)
  })
}

/**
 * 创建带并发/频率限制与小型本地缓存的服务实例。
 * @param {{ socketPath?: string|(()=>string), offline?: ()=>boolean, maxConcurrent?: number, perWindow?: number, windowMs?: number, timeoutMs?: number, cacheSize?: number, now?: ()=>number }} opts
 */
export function createStreetImageService(opts = {}) {
  const socketOf = typeof opts.socketPath === 'function' ? opts.socketPath : () => opts.socketPath || ''
  const offline = opts.offline || (() => false)
  const maxConcurrent = opts.maxConcurrent ?? 2
  const perWindow = opts.perWindow ?? 8
  const windowMs = opts.windowMs ?? 60_000
  const timeoutMs = Math.min(Math.max(opts.timeoutMs ?? 95_000, 1_000), 120_000)
  const cacheSize = opts.cacheSize ?? 6
  const now = opts.now || Date.now
  const inflight = new Map()
  const cache = new Map()
  const stamps = []
  let active = 0

  async function generateStreet(body) {
    const opt = validateStreetBody(body)
    const key = `${opt.scene}|${opt.place}|${opt.light}|${opt.density}`
    if (cache.has(key)) {
      const image = cache.get(key)
      cache.delete(key)
      cache.set(key, image)
      return { image, cached: true }
    }
    if (inflight.has(key)) {
      const r = await inflight.get(key)
      return { image: r.image, cached: true }
    }
    const socketPath = socketOf()
    if (offline() || !socketPath) fail(503, '实时生图当前未开启，请使用内置合成样例', 'offline')
    if (active >= maxConcurrent) fail(429, '生图请求排队已满，请稍后再试', 'busy')
    const t = now()
    while (stamps.length && t - stamps[0] >= windowMs) stamps.shift()
    if (stamps.length >= perWindow) fail(429, '生图请求过于频繁，请稍后再试', 'rate-limited')
    stamps.push(t)
    active++
    const payload = { consent: true, order: ORDER, prompt: buildStreetPrompt(opt), aspect: ASPECT }
    const job = postImage(socketPath, payload, timeoutMs)
    inflight.set(key, job)
    try {
      const r = await job
      if (cacheSize > 0) {
        cache.set(key, r.image)
        while (cache.size > cacheSize) cache.delete(cache.keys().next().value)
      }
      return { image: r.image, cached: r.cached }
    } finally {
      active--
      inflight.delete(key)
    }
  }
  return { generateStreet }
}

const defaultService = createStreetImageService({
  socketPath: () => process.env.SAIG_AI_SOCKET || '',
  offline: () => process.env.SAIG_AI_OFFLINE === '1' || process.env.SAIG_AI_OFFLINE === 'true',
  timeoutMs: Number(process.env.SAIG_AI_IMAGE_TIMEOUT_MS) || 95_000,
})

/** @returns {Promise<{image: string, cached: boolean}>} 失败时抛出带 status 与中文 message 的 StreetImageError */
export async function generateStreet(body) {
  return defaultService.generateStreet(body)
}
