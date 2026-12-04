import { useId, useState, type FormEvent } from 'react'
import { estimateDriveHours, findPlaces, miles, milesBetween, type Found, type LatLng } from '../lib/geo'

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

  function add(f: Found, kind: 'wish' | 'been' | 'going', hours: number) {
    onAdd(f, kind, hours)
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
          <span className="small block-text">
            {away != null ? `${miles(away)} from ${home!.label} (straight line, about ${estimateDriveHours(away)} h by road)` : 'Set a starting point to see how far it is.'}
          </span>
          <div className="actions">
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'wish', away != null ? estimateDriveHours(away) : 0)}>Add to wishlist</button>
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'going', away != null ? estimateDriveHours(away) : 0)}>Going here</button>
            <button type="button" className="btn btn-small" onClick={() => add(picked, 'been', away != null ? estimateDriveHours(away) : 0)}>We have been here</button>
            <button type="button" className="btn btn-small" onClick={() => { onSetHome(picked); setPicked(null); onSelect(null) }}>Use as starting point</button>
            <button type="button" className="plain-btn small" onClick={() => { setPicked(null); onSelect(null) }}>Clear</button>
          </div>
        </div>
      )}
    </div>
  )
}
