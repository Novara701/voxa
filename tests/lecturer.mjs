import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { readFileSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
const portable = process.argv.includes('desktop'),
  small = process.argv.includes('small')
const root = portable ? 'http://127.0.0.1:43873' : 'http://127.0.0.1:4173'
const profile = mkdtempSync(resolve('qa-profile-'))
const prefix = portable ? 'desk' : small ? 'large' : 'test'
let ctx, p
const external = []
async function open(offline) {
  ctx = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--disable-dev-shm-usage',
      '--use-file-for-fake-audio-capture=' + resolve('mic.wav'),
    ],
    viewport: { width: 1300, height: 940 },
  })
  if (offline) await ctx.setOffline(true)
  ctx.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(root))
      external.push(r.url())
  })
  p = ctx.pages()[0] || (await ctx.newPage())
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()))
      console.log(m.text().slice(0, 300))
  })
  p.setDefaultTimeout(40000)
  await p.goto(root)
  await p.getByText('The Niger Delta', { exact: true }).waitFor()
}
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const click = (n) => btn(n).click()
const shot = async (n) => {
  await p.waitForTimeout(200)
  await p.screenshot({ path: prefix + n + '.png', fullPage: true })
}
try {
  await open(false)
  if (portable) await btn('Ready offline').waitFor()
  await click(portable ? 'Ready offline' : 'Offline setup')
  if (!portable) {
    if (small) await p.getByRole('button', { name: /Whisper Small/ }).click()
    await p
      .locator('input[accept*=".voxa"]')
      .first()
      .setInputFiles(small ? 'small.voxa' : 'base.voxa')
    await p
      .getByText(/Whisper (Base|Small) checked and saved/)
      .waitFor({ timeout: 100000 })
    await p.getByLabel('Import lecturer filter').setInputFiles('lecturer.voxa')
  } else await click('Load lecturer filter')
  await btn('Verify lecturer filter').waitFor()
  await shot('Packs')
  const pending = p.waitForEvent('download')
  await click('Save filter file')
  await (await pending).saveAs(prefix + '-roundtrip.voxa')
  assert(
    readFileSync('lecturer.voxa').equals(
      readFileSync(prefix + '-roundtrip.voxa'),
    ),
  )
  await click('Close')
  await btn('Ready offline').waitFor()
  await ctx.close()
  await open(true)
  await btn('Ready offline').waitFor()
  await shot('Desktop')
  await p.setViewportSize({ width: 390, height: 850 })
  await shot('Phone')
  await click('Lecturer focus')
  await shot('Dialog')
  if (!small && !portable) {
    await click('Measure room · 3s')
    await p.getByText(/Room measured/).waitFor()
    await click('Sample voice · 5s')
    await p.locator('.soundResult').waitFor()
    await shot('Level')
    console.log('MIC CHECK', await p.locator('.soundResult').innerText())
  } else
    await p
      .getByLabel('Or choose a saved voice sample')
      .selectOption('sample-0')
  await click('Turn on lecturer focus')
  await btn('Lecturer focus on').waitFor()
  console.log('Offline voice profile ready')
  await p.setViewportSize({ width: 1340, height: 960 })
  if (!small && !portable) {
    await click('Start recording')
    await btn('Stop').waitFor()
    await p.waitForTimeout(8800)
    await click('Stop')
    await p.locator('.textCard .prose').waitFor({ timeout: 110000 })
    await p.waitForFunction(() => !document.querySelector('progress'), null, {
      timeout: 120000,
    })
    console.log('LIVE', await p.locator('.textCard .prose').innerText())
    await click('Recorder')
  }
  await p.locator('input[accept^="audio"]').setInputFiles('mic.wav')
  await click('Transcribe with lecturer focus')
  await p.locator('.textCard .prose').waitFor({ timeout: 140000 })
  console.log('SAVED', await p.locator('.textCard .prose').innerText())
  const toggle = p.getByRole('switch', { name: 'Lecturer playback' })
  await toggle.click()
  await toggle.click()
  const dl = p.waitForEvent('download')
  await click('Save lecturer WAV')
  await (await dl).saveAs(prefix + '-lecturer.wav')
  assert(readFileSync(prefix + '-lecturer.wav').length > 80000)
  await shot('Result')
  await click('Lecturer focus on')
  await click('Forget voice and turn off')
  await btn('Lecturer focus').waitFor()
  if (!small && !portable) {
    const note = 'Original student notes for comparison'
    await p.getByTitle('Edit transcript').click()
    await p.getByLabel('Transcript text').fill(note)
    await click('Save changes')
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('Transcribe again')
    await p
      .getByRole('dialog')
      .getByRole('button', { name: 'Transcribe again' })
      .click()
    await btn('Compare transcripts').waitFor({ timeout: 80000 })
    await click('Compare transcripts')
    await click('Use previous transcript')
    await p.locator('p.prose', { hasText: note }).first().waitFor()
    console.log('Previous edits restored')
  }
  await p.reload()
  await btn('Lecturer focus').waitFor()
  assert.equal(external.length, 0)
  console.log('PASS OFFLINE', prefix)
} catch (e) {
  console.log(
    (
      await p
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(-900),
  )
  await shot('Error').catch(() => {})
  throw e
} finally {
  await ctx?.close()
}
