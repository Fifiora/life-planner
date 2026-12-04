/** Web-Mercator maths for the little travel map, plus a place lookup. No map library: tiles are plain images. */
export const TILE = 256
export const MIN_ZOOM = 2
export const MAX_ZOOM = 14

export interface LatLng { lat: number; lng: number }

const clampLat = (lat: number) => Math.max(-85.0511, Math.min(85.0511, lat))

/** Pixel position of a point on the whole-world map at this zoom. */
export function project({ lat, lng }: LatLng, zoom: number): { x: number; y: number } {
  const scale = TILE * 2 ** zoom
  const s = Math.sin((clampLat(lat) * Math.PI) / 180)
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale }
}

export function unproject(x: number, y: number, zoom: number): LatLng {
  const scale = TILE * 2 ** zoom
  const n = Math.PI - (2 * Math.PI * y) / scale
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng: (x / scale) * 360 - 180 }
}

/** The centre and zoom that show every point with a little room round them. */
export function fitView(points: LatLng[], width: number, height: number): { center: LatLng; zoom: number } {
  if (points.length === 0) return { center: { lat: 39, lng: -98 }, zoom: 3 }
  if (points.length === 1) return { center: points[0], zoom: 8 }
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  const box = { minLat: Math.min(...lats), maxLat: Math.max(...lats), minLng: Math.min(...lngs), maxLng: Math.max(...lngs) }
  const center = { lat: (box.minLat + box.maxLat) / 2, lng: (box.minLng + box.maxLng) / 2 }
  const pad = 0.8
  for (let z = MAX_ZOOM; z >= MIN_ZOOM; z--) {
    const a = project({ lat: box.maxLat, lng: box.minLng }, z)
    const b = project({ lat: box.minLat, lng: box.maxLng }, z)
    if (Math.abs(b.x - a.x) <= width * pad && Math.abs(b.y - a.y) <= height * pad) return { center, zoom: z }
  }
  return { center, zoom: MIN_ZOOM }
}

/** A curved line between two screen points (the curve bows upward, like a flight path). */
export function arcPath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${mx.toFixed(1)} ${(my - len * 0.2).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export interface Found extends LatLng { label: string; full: string }

/** Nominatim asks for at most one request a second, so every lookup waits its turn in one shared queue. */
export const geoConfig = { gapMs: 1100 }
let lastCall = 0
let chain: Promise<unknown> = Promise.resolve()
export function resetThrottle() { lastCall = 0; chain = Promise.resolve() }
export function throttled<T>(fn: () => Promise<T>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), now: () => number = Date.now): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastCall + geoConfig.gapMs - now()
    if (wait > 0) await sleep(wait)
    lastCall = now()
    return fn()
  })
  chain = run.catch(() => undefined)
  return run
}

/** Look places up on OpenStreetMap's Nominatim. Only called when the person presses Search / Find on map. */
export async function findPlaces(query: string, limit = 5, fetcher: typeof fetch = fetch, near?: LatLng | null): Promise<Found[]> {
  const q = query.trim()
  if (!q) return []
  // A box about 8 degrees round the starting point nudges nearby matches first, without hiding places abroad.
  const bias = near ? `&viewbox=${near.lng - 8},${near.lat + 8},${near.lng + 8},${near.lat - 8}&bounded=0` : ''
  // One stuck request would hold up the whole queue, so give up after 10 seconds.
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(10_000) : undefined
  let res: Response
  try {
    res = await throttled(() => fetcher(`https://nominatim.openstreetmap.org/search?format=json&limit=${limit}&q=${encodeURIComponent(q)}${bias}`, { headers: { Accept: 'application/json' }, signal }))
  } catch {
    throw new Error('The map lookup is not available right now')
  }
  if (!res.ok) throw new Error('The map lookup is not available right now')
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[]
  const out: Found[] = []
  for (const r of rows) {
    const lat = Number(r.lat)
    const lng = Number(r.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    out.push({ lat, lng, label: r.display_name.split(',').slice(0, 2).join(',').trim(), full: r.display_name })
  }
  return out
}

export async function findPlace(query: string, fetcher: typeof fetch = fetch): Promise<Found | null> {
  return (await findPlaces(query, 1, fetcher))[0] ?? null
}

/**
 * Google Places (New) text search, used only when a Google key has been saved in Settings. The key lives in the household
 * settings (never in the code) and should be restricted to this site's address in Google Cloud.
 */
export async function googleSearch(query: string, key: string, near?: LatLng | null, fetcher: typeof fetch = fetch, limit = 5): Promise<Found[]> {
  const q = query.trim()
  if (!q) return []
  const body: Record<string, unknown> = { textQuery: q, maxResultCount: limit }
  if (near) body.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50000 } }
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(10_000) : undefined
  let res: Response
  try {
    res = await fetcher('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location' },
      body: JSON.stringify(body),
      signal,
    })
  } catch {
    throw new Error('Google search could not be reached.')
  }
  if (!res.ok) throw new Error('Google search did not accept the key. Check it in Settings.')
  const data = (await res.json()) as { places?: { displayName?: { text?: string }; formattedAddress?: string; location?: { latitude?: number; longitude?: number } }[] }
  const out: Found[] = []
  for (const p of data.places ?? []) {
    const lat = p.location?.latitude
    const lng = p.location?.longitude
    if (typeof lat !== 'number' || typeof lng !== 'number') continue
    const name = p.displayName?.text ?? ''
    const address = p.formattedAddress ?? ''
    out.push({ lat, lng, label: name || address.split(',')[0], full: name && address ? `${name}, ${address}` : name || address })
  }
  return out
}

