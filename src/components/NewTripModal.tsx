import { useState } from 'react'
import { addDays, today } from '../lib/dates'
import { CURRENCIES } from '../lib/money'
import { Modal } from './ui'

export interface NewTripForm {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  currency: string
}

export default function NewTripModal({ defaultName, onClose, onCreate }: {
  defaultName: string
  onClose: () => void
  onCreate: (name: string, t: NewTripForm) => Promise<void>
}) {
  const [f, setF] = useState<NewTripForm>({ name: '', origin: '', destination: '', startDate: today(), endDate: addDays(today(), 4), currency: 'INR' })
  const [me, setMe] = useState(defaultName)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof NewTripForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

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
        <label className="field">Trip name<input required value={f.name} onChange={set('name')} placeholder="Rajasthan Trip" data-autofocus /></label>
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
