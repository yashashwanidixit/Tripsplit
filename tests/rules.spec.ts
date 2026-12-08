// Security-rules tests. Run with: npm run test:rules (starts the Firestore emulator).
import { afterAll, beforeAll, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { readFileSync } from 'node:fs'

let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'tripsplit-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(() => env.cleanup())

type Db = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>
const T = 'trip1'
const JPEG = 'data:image/jpeg;base64,' + 'A'.repeat(500)

// ---- valid documents (every write below must satisfy the shape rules) ----
const trip = (uid: string, code = 'ABC123', over = {}) => ({
  name: 'Trip', origin: 'Delhi', destination: 'Goa', startDate: '2025-01-01', endDate: '2025-01-05', currency: 'INR',
  status: 'open', createdBy: uid, joinCode: code, createdAt: 1, closedAt: null, ...over,
})
const member = (uid: string | null, over = {}) => ({ uid, name: 'Name', role: 'member', joinedAt: Date.now(), leftAt: null, ...over })
const stop = (over = {}) => ({ name: 'Stop', order: 1000, arrival: '', departure: '', nights: null, notes: '', lat: null, lng: null, modeToNext: 'car', rev: 1, ...over })
const exp = (uid: string, over = {}) => ({
  title: 'Dinner', amount: 100, category: 'food', date: '2025-01-01', paidBy: uid, splitType: 'equal',
  shares: { [uid]: 100 }, fixed: false, overrides: [], createdBy: uid, createdAt: 1, rev: 1, ...over,
})

async function createTrip(db: Db, uid: string, id = T, code = 'ABC123', photo: string | null = null, tripOver = {}) {
  const b = writeBatch(db)
  b.set(doc(db, 'trips', id), trip(uid, code, tripOver))
  b.set(doc(db, 'trips', id, 'members', uid), member(uid, { name: 'A', role: 'admin', photo }))
  b.set(doc(collection(db, 'trips', id, 'stops')), stop())
  b.set(doc(db, 'joinCodes', code), { tripId: id, tripName: 'n', createdBy: uid })
  b.set(doc(db, 'users', uid, 'trips', id), { joinedAt: 1 })
  await b.commit()
}

describe('trips and membership', () => {
  it('founder creates a trip and becomes admin; outsiders cannot read it', async () => {
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(createTrip(a, 'alice'))
    await assertSucceeds(getDoc(doc(a, 'trips', T)))
    const o = env.authenticatedContext('mallory').firestore()
    await assertFails(getDoc(doc(o, 'trips', T)))
    await assertFails(getDoc(doc(o, 'trips', T, 'members', 'alice')))
    await assertFails(getDocs(collection(o, 'trips', T, 'expenses')))
  })

  it('a stranger cannot make themselves admin of an existing trip', async () => {
    const m = env.authenticatedContext('mallory').firestore()
    await assertFails(setDoc(doc(m, 'trips', T, 'members', 'mallory'), member('mallory', { role: 'admin' })))
    await assertFails(createTrip(m, 'mallory', T, 'ZZZ999'))
  })

  it('join needs a valid code, a member role, and a fresh join time', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const ref = doc(b, 'trips', T, 'members', 'bob')
    const base = member('bob', { name: 'B' })
    await assertFails(setDoc(ref, { ...base, joinCode: 'WRONG1' }))
    await assertFails(setDoc(ref, { ...base, joinCode: 'ABC123', role: 'admin' }))
    await assertFails(setDoc(ref, { ...base, joinCode: 'ABC123', joinedAt: 5 }))
    await assertSucceeds(getDoc(doc(b, 'joinCodes', 'ABC123')))
    await assertSucceeds(setDoc(ref, { ...base, joinCode: 'ABC123' }))
  })

  it('join and trip creation accept only a valid photo and UPI ID', async () => {
    const c = env.authenticatedContext('carol').firestore()
    const ref = doc(c, 'trips', T, 'members', 'carol')
    const base = member('carol', { name: 'C', joinCode: 'ABC123' })
    await assertFails(setDoc(ref, { ...base, photo: 'https://evil.example/x.png' }))
    await assertFails(setDoc(ref, { ...base, upi: 'not a upi id' }))
    await assertSucceeds(setDoc(ref, { ...base, photo: JPEG, upi: 'carol@okaxis' }))
    const d = env.authenticatedContext('dave').firestore()
    await assertFails(createTrip(d, 'dave', 'trip2', 'DDD444', 'data:text/html;base64,AAAA'))
    await assertSucceeds(createTrip(d, 'dave', 'trip3', 'EEE555', JPEG))
  })

  it('trip documents are shape-checked on creation and update', async () => {
    const e = env.authenticatedContext('erin').firestore()
    await assertFails(createTrip(e, 'erin', 'bad1', 'BAD111', null, { name: '' }))
    await assertFails(createTrip(e, 'erin', 'bad2', 'BAD222', null, { name: 'x'.repeat(81) }))
    await assertFails(createTrip(e, 'erin', 'bad3', 'BAD333', null, { currency: 'ZZZ' }))
    await assertFails(createTrip(e, 'erin', 'bad4', 'BAD444', null, { startDate: '05/01/2025' }))
    await assertFails(createTrip(e, 'erin', 'bad5', 'BAD555', null, { startDate: '2025-02-01', endDate: '2025-01-01' }))
    await assertFails(createTrip(e, 'erin', 'bad6', 'BAD666', null, { status: 'closed' }))
    await assertSucceeds(createTrip(e, 'erin', 'good1', 'GOOD11'))
    await assertFails(updateDoc(doc(e, 'trips', 'good1'), { currency: 'ZZZ' }))
    await assertFails(updateDoc(doc(e, 'trips', 'good1'), { createdBy: 'someone-else' }))
  })

  it('members cannot touch trip settings or other members; admins can', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertFails(updateDoc(doc(b, 'trips', T), { status: 'closed' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'alice'), { leftAt: 1 }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { role: 'admin' }))
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(collection(a, 'trips', T, 'members')), member(null, { name: 'G', joinedAt: 1 })))
    await assertFails(setDoc(doc(collection(a, 'trips', T, 'members')), member(null, { name: '' })))
    await assertSucceeds(updateDoc(doc(a, 'trips', T), { status: 'closed' }))
    await assertFails(setDoc(doc(collection(a, 'trips', T, 'expenses')), exp('alice')))
    await assertSucceeds(updateDoc(doc(a, 'trips', T), { status: 'open' }))
  })
})

