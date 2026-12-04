import { describe, it, expect, vi } from 'vitest'
import { airportQuery, arcPath, distanceKm, estimateDriveHours, findPlace, findPlaces, fitView, milesBetween, project, unproject } from '../src/lib/geo'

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
