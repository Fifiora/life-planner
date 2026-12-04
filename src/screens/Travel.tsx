import { useState } from 'react'
import { useTable } from '../data/useTable'
import { monthKeyCT, todayCT } from '../lib/dates'
import { money, monthLabel } from '../lib/format'
import { tripRhythm } from '../lib/trips'
import { sortPlaces, tierFor } from '../lib/travel'
import type { Flight, Place, TripPlan } from '../types'
import { EmptyState } from '../ui/EmptyState'
import { PageHead } from '../ui/PageHead'
import { PlaceForm } from '../ui/PlaceForm'
import { Sheet } from '../ui/Sheet'
import { TripTimeline } from '../ui/TripTimeline'
import { Icon } from '../ui/Icon'
import { FlightForm } from '../ui/FlightForm'
import { TravelMap, type MapArc, type MapPin } from '../ui/TravelMap'
import { distanceKm } from '../lib/geo'

export default function Travel() {
  const places = useTable<Place>('places')
  const trips = useTable<TripPlan>('trip_plans')
  const flights = useTable<Flight>('flights')
  const [addingFlight, setAddingFlight] = useState(false)
  const [editingFlight, setEditingFlight] = useState<Flight | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)
  const [planning, setPlanning] = useState<Place | null>(null)
  const [month, setMonth] = useState(monthKeyCT())

  const sorted = sortPlaces(places.rows)
  const rhythm = tripRhythm(trips.rows, places.rows, todayCT())
  const monthly = sorted.filter((p) => tierFor(p.drive_hours) === 'monthly')
  const quarterly = sorted.filter((p) => tierFor(p.drive_hours) === 'quarterly')
  const thisMonth = trips.rows.filter((t) => t.planned_month === monthKeyCT() && t.status === 'planned')

  const today = todayCT()
  const upcomingFlights = flights.rows.filter((f) => (f.return_date ?? f.depart_date) >= today).sort((a, b) => a.depart_date.localeCompare(b.depart_date))
  const pastFlights = flights.rows.filter((f) => (f.return_date ?? f.depart_date) < today).sort((a, b) => b.depart_date.localeCompare(a.depart_date))
  const pins: MapPin[] = places.rows
    .filter((p) => p.lat != null && p.lng != null)
    .map((p) => ({ id: p.id, label: p.name, lat: p.lat as number, lng: p.lng as number, kind: p.visited ? 'visited' : 'place' }))
  const arcs: MapArc[] = flights.rows
    .filter((f) => f.from_lat != null && f.from_lng != null && f.to_lat != null && f.to_lng != null)
    .map((f) => ({ id: f.id, label: `${f.from_name} to ${f.to_name}`, from: { lat: f.from_lat as number, lng: f.from_lng as number }, to: { lat: f.to_lat as number, lng: f.to_lng as number } }))
  const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  const renderFlight = (f: Flight) => {
    const km = f.from_lat != null && f.from_lng != null && f.to_lat != null && f.to_lng != null ? distanceKm({ lat: f.from_lat, lng: f.from_lng }, { lat: f.to_lat, lng: f.to_lng }) : null
    const forPlace = f.place_id ? places.rows.find((p) => p.id === f.place_id)?.name : null
    return (
      <li key={f.id} className="list-row">
        <Icon name="plane" size="lg" />
        <span className="grow">
          <button type="button" className="plain-btn" onClick={() => setEditingFlight(f)}>
            <strong>{f.from_name} to {f.to_name}</strong>
          </button>
          <span className="muted small block-text">
            {shortDate(f.depart_date)}{f.return_date ? ` – ${shortDate(f.return_date)}` : ''}
            {f.airline || f.flight_number ? ` · ${[f.airline, f.flight_number].filter(Boolean).join(' ')}` : ''}
            {f.cost ? ` · ${money(f.cost)}` : ''}
            {km ? ` · ${Math.round(km * 0.621371).toLocaleString()} mi` : ''}
          </span>
          {(forPlace || f.confirmation) && <span className="muted small block-text">{[forPlace ? `For ${forPlace}` : null, f.confirmation ? `Confirmation ${f.confirmation}` : null].filter(Boolean).join(' · ')}</span>}
          {f.notes && <span className="muted small block-text">{f.notes}</span>}
        </span>
      </li>
    )
  }

  async function toggleTrip(t: TripPlan) {
    const done = t.status !== 'done'
    await trips.update(t.id, { status: done ? 'done' : 'planned' })
    await places.update(t.place_id, { visited: done })
  }

  const renderPlace = (p: Place) => (
    <li key={p.id} className="list-row">
      <span className="pill">#{p.rank}</span>
      <span className="grow">
        <button type="button" className="plain-btn" onClick={() => setEditing(p)}>
          <strong style={{ textDecoration: p.visited ? 'line-through' : undefined }}>{p.name}</strong>
        </button>
        <span className="muted small block-text">{p.drive_hours} h drive{p.est_cost ? ` · ~${money(p.est_cost)}` : ''}{p.visited ? ' · visited' : ''}</span>
        {p.notes && <span className="muted small block-text">{p.notes}</span>}
      </span>
      <button type="button" className="btn btn-small" onClick={() => { setPlanning(p); setMonth(monthKeyCT()) }}>Plan</button>
    </li>
  )

  return (
    <div className="stack">
      <PageHead title="Travel" sub="A trip within 6 hours each month, a bigger one every 3." />

      <section className="card">
        <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Trip rhythm</h2></div></div>
        {([['Monthly trip (up to 6 h)', rhythm.monthly], ['Big trip (every 3 months)', rhythm.quarterly]] as const).map(([label, r]) => {
          const suggested = places.rows.find((p) => p.id === r.suggestion)
          return (
            <div key={label} className="list-row">
              <span className="grow">
                <strong>{label}</strong>
                <span className="muted small block-text">
                  {r.lastDone ? `Last: ${monthLabel(r.lastDone)}` : 'No trip yet'} · next due {monthLabel(r.dueMonth)}
                </span>
                {suggested && <span className="small block-text">Suggested: {suggested.name}</span>}
              </span>
              <span className={`badge ${r.status === 'upcoming' ? 'ok' : 'bad'}`}>{r.status === 'upcoming' ? 'On track' : r.status === 'due' ? 'Due now' : 'Overdue'}</span>
            </div>
          )
        })}
      </section>

      <section className="card">
        <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>This month</h2></div></div>
        {thisMonth.length > 0 ? (
          <p><Icon name="suitcase" /> {thisMonth.map((t) => places.rows.find((p) => p.id === t.place_id)?.name).filter(Boolean).join(', ')}</p>
        ) : (
          <p className="muted">No trip planned this month yet.</p>
        )}
      </section>

      <section className="card wide">
        <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Map</h2></div></div>
        <TravelMap pins={pins} arcs={arcs} />
        <p className="muted small">Drag to move, use + and − to zoom. Places show once you pin them; flights show once both ends are pinned.</p>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Flights</h2></div>
          <button type="button" className="add-btn" aria-label="Add flight" onClick={() => setAddingFlight(true)}>+</button>
        </div>
        {flights.rows.length === 0 ? (
          <EmptyState icon={<Icon name="plane" size="xl" />} title="No flights yet" description="Log a flight, with dates, airline and confirmation, and it is drawn on the map." actionLabel="Add a flight" onAction={() => setAddingFlight(true)} />
        ) : (
          <>
            {upcomingFlights.length > 0 ? <ul className="list">{upcomingFlights.map(renderFlight)}</ul> : <p className="muted small">Nothing upcoming.</p>}
            {pastFlights.length > 0 && (
              <>
                <h3 className="mt">Past flights</h3>
                <ul className="list">{pastFlights.map(renderFlight)}</ul>
              </>
            )}
          </>
        )}
      </section>

      <section className="card">
        <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Trip plan</h2></div></div>
        <TripTimeline trips={trips.rows} places={places.rows} onToggleDone={toggleTrip} onRemove={(t) => trips.remove(t.id)} />
      </section>

      <section className="card">
        <div className="card-head">
          <div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Places to go</h2></div>
          <button type="button" className="add-btn" aria-label="Add place" onClick={() => setAdding(true)}>+</button>
        </div>
        {places.rows.length === 0 ? (
          <EmptyState icon={<Icon name="pin" size="xl" />} title="Start your wishlist" description="Add places and how long they are to drive." actionLabel="Add a place" onAction={() => setAdding(true)} />
        ) : (
          <>
            <h3 className="mt">Monthly · up to 6 hours</h3>
            {monthly.length ? <ul className="list">{monthly.map(renderPlace)}</ul> : <p className="muted small">None yet.</p>}
            <h3 className="mt">Every 3 months · farther</h3>
            {quarterly.length ? <ul className="list">{quarterly.map(renderPlace)}</ul> : <p className="muted small">None yet.</p>}
          </>
        )}
      </section>

      <Sheet open={addingFlight} onClose={() => setAddingFlight(false)} title="Add a flight">
        <FlightForm places={places.rows} onSave={async (v) => { await flights.insert(v); setAddingFlight(false) }} />
      </Sheet>
      <Sheet open={editingFlight !== null} onClose={() => setEditingFlight(null)} title="Edit flight">
        {editingFlight && (
          <FlightForm
            key={editingFlight.id}
            initial={editingFlight}
            places={places.rows}
            onSave={async (v) => { await flights.update(editingFlight.id, v); setEditingFlight(null) }}
            onDelete={async () => { await flights.remove(editingFlight.id); setEditingFlight(null) }}
          />
        )}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a place">
        <PlaceForm onSave={async (v) => { await places.insert(v); setAdding(false) }} />
      </Sheet>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Edit place">
        {editing && (
          <PlaceForm
            key={editing.id}
            initial={editing}
            onSave={async (v) => { await places.update(editing.id, v); setEditing(null) }}
            onDelete={async () => { await places.remove(editing.id); setEditing(null) }}
          />
        )}
      </Sheet>
      <Sheet open={planning !== null} onClose={() => setPlanning(null)} title={`Plan ${planning?.name ?? 'trip'}`}>
        <label className="label" htmlFor="trip-month">Month</label>
        <input id="trip-month" className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!month}
            onClick={async () => {
              if (planning && month) await trips.insert({ place_id: planning.id, planned_month: month, status: 'planned' })
              setPlanning(null)
            }}
          >Add to plan</button>
        </div>
      </Sheet>
    </div>
  )
}
