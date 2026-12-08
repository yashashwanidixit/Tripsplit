import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTrip } from '../tripContext'
import { analyse } from '../lib/analysis'
import { memberBreakdown } from '../lib/breakdown'
import { fmtDay } from '../lib/dates'
import { CAT_META } from './ui'
import { PaidConsumedChart } from './TripCharts'

const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
const tone = (v: number) => (v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted')

/** Who paid vs who consumed. Each row opens to show exactly which expenses make up that person's balance. */
export default function PaidVsConsumed({ a, bal }: { a: ReturnType<typeof analyse>; bal: Record<string, number> }) {
  const { members, expenses, fmt } = useTrip()
  const [open, setOpen] = useState<string | null>(null)
  const detail = useMemo(() => (open ? memberBreakdown(open, expenses) : null), [open, expenses])

  return (
    <section className="stack">
      <div>
        <h2>Who paid vs. who consumed</h2>
        <p className="muted small">Select a person to see the expenses behind their balance.</p>
      </div>

      <div className="card pad0" style={{ overflowX: 'auto' }}>
        <table className="data mono" style={{ minWidth: 320 }}>
          <caption className="sr-only">Amount each person paid, consumed, and their net balance</caption>
          <thead>
            <tr><th scope="col" align="left">Person</th><th scope="col" align="right">Paid</th><th scope="col" align="right">Consumed</th><th scope="col" align="right">Net</th></tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isOpen = open === m.id
              return (
                <RowGroup key={m.id}>
                  <tr>
                    <th scope="row" align="left" style={{ fontWeight: 600 }}>
                      <button
                        className="disclose"
                        aria-expanded={isOpen}
                        aria-controls={`bd-${m.id}`}
                        onClick={() => setOpen(isOpen ? null : m.id)}
                      >
                        <ChevronDown size={16} aria-hidden className={isOpen ? 'flip' : ''} />
                        {m.name}
                      </button>
                    </th>
                    <td align="right">{fmt(a.perPersonPaid[m.id])}</td>
                    <td align="right">{fmt(a.perPersonSpend[m.id])}</td>
                    <td align="right" className={tone(bal[m.id])}>{sign(bal[m.id])}{fmt(Math.abs(bal[m.id]))}</td>
                  </tr>
                  {isOpen && detail && (
                    <tr id={`bd-${m.id}`} className="breakdown">
                      <td colSpan={4}>
                        {detail.rows.length === 0 ? (
                          <p className="muted small">{m.name} is not part of any expense yet.</p>
                        ) : (
                          <ul className="bd-list">
                            {detail.rows.map((r) => {
                              const Cat = CAT_META[r.expense.category]
                              return (
                                <li key={r.expense.id}>
                                  <Cat.icon size={14} aria-hidden style={{ color: Cat.color }} />
                                  <span className="grow">
                                    <strong>{r.expense.title}</strong>
                                    <span className="muted small"> · {fmtDay(r.expense.date)}</span>
                                  </span>
                                  <span className="small muted">
                                    {r.paid > 0 && <>paid {fmt(r.paid)} · </>}share {fmt(r.share)}
                                  </span>
                                  <span className={`${tone(r.net)} small`}>{sign(r.net)}{fmt(Math.abs(r.net))}</span>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                        <p className="small bd-sum">
                          Paid {fmt(detail.paid)} − consumed {fmt(detail.share)} = <strong className={tone(detail.net)}>{sign(detail.net)}{fmt(Math.abs(detail.net))}</strong>
                        </p>
                      </td>
                    </tr>
                  )}
                </RowGroup>
              )
            })}
          </tbody>
        </table>
      </div>

      <PaidConsumedChart a={a} />
    </section>
  )
}

/** Lets a member row and its detail row share one key without an extra DOM element. */
function RowGroup({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