/**
 * Photon (komoot's free geocoder over OpenStreetMap data, no key): it tolerates typos and is built for search-as-you-type.
 * The public server asks users to be fair, so lookups share the one-per-second queue.
 */
export async function photonSearch(query: string, near?: LatLng | null, fetcher: typeof fetch = fetch, limit = 5): Promise<Found[]> {
  const q = query.trim()
  if (!q) return []
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : ''
  const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(10_000) : undefined
  const res = await throttled(() => fetcher(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en${bias}`, { headers: { Accept: 'application/json' }, signal }))
  if (!res.ok) throw new Error('Photon search is not available right now')
  const data = (await res.json()) as { features?: { geometry?: { coordinates?: number[] }; properties?: Record<string, string | undefined> }[] }
  const out: Found[] = []
  for (const f of data.features ?? []) {
    const [lng, lat] = f.geometry?.coordinates ?? []
    if (typeof lat !== 'number' || typeof lng !== 'number') continue
    const p = f.properties ?? {}
    const street = [p.housenumber, p.street].filter(Boolean).join(' ')
    const name = p.name || street || p.city || p.county || p.state || ''
    const near1 = p.city || p.county || p.state
    const label = [name, near1 && near1 !== name ? near1 : null].filter(Boolean).join(', ')
    const full = [...new Set([p.name, street, p.city, p.county, p.state, p.country].filter(Boolean) as string[])].join(', ')
    out.push({ lat, lng, label: label || full, full: full || label })
  }
  return out
}

/** A town name for a spot (Photon reverse lookup), or null when it cannot be had. Never throws: a plain label is fine without it. */
export async function reverseName(at: LatLng, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8_000) : undefined
    const res = await throttled(() => fetcher(`https://photon.komoot.io/reverse?lon=${at.lng}&lat=${at.lat}&lang=en&limit=1`, { headers: { Accept: 'application/json' }, signal }))
    if (!res.ok) return null
    const data = (await res.json()) as { features?: { properties?: Record<string, string | undefined> }[] }
    const p = data.features?.[0]?.properties
    if (!p) return null
    return [p.city || p.name || p.county, p.state].filter(Boolean).join(', ') || null
  } catch {
    return null
  }
}

const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia',
}

/**
 * The searches to try, in order, at most three: as typed; a state abbreviation spelled out ("Moab, UT" to "Moab, Utah");
 * a long single word with its last letter dropped ("Outpostx, Utah" to "Outpost, Utah"); then, when the region is a town
 * or country rather than a US state, the region alone as an "area" (the map zooms there so the spot can be tapped).
 * It never searches the bare name again without its region: that matches places on the other side of the world.
 * With fuzzy off, only the first two (the ones that mean the same thing) are used.
 */
export function queryVariants(raw: string, fuzzy = true): string[] {
  return variantList(raw, fuzzy).map((v) => v.q)
}

/** The same list, saying which ones mean the same thing as what was typed (exact) and which are guesses. */
function variantList(raw: string, fuzzy: boolean): { q: string; exact: boolean; area?: boolean }[] {
  const q = raw.trim().replace(/\s+/g, ' ')
  if (!q) return []
  const out: { q: string; exact: boolean; area?: boolean }[] = [{ q, exact: true }]
  const [name, ...rest] = q.split(',').map((x) => x.trim())
  const region = rest.join(', ')
  let regionFull = region
  const state = US_STATES[region.toUpperCase()]
  if (state) { regionFull = state; out.push({ q: `${name}, ${state}`, exact: true }) }
  if (fuzzy) {
    if (/^[A-Za-z]{6,}$/.test(name)) out.push({ q: regionFull ? `${name.slice(0, -1)}, ${regionFull}` : name.slice(0, -1), exact: false })
    const isState = !!state || Object.values(US_STATES).some((v) => v.toLowerCase() === region.toLowerCase())
    if (region && !isState) out.push({ q: region, exact: false, area: true })
  }
  const seen = new Set<string>()
  return out.filter((v) => !seen.has(v.q) && seen.add(v.q)).slice(0, 3)
}

