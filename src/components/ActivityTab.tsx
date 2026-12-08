import { useMemo } from 'react'
import { CheckCircle2, Flag, History, LogOut, Receipt, Sparkles, UserPlus, type LucideIcon } from 'lucide-react'
import { useTrip } from '../tripContext'
import { buildActivity, type ActivityKind } from '../lib/activity'
import { fmtDateTime } from '../lib/dates'
import { Empty } from './ui'

const ICON: Record<ActivityKind, LucideIcon> = {
  created: Sparkles,
  joined: UserPlus,
  left: LogOut,
  expense: Receipt,
  paid: CheckCircle2,
  closed: Flag,
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d < 30 ? `${d} day${d === 1 ? '' : 's'} ago` : fmtDateTime(ms)
}

/** A newest-first feed of what happened in the trip, built from timestamps already stored on each record. */
export default function ActivityTab() {
  const { trip, members, expenses, payments, nameOf, fmt } = useTrip()
  const items = useMemo(() => buildActivity({ trip, members, expenses, payments, nameOf, fmt }), [trip, members, expenses, payments, nameOf, fmt])

  if (items.length === 0) return <div className="card"><Empty icon={History} title="Nothing yet" hint="Joins, expenses and payments will show up here." /></div>

  return (
    <section className="stack">
      <div>
        <h2>Activity</h2>
        <p className="muted small">Everything that happened in this trip, newest first.</p>
      </div>
      <ol className="card timeline-feed" aria-label="Trip activity">
        {items.map((it) => {
          const Icon = ICON[it.kind]
          return (
            <li key={it.id}>
              <span className={`feed-ic ${it.kind}`} aria-hidden><Icon size={15} /></span>
              <div className="grow">
                <div>{it.text}</div>
                {it.detail && <div className="muted small">{it.detail}</div>}
              </div>
              <time className="muted small" dateTime={new Date(it.at).toISOString()} title={fmtDateTime(it.at)}>{ago(it.at)}</time>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
