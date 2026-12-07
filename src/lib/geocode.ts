/** Free OpenStreetMap Nominatim geocoding. Optional: every failure returns null and the app keeps working. */
export async function geocode(place: string): Promise<{ lat: number; lng: number } | null> {
  if (!place.trim()) return null
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(place)}`,
      { signal: ctrl.signal, headers: { Accept: 'application/json' } },
    )
    clearTimeout(t)
    if (!res.ok) return null
    const data = (await res.json()) as { lat: string; lon: string }[]
    if (!data[0]) return null
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) }
  } catch {
    return null
  }
}

/** Great-circle distance in km. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

/** Rough travel-time estimate from straight-line distance, with a road/route detour factor. */
const SPEED: Record<string, { kmh: number; detour: number }> = {
  car: { kmh: 50, detour: 1.3 },
  bus: { kmh: 40, detour: 1.3 },
  train: { kmh: 55, detour: 1.25 },
  flight: { kmh: 700, detour: 1.05 },
  bike: { kmh: 40, detour: 1.3 },
  walk: { kmh: 5, detour: 1.25 },
}

export function estimateTravel(km: number, mode: string): { km: number; hours: number } {
  const s = SPEED[mode] ?? SPEED.car
  const road = km * s.detour
  return { km: Math.round(road), hours: road / s.kmh + (mode === 'flight' ? 2.5 : 0) }
}

export function fmtHours(h: number): string {
  const total = Math.round(h * 60)
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return hh ? `${hh}h ${mm ? mm + 'm' : ''}`.trim() : `${mm}m`
}
