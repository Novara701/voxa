import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
const folder = resolve('classroom')
const dist = resolve('../../dist')
const getWorker = (type) =>
  readdirSync(dist + '/assets').find((f) => f.startsWith(type + '.worker-'))
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/') {
    res.setHeader('content-type', 'text/html')
    res.end('<title>Voxa test</title>')
    return
  }
  const src = path.startsWith('/assets/') ? dist + path : folder + path
  if (path.includes('..') || !existsSync(src)) {
    res.writeHead(404).end()
    return
  }
  res.setHeader(
    'Content-Type',
    path.endsWith('wasm')
      ? 'application/wasm'
      : path.endsWith('js')
        ? 'application/javascript'
        : 'audio/wav',
  )
  res.end(readFileSync(src))
})
await new Promise((r) => server.listen(4919, '127.0.0.1', r))
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
  args: ['--disable-dev-shm-usage'],
})
try {
  const p = await b.newPage()
  p.on('console', (m) => console.log(m.text().slice(0, 180)))
  p.on('pageerror', (e) => console.log(e.message))
  await p.route('https://huggingface.co/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      '/resolve/main/',
      '/',
    )
    const f = resolve((process.env.VOXA_MODELS_DIR || 'models') + path)
    if (!existsSync(f)) {
      console.log(path)
      await route.abort()
      return
    }
    await route.fulfill({
      path: f,
      headers: {
        'access-control-allow-origin': '*',
        'content-type': f.endsWith('json')
          ? 'application/json'
          : 'application/octet-stream',
      },
    })
  })
  await p.goto('http://127.0.0.1:4919')
  await p.evaluate(
    ([wh, ns]) => {
      const make = (path) => new Worker('/assets/' + path, { type: 'module' })
      window.run = async (model, name, clean, terms) => {
        if (window.last !== model) {
          window.w?.terminate()
          window.w = make(wh)
          window.last = model
        }
        window.n ??= make(ns)
        const job = (worker, data) =>
          new Promise((yes, no) => {
            worker.onmessage = ({ data: d }) => {
              if (d.error) no(Error(d.error))
              else if (d.mb === undefined) yes(d)
            }
            worker.onerror = (e) => no(Error(e.message))
            worker.postMessage({ id: 1, ...data })
          })
        const bytes = await (await fetch('/' + name + '.wav')).arrayBuffer()
        const a = (
          await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes)
        ).getChannelData(0)
        const audio = clean ? (await job(window.n, { audio: a })).output : a
        const t = performance.now()
        const output = await job(w, { model, audio, terms })
        return { text: output.text, ms: Math.round(performance.now() - t) }
      }
    },
    [getWorker('whisper'), getWorker('noise')],
  )
  const refs = JSON.parse(readFileSync(folder + '/references.json', 'utf8'))
  const terms = process.argv.includes('terms')
    ? 'Niger, Niger Delta, Lagos, Abuja, Ogun, Igbo, Yoruba, Hausa, Akwa Ibom, Bayelsa, Benue, Efik, Ibibio, Arochukwu, Onitsha, Kaduna, Kano, Nigeria, Kwara, Enugu, Anambra, Lekki, Ijaw, Port Harcourt'
    : ''
  const out = []
  for (const [model, clean] of [[process.argv[2], process.argv[3] === 'wet']])
    for (const kind of terms ? ['clean'] : ['noisy', 'crowd', 'clean'])
      for (let i = 0; i < refs.length; i++) {
        const data = await p.evaluate(
          (args) => window.run(...args),
          [model, kind + i, clean, terms],
        )
        console.log(model, clean, kind, i, data.text)
        out.push({ model, clean, kind, i, ...data })
        writeFileSync(
          terms ? 'prompt.json' : model + '-' + clean + '.json',
          JSON.stringify(out, null, 2),
        )
      }
} finally {
  server.close()
  await b.close()
}
