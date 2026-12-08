import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { authMessage, useAuth } from '../auth'
import { useDocumentTitle } from '../lib/useDocumentTitle'

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.600 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.900-5.8l-7.500-5.800c-2.100 1.400-4.800 2.300-8.400 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.5 42.600 14.600 48 24 48z" />
    </svg>
  )
}

export default function Login() {
  const { google, guest, emailSignIn, emailSignUp, resetPassword, name: savedName } = useAuth()
  useDocumentTitle('Sign in')
  const [params] = useSearchParams()
  const [mode, setMode] = useState<'in' | 'up'>(params.get('mode') === 'up' ? 'up' : 'in')
  const [name, setName] = useState(savedName)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    setInfo('')
    try {
      await fn()
    } catch (e) {
      setErr(authMessage(e))
      setBusy(false)
    }
  }

  return (
    <main id="main" className="container auth-wrap" style={{ maxWidth: 420, paddingBottom: 32 }}>
      <div className="stack lg">
        <Link to="/" className="btn link small" style={{ alignSelf: 'flex-start' }}><ArrowLeft size={14} aria-hidden /> Back to home</Link>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>{mode === 'in' ? 'Sign in to Trip Split' : 'Create your account'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            Plan routes with your group, track shared costs, and settle up with the fewest payments.
          </p>
        </div>

        <div className="card stack" style={{ gap: 14 }}>
          <button className="btn ghost block" disabled={busy} onClick={() => run(google)}>
            <GoogleMark /> Continue with Google
          </button>

          <div className="divider">or</div>

          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => (mode === 'in' ? emailSignIn(email, pw) : emailSignUp(name.trim(), email, pw)))
            }}
          >
            {mode === 'up' && (
              <label className="field">Full name
                <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </label>
            )}
            <label className="field">Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
            </label>
            <label className="field">Password
              <input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
            </label>
            {mode === 'in' && (
              <button
                type="button"
                className="btn link small"
                style={{ alignSelf: 'flex-start' }}
                disabled={busy}
                onClick={async () => {
                  if (!email.trim()) return setErr('Enter your email address above, then choose "Forgot password?".')
                  setBusy(true)
                  setErr('')
                  setInfo('')
                  try {
                    await resetPassword(email)
                    setInfo(`If an account exists for ${email.trim()}, a link to set a new password is on its way. If you signed up with Google, this also lets you add a password.`)
                  } catch (e) {
                    setErr(authMessage(e))
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Forgot password?
              </button>
            )}
            <button className="btn" disabled={busy}>{busy ? 'Please wait' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
          </form>

          {err && <div className="banner err" role="alert">{err}</div>}
          {info && <div className="banner ok" role="status">{info}</div>}

          <p className="small muted" style={{ textAlign: 'center' }}>
            {mode === 'in' ? 'No account yet?' : 'Already registered?'}{' '}
            <button type="button" className="btn link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); setInfo('') }}>
              {mode === 'in' ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </div>

        <div className="card flat stack" style={{ gap: 10 }}>
          <div>
            <h2 style={{ fontSize: '.95rem' }}>Continue as a guest</h2>
            <p className="small muted">No account needed. Your trips stay linked to this browser.</p>
          </div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => guest(name.trim())) }}>
            <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
            <button className="btn ghost" disabled={busy || !name.trim()} style={{ whiteSpace: 'nowrap' }}>Continue</button>
          </form>
        </div>
      </div>
    </main>
  )
}
