import { Link, useParams } from 'react-router-dom'
import { useHousehold } from '../data/household'
import { useSettings } from '../data/useSettings'
import { useTable } from '../data/useTable'
import { duration, googleDirections } from '../lib/geo'
import type { Place, TripPlan } from '../types'
import { PageHead } from '../ui/PageHead'
import { TripBudget } from '../ui/TripBudget'
import { TripDates } from '../ui/TripDates'
import { TripNotes } from '../ui/TripNotes'
import { PackingList } from '../ui/PackingList'
import { PlaceJournal } from '../ui/PlaceJournal'

/** One trip, opened from the Trip plan list or the Today card. */
export default function TripPage() {
  const { id } = useParams()
  const { readOnly } = useHousehold()
  const trips = useTable<TripPlan>('trip_plans')
  const places = useTable<Place>('places')
  const settings = useSettings()
  const trip = trips.rows.find((t) => t.id === id)
  const place = trip ? places.rows.find((p) => p.id === trip.place_id) : undefined

  if (!trip) {
    return (
      <div className="stack">
        <PageHead title="Trip" />
        <section className="card">
          <p>This trip was removed.</p>
          <p><Link to="/travel">Back to Travel</Link></p>
        </section>
      </div>
    )
  }

  const hLat = Number(settings.get('home_lat'))
  const hLng = Number(settings.get('home_lng'))
  const hasHome = Boolean(settings.get('home_lat') && settings.get('home_lng')) && Number.isFinite(hLat) && Number.isFinite(hLng)
  const home = hasHome ? { lat: hLat, lng: hLng } : null
  const directions = hasHome && place && place.lat != null && place.lng != null ? googleDirections(home as { lat: number; lng: number }, { lat: place.lat, lng: place.lng }) : null

  return (
    <div className="stack">
      <PageHead title={place?.name ?? 'Unknown place'} sub={place && place.drive_hours > 0 ? `${duration(place.drive_hours * 60)} drive` : undefined} />
      <p><Link to="/travel">Back to Travel</Link></p>
      <section className="card">
        <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Dates</h2></div></div>
        <TripDates key={`${trip.start_date ?? ''}|${trip.end_date ?? ''}`} trip={trip} readOnly={readOnly} onSave={(patch) => trips.update(trip.id, patch)} />
        {directions && <p className="small"><a href={directions} target="_blank" rel="noreferrer">Directions in Google Maps</a></p>}
      </section>
      <TripBudget trip={trip} place={place} home={home} onDrive={(drive) => trips.update(trip.id, { drive })} />
      <PackingList tripId={trip.id} />
      <TripNotes trip={trip} readOnly={readOnly} onSave={(patch) => trips.update(trip.id, patch)} />
      {trip.status === 'done' && place && (
        <section className="card">
          <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Journal</h2></div></div>
          <PlaceJournal place={place} />
        </section>
      )}
    </div>
  )
}
