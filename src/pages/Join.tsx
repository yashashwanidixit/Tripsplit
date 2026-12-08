import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { isAlreadyMember, joinTrip, lookupCode } from '../lib/db'
import { ErrorBox, Spinner } from '../components/ui'

export default function Join() {
  const { code = '' } = useParams()
  const { user, name, setName, photo, upi } = useAuth()
  useDocumentTitle('Join a trip')
  const nav = useNavigate()
  const [info, setInfo] = useState<{ tripId: string; tripName: string } | null | undefined>(undefined)
  const [me, setMe] = useState(name)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const r = await lookupCode(code)
        if (!live) return
        if (r && (await isAlreadyMember(r.tripId, user!.uid))) return nav(`/trip/${r.tripId}`, { replace: true })
        setInfo(r)
      } catch {
        if (live) setErr('Could not load this invite. Check your connection and retry.')
      }
    })()
    return () => { live = false }
  }, [code, user, nav])

  const join = async () => {
    if (!info) return
    setBusy(true)
    setErr('')
    try {
      setName(me.trim())
      await joinTrip(code, info.tripId, user!.uid, me.trim(), photo, upi)
      nav(`/trip/${info.tripId}`, { replace: true })
    } catch (e) {
      setErr((e as Error).message.includes('permission') ? 'This trip is closed or the invite is no longer valid.' : (e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="container" style={{ maxWidth: 440 }}>
      {err && <ErrorBox error={err} />}
      {info === undefined && !err && <Spinner />}
      {info === null && (
        <div className="card stack">
          <h2>Invite not found</h2>
          <p className="muted">The code may have been changed by the trip admin. Ask for a fresh link.</p>
          <Link className="btn ghost" to="/">Back home</Link>
        </div>
      )}
      {info && (
        <div className="card stack">
          <p className="muted small">You are invited to</p>
          <h1>{info.tripName}</h1>
          <p className="small muted">Your join time is recorded. You will only be charged for expenses dated from your join day onward, unless the admin includes you in an earlier one.</p>
          <label className="field">Your name<input value={me} onChange={(e) => setMe(e.target.value)} /></label>
          <button className="btn" disabled={busy || !me.trim()} onClick={join}>{busy ? 'Joining…' : 'Join trip'}</button>
        </div>
      )}
    </div>
  )
}
