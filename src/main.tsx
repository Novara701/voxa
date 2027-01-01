import { desktopTurbo } from './desktop'
import { geography } from './vocabulary'
import { bundledModel } from './speechModels'
import { Navigation, LegalLinks, StorageDetails, type Page } from './Navigation'
import { LecturerPanel } from './LecturerPanel'
import { forgetLecturer, separate } from './lecturer'
import { waveBlob } from './enhance'
import { OfflinePanel, useOffline } from './OfflinePanel'
import { portable, modelTitle, modelSize } from './offline'
import { cleanTrack, lectureAudio } from './enhance'
import {
  GraduationCap,
  WifiOff,
  CheckCircle2,
  HardDriveDownload,
} from 'lucide-react'
import { match, cancelMatch } from './speaker'
import { Backup } from './Backup'
import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AudioLines,
  Mic,
  FileText,
  Upload,
  ChevronDown,
  ChevronRight,
  Play,
  Pause,
  Square,
  Ellipsis,
  Search,
  Download,
  Copy,
  Pencil,
  Trash2,
  X,
  Check,
  Clock3,
  SlidersHorizontal,
  LoaderCircle,
  Headphones,
  FolderOpen,
  LockKeyhole,
  FileAudio,
  TriangleAlert,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import {
  type Entry,
  type Mode,
  type Prefs,
  defaults,
  all,
  save,
  read,
  remove,
  time,
  size,
  download,
  extension,
} from './storage'
import { capture } from './capture'
import {
  Live,
  recognize,
  cancel,
  speech,
  splitAt,
  peaks,
  decode,
  rms,
} from './engine'
import { exportText } from './export'
import { Wave, Mini } from './Wave'
import { seed } from './samples'
const modes = ['Live transcription', 'Record only', 'Transcribe later'] as const
type Session = Awaited<ReturnType<typeof capture>> & {
  entry: Entry
  started: number
  elapsed: number
  live?: Live
  stopping?: boolean
}
const humanDate = (t: number) =>
  new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
