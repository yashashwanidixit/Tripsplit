import { afterEach, describe, expect, it, vi } from 'vitest'
import { isValidUpi, upiLink } from '../src/lib/upi'
import { paymentKey, paymentProgress, type PaymentRecord } from '../src/lib/payments'
import { buildTimeline } from '../src/lib/timeline'
import { memberBreakdown } from '../src/lib/breakdown'
import { buildActivity } from '../src/lib/activity'
import { exploreStop, isEmptyExplore, sectionLines } from '../src/lib/explore'
import { estimateTravel, fmtHours, geocode, haversineKm } from '../src/lib/geocode'
import { writeOrQueue } from '../src/lib/db'
import { addDays, daysBetween, fmtDay, toDay } from '../src/lib/dates'
import { formatMoney, minorFactor, parseAmount } from '../src/lib/money'
import { needsRebalance, orderBetween, renumber } from '../src/lib/order'
import { CATEGORIES, analyse } from '../src/lib/analysis'
import { validateExact } from '../src/lib/split'
import type { Expense, Member, Trip } from '../src/types'

const exp = (p: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'shares'>): Expense => ({
  id: Math.random().toString(36).slice(2), title: 't', category: 'food', date: '2025-01-02', splitType: 'equal',
  fixed: false, overrides: [], createdBy: 'a', createdAt: 1, rev: 1, ...p,
})

describe('UPI links', () => {
  it('validates name@bank IDs', () => {
    for (const ok of ['aman@okaxis', 'riya.sharma@ybl', 'k-9_x@paytm', '9876543210@upi']) expect(isValidUpi(ok)).toBe(true)
    for (const bad of ['', 'aman', '@bank', 'a@', 'has space@bank', 'a@b', 'x@bank@bank', 'ab@bank1']) expect(isValidUpi(bad)).toBe(false)
  })

  it('builds a pay link with the exact amount from integer paise', () => {
    const link = upiLink({ upi: 'riya@okaxis', name: 'Riya Sharma', amount: 294609, note: 'Rajasthan Trip settlement' })!
    expect(link.startsWith('upi://pay?')).toBe(true)
    expect(link).toContain('pa=riya@okaxis')
    expect(link).toContain('am=2946.09')
    expect(link).toContain('cu=INR')
    expect(link).toContain('pn=Riya%20Sharma')
    expect(link).toContain('tn=Rajasthan%20Trip%20settlement')
  })

  it('formats whole and single-digit paise without float errors', () => {
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: 100, note: 'n' })).toContain('am=1.00')
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: 5, note: 'n' })).toContain('am=0.05')
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: 1999, note: 'n' })).toContain('am=19.99')
  })

  it('refuses bad input instead of making a broken link', () => {
    expect(upiLink({ upi: 'nope', name: 'A', amount: 100, note: 'n' })).toBeNull()
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: 0, note: 'n' })).toBeNull()
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: -5, note: 'n' })).toBeNull()
    expect(upiLink({ upi: 'a1@ybl', name: 'A', amount: 10.5, note: 'n' })).toBeNull()
  })

  it('encodes characters that could break the URL', () => {
    const link = upiLink({ upi: 'a1@ybl', name: 'A&B=C', amount: 100, note: 'x&am=999999' })!
    expect(link).not.toContain('&am=999999')
    expect(link.match(/am=/g)).toHaveLength(1)
  })
})

describe('settlement progress', () => {
  const plan = [{ from: 'k', to: 'a', amount: 1000 }, { from: 'r', to: 'a', amount: 500 }, { from: 'n', to: 'a', amount: 250 }]
  const rec = (t: (typeof plan)[number]): PaymentRecord => ({ id: paymentKey(t), ...t, markedBy: 'a', paidAt: 1 })

  it('counts paid transfers and amounts', () => {
    expect(paymentProgress(plan, [])).toMatchObject({ paid: 0, total: 3, percent: 0, paidAmount: 0, totalAmount: 1750 })
    expect(paymentProgress(plan, [rec(plan[0])])).toMatchObject({ paid: 1, percent: 33, paidAmount: 1000 })
    expect(paymentProgress(plan, plan.map(rec))).toMatchObject({ paid: 3, percent: 100, paidAmount: 1750 })
  })

  it('an empty plan is complete', () => {
    expect(paymentProgress([], [])).toMatchObject({ total: 0, percent: 100 })
  })

  it('a mark made for an old plan stops matching once the amount changes', () => {
    const stale = { id: paymentKey({ from: 'k', to: 'a', amount: 900 }), from: 'k', to: 'a', amount: 900, markedBy: 'a', paidAt: 1 }
    expect(paymentProgress(plan, [stale]).paid).toBe(0)
  })

  it('keys are unique per from/to/amount', () => {
    const keys = new Set([paymentKey(plan[0]), paymentKey(plan[1]), paymentKey({ from: 'a', to: 'k', amount: 1000 })])
    expect(keys.size).toBe(3)
  })
})

