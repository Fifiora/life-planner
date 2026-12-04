import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Place } from '../types'
import type { Found, LatLng } from '../lib/geo'
import { SearchResults } from './MapSearch'
import { usePlaceSearch } from './usePlaceSearch'

/** Put an existing place on the map: search for it (the name is already filled in), pick the right match, or tap the map yourself. */
export function PinPlaceSheet({ place, home, googleKey = null, onPin, onDrop, onArea }: { place: Place; home: LatLng | null; googleKey?: string | null; onPin: (f: Found) => void; onDrop: () => void; onArea: (area: Found) => void }) {
  const uid = useId()
  const [q, setQ] = useState(place.name)
  const s = usePlaceSearch(home, googleKey)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void s.run(place.name)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: FormEvent) {
    e.preventDefault()
    void s.run(q)
  }

  return (
    <div>
      <form onSubmit={submit} role="search" className="find-row">
        <label className="sr-only" htmlFor={`${uid}-q`}>Search for this place</label>
        <input id={`${uid}-q`} className="input grow" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={s.status === 'busy'}>{s.status === 'busy' ? 'Searching…' : 'Search'}</button>
      </form>
      <SearchResults s={s} home={home} onPick={onPin} onArea={(f) => onArea(f)} label="Matches" alwaysList />
      <div className="actions">
        <button type="button" className="btn" onClick={onDrop}>Tap the map to place it</button>
      </div>
    </div>
  )
}
