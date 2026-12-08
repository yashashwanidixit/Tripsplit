/**
 * The problem statement's "Edge Cases the App Must Handle" table, exercised through the real UI.
 * (The same rules are also covered at the logic level in tests/scenarios.test.ts.)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Browser, Page } from 'puppeteer-core'
import { BASE, click, collectCsp, createTrip, fmtNum, launch, loadDemoTrip, newSession, openTab, setValue, signInAsGuest, sleep, snap, text, waitText, type Tracked } from './helpers'

let browser: Browser
beforeAll(async () => { browser = await launch() })
afterAll(async () => { await browser?.close() })

const pad = (n: number) => String(n).padStart(2, '0')
const dayOffset = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

/** Opens the expense form from the trip header (desktop) and waits for it. */
async function openAddExpense(page: Page) {
  await page.$eval('.hero-add', (b) => (b as HTMLElement).click())
  await page.waitForSelector('.modal .pick')
}
async function openExpense(page: Page, title: string) {
  await click(page, title, '.list-item')
  await page.waitForSelector('.modal .pick')
}
/** Is this person ticked in the expense form's "Split between" list? */
const isTicked = (page: Page, person: string) =>
  page.evaluate((p) => {
    const row = [...document.querySelectorAll('.modal .pick')].find((l) => l.textContent?.includes(p))
    return row ? (row.querySelector('input[type=checkbox]') as HTMLInputElement).checked : null
  }, person)
const closeModal = async (page: Page) => { await page.keyboard.press('Escape'); await sleep(300) }

interface NewExpense { title: string; amount: string; paidBy?: string; among?: string[] }
async function addExpense(page: Page, e: NewExpense) {
  await openAddExpense(page)
  await page.type('.modal input[placeholder="Dinner at Jaipur"]', e.title)
  await page.type('.modal input[inputmode=decimal]', e.amount)
  if (e.paidBy) {
    const value = await page.$$eval('.modal select option', (os, who) => (os as HTMLOptionElement[]).find((o) => o.textContent?.startsWith(who))?.value, e.paidBy)
    await setValue(page, '.modal select', value!)
  }
  if (e.among) {
    await page.$$eval('.modal .pick', (rows, among) => {
      for (const r of rows) {
        const box = r.querySelector('input[type=checkbox]') as HTMLInputElement
        const want = (among as string[]).some((n) => r.textContent?.includes(n))
        if (box.checked !== want) box.click()
      }
    }, e.among)
  }
  await click(page, 'Add expense', '.modal button')
  await page.waitForSelector('.modal', { hidden: true })
  await waitText(page, e.title)
}