describe('profile fields on a member record', () => {
  it('own name, photo, UPI and leftAt only; everything validated', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const me = doc(b, 'trips', T, 'members', 'bob')
    await assertSucceeds(updateDoc(me, { name: 'Bobby' }))
    await assertFails(updateDoc(me, { name: '' }))
    await assertFails(updateDoc(me, { name: 'x'.repeat(61) }))
    await assertFails(updateDoc(me, { name: 'Bobby', role: 'admin' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'alice'), { name: 'Hacked' }))

    await assertSucceeds(updateDoc(me, { photo: JPEG }))
    await assertSucceeds(updateDoc(me, { photo: null }))
    await assertFails(updateDoc(me, { photo: 'https://evil.example/x.png' }))
    await assertFails(updateDoc(me, { photo: 'data:text/html;base64,AAAA' }))
    await assertFails(updateDoc(me, { photo: 'data:image/jpeg;base64,' + 'A'.repeat(31000) }))
    await assertFails(updateDoc(me, { photo: 12345 }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'alice'), { photo: JPEG }))

    await assertSucceeds(updateDoc(me, { upi: 'bob.k@okaxis' }))
    await assertSucceeds(updateDoc(me, { upi: null }))
    await assertFails(updateDoc(me, { upi: 'bob' }))
    await assertFails(updateDoc(me, { upi: 'a@b@c' }))
    await assertFails(updateDoc(me, { upi: '<script>@x' }))
    await assertSucceeds(updateDoc(me, { leftAt: Date.now() }))
  })
})

describe('stops', () => {
  it('members can add and edit valid stops; malformed stops are rejected', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ name: 'Ajmer', order: 1500 })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ name: '' })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ name: 'x'.repeat(81) })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ modeToNext: 'teleport' })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ notes: 'n'.repeat(501) })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ nights: -1 })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ nights: 9999 })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'stops')), stop({ order: 'first' })))
    const o = env.authenticatedContext('mallory').firestore()
    await assertFails(setDoc(doc(collection(o, 'trips', T, 'stops')), stop()))
  })

  it('a stop can be updated and deleted by members while the trip is open', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const ref = doc(collection(b, 'trips', T, 'stops'))
    await setDoc(ref, stop({ name: 'Temp' }))
    await assertSucceeds(updateDoc(ref, { modeToNext: 'train' }))
    await assertFails(updateDoc(ref, { modeToNext: 'rocket' }))
    await assertSucceeds(deleteDoc(ref))
  })
})

