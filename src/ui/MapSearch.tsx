import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { driveRoute, duration, estimateDriveHours, flightMinutes, googleDirections, miles, milesBetween, type Found, type LatLng, type Route } from '../lib/geo'

import { usePlaceSearch, type PlaceSearch } from './usePlaceSearch'

export interface Home extends LatLng { label: string }

/** The status line and the list of matches for a search. A guess (no exact match) is always listed so a person confirms it. */
export function SearchResults({ s, home, onPick, onArea, label = 'Search results', alwaysList = false }: { s: PlaceSearch; home: LatLng | null; onPick: (f: Found) => void; /** Choosing an area zooms the map there so the exact spot can be tapped. */ onArea?: (f: Found, typed: string) => void; label?: string; alwaysList?: boolean }) {
  const area = s.status === 'found' && s.area
  const guess = s.status === 'found' && !s.exact && !s.area
  return (
    <>
      {s.googleError && <p className="muted small" role="status">{s.googleError} Showing OpenStreetMap results instead.</p>}
      {s.status === 'busy' && <p className="muted small" role="status">Searching…{s.trying ? ` trying “${s.trying}”` : ''}</p>}
      {(s.status === 'error' || s.status === 'offline' || (s.status === 'idle' && s.message)) && <p className="muted small" role="status">{s.message}</p>}
      {s.status === 'empty' && <p className="muted small" role="status">Nothing found for “{s.typed}”. Try the town or city, or add the state (for example “Moab, Utah”).</p>}
      {area && <p className="small" role="status">Could not find “{s.typed}” itself. Did you mean the area “{s.used}”? Choose it to zoom the map there, then tap the exact spot.</p>}
      {guess && <p className="small" role="status">No exact match for “{s.typed}”. {s.used === s.typed ? 'Closest matches:' : <>Closest matches for “{s.used}”:</>}</p>}
      {s.status === 'found' && (guess || area || alwaysList || s.suggest || s.hits.length > 1) && (
        <ul className="list search-results" aria-label={label}>
          {s.hits.map((r) => (
            <li key={`${r.lat},${r.lng}`} className="list-row">
              <button type="button" className="plain-btn grow result-btn" onClick={() => (area && onArea ? onArea(r, s.typed) : onPick(r))}>{r.full}{area ? ' · zoom here' : ''}</button>
              {home && <span className="muted small">{miles(milesBetween(home, r))}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Search the world for a place, see how far it is from home, and keep it as been / wishlist / going / home. */
export function MapSearch({
  home, googleKey = null, onSelect, onSetHome, onAdd, onDropPin, onArea, dropped,
}: {
  home: Home | null
  /** With a Google key saved in Settings, results come from Google Maps. */
  googleKey?: string | null
  /** Start "tap the map" mode for a place that search could not find. */
  onDropPin: (label: string) => void
  /** Zoom the map to an area and start "tap the map" mode for the place that was typed. */
  onArea: (area: Found, label: string) => void
  /** A spot the person tapped on the map; it becomes the selected place. */
  dropped: { found: Found; n: number } | null
  onSelect: (f: Found | null) => void
  onSetHome: (f: Found) => void
  onAdd: (f: Found, kind: 'wish' | 'been' | 'going', driveHours: number) => void
}) {
  const uid = useId()
  const [q, setQ] = useState('')
  const s = usePlaceSearch(home, googleKey)
  const [picked, setPicked] = useState<Found | null>(null)
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [route, setRoute] = useState<Route | null | 'loading' | 'failed'>(null)

  // The driving route from the starting point to the chosen place.
  useEffect(() => {
    if (!picked || !home) { setRoute(null); return }
    let alive = true
    setRoute('loading')
    driveRoute(home, picked).then((r) => alive && setRoute(r), () => alive && setRoute('failed'))
    return () => { alive = false }
  }, [picked, home?.lat, home?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  // Suggestions as you type (Google with a key, otherwise Photon): a short pause after typing, at least 3 letters.
  useEffect(() => {
    if (picked) return
    const t = q.trim()
    if (t.length < 3) return
    typing.current = setTimeout(() => { void s.run(t, { quiet: true }) }, 600)
    return () => { if (typing.current) clearTimeout(typing.current) }
  }, [q, googleKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function search(e: FormEvent) {
    e.preventDefault()
    if (typing.current) clearTimeout(typing.current)
    setPicked(null)
    onSelect(null)
    const r = await s.run(q)
    if (r.hits.length === 1 && r.exact) pick(r.hits[0])
  }

  function pick(f: Found) {
    setPicked(f)
    s.reset()
    onSelect(f)
  }

  // A spot tapped on the map arrives here as the selected place.
  useEffect(() => {
    if (dropped) pick(dropped.found)
  }, [dropped?.n]) // eslint-disable-line react-hooks/exhaustive-deps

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
        <input id={`${uid}-q`} className="input grow" placeholder="Search a city, address or landmark" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={s.status === 'busy'}>{s.status === 'busy' ? 'Searching…' : 'Search'}</button>
      </form>
      {!googleKey && <p className="muted small">Search uses free OpenStreetMap data and suggests places as you type. For Google Maps results, add a Google key in <a href="#/settings">Settings</a>.</p>}
      <SearchResults s={s} home={home} onPick={pick} onArea={(f, typed) => { s.reset(); onArea(f, typed.split(',')[0].trim()) }} />
      {s.status === 'empty' && <button type="button" className="btn btn-small" onClick={() => { onDropPin(s.typed); s.reset() }}>Drop a pin on the map</button>}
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
