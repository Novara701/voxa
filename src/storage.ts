export type Mode = 'Live transcription' | 'Record only' | 'Transcribe later'
export type Entry = {
  id: string
  title: string
  date: number
  duration: number
  size: number
  type: string
  mode: Mode
  transcript: string
  original?: string
  previous?: { text: string; focused: boolean }
  partial?: boolean
  sample?: boolean
  active?: boolean
  lecture?: boolean
  lecturerFocus?: boolean
  peaks?: number[]
}
export type Prefs = {
  quality: number
  noise: 'Off' | 'Standard' | 'Strong'
  device: string
  model: 'tiny' | 'base' | 'small' | 'turbo'
  focus: boolean
  lecture: boolean
  terms: string
}
export const defaults: Prefs = {
  quality: 40000,
  noise: 'Standard',
  device: '',
  model: 'base',
  focus: false,
  lecture: true,
  terms: '',
}
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('voxa-library', 1)
  req.onupgradeneeded = () => {
    req.result.createObjectStore('entries', { keyPath: 'id' })
    req.result.createObjectStore('audio')
  }
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
export async function save(entry: Entry, chunk?: Blob, seq = 0) {
  const tx = (await db).transaction(['entries', 'audio'], 'readwrite')
  tx.objectStore('entries').put(entry)
  if (chunk) tx.objectStore('audio').put(chunk, [entry.id, seq])
  return complete(tx)
}
function complete(tx: IDBTransaction) {
  return new Promise<void>((yes, no) => {
    tx.oncomplete = () => yes()
    tx.onabort = () => no(tx.error)
  })
}
const range = (id: string) =>
  IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])
export async function remove(id: string) {
  const tx = (await db).transaction(['entries', 'audio'], 'readwrite')
  tx.objectStore('entries').delete(id)
  tx.objectStore('audio').delete(range(id))
  return complete(tx)
}
export async function all(): Promise<Entry[]> {
  const req = (await db).transaction('entries').objectStore('entries').getAll()
  return new Promise((res, rej) => {
    req.onsuccess = () =>
      res(req.result.sort((a: Entry, b: Entry) => b.date - a.date))
    req.onerror = () => rej(req.error)
  })
}
export async function read(e: Entry): Promise<Blob> {
  const req = (await db)
    .transaction('audio')
    .objectStore('audio')
    .getAll(range(e.id))
  return new Promise((res, rej) => {
    req.onsuccess = () =>
      req.result.length
        ? res(new Blob(req.result, { type: e.type }))
        : rej(Error('Audio unavailable'))
    req.onerror = () => rej(req.error)
  })
}
export function size(bytes: number) {
  const unit = bytes >= 1e9 ? 'GB' : bytes >= 1e6 ? 'MB' : 'KB'
  return (
    +(bytes / (unit === 'GB' ? 1e9 : unit === 'MB' ? 1e6 : 1e3)).toFixed(2) +
    ' ' +
    unit
  )
}
export function time(sec: number, full = false) {
  const n = Math.floor(sec)
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .slice(full || n >= 3600 ? 0 : 1)
    .map((x) => String(x).padStart(2, '0'))
    .join(':')
}
export function download(file: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name.replace(/[\\/:*?"<>|]/g, '-')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function extension(type: string) {
  return type.includes('mp4')
    ? 'm4a'
    : type.includes('mpeg')
      ? 'mp3'
      : type.split('/')[1]?.split(';')[0] || 'webm'
}
