import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdtempSync } from 'node:fs'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
const portable = process.argv.includes('desktop')
const host = portable ? 'http://127.0.0.1:43873' : 'http://127.0.0.1:4568'
const profile = mkdtempSync(resolve('qa-profile-'))
const file = process.argv.includes('file')
const root = resolve(import.meta.dirname, '../dist')
const names = {
  '.wasm': 'application/wasm',
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
}
const server = createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path.includes('..')) return res.writeHead(403).end()
  const src = path === '/' ? root + '/index.html' : root + path
  if (!existsSync(src)) return res.writeHead(404).end()
  res.setHeader(
    'Content-Type',
    names[src.slice(src.lastIndexOf('.'))] || 'application/octet-stream',
  )
  res.end(readFileSync(src))
})
let child,
  p,
  c,
  external = 0
const title = portable ? 'portable' : file ? 'transfer' : 'web'
const log = async () =>
  console.log((await p.locator('body').innerText()).slice(-800))
async function launch(offline = false) {
  c = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
    headless: true,
    viewport: { width: 1360, height: 960 },
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + resolve('mic.wav'),
      '--disable-dev-shm-usage',
      '--disable-background-networking',
    ],
  })
  if (offline) await c.setOffline(true)
  c.on('request', (r) => {
    if (!r.url().startsWith(host) && r.url().startsWith('http')) {
      console.log('External request', r.url().split('?')[0])
      external++
    }
  })
  if (!portable && !file && !offline)
    await c.route('https://huggingface.co/**', async (route) => {
      const f = resolve(
        'models' +
          new URL(route.request().url()).pathname.replace(
            '/resolve/main/',
            '/',
          ),
      )
      await route.fulfill({
        path: f,
        headers: {
          'access-control-allow-origin': '*',
          'content-type': f.endsWith('json')
            ? 'application/json'
            : 'application/octet-stream',
        },
      })
    })
  p = c.pages()[0] || (await c.newPage())
  p.setDefaultTimeout(28000)
  p.on('pageerror', (e) => console.log('Page error', e.message))
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()))
      console.log(m.type(), m.text().slice(0, 200))
  })
  await p.goto(host)
  await p.getByText('The Niger Delta', { exact: true }).waitFor()
}
const snap = async (n) => {
  await p.waitForTimeout(300)
  await p.screenshot({ path: title + n + '.png', fullPage: true })
}
const click = (n) =>
  p.getByRole('button', { name: n, exact: true }).first().click()
try {
  if (portable) {
    child = spawn('./desktop/Voxa-linux-amd64', [], {
      env: { ...process.env, VOXA_NO_OPEN: '1' },
      stdio: 'inherit',
    })
    await new Promise((r) => setTimeout(r, 500))
  } else await new Promise((r) => server.listen(4568, '127.0.0.1', r))
  await launch()
  await snap('Home')
  if (!portable) {
    await click('Offline setup')
    await snap('Setup')
    if (file)
      await p
        .locator('input[accept*=".voxa"]')
        .first()
        .setInputFiles('base.voxa')
    else await click('Save for offline use')
    await p
      .getByText('Whisper Base checked and saved.', { exact: true })
      .waitFor()
    await snap('Ready')
    await click('Close')
  }
  await p.getByRole('button', { name: 'Ready offline', exact: true }).waitFor()
  await p.setViewportSize({ width: 390, height: 844 })
  await snap('Mobile')
  await p.setViewportSize({ width: 1280, height: 850 })
  await click('Recording settings')
  await p
    .getByLabel('Course terms')
    .fill('Niger Delta, Lagos, Lagos State, economics')
  await click('Close')
  await c.close()
  c = undefined
  if (child) {
    child.kill()
    child = undefined
  } else {
    server.closeAllConnections()
    await new Promise((r) => server.close(r))
  }
  console.log(
    'Browser and server closed. External requests during setup:',
    external,
  )
  if (portable || file) assert.equal(external, 0)
  external = 0
  await launch(true)
  await p.getByRole('button', { name: 'Ready offline', exact: true }).waitFor()
  console.log('Offline cold launch passed')
  await p.getByText('Invoice payment terms', { exact: true }).click()
  await click('Reduce background noise')
  await p.getByRole('switch', { name: 'Cleaned playback' }).waitFor()
  const dl = p.waitForEvent('download')
  await click('Save cleaned WAV')
  await (await dl).saveAs(title + '-cleaned.wav')
  await click('Transcribe')
  await p.locator('.textCard .prose').waitFor({ timeout: 60000 })
  await log()
  await click('Recorder')
  await click('Start recording')
  await p.getByRole('button', { name: 'Stop', exact: true }).waitFor()
  await p.waitForFunction(
    () => document.querySelector('.transcript')?.innerText.trim().length > 0,
    null,
    { timeout: 60000 },
  )
  await snap('Live')
  await log()
  await click('Stop')
  await p.locator('.textCard .prose').waitFor({ timeout: 75000 })
  await p.waitForFunction(() => !document.querySelector('progress'), null, {
    timeout: 60000,
  })
  await log()
  await click('Export')
  const pdf = p.waitForEvent('download')
  await click('PDF')
  await (await pdf).saveAs(title + '-offline.pdf')
  assert.equal(external, 0)
  console.log('OFFLINE PASS', title)
} catch (e) {
  if (p && !p.isClosed()) {
    await log()
    await snap('Error')
  }
  throw e
} finally {
  child?.kill()
  server.close()
  await c?.close()
}
