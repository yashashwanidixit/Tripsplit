import {
  collection, doc, getDoc, getDocs, onSnapshot, updateDoc, orderBy, query, runTransaction, writeBatch, deleteDoc, setDoc,
  type DocumentData, type Query, type Unsubscribe,
} from 'firebase/firestore'
import { db } from '../firestore'
import type { Expense, Member, Mode, Stop, Trip } from '../types'
import { needsRebalance, orderBetween, renumber } from './order'
import { mergeExpense, type EditableExpense } from './merge'
import { paymentKey, type PaymentRecord } from './payments'
import type { Transfer } from './settle'

/**
 * Firestore keeps a write in the local cache and syncs it later when the device is offline, but the promise only
 * settles once the server confirms. Without this, a form would sit on "Saving..." until the connection returns.
 * When offline we let the write queue in the background and carry on; when online we wait for the real result.
 */
export function writeOrQueue<T>(write: Promise<T>): Promise<T | undefined> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    write.catch(() => {}) // surfaces on reconnect through the listeners; nothing useful to show now
    return Promise.resolve(undefined)
  }
  return write
}

/** Turns Firestore's internal offline wording into something a person can act on. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You are offline. This change needs a connection. Try again when you are back online.'
  if (/client is offline|unavailable/i.test(msg)) return 'Could not reach the server. Check your connection and try again.'
  if (/permission/i.test(msg)) return 'You do not have permission to do that. The trip may be closed, or an admin may have changed your access.'
  return msg
}

export class ConflictError extends Error {
  constructor() {
    super('Someone else changed this just now. Reload the latest version and try again.')
  }
}

const tripRef = (id: string) => doc(db, 'trips', id)
const sub = (tripId: string, name: string) => collection(db, 'trips', tripId, name)

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function makeCode(len = 6): string {
  const buf = new Uint32Array(len)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('')
}

/* ---------------------------- subscriptions ---------------------------- */

function listen<T>(
  q: Query<DocumentData>,
  map: (id: string, d: DocumentData) => T,
  cb: (items: T[]) => void,
  onErr: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => map(d.id, d.data()))), onErr)
}

export const watchTrip = (id: string, cb: (t: Trip | null) => void, onErr: (e: Error) => void) =>
  onSnapshot(tripRef(id), (s) => cb(s.exists() ? ({ id: s.id, ...s.data() } as Trip) : null), onErr)

export const watchMembers = (id: string, cb: (m: Member[]) => void, onErr: (e: Error) => void) =>
  listen(sub(id, 'members'), (mid, d) => ({ id: mid, ...d }) as Member, cb, onErr)

export const watchStops = (id: string, cb: (s: Stop[]) => void, onErr: (e: Error) => void) =>
  listen(query(sub(id, 'stops'), orderBy('order')), (sid, d) => ({ id: sid, ...d }) as Stop, cb, onErr)

export const watchExpenses = (id: string, cb: (e: Expense[]) => void, onErr: (e: Error) => void) =>
  listen(sub(id, 'expenses'), (eid, d) => ({ id: eid, ...d }) as Expense, cb, onErr)

export const watchPayments = (id: string, cb: (p: PaymentRecord[]) => void, onErr: (e: Error) => void) =>
  listen(sub(id, 'payments'), (pid, d) => ({ id: pid, ...d }) as PaymentRecord, cb, onErr)

export const watchMyTripIds = (uid: string, cb: (ids: string[]) => void, onErr: (e: Error) => void) =>
  listen(collection(db, 'users', uid, 'trips'), (id) => id, cb, onErr)

/* ------------------------------- trips -------------------------------- */

export interface NewTrip {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  currency: string
}

export async function createTrip(
  uid: string,
  displayName: string,
  input: NewTrip,
  photo: string | null = null,
  upi: string | null = null,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = doc(collection(db, 'trips')).id
    const code = makeCode()
    const now = Date.now()
    // The founder is on the trip from its first day, even if the trip is created after it has started.
    const founderJoined = Math.min(now, new Date(`${input.startDate}T12:00:00`).getTime())
    const batch = writeBatch(db)
    batch.set(tripRef(id), {
      ...input, status: 'open', createdBy: uid, joinCode: code, createdAt: now, closedAt: null,
    })
    batch.set(doc(db, 'trips', id, 'members', uid), {
      uid, name: displayName, role: 'admin', joinedAt: founderJoined, leftAt: null, photo, upi,
    })
    const s1 = doc(sub(id, 'stops'))
    const s2 = doc(sub(id, 'stops'))
    batch.set(s1, blankStop(input.origin, 1000, 'car'))
    batch.set(s2, blankStop(input.destination, 2000, 'car'))
    batch.set(doc(db, 'joinCodes', code), { tripId: id, tripName: input.name, createdBy: uid })
    batch.set(doc(db, 'users', uid, 'trips', id), { joinedAt: now })
    try {
      await batch.commit()
      return id
    } catch (e) {
      // a code collision makes the joinCodes create fail (it would be an update); retry
      if (attempt === 4) throw e
    }
  }
  throw new Error('Could not create trip')
}

