// Security-rules tests. Run with: npm run test:rules (starts the Firestore emulator).
import { afterAll, beforeAll, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { readFileSync } from 'node:fs'

let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'tripsplit-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(() => env.cleanup())

const T = 'trip1'
const exp = (uid: string, over = {}) => ({ title: 'x', amount: 100, category: 'food', date: '2025-01-01', paidBy: uid, splitType: 'equal', shares: { [uid]: 100 }, fixed: false, overrides: [], createdBy: uid, createdAt: 1, rev: 1, ...over })

async function createTrip(db: ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>, uid: string, id = T, code = 'ABC123') {
  const b = writeBatch(db)
  b.set(doc(db, 'trips', id), { name: 'n', status: 'open', createdBy: uid, joinCode: code })
  b.set(doc(db, 'trips', id, 'members', uid), { uid, name: 'A', role: 'admin', joinedAt: Date.now(), leftAt: null })
  b.set(doc(collection(db, 'trips', id, 'stops')), { name: 'S', order: 1 })
  b.set(doc(db, 'joinCodes', code), { tripId: id, tripName: 'n', createdBy: uid })
  b.set(doc(db, 'users', uid, 'trips', id), { joinedAt: 1 })
  await b.commit()
}

describe('firestore rules', () => {
  it('founder creates a trip and becomes admin; outsiders cannot read it', async () => {
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(createTrip(a, 'alice'))
    await assertSucceeds(getDoc(doc(a, 'trips', T)))
    const o = env.authenticatedContext('mallory').firestore()
    await assertFails(getDoc(doc(o, 'trips', T)))
    await assertFails(getDoc(doc(o, 'trips', T, 'members', 'alice')))
  })

  it('a stranger cannot make themselves admin of an existing trip', async () => {
    const m = env.authenticatedContext('mallory').firestore()
    await assertFails(setDoc(doc(m, 'trips', T, 'members', 'mallory'), { uid: 'mallory', name: 'M', role: 'admin', joinedAt: Date.now(), leftAt: null }))
    await assertFails(createTrip(m, 'mallory', T, 'ZZZ999'))
  })

  it('join needs a valid code, a member role, and a fresh join time', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const ref = doc(b, 'trips', T, 'members', 'bob')
    const base = { uid: 'bob', name: 'B', role: 'member', joinedAt: Date.now(), leftAt: null }
    await assertFails(setDoc(ref, { ...base, joinCode: 'WRONG1' }))
    await assertFails(setDoc(ref, { ...base, joinCode: 'ABC123', role: 'admin' }))
    await assertFails(setDoc(ref, { ...base, joinCode: 'ABC123', joinedAt: 5 }))
    await assertSucceeds(getDoc(doc(b, 'joinCodes', 'ABC123')))
    await assertSucceeds(setDoc(ref, { ...base, joinCode: 'ABC123' }))
  })

  it('members can add/edit expenses but cannot touch trip settings or other members', async () => {
    const b = env.authenticatedContext('bob').firestore()
    await assertSucceeds(setDoc(doc(collection(b, 'trips', T, 'expenses')), exp('bob')))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'expenses')), exp('bob', { amount: 0 })))
    await assertFails(setDoc(doc(collection(b, 'trips', T, 'expenses')), exp('alice')))
    await assertFails(updateDoc(doc(b, 'trips', T), { status: 'closed' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'alice'), { leftAt: 1 }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { role: 'admin' }))
    // profile rename: own name only, non-empty, and nothing else in the same write
    await assertSucceeds(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { name: 'Bobby' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { name: '' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { name: 'x'.repeat(61) }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { name: 'Bobby', role: 'admin' }))
    await assertFails(updateDoc(doc(b, 'trips', T, 'members', 'alice'), { name: 'Hacked' }))
    await assertSucceeds(updateDoc(doc(b, 'trips', T, 'members', 'bob'), { leftAt: Date.now() }))
  })

  it('admin can add guests, close the trip, and a closed trip rejects writes', async () => {
    const a = env.authenticatedContext('alice').firestore()
    await assertSucceeds(setDoc(doc(collection(a, 'trips', T, 'members')), { uid: null, name: 'G', role: 'member', joinedAt: 1, leftAt: null }))
    await assertSucceeds(updateDoc(doc(a, 'trips', T), { status: 'closed' }))
    await assertFails(setDoc(doc(collection(a, 'trips', T, 'expenses')), exp('alice')))
    await assertSucceeds(updateDoc(doc(a, 'trips', T), { status: 'open' }))
  })

  it('join codes cannot be listed, and users only access their own trip list', async () => {
    const b = env.authenticatedContext('bob').firestore()
    const { getDocs } = await import('firebase/firestore')
    await assertFails(getDocs(collection(b, 'joinCodes')))
    await assertFails(getDoc(doc(b, 'users', 'alice', 'trips', T)))
    await assertSucceeds(getDoc(doc(b, 'users', 'bob', 'trips', T)))
    const anon = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'joinCodes', 'ABC123')))
  })
})
