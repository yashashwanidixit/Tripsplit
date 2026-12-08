import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { lookupCode } from '../lib/db'
import { looksLikeJoinCode } from '../lib/invite'
import { Modal } from './ui'

export default function JoinModal({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (!looksLikeJoinCode(c)) return setErr('A join code has 6 letters and numbers, with no 0, O, 1 or I. Check it and try again.')
    setBusy(true)
    setErr('')
    try {
      if (!(await lookupCode(c))) {
        setErr('No trip found for that code. Check it with the person who invited you.')
        setBusy(false)
        return
      }
      onClose()
      nav(`/join/${c}`)
    } catch {
      setErr('Could not check the code. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <Modal title="Join a trip" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small">Enter the join code your trip admin shared. If you were sent a link, just open it.</p>
        <label className="field">Join code
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="K7M2QX"
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            data-autofocus
            style={{ letterSpacing: '.12em', fontWeight: 600 }}
          />
        </label>
        {err && <div className="banner err" role="alert">{err}</div>}
        <button className="btn" disabled={busy || code.trim().length < 4}>{busy ? 'Checking…' : 'Continue'}</button>
      </form>
    </Modal>
  )
}
