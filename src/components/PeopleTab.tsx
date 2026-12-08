import { useState } from 'react'
import { Copy, MessageCircle, Plus } from 'lucide-react'
import { useTrip } from '../tripContext'
import { inviteMessage, inviteUrl } from '../lib/invite'
import InviteQr from './InviteQr'
import { addGuest, rotateJoinCode, updateMember } from '../lib/db'
import { fmtDateTime, today } from '../lib/dates'
import { Avatar, Modal, useConfirm, useToast } from './ui'
import type { Member } from '../types'

const noon = (day: string) => new Date(`${day}T12:00:00`).getTime()

export default function PeopleTab() {
  const { trip, members, me, isAdmin, editable, uid } = useTrip()
  const toast = useToast()
  const confirm = useConfirm()
  const [leaving, setLeaving] = useState<Member | null>(null)
  const [adding, setAdding] = useState(false)
  const link = inviteUrl(location.origin, trip.joinCode)
  const admins = members.filter((m) => m.role === 'admin' && m.leftAt == null).length

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok) } catch (e) { toast((e as Error).message) }
  }
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('Copy failed. Select and copy manually.') }
  }

  return (
    <div className="stack lg">
      <div className="two-col people-cols">
      {editable && (
        <section className="card tint stack">
          <h2>Invite people</h2>
          <div className="row between wrap">
            <div>
              <p className="section-title">Join code</p>
              <div className="kpi mono" style={{ letterSpacing: '.12em' }}>{trip.joinCode}</div>
            </div>
            <div className="row wrap">
              <button className="btn" onClick={() => copy(link)}><Copy size={15} aria-hidden /> Copy link</button>
              <a className="btn ghost" target="_blank" rel="noreferrer"
                href={`https://wa.me/?text=${encodeURIComponent(inviteMessage(trip.name, link, trip.joinCode))}`}><MessageCircle size={15} aria-hidden /> Share on WhatsApp</a>
            </div>
          </div>
          <InviteQr url={link} tripName={trip.name} />
          <p className="small muted">New people are charged only from the day they join. Their join time is recorded.</p>
          {isAdmin && (
            <button className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await confirm({ title: 'Reset invite link?', body: 'The current link and code stop working. People already in the trip are not affected.', confirmLabel: 'Reset' })) run(() => rotateJoinCode(trip, uid), 'New invite code created') }}>
              Reset invite link
            </button>
          )}
        </section>
      )}

      <section className="stack">
        <div className="row between">
          <h2>Members ({members.length})</h2>
          {isAdmin && editable && <button className="btn sm" onClick={() => setAdding(true)}><Plus size={14} aria-hidden /> Add person</button>}
        </div>
        <div className="card list pad0">
          {members.map((m) => {
            const left = m.leftAt != null
            const isLastAdmin = m.role === 'admin' && !left && admins <= 1
            return (
              <div key={m.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <Avatar name={m.name} photo={m.photo} />
                <div className="grow">
                  <strong>{m.name}</strong>{m.id === me.id && <span className="muted"> (you)</span>}{' '}
                  <span className={`chip ${m.role === 'admin' ? '' : 'gray'}`}>{m.role === 'admin' ? 'Admin' : 'Member'}</span>{' '}
                  {left && <span className="chip bad">Left trip</span>}
                  {m.uid == null && <span className="chip gray" style={{ marginLeft: 4 }}>No account</span>}
                  <div className="muted small">Joined {fmtDateTime(m.joinedAt)}{left && ` · left ${fmtDateTime(m.leftAt!)}`}</div>
                  {editable && (isAdmin || m.id === me.id) && (
                    <div className="row wrap" style={{ marginTop: 6, gap: 6 }}>
                      {isAdmin && !left && !isLastAdmin && (
                        <button className="btn sm ghost"
                          onClick={() => run(() => updateMember(trip.id, m.id, { role: m.role === 'admin' ? 'member' : 'admin' }))}>
                          {m.role === 'admin' ? 'Make member' : 'Make admin'}
                        </button>
                      )}
                      {!left && !isLastAdmin && (
                        <button className="btn sm ghost" onClick={() => setLeaving(m)}>{m.id === me.id && !isAdmin ? 'Leave trip' : 'Mark as left'}</button>
                      )}
                      {left && isAdmin && (
                        <button className="btn sm ghost" onClick={() => run(() => updateMember(trip.id, m.id, { leftAt: null }), 'Reactivated')}>Reactivate</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <p className="muted small">People who left are not charged for expenses dated after their last day. Past expenses stay as they were.</p>
      </section>
      </div>

      {leaving && (
        <LeaveModal member={leaving} onClose={() => setLeaving(null)}
          onSave={(day) => run(() => updateMember(trip.id, leaving.id, { leftAt: noon(day) }), 'Marked as left').then(() => setLeaving(null))} />
      )}
      {adding && <AddModal onClose={() => setAdding(false)} />}
    </div>
  )
}

function LeaveModal({ member, onClose, onSave }: { member: Member; onClose: () => void; onSave: (day: string) => void }) {
  const [day, setDay] = useState(today())
  return (
    <Modal title={`${member.name} leaves the trip`} onClose={onClose}>
      <div className="stack">
        <label className="field">Last day they are part of the trip<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <p className="small muted">They will not be pre-selected for expenses dated after this day.</p>
        <button className="btn" onClick={() => onSave(day)}>Confirm</button>
      </div>
    </Modal>
  )
}

function AddModal({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip()
  const toast = useToast()
  const [name, setName] = useState('')
  const [day, setDay] = useState(today())
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Add a person without an account" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        try { await addGuest(trip.id, name.trim(), noon(day)); toast('Added'); onClose() } catch (err) { toast((err as Error).message); setBusy(false) }
      }}>
        <label className="field">Name<input required value={name} onChange={(e) => setName(e.target.value)} data-autofocus /></label>
        <label className="field">Joined on<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <button className="btn" disabled={busy}>Add</button>
      </form>
    </Modal>
  )
}
