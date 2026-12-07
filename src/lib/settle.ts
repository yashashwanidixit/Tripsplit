import type { Expense } from '../types'

export interface Transfer {
  from: string
  to: string
  amount: number
}

/** Net balance per member in minor units: positive = is owed, negative = owes. */
export function computeBalances(memberIds: string[], expenses: Expense[]): Record<string, number> {
  const bal: Record<string, number> = {}
  memberIds.forEach((id) => (bal[id] = 0))
  for (const e of expenses) {
    // The payer is credited the full amount and debited their own share (if any),
    // so a payer's own share is never counted as owed to themselves.
    bal[e.paidBy] = (bal[e.paidBy] ?? 0) + e.amount
    for (const [id, share] of Object.entries(e.shares)) bal[id] = (bal[id] ?? 0) - share
  }
  return bal
}

/**
 * Minimum-transaction settlement.
 *
 * Minimising transfers equals partitioning the non-zero balances into the maximum number of
 * groups that each sum to zero: a group of k people needs k-1 transfers, so total transfers
 * = (#people with non-zero balance) - (#groups). The best partition is found exactly with a
 * bitmask DP when at most EXACT_LIMIT people have a non-zero balance; above that the greedy
 * largest-debtor/largest-creditor method is used (always correct, not always minimal).
 */
const EXACT_LIMIT = 16

export function settle(balances: Record<string, number>): Transfer[] {
  const people = Object.entries(balances)
    .filter(([, v]) => v !== 0)
    .sort((a, b) => a[0].localeCompare(b[0]))
  if (people.length === 0) return []
  const total = people.reduce((s, [, v]) => s + v, 0)
  if (total !== 0) throw new Error('Balances do not sum to zero')

  const groups = people.length <= EXACT_LIMIT ? bestPartition(people) : [people]
  const out: Transfer[] = []
  for (const g of groups) out.push(...greedy(g))
  return out
}

function bestPartition(people: [string, number][]): [string, number][][] {
  const n = people.length
  const size = 1 << n
  const sum = new Float64Array(size) // exact for integers below 2^53
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask
    sum[mask] = sum[mask ^ low] + people[31 - Math.clz32(low)][1]
  }

  // dp[mask] = max number of zero-sum groups the members of mask can be split into
  const dp = new Int8Array(size)
  const choice = new Int32Array(size)
  for (let mask = 1; mask < size; mask++) {
    let best = -1
    let bestSub = mask
    const low = mask & -mask
    for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
      if (!(sub & low) || sum[sub] !== 0) continue
      const val = dp[mask ^ sub] + 1
      if (val > best) {
        best = val
        bestSub = sub
      }
    }
    dp[mask] = best
    choice[mask] = bestSub
  }

  const groups: [string, number][][] = []
  let mask = size - 1
  while (mask) {
    const sub = choice[mask]
    const g: [string, number][] = []
    for (let i = 0; i < n; i++) if (sub & (1 << i)) g.push(people[i])
    groups.push(g)
    mask ^= sub
  }
  return groups
}

function greedy(people: [string, number][]): Transfer[] {
  const debtors = people.filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }))
  const creditors = people.filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }))
  const out: Transfer[] = []
  while (debtors.length && creditors.length) {
    debtors.sort((a, b) => b.v - a.v || a.id.localeCompare(b.id))
    creditors.sort((a, b) => b.v - a.v || a.id.localeCompare(b.id))
    const d = debtors[0]
    const c = creditors[0]
    const amt = Math.min(d.v, c.v)
    out.push({ from: d.id, to: c.id, amount: amt })
    d.v -= amt
    c.v -= amt
    if (d.v === 0) debtors.shift()
    if (c.v === 0) creditors.shift()
  }
  return out
}