describe('timeline', () => {
  const ids = ['a', 'b']
  const e1 = exp({ amount: 1000, paidBy: 'a', shares: { a: 500, b: 500 }, date: '2025-01-02' })
  const e2 = exp({ amount: 600, paidBy: 'b', shares: { a: 300, b: 300 }, date: '2025-01-04' })
  const e3 = exp({ amount: 200, paidBy: 'a', shares: { a: 100, b: 100 }, date: '2025-01-02' })

  it('groups by day in order and accumulates', () => {
    const t = buildTimeline(ids, [e2, e1, e3])
    expect(t.days).toEqual(['2025-01-02', '2025-01-04'])
    expect(t.daily).toEqual([1200, 600])
    expect(t.cumulative).toEqual([1200, 1800])
    expect(t.balances.a).toEqual([600, 300])
    expect(t.balances.b).toEqual([-600, -300])
  })

  it('handles no expenses', () => {
    const t = buildTimeline(ids, [])
    expect(t.days).toEqual([])
    expect(t.cumulative).toEqual([])
    expect(t.balances.a).toEqual([])
  })
})

describe('member breakdown', () => {
  it('lists only the expenses a member is involved in, oldest first, with matching totals', () => {
    const a = exp({ amount: 900, paidBy: 'a', shares: { a: 300, b: 300, c: 300 }, date: '2025-01-03' })
    const b = exp({ amount: 400, paidBy: 'b', shares: { a: 200, b: 200 }, date: '2025-01-01' })
    const c = exp({ amount: 100, paidBy: 'b', shares: { b: 100 }, date: '2025-01-02' })
    const r = memberBreakdown('a', [a, b, c])
    expect(r.rows.map((x) => x.expense.id)).toEqual([b.id, a.id])
    expect(r.paid).toBe(900)
    expect(r.share).toBe(500)
    expect(r.net).toBe(400)
  })
})

describe('activity feed', () => {
  const trip = { id: 't', name: 'T', createdBy: 'a', createdAt: 100, status: 'closed', closedAt: 900 } as Trip
  const members = [
    { id: 'a', name: 'Aman', joinedAt: 100, leftAt: null },
    { id: 'n', name: 'Neha', joinedAt: 400, leftAt: 800 },
  ] as Member[]
  const e = exp({ amount: 500, paidBy: 'a', shares: { a: 500 }, createdAt: 500, title: 'Lunch', createdBy: 'a' })
  const nameOf = (id: string) => (id === 'a' ? 'Aman' : id === 'n' ? 'Neha' : id)

  it('is newest first and covers every kind of event', () => {
    const feed = buildActivity({
      trip, members, expenses: [e], nameOf, fmt: (m) => `Rs ${m / 100}`,
      payments: [{ id: 'p', from: 'n', to: 'a', amount: 500, markedBy: 'a', paidAt: 950 }],
    })
    expect(feed.map((i) => i.kind)).toEqual(['paid', 'closed', 'left', 'expense', 'joined', 'created'])
    expect(feed[0].text).toContain('Neha paying Aman')
    expect(feed.find((i) => i.kind === 'expense')!.detail).toBe('Rs 5 paid by Aman')
    expect(feed.map((i) => i.at)).toEqual([...feed.map((i) => i.at)].sort((x, y) => y - x))
  })

  it("does not announce the creator 'joining' their own trip", () => {
    const feed = buildActivity({ trip, members, expenses: [], payments: [], nameOf, fmt: String })
    expect(feed.some((i) => i.id === 'join-a')).toBe(false)
  })
})

