/**
 * "Explore a stop": places to visit and local food for a stop, from free public Wikipedia and Wikivoyage
 * APIs. No API key. Every call is time-boxed and any failure returns empty data, so the core app is never
 * affected. This is information for the user only; nothing here is used for money.
 */

export interface NearbyPlace {
  title: string
  url: string
  distanceKm: number
}

export interface Explore {
  about: string | null
  aboutUrl: string | null
  see: string[]
  eat: string[]
  nearby: NearbyPlace[]
}

const TIMEOUT_MS = 6000
const CACHE_PREFIX = 'ts-explore:v1:'
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000

const isHeading = (line: string) => /^=+\s*.+?\s*=+$/.test(line.trim())
const isTopHeading = (line: string) => /^==\s*[^=].*?[^=]\s*==$/.test(line.trim())

/**
 * Lines of one top-level section ("See", "Eat", ...) of a Wikivoyage plain-text page extract
 * (requested with exsectionformat=wiki, which writes headings as `== See ==`).
 */
export function sectionLines(extract: string, heading: string, max = 5): string[] {
  const lines = extract.split(/\r?\n/)
  const want = heading.toLowerCase()
  const start = lines.findIndex((l) => isTopHeading(l) && l.replace(/=/g, '').trim().toLowerCase() === want)
  if (start < 0) return []
  const out: string[] = []
  for (let i = start + 1; i < lines.length && out.length < max; i++) {
    const line = lines[i].trim()
    if (isTopHeading(line)) break
    if (!line || isHeading(line) || line.length < 14) continue
    out.push(line.length > 200 ? `${line.slice(0, 197).trimEnd()}...` : line)
  }
  return out
}

async function getJson<T>(url: string): Promise<T | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const empty = (): Explore => ({ about: null, aboutUrl: null, see: [], eat: [], nearby: [] })

function readCache(key: string): Explore | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const { at, data } = JSON.parse(raw) as { at: number; data: Explore }
    return Date.now() - at < CACHE_TTL_MS ? data : null
  } catch {
    return null
  }
}

function writeCache(key: string, data: Explore) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // storage full or blocked: caching is optional
  }
}

export function isEmptyExplore(x: Explore): boolean {
  return !x.about && x.see.length === 0 && x.eat.length === 0 && x.nearby.length === 0
}

export async function exploreStop(name: string, lat: number | null, lng: number | null): Promise<Explore> {
  const key = `${name.trim().toLowerCase()}|${lat?.toFixed(2) ?? ''}|${lng?.toFixed(2) ?? ''}`
  const cached = readCache(key)
  if (cached) return cached

  const title = encodeURIComponent(name.trim())
  const [summary, voyage, near] = await Promise.all([
    getJson<{ type?: string; extract?: string; content_urls?: { desktop?: { page?: string } } }>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${title}?redirect=true`,
    ),
    getJson<{ query?: { pages?: Record<string, { extract?: string }> } }>(
      `https://en.wikivoyage.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&format=json&origin=*&titles=${title}`,
    ),
    lat != null && lng != null
      ? getJson<{ query?: { geosearch?: { title: string; dist: number }[] } }>(
          `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=10000&gslimit=8&format=json&origin=*`,
        )
      : Promise.resolve(null),
  ])

  const result = empty()
  if (summary && summary.type !== 'disambiguation' && summary.extract) {
    result.about = summary.extract.length > 420 ? `${summary.extract.slice(0, 417).trimEnd()}...` : summary.extract
    result.aboutUrl = summary.content_urls?.desktop?.page ?? null
  }
  const page = voyage?.query?.pages ? Object.values(voyage.query.pages)[0] : undefined
  if (page?.extract) {
    result.see = sectionLines(page.extract, 'See')
    result.eat = sectionLines(page.extract, 'Eat')
  }
  result.nearby = (near?.query?.geosearch ?? [])
    .filter((p) => p.title.toLowerCase() !== name.trim().toLowerCase())
    .slice(0, 6)
    .map((p) => ({
      title: p.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
      distanceKm: Math.round(p.dist / 100) / 10,
    }))

  if (!isEmptyExplore(result)) writeCache(key, result)
  return result
}
