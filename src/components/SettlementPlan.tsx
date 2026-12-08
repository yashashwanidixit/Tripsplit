import { useMemo, useState } from 'react'
import { Check, Download, Link2, MessageCircle, Printer, Undo2, Wallet } from 'lucide-react'
import { useTrip } from '../tripContext'
import type { Transfer } from '../lib/settle'
import { paymentKey, paymentProgress } from '../lib/payments'
import { upiLink } from '../lib/upi'
import { setPaymentDone } from '../lib/db'
import { fmtDateTime } from '../lib/dates'
import { toMajorString } from '../lib/money'
import { Avatar, useToast } from './ui'

/**
 * The settlement plan: who pays whom, with a "Pay via UPI" link (INR trips) and a paid/unpaid mark per payment.
 * Marking a payment as paid is tracking only. Balances and the plan itself are always derived from the expenses.
 */
export default function SettlementPlan({ transfers, total }: { transfers: Transfer[]; total: number }) {
  const { trip, members, expenses, payments, nameOf, fmt, me, uid } = useTrip()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)

  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const marks = useMemo(() => new Map(payments.map((p) => [p.id, p])), [payments])
  const progress = useMemo(() => paymentProgress(transfers, payments), [transfers, payments])
  const isInr = trip.currency === 'INR'

  const toggle = async (t: Transfer, done: boolean) => {
    const key = paymentKey(t)
    setBusy(key)
    try {
      await setPaymentDone(trip.id, t, uid, done)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const text = () => [
    `${trip.name} settlement (${trip.currency})`,
    `Total: ${fmt(total)}`,
    ...(transfers.length ? transfers.map((t) => `${nameOf(t.from)} pays ${nameOf(t.to)} ${fmt(t.amount)}${marks.has(paymentKey(t)) ? ' (paid)' : ''}`) : ['All settled']),
  ].join('\n')

  const csv = () => {
    const rows = [['Date', 'Title', 'Category', 'Amount', 'Paid by', 'Split', ...members.map((m) => m.name)]]
    ;[...expenses].sort((x, y) => x.date.localeCompare(y.date)).forEach((e) =>
      rows.push([e.date, e.title, e.category, toMajorString(e.amount, trip.currency), nameOf(e.paidBy), e.splitType, ...members.map((m) => toMajorString(e.shares[m.id] ?? 0, trip.currency))]))
    // Prefix cells that start with = + - @ so a spreadsheet never runs them as a formula.
    const safe = (c: string) => (/^[=+\-@\t\r]/.test(c) ? `'${c}` : c)
    const body = rows.map((r) => r.map((c) => `"${safe(String(c)).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv' }))
    const el = document.createElement('a')
    el.href = url
    el.download = `${trip.name.replace(/\W+/g, '-')}-expenses.csv`
    el.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="stack">
      <div>
        <h2>Settlement plan</h2>
        <p className="muted small">
          {transfers.length} payment{transfers.length === 1 ? '' : 's'}, the fewest possible for these balances.
        </p>
      </div>

      {transfers.length === 0 ? (
        <div className="banner ok">Nobody owes anything.</div>
      ) : (
        <>
          <div className="card stack" style={{ gap: 8 }}>
            <div className="row between small">
              <span><strong>{progress.paid} of {progress.total}</strong> payments done</span>
              <span className="muted mono">{fmt(progress.paidAmount)} of {fmt(progress.totalAmount)}</span>
            </div>
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label="Settlement progress">
              <i style={{ width: `${progress.percent}%`, background: progress.percent === 100 ? 'var(--good)' : 'var(--brand)' }} />
            </div>
            {progress.percent === 100 && <p className="small pos">Everyone is settled up.</p>}
          </div>

          <ul className="pay-list" aria-label="Payments to make">
            {transfers.map((t) => {
              const key = paymentKey(t)
              const mark = marks.get(key)
              const to = byId.get(t.to)
              const link = isInr && to?.upi && !mark ? upiLink({ upi: to.upi, name: to.name, amount: t.amount, note: `${trip.name} settlement` }) : null
              const mine = t.from === me.id || t.to === me.id
              return (
                <li key={key} className={`card pay-row ${mark ? 'done' : ''} ${mine ? 'mine' : ''}`}>
                  <div className="pay-who">
                    <Avatar name={nameOf(t.from)} photo={byId.get(t.from)?.photo} size={32} />
                    <span className="muted" aria-hidden>→</span>
                    <Avatar name={nameOf(t.to)} photo={to?.photo} size={32} />
                    <span className="grow">
                      <strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong>
                      {mark && <span className="small muted block">Marked paid by {nameOf(mark.markedBy)} · {fmtDateTime(mark.paidAt)}</span>}
                      {!mark && isInr && !to?.upi && <span className="small muted block">{nameOf(t.to)} has not added a UPI ID</span>}
                    </span>
                  </div>
                  <div className="pay-amount">
                    <strong className="mono">{fmt(t.amount)}</strong>
                  </div>
                  <div className="pay-actions no-print">
                    {link && <a className="btn sm" href={link}><Wallet size={14} aria-hidden /> Pay via UPI</a>}
                    {mark ? (
                      <button className="btn sm ghost" disabled={busy === key} onClick={() => toggle(t, false)} aria-label={`Undo: ${nameOf(t.from)} paid ${nameOf(t.to)}`}>
                        <Undo2 size={14} aria-hidden /> Undo
                      </button>
                    ) : (
                      <button className="btn sm ghost" disabled={busy === key} onClick={() => toggle(t, true)} aria-label={`Mark paid: ${nameOf(t.from)} pays ${nameOf(t.to)} ${fmt(t.amount)}`}>
                        <Check size={14} aria-hidden /> Mark paid
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <div className="row wrap no-print">
        <button className="btn sm ghost" onClick={() => navigator.clipboard?.writeText(text()).then(() => toast('Copied'))}><Link2 size={14} aria-hidden /> Copy</button>
        <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text())}`}><MessageCircle size={14} aria-hidden /> WhatsApp</a>
        <button className="btn sm ghost" onClick={csv}><Download size={14} aria-hidden /> Export CSV</button>
        <button className="btn sm ghost" onClick={() => window.print()}><Printer size={14} aria-hidden /> Print or save PDF</button>
      </div>
    </section>
  )
}
