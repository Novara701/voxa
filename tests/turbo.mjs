import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { mkdtempSync } from 'node:fs'
const root = process.argv[2] || 'http://127.0.0.1:4173'
const profile = mkdtempSync(resolve('qa-profile-'))
const log = console.log
let ctx, p
const remote = []
const click = async (name) =>
  p.getByRole('button', { name, exact: true }).first().click()
const open = async (offline) => {
  ctx = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
    args: ['--disable-dev-shm-usage'],
    viewport: { width: 1280, height: 930 },
  })
  if (offline) await ctx.setOffline(true)
  ctx.on('request', (r) => {
    if (
      /^https?:/.test(r.url()) &&
      new URL(r.url()).origin !== new URL(root).origin
    )
      remote.push(r.url().split('?')[0])
  })
  p = ctx.pages()[0] || (await ctx.newPage())
  p.on('pageerror', (m) => log('ERROR', m.message))
  p.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error')
      log(m.text().slice(0, 250))
  })
  p.setDefaultTimeout(60000)
  await p.goto(root)
  await p.getByText('The Niger Delta', { exact: true }).waitFor()
}
try {
  await open(false)
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await ctx.setOffline(true)
  await click('Offline setup')
  await p.getByRole('button', { name: /Whisper Turbo/ }).click()
  await p.setViewportSize({ width: 390, height: 844 })
  await p.screenshot({ path: 'turbo-setup.png' })
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  )
  await p.setViewportSize({ width: 1280, height: 930 })
  log('Loading offline pack')
  await p
    .locator('input[accept*=".voxa"]')
    .first()
    .setInputFiles(process.env.VOXA_TURBO_PACK || 'Voxa-Turbo.voxa')
  await p
    .getByText(
      /Whisper Turbo checked and saved|Setup failed|Could not verify|Free some device/,
    )
    .first()
    .waitFor({ timeout: 240000 })
  log(
    await p
      .locator('.offlinePanel')
      .innerText()
      .then((t) => t.slice(0, 450)),
  )
  await p
    .getByText(/Whisper Turbo checked and saved/)
    .waitFor({ timeout: 5000 })
  await click('Close')
  await ctx.close()
  await open(true)
  log('Reopened offline')
  await p
    .getByRole('button', { name: 'Ready offline', exact: true })
    .first()
    .waitFor()
  assert.equal(
    await p
      .getByRole('button', { name: 'Transcribe later', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  )
  await p.locator('input[accept^="audio"]').setInputFiles('mic.wav')
  await click('Transcribe')
  await p
    .locator('.textCard .prose, .notice')
    .first()
    .waitFor({ timeout: 300000 })
  const text = await p
    .locator('.textCard .prose')
    .first()
    .innerText({ timeout: 10000 })
  log('TRANSCRIPT', text)
  assert(text.length > 10)
  await click('Recorder')
  await click('Live transcription')
  await p
    .getByText(/Whisper Base ·/)
    .first()
    .waitFor()
  assert.deepEqual(remote, [])
  log('PASS Turbo offline, restart, transcript, live model switch')
} catch (e) {
  log('External requests', remote)
  log(
    await p
      .locator('body')
      .innerText()
      .then((t) => t.slice(-1000))
      .catch(() => ''),
  )
  throw e
} finally {
  await ctx?.close()
}
