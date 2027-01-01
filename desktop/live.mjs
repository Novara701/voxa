// Loopback only. Serve the recorder and its in-memory engines from the same
// origin. The launcher checks the pack before it accepts microphone data.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import {
  createReadStream,
  readFileSync,
  readdirSync,
  statSync,
  existsSync,
} from 'node:fs'
import { join, resolve, extname } from 'node:path'
import { availableParallelism } from 'node:os'
import { fork, spawn } from 'node:child_process'
import * as ort from 'onnxruntime-node'
import { createLecturer } from '../src/lecturerCore.ts'
import { coursePrompt } from '../src/terms.ts'
import lecturerFiles from '../src/lecturerFiles.json'
import { withSpeechPack } from './speech.mjs'

const addr = '127.0.0.1:43873'
const origin = 'http://' + addr
const page = origin + '/live'
const token = randomBytes(24).toString('hex')
const dir = resolve(process.argv[3] || 'portable/app')
const pack = resolve(process.argv[2] || 'Voxa-Turbo.voxa')
const types = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain',
  '.json': 'application/json',
}
const filter = createLecturer(ort)
async function loadFilter() {
  const weights = Object.entries(lecturerFiles).map(
    ([name, [size, digest]]) => {
      const bytes = readFileSync(join(dir, 'models/lecturer', name))
      if (
        bytes.length !== size ||
        createHash('sha256').update(bytes).digest('hex') !== digest
      )
        throw Error('Check the lecturer model in the desktop folder.')
      return bytes
    },
  )
  await filter.load(weights, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  })
}
async function serve(recognize) {
  await loadFilter()
  const files = new Map()
  for (const file of readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name)
    files.set(path.slice(dir.length).replaceAll('\\', '/'), path)
  }
  const html = readFileSync(join(dir, 'index.html'), 'utf8').replace(
    '<head>',
    '<head><meta name="voxa-live" content="' + token + '">',
  )
  const running = new Set()
  const server = createServer(async (req, res) => {
    const reply = (status, body = '') => {
      res.writeHead(status)
      res.end(body)
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const url = req.url.split('?')[0]
    if (
      req.headers.host !== addr ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return reply(403)
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url === '/' || url === '/live') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        if (url === '/') {
          res.setHeader('Location', '/live')
          return reply(302, '')
        }
        return reply(200, html)
      }
      const file = files.get(url)
      if (!file || !existsSync(file)) return reply(404)
      res.setHeader(
        'Content-Type',
        types[extname(file)] || 'application/octet-stream',
      )
      res.setHeader('Content-Length', statSync(file).size)
      if (req.method === 'HEAD') return reply(200)
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
      return
    }
    if (req.method !== 'POST' || !['/live/focus', '/live/text'].includes(url))
      return reply(404)
    if (
      req.headers.origin !== origin ||
      req.headers['x-voxa-session'] !== token ||
      req.headers['content-type'] !== 'application/octet-stream'
    )
      return reply(403)
    const size = Number(req.headers['content-length'])
    if (
      !Number.isSafeInteger(size) ||
      size < 4 ||
      size > 29 * 16000 * 4 ||
      size % 4
    )
      return reply(400)
    if (running.has(url)) return reply(409)
    running.add(url)
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const bytes = Buffer.concat(chunks)
      const data = new Float32Array(
        bytes.buffer,
        bytes.byteOffset,
        bytes.length / 4,
      )
      if (bytes.length !== size || !data.every(Number.isFinite))
        return reply(400)
      const start = performance.now()
      const focused = url === '/live/focus'
      const n = focused ? Number(req.headers['x-voxa-reference']) : 0
      if (
        !Number.isInteger(n) ||
        (focused && (n < 32000 || n > 80000)) ||
        data.length <= n ||
        data.length - n > 24 * 16000
      )
        return reply(400)
      const audio = data.subarray(n)
      if (focused) {
        await filter.enroll(data.subarray(0, n))
        const result = await filter.isolate(audio, () => {})
        if (result.active < 8) result.audio.fill(0)
        res.setHeader('Content-Type', 'application/octet-stream')
        reply(200, Buffer.from(result.audio.buffer))
      } else {
        const terms = decodeURIComponent(
          req.headers['x-voxa-terms'] || '',
        ).slice(0, 900)
        const text = await recognize(audio, terms)
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        reply(200, /(.{9,}?)\1{2,}/i.test(text) ? '[unclear]' : text)
      }
      if (process.env.VOXA_TIMINGS)
        console.log(
          url,
          (audio.length / 16000).toFixed(2),
          ((performance.now() - start) / 1000).toFixed(2),
        )
    } catch {
      if (!res.headersSent) reply(500)
    } finally {
      if (url === '/live/focus') filter.clear()
      running.delete(url)
    }
  })
  await new Promise((done, fail) => {
    server.on('error', fail)
    server.listen(43873, '127.0.0.1', () => {
      console.log(
        'Turbo is ready. Open ' +
          page +
          ' and keep this window open. Press Ctrl+C after saving.',
      )
      if (!process.env.VOXA_NO_OPEN) {
        const [cmd, ...args] =
          process.platform === 'win32'
            ? ['rundll32', 'url.dll,FileProtocolHandler']
            : process.platform === 'darwin'
              ? ['open']
              : ['xdg-open']
        spawn(cmd, [...args, page], { stdio: 'ignore' })
          .on('error', () => {})
          .unref()
      }
    })
    const stop = () => server.close(done)
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  })
}
if (!existsSync(pack))
  throw Error('Place Voxa-Turbo.voxa beside the launcher or supply its path.')
// Native model calls block the JS thread. Keep the separator and loopback
// server responsive while Turbo is decoding the previous section.
async function runDecoder(recognize) {
  await new Promise((done) => {
    process.on('message', async ({ audio, terms }) => {
      try {
        const text = await recognize(audio, (tokenizer) =>
          coursePrompt(tokenizer, terms, true),
        )
        if (process.connected) process.send({ text })
      } catch {
        if (process.connected) process.send({ error: true })
      }
    })
    const close = () => {
      if (process.connected) process.disconnect()
      done()
    }
    process.once('disconnect', done)
    process.once('SIGINT', close)
    process.once('SIGTERM', close)
    process.send({ ready: true })
  })
}
async function start() {
  console.log('Checking and loading Turbo on this computer…')
  const child = fork(new URL(import.meta.url), [pack, dir, '--decoder'], {
    serialization: 'advanced',
  })
  let pending
  let stopped = false
  function response() {
    if (stopped || pending) return Promise.reject(Error('Decoder unavailable'))
    return new Promise((resolve, reject) => {
      pending = { resolve, reject }
    })
  }
  function fail() {
    stopped = true
    pending?.reject(Error('Turbo stopped. Reopen the launcher.'))
    pending = undefined
  }
  child.on('message', (msg) => {
    const request = pending
    pending = undefined
    if (msg.error) request?.reject(Error('Recognition failed'))
    else request?.resolve(msg)
  })
  child.on('exit', fail)
  child.on('error', fail)
  try {
    const result = await response()
    if (!result.ready) throw Error('Could not load Turbo.')
    await serve(async (audio, terms) => {
      if (stopped || pending || !child.connected)
        throw Error('Decoder unavailable')
      const result = response()
      child.send({ audio, terms }, (err) => {
        if (err) fail()
      })
      return (await result).text
    })
  } finally {
    if (child.connected) child.disconnect()
  }
}
if (process.argv[4] === '--decoder' && process.send) {
  await withSpeechPack(pack, runDecoder, {
    threads: Math.min(4, availableParallelism()),
    requiredModel: 'turbo',
  })
} else await start()
