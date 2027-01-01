import { desktopTurbo, desktopText, stopDesktop } from './desktop'
import { separate } from './lecturer'
import { lectureAudio } from './enhance'
import type { Prefs } from './storage'
let worker: Worker | undefined,
  variant = '',
  index = 0
let pending:
  | {
      id: number
      resolve: (v: string) => void
      reject: (e: Error) => void
      progress: (s: string) => void
    }
  | undefined
export function cancel() {
  stopDesktop()
  worker?.terminate()
  worker = undefined
  pending?.reject(Error('Cancelled'))
  pending = undefined
}
export function recognize(
  model: string,
  audio: Float32Array | null,
  progress: (s: string) => void,
  terms = '',
) {
  if (worker && model !== variant) cancel()
  if (desktopTurbo && model === 'turbo')
    return audio ? desktopText(audio, terms) : Promise.resolve('')
  if (!worker) {
    variant = model
    worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onerror = (e) => {
      pending?.reject(Error(e.message || 'Worker unavailable'))
      pending = undefined
      cancel()
    }
    worker.onmessage = ({ data }) => {
      if (!pending || pending.id !== data.id) return
      if (data.mb !== undefined) {
        pending.progress('Loading Whisper · ' + data.mb + ' MB')
        return
      }
      const p = pending
      pending = undefined
      if (data.error) {
        console.warn(data.error)
        p.reject(Error(data.error))
        cancel()
      } else p.resolve(data.text)
    }
  }
  return new Promise<string>((resolve, reject) => {
    if (pending) {
      reject(Error('Busy'))
      return
    }
    const id = ++index
    pending = { id, resolve, reject, progress }
    worker!.postMessage({ id, model, audio, terms })
  })
}
export function rms(a: Float32Array) {
  let sum = 0
  for (const x of a) sum += x * x
  return Math.sqrt(sum / Math.max(a.length, 1))
}
export function speech(a: Float32Array, focus = false) {
  let voiced = 0,
    peak = 0
  for (let i = 0; i < a.length; i += 480) {
    const v = rms(a.subarray(i, i + 480))
    if (v > 0.004) voiced++
    peak = Math.max(peak, v)
  }
  return voiced >= 5 && peak > (focus ? 0.023 : 0.006)
}
// Cut near quiet frames so that most chunk boundaries fall between words.
export function splitAt(a: Float32Array, limit: number) {
  if (a.length <= limit) return a.length
  let best = Infinity,
    cut = limit
  for (let i = limit - 48000; i < limit; i += 800) {
    const energy = rms(a.subarray(i - 400, i + 400))
    if (energy <= best) {
      best = energy
      cut = i
    }
  }
  return cut
}
export async function decode(blob: Blob, p?: Prefs) {
  const context = new OfflineAudioContext(1, 1, 16000)
  const data = await context.decodeAudioData(await blob.arrayBuffer())
  const output = new OfflineAudioContext(1, data.length, 16000)
  const src = output.createBufferSource()
  src.buffer = data
  let node: AudioNode = src
  if (p && !p.lecture && p.noise !== 'Off') {
    const f = output.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.value = p.noise === 'Strong' ? 130 : 80
    node.connect(f)
    node = f
    if (p.noise === 'Strong') {
      const low = output.createBiquadFilter()
      low.frequency.value = 5200
      node.connect(low)
      node = low
    }
  }
  node.connect(output.destination)
  src.start()
  const samples = (await output.startRendering()).getChannelData(0)
  if (p?.focus && !p.lecture) {
    for (let i = 0; i < samples.length; i += 1600) {
      const frame = samples.subarray(i, i + 1600)
      if (rms(frame) < 0.012)
        for (let j = 0; j < frame.length; j++) frame[j] *= 0.2
    }
  }
  return samples
}
export function peaks(a: Float32Array) {
  return Array.from({ length: 48 }, (_, i) =>
    rms(a.subarray((i * a.length) / 48, ((i + 1) * a.length) / 48)),
  )
}
export class Live {
  audio = new Float32Array(0)
  busy = false
  closed = false
  failed = false
  last = 0
  quiet = 0
  confirmed = ''
  draft = ''
  fallback = false
  get turbo() {
    return desktopTurbo && this.prefs.model === 'turbo'
  }
  // The native separator and recognizer can process consecutive sections
  // concurrently. Preserve order and bound all pending work, including stop.
  private recognition: Promise<void> = Promise.resolve()
  private queued = 0
  private sections = 0
  private queueTurbo(audio: Float32Array) {
    this.queued += audio.length
    this.sections++
    this.show(this.confirmed, '', 'Turbo · transcribing this section…')
    this.recognition = this.recognition
      .then(async () => {
        if (this.failed) return
        const result = await recognize(
          'turbo',
          audio,
          () => {},
          this.prefs.lecture ? this.prefs.terms : '',
        )
        if (this.failed) return
        this.confirmed = (this.confirmed + ' ' + result).trim()
        this.show(
          this.confirmed,
          '',
          this.targeted
            ? 'Turbo live · Lecturer focus on'
            : 'Turbo live · listening for the next section',
        )
      })
      .catch(() => {
        this.failed = true
        this.show(
          this.confirmed,
          '',
          'Turbo stopped. Keep the launcher open. Audio is still recording.',
        )
      })
      .finally(() => {
        this.queued -= audio.length
      })
  }
  constructor(
    public prefs: Prefs,
    public show: (text: string, draft: string, status: string) => void,
    public targeted = false,
  ) {}
  push(frame: Float32Array) {
    if (this.closed || this.failed) return
    if (this.audio.length + this.queued > 16000 * 60) {
      this.failed = true
      this.show(
        this.confirmed,
        '',
        'Live audio fell behind. Transcribe the saved audio after stopping.',
      )
      return
    }
    const a = new Float32Array(this.audio.length + frame.length)
    a.set(this.audio)
    a.set(frame, this.audio.length)
    this.audio = a
    this.quiet = rms(frame) < 0.004 ? this.quiet + frame.length : 0
    void this.run()
  }
  async run() {
    if (this.busy || this.failed) return
    const a = this.audio
    // Whisper pads even very short input to 30 seconds. Avoid decoding
    // every pause or incomplete draft. Grow the window if the CPU is busy.
    const limit =
      16000 *
      (this.turbo
        ? this.queued
          ? 24
          : this.sections
            ? 18
            : 8
        : this.targeted
          ? 8
          : this.prefs.lecture
            ? 14
            : 10)
    const commit =
      this.closed ||
      a.length >= limit ||
      (this.quiet > (this.prefs.lecture ? 12000 : 7500) &&
        a.length > (this.turbo ? limit - 48000 : 16000))
    if ((this.targeted || this.turbo) && !commit) return
    if (
      !a.length ||
      (!commit && a.length - this.last < (this.prefs.lecture ? 48000 : 32000))
    )
      return
    const end = splitAt(a, limit),
      clip = a.slice(0, end)
    if (commit) {
      this.audio = a.slice(end)
      this.last = 0
      this.quiet = 0
    } else this.last = end
    if (!this.prefs.lecture && !speech(clip, this.prefs.focus)) {
      if (commit) {
        this.draft = ''
        this.show(this.confirmed, '', 'Listening…')
      }
      return
    }
    this.busy = true
    try {
      let audio: Float32Array = clip
      if (this.prefs.lecture) {
        if (this.targeted) {
          this.show(this.confirmed, '', 'Focusing on the lecturer…')
          audio = await separate(clip)
        } else if (this.prefs.noise !== 'Off' && !this.fallback)
          try {
            audio = await lectureAudio(clip, this.prefs.noise === 'Strong')
          } catch {
            this.fallback = true
          }
        if (!speech(audio)) {
          this.draft = ''
          this.show(this.confirmed, '', 'Listening…')
          return
        }
      }
      if (this.failed) return
      if (this.turbo) {
        this.queueTurbo(audio)
        return
      }
      const result = await recognize(
        this.prefs.model,
        audio,
        (s) => this.show(this.confirmed, this.draft, s),
        this.prefs.lecture ? this.prefs.terms : '',
      )
      if (commit) {
        this.confirmed = (this.confirmed + ' ' + result).trim()
        this.draft = ''
      } else this.draft = result
      if (!this.failed)
        this.show(
          this.confirmed,
          this.draft,
          this.targeted
            ? 'Lecturer focus on · processing in sections'
            : this.fallback
              ? 'Noise filter unavailable · using original audio'
              : this.prefs.lecture && this.prefs.noise !== 'Off'
                ? 'Lecture mode active'
                : 'Listening…',
        )
    } catch {
      this.failed = true
      this.show(
        this.confirmed,
        '',
        this.targeted
          ? 'Lecturer focus interrupted. Audio is still recording. Retry from the saved recording.'
          : 'Live transcription unavailable. Audio is still recording.',
      )
    } finally {
      this.busy = false
      if (!this.failed) void this.run()
    }
  }
  async finish() {
    this.closed = true
    while (!this.failed && (this.audio.length || this.busy)) {
      await this.run()
      if (this.busy) await new Promise((r) => setTimeout(r, 90))
    }
    if (!this.failed) await this.recognition
    return this.confirmed
  }
}
