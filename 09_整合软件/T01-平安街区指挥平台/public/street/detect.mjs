// All inputs stay inside this worker. Keep one inference in flight, dropping intervening frames.
import { loadGraphModel, ready, tensor4d, dispose } from './runtime.mjs'
import { INPUT_SIZE, selectBoxes, mergeTiles } from './measure.mjs'

async function start() {
  const response = await fetch(new URL('./detector.json', import.meta.url))
  if (!response.ok) throw Error('weights')
  const { modelTopology, weightSpecs, weights, inputSize = INPUT_SIZE } = await response.json()
  const weightData = Uint8Array.from(atob(weights), x => x.charCodeAt(0)).buffer
  await ready()
  const model = await loadGraphModel({ load: async () => ({ modelTopology, weightSpecs, weightData }) })
  const size = inputSize
  const rgb = new Float32Array(size * size * 3)

  // Warm up shaders once so the first visible frame renders without compilation stall.
  {
    const zero = tensor4d(rgb, [1, size, size, 3], 'float32')
    const out = model.execute(zero, ['scores', 'boxes'])
    dispose(out)
    zero.dispose()
  }

  async function infer(pixels, lb) {
    let batch, out
    try {
      const inv = 1 / 255
      for (let i = 0, j = 0; i < pixels.length; i += 4) {
        rgb[j++] = pixels[i] * inv
        rgb[j++] = pixels[i + 1] * inv
        rgb[j++] = pixels[i + 2] * inv
      }
      batch = tensor4d(rgb, [1, size, size, 3], 'float32')
      out = model.execute(batch, ['scores', 'boxes'])
      const [scoresT, boxesT] = Array.isArray(out) ? out : [out]
      const [scores, coords] = await Promise.all([scoresT.data(), boxesT.data()])
      return selectBoxes(scores, coords, lb)
    } finally {
      if (out) dispose(out)
      batch?.dispose()
    }
  }

  self.onmessage = async ({ data: { inputs, tiles, letterboxes, id } }) => {
    try {
      const started = performance.now()
      const results = []
      for (let i = 0; i < inputs.length; i++) {
        results.push(await infer(inputs[i], letterboxes[i]))
      }
      self.postMessage({ id, boxes: mergeTiles(results, tiles), elapsedMs: Math.round(performance.now() - started) })
    } catch (e) {
      console.warn('图像分析失败', e.message)
      self.postMessage({ id, failed: true })
    }
  }
  self.postMessage({ ready: true, inputSize: size })
}
start().catch(e => { console.warn('检测器加载失败', e.message); self.postMessage({ failed: true }) })
