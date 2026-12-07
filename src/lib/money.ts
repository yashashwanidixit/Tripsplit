/** All money is handled as integers in minor units (paise/cents). Never floats. */

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD']

const ZERO_DECIMAL = new Set(['JPY'])

export function minorFactor(currency: string): number {
  return ZERO_DECIMAL.has(currency) ? 1 : 100
}

/** Parse user input like "2,400.50" into minor units. Returns null if invalid. */
export function parseAmount(input: string, currency: string): number | null {
  const s = input.trim().replace(/,/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  const f = minorFactor(currency)
  const [whole, frac = ''] = s.split('.')
  if (f === 1 && frac.replace(/0/g, '') !== '') return null
  const fracMinor = f === 1 ? 0 : Number(frac.padEnd(2, '0'))
  const v = Number(whole) * f + fracMinor
  return Number.isSafeInteger(v) ? v : null
}

export function toMajorString(minor: number, currency: string): string {
  const f = minorFactor(currency)
  return f === 1 ? String(minor) : (minor / f).toFixed(2)
}

export function formatMoney(minor: number, currency: string): string {
  const f = minorFactor(currency)
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: f === 1 ? 0 : 2,
      maximumFractionDigits: f === 1 ? 0 : 2,
    }).format(minor / f)
  } catch {
    return `${currency} ${(minor / f).toFixed(2)}`
  }
}
