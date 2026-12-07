import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { authMessage, useAuth } from '../auth'
import { renameEverywhere } from '../lib/db'
import { Avatar, Modal, useToast } from './ui'

function providerLabel(ids: string[], anonymous: boolean): string {
  if (anonymous) return 'Guest (this browser only)'
  if (ids.includes('google.com')) return 'Google'
  if (ids.includes('password')) return 'Email and password'
  return 'Signed in'
}

export function ProfileButton() {
  const { user, name } = useAuth()
  const [open, setOpen] = useState(false)
  if (!user) return null
  const shown = name || user.displayName || user.email || 'Guest'
  return (
    <>
      <button className="profile-btn" onClick={() => setOpen(true)} aria-label="Open your profile">
        <Avatar name={shown} size={30} />
        <span className="profile-name">{shown}</span>
      </button>
      {open && <ProfileModal onClose={() => setOpen(false)} />}
    </>
  )
}

function ProfileModal({ onClose }: { onClose: () => void }) {
  const { user, name, rename, linkGoogle, linkEmail, logout } = useAuth()
  const toast = useToast()
  const u = user!
  const current = name || u.displayName || ''
  const [draft, setDraft] = useState(current)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [showEmail, setShowEmail] = useState(false)

  const guard = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true)
    setErr('')
    try {
      await fn()
      toast(ok)
    } catch (e) {
      setErr(authMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const saveName = () =>
    guard(async () => {
      const n = draft.trim()
      if (!n) throw new Error('Name cannot be empty.')
      if (n.length > 60) throw new Error('Name must be 60 characters or fewer.')
      await rename(n)
      const r = await renameEverywhere(u.uid, n)
      if (r.failed > 0) throw new Error(`Saved, but ${r.failed} trip${r.failed === 1 ? '' : 's'} could not be updated. Try again later.`)
    }, 'Name updated')

  return (
    <Modal title="Your profile" onClose={onClose}>
      <div className="stack lg">
        <div className="row">
          <Avatar name={current || '?'} size={48} />
          <div className="grow">
            <strong>{current || 'No name set'}</strong>
            <div className="muted small" style={{ overflowWrap: 'anywhere' }}>{u.email ?? 'No email on this account'}</div>
            <span className={`chip ${u.isAnonymous ? 'warn' : ''}`} style={{ marginTop: 4 }}>
              {providerLabel(u.providerData.map((p) => p.providerId), u.isAnonymous)}
            </span>
          </div>
        </div>

        <form className="stack" onSubmit={(e) => { e.preventDefault(); saveName() }}>
          <label className="field">Display name
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} autoComplete="name" />
          </label>
          <p className="small muted">This is the name other people see in your trips. Changing it updates all your trips.</p>
          <button className="btn" disabled={busy || !draft.trim() || draft.trim() === current}>Save name</button>
        </form>

        {u.isAnonymous && (
          <section className="card tint stack" style={{ gap: 10 }}>
            <div>
              <h3>Keep your trips safely</h3>
              <p className="small muted">
                A guest account lives only in this browser. If you clear site data or switch phones you lose access.
                Link a real account and everything stays as it is.
              </p>
            </div>
            <button className="btn ghost" disabled={busy} onClick={() => guard(linkGoogle, 'Account linked')}>Link Google account</button>
            {!showEmail ? (
              <button className="btn link" onClick={() => setShowEmail(true)}>Use email and password instead</button>
            ) : (
              <form className="stack" onSubmit={(e) => { e.preventDefault(); guard(() => linkEmail(email, pw), 'Account linked') }}>
                <label className="field">Email
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </label>
                <label className="field">Password
                  <input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
                </label>
                <button className="btn" disabled={busy}>Link email account</button>
              </form>
            )}
          </section>
        )}

        {err && <div className="banner err" role="alert">{err}</div>}

        <button className="btn ghost" onClick={() => { onClose(); logout() }}>
          <LogOut size={16} aria-hidden /> Sign out
        </button>
      </div>
    </Modal>
  )
}
