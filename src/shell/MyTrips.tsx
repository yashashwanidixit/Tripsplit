import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Unsubscribe } from 'firebase/firestore'
import { useAuth } from '../auth'
import { watchExpenses, watchMembers, watchMyTripIds, watchTrip } from '../lib/db'
import { computeBalances } from '../lib/settle'
import type { Expense, Member, Trip } from '../types'

export interface TripSummary {
  trip: Trip
  members: Member[]
  expenses: Expense[]
  total: number // minor units, in the trip's own currency
  myBalance: number // positive when the signed-in user is owed
}

interface Ctx {
  summaries: TripSummary[]
  loading: boolean
  error: string
}

const MyTripsCtx = createContext<Ctx>({ summaries: [], loading: true, error: '' })
export const useMyTrips = () => useContext(MyTripsCtx)

type Raw = { trip?: Trip | null; members?: Member[]; expenses?: Expense[] }

/**
 * A just-created trip shows up in the user's trip list a moment before the server has finished saving it.
 * A listener opened in that gap is rejected with "permission denied" and Firestore never retries it.
 * So re-open it a few times with a short delay before giving up.
 */
function retrying<T>(
  watch: (cb: (v: T) => void, onErr: (e: Error) => void) => Unsubscribe,
  cb: (v: T) => void,
  onGiveUp: () => void,
): Unsubscribe {
  let stopped = false
  let attempt = 0
  let unsub: Unsubscribe = () => {}
  let timer: ReturnType<typeof setTimeout> | undefined
  const run = () => {
    unsub = watch(
      (v) => { attempt = 0; cb(v) },
      () => {
        unsub()
        if (stopped) return
        if (attempt >= 4) return onGiveUp()
        attempt += 1
        timer = setTimeout(run, 600 * attempt)
      },
    )
  }
  run()
  return () => { stopped = true; clearTimeout(timer); unsub() }
}

/**
 * Live summaries of every trip the user belongs to. Used by the sidebar and the home page.
 * Firestore shares identical listeners, so the trip page opening the same documents costs no extra reads.
 */
export function MyTripsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [ids, setIds] = useState<string[] | null>(null)
  const [raw, setRaw] = useState<Record<string, Raw>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    return watchMyTripIds(user.uid, setIds, (e) => setError(e.message))
  }, [user])

  const key = ids ? [...ids].sort().join(',') : null
  useEffect(() => {
    if (!ids) return
    const subs = ids.flatMap((id) => {
      const patch = (p: Raw) => setRaw((r) => ({ ...r, [id]: { ...r[id], ...p } }))
      const giveUp = () => patch({ trip: null })
      return [
        retrying(watchTrip.bind(null, id), (t: Trip | null) => patch({ trip: t }), giveUp),
        retrying(watchMembers.bind(null, id), (m: Member[]) => patch({ members: m }), giveUp),
        retrying(watchExpenses.bind(null, id), (e: Expense[]) => patch({ expenses: e }), giveUp),
      ]
    })
    return () => subs.forEach((u) => u())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const value = useMemo<Ctx>(() => {
    const uid = user?.uid
    const summaries: TripSummary[] = []
    let pending = ids === null
    for (const id of ids ?? []) {
      const r = raw[id]
      if (!r || r.trip === undefined) { pending = true; continue }
      if (r.trip === null) continue // deleted, or no access
      if (!r.members || !r.expenses) { pending = true; continue }
      const bal = computeBalances(r.members.map((m) => m.id), r.expenses)
      summaries.push({
        trip: r.trip,
        members: [...r.members].sort((a, b) => (a.role === b.role ? 0 : a.role === 'admin' ? -1 : 1) || a.joinedAt - b.joinedAt),
        expenses: r.expenses,
        total: r.expenses.reduce((s, e) => s + e.amount, 0),
        myBalance: uid ? bal[uid] ?? 0 : 0,
      })
    }
    // open trips first, then newest start date
    summaries.sort((a, b) => (a.trip.status === b.trip.status ? 0 : a.trip.status === 'open' ? -1 : 1) || b.trip.startDate.localeCompare(a.trip.startDate))
    return { summaries, loading: pending, error }
  }, [ids, raw, user, error])

  return <MyTripsCtx.Provider value={value}>{children}</MyTripsCtx.Provider>
}