describe('explore (Wikipedia / Wikivoyage)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads a section of a Wikivoyage extract and stops at the next heading', () => {
    const text = ['Intro text here that is long enough.', '== See ==', 'Amer Fort is the main attraction in the area.', '=== Palaces ===', 'City Palace has a museum worth visiting.', 'short', '== Eat ==', 'Dal baati churma is the classic local dish.', '== Drink ==', 'Lassi is sold everywhere around town.'].join('\n')
    expect(sectionLines(text, 'See')).toEqual(['Amer Fort is the main attraction in the area.', 'City Palace has a museum worth visiting.'])
    expect(sectionLines(text, 'Eat')).toEqual(['Dal baati churma is the classic local dish.'])
    expect(sectionLines(text, 'Sleep')).toEqual([])
  })

  it('limits and truncates long lines', () => {
    const long = 'x'.repeat(400)
    const out = sectionLines(`== See ==\n${long}\n${long}\n${long}`, 'See', 2)
    expect(out).toHaveLength(2)
    expect(out[0].length).toBeLessThanOrEqual(200)
    expect(out[0].endsWith('...')).toBe(true)
  })

  it('combines the three sources', async () => {
    const respond = (url: string) => {
      if (url.includes('page/summary')) return { type: 'standard', extract: 'Jaipur is the capital of Rajasthan.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Jaipur' } } }
      if (url.includes('wikivoyage')) return { query: { pages: { 1: { extract: '== See ==\nAmer Fort is the main attraction nearby.\n== Eat ==\nLaal maas is a famous spicy mutton curry.' } } } }
      return { query: { geosearch: [{ title: 'Jaipur', dist: 10 }, { title: 'Hawa Mahal', dist: 1234 }] } }
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => respond(url) })))
    const r = await exploreStop('Jaipur', 26.9, 75.78)
    expect(r.about).toContain('capital of Rajasthan')
    expect(r.see).toHaveLength(1)
    expect(r.eat).toHaveLength(1)
    expect(r.nearby).toEqual([{ title: 'Hawa Mahal', url: 'https://en.wikipedia.org/wiki/Hawa_Mahal', distanceKm: 1.2 }])
  })

  it('returns empty data, never throws, when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const r = await exploreStop('Nowhere', null, null)
    expect(isEmptyExplore(r)).toBe(true)
  })

  it('ignores disambiguation pages and bad HTTP statuses', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.includes('summary') ? { ok: true, json: async () => ({ type: 'disambiguation', extract: 'may refer to' }) } : { ok: false, json: async () => ({}) })))
    expect(isEmptyExplore(await exploreStop('Springfield', 1, 1))).toBe(true)
  })
})

describe('geography helpers', () => {
  it('haversine: Delhi to Jaipur is about 235 km in a straight line', () => {
    const km = haversineKm({ lat: 28.6139, lng: 77.209 }, { lat: 26.9124, lng: 75.7873 })
    expect(km).toBeGreaterThan(225)
    expect(km).toBeLessThan(245)
  })
  it('is zero for the same point and symmetric', () => {
    const p = { lat: 10, lng: 20 }, q = { lat: -5, lng: 40 }
    expect(haversineKm(p, p)).toBe(0)
    expect(haversineKm(p, q)).toBeCloseTo(haversineKm(q, p), 9)
  })
  it('flights are much faster than walking over the same distance', () => {
    expect(estimateTravel(500, 'flight').hours).toBeLessThan(estimateTravel(500, 'car').hours)
    expect(estimateTravel(10, 'walk').hours).toBeGreaterThan(estimateTravel(10, 'bike').hours)
  })
  it('formats durations', () => {
    expect(fmtHours(0.5)).toBe('30m')
    expect(fmtHours(3.25)).toBe('3h 15m')
    expect(fmtHours(2)).toBe('2h')
  })
})

