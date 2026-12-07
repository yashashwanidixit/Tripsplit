import type { Category, Expense } from '../types'

export const CATEGORIES: Category[] = ['stay', 'food', 'transport', 'activities', 'shopping', 'other']

export interface Analysis {
  total: number
  perPersonSpend: Record<string, number> // consumed (sum of shares)
  perPersonPaid: Record<string, number>
  byCategory: Record<Category, number>
  byDay: { day: string; total: number }[]
}

export function analyse(memberIds: string[], expenses: Expense[]): Analysis {
  const perPersonSpend: Record<string, number> = {}
  const perPersonPaid: Record<string, number> = {}
  memberIds.forEach((id) => {
    perPersonSpend[id] = 0
    perPersonPaid[id] = 0
  })
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>
  const dayMap = new Map<string, number>()
  let total = 0
  for (const e of expenses) {
    total += e.amount
    perPersonPaid[e.paidBy] = (perPersonPaid[e.paidBy] ?? 0) + e.amount
    for (const [id, s] of Object.entries(e.shares)) perPersonSpend[id] = (perPersonSpend[id] ?? 0) + s
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount
    dayMap.set(e.date, (dayMap.get(e.date) ?? 0) + e.amount)
  }
  const byDay = [...dayMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, t]) => ({ day, total: t }))
  return { total, perPersonSpend, perPersonPaid, byCategory, byDay }
}
