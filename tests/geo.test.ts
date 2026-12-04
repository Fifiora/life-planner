import { describe, it, expect, vi } from 'vitest'
import { driveRoute, duration, geoConfig, queryVariants, resetThrottle, searchPlaces, throttled, flightMinutes, googleDirections, airportQuery, arcPath, distanceKm, estimateDriveHours, findPlace, findPlaces, fitView, milesBetween, project, unproject } from '../src/lib/geo'

describe('map maths', () => {
  it('projects and unprojects to the same point', () => {
    const p = { lat: 30.27, lng: -97.74 }
    const back = unproject(project(p, 6).x, project(p, 6).y, 6)
    expect(back.lat).toBeCloseTo(p.lat, 5)
    expect(back.lng).toBeCloseTo(p.lng, 5)
  })
  it('puts the equator and the date line where Web Mercator does', () => {
    expect(project({ lat: 0, lng: 0 }, 1)).toEqual({ x: 256, y: 256 })
    expect(project({ lat: 0, lng: -180 }, 1).x).toBe(0)
  })
  it('fits one point close up, nothing on the middle of the US, and two far points further out', () => {
    expect(fitView([], 600, 300).zoom).toBe(3)
    expect(fitView([{ lat: 30, lng: -97 }], 600, 300).zoom).toBe(8)
    const near = fitView([{ lat: 30, lng: -97 }, { lat: 30.5, lng: -97.5 }], 600, 300).zoom
    const far = fitView([{ lat: 30, lng: -97 }, { lat: 51, lng: 0 }], 600, 300).zoom
    expect(far).toBeLessThan(near)
  })
  it('draws a curve that bows up between two points', () => {
    expect(arcPath({ x: 0, y: 100 }, { x: 100, y: 100 })).toBe('M0.0 100.0 Q50.0 80.0 100.0 100.0')
  })
  it('measures Houston to London at roughly 7,800 km', () => {
    const km = distanceKm({ lat: 29.76, lng: -95.37 }, { lat: 51.51, lng: -0.13 })
    expect(km).toBeGreaterThan(7700)
    expect(km).toBeLessThan(7900)
  })
})

describe('place lookup', () => {
  it('looks a three-letter code up as an airport', () => {
    expect(airportQuery('iah')).toBe('IAH airport')
    expect(airportQuery('Austin')).toBe('Austin')
  })
  it('returns the first hit as numbers with a short label', async () => {
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => [{ lat: '30.2711', lon: '-97.7437', display_name: 'Austin, Travis County, Texas, United States' }] })) as unknown as typeof fetch
    const hit = await findPlace('Austin', fetcher)
    expect(hit).toEqual({ lat: 30.2711, lng: -97.7437, label: 'Austin, Travis County', full: 'Austin, Travis County, Texas, United States' })
    expect(String((fetcher as any).mock.calls[0][0])).toContain('q=Austin')
  })
  it('returns null when nothing is found or the text is empty, and throws when the service is down', async () => {
    const none = (async () => ({ ok: true, json: async () => [] })) as unknown as typeof fetch
    expect(await findPlace('zzzz', none)).toBeNull()
    expect(await findPlace('  ', none)).toBeNull()
    await expect(findPlace('x', (async () => ({ ok: false })) as unknown as typeof fetch)).rejects.toThrow(/not available/)
  })
})

describe('distance from home', () => {
  it('measures miles and turns them into a rough drive time', () => {
    const mi = milesBetween({ lat: 29.76, lng: -95.37 }, { lat: 30.27, lng: -97.74 })
    expect(mi).toBeGreaterThan(140)
    expect(mi).toBeLessThan(165)
    expect(estimateDriveHours(150)).toBe(3)
    expect(estimateDriveHours(0)).toBe(0)
  })
  it('returns several results when asked and skips ones without numbers', async () => {
    const f = (async () => ({ ok: true, json: async () => [{ lat: '1', lon: '2', display_name: 'A, B' }, { lat: 'x', lon: '2', display_name: 'Bad' }, { lat: '3', lon: '4', display_name: 'C, D, E' }] })) as unknown as typeof fetch
    const r = await findPlaces('q', 5, f)
    expect(r.map((x) => x.label)).toEqual(['A, B', 'C, D'])
  })
})

describe('drive and flight times', () => {
  it('reads the OSRM route into minutes and miles, and returns null when there is none', async () => {
    const ok = (async () => ({ ok: true, json: async () => ({ code: 'Ok', routes: [{ duration: 9900, distance: 260000 }] }) })) as unknown as typeof fetch
    const r = await driveRoute({ lat: 29.76, lng: -95.37 }, { lat: 30.27, lng: -97.74 }, ok)
    expect(r?.minutes).toBe(165)
    expect(r?.miles).toBeCloseTo(161.6, 1)
    const none = (async () => ({ ok: true, json: async () => ({ code: 'NoRoute', routes: [] }) })) as unknown as typeof fetch
    expect(await driveRoute({ lat: 29, lng: -95 }, { lat: 51, lng: 0 }, none)).toBeNull()
    await expect(driveRoute({ lat: 1, lng: 1 }, { lat: 2, lng: 2 }, (async () => ({ ok: false })) as unknown as typeof fetch)).rejects.toThrow(/not available/)
  })
  it('puts longitude before latitude in the OSRM address', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ routes: [] }) })) as unknown as typeof fetch
    await driveRoute({ lat: 29.76, lng: -95.37 }, { lat: 30.27, lng: -97.74 }, f)
    expect(String((f as any).mock.calls[0][0])).toContain('/driving/-95.37,29.76;-97.74,30.27?')
  })
  it('estimates flights close to real schedules', () => {
    expect(flightMinutes(150)).toBeGreaterThanOrEqual(50)   // Houston to Austin is about an hour gate to gate
    expect(flightMinutes(150)).toBeLessThanOrEqual(65)
    expect(flightMinutes(1420)).toBeGreaterThanOrEqual(190) // Houston to New York is about 3.5 h
    expect(flightMinutes(1420)).toBeLessThanOrEqual(225)
    expect(flightMinutes(4860)).toBeGreaterThanOrEqual(570) // Houston to London is about 9.5 to 10.5 h
    expect(flightMinutes(4860)).toBeLessThanOrEqual(660)
  })
  it('writes durations the way people say them', () => {
    expect(duration(45)).toBe('45 min')
    expect(duration(60)).toBe('1 h')
    expect(duration(165)).toBe('2 h 45 min')
    expect(duration(125)).toBe('2 h 05 min')
  })
  it('builds a Google Maps directions link', () => {
    expect(googleDirections({ lat: 1, lng: 2 }, { lat: 3, lng: 4 })).toBe('https://www.google.com/maps/dir/?api=1&origin=1,2&destination=3,4&travelmode=driving')
  })
})

