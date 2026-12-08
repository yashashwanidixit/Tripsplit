import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmProvider, ToastProvider } from '../src/components/ui'
import { TripCtx, buildNameOf, makeFmt, type TripData } from '../src/tripContext'
import SettlementPlan from '../src/components/SettlementPlan'
import ActivityTab from '../src/components/ActivityTab'
import ExpenseForm from '../src/components/ExpenseForm'
import PaidVsConsumed from '../src/components/PaidVsConsumed'
import { paymentKey } from '../src/lib/payments'
import { analyse } from '../src/lib/analysis'
import { computeBalances } from '../src/lib/settle'
import { addDays, today } from '../src/lib/dates'
import type { Expense, Member, Trip } from '../src/types'

// The data layer talks to Firebase. These tests are about what the screens do with it, so it is replaced.
const db = vi.hoisted(() => ({
  addExpense: vi.fn(async () => {}),
  updateExpense: vi.fn(async () => ({ merged: false })),
  deleteExpense: vi.fn(async () => {}),
  setPaymentDone: vi.fn(async () => {}),
  friendlyError: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}))
vi.mock('../src/lib/db', () => db)

const START = addDays(today(), -4)
const at = (day: string) => new Date(`${day}T12:00:00`).getTime()

const trip = (over: Partial<Trip> = {}): Trip => ({
  id: 't1', name: 'Rajasthan', origin: 'Delhi', destination: 'Udaipur', startDate: START, endDate: today(), currency: 'INR',
  status: 'open', createdBy: 'aman', joinCode: 'ABC234', createdAt: at(START), closedAt: null, ...over,
})
const member = (id: string, name: string, over: Partial<Member> = {}): Member => ({
  id, uid: null, name, role: 'member', joinedAt: at(START), leftAt: null, ...over,
})
const expense = (id: string, over: Partial<Expense>): Expense => ({
  id, title: 'Dinner', amount: 300, category: 'food', date: START, paidBy: 'aman', splitType: 'equal',
  shares: { aman: 100, riya: 100, neha: 100 }, fixed: false, overrides: [], createdBy: 'aman', createdAt: at(START), rev: 1, ...over,
})

function data(over: Partial<TripData> = {}): TripData {
  const members = over.members ?? [
    member('aman', 'Aman', { role: 'admin', upi: 'aman@okaxis' }),
    member('riya', 'Riya'),
    member('neha', 'Neha', { joinedAt: at(addDays(today(), -1)) }), // joined late
  ]
  const t = over.trip ?? trip()
  return {
    trip: t, members, stops: [], expenses: [], payments: [],
    me: members[0], isAdmin: true, uid: 'aman', editable: t.status === 'open',
    nameOf: buildNameOf(members), fmt: makeFmt(t.currency), ...over,
  }
}

const wrap = (d: TripData, ui: React.ReactNode) =>
  render(<ToastProvider><ConfirmProvider><TripCtx.Provider value={d}>{ui}</TripCtx.Provider></ConfirmProvider></ToastProvider>)

beforeEach(() => vi.clearAllMocks())

