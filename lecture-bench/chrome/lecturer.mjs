import { chromium } from 'playwright-core'
import {
  statSync,
  createReadStream,
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
const folder = resolve('classroom')
const dist = resolve('../../dist')
const modelDir = resolve(process.env.VOXA_MODELS_DIR || '../../models')
const getWorker = (type) =>
  readdirSync(dist + '/assets').find((f) => f.startsWith(type + '.worker-'))
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/') {
    res.setHeader('content-type', 'text/html')
    res.end('<title>Voxa test</title>')
    return
  }
  if (
    path.startsWith('/models/') &&
    !path.includes('..') &&
    !path.includes('//') &&
    existsSync(resolve(modelDir, path.slice(8)))
  ) {
    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader(
      'Content-Length',
      statSync(resolve(modelDir, path.slice(8))).size,
    )
    createReadStream(resolve(modelDir, path.slice(8))).pipe(res)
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
await new Promise((r) => server.listen(4971, '127.0.0.1', r))
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
  args: ['--disable-dev-shm-usage'],
})
try {
  const p = await b.newPage()
  p.on('console', (m) => console.log(m.text().slice(0, 180)))
  p.on('pageerror', (e) => console.log(e.message))
  await p.goto('http://127.0.0.1:4971')
  await p.evaluate(async () => {
    const cache = await caches.open('transformers-cache')
    for (const model of ['base', 'small'])
      for (const path of [
        'config.json',
        'generation_config.json',
        'preprocessor_config.json',
        'tokenizer.json',
        'tokenizer_config.json',
        'onnx/decoder_model_merged_quantized.onnx',
        'onnx/encoder_model_quantized.onnx',
      ]) {
        const response = await fetch(
          '/models/Xenova/whisper-' + model + '.en/' + path,
        )
        await cache.put(
          'https://huggingface.co/Xenova/whisper-' +
            model +
            '.en/resolve/main/' +
            path,
          response,
        )
      }
  })
  console.log('Cached locally')
  const model = process.argv[2] || 'small',
    test = process.argv[3] || 'focused'
  if (
    !['base', 'small'].includes(model) ||
    !['focused', 'dry', 'close'].includes(test)
  )
    throw Error('Choose base or small and focused, dry or close')
  await p.evaluate(
    async ([wh, lec, model, test]) => {
      const worker = (path) => new Worker(path, { type: 'module' })
      const w = worker('/assets/' + wh),
        sep = worker('/assets/' + lec)
      const job = (worker, data) =>
        new Promise((yes, no) => {
          worker.onmessage = ({ data: d }) => {
            if (d.error) no(Error(d.error))
            else if (d.mb === undefined && d.progress === undefined) yes(d)
          }
          worker.onerror = (e) => no(Error(e.message))
          worker.postMessage({ id: 1, ...data })
        })
      const get = async (path) => (await fetch(path)).arrayBuffer()
      const weights = await Promise.all(
        ['doom_spk_enc_v1_fp32.onnx', 'doom_tse_v1_40ms_int8.onnx'].map((x) =>
          get('/models/saynaai/doom-v1/onnx/' + x),
        ),
      )
      await job(sep, { weights })
      console.log('SEPARATOR READY')
      const read = async (name) =>
        (
          await new OfflineAudioContext(1, 1, 16000).decodeAudioData(
            await get('/' + name + '.wav'),
          )
        ).getChannelData(0)
      const extract = async (i) => {
        const target = await read('clean' + i),
          mix = await read((test === 'close' ? 'close' : 'crowd') + i)
        if (test !== 'focused') return { out: mix, stats: { i } }
        const half = Math.floor(mix.length / 2)
        const out = new Float32Array(mix.length)
        const start = performance.now()
        const active = []
        for (const [left, right, reference] of [
          [0, half, target.slice(half)],
          [half, mix.length, target.slice(0, half)],
        ]) {
          const d = await job(sep, { reference, audio: mix.slice(left, right) })
          if (d.active >= 8) out.set(d.audio, left)
          active.push(d.active)
        }
        const ms = Math.round(performance.now() - start)
        function sdr(a) {
          let d = 0,
            x = 0,
            y = 0
          for (let j = 0; j < target.length; j++) {
            d += target[j] * a[j]
            x += target[j] ** 2
            y += a[j] ** 2
          }
          return 10 * Math.log10((d * d) / (x * y - d * d))
        }
        const stats = {
          i,
          active,
          before: sdr(mix),
          after: sdr(out),
          ms,
          sec: mix.length / 16000,
        }
        console.log(JSON.stringify(stats))

        return { stats, out }
      }
      let next = extract(0),
        final
      window.run = async (i) => {
        const { stats, out } = await next
        if (i < 9) next = extract(i + 1)
        else final = out
        const data = await job(w, { model, audio: out })
        return { ...stats, kind: 'crowd', text: data.text }
      }
    },
    [getWorker('whisper'), getWorker('lecturer'), model, test],
  )
  const results = []
  for (let i = 0; i < 10; i++) {
    const r = await p.evaluate((i) => window.run(i), i)
    console.log(i, r.text)
    results.push(r)
    writeFileSync(
      model + '-' + test + '-rerun.json',
      JSON.stringify(results, null, 2),
    )
  }
} finally {
  server.close()
  await b.close()
}
