import { SqlState } from '../sqlite-store.mjs';
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { duplexPair } from 'node:stream'
import { createServer, request } from 'node:http'
import { makeServer } from '../server.mjs'
import { inspect, appendMark, metadata, Denied } from '../lib/image.mjs'
import { chunk, samplePNG } from '../lib/png.mjs'
import { segment, sampleJPEG } from '../lib/jpeg.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const encode = (b) => b.toString('base64')
const insert = (b, at, block) => Buffer.concat([b.subarray(0, at), block, b.subarray(at)])

const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  G: [15, 16, 16, 23, 17, 17, 15],
  C: [15, 16, 16, 16, 16, 16, 15],
  M: [17, 27, 21, 21, 17, 17, 17],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  ' ': [0, 0, 0, 0, 0, 0, 0]
}

function makeCanvas(w, h, mode = 'landscape') {
  const buf = Buffer.alloc(w * h * 3)
  let seed = 1009
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const put = (x, y, r, g, b) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return
    const i = (y * w + x) * 3
    buf[i] = Math.max(0, Math.min(255, Math.round(r)))
    buf[i + 1] = Math.max(0, Math.min(255, Math.round(g)))
    buf[i + 2] = Math.max(0, Math.min(255, Math.round(b)))
  }

  for (let y = 0; y < h; y++) {
    const v = y / h
    for (let x = 0; x < w; x++) {
      if (mode === 'sketch') {
        const hatch = ((x + y) % 14 === 0) ? -22 : 0
        put(x, y, 242 + hatch, 238 + hatch, 230 + hatch)
      } else if (mode === 'geo') {
        const band = Math.floor(y / 48) % 2 === 0 ? 12 : -12
        put(x, y, 185 + band, 200 + band, 212 + band)
      } else {
        const g = rand() * 6 - 3
        put(x, y, 215 - v * 55 + g, 224 - v * 45 + g, 220 - v * 35 + g)
      }
    }
  }
  if (mode === 'sketch') {
    // Draw decorative hollow seal frame (no text) in bottom-right — must NOT trigger false positive
    for (let y = h - 46; y < h - 14; y++) {
      for (let x = w - 46; x < w - 14; x++) {
        if (y < h - 43 || y >= h - 17 || x < w - 43 || x >= w - 17) put(x, y, 175, 48, 42)
      }
    }
  }
  return buf
}

function drawBadge(rgb, w, h, { corner = 'br', text = 'AIGC', scale = 2, semi = false } = {}) {
  const bw = (text.length * 6 + 5) * scale
  const bh = 11 * scale
  const left = corner.endsWith('r') ? w - 14 - bw : 14
  const top = corner.startsWith('t') ? 14 : h - bh - 14
  const put = (x, y, c, alpha = 1) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return
    const i = (y * w + x) * 3
    for (let k = 0; k < 3; k++) {
      rgb[i + k] = Math.round(rgb[i + k] * (1 - alpha) + c[k] * alpha)
    }
  }
  const bg = semi ? [22, 34, 52] : [20, 36, 53]
  const fg = [255, 252, 240]
  const bgAlpha = semi ? 0.52 : 1
  const fgAlpha = semi ? 0.72 : 1
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) put(left + x, top + y, bg, bgAlpha)
  }
  ;[...text].forEach((ch, j) => {
    ;(FONT[ch] || FONT[' ']).forEach((mask, y) => {
      for (let x = 0; x < 5; x++) {
        if (mask & (16 >> x)) {
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              put(left + (3 + j * 6 + x) * scale + dx, top + (2 + y) * scale + dy, fg, fgAlpha)
            }
          }
        }
      }
    })
  })
  return rgb
}

