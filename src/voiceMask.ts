import { analyse, synthesise } from './fourier'

// Keep original phase and a floor under every frequency band. Replacing
// everything with the separator output can erase unfamiliar consonants.
export function voiceMask(input: Float32Array, estimate: Float32Array) {
  const delay = 352
  const x = new Float32Array(input.length + delay + 512),
    y = new Float32Array(x.length)
  x.set(input, delay)
  y.set(estimate, delay)
  const hann = Float32Array.from(
    { length: 512 },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 512),
  )
  const sum = new Float32Array(x.length),
    norm = new Float32Array(x.length),
    frame = new Float32Array(512)
  const [r, im, yr, yi] = Array.from({ length: 4 }, () => new Float32Array(257))
  for (let at = 0; at + 512 <= x.length; at += 160) {
    analyse(x, at, hann, r, im, 0)
    analyse(y, at, hann, yr, yi, 0)
    for (let k = 0; k < 257; k++) {
      const ratio = Math.hypot(yr[k], yi[k]) / (Math.hypot(r[k], im[k]) + 1e-6)
      const gain = 0.35 + 0.65 * Math.sqrt(Math.min(1, ratio))
      r[k] *= gain
      im[k] *= gain
    }
    synthesise(r, im, 0, frame)
    for (let i = 0; i < 512; i++) {
      sum[at + i] += frame[i] * hann[i]
      norm[at + i] += hann[i] ** 2
    }
  }
  const result = new Float32Array(input.length)
  for (let i = 0; i < input.length; i++)
    result[i] = Math.min(1, Math.max(-1, sum[i + delay] / norm[i + delay]))
  return result
}
