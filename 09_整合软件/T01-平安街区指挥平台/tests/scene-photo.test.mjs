import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../lib/core.mjs'
import { renderShotSvg } from '../lib/shot-svg.mjs'

function inspect(row, frame) {
  const svg = renderShotSvg(row, frame)
  const meta = JSON.parse(svg.match(/<metadata>(.*?)<\/metadata>/)[1])
  assert.equal(meta.syntheticOnly, true)
  assert.match(svg, /AI 合成演练/)
  assert.match(svg, /data:image\/jpeg;base64,\/9j/)
  assert.doesNotMatch(svg, /(?:href|src)="https?:/)
  return meta.AIGC.ProduceID + '-' + meta.AIGC.Panel
}

test('18 条告警和 48 个跨镜候选全部有 AI 场景，同组逐镜不重复', () => {
  for (const list of [seed.alerts, seed.captures]) {
    assert.equal(new Set(list.map(row => inspect(row))).size, list.length)
  }
  for (const a of seed.alerts.filter(a => ['#07','#09'].includes(a.module))) {
    a.timelineFrames.forEach((frame,i) => {
      const cap = seed.captures.find(c => c.id === frame.id)
      assert.equal(inspect(a,i),inspect(cap))
    })
  }
})
test('江汉关倒地分阶段，时间、动作和低姿秒数随回放更新', () => {
  const a = seed.alerts.find(a => a.id.endsWith('-003'))
  assert.equal(new Set(a.timelineFrames.map((_,i)=>inspect(a,i))).size, 5)
  assert.match(renderShotSvg(a,0),/10:10:46/)
  assert.doesNotMatch(renderShotSvg(a,0),/低姿 14 秒/)
  assert.match(renderShotSvg(a,14),/低姿 14 秒/)
  assert.equal(inspect(a),inspect(a,14))
})
