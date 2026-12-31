import { speechSource } from './speechModels'
import { coursePrompt } from './terms'
import { env, pipeline } from '@huggingface/transformers'
env.allowLocalModels = true
env.allowRemoteModels = false
env.useBrowserCache = true
const wasm = env.backends.onnx.wasm!
wasm.numThreads = 1
wasm.proxy = false
wasm.wasmPaths = {
  wasm: new URL(
    '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm',
    import.meta.url,
  ).href,
}
let recognizer: any
self.onmessage = async ({ data: { audio, model, id, terms } }) => {
  try {
    const turbo = model === 'turbo'
    if (!recognizer) {
      const { repo, revision } = speechSource(model)
      // All speech files are imported or downloaded and checked in Offline setup.
      // Let Transformers.js read the browser cache without fetching missing weights.
      const progress = new Map<string, number>()
      recognizer = await (pipeline as any)(
        'automatic-speech-recognition',
        repo,
        {
          revision,
          device: 'wasm',
          dtype: 'q8',
          progress_callback: (p: any) => {
            if (p.status === 'progress') {
              progress.set(p.file, p.loaded)
              self.postMessage({
                id,
                mb: Math.round(
                  [...progress.values()].reduce((x, y) => x + y, 0) / 1e6,
                ),
              })
            }
          },
        },
      )
    }
    if (!audio) {
      self.postMessage({ id, text: '' })
      return
    }
    const options = {
      ...(turbo ? { language: 'english', task: 'transcribe' } : {}),
      return_timestamps: false,
      do_sample: false,
      num_beams: 1,
      max_new_tokens: Math.min(220, Math.ceil((audio.length / 16000) * 8) + 10),
    }
    const prefix = terms?.trim()
      ? coursePrompt(recognizer.tokenizer, terms, turbo)
      : null
    let text: string
    if (prefix) {
      const { input_features } = await recognizer.processor(audio)
      const result = await recognizer.model.generate({
        inputs: input_features,
        decoder_input_ids: prefix,
        ...options,
      })
      // Only decode new words. Exclude all supplied vocabulary from the result.
      const tokens = result[0].tolist().slice(prefix.length)
      text = recognizer.tokenizer
        .decode(tokens, { skip_special_tokens: true })
        .trim()
    } else text = (await recognizer(audio, options)).text.trim()
    self.postMessage({
      id,
      text: /(.{9,}?)\1{2,}/i.test(text) ? '[unclear]' : text,
    })
  } catch (err) {
    self.postMessage({ id, error: String(err) })
  }
}
