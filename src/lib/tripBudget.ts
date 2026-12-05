import type { Flight, Place, TripCost, TripPlan } from '../types'
import { fuelFor, type FuelEstimate } from './fuel'
import type { LatLng } from './geo'
import { isDriving, linkedFlights } from './tripDates'

export interface Budget {
  driving: boolean
  fuel: FuelEstimate | null
  /** Fuel counted in the total: zero when not driving. */
  fuelCost: number
  flights: Flight[]
  flightsTotal: number
  extras: TripCost[]
  extrasTotal: number
  total: number
}

const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)

/** What a trip costs: gas (if driving), the flights logged for it, and the extras added by hand. */
export function tripBudget(trip: TripPlan, place: Place | undefined, flights: Flight[], costs: TripCost[], home: LatLng | null, prefs: { mpg: number; price: number }): Budget {
  const driving = isDriving(trip, flights)
  const fuel = place ? fuelFor(place, home, prefs) : null
  const fuelCost = driving && fuel ? fuel.cost : 0
  const linked = linkedFlights(trip, flights)
  const flightsTotal = linked.reduce((s, f) => s + num(f.cost), 0)
  const extras = costs.filter((c) => c.trip_id === trip.id)
  const extrasTotal = extras.reduce((s, c) => s + num(c.amount), 0)
  return { driving, fuel, fuelCost, flights: linked, flightsTotal, extras, extrasTotal, total: fuelCost + flightsTotal + extrasTotal }
}
