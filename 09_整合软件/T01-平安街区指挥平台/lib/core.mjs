import { readFileSync } from 'node:fs'
export const seed = JSON.parse(readFileSync(new URL('../data/seed.json', import.meta.url)))
export const manual = Object.freeze({ syntheticOnly: true, needs_human_review: true, auto_executed: false })
export const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status })
}
export const refusal = '仅支持合成外观线索，拒绝姓名、身份、号码、人脸和查人请求'
export const deny = () => fail(refusal, 422)
export const uploadError = '仅限合成演练，禁止上传图片、文件或二进制数据'
export const round = (n) => Math.round(n * 1000) / 1000
export const clamp = (n) => Math.max(0, Math.min(1, n))
export const category = (m) => seed.categories.find((c) => c.code === m) ?? fail('无效模块')
export const point = (id) => seed.points.find((p) => p.id === id) ?? fail('无效点位')
export function object(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail('需要 JSON 对象')
  return v
}
export function keys(v, list) {
  if (Object.keys(object(v)).some((k) => !list.includes(k))) fail('请求包含未支持字段')
  return v
}
export function one(v, choices) {
  if (!choices.includes(v)) fail('参数不在可选范围')
  return v
}
export function num(v, min, max, integer = false) {
  if (!Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v)))
    fail('参数数值或精度无效')
  return v
}
export const bool = (v) => one(v, [true, false])
export const time = (s) =>
  typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fail('请使用有效的 HH:mm 时间')
export const inWindow = (t, a, b) => (a && b && a > b ? t >= a || t <= b : (!a || t >= a) && (!b || t <= b))
export const nowLocal = (date = Date.now()) => new Date(date + 8 * 3600000).toISOString().slice(0, 19)
export function safeText(v, max = 140) {
  if (
    typeof v !== 'string' ||
    !v.trim() ||
    v.length > max ||
    /[<>\x00-\x1f]|[:：]\/\/|[\/\\]|[A-Za-z0-9+_=]{48,}/.test(v)
  )
    fail('请使用简短的演练文本')
  if (
    /(?:sk-|ghp_|AKIA)[A-Za-z0-9_-]{12,}|PRIVATE KEY|(?:api[_-]?key|access[_-]?token|secret|password)\s*[:=]|[\[\]\x60|@]/i.test(
      v,
    )
  )
    fail('文本含有不允许记录的内容')
  return v.trim()
}
const privateWords =
  /姓名|实名|名字|名叫|叫做|身份|证件|人脸|脸部|面部|面容|查人|找人|寻人|谁|比对真人|手机号?|电话|车牌|住址|护照|证号|查户|生物特征|身份证|张三|李四|王五|face|passport|idcard|mobile|phone|realname|personname|identity|biometric|(?:\d[ ._-]*){11}/i
const uploadKey =
  /image|img|dataurl|datauri|file|buffer|base64|photo|bytes|binary|blob|picture|avatar|snapshot|screenshot|thumbnail|shoturl|video|audio|attachment|^pic(?:url|data)?$|^(?:png|jpg|jpeg|gif|webp|svg)$|照片|图片|图像|二进制|附件|视频/i
const identityKey =
  /name|personid|userid|nationalid|subjectid|idnumber|idno|documentno|certno|address|email|contact|licenseplate|fingerprint|gender|birthday|facial|portrait|姓名|住址|地址|邮箱|联系方式|指纹|性别|证件|证号|肖像|人像/i
const privateText =
  /奇装.服|江岸区公.分局|qiaochen[x]u|邮箱|联系方式|联系人|家庭地址|微信号|驾驶证|指纹|[\w.+-]@[\w.-]+\.|\/(?:Users|Volumes)\/|(?:姓名|name|personid|idno|email|address)[:=]|[京沪粤鄂苏浙鲁川湘闽赣豫渝津冀辽晋吉黑皖贵云陕甘青琼蒙桂宁新藏][A-Z][A-Z0-9]{5,6}/i
const personalLabel =
  /(?:^|[，。、:：])(?!高危|高风险|高客流|江岸|周边|白班|黄级|黄灯|黄线|黄码|黄区|马路)(?:[张王李赵刘陈杨黄吴周徐孙马朱胡郭何林罗郑冯高谢梁宋唐许邓韩曹曾彭萧蔡潘田董袁于余叶蒋杜苏魏程吕丁沈任姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严][\p{Script=Han}]{1,2})(?:$|[，。、:：]|先生|女士|同志|负责|签字|接班|交班)/u
