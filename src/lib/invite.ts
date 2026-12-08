/** The link people open to join a trip. One place builds it, so the QR code, copy button and WhatsApp share always agree. */
export function inviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/join/${encodeURIComponent(code.trim().toUpperCase())}`
}

export function inviteMessage(tripName: string, url: string, code: string): string {
  return `Join our trip "${tripName}" on Trip Split: ${url} (code ${code})`
}

/** Join codes use an alphabet without look-alike characters (no 0/O, 1/I). Used to reject typos early. */
export function looksLikeJoinCode(value: string): boolean {
  return /^[A-HJ-NP-Z2-9]{4,12}$/.test(value.trim().toUpperCase())
}
