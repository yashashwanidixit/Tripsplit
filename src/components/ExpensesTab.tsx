import { useMemo, useState } from 'react'
import { Plus, Receipt, Search } from 'lucide-react'
import { useTrip } from '../tripContext'
import { CATEGORIES } from '../lib/analysis'
import { fmtDay } from '../lib/dates'
import { CAT_META, Empty } from './ui'
import ExpenseForm from './ExpenseForm'
import type { Category, Expense } from '../types'

export default function ExpensesTab({ autoOpen = false, onAutoOpened }: { autoOpen?: boolean; onAutoOpened?: () => void }) {
  const { expenses, editable, nameOf, fmt, members, me } = useTrip()
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Category | 'all'>('all')

  // The trip header's "Add expense" button asks this tab to open the form (autoOpen). Derived, not copied into state.
  const shown: Expense | 'new' | null = editing ?? (autoOpen && editable ? 'new' : null)
  const closeForm = () => {
    setEditing(null)
    onAutoOpened?.()
  }

  const stats = useMemo(() => {
    let total = 0, share = 0, paid = 0
    for (const e of expenses) {
      total += e.amount
      share += e.shares[me.id] ?? 0
      if (e.paidBy === me.id) paid += e.amount
    }
    return { total, share, paid }
  }, [expenses, me.id])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return expenses.filter(
      (e) => (cat === 'all' || e.category === cat) && (!needle || e.title.toLowerCase().includes(needle) || nameOf(e.paidBy).toLowerCase().includes(needle)),
    )
  }, [expenses, q, cat, nameOf])

  const groups = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    const map = new Map<string, Expense[]>()
    sorted.forEach((e) => map.set(e.date, [...(map.get(e.date) ?? []), e]))
    return [...map.entries()]
  }, [filtered])

  return (
    <div className="stack lg">
      {expenses.length > 0 && (
        <>
          <div className="mini-stats">
            <div className="card"><div className="section-title">Total spent</div><div className="kpi sm mono">{fmt(stats.total)}</div></div>
            <div className="card"><div className="section-title">Your share</div><div className="kpi sm mono">{fmt(stats.share)}</div></div>
            <div className="card"><div className="section-title">You paid</div><div className="kpi sm mono">{fmt(stats.paid)}</div></div>
          </div>

          <div className="filters">
            <label className="search">
              <Search size={16} aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search expenses" aria-label="Search expenses" />
            </label>
            <select value={cat} onChange={(e) => setCat(e.target.value as Category | 'all')} aria-label="Filter by category">
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CAT_META[c].label}</option>)}
            </select>
          </div>
        </>
      )}

      {expenses.length === 0 ? (
        <div className="card">
          <Empty icon={Receipt} title="No expenses yet" hint="Add the first one. Pre-booked costs such as hotels can be entered up front.">
            {editable && <button className="btn" onClick={() => setEditing('new')}><Plus size={16} aria-hidden /> Add expense</button>}
          </Empty>
        </div>
      ) : groups.length === 0 ? (
        <div className="card">
          <Empty icon={Search} title="No matching expenses" hint="Try a different search or category.">
            <button className="btn ghost sm" onClick={() => { setQ(''); setCat('all') }}>Clear filters</button>
          </Empty>
        </div>
      ) : groups.map(([day, list]) => (
        <section key={day} className="stack">
          <div className="row between">
            <h2 className="section-title">{fmtDay(day)}</h2>
            <span className="muted small mono">{fmt(list.reduce((s, e) => s + e.amount, 0))}</span>
          </div>
          <div className="card list pad0">
            {list.map((e) => {
              const Cat = CAT_META[e.category]
              const mine = e.shares[me.id] ?? 0
              const caption =
                e.paidBy === me.id
                  ? e.amount - mine > 0 ? <span className="pos small">you lent {fmt(e.amount - mine)}</span> : <span className="muted small">you paid</span>
                  : mine > 0 ? <span className="neg small">you owe {fmt(mine)}</span> : <span className="muted small">not involved</span>
              return (
              <button key={e.id} className="list-item" onClick={() => setEditing(e)}>
                <span className="cat-ic" style={{ background: Cat.color + '1a', color: Cat.color }} aria-hidden><Cat.icon size={18} strokeWidth={1.9} /></span>
                <span className="grow">
                  <strong>{e.title}</strong>{' '}
                  {e.fixed && <span className="chip warn">Fixed</span>}
                  <br />
                  <span className="muted small">
                    {nameOf(e.paidBy)} paid · split {Object.keys(e.shares).length === members.length ? 'among all' : `among ${Object.keys(e.shares).length}`}
                  </span>
                </span>
                <span className="right">
                  <strong className="mono">{fmt(e.amount)}</strong>
                  <br />
                  {caption}
                </span>
              </button>
              )
            })}
          </div>
        </section>
      ))}

      {editable && (
        <button className="btn fab" onClick={() => setEditing('new')} aria-label="Add expense"><Plus size={18} aria-hidden /> Add expense</button>
      )}
      {shown && <ExpenseForm existing={shown === 'new' ? null : shown} onClose={closeForm} />}
    </div>
  )
}
