import type { Place } from '../types'
import { milesBetween, type LatLng } from './geo'

/** Used until the two of you set your own in Settings. They are guesses, and every figure is shown with a "~". */
export const FUEL_DEFAULTS = { mpg: 25, price: 3 }

const positive = (v: string | undefined): number | null => {
  if (v === undefined || v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Miles per gallon and dollars per gallon, from the saved settings; a missing or silly value falls back to the default. */
export function fuelPrefs(get: (key: string) => string | undefined): { mpg: number; price: number } {
  return { mpg: positive(get('fuel_mpg')) ?? FUEL_DEFAULTS.mpg, price: positive(get('fuel_price')) ?? FUEL_DEFAULTS.price }
}

/** Identifies the start and pin a saved road distance was measured between, so it is not used after either moves. */
export const routeKey = (home: LatLng, at: LatLng) => `${home.lat.toFixed(3)},${home.lng.toFixed(3)}|${at.lat.toFixed(3)},${at.lng.toFixed(3)}`

export interface OneWay {
  miles: number
  /** road: a saved route; est: straight line plus a road allowance; rough: from the drive hours typed in. */
  source: 'road' | 'est' | 'rough'
}

/** One-way miles to a place, from the best figure on hand, or null when nothing is known. */
export function oneWayMiles(place: Place, home: LatLng | null): OneWay | null {
  const hasPin = place.lat != null && place.lng != null
  if (home && hasPin) {
    const at = { lat: place.lat as number, lng: place.lng as number }
    if (typeof place.route_miles === 'number' && place.route_miles > 0 && place.route_key === routeKey(home, at)) return { miles: place.route_miles, source: 'road' }
    return { miles: milesBetween(home, at) * 1.2, source: 'est' }
  }
  if (place.drive_hours > 0) return { miles: place.drive_hours * 55, source: 'rough' }
  return null
}

/** Round trip, in whole dollars. */
export const fuelCost = (oneWay: number, mpg: number, price: number) => Math.round(((2 * oneWay) / mpg) * price)

export interface FuelEstimate extends OneWay { cost: number }

export function fuelFor(place: Place, home: LatLng | null, prefs: { mpg: number; price: number }): FuelEstimate | null {
  const o = oneWayMiles(place, home)
  return o ? { ...o, cost: fuelCost(o.miles, prefs.mpg, prefs.price) } : null
}

export const SOURCE_NOTE: Record<OneWay['source'], string> = { road: 'by road', est: 'estimated from the map', rough: 'a rough guess from the drive hours' }
