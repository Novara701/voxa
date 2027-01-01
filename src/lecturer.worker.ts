import * as ort from 'onnxruntime-web'
import { createLecturer } from './lecturerCore'
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = {
  wasm: new URL(
    '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm',
    import.meta.url,
  ).href,
}
const filter = createLecturer(ort)
self.onmessage = async ({ data: { id, weights, reference, audio } }) => {
  try {
    if (weights) {
      const options = { executionProviders: ['wasm'], enableCpuMemArena: true }
      await filter.load(
        weights.map((w: ArrayBuffer) => new Uint8Array(w)),
        options,
      )
    }
    if (reference) await filter.enroll(reference)
    if (audio) {
      const result = await filter.isolate(audio, (progress) =>
        self.postMessage({ id, progress }),
      )
      self.postMessage({ id, ...result }, { transfer: [result.audio.buffer] })
    } else self.postMessage({ id, ok: true })
  } catch (err) {
    self.postMessage({ id, error: String(err) })
  }
}
