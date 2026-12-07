import { useState } from 'react'
import { authMessage, useAuth } from '../auth'

export default function Login() {
  const { google, guest, emailSignIn, emailSignUp, name: savedName } = useAuth()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [name, setName] = useState(savedName)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
    } catch (e) {
      setErr(authMessage(e))
      setBusy(false)
    }
  }

  return (
    <div className="container" style={{ maxWidth: 440 }}>
      <div className="stack lg" style={{ paddingTop: 16 }}>
        <div>
          <h1>Plan the trip. Split the bill.</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Multi-stop routes, live shared expenses, and a settlement with the fewest payments.
          </p>
        </div>

        <div className="card stack">
          <button className="btn block" disabled={busy} onClick={() => run(google)}>
            Continue with Google
          </button>

          <div className="muted small right" style={{ textAlign: 'center' }}>or use email</div>

          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => (mode === 'in' ? emailSignIn(email, pw) : emailSignUp(name.trim(), email, pw)))
            }}
          >
            {mode === 'up' && (
              <label className="field">Your name
                <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </label>
            )}
            <label className="field">Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label className="field">Password
              <input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
            </label>
            <button className="btn" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
            <button type="button" className="btn ghost sm" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </button>
          </form>
        </div>

        <div className="card flat stack">
          <h3>Just looking?</h3>
          <p className="small muted">Try it without an account. Your trips stay tied to this browser.</p>
          <div className="row">
            <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
            <button className="btn ghost" disabled={busy || !name.trim()} onClick={() => run(() => guest(name.trim()))}>
              Continue as guest
            </button>
          </div>
        </div>

        {err && <div className="banner err" role="alert">{err}</div>}
      </div>
    </div>
  )
}
