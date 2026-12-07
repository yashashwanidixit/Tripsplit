/** Fractional ordering so inserts/moves touch one document and never clash between editors. */

const MIN_GAP = 1e-6

export function orderBetween(prev: number | null, next: number | null): number {
  if (prev == null && next == null) return 1000
  if (prev == null) return (next as number) - 1000
  if (next == null) return prev + 1000
  return (prev + next) / 2
}

/** True if neighbours are too close for another midpoint; caller should renumber. */
export function needsRebalance(prev: number | null, next: number | null): boolean {
  return prev != null && next != null && next - prev < MIN_GAP
}

export function renumber<T extends { id: string }>(items: T[]): Record<string, number> {
  const out: Record<string, number> = {}
  items.forEach((it, i) => (out[it.id] = (i + 1) * 1000))
  return out
}
