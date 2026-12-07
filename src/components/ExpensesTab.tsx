import { useMemo, useState } from 'react'
import { Plus, Receipt } from 'lucide-react'
import { useTrip } from '../tripContext'
import { addExpense, deleteExpense, updateExpense, ConflictError } from '../lib/db'
import { CATEGORIES } from '../lib/analysis'
import { equalSplit, validateExact } from '../lib/split'
import { isEligible } from '../lib/eligibility'
import { fmtDay, today, toDay } from '../lib/dates'
import { parseAmount, toMajorString } from '../lib/money'
import { CAT_META, Empty, Modal, useConfirm, useToast } from './ui'
import type { Category, Expense, SplitType } from '../types'

export default function ExpensesTab() {
  const { expenses, editable, nameOf, fmt, members } = useTrip()
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)

  const groups = useMemo(() => {
    const sorted = [...expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    const map = new Map<string, Expense[]>()
    sorted.forEach((e) => map.set(e.date, [...(map.get(e.date) ?? []), e]))
    return [...map.entries()]
  }, [expenses])

  return (
    <div className="stack lg">
      {groups.length === 0 ? (
        <div className="card">
          <Empty icon={Receipt} title="No expenses yet" hint="Add the first one. Pre-booked costs such as hotels can be entered up front.">
            {editable && <button className="btn" onClick={() => setEditing('new')}><Plus size={16} aria-hidden /> Add expense</button>}
          </Empty>
        </div>
      ) : groups.map(([day, list]) => (
        <section key={day} className="stack">
          <div className="row between">
            <h3 className="section-title">{fmtDay(day)}</h3>
            <span className="muted small mono">{fmt(list.reduce((s, e) => s + e.amount, 0))}</span>
          </div>
          <div className="card list pad0">
            {list.map((e) => {
              const Cat = CAT_META[e.category]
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
                <strong className="mono">{fmt(e.amount)}</strong>
              </button>
              )
            })}
          </div>
        </section>
      ))}

      {editable && (
        <button className="btn fab" onClick={() => setEditing('new')} aria-label="Add expense"><Plus size={18} aria-hidden /> Add expense</button>
      )}
      {editing && <ExpenseForm existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ExpenseForm({ existing, onClose }: { existing: Expense | null; onClose: () => void }) {
  const { trip, members, me, isAdmin, uid, editable, nameOf, fmt } = useTrip()
  const toast = useToast()
  const confirm = useConfirm()
  const cur = trip.currency
  const clampDay = (d: string) => (d < trip.startDate ? trip.startDate : d > trip.endDate ? trip.endDate : d)

  const [title, setTitle] = useState(existing?.title ?? '')
  const [amount, setAmount] = useState(existing ? toMajorString(existing.amount, cur) : '')
  const [category, setCategory] = useState<Category>(existing?.category ?? 'food')
  const [date, setDate] = useState(existing?.date ?? clampDay(today()))
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? me.id)
  const [fixed, setFixed] = useState(existing?.fixed ?? false)
  const [splitType, setSplitType] = useState<SplitType>(existing?.splitType ?? 'equal')
  const eligibleFor = (d: string) => members.filter((m) => isEligible(m, d, trip.startDate)).map((m) => m.id)
  const [selected, setSelected] = useState<string[]>(existing ? Object.keys(existing.shares) : eligibleFor(clampDay(today())))
  const [exact, setExact] = useState<Record<string, string>>(
    existing?.splitType === 'exact' ? Object.fromEntries(Object.entries(existing.shares).map(([k, v]) => [k, toMajorString(v, cur)])) : {},
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [conflict, setConflict] = useState(false)

  const readOnly = !editable || (existing != null && !isAdmin && existing.createdBy !== uid)
  const total = parseAmount(amount, cur)

  const onDate = (d: string) => {
    setDate(d)
    // Defaults follow the late-joiner rule: re-pick who is eligible on the new date.
    setSelected(eligibleFor(d))
  }
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const exactSum = selected.reduce((s, id) => s + (parseAmount(exact[id] ?? '0', cur) ?? 0), 0)

  const fillEqual = () => {
    if (total == null || selected.length === 0) return
    const sh = equalSplit(total, selected, title + date)
    setExact(Object.fromEntries(Object.entries(sh).map(([k, v]) => [k, toMajorString(v, cur)])))
  }

  const save = async () => {
    setErr('')
    if (!title.trim()) return setErr('Add a title.')
    if (total == null || total <= 0) return setErr('Enter a valid amount greater than zero.')
    if (selected.length === 0) return setErr('Select at least one person to split among.')
    let shares: Record<string, number>
    if (splitType === 'equal') shares = equalSplit(total, selected, title.trim() + date)
    else {
      shares = {}
      for (const id of selected) {
        const v = parseAmount(exact[id] || '0', cur)
        if (v == null) return setErr(`Invalid amount for ${nameOf(id)}.`)
        shares[id] = v
      }
      const bad = validateExact(total, shares)
      if (bad) return setErr(bad.startsWith('Amounts add') ? `Amounts must add up to ${fmt(total)} (currently ${fmt(exactSum)}).` : bad)
    }
    const overrides = selected.filter((id) => {
      const m = members.find((x) => x.id === id)
      return m ? !isEligible(m, date, trip.startDate) : false
    })
    const input = { title: title.trim(), amount: total, category, date, paidBy, splitType, shares, fixed, overrides }
    setBusy(true)
    try {
      if (existing) await updateExpense(trip.id, existing.id, input, existing.rev)
      else await addExpense(trip.id, uid, input)
      toast(existing ? 'Expense updated' : 'Expense added')
      onClose()
    } catch (e) {
      if (e instanceof ConflictError) setConflict(true)
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!existing) return
    if (!(await confirm({ title: 'Delete this expense?', body: `"${existing.title}" will be removed and balances will update for everyone.`, confirmLabel: 'Delete', danger: true }))) return
    setBusy(true)
    try {
      await deleteExpense(trip.id, existing.id)
      toast('Expense deleted')
      onClose()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title={existing ? (readOnly ? 'Expense' : 'Edit expense') : 'Add expense'} onClose={onClose}>
      <fieldset disabled={readOnly || busy} style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <label className="field">What for?
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dinner at Jaipur" autoFocus={!existing} />
        </label>
        <div className="grid2">
          <label className="field">Amount ({cur})
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </label>
          <label className="field">Date
            <input type="date" value={date} onChange={(e) => onDate(e.target.value)} />
          </label>
        </div>

        <div className="row wrap" role="radiogroup" aria-label="Category">
          {CATEGORIES.map((c) => (
            <button type="button" key={c} role="radio" aria-checked={category === c} className={`btn sm ${category === c ? '' : 'ghost'}`} onClick={() => setCategory(c)}>
              {(() => { const I = CAT_META[c].icon; return <I size={15} aria-hidden /> })()} {CAT_META[c].label}
            </button>
          ))}
        </div>

        <label className="field">Paid by
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.id ? ' (you)' : ''}</option>)}
          </select>
        </label>

        <label className="row" style={{ fontSize: '.9rem' }}>
          <input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />
          Fixed or pre-booked cost (hotel, rental, tickets)
        </label>

        <div>
          <div className="row between" style={{ marginBottom: 8 }}>
            <strong>Split between</strong>
            <div className="seg" style={{ width: 200 }}>
              <button type="button" className={splitType === 'equal' ? 'on' : ''} onClick={() => setSplitType('equal')}>Equal</button>
              <button type="button" className={splitType === 'exact' ? 'on' : ''} onClick={() => { setSplitType('exact'); fillEqual() }}>Exact</button>
            </div>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            {members.map((m) => {
              const ok = isEligible(m, date, trip.startDate)
              const on = selected.includes(m.id)
              const locked = !ok && !isAdmin && !on
              return (
                <label key={m.id} className={`pick ${on ? '' : 'off'}`}>
                  <input type="checkbox" checked={on} disabled={locked} onChange={() => toggle(m.id)} />
                  <span className="grow">
                    {m.name}
                    {!ok && <span className="chip warn" style={{ marginLeft: 6 }}>{toDay(m.joinedAt) > date ? `Joined ${fmtDay(toDay(m.joinedAt))}` : `Left ${fmtDay(toDay(m.leftAt!))}`}</span>}
                  </span>
                  {on && splitType === 'equal' && total != null && (
                    <span className="muted small mono">{fmt(equalSplit(total, selected, title.trim() + date)[m.id] ?? 0)}</span>
                  )}
                  {on && splitType === 'exact' && (
                    <input inputMode="decimal" aria-label={`Amount for ${m.name}`} value={exact[m.id] ?? ''} onChange={(e) => setExact({ ...exact, [m.id]: e.target.value })} placeholder="0.00" />
                  )}
                </label>
              )
            })}
          </div>
          {splitType === 'exact' && (
            <div className="row between small" style={{ marginTop: 8 }}>
              <span className={total != null && exactSum === total ? 'pos' : 'muted'}>
                {total != null ? `${fmt(exactSum)} of ${fmt(total)}` : 'Enter the total first'}
              </span>
              <button type="button" className="btn sm ghost" onClick={fillEqual}>Fill equally</button>
            </div>
          )}
          {!isAdmin && <p className="muted small" style={{ marginTop: 6 }}>People who had not joined (or had left) on this date are not charged. Only an admin can include them.</p>}
        </div>

        {err && <div className="banner err" role="alert">{err}{conflict && ' Close this and reopen the expense to see the latest.'}</div>}

        {!readOnly && (
          <div className="row">
            {existing && <button type="button" className="btn ghost" style={{ color: 'var(--danger)' }} onClick={remove}>Delete</button>}
            <span className="grow" />
            <button type="button" className="btn" onClick={save}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Add expense'}</button>
          </div>
        )}
      </fieldset>
      {readOnly && existing && <p className="muted small" style={{ marginTop: 8 }}>
        {editable ? 'Only the person who added this expense or an admin can edit it.' : 'The trip is closed.'}
      </p>}
    </Modal>
  )
}
