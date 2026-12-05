import { describe, it, expect } from 'vitest'
import { isDriving, linkedFlights, monthOnlyTrips, nextUp, travelByDate, tripLabel, tripWindow } from '../src/lib/tripDates'
import { addDays, todayCT } from '../src/lib/dates'
import type { Flight, Place, TripPlan } from '../src/types'

const TODAY = '2026-12-04'
const place = (id: string, name: string, drive_hours = 3): Place => ({ id, name, drive_hours, rank: 1, visited: false })
const places = [place('p1', 'Austin'), place('p2', 'Denver', 0)]
const trip = (over: Partial<TripPlan> = {}): TripPlan => ({ id: 't1', place_id: 'p1', planned_month: '2026-12', status: 'planned', ...over })
const flight = (over: Partial<Flight> = {}): Flight => ({ id: 'f1', from_name: 'Houston', to_name: 'Denver', depart_date: '2027-01-10', place_id: 'p2', ...over })

describe('tripWindow', () => {
  it('is dated when a good start date is saved, and the month follows the start', () => {
    expect(tripWindow(trip({ start_date: '2027-01-15', end_date: '2027-01-18' }))).toEqual({ dated: true, start: '2027-01-15', end: '2027-01-18', month: '2027-01' })
  })
  it('is month-only without dates, and ignores a bad start date', () => {
    expect(tripWindow(trip({ planned_month: '2027-02' }))).toEqual({ dated: false, month: '2027-02' })
    expect(tripWindow(trip({ start_date: '2026-02-30' }))).toEqual({ dated: false, month: '2026-12' })
  })
  it('ignores an end date before the start, or a span past 60 days', () => {
    expect(tripWindow(trip({ start_date: '2027-01-15', end_date: '2027-01-10' }))).toMatchObject({ start: '2027-01-15', end: '2027-01-15' })
    expect(tripWindow(trip({ start_date: '2027-01-15', end_date: '2027-06-10' }))).toMatchObject({ end: '2027-01-15' })
  })
  it('labels trips by dates or by month', () => {
    expect(tripLabel(trip({ start_date: '2027-01-15', end_date: '2027-01-18' }))).toBe('Jan 15 – Jan 18 · 2027')
    expect(tripLabel(trip({ start_date: '2027-01-15' }))).toBe('Jan 15 · 2027')
    expect(tripLabel(trip({ planned_month: '2027-01' }))).toBe('January 2027')
  })
})

describe('linkedFlights and isDriving', () => {
  it('links a flight for the same place and month, and not one in another month or for another place', () => {
    const t = trip({ place_id: 'p2', planned_month: '2027-01' })
    const jan = flight()
    const feb = flight({ id: 'f2', depart_date: '2027-02-10' })
    const other = flight({ id: 'f3', place_id: 'p1' })
    expect(linkedFlights(t, [jan, feb, other]).map((f) => f.id)).toEqual(['f1'])
  })
  it('links a flight leaving up to 3 days before a dated trip, not 4', () => {
    const t = trip({ place_id: 'p2', start_date: '2027-01-10', end_date: '2027-01-14' })
    expect(linkedFlights(t, [flight({ depart_date: '2027-01-07' })])).toHaveLength(1)
    expect(linkedFlights(t, [flight({ depart_date: '2027-01-06' })])).toHaveLength(0)
  })
  it('drives unless flights are logged, and honours an explicit choice', () => {
    const t = trip({ place_id: 'p2', planned_month: '2027-01' })
    expect(isDriving(t, [])).toBe(true)
    expect(isDriving(t, [flight()])).toBe(false)
    expect(isDriving({ ...t, drive: true }, [flight()])).toBe(true)
    expect(isDriving({ ...t, drive: false }, [])).toBe(false)
  })
})

