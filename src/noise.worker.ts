import { loadGtcrnModule } from '@sapphi-red/gtcrn-wasm'
import wasm from '@sapphi-red/gtcrn-wasm/gtcrn.wasm?url'
import { cleanSpeech } from './noise'
const runtime = fetch(wasm)
  .then((r) => r.arrayBuffer())
  .then((wasmBinary) => loadGtcrnModule({ wasmBinary }))
self.onmessage = async ({ data: { audio, id } }) => {
  try {
    const output = cleanSpeech(await runtime, audio)
    self.postMessage({ id, output }, { transfer: [output.buffer] })
  } catch {
    self.postMessage({ id, error: true })
  }
}
