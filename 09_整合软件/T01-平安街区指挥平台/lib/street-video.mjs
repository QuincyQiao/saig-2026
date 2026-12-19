// T01 平安街区 · 方案 B：用户自带密钥（BYOK）合成演练视频转发模块（仅内置模块）
// 只把枚举选项拼出的固定模板提示词，经共享网关 SAIG_AI_SOCKET 的 /video/byok 转发；
// 本模块不含任何上游地址，不接收图片、文件或自由文本。用户密钥只放在单次请求头里，绝不记录、回显或落盘。
import http from 'node:http'
import { SCENES, PLACES, LIGHTS, DENSITIES } from './street-image.mjs'

export const PROVIDERS = Object.freeze(['dashscope', 'ark', 'minimax', 'gemini'])

const ORDER = 'T01'
const REQUIRED_KEYS = Object.freeze(['provider', 'scene', 'place', 'light', 'density', 'consent'])
const OPTIONAL_KEYS = Object.freeze(['duration', 'model'])
const DURATIONS = Object.freeze([5, 6])
const MODEL_RE = /^[a-zA-Z0-9._:-]{2,64}$/
const KEY_RE = /^[\x21-\x7e]{8,256}$/
const JOB_ID_RE = /^[a-f0-9]{16,32}$/
const TOKEN_RE = /^[a-f0-9]{16,64}$/
const RANGE_RE = /^bytes=\d{0,15}-\d{0,15}$/
const PROMPT_MAX = 900
const MAX_JSON_BYTES = 64 * 1024
const MAX_MEDIA_BYTES = 20 * 1024 * 1024 + 1024
const AIGC_LABEL = 'AI 生成 · 合成演练 · 自带密钥实测'
const STATUSES = Object.freeze(['pending', 'running', 'ready', 'failed'])

const SCENE_EN = {
  crowd: 'pedestrians gradually gathering on the sidewalk and slowly moving in the same direction',
  traffic: 'cars and pedestrians sharing an intersection, cars queuing before the zebra crossing',
  fall: 'an elderly passer-by slowly sits down on the sidewalk after a stumble while two passers-by walk over to help',
  tie_shoe: 'a passer-by crouches at the curb to tie a shoelace while others walk around normally',
  conflict: 'two passers-by argue at a street corner an arm length apart with animated gestures, no physical contact, onlookers pause',
  queue: 'passers-by forming a single orderly line along the sidewalk in front of a breakfast stall',
  umbrella: 'several passers-by walking along the street holding umbrellas of different colors',
  backpack: 'a dark backpack left unattended beside a street bench while people pass by',
  parcel: 'several cardboard parcels stacked on the steps at a shop entrance while people pass by',
  bicycle: 'rows of shared bicycles parked on the sidewalk, a few slightly out of line, a rider parks one more',
}
const PLACE_EN = {
  bagong: 'a historic concession-era street in Hankou, Wuhan, red-brick apartment facades with arched arcades and paved sidewalks',
  lihuang: 'a tree-lined historic street in Hankou, Wuhan, plane trees, European-style old villas with iron balconies, narrow stone-paved road',
  river: 'the riverside promenade in Hankou, Wuhan, wide waterfront plaza and green belts, the Yangtze river and distant skyline',
}
const LIGHT_EN = {
  day: 'clear daytime, soft warm sunlight',
  rain: 'light rain, wet reflective pavement, slight mist, warm street lamps',
  dusk: 'golden-hour dusk, low warm orange sunlight, shop lights turning on',
}
const DENSITY_EN = {
  low: 'few pedestrians',
  medium: 'a moderate number of pedestrians',
  high: 'many pedestrians who do not block each other',
}

export class StreetVideoError extends Error {
  constructor(status, message, code) {
    super(message)
    this.name = 'StreetVideoError'
    this.status = status
    this.code = code
    this.expose = true
  }
}

const fail = (status, message, code) => { throw new StreetVideoError(status, message, code) }

