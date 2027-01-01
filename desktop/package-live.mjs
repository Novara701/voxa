// Add native speech to a freshly built portable folder. Keep model weights
// separate from the runtime so one USB copy can serve several laptops.
import './build-live.mjs'
import {
  cpSync,
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const dest = resolve(process.argv[2] || 'portable')
if (!existsSync(join(dest, 'app/models/lecturer')))
  throw Error('Build the portable app first.')
const copy = (from, to = from) => {
  const file = join(dest, to)
  mkdirSync(dirname(file), { recursive: true })
  cpSync(from, file, { recursive: true })
}
for (const file of [
  'Voxa-Turbo-Linux',
  'Voxa-Turbo-Mac',
  'Voxa-Turbo-Windows.cmd',
  'START-HERE.txt',
])
  copy('desktop/' + file, file)
copy('desktop/live.bundle.mjs')
copy('src/modelFiles.json')
copy(
  'node_modules/@huggingface/transformers/LICENSE',
  'runtime/TRANSFORMERS-LICENSE.txt',
)
for (const module of ['onnxruntime-node', 'onnxruntime-common']) {
  const base = 'node_modules/' + module
  copy(base + '/dist')
  copy(base + '/package.json')
}
const bin = 'node_modules/onnxruntime-node/bin/napi-v3/'
for (const platform of ['win32/x64', 'darwin/x64', 'darwin/arm64'])
  copy(bin + platform)
for (const file of [
  'libonnxruntime.so.1',
  'libonnxruntime_providers_shared.so',
  'onnxruntime_binding.node',
])
  copy(bin + 'linux/x64/' + file)
if (process.platform === 'linux' && process.arch === 'x64') {
  const license =
    process.env.VOXA_NODE_LICENSE ||
    resolve(dirname(process.execPath), '../LICENSE')
  if (existsSync(license)) {
    copy(license, 'runtime/NODE-LICENSE.txt')
    copy(process.execPath, 'runtime/node')
  }
}
for (const [source, name, hash] of [
  [
    'LICENSE',
    'ORT-LICENSE.txt',
    '2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c',
  ],
  [
    'ThirdPartyNotices.txt',
    'ORT-NOTICES.txt',
    '8c06e8cff286a4a117b3b246a4c7da68428a144af757823db50e3d6520941ec6',
  ],
]) {
  const local = process.env.VOXA_NOTICES_DIR
  const data = local
    ? readFileSync(join(local, name))
    : Buffer.from(
        await (
          await fetch(
            'https://raw.githubusercontent.com/microsoft/onnxruntime/v1.21.0/' +
              source,
          )
        ).arrayBuffer(),
      )
  if (createHash('sha256').update(data).digest('hex') !== hash)
    throw Error('Check the runtime notice ' + name)
  writeFileSync(join(dest, 'runtime', name), data)
}
console.log('Turbo launcher ready', dest)
