// Run with Node 20+ from the project root after npm run build. Go is needed
// only when building the launchers. All runtime files remain in one folder.
import {
  readFileSync,
  writeFileSync,
  cpSync,
  mkdirSync,
  existsSync,
} from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const manifest = JSON.parse(readFileSync('src/modelFiles.json', 'utf8'))
// Keep the larger models in separate opt-in packs. No extra network use on first launch.
delete manifest.small
delete manifest.turbo
manifest.lecturer = JSON.parse(readFileSync('src/lecturerFiles.json', 'utf8'))
const cache = resolve(process.env.VOXA_MODELS_DIR || 'models')
const dest = resolve(process.argv[2] || 'portable')
if (existsSync(dest))
  throw Error(
    'Specify a fresh output folder to avoid overwriting existing files.',
  )
const app = join(dest, 'app')
cpSync('dist', app, { recursive: true })
for (const f of ['START-HERE.txt', 'GO-NOTICES.txt'])
  cpSync('desktop/' + f, join(dest, f))
const index = join(app, 'index.html')
writeFileSync(
  index,
  readFileSync(index, 'utf8').replace(
    '<head>',
    '<head><meta name="voxa-portable" content="1">',
  ),
)
for (const [m, files] of Object.entries(manifest)) {
  const repo =
    m === 'lecturer' ? 'saynaai/doom-v1/onnx' : 'Xenova/whisper-' + m + '.en'
  for (const [f, [size, hash]] of Object.entries(files)) {
    const path = join(cache, repo, f)
    let data
    if (existsSync(path)) data = readFileSync(path)
    else {
      const res = await fetch(
        m === 'lecturer'
          ? 'https://huggingface.co/saynaai/doom-v1/resolve/a9a99f8f1a1e14cae0ed96a8c28b534097dcb6a6/onnx/' +
              f
          : 'https://huggingface.co/' + repo + '/resolve/main/' + f,
      )
      if (!res.ok)
        throw Error(repo + '/' + f + ' download failed · ' + res.status)
      data = Buffer.from(await res.arrayBuffer())
    }
    if (
      data.length !== size ||
      createHash('sha256').update(data).digest('hex') !== hash
    )
      throw Error('Incorrect model file ' + path)
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, data)
    }
    const target = join(app, 'models', m, f)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, data)
  }
}
for (const pair of [
  'linux-amd64',
  'windows-amd64',
  'darwin-arm64',
  'darwin-amd64',
]) {
  const [GOOS, GOARCH] = pair.split('-')
  const out = join(
    dest,
    GOOS === 'windows' ? 'Voxa-Windows.exe' : 'Voxa-' + pair,
  )
  execFileSync(
    'go',
    ['build', '-trimpath', '-ldflags=-s -w', '-o', out, 'desktop/main.go'],
    {
      env: { ...process.env, CGO_ENABLED: '0', GOPROXY: 'off', GOOS, GOARCH },
      stdio: 'inherit',
    },
  )
}
console.log('Offline folder ready', dest)