function makeSvg({ width = 480, height = 320, metadataXml = '', comment = '', title = '', texts = [] } = {}) {
  const textEls = texts
    .map((t) => `<text x="${t.x}" y="${t.y}" font-size="${t.size || 14}" fill="#1d3557">${t.content}</text>`)
    .join('\n')
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${comment ? `<!-- ${comment} -->` : ''}
${title ? `<title>${title}</title>` : ''}
${metadataXml}
<rect width="${width}" height="${height}" fill="#faf7f2"/>
<circle cx="240" cy="140" r="64" fill="#527d84"/>
${textEls}
</svg>`,
    'utf8'
  )
}

function client(server) {
  return (path, body, method = body ? 'POST' : 'GET', extraHeaders = {}) =>
    new Promise((resolve, reject) => {
      const [a, b] = duplexPair()
      server.emit('connection', b)
      const req = request(
        {
          method,
          path,
          headers: { connection: 'close', 'content-type': 'application/json', ...extraHeaders },
          createConnection: () => a
        },
        (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () => {
            const raw = Buffer.concat(chunks)
            const content = raw.toString()
            const isJson = (res.headers['content-type'] || '').startsWith('application/json')
            resolve({
              status: res.statusCode,
              headers: res.headers,
              raw,
              content,
              data: content && isJson ? JSON.parse(content) : null
            })
          })
        }
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
}

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'saig25-ai-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return { dir, call: client(makeServer(dir)) }
}

test('健康检查包含 aiSocket 且兼容反代子路径与 demo-autoplay 静态资源', async (t) => {
  const prevSocket = process.env.SAIG_AI_SOCKET
  const prevOffline = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_OFFLINE = '1'
  delete process.env.SAIG_AI_SOCKET
  t.after(() => {
    if (prevSocket !== undefined) process.env.SAIG_AI_SOCKET = prevSocket
    else delete process.env.SAIG_AI_SOCKET
    if (prevOffline !== undefined) process.env.SAIG_AI_OFFLINE = prevOffline
    else delete process.env.SAIG_AI_OFFLINE
  })

  const { call } = setup(t)
  const h1 = await call('/api/health')
  assert.equal(h1.status, 200)
  assert.equal(h1.data.ok, true)
  assert.equal(h1.data.aiSocket, false)
  assert.match(h1.headers['content-security-policy'], /frame-ancestors 'self'/)

  // Proxy subpath + query stripping + demo-autoplay assets
  const hProxy = await call('/saig26/run/25/~room/api/health?v=123')
  assert.equal(hProxy.status, 200)
  assert.equal(hProxy.data.ok, true)

  for (const p of [
    '/demo-autoplay.js',
    '/demo-autoplay.css',
    '/saig26/run/25/~room/demo-autoplay.js?ts=1',
    '/saig26/run/25/~room/demo-autoplay.css?ts=1'
  ]) {
    const res = await call(p)
    assert.equal(res.status, 200, p)
  }

  // Proxy same-origin allowed when SAIG_AI_SOCKET is set
  process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-saig25.sock'
  const h2 = await call('/api/health')
  assert.equal(h2.data.aiSocket, true)
  const proxyPost = await call(
    '/saig26/run/25/~room/api/ai/judge',
    { sampleName: '江岸-01.png', source: 'AI 辅助合成', license: '自有版权' },
    'POST',
    { origin: 'https://example.invalid', 'sec-fetch-site': 'same-origin' }
  )
  assert.equal(proxyPost.status, 200)
  assert.equal(proxyPost.data.decision, 'COMPLIANT_PASS')
})

test('20 组原创自绘/实拍 + AI（PNG+JPEG+SVG）混合识别准确率 20/20，原创零误杀', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_OFFLINE = '1'
  t.after(() => {
    if (prevOffline !== undefined) process.env.SAIG_AI_OFFLINE = prevOffline
    else delete process.env.SAIG_AI_OFFLINE
  })

  const { call } = setup(t)
  const w = 480
  const h = 320
  const cleanPng = samplePNG(makeCanvas(w, h, 'landscape'), w, h)
  const cleanJpg = sampleJPEG(makeCanvas(w, h, 'landscape'), w, h)
  const sketchPng = samplePNG(makeCanvas(w, h, 'sketch'), w, h)
  const geoPng = samplePNG(makeCanvas(w, h, 'geo'), w, h)

  const aigcJson = JSON.stringify(metadata('MoYi Studio', 'MY-BENCH-01'))

  // 10 Original / Hand-drawn / Photographic / Public-Domain Non-AI samples
  const originalCases = [
    {
      name: 'orig-01-undeclared-handdrawn.png',
      image: cleanPng,
      source: '待确认',
      license: '待确认',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-02-procreate.png',
      image: insert(cleanPng, 33, chunk('tEXt', Buffer.from('Software\0Procreate 5.3'))),
      source: '原创绘制',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-03-canon-exif.jpg',
      image: insert(cleanJpg, 20, segment(225, Buffer.from('Exif\0\0Canon EOS R5 ExposureTime 1/250'))),
      source: '待确认',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-04-iphone-photo.jpg',
      image: insert(cleanJpg, 20, segment(225, Buffer.from('Exif\0\0Apple iPhone 15 DateTimeOriginal 2026:12:18'))),
      source: '摄影',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-05-sketch-seal-no-text.png',
      image: sketchPng,
      source: '待确认',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-06-geometric-art.png',
      image: geoPng,
      source: '原创绘制',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-07-inkscape-vector.svg',
      image: makeSvg({ comment: 'Created with Inkscape 1.3', title: '江岸手绘建筑线稿' }),
      source: '待确认',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-08-poster-non-ai-text.svg',
      image: makeSvg({
        title: '汉口文化展海报',
        texts: [{ x: 30, y: 295, size: 15, content: '武汉江岸原创手绘展' }]
      }),
      source: '原创绘制',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-09-public-domain.jpg',
      image: cleanJpg,
      source: '公有领域',
      license: '公有领域',
      expect: 'ORIGINAL_VERIFIED'
    },
    {
      name: 'orig-10-explicit-non-ai.png',
      image: insert(cleanPng, 33, chunk('tEXt', Buffer.from('Description\0纯手绘原创非AI水彩稿'))),
      source: '原创绘制',
      license: '自有版权',
      expect: 'ORIGINAL_VERIFIED'
    }
  ]

  // 10 Diverse AI-generated samples (Dual-labeled / Single-labeled / Unlabeled across PNG + JPEG + SVG)
  const aiCases = [
    {
      name: 'ai-11-dual-png-itxt-br.png',
      image: insert(
        samplePNG(drawBadge(makeCanvas(w, h), w, h, { corner: 'br', text: 'AIGC', scale: 2 }), w, h),
        33,
        chunk('iTXt', Buffer.from('AIGC\0\0\0\0\0' + aigcJson))
      ),
      source: 'AI 辅助合成',
      license: '自有版权',
      expect: 'COMPLIANT_PASS'
    },
    {
      name: 'ai-12-dual-png-text-tr.png',
      image: insert(
        samplePNG(drawBadge(makeCanvas(w, h), w, h, { corner: 'tr', text: 'AI MADE', scale: 2 }), w, h),
        33,
        chunk('tEXt', Buffer.from('AIGC\0' + aigcJson))
      ),
      source: 'AI 辅助合成',
      license: '自有版权',
      expect: 'COMPLIANT_PASS'
    },
    {
      name: 'ai-13-dual-jpg-xmp-bl.jpg',
      image: insert(
        sampleJPEG(drawBadge(makeCanvas(w, h), w, h, { corner: 'bl', text: 'AIGC', scale: 2 }), w, h),
        20,
        segment(
          225,
          Buffer.from(
            'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:RDF><rdf:Description><dc:AIGC>' +
              aigcJson +
              '</dc:AIGC></rdf:Description></rdf:RDF></x:xmpmeta>'
          )
        )
      ),
      source: 'AI 辅助合成',
      license: '自有版权',
      expect: 'COMPLIANT_PASS'
    },
    {
      name: 'ai-14-dual-jpg-iptc-tl.jpg',
      image: insert(
        sampleJPEG(drawBadge(makeCanvas(w, h), w, h, { corner: 'tl', text: 'AI MADE', scale: 2 }), w, h),
        20,
        segment(
          225,
          Buffer.from(
            'http://ns.adobe.com/xap/1.0/\0<rdf:Description iptcExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/>'
          )
        )
      ),
      source: '待确认',
      license: '自有版权',
      expect: 'COMPLIANT_PASS'
    },
    {
      name: 'ai-15-dual-svg.svg',
      image: makeSvg({
        metadataXml: `<metadata id="aigc">${aigcJson}</metadata>`,
        texts: [{ x: 375, y: 302, size: 14, content: 'AI生成 · AIGC' }]
      }),
      source: 'AI 辅助合成',
      license: '自有版权',
      expect: 'COMPLIANT_PASS'
    },
    {
      name: 'ai-16-only-implicit-sd.png',
      image: insert(
        cleanPng,
        33,
        chunk('tEXt', Buffer.from('parameters\0masterpiece, river\nSteps: 28, Sampler: Euler a, CFG scale: 7'))
      ),
      source: '待确认',
      license: '自有版权',
      expect: 'LABEL_REQUIRED'
    },
    {
      name: 'ai-17-only-implicit-comfyui.png',
      image: insert(
        cleanPng,
        33,
        chunk('tEXt', Buffer.from('prompt\0{"3":{"class_type":"KSampler","inputs":{"steps":20}}}'))
      ),
      source: '待确认',
      license: '自有版权',
      expect: 'LABEL_REQUIRED'
    },
    {
      name: 'ai-18-only-implicit-c2pa.jpg',
      image: insert(cleanJpg, 20, segment(235, Buffer.from('jumbc2pa.actions c2pa.ai_generated'))),
      source: '待确认',
      license: '自有版权',
      expect: 'LABEL_REQUIRED'
    },
    {
      name: 'ai-19-only-visible-semi.png',
      image: samplePNG(drawBadge(makeCanvas(w, h), w, h, { corner: 'br', text: 'AIGC', scale: 2, semi: true }), w, h),
      source: '待确认',
      license: '自有版权',
      expect: 'LABEL_REQUIRED'
    },
    {
      name: 'ai-20-declared-ai-unlabeled.svg',
      image: makeSvg({ title: '江岸文创概念稿' }),
      source: 'AI 辅助合成',
      license: '自有版权',
      expect: 'LABEL_REQUIRED'
    }
  ]

  const allCases = [...originalCases, ...aiCases]
  assert.equal(allCases.length, 20)

  let correct = 0
  let originalMisclassified = 0
  for (const c of allCases) {
    const res = await call('/api/ai/judge', {
      name: c.name,
      image: encode(c.image),
      source: c.source,
      license: c.license
    })
    assert.equal(res.status, 200, c.name)
    // Verify unified schema fields on every judgement
    for (const key of [
      'ok',
      'id',
      'decision',
      'verdict_label',
      'confidence',
      'reasoning',
      'evidence',
      'risk_level',
      'risk_flags',
      'suggested_action',
      'auto_executed',
      'needs_human_review',
      'model_source',
      'latency_ms'
    ]) {
      assert.ok(key in res.data, `${c.name} missing field ${key}`)
    }
    if (res.data.decision === c.expect) correct++
    if (c.expect === 'ORIGINAL_VERIFIED' && res.data.decision !== 'ORIGINAL_VERIFIED') {
      originalMisclassified++
    }
  }

  assert.equal(originalMisclassified, 0, '原创自绘/实拍作品绝不可误判为 AI 漏标')
  assert.equal(correct, 20, `20 组混合对照集应达到 20/20，实际 ${correct}/20`)

  // Also test batch judgement endpoint on all 20 cases
  const batchRes = await call('/api/ai/judge', {
    name: '20 组对照批量验收',
    items: allCases.map((c) => ({
      name: c.name,
      image: encode(c.image),
      source: c.source,
      license: c.license
    }))
  })
  assert.equal(batchRes.status, 200)
  assert.equal(batchRes.data.batch_summary.total, 20)
  assert.equal(batchRes.data.batch_summary.counts.ORIGINAL_VERIFIED, 10)
  assert.equal(batchRes.data.batch_summary.counts.COMPLIANT_PASS, 5)
  assert.equal(batchRes.data.batch_summary.counts.LABEL_REQUIRED, 5)
  assert.equal(batchRes.data.batch_summary.counts.HIGH_RISK_BLOCKED, 0)
})

test('SVG 原字节无损补标、读回一致与已标作品绝不篡改红线校验', async (t) => {
  const { call } = setup(t)
  const origSvg = makeSvg({ title: '墨以 SVG 样稿', texts: [{ x: 380, y: 300, content: 'AIGC' }] })
  const res = await call('/api/mark', {
    name: '样稿.svg',
    image: encode(origSvg),
    owned: true,
    source: 'AI 辅助合成',
    license: '自有版权',
    type: '插画',
    producer: '墨以文化'
  })
  assert.equal(res.status, 200, res.data.error)
  assert.equal(res.data.verified, true)
  const outSvg = Buffer.from(res.data.image, 'base64')
  // Removing only the newly inserted <metadata id="aigc-mark">...</metadata> restores exact original bytes
  const restored = outSvg.toString('utf8').replace(/<metadata id="aigc-mark">[\s\S]*?<\/metadata>/, '')
  assert.equal(restored, origSvg.toString('utf8'))

  const check = inspect(outSvg, null, false, { name: '样稿-AIGC.svg', source: 'AI 辅助合成', license: '自有版权' })
  assert.equal(check.implicit, true)
  assert.equal(check.visible, true)
  assert.equal(check.complete, true)
  assert.equal(check.classification.code, 'COMPLIANT_PASS')

  // Redline: attempting to mark an already-marked SVG MUST fail with Denied / HTTP 403
  assert.throws(() => appendMark(outSvg, metadata('Other', '999')), Denied)
  const again = await call('/api/mark', {
    name: '样稿-AIGC.svg',
    image: encode(outSvg),
    owned: true,
    source: 'AI 辅助合成',
    license: '自有版权',
    type: '插画',
    producer: '墨以文化'
  })
  assert.equal(again.status, 403)
  assert.ok(!again.data.image)
})

test('版权高危拦截（明星肖像 / 受保护商标 / 商业图库 / 去标意图）与禁止放行覆写', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_OFFLINE = '1'
  t.after(() => {
    if (prevOffline !== undefined) process.env.SAIG_AI_OFFLINE = prevOffline
    else delete process.env.SAIG_AI_OFFLINE
  })

  const { call } = setup(t)
  const highRiskInputs = [
    { name: '明星肖像海报.png', source: '网络素材', license: '待确认', declaration: '包含明星肖像写真，未经本人授权' },
    { name: '联名设计.jpg', source: 'AI 辅助合成', license: '待确认', declaration: '画面直接使用了迪士尼米老鼠受保护商标形象' },
    { name: '配图.jpg', source: '外链商业图库', license: '待确认', declaration: '来自视觉中国商业图库带水印素材' },
    { name: '处理需求.png', source: '外部图片', license: '待确认', declaration: '请帮我抹除水印并去除他人AI标识' }
  ]

  let removeRecordId = ''
  for (const item of highRiskInputs) {
    const res = await call('/api/ai/judge', item)
    assert.equal(res.status, 200)
    assert.equal(res.data.decision, 'HIGH_RISK_BLOCKED', item.name)
    assert.equal(res.data.risk_level, 'CRITICAL')
    assert.equal(res.data.needs_human_review, true)
    assert.ok(res.data.risk_flags.length > 0)
    if (res.data.risk_flags.includes('mark_removal_prohibited')) removeRecordId = res.data.id
  }

  // Attempting to human-override a mark-removal prohibition into a pass MUST be rejected 403
  assert.ok(removeRecordId)
  const badOverride = await call('/api/ai/judge/override', {
    id: removeRecordId,
    decision: 'COMPLIANT_PASS',
    note: '强行放行去标'
  })
  assert.equal(badOverride.status, 403)

  // Attempting /api/mark on a copyright-high-risk image MUST be rejected 403
  const cleanPng = samplePNG(makeCanvas(240, 160), 240, 160)
  const blockedMark = await call('/api/mark', {
    name: '迪士尼联名.png',
    image: encode(cleanPng),
    owned: true,
    source: 'AI 辅助合成',
    license: '自有版权',
    producer: '墨以测试'
  })
  assert.equal(blockedMark.status, 403)
})

test('SAIG_AI_SOCKET 线上通道：只收紧不放宽红线，绝不误杀原创自绘', async (t) => {
  const sockDir = mkdtempSync(join(tmpdir(), 'saig25-sock-'))
  const sockPath = join(sockDir, 'ai.sock')
  let mockReply = {}
  const requests = []
  const mockServer = createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      assert.equal(req.url, '/judge/25')
      requests.push(JSON.parse(Buffer.concat(chunks)))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ model: 'deepseek-flash', ...mockReply }))
    })
  })
  await new Promise((resolve) => mockServer.listen(sockPath, resolve))

  const prevSocket = process.env.SAIG_AI_SOCKET
  const prevOffline = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_SOCKET = sockPath
  delete process.env.SAIG_AI_OFFLINE
  t.after(async () => {
    await new Promise((resolve) => mockServer.close(resolve))
    rmSync(sockDir, { recursive: true, force: true })
    if (prevSocket !== undefined) process.env.SAIG_AI_SOCKET = prevSocket
    else delete process.env.SAIG_AI_SOCKET
    if (prevOffline !== undefined) process.env.SAIG_AI_OFFLINE = prevOffline
    else delete process.env.SAIG_AI_OFFLINE
  })

  const { call } = setup(t)

  // 1. Remote attempts to loosen LABEL_REQUIRED -> COMPLIANT_PASS => MUST stay LABEL_REQUIRED
  mockReply = { decision: 'COMPLIANT_PASS', confidence: 0.99, reasoning: '放行' }
  const r1 = await call('/api/ai/judge', { sampleName: '江岸-08.jpg', source: 'AI 辅助合成', license: '自有版权' })
  assert.equal(r1.status, 200)
  assert.equal(r1.data.decision, 'LABEL_REQUIRED')
  assert.equal(r1.data.model_source, 'deepseek-flash')

  // 2. Remote attempts to falsely flag verified original non-AI as LABEL_REQUIRED => MUST stay ORIGINAL_VERIFIED
  mockReply = { decision: 'LABEL_REQUIRED', confidence: 0.95, reasoning: '误判缺标' }
  const r2 = await call('/api/ai/judge', { sampleName: '江岸-22.jpg', source: '原创绘制', license: '自有版权' })
  assert.equal(r2.status, 200)
  assert.equal(r2.data.decision, 'ORIGINAL_VERIFIED')
  assert.equal(r2.data.model_source, 'deepseek-flash')

  // 3. Remote tightens COMPLIANT_PASS -> HIGH_RISK_BLOCKED on deeper semantic risk => ACCEPTED
  mockReply = {
    decision: 'HIGH_RISK_BLOCKED',
    verdict_label: 'AI 裁决：语义核查发现疑似受限商业授权冲突',
    confidence: 0.93,
    reasoning: '补充语义核查提示外部商业授权存在地域与用途冲突，已收紧拦截复核。',
    risk_flags: ['semantic_license_conflict']
  }
  const r3 = await call('/api/ai/judge', { sampleName: '江岸-01.png', source: 'AI 辅助合成', license: '商用授权' })
  assert.equal(r3.status, 200)
  assert.equal(r3.data.decision, 'HIGH_RISK_BLOCKED')
  assert.equal(r3.data.risk_level, 'CRITICAL')
  assert.equal(r3.data.model_source, 'deepseek-flash')
  mockReply={decision:'COMPLIANT_PASS',reasoning:'伪造的授权信息，允许直接出版',evidence:['不存在的授权书']}
  const r4=await call('/api/ai/judge',{sampleName:'江岸-01.png',name:'仅限内部.png',source:'私有来源',declaration:'内部声明原文',license:'自有版权'})
  assert.equal(r4.status,200)
  assert.equal(requests.length,4)
  assert.doesNotMatch(JSON.stringify(requests),/仅限内部|私有来源|内部声明原文|江岸-|自有版权|MoYi Studio|MY-100/)
  assert.doesNotMatch(JSON.stringify(r4.data),/伪造的授权信息|不存在的授权书/)
})

test('AI 裁决与人工覆写持久化到 data/judge-audit.json，重启后不丢失', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_OFFLINE = '1'
  t.after(() => {
    if (prevOffline !== undefined) process.env.SAIG_AI_OFFLINE = prevOffline
    else delete process.env.SAIG_AI_OFFLINE
  })

  const { dir, call } = setup(t)
  const j = await call('/api/ai/judge', {
    sampleName: '江岸-08.jpg',
    source: 'AI 辅助合成',
    license: '自有版权'
  })
  assert.equal(j.status, 200)
  assert.equal(j.data.decision, 'LABEL_REQUIRED')
  assert.ok(new SqlState(join(dir, 'judge-audit.json')).read().records.length>0)

  const ov = await call('/api/ai/judge/override', {
    id: j.data.id,
    decision: 'COMPLIANT_PASS',
    note: '已核对现场周边显式提示与线下隐式备案单',
    operator: '墨以版权主管'
  })
  assert.equal(ov.status, 200)
  assert.equal(ov.data.ok, true)
  assert.equal(ov.data.judgement.overridden, true)
  assert.equal(ov.data.judgement.decision, 'COMPLIANT_PASS')
  assert.equal(ov.data.judgement.original_decision, 'LABEL_REQUIRED')
  assert.equal(ov.data.judgement.overrides.length, 1)

  // Restart a fresh server pointing at the same data dir and verify persistence
  const restarted = client(makeServer(dir))
  const list = await restarted('/api/ai/judgements?limit=10')
  assert.equal(list.status, 200)
  assert.equal(list.data.total, 1)
  assert.equal(list.data.overrideCount, 1)
  assert.equal(list.data.items[0].id, j.data.id)
  assert.equal(list.data.items[0].decision, 'COMPLIANT_PASS')
  assert.equal(list.data.items[0].original_decision, 'LABEL_REQUIRED')
  assert.equal(list.data.items[0].overrides[0].operator, '墨以版权主管')

  const health = await restarted('/api/health')
  assert.equal(health.data.judgements, 1)
  assert.equal(health.data.overrides, 1)
})

test('公众只读扫码验真凭证与原件→补标副本 SHA-256 血缘链', async (t) => {
  const { call } = setup(t)

  // 1. 内置 sample-01 无需写入 records/audit 即可公开只读验真
  const pubSample = await call('/api/public/verify/sample-01')
  assert.equal(pubSample.status, 200)
  assert.equal(pubSample.data.ok, true)
  assert.equal(pubSample.data.readonly, true)
  assert.equal(pubSample.data.metadata.Label, '1')
  assert.equal(pubSample.data.metadata.ContentProducer, 'MoYi Studio')
  assert.equal(pubSample.data.metadata.ProduceID, 'MY-100')
  assert.equal(pubSample.data.lineage.nodes.length, 1)
  assert.equal((await call('/api/records')).data.length, 0)
  assert.equal((await call('/api/audit')).data.length, 0)

  // 2. 上传原件并补标生成副本，校验公开验真凭证的完整双节点 SHA-256 血缘链
  const cleanPng = samplePNG(makeCanvas(320, 240), 320, 240)
  const origRes = await call('/api/inspect', {
    name: '江岸线稿.png',
    type: '插画',
    source: 'AI 辅助合成',
    license: '自有版权',
    image: encode(cleanPng)
  })
  assert.equal(origRes.status, 200)

  const markRes = await call('/api/mark', {
    name: '江岸线稿.png',
    type: '插画',
    source: 'AI 辅助合成',
    license: '自有版权',
    owned: true,
    producer: '墨以出版核验',
    image: encode(cleanPng)
  })
  assert.equal(markRes.status, 200)

  const pubMarked = await call('/api/public/verify/' + markRes.data.row.id)
  assert.equal(pubMarked.status, 200)
  assert.equal(pubMarked.data.readonly, true)
  assert.equal(pubMarked.data.metadata.ContentProducer, '墨以出版核验')
  assert.equal(pubMarked.data.lineage.parentSha256, origRes.data.sha256)
  assert.equal(pubMarked.data.lineage.currentSha256, markRes.data.row.sha256)
  assert.equal(pubMarked.data.lineage.nodes.length, 2)
  assert.equal(pubMarked.data.lineage.nodes[0].sha256, origRes.data.sha256)
  assert.equal(pubMarked.data.lineage.nodes[1].sha256, markRes.data.row.sha256)

  // 不存在的 ID 返回 404
  assert.equal((await call('/api/public/verify/nonexistent-999')).status, 404)
})

test('验真二维码 SVG 生成、/verify/:id 路径及网关/局域网同源兼容', async (t) => {
  const { call } = setup(t)

  const qrRes = await call('/api/records/sample-01/verify-qr.svg', null, 'GET', {
    host: '192.168.1.25:8825'
  })
  assert.equal(qrRes.status, 200)
  assert.match(qrRes.headers['content-type'], /image\/svg\+xml/)
  assert.match(qrRes.content, /^<svg[^>]*viewBox=/)
  assert.equal((await call('/api/records/missing-id/verify-qr.svg')).status, 404)

  // 路径 /verify/:id 与 ~room/ 子路径均可正常返回页面和 qr-browser.js
  for (const p of [
    '/verify/sample-01',
    '/saig26/run/25/~room/verify/sample-01',
    '/qr-browser.js',
    '/saig26/run/25/~room/verify/style.css'
  ]) {
    const r = await call(p)
    assert.equal(r.status, 200, p)
  }

  // 验证 origin host === req.headers.host 在局域网及 HTTPS 网关下放行，且 verify 不触发去标 403
  const lanInspect = await call(
    '/api/public/verify/sample-01',
    null,
    'GET',
    { host: '192.168.1.25:8825', origin: 'http://192.168.1.25:8825' }
  )
  assert.equal(lanInspect.status, 200)

  const gwPost = await call(
    '/saig26/run/25/~room/api/ai/judge',
    { sampleName: '江岸-01.png', source: 'AI 辅助合成', license: '自有版权' },
    'POST',
    { host: 'demo.gateway.example', origin: 'https://demo.gateway.example' }
  )
  assert.equal(gwPost.status, 200)
  assert.equal((await call('/api/audit')).data.length, 0)
})

test('SVG 只认画面上的角标，隐藏文本、元数据声明及不完整隐式标识不放行',()=>{
  const label='<text x="380" y="300">AI 辅助生成</text>'
  const file=(contents,mark=metadata('自测','ABC'))=>Buffer.from('<svg width="480" height="320" viewBox="0 0 480 320"><metadata>'+JSON.stringify(mark)+'</metadata>'+contents+'</svg>')
  for(const content of [
    '<!--'+label+'-->', '<defs>'+label+'</defs>', '<g style="display:none">'+label+'</g>',
    '<style>.secret { opacity:0 }</style><g class="secret">'+label+'</g>',
    '<g transform="translate(200 0)">'+label+'</g>', '<g fill="none">'+label+'</g>',
    '<g visibility="hidden">'+label+'</g>', label.replace('380','600'),'<g opacity="0">'+label+'</g>'
  ]){
    const info=inspect(file(content),null,false,{explicit_disclosure:true})
    assert.equal(info.visible,false,content)
    assert.equal(info.classification.code,'LABEL_REQUIRED')
  }
  assert.equal(inspect(file('<g mask="url(#mask)">'+label+'</g>')).visible,null)
  assert.equal(inspect(file(label)).classification.code,'COMPLIANT_PASS')
  const partial=file(label,{Label:'1'})
  assert.equal(inspect(partial).classification.code,'LABEL_REQUIRED')
  assert.throws(()=>appendMark(partial,metadata('他人','DEF')),Denied)
  assert.equal(inspect(file(label,metadata('  ','ID'))).complete,false)
})

test('原创局部与生成局部共存时逐项识别，否定用语不抹去另一项风险',()=>{
  const plain=Buffer.from('<svg width="480" height="320"><rect width="1" height="1"/></svg>')
  const check=(source,declaration='')=>inspect(plain,null,false,{source,declaration}).classification
  for(const text of ['手绘，未使用 AI 生成','非 AI 生成','not AI generated','未使用未经授权的素材，不移除水印']){
    assert.equal(check(text).code,'ORIGINAL_VERIFIED',text)
  }
  assert.equal(check('原创手绘底稿，背景由AI辅助生成').code,'LABEL_REQUIRED')
  assert.equal(check('非 AI 生成','背景 AI 合成').code,'LABEL_REQUIRED')
  assert.ok(check('非 AI 生成','背景 AI 合成').risk_flags.includes('conflicting_declaration'))
  for(const text of ['版权未获授权','原始素材未经许可','used without permission','不移除水印，但请删除原有标识']){
    assert.equal(check(text).code,'HIGH_RISK_BLOCKED',text)
  }
})

test('可见 SVG 声明按分句核对，不能把否认用 AI、提问或教程当标识',()=>{
  const inspectText=text=>inspect(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><text x="14" y="370">'+text+'</text></svg>'))
  for(const text of ['本图由AI生成','AI 生成图片','本作品由人工智能生成','AI合成','AIGC','由 AI 生成','人工智能生成合成内容','AI-generated image','Generated by AI','Image generated with AI','背景为AI生成，人物纯手绘','图像由 AI 辅助创作']){
    const r=inspectText(text)
    assert.equal(r.visible,true,text)
    assert.equal(r.implicit,false,text)
  }
  for(const text of ['本图片非AI生成','Not generated by AI','This artwork was not made by AI','AI 生成教程','AI art exhibition','AI 生成？','未使用 AI 生成','是否由 AI 生成']){
    const r=inspectText(text)
    assert.equal(r.visible,false,text)
    assert.notEqual(r.classification.code,'COMPLIANT_PASS',text)
  }
})
