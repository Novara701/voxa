// Adapted FFT routines from Sayna AI's Doom browser reference (Apache 2.0).
// Copyright 2026 Tigran Bayburtsyan. Modified for TypeScript and worker use.
const N_FFT = 512
const N_BINS = 257
const HOP = 160
const SAMPLE_RATE = 16000

// --- Precomputed 512-point radix-2 FFT tables ---
const BITREV = new Uint16Array(N_FFT)
const TW_COS = new Float32Array(N_FFT / 2)
const TW_SIN = new Float32Array(N_FFT / 2)
;(() => {
  for (let i = 0; i < N_FFT; i++) {
    let x = i
    let r = 0
    for (let b = 0; b < 9; b++) {
      r = (r << 1) | (x & 1)
      x >>= 1
    }
    BITREV[i] = r
  }
  for (let k = 0; k < N_FFT / 2; k++) {
    const ang = (2 * Math.PI * k) / N_FFT
    TW_COS[k] = Math.cos(ang)
    TW_SIN[k] = Math.sin(ang)
  }
})()

const _fftRe = new Float32Array(N_FFT)
const _fftIm = new Float32Array(N_FFT)

function fft512InPlace(re: Float32Array, im: Float32Array, inverse: boolean) {
  for (let i = 0; i < N_FFT; i++) {
    const j = BITREV[i]
    if (i < j) {
      let t = re[i]
      re[i] = re[j]
      re[j] = t
      t = im[i]
      im[i] = im[j]
      im[j] = t
    }
  }
  const sign = inverse ? 1 : -1
  for (let len = 2; len <= N_FFT; len <<= 1) {
    const half = len >> 1
    const step = N_FFT / len
    for (let i = 0; i < N_FFT; i += len) {
      for (let j = 0; j < half; j++) {
        const idx = j * step
        const wr = TW_COS[idx]
        const wi = sign * TW_SIN[idx]
        const u = i + j
        const v = u + half
        const tr = wr * re[v] - wi * im[v]
        const ti = wr * im[v] + wi * re[v]
        re[v] = re[u] - tr
        im[v] = im[u] - ti
        re[u] += tr
        im[u] += ti
      }
    }
  }
  if (inverse) {
    const invN = 1.0 / N_FFT
    for (let i = 0; i < N_FFT; i++) {
      re[i] *= invN
      im[i] *= invN
    }
  }
}

export function analyse(
  signal: Float32Array,
  offset: number,
  win: Float32Array,
  outRe: Float32Array,
  outIm: Float32Array,
  outOffset: number,
) {
  for (let i = 0; i < N_FFT; i++) {
    _fftRe[i] = signal[offset + i] * win[i]
    _fftIm[i] = 0.0
  }
  fft512InPlace(_fftRe, _fftIm, false)
  for (let k = 0; k < N_BINS; k++) {
    outRe[outOffset + k] = _fftRe[k]
    outIm[outOffset + k] = _fftIm[k]
  }
}

export function synthesise(
  binsRe: Float32Array,
  binsIm: Float32Array,
  inOffset: number,
  outTime: Float32Array,
) {
  _fftRe[0] = binsRe[inOffset]
  _fftIm[0] = 0.0
  _fftRe[256] = binsRe[inOffset + 256]
  _fftIm[256] = 0.0
  for (let k = 1; k < 256; k++) {
    const r = binsRe[inOffset + k]
    const im = binsIm[inOffset + k]
    _fftRe[k] = r
    _fftIm[k] = im
    _fftRe[N_FFT - k] = r
    _fftIm[N_FFT - k] = -im
  }
  fft512InPlace(_fftRe, _fftIm, true)
  for (let i = 0; i < N_FFT; i++) {
    outTime[i] = _fftRe[i]
  }
}
