import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { authMessage, useAuth } from '../auth'
import { useDocumentTitle } from '../lib/useDocumentTitle'

/**
 * One-click demo. Anyone who opens /demo is signed in as a guest and gets their own private copy of the
 * problem statement's Rajasthan trip (with the late joiner), then lands on it.
 *
 * Signed out: this page signs in as a guest. That switches the app to its signed-in routes, where /demo
 * mounts again, now with a user, and builds the trip.
 */
export default function DemoStart() {
  const { user, guest } = useAuth()
  const nav = useNavigate()
  const [error, setError] = useState('')
  const started = useRef(false)
  const uid = user?.uid ?? null
  useDocumentTitle('Demo')

  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      try {
        if (!uid) {
          await guest('Aman')
          return
        }
        const { createDemoTrip } = await import('../lib/demo')
        nav(`/trip/${await createDemoTrip(uid, 'Aman')}`, { replace: true })
      } catch (e) {
        setError(authMessage(e))
      }
    })()
  }, [uid, guest, nav])

  return (
    <main id="main" tabIndex={-1} className="container" style={{ maxWidth: 480, paddingTop: 64 }}>
      <div className="card stack" style={{ alignItems: 'center', textAlign: 'center' }}>
        {error ? (
          <div role="alert" className="stack" style={{ alignItems: 'center' }}>
            <h1 style={{ fontSize: '1.2rem' }}>The demo could not start</h1>
            <p className="muted">{error}</p>
            <Link className="btn" to="/login">Sign in instead</Link>
          </div>
        ) : (
          <div role="status" className="stack" style={{ alignItems: 'center' }}>
            <Loader2 className="spin" size={28} aria-hidden />
            <h1 style={{ fontSize: '1.2rem' }}>Setting up your demo trip</h1>
            <p className="muted small">A private copy of the Rajasthan trip, with a late joiner, expenses and a route. It takes a few seconds.</p>
          </div>
        )}
      </div>
    </main>
  )
}
