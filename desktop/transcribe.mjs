// Print each passage as it completes. Only one recognition window needs to
// fit in memory, even for long recordings.
import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { withSpeechPack } from './speech.mjs'

const rate = 16000,
  limit = 24 * rate
function energy(audio, start, end) {
  let sum = 0
  for (let i = start; i < end; i++) sum += audio[i] ** 2
  return sum / (end - start)
}
function cut(audio) {
  let best = Infinity,
    index = limit
  for (let i = limit - 3 * rate; i < limit; i += 800) {
    const level = energy(audio, i - 400, i + 400)
    if (level <= best) {
      index = i
      best = level
    }
  }
  return index
}
async function* windows(file) {
  const child = spawn(
    'ffmpeg',
    [
      '-nostdin',
      '-loglevel',
      'error',
      '-protocol_whitelist',
      'file,pipe',
      '-i',
      resolve(file),
      '-vn',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-f',
      'f32le',
      'pipe:1',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const done = new Promise((resolve) => {
    child.once('error', (e) => resolve(e))
    child.once('close', (code) =>
      resolve(code === 0 ? null : Error('Could not decode the recording.')),
    )
  })
  let pending = Buffer.alloc(0)
  try {
    for await (const chunk of child.stdout) {
      pending = Buffer.concat([pending, chunk])
      while (pending.length > limit * 4) {
        const audio = new Float32Array(
          pending.buffer,
          pending.byteOffset,
          limit,
        )
        const end = cut(audio)
        yield audio.slice(0, end)
        pending = pending.subarray(end * 4)
      }
    }
    const error = await done
    if (error) throw error
    if (pending.length)
      yield new Float32Array(
        pending.buffer,
        pending.byteOffset,
        pending.length / 4,
      )
  } finally {
    if (child.exitCode === null) child.kill()
  }
}
async function main() {
  const [pack, file] = process.argv.slice(2)
  if (!pack || !file)
    throw Error('Usage: node desktop/transcribe.mjs model.voxa lecture.webm')
  if (!(await stat(file)).isFile()) throw Error('Choose a local audio file.')
  await withSpeechPack(pack, async (recognize) => {
    let heard = false
    for await (const audio of windows(file)) {
      let voiced = 0,
        peak = 0
      for (let i = 0; i < audio.length; i += 480) {
        const rms = Math.sqrt(energy(audio, i, Math.min(i + 480, audio.length)))
        if (rms > 0.004) voiced++
        peak = Math.max(peak, rms)
      }
      if (voiced < 5 || peak <= 0.006) continue
      const text = await recognize(audio)
      if (text) {
        console.log(/(.{9,}?)\1{2,}/i.test(text) ? '[unclear]' : text)
        heard = true
      }
    }
    if (!heard) throw Error('No clear speech detected.')
  })
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