const isPlainObject = v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** 严格校验：只允许 {provider, scene, place, light, density, consent:true, duration?, model?}。 */
export function validateStreetVideoBody(body) {
  if (!isPlainObject(body)) fail(400, '请求格式不正确，请从页面选项发起视频演练', 'bad-body')
  const keys = Reflect.ownKeys(body)
  if (keys.some(k => typeof k !== 'string' || (!REQUIRED_KEYS.includes(k) && !OPTIONAL_KEYS.includes(k)))
    || REQUIRED_KEYS.some(k => !Object.prototype.hasOwnProperty.call(body, k))) {
    fail(400, '只接受厂商、场景、地点、光线、人流、时长、模型名与使用确认，不接受其他内容', 'unknown-field')
  }
  if (body.consent !== true) fail(400, '请先确认仅生成虚构合成演练视频', 'no-consent')
  const pick = (value, list, label) => {
    if (typeof value !== 'string' || !list.includes(value)) fail(400, `${label}选项不在可选范围内`, 'bad-enum')
    return value
  }
  const provider = pick(body.provider, PROVIDERS, '厂商')
  let duration = 5
  if (body.duration !== undefined) {
    if (!DURATIONS.includes(body.duration)) fail(400, '时长仅支持 5 或 6 秒', 'bad-duration')
    duration = body.duration
  }
  let model = ''
  if (body.model !== undefined && body.model !== '') {
    if (typeof body.model !== 'string' || !MODEL_RE.test(body.model)) fail(400, '模型名格式不正确', 'bad-model')
    if (provider === 'gemini' && body.model.includes(':')) fail(400, '模型名格式不正确', 'bad-model')
    model = body.model
  }
  return {
    provider,
    scene: pick(body.scene, SCENES, '场景'),
    place: pick(body.place, PLACES, '地点'),
    light: pick(body.light, LIGHTS, '光线'),
    density: pick(body.density, DENSITIES, '人流'),
    duration,
    model,
  }
}

/** 密钥只允许 8–256 位可见 ASCII，不含空白与换行；错误信息不回显任何密钥内容。 */
export function validateByokKey(rawKey) {
  if (rawKey === undefined || rawKey === null || rawKey === '') fail(401, '请填写所选厂商的 API Key（仅本次生成使用，不会保存）', 'no-key')
  if (typeof rawKey !== 'string' || !KEY_RE.test(rawKey)) {
    fail(400, 'API Key 格式不正确：需为 8–256 位可见 ASCII 字符，不能含空格或换行', 'bad-key')
  }
  return rawKey
}

/** 由枚举拼出固定模板提示词，不含任何用户自由文本。 */
export function buildStreetVideoPrompt({ scene, place, light, density, duration = 5 }) {
  if (!SCENE_EN[scene] || !PLACE_EN[place] || !LIGHT_EN[light] || !DENSITY_EN[density] || !DURATIONS.includes(duration)) {
    fail(400, '演练选项不在可选范围内', 'bad-enum')
  }
  const prompt = [
    `Fictional synthetic drill footage for behavior-analysis training, ${duration} seconds, 16:9, photorealistic.`,
    'Locked-off fixed high-angle surveillance-style wide shot, the camera does not move.',
    `Location: ${PLACE_EN[place]}.`,
    `Action: ${SCENE_EN[scene]}.`,
    `${DENSITY_EN[density]}; all people are fictional, small in frame, seen from behind or far away, no recognizable faces.`,
    `Lighting: ${LIGHT_EN[light]}.`,
    'Natural continuous motion suitable for dynamic behavior analysis. No text, no signs with readable characters, no logos, no watermark, no timestamp overlay, no split screen.',
  ].join(' ')
  if (prompt.length > PROMPT_MAX) fail(500, '演练模板异常，请稍后再试', 'prompt-too-long')
  return prompt
}

const STATUS_TEXT = {
  400: '请求参数不正确，请从页面选项重新发起',
  401: '上游拒绝了该密钥，请检查 API Key 是否有效并与所选厂商匹配',
  404: '任务不存在、已过期或访问令牌不匹配',
  409: '视频尚未生成完成',
  413: '请求内容过长',
  416: '请求的视频片段范围无效',
  422: '上游拒绝了本次请求，请换一组选项或默认模型重试',
  429: '视频生成请求过于频繁或任务已满，请稍后再试',
}

function hasKeyFragment(text, key) {
  if (!key || typeof text !== 'string') return false
  const n = Math.min(6, key.length)
  for (let i = 0; i + n <= key.length; i++) if (text.includes(key.slice(i, i + n))) return true
  return false
}

/** 只透传网关的固定中文文案；若含密钥片段、链接或疑似凭据则改用通用文案。 */
function safeMessage(msg, status, key) {
  const fallback = STATUS_TEXT[status] || '视频服务暂时不可用，请稍后再试'
  if (typeof msg !== 'string' || !msg || msg.length > 120) return fallback
  if (hasKeyFragment(msg, key) || /https?:|www\.|bearer|sk-|AIza|[\r\n<>]/i.test(msg)) return fallback
  return msg
}

