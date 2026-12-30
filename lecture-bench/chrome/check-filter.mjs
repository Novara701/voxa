import { steadyNoise } from './route.mjs'
import { cleanSpeech } from './gtcrn.mjs'
import { loadGtcrnModule } from '../../node_modules/@sapphi-red/gtcrn-wasm/dist/index.js'
import { readFileSync, writeFileSync } from 'node:fs'
const root = '../../node_modules/@sapphi-red/gtcrn-wasm/dist/'
const module = await loadGtcrnModule({
  wasmBinary: readFileSync(root + 'gtcrn.wasm'),
})
const wet = JSON.parse(readFileSync('base-true.json')),
  dry = JSON.parse(readFileSync('base-false.json'))
const results = []
function read(name) {
  const b = readFileSync('classroom/' + name + '.wav')
  return Float32Array.from(
    new Int16Array(b.buffer, b.byteOffset + 44, (b.length - 44) / 2),
    (x) => x / 32768,
  )
}
function sisdr(y, s) {
  let d = 0,
    e = 0,
    t = 0
  for (let i = 0; i < s.length; i++) {
    d += s[i] * y[i]
    e += s[i] ** 2
    t += y[i] ** 2
  }
  const signal = (d * d) / e
  return 10 * Math.log10(signal / (t - signal))
}
for (let j = 0; j < dry.length; j++) {
  const { i, kind } = dry[j]
  const clean = read('clean' + i),
    mix = read(kind + i)
  const filtered = steadyNoise(mix)
  const out = filtered ? cleanSpeech(module, mix) : mix
  results.push({
    ...(filtered ? wet[j] : dry[j]),
    filtered,
    sdr: kind === 'clean' ? null : sisdr(out, clean),
    snr: kind === 'clean' ? null : sisdr(mix, clean),
  })
}
writeFileSync('adaptive.json', JSON.stringify(results, null, 2))
for (const k of ['clean', 'noisy', 'crowd']) {
  const rows = results.filter((r) => r.kind === k)
  console.log(
    k,
    rows.filter((r) => r.filtered).length,
    rows.reduce((s, r) => s + r.sdr, 0) / rows.length,
    rows.reduce((s, r) => s + r.snr, 0) / rows.length,
  )
}