const row = (name: string) => ({ lat: '38.57', lon: '-109.55', display_name: name })
/** A fetcher that answers each Nominatim query from a table, and remembers the URLs it was given. */
const byQuery = (table: Record<string, unknown[]>) => vi.fn(async (url: string) => ({ ok: true, json: async () => table[new URL(String(url)).searchParams.get('q') ?? ''] ?? [] })) as unknown as typeof fetch & ReturnType<typeof vi.fn>

describe('forgiving place search', () => {
  it('lists the wordings to try, in order, never the region alone', () => {
    expect(queryVariants('outpostx')).toEqual(['outpostx', 'outpost'])
    expect(queryVariants('Outpostx, Utah')).toEqual(['Outpostx, Utah', 'Outpost, Utah'])
    expect(queryVariants('Outpost x, beryl')).toEqual(['Outpost x, beryl', 'beryl'])
    expect(queryVariants('Outpost x')).toEqual(['Outpost x'])
    expect(queryVariants('Moab, UT')).toContain('Moab, Utah')
    expect(queryVariants('  Austin  ')).toEqual(['Austin', 'Austi'])
    expect(queryVariants('Moab, UT', false)).toEqual(['Moab, UT', 'Moab, Utah'])
    expect(queryVariants('Outpostx, Utah', false)).toEqual(['Outpostx, Utah'])
    expect(queryVariants('   ')).toEqual([])
    expect(queryVariants('Outpostx, Utah')).not.toContain('Utah')
    expect(queryVariants('Outpost x, beryl')).not.toContain('Outpost x')
  })

  it('falls back to the next wording and says it was not an exact match', async () => {
    const f = byQuery({ outpost: [row('Outpost, Grand County, Utah')] })
    const r = await searchPlaces('outpostx', { photon: false, fetcher: f })
    expect(r).toMatchObject({ usedQuery: 'outpost', exact: false })
    expect(r.hits).toHaveLength(1)
    expect(f).toHaveBeenCalledTimes(2)
    expect(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain('q=outpostx')
    expect(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[1][0])).toContain('q=outpost')
  })

  it('offers the town as an area when the place itself is not found, never the bare name', async () => {
    const f = byQuery({ beryl: [row('Beryl, Iron County, Utah, United States')], 'Outpost x': [row('OUTPOST X, Palawan, Philippines')] })
    const r = await searchPlaces('Outpost x, beryl', { photon: false, fetcher: f })
    expect(r).toMatchObject({ usedQuery: 'beryl', exact: false, area: true })
    expect(r.hits[0].full).toContain('Utah')
  })

  it('treats a spelled-out state as the same search, so it is still exact', async () => {
    const r = await searchPlaces('Moab, UT', { photon: false, fetcher: byQuery({ 'Moab, Utah': [row('Moab, Utah')] }) })
    expect(r).toMatchObject({ usedQuery: 'Moab, Utah', exact: true })
  })

  it('gives up with no hits after every wording, and stops at once when the lookup is down', async () => {
    const none = byQuery({})
    expect((await searchPlaces('Outpostx, Utah', { photon: false, fetcher: none })).hits).toEqual([])
    expect(none).toHaveBeenCalledTimes(2)
    const down = vi.fn(async () => ({ ok: false })) as unknown as typeof fetch
    await expect(searchPlaces('outpostx', { photon: false, fetcher: down })).rejects.toThrow(/not available/)
    expect(down).toHaveBeenCalledTimes(1)
  })

  it('favours places near the starting point without limiting the country', async () => {
    const f = byQuery({ Moab: [row('Moab')] })
    await searchPlaces('Moab', { photon: false, fetcher: f, near: { lat: 29.76, lng: -95.37 } })
    const url = String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])
    expect(url).toContain('viewbox=')
    expect(url).toContain('bounded=0')
    expect(url).not.toContain('countrycodes')
  })

  it('makes lookups wait about a second between requests', async () => {
    geoConfig.gapMs = 1100
    try {
      resetThrottle()
      const sleeps: number[] = []
      const sleep = async (ms: number) => { sleeps.push(ms) }
      await throttled(async () => 1, sleep, () => 5000)
      await throttled(async () => 2, sleep, () => 5000)
      expect(sleeps).toEqual([1100])
    } finally {
      geoConfig.gapMs = 0
      resetThrottle()
    }
  })
})
