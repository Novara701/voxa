let next = 0,
  worker: Worker | undefined
const requests = new Map<
  number,
  { done: (v: Float32Array) => void; fail: (e: Error) => void }
>()
export async function enhance(audio: Float32Array) {
  if (!worker) {
    worker = new Worker(new URL('./noise.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = ({ data }) => {
      const request = requests.get(data.id)
      if (data.error) request?.fail(Error('noise'))
      else request?.done(data.output)
      requests.delete(data.id)
    }
    worker.onerror = () => {
      for (const r of requests.values()) r.fail(Error('noise'))
      requests.clear()
      worker?.terminate()
      worker = undefined
    }
  }
  return new Promise<Float32Array>((done, fail) => {
    const id = ++next
    requests.set(id, { done, fail })
    worker!.postMessage({ audio, id })
  })
}
// Keep one second of history for a stable noise estimate across minute boundaries.
export async function cleanTrack(
  a: Float32Array,
  onProgress?: (n: number) => void,
  stopped = () => false,
) {
  const blocks: Blob[] = []
  const stride = 16000 * 60
  for (let i = 0; i < a.length; i += stride) {
    if (stopped()) throw Error('Cancelled')
    const start = Math.max(0, i - 16000)
    const samples = await enhance(a.subarray(start, i + stride))
    const pcm = new Int16Array(samples.length - (i - start))
    for (let j = 0; j < pcm.length; j++)
      pcm[j] = Math.max(-1, Math.min(1, samples[j + i - start])) * 32767
    blocks.push(new Blob([pcm.buffer]))
    onProgress?.(Math.min(100, Math.floor((100 * (i + stride)) / a.length)))
  }
  return waveBlob(blocks, a.length)
}
export function waveBlob(blocks: Blob[], length: number) {
  const header = new ArrayBuffer(44),
    view = new DataView(header)
  const label = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i))
  }
  label(0, 'RIFF')
  view.setUint32(4, 36 + 2 * length, true)
  label(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  label(36, 'data')
  view.setUint32(40, length * 2, true)
  return new Blob([header, ...blocks], { type: 'audio/wav' })
}

// Look for a persistent noise floor in three frequency ranges. A fan usually
// fills pauses across many successive frames. Intermittent voices often don't.
// This is a routing heuristic, not a detector for a particular speaker.
export function steadyNoise(a: Float32Array) {
  const ranges: number[][] = [[], [], []]
  let low = 0,
    mid = 0
  for (let i = 0; i + 512 <= a.length; i += 512) {
    let x = 0,
      y = 0,
      z = 0
    for (let j = i; j < i + 512; j++) {
      low += 0.11 * (a[j] - low)
      mid += 0.43 * (a[j] - mid)
      x += low * low
      y += (mid - low) ** 2
      z += (a[j] - mid) ** 2
    }
    ranges[0].push(x)
    ranges[1].push(y)
    ranges[2].push(z)
  }
  if (ranges[0].length < 14) return false
  let persistent = 0
  for (const band of ranges) {
    band.sort((a, b) => a - b)
    const p10 = band[Math.floor(band.length * 0.1)],
      p90 = band[Math.floor(band.length * 0.9)]
    if (p10 > 0.0001 && p10 > p90 * 0.052) persistent++
  }
  return persistent >= 2
}
export async function lectureAudio(a: Float32Array, strong = false) {
  return strong || steadyNoise(a) ? enhance(a) : a
}
