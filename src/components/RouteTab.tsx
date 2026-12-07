import { lazy, Suspense, useState } from 'react'
import { ArrowDown, ArrowUp, Map as MapIcon, Pencil, Plus } from 'lucide-react'
import { useTrip } from '../tripContext'
import { ConflictError, deleteStop, insertStop, moveStop, updateStop } from '../lib/db'
import { estimateTravel, fmtHours, geocode, haversineKm } from '../lib/geocode'
import { Empty, MODE_META, Modal, Spinner, useConfirm, useToast } from './ui'
import type { Mode, Stop } from '../types'

const MapView = lazy(() => import('./MapView'))
const MODES = Object.keys(MODE_META) as Mode[]

export default function RouteTab() {
  const { stops, trip, editable } = useTrip()
  const toast = useToast()
  const [edit, setEdit] = useState<{ stop: Stop | null; after: number } | null>(null)
  const [showMap, setShowMap] = useState(true)
  const hasCoords = stops.some((s) => s.lat != null)

  const run = async (fn: () => Promise<void>) => {
    try { await fn() } catch (e) { toast((e as Error).message) }
  }

  return (
    <div className="stack lg">
      {hasCoords && (
        <div className="stack">
          <div className="row between">
            <h3 className="section-title">Map</h3>
            <button className="btn sm ghost" onClick={() => setShowMap(!showMap)}>{showMap ? 'Hide' : 'Show'}</button>
          </div>
          {showMap && <Suspense fallback={<Spinner />}><MapView stops={stops} /></Suspense>}
        </div>
      )}

      {stops.length === 0 ? (
        <div className="card"><Empty icon={MapIcon} title="No stops yet" hint="Add a start and end to build the route." /></div>
      ) : (
        <div className="card">
          {stops.map((s, i) => {
            const next = stops[i + 1]
            const est = next && s.lat != null && next.lat != null && s.lng != null && next.lng != null
              ? estimateTravel(haversineKm({ lat: s.lat, lng: s.lng }, { lat: next.lat, lng: next.lng }), s.modeToNext)
              : null
            return (
              <div key={s.id} className="stop">
                <div className="rail">
                  <div className="dot">{i + 1}</div>
                  {next && <div className="line" />}
                </div>
                <div className="grow" style={{ paddingBottom: next ? 4 : 0 }}>
                  <div className="row between">
                    <div className="grow">
                      <strong>{s.name}</strong>{' '}
                      {i === 0 && <span className="chip gray">Start</span>}
                      {i === stops.length - 1 && <span className="chip gray">End</span>}
                      {meta(s).length > 0 && <div className="muted small">{meta(s).join(' · ')}</div>}
                      {s.notes && <div className="small" style={{ marginTop: 2 }}>{s.notes}</div>}
                    </div>
                    {editable && (
                      <div className="row" style={{ gap: 4 }}>
                        <button className="icon-btn" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => run(() => moveStop(trip.id, stops, i, i - 1))}><ArrowUp size={16} /></button>
                        <button className="icon-btn" aria-label={`Move ${s.name} down`} disabled={i === stops.length - 1} onClick={() => run(() => moveStop(trip.id, stops, i, i + 1))}><ArrowDown size={16} /></button>
                        <button className="icon-btn" aria-label={`Edit ${s.name}`} onClick={() => setEdit({ stop: s, after: i })}><Pencil size={15} /></button>
                      </div>
                    )}
                  </div>

                  {next && (
                    <div className="leg">
                      {(() => { const M = MODE_META[s.modeToNext].icon; return <M size={18} aria-hidden /> })()}
                      <select
                        aria-label={`Travel mode from ${s.name} to ${next.name}`}
                        value={s.modeToNext}
                        disabled={!editable}
                        onChange={(e) => run(() => updateStop(trip.id, s.id, { modeToNext: e.target.value as Mode }))}
                      >
                        {MODES.map((m) => <option key={m} value={m}>{MODE_META[m].label}</option>)}
                      </select>
                      {est && <span className="muted small">About {est.km} km · {fmtHours(est.hours)}</span>}
                    </div>
                  )}
                  {next && editable && (
                    <div style={{ paddingBottom: 14 }}>
                      <button className="btn link small" onClick={() => setEdit({ stop: null, after: i })}>
                        <Plus size={14} aria-hidden /> Insert stop after {s.name}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          {editable && (
            <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setEdit({ stop: null, after: stops.length - 1 })}><Plus size={16} aria-hidden /> Add stop at the end</button>
          )}
        </div>
      )}
      <p className="muted small">Travel times are rough estimates from straight-line distance, not live routing.</p>

      {edit && <StopForm stop={edit.stop} after={edit.after} onClose={() => setEdit(null)} />}
    </div>
  )
}

const meta = (s: Stop): string[] =>
  [
    s.arrival ? `Arrive ${fmt(s.arrival)}` : '',
    s.departure ? `Depart ${fmt(s.departure)}` : '',
    s.nights != null ? `${s.nights} night${s.nights === 1 ? '' : 's'}` : '',
  ].filter(Boolean)

const fmt = (dt: string) => {
  const d = new Date(dt)
  return isNaN(+d) ? dt : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function StopForm({ stop, after, onClose }: { stop: Stop | null; after: number; onClose: () => void }) {
  const { trip, stops } = useTrip()
  const toast = useToast()
  const confirm = useConfirm()
  const [name, setName] = useState(stop?.name ?? '')
  const [arrival, setArrival] = useState(stop?.arrival ?? '')
  const [departure, setDeparture] = useState(stop?.departure ?? '')
  const [nights, setNights] = useState(stop?.nights != null ? String(stop.nights) : '')
  const [notes, setNotes] = useState(stop?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [rev] = useState(stop?.rev)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (arrival && departure && departure < arrival) return setErr('Departure must be after arrival.')
    const n = nights === '' ? null : Number(nights)
    if (n != null && (!Number.isFinite(n) || n < 0)) return setErr('Nights must be zero or more.')
    setBusy(true)
    setErr('')
    try {
      const nm = name.trim()
      let coords: { lat: number | null; lng: number | null } = { lat: stop?.lat ?? null, lng: stop?.lng ?? null }
      if (!stop || stop.name !== nm || stop.lat == null) {
        const g = await geocode(nm) // optional; silently skipped on failure
        coords = g ? g : stop && stop.name === nm ? coords : { lat: null, lng: null }
      }
      const base = { name: nm, arrival, departure, nights: n, notes: notes.trim(), ...coords }
      if (stop) await updateStop(trip.id, stop.id, base, rev)
      else await insertStop(trip.id, stops, after, { ...base, modeToNext: stops[after]?.modeToNext ?? 'car' })
      toast(stop ? 'Stop updated' : 'Stop added')
      onClose()
    } catch (e2) {
      setErr(e2 instanceof ConflictError ? e2.message : (e2 as Error).message)
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!stop) return
    if (stops.length <= 2) return setErr('A route needs at least a start and an end.')
    if (!(await confirm({ title: `Remove ${stop.name}?`, body: 'The stop is removed from the route for everyone. Expenses are not affected.', confirmLabel: 'Remove', danger: true }))) return
    setBusy(true)
    try { await deleteStop(trip.id, stop.id); toast('Stop removed'); onClose() } catch (e) { setErr((e as Error).message); setBusy(false) }
  }

  return (
    <Modal title={stop ? 'Edit stop' : `Add stop after ${stops[after]?.name ?? ''}`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label className="field">Place<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ajmer" autoFocus /></label>
        <div className="grid2 collapse">
          <label className="field">Planned arrival<input type="datetime-local" value={arrival} onChange={(e) => setArrival(e.target.value)} /></label>
          <label className="field">Planned departure<input type="datetime-local" value={departure} min={arrival || undefined} onChange={(e) => setDeparture(e.target.value)} /></label>
        </div>
        <label className="field">Nights of stay<input inputMode="numeric" value={nights} onChange={(e) => setNights(e.target.value)} placeholder="2" /></label>
        <label className="field">Notes<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Places to see, bookings, food to try" /></label>
        {err && <div className="banner err" role="alert">{err}</div>}
        <div className="row">
          {stop && <button type="button" className="btn ghost" style={{ color: 'var(--danger)' }} onClick={remove}>Remove</button>}
          <span className="grow" />
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
