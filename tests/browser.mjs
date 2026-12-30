import { chromium } from 'playwright-core'
import path from 'node:path'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + path.resolve('mic.wav'),
    '--disable-dev-shm-usage',
  ],
})
try {
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 1024 },
    acceptDownloads: true,
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => console.log('ERROR', e.message))
  p.on('console', (m) => {
    if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 210))
  })
  p.on('requestfailed', (r) =>
    console.log('Failed', r.url().split('?')[0], r.failure()),
  )
  const click = (name) =>
    p.getByRole('button', { name, exact: true }).first().click()
  const wait = (n) => p.waitForTimeout(n)
  const snap = async (name) => {
    await wait(400)
    await p.screenshot({ path: name + '.png', fullPage: true })
  }
  const log = async () =>
    console.log((await p.locator('body').innerText()).slice(-600))
  await p.goto('http://127.0.0.1:4173')
  await p.getByText('The Niger Delta', { exact: true }).waitFor()
  await snap('desktop')
  await p.setViewportSize({ width: 390, height: 844 })
  await snap('phone')
  await p.setViewportSize({ width: 1280, height: 900 })
  await snap('normal')
  if (process.argv.includes('view')) process.exit(0)
  if (process.argv.includes('speaker') || process.argv.includes('model')) {
    await click('Offline setup')
    await click('Save for offline use')
    await p
      .getByText('Whisper Base checked and saved.')
      .waitFor({ timeout: 310000 })
    if (process.argv.includes('speaker')) {
      await click('Save speaker model')
      await p
        .getByText(/Saved for offline use. Choose Focus/)
        .waitFor({ timeout: 310000 })
      await ctx.setOffline(true)
    }
    await click('Close')
  }
  if (process.argv.includes('speaker')) {
    await p.locator('input[type=file]').setInputFiles('mic.wav')
    await click('Focus on a speaker')
    await p.getByLabel('Reference voice').selectOption('sample-0')
    await click('Find matching passages')
    await p.waitForFunction(
      () =>
        !!document.querySelector('.notice') ||
        document.body.innerText.includes('Matching passages'),
      null,
      { timeout: 310000 },
    )
    await log()
    await snap('speaker')
    assert.ok(await p.getByText('Matching passages', { exact: true }).count())
    process.exit(0)
  }
  if (process.argv.includes('model')) {
    await p.getByText('Invoice payment terms', { exact: true }).click()
    await click('Transcribe')
    await p.waitForFunction(() => !document.querySelector('progress'), null, {
      timeout: 140000,
    })
    await log()
    await snap('model')
    if (!(await p.locator('.prose').count())) throw Error('Missing transcript')
    await click('Recorder')
    await ctx.setOffline(true)
    await p.reload()
    await click('Start recording')
    await wait(12000)
    await log()
    await snap('live')
    await click('Stop')
    await p.locator('.textCard .prose').waitFor({ timeout: 60000 })
    await p.waitForFunction(() => !document.querySelector('progress'), null, {
      timeout: 30000,
    })
    await log()
    await snap('done')
    process.exit(0)
  }
  await p.getByText('The Niger Delta', { exact: true }).click()
  await click('Play or pause recording')
  await wait(1300)
  await log()
  await click('Play or pause recording')
  for (const f of ['TXT', 'PDF', 'DOCX']) {
    await click('Export')
    const dl = p.waitForEvent('download')
    await click(f)
    await (await dl).saveAs('test.' + f.toLowerCase())
  }
  await p.getByTitle('Edit transcript').click()
  await p.locator('textarea').fill('My edited transcript')
  await click('Save changes')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await p.locator('p.prose', { hasText: 'My edited transcript' }).waitFor()
  await click('View original text')
  await click('Close')
  await click('Recorder')
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await ctx.setOffline(true)
  await p.reload()
  await click('Record only')
  await click('Start recording')
  await click('Pause')
  await wait(350)
  await click('Resume')
  await wait(4000)
  await click('Stop')
  await wait(900)
  await log()
  await snap('offline')
  await click('Play or pause recording')
  await wait(1100)
  await log()
  const dl = p.waitForEvent('download')
  await p.getByTitle('Download audio').click()
  await (await dl).saveAs('recorded.webm')
  await click('Recorder')
  await click('Live transcription')
  await click('Start recording')
  await wait(4200)
  await log()
  await click('Stop')
  await wait(1200)
  await log()
  await click('Recorder')
  await click('Recording settings')
  await p.getByLabel('Noise suppression intensity').selectOption('Strong')
  await click('Close')
  await click('Transcribe later')
  await click('Start recording')
  await wait(3200)
  await log()
  await click('Stop')
  await wait(900)
  await log()
  await click('Rename')
  await p.getByLabel('Recording name').fill('Local test')
  await click('Save changes')
  await p.getByRole('heading', { name: 'Local test' }).waitFor()
  await click('Delete recording')
  await p
    .getByRole('dialog')
    .getByText('Delete recording', { exact: true })
    .click()
  await p.locator('input[type=file]').setInputFiles('mic.wav')
  await wait(800)
  await log()
  console.log('DONE')
} finally {
  await b.close()
}
