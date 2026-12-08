import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, History, Map as MapIcon, PieChart, Plus, Receipt, Scale, Users, type LucideIcon } from 'lucide-react'
import { useAuth } from '../auth'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { watchExpenses, watchMembers, watchPayments, watchStops, watchTrip } from '../lib/db'
import type { PaymentRecord } from '../lib/payments'
import { fmtDay } from '../lib/dates'
import { Skeletons, ErrorBox, BalanceChip, TripCover } from '../components/ui'
import { TripCtx, buildNameOf, makeFmt } from '../tripContext'
import type { Expense, Member, Stop, Trip } from '../types'
import ExpensesTab from '../components/ExpensesTab'
import RouteTab from '../components/RouteTab'
import BalancesTab from '../components/BalancesTab'
import PeopleTab from '../components/PeopleTab'
import TripRail from '../components/TripRail'
import ActivityTab from '../components/ActivityTab'
import { computeBalances } from '../lib/settle'
const SummaryTab = lazy(() => import('../components/SummaryTab'))

const TABS: { id: string; icon: LucideIcon; label: string }[] = [
  { id: 'expenses', icon: Receipt, label: 'Expenses' },
  { id: 'route', icon: MapIcon, label: 'Route' },
  { id: 'balances', icon: Scale, label: 'Balances' },
  { id: 'people', icon: Users, label: 'People' },
  { id: 'activity', icon: History, label: 'Activity' },
  { id: 'summary', icon: PieChart, label: 'Summary' },
]
type TabId = 'expenses' | 'route' | 'balances' | 'people' | 'activity' | 'summary'

/** Remounts the page when the trip changes, so every piece of state starts fresh for the new trip. */
export default function TripPage() {
  const { id = '' } = useParams()
  return <TripView key={id} id={id} />
}

function TripView({ id }: { id: string }) {
  const { user } = useAuth()
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [stops, setStops] = useState<Stop[] | null>(null)
  const [expenses, setExpenses] = useState<Expense[] | null>(null)
  const [payments, setPayments] = useState<PaymentRecord[]>([])
  const [err, setErr] = useState('')
  const [tab, setTab] = useState<TabId>('expenses')
  const [pendingNew, setPendingNew] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  useEffect(() => {
    const fail = (e: Error) => setErr(e.message.includes('permission') ? 'You are not a member of this trip.' : e.message)
    const subs = [
      watchTrip(id, setTrip, fail),
      watchMembers(id, setMembers, fail),
      watchStops(id, setStops, fail),
      watchExpenses(id, setExpenses, fail),
      // Marking payments is optional, so a failure here must never block the page.
      watchPayments(id, setPayments, () => setPayments([])),
    ]
    return () => subs.forEach((u) => u())
  }, [id])

  useDocumentTitle(trip?.name)

  const data = useMemo(() => {
    if (!trip || !members || !stops || !expenses) return null
    const me = members.find((m) => m.id === user!.uid)
    if (!me) return null
    const sorted = [...members].sort(
      (a, b) => (a.role === b.role ? 0 : a.role === 'admin' ? -1 : 1) || a.joinedAt - b.joinedAt || a.name.localeCompare(b.name),
    )
    return {
      trip, members: sorted, stops, expenses, payments, me, uid: user!.uid,
      isAdmin: me.role === 'admin',
      editable: trip.status === 'open',
      nameOf: buildNameOf(members),
      fmt: makeFmt(trip.currency),
    }
  }, [trip, members, stops, expenses, payments, user])

  if (err) {
    return (
      <div className="container stack">
        <ErrorBox error={err} />
        <Link className="btn ghost" to="/">Back to my trips</Link>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="container">
        {trip === null ? (
          <div className="card stack"><h2>Trip not found</h2><Link className="btn ghost" to="/">Back</Link></div>
        ) : <Skeletons n={4} />}
      </div>
    )
  }

  const { trip: t } = data
  const myBalance = computeBalances(data.members.map((m) => m.id), data.expenses)[data.uid] ?? 0
  const addExpense = () => { setTab('expenses'); setPendingNew(true) }

  return (
    <TripCtx.Provider value={data}>
      <div className="container wide stack">
        {!online && <div className="banner err" role="status">You are offline. Changes will sync when you reconnect.</div>}

        <section className="card trip-hero">
          <TripCover name={t.name} size={56} />
          <div className="grow">
            <div className="row wrap" style={{ gap: 8 }}>
              <h1>{t.name}</h1>
              {t.status === 'open'
                ? <span className="chip good"><span className="dot-live" /> Open</span>
                : <span className="chip gray">Closed</span>}
            </div>
            <p className="muted small hero-line">
              {data.stops[0]?.name ?? t.origin} <ArrowRight size={13} aria-hidden /> {data.stops[data.stops.length - 1]?.name ?? t.destination}
              <span aria-hidden>·</span> {fmtDay(t.startDate)} to {fmtDay(t.endDate)}
              <span aria-hidden>·</span> {data.members.length} {data.members.length === 1 ? 'person' : 'people'}
              <span aria-hidden>·</span> {t.currency}
            </p>
            <div style={{ marginTop: 8 }}><BalanceChip minor={myBalance} currency={t.currency} /></div>
          </div>
          <div className="hero-actions">
            {data.editable && <button className="btn hero-add" onClick={addExpense}><Plus size={16} aria-hidden /> Add expense</button>}
            <button className="btn ghost" onClick={() => setTab('summary')}><Scale size={16} aria-hidden /> {data.editable ? 'Settle up' : 'View settlement'}</button>
          </div>
        </section>

        {!data.editable && <div className="banner info">This trip is closed. Everything is read-only{data.isAdmin ? ' unless you reopen it from Summary' : ''}.</div>}

        <div className="trip-layout">
          <div className="trip-main stack">
            <nav className="tabs" aria-label="Trip sections">
              {TABS.map((x) => (
                <button key={x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id as TabId)} aria-current={tab === x.id ? 'page' : undefined}>
                  <x.icon size={19} strokeWidth={tab === x.id ? 2.2 : 1.8} aria-hidden />{x.label}
                </button>
              ))}
            </nav>

            {tab === 'expenses' && <ExpensesTab autoOpen={pendingNew} onAutoOpened={() => setPendingNew(false)} />}
            {tab === 'route' && <RouteTab />}
            {tab === 'balances' && <BalancesTab />}
            {tab === 'people' && <PeopleTab />}
            {tab === 'activity' && <ActivityTab />}
            {tab === 'summary' && <Suspense fallback={<Skeletons />}><SummaryTab /></Suspense>}
          </div>
          <TripRail onTab={(x) => setTab(x)} />
        </div>
      </div>
    </TripCtx.Provider>
  )
}