describe('late joiner, early leaver, partial splits, payer in the split, rounding (demo trip)', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser, { width: 1280, height: 900 })
    await signInAsGuest(s.page, 'Aman')
    await loadDemoTrip(s.page)
  })
  afterAll(async () => { await s.ctx.close() })

  it('PERSON JOINS MID-TRIP: not charged for earlier expenses, charged from their join day', async () => {
    await openExpense(s.page, 'Jaipur hotel booking') // Day 1: Neha joined on Day 4
    expect(await isTicked(s.page, 'Neha')).toBe(false)
    expect(await text(s.page)).toMatch(/Joined/)
    expect(await isTicked(s.page, 'Riya')).toBe(true)
    await closeModal(s.page)
    await openExpense(s.page, 'Scooter rental') // Day 4: Neha is in
    expect(await isTicked(s.page, 'Neha')).toBe(true)
    await closeModal(s.page)
  })

  it("an admin can still include the late joiner in an earlier expense on purpose", async () => {
    await openExpense(s.page, 'Jaipur hotel booking')
    // Aman is the trip admin, so Neha's checkbox is enabled
    const disabled = await s.page.evaluate(() => {
      const row = [...document.querySelectorAll('.modal .pick')].find((l) => l.textContent?.includes('Neha'))
      return (row!.querySelector('input[type=checkbox]') as HTMLInputElement).disabled
    })
    expect(disabled).toBe(false)
    await closeModal(s.page)
  })

  it('SAME PERSON PAYS AND IS IN THE SPLIT: their own share is not counted as owed to them', async () => {
    // Aman paid ₹2,750 for souvenirs split four ways: owed 2750 - 687.50
    expect(await text(s.page)).toContain('you lent ₹2,062.50')
  })

  it('AMOUNTS THAT DO NOT DIVIDE EVENLY: the split shares add up to the total exactly', async () => {
    await openAddExpense(s.page)
    await s.page.type('.modal input[inputmode=decimal]', '1000.01')
    await sleep(300)
    const shares = await s.page.$$eval('.modal .pick .mono', (els) => els.map((e) => e.textContent ?? ''))
    expect(shares.length).toBeGreaterThanOrEqual(3)
    const sum = Math.round(shares.reduce((t, x) => t + Number(x.replace(/[^0-9.]/g, '')), 0) * 100)
    expect(sum).toBe(100001)
    await closeModal(s.page)
  })

  it('EXACT SPLIT must add up to the total before it can be saved', async () => {
    await openAddExpense(s.page)
    await s.page.type('.modal input[placeholder="Dinner at Jaipur"]', 'Exact test')
    await s.page.type('.modal input[inputmode=decimal]', '100')
    await click(s.page, 'Exact', '.modal .seg button')
    await sleep(300)
    await setValue(s.page, '.modal .pick input[inputmode=decimal]', '99') // deliberately wrong: the four amounts now add up to 174
    await click(s.page, 'Add expense', '.modal button')
    await waitText(s.page, /Amounts must add up to/)
    await closeModal(s.page)
  })

  it('PERSON LEAVES EARLY: not pre-selected for expenses after their last day', async () => {
    await openTab(s.page, 'People')
    await s.page.$$eval('.list-item', (rows) => {
      const row = rows.find((r) => r.textContent?.includes('Karan'))!
      ;(([...row.querySelectorAll('button')].find((b) => b.textContent?.includes('Mark as left'))) as HTMLElement).click()
    })
    await s.page.waitForSelector('.modal input[type=date]')
    await setValue(s.page, '.modal input[type=date]', dayOffset(-3)) // left three days ago
    await click(s.page, 'Confirm', '.modal button')
    await waitText(s.page, 'Left trip')
    await openTab(s.page, 'Expenses')
    await openAddExpense(s.page) // dated today by default
    expect(await isTicked(s.page, 'Karan')).toBe(false)
    expect(await text(s.page)).toMatch(/Left /)
    expect(await isTicked(s.page, 'Riya')).toBe(true)
    await closeModal(s.page)
  })

  it('EXPENSE SPLIT AMONG ONLY SOME PEOPLE: only those people are affected', async () => {
    await addExpense(s.page, { title: 'Just two of us', amount: '600', paidBy: 'Aman', among: ['Aman', 'Riya'] })
    await openTab(s.page, 'Balances')
    await waitText(s.page, 'Everyone')
    await openTab(s.page, 'Expenses')
    await openExpense(s.page, 'Just two of us')
    expect(await isTicked(s.page, 'Neha')).toBe(false)
    expect(await isTicked(s.page, 'Riya')).toBe(true)
    await closeModal(s.page)
  })

  it('the whole session had no console errors or CSP violations', async () => {
    expect(s.errors).toEqual([])
    expect(await collectCsp(s)).toEqual([])
  })
})

describe('circular debts (A to B to C to A) are simplified away', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser)
    await signInAsGuest(s.page, 'Aman')
    await createTrip(s.page, 'Cycle test')
  })
  afterAll(async () => { await s.ctx.close() })

  it('three people who owe each other in a circle owe nothing after settlement', async () => {
    await openTab(s.page, 'People')
    for (const who of ['Riya', 'Karan']) {
      await click(s.page, 'Add person', 'button')
      await s.page.waitForSelector('.modal input[data-autofocus]')
      await s.page.type('.modal input[data-autofocus]', who)
      await snap(s.page, `cycle-before-add-${who}`)
      await s.page.$$eval('.modal button', (bs) => (bs.find((x) => x.textContent?.trim() === 'Add') as HTMLElement).click())
      await s.page.waitForSelector('.modal', { hidden: true, timeout: 15_000 })
      await waitText(s.page, who)
    }
    await openTab(s.page, 'Expenses')
    await addExpense(s.page, { title: 'Aman owes Riya', amount: '500', paidBy: 'Riya', among: ['Aman'] })
    await addExpense(s.page, { title: 'Riya owes Karan', amount: '500', paidBy: 'Karan', among: ['Riya'] })
    await addExpense(s.page, { title: 'Karan owes Aman', amount: '500', paidBy: 'Aman', among: ['Karan'] })
    await openTab(s.page, 'Balances')
    await waitText(s.page, 'Everyone is settled up')
    await openTab(s.page, 'Summary')
    await waitText(s.page, 'Nobody owes anything')
  })
})