describe('dates', () => {
  it('adds and diffs whole days across month and year ends', () => {
    expect(addDays('2024-12-30', 3)).toBe('2025-01-02')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29') // leap year
    expect(daysBetween('2025-01-01', '2025-01-07')).toBe(6)
    expect(daysBetween('2025-01-07', '2025-01-01')).toBe(-6)
  })
  it('formats days and round trips timestamps', () => {
    expect(toDay(new Date(2025, 0, 5, 23, 59).getTime())).toBe('2025-01-05')
    expect(fmtDay('2025-03-09')).toMatch(/9/)
  })
})

describe('money', () => {
  it('uses the right number of decimals per currency', () => {
    expect(minorFactor('INR')).toBe(100)
    expect(minorFactor('JPY')).toBe(1)
    expect(parseAmount('1,234.50', 'INR')).toBe(123450)
    expect(parseAmount('1234', 'JPY')).toBe(1234)
  })
  it('rejects malformed input', () => {
    for (const bad of ['', ' ', '-5', '1e3', '1.234', '1..2', 'abc', '₹100', '12,3,4.5x']) expect(parseAmount(bad, 'INR')).toBeNull()
  })
  it('formats with a currency symbol', () => {
    expect(formatMoney(123450, 'INR')).toContain('1,234.50')
    expect(formatMoney(100, 'USD')).toContain('1.00')
  })
})

describe('ordering helpers', () => {
  it('first, last and middle positions', () => {
    expect(orderBetween(null, null)).toBe(1000)
    expect(orderBetween(null, 500)).toBeLessThan(500)
    expect(orderBetween(500, null)).toBeGreaterThan(500)
  })
  it('detects when a gap is exhausted and renumbers evenly', () => {
    let lo = 1
    const hi = 2
    for (let i = 0; i < 60; i++) lo = orderBetween(lo, hi)
    expect(needsRebalance(lo, hi)).toBe(true)
    expect(renumber([{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toEqual({ a: 1000, b: 2000, c: 3000 })
  })
})

describe('analysis', () => {
  it('lists every category, even with no spend, and sorts days', () => {
    const a = analyse(['a'], [exp({ amount: 100, paidBy: 'a', shares: { a: 100 }, date: '2025-01-09' }), exp({ amount: 50, paidBy: 'a', shares: { a: 50 }, date: '2025-01-03', category: 'stay' })])
    expect(Object.keys(a.byCategory).sort()).toEqual([...CATEGORIES].sort())
    expect(a.byDay.map((d) => d.day)).toEqual(['2025-01-03', '2025-01-09'])
    expect(a.total).toBe(150)
  })
  it('exact validation reports the shortfall', () => {
    expect(validateExact(100, { a: 60, b: 30 })).toContain('90')
  })
})


describe('geocode (OpenStreetMap place lookup) never breaks the app', () => {
  afterEach(() => vi.unstubAllGlobals())
  const ok = (data: unknown) => vi.fn(async () => ({ ok: true, json: async () => data }))

  it('returns coordinates for a found place', async () => {
    vi.stubGlobal('fetch', ok([{ lat: '26.9124', lon: '75.7873' }]))
    expect(await geocode('Jaipur')).toEqual({ lat: 26.9124, lng: 75.7873 })
  })

  it('returns null for an empty query without calling the network', async () => {
    const f = ok([])
    vi.stubGlobal('fetch', f)
    expect(await geocode('   ')).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('returns null when nothing is found, on an HTTP error, and when the network fails', async () => {
    vi.stubGlobal('fetch', ok([]))
    expect(await geocode('Nowhereville')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => [] })))
    expect(await geocode('Jaipur')).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    expect(await geocode('Jaipur')).toBeNull()
  })

  it('encodes the place name safely in the request', async () => {
    const f = ok([])
    vi.stubGlobal('fetch', f)
    await geocode('A&B=C #1')
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain('q=A%26B%3DC%20%231')
  })
})

describe('writeOrQueue (offline writes)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('waits for the real result while online', async () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(await writeOrQueue(Promise.resolve('saved'))).toBe('saved')
    await expect(writeOrQueue(Promise.reject(new Error('denied')))).rejects.toThrow('denied')
  })

  it('returns immediately while offline, and swallows the late failure instead of crashing', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const never = new Promise<string>(() => {})
    expect(await writeOrQueue(never)).toBeUndefined() // would hang forever without the queue
    expect(await writeOrQueue(Promise.reject(new Error('later')))).toBeUndefined()
  })
})
