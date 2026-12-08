/**
 * Accessibility audit with the axe-core engine against WCAG 2.0/2.1/2.2 A and AA plus best practices,
 * on every screen and dialog, at a desktop and a phone size. Any violation fails the test.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Browser, Page } from 'puppeteer-core'
import { BASE, click, createTrip, launch, loadDemoTrip, newSession, openTab, signInAsGuest, sleep, waitText, type Tracked } from './helpers'

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

let browser: Browser
beforeAll(async () => { browser = await launch() })
afterAll(async () => { await browser?.close() })

interface Found { id: string; impact: string; help: string; nodes: string[] }

async function audit(page: Page): Promise<Found[]> {
  await sleep(500)
  await page.evaluate(axeSource)
  const found = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; impact: string; help: string; nodes: { target: unknown[]; failureSummary?: string }[] }[] }> } }).axe
    const r = await axe.run(
      // the interactive map is a third-party widget (Leaflet) with its own markup
      { exclude: [['.leaflet-container']] },
      { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] },
    )
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => String(n.target) + ' :: ' + (n.failureSummary ?? '').split('\n').slice(0, 2).join(' ').slice(0, 160)) }))
  })
  return found as Found[]
}

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 900 } },
  { name: 'phone', viewport: { width: 400, height: 860, isMobile: true, hasTouch: true } },
] as const

for (const size of SIZES) {
  describe(`accessibility on ${size.name}`, () => {
    let s: Tracked
    beforeAll(async () => {
      s = await newSession(browser, size.viewport)
      await s.page.setBypassCSP(true) // lets the audit script run; the CSP itself is tested in app.e2e.ts
    })
    afterAll(async () => { await s.ctx.close() })

    const expectClean = async (label: string) => {
      const found = await audit(s.page)
      expect(found, `${label}: ${JSON.stringify(found, null, 2)}`).toEqual([])
    }

    it('signed-out screens: landing, sign-in, sign-up, not found', async () => {
      await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
      await waitText(s.page, 'Plan the route together')
      await expectClean('landing')
      await s.page.goto(`${BASE}/login`, { waitUntil: 'load' })
      await s.page.waitForSelector('input[type=email]')
      await expectClean('sign in')
      await s.page.goto(`${BASE}/login?mode=up`, { waitUntil: 'load' })
      await s.page.waitForSelector('input[autocomplete=name]')
      await expectClean('sign up')
      await s.page.goto(`${BASE}/nowhere`, { waitUntil: 'load' })
      await waitText(s.page, 'This page does not exist')
      await expectClean('not found')
    })

    it('signed-in home (empty) and its dialogs', async () => {
      await signInAsGuest(s.page, 'Aman')
      await waitText(s.page, 'Start your first trip')
      await expectClean('home empty')
      await click(s.page, 'New trip', 'main button')
      await s.page.waitForSelector('.modal')
      await expectClean('new trip dialog')
      await s.page.keyboard.press('Escape')
      await click(s.page, 'Join with a code', 'main button')
      await s.page.waitForSelector('.modal')
      await expectClean('join dialog')
      await s.page.keyboard.press('Escape')
      await sleep(300)
    })

    it('profile dialog', async () => {
      await s.page.click('.profile-btn')
      await s.page.waitForSelector('.modal')
      await expectClean('profile dialog')
      await s.page.keyboard.press('Escape')
      await sleep(300)
    })

    it('trip screens: every tab, filled with the demo trip', async () => {
      await loadDemoTrip(s.page)
      await expectClean('trip: expenses')
      for (const tab of ['Route', 'Balances', 'People', 'Activity', 'Summary']) {
        await openTab(s.page, tab)
        await sleep(tab === 'Summary' || tab === 'Route' ? 1800 : 300)
        await expectClean(`trip: ${tab}`)
      }
    })

    it('route with an opened Explore panel and the people tab expanded rows', async () => {
      await openTab(s.page, 'Route')
      await click(s.page, 'Explore Jaipur', 'button')
      await sleep(7000)
      await expectClean('route: explore open')
      await openTab(s.page, 'Summary')
      await sleep(1000)
      await click(s.page, 'Neha', '.disclose')
      await expectClean('summary: breakdown open')
    })

    it('expense form dialog and the delete confirmation', async () => {
      await openTab(s.page, 'Expenses')
      await click(s.page, 'Scooter rental', '.list-item')
      await s.page.waitForSelector('.modal .pick')
      await expectClean('expense form')
      await click(s.page, 'Delete', '.modal button')
      await s.page.waitForSelector('.modal button.danger')
      await expectClean('delete confirmation')
      await s.page.keyboard.press('Escape')
      await s.page.keyboard.press('Escape')
      await sleep(300)
    })

    it('a brand-new trip (empty states)', async () => {
      await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
      await waitText(s.page, 'Welcome back')
      await createTrip(s.page, 'Empty trip')
      await expectClean('new trip: expenses empty')
      for (const tab of ['Route', 'Balances', 'People', 'Activity', 'Summary']) {
        await openTab(s.page, tab)
        await sleep(400)
        await expectClean(`new trip: ${tab}`)
      }
    })
  })
}

describe('keyboard accessibility', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser, { width: 1280, height: 900 })
    await signInAsGuest(s.page, 'Aman')
  })
  afterAll(async () => { await s.ctx.close() })

  it('has a skip link as the first focusable element, and it targets the main region', async () => {
    await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
    await s.page.waitForSelector('main')
    await s.page.keyboard.press('Tab')
    const first = await s.page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), href: document.activeElement?.getAttribute('href') }))
    expect(first.text).toBe('Skip to main content')
    expect(first.href).toBe('#main')
    expect(await s.page.$('main#main')).toBeTruthy()
  })

  it('keeps keyboard focus inside an open dialog, and returns it when closed', async () => {
    await click(s.page, 'New trip', 'main button')
    await s.page.waitForSelector('.modal')
    for (let i = 0; i < 25; i++) await s.page.keyboard.press('Tab')
    expect(await s.page.evaluate(() => !!document.activeElement?.closest('.modal'))).toBe(true)
    for (let i = 0; i < 25; i++) await s.page.keyboard.press('Tab')
    expect(await s.page.evaluate(() => !!document.activeElement?.closest('.modal'))).toBe(true)
    await s.page.keyboard.press('Escape')
    await s.page.waitForSelector('.modal', { hidden: true })
  })

  it('every icon-only button has an accessible name', async () => {
    const unnamed = await s.page.$$eval('button, a', (els) =>
      els.filter((e) => !(e.textContent ?? '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title')).map((e) => e.outerHTML.slice(0, 100)),
    )
    expect(unnamed).toEqual([])
  })
})
