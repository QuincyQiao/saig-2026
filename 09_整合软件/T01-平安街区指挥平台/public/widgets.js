import {extraConditions} from './appearance.mjs'
// 图表、AI 裁决卡与各维专属可视化（纯 SVG / HTML 字符串，不使用内联样式）
import {
  S,
  esc,
  ic,
  pct,
  fix,
  hms,
  hm,
  dur,
  badge,
  TIER,
  FLAG,
  visibleMetric, showId,
  METRIC,
  LEVEL,
  ENUM,
  metricValue,
  frameMetric,
  frameLabel,
  url,
} from './core.js'
import { mountMap } from './map.js'

// 水平进度条：SVG 宽度属性表达数值
export function meter(v, tone = 'sky', cls = '') {
  const w = Math.max(0, Math.min(100, (Number(v) || 0) * 100))
  return `<svg class="meter tone-${tone} ${cls}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-bg" width="100" height="6" rx="3"/><rect class="meter-fg" width="${w.toFixed(1)}" height="6" rx="3"/></svg>`
}

export function vmeter(v, tone = 'sky') {
  const h = Math.max(1.5, Math.min(40, (Number(v) || 0) * 40))
  return `<svg class="vmeter tone-${tone}" viewBox="0 0 10 40" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-bg" width="10" height="40" rx="2"/><rect class="meter-fg" y="${(40 - h).toFixed(1)}" width="10" height="${h.toFixed(1)}" rx="2"/></svg>`
}

