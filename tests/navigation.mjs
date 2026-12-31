import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const root = process.argv[2] || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/bin/google-chrome',
  args: ['--disable-dev-shm-usage'],
})
const ctx = await browser.newContext({
  viewport: { width: 1360, height: 1050 },
  colorScheme: 'light',
})
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (error) => errors.push(error.message))
p.setDefaultTimeout(16000)
const btn = (name) => p.getByRole('button', { name, exact: true })
const click = (name) => btn(name).click()
const theme = p.getByRole('switch', { name: 'Dark mode' })
const shot = async (name) => {
  await p.evaluate(() => document.fonts.ready.then(() => true))
  await p.mouse.move(1, 1)
  await p.waitForTimeout(250)
  if (process.env.VOXA_SCREENSHOTS)
    await p.screenshot({ path: 'voxa-' + name + '.png', fullPage: true })
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' overflows',
  )
}
try {
  await p.goto(root, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p
    .getByText('The Niger Delta', { exact: true })
    .waitFor({ timeout: 60000 })
  await p.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
    null,
    { timeout: 90000 },
  )
  await shot('light')
  await click('Recording storage')
  assert.match(await p.locator('.usage').innerText(), /59.64 KB/)
  await shot('storage')
  await click('Close')
  await theme.click()
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark')
  await shot('dark')
  await click('Close sidebar')
  await shot('rail')
  await ctx.setOffline(true)
  await p.reload()
  await btn('Open sidebar').waitFor()
  assert.equal(await theme.getAttribute('aria-checked'), 'true')
  await click('My recordings')
  await click('My transcripts')
  await click('Settings')
  await shot('settings')
  await click('Open sidebar')
  await click('Recorder')
  for (const [name, title] of [
    ['Privacy', 'Privacy policy'],
    ['Terms', 'Terms of use'],
    ['License', 'Software license'],
  ]) {
    const page = ctx.waitForEvent('page')
    await p.getByRole('link', { name, exact: true }).click()
    const legal = await page
    await legal.getByRole('heading', { name: title, exact: true }).waitFor()
    assert.equal(await legal.locator('html').getAttribute('data-theme'), 'dark')
    await legal.close()
  }
  console.log(
    'Desktop navigation, recording sizes, theme persistence and offline policies passed',
  )
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('phone')
  await click('Open navigation')
  await shot('drawer')
  await click('Close sidebar')
  await click('Open navigation')
  await click('Recording storage')
  await shot('mobile-storage')
  await click('Close')
  await click('Open navigation')
  await theme.click()
  await click('Settings')
  await p.getByRole('heading', { name: 'Settings', exact: true }).waitFor()
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'light')
  await p.setViewportSize({ width: 1024, height: 768 })
  await click('Recorder')
  await shot('narrow')
  assert.deepEqual(errors, [])
  console.log(
    'Phone drawer, storage, theme, navigation and tablet layout passed',
  )
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-540))
  throw e
} finally {
  await browser.close()
}
