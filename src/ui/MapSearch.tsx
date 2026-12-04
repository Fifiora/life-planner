import { useEffect, useId, useState, type FormEvent } from 'react'
import { driveRoute, duration, estimateDriveHours, findPlaces, flightMinutes, googleDirections, miles, milesBetween, type Found, type LatLng, type Route } from '../lib/geo'

export interface Home extends LatLng { label: string }

/** Search the world for a place, see how far it is from home, and keep it as been / wishlist / going / home. */
export function MapSearch({
  home, onSelect, onSetHome, onAdd,
}: {
  home: Home | null
  onSelect: (f: Found | null) => void
  onSetHome: (f: Found) => void
  onAdd: (f: Found, kind: 'wish' | 'been' | 'going', driveHours: number) => void
}) {
  const uid = useId()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Found[]>([])
  const [picked, setPicked] = useState<Found | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [route, setRoute] = useState<Route | null | 'loading' | 'failed'>(null)

  // The driving route from the starting point to the chosen place.
  useEffect(() => {
    if (!picked || !home) { setRoute(null); return }
    let alive = true
    setRoute('loading')
    driveRoute(home, picked).then((r) => alive && setRoute(r), () => alive && setRoute('failed'))
    return () => { alive = false }
  }, [picked, home?.lat, home?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  async function search(e: FormEvent) {
    e.preventDefault()
    if (!q.trim()) return setNote('Type a place to search for')
    setBusy(true)
    setNote(null)
    setPicked(null)
    onSelect(null)
    try {
      const hits = await findPlaces(q)
      setResults(hits)
      if (hits.length === 0) setNote('Nothing found for that search')
      else if (hits.length === 1) pick(hits[0])
    } catch (err) {
      setResults([])
      setNote(err instanceof Error ? err.message : 'The map lookup is not available right now')
    } finally {
      setBusy(false)
    }
  }

  function pick(f: Found) {
    setPicked(f)
    setResults([])
    onSelect(f)
  }

  const roadHours = route && typeof route === 'object' ? Math.round((route.minutes / 60) * 10) / 10 : null

  function add(f: Found, kind: 'wish' | 'been' | 'going') {
    onAdd(f, kind, roadHours ?? (home ? estimateDriveHours(milesBetween(home, f)) : 0))
    setPicked(null)
    setQ('')
  }

  const away = picked && home ? milesBetween(home, picked) : null

  return (
    <div className="map-search">
      <form onSubmit={search} role="search" className="find-row">
        <label className="sr-only" htmlFor={`${uid}-q`}>Search for a place</label>
        <input id={`${uid}-q`} className="input grow" placeholder="Search a city, address or landmark" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
      </form>
      {note && <p className="muted small" role="status">{note}</p>}
      {results.length > 1 && (
        <ul className="list search-results" aria-label="Search results">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`} className="list-row">
              <button type="button" className="plain-btn grow" onClick={() => pick(r)}>{r.full}</button>
              {home && <span className="muted small">{miles(milesBetween(home, r))}</span>}
            </li>
          ))}
        </ul>
      )}
      {picked && (
        <div className="found-card" aria-label="Selected place">
          <strong>{picked.label}</strong>
          <span className="muted small block-text">{picked.full}</span>
          {home && away != null ? (
            <div className="trip-times" aria-label={`From ${home.label}`}>
              <span className="block-text small">From {home.label}</span>
              <span className="block-text">
                <strong>Drive</strong>{' '}
                {route === 'loading' ? 'working it out…' : route && typeof route === 'object' ? `${duration(route.minutes)} (${miles(route.miles)} by road)` : route === 'failed' ? 'not available right now' : 'no road route'}
              </span>
              <span className="block-text"><strong>Flight</strong> about {duration(flightMinutes(away))} gate to gate ({miles(away)} straight line)</span>
              <span className="muted small block-text">Drive time uses OpenStreetMap roads without live traffic. Flight time is a typical estimate, not a schedule.</span>
              <a className="small" href={googleDirections(home, picked)} target="_blank" rel="noreferrer">Compare in Google Maps</a>
            </div>
          ) : (
            <span className="small block-text">Set a starting point to see the drive and flight time.</span>
          )}
          <div className="actions">
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'wish')}>Add to wishlist</button>
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'going')}>Going here</button>
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'been')}>We have been here</button>
            <button type="button" className="btn btn-small" onClick={() => { onSetHome(picked); setPicked(null); onSelect(null) }}>Use as starting point</button>
            <button type="button" className="plain-btn small" onClick={() => { setPicked(null); onSelect(null) }}>Clear</button>
          </div>
        </div>
      )}
    </div>
  )
}
