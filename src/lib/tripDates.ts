import type { Flight, Place, TripPlan } from '../types'
import { isDate } from './calendar'
import { addDays, daysBetween, shiftMonths } from './dates'
import { shortDate } from './format'
import { duration } from './geo'

/** A trip is at most this many days long; a longer span is treated as a typo. */
export const MAX_TRIP_DAYS = 60

export type TripWindow =
  | { dated: true; start: string; end: string; month: string }
  | { dated: false; month: string }

/** When a trip happens: exact days when a good start date is saved, otherwise just its month. Bad dates are ignored. */
export function tripWindow(t: TripPlan): TripWindow {
  const start = t.start_date
  if (isDate(start)) {
    const end = isDate(t.end_date) && t.end_date >= start && daysBetween(start, t.end_date) <= MAX_TRIP_DAYS ? t.end_date : start
    return { dated: true, start, end, month: start.slice(0, 7) }
  }
  return { dated: false, month: t.planned_month }
}

/** Flights logged for this trip: same place, and leaving inside the trip (a few days early is fine) or in its month. */
export function linkedFlights(trip: TripPlan, flights: Flight[]): Flight[] {
  const w = tripWindow(trip)
  return flights
    .filter((f) => f.place_id === trip.place_id && typeof f.depart_date === 'string')
    .filter((f) => (w.dated ? f.depart_date >= addDays(w.start, -3) && f.depart_date <= w.end : f.depart_date.slice(0, 7) === w.month))
    .sort((a, b) => a.depart_date.localeCompare(b.depart_date))
}

/** Driving unless the trip says otherwise, or flights are logged for it. */
export function isDriving(trip: TripPlan, flights: Flight[]): boolean {
  if (trip.drive === true) return true
  if (trip.drive === false) return false
  return linkedFlights(trip, flights).length === 0
}

/** "Jan 15 – Jan 18 · 2027" for a dated trip, "January 2027" for a month-only one. */
export function tripLabel(t: TripPlan): string {
  const w = tripWindow(t)
  if (!w.dated) {
    const [y, m] = w.month.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  }
  return `${shortDate(w.start)}${w.end !== w.start ? ` – ${shortDate(w.end)}` : ''} · ${w.start.slice(0, 4)}`
}

export interface NextUp {
  kind: 'trip' | 'flight'
  id: string
  headline: string
  detail: string | null
  to: string
  /** A month-only trip happening this month: the card offers to pick a date. */
  needsDate: boolean
}

const monthName = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
}
const lastDayOf = (month: string) => addDays(shiftMonths(`${month}-01`, 1), -1)
const inDays = (n: number) => (n === 1 ? 'tomorrow' : `in ${n} days`)

/** The one trip or flight to count down to, or null. A flight that belongs to a counted trip is not shown twice. */
export function nextUp(trips: TripPlan[], places: Place[], flights: Flight[], today: string): NextUp | null {
  const thisMonth = today.slice(0, 7)
  type Cand = NextUp & { sort: string }
  const out: Cand[] = []
  const used = new Set<string>()

  for (const t of trips) {
    if (t.status !== 'planned') continue
    const place = places.find((p) => p.id === t.place_id)
    if (!place) continue
    const w = tripWindow(t)
    if (w.dated ? w.end < today : w.month < thisMonth) continue
    const linked = linkedFlights(t, flights)
    linked.forEach((f) => used.add(f.id))
    const first = linked.find((f) => f.depart_date >= today)
    const driving = t.drive === true || (t.drive !== false && linked.length === 0)
    const bits: string[] = []
    let headline: string
    let sort: string
    let needsDate = false
    if (w.dated) {
      sort = w.start
      if (w.start > today) headline = `${place.name} ${inDays(daysBetween(today, w.start))}`
      else if (w.start === today) headline = `${place.name} today`
      else headline = `On the ${place.name} trip · back ${shortDate(w.end)}`
      bits.push(w.end !== w.start ? `${shortDate(w.start)} – ${shortDate(w.end)}` : shortDate(w.start))
    } else if (w.month === thisMonth) {
      headline = `${place.name} this month`
      needsDate = true
      sort = first?.depart_date ?? lastDayOf(w.month)
    } else {
      headline = `${place.name} in ${monthName(w.month)} (no date yet)`
      sort = first?.depart_date ?? `${w.month}-01`
    }
    if (driving && place.drive_hours > 0) bits.push(`${duration(place.drive_hours * 60)} drive`)
    if (!driving && first) bits.push(`Flight ${shortDate(first.depart_date)}${first.airline ? ` · ${first.airline}` : ''}`)
    out.push({ kind: 'trip', id: t.id, headline, detail: bits.length ? bits.join(' · ') : null, to: `/travel/trip/${t.id}`, needsDate, sort })
  }

  for (const f of flights) {
    if (used.has(f.id) || typeof f.depart_date !== 'string' || f.depart_date < today) continue
    const n = daysBetween(today, f.depart_date)
    out.push({
      kind: 'flight',
      id: f.id,
      headline: `Flight to ${f.to_name} ${n === 0 ? 'today' : inDays(n)}`,
      detail: [shortDate(f.depart_date), f.airline].filter(Boolean).join(' · '),
      to: '/travel',
      needsDate: false,
      sort: f.depart_date,
    })
  }

  // earliest first; on the same day a trip with a real date comes before a month-only one
  out.sort((a, b) => a.sort.localeCompare(b.sort) || Number(a.needsDate) - Number(b.needsDate))
  const top = out[0]
  if (!top) return null
  return { kind: top.kind, id: top.id, headline: top.headline, detail: top.detail, to: top.to, needsDate: top.needsDate }
}

export interface TravelEntry {
  kind: 'trip' | 'flight-out' | 'flight-back'
  id: string
  label: string
  /** Where tapping it goes. */
  to: string
}

/** Trips (every day of a dated trip) and flights (leaving and coming back) for each day inside [from, to]. Month-only trips are left out: they would fill the month. */
export function travelByDate(from: string, to: string, trips: TripPlan[], places: Place[], flights: Flight[]): Map<string, TravelEntry[]> {
  const out = new Map<string, TravelEntry[]>()
  const add = (date: string, e: TravelEntry) => {
    if (date < from || date > to) return
    out.set(date, [...(out.get(date) ?? []), e])
  }
  for (const t of trips) {
    const w = tripWindow(t)
    if (!w.dated) continue
    const name = places.find((p) => p.id === t.place_id)?.name
    const entry: TravelEntry = { kind: 'trip', id: t.id, label: name ? `${name} trip` : 'Trip', to: `/travel/trip/${t.id}` }
    for (let d = w.start < from ? from : w.start; d <= w.end && d <= to; d = addDays(d, 1)) add(d, entry)
  }
  for (const f of flights) {
    if (isDate(f.depart_date)) add(f.depart_date, { kind: 'flight-out', id: f.id, label: `Flight to ${f.to_name}`, to: '/travel' })
    if (isDate(f.depart_date) && isDate(f.return_date) && f.return_date >= f.depart_date) add(f.return_date, { kind: 'flight-back', id: f.id, label: `Flight to ${f.from_name}`, to: '/travel' })
  }
  return out
}

/** Planned trips in a month (YYYY-MM) that have no exact dates yet. */
export function monthOnlyTrips(month: string, trips: TripPlan[], places: Place[]): { trip: TripPlan; name: string }[] {
  return trips.flatMap((t) => {
    const w = tripWindow(t)
    const place = places.find((p) => p.id === t.place_id)
    return !w.dated && w.month === month && t.status === 'planned' && place ? [{ trip: t, name: place.name }] : []
  })
}
