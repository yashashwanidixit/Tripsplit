import { describe, expect, it } from 'vitest'
import { equalSplit, validateExact } from '../src/lib/split'
import { computeBalances, settle } from '../src/lib/settle'
import { buildTimeline } from '../src/lib/timeline'
import { memberBreakdown } from '../src/lib/breakdown'
import { analyse } from '../src/lib/analysis'
import { parseAmount, toMajorString } from '../src/lib/money'
import type { Expense } from '../src/types'

/** Small deterministic PRNG so a failure is reproducible. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

const mkExpense = (over: Partial<Expense> & Pick<Expense, 'amount' | 'paidBy' | 'shares'>): Expense => ({
  id: String(Math.random()), title: 't', category: 'food', date: '2025-01-01', splitType: 'equal',
  fixed: false, overrides: [], createdBy: 'a', createdAt: 0, rev: 1, ...over,
})

/** Independent oracle: the fewest transfers is (people with a balance) - (max number of zero-sum groups). Brute force over every set partition. */
function bruteMinTransfers(values: number[]): number {
  const n = values.length
  if (n === 0) return 0
  let bestGroups = 1
  const groups: number[][] = []
  const rec = (i: number) => {
    if (i === n) {
      if (groups.every((g) => g.reduce((s, v) => s + v, 0) === 0)) bestGroups = Math.max(bestGroups, groups.length)
      return
    }
    for (const g of groups) { g.push(values[i]); rec(i + 1); g.pop() }
    groups.push([values[i]]); rec(i + 1); groups.pop()
  }
  rec(0)
  return n - bestGroups
}

function randomExpenses(r: () => number, ids: string[], count: number): Expense[] {
  const out: Expense[] = []
  for (let k = 0; k < count; k++) {
    const amount = int(r, 1, 500000)
    const who = ids.filter(() => r() < 0.7)
    const split = who.length ? who : [ids[0]]
    out.push(mkExpense({
      amount, paidBy: ids[int(r, 0, ids.length - 1)], shares: equalSplit(amount, split, `s${k}`),
      date: `2025-01-${String(int(r, 1, 9)).padStart(2, '0')}`, createdAt: k,
    }))
  }
  return out
}

describe('equalSplit properties', () => {
  it('always sums exactly, differs by at most 1 unit, and is deterministic (500 random cases)', () => {
    const r = rng(1)
    for (let i = 0; i < 500; i++) {
      const total = int(r, 0, 10_000_000)
      const n = int(r, 1, 30)
      const ids = Array.from({ length: n }, (_, k) => `p${k}`)
      const a = equalSplit(total, ids, `seed${i}`)
      const b = equalSplit(total, [...ids].reverse(), `seed${i}`)
      const vals = Object.values(a)
      expect(vals.reduce((s, v) => s + v, 0)).toBe(total)
      expect(Math.max(...vals) - Math.min(...vals)).toBeLessThanOrEqual(1)
      expect(b).toEqual(a) // input order must not change the result
    }
  })

  it('spreads the leftover unit around instead of always charging the same person', () => {
    const ids = ['a', 'b', 'c']
    const extra = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const s = equalSplit(100, ids, `e${i}`) // 100 = 33*3 + 1
      extra.add(Object.entries(s).find(([, v]) => v === 34)![0])
    }
    expect(extra.size).toBe(3)
  })
})

describe('validateExact properties', () => {
  it('accepts exactly the share sets that add up to the total', () => {
    const r = rng(2)
    for (let i = 0; i < 300; i++) {
      const n = int(r, 1, 8)
      const shares: Record<string, number> = {}
      for (let k = 0; k < n; k++) shares[`p${k}`] = int(r, 0, 1000)
      const sum = Object.values(shares).reduce((s, v) => s + v, 0)
      expect(validateExact(sum, shares)).toBeNull()
      expect(validateExact(sum + 1, shares)).not.toBeNull()
    }
  })
})

