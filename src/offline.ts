import speechFiles from './modelFiles.json'
import lecturer from './lecturerFiles.json'
const files = { ...speechFiles, lecturer }
type Pack = keyof typeof files
import { bundledModel, speechSource } from './speechModels'
export { models, type Model } from './speechModels'
export const modelTitle = (m: Pack) =>
  m === 'lecturer'
    ? 'Lecturer focus'
    : m === 'turbo'
      ? 'Whisper Turbo'
      : m === 'small'
        ? 'Whisper Small'
        : m === 'base'
          ? 'Whisper Base'
          : 'Whisper Tiny'
export const portable =
  document.querySelector('meta[name="voxa-portable"]') !== null
const key = (model: Pack, name: string) => {
  if (model === 'lecturer')
    return (
      'https://huggingface.co/saynaai/doom-v1/resolve/a9a99f8f1a1e14cae0ed96a8c28b534097dcb6a6/onnx/' +
      name
    )
  const { repo, revision } = speechSource(model)
  return 'https://huggingface.co/' + repo + '/resolve/' + revision + '/' + name
}
const entries = (m: Pack) =>
  Object.entries(files[m]) as [string, [number, string]][]
const bytes = (m: Pack) => entries(m).reduce((sum, [_, [n]]) => sum + n, 0)
export const modelSize = (m: Pack) =>
  m === 'turbo'
    ? (bytes(m) / 1e9).toFixed(2) + ' GB'
    : Math.ceil(bytes(m) / 1e6) + ' MB'
export async function cachedModel(m: Pack) {
  if (!('caches' in window)) return false
  const cache = await caches.open('transformers-cache')
  const keys = new Set((await cache.keys()).map((k) => k.url))
  return entries(m).every(([path]) => keys.has(key(m, path)))
}
export async function shellReady(): Promise<boolean> {
  const reg = await navigator.serviceWorker?.getRegistration()
  const sw = reg?.active
  if (!sw) return false
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    const timeout = setTimeout(() => {
      channel.port1.close()
      resolve(false)
    }, 3500)
    channel.port1.onmessage = (ev) => {
      clearTimeout(timeout)
      channel.port1.close()
      resolve(!!ev.data?.ready)
    }
    sw.postMessage('check-shell', [channel.port2])
  })
}
async function verify(data: ArrayBuffer, size: number, digest: string) {
  if (data.byteLength !== size) return false
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return (
    Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') === digest
  )
}
// Per-file verification allows an interrupted install to resume at the next file.
export async function prepare(
  m: Pack,
  signal: AbortSignal,
  tick: (text: string, n: number) => void,
  source?: File,
) {
  if (!('caches' in window))
    throw Error(
      'No browser storage. Use a normal Chrome window over HTTPS or localhost.',
    )
  const cache = await caches.open('transformers-cache')
  const total = bytes(m)
  const bundled = portable && (m === 'lecturer' || bundledModel(m))
  if (source && source.size !== total)
    throw Error(
      'This file does not match ' +
        modelTitle(m) +
        '. Select the matching .voxa file.',
    )
  let offset = 0
  const update = (msg: string, loaded = 0) =>
    tick(msg, Math.round((100 * (offset + loaded)) / total))
  for (const [name, [size, hash]] of entries(m)) {
    signal.throwIfAborted()
    const url = key(m, name)
    update('Checking files…')
    const cached = await cache.match(url)
    if (cached && (await verify(await cached.arrayBuffer(), size, hash))) {
      offset += size
      continue
    }
    if (cached) await cache.delete(url)
    let data: ArrayBuffer
    if (source) {
      update('Importing speech model…')
      data = await source.slice(offset, offset + size).arrayBuffer()
    } else {
      const local = bundled ? '/models/' + m + '/' + name : url
      update(
        bundled ? 'Loading from this computer…' : 'Downloading speech model…',
      )
      const result = await fetch(local, { signal, credentials: 'omit' })
      if (!result.ok || !result.body)
        throw Error(
          'Model download unavailable. Retry when connected or import a .voxa file.',
        )
      const reader = result.body.getReader()
      const buffer = new Uint8Array(size)
      let n = 0
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        if (n + chunk.value.length > size) {
          await reader.cancel()
          throw Error('Unexpected file size. Try the offline pack.')
        }
        buffer.set(chunk.value, n)
        n += chunk.value.length
        update(
          bundled ? 'Loading from this computer…' : 'Downloading speech model…',
          n,
        )
      }
      data = buffer.buffer
    }
    signal.throwIfAborted()
    if (!(await verify(data, size, hash)))
      throw Error(
        'Could not verify the model. Please retry or import a complete .voxa file.',
      )
    await cache.put(
      url,
      new Response(data, {
        headers: {
          'Content-Type': name.endsWith('.json')
            ? 'application/json'
            : 'application/octet-stream',
          'Content-Length': String(size),
        },
      }),
    )
    offset += size
  }
  update('Checking speech engine…')
  if (!(await cachedModel(m)))
    throw Error(
      'The model was not saved. Check free space and site storage permissions.',
    )
}
export async function exportPack(model: Pack) {
  const cache = await caches.open('transformers-cache')
  const parts: Blob[] = []
  for (const [filename] of entries(model)) {
    const item = await cache.match(key(model, filename))
    if (!item)
      throw Error('Prepare offline use again to restore missing files.')
    parts.push(await item.blob())
  }
  return new Blob(parts, { type: 'application/octet-stream' })
}

export async function lecturerWeights() {
  const cache = await caches.open('transformers-cache')
  return Promise.all(
    entries('lecturer').map(async ([name, [size, hash]]) => {
      const data = await (
        await cache.match(key('lecturer', name))
      )?.arrayBuffer()
      if (!data || !(await verify(data, size, hash)))
        throw Error('Check the lecturer model in Offline setup.')
      return data
    }),
  )
}