function App() {
  const [page, setPage] = useState<Page>('Recorder'),
    [items, setItems] = useState<Entry[]>([]),
    [selected, select] = useState(''),
    [modal, setModal] = useState(''),
    [menu, setMenu] = useState(''),
    [query, search] = useState(''),
    [drawer, openDrawer] = useState(false),
    [collapsed, collapse] = useState(
      () => localStorage.getItem('voxa.sidebar') === 'closed',
    )
  const [mode, setMode] = useState<Mode>(() =>
      desktopTurbo ? modes[0] : localStorage.mode || modes[0],
    ),
    [prefs, setPrefs] = useState<Prefs>(() => ({
      ...defaults,
      ...JSON.parse(localStorage.prefs || '{}'),
      ...(desktopTurbo ? { model: 'turbo' as const } : {}),
    }))
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [toast, message] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false)
  const [current, setCurrent] = useState<Session>(),
    [paused, pause] = useState(false),
    [level, setLevel] = useState(0),
    [seconds, setSeconds] = useState(0),
    [tab, switchTab] = useState(false),
    [words, setWords] = useState(['', '', ''])
  const [playing, playId] = useState(''),
    [seek, setSeek] = useState(0),
    [draft, edit] = useState(''),
    [job, setJob] = useState(''),
    [progress, setProgress] = useState(''),
    [percent, setPercent] = useState(0)
  const file = useRef<HTMLInputElement>(null),
    player = useRef(new Audio()),
    jobToken = useRef(0),
    timer = useRef(0),
    liveText = useRef<HTMLDivElement>(null)
  const offline = useOffline(prefs.model)
  const [cleaned, setCleaned] = useState<{
    id: string
    blob: Blob
    lecturer?: boolean
  }>()
  const [voiceName, setVoiceName] = useState('')
  const targeting = !!voiceName && prefs.lecture
  const clearVoice = () => {
    forgetLecturer()
    setVoiceName('')
  }
  const voiceButton = (
    <button
      className={'focusButton ' + (targeting ? 'focusOn' : '')}
      disabled={!!current || !!job || loading}
      onClick={() => {
        stopAudio()
        setModal('lecturer')
      }}
    >
      <Headphones size={16} />
      {targeting ? 'Lecturer focus on' : 'Lecturer focus'}
    </button>
  )
  useEffect(() => {
    window.addEventListener('pagehide', clearVoice)
    return () => window.removeEventListener('pagehide', clearVoice)
  }, [])

  const [useClean, setUseClean] = useState(false)
  const [requested, setRequested] = useState(false)
  useEffect(() => {
    if (portable && bundledModel(prefs.model)) void offline.setup(prefs.model)
  }, [])
  useEffect(() => {
    setUseClean(false)
    setCleaned(undefined)
  }, [selected])
  const [sample, setSample] = useState(''),
    [filtered, setFiltered] = useState('')
  const item = items.find((e) => e.id === selected)
  const recent = items
    .filter((e) => !e.active || e.id !== current?.entry.id)
    .filter((e) => page !== 'My transcripts' || e.transcript)
    .filter(
      (e) =>
        !query ||
        [e.title, e.transcript]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
  const used = items.reduce((x, e) => x + e.size, 0)
  function notify(s: string) {
    clearTimeout(timer.current)
    message(s)
    timer.current = window.setTimeout(() => message(''), 4200)
  }
  async function refresh() {
    setItems(await all())
  }
  async function mics() {
    const list = await navigator.mediaDevices?.enumerateDevices?.()
    setDevices(
      list?.filter(
        (d) =>
          d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default',
      ) || [],
    )
  }
  useEffect(() => {
    seed()
      .catch(() => {})
      .then(refresh)
      .catch(() =>
        setError(
          'Device storage unavailable. Check your browser’s site storage permissions.',
        ),
      )
    mics().catch(() => {})
    navigator.mediaDevices?.addEventListener('devicechange', mics)
    const a = player.current
    a.ontimeupdate = () => setSeek(a.currentTime)
    a.onended = () => stopAudio()
    const click = () => setMenu('')
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu('')
        openDrawer(false)
        setModal((old) => {
          if (['rename', 'delete'].includes(old) && !detailBefore.current)
            select('')
          return ''
        })
      }
    }
    window.addEventListener('click', click)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('click', click)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (desktopTurbo) {
      const previous = JSON.parse(localStorage.prefs || '{}')
      localStorage.prefs = JSON.stringify({
        ...prefs,
        model: previous.model || 'base',
      })
    } else {
      localStorage.prefs = JSON.stringify(prefs)
      localStorage.mode = mode
    }
  }, [prefs, mode])
  useEffect(() => {
    if (liveText.current)
      liveText.current.scrollTop = liveText.current.scrollHeight
  }, [words, tab])
  useEffect(() => {
    if (!current) return
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const tick = setInterval(() => setSeconds(elapsed(current)), 200)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      clearInterval(tick)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [current])
  function selectModel(model: Prefs['model']) {
    if (model !== prefs.model && !job && !current && !offline.busy) cancel()
    if (model === 'turbo' && !desktopTurbo && mode === modes[0]) {
      setMode(modes[2])
      setRequested(false)
      notify('Turbo is for saved recordings. Transcribe later is selected.')
    }
    update({ model })
  }
  function chooseMode(next: Mode) {
    if (next === modes[0] && !desktopTurbo && prefs.model === 'turbo') {
      const model =
        offline.available.find(bundledModel) ??
        (offline.available.includes('small') ? 'small' : 'base')
      selectModel(model)
      notify(
        'Live text uses ' +
          modelTitle(model) +
          '. Select Turbo again for saved recordings.',
      )
    }
    setMode(next)
  }
  function update(p: Partial<Prefs>) {
    setPrefs({ ...prefs, ...p })
  }
  function go(p: Page) {
    if (current || loading) {
      notify('Stop recording before leaving the recorder.')
      return
    }
    openDrawer(false)
    select('')
    setPage(p)
    search('')
    setModal('')
    setError('')
    stopAudio()
  }
  function open(e: Entry) {
    if (current) return
    stopAudio()
    select(e.id)
    setError('')
    setMenu('')
  }
  function stopAudio() {
    const a = player.current
    a.pause()
    URL.revokeObjectURL(a.src)
    a.removeAttribute('src')
    playId('')
    setSeek(0)
  }
  async function play(e: Entry) {
    if (current && !current.stopping) return
    const a = player.current
    if (playing === e.id && !a.paused) {
      a.pause()
      playId('')
      return
    }
    try {
      if (a.dataset.id !== e.id || !a.getAttribute('src')) {
        stopAudio()
        a.src = URL.createObjectURL(
          useClean && cleaned?.id === e.id ? cleaned.blob : await read(e),
        )
        a.dataset.id = e.id
      }
      await a.play()
      playId(e.id)
    } catch {
      notify('Could not play this file. Try downloading the original audio.')
    }
  }
  function elapsed(s: Session) {
    return s.elapsed + (s.started ? (performance.now() - s.started) / 1000 : 0)
  }
  async function start(recordOnly = false) {
    if (
      !recordOnly &&
      mode === modes[0] &&
      !offline.saved &&
      offline.online &&
      !current
    ) {
      setRequested(true)
      setModal('offline')
      return
    }
    const captureMode = recordOnly ? modes[2] : mode
    if (loading || current) return
    setLoading(true)
    setError('')
    stopAudio()
    setSeconds(0)
    pause(false)
    switchTab(false)
    setWords(['', '', 'Listening…'])
    let audio: Awaited<ReturnType<typeof capture>> | undefined
    try {
      let active: Session | undefined
      audio = await capture(prefs, (a) => {
        if (!active || active.recorder.state !== 'recording') return
        const energy = rms(a)
        setLevel(energy)
        if (levelHistory.length < 4800) levelHistory.push(energy)
        active.live?.push(a)
      })
      void mics()
      void navigator.storage?.persist?.().catch(() => {})
      const now = new Date()
      const entry: Entry = {
        id: crypto.randomUUID(),
        date: +now,
        title:
          'Recording · ' +
          now.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          }),
        mode: captureMode,
        lecture: prefs.lecture,
        lecturerFocus: targeting && captureMode === modes[0],
        type: audio.recorder.mimeType,
        size: 0,
        duration: 0,
        transcript: '',
        active: true,
      }
      const s: Session = {
        ...audio,
        entry,
        started: performance.now(),
        elapsed: 0,
      }
      if (
        captureMode === modes[0] &&
        audio.connected &&
        !job &&
        !offline.busy &&
        offline.saved
      ) {
        s.live = new Live(
          prefs,
          (a, b, c) => {
            entry.transcript = a
            setWords([a, b, c])
            if (s.stopping)
              setProgress(
                c.startsWith('Loading') ? c : 'Finishing live transcript…',
              )
          },
          targeting,
        )
        if (s.live.turbo)
          setWords(['', '', 'Turbo live · listening for the first section…'])
        else if (targeting)
          setWords([
            '',
            '',
            'Listening for the lecturer · processing in sections',
          ])
        switchTab(true)
      } else if (captureMode === modes[0]) {
        switchTab(true)
        setWords([
          '',
          '',
          !offline.saved
            ? 'No offline model. Audio is still recording.'
            : job || offline.busy
              ? 'Transcription is busy. Audio is still recording.'
              : 'Live processing unavailable. Audio is still recording.',
        ])
      }
      const levelHistory: number[] = []
      const rec = s.recorder
      let seq = 0,
        writes = Promise.resolve(),
        failure = false
      const fallback: Blob[] = []
      rec.ondataavailable = (event) => {
        const chunk = event.data
        if (!chunk.size) return
        entry.size += chunk.size
        entry.duration = elapsed(s)
        entry.type = chunk.type || rec.mimeType
        const i = seq++,
          snapshot = { ...entry, partial: !!s.live }
        writes = writes.then(async () => {
          if (!failure)
            try {
              await save(snapshot, chunk, i)
              return
            } catch {
              failure = true
              setError(
                'Storage full. Keep this tab open and stop to download your audio.',
              )
            }
          fallback.push(chunk)
        })
      }
      rec.onerror = () => {
        setError('The microphone stopped unexpectedly. Saving available audio.')
        if (rec.state !== 'inactive') rec.stop()
      }
      s.track.onmute = () => notify('Microphone muted. Check the input device.')
      s.track.onunmute = () => notify('Microphone active')
      s.track.onended = () => {
        if (rec.state !== 'inactive') {
          setError('Microphone disconnected. Saving your recording.')
          rec.stop()
        }
      }
      rec.onstop = async () => {
        s.elapsed = elapsed(s)
        s.started = 0
        active = undefined
        s.close()
        setLoading(true)
        try {
          await writes
          entry.duration = s.elapsed
          entry.active = false
          if (levelHistory.length)
            entry.peaks = peaks(Float32Array.from(levelHistory))
          if (failure) {
            let prefix: Blob | undefined
            try {
              prefix = await read(entry)
            } catch {}
            download(
              new Blob(prefix ? [prefix, ...fallback] : fallback, {
                type: entry.type,
              }),
              entry.title + '.' + extension(entry.type),
            )
            setError(
              'Storage failed. A recovery download was requested. Check your downloads.',
            )
          } else if (entry.size) {
            entry.partial = captureMode === modes[0]
            entry.original = entry.transcript
            await save(entry)
            await refresh()
            select(entry.id)
            if (s.live && !s.live.failed) {
              s.stopping = true
              setJob(entry.id)
              setProgress('Finishing live transcript…')
              setPercent(0)
              const result = await s.live.finish()
              entry.transcript = entry.original = result
              entry.partial = s.live.failed || !result
              if (!result && !s.live.failed)
                setError(
                  'No speech was confirmed. You can retry from the saved recording.',
                )
              await save(entry)
              await refresh()
              setJob('')
              setProgress('')
            }
          } else
            setError(
              'No audio was captured. Check your microphone and try again.',
            )
        } catch {
          setJob('')
          setProgress('')
          setError(
            'Could not finish saving. Check storage and reopen the library for recovered audio.',
          )
          await refresh().catch(() => {})
        } finally {
          setCurrent(undefined)
          setLoading(false)
          setSeconds(0)
          setLevel(0)
          pause(false)
        }
      }
      if (recordOnly) setMode(modes[2])
      rec.start(2000)
      active = s
      setCurrent(s)
    } catch (err: any) {
      audio?.close()
      setError(
        err.name === 'NotAllowedError'
          ? 'Microphone access is blocked. Allow microphone access in your browser’s site settings, then try again.'
          : err.name === 'NotFoundError'
            ? 'No microphone found. Connect a microphone or import an audio file.'
            : err.name === 'OverconstrainedError'
              ? 'That microphone is unavailable. Select the default microphone and try again.'
              : err.message || 'Recording could not start.',
      )
    } finally {
      setLoading(false)
    }
  }
  function togglePause() {
    const s = current!
    if (s.recorder.state === 'recording') {
      s.elapsed = elapsed(s)
      s.started = 0
      s.recorder.pause()
      pause(true)
      setLevel(0)
    } else if (s.recorder.state === 'paused') {
      s.started = performance.now()
      s.recorder.resume()
      pause(false)
    }
  }
  async function importAudio(f: File) {
    if (!f.size) {
      notify('This file is empty.')
      return
    }
    setLoading(true)
    setError('')
    stopAudio()
    try {
      const a = await decode(f)
      const e: Entry = {
        id: crypto.randomUUID(),
        title: f.name.replace(/\.[^.]+$/, '') || 'Imported audio',
        date: Date.now(),
        type: f.type || 'audio/' + f.name.split('.').pop(),
        size: f.size,
        mode: modes[2],
        duration: a.length / 16000,
        transcript: '',
        peaks: peaks(a),
      }
      await save(e, f)
      await refresh()
      open(e)
    } catch {
      setError(
        'Unable to import this file. Check available storage and try an audio format your browser can play.',
      )
    } finally {
      setLoading(false)
    }
  }
  async function makeClean(e: Entry) {
    if (job || current) return
    stopAudio()
    setError('')
    const token = ++jobToken.current
    setJob(e.id)
    setProgress('Reducing background noise…')
    setPercent(0)
    try {
      const audio = await decode(await read(e))
      const blob = await cleanTrack(
        audio,
        setPercent,
        () => token !== jobToken.current,
      )
      if (token !== jobToken.current) return
      setCleaned({ id: e.id, blob })
      setUseClean(true)
      notify('Cleaned playback ready. Original audio kept.')
    } catch {
      if (token === jobToken.current)
        setError(
          'Could not clean this audio on this device. The original is still available.',
        )
    } finally {
      if (token === jobToken.current) {
        setJob('')
        setProgress('')
      }
    }
  }
  async function transcribe(e: Entry) {
    if (job || offline.busy) return
    if (!offline.saved) {
      setRequested(false)
      setModal('offline')
      return
    }
    const token = ++jobToken.current
    setJob(e.id)
    setProgress('Preparing Whisper…')
    setPercent(0)
    setError('')
    try {
      await recognize(prefs.model, null, setProgress)
      if (token !== jobToken.current) return
      setProgress('Reading audio…')
      const a = await decode(await read(e), prefs)
      const focusedBlocks: Blob[] = []
      let from = 0,
        lines: string[] = []
      while (from < a.length) {
        if (token !== jobToken.current) return
        const end = from + splitAt(a.subarray(from), 16000 * 24)
        let part: Float32Array = a.slice(from, end)
        if (targeting) {
          setProgress('Separating the lecturer…')
          part = await separate(part, (fraction) => {
            if (token === jobToken.current)
              setPercent(
                Math.floor(
                  (100 * (from + (fraction * (end - from)) / 2)) / a.length,
                ),
              )
          })
          const pcm = Int16Array.from(
            part,
            (v) => Math.max(-1, Math.min(1, v)) * 32767,
          )
          focusedBlocks.push(new Blob([pcm.buffer]))
        } else if (prefs.lecture && prefs.noise !== 'Off')
          part = await lectureAudio(part, prefs.noise === 'Strong')
        if (token !== jobToken.current) return
        setProgress(
          prefs.model === 'turbo'
            ? 'Transcribing with Turbo on this device. This can take longer than playback.'
            : 'Transcribing on this device…',
        )
        setPercent(
          Math.floor((100 * (targeting ? (from + end) / 2 : from)) / a.length),
        )
        if (speech(part, !prefs.lecture && prefs.focus)) {
          const result = await recognize(
            prefs.model,
            part,
            setProgress,
            prefs.lecture ? prefs.terms : '',
          )
          if (result) lines.push(result)
        }
        from = end
      }
      if (token !== jobToken.current) return
      if (!lines.length) throw Error('silent')
      const text = lines.join(' ')
      await save({
        ...e,
        peaks: peaks(a),
        active: false,
        partial: false,
        transcript: text,
        lecturerFocus: targeting,
        previous:
          e.transcript && e.transcript !== text
            ? { text: e.transcript, focused: !!e.lecturerFocus }
            : e.previous,
        original: e.original || e.transcript || text,
      })
      await refresh()
      if (targeting) {
        stopAudio()
        setCleaned({
          id: e.id,
          blob: waveBlob(focusedBlocks, a.length),
          lecturer: true,
        })
        setUseClean(true)
      } else if (cleaned?.lecturer) {
        stopAudio()
        setUseClean(false)
        setCleaned(undefined)
      }
      notify(
        targeting
          ? 'Lecturer transcript saved. Compare the filtered audio with the original.'
          : 'Transcript saved',
      )
    } catch (err: any) {
      if (token === jobToken.current)
        setError(
          err.message === 'silent'
            ? 'No clear speech detected. Try a different noise setting and retry.'
            : targeting
              ? 'Could not finish lecturer focus. Your audio is safe. Re-select the voice or turn focus off and retry.'
              : 'Transcription failed. Check your connection for the first model download or choose Tiny in Settings. Your audio is safe.',
        )
    } finally {
      if (token === jobToken.current) {
        setJob('')
        setProgress('')
      }
    }
  }
  async function focusSpeaker(e: Entry) {
    const reference = items.find((v) => v.id === sample)
    if (!reference || job || offline.busy) return
    if (!offline.saved) {
      setRequested(false)
      setModal('offline')
      return
    }
    const token = ++jobToken.current
    setModal('')
    setJob(e.id)
    setProgress('Preparing speaker comparison…')
    setPercent(0)
    setError('')
    try {
      const voice = await decode(await read(reference))
      if (voice.length < 32000 || !speech(voice)) throw Error('reference')
      const a = await decode(await read(e), prefs)
      if (token !== jobToken.current) return
      const matches = await match(a, voice, setProgress, setPercent)
      void offline.check()
      if (!matches.length) throw Error('none')
      const lines: string[] = []
      for (const [i, [start, end]] of matches.entries()) {
        if (token !== jobToken.current) return
        setProgress('Transcribing matching passages…')
        setPercent(90 + Math.floor((10 * i) / matches.length))
        const t = await recognize(
          prefs.model,
          a.slice(start, end),
          setProgress,
          prefs.lecture ? prefs.terms : '',
        )
        if (t)
          lines.push(
            '[' + time(start / 16000) + ' – ' + time(end / 16000) + '] ' + t,
          )
      }
      if (token !== jobToken.current) return
      if (!lines.length) throw Error('none')
      setFiltered(lines.join('\n\n'))
      select(e.id)
      setModal('matches')
    } catch (err: any) {
      if (token === jobToken.current)
        setError(
          err.message === 'reference'
            ? 'Choose a reference with at least two seconds of clear speech.'
            : err.message === 'none'
              ? 'No matching speech found. Try a clearer reference.'
              : 'Could not load or run speaker matching. Check your connection and available memory.',
        )
    } finally {
      if (token === jobToken.current) {
        setJob('')
        setProgress('')
      }
    }
  }
  function abort() {
    if (current?.stopping && current.live) current.live.failed = true
    if (targeting) clearVoice()
    jobToken.current++
    cancelMatch()
    cancel()
    setJob('')
    setProgress('')
    notify('Transcription cancelled. Audio is unchanged.')
  }
  async function modify(e: Entry, change: Partial<Entry>) {
    try {
      await save({ ...e, ...change })
      await refresh()
      setModal('')
      return true
    } catch {
      notify('Could not save changes. Check device storage.')
      return false
    }
  }
  function action(e: Entry, type: string) {
    detailBefore.current = !!selected
    select(e.id)
    edit(type === 'rename' ? e.title : e.transcript)
    setModal(type)
  }
  async function copy(s: string) {
    try {
      await navigator.clipboard.writeText(s)
      notify('Transcript copied')
    } catch {
      notify(
        'Clipboard access is blocked. Select and copy the transcript manually.',
      )
    }
  }
  async function audioDownload(e: Entry) {
    try {
      download(await read(e), e.title + '.' + extension(e.type))
    } catch {
      notify('Could not load this recording.')
    }
  }
  const status = (e: Entry) =>
    job === e.id
      ? 'Transcribing'
      : e.active
        ? 'Recovered'
        : e.partial
          ? 'Needs review'
          : e.transcript
            ? 'Transcribed'
            : e.mode === modes[2]
              ? 'Pending'
              : 'Audio only'
  const badge = (e: Entry) => (
    <span
      className={
        'badge ' +
        (e.transcript && !e.partial
          ? 'green'
          : e.partial || job === e.id || e.mode === modes[2]
            ? 'amber'
            : '')
      }
    >
      {e.transcript && !e.partial && job !== e.id ? <Check size={14} /> : null}
      {status(e)}
    </span>
  )
  function pop(e: React.MouseEvent, key: string) {
    e.stopPropagation()
    setMenu(menu === key ? '' : key)
  }
  function menuItem(e: Entry) {
    return (
      <div className="relative">
        <button
          aria-label={'Options for ' + e.title}
          className="icon"
          onClick={(ev) => pop(ev, e.id)}
        >
          <Ellipsis />
        </button>
        {menu === e.id && (
          <div className="popup end">
            <button onClick={() => open(e)}>
              <FolderOpen />
              Open recording
            </button>
            <button disabled={job === e.id} onClick={() => action(e, 'rename')}>
              <Pencil />
              Rename
            </button>
            <button onClick={() => audioDownload(e)}>
              <Download />
              Download audio
            </button>
            {e.transcript && (
              <button onClick={() => copy(e.transcript)}>
                <Copy />
                Copy transcript
              </button>
            )}
            <button
              disabled={job === e.id}
              className="danger"
              onClick={() => action(e, 'delete')}
            >
              <Trash2 />
              Delete
            </button>
          </div>
        )}
      </div>
    )
  }
  const rows = (
    <div className="rows">
      {recent.slice(0, page === 'Recorder' ? 3 : undefined).map((e) => (
        <div className="record" key={e.id}>
          <button
            className="play"
            onClick={() => play(e)}
            aria-label={(playing === e.id ? 'Pause ' : 'Play ') + e.title}
          >
            {playing === e.id ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={15} fill="currentColor" />
            )}
          </button>
          <button className="recordTitle" onClick={() => open(e)}>
            <strong>{e.title}</strong>
            <small>
              {e.sample ? 'Sample audio' : humanDate(e.date)}
              <span>·</span>
              {size(e.size)}
              {page !== 'Recorder' && (
                <b className="phoneStatus">{status(e)}</b>
              )}
            </small>
          </button>
          <Mini values={e.peaks} id={e.id} />
          <span className="duration">
            {playing === e.id ? time(seek) : time(e.duration)}
          </span>
          <div className="status">{badge(e)}</div>
          {menuItem(e)}
        </div>
      ))}
      {!recent.length && (
        <div className="empty">
          <FileAudio size={28} />
          <strong>
            {query
              ? 'No matching recordings'
              : page === 'My transcripts'
                ? 'No transcripts yet'
                : 'No recordings yet'}
          </strong>
          <span>
            {query
              ? 'Try a different title or phrase.'
              : page === 'My transcripts'
                ? 'Open a recording and select Transcribe.'
                : 'Start a recording or import audio to see it here.'}
          </span>
        </div>
      )}
    </div>
  )
  const micName =
    devices.find((d) => d.deviceId === prefs.device)?.label ||
    'Default microphone'
  const mic = (
    <div className="relative">
      <button
        className="flat"
        disabled={!!current}
        onClick={(e) => pop(e, 'mic')}
      >
        <Mic size={17} />
        <span>
          {prefs.device ? (
            micName
          ) : (
            <>
              <b className="wideMic">Default microphone</b>
              <b className="shortMic">Default</b>
            </>
          )}
        </span>
        <ChevronDown size={15} />
      </button>
      {menu === 'mic' && (
        <div className="popup">
          <button onClick={() => update({ device: '' })}>
            Default microphone{!prefs.device && <Check />}
          </button>
          {devices.map((d, i) => (
            <button
              key={d.deviceId}
              onClick={() => update({ device: d.deviceId })}
            >
              {d.label || 'Microphone ' + (i + 1)}
              {prefs.device === d.deviceId && <Check />}
            </button>
          ))}
          {!devices.length && (
            <button
              onClick={async () => {
                try {
                  const s = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                  })
                  s.getTracks().forEach((t) => t.stop())
                  await mics()
                  setMenu('mic')
                } catch {
                  notify('Allow microphone access to list inputs.')
                }
              }}
            >
              Find microphones
            </button>
          )}
        </div>
      )}
    </div>
  )
  const toggle = (on: boolean, fn: () => void, label: string) => (
    <button
      aria-label={label}
      role="switch"
      aria-checked={on}
      disabled={!!current}
      className={'toggle ' + (on ? 'on' : '')}
      onClick={fn}
    >
      <span />
    </button>
  )
  const progressBox = (
    <div className="job">
      <div>
        <LoaderCircle className="spin" />
        {progress} {percent > 0 && percent + '%'}
        <button className="link" onClick={abort}>
          Cancel
        </button>
      </div>
      <progress max="100" value={percent || undefined} />
    </div>
  )
  function toggleLecture() {
    const lecture = !prefs.lecture
    if (!lecture) clearVoice()
    const model =
      lecture &&
      bundledModel(prefs.model) &&
      (offline.available.includes('base') || !offline.saved)
        ? 'base'
        : prefs.model
    update({ lecture, model, focus: false, noise: 'Standard' })
    if (lecture && model === 'tiny')
      notify('Using your saved Tiny model. Base is available in Offline setup.')
  }
  const active = current?.recorder.state === 'recording'
  const recorder = (
    <>
      <section className="studio">
        <div className="modes">
          {modes.map((m, i) => {
            const Icon = [AudioLines, Mic, Clock3][i]
            return (
              <button
                disabled={!!current}
                key={m}
                className={mode === m ? 'chosen' : ''}
                aria-pressed={mode === m}
                onClick={() => chooseMode(m)}
              >
                <Icon size={18} />
                {m}
              </button>
            )
          })}
        </div>
        <div
          className={
            'indicator ' + (current ? (paused ? 'paused' : 'recording') : '')
          }
        >
          <i />
          {current
            ? paused
              ? 'Paused'
              : 'Recording'
            : loading
              ? 'Preparing…'
              : 'Ready to record'}
        </div>
        <div className="timer">{time(seconds, true)}</div>
        <Wave active={!!active} level={level} />
        <div className="controls">
          {!current ? (
            <button
              className="primary start"
              onClick={() => start()}
              disabled={loading}
            >
              {loading ? <LoaderCircle className="spin" /> : <Mic size={21} />}
              {loading ? 'Preparing…' : 'Start recording'}
            </button>
          ) : (
            <>
              <button
                className="outline pill"
                onClick={togglePause}
                disabled={loading}
              >
                {paused ? <Play /> : <Pause />}
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button
                className="primary stop"
                disabled={loading}
                onClick={() => {
                  if (current.recorder.state !== 'inactive') {
                    current.recorder.stop()
                    setLoading(true)
                  }
                }}
              >
                <Square size={15} fill="currentColor" />
                Stop
              </button>
            </>
          )}
        </div>
        <div className={current ? 'devices capturing' : 'devices'}>
          {current ? (
            <>
              <span>
                <Mic size={17} />
                Mic active
              </span>
              <span>
                <AudioLines size={17} />
                {current.processing}
              </span>
            </>
          ) : (
            <>
              {mic}
              <div className="divider" />
              <span className="lectureOption">
                <button onClick={() => setModal('audio')}>
                  <GraduationCap size={18} />
                  Lecture mode
                </button>
                {toggle(prefs.lecture, toggleLecture, 'Lecture mode')}
              </span>
              <div className="divider" />
              <span>
                <AudioLines size={18} />
                {targeting
                  ? 'Voice filter on'
                  : prefs.lecture
                    ? 'Noise filter'
                    : 'Noise suppression'}{' '}
                {!targeting &&
                  toggle(
                    prefs.noise !== 'Off',
                    () =>
                      update({
                        noise: prefs.noise === 'Off' ? 'Standard' : 'Off',
                      }),
                    'Noise suppression',
                  )}
              </span>
              <div className="divider" />
              <button
                className="flat"
                aria-label="Recording settings"
                onClick={() => setModal('audio')}
              >
                <SlidersHorizontal size={18} />
              </button>
            </>
          )}
        </div>
        {desktopTurbo && prefs.model === 'turbo' && !current && (
          <p className="liveHint">
            Turbo on this computer · Keep the launcher open. Live text arrives
            in sections, usually 8–24 seconds of audio at a time.
          </p>
        )}
        {prefs.lecture && (
          <div className="focusRow">
            <button
              className="lectureInfo"
              disabled={!!current}
              onClick={() => setModal('audio')}
            >
              <GraduationCap size={16} /> {modelTitle(prefs.model)} ·{' '}
              {targeting
                ? 'Voice filter'
                : prefs.noise === 'Strong'
                  ? 'Strong filter'
                  : prefs.noise === 'Off'
                    ? 'Original audio'
                    : 'Adaptive filter'}{' '}
              · {prefs.terms?.trim() ? 'Course terms on' : 'Add course terms'}
            </button>
            {!current && voiceButton}
          </div>
        )}
      </section>
      {current && mode === modes[0] && (
        <section className="card live">
          <div className="between">
            <h2>Live transcript</h2>
            <button className="link" onClick={() => switchTab(!tab)}>
              {tab ? 'Hide' : 'Show'}
            </button>
          </div>
          {tab && (
            <>
              <div className="transcript" ref={liveText}>
                {words[0]} <em>{words[1]}</em>
              </div>
              <small>
                {paused ? 'Paused' : words[2]}{' '}
                {words[1] && ' · Purple text is provisional.'}
              </small>
              {words[0] && (
                <button className="link" onClick={() => copy(words[0])}>
                  <Copy />
                  Copy confirmed text
                </button>
              )}
            </>
          )}
        </section>
      )}
      {!current && (
        <section className="recent">
          <div className="between">
            <h2>Recent recordings</h2>
            <button className="link" onClick={() => go('My recordings')}>
              View all <ChevronRight size={16} />
            </button>
          </div>
          {rows}
        </section>
      )}
    </>
  )
  const settings = (
    <div className="settings">
      <div>
        <div>
          <strong>Lecture mode</strong>
          <small>
            Keep the original recording and use longer speech segments. In a
            busy room, place the microphone close to the lecturer and leave the
            filter on Adaptive.
          </small>
        </div>
        {toggle(prefs.lecture, toggleLecture, 'Lecture mode')}
      </div>
      {prefs.lecture && (
        <div className="course">
          <strong>Course terms</strong>
          <small>
            Optional. Add names, places and technical terms separated by commas.
            Whisper uses these as context and can still mishear them. Check the
            result against the audio.
          </small>
          {prefs.terms?.trim() ? (
            <button
              type="button"
              className="link"
              onClick={() => update({ terms: '' })}
            >
              Clear course terms
            </button>
          ) : (
            <div className="termPresets">
              <button
                type="button"
                className="link"
                onClick={() => update({ terms: geography })}
              >
                Add Nigerian places and languages
              </button>
            </div>
          )}
          <textarea
            aria-label="Course terms"
            placeholder="e.g. Chukwuemeka, Akwa Ibom, thermodynamics"
            maxLength={900}
            value={prefs.terms || ''}
            onChange={(e) => update({ terms: e.target.value })}
          />
          <small>
            Up to 32 terms, each no longer than 55 characters. Saved on this
            device.
          </small>
        </div>
      )}
      <div>
        <div>
          <strong>Recording quality</strong>
          <small>Mono Opus where supported. File sizes vary by browser.</small>
        </div>
        <label className="select">
          <select
            aria-label="Recording quality"
            value={prefs.quality}
            onChange={(e) => update({ quality: +e.target.value })}
          >
            <option value={24000}>Compact · 24 kbps</option>
            <option value={40000}>Balanced · 40 kbps</option>
            <option value={56000}>High · 56 kbps</option>
          </select>
          <ChevronDown />
        </label>
      </div>
      <div>
        <div>
          <strong>
            {targeting
              ? 'Lecturer focus overrides noise suppression'
              : 'Noise suppression'}
          </strong>
          <small>
            {prefs.lecture
              ? 'Adaptive filters steady noise while keeping natural pauses. Strong always applies GTCRN. Neither can fully isolate overlapping voices.'
              : 'Standard uses your browser. Strong adds RNNoise on supported microphones.'}
          </small>
        </div>
        <label className="select">
          <select
            disabled={targeting}
            aria-label="Noise suppression intensity"
            value={prefs.noise}
            onChange={(e) =>
              update({ noise: e.target.value as Prefs['noise'] })
            }
          >
            {['Off', 'Standard', 'Strong'].map((k) => (
              <option key={k} value={k}>
                {k === 'Standard' && prefs.lecture ? 'Adaptive' : k}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
      </div>
      {!prefs.lecture && (
        <div>
          <div>
            <strong>Near-mic focus</strong>
            <small>
              Reduces low rumble and prioritizes louder speech during
              transcription. Cannot separate overlapping voices.
            </small>
          </div>
          {toggle(
            prefs.focus,
            () => update({ focus: !prefs.focus }),
            'Near-mic focus',
          )}
        </div>
      )}
      <div>
        <div>
          <strong>English speech model</strong>
          <small>
            {desktopTurbo
              ? 'Turbo runs locally in the launcher. Live sections take time to appear.'
              : 'Use Tiny or Base for live text. Turbo handles saved audio here. The desktop Turbo launcher enables live sections.'}
          </small>
        </div>
        <label className="select">
          <select
            aria-label="Speech model"
            disabled={!!job || offline.busy}
            value={prefs.model}
            onChange={(e) => selectModel(e.target.value as Prefs['model'])}
          >
            <option value="tiny">Whisper Tiny</option>
            <option value="base">Whisper Base</option>
            <option value="small">Whisper Small</option>
            <option value="turbo">Whisper Turbo</option>
          </select>
          <ChevronDown />
        </label>
      </div>
      <div>
        <div>
          <strong>Offline transcription</strong>
          <small>
            {offline.full
              ? 'Ready offline on this device.'
              : offline.saved
                ? 'Speech files are saved. Check the app cache before going offline.'
                : 'Save the app and ' +
                  modelTitle(prefs.model) +
                  ' (' +
                  modelSize(prefs.model) +
                  ') before class.'}
          </small>
        </div>
        <button
          className="outline"
          onClick={() => {
            setRequested(false)
            setModal('offline')
          }}
        >
          <HardDriveDownload size={17} />
          Offline setup
        </button>
      </div>
    </div>
  )
  const title = page === 'Recorder' ? 'New recording' : page
  const detail = item && (
    <div className="detail">
      <div className="between metadata">
        <span>
          {item.sample ? 'Sample audio' : humanDate(item.date)} ·{' '}
          {size(item.size)} · {extension(item.type).toUpperCase()}
        </span>
        {badge(item)}
      </div>
      <div className="detailMode">
        <GraduationCap size={19} />
        <span>Lecture mode</span>
        {toggle(prefs.lecture, toggleLecture, 'Lecture mode')}
        {prefs.lecture && voiceButton}
        <button className="link" onClick={() => setModal('audio')}>
          {modelTitle(prefs.model)} · Settings
        </button>
      </div>
      <div className="card player">
        <button
          className="play"
          onClick={() => play(item)}
          aria-label="Play or pause recording"
        >
          {playing === item.id ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <span>{time(seek)}</span>
        <input
          aria-label="Seek"
          type="range"
          value={Math.min(seek, item.duration)}
          step={0.1}
          min={0}
          max={item.duration}
          onChange={async (ev) => {
            const v = +ev.target.value
            if (player.current.dataset.id !== item.id || !player.current.src)
              await play(item)
            player.current.currentTime = v
            setSeek(v)
          }}
        />
        <span>{time(item.duration)}</span>
        <button
          className="icon"
          title="Download audio"
          onClick={() => audioDownload(item)}
        >
          <Download />
        </button>
      </div>
      <div className="listening">
        {cleaned?.id === item.id ? (
          <>
            <span>
              {cleaned.lecturer ? 'Lecturer playback' : 'Cleaned playback'}
            </span>
            {toggle(
              useClean,
              () => {
                stopAudio()
                setUseClean(!useClean)
              },
              cleaned.lecturer ? 'Lecturer playback' : 'Cleaned playback',
            )}
            <button
              className="link"
              onClick={() =>
                download(
                  cleaned.blob,
                  item.title +
                    (cleaned.lecturer ? ' - lecturer.wav' : ' - cleaned.wav'),
                )
              }
            >
              <Download />
              {cleaned.lecturer ? 'Save lecturer WAV' : 'Save cleaned WAV'}
            </button>
          </>
        ) : (
          <button
            className="link"
            disabled={!!job || !!current}
            onClick={() => makeClean(item)}
          >
            <AudioLines />
            Reduce background noise
          </button>
        )}
        <small>Original audio stays unchanged.</small>
      </div>
      <div className="card textCard">
        <div className="between">
          <h2>Transcript</h2>
          <div className="tools">
            {item.transcript && (
              <>
                <button
                  className="icon"
                  title="Edit transcript"
                  disabled={job === item.id}
                  onClick={() => action(item, 'edit')}
                >
                  <Pencil />
                </button>
                <button
                  className="icon"
                  title="Copy transcript"
                  onClick={() => copy(item.transcript)}
                >
                  <Copy />
                </button>
                <div className="relative">
                  <button
                    className="outline"
                    onClick={(ev) => pop(ev, 'export')}
                  >
                    <Download />
                    Export
                    <ChevronDown size={14} />
                  </button>
                  {menu === 'export' && (
                    <div className="popup end">
                      {['TXT', 'PDF', 'DOCX'].map((f) => (
                        <button
                          key={f}
                          onClick={() =>
                            exportText(item, f).catch(() =>
                              notify('Export failed. Try TXT.'),
                            )
                          }
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        {item.transcript ? (
          <>
            {item.lecturerFocus && (
              <small className="voiceReady">
                Lecturer focus applied · Check for missed or overlapping words.
              </small>
            )}
            <p className="prose">{item.transcript}</p>
            <small>
              {item.sample && !item.original
                ? 'Sample reference text.'
                : 'Automatic transcripts may contain errors. Check the audio before relying on the wording.'}
            </small>
          </>
        ) : (
          job !== item.id && (
            <div className="empty">
              <FileText size={32} />
              <strong>
                {item.partial ? 'Transcript incomplete' : 'No transcript yet'}
              </strong>
              <span>
                {offline.saved
                  ? 'Transcribe in English on this device.'
                  : 'Prepare your offline speech model before transcribing.'}
              </span>
            </div>
          )
        )}
        {job === item.id ? (
          progressBox
        ) : (
          <div className="actions">
            <button
              disabled={!!job || offline.busy}
              className={item.transcript ? 'outline' : 'primary'}
              onClick={() =>
                item.transcript ? action(item, 'replace') : transcribe(item)
              }
            >
              <AudioLines />
              {targeting
                ? 'Transcribe with lecturer focus'
                : item.transcript
                  ? 'Transcribe again'
                  : error || item.partial
                    ? 'Retry transcription'
                    : 'Transcribe'}
            </button>
            <button
              className="link"
              disabled={!!job || offline.busy}
              onClick={() => {
                setSample('')
                setModal('speaker')
              }}
            >
              <Headphones />
              Focus on a speaker
            </button>
            {item.previous && item.previous.text !== item.transcript && (
              <button className="link" onClick={() => setModal('compare')}>
                Compare transcripts
              </button>
            )}
            {item.original && item.transcript !== item.original && (
              <button className="link" onClick={() => setModal('original')}>
                View original text
              </button>
            )}
          </div>
        )}
      </div>
      <div className="actions">
        <button
          className="flat"
          disabled={job === item.id}
          onClick={() => action(item, 'rename')}
        >
          <Pencil />
          Rename
        </button>
        <button
          className="flat danger"
          disabled={job === item.id}
          onClick={() => action(item, 'delete')}
        >
          <Trash2 />
          Delete recording
        </button>
      </div>
    </div>
  )
  const closeModal = () => {
    setModal('')
    if (['rename', 'delete'].includes(modal) && !detailBefore.current)
      select('')
  }
  const detailBefore = useRef(false)
  return (
    <div className={collapsed ? 'shell collapsed' : 'shell'}>
      <Navigation
        page={page}
        go={go}
        show={setModal}
        used={used}
        drawer={drawer}
        openDrawer={openDrawer}
        collapsed={collapsed}
        collapse={collapse}
      />
      <main inert={drawer}>
        <div className="wrap">
          <header>
            {item ? (
              <button className="link" onClick={() => go(page)}>
                <ChevronRight style={{ transform: 'rotate(180deg)' }} />
                {page}
              </button>
            ) : null}
            <div className="between">
              <h1>{item ? item.title : title}</h1>
              <div className="headerActions">
                {!item && page === 'Recorder' && !current && (
                  <button
                    className={'offlineButton ' + (offline.full ? 'ok' : '')}
                    onClick={() => {
                      setRequested(false)
                      void offline.check()
                      setModal('offline')
                    }}
                  >
                    {offline.full ? (
                      <CheckCircle2 size={17} />
                    ) : (
                      <WifiOff size={17} />
                    )}
                    {offline.busy
                      ? 'Preparing…'
                      : offline.full
                        ? 'Ready offline'
                        : 'Offline setup'}
                  </button>
                )}
                {!item && page !== 'Settings' && (
                  <button
                    className="outline import"
                    aria-label="Import audio"
                    disabled={loading || !!current}
                    onClick={() => file.current?.click()}
                  >
                    <Upload size={17} />
                    Import audio
                  </button>
                )}
              </div>
            </div>
          </header>
          <input
            type="file"
            hidden
            ref={file}
            accept="audio/*,.webm,.m4a,.ogg,.wav,.mp3"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importAudio(f)
              e.target.value = ''
            }}
          />
          {error && (
            <div className="notice" role="alert">
              <TriangleAlert />
              {error}
              <button className="icon" onClick={() => setError('')}>
                <X />
              </button>
            </div>
          )}
          {job && job !== 'prepare' && item?.id !== job && progressBox}
          {item ? (
            detail
          ) : page === 'Recorder' ? (
            recorder
          ) : page === 'Settings' ? (
            <>
              <div className="card">{settings}</div>
              <div className="card info">
                <h2>
                  <LockKeyhole />
                  Privacy & storage
                </h2>
                <p>
                  Recordings and transcripts stay in this browser profile.
                  Anyone with access to it can open them. Clearing site data
                  removes them. Download important recordings for backup.
                </p>
                <button className="link" onClick={() => setModal('storage')}>
                  Manage storage
                </button>
                <LegalLinks />
              </div>
              <Backup items={items} refresh={refresh} />
            </>
          ) : (
            <>
              <label className="search">
                <Search />
                <input
                  value={query}
                  placeholder={
                    page === 'My transcripts'
                      ? 'Search transcripts'
                      : 'Search recordings'
                  }
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {rows}
            </>
          )}
        </div>
      </main>
      {modal && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal()
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={modal}
          >
            <div className="between">
              <h2>
                {
                  {
                    offline: 'Offline setup',
                    compare: 'Compare transcripts',
                    lecturer: 'Lecturer focus',
                    speaker: 'Focus on a speaker',
                    matches: 'Matching passages',
                    audio: 'Recording settings',
                    storage: 'Storage in this browser',
                    edit: 'Edit transcript',
                    original: 'Original transcript',
                    replace: 'Transcribe again?',
                    rename: 'Rename recording',
                    delete: 'Delete recording?',
                    help: 'Help & tips',
                  }[modal]
                }
              </h2>
              <button className="icon" aria-label="Close" onClick={closeModal}>
                <X />
              </button>
            </div>
            {modal === 'lecturer' && (
              <LecturerPanel
                prefs={prefs}
                items={items.filter((e) => !e.active && e.id !== item?.id)}
                active={voiceName}
                clear={() => {
                  clearVoice()
                  closeModal()
                  notify('Voice profile cleared.')
                }}
                onReady={(name) => {
                  setVoiceName(name)
                  closeModal()
                  notify('Lecturer focus on for this tab.')
                }}
                offline={offline}
                setup={() => {
                  setRequested(false)
                  setModal('offline')
                }}
              />
            )}
            {modal === 'offline' && (
              <>
                {requested && (
                  <p>
                    Live text needs a speech model. Save one now or record audio
                    immediately and transcribe later.
                  </p>
                )}
                <OfflinePanel
                  state={offline}
                  model={prefs.model}
                  choose={selectModel}
                  locked={!!job || !!current}
                />
                {requested && (
                  <div className="actions">
                    {offline.saved && !offline.busy && (
                      <button
                        className="primary"
                        onClick={() => {
                          setModal('')
                          void start()
                        }}
                      >
                        Start recording
                      </button>
                    )}
                    <button
                      className="outline"
                      onClick={() => {
                        setModal('')
                        void start(true)
                      }}
                    >
                      Record audio now
                    </button>
                  </div>
                )}
              </>
            )}
            {modal === 'audio' && settings}
            {modal === 'storage' && (
              <StorageDetails
                items={items}
                manage={() => go('My recordings')}
              />
            )}
            {modal === 'help' && (
              <div className="guide">
                <strong>Live transcription</strong>
                <p>
                  Start recording and speak in English. Italic words are
                  provisional. Listen back to check names, numbers and uncertain
                  phrases. Whisper can mishear or add words.
                </p>
                <strong>Record only or transcribe later</strong>
                <p>
                  Both modes save audio without running Whisper. Transcribe
                  later marks the recording as pending. Open it when ready and
                  choose Transcribe.
                </p>
                <strong>Before going offline</strong>
                <p>
                  Open Offline setup on the recorder and check for Ready
                  offline. Add Voxa to your home screen. Try opening it in
                  airplane mode before class. Keep this tab open and your screen
                  awake during recording. A device or browser can suspend
                  microphone capture in the background.
                </p>
                <strong>Sample recordings</strong>
                <p>
                  Three clips and reference sentences come from Benjamin
                  Ogbonna’s{' '}
                  <a
                    href="https://huggingface.co/datasets/benjaminogbonna/nigerian_accented_english_dataset"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Nigerian Accented English dataset
                  </a>{' '}
                  (
                  <a href="/apache-2.0.txt" target="_blank">
                    Apache 2.0
                  </a>
                  ). Samples can be deleted from the library.
                </p>
              </div>
            )}
            {item && (
              <>
                {modal === 'speaker' && (
                  <div className="backup">
                    <p>
                      This older tool finds matching passages. To filter voices
                      speaking at the same time, use Lecturer focus instead.
                      Choose another recording that starts with 2–8 seconds of
                      the intended speaker alone. Only use a voice you have
                      permission to compare.
                    </p>
                    <select
                      aria-label="Reference voice"
                      value={sample}
                      onChange={(e) => setSample(e.target.value)}
                    >
                      <option value="">Choose a reference recording</option>
                      {items
                        .filter((e) => e.id !== item.id)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.title}
                          </option>
                        ))}
                    </select>
                    <p>
                      {offline.speaker
                        ? 'WavLM is saved on this device.'
                        : 'WavLM needs a one-time 102 MB download.'}{' '}
                      It compares four-second passages on this device. It can
                      miss speech or include others and cannot separate
                      overlapping voices. The original stays intact.
                    </p>
                    <button
                      className="primary"
                      disabled={!sample}
                      onClick={() => focusSpeaker(item)}
                    >
                      Find matching passages
                    </button>
                  </div>
                )}
                {modal === 'matches' && (
                  <>
                    <small>
                      Estimated matches only. Check these excerpts against the
                      audio.
                    </small>
                    <p className="prose">{filtered}</p>
                    <div className="actions">
                      <button
                        className="outline"
                        onClick={() => copy(filtered)}
                      >
                        Copy excerpts
                      </button>
                      <button
                        className="primary"
                        onClick={() =>
                          exportText(
                            {
                              ...item,
                              transcript: filtered,
                              title: item.title + ' - speaker excerpts',
                            },
                            'TXT',
                          )
                        }
                      >
                        Download TXT
                      </button>
                    </div>
                  </>
                )}
                {modal === 'compare' && item.previous && (
                  <>
                    <strong>
                      Current ·{' '}
                      {item.lecturerFocus ? 'Lecturer focus' : 'Standard'}
                    </strong>
                    <p className="prose">{item.transcript}</p>
                    <strong>
                      Previous ·{' '}
                      {item.previous.focused ? 'Lecturer focus' : 'Standard'}
                    </strong>
                    <p className="prose">{item.previous.text}</p>
                    <button
                      className="outline"
                      onClick={() => {
                        if (item.previous)
                          void modify(item, {
                            transcript: item.previous.text,
                            lecturerFocus: item.previous.focused,
                            previous: {
                              text: item.transcript,
                              focused: !!item.lecturerFocus,
                            },
                          })
                      }}
                    >
                      Use previous transcript
                    </button>
                  </>
                )}
                {modal === 'original' && (
                  <p className="prose">{item.original}</p>
                )}
                {modal === 'replace' && (
                  <>
                    <p>
                      {targeting &&
                        'The selected voice will guide this transcription. '}
                      A successful transcription will replace the displayed
                      text. You can compare it with the previous version and
                      switch back. The audio stays unchanged.
                    </p>
                    <button
                      className="primary"
                      onClick={() => {
                        setModal('')
                        void transcribe(item)
                      }}
                    >
                      Transcribe again
                    </button>
                  </>
                )}
                {modal === 'delete' && (
                  <>
                    <p>
                      “{item.title}” and its transcript will be permanently
                      removed from this browser.
                    </p>
                    <div className="actions">
                      <button className="outline" onClick={closeModal}>
                        Cancel
                      </button>
                      <button
                        className="primary stop"
                        onClick={async () => {
                          stopAudio()
                          await remove(item.id)
                          if (voiceName === item.title) clearVoice()
                          await refresh()
                          select('')
                          setModal('')
                          notify('Recording deleted')
                        }}
                      >
                        Delete recording
                      </button>
                    </div>
                  </>
                )}
                {(modal === 'rename' || modal === 'edit') && (
                  <form
                    onSubmit={async (ev) => {
                      ev.preventDefault()
                      if (!draft.trim()) return
                      if (
                        !(await modify(
                          item,
                          modal === 'rename'
                            ? { title: draft.trim() }
                            : {
                                transcript: draft,
                                original: item.original || item.transcript,
                              },
                        ))
                      )
                        return
                      if (modal === 'rename' && !detailBefore.current)
                        select('')
                      notify('Changes saved')
                    }}
                  >
                    {modal === 'rename' ? (
                      <input
                        autoFocus
                        aria-label="Recording name"
                        maxLength={120}
                        value={draft}
                        onChange={(e) => edit(e.target.value)}
                      />
                    ) : (
                      <>
                        <textarea
                          autoFocus
                          aria-label="Transcript text"
                          value={draft}
                          onChange={(e) => edit(e.target.value)}
                        />
                        <small>
                          The original transcript and recording are preserved.
                        </small>
                      </>
                    )}
                    <div className="actions">
                      <button
                        className="outline"
                        type="button"
                        onClick={closeModal}
                      >
                        Cancel
                      </button>
                      <button className="primary" disabled={!draft.trim()}>
                        Save changes
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register('/sw.js').catch(console.warn)
