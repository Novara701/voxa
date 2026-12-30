let current: Worker | undefined
let rejectActive: ((err: Error) => void) | undefined
export function cancelMatch() {
  current?.terminate()
  current = undefined
  rejectActive?.(Error('Cancelled'))
  rejectActive = undefined
}
export function match(
  audio: Float32Array | null,
  reference: Float32Array | null,
  show: (s: string) => void,
  progress: (p: number) => void,
) {
  return new Promise<number[][]>((resolve, reject) => {
    const w = (current = new Worker(
      new URL('./speaker.worker.ts', import.meta.url),
      { type: 'module' },
    ))
    rejectActive = reject
    w.onmessage = ({ data }) => {
      if (data.status) {
        show(data.status)
        progress(data.percent || 0)
        return
      }
      if (data.error) {
        console.warn(data.error)
        reject(Error('speaker'))
      } else resolve(data.matches)
      rejectActive = undefined
      cancelMatch()
    }
    w.onerror = () => {
      reject(Error('speaker'))
      cancelMatch()
    }
    w.postMessage({ audio, reference })
  })
}

export async function hasSpeakerFiles() {
  if (!('caches' in window)) return false
  const cache = await caches.open('transformers-cache')
  const urls = new Set((await cache.keys()).map((r) => r.url))
  return [
    'config.json',
    'preprocessor_config.json',
    'onnx/model_quantized.onnx',
  ].every((path) =>
    urls.has(
      'https://huggingface.co/Xenova/wavlm-base-plus-sv/resolve/main/' + path,
    ),
  )
}
