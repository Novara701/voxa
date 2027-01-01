// Use the same verified .voxa files as the browser. Native ONNX Runtime
// opens model files by path, so unpack them for the lifetime of this job.
import { env, pipeline } from '@huggingface/transformers'
import { createHash } from 'node:crypto'
import { createWriteStream, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, open, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pipeline as copy } from 'node:stream/promises'

const manifest = JSON.parse(
  readFileSync(new URL('../src/modelFiles.json', import.meta.url)),
)
async function unpack(path, root) {
  const pack = await open(path, 'r')
  try {
    const { size } = await pack.stat()
    const key = Object.keys(manifest).find(
      (m) =>
        Object.values(manifest[m]).reduce((n, [length]) => n + length, 0) ===
        size,
    )
    if (!key) throw Error('Choose a complete Voxa speech pack.')
    const repo =
      key === 'turbo'
        ? 'onnx-community/whisper-large-v3-turbo'
        : 'Xenova/whisper-' + key + '.en'
    let offset = 0
    for (const [name, [length, expected]] of Object.entries(manifest[key])) {
      const file = join(root, repo, name)
      await mkdir(dirname(file), { recursive: true })
      const hash = createHash('sha256')
      const input = pack.createReadStream({
        start: offset,
        end: offset + length - 1,
        autoClose: false,
      })
      input.on('data', (bytes) => hash.update(bytes))
      await copy(input, createWriteStream(file, { flags: 'wx' }))
      if (hash.digest('hex') !== expected)
        throw Error('Invalid speech pack. Check ' + name + '.')
      offset += length
    }
    return { repo, key }
  } finally {
    await pack.close()
  }
}

export async function withSpeechPack(
  pack,
  run,
  { threads = 4, requiredModel } = {},
) {
  const folder = await mkdtemp(join(tmpdir(), 'voxa-speech-'))
  let recognizer
  try {
    const { repo, key } = await unpack(pack, folder)
    if (requiredModel && key !== requiredModel)
      throw Error('Choose the Voxa-Turbo.voxa pack.')
    env.allowRemoteModels = false
    env.useFSCache = false
    env.localModelPath = folder + '/'
    recognizer = await pipeline('automatic-speech-recognition', repo, {
      device: 'cpu',
      dtype: 'q8',
      local_files_only: true,
      session_options: { intraOpNumThreads: threads, interOpNumThreads: 1 },
    })
    const recognize = async (audio, prompt) => {
      const options = {
        ...(key === 'turbo' ? { language: 'english', task: 'transcribe' } : {}),
        return_timestamps: false,
        do_sample: false,
        num_beams: 1,
        max_new_tokens: Math.min(
          220,
          Math.ceil((audio.length / 16000) * 8) + 10,
        ),
      }
      const prefix = prompt?.(recognizer.tokenizer)
      if (!prefix) return (await recognizer(audio, options)).text.trim()
      const { input_features } = await recognizer.processor(audio)
      const output = await recognizer.model.generate({
        inputs: input_features,
        decoder_input_ids: prefix,
        ...options,
      })
      return recognizer.tokenizer
        .decode(output[0].tolist().slice(prefix.length), {
          skip_special_tokens: true,
        })
        .trim()
    }
    return await run(recognize, key)
  } finally {
    try {
      await recognizer?.dispose()
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  }
}