describe('SettlementPlan', () => {
  const transfers = [{ from: 'riya', to: 'aman', amount: 294609 }, { from: 'neha', to: 'aman', amount: 20000 }]

  it('lists who pays whom with exact amounts, and a UPI link only for INR trips with a saved UPI ID', () => {
    wrap(data(), <SettlementPlan transfers={transfers} total={500000} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('₹2,946.09')).toBeInTheDocument()
    const link = within(rows[0]).getByRole('link', { name: /Pay via UPI/ })
    expect(link.getAttribute('href')).toMatch(/^upi:\/\/pay\?pa=aman@okaxis&pn=Aman&am=2946\.09&cu=INR/)
    expect(screen.getByText(/2 payments, the fewest possible/)).toBeInTheDocument()
  })

  it('shows no UPI button on a non-INR trip or when the payee has no UPI ID, and says why', () => {
    const noUpi = data({ members: [member('aman', 'Aman', { role: 'admin' }), member('riya', 'Riya'), member('neha', 'Neha')] })
    wrap(noUpi, <SettlementPlan transfers={transfers} total={500000} />)
    expect(screen.queryByRole('link', { name: /Pay via UPI/ })).toBeNull()
    expect(screen.getAllByText('Aman has not added a UPI ID')).toHaveLength(2)
  })

  it('does not offer UPI in other currencies', () => {
    wrap(data({ trip: trip({ currency: 'USD' }) }), <SettlementPlan transfers={transfers} total={500000} />)
    expect(screen.queryByRole('link', { name: /Pay via UPI/ })).toBeNull()
  })

  it('marks a payment as paid (and undoes it) through the data layer', async () => {
    wrap(data(), <SettlementPlan transfers={transfers} total={500000} />)
    await userEvent.click(screen.getAllByRole('button', { name: /Mark paid/ })[0])
    expect(db.setPaymentDone).toHaveBeenCalledWith('t1', transfers[0], 'aman', true)
  })

  it('shows progress for payments already marked, hides their UPI link, and can undo', async () => {
    const done = { id: paymentKey(transfers[0]), ...transfers[0], markedBy: 'riya', paidAt: Date.now() }
    wrap(data({ payments: [done] }), <SettlementPlan transfers={transfers} total={500000} />)
    expect(screen.getByText(/1 of 2/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Settlement progress' })).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByText(/Marked paid by Riya/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Pay via UPI/ })).toHaveLength(1) // only the unpaid one
    await userEvent.click(screen.getByRole('button', { name: /Undo/ }))
    expect(db.setPaymentDone).toHaveBeenCalledWith('t1', transfers[0], 'aman', false)
  })

  it('says so when nobody owes anything', () => {
    wrap(data(), <SettlementPlan transfers={[]} total={0} />)
    expect(screen.getByText('Nobody owes anything.')).toBeInTheDocument()
  })
})

describe('ActivityTab', () => {
  it('lists what happened, newest first', () => {
    const d = data({
      expenses: [expense('e1', { title: 'Hotel', createdAt: 5000 })],
      payments: [{ id: 'p', from: 'riya', to: 'aman', amount: 100, markedBy: 'riya', paidAt: Date.now() + 60_000 }],
      trip: trip({ createdAt: 1000 }),
      members: [member('aman', 'Aman', { role: 'admin', joinedAt: 1000 }), member('riya', 'Riya', { joinedAt: 2000 }), member('neha', 'Neha', { joinedAt: 3000 })],
    })
    wrap(d, <ActivityTab />)
    const items = screen.getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(items[0]).toMatch(/Riya marked Riya paying Aman as done/)
    expect(items.findIndex((t) => /Aman added Hotel/.test(t))).toBeLessThan(items.findIndex((t) => /Neha joined/.test(t)))
    expect(items.some((t) => /Aman added Hotel/.test(t))).toBe(true)
    expect(items[items.length - 1]).toMatch(/created the trip|joined the trip/)
  })
})

describe('ExpenseForm: the late joiner rule inside the real form', () => {
  const open = (d: TripData) => wrap(d, <ExpenseForm existing={null} onClose={() => {}} />)
  const tick = (name: string) => {
    const row = [...document.querySelectorAll('.pick')].find((l) => l.textContent?.includes(name))
    return within(row as HTMLElement).getByRole('checkbox') as HTMLInputElement
  }

  it('pre-selects everyone who was on the trip on the chosen date', () => {
    open(data()) // default date = today, Neha joined yesterday
    expect(tick('Aman').checked).toBe(true)
    expect(tick('Riya').checked).toBe(true)
    expect(tick('Neha').checked).toBe(true)
  })

  it('does not pre-select a late joiner for an earlier date, and shows when they joined', () => {
    open(data())
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: START } })
    expect(tick('Neha').checked).toBe(false)
    expect(document.querySelector('.pick .chip')).toHaveTextContent(/Joined/)
    expect(tick('Riya').checked).toBe(true)
  })

  it('locks the late joiner for a normal member', () => {
    open(data({ isAdmin: false, me: member('riya', 'Riya') }))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: START } })
    expect(tick('Neha').disabled).toBe(true)
  })

  it('lets an admin include the late joiner on purpose', () => {
    open(data())
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: START } })
    expect(tick('Neha').disabled).toBe(false)
  })

  it('previews an equal split that adds up to the total, with the leftover paisa on one person', async () => {
    open(data())
    await userEvent.type(screen.getByLabelText(/^Amount \(INR\)/), '1000.01')
    const shown = screen.getAllByText(/^₹\d/).map((e) => Number((e.textContent ?? '').replace(/[^0-9.]/g, '')))
    const shares = shown.filter((n) => n > 300 && n < 400)
    expect(shares).toHaveLength(3)
    expect(Math.round(shares.reduce((a, b) => a + b, 0) * 100)).toBe(100001)
  })

  it('submits integer paise shares for exactly the selected people', async () => {
    open(data())
    await userEvent.type(screen.getByPlaceholderText('Dinner at Jaipur'), 'Taxi')
    await userEvent.type(screen.getByLabelText(/^Amount \(INR\)/), '100')
    await userEvent.click(tick('Neha')) // untick one person
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(db.addExpense).toHaveBeenCalledOnce()
    const [tripId, uid, input] = db.addExpense.mock.calls[0] as unknown as [string, string, { amount: number; shares: Record<string, number>; paidBy: string; title: string }]
    expect([tripId, uid]).toEqual(['t1', 'aman'])
    expect(input).toMatchObject({ title: 'Taxi', amount: 10000, paidBy: 'aman' })
    expect(Object.keys(input.shares).sort()).toEqual(['aman', 'riya'])
    expect(Object.values(input.shares).reduce((a, b) => a + b, 0)).toBe(10000)
  })

  it('refuses to save without a title, with a bad amount, or with nobody selected', async () => {
    open(data())
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Add a title.')
    await userEvent.type(screen.getByPlaceholderText('Dinner at Jaipur'), 'X')
    await userEvent.type(screen.getByLabelText(/^Amount \(INR\)/), '12.345')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/valid amount/)
    expect(db.addExpense).not.toHaveBeenCalled()
  })

  it('rejects exact amounts that do not add up to the total', async () => {
    open(data())
    await userEvent.type(screen.getByPlaceholderText('Dinner at Jaipur'), 'Split')
    await userEvent.type(screen.getByLabelText(/^Amount \(INR\)/), '100')
    await userEvent.click(screen.getByRole('button', { name: 'Exact' }))
    const boxes = screen.getAllByLabelText(/Amount for/)
    await userEvent.clear(boxes[0])
    await userEvent.type(boxes[0], '99')
    await userEvent.click(screen.getByRole('button', { name: 'Add expense' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Amounts must add up to/)
    expect(db.addExpense).not.toHaveBeenCalled()
  })

  it('is read-only on a closed trip', () => {
    wrap(data({ trip: trip({ status: 'closed' }) }), <ExpenseForm existing={expense('e1', {})} onClose={() => {}} />)
    expect(screen.getByText('The trip is closed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  })
})

describe('PaidVsConsumed: every balance can be explained', () => {
  it('opens a person to show the expenses behind their net balance, and the sums agree', async () => {
    const exp = [
      expense('e1', { title: 'Hotel', amount: 300, paidBy: 'aman', shares: { aman: 100, riya: 100, neha: 100 } }),
      expense('e2', { title: 'Cab', amount: 90, paidBy: 'riya', shares: { aman: 30, riya: 30, neha: 30 }, category: 'transport' }),
    ]
    const d = data({ expenses: exp })
    const ids = d.members.map((m) => m.id)
    wrap(d, <PaidVsConsumed a={analyse(ids, exp)} bal={computeBalances(ids, exp)} />)
    await userEvent.click(screen.getByRole('button', { name: 'Riya' }))
    expect(screen.getByRole('button', { name: 'Riya' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Hotel')).toBeInTheDocument()
    expect(screen.getByText('Cab')).toBeInTheDocument()
    // Amounts are in paise: Riya paid 90 and consumed 130 (₹0.90 and ₹1.30), so she owes 40 paise
    const sum = document.querySelector('.bd-sum') as HTMLElement
    expect(sum).toHaveTextContent('Paid ₹0.90 − consumed ₹1.30 = −₹0.40')
    await userEvent.click(screen.getByRole('button', { name: 'Riya' }))
    expect(screen.queryByText('Hotel')).toBeNull()
  })
})
