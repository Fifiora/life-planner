import { useState } from 'react'
import { isDate } from '../lib/calendar'
import { MAX_TRIP_DAYS, tripLabel } from '../lib/tripDates'
import { daysBetween } from '../lib/dates'
import type { TripPlan } from '../types'

/** The dates of one trip: read-only text in a shared copy, otherwise a start and end with Save and Clear. */
export function TripDates({ trip, readOnly, onSave }: { trip: TripPlan; readOnly: boolean; onSave: (patch: Partial<TripPlan>) => void | Promise<void> }) {
  const [start, setStart] = useState(trip.start_date ?? '')
  const [end, setEnd] = useState(trip.end_date ?? '')
  const [error, setError] = useState<string | null>(null)

  if (readOnly) return <p className="muted">{tripLabel(trip)}</p>

  async function save() {
    if (!isDate(start)) return setError('Pick a start date.')
    if (end && !isDate(end)) return setError('That end date is not valid.')
    if (end && end < start) return setError("The end date can't be before the start date.")
    if (end && daysBetween(start, end) > MAX_TRIP_DAYS) return setError(`A trip can be at most ${MAX_TRIP_DAYS} days.`)
    setError(null)
    await onSave({ start_date: start, end_date: end || null, planned_month: start.slice(0, 7) })
  }

  async function clear() {
    setStart('')
    setEnd('')
    setError(null)
    await onSave({ start_date: null, end_date: null })
  }

  return (
    <div>
      <p className="muted">{tripLabel(trip)}</p>
      <label className="label" htmlFor="trip-start">Start date</label>
      <input id="trip-start" className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      <label className="label" htmlFor="trip-end">End date (optional)</label>
      <input id="trip-end" className="input" type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={save}>Save dates</button>
        {(trip.start_date || trip.end_date) && <button type="button" className="btn" onClick={clear}>Clear dates</button>}
      </div>
    </div>
  )
}
