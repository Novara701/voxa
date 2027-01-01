// Feed the CPU recognizer the same 16 kHz samples used by lecturer.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
import { withSpeechPack } from '../../desktop/speech.mjs'

const [pack, ...tests] = process.argv.slice(2)
if (
  !pack ||
  !tests.length ||
  tests.some((t) => !['focused', 'close', 'crowd'].includes(t))
)
  throw Error('Supply a .voxa speech pack followed by focused, close or crowd.')
const usePlaces = process.env.VOXA_TERMS === 'geography'
const prompt = usePlaces ? await import('../../src/terms.ts') : null
const places = usePlaces
  ? (await import('../../src/vocabulary.ts')).geography
  : ''
function read(kind, i) {
  const file = 'classroom/' + kind + i
  if (kind === 'focused') {
    const data = readFileSync(file + '.f32')
    return new Float32Array(data.buffer, data.byteOffset, data.length / 4)
  }
  // make_class.py writes a 44-byte PCM header and mono signed 16-bit audio.
  const data = readFileSync(file + '.wav')
  if (
    data.toString('ascii', 36, 40) !== 'data' ||
    data.readUInt32LE(24) !== 16000 ||
    data.readUInt16LE(22) !== 1 ||
    data.readUInt16LE(34) !== 16
  )
    throw Error('Recreate the test WAVs with make_class.py')
  return Float32Array.from(
    new Int16Array(data.buffer, data.byteOffset + 44, (data.length - 44) / 2),
    (v) => v / 32768,
  )
}
await withSpeechPack(pack, async (recognize, model) => {
  for (const kind of tests) {
    const results = []
    for (let i = 0; i < 10; i++) {
      const audio = read(kind, i)
      const start = Date.now()
      const text = await recognize(
        audio,
        prompt
          ? (tokenizer) =>
              prompt.coursePrompt(tokenizer, places, model === 'turbo')
          : undefined,
      )
      results.push({ i, kind, text, ms: Date.now() - start })
    }
    writeFileSync(
      'native-' + model + (usePlaces ? '-places-' : '-') + kind + '-rerun.json',
      JSON.stringify(results, null, 2) + '\n',
    )
  }
})
