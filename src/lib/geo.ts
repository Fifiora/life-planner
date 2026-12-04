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

/** Look places up on OpenStreetMap's Nominatim. Only called when the person presses Search / Find on map. */
export async function findPlaces(query: string, limit = 5, fetcher: typeof fetch = fetch): Promise<Found[]> {
  const q = query.trim()
  if (!q) return []
  const res = await fetcher(`https://nominatim.openstreetmap.org/search?format=json&limit=${limit}&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } })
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

export const milesBetween = (a: LatLng, b: LatLng) => distanceKm(a, b) * 0.621371

/** A rough drive time from a straight-line distance: roads run about 20% longer than the crow flies, at about 60 mph. */
export function estimateDriveHours(miles: number): number {
  return Math.round(((miles * 1.2) / 60) * 10) / 10
}

export const miles = (n: number) => `${Math.round(n).toLocaleString()} mi`