describe('nextUp', () => {
  it('is nothing with nothing planned, for a past month, or for a finished trip', () => {
    expect(nextUp([], places, [], TODAY)).toBeNull()
    expect(nextUp([trip({ planned_month: '2026-11' })], places, [], TODAY)).toBeNull()
    expect(nextUp([trip({ status: 'done' })], places, [], TODAY)).toBeNull()
    expect(nextUp([trip({ start_date: '2026-12-01', end_date: '2026-12-03' })], places, [], TODAY)).toBeNull()
  })
  it('skips a trip whose place was removed', () => {
    expect(nextUp([trip({ place_id: 'gone' })], places, [], TODAY)).toBeNull()
  })
  it('counts days to a dated trip, with its dates and drive time', () => {
    const start = addDays(TODAY, 41)
    const r = nextUp([trip({ start_date: start, end_date: addDays(start, 2) })], places, [], TODAY)
    expect(r).toMatchObject({ kind: 'trip', headline: 'Austin in 41 days', to: '/travel/trip/t1', needsDate: false })
    expect(r?.detail).toMatch(/3 h drive$/)
  })
  it('says tomorrow and today', () => {
    expect(nextUp([trip({ start_date: addDays(TODAY, 1) })], places, [], TODAY)?.headline).toBe('Austin tomorrow')
    expect(nextUp([trip({ start_date: TODAY })], places, [], TODAY)?.headline).toBe('Austin today')
  })
  it('says when the trip is under way and when it ends', () => {
    expect(nextUp([trip({ start_date: '2026-12-02', end_date: '2026-12-06' })], places, [], TODAY)?.headline).toBe('On the Austin trip · back Dec 6')
  })
  it('gives a month-only trip this month a pick-a-date prompt, not a day count', () => {
    const r = nextUp([trip()], places, [], TODAY)
    expect(r).toMatchObject({ headline: 'Austin this month', needsDate: true })
  })
  it('names the month of a later month-only trip and says there is no date yet', () => {
    const r = nextUp([trip({ planned_month: '2027-01' })], places, [], TODAY)
    expect(r).toMatchObject({ headline: 'Austin in January (no date yet)', needsDate: false })
  })
  it('treats a bad start date as month-only', () => {
    expect(nextUp([trip({ start_date: '2026-02-30' })], places, [], TODAY)?.headline).toBe('Austin this month')
  })
  it('puts a dated trip before a month-only one on the same day', () => {
    const dated = trip({ id: 't2', place_id: 'p2', start_date: '2026-12-31' })
    const r = nextUp([trip(), dated], places, [], TODAY)
    expect(r?.id).toBe('t2')
  })
  it('picks the earliest of several', () => {
    const later = trip({ id: 't2', place_id: 'p2', start_date: addDays(TODAY, 20) })
    const sooner = trip({ id: 't3', start_date: addDays(TODAY, 5) })
    expect(nextUp([later, sooner], places, [], TODAY)?.id).toBe('t3')
  })
  it('shows a plain flight, with today and tomorrow', () => {
    expect(nextUp([], places, [flight({ depart_date: addDays(TODAY, 9) })], TODAY)?.headline).toBe('Flight to Denver in 9 days')
    expect(nextUp([], places, [flight({ depart_date: addDays(TODAY, 1) })], TODAY)?.headline).toBe('Flight to Denver tomorrow')
    expect(nextUp([], places, [flight({ depart_date: TODAY })], TODAY)?.headline).toBe('Flight to Denver today')
  })
  it('ignores a flight that already left', () => {
    expect(nextUp([], places, [flight({ depart_date: '2026-12-01' })], TODAY)).toBeNull()
  })
  it('shows a linked flight on its trip, once', () => {
    const t = trip({ id: 't9', place_id: 'p2', planned_month: '2027-01' })
    const r = nextUp([t], places, [flight()], TODAY)
    expect(r).toMatchObject({ kind: 'trip', id: 't9', detail: 'Flight Jan 10' })
  })
  it('counts the day in Chicago time, not UTC', () => {
    const today = todayCT(new Date('2026-11-04T04:30:00Z')) // still Nov 3 in Chicago
    expect(today).toBe('2026-11-03')
    expect(nextUp([trip({ start_date: '2026-11-05', planned_month: '2026-11' })], places, [], today)?.headline).toBe('Austin in 2 days')
  })
})

describe('travelByDate', () => {
  const t = (over: Partial<TripPlan> = {}): TripPlan => ({ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned', start_date: '2027-01-15', end_date: '2027-01-17', ...over })
  it('puts a dated trip on each day of its span, with a link to its page', () => {
    const m = travelByDate('2027-01-01', '2027-01-31', [t()], places, [])
    expect([...m.keys()]).toEqual(['2027-01-15', '2027-01-16', '2027-01-17'])
    expect(m.get('2027-01-16')).toEqual([{ kind: 'trip', id: 't1', label: 'Austin trip', to: '/travel/trip/t1' }])
  })
  it('only fills days inside the range, including a trip that crosses a month', () => {
    const m = travelByDate('2027-01-30', '2027-02-05', [t({ start_date: '2027-01-31', end_date: '2027-02-02' }), t({ id: 't2', start_date: '2027-01-10', end_date: '2027-01-30' })], places, [])
    expect([...m.keys()].sort()).toEqual(['2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02'])
    expect(m.get('2027-01-30')?.map((e) => e.id)).toEqual(['t2'])
  })
  it('leaves month-only trips and bad dates off the days', () => {
    expect(travelByDate('2027-01-01', '2027-01-31', [t({ start_date: null, end_date: null }), t({ id: 't3', start_date: '2027-02-30' })], places, []).size).toBe(0)
  })
  it('puts a flight on its leaving day and its coming-back day', () => {
    const f = flight({ depart_date: '2027-01-20', return_date: '2027-01-25', from_name: 'Houston', to_name: 'Denver' })
    const m = travelByDate('2027-01-01', '2027-01-31', [], places, [f])
    expect(m.get('2027-01-20')).toEqual([{ kind: 'flight-out', id: 'f1', label: 'Flight to Denver', to: '/travel' }])
    expect(m.get('2027-01-25')).toEqual([{ kind: 'flight-back', id: 'f1', label: 'Flight to Houston', to: '/travel' }])
  })
  it('ignores a return date before the departure', () => {
    const m = travelByDate('2027-01-01', '2027-01-31', [], places, [flight({ depart_date: '2027-01-20', return_date: '2027-01-10' })])
    expect([...m.keys()]).toEqual(['2027-01-20'])
  })
  it('lists a trip and a flight that share a day', () => {
    const m = travelByDate('2027-01-01', '2027-01-31', [t()], places, [flight({ depart_date: '2027-01-15' })])
    expect(m.get('2027-01-15')?.map((e) => e.kind)).toEqual(['trip', 'flight-out'])
  })
})

describe('monthOnlyTrips', () => {
  it('lists planned trips in the month that have no exact dates', () => {
    const rows = [
      trip({ id: 'a', planned_month: '2027-01' }),
      trip({ id: 'b', planned_month: '2027-01', start_date: '2027-01-15' }),
      trip({ id: 'c', planned_month: '2027-02' }),
      trip({ id: 'd', planned_month: '2027-01', status: 'done' }),
      trip({ id: 'e', planned_month: '2027-01', place_id: 'gone' }),
    ]
    expect(monthOnlyTrips('2027-01', rows, places).map((r) => [r.trip.id, r.name])).toEqual([['a', 'Austin']])
  })
})
