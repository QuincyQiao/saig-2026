// 生产稿的请求只接受本机同源。代理转发、局域网、同站异端口均不在边界内。
export function onDevice(req) {
  const h = req.headers || {}, peer = req.socket?.remoteAddress
  if (peer && peer !== '127.0.0.1' && peer !== '::ffff:127.0.0.1') return false
  if (!/^127\.0\.0\.1(?::\d+)?$/.test(h.host || '')) return false
  if (Object.keys(h).some(k => /^(?:forwarded|x-forwarded-[a-z0-9-]+|via|x-real-ip|cf-connecting-ip)$/i.test(k))) return false
  if (h['sec-fetch-site'] && !['same-origin','none'].includes(h['sec-fetch-site'])) return false
  const origin = 'http://' + h.host
  if (h.origin && h.origin !== origin) return false
  if (h.referer) {
    try { if (new URL(h.referer).origin !== origin) return false } catch { return false }
  }
  return true
}
