import { desktopTurbo } from './desktop'
import { useEffect, useRef, useState } from 'react'
import {
  Mic,
  Headphones,
  LoaderCircle,
  CheckCircle2,
  AudioLines,
} from 'lucide-react'
import { capture } from './capture'
import { decode, rms, speech } from './engine'
import { read, type Entry, type Prefs } from './storage'
import { enrollLecturer } from './lecturer'
import type { useOffline } from './OfflinePanel'
import { portable } from './offline'

// Use the same device, gain constraints and capture path as a lecture. Keep
// this short test in memory and close all tracks on every exit path.
async function take(
  prefs: Prefs,
  seconds: number,
  signal: AbortSignal,
  show: (label: string) => void,
) {
  const source = await capture({ ...prefs, lecture: true }, () => {})
  const rec = source.recorder
  try {
    signal.throwIfAborted()
    const pieces: Blob[] = []
    const blob = await new Promise<Blob>((resolve, reject) => {
      let elapsed = 0
      show('Listening · ' + seconds + 's')
      const timer = setInterval(() => {
        elapsed++
        if (elapsed >= seconds) {
          clearInterval(timer)
          if (rec.state !== 'inactive') rec.stop()
        } else show('Listening · ' + (seconds - elapsed) + 's')
      }, 1000)
      const done = () => {
        clearInterval(timer)
        signal.removeEventListener('abort', abort)
      }
      const abort = () => {
        done()
        if (rec.state !== 'inactive') rec.stop()
        reject(Error('Cancelled'))
      }
      signal.addEventListener('abort', abort)
      rec.ondataavailable = (e) => {
        if (e.data.size) pieces.push(e.data)
      }
      rec.onerror = () => {
        done()
        reject(Error('Microphone interrupted. Try again.'))
      }
      rec.onstop = () => {
        done()
        resolve(new Blob(pieces, { type: rec.mimeType }))
      }
      try {
        rec.start()
      } catch (e) {
        done()
        reject(e)
      }
    })
    return await decode(blob)
  } finally {
    source.close()
  }
}
type Props = {
  prefs: Prefs
  items: Entry[]
  offline: ReturnType<typeof useOffline>
  active: string
  onReady: (name: string) => void
  clear: () => void
  setup: () => void
}
export function LecturerPanel({
  prefs,
  items,
  offline,
  active,
  onReady,
  clear,
  setup,
}: Props) {
  const [room, setRoom] = useState<number>(),
    [voice, setVoice] = useState<Float32Array>()
  const [label, setLabel] = useState(''),
    [choice, setChoice] = useState(''),
    [issue, setIssue] = useState(''),
    [busy, setBusy] = useState('')
  const ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  const locked = !!busy || offline.busy
  async function perform(task: (s: AbortSignal) => Promise<void>) {
    if (locked || ctrl.current) return
    const c = (ctrl.current = new AbortController())
    setIssue('')
    setBusy('Preparing…')
    try {
      await task(c.signal)
    } catch (e: any) {
      if (!c.signal.aborted)
        setIssue(
          e?.name === 'NotAllowedError'
            ? 'Allow microphone access or choose a recording.'
            : e.message || 'Try again with a clear sample.',
        )
    } finally {
      if (ctrl.current === c) {
        ctrl.current = null
        setBusy('')
      }
    }
  }
  function accept(audio: Float32Array, name: string) {
    const clip = audio.slice(0, 80000)
    if (clip.length < 32000 || !speech(clip) || rms(clip) < 0.004)
      throw Error(
        'Too short or quiet. Try 5 seconds of clear speech close to the microphone.',
      )
    setVoice(clip)
    setLabel(name)
  }
  const measured = voice && label === 'Microphone sample' && room !== undefined
  const db = measured
    ? Math.round(
        10 *
          Math.log10(
            Math.max(0.1, (rms(voice) / Math.max(0.00001, room)) ** 2 - 1),
          ),
      )
    : null
  if (active)
    return (
      <div className="voiceSetup">
        <div className="checkRow ok">
          <CheckCircle2 />
          <div>
            <strong>Lecturer focus is on</strong>
            <small>{active} · Voice profile held in memory for this tab.</small>
          </div>
        </div>
        <p>
          Voxa uses this voice for live and saved lecture transcription. The
          original audio is kept. For another class, clear this voice first.
        </p>
        <button className="outline" onClick={clear}>
          Forget voice and turn off
        </button>
      </div>
    )
  return (
    <div className="voiceSetup">
      <p>
        Use a short sample of the lecturer speaking alone, with their
        permission. The voice profile stays in this tab until you clear it or
        reload.
      </p>
      <div className="soundcheck">
        <strong>Check microphone placement</strong>
        <small>
          Set the device near the lecturer. Measure the room while the lecturer
          is silent, then sample their speech from the same spot. Aim for about
          +15 dB. If the reading is lower, move closer and repeat both steps.
        </small>
        <div className="voiceBtns">
          <button
            className="outline"
            disabled={locked}
            onClick={() =>
              perform(async (signal) => {
                const a = await take(prefs, 3, signal, setBusy)
                signal.throwIfAborted()
                setRoom(rms(a))
                setVoice(undefined)
                setChoice('')
                setLabel('')
              })
            }
          >
            <AudioLines size={16} />
            {room !== undefined ? 'Recheck room' : 'Measure room'} · 3s
          </button>
          <button
            className="outline"
            disabled={locked}
            onClick={() =>
              perform(async (signal) => {
                const a = await take(prefs, 5, signal, setBusy)
                signal.throwIfAborted()
                accept(a, 'Microphone sample')
                setChoice('')
              })
            }
          >
            <Mic size={16} />
            Sample voice · 5s
          </button>
        </div>
        {room !== undefined && db === null && (
          <small role="status">Room measured. Now sample the lecturer.</small>
        )}
        {db !== null && (
          <div
            className={'soundResult ' + (db >= 15 ? 'good' : '')}
            role="status"
          >
            {db >= 15
              ? 'Good level difference'
              : db >= 6
                ? 'Move a little closer'
                : 'The room may drown out the voice'}{' '}
            · {db <= 0 ? 'No clear level advantage' : 'About +' + db + ' dB'}
            <small>
              Rough signal estimate from two samples. Other voices and changing
              noise can affect this reading.
            </small>
          </div>
        )}
      </div>
      <div>
        <label htmlFor="lecturer-reference">
          <strong>Or choose a saved voice sample</strong>
        </label>
        <small>
          Use a separate clip that begins with 2–5 seconds of the lecturer
          alone.
        </small>
        <select
          id="lecturer-reference"
          disabled={locked}
          value={choice}
          onChange={(e) => {
            const id = e.currentTarget.value
            setChoice(id)
            setVoice(undefined)
            setIssue('')
            const item = items.find((i) => i.id === id)
            if (item)
              void perform(async (signal) => {
                const a = await decode(await read(item))
                signal.throwIfAborted()
                accept(a, item.title)
              })
          }}
        >
          <option value="">Choose a recording</option>
          {items.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </div>
      {voice && (
        <div className="voiceReady">
          <CheckCircle2 size={17} />
          {label} · {(voice.length / 16000).toFixed(1)}s ready
        </div>
      )}
      <small>
        Filtering can remove words or let students through.{' '}
        {desktopTurbo
          ? 'Live sections take longer with focus on. Keep the launcher open.'
          : 'For long classes, choose Transcribe later.'}{' '}
        Compare the results with focus on and off.
      </small>
      {issue && (
        <p role="alert" className="setupError">
          {issue}
        </p>
      )}
      {offline.problem && !offline.lecturer && (
        <small role="alert">{offline.problem}</small>
      )}
      {busy ? (
        <div className="voiceBtns">
          <LoaderCircle className="spin" />
          {busy}
          <button className="link" onClick={() => ctrl.current?.abort()}>
            Cancel
          </button>
        </div>
      ) : offline.busy ? (
        <div role="status">
          {offline.stats.msg} {offline.stats.percent}%
        </div>
      ) : !offline.lecturer ? (
        <div className="voiceBtns">
          <button className="primary" onClick={() => offline.setup('lecturer')}>
            {portable ? 'Load included filter' : 'Save lecturer filter · 21 MB'}
          </button>
          <button className="link" onClick={setup}>
            Offline setup
          </button>
        </div>
      ) : (
        <button
          disabled={!voice}
          className="primary"
          onClick={() =>
            perform(async (signal) => {
              if (!voice) return
              setBusy('Preparing voice on this device…')
              await enrollLecturer(voice, signal)
              signal.throwIfAborted()
              onReady(label)
            })
          }
        >
          <Headphones size={17} />
          Turn on lecturer focus
        </button>
      )}
    </div>
  )
}
