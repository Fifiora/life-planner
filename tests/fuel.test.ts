import { describe, it, expect } from 'vitest'
import { FUEL_DEFAULTS, fuelCost, fuelFor, fuelPrefs, oneWayMiles, routeKey } from '../src/lib/fuel'
import { milesBetween } from '../src/lib/geo'
import { tripBudget } from '../src/lib/tripBudget'
import type { Flight, Place, TripCost, TripPlan } from '../src/types'

const HOME = { lat: 29.7604, lng: -95.3698 }
const AUSTIN = { lat: 30.2672, lng: -97.7431 }
const place = (over: Partial<Place> = {}): Place => ({ id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: false, ...over })
const get = (m: Record<string, string>) => (k: string) => m[k]

describe('fuelPrefs', () => {
  it('uses the defaults until set', () => {
    expect(fuelPrefs(get({}))).toEqual(FUEL_DEFAULTS)
  })
  it('uses saved numbers', () => {
    expect(fuelPrefs(get({ fuel_mpg: '32', fuel_price: '3.45' }))).toEqual({ mpg: 32, price: 3.45 })
  })
  it('falls back for empty, zero, negative or non-numeric values', () => {
    for (const bad of ['', '0', '-4', 'abc', '  ']) expect(fuelPrefs(get({ fuel_mpg: bad, fuel_price: bad }))).toEqual(FUEL_DEFAULTS)
  })
})

describe('fuelCost', () => {
  it('is round trip, in whole dollars', () => {
    expect(fuelCost(150, 25, 3)).toBe(36)
    expect(fuelCost(165, 25, 3)).toBe(40) // 39.6
  })
})

describe('oneWayMiles', () => {
  it('uses a saved road distance when it was measured between this start and this pin', () => {
    const p = place({ ...AUSTIN, route_miles: 162, route_key: routeKey(HOME, AUSTIN) })
    expect(oneWayMiles(p, HOME)).toEqual({ miles: 162, source: 'road' })
  })
  it('ignores a saved road distance after the start moved, and estimates from the map', () => {
    const p = place({ ...AUSTIN, route_miles: 162, route_key: routeKey({ lat: 40, lng: -100 }, AUSTIN) })
    const r = oneWayMiles(p, HOME)
    expect(r?.source).toBe('est')
    expect(r?.miles).toBeCloseTo(milesBetween(HOME, AUSTIN) * 1.2, 5)
  })
  it('falls back to the typed drive hours, then to nothing', () => {
    expect(oneWayMiles(place(), HOME)).toEqual({ miles: 165, source: 'rough' })
    expect(oneWayMiles(place({ ...AUSTIN }), null)).toEqual({ miles: 165, source: 'rough' })
    expect(oneWayMiles(place({ drive_hours: 0 }), HOME)).toBeNull()
  })
  it('gives an estimate with a source for a place row', () => {
    expect(fuelFor(place(), null, { mpg: 25, price: 3 })).toEqual({ miles: 165, source: 'rough', cost: 40 })
    expect(fuelFor(place({ drive_hours: 0 }), null, { mpg: 25, price: 3 })).toBeNull()
  })
})

describe('tripBudget', () => {
  const prefs = { mpg: 25, price: 3 }
  const trip: TripPlan = { id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned', drive: true }
  const flight = (over: Partial<Flight> = {}): Flight => ({ id: 'f1', from_name: 'Houston', to_name: 'Austin', depart_date: '2027-01-10', place_id: 'p1', cost: 200, ...over })
  const cost = (over: Partial<TripCost> = {}): TripCost => ({ id: 'c1', trip_id: 't1', label: 'Hotel', amount: 75, added_by: 'a', ...over })

  it('adds gas, the flights for this trip, and its extras', () => {
    const b = tripBudget(trip, place(), [flight(), flight({ id: 'f2', depart_date: '2027-02-10', cost: 999 })], [cost(), cost({ id: 'c2', trip_id: 'other', amount: 5 })], null, prefs)
    expect(b).toMatchObject({ driving: true, fuelCost: 40, flightsTotal: 200, extrasTotal: 75, total: 315 })
    expect(b.flights.map((f) => f.id)).toEqual(['f1'])
  })
  it('leaves gas out when not driving', () => {
    const b = tripBudget({ ...trip, drive: false }, place(), [flight()], [cost()], null, prefs)
    expect(b).toMatchObject({ driving: false, fuelCost: 0, total: 275 })
    expect(b.fuel).not.toBeNull()
  })
  it('drives by default unless a flight is logged', () => {
    const t: TripPlan = { id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned' }
    expect(tripBudget(t, place(), [], [], null, prefs).driving).toBe(true)
    expect(tripBudget(t, place(), [flight()], [], null, prefs).driving).toBe(false)
  })
  it('counts a flight with no cost as zero, and has no gas figure when nothing is known', () => {
    const b = tripBudget(trip, place({ drive_hours: 0 }), [flight({ cost: null })], [], null, prefs)
    expect(b).toMatchObject({ fuel: null, fuelCost: 0, flightsTotal: 0, total: 0 })
  })
})
