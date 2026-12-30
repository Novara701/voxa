import {
  loadRnnoise,
  RnnoiseWorkletNode,
} from '@sapphi-red/web-noise-suppressor'
import url from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url'
import simdUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url'
import worklet from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url'
import type { Prefs } from './storage'
export async function capture(p: Prefs, frame: (a: Float32Array) => void) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error('Use a browser with microphone access over HTTPS or localhost.')
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      deviceId: p.device ? { exact: p.device } : undefined,
      noiseSuppression: !p.lecture && p.noise !== 'Off',
      echoCancellation: !p.lecture && p.noise !== 'Off',
      autoGainControl: !p.focus && !p.lecture,
    },
  })
  let ctx: AudioContext | undefined,
    denoise: RnnoiseWorkletNode | undefined,
    output = stream
  const close = () => {
    stream.getTracks().forEach((t) => t.stop())
    output.getTracks().forEach((t) => t.stop())
    denoise?.destroy()
    void ctx?.close()
  }
  let processing = p.lecture
      ? 'Lecture · original saved'
      : stream.getAudioTracks()[0].getSettings().noiseSuppression
        ? 'Browser suppression'
        : 'Microphone audio',
    connected = false
  try {
    try {
      ctx = new AudioContext({ sampleRate: 48000 })
    } catch {
      ctx = new AudioContext()
    }
    await ctx.resume()
    let source: AudioNode = ctx.createMediaStreamSource(stream)
    if (!p.lecture && p.noise === 'Strong' && ctx.sampleRate === 48000) {
      try {
        await ctx.audioWorklet.addModule(worklet)
        denoise = new RnnoiseWorkletNode(ctx, {
          maxChannels: 1,
          wasmBinary: await loadRnnoise({ url, simdUrl }),
        })
        source.connect(denoise)
        source = denoise
        processing = 'RNNoise active'
      } catch {
        processing += ' · RNNoise unavailable'
      }
    }
    if (p.focus && !p.lecture) {
      const high = ctx.createBiquadFilter()
      high.type = 'highpass'
      high.frequency.value = 120
      source.connect(high)
      source = high
      processing += ' · Near mic'
    }
    if (denoise || (p.focus && !p.lecture)) {
      const dest = ctx.createMediaStreamDestination()
      dest.channelCount = 1
      source.connect(dest)
      output = dest.stream
    }
    // Limit aliasing before the worklet's 48 to 16 kHz conversion.
    if (p.lecture) {
      for (let i = 0; i < 2; i++) {
        const low = ctx.createBiquadFilter()
        low.type = 'lowpass'
        low.frequency.value = 7350
        low.Q.value = i ? 2.32 : -5.33
        source.connect(low)
        source = low
      }
    }
    await ctx.audioWorklet.addModule('/capture.js')
    const tap = new AudioWorkletNode(ctx, 'voxa-capture')
    tap.port.onmessage = (e) => frame(e.data)
    source.connect(tap)
    tap.connect(ctx.destination)
    connected = true
  } catch {
    processing += ' · Meter unavailable'
  }
  try {
    const mimeType = [
      'audio/webm;codecs=opus',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/webm',
    ].find((m) => MediaRecorder.isTypeSupported(m))
    const recorder = new MediaRecorder(output, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: p.quality,
    })
    return {
      recorder,
      close,
      processing,
      connected,
      track: stream.getAudioTracks()[0],
    }
  } catch (err) {
    close()
    throw err
  }
}
