import { Link } from 'react-router-dom'
import { useHousehold } from '../data/household'
import { useTable } from '../data/useTable'
import { nextUp } from '../lib/tripDates'
import type { Flight, Place, TripPlan } from '../types'

/** The next trip or flight and how far away it is. Renders nothing when nothing is coming up. */
export function TripCountdown({ today }: { today: string }) {
  const { readOnly } = useHousehold()
  const trips = useTable<TripPlan>('trip_plans')
  const places = useTable<Place>('places')
  const flights = useTable<Flight>('flights')
  const next = nextUp(trips.rows, places.rows, flights.rows, today)
  if (!next) return null
  return (
    <section className="card" aria-label="Next trip">
      <div className="card-head">
        <div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Coming up</h2></div>
        <Link to={next.to}>Open</Link>
      </div>
      <p><strong>{next.headline}</strong></p>
      {next.detail && <p className="muted small">{next.detail}</p>}
      {next.needsDate && !readOnly && <p className="small"><Link to={next.to}>Pick a date</Link></p>}
    </section>
  )
}
