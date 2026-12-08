import { collection, doc, getDocs, orderBy, query, writeBatch } from 'firebase/firestore'
import { db } from '../firestore'
import { createTrip } from './db'
import { addDays, today } from './dates'
import { equalSplit } from './split'
import type { Category, Mode } from '../types'

/** Creates the sample "Rajasthan Trip" from the problem statement, with a late joiner (Neha on Day 4). */
export async function createDemoTrip(uid: string, myName: string): Promise<string> {
  const start = addDays(today(), -5)
  const end = today()
  const day = (n: number) => addDays(start, n - 1)
  const noon = (d: string) => new Date(`${d}T12:00:00`).getTime()

  const tripId = await createTrip(uid, myName, {
    name: 'Rajasthan Trip (demo)', origin: 'Delhi', destination: 'Udaipur', startDate: start, endDate: end, currency: 'INR',
  })

  const batch = writeBatch(db)
  const mem = (name: string, joinedAt: number) => {
    const ref = doc(collection(db, 'trips', tripId, 'members'))
    batch.set(ref, { uid: null, name, role: 'member', joinedAt, leftAt: null })
    return ref.id
  }
  const riya = mem('Riya', noon(start))
  const karan = mem('Karan', noon(start))
  const neha = mem('Neha', noon(day(4)))
  // A clearly fake UPI ID so the "Pay via UPI" button is visible in the demo without any setup.
  batch.update(doc(db, 'trips', tripId, 'members', uid), { upi: 'tripsplit.demo@okaxis' })
  const all3 = [uid, riya, karan]
  const all4 = [uid, riya, karan, neha]

  const exp = (title: string, rupees: number, category: Category, d: string, paidBy: string, ids: string[], fixed = false) => {
    const amount = rupees * 100
    batch.set(doc(collection(db, 'trips', tripId, 'expenses')), {
      title, amount, category, date: d, paidBy, splitType: 'equal', shares: equalSplit(amount, ids, title),
      fixed, overrides: [], createdBy: uid, createdAt: Date.now(), rev: 1,
    })
  }
  exp('Jaipur hotel booking', 9000, 'stay', day(1), uid, all3, true)
  exp('Train tickets Delhi to Jaipur', 1800, 'transport', day(1), karan, all3)
  exp('Dinner at Laxmi Misthan Bhandar', 2400, 'food', day(2), riya, all3)
  exp('Amer Fort tickets', 1500, 'activities', day(2), uid, all3)
  exp('Cab Jaipur to Ajmer', 2800, 'transport', day(3), karan, all3)
  exp('Ajmer Sharif lunch', 900, 'food', day(3), riya, all3)
  exp('Scooter rental', 1200, 'transport', day(4), karan, all4)
  exp('Pushkar camel safari', 2000, 'activities', day(4), neha, all4)
  exp('Pushkar guesthouse', 6400, 'stay', day(4), uid, all4, true)
  exp('Bus Pushkar to Udaipur', 1600, 'transport', day(5), neha, all4)
  exp('Lake Pichola boat ride', 1200, 'activities', day(5), riya, all4)
  exp('Rajasthani thali dinner', 3100, 'food', day(5), karan, all4)
  exp('Udaipur souvenirs', 2750, 'shopping', day(6), uid, all4)
  exp('Farewell dinner', 4333, 'food', day(6), riya, all4)

  await batch.commit()

  // Route: replace the two default stops with the full route.
  const snap = await getDocs(query(collection(db, 'trips', tripId, 'stops'), orderBy('order')))
  const b2 = writeBatch(db)
  snap.docs.forEach((d) => b2.delete(d.ref))
  const route: [string, number, number, Mode, string, number | null][] = [
    ['Delhi', 28.6139, 77.209, 'train', 'Overnight train from Old Delhi', null],
    ['Jaipur', 26.9124, 75.7873, 'car', 'Hawa Mahal, Amer Fort, City Palace', 2],
    ['Ajmer', 26.4499, 74.6399, 'car', 'Added on Day 3', 1],
    ['Pushkar', 26.4897, 74.5511, 'bus', 'Brahma temple, camel fair ground', 1],
    ['Udaipur', 24.5854, 73.7125, 'car', 'Lake Pichola, City Palace', 2],
  ]
  route.forEach(([name, lat, lng, mode, notes, nights], i) => {
    b2.set(doc(collection(db, 'trips', tripId, 'stops')), {
      name, order: (i + 1) * 1000, lat, lng, modeToNext: mode, notes, nights, arrival: '', departure: '', rev: 1,
    })
  })
  await b2.commit()
  return tripId
}
