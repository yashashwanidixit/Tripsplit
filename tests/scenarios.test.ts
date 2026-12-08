/**
 * One test group per row of the problem statement's "Edge Cases the App Must Handle" table (Section 5),
 * plus the sample scenario from Section 9. These exercise the same pure modules the UI calls.
 */
import { describe, expect, it } from 'vitest'
import { equalSplit } from '../src/lib/split'
import { computeBalances, settle } from '../src/lib/settle'
import { eligibleIds, isEligible } from '../src/lib/eligibility'
import { analyse } from '../src/lib/analysis'
import { orderBetween } from '../src/lib/order'
import { mergeExpense, type EditableExpense } from '../src/lib/merge'
import type { Expense, Member } from '../src/types'

const at = (day: string, time = '12:00:00') => new Date(`${day}T${time}`).getTime()
const member = (id: string, joined: string, left: string | null = null): Member => ({
  id, uid: null, name: id, role: 'member', joinedAt: at(joined), leftAt: left ? at(left) : null,
})
const expense = (p: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'shares'>): Expense => ({
  id: String(Math.random()), title: 't', category: 'food', date: '2025-01-02', splitType: 'equal',
  fixed: false, overrides: [], createdBy: 'a', createdAt: 0, rev: 1, ...p,
})
const START = '2025-01-01'

describe('Section 5: person joins mid-trip', () => {
  it('is not charged for earlier expenses, and is charged from the join day on', () => {
    const neha = member('neha', '2025-01-04')
    expect(isEligible(neha, '2025-01-01', START)).toBe(false)
    expect(isEligible(neha, '2025-01-03', START)).toBe(false)
    expect(isEligible(neha, '2025-01-04', START)).toBe(true)
    expect(isEligible(neha, '2025-01-06', START)).toBe(true)
  })

  it('an admin can still include them explicitly: their share then counts in balances', () => {
    const shares = equalSplit(900, ['aman', 'neha'], 'x') // admin ticked Neha for an earlier expense
    const bal = computeBalances(['aman', 'neha'], [expense({ amount: 900, paidBy: 'aman', shares })])
    expect(bal.neha).toBe(-450)
  })

  it('joining before the trip starts counts from the first day, so pre-trip bookings include them', () => {
    expect(isEligible(member('a', '2024-12-20'), '2024-12-25', '2025-01-01')).toBe(true)
  })
})

describe('Section 5: person leaves early', () => {
  it('is not charged for expenses after the exit day, but is for the exit day itself', () => {
    const karan = member('karan', '2025-01-01', '2025-01-03')
    expect(isEligible(karan, '2025-01-02', START)).toBe(true)
    expect(isEligible(karan, '2025-01-03', START)).toBe(true)
    expect(isEligible(karan, '2025-01-04', START)).toBe(false)
  })

  it('someone who joined late and left early is only eligible inside their window', () => {
    const m = member('m', '2025-01-03', '2025-01-05')
    const days = ['2025-01-02', '2025-01-03', '2025-01-04', '2025-01-05', '2025-01-06']
    expect(days.map((d) => isEligible(m, d, START))).toEqual([false, true, true, true, false])
  })
})

describe('Section 5: expense split among only some people', () => {
  it('only those people are affected', () => {
    const bal = computeBalances(['a', 'b', 'c', 'd'], [expense({ amount: 600, paidBy: 'a', shares: equalSplit(600, ['a', 'b'], 's') })])
    expect(bal).toEqual({ a: 300, b: -300, c: 0, d: 0 })
  })

  it('an expense can exclude the late joiner while other people are listed', () => {
    const members = [member('a', '2025-01-01'), member('b', '2025-01-01'), member('late', '2025-01-05')]
    expect(eligibleIds(members, '2025-01-02', START)).toEqual(['a', 'b'])
  })
})

describe('Section 5: same person pays and is part of the split', () => {
  it('their own share is not counted as owed to themselves', () => {
    const bal = computeBalances(['a', 'b', 'c'], [expense({ amount: 300, paidBy: 'a', shares: { a: 100, b: 100, c: 100 } })])
    expect(bal.a).toBe(200) // owed only b's and c's shares
    expect(bal.b).toBe(-100)
    expect(bal.c).toBe(-100)
    expect(settle(bal)).toHaveLength(2)
  })

  it('a payer who is the only person in the split owes and is owed nothing', () => {
    expect(computeBalances(['a', 'b'], [expense({ amount: 500, paidBy: 'a', shares: { a: 500 } })])).toEqual({ a: 0, b: 0 })
  })
})