// 折线 / 面积
export function spark(values, { w = 320, h = 72, marker = null, thresholds = [], min, max, tone = 'sky', area = true, dots = false } = {}) {
  const vals = values.map((v) => Number(v) || 0)
  if (!vals.length) return ''
  const lo = min ?? Math.min(0, ...vals)
  let hi = max ?? Math.max(...vals, ...thresholds.map((t) => t.v))
  if (hi === lo) hi = lo + 1
  const pad = 6
  const X = (i) => pad + (vals.length === 1 ? 0 : (i * (w - pad * 2)) / (vals.length - 1))
  const Y = (v) => h - pad - ((v - lo) * (h - pad * 2)) / (hi - lo)
  const line = vals.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('')
  const fill = area ? `<path class="sp-area tone-${tone}" d="${line}L${X(vals.length - 1).toFixed(1)} ${h - pad}L${X(0)} ${h - pad}Z"/>` : ''
  const th = thresholds
    .filter((t) => t.v >= lo && t.v <= hi)
    .map(
      (t) =>
        `<path class="sp-th tone-${t.tone || 'muted'}" d="M${pad} ${Y(t.v).toFixed(1)}H${w - pad}"/><text class="sp-th-t tone-${t.tone || 'muted'}" x="${w - pad - 2}" y="${(Y(t.v) - 3).toFixed(1)}" text-anchor="end">${esc(t.label)}</text>`,
    )
    .join('')
  const mk =
    marker != null && vals[marker] != null
      ? `<path class="sp-mk" d="M${X(marker).toFixed(1)} ${pad - 2}V${h - pad}"/><circle class="sp-dot tone-${tone}" cx="${X(marker).toFixed(1)}" cy="${Y(vals[marker]).toFixed(1)}" r="3.6"/>`
      : ''
  const ds = dots ? vals.map((v, i) => `<circle class="sp-pt tone-${tone}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2"/>`).join('') : ''
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${th}${fill}<path class="sp-line tone-${tone}" d="${line}"/>${ds}${mk}</svg>`
}

// 柱状
export function bars(values, { w = 320, h = 72, marker = null, tone = 'sky', max, hot = null, frames = false } = {}) {
  const vals = values.map((v) => Number(v) || 0)
  if (!vals.length) return ''
  const hi = max ?? Math.max(...vals, 1e-9)
  const gap = vals.length > 30 ? 1 : 3
  const bw = (w - gap * (vals.length - 1)) / vals.length
  const out = vals
    .map((v, i) => {
      const bh = Math.max(1.5, (v / hi) * (h - 4))
      const cls = i === marker ? ' is-cur' : hot != null && i === hot ? ' is-key' : ''
      return `<rect class="bar tone-${tone}${cls}"${frames ? ` data-frame="${i}"` : ''} x="${(i * (bw + gap)).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5"/>`
    })
    .join('')
  return `<svg class="bars" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`
}

export function heat(grid) {
  if (!Array.isArray(grid) || !grid.length) return ''
  const max = Math.max(1, ...grid.flat())
  const cw = 30,
    ch = 22,
    g = 2
  const cells = grid
    .map((row, y) =>
      row
        .map((v, x) => {
          const o = v ? 0.12 + (0.88 * v) / max : 0.04
          return `<rect class="hc" x="${x * (cw + g)}" y="${y * (ch + g)}" width="${cw}" height="${ch}" rx="2" fill-opacity="${o.toFixed(2)}"><title>${y + 1} 行 ${x + 1} 列 · ${v} 人</title></rect>${
            v >= max * 0.6 ? `<text class="hc-t" x="${x * (cw + g) + cw / 2}" y="${y * (ch + g) + ch / 2 + 4}" text-anchor="middle">${v}</text>` : ''
          }`
        })
        .join(''),
    )
    .join('')
  const W = grid[0].length * (cw + g) - g,
    H = grid.length * (ch + g) - g
  return `<svg class="heat" viewBox="0 0 ${W} ${H}" aria-label="6 × 10 密度热力格">${cells}</svg>`
}

// ---------- AI 裁决卡 ----------
const OVR_TONE = (d) => (/优先|立即|现场/.test(d) ? 'red' : /误报|排查|暂缓/.test(d) ? 'muted' : 'sky')
export function judgeCard(j, { override = null, title = '智能研判 · 预案草稿', foot = true } = {}) {
  if (!j) return ''
  const tier = TIER[j.risk_tier] || TIER.low
  const flags = (j.risk_flags || []).map((f) => badge(FLAG[f] || (/^[\u4e00-\u9fa5，、。]+$/.test(f) ? f : '需核验'), f === 'safety_priority' ? 'red' : f === 'possible_false_positive' || f === 'historical_false_positive' ? 'amber' : 'muted', 'flag')).join('')
  const ev = (j.evidence || []).map((e) => `<span class="chip chip-ev">${esc(visibleMetric(e))}</span>`).join('')

  const ovr = override
    ? `<div class="ovr-plate tone-${OVR_TONE(override.overrideDecision)}">
        <div class="ovr-l1">${ic('edit')}<span class="ovr-k">人工覆写</span><b>${esc(visibleMetric(override.overrideDecision))}</b><time class="num">${hms(override.at)}</time></div>
        <p>${esc(visibleMetric(override.overrideReason))}</p>
      </div>`
    : ''
  return `<article class="judge tone-${tier.tone}${override ? ' is-overridden' : ''}">
    <header class="judge-head">
      <span class="judge-t">${ic('cpu')}${esc(title)}</span>

      
    </header>
    ${ovr}
    <div class="judge-main">
      <div class="judge-score"><b class="num">${Number.isFinite(j.priority_score) ? j.priority_score : '—'}</b><span>分</span><em>复核优先级</em></div>
      <div class="judge-verdict">
        <span class="verdict tone-${tier.tone}">${esc(visibleMetric(j.verdict_label || '—'))}</span>
        
      </div>
    </div>
    ${j.reasoning ? `<p class="judge-reason">${esc(visibleMetric(j.reasoning))}</p>` : ''}
    <details class="evidence"><summary>查看研判依据${ev ? ' · ' + j.evidence.length + ' 项' : ''}</summary><div class="conf"><span>研判置信度</span>${Number.isFinite(j.confidence) ? `${meter(j.confidence, tier.tone)}<b class="num">${pct(j.confidence)}%</b>` : '<b>未提供</b>'}</div><div class="chips judge-ev">${ev}</div></details>
    ${flags ? `<div class="chips judge-flags">${flags}</div>` : ''}
    ${j.suggested_action ? `<p class="judge-sug">${ic('arrow-right')}<span>${esc(j.suggested_action)}</span></p>` : ''}
    ${
      foot
        ? `<footer class="judge-foot">${j.deduplicated_count ? `<span>${ic('layers')}同组共 ${j.deduplicated_count + 1} 条</span>` : '<span>独立提示</span>'}<span class="hr-flag">${ic('shield')}须人工最终确认</span></footer>`
        : ''
    }
  </article>`
}

// ---------- 指标清单 ----------
const SKIP = new Set(['thresholds', 'heatGrid', 'forecast', 'polygon', 'velocity', 'counts', 'crop', 'trajectory', 'candidates', 'rankedResults', 'parsedFilters', 'historicalWindow', 'ok', 'syntheticOnly', 'needs_human_review', 'auto_executed', 'assessment', 'maskTopRatio', 'keyFrame', 'confidence', 'score'])
export function facts(metrics = {}) {
  const rows = Object.entries(metrics)
    .filter(([k, v]) => !SKIP.has(k) && METRIC[k] && metricValue(k, v) != null)
    .map(([k, v]) => `<div class="fact"><span>${esc(METRIC[k])}</span><b class="num">${esc(metricValue(k, v))}</b></div>`)
    .join('')
  return rows ? `<div class="fact-grid">${rows}</div>` : ''
}

// ---------- 各维专属可视化 ----------
// rec: { module, metrics, timelineFrames, pointId }；src：画面地址
export function viz(rec, { src = '', frame = null, compact = false } = {}) {
  const m = rec.metrics || {},
    frames = rec.timelineFrames || []
  const code = rec.module
  const box = (title, body, extra = '') => `<div class="viz">${title ? `<div class="viz-t">${title}${extra}</div>` : ''}${body}</div>`
  switch (code) {
    case '#01': {
      const t = m.thresholds || S.state?.config?.module01?.thresholds || {}
      const th = [
        { v: t.blue, label: '蓝 ' + t.blue, tone: 'sky' },
        { v: t.yellow, label: '黄 ' + t.yellow, tone: 'amber' },
        { v: t.orange, label: '橙 ' + t.orange, tone: 'amber' },
        { v: t.red, label: '红 ' + t.red, tone: 'red' },
      ].filter((x) => Number.isFinite(x.v))
      const fc = m.forecast || frames.map((f) => f.peopleCount)
      return (
        `<div class="viz-row">` +
        box('密度热力 6 × 10', heat(m.heatGrid), `<span class="viz-k">${esc(LEVEL[m.level] || '')} · 密度 <b class="num">${metricValue("density",m.density)} 人/㎡</b></span>`) +
        box(
          '未来 10 分钟趋势',
          spark(fc, { thresholds: th, marker: frame, min: 0, max: Math.max(...fc, t.red || 0) * 1.08, tone: m.level === 'red' ? 'red' : m.level === 'normal' ? 'green' : 'amber', dots: true }) +
            `<div class="axis"><span>现在</span><span>+5 min</span><span>+10 min</span></div>`,
          `<span class="viz-k">入 <b class="num">${m.entryCount ?? '—'}</b> · 出 <b class="num">${m.exitCount ?? '—'}</b></span>`,
        ) +
        `</div>`
      )
    }
    case '#02': {
      const poly = (m.polygon || S.state?.config?.module02?.polygon || []).map(([x, y]) => (x * 320).toFixed(1) + ',' + (y * 180).toFixed(1)).join(' ')
      const pts = frames.filter((f) => Number.isFinite(f.x))
      const path = pts.map((f, i) => (i ? 'L' : 'M') + (f.x * 320).toFixed(1) + ' ' + (f.y * 180).toFixed(1)).join('')
      const cur = pts[frame ?? m.keyFrame ?? Math.floor(pts.length / 2)] || pts.at(-1)
      const over = m.speedLimit ? m.speedKmh / m.speedLimit : 0
      const tone = m.inRestrictedZone || m.highSpeed ? 'red' : 'green'
      return (
        `<div class="viz-row">` +
        box(
          '禁行区与轨迹',
          `<svg class="zone" viewBox="0 0 320 180" aria-hidden="true"><rect class="zone-bg" width="320" height="180" rx="4"/><polygon class="zone-poly" points="${poly}"/>${path ? `<path class="zone-trk" d="${path}"/>` : ''}${cur ? `<circle class="zone-cur tone-${tone}" cx="${(cur.x * 320).toFixed(1)}" cy="${(cur.y * 180).toFixed(1)}" r="6"/>` : ''}</svg>`,
          `<span class="viz-k">${esc(ENUM.vehicleType[m.vehicleType] || '')}</span>`,
        ) +
        box(
          '车速 / 限速',
          `<div class="big-num tone-${m.highSpeed ? 'red' : 'sky'}"><b class="num">${fix(m.speedKmh, 0)}</b><span>km/h</span></div>${meter(Math.min(1, over / 2), m.highSpeed ? 'red' : 'sky')}<div class="axis"><span>0</span><span>限速 ${m.speedLimit ?? '—'}</span><span>${(m.speedLimit || 0) * 2}</span></div>
          <div class="kv-line"><span>禁行区内</span><b>${m.inRestrictedZone ? '是' : '否'}</b><span>超速</span><b>${m.highSpeed ? '是' : '否'}</b></div>`,
        ) +
        `</div>`
      )
    }
    case '#03': {
      const sample = frames.length > 90 ? frames.filter((_, i) => i % Math.ceil(frames.length / 90) === 0 || i === frames.length - 1) : frames
      const low = m.lowSeconds ?? 0,
        thr = m.thresholdSec ?? 10
      return (
        `<div class="viz-row">` +
        box('宽高比曲线', spark(sample.map((f) => f.aspectRatio), { thresholds: [{ v: 1.8, label: '低姿 1.8', tone: 'amber' }], min: 0, tone: m.excluded ? 'green' : 'red', marker: frame != null && frames.length <= 90 ? frame : null }) + `<div class="axis"><span>${esc(frameLabel(frames[0], '#03'))}</span><span>T 0</span></div>`) +
        box(
          '持续低姿 / 超过阈值才提示',
          `<div class="big-num tone-${low > thr ? 'red' : 'green'}"><b class="num">${low}</b><span>秒 / ${thr} 秒</span></div>${meter(Math.min(1, low / (thr * 2)), low > thr ? 'red' : 'green')}<div class="kv-line"><span>姿态</span><b>${esc(ENUM.postureType[m.postureType] || '—')}</b><span>排除样例</span><b>${m.excluded ? '是' : '否'}</b></div>`,
        ) +
        `</div>`
      )
    }
    case '#04': {
      const en = frames.map((f) => f.motionEnergy)
      const cells = frames
        .map(
          (f, i) =>
            `<button type="button" class="fcell${i === (frame ?? 5) ? ' is-cur' : ''}${i === (m.keyFrame ?? 5) ? ' is-key' : ''}" data-frame="${i}"><span class="fcell-bar">${vmeter(f.motionEnergy / Math.max(...en, 0.01), i === (m.keyFrame ?? 5) ? 'red' : 'sky')}</span><span class="fcell-t num">${f.offsetSec > 0 ? '+' : ''}${f.offsetSec}</span></button>`,
        )
        .join('')
      return (
        box(`11 帧胶片 · 关键帧 ${m.keyFrame ?? 5}`, `<div class="fstrip">${cells}</div>`, `<span class="viz-k">对向度 <b class="num">${fix(m.opposition)}</b> · 强度 <b class="num">${fix(m.intensity)}</b> · ${m.participants ?? '—'} 人</span>`)
      )
    }
    case '#05': {
      const pc = frames.map((f) => f.peopleCount)
      return (
        `<div class="viz-row">` +
        box('13 帧人数（每 30 s）', bars(pc, { marker: frame, tone: m.whitelistHit ? 'green' : 'amber' }) + `<div class="axis"><span>−6 min</span><span>−3 min</span><span>现在</span></div>`, `<span class="viz-k">增量 <b class="num">${m.increase ?? '—'}</b></span>`) +
        box('凝聚度曲线', spark(frames.map((f) => f.cohesion), { min: 0, max: 1, thresholds: [{ v: 0.8, label: '0.80', tone: 'amber' }], marker: frame, tone: 'sky' }), `<span class="viz-k">滞留 <b class="num">${m.dwellSec ?? 0}</b> s · ${m.whitelistHit ? '白名单排除' : esc(ENUM.zone[m.zone] || '')}</span>`) +
        `</div>`
      )
    }
    case '#06': {
      const c = m.crop || { x: 0.41, y: 0.46, w: 0.23, h: 0.2 }
      const vb = [c.x * 1280 - 20, c.y * 720 - 20, c.w * 1280 + 40, c.h * 720 + 40].map((v) => v.toFixed(0)).join(' ')
      const feat = [
        ['反光度', m.reflectivity],
        ['边缘锐度', m.edge],
        ['尖端特征', m.tip],
        ['长宽比合规', m.aspectRatio > 6 && m.aspectRatio < 15 ? 1 : 0.2],
      ]
      return (
        `<div class="viz-row">` +
        box('局部放大', src ? `<svg class="crop" viewBox="${vb}" aria-label="检测区域局部放大"><image ${src.startsWith('data:') ? 'href' : window.DutyNet.attr('href')}="${esc(src)}" width="1280" height="720"/></svg>` : '<div class="empty-mini">暂无画面</div>', `<span class="viz-k">${esc(ENUM.itemType[m.itemType] || '')}</span>`) +
        box('外形与反光评分', feat.map(([k, v]) => `<div class="feat"><span>${k}</span>${meter(v, v >= 0.7 ? 'red' : 'sky')}<b class="num">${fix(v)}</b></div>`).join('') + `<div class="kv-line"><span>长宽比</span><b class="num">${fix(m.aspectRatio, 1)}</b><span>排除样例</span><b>${m.excluded ? '是' : '否'}</b></div>`) +
        `</div>`
      )
    }
    case '#07': {
      const tr = m.trajectory || []
      const list = tr
        .map(
          (t, i) =>
            `<li class="${t.continuous === false ? 'is-broken' : ''}"><span class="n num">${i + 1}</span><b>${esc(t.pointName || t.pointId)}</b><span class="mono">${esc(showId(t.camera))}</span><time class="num">${hms(t.timestamp)}</time><span class="num">${i ? dur(t.elapsedSec) : '起点'}</span></li>`,
        )
        .join('')
      return (
        `<div class="viz-row">` +
        box('跨镜轨迹', `<svg class="smap smap-mini" viewBox="0 0 840 520" data-traj="1" aria-label="跨镜轨迹"></svg>`, `<span class="viz-k">${m.cameraCount ?? tr.length} 镜 · ${m.continuous ? '连续' : '存在断点'}</span>`) +
        box('节点', `<ol class="tlist">${list || '<li>无命中节点</li>'}</ol>`, `<span class="viz-k">${Math.round(m.distanceM || 0)} m · ${fix(m.avgSpeedMps)} m/s</span>`) +
        `</div>`
      )
    }
    case '#08': {
      const c = S.state?.config?.module08 || {}
      const g = m.gate || 'off'
      const stay = m.durationSec ?? 0,
        need = m.minStaySec ?? c.minStaySec ?? 30
      return (
        `<div class="viz-row">` +
        box(
          '时段门控',
          `<div class="gate-state gate-${g}">${ic('power')}<div><b>${esc(ENUM.gate[g] || g)}</b><small class="num">抓拍 ${esc(m.captureTime || '—')} · 窗口 ${esc(c.start || '—')}–${esc(c.end || '—')}</small></div></div>`,
        ) +
        box('停留时长 / 最短停留', `<div class="big-num tone-${g === 'on' && m.caseType === 'full_mask_stay' && stay >= need ? 'amber' : 'muted'}"><b class="num">${stay}</b><span>秒 / ${need} 秒</span></div>${meter(Math.min(1, stay / (need * 2)), g === 'on' && m.caseType === 'full_mask_stay' && stay >= need ? 'amber' : 'sky')}<div class="kv-line"><span>场景</span><b>${esc(ENUM.caseType[m.caseType] || '—')}</b><span>排除</span><b>${m.excluded ? '是' : '否'}</b></div>`) +
        `</div>`
      )
    }
    case '#09': {
      const res = (m.rankedResults || []).slice(0, compact ? 4 : 6)
      return (
        box('解析条件', filterTags(m.parsedFilters)) +
        box(
          `命中 ${m.total ?? res.length} 条`,
          res.length
            ? `<div class="mini-grid">${res.map((r) => `<figure class="mini-shot"><img ${window.DutyNet.attr()}="${esc(url(r.shotUrl))}" alt="${esc(showId(r.id))}" loading="lazy" decoding="async"><figcaption><span class="mono">${esc(showId(r.id))}</span><b class="num">${fix(r.score)}</b></figcaption></figure>`).join('')}</div>`
            : '<div class="empty-mini">无命中片段</div>',
        )
      )
    }
  }
  return ''
}
export function afterViz(root, rec) {
  const el = root.querySelector('svg[data-traj]')
  if (!el || !S.state) return
  const mp = mountMap(el, { id: 'mini' + Math.random().toString(36).slice(2, 7), compact: true })
  const ids = new Set((rec.metrics?.trajectory || []).map((t) => t.pointId))
  mp.points(S.state.points, { risk: (id) => ({ tone: ids.has(id) ? 'sky' : 'idle', pending: 0 }) })
  mp.trajectory(rec.metrics?.trajectory || [], { labels: false })
}

export function filterTags(f) {
  if (!f) return '<div class="empty-mini">—</div>'
  const tags = []
  if (f.from || f.to) tags.push(['时段', f.from && f.to ? f.from + ' – ' + f.to : f.from ? f.from + ' 以后' : f.to + ' 以前'])
  if (f.camera) tags.push(['摄像头', showId(f.camera)])
  if (f.pointId) tags.push(['点位', showId(f.pointId)])
  if (f.upper || f.garment) tags.push(['上装', (f.upper || '') + (f.garment || '上衣')])
  if (f.lower || f.bottom) tags.push(['下装', (f.lower || '') + (f.bottom || '')])
  for (const it of f.items || []) tags.push(['物品', (it.color || '') + it.kind])
  if (f.count) tags.push(['人数', f.count + ' 人'])
  tags.push(...extraConditions(f))
  if (f.palette) tags.push(['色系', f.palette + '色系'])
  if (f.review) tags.push(['复核', visibleMetric(f.review)])
  if (!tags.length) return '<div class="empty-mini">未解析出外观条件</div>'
  return `<div class="chips">${tags.map(([k, v]) => `<span class="ftag"><span>${esc(k)}</span><b>${esc(v)}</b></span>`).join('')}</div>`
}

// 帧指标数组
export function frameValues(rec) {
  const fm = frameMetric(rec.module)
  return (rec.timelineFrames || []).map((f) => Number(f[fm.key] ?? f.score ?? 0))
}
export { frameMetric, frameLabel, hm }
