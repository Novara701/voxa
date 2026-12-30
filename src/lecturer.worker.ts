/// <reference path="../node_modules/onnxruntime-web/types.d.ts" />
// Doom v1 edge mode. Only the Apache 2.0 speaker encoder and separator
// are used. The periodic Hann window is computed locally. No diarization trunk.
import { voiceMask } from './voiceMask'
import * as ort from 'onnxruntime-web'
import { analyse, synthesise } from './fourier'
ort.env.wasm.numThreads = 1
ort.env.wasm.wasmPaths = {
  wasm: new URL(
    '../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm',
    import.meta.url,
  ).href,
}
let encoder: ort.InferenceSession,
  separator: ort.InferenceSession,
  profile: Float32Array | undefined
const win = Float32Array.from(
  { length: 512 },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 512),
)
const tensor = (a: Float32Array, ...dims: number[]) =>
  new ort.Tensor('float32', a, dims)
const constant = (v: number, ...dims: number[]) =>
  tensor(new Float32Array(dims.reduce((a, b) => a * b, 1)).fill(v), ...dims)
const r = new Float32Array(257),
  im = new Float32Array(257)
async function enroll(a: Float32Array) {
  if (a.length < 32000)
    throw Error('Choose at least two seconds of clear speech.')
  const x = a.subarray(0, 80000),
    n = Math.min(500, Math.floor(x.length / 160) + 1)
  const pad = new Float32Array(x.length + 512)
  pad.set(x, 256)
  for (let i = 0; i < 256; i++) {
    pad[255 - i] = x[i + 1]
    pad[256 + x.length + i] = x[x.length - 2 - i]
  }
  const re = new Float32Array(129 * n),
    imag = new Float32Array(129 * n)
  for (let t = 0; t < n; t++) {
    analyse(pad, t * 160, win, r, im, 0)
    for (let k = 0; k < 129; k++) {
      re[k * n + t] = r[k]
      imag[k * n + t] = im[k]
    }
  }
  const feed = {
    real: tensor(re, 1, 129, n),
    imag: tensor(imag, 1, 129, n),
    frame_mask: constant(1, 1, n),
  }
  const result = await encoder.run(feed)
  const p = result.emb.data as Float32Array
  const norm = Math.sqrt(p.reduce((s, x) => s + x * x, 0))
  if (!Number.isFinite(norm) || norm < 1e-7)
    throw Error('Voice sample unclear.')
  profile = p.map((x) => x / norm)
  for (const v of [...Object.values(feed), ...Object.values(result)])
    v.dispose()
}
function initial() {
  return [
    constant(0, 1, 257, 2),
    constant(0, 1, 257, 2),
    constant(0.0001, 1, 1, 1),
    constant(0, 1, 257, 1),
    constant(0.01, 1, 1, 1),
    ...[4, 8, 16, 32, 64, 128, 4, 8].map((n) => constant(0, 31, 256, n)),
    ...Array.from({ length: 16 }, () => constant(0, 1, 4, 95, 64)),
  ]
}
async function isolate(x: Float32Array, id: number) {
  if (!profile) throw Error('Choose the lecturer’s voice again.')
  const delay = 352,
    steps = Math.ceil((x.length + delay) / 640)
  const input = new Float32Array(steps * 640 + 512)
  input.set(x, delay)
  const out = new Float32Array(input.length),
    norm = new Float32Array(input.length)
  const row = new Float32Array(512),
    re = new Float32Array(257 * 4),
    imag = new Float32Array(257 * 4)
  const feed: Record<string, ort.Tensor> = {
    real: tensor(re, 1, 257, 4),
    imag: tensor(imag, 1, 257, 4),
    e_pri: tensor(profile, 1, 256),
    mode_flag: constant(1, 1),
    has_lock: constant(1, 1),
  }
  const names = separator.inputNames.slice(5),
    outputs = separator.outputNames.slice(4)
  let state: ort.Tensor[] = initial()
  let active = 0
  try {
    for (let s = 0; s < steps; s++) {
      for (let j = 0; j < 4; j++) {
        analyse(input, s * 640 + j * 160, win, r, im, 0)
        for (let k = 0; k < 257; k++) {
          re[k * 4 + j] = r[k]
          imag[k * 4 + j] = im[k]
        }
      }
      names.forEach((name, i) => (feed[name] = state[i]))
      const results = await separator.run(feed)
      state.forEach((t) => t.dispose())
      state = outputs.map((name) => results[name])
      const cr = results.clean_real.data as Float32Array,
        ci = results.clean_imag.data as Float32Array
      const vad = results.pri_vad.data as Float32Array
      for (let j = 0; j < 4; j++) {
        if (vad[j] > 0.5) active++
        for (let k = 0; k < 257; k++) {
          r[k] = cr[k * 4 + j]
          im[k] = ci[k * 4 + j]
        }
        synthesise(r, im, 0, row)
        const at = s * 640 + j * 160
        for (let k = 0; k < 512; k++) {
          out[at + k] += row[k] * win[k]
          norm[at + k] += win[k] ** 2
        }
      }
      for (const key of separator.outputNames.slice(0, 4))
        results[key].dispose()
      if (s % 25 === 0) self.postMessage({ id, progress: s / steps })
    }
  } finally {
    state.forEach((t) => t.dispose())
    Object.values(feed)
      .slice(0, 5)
      .forEach((t) => t.dispose())
  }
  const audio = new Float32Array(x.length)
  for (let j = 0; j < x.length; j++)
    audio[j] = Math.min(1, Math.max(-1, out[j + delay] / norm[j + delay]))
  return { audio: voiceMask(x, audio), active }
}
self.onmessage = async ({ data: { id, weights, reference, audio } }) => {
  try {
    if (weights) {
      const options = { executionProviders: ['wasm'], enableCpuMemArena: true }
      encoder = await ort.InferenceSession.create(
        new Uint8Array(weights[0]),
        options,
      )
      separator = await ort.InferenceSession.create(
        new Uint8Array(weights[1]),
        options,
      )
    }
    if (reference) await enroll(reference)
    if (audio) {
      const result = await isolate(audio, id)
      self.postMessage({ id, ...result }, { transfer: [result.audio.buffer] })
    } else self.postMessage({ id, ok: true })
  } catch (err) {
    self.postMessage({ id, error: String(err) })
  }
}
