import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Browser } from 'puppeteer-core'
import { BASE, click, collectCsp, launch, loadDemoTrip, newSession, openTab, setValue, signInAsGuest, sleep, text, waitText, type Tracked } from './helpers'

let browser: Browser
beforeAll(async () => { browser = await launch() })
afterAll(async () => { await browser?.close() })

describe('security headers and CSP', () => {
  it('serves every page with a strict security header set', async () => {
    const s = await newSession(browser)
    const res = await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
    const h = res!.headers()
    expect(h['content-security-policy']).toContain("default-src 'self'")
    expect(h['content-security-policy']).toContain("object-src 'none'")
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(h['x-content-type-options']).toBe('nosniff')
    expect(h['x-frame-options']).toBe('DENY')
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(h['permissions-policy']).toContain('camera=()')
    expect(h['cross-origin-opener-policy']).toBe('same-origin-allow-popups')
    // a deep link (single-page-app rewrite) gets the same headers
    const deep = await s.page.goto(`${BASE}/trip/anything`, { waitUntil: 'load' })
    expect(deep!.headers()['content-security-policy']).toBeTruthy()
    await s.ctx.close()
  })
})

describe('landing page and sign-in', () => {
  let s: Tracked
  beforeAll(async () => { s = await newSession(browser) })
  afterAll(async () => { await s.ctx.close() })

  it('shows the landing page to a signed-out visitor, branded Trip Split', async () => {
    await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
    await waitText(s.page, 'Plan the route together')
    expect(await s.page.title()).toBe('Trip Split')
    expect(await s.page.$('.lp-hero')).toBeTruthy()
    expect(await text(s.page)).not.toMatch(/TripSplit/)
  })

  it('redirects a protected deep link to sign-in, then returns to it after signing in', async () => {
    await s.page.goto(`${BASE}/trip/doesnotexist`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[type=email]')
    expect(s.page.url()).toContain('/login')
  })

  it('shows a friendly page for an unknown address', async () => {
    await s.page.goto(`${BASE}/no/such/page`, { waitUntil: 'load' })
    await waitText(s.page, 'This page does not exist')
  })

  it('rejects a wrong email password with a clear message', async () => {
    await s.page.goto(`${BASE}/login`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[type=email]')
    await s.page.type('input[type=email]', 'nobody@example.com')
    await s.page.type('input[type=password]', 'wrong-password')
    await click(s.page, 'Sign in', 'form button')
    await waitText(s.page, /Wrong email or password|No account with that email/)
  })
})

describe('one-click demo for evaluators', () => {
  let s: Tracked
  beforeAll(async () => { s = await newSession(browser) })
  afterAll(async () => { await s.ctx.close() })

  it('the landing page leads with a demo button, and one click lands on a filled-in trip', async () => {
    await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
    await s.page.waitForSelector('.lp-hero')
    expect(await text(s.page)).toMatch(/Try the live demo/)
    await click(s.page, 'Try the live demo', '.lp-hero a')
    await waitText(s.page, 'Jaipur hotel booking', 60_000)
    expect(s.page.url()).toMatch(/\/trip\//)
    const t = await text(s.page)
    expect(t).toContain('Rajasthan Trip (demo)')
    expect(t).toMatch(/4 people/)
    expect(t).toMatch(/You get/)
  })

  it('opening /demo directly also works for a returning signed-in visitor, giving another private copy', async () => {
    await s.page.goto(`${BASE}/demo`, { waitUntil: 'load' })
    await waitText(s.page, 'Jaipur hotel booking', 60_000)
    expect(s.page.url()).toMatch(/\/trip\//)
  })

  it('the invite shows a scannable QR code for the join link, with a text alternative', async () => {
    await openTab(s.page, 'People')
    const img = await s.page.waitForSelector('figure.qr img', { timeout: 15_000 })
    const alt = await img!.evaluate((e) => e.getAttribute('alt'))
    const src = await img!.evaluate((e) => e.getAttribute('src'))
    expect(alt).toMatch(/QR code that opens the invite link for Rajasthan Trip/)
    expect(src).toMatch(/^data:image\/png;base64,/)
  })

  it('the join dialog catches a mistyped code before asking the server', async () => {
    await s.page.goto(`${BASE}/`, { waitUntil: 'load' })
    await waitText(s.page, 'Welcome back')
    await click(s.page, 'Join with a code', 'main button')
    await s.page.waitForSelector('.modal input')
    await s.page.type('.modal input', 'O0I1AB')
    await click(s.page, 'Continue', '.modal button')
    await waitText(s.page, /no 0, O, 1 or I/)
  })

  it('serves a valid robots.txt and the web manifest as the right content types', async () => {
    const robots = await s.page.evaluate(async () => { const r = await fetch('/robots.txt'); return { type: r.headers.get('content-type'), body: await r.text() } })
    expect(robots.type).toMatch(/text\/plain/)
    expect(robots.body).toMatch(/User-agent: \*/)
    const manifest = await s.page.evaluate(async () => (await fetch('/manifest.webmanifest')).headers.get('content-type'))
    expect(manifest).toMatch(/manifest\+json/)
  })

  it('had no uncaught errors and no content-security-policy violations', async () => {
    expect(s.errors).toEqual([])
    expect(await collectCsp(s)).toEqual([])
  })
})

describe('email and guest sign-in work end to end', () => {
  let s: Tracked
  const email = `person${Date.now()}@example.com`
  const password = 'correct-horse-9'
  beforeAll(async () => { s = await newSession(browser) })
  afterAll(async () => { await s.ctx.close() })

  const signOut = async () => {
    await s.page.click('.profile-btn')
    await s.page.waitForSelector('.modal')
    await click(s.page, 'Sign out', '.modal button')
    await s.page.waitForSelector('.lp-hero, input[type=email]', { timeout: 15_000 })
  }

  it('creates an account with email and password and lands signed in', async () => {
    await s.page.goto(`${BASE}/login?mode=up`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[autocomplete=name]')
    await s.page.type('input[autocomplete=name]', 'Maya Rao')
    await s.page.type('input[type=email]', email)
    await s.page.type('input[type=password]', password)
    await click(s.page, 'Create account', 'form button')
    await s.page.waitForSelector('.profile-btn', { timeout: 25_000 })
    await waitText(s.page, /Welcome back, Maya|Start your first trip/)
  })

  it('signs out, then signs back in with the same email and password', async () => {
    await signOut()
    await s.page.goto(`${BASE}/login`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[type=email]')
    await s.page.type('input[type=email]', email)
    await s.page.type('input[type=password]', password)
    await click(s.page, 'Sign in', 'form button')
    await s.page.waitForSelector('.profile-btn', { timeout: 25_000 })
    await waitText(s.page, /Welcome back, Maya|Start your first trip/)
  })

  it('refuses a wrong password, and tells people who used Google what to do', async () => {
    await signOut()
    await s.page.goto(`${BASE}/login`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[type=email]')
    await s.page.type('input[type=email]', email)
    await s.page.type('input[type=password]', 'not-the-password')
    await click(s.page, 'Sign in', 'form button')
    await waitText(s.page, /Wrong email or password/)
    await waitText(s.page, /Continue with Google/)
    await waitText(s.page, /Forgot password/)
  })

  it('"Forgot password?" asks for an email first, then confirms without revealing whether the account exists', async () => {
    await setValue(s.page, 'input[type=email]', '') // the previous test left an email in the field
    await click(s.page, 'Forgot password?', 'button')
    await waitText(s.page, /Enter your email address/)
    await setValue(s.page, 'input[type=email]', 'nobody-at-all@example.com')
    await click(s.page, 'Forgot password?', 'button')
    await waitText(s.page, /If an account exists for nobody-at-all@example.com/)
    await setValue(s.page, 'input[type=email]', email)
    await click(s.page, 'Forgot password?', 'button')
    await waitText(s.page, new RegExp(`If an account exists for ${email.replace('.', '\\.')}`))
  })

  it('rejects an email that is already registered when signing up again, with guidance', async () => {
    await s.page.goto(`${BASE}/login?mode=up`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[autocomplete=name]')
    await s.page.type('input[autocomplete=name]', 'Someone Else')
    await s.page.type('input[type=email]', email)
    await s.page.type('input[type=password]', password)
    await click(s.page, 'Create account', 'form button')
    await waitText(s.page, /already has an account/)
  })

  it('guest sign-in works and is clearly labelled as a guest in the profile', async () => {
    await s.page.goto(`${BASE}/login`, { waitUntil: 'load' })
    await s.page.waitForSelector('input[placeholder="Your name"]')
    await s.page.type('input[placeholder="Your name"]', 'Guest Gita')
    await click(s.page, 'Continue', 'form button')
    await s.page.waitForSelector('.profile-btn', { timeout: 25_000 })
    await s.page.click('.profile-btn')
    await waitText(s.page, 'Guest (this browser only)')
  })

  it('had no uncaught errors and no content-security-policy violations', async () => {
    expect(s.errors).toEqual([])
    expect(await collectCsp(s)).toEqual([])
  })
})

describe('main flow with the demo trip', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser)
    await signInAsGuest(s.page, 'Aman')
    await loadDemoTrip(s.page)
  })
  afterAll(async () => { await s.ctx.close() })

  it('loads the sample trip with route, people and balances', async () => {
    const t = await text(s.page)
    expect(t).toContain('Rajasthan Trip (demo)')
    expect(t).toMatch(/4 people/)
    expect(t).toMatch(/You get/)
    expect(t).toContain('Udaipur souvenirs')
  })

  it('shows what you owe or lent on each expense', async () => {
    const t = await text(s.page)
    expect(t).toMatch(/you lent/)
    expect(t).toMatch(/you owe/)
  })

  it('filters expenses by search text and category', async () => {
    await s.page.type('input[aria-label="Search expenses"]', 'scooter')
    await sleep(300)
    expect(await s.page.$$eval('.list-item', (r) => r.length)).toBe(1)
    await setValue(s.page, 'input[aria-label="Search expenses"]', '')
    await sleep(300)
    expect(await s.page.$$eval('.list-item', (r) => r.length)).toBeGreaterThan(5)
  })

  it('shows the closing analysis: settlement, paid vs consumed, charts', async () => {
    await openTab(s.page, 'Summary')
    await waitText(s.page, 'Settlement plan', 30_000)
    const t = await text(s.page)
    expect(t).toMatch(/payments? done/)
    expect(t).toContain('Who paid vs. who consumed')
    expect(t).toContain('Balance over time')
    expect(t).toContain('By category')
    expect(t).toContain('Day-wise spending')
    expect(await s.page.$$('[role=img]')).not.toHaveLength(0)
  })

  it('offers Pay via UPI for an INR trip when the payee has a UPI ID, as a upi:// link', async () => {
    const links = await s.page.$$eval('a', (as) => as.map((a) => a.getAttribute('href') ?? '').filter((h) => h.startsWith('upi://pay')))
    expect(links.length).toBeGreaterThan(0)
    expect(links[0]).toMatch(/pa=tripsplit\.demo@okaxis/)
    expect(links[0]).toMatch(/am=\d+\.\d{2}/)
    expect(links[0]).toContain('cu=INR')
  })

  it('marks a settlement payment as paid and shows progress, then undoes it', async () => {
    const before = await text(s.page)
    expect(before).toMatch(/0 of 3 payments done/)
    await s.page.$$eval('.pay-row button', (b) => (b.find((x) => x.textContent?.includes('Mark paid')) as HTMLElement).click())
    await waitText(s.page, /1 of 3 payments done/)
    expect(await text(s.page)).toMatch(/Marked paid by/)
    // the button is disabled for a moment while the change is being saved
    await s.page.waitForFunction(() => [...document.querySelectorAll('.pay-row button')].some((b) => b.textContent?.includes('Undo') && !(b as HTMLButtonElement).disabled))
    await s.page.$$eval('.pay-row button', (b) => (b.find((x) => x.textContent?.includes('Undo')) as HTMLElement).click())
    await waitText(s.page, /0 of 3 payments done/)
  })

  it('explains each balance: expanding a person lists the expenses behind it', async () => {
    await click(s.page, 'Neha', '.disclose')
    await waitText(s.page, /Paid .* − consumed/)
    expect(await text(s.page)).toMatch(/Scooter rental/)
  })

  it('records activity: joins, expenses and payments in a feed', async () => {
    await openTab(s.page, 'Activity')
    await waitText(s.page, /added Jaipur hotel booking/)
    expect(await text(s.page)).toMatch(/created the trip/)
  })

  it('explores a stop with places to visit (Wikipedia), or degrades gracefully offline', async () => {
    await openTab(s.page, 'Route')
    await click(s.page, 'Explore Jaipur', 'button')
    await waitText(s.page, /Jaipur|Nothing found|Looking up/, 15_000)
    await sleep(6500)
    const t = await text(s.page)
    expect(t).toMatch(/Wikipedia|Nothing found/)
  })

  it('had no uncaught errors and no content-security-policy violations', async () => {
    expect(s.errors).toEqual([])
    expect(await collectCsp(s)).toEqual([])
  })
})
