import { describe, it, expect } from 'vitest'
import { placePins } from '../src/lib/mapPins'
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