export function blankStop(name: string, order: number, mode: Mode): Omit<Stop, 'id'> {
  return {
    name, order, arrival: '', departure: '', nights: null, notes: '', lat: null, lng: null, modeToNext: mode, rev: 1,
  }
}

export async function setTripStatus(tripId: string, status: 'open' | 'closed') {
  await runTransaction(db, async (tx) => {
    tx.update(tripRef(tripId), { status, closedAt: status === 'closed' ? Date.now() : null })
  })
}

export async function rotateJoinCode(trip: Trip, uid: string): Promise<string> {
  const code = makeCode()
  const batch = writeBatch(db)
  batch.delete(doc(db, 'joinCodes', trip.joinCode))
  batch.set(doc(db, 'joinCodes', code), { tripId: trip.id, tripName: trip.name, createdBy: uid })
  batch.update(tripRef(trip.id), { joinCode: code })
  await batch.commit()
  return code
}

/* ------------------------------- joining ------------------------------- */

export async function lookupCode(code: string): Promise<{ tripId: string; tripName: string } | null> {
  const s = await getDoc(doc(db, 'joinCodes', code.trim().toUpperCase()))
  return s.exists() ? (s.data() as { tripId: string; tripName: string }) : null
}

export async function joinTrip(
  code: string,
  tripId: string,
  uid: string,
  name: string,
  photo: string | null = null,
  upi: string | null = null,
) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'trips', tripId, 'members', uid), {
    uid, name, role: 'member', joinedAt: Date.now(), leftAt: null, joinCode: code.trim().toUpperCase(), photo, upi,
  })
  batch.set(doc(db, 'users', uid, 'trips', tripId), { joinedAt: Date.now() })
  await batch.commit()
}

export async function isAlreadyMember(tripId: string, uid: string): Promise<boolean> {
  try {
    return (await getDoc(doc(db, 'trips', tripId, 'members', uid))).exists()
  } catch {
    return false
  }
}

/* ------------------------------ payments ------------------------------- */

/** Mark a planned settlement payment as paid (or undo it). Tracking only: balances are never changed. */
export async function setPaymentDone(tripId: string, t: Transfer, uid: string, done: boolean) {
  const ref = doc(db, 'trips', tripId, 'payments', paymentKey(t))
  if (done) await writeOrQueue(setDoc(ref, { from: t.from, to: t.to, amount: t.amount, markedBy: uid, paidAt: Date.now() }))
  else await writeOrQueue(deleteDoc(ref))
}

/* ------------------------------- profile ------------------------------- */

/** Update the member record that belongs to this user in every trip they are part of. */
export async function syncMemberProfile(
  uid: string,
  patch: { name?: string; photo?: string | null; upi?: string | null },
): Promise<{ updated: number; failed: number }> {
  const trips = await getDocs(collection(db, 'users', uid, 'trips'))
  const results = await Promise.allSettled(
    trips.docs.map((t) => updateDoc(doc(db, 'trips', t.id, 'members', uid), patch)),
  )
  const failed = results.filter((r) => r.status === 'rejected').length
  return { updated: results.length - failed, failed }
}

/* ------------------------------- members ------------------------------- */

export async function addGuest(tripId: string, name: string, joinedAt = Date.now()) {
  const ref = doc(sub(tripId, 'members'))
  await writeOrQueue(setDoc(ref, { uid: null, name, role: 'member', joinedAt, leftAt: null }))
}

export const updateMember = (tripId: string, id: string, patch: Partial<Member>) =>
  runTransaction(db, async (tx) => {
    tx.update(doc(db, 'trips', tripId, 'members', id), patch as DocumentData)
  })

/* -------------------------------- stops -------------------------------- */

