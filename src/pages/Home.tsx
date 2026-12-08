import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarDays, KeyRound, Luggage, Plus, Scale, Sparkles, Wallet } from 'lucide-react'
import { useAuth } from '../auth'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { createDemoTrip } from '../lib/demo'
import { fmtDay } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useMyTrips, type TripSummary } from '../shell/MyTrips'
import { useShell } from '../components/AppShell'
import { AvatarStack, BalanceChip, CAT_META, Empty, ErrorBox, Skeletons, TripCover, useToast } from '../components/ui'

function TripCard({ s }: { s: TripSummary }) {
  const { trip } = s
  return (
    <Link to={`/trip/${trip.id}`} className="trip-card card" aria-label={`Open ${trip.name}`}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <TripCover name={trip.name} size={46} />
        <div className="grow">
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <h3 className="trip-card-title">{trip.name}</h3>
            <span className={`chip ${trip.status === 'open' ? 'good' : 'gray'}`}>{trip.status === 'open' ? 'Open' : 'Closed'}</span>
          </div>
          <p className="muted small row" style={{ gap: 6, marginTop: 2 }}>
            {trip.origin} <ArrowRight size={13} aria-hidden /> {trip.destination}
          </p>
          <p className="muted small row" style={{ gap: 6 }}>
            <CalendarDays size={13} aria-hidden /> {fmtDay(trip.startDate)} to {fmtDay(trip.endDate)}
          </p>
        </div>
      </div>
      <div className="trip-card-foot">
        <AvatarStack people={s.members} />
        <div className="right">
          <div className="mono"><strong>{formatMoney(s.total, trip.currency)}</strong> <span className="muted small">spent</span></div>
          <BalanceChip minor={s.myBalance} currency={trip.currency} />
        </div>
      </div>
    </Link>
  )
}

function Activity({ summaries }: { summaries: TripSummary[] }) {
  const items = summaries
    .flatMap((s) => s.expenses.map((e) => ({ s, e })))
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.e.createdAt - a.e.createdAt)
    .slice(0, 7)
  return (
    <section className="stack">
      <h2>Recent activity</h2>
      {items.length === 0 ? (
        <div className="card"><Empty icon={Wallet} title="No expenses yet" hint="Expenses from all your trips show up here." /></div>
      ) : (
        <div className="card list pad0">
          {items.map(({ s, e }) => {
            const Cat = CAT_META[e.category]
            const payer = s.members.find((m) => m.id === e.paidBy)?.name ?? 'Someone'
            return (
              <Link key={e.id} to={`/trip/${s.trip.id}`} className="activity-row">
                <span className="cat-ic" style={{ background: Cat.color + '1a', color: Cat.color }} aria-hidden><Cat.icon size={18} strokeWidth={1.9} /></span>
                <span className="grow">
                  <strong>{e.title}</strong>
                  <br />
                  <span className="muted small">{s.trip.name} · {payer} paid · {fmtDay(e.date)}</span>
                </span>
                <strong className="mono">{formatMoney(e.amount, s.trip.currency)}</strong>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

function Stat({ icon: Icon, label, value, hint }: { icon: typeof Wallet; label: string; value: string | number; hint?: string }) {
  return (
    <div className="card stat">
      <span className="stat-ic" aria-hidden><Icon size={18} /></span>
      <div>
        <div className="section-title">{label}</div>
        <div className="kpi sm">{value}</div>
        {hint && <div className="muted small">{hint}</div>}
      </div>
    </div>
  )
}

export default function Home() {
  const { user, name } = useAuth()
  useDocumentTitle('Your trips')
  const nav = useNavigate()
  const toast = useToast()
  const { openNewTrip, openJoin } = useShell()
  const { summaries, loading, error } = useMyTrips()
  const [busy, setBusy] = useState(false)

  const demo = async () => {
    setBusy(true)
    try {
      nav(`/trip/${await createDemoTrip(user!.uid, name || 'Aman')}`)
    } catch (e) {
      toast((e as Error).message)
      setBusy(false)
    }
  }

  const open = summaries.filter((s) => s.trip.status === 'open')
  const closed = summaries.filter((s) => s.trip.status === 'closed')
  const toSettle = open.filter((s) => s.myBalance !== 0).length
  const people = new Set(summaries.flatMap((s) => s.members.map((m) => m.uid ?? m.id)))
  const first = name.trim().split(' ')[0]

  return (
    <div className="container stack lg">
      <div className="page-head">
        <div>
          <h1>{first ? `Welcome back, ${first}` : 'Your trips'}</h1>
          <p className="muted">Plan routes, track shared costs and settle up in one place.</p>
        </div>
        <div className="row wrap">
          <button className="btn ghost" onClick={openJoin}><KeyRound size={16} aria-hidden /> Join with a code</button>
          <button className="btn" onClick={openNewTrip}><Plus size={16} aria-hidden /> New trip</button>
        </div>
      </div>

      {error && <ErrorBox error={error} />}

      {loading && summaries.length === 0 ? (
        <Skeletons n={3} />
      ) : summaries.length === 0 ? (
        <div className="card welcome">
          <Empty icon={Luggage} title="Start your first trip" hint="Create a trip and invite your group, join one with a code, or load a demo trip to see how everything works.">
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={openNewTrip}><Plus size={16} aria-hidden /> New trip</button>
              <button className="btn ghost" disabled={busy} onClick={demo}><Sparkles size={16} aria-hidden /> Load demo trip</button>
            </div>
          </Empty>
        </div>
      ) : (
        <>
          <div className="stats">
            <Stat icon={Luggage} label="Trips" value={summaries.length} hint={`${closed.length} closed`} />
            <Stat icon={Wallet} label="Open now" value={open.length} hint={open.length ? 'In progress' : 'Nothing running'} />
            <Stat icon={Scale} label="To settle" value={toSettle} hint={toSettle ? 'Open trips with a balance' : 'All squared up'} />
            <Stat icon={CalendarDays} label="Travel mates" value={Math.max(0, people.size - 1)} hint="People across your trips" />
          </div>

          <div className="home-grid">
            <div className="stack lg">
              {open.length > 0 && (
                <section className="stack">
                  <h2>Open trips</h2>
                  <div className="trip-grid">{open.map((s) => <TripCard key={s.trip.id} s={s} />)}</div>
                </section>
              )}
              {closed.length > 0 && (
                <section className="stack">
                  <h2>Closed trips</h2>
                  <div className="trip-grid">{closed.map((s) => <TripCard key={s.trip.id} s={s} />)}</div>
                </section>
              )}
            </div>
            <Activity summaries={summaries} />
          </div>

          <div className="card flat row between wrap">
            <div>
              <strong>New here?</strong>
              <p className="small muted">Load a ready-made Rajasthan trip with a late joiner to explore every screen.</p>
            </div>
            <button className="btn ghost sm" disabled={busy} onClick={demo}><Sparkles size={14} aria-hidden /> Load demo trip</button>
          </div>
        </>
      )}
    </div>
  )
}
