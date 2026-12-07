import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Download, Link2, MessageCircle, Printer, PieChart as PieIcon } from 'lucide-react'
import { useTrip } from '../tripContext'
import { analyse, CATEGORIES } from '../lib/analysis'
import { computeBalances, settle } from '../lib/settle'
import { setTripStatus } from '../lib/db'
import { fmtDay } from '../lib/dates'
import { minorFactor, toMajorString } from '../lib/money'
import { CAT_META, Empty, useConfirm, useToast } from './ui'

export default function SummaryTab() {
  const { trip, members, expenses, fmt, nameOf, isAdmin, me } = useTrip()
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const closed = trip.status === 'closed'
  const f = minorFactor(trip.currency)

  const { a, transfers, bal } = useMemo(() => {
    const ids = members.map((m) => m.id)
    const a = analyse(ids, expenses)
    const bal = computeBalances(ids, expenses)
    return { a, bal, transfers: settle(bal) }
  }, [members, expenses])

  const toggle = async () => {
    if (!closed && !(await confirm({ title: 'Close this trip?', body: 'Expenses and the route become read-only and the final settlement is published. You can reopen the trip later.', confirmLabel: 'Close trip' }))) return
    setBusy(true)
    try { await setTripStatus(trip.id, closed ? 'open' : 'closed'); toast(closed ? 'Trip reopened' : 'Trip closed') } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }

  if (expenses.length === 0) {
    return <div className="card"><Empty icon={PieIcon} title="Nothing to analyse yet" hint="Add some expenses and the cost breakdown shows up here." /></div>
  }

  const pie = CATEGORIES.map((c) => ({ name: CAT_META[c].label, value: a.byCategory[c] / f, color: CAT_META[c].color })).filter((x) => x.value > 0)
  const days = a.byDay.map((d) => ({ day: fmtDay(d.day), total: d.total / f }))
  const people = members.map((m) => ({
    name: m.name, Paid: a.perPersonPaid[m.id] / f, Consumed: a.perPersonSpend[m.id] / f,
  }))

  const text = () => [
    `${trip.name} settlement (${trip.currency})`,
    `Total: ${fmt(a.total)}`,
    ...(transfers.length ? transfers.map((t) => `${nameOf(t.from)} pays ${nameOf(t.to)} ${fmt(t.amount)}`) : ['All settled']),
  ].join('\n')

  const csv = () => {
    const rows = [['Date', 'Title', 'Category', 'Amount', 'Paid by', 'Split', ...members.map((m) => m.name)]]
    ;[...expenses].sort((x, y) => x.date.localeCompare(y.date)).forEach((e) =>
      rows.push([e.date, e.title, e.category, toMajorString(e.amount, trip.currency), nameOf(e.paidBy), e.splitType, ...members.map((m) => toMajorString(e.shares[m.id] ?? 0, trip.currency))]))
    const body = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv' }))
    const el = document.createElement('a')
    el.href = url
    el.download = `${trip.name.replace(/\W+/g, '-')}-expenses.csv`
    el.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="stack lg">
      {!closed ? (
        <div className="card warn stack no-print">
          <strong>Trip in progress</strong>
          <p className="small">These figures update live. {isAdmin ? 'Close the trip to lock expenses and publish the final settlement.' : 'The trip admin closes the trip when it is over.'}</p>
          {isAdmin && <button className="btn" disabled={busy} onClick={toggle}>Close trip and settle</button>}
        </div>
      ) : (
        <div className="banner ok row between">
          <span>This trip is closed. The final settlement is below.</span>
          {isAdmin && <button className="btn sm ghost" disabled={busy} onClick={toggle}>Reopen</button>}
        </div>
      )}

      <div className="grid2">
        <div className="card"><p className="section-title">Total trip cost</p><div className="kpi mono">{fmt(a.total)}</div></div>
        <div className="card"><p className="section-title">Average per person</p><div className="kpi mono">{fmt(Math.round(a.total / Math.max(1, members.length)))}</div></div>
      </div>

      <section className="stack">
        <h2>Settlement plan</h2>
        {transfers.length === 0 ? <div className="banner ok">Nobody owes anything.</div> : (
          <div className="card list pad0">
            {transfers.map((t, i) => (
              <div key={i} className="list-item" style={t.from === me.id || t.to === me.id ? { background: 'var(--brand-l)', margin: '0 -16px', padding: '12px 16px' } : undefined}>
                <span className="grow"><strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong></span>
                <strong className="mono">{fmt(t.amount)}</strong>
              </div>
            ))}
          </div>
        )}
        <p className="muted small">{transfers.length} payment{transfers.length === 1 ? '' : 's'}, the minimum possible for these balances.</p>
        <div className="row wrap no-print">
          <button className="btn sm ghost" onClick={() => navigator.clipboard?.writeText(text()).then(() => toast('Copied'))}><Link2 size={14} aria-hidden /> Copy</button>
          <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text())}`}><MessageCircle size={14} aria-hidden /> WhatsApp</a>
          <button className="btn sm ghost" onClick={csv}><Download size={14} aria-hidden /> Export CSV</button>
          <button className="btn sm ghost" onClick={() => window.print()}><Printer size={14} aria-hidden /> Print or save PDF</button>
        </div>
      </section>

      <section className="stack">
        <h2>Who paid vs. who consumed</h2>
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="data mono">
            <thead><tr><th align="left">Person</th><th align="right">Paid</th><th align="right">Consumed</th><th align="right">Net</th></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td align="right">{fmt(a.perPersonPaid[m.id])}</td>
                  <td align="right">{fmt(a.perPersonSpend[m.id])}</td>
                  <td align="right" className={bal[m.id] > 0 ? 'pos' : bal[m.id] < 0 ? 'neg' : 'muted'}>{bal[m.id] > 0 ? '+' : bal[m.id] < 0 ? '−' : ''}{fmt(Math.abs(bal[m.id]))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card" style={{ height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={people}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis width={50} /><Tooltip /><Legend />
              <Bar dataKey="Paid" fill="#1f5f66" radius={[4, 4, 0, 0]} /><Bar dataKey="Consumed" fill="#c0782b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="stack">
        <h2>By category</h2>
        <div className="card" style={{ height: 280 }}>
          <ResponsiveContainer>
            <PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>{pie.map((p) => <Cell key={p.name} fill={p.color} />)}</Pie><Tooltip /><Legend /></PieChart>
          </ResponsiveContainer>
        </div>
        <div className="card stack" style={{ gap: 8 }}>
          {CATEGORIES.filter((c) => a.byCategory[c] > 0).map((c) => (
            <div key={c} className="row between"><span className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: CAT_META[c].color }} />{CAT_META[c].label}</span><span className="mono">{fmt(a.byCategory[c])} <span className="muted small">({Math.round((a.byCategory[c] / a.total) * 100)}%)</span></span></div>
          ))}
        </div>
      </section>

      <section className="stack">
        <h2>Day-wise spending</h2>
        <div className="card" style={{ height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={days}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" /><YAxis width={50} /><Tooltip /><Bar dataKey="total" name="Spent" fill="#1f5f66" radius={[4, 4, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )
}
