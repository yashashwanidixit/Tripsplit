import { describe, expect, it } from 'vitest'
import { equalSplit, validateExact } from '../src/lib/split'
import { computeBalances, settle } from '../src/lib/settle'
import { isEligible, eligibleIds } from '../src/lib/eligibility'
import { parseAmount, formatMoney } from '../src/lib/money'
import { analyse } from '../src/lib/analysis'
import { orderBetween, needsRebalance } from '../src/lib/order'
import type { Expense, Member } from '../src/types'

const at = (day: string) => new Date(`${day}T12:00:00`).getTime()
const mk = (id: string, joined: string, left: string | null = null): Member => ({
  id, uid: null, name: id, role: 'member', joinedAt: at(joined), leftAt: left ? at(left) : null,
})
const exp = (p: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'shares'>): Expense => ({
  id: Math.random().toString(), title: 't', category: 'food', date: '2025-01-02', splitType: 'equal',
  fixed: false, overrides: [], createdBy: 'a', createdAt: 0, rev: 1, ...p,
})

describe('equalSplit', () => {
  it('always sums exactly to total', () => {
    for (let total = 0; total < 500; total += 7) {
      for (let n = 1; n <= 9; n++) {
        const ids = Array.from({ length: n }, (_, i) => 'p' + i)
        const s = equalSplit(total, ids, 'seed' + total)
        expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(total)
        const v = Object.values(s)
        expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(1)
      }
    }
  })
  it('splits 100.00 three ways as 33.34/33.33/33.33 in some order', () => {
    const s = Object.values(equalSplit(10000, ['a', 'b', 'c'], 'x')).sort()
    expect(s).toEqual([3333, 3333, 3334])
  })
  it('rejects empty selection', () => expect(() => equalSplit(100, [])).toThrow())
})

describe('validateExact', () => {
  it('accepts matching sums and rejects mismatches', () => {
    expect(validateExact(100, { a: 40, b: 60 })).toBeNull()
    expect(validateExact(100, { a: 40, b: 50 })).not.toBeNull()
    expect(validateExact(100, { a: -10, b: 110 })).not.toBeNull()
  })
})

describe('money', () => {
  it('parses amounts without float errors', () => {
    expect(parseAmount('2,400', 'INR')).toBe(240000)
    expect(parseAmount('0.29', 'INR')).toBe(29)
    expect(parseAmount('19.9', 'INR')).toBe(1990)
    expect(parseAmount('1.234', 'INR')).toBeNull()
    expect(parseAmount('abc', 'INR')).toBeNull()
    expect(parseAmount('500', 'JPY')).toBe(500)
    expect(parseAmount('5.5', 'JPY')).toBeNull()
  })
  it('formats', () => expect(formatMoney(900000, 'INR')).toContain('9,000'))
})

describe('eligibility', () => {
  const start = '2025-01-01'
  it('late joiner excluded from earlier days, included from join day', () => {
    const neha = mk('neha', '2025-01-04')
    expect(isEligible(neha, '2025-01-02', start)).toBe(false)
    expect(isEligible(neha, '2025-01-04', start)).toBe(true)
    expect(isEligible(neha, '2025-01-05', start)).toBe(true)
  })
  it('early leaver excluded after exit day', () => {
    const k = mk('k', '2025-01-01', '2025-01-03')
    expect(isEligible(k, '2025-01-03', start)).toBe(true)
    expect(isEligible(k, '2025-01-04', start)).toBe(false)
  })
  it('people who joined before the trip starts cover pre-trip bookings', () => {
    const a = mk('a', '2025-01-01')
    expect(isEligible(a, '2024-12-20', '2025-01-05')).toBe(true)
  })
  it('lists eligible ids', () => {
    const ms = [mk('a', '2025-01-01'), mk('n', '2025-01-04')]
    expect(eligibleIds(ms, '2025-01-02', start)).toEqual(['a'])
  })
})

