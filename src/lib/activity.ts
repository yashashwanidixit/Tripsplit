import type { Expense, Member, Trip } from '../types'
import type { PaymentRecord } from './payments'

export type ActivityKind = 'created' | 'joined' | 'left' | 'expense' | 'paid' | 'closed'

export interface ActivityItem {
  id: string
  at: number
  kind: ActivityKind
  text: string
  detail?: string
}

interface Input {
  trip: Trip
  members: Member[]
  expenses: Expense[]
  payments: PaymentRecord[]
  nameOf: (id: string) => string
  fmt: (minor: number) => string
}

/**
 * A newest-first feed built only from timestamps that are already stored on the records.
 * Nothing extra is written to the database, and nothing here touches money logic.
 */
export function buildActivity({ trip, members, expenses, payments, nameOf, fmt }: Input): ActivityItem[] {
  const out: ActivityItem[] = []

  out.push({ id: 'created', at: trip.createdAt, kind: 'created', text: `${nameOf(trip.createdBy)} created the trip` })

  for (const m of members) {
    if (m.id !== trip.createdBy) out.push({ id: `join-${m.id}`, at: m.joinedAt, kind: 'joined', text: `${m.name} joined the trip` })
    if (m.leftAt != null) out.push({ id: `left-${m.id}`, at: m.leftAt, kind: 'left', text: `${m.name} left the trip` })
  }

  for (const e of expenses) {
    out.push({
      id: `exp-${e.id}`,
      at: e.createdAt,
      kind: 'expense',
      text: `${nameOf(e.createdBy)} added ${e.title}`,
      detail: `${fmt(e.amount)} paid by ${nameOf(e.paidBy)}`,
    })
  }

  for (const p of payments) {
    out.push({
      id: `paid-${p.id}`,
      at: p.paidAt,
      kind: 'paid',
      text: `${nameOf(p.markedBy)} marked ${nameOf(p.from)} paying ${nameOf(p.to)} as done`,
      detail: fmt(p.amount),
    })
  }

  if (trip.status === 'closed' && trip.closedAt) out.push({ id: 'closed', at: trip.closedAt, kind: 'closed', text: 'The trip was closed' })

  return out.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
}
