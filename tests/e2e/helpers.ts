import { existsSync } from 'node:fs'
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core'

export const BASE = 'http://127.0.0.1:5000'
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function launch(): Promise<Browser> {
  const executablePath = process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync)
  if (!executablePath) throw new Error('Chrome not found. Install Google Chrome or set CHROME_PATH to its executable.')
  return puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] })
}

export interface Tracked {
  page: Page
  ctx: BrowserContext
  errors: string[]
  cspViolations: string[]
}

/** A fresh, isolated browser profile (its own storage and sign-in) with console and CSP monitoring. */
export async function newSession(browser: Browser, viewport = { width: 1280, height: 900 }): Promise<Tracked> {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport(viewport)
  const errors: string[] = []
  const cspViolations: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e instanceof Error ? e.message : String(e)}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    // The browser logs a failed request as a console error. Third-party map tiles and Wikipedia depend on the internet.
    if (/Failed to load resource|net::ERR|tile\.openstreetmap|wikipedia|wikivoyage|nominatim/i.test(t)) return
    errors.push(`console: ${t}`)
  })
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      ;(window as unknown as { __csp: string[] }).__csp ??= []
      ;(window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} blocked ${e.blockedURI}`)
    })
  })
  return { page, ctx, errors, cspViolations }
}

export async function collectCsp(s: Tracked): Promise<string[]> {
  return s.page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
}

/** Saves a screenshot to test-results/ (git-ignored) so a failing run can be inspected. */
export async function snap(page: Page, name: string) {
  const { mkdirSync } = await import('node:fs')
  mkdirSync('test-results', { recursive: true })
  await page.screenshot({ path: `test-results/${name}.png` }).catch(() => {})
}

export async function text(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText)
}

export async function waitText(page: Page, needle: string | RegExp, timeout = 25_000) {
  const src = needle instanceof RegExp ? needle.source : needle
  const flags = needle instanceof RegExp ? needle.flags : ''
  await page.waitForFunction(
    (s: string, f: string, isRe: boolean) => (isRe ? new RegExp(s, f).test(document.body.innerText) : document.body.innerText.includes(s)),
    { timeout },
    src, flags, needle instanceof RegExp,
  )
}

export async function waitGone(page: Page, needle: string, timeout = 15_000) {
  await page.waitForFunction((s: string) => !document.body.innerText.includes(s), { timeout }, needle)
}

/** Click the first element matching `selector` whose visible text contains `label`. Uses a DOM click so it also works under sticky bars. */
export async function click(page: Page, label: string, selector = 'button, a') {
  await page.$$eval(
    selector,
    (els, l) => {
      const el = (els as HTMLElement[]).find((e) => (e.textContent ?? '').trim().includes(l) || e.getAttribute('aria-label')?.includes(l))
      if (!el) throw new Error(`No element "${l}" for selector`)
      el.click()
    },
    label,
  )
}

/** Set an input's value the way a user typing would, so React's onChange fires (works for date inputs too). */
export async function setValue(page: Page, selector: string, value: string) {
  await page.$eval(
    selector,
    (el, v) => {
      const input = el as HTMLInputElement
      const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, v)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    },
    value,
  )
}

/** Sign in as a guest from the sign-in page and wait for the signed-in home screen. */
export async function signInAsGuest(page: Page, name: string) {
  await page.goto(`${BASE}/login`, { waitUntil: 'load' })
  await page.waitForSelector('input[placeholder="Your name"]')
  await page.type('input[placeholder="Your name"]', name)
  await click(page, 'Continue', 'form button')
  await page.waitForSelector('.sidebar, .app-bar .profile-btn', { timeout: 25_000 })
  await waitText(page, /Welcome back|Start your first trip|Your trips/)
}

export async function loadDemoTrip(page: Page) {
  await waitText(page, 'Load demo trip')
  await click(page, 'Load demo trip')
  await waitText(page, 'Jaipur hotel booking', 40_000)
}

export async function openTab(page: Page, label: string) {
  await click(page, label, '.tabs button')
  await sleep(500)
}

export async function createTrip(page: Page, name: string, from = 'Delhi', to = 'Goa') {
  await click(page, 'New trip', 'button')
  await page.waitForSelector('.modal input[data-autofocus]')
  await page.type('.modal input[data-autofocus]', name)
  const fields = await page.$$('.modal input[type=text], .modal input:not([type])')
  await fields[1].type(from)
  await fields[2].type(to)
  await click(page, 'Create trip', '.modal button')
  await waitText(page, name)
  await page.waitForSelector('.trip-hero')
}

export const fmtNum = (s: string) => Number(s.replace(/[^0-9.]/g, ''))
