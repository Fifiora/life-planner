import { Link } from 'react-router-dom'
import { tripLabel, tripWindow } from '../lib/tripDates'
import type { Place, TripPlan } from '../types'
import { EmptyState } from './EmptyState'
import { Icon } from './Icon'

export function TripTimeline({
  trips,
  places,
  onToggleDone,
  onRemove,
  onShow,
  onLocate,
}: {
  trips: TripPlan[]
  places: Place[]
  onToggleDone: (t: TripPlan) => void
  onRemove: (t: TripPlan) => void
  /** Fly the map to a place that is pinned. */
  onShow?: (p: Place) => void
  /** Open the "find it on the map" sheet for a place that is not pinned yet. */
  onLocate?: (p: Place) => void
}) {
  if (trips.length === 0) {
    return <EmptyState icon={<Icon name="map" size="xl" />} title="No trips planned" description="Pick a place below and give it a month." />
  }
  const key = (t: TripPlan) => { const w = tripWindow(t); return w.dated ? w.start : w.month }
  const sorted = [...trips].sort((a, b) => key(a).localeCompare(key(b)))
  return (
    <ul className="list">
      {sorted.map((t) => {
        const place = places.find((p) => p.id === t.place_id)
        const done = t.status === 'done'
        return (
          <li key={t.id} className="list-row" style={{ ['--accent' as string]: 'var(--travel)' }}>
            <button
              type="button"
              className={`check${done ? ' on' : ''}`}
              aria-pressed={done}
              aria-label={`${done ? 'Undo' : 'Mark'} trip to ${place?.name ?? 'place'} ${done ? '' : 'done'}`.trim()}
              onClick={() => onToggleDone(t)}
            >{done ? '✓' : ''}</button>
            <span className="grow">
              <Link to={`/travel/trip/${t.id}`}><strong>{place?.name ?? 'Unknown place'}</strong></Link>
              <span className="muted small block-text">{tripLabel(t)}</span>
              {place && place.lat != null && place.lng != null && onShow && <button type="button" className="plain-btn small" onClick={() => onShow(place)}>Show on map</button>}
              {place && (place.lat == null || place.lng == null) && onLocate && (
                <span className="muted small block-text">Not on the map yet · <button type="button" className="plain-btn small" onClick={() => onLocate(place)}>Find on map</button></span>
              )}
            </span>
            <button type="button" className="icon-btn" aria-label="Remove trip" onClick={() => onRemove(t)}>✕</button>
          </li>
        )
      })}
    </ul>
  )
}
