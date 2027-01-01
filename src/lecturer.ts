import { lecturerWeights } from './offline'
import { desktopFocus, desktopTurbo } from './desktop'
let nativeReference: Float32Array | undefined,
  nativeRequest: AbortController | undefined
let worker: Worker | undefined,
  seq = 0,
  ready = false
type Result = { audio: Float32Array; active: number }
let pending:
  | {
      id: number
      resolve: (r: Result) => void
      reject: (e: Error) => void
      tick?: (v: number) => void
    }
  | undefined
export function forgetLecturer() {
  nativeRequest?.abort()
  nativeReference?.fill(0)
  nativeReference = undefined
  worker?.terminate()
  worker = undefined
  ready = false
  const p = pending
  pending = undefined
  p?.reject(Error('Cancelled'))
}
function send(data: object, tick?: (v: number) => void) {
  return new Promise<Result>((resolve, reject) => {
    if (pending || !worker)
      return reject(
        Error('Voice filter unavailable. Select the lecturer again.'),
      )
    const id = ++seq
    pending = { id, resolve, reject, tick }
    worker.postMessage({ id, ...data })
  })
}
export async function enrollLecturer(
  reference: Float32Array,
  signal: AbortSignal,
) {
  forgetLecturer()
  if (desktopTurbo) {
    signal.throwIfAborted()
    if (reference.length < 32000)
      throw Error('Choose at least two seconds of clear speech.')
    nativeReference = reference.slice(0, 80000)
    return
  }
  const weights = await lecturerWeights()
  signal.throwIfAborted()
  const w = (worker = new Worker(
    new URL('./lecturer.worker.ts', import.meta.url),
    { type: 'module' },
  ))
  w.onmessage = ({ data }) => {
    const p = pending
    if (!p || p.id !== data.id) return
    if (data.progress !== undefined) {
      p.tick?.(data.progress)
      return
    }
    pending = undefined
    if (data.error) {
      console.warn(data.error)
      p.reject(
        Error(
          'Could not process the voice on this device. Try another sample.',
        ),
      )
    } else p.resolve(data)
  }
  w.onerror = () => {
    if (worker === w) forgetLecturer()
  }
  const abort = () => {
    if (worker === w) forgetLecturer()
  }
  signal.addEventListener('abort', abort)
  try {
    await send({ weights, reference })
    signal.throwIfAborted()
    ready = true
  } catch (e) {
    abort()
    throw e
  } finally {
    signal.removeEventListener('abort', abort)
  }
}
export async function separate(
  audio: Float32Array,
  progress?: (v: number) => void,
) {
  if (nativeReference) {
    if (nativeRequest) throw Error('Voice filter busy.')
    const ctrl = (nativeRequest = new AbortController())
    const timeout = setTimeout(() => ctrl.abort(), 90000)
    try {
      const audioOut = await desktopFocus(nativeReference, audio, ctrl.signal)
      progress?.(1)
      return audioOut
    } finally {
      clearTimeout(timeout)
      nativeRequest = undefined
    }
  }
  if (!ready) throw Error('Choose the lecturer again.')
  const out = await send({ audio }, progress)
  // Skip a section only if the separator reports essentially no target speech.
  return out.active < 8 ? new Float32Array(audio.length) : out.audio
}
