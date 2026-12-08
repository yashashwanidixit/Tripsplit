import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Browser } from 'puppeteer-core'
import { BASE, click, launch, loadDemoTrip, newSession, signInAsGuest, sleep, text, waitText, type Tracked } from './helpers'

let browser: Browser
beforeAll(async () => { browser = await launch() })
afterAll(async () => { await browser?.close() })

describe('installable app and offline use', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser)
    await signInAsGuest(s.page, 'Aman')
    await loadDemoTrip(s.page)
    await s.page.reload({ waitUntil: 'load' }) // now served through the service worker, which caches the app files
    await waitText(s.page, 'Udaipur souvenirs', 30_000)
  })
  afterAll(async () => { await s.page.setOfflineMode(false); await s.ctx.close() })

  it('is installable: valid manifest, icons, and an active service worker with a cached app shell', async () => {
    const info = await s.page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      const manifest = await (await fetch('/manifest.webmanifest')).json()
      const icons = await Promise.all((manifest.icons as { src: string }[]).map(async (i) => (await fetch(i.src)).status))
      const keys = await caches.keys()
      const cached = keys.length ? (await (await caches.open(keys[0])).keys()).map((r) => new URL(r.url).pathname) : []
      return { active: !!reg?.active, name: manifest.name, display: manifest.display, icons, cached }
    })
    expect(info.active).toBe(true)
    expect(info.name).toBe('Trip Split')
    expect(info.display).toBe('standalone')
    expect(info.icons.every((c) => c === 200)).toBe(true)
    expect(info.cached).toContain('/index.html')
  })

  it('reopens a trip you have already visited with no connection, from the on-device cache', async () => {
    await s.page.setOfflineMode(true)
    await s.page.reload({ waitUntil: 'domcontentloaded' })
    await waitText(s.page, 'Rajasthan Trip (demo)', 40_000)
    await waitText(s.page, 'Udaipur souvenirs', 40_000)
    expect(await text(s.page)).toMatch(/You are offline/)
  })

  it('saves an expense made offline instantly, and it reaches the server when the connection returns', async () => {
    await s.page.$eval('.hero-add', (b) => (b as HTMLElement).click())
    await s.page.waitForSelector('.modal .pick')
    await s.page.type('.modal input[placeholder="Dinner at Jaipur"]', 'Chai at the station')
    await s.page.type('.modal input[inputmode=decimal]', '80')
    await click(s.page, 'Add expense', '.modal button')
    await s.page.waitForSelector('.modal', { hidden: true, timeout: 10_000 }) // must not hang on "Saving..."
    await waitText(s.page, 'Chai at the station')

    await s.page.setOfflineMode(false)
    await sleep(4000)
    await s.page.reload({ waitUntil: 'load' })
    await waitText(s.page, 'Chai at the station', 40_000)
  })

  it('tells the user plainly when an edit needs a connection', async () => {
    await click(s.page, 'Chai at the station', '.list-item')
    await s.page.waitForSelector('.modal .pick')
    await s.page.setOfflineMode(true)
    await click(s.page, 'Save changes', '.modal button')
    await waitText(s.page, /You are offline/, 20_000)
    await s.page.setOfflineMode(false)
  })

  it('had no uncaught errors', async () => {
    expect(s.errors.filter((e) => !/offline|network|ERR_INTERNET/i.test(e))).toEqual([])
    void BASE
  })
})