describe('Section 5: amounts that do not divide evenly', () => {
  it('totals always match exactly', () => {
    for (const [total, n] of [[100, 3], [1, 2], [1000, 7], [999_999_99, 13], [5, 9], [0, 4]]) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`)
      expect(Object.values(equalSplit(total, ids, 'k')).reduce((s, v) => s + v, 0)).toBe(total)
    }
  })

  it('₹100.00 between three people is 33.34 + 33.33 + 33.33', () => {
    expect(Object.values(equalSplit(10000, ['a', 'b', 'c'], 'x')).sort()).toEqual([3333, 3333, 3334])
  })
})

describe('Section 5: circular debts (A to B to C to A)', () => {
  it('are simplified away completely', () => {
    const ids = ['a', 'b', 'c']
    const exp = [
      expense({ amount: 500, paidBy: 'b', shares: { a: 500 } }), // a owes b
      expense({ amount: 500, paidBy: 'c', shares: { b: 500 } }), // b owes c
      expense({ amount: 500, paidBy: 'a', shares: { c: 500 } }), // c owes a
    ]
    expect(settle(computeBalances(ids, exp))).toEqual([])
  })

  it('a partial cycle leaves only the net difference', () => {
    const ids = ['a', 'b', 'c']
    const exp = [
      expense({ amount: 500, paidBy: 'b', shares: { a: 500 } }),
      expense({ amount: 500, paidBy: 'c', shares: { b: 500 } }),
      expense({ amount: 300, paidBy: 'a', shares: { c: 300 } }),
    ]
    const plan = settle(computeBalances(ids, exp))
    expect(plan.reduce((s, t) => s + t.amount, 0)).toBe(200)
    expect(plan).toHaveLength(1)
  })
})

describe('Section 5: two people editing at the same time', () => {
  const base: EditableExpense = {
    title: 'Dinner', amount: 2400, category: 'food', date: '2025-01-02', paidBy: 'riya',
    splitType: 'equal', shares: { riya: 800, aman: 800, karan: 800 }, fixed: false, overrides: [],
  }

  it('edits to different fields are both kept (no data loss)', () => {
    const mine = { ...base, title: 'Dinner at Laxmi' }
    const theirs = { ...base, category: 'activities' as const }
    const { merged, conflicts } = mergeExpense(base, mine, theirs)
    expect(conflicts).toEqual([])
    expect(merged.title).toBe('Dinner at Laxmi')
    expect(merged.category).toBe('activities')
  })

  it('the amount and the shares travel together so the split can never be corrupted', () => {
    const mine = { ...base, amount: 3000, shares: { riya: 1000, aman: 1000, karan: 1000 } }
    const theirs = { ...base, title: 'Dinner!' }
    const { merged } = mergeExpense(base, mine, theirs)
    expect(merged.amount).toBe(3000)
    expect(Object.values(merged.shares).reduce((s, v) => s + v, 0)).toBe(3000)
    expect(merged.title).toBe('Dinner!')
  })

  it('both people changing the same field differently is reported, never silently overwritten', () => {
    const { conflicts } = mergeExpense(base, { ...base, title: 'A' }, { ...base, title: 'B' })
    expect(conflicts).toEqual(['title'])
  })

  it('both people making the identical change is not a conflict', () => {
    expect(mergeExpense(base, { ...base, title: 'Same' }, { ...base, title: 'Same' }).conflicts).toEqual([])
  })

  it('two people changing the amount differently conflicts on the whole amount-and-split group', () => {
    const a = { ...base, amount: 3000, shares: { riya: 1000, aman: 1000, karan: 1000 } }
    const b = { ...base, amount: 2700, shares: { riya: 900, aman: 900, karan: 900 } }
    expect(mergeExpense(base, a, b).conflicts).toEqual(['amount and split'])
  })
})

describe('Section 5: new stop added between two existing stops', () => {
  it('gets an order strictly between its neighbours, without touching any other stop', () => {
    const order = [1000, 2000, 3000]
    const mid = orderBetween(order[0], order[1])
    expect(mid).toBeGreaterThan(order[0])
    expect(mid).toBeLessThan(order[1])
    expect([...order, mid].sort((a, b) => a - b)).toEqual([1000, mid, 2000, 3000])
  })

  it('can be repeated many times in the same gap and keeps the order stable', () => {
    let lo = 1000
    const hi = 2000
    const placed: number[] = []
    for (let i = 0; i < 20; i++) { lo = orderBetween(lo, hi); placed.push(lo) }
    expect([...placed].sort((a, b) => a - b)).toEqual(placed)
    expect(placed.every((v) => v < hi)).toBe(true)
  })
})

describe('Section 9: the sample scenario end to end', () => {
  const members = [member('aman', '2025-01-01'), member('riya', '2025-01-01'), member('karan', '2025-01-01'), member('neha', '2025-01-04')]
  const ids = members.map((m) => m.id)
  const mk = (title: string, rupees: number, payer: string, day: string, fixed = false) => {
    const amount = rupees * 100
    return expense({ title, amount, paidBy: payer, date: day, fixed, shares: equalSplit(amount, eligibleIds(members, day, START), title) })
  }
  const exp = [mk('Jaipur hotel', 9000, 'aman', '2025-01-01', true), mk('Dinner', 2400, 'riya', '2025-01-02'), mk('Scooter', 1200, 'karan', '2025-01-04')]

  it("Neha is charged only the scooter: 1200/4", () => {
    const a = analyse(ids, exp)
    expect(a.perPersonSpend.neha).toBe(30000)
    expect(a.total).toBe(1260000)
  })

  it('Aman, Riya and Karan share the hotel and dinner three ways, the scooter four ways', () => {
    const a = analyse(ids, exp)
    expect(a.perPersonSpend.aman).toBe(300000 + 80000 + 30000)
  })

  it('the settlement is minimal and clears everyone', () => {
    const bal = computeBalances(ids, exp)
    const plan = settle(bal)
    expect(Object.values(bal).reduce((s, v) => s + v, 0)).toBe(0)
    expect(plan.length).toBeLessThanOrEqual(3)
    const net = { ...bal }
    plan.forEach((t) => { net[t.from] += t.amount; net[t.to] -= t.amount })
    expect(Object.values(net).every((v) => v === 0)).toBe(true)
  })
})