describe('balances and settlement properties', () => {
  it('balances always sum to zero and equal paid minus consumed (200 random trips)', () => {
    const r = rng(3)
    for (let i = 0; i < 200; i++) {
      const ids = Array.from({ length: int(r, 2, 9) }, (_, k) => `p${k}`)
      const exp = randomExpenses(r, ids, int(r, 1, 25))
      const bal = computeBalances(ids, exp)
      expect(Object.values(bal).reduce((s, v) => s + v, 0)).toBe(0)
      const a = analyse(ids, exp)
      for (const id of ids) expect(bal[id]).toBe(a.perPersonPaid[id] - a.perPersonSpend[id])
    }
  })

  it('settlement clears every balance exactly with positive transfers (200 random trips)', () => {
    const r = rng(4)
    for (let i = 0; i < 200; i++) {
      const ids = Array.from({ length: int(r, 2, 10) }, (_, k) => `p${k}`)
      const bal = computeBalances(ids, randomExpenses(r, ids, int(r, 1, 25)))
      const net = { ...bal }
      for (const t of settle(bal)) {
        expect(t.amount).toBeGreaterThan(0)
        expect(t.from).not.toBe(t.to)
        net[t.from] += t.amount
        net[t.to] -= t.amount
      }
      for (const v of Object.values(net)) expect(v).toBe(0)
    }
  })

  it('uses the provably minimum number of transfers (matches brute force, 300 random cases)', () => {
    const r = rng(5)
    for (let i = 0; i < 300; i++) {
      const n = int(r, 2, 8)
      // build zero-sum balances from a few small groups so that real savings exist
      const vals: number[] = []
      let remaining = n
      while (remaining > 0) {
        const k = remaining === 1 ? 1 : int(r, 1, Math.min(remaining, 4))
        const chunk = Array.from({ length: k }, () => int(r, -9, 9))
        chunk[k - 1] -= chunk.reduce((s, v) => s + v, 0) // force the chunk to sum to zero
        vals.push(...chunk)
        remaining -= k
      }
      const bal: Record<string, number> = {}
      vals.forEach((v, k) => { bal[`p${String(k).padStart(2, '0')}`] = v })
      const nonZero = vals.filter((v) => v !== 0)
      expect(settle(bal).length).toBe(bruteMinTransfers(nonZero))
    }
  })

  it('never needs more than (people - 1) transfers, even beyond the exact-search limit', () => {
    const r = rng(6)
    for (let i = 0; i < 30; i++) {
      const n = int(r, 17, 40)
      const ids = Array.from({ length: n }, (_, k) => `p${String(k).padStart(2, '0')}`)
      const bal = computeBalances(ids, randomExpenses(r, ids, 40))
      expect(settle(bal).length).toBeLessThanOrEqual(n - 1)
    }
  })

  it('is deterministic: the same balances always give the same plan', () => {
    const r = rng(7)
    const ids = Array.from({ length: 7 }, (_, k) => `p${k}`)
    const bal = computeBalances(ids, randomExpenses(r, ids, 15))
    expect(settle({ ...bal })).toEqual(settle({ ...bal }))
  })
})

describe('timeline and breakdown stay consistent with balances', () => {
  it('last running balance == final balance, cumulative == total, breakdown net == balance (150 random trips)', () => {
    const r = rng(8)
    for (let i = 0; i < 150; i++) {
      const ids = Array.from({ length: int(r, 2, 8) }, (_, k) => `p${k}`)
      const exp = randomExpenses(r, ids, int(r, 1, 20))
      const bal = computeBalances(ids, exp)
      const tl = buildTimeline(ids, exp)
      const total = exp.reduce((s, e) => s + e.amount, 0)
      expect(tl.cumulative[tl.cumulative.length - 1]).toBe(total)
      expect(tl.daily.reduce((s, v) => s + v, 0)).toBe(total)
      for (const id of ids) {
        expect(tl.balances[id][tl.days.length - 1]).toBe(bal[id])
        expect(memberBreakdown(id, exp).net).toBe(bal[id])
      }
      expect([...tl.days]).toEqual([...tl.days].sort())
    }
  })
})

describe('money formatting round trip', () => {
  it('parse(format(x)) is x for any amount (1000 random values)', () => {
    const r = rng(9)
    for (let i = 0; i < 1000; i++) {
      const minor = int(r, 1, 99_999_999_99)
      expect(parseAmount(toMajorString(minor, 'INR'), 'INR')).toBe(minor)
    }
  })
})