describe('route: stop inserted between two stops, travel mode changed', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser)
    await signInAsGuest(s.page, 'Aman')
    await loadDemoTrip(s.page)
    await openTab(s.page, 'Route')
    await waitText(s.page, 'Insert stop after Jaipur')
  })
  afterAll(async () => { await s.ctx.close() })

  const order = (page: Page) => page.$$eval('.stop .rail + div strong', (els) => els.map((e) => e.textContent ?? ''))

  it('NEW STOP BETWEEN TWO STOPS: the order updates, and survives a reload', async () => {
    expect(await order(s.page)).toEqual(['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur'])
    await click(s.page, 'Insert stop after Jaipur', 'button')
    await s.page.waitForSelector('.modal input[data-autofocus]')
    await s.page.type('.modal input[data-autofocus]', 'Sanganer')
    await click(s.page, 'Save', '.modal button')
    await s.page.waitForFunction(() => document.querySelectorAll('.stop').length === 6, { timeout: 30_000 })
    expect(await order(s.page)).toEqual(['Delhi', 'Jaipur', 'Sanganer', 'Ajmer', 'Pushkar', 'Udaipur'])
    await s.page.reload({ waitUntil: 'load' })
    await waitText(s.page, 'Jaipur hotel booking', 30_000)
    await openTab(s.page, 'Route')
    await s.page.waitForFunction(() => document.querySelectorAll('.stop').length === 6, { timeout: 30_000 })
    expect(await order(s.page)).toEqual(['Delhi', 'Jaipur', 'Sanganer', 'Ajmer', 'Pushkar', 'Udaipur'])
  })

  it('TRAVEL MODE CHANGED BETWEEN TWO STOPS: the new mode is saved and shown for that journey', async () => {
    const sel = 'select[aria-label^="Travel mode from Jaipur"]'
    await setValue(s.page, sel, 'flight')
    await sleep(1200)
    await s.page.reload({ waitUntil: 'load' })
    await waitText(s.page, 'Jaipur hotel booking', 30_000)
    await openTab(s.page, 'Route')
    await s.page.waitForSelector(sel)
    expect(await s.page.$eval(sel, (e) => (e as HTMLSelectElement).value)).toBe('flight')
    // and only that leg changed
    expect(await s.page.$eval('select[aria-label^="Travel mode from Delhi"]', (e) => (e as HTMLSelectElement).value)).toBe('train')
  })

  it('stops can be removed again through a confirmation', async () => {
    await s.page.$eval('[aria-label="Edit Sanganer"]', (b) => (b as HTMLElement).click())
    await s.page.waitForSelector('.modal')
    await click(s.page, 'Remove', '.modal button')
    await waitText(s.page, 'Remove Sanganer?')
    await s.page.$$eval('.modal button.danger', (b) => (b[0] as HTMLElement).click())
    await s.page.waitForFunction(() => document.querySelectorAll('.stop').length === 5, { timeout: 20_000 })
    expect(await order(s.page)).toEqual(['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur'])
  })
})