const encodedMedia =
  /data:|base64|iVBORw0KGgo|\/9j\/|R0lGOD|UklGR|PHN2Zy|<svg|\x00|\.(?:jpe?g|png|gif|webp|svg)(?:$|[?#])|[a-z0-9+/]{48,}|^[a-z0-9+/]{2,}={1,2}$/i
export function inspect(root) {
  const todo = [[root, 0, '']]
  let sensitive = false,
    invalid = false
  while (todo.length) {
    const [value, depth, field] = todo.pop()
    if (value && typeof value === 'object') {
      if (depth > 18) invalid = true
      if (Array.isArray(value) && value.length >= 12 &&
          value.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) fail(uploadError)
      for (const [k, v] of Object.entries(value)) {
        const key = k.normalize('NFKC').replace(/[^\p{L}\d]/gu, '').toLowerCase()
        if (uploadKey.test(key)) fail(uploadError)
        if (privateWords.test(key) || (identityKey.test(key) &&
            !['brandname', 'pointname', 'categoryname'].includes(key))) sensitive = true
        if (['__proto__', 'constructor', 'prototype'].includes(k)) invalid = true
        todo.push([v, depth + 1, key])
      }
    } else if (typeof value === 'string' || typeof value === 'number') {
      const s = String(value)
        .normalize('NFKC')
        .replace(/[\s\u200b-\u200d]/g, '')
      if (field === 'localbackup' && /^pre-(golive|restore)-[0-9]{13}\.json$/.test(s)) continue
      if (['hash', 'previoushash', 'restoredhead', 'sha256', 'expectedhash', 'mac'].includes(field) && /^[a-f0-9]{64}$/.test(s)) continue
      if (field === 'ingestsecret' && /^(?:[a-f0-9]{32}|[a-f0-9]{64})$/i.test(s) && /[a-f]/i.test(s)) continue
      // DingTalk uses a long hex access token. Only exempt that URL component.
      const text = field === 'url' ? s.replace(/([?&]access_token=)[a-f0-9]{64}(?=&|$)/i, '$1') : s
      if (encodedMedia.test(text)) fail(uploadError)
      if (/^(?:DG-)?(?:ALT|RUN|HND)-(?:20261218-0\d{2}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(s))
        continue
      if (typeof value === 'number' && !Number.isInteger(value)) continue
      if (privateWords.test(text) || privateText.test(text) ||
          (['summary', 'note', 'notes', 'overridereason', 'overridedecision', 'subtitle', 'brandname'].includes(field) &&
            personalLabel.test(text))) sensitive = true
    }
  }
  if (sensitive) deny()
  if (invalid) fail('无效结构')
}
export function validateConfig(id, patch, current = seed.config['module' + id]) {
  one(id, ['01', '02', '05', '08'])
  if (id === '01' && !Object.hasOwn(object(patch), 'thresholds')) patch = { thresholds: patch }
  const cfg = { ...current, ...keys(patch, Object.keys(current)) }
  if (id === '01') {
    const names = ['blue', 'yellow', 'orange', 'red']
    const t = keys(cfg.thresholds, names)
    names.forEach((k, i) => num(t[k], i ? t[names[i - 1]] + 1 : 1, 10000, true))
  } else if (id === '02') {
    num(cfg.speedLimit, 1, 120)
    const p = cfg.polygon
    if (!Array.isArray(p) || p.length < 3 || p.length > 24) fail('禁行区需要 3 至 24 个顶点')
    for (const pair of p) {
      if (!Array.isArray(pair) || pair.length !== 2) fail('顶点格式为 [x,y]')
      pair.forEach((x) => num(x, 0, 1))
    }
    if (
      Math.abs(
        p.reduce((sum, [x, y], i) => sum + x * p[(i + 1) % p.length][1] - y * p[(i + 1) % p.length][0], 0),
      ) < 0.001
    )
      fail('禁行区面积过小')
  } else {
    time(cfg.start)
    time(cfg.end)
    if (id === '05') {
      bool(cfg.whitelistEnabled)
      if (!Array.isArray(cfg.zones) || cfg.zones.length > 2) fail('白名单区域无效')
      cfg.zones.forEach((z) => one(z, ['queue', 'show']))
    } else {
      bool(cfg.enabled)
      num(cfg.minStaySec, 1, 3600, true)
    }
  }
  return cfg
}
