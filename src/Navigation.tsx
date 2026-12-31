import {
  AudioLines,
  CircleHelp,
  FileText,
  HardDrive,
  Menu,
  Mic,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { size, type Entry } from './storage'

const pages = [
  'Recorder',
  'My recordings',
  'My transcripts',
  'Settings',
] as const
export type Page = (typeof pages)[number]
const compact = matchMedia('(max-width: 960px)')

export function LegalLinks() {
  return (
    <div className="legalLinks">
      <a href="/privacy.html" target="_blank" rel="noreferrer">
        Privacy
      </a>
      <a href="/terms.html" target="_blank" rel="noreferrer">
        Terms
      </a>
      <a href="/license.html" target="_blank" rel="noreferrer">
        License
      </a>
    </div>
  )
}

export function Navigation({
  page,
  go,
  show,
  used,
  drawer,
  openDrawer,
  collapsed,
  collapse,
}: {
  page: Page
  go: (page: Page) => void
  show: (dialog: string) => void
  used: number
  drawer: boolean
  openDrawer: (open: boolean) => void
  collapsed: boolean
  collapse: (collapsed: boolean) => void
}) {
  const [dark, setDark] = useState(
    document.documentElement.dataset.theme === 'dark',
  )
  const opener = useRef<HTMLButtonElement>(null)
  const closer = useRef<HTMLButtonElement>(null)
  const [mobile, setMobile] = useState(compact.matches)
  useEffect(() => {
    const resize = () => {
      setMobile(compact.matches)
      openDrawer(false)
    }
    const changed = () =>
      setDark(document.documentElement.dataset.theme === 'dark')
    compact.addEventListener('change', resize)
    window.addEventListener('storage', changed)
    return () => {
      compact.removeEventListener('change', resize)
      window.removeEventListener('storage', changed)
    }
  }, [openDrawer])
  useEffect(() => {
    if (!drawer) return
    closer.current?.focus()
    return () => opener.current?.focus()
  }, [drawer])
  const expanded = mobile ? drawer : !collapsed
  function toggle() {
    if (mobile) openDrawer(!drawer)
    else {
      localStorage.setItem('voxa.sidebar', collapsed ? 'open' : 'closed')
      collapse(!collapsed)
    }
  }
  function theme() {
    const value = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = value
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#f8f9fd' : '#11131e')
    localStorage.setItem('voxa.theme', value)
    setDark(!dark)
  }
  const dialog = (name: string) => {
    openDrawer(false)
    show(name)
  }
  const brand = (
    <button className="brand" onClick={() => go('Recorder')}>
      <img src="/icon.svg" alt="" />
      Voxa
    </button>
  )
  return (
    <>
      {drawer && (
        <div className="backdrop mobile" onClick={() => openDrawer(false)} />
      )}
      <aside
        id="sidebar"
        className={drawer ? 'open' : ''}
        inert={mobile && !drawer}
      >
        <div className="sideHead">
          {brand}
          <button
            ref={closer}
            className="icon sidebarMenu"
            aria-label={expanded ? 'Close sidebar' : 'Open sidebar'}
            title={expanded ? 'Close sidebar' : 'Open sidebar'}
            aria-controls="sidebar"
            aria-expanded={expanded}
            onClick={toggle}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
        <nav aria-label="Main navigation">
          {pages.map((n, i) => {
            const Icon = [Mic, AudioLines, FileText, Settings][i]
            return (
              <button
                key={n}
                aria-current={page === n ? 'page' : undefined}
                aria-label={n}
                title={n}
                className={page === n ? 'active' : ''}
                onClick={() => go(n)}
              >
                <Icon size={20} />
                <span>{n}</span>
              </button>
            )
          })}
        </nav>
        <div className="bottom">
          <button
            className="storage"
            aria-label="Recording storage"
            title="Recording storage"
            onClick={() => dialog('storage')}
          >
            <HardDrive size={20} />
            <span>
              Saved audio<small>{size(used)} locally</small>
            </span>
          </button>
          <button
            className="help"
            role="switch"
            aria-label="Dark mode"
            aria-checked={dark}
            title={dark ? 'Use light mode' : 'Use dark mode'}
            onClick={theme}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
            <span>Dark mode</span>
            <span aria-hidden="true" className={'toggle ' + (dark ? 'on' : '')}>
              <span />
            </span>
          </button>
          <button
            className="help"
            aria-label="Help & tips"
            title="Help & tips"
            onClick={() => dialog('help')}
          >
            <CircleHelp size={19} />
            <span>Help & tips</span>
          </button>
          <LegalLinks />
        </div>
      </aside>
      <div className="mobile topbar" inert={drawer}>
        <button
          ref={opener}
          className="icon"
          aria-label="Open navigation"
          aria-controls="sidebar"
          aria-expanded={drawer}
          onClick={() => openDrawer(true)}
        >
          <Menu />
        </button>
        {brand}
        <button
          className="icon"
          aria-label="Help"
          onClick={() => dialog('help')}
        >
          <CircleHelp />
        </button>
      </div>
    </>
  )
}

export function StorageDetails({
  items,
  manage,
}: {
  items: Entry[]
  manage: () => void
}) {
  const [estimate, setEstimate] = useState<StorageEstimate>()
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(setEstimate)
      .catch(() => {})
  }, [])
  const samples = items
    .filter((e) => e.sample)
    .reduce((sum, e) => sum + e.size, 0)
  const own = items.filter((e) => !e.sample).reduce((sum, e) => sum + e.size, 0)
  return (
    <>
      <p>
        Voxa saves audio and transcripts in this browser profile on this device.
        Other devices and web addresses have their own libraries.
      </p>
      <dl className="usage">
        <div>
          <dt>Your recordings and imports</dt>
          <dd>{size(own)}</dd>
        </div>
        <div>
          <dt>Sample recordings</dt>
          <dd>{size(samples)}</dd>
        </div>
        {estimate?.usage != null && (
          <div>
            <dt>All site data (estimated)</dt>
            <dd>{size(estimate.usage)}</dd>
          </div>
        )}
        {!!estimate?.quota && (
          <div>
            <dt>Browser limit (estimated)</dt>
            <dd>{size(estimate.quota)}</dd>
          </div>
        )}
      </dl>
      <p>
        All site data includes saved audio, transcripts, the offline app and
        downloaded models. Your browser sets a changing limit based on this
        device. It doesn’t reserve that space or provide cloud storage.
      </p>
      <p>
        Clearing site data can erase your library. Download important recordings
        before clearing it.
      </p>
      <button className="primary" onClick={manage}>
        Manage recordings
      </button>
    </>
  )
}
