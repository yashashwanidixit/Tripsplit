export type Role = 'admin' | 'member'
export type TripStatus = 'open' | 'closed'
export type Mode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk'
export type Category = 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other'
export type SplitType = 'equal' | 'exact'

export interface Trip {
  id: string
  name: string
  origin: string
  destination: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  currency: string // ISO 4217
  status: TripStatus
  createdBy: string
  joinCode: string
  createdAt: number
  closedAt?: number | null
}

export interface Member {
  id: string // = auth uid for signed-in members, random id for guests
  uid: string | null
  name: string
  role: Role
  joinedAt: number // ms
  leftAt: number | null // ms
  joinCode?: string // proof used when joining; checked by security rules
  photo?: string | null // small JPEG data URL, set from the user's profile
  upi?: string | null // UPI ID (name@bank) others can pay, set from the user's profile
}

export interface Stop {
  id: string
  name: string
  order: number // fractional index
  arrival: string // datetime-local string or ''
  departure: string
  nights: number | null
  notes: string
  lat: number | null
  lng: number | null
  modeToNext: Mode // mode of the journey from this stop to the next one
  rev: number
}

export interface Expense {
  id: string
  title: string
  amount: number // minor units (e.g. paise)
  category: Category
  date: string // YYYY-MM-DD
  paidBy: string // member id
  splitType: SplitType
  shares: Record<string, number> // member id -> minor units, always sums to amount
  fixed: boolean // pre-planned / fixed cost
  overrides: string[] // members included although outside their active window
  createdBy: string
  createdAt: number
  rev: number
}
