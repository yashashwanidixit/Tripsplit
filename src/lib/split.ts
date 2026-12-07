/** Deterministic split helpers. Shares always sum exactly to the total. */

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Equal split of `total` minor units among `ids`.
 * Each person gets floor(total/n); the leftover units (total mod n) go one each to
 * different people. Who gets them rotates by a hash of `seed`, so the extra unit
 * is not always given to the same person across many expenses.
 */
export function equalSplit(total: number, ids: string[], seed = ''): Record<string, number> {
  if (!Number.isInteger(total) || total < 0) throw new Error('Total must be a non-negative integer')
  const sorted = [...new Set(ids)].sort()
  const n = sorted.length
  if (n === 0) throw new Error('Select at least one person')
  const base = Math.floor(total / n)
  const rem = total - base * n
  const start = hash(seed) % n
  const out: Record<string, number> = {}
  sorted.forEach((id) => (out[id] = base))
  for (let k = 0; k < rem; k++) out[sorted[(start + k) % n]] += 1
  return out
}

/** Validate exact amounts: must be non-negative integers summing to total. */
export function validateExact(total: number, shares: Record<string, number>): string | null {
  const vals = Object.values(shares)
  if (vals.length === 0) return 'Select at least one person'
  if (vals.some((v) => !Number.isInteger(v) || v < 0)) return 'Amounts must be valid and not negative'
  const sum = vals.reduce((a, b) => a + b, 0)
  if (sum !== total) return `Amounts add up to ${sum}, expected ${total}`
  return null
}