describe('expenses', () => {
  it('members can add valid expenses for themselves; invalid ones are rejected', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const col = () => doc(collection(b, 'trips', T, 'expenses'))
    await assertSucceeds(setDoc(col(), exp('bob')))
    await assertFails(setDoc(col(), exp('alice'))) // createdBy must be me
    await assertFails(setDoc(col(), exp('bob', { amount: 0 })))
    await assertFails(setDoc(col(), exp('bob', { amount: -5 })))
    await assertFails(setDoc(col(), exp('bob', { amount: 10.5 })))
    await assertFails(setDoc(col(), exp('bob', { amount: 2_000_000_000_000 })))
    await assertFails(setDoc(col(), exp('bob', { title: '' })))
    await assertFails(setDoc(col(), exp('bob', { title: 'x'.repeat(121) })))
    await assertFails(setDoc(col(), exp('bob', { category: 'gambling' })))
    await assertFails(setDoc(col(), exp('bob', { date: 'yesterday' })))
    await assertFails(setDoc(col(), exp('bob', { splitType: 'percent' })))
    await assertFails(setDoc(col(), exp('bob', { shares: {} })))
    await assertFails(setDoc(col(), exp('bob', { shares: 'all' })))
    await assertFails(setDoc(col(), exp('bob', { fixed: 'yes' })))
    await assertFails(setDoc(col(), exp('bob', { paidBy: 'ghost' }))) // payer must be a member
  })

  it('edits keep the original author and stay valid; deletion is for the author or an admin', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const ref = doc(collection(b, 'trips', T, 'expenses'))
    await setDoc(ref, exp('bob', { title: 'Mine' }))
    await assertSucceeds(updateDoc(ref, { title: 'Renamed', rev: 2 }))
    await assertFails(updateDoc(ref, { amount: 0 }))
    await assertFails(updateDoc(ref, { createdBy: 'alice' }))
    await assertFails(updateDoc(ref, { category: 'nonsense' }))

    const c = env.authenticatedContext('carol').firestore() // joined earlier in this suite
    await assertFails(deleteDoc(doc(c, 'trips', T, 'expenses', ref.id))) // not the author, not admin
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(deleteDoc(doc(a, 'trips', T, 'expenses', ref.id))) // admin
  })

  it('outsiders cannot write expenses at all', async () => {
    const o = env.authenticatedContext('mallory').firestore()
    await assertFails(setDoc(doc(collection(o, 'trips', T, 'expenses')), exp('mallory')))
  })
})

describe('settlement payments', () => {
  const pay = (uid: string, over = {}) => ({ from: 'bob', to: 'alice', amount: 500, markedBy: uid, paidAt: 1, ...over })

  it('members can mark and unmark payments, with a valid shape', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const ref = doc(b, 'trips', T, 'payments', 'bob__alice__500')
    await assertSucceeds(setDoc(ref, pay('bob')))
    await assertSucceeds(getDoc(ref))
    await assertFails(setDoc(doc(b, 'trips', T, 'payments', 'x'), pay('alice'))) // markedBy must be me
    await assertFails(setDoc(doc(b, 'trips', T, 'payments', 'y'), pay('bob', { amount: 0 })))
    await assertFails(setDoc(doc(b, 'trips', T, 'payments', 'z'), pay('bob', { extra: true })))
    await assertSucceeds(deleteDoc(ref))
  })

  it('outsiders can neither read nor write payments', async () => {
    const o = env.authenticatedContext('mallory').firestore()
    await assertFails(setDoc(doc(o, 'trips', T, 'payments', 'p'), pay('mallory')))
    await assertFails(getDocs(collection(o, 'trips', T, 'payments')))
  })
})

describe('user documents and join codes', () => {
  it('users can read and write only their own profile document, with a valid photo and UPI ID', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(b, 'users', 'bob'), { photo: JPEG }))
    await assertSucceeds(setDoc(doc(b, 'users', 'bob'), { photo: JPEG, upi: 'bob@ybl' }))
    await assertSucceeds(getDoc(doc(b, 'users', 'bob')))
    await assertSucceeds(setDoc(doc(b, 'users', 'bob'), { photo: null }))
    await assertFails(setDoc(doc(b, 'users', 'bob'), { photo: 'not-a-data-url' }))
    await assertFails(setDoc(doc(b, 'users', 'bob'), { upi: 'nope' }))
    await assertFails(setDoc(doc(b, 'users', 'bob'), { photo: JPEG, admin: true }))
    await assertFails(setDoc(doc(b, 'users', 'alice'), { photo: JPEG }))
    await assertFails(getDoc(doc(b, 'users', 'alice')))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'users', 'bob')))
  })

  it('join codes cannot be listed, and users only access their own trip list', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertFails(getDocs(collection(b, 'joinCodes')))
    await assertFails(getDoc(doc(b, 'users', 'alice', 'trips', T)))
    await assertSucceeds(getDoc(doc(b, 'users', 'bob', 'trips', T)))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'joinCodes', 'ABC123')))
  })

  it('only an admin can create or delete a join code for their trip', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertFails(setDoc(doc(b, 'joinCodes', 'NEW123'), { tripId: T, tripName: 'n', createdBy: 'bob' }))
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(a, 'joinCodes', 'NEW123'), { tripId: T, tripName: 'n', createdBy: 'alice' }))
    await assertFails(deleteDoc(doc(b, 'joinCodes', 'NEW123')))
    await assertSucceeds(deleteDoc(doc(a, 'joinCodes', 'NEW123')))
  })
})
