import { useState } from 'react'
import { useTrip } from '../tripContext'
import { ConflictError, deleteStop, friendlyError, insertStop, updateStop } from '../lib/db'
import { geocode } from '../lib/geocode'
import { Modal, useConfirm, useToast } from './ui'
import type { Stop } from '../types'

/** Add a stop after another one, or edit an existing stop. A place lookup (OpenStreetMap) is optional and never blocks saving. */
export default function StopForm({ stop, after, onClose }: { stop: Stop | null; after: number; onClose: () => void }) {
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
      setErr(e2 instanceof ConflictError ? e2.message : friendlyError(e2))
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!stop) return
    if (stops.length <= 2) return setErr('A route needs at least a start and an end.')
    if (!(await confirm({ title: `Remove ${stop.name}?`, body: 'The stop is removed from the route for everyone. Expenses are not affected.', confirmLabel: 'Remove', danger: true }))) return
    setBusy(true)
    try { await deleteStop(trip.id, stop.id); toast('Stop removed'); onClose() } catch (e) { setErr(friendlyError(e)); setBusy(false) }
  }

  return (
    <Modal title={stop ? 'Edit stop' : `Add stop after ${stops[after]?.name ?? ''}`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label className="field">Place<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ajmer" data-autofocus /></label>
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
