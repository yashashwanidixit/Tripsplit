import type { Expense } from '../types'

/** The fields a person can edit in the expense form. */
export type EditableExpense = Pick<
  Expense,
  'title' | 'amount' | 'category' | 'date' | 'paidBy' | 'splitType' | 'shares' | 'fixed' | 'overrides'
>

/**
 * Fields are merged in groups. The amount, split type, shares and overrides depend on each other
 * (the shares must add up to the amount), so they change together or not at all.
 */
const GROUPS: { label: string; keys: (keyof EditableExpense)[] }[] = [
  { label: 'title', keys: ['title'] },
  { label: 'category', keys: ['category'] },
  { label: 'date', keys: ['date'] },
  { label: 'payer', keys: ['paidBy'] },
  { label: 'fixed cost flag', keys: ['fixed'] },
  { label: 'amount and split', keys: ['amount', 'splitType', 'shares', 'overrides'] },
]

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(v)
}

const pick = (e: EditableExpense, keys: (keyof EditableExpense)[]) => keys.map((k) => (k === 'overrides' ? [...(e[k] as string[])].sort() : e[k]))
const same = (a: EditableExpense, b: EditableExpense, keys: (keyof EditableExpense)[]) => stable(pick(a, keys)) === stable(pick(b, keys))

export interface MergeResult {
  merged: EditableExpense
  /** Names of the field groups that both people changed to different values. */
  conflicts: string[]
}

/**
 * Three-way merge of two simultaneous edits of one expense.
 *   base   = the expense as the editor first loaded it
 *   mine   = what the editor wants to save
 *   theirs = the latest version in the database
 * A group changed by only one side is taken from that side. A group changed by both to different
 * values is reported as a conflict and the editor must resolve it by hand.
 */
export function mergeExpense(base: EditableExpense, mine: EditableExpense, theirs: EditableExpense): MergeResult {
  const merged: EditableExpense = { ...theirs }
  const conflicts: string[] = []
  for (const g of GROUPS) {
    const iChanged = !same(base, mine, g.keys)
    const theyChanged = !same(base, theirs, g.keys)
    if (iChanged && theyChanged && !same(mine, theirs, g.keys)) {
      conflicts.push(g.label)
      continue
    }
    if (iChanged) for (const k of g.keys) (merged as unknown as Record<string, unknown>)[k] = mine[k]
  }
  return { merged, conflicts }
}
