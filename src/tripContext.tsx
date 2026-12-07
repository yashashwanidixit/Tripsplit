import { createContext, useContext } from 'react'
import type { Expense, Member, Stop, Trip } from './types'
import { formatMoney } from './lib/money'

export interface TripData {
  trip: Trip
  members: Member[]
  stops: Stop[]
  expenses: Expense[]
  me: Member
  isAdmin: boolean
  uid: string
  editable: boolean // trip is open
  nameOf: (id: string) => string
  fmt: (minor: number) => string
}

export const TripCtx = createContext<TripData>(null as never)
export const useTrip = () => useContext(TripCtx)

export function buildNameOf(members: Member[]) {
  const map = new Map(members.map((m) => [m.id, m.name]))
  return (id: string) => map.get(id) ?? 'Unknown'
}

export const makeFmt = (currency: string) => (minor: number) => formatMoney(minor, currency)