function gatewayRequest(socketPath, { method, path, headers = {}, body, timeoutMs, maxBytes }) {
  return new Promise((resolve, reject) => {
    let settled = false
    const done = (fn, v) => { if (!settled) { settled = true; fn(v) } }
    const req = http.request({ socketPath, path, method, headers, timeout: timeoutMs }, res => {
      const declared = Number(res.headers['content-length'] || 0)
      if (declared > maxBytes) {
        res.destroy()
        req.destroy()
        return done(reject, new StreetVideoError(502, '视频结果大小异常', 'too-large'))
      }
      const chunks = []
      let total = 0
      res.on('data', c => {
        total += c.length
        if (total > maxBytes) {
          res.destroy()
          req.destroy()
          done(reject, new StreetVideoError(502, '视频结果大小异常', 'too-large'))
          return
        }
        chunks.push(c)
      })
      res.on('end', () => done(resolve, { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
      res.on('error', () => done(reject, new StreetVideoError(502, '视频服务连接中断，请稍后再试', 'net-error')))
    })
    req.on('timeout', () => {
      req.destroy()
      done(reject, new StreetVideoError(504, '视频服务等待超时，请稍后再试', 'timeout'))
    })
    req.on('error', () => done(reject, new StreetVideoError(503, '视频演练服务暂时不可用，请改用内置合成样例', 'net-error')))
    req.end(body)
  })
}

function parseJson(reply) {
  if (!/^application\/json\b/i.test(String(reply.headers['content-type'] || ''))) fail(502, '视频服务返回格式异常', 'bad-content-type')
  try {
    const data = JSON.parse(reply.body.toString('utf8'))
    if (isPlainObject(data)) return data
  } catch { /* fallthrough */ }
  fail(502, '视频服务返回格式异常', 'bad-json')
}

function gatewayError(reply, key) {
  let data = null
  try { data = parseJson(reply) } catch { data = null }
  const status = reply.status
  const mapped = [400, 401, 404, 409, 413, 416, 422, 429, 503].includes(status) ? status : 502
  const code = data && typeof data.code === 'string' && /^[a-z-]{2,32}$/.test(data.code) ? data.code : 'upstream-error'
  return new StreetVideoError(mapped, safeMessage(data && data.error, mapped, key), code)
}

function checkIds(jobId, token) {
  if (typeof jobId !== 'string' || !JOB_ID_RE.test(jobId) || typeof token !== 'string' || !TOKEN_RE.test(token)) {
    fail(400, '任务编号或访问令牌格式不正确', 'bad-id')
  }
}

/**
 * @param {{ socketPath?: string|(()=>string), offline?: ()=>boolean, timeoutMs?: number, mediaTimeoutMs?: number, maxConcurrent?: number }} opts
 */
export function createStreetVideoService(opts = {}) {
  const socketOf = typeof opts.socketPath === 'function' ? opts.socketPath : () => opts.socketPath || ''
  const offline = opts.offline || (() => false)
  const timeoutMs = Math.min(Math.max(opts.timeoutMs ?? 20_000, 500), 60_000)
  const mediaTimeoutMs = Math.min(Math.max(opts.mediaTimeoutMs ?? 60_000, 500), 120_000)
  const maxConcurrent = opts.maxConcurrent ?? 4
  let active = 0

  const socketOrFail = () => {
    const socketPath = socketOf()
    if (offline() || !socketPath) fail(503, '自带密钥视频演练当前未开启，请使用内置合成样例', 'offline')
    return socketPath
  }

  async function startStreetVideo(body, rawKey) {
    const opt = validateStreetVideoBody(body)
    const key = validateByokKey(rawKey)
    const socketPath = socketOrFail()
    if (active >= maxConcurrent) fail(429, '视频演练请求排队已满，请稍后再试', 'busy')
    const payload = {
      consent: true,
      order: ORDER,
      provider: opt.provider,
      prompt: buildStreetVideoPrompt(opt),
      duration: opt.duration,
      model: opt.model,
    }
    const buf = Buffer.from(JSON.stringify(payload), 'utf8')
    active++
    let reply
    try {
      reply = await gatewayRequest(socketPath, {
        method: 'POST',
        path: '/video/byok',
        headers: { 'Content-Type': 'application/json', 'Content-Length': buf.length, 'X-Byok-Key': key },
        body: buf,
        timeoutMs,
        maxBytes: MAX_JSON_BYTES,
      })
    } finally {
      active--
    }
    if (reply.status !== 202 && reply.status !== 200) throw gatewayError(reply, key)
    const data = parseJson(reply)
    if (data.ok !== true || typeof data.jobId !== 'string' || !JOB_ID_RE.test(data.jobId)
      || typeof data.accessToken !== 'string' || !TOKEN_RE.test(data.accessToken)) {
      fail(502, '视频服务返回格式异常', 'bad-payload')
    }
    return {
      ok: true,
      jobId: data.jobId,
      accessToken: data.accessToken,
      status: STATUSES.includes(data.status) ? data.status : 'pending',
      provider: opt.provider,
      syntheticOnly: true,
      aigcLabel: AIGC_LABEL,
    }
  }

  async function getStreetVideoJob(jobId, token) {
    checkIds(jobId, token)
    const socketPath = socketOrFail()
    const reply = await gatewayRequest(socketPath, {
      method: 'GET',
      path: `/video/byok/${jobId}?token=${token}`,
      timeoutMs,
      maxBytes: MAX_JSON_BYTES,
    })
    if (reply.status !== 200) throw gatewayError(reply)
    const data = parseJson(reply)
    if (data.ok !== true || data.jobId !== jobId || !STATUSES.includes(data.status)) fail(502, '视频服务返回格式异常', 'bad-payload')
    const out = {
      ok: true,
      jobId,
      status: data.status,
      provider: PROVIDERS.includes(data.provider) ? data.provider : undefined,
      syntheticOnly: true,
      aigcLabel: AIGC_LABEL,
    }
    if (Number.isInteger(data.duration)) out.duration = data.duration
    if (Number.isInteger(data.expiresIn)) out.expiresIn = data.expiresIn
    if (data.status === 'ready') {
      if (Number.isInteger(data.bytes)) out.bytes = data.bytes
      out.mediaUrl = './api/street/video/jobs/' + jobId + '/media?token=' + token
    }
    if (data.status === 'failed') out.error = safeMessage(data.error, 502)
    return out
  }

  async function fetchStreetVideoMedia(jobId, token, rangeHeader, method = 'GET') {
    checkIds(jobId, token)
    const head = String(method).toUpperCase() === 'HEAD'
    const socketPath = socketOrFail()
    const headers = {}
    if (typeof rangeHeader === 'string' && RANGE_RE.test(rangeHeader.trim())) headers.Range = rangeHeader.trim()
    const reply = await gatewayRequest(socketPath, {
      method: 'GET',
      path: `/video/byok/${jobId}/media?token=${token}`,
      headers,
      timeoutMs: mediaTimeoutMs,
      maxBytes: MAX_MEDIA_BYTES,
    })
    if (reply.status === 416) {
      const range = String(reply.headers['content-range'] || '')
      return {
        status: 416,
        headers: {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
          ...(/^bytes \*\/\d+$/.test(range) ? { 'Content-Range': range } : {}),
          'Content-Length': '0',
        },
        body: Buffer.alloc(0),
      }
    }
    if (reply.status !== 200 && reply.status !== 206) throw gatewayError(reply)
    if (!/^video\/mp4\b/i.test(String(reply.headers['content-type'] || ''))) fail(502, '视频结果类型不受支持', 'bad-mime')
    if (reply.status === 200 && (reply.body.length < 12 || reply.body.toString('latin1', 4, 8) !== 'ftyp')) {
      fail(502, '视频结果类型与内容不符', 'bad-magic')
    }
    const out = {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Length': String(reply.body.length),
    }
    if (reply.status === 206) {
      const range = String(reply.headers['content-range'] || '')
      if (!/^bytes \d+-\d+\/\d+$/.test(range)) fail(502, '视频分段响应异常', 'bad-range')
      out['Content-Range'] = range
    }
    return { status: reply.status, headers: out, body: head ? Buffer.alloc(0) : reply.body }
  }

  return { startStreetVideo, getStreetVideoJob, fetchStreetVideoMedia }
}

const defaultService = createStreetVideoService({
  socketPath: () => process.env.SAIG_AI_SOCKET || '',
  offline: () => process.env.SAIG_AI_OFFLINE === '1' || process.env.SAIG_AI_OFFLINE === 'true',
})

/** @returns {Promise<{ok: true, jobId: string, accessToken: string, status: string, provider: string, syntheticOnly: true, aigcLabel: string}>} */
export function startStreetVideo(body, rawKey) {
  return defaultService.startStreetVideo(body, rawKey)
}

export function getStreetVideoJob(jobId, token) {
  return defaultService.getStreetVideoJob(jobId, token)
}

/** HEAD 请求时传 method='HEAD'，返回相同头部与空 body。 */
export function fetchStreetVideoMedia(jobId, token, rangeHeader, method) {
  return defaultService.fetchStreetVideoMedia(jobId, token, rangeHeader, method)
}

export default { startStreetVideo, getStreetVideoJob, fetchStreetVideoMedia }
