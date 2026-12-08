import { useMemo } from 'react'
import { ChevronRight, Copy } from 'lucide-react'
import { useTrip } from '../tripContext'
import { computeBalances } from '../lib/settle'
import { daysBetween, today } from '../lib/dates'
import { inviteUrl } from '../lib/invite'
import { Avatar, useToast } from './ui'

/** Right-hand panel on wide screens: live balances, trip stats and the invite code. */
export default function TripRail({ onTab }: { onTab: (t: 'balances' | 'summary') => void }) {
  const { trip, members, expenses, stops, fmt, editable } = useTrip()
  const toast = useToast()

  const { bal, total } = useMemo(() => {
    const bal = computeBalances(members.map((m) => m.id), expenses)
    return { bal, total: expenses.reduce((s, e) => s + e.amount, 0) }
  }, [members, expenses])

  const ranked = [...members].sort((a, b) => (bal[b.id] ?? 0) - (bal[a.id] ?? 0) || a.name.localeCompare(b.name))
  const days = daysBetween(trip.startDate, trip.endDate) + 1
  const day = daysBetween(trip.startDate, today()) + 1
  const progress = day < 1 ? 'Starts in ' + (1 - day) + ' day' + (1 - day === 1 ? '' : 's') : day > days ? 'Trip dates have passed' : `Day ${day} of ${days}`
  const pct = Math.max(0, Math.min(100, (day / days) * 100))
  const link = inviteUrl(location.origin, trip.joinCode)

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast('Invite link copied') } catch { toast('Copy failed. Use the People tab.') }
  }

  return (
    <aside className="rail" aria-label="Trip overview">
      <section className="card stack" style={{ gap: 10 }}>
        <div className="row between">
          <h2 className="rail-title">Balances</h2>
          <button className="btn link small" onClick={() => onTab('balances')}>Details <ChevronRight size={14} aria-hidden /></button>
        </div>
        <div className="list">
          {ranked.map((m) => {
            const v = bal[m.id] ?? 0
            return (
              <div key={m.id} className="rail-row">
                <Avatar name={m.name} photo={m.photo} size={28} />
                <span className="grow rail-name">{m.name}</span>
                <span className={`mono ${v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted'}`}>
                  {v > 0 ? '+' : v < 0 ? '−' : ''}{fmt(Math.abs(v))}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card stack" style={{ gap: 10 }}>
        <h2 className="rail-title">At a glance</h2>
        <dl className="facts">
          <div><dt>Total spent</dt><dd className="mono">{fmt(total)}</dd></div>
          <div><dt>Per person</dt><dd className="mono">{fmt(Math.round(total / Math.max(1, members.length)))}</dd></div>
          <div><dt>Expenses</dt><dd>{expenses.length}</dd></div>
          <div><dt>Stops</dt><dd>{stops.length}</dd></div>
        </dl>
        <div>
          <div className="row between small"><span className="muted">{progress}</span><span className="muted">{days} day{days === 1 ? '' : 's'}</span></div>
          <div className="bar" style={{ marginTop: 6 }}><i style={{ width: `${pct}%`, background: 'var(--brand)' }} /></div>
        </div>
        <button className="btn ghost sm" onClick={() => onTab('summary')}>Open analysis</button>
      </section>

      {editable && (
        <section className="card tint stack" style={{ gap: 8 }}>
          <h2 className="rail-title">Invite people</h2>
          <div className="rail-code mono">{trip.joinCode}</div>
          <button className="btn sm" onClick={copy}><Copy size={14} aria-hidden /> Copy invite link</button>
        </section>
      )}
    </aside>
  )
}
