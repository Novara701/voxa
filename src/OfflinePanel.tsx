import { desktopTurbo } from './desktop'
import { bundledModel } from './speechModels'
import { match, cancelMatch, hasSpeakerFiles } from './speaker'
import { useState, useEffect, useRef } from 'react'
import {
  WifiOff,
  HardDriveDownload,
  CheckCircle2,
  FileInput,
  Download,
  Smartphone,
  RefreshCw,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react'
import {
  cachedModel,
  shellReady,
  modelSize,
  modelTitle,
  models,
  prepare,
  exportPack,
  portable,
  type Model,
} from './offline'
import { download } from './storage'
import { recognize, cancel } from './engine'
type Install = Event & { prompt: () => Promise<void> }
let install: Install | undefined
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault()
  install = ev as Install
  window.dispatchEvent(new Event('installchange'))
})
window.addEventListener('appinstalled', () => {
  install = undefined
  window.dispatchEvent(new Event('installchange'))
})
export function useOffline(model: Model) {
  const [app, setApp] = useState(false),
    [available, setAvailable] = useState<Model[]>([]),
    [online, setOnline] = useState(navigator.onLine)
  const [lecturer, setLecturer] = useState(desktopTurbo)
  const [speaker, setSpeaker] = useState(false)
  const [busy, setBusy] = useState(false),
    [stats, display] = useState({ msg: '', percent: 0 }),
    [problem, setProblem] = useState(''),
    [canInstall, setInstall] = useState(!!install)
  const controller = useRef<AbortController | null>(null)
  const check = async () => {
    setOnline(navigator.onLine)
    if (!desktopTurbo)
      void cachedModel('lecturer')
        .then(setLecturer)
        .catch(() => setLecturer(false))
    void hasSpeakerFiles()
      .then(setSpeaker)
      .catch(() => setSpeaker(false))
    setInstall(!!install)
    const [shell, ...saved] = await Promise.all([
      shellReady().catch(() => false),
      ...models.map((m) => cachedModel(m).catch(() => false)),
    ])
    setAvailable(
      models.filter(
        (name, i) => saved[i] || (desktopTurbo && name === 'turbo'),
      ),
    )
    setApp(!!shell)
  }
  useEffect(() => {
    void check()
    const events = ['offline', 'online', 'focus', 'installchange']
    for (const name of events) window.addEventListener(name, check)
    navigator.serviceWorker?.addEventListener('controllerchange', check)
    navigator.serviceWorker?.ready.then(check).catch(() => {})
    return () => {
      for (const name of events) window.removeEventListener(name, check)
      navigator.serviceWorker?.removeEventListener('controllerchange', check)
    }
  }, [])
  async function setup(m: Model | 'lecturer', file?: File) {
    if (controller.current) return false
    const c = (controller.current = new AbortController())
    setProblem('')
    setBusy(true)
    display({ msg: 'Checking storage…', percent: 0 })
    try {
      await navigator.storage?.persist?.().catch(() => false)
      await prepare(
        m,
        c.signal,
        (msg, percent) => display({ msg, percent }),
        file,
      )
      c.signal.throwIfAborted()
      if (m !== 'lecturer') await recognize(m, null, () => {})
      await check()
      display({ msg: modelTitle(m) + ' checked and saved.', percent: 100 })
      return true
    } catch (e: any) {
      display({ msg: '', percent: 0 })
      setProblem(
        c.signal.aborted
          ? 'Setup stopped. Completed files are saved for next time.'
          : e.name === 'QuotaExceededError'
            ? 'Free some device storage and try again.'
            : e.message === 'Failed to fetch'
              ? 'No connection. Import a .voxa file or try again on Wi-Fi.'
              : 'Setup failed. ' + e.message,
      )
      return false
    } finally {
      controller.current = null
      setBusy(false)
      void check()
    }
  }
  async function setupSpeaker() {
    if (controller.current) return
    const c = (controller.current = new AbortController())
    setProblem('')
    setBusy(true)
    display({ msg: 'Preparing speaker matching…', percent: 0 })
    try {
      await match(
        null,
        null,
        (msg) => display((v) => ({ ...v, msg })),
        (percent) => display((v) => ({ ...v, percent })),
      )
      if (!(await hasSpeakerFiles())) throw Error('storage')
      setSpeaker(true)
    } catch {
      setProblem(
        c.signal.aborted
          ? 'Setup stopped.'
          : 'Could not prepare speaker matching. Check your Wi-Fi and free storage.',
      )
    } finally {
      controller.current = null
      display({ msg: '', percent: 0 })
      setBusy(false)
    }
  }
  function abort() {
    if (!controller.current) return
    controller.current.abort()
    cancelMatch()
    cancel()
  }
  const saved = (desktopTurbo && model === 'turbo') || available.includes(model)
  const full = (desktopTurbo || app) && saved
  return {
    app,
    saved,
    full,
    speaker,
    setupSpeaker,
    lecturer,
    available,
    online,
    busy,
    stats,
    problem,
    setProblem,
    setup,
    abort,
    canInstall,
    check,
  }
}
export function OfflinePanel({
  state: s,
  model,
  choose,
  locked,
}: {
  state: ReturnType<typeof useOffline>
  model: Model
  choose: (model: Model) => void
  locked: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const voiceInput = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const lockedNow = s.busy || locked || saving
  return (
    <div className="offlinePanel">
      <div className={'checkRow ' + (s.app ? 'ok' : '')}>
        <ShieldCheck />
        <div>
          <strong>
            {desktopTurbo
              ? 'Turbo desktop launcher connected'
              : s.app
                ? 'Recorder saved on this device'
                : 'Saving the recorder…'}
          </strong>
          <small>
            {desktopTurbo
              ? 'Start the launcher each time you need live Turbo. No internet required.'
              : s.app
                ? 'You can reopen the app and record without data.'
                : 'Leave this tab open until setup finishes. If it stays here, open Voxa directly in a regular Chrome tab and reload online.'}
          </small>
        </div>
      </div>
      <div className="packList">
        {models.map((m) => (
          <button
            key={m}
            aria-pressed={model === m}
            className={model === m ? 'pack selected' : 'pack'}
            disabled={lockedNow}
            onClick={() => {
              choose(m)
              s.setProblem('')
            }}
          >
            <span>
              {modelTitle(m)}
              {s.available.includes(m) && <CheckCircle2 size={16} />}
            </span>
            <small>
              {m === 'base'
                ? 'For lectures'
                : m === 'turbo'
                  ? desktopTurbo
                    ? 'Live on this laptop'
                    : 'Saved audio · laptop'
                  : m === 'small'
                    ? 'Slower · for laptops'
                    : 'Faster on phones'}{' '}
              · {modelSize(m)}
            </small>
          </button>
        ))}
      </div>
      <p>
        {model === 'turbo'
          ? desktopTurbo
            ? 'Turbo is running on this computer. Keep the launcher open. Live text appears in sections with a delay.'
            : s.saved
              ? 'Turbo is saved. Use Transcribe later on a laptop. Select Base or Small for live text.'
              : 'For saved recordings on a laptop with plenty of memory. Can take much longer than playback. Import the 1.09 GB pack by USB or download once on Wi-Fi.'
          : s.saved
            ? 'The selected model is stored in this browser.'
            : model === 'small'
              ? 'Optional larger model for saved lectures. Requires more memory and time. Use Wi-Fi once or import the file.'
              : portable
                ? 'The model is included in the desktop folder. Loading it uses no internet data.'
                : 'Use Wi-Fi once or import a model from another device. The recorder also works without a model.'}
      </p>
      {desktopTurbo && model === 'turbo' ? null : s.busy ? (
        <div className="job">
          <div>
            <LoaderCircle className="spin" />
            {s.stats.msg} {s.stats.percent}%
            <button className="link" onClick={s.abort}>
              Cancel
            </button>
          </div>
          <progress max={100} value={s.stats.percent} />
        </div>
      ) : (
        <div className="packActions">
          <button
            className={s.saved ? 'outline' : 'primary'}
            disabled={lockedNow}
            onClick={() => s.setup(model)}
          >
            {s.saved ? (
              <RefreshCw size={16} />
            ) : (
              <HardDriveDownload size={18} />
            )}
            {s.saved
              ? 'Verify files'
              : portable && bundledModel(model)
                ? 'Load from folder'
                : 'Save for offline use'}
          </button>
          {s.saved ? (
            <button
              className="link"
              disabled={lockedNow}
              onClick={async () => {
                setSaving(true)
                try {
                  download(await exportPack(model), 'Voxa-' + model + '.voxa')
                } catch (e: any) {
                  s.setProblem(e.message)
                } finally {
                  setSaving(false)
                }
              }}
            >
              <Download />
              Save model file
            </button>
          ) : (
            <button
              className="link"
              disabled={lockedNow}
              onClick={() => input.current?.click()}
            >
              <FileInput />
              Import .voxa
            </button>
          )}
        </div>
      )}
      <input
        hidden
        ref={input}
        type="file"
        accept=".voxa,application/octet-stream"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void s.setup(model, f)
          e.target.value = ''
        }}
      />
      {s.problem && (
        <p className="setupError" role="alert">
          {s.problem}
        </p>
      )}
      {!s.busy && s.stats.msg.startsWith(modelTitle(model)) && (
        <p className="success" role="status">
          {s.stats.msg}
        </p>
      )}
      {s.full && (
        <div className="checkRow ok">
          <WifiOff />
          <div>
            <strong>Ready offline</strong>
            <small>
              Recording, noise reduction, transcription and exports are
              available in this browser.
            </small>
          </div>
        </div>
      )}
      {desktopTurbo ? (
        <p>
          Lecturer focus is included. Sample the lecturer in the recorder to
          reduce overlapping voices.
        </p>
      ) : (
        <div className="installTips">
          <ShieldCheck />
          <div>
            <strong>
              Lecturer focus · {s.lecturer ? 'Saved offline' : 'optional'}
            </strong>
            <small>
              {s.lecturer
                ? 'Ready for a voice sample. Only the filter is saved here.'
                : portable
                  ? 'Use the included voice filter without an internet connection.'
                  : 'Separate overlapping speech with a short sample of the lecturer’s voice. The two files total 21.2 MB.'}
            </small>
            <div className="packActions">
              <button
                className="link"
                disabled={lockedNow}
                onClick={() => s.setup('lecturer')}
              >
                {s.lecturer
                  ? 'Verify lecturer filter'
                  : portable
                    ? 'Load lecturer filter'
                    : 'Save lecturer filter'}
              </button>
              {s.lecturer ? (
                <button
                  className="link"
                  disabled={lockedNow}
                  onClick={async () => {
                    setSaving(true)
                    try {
                      download(
                        await exportPack('lecturer'),
                        'Voxa-lecturer.voxa',
                      )
                    } catch (e: any) {
                      s.setProblem(e.message)
                    } finally {
                      setSaving(false)
                    }
                  }}
                >
                  Save filter file
                </button>
              ) : (
                <button
                  className="link"
                  disabled={lockedNow}
                  onClick={() => voiceInput.current?.click()}
                >
                  Import filter
                </button>
              )}
            </div>
            <input
              hidden
              type="file"
              ref={voiceInput}
              aria-label="Import lecturer filter"
              accept=".voxa,application/octet-stream"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void s.setup('lecturer', f)
                e.target.value = ''
              }}
            />
            {s.busy && (
              <small>
                {s.stats.msg} {s.stats.percent}%
              </small>
            )}
            {!s.busy && s.stats.msg.startsWith('Lecturer focus') && (
              <small role="status">{s.stats.msg}</small>
            )}
          </div>
        </div>
      )}
      {!desktopTurbo && (
        <div className="installTips">
          <Smartphone />
          <div>
            <strong>Open from your home screen</strong>
            <small>
              In Chrome, choose Install app or Add to Home screen from the menu.
              On iPhone, use Safari’s Share menu. Check readiness again inside
              the installed app.
            </small>
            {s.canInstall && (
              <button
                className="link"
                onClick={async () => {
                  const event = install
                  install = undefined
                  await event?.prompt()
                  void s.check()
                }}
              >
                Install Voxa
              </button>
            )}
          </div>
        </div>
      )}
      <div className="installTips">
        <ShieldCheck />
        <div>
          <strong>Speaker matching · optional</strong>
          <small>
            {s.speaker
              ? 'Saved for offline use. Choose Focus on a speaker in a recording.'
              : 'Find passages that sound like the lecturer using a clear voice sample. Overlapping voices may still be included. This needs a separate 102 MB download.'}
          </small>
          {!s.speaker && (
            <button
              className="link"
              disabled={lockedNow || !s.online}
              onClick={() => s.setupSpeaker()}
            >
              {s.online ? 'Save speaker model' : 'Connect to Wi-Fi to save'}
            </button>
          )}
        </div>
      </div>
      <small>
        Keep your site data. Browser cleanup can erase files, so download
        important audio separately.
      </small>
    </div>
  )
}
