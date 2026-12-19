// All inputs stay inside this worker. Keep one inference in flight, dropping intervening frames.
import { loadGraphModel, ready, tensor4d, dispose } from './runtime.mjs'
import { selectBoxes, mergeTiles } from './measure.mjs'
async function start() {
  const response = await fetch(new URL('./detector.json', import.meta.url))
  if (!response.ok) throw Error('weights')
  const {modelTopology, weightSpecs, weights} = await response.json()
  const weightData = Uint8Array.from(atob(weights), x => x.charCodeAt(0)).buffer
  await ready()
  const model = await loadGraphModel({load: async () => ({modelTopology,weightSpecs,weightData})})
  async function infer(pixels) {
    let batch, out
    try {
      const rgb = new Int32Array(300*300*3)
      for (let i=0,j=0;i<pixels.length;i+=4) {
        rgb[j++]=pixels[i]; rgb[j++]=pixels[i+1]; rgb[j++]=pixels[i+2]
      }
      batch = tensor4d(rgb, [1,300,300,3], 'int32')
      out = await model.executeAsync(batch)
      const scores = out.find(t=>t.shape.at(-1)===90)
      const bounds = out.find(t=>t.shape.at(-1)===4)
      return selectBoxes(await scores.data(), await bounds.data())
    } finally {
      if (out) dispose(out)
      batch?.dispose()
    }
  }
  self.onmessage = async ({data:{inputs,tiles,id}}) => {
    try {
      const results=[]
      for (const pixels of inputs) results.push(await infer(pixels))
      self.postMessage({id,boxes:mergeTiles(results,tiles)})
    } catch (e) {
      console.warn('图像分析失败', e.message)
      self.postMessage({id,failed:true})
    }
  }
  self.postMessage({ready:true})
}
start().catch(e=>{console.warn('检测器加载失败',e.message);self.postMessage({failed:true})})