export interface SearchResult { hits: Found[]; usedQuery: string; exact: boolean; /** The hits are the area named after the comma, not the place itself. */ area: boolean; via: 'google' | 'photon' | 'osm'; /** Set when a Google key is saved but Google could not answer, so OpenStreetMap was used. */ googleError?: string }

/** Try the variants one after another and stop at the first that finds something. A lookup that fails stops everything. */
export async function searchPlaces(query: string, opts: { near?: LatLng | null; fetcher?: typeof fetch; fuzzy?: boolean; googleKey?: string | null; /** Skip Photon (it is a fuzzy search). */ photon?: boolean; /** Suggestions while typing: Google or Photon only, never Nominatim (its policy forbids search-as-you-type). */ suggestOnly?: boolean; onTry?: (q: string) => void } = {}): Promise<SearchResult> {
  let googleError: string | undefined
  if (opts.googleKey && query.trim()) {
    try {
      const hits = await googleSearch(query, opts.googleKey, opts.near, opts.fetcher ?? fetch)
      if (hits.length > 0) return { hits, usedQuery: query.trim(), exact: true, area: false, via: 'google' }
    } catch (err) {
      googleError = err instanceof Error ? err.message : 'Google search is not available.'
    }
  }
  // Photon next: free, typo tolerant. Skipped for exact lookups (fuzzy off), where a guess would be saved as a pin.
  if (opts.photon !== false && opts.fuzzy !== false && query.trim()) {
    try {
      const hits = await photonSearch(query, opts.near, opts.fetcher ?? fetch)
      if (hits.length > 0) {
        const typed = query.split(',')[0].trim().toLowerCase()
        return { hits, usedQuery: query.trim(), exact: hits[0].label.toLowerCase().includes(typed), area: false, via: 'photon', googleError }
      }
    } catch { /* unreachable or throttled: carry on with OpenStreetMap, or nothing while typing */ }
  }
  if (opts.suggestOnly) return { hits: [], usedQuery: query.trim(), exact: true, area: false, via: 'osm', googleError }
  const variants = variantList(query, opts.fuzzy ?? true)
  for (let i = 0; i < variants.length; i++) {
    if (i > 0) opts.onTry?.(variants[i].q)
    const hits = await findPlaces(variants[i].q, 5, opts.fetcher ?? fetch, opts.near)
    if (hits.length > 0) return { hits, usedQuery: variants[i].q, exact: variants[i].exact, area: !!variants[i].area, via: 'osm', googleError }
  }
  return { hits: [], usedQuery: variants[0]?.q ?? '', exact: true, area: false, via: 'osm', googleError }
}

/** A three-letter airport code is looked up as an airport; anything else as typed. */
export function airportQuery(text: string): string {
  const t = text.trim()
  return /^[A-Za-z]{3}$/.test(t) ? `${t.toUpperCase()} airport` : t
}

export const milesBetween = (a: LatLng, b: LatLng) => distanceKm(a, b) * 0.621371

/** A rough drive time from a straight-line distance, used only when the road route cannot be fetched. */
export function estimateDriveHours(miles: number): number {
  return Math.round(((miles * 1.2) / 60) * 10) / 10
}

export interface Route { minutes: number; miles: number }

/** The real driving route from the OSRM service (OpenStreetMap roads, no live traffic). Null when there is no road route. */
export async function driveRoute(from: LatLng, to: LatLng, fetcher: typeof fetch = fetch): Promise<Route | null> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
  const res = await fetcher(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error('The driving route is not available right now')
  const body = (await res.json()) as { code?: string; routes?: { duration: number; distance: number }[] }
  const r = body.routes?.[0]
  if (!r || !Number.isFinite(r.duration) || !Number.isFinite(r.distance)) return null
  return { minutes: Math.round(r.duration / 60), miles: r.distance / 1609.344 }
}

/** Typical gate-to-gate time: about half an hour of taxi, climb and descent, then cruise (slower on short hops). */
export function flightMinutes(straightMiles: number): number {
  const mph = straightMiles < 250 ? 350 : straightMiles < 600 ? 420 : straightMiles < 2000 ? 480 : 500
  return Math.round((0.5 + straightMiles / mph) * 60)
}

export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, '0')} min`
}

export const googleDirections = (from: LatLng, to: LatLng, mode: 'driving' | 'transit' = 'driving') =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=${mode}`

export const miles = (n: number) => `${Math.round(n).toLocaleString()} mi`
