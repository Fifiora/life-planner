import type { Place } from '../types'
import { KIND_LABEL, type Unpinned } from '../lib/mapPins'

/** Saved places that have no spot on the map yet: find each one, or look up several at once. */
export function UnpinnedPlaces({ items, missed, note, locating, canLocateAll, locateCount, onFind, onLocateAll }: {
  items: Unpinned[]
  /** Places the last batch lookup could not find (shown as "not found"). */
  missed: (p: Place) => boolean
  note: string | null
  locating: boolean
  canLocateAll: boolean
  locateCount: number
  onFind: (p: Place) => void
  onLocateAll: () => void
}) {
  if (items.length === 0) return null
  return (
    <div className="unpinned" role="group" aria-label="Places not on the map yet">
      <p className="small">{items.length === 1 ? "1 place isn't on the map yet." : `${items.length} places aren't on the map yet.`}{note ? ` ${note}` : ''}</p>
      <div className="unpinned-chips">
        {items.map(({ place, kind }) => (
          <button key={place.id} type="button" className="legend-chip" onClick={() => onFind(place)}>
            <span className={`map-pin ${kind}`}><i /></span>{place.name} · {KIND_LABEL[kind]}{missed(place) ? ' · not found' : ''} · Find on map
          </button>
        ))}
      </div>
      {canLocateAll && <div><button type="button" className="btn btn-small" disabled={locating} onClick={onLocateAll}>{locating ? 'Locating…' : `Locate them (${locateCount})`}</button></div>}
    </div>
  )
}
