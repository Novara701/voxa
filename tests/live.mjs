import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:43873'
const focus = !process.argv.includes('plain')
const duration = Number(process.env.VOXA_DURATION || 84)
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--disable-dev-shm-usage',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--use-file-for-fake-audio-capture=' + resolve('lecture.wav') + '%noloop',
  ],
})
const ctx = await b.newContext({ viewport: { width: 1300, height: 960 } })
const errors = [],
  remote = [],
  calls = []
ctx.on('request', (r) => {
  if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== root)
    remote.push(r.url())
})
await ctx.route('**/*', (r) =>
  new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
)
const p = await ctx.newPage()
let started = 0
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => {
  if (r.url().includes('/live/')) {
    calls.push([
      r.url().split('/').pop(),
      r.status(),
      (Date.now() - started) / 1000,
    ])
    console.log(calls.at(-1))
  }
})
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
try {
  await p.goto(root + '/live')
  await btn('Ready offline').waitFor()
  await p.getByText('The Niger Delta', { exact: true }).waitFor()
  assert.equal(
    await btn('Live transcription').getAttribute('aria-pressed'),
    'true',
  )
  await p.getByText(/Turbo on this computer/).waitFor()
  await click('Ready offline')
  await p.getByText('Turbo desktop launcher connected').waitFor()
  await click('Close')
  await p.locator('.lectureInfo').first().click()
  await click('Add Nigerian places and languages')
  assert.match(
    await p.getByLabel('Course terms', { exact: true }).inputValue(),
    /Akwa Ibom/,
  )
  await click('Clear course terms')
  await click('Close')
  if (focus) {
    await p.locator('input[accept^="audio"]').setInputFiles('reference.wav')
    await p.getByText('reference', { exact: true }).first().waitFor()
    await click('Recorder')
    await click('Lecturer focus')
    await p
      .getByLabel('Or choose a saved voice sample')
      .selectOption({ label: 'reference' })
    await click('Turn on lecturer focus')
    await btn('Lecturer focus on').waitFor()
  }
  await click('Start recording')
  await btn('Stop').waitFor()
  started = Date.now()
  console.log('Recording', focus, duration)
  await p.waitForFunction(
    () =>
      document.querySelector('.live .transcript')?.innerText.trim().length > 5,
    null,
    { timeout: (duration - 1) * 1000 },
  )
  const first = (Date.now() - started) / 1000
  console.log('First words', first)
  await p.waitForTimeout(Math.max(0, started + duration * 1000 - Date.now()))
  const before = (await p.locator('.live .transcript').innerText()).trim()
  console.log('Words before stop', before.split(/\s+/).length)
  await click('Stop')
  await p.locator('.textCard .prose').waitFor({ timeout: 120000 })
  await p.waitForFunction(() => !document.querySelector('progress'), null, {
    timeout: 120000,
  })
  const text = (await p.locator('.textCard .prose').innerText()).trim()
  console.log(
    'Total words',
    text.split(/\s+/).length,
    'final delay',
    (Date.now() - started) / 1000 - duration,
  )
  assert(text.startsWith(before))
  assert(calls.filter((c) => c[0] === 'text').length >= 2)
  assert(calls.every((c) => c[1] === 200))
  assert.deepEqual(remote, [])
  assert.deepEqual(errors, [])
  if (process.env.VOXA_SAVE_TEST)
    writeFileSync(
      focus ? 'focused-result.json' : 'plain-result.json',
      JSON.stringify({ text, first, calls }),
    )
  console.log('PASS offline live Turbo')
} catch (e) {
  console.log('errors', errors, remote)
  console.log((await p.locator('body').innerText()).slice(-420))
  throw e
} finally {
  await b.close()
}
