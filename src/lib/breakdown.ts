import type { Expense } from '../types'

export interface BreakdownRow {
  expense: Expense
  paid: number // what this member paid out of pocket on the expense
  share: number // what this member consumed on the expense
  net: number // paid - share
}

/**
 * The expenses behind one member's balance. The sum of `net` over the rows equals that
 * member's balance from computeBalances(), so the explanation always agrees with the number.
 */
export function memberBreakdown(memberId: string, expenses: Expense[]): { rows: BreakdownRow[]; paid: number; share: number; net: number } {
  const rows: BreakdownRow[] = []
  let paid = 0
  let share = 0
  for (const e of expenses) {
    const p = e.paidBy === memberId ? e.amount : 0
    const s = e.shares[memberId] ?? 0
    if (p === 0 && s === 0) continue
    rows.push({ expense: e, paid: p, share: s, net: p - s })
    paid += p
    share += s
  }
  rows.sort((a, b) => a.expense.date.localeCompare(b.expense.date) || a.expense.createdAt - b.expense.createdAt)
  return { rows, paid, share, net: paid - share }
}
