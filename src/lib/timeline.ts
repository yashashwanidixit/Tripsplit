import type { Expense } from '../types'

export interface Timeline {
  days: string[] // sorted YYYY-MM-DD, only days that have expenses
  /** member id -> running net balance (minor units) at the end of each day. Positive = is owed. */
  balances: Record<string, number[]>
  /** running total of everything spent, at the end of each day */
  cumulative: number[]
  /** spend on that day alone */
  daily: number[]
}

/**
 * Day-by-day running balances and cumulative spend. The last balance of every member equals
 * their final balance from computeBalances(), because both use the same credit/debit rule.
 */
export function buildTimeline(memberIds: string[], expenses: Expense[]): Timeline {
  const days = [...new Set(expenses.map((e) => e.date))].sort()
  const idx = new Map(days.map((d, i) => [d, i]))
  const delta: Record<string, number[]> = {}
  const get = (id: string) => (delta[id] ??= new Array(days.length).fill(0))
  memberIds.forEach(get)
  const daily = new Array<number>(days.length).fill(0)

  for (const e of expenses) {
    const i = idx.get(e.date) as number
    daily[i] += e.amount
    get(e.paidBy)[i] += e.amount
    for (const [id, share] of Object.entries(e.shares)) get(id)[i] -= share
  }

  const balances: Record<string, number[]> = {}
  for (const [id, arr] of Object.entries(delta)) {
    let run = 0
    balances[id] = arr.map((v) => (run += v))
  }
  let total = 0
  const cumulative = daily.map((v) => (total += v))
  return { days, balances, cumulative, daily }
}
