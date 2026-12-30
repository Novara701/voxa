import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
})
try {
  const c = await b.newContext()
  const p = await c.newPage()
  await p.goto('http://127.0.0.1:4173')
  const click = (n) =>
    p.getByRole('button', { name: n, exact: true }).first().click()
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await c.setOffline(true)
  await click('Offline setup')
  const model = p.locator('input[accept*=".voxa"]').first()
  const bytes = readFileSync('base.voxa')
  bytes[8] ^= 4
  writeFileSync('damaged.voxa', bytes)
  await model.setInputFiles('damaged.voxa')
  await p.getByText(/Could not verify the model/).waitFor()
  console.log('Damaged file rejected')
  await model.setInputFiles('base.voxa')
  await p.getByText('Whisper Base checked and saved.').waitFor()
  const dl = p.waitForEvent('download')
  await click('Save model file')
  await (await dl).saveAs('roundtrip.voxa')
  assert(readFileSync('base.voxa').equals(readFileSync('roundtrip.voxa')))
  console.log('Offline roundtrip matched byte-for-byte')
  await p.evaluate(async () => {
    const cache = await caches.open('transformers-cache')
    await cache.delete(
      'https://huggingface.co/Xenova/whisper-base.en/resolve/main/tokenizer.json',
    )
  })
  await click('Close')
  await p.reload()
  await click('Offline setup')
  await p.getByRole('button', { name: 'Import .voxa' }).waitFor()
  assert.equal(await p.getByText('Ready offline', { exact: true }).count(), 0)
  console.log('Partial model detected after reload')
} finally {
  await b.close()
}
