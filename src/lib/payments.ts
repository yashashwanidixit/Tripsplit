import type { Transfer } from './settle'

/** A settlement payment that someone marked as paid. The document id is paymentKey(). */
export interface PaymentRecord {
  id: string
  from: string
  to: string
  amount: number
  markedBy: string
  paidAt: number
}

/** Stable identity of a planned transfer. If the plan changes (new expenses), old marks simply stop matching. */
export const paymentKey = (t: Pick<Transfer, 'from' | 'to' | 'amount'>): string => `${t.from}__${t.to}__${t.amount}`

export interface PaymentProgress {
  paid: number
  total: number
  paidAmount: number
  totalAmount: number
  percent: number
}

export function paymentProgress(transfers: Transfer[], records: PaymentRecord[]): PaymentProgress {
  const marked = new Set(records.map((r) => r.id))
  let paid = 0
  let paidAmount = 0
  let totalAmount = 0
  for (const t of transfers) {
    totalAmount += t.amount
    if (marked.has(paymentKey(t))) {
      paid += 1
      paidAmount += t.amount
    }
  }
  const total = transfers.length
  return { paid, total, paidAmount, totalAmount, percent: total === 0 ? 100 : Math.round((paid / total) * 100) }
}