describe('two people at the same time (real-time sync, no data loss)', () => {
  let a: Tracked
  let b: Tracked
  beforeAll(async () => {
    a = await newSession(browser)
    b = await newSession(browser)
    await signInAsGuest(a.page, 'Aman')
    await createTrip(a.page, 'Shared trip')
    await signInAsGuest(b.page, 'Riya')
  })
  afterAll(async () => { await a.ctx.close(); await b.ctx.close() })

  it('INVITE BY LINK: a second person joins with the code and appears for the first', async () => {
    await openTab(a.page, 'People')
    const code = await a.page.$eval('section.tint .kpi', (e) => (e.textContent ?? '').trim())
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    await b.page.goto(`${BASE}/join/${code}`, { waitUntil: 'load' })
    await waitText(b.page, 'Join trip')
    await click(b.page, 'Join trip', 'button')
    await b.page.waitForSelector('.trip-hero', { timeout: 30_000 })
    await waitText(a.page, 'Riya') // live, without a reload
  })

  it('REAL-TIME: an expense added by one person shows up for the other without a refresh', async () => {
    await openTab(a.page, 'Expenses')
    await addExpense(a.page, { title: 'Taxi', amount: '300' })
    await waitText(b.page, 'Taxi', 30_000)
  })

  it('a regular member cannot close the trip, only the admin can', async () => {
    await openTab(b.page, 'Summary')
    await waitText(b.page, 'Settlement plan', 30_000)
    expect(await text(b.page)).toMatch(/trip admin closes the trip/)
    expect(await text(b.page)).not.toMatch(/Close trip and settle/)
  })

  it('EDITING DIFFERENT FIELDS AT THE SAME TIME: both changes are kept', async () => {
    await openTab(a.page, 'People') // promote Riya so she may edit Aman's expense
    await a.page.$$eval('.list-item', (rows) => {
      const row = rows.find((r) => r.textContent?.includes('Riya'))!
      ;([...row.querySelectorAll('button')].find((x) => x.textContent?.includes('Make admin')) as HTMLElement).click()
    })
    await waitText(a.page, /Riya[\s\S]*Admin/)
    await openTab(a.page, 'Expenses')
    await openTab(b.page, 'Expenses')
    await openExpense(a.page, 'Taxi')
    await sleep(800) // let Riya's screen pick up her new admin role
    await openExpense(b.page, 'Taxi')

    await setValue(a.page, '.modal input[placeholder="Dinner at Jaipur"]', 'Taxi to airport')
    await click(a.page, 'Save changes', '.modal button')
    await waitText(a.page, 'Expense updated')

    await click(b.page, 'Activities', '.modal [role=radio]') // Riya still has the old version open
    await click(b.page, 'Save changes', '.modal button')
    await waitText(b.page, /merged with a change/, 30_000)

    await sleep(800)
    await openExpense(a.page, 'Taxi to airport')
    expect(await a.page.$eval('.modal [role=radio][aria-checked=true]', (e) => e.textContent?.trim())).toContain('Activities')
    await closeModal(a.page)
  })

  it('EDITING THE SAME FIELD AT THE SAME TIME: the second save is refused, nothing is silently overwritten', async () => {
    await openExpense(a.page, 'Taxi to airport')
    await openExpense(b.page, 'Taxi to airport')
    await setValue(a.page, '.modal input[placeholder="Dinner at Jaipur"]', 'Version A')
    await click(a.page, 'Save changes', '.modal button')
    await waitText(a.page, 'Expense updated')
    await setValue(b.page, '.modal input[placeholder="Dinner at Jaipur"]', 'Version B')
    await click(b.page, 'Save changes', '.modal button')
    await waitText(b.page, /just changed the title/, 30_000)
    await closeModal(b.page)
    await waitText(b.page, 'Version A') // the winning edit is what everyone sees
    expect(await text(b.page)).not.toContain('Version B')
  })

  it('no errors or CSP violations for either person', async () => {
    expect(a.errors).toEqual([])
    expect(b.errors).toEqual([])
    expect(await collectCsp(a)).toEqual([])
    expect(await collectCsp(b)).toEqual([])
  })
})

describe('closing the trip', () => {
  let s: Tracked
  beforeAll(async () => {
    s = await newSession(browser)
    await signInAsGuest(s.page, 'Aman')
    await loadDemoTrip(s.page)
  })
  afterAll(async () => { await s.ctx.close() })

  it('the admin closes the trip: it becomes read-only and the final settlement is shown', async () => {
    await openTab(s.page, 'Summary')
    await click(s.page, 'Close trip and settle', 'button')
    await waitText(s.page, 'Close this trip?')
    await s.page.$$eval('.modal button', (b) => (b.find((x) => x.textContent?.trim() === 'Close trip') as HTMLElement).click())
    await waitText(s.page, 'This trip is closed')
    expect(await s.page.$('.hero-add')).toBeNull() // no more "Add expense"
    expect(await s.page.$('.fab')).toBeNull()
    await openTab(s.page, 'Expenses')
    const fixedTotal = await s.page.$$eval('.mini-stats .kpi', (e) => e[0].textContent ?? '')
    expect(fmtNum(fixedTotal)).toBeGreaterThan(0)
  })

  it('the admin can reopen it', async () => {
    await openTab(s.page, 'Summary')
    await click(s.page, 'Reopen', 'button')
    await waitText(s.page, 'Trip in progress')
  })
})