/** Insert a stop after `afterId` (or at the end, before nothing, if null). Never rewrites other stops. */
export async function insertStop(tripId: string, stops: Stop[], afterIndex: number, data: Partial<Stop>) {
  const prev = stops[afterIndex]?.order ?? null
  const next = stops[afterIndex + 1]?.order ?? null
  if (needsRebalance(prev, next)) await rebalance(tripId, stops)
  const fresh = needsRebalance(prev, next) ? await readStops(tripId) : stops
  const p = fresh[afterIndex]?.order ?? null
  const n = fresh[afterIndex + 1]?.order ?? null
  const ref = doc(sub(tripId, 'stops'))
  await setDoc(ref, { ...blankStop(data.name ?? 'New stop', orderBetween(p, n), 'car'), ...data, order: orderBetween(p, n), rev: 1 })
}

async function readStops(tripId: string): Promise<Stop[]> {
  const snap = await getDocs(query(sub(tripId, 'stops'), orderBy('order')))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Stop)
}

async function rebalance(tripId: string, stops: Stop[]) {
  const orders = renumber(stops)
  const batch = writeBatch(db)
  stops.forEach((s) => batch.update(doc(db, 'trips', tripId, 'stops', s.id), { order: orders[s.id] }))
  await batch.commit()
}

export async function moveStop(tripId: string, stops: Stop[], from: number, to: number) {
  if (to < 0 || to >= stops.length || from === to) return
  const rest = stops.filter((_, i) => i !== from)
  const prev = rest[to - 1]?.order ?? null
  const next = rest[to]?.order ?? null
  if (needsRebalance(prev, next)) {
    // renumber in the intended final order
    const final = [...rest.slice(0, to), stops[from], ...rest.slice(to)]
    await rebalance(tripId, final)
    return
  }
  await runTransaction(db, async (tx) => {
    tx.update(doc(db, 'trips', tripId, 'stops', stops[from].id), { order: orderBetween(prev, next) })
  })
}

/** Update a stop. `expectedRev` guards against overwriting someone else's concurrent edit. */
export async function updateStop(tripId: string, id: string, patch: Partial<Stop>, expectedRev?: number) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'trips', tripId, 'stops', id)
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('This stop was deleted by someone else.')
    const cur = snap.data() as Stop
    if (expectedRev != null && cur.rev !== expectedRev) throw new ConflictError()
    tx.update(ref, { ...patch, rev: (cur.rev ?? 0) + 1 })
  })
}

export const deleteStop = (tripId: string, id: string) => writeOrQueue(deleteDoc(doc(db, 'trips', tripId, 'stops', id)))

/* ------------------------------- expenses ------------------------------ */

export type ExpenseInput = Omit<Expense, 'id' | 'rev' | 'createdAt' | 'createdBy'>

export async function addExpense(tripId: string, uid: string, input: ExpenseInput) {
  await writeOrQueue(setDoc(doc(sub(tripId, 'expenses')), { ...input, createdBy: uid, createdAt: Date.now(), rev: 1 }))
}

/** Thrown when two people changed the same part of an expense at the same time. */
export class MergeConflictError extends Error {
  constructor(public readonly fields: string[]) {
    super(`Someone else just changed the ${fields.join(' and ')}. Reopen the expense to see their version, then apply your change again.`)
  }
}

const editable = (e: ExpenseInput | Expense): EditableExpense => ({
  title: e.title, amount: e.amount, category: e.category, date: e.date, paidBy: e.paidBy,
  splitType: e.splitType, shares: e.shares, fixed: e.fixed, overrides: e.overrides,
})

/**
 * Saves an edited expense inside a transaction.
 * If nobody else saved in between, the edit is written as is. If someone did, the two edits are
 * merged field by field: changes to different fields are all kept, and only a change to the same
 * field by both people is rejected (MergeConflictError), so no edit is silently lost.
 */
export async function updateExpense(
  tripId: string,
  id: string,
  input: ExpenseInput,
  base: Expense, // the expense as the editor first loaded it
): Promise<{ merged: boolean }> {
  return runTransaction(db, async (tx) => {
    const ref = doc(db, 'trips', tripId, 'expenses', id)
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('This expense was deleted by someone else.')
    const cur = snap.data() as Expense
    if (cur.rev === base.rev) {
      tx.update(ref, { ...input, rev: cur.rev + 1 })
      return { merged: false }
    }
    const { merged, conflicts } = mergeExpense(editable(base), editable(input), editable(cur))
    if (conflicts.length) throw new MergeConflictError(conflicts)
    tx.update(ref, { ...merged, rev: cur.rev + 1 })
    return { merged: true }
  })
}

export const deleteExpense = (tripId: string, id: string) => writeOrQueue(deleteDoc(doc(db, 'trips', tripId, 'expenses', id)))
