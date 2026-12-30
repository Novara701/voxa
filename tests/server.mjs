import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
const origin = 'http://127.0.0.1:4174'
let cookie = ''
async function api(p, method = 'GET', data, status = 200) {
  const r = await fetch(origin + '/api/' + p, {
    method,
    headers: { Origin: origin, 'X-Voxa': '1', cookie },
    body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
  })
  assert.equal(r.status, status, p + ' ' + r.status)
  if (r.headers.has('set-cookie'))
    cookie = r.headers.get('set-cookie').split(';')[0]
  return r.headers.get('content-type').includes('audio')
    ? Buffer.from(await r.arrayBuffer())
    : r.json()
}
const user = () => ({
  name: 'user_' + randomBytes(6).toString('hex'),
  password: randomBytes(20).toString('hex'),
  invite: process.env.VOXA_INVITE,
})
const a = user()
await api('signup', 'POST', a)
const data = readFileSync('public/clip-1.mp3')
const { id } = await api(
  'objects',
  'POST',
  { title: 'Test', transcript: '', type: 'audio/mpeg', size: data.length },
  201,
)
await api('objects/' + id, 'PUT', data)
assert.deepEqual(await api('objects/' + id), data)
await api('logout', 'POST')
await api('objects', 'GET', undefined, 401)
await api('signup', 'POST', user())
assert.deepEqual(await api('objects'), [])
await api('objects/' + id, 'GET', undefined, 404)
await api('login', 'POST', a)
await api('objects/' + id + '/transcribe', 'POST', undefined, 202)
for (let i = 0; i < 40; i++) {
  const [obj] = await api('objects')
  if (!['running', 'queued'].includes(obj.status)) {
    assert.equal(obj.status, 'saved')
    assert.ok(obj.meta.transcript)
    console.log('Worker', obj.status, obj.meta.transcript)
    break
  }
  await new Promise((r) => setTimeout(r, 500))
}
await api('objects/' + id, 'DELETE')
assert.deepEqual(await api('objects'), [])
console.log(
  'Account, upload, streaming, isolation, sign-out, job queue and deletion checks complete',
)
