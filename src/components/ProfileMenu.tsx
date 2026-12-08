import { useRef, useState } from 'react'
import { Camera, LogOut, Trash2 } from 'lucide-react'
import { authMessage, useAuth } from '../auth'
import { syncMemberProfile } from '../lib/db'
import { fileToAvatar, ImageError } from '../lib/image'
import { isValidUpi } from '../lib/upi'
import { Avatar, Modal, useToast } from './ui'

function providerLabel(ids: string[], anonymous: boolean): string {
  if (anonymous) return 'Guest (this browser only)'
  if (ids.includes('google.com')) return 'Google'
  if (ids.includes('password')) return 'Email and password'
  return 'Signed in'
}

export function ProfileButton() {
  const { user, name, photo } = useAuth()
  const [open, setOpen] = useState(false)
  if (!user) return null
  const shown = name || user.displayName || user.email || 'Guest'
  return (
    <>
      <button className="profile-btn" onClick={() => setOpen(true)} aria-label={`${shown}, open your profile`}>
        <Avatar name={shown} size={30} photo={photo} />
        <span className="profile-name">{shown}</span>
      </button>
      {open && <ProfileModal onClose={() => setOpen(false)} />}
    </>
  )
}

function ProfileModal({ onClose }: { onClose: () => void }) {
  const { user, name, photo, savePhoto, upi, saveUpi, rename, linkGoogle, linkEmail, logout } = useAuth()
  const toast = useToast()
  const u = user!
  const current = name || u.displayName || ''
  const [draft, setDraft] = useState(current)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [showEmail, setShowEmail] = useState(false)
  const [upiDraft, setUpiDraft] = useState(upi ?? '')
  const fileRef = useRef<HTMLInputElement>(null)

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
      const r = await syncMemberProfile(u.uid, { name: n })
      if (r.failed > 0) throw new Error(`Saved, but ${r.failed} trip${r.failed === 1 ? '' : 's'} could not be updated. Try again later.`)
    }, 'Name updated')

  const saveUpiId = () =>
    guard(async () => {
      const v = upiDraft.trim()
      if (v && !isValidUpi(v)) throw new Error('Enter a UPI ID like name@okaxis.')
      await saveUpi(v || null)
      const r = await syncMemberProfile(u.uid, { upi: v || null })
      if (r.failed > 0) throw new Error(`Saved, but ${r.failed} trip${r.failed === 1 ? '' : 's'} could not be updated. Try again later.`)
    }, upiDraft.trim() ? 'UPI ID saved' : 'UPI ID removed')

  const changePhoto = (file: File | undefined) =>
    guard(async () => {
      if (!file) return
      try {
        const dataUrl = await fileToAvatar(file)
        await savePhoto(dataUrl)
        const r = await syncMemberProfile(u.uid, { photo: dataUrl })
        if (r.failed > 0) throw new Error(`Saved, but ${r.failed} trip${r.failed === 1 ? '' : 's'} could not be updated. Try again later.`)
      } catch (e) {
        throw e instanceof ImageError ? new Error(e.message) : e
      } finally {
        if (fileRef.current) fileRef.current.value = '' // allow choosing the same file again
      }
    }, 'Photo updated')

  const removePhoto = () =>
    guard(async () => {
      await savePhoto(null)
      await syncMemberProfile(u.uid, { photo: null })
    }, 'Photo removed')

  return (
    <Modal title="Your profile" onClose={onClose}>
      <div className="stack lg">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="stack" style={{ alignItems: 'center', gap: 8 }}>
            <Avatar name={current || '?'} size={72} photo={photo} />
          </div>
          <div className="grow">
            <strong>{current || 'No name set'}</strong>
            <div className="muted small" style={{ overflowWrap: 'anywhere' }}>{u.email ?? 'No email on this account'}</div>
            <span className={`chip ${u.isAnonymous ? 'warn' : ''}`} style={{ marginTop: 4 }}>
              {providerLabel(u.providerData.map((p) => p.providerId), u.isAnonymous)}
            </span>
            <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
              <button type="button" className="btn sm ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Camera size={14} aria-hidden /> {photo ? 'Change photo' : 'Add photo'}
              </button>
              {photo && (
                <button type="button" className="btn sm ghost" disabled={busy} onClick={removePhoto}>
                  <Trash2 size={14} aria-hidden /> Remove
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                aria-label="Choose a profile photo"
                onChange={(e) => changePhoto(e.target.files?.[0])}
              />
            </div>
          </div>
        </div>
        <p className="small muted" style={{ marginTop: -12 }}>
          Your photo is shrunk on your device and shown to people in your trips.
        </p>

        <form className="stack" onSubmit={(e) => { e.preventDefault(); saveName() }}>
          <label className="field">Display name
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} autoComplete="name" />
          </label>
          <p className="small muted">This is the name other people see in your trips. Changing it updates all your trips.</p>
          <button className="btn" disabled={busy || !draft.trim() || draft.trim() === current}>Save name</button>
        </form>

        <form className="stack" onSubmit={(e) => { e.preventDefault(); saveUpiId() }}>
          <label className="field">UPI ID (optional)
            <input value={upiDraft} onChange={(e) => setUpiDraft(e.target.value)} placeholder="name@okaxis" maxLength={80} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </label>
          <p className="small muted">Lets people in your trips pay you with one tap from the settlement plan (INR trips).</p>
          <button className="btn ghost" disabled={busy || upiDraft.trim() === (upi ?? '')}>Save UPI ID</button>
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
