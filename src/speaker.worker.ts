import { env, AutoModel, AutoProcessor } from '@huggingface/transformers'
env.allowLocalModels = false
env.useBrowserCache = true
const wasm = env.backends.onnx.wasm!
wasm.numThreads = 1
wasm.wasmPaths = {
  wasm: new URL(
    '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm',
    import.meta.url,
  ).href,
}
const name = 'Xenova/wavlm-base-plus-sv'
self.onmessage = async ({ data: { reference, audio } }) => {
  try {
    const processor = await AutoProcessor.from_pretrained(name)
    const model = await AutoModel.from_pretrained(name, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: (ev: any) => {
        if (ev.status === 'progress')
          self.postMessage({
            percent: ev.total ? Math.round((100 * ev.loaded) / ev.total) : 0,
            status: 'Loading WavLM · ' + Math.round(ev.loaded / 1e6) + ' MB',
          })
      },
    })
    if (!reference) {
      self.postMessage({ matches: [] })
      return
    }
    async function vector(a: Float32Array) {
      const inputs = await processor(a)
      const { embeddings } = await model(inputs)
      const v = embeddings.data as Float32Array
      const length = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0))
      return v.map((x) => x / length)
    }
    const ref = await vector(reference.subarray(0, 128000))
    const matches: number[][] = []
    for (let start = 0; start < audio.length; start += 64000) {
      self.postMessage({
        status: 'Comparing speakers…',
        percent: Math.floor((90 * start) / audio.length),
      })
      const end = Math.min(start + 64000, audio.length)
      const chunk: Float32Array = audio.subarray(
        Math.max(0, Math.min(start, end - 32000)),
        end,
      )
      if (
        chunk.length < 16000 ||
        chunk.reduce((a, b) => a + b * b, 0) / chunk.length < 0.000016
      )
        continue
      const v = await vector(chunk)
      const sim = ref.reduce((a, x, i) => a + x * v[i], 0)
      if (sim >= 0.86) {
        const prior = matches.at(-1)
        if (prior && prior[1] === start && end - prior[0] < 384000)
          prior[1] = end
        else matches.push([start, end])
      }
    }
    self.postMessage({ matches })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
