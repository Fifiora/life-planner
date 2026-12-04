import { describe, it, expect } from 'vitest'
import { placePins, unpinnedPlaces } from '../src/lib/mapPins'
import type { Place, TripPlan } from '../src/types'

const place = (id: string, over: Partial<Place> = {}): Place => ({ id, name: id, drive_hours: 2, rank: 1, visited: false, lat: 30, lng: -97, ...over })
const trip = (place_id: string, status: TripPlan['status']): TripPlan => ({ id: `t-${place_id}-${status}`, place_id, planned_month: '2027-01', status })

describe('placePins', () => {
  it('marks visited places as been, planned ones as going, the rest as wishlist, and skips unpinned places', () => {
    const pins = placePins(
      [place('a', { visited: true }), place('b'), place('c'), place('d', { lat: null, lng: null }), place('e', { visited: true })],
      [trip('b', 'planned'), trip('e', 'planned'), trip('c', 'done')],
    )
    expect(pins.map((p) => [p.id, p.kind])).toEqual([['a', 'been'], ['b', 'going'], ['c', 'wish'], ['e', 'been']])
  })
})

describe('unpinnedPlaces', () => {
  it('lists places with no spot on the map, planned trips first, and they become going pins once located', () => {
    const rows = [place('wish', { lat: null, lng: null, rank: 1 }), place('went', { lat: null, lng: null, visited: true, rank: 2 }), place('go', { lat: null, lng: null, rank: 3 }), place('pinned')]
    const trips = [trip('go', 'planned')]
    expect(unpinnedPlaces(rows, trips).map((u) => [u.place.id, u.kind])).toEqual([['go', 'going'], ['went', 'been'], ['wish', 'wish']])
    const located = rows.map((p) => (p.id === 'go' ? { ...p, lat: 38.5, lng: -109.5 } : p))
    expect(unpinnedPlaces(located, trips).map((u) => u.place.id)).toEqual(['went', 'wish'])
    expect(placePins(located, trips).find((p) => p.id === 'go')?.kind).toBe('going')
  })
})
