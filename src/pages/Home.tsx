import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Luggage, Plus } from 'lucide-react'
import { onSnapshot, doc } from 'firebase/firestore'
import { useAuth } from '../auth'
import { db } from '../firebase'
import { createTrip, lookupCode, watchMyTripIds } from '../lib/db'
import { createDemoTrip } from '../lib/demo'
import { addDays, fmtDay, today } from '../lib/dates'
import { CURRENCIES } from '../lib/money'
import { Empty, ErrorBox, Modal, Skeletons, useToast } from '../components/ui'
import type { Trip } from '../types'

function TripCard({ id }: { id: string }) {
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  useEffect(() => onSnapshot(doc(db, 'trips', id), (s) => setTrip(s.exists() ? ({ id, ...s.data() } as Trip) : null), () => setTrip(null)), [id])
  if (trip === undefined) return <div className="skeleton" />
  if (trip === null) return null
  return (
    <Link to={`/trip/${id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <div className="card row between">
        <div className="grow">
          <h3>{trip.name}</h3>
          <p className="muted small row" style={{ gap: 6 }}>{trip.origin} <ArrowRight size={13} aria-hidden /> {trip.destination}</p>
          <p className="muted small">{fmtDay(trip.startDate)} to {fmtDay(trip.endDate)} · {trip.currency}</p>
        </div>
        <span className={`chip ${trip.status === 'open' ? 'good' : 'gray'}`}>{trip.status === 'open' ? 'Open' : 'Closed'}</span>
      </div>
    </Link>
  )
}

export default function Home() {
  const { user, name, setName } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [ids, setIds] = useState<string[] | null>(null)
  const [err, setErr] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => watchMyTripIds(user!.uid, setIds, (e) => setErr(e.message)), [user])

  const join = async () => {
    setBusy(true)
    try {
      const c = code.trim().toUpperCase()
      if (!(await lookupCode(c))) toast('No trip found for that code')
      else nav(`/join/${c}`)
    } catch {
      toast('Could not check the code. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const demo = async () => {
    setBusy(true)
    try {
      nav(`/trip/${await createDemoTrip(user!.uid, name || 'Aman')}`)
    } catch (e) {
      toast((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="container stack lg">
      <div className="row between">
        <div>
          <h1>Your trips</h1>
          <p className="muted small">{name ? `Signed in as ${name}` : 'Plan, track and settle'}</p>
        </div>
        <button className="btn" onClick={() => setShowNew(true)}><Plus size={16} aria-hidden /> New trip</button>
      </div>

      {err && <ErrorBox error={err} />}
      {ids === null ? (
        <Skeletons />
      ) : ids.length === 0 ? (
        <div className="card">
          <Empty icon={Luggage} title="No trips yet" hint="Create a trip, join one with a code, or load the demo trip to see how it works.">
            <button className="btn ghost" disabled={busy} onClick={demo}>Load demo trip</button>
          </Empty>
        </div>
      ) : (
        <div className="stack">{ids.map((id) => <TripCard key={id} id={id} />)}</div>
      )}

      <div className="card stack">
        <div>
          <h3>Join a trip</h3>
          <p className="small muted">Enter the code your trip admin shared.</p>
        </div>
        <div className="row">
          <input placeholder="Join code, e.g. K7M2QX" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} aria-label="Join code" autoCapitalize="characters" autoComplete="off" />
          <button className="btn" disabled={busy || code.trim().length < 4} onClick={join}>Join</button>
        </div>
        {ids && ids.length > 0 && (
          <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={demo}>Load demo trip</button>
        )}
      </div>

      {showNew && (
        <NewTripModal
          defaultName={name}
          onClose={() => setShowNew(false)}
          onCreate={async (n, t) => {
            setName(n)
            const id = await createTrip(user!.uid, n, t)
            nav(`/trip/${id}`)
          }}
        />
      )}
    </div>
  )
}

function NewTripModal({ defaultName, onClose, onCreate }: {
  defaultName: string
  onClose: () => void
  onCreate: (name: string, t: { name: string; origin: string; destination: string; startDate: string; endDate: string; currency: string }) => Promise<void>
}) {
  const [f, setF] = useState({ name: '', origin: '', destination: '', startDate: today(), endDate: addDays(today(), 4), currency: 'INR' })
  const [me, setMe] = useState(defaultName)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (f.endDate < f.startDate) return setErr('End date must be on or after the start date.')
    setBusy(true)
    setErr('')
    try {
      await onCreate(me.trim(), { ...f, name: f.name.trim(), origin: f.origin.trim(), destination: f.destination.trim() })
    } catch (e2) {
      setErr((e2 as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title="New trip" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field">Trip name<input required value={f.name} onChange={set('name')} placeholder="Rajasthan Trip" /></label>
        <div className="grid2 collapse">
          <label className="field">From<input required value={f.origin} onChange={set('origin')} placeholder="Delhi" /></label>
          <label className="field">To<input required value={f.destination} onChange={set('destination')} placeholder="Udaipur" /></label>
        </div>
        <div className="grid2">
          <label className="field">Start<input type="date" required value={f.startDate} onChange={set('startDate')} /></label>
          <label className="field">End<input type="date" required value={f.endDate} min={f.startDate} onChange={set('endDate')} /></label>
        </div>
        <div className="grid2 collapse">
          <label className="field">Currency
            <select value={f.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="field">Your name<input required value={me} onChange={(e) => setMe(e.target.value)} /></label>
        </div>
        {err && <div className="banner err" role="alert">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create trip'}</button>
      </form>
    </Modal>
  )
}
