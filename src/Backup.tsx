import { useEffect, useState } from 'react'
import { type Entry, read, save } from './storage'
type Remote = { id: string; meta: Entry; status: string }
async function api(path: string, method = 'GET', data?: unknown) {
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'X-Voxa': '1' },
    cache: 'no-store',
    body: data instanceof Blob ? data : JSON.stringify(data),
  })
  if (response.headers.get('Content-Type')?.startsWith('audio/'))
    return response.blob()
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Server request failed.')
  return result
}
export function Backup({
  items,
  refresh,
}: {
  items: Entry[]
  refresh: () => Promise<void>
}) {
  const [user, setUser] = useState<string | null>(null),
    [signup, register] = useState(false),
    [remote, setRemote] = useState<Remote[]>([]),
    [busy, setBusy] = useState(false),
    [info, tell] = useState(''),
    [local, choose] = useState('')
  async function load() {
    setRemote(await api('objects'))
  }
  useEffect(() => {
    api('session')
      .then((s) => {
        if (s.service === 'voxa') {
          setUser(s.name || '')
          if (s.name) return load()
        }
      })
      .catch(() => {})
  }, [])
  useEffect(() => {
    if (remote.some((x) => ['queued', 'running'].includes(x.status))) {
      const t = setInterval(
        () => load().catch(() => tell('Server offline')),
        4000,
      )
      return () => clearInterval(t)
    }
  }, [remote])
  if (user === null) return null
  async function act(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    tell('')
    try {
      await fn()
    } catch (e: any) {
      tell(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card info backup">
      <h2>Private server</h2>
      <p>
        Only recordings you explicitly back up are sent to this server. Signing
        out leaves local recordings in this browser.
      </p>
      {user ? (
        <>
          <div className="between">
            <strong>{user}</strong>
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  await api('logout', 'POST')
                  setUser('')
                  setRemote([])
                })
              }
            >
              Sign out
            </button>
          </div>
          <div className="actions">
            <select
              aria-label="Recording for backup"
              value={local}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose recording</option>
              {items.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <button
              className="primary"
              disabled={busy || !local}
              onClick={() =>
                act(async () => {
                  const e = items.find((x) => x.id === local)!
                  const blob = await read(e)
                  const { id } = await api('objects', 'POST', e)
                  try {
                    await api('objects/' + id, 'PUT', blob)
                  } catch (err) {
                    await api('objects/' + id, 'DELETE')
                    throw err
                  }
                  await load()
                  tell('Backup saved.')
                })
              }
            >
              Back up
            </button>
          </div>
          {remote.map((o) => (
            <div key={o.id} className="remote">
              <strong>{o.meta.title}</strong>
              <small> · {o.status}</small>
              <div className="actions">
                <button
                  disabled={busy || o.status === 'uploading'}
                  className="link"
                  onClick={() =>
                    act(async () => {
                      const blob = await api('objects/' + o.id)
                      await save(
                        {
                          ...o.meta,
                          id: crypto.randomUUID(),
                          date: Date.now(),
                          title: o.meta.title + ' (restored)',
                        },
                        blob,
                      )
                      await refresh()
                      tell('Restored a local copy.')
                    })
                  }
                >
                  Restore copy
                </button>
                {['saved', 'failed'].includes(o.status) &&
                  !o.meta.transcript && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          await api('objects/' + o.id + '/transcribe', 'POST')
                          await load()
                        })
                      }
                    >
                      Transcribe on server
                    </button>
                  )}
                <button
                  disabled={busy}
                  className="danger"
                  onClick={() => {
                    if (confirm('Permanently delete this server copy?'))
                      void act(async () => {
                        await api('objects/' + o.id, 'DELETE')
                        await load()
                      })
                  }}
                >
                  Delete backup
                </button>
              </div>
            </div>
          ))}
        </>
      ) : (
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            const data = Object.fromEntries(new FormData(ev.currentTarget))
            void act(async () => {
              const s = await api(signup ? 'signup' : 'login', 'POST', data)
              setUser(s.name)
              await load()
            })
          }}
        >
          <input
            autoComplete="username"
            name="name"
            placeholder="Username"
            aria-label="Username"
            required
          />
          <input
            type="password"
            name="password"
            aria-label="Password"
            placeholder="Password (12 or more characters)"
            autoComplete={signup ? 'new-password' : 'current-password'}
            minLength={12}
            required
          />
          {signup && (
            <input
              name="invite"
              type="password"
              placeholder="Server invitation code"
              aria-label="Invitation"
              required
            />
          )}
          <div className="actions">
            <button className="primary" disabled={busy}>
              {signup ? 'Create account' : 'Sign in'}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => register(!signup)}
            >
              {signup ? 'Sign in instead' : 'Create account'}
            </button>
          </div>
        </form>
      )}
      {info && <p role="status">{info}</p>}
    </div>
  )
}
