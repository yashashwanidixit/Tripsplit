import type { Member } from '../types'
import { toDay } from './dates'

/**
 * Late-joiner / early-leaver rule (day granularity).
 *
 * A member is eligible for an expense dated D when:
 *   - they joined on or before D (people who joined on/before the trip's first day count
 *     as present from the start, so pre-trip bookings include them), and
 *   - they have not left, or left on or after D (the day they leave still counts).
 */
export function isEligible(m: Member, expenseDay: string, tripStart: string): boolean {
  const joinDay = toDay(m.joinedAt)
  const effectiveJoin = joinDay <= tripStart ? '0000-00-00' : joinDay
  if (expenseDay < effectiveJoin) return false
  if (m.leftAt != null && expenseDay > toDay(m.leftAt)) return false
  return true
}

export function eligibleIds(members: Member[], expenseDay: string, tripStart: string): string[] {
  return members.filter((m) => isEligible(m, expenseDay, tripStart)).map((m) => m.id)
}
