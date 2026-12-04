import type { Place, TripPlan } from '../types'

export type PinKind = 'been' | 'going' | 'wish'
export interface PlacePin { id: string; label: string; lat: number; lng: number; kind: PinKind }

/** Pins for the places that have a spot on the map: been (visited), going (a trip is planned) or on the wishlist. */
export function placePins(places: Place[], trips: TripPlan[]): PlacePin[] {
  const going = new Set(trips.filter((t) => t.status === 'planned').map((t) => t.place_id))
  return places
    .filter((p) => p.lat != null && p.lng != null)
    .map((p) => ({ id: p.id, label: p.name, lat: p.lat as number, lng: p.lng as number, kind: p.visited ? 'been' : going.has(p.id) ? 'going' : 'wish' }))
}

export const KIND_LABEL: Record<PinKind, string> = { been: 'Been', going: 'Going', wish: 'Wishlist' }

export interface Unpinned { place: Place; kind: PinKind }

/** Places that have no spot on the map yet, with the kind of pin they will become. Places with a planned trip come first. */
export function unpinnedPlaces(places: Place[], trips: TripPlan[]): Unpinned[] {
  const going = new Set(trips.filter((t) => t.status === 'planned').map((t) => t.place_id))
  const rank: Record<PinKind, number> = { going: 0, been: 1, wish: 2 }
  return places
    .filter((p) => p.lat == null || p.lng == null)
    .map((p) => ({ place: p, kind: (p.visited ? 'been' : going.has(p.id) ? 'going' : 'wish') as PinKind }))
    .sort((a, b) => rank[a.kind] - rank[b.kind] || a.place.rank - b.place.rank)
}
