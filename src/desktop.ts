// The live launcher injects a fresh session key into an uncached page.
// The hosted site and ordinary desktop edition never send microphone data.
const session =
  location.origin === 'http://127.0.0.1:43873' && location.pathname === '/live'
    ? document.querySelector<HTMLMetaElement>('meta[name="voxa-live"]')?.content
    : ''
export const desktopTurbo = !!session
let current: AbortController | undefined
export function stopDesktop() {
  current?.abort()
}
async function call(
  path: string,
  body: Blob,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  if (!session) throw Error('Open the Turbo launcher.')
  const result = await fetch('/live/' + path, {
    method: 'POST',
    body,
    headers: {
      ...headers,
      'Content-Type': 'application/octet-stream',
      'X-Voxa-Session': session,
    },
    cache: 'no-store',
    mode: 'same-origin',
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (!result.ok)
    throw Error('Check the Turbo launcher and use one tab at a time.')
  return result
}
export async function desktopText(audio: Float32Array, terms: string) {
  if (current) throw Error('Turbo is busy.')
  const request = (current = new AbortController())
  const timeout = setTimeout(() => request.abort(), 90000)
  try {
    const result = await call(
      'text',
      new Blob([audio.slice().buffer]),
      { 'X-Voxa-Terms': encodeURIComponent(terms.slice(0, 900)) },
      request.signal,
    )
    return await result.text()
  } finally {
    clearTimeout(timeout)
    if (current === request) current = undefined
  }
}
export async function desktopFocus(
  reference: Float32Array,
  audio: Float32Array,
  signal: AbortSignal,
) {
  const result = await call(
    'focus',
    new Blob([reference.slice().buffer, audio.slice().buffer]),
    { 'X-Voxa-Reference': String(reference.length) },
    signal,
  )
  const filtered = new Float32Array(await result.arrayBuffer())
  if (filtered.length !== audio.length)
    throw Error('Incomplete voice filter result.')
  return filtered
}
