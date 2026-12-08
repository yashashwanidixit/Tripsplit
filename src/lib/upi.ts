import { toMajorString } from './money'

const UPI_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/

/** A UPI ID looks like `name@bank`. Kept in sync with validUpi() in firestore.rules. */
export function isValidUpi(value: string): boolean {
  return UPI_RE.test(value.trim())
}

const enc = (s: string) => encodeURIComponent(s).replace(/%40/g, '@')

/**
 * Builds a `upi://pay` deep link that opens the user's UPI app with payee, amount and note filled in.
 * The amount is formatted from integer paise, so no floating point is involved.
 * Returns null when the ID or amount is not valid.
 */
export function upiLink(args: { upi: string; name: string; amount: number; note: string }): string | null {
  const { upi, name, amount, note } = args
  if (!isValidUpi(upi) || !Number.isInteger(amount) || amount <= 0) return null
  return (
    'upi://pay?' +
    [
      `pa=${enc(upi.trim())}`,
      `pn=${enc(name.trim().slice(0, 60))}`,
      `am=${toMajorString(amount, 'INR')}`,
      'cu=INR',
      `tn=${enc(note.trim().slice(0, 80))}`,
    ].join('&')
  )
}
