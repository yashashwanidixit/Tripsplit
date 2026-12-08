import { useMemo } from 'react'
import { Scale } from 'lucide-react'
import { useTrip } from '../tripContext'
import { computeBalances, settle } from '../lib/settle'
import { Avatar, Empty } from './ui'

export default function BalancesTab() {
  const { members, expenses, fmt, me, nameOf } = useTrip()
  const { bal, transfers, max } = useMemo(() => {
    const bal = computeBalances(members.map((m) => m.id), expenses)
    const transfers = settle(bal)
    return { bal, transfers, max: Math.max(1, ...Object.values(bal).map(Math.abs)) }
  }, [members, expenses])

  if (expenses.length === 0) return <div className="card"><Empty icon={Scale} title="Nothing to balance yet" hint="Balances appear once expenses are added." /></div>
  const mine = bal[me.id] ?? 0

  return (
    <div className="stack lg">
      <div className={`card ${mine === 0 ? '' : mine > 0 ? 'tint' : 'warn'}`}>
        <p className="section-title" style={{ marginBottom: 4 }}>Your balance</p>
        <div className="kpi mono">{mine === 0 ? 'All square' : mine > 0 ? `You are owed ${fmt(mine)}` : `You owe ${fmt(-mine)}`}</div>
      </div>

      <div className="two-col">
      <section className="stack">
        <h2>Everyone</h2>
        <div className="card list pad0">
          {[...members].sort((a, b) => (bal[b.id] ?? 0) - (bal[a.id] ?? 0) || a.name.localeCompare(b.name)).map((m) => {
            const v = bal[m.id] ?? 0
            return (
              <div key={m.id} className="list-item">
                <Avatar name={m.name} photo={m.photo} />
                <div className="grow">
                  <strong>{m.name}</strong>
                  <div className="bar" style={{ marginTop: 6 }}>
                    <i style={{ width: `${(Math.abs(v) / max) * 100}%`, background: v >= 0 ? 'var(--good)' : 'var(--danger)' }} />
                  </div>
                </div>
                <div className="right mono">
                  <div className={v > 0 ? 'pos' : v < 0 ? 'neg' : 'muted'}>{v > 0 ? '+' : v < 0 ? '−' : ''}{fmt(Math.abs(v))}</div>
                  <div className="muted small">{v > 0 ? 'is owed' : v < 0 ? 'owes' : 'settled'}</div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="stack">
        <h2>Settle up now</h2>
        {transfers.length === 0 ? (
          <div className="banner ok">Everyone is settled up.</div>
        ) : (
          <div className="card list pad0">
            {transfers.map((t, i) => (
              <div key={i} className="list-item">
                <span className="grow"><strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong></span>
                <strong className="mono">{fmt(t.amount)}</strong>
              </div>
            ))}
          </div>
        )}
        <p className="muted small">This is the fewest possible payments based on current balances. The final plan is on the Summary tab once the trip is closed.</p>
      </section>
      </div>
    </div>
  )
}
