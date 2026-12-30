import { GtcrnProcessor, type GtcrnModule } from '@sapphi-red/gtcrn-wasm'

// 16 ms frames at 16 kHz. GTCRN overlaps adjacent frames and emits the
// preceding frame. Keep a little of the aligned original for quiet consonants.
export function cleanSpeech(module: GtcrnModule, a: Float32Array, wet = 0.9) {
  const processor = new GtcrnProcessor(module)
  const frame = new Float32Array(256)
  const output = new Float32Array(a.length)
  try {
    for (let i = 0; i < a.length + 256; i += 256) {
      frame.fill(0)
      frame.set(a.subarray(i, i + 256))
      const result = processor.process(frame)
      if (i === 0) continue
      for (let j = 0; j < 256 && i - 256 + j < a.length; j++) {
        const k = i - 256 + j
        output[k] = result[j] * wet + a[k] * (1 - wet)
      }
    }
  } finally {
    processor.destroy()
  }
  return output
}