describe('balances & settlement', () => {
  it('payer in the split is not owed their own share', () => {
    const e = exp({ amount: 300, paidBy: 'a', shares: { a: 100, b: 100, c: 100 } })
    const b = computeBalances(['a', 'b', 'c'], [e])
    expect(b).toEqual({ a: 200, b: -100, c: -100 })
  })
  it('balances always sum to zero', () => {
    const es = [
      exp({ amount: 1000, paidBy: 'a', shares: { a: 334, b: 333, c: 333 } }),
      exp({ amount: 501, paidBy: 'b', shares: { b: 251, c: 250 } }),
    ]
    const b = computeBalances(['a', 'b', 'c'], es)
    expect(Object.values(b).reduce((x, y) => x + y, 0)).toBe(0)
  })
  it('simplifies circular debts to zero transfers', () => {
    // A->B 100, B->C 100, C->A 100
    const es = [
      exp({ amount: 100, paidBy: 'b', shares: { a: 100 } }),
      exp({ amount: 100, paidBy: 'c', shares: { b: 100 } }),
      exp({ amount: 100, paidBy: 'a', shares: { c: 100 } }),
    ]
    expect(settle(computeBalances(['a', 'b', 'c'], es))).toEqual([])
  })
  it('finds the minimum number of transfers (two independent groups)', () => {
    // Two zero-sum pairs hidden among 4 people: minimum is 2 transfers; greedy-only can need 3.
    const bal = { a: 5, b: -5, c: 3, d: -3 }
    expect(settle(bal)).toHaveLength(2)
    const bal2 = { a: 10, b: 7, c: -9, d: -8 } // a+c... 10-9=1 no group; single group of 4 -> 3 transfers
    expect(settle(bal2)).toHaveLength(3)
    const bal3 = { a: 8, b: 2, c: -7, d: -3 } // {a:8,c:-7,...}: a+b+c+d=0, subgroups? 8-... none except all
    expect(settle(bal3).length).toBeLessThanOrEqual(3)
  })
  it('transfers settle every balance exactly', () => {
    const bal = { a: 1234, b: -34, c: -500, d: 200, e: -900 }
    const t = settle(bal)
    const net: Record<string, number> = { ...bal }
    t.forEach((x) => { net[x.from] += x.amount; net[x.to] -= x.amount })
    Object.values(net).forEach((v) => expect(v).toBe(0))
    t.forEach((x) => expect(x.amount).toBeGreaterThan(0))
  })
  it('handles large groups via the fallback', () => {
    const bal: Record<string, number> = {}
    for (let i = 0; i < 20; i++) bal['p' + String(i).padStart(2, '0')] = i < 10 ? 100 : -100
    const t = settle(bal)
    const net = { ...bal }
    t.forEach((x) => { net[x.from] += x.amount; net[x.to] -= x.amount })
    Object.values(net).forEach((v) => expect(v).toBe(0))
  })
})

describe('sample scenario from the problem statement', () => {
  it('late joiner Neha is not charged for hotel or Day 2 dinner', () => {
    const start = '2025-01-01'
    const members = [mk('aman', '2025-01-01'), mk('riya', '2025-01-01'), mk('karan', '2025-01-01'), mk('neha', '2025-01-04')]
    const hotelIds = eligibleIds(members, '2025-01-02', start)
    const dinnerIds = eligibleIds(members, '2025-01-02', start)
    const scooterIds = eligibleIds(members, '2025-01-04', start)
    expect(hotelIds).not.toContain('neha')
    expect(scooterIds).toContain('neha')
    const es = [
      exp({ amount: 900000, paidBy: 'aman', shares: equalSplit(900000, hotelIds, 'h') }),
      exp({ amount: 240000, paidBy: 'riya', shares: equalSplit(240000, dinnerIds, 'd') }),
      exp({ amount: 120000, paidBy: 'karan', shares: equalSplit(120000, scooterIds, 's'), date: '2025-01-04' }),
    ]
    const bal = computeBalances(members.map((m) => m.id), es)
    expect(Object.values(bal).reduce((a, b) => a + b, 0)).toBe(0)
    expect(bal.neha).toBe(-30000)
    const a = analyse(members.map((m) => m.id), es)
    expect(a.total).toBe(1260000)
    expect(a.perPersonSpend.neha).toBe(30000)
  })
})

describe('ordering', () => {
  it('inserts between neighbours', () => {
    expect(orderBetween(1000, 2000)).toBe(1500)
    expect(orderBetween(null, 1000)).toBe(0)
    expect(orderBetween(2000, null)).toBe(3000)
    expect(needsRebalance(1, 1 + 1e-9)).toBe(true)
  })
})
