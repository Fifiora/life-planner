import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Found } from '../lib/geo'
import { reverseName } from '../lib/geo'
import type { Home } from './MapSearch'
import { SearchResults } from './MapSearch'
import { usePlaceSearch } from './usePlaceSearch'

const round = (n: number) => Math.round(n * 1000) / 1000 // about 100 m: enough for drive times, and not a street address

/**
 * The starting point. It is set once, so when it is set this is a single quiet line with Change; when it is not, two clear
 * choices: use where you are now, or type a city and click it.
 */
export function HomePicker({ home, googleKey = null, onSet }: { home: Home | null; googleKey?: string | null; onSet: (f: Found) => void | Promise<void> }) {
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const s = usePlaceSearch(home, googleKey)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // Suggestions while typing, after a short pause.
  useEffect(() => {
    if (!open || q.trim().length < 3) return
    const id = setTimeout(() => { void s.run(q, { quiet: true }) }, 600)
    return () => clearTimeout(id)
  }, [q, open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(f: Found) {
    await onSet(f)
    setOpen(false)
    setQ('')
    setNote(null)
    s.reset()
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const r = await s.run(q)
    if (r.hits.length === 1 && r.exact) await choose(r.hits[0])
  }

  function useMyLocation() {
    setNote(null)
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setNote('This browser cannot share your location. Type a city instead.')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const at = { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) }
        const label = (await reverseName(at)) ?? 'My location'
        if (!alive.current) return
        setLocating(false)
        await choose({ ...at, label, full: label })
      },
      (err) => {
        if (!alive.current) return
        setLocating(false)
        setNote(err.code === 1 ? 'Location is blocked for this site. Allow it in your browser settings, or type a city.' : 'Could not get your location. Type a city instead.')
      },
      { timeout: 10_000, maximumAge: 600_000 },
    )
  }

  return (
    <div className="home-picker">
      <p className="small" data-testid="home-line">
        {home ? (
          <>
            Starting point: <strong>{home.label}</strong>{' · '}
            <button type="button" className="plain-btn small" aria-expanded={open} onClick={() => { setOpen((o) => !o); setNote(null) }}>{open ? 'Done' : 'Change'}</button>
          </>
        ) : (
          <span className="muted">No starting point yet. Set it once and every place shows its drive and flight time.</span>
        )}
      </p>
      {(!home || open) && (
        <div className="actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-small" disabled={locating} onClick={useMyLocation}>{locating ? 'Finding you…' : 'Use my location'}</button>
          {!home && <button type="button" className="btn btn-small" aria-expanded={open} onClick={() => { setOpen((o) => !o); setNote(null) }}>Type a city</button>}
        </div>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
      {open && (
        <div className="stack">
          <form onSubmit={submit} role="search" className="find-row">
            <label className="sr-only" htmlFor={`${uid}-q`}>Starting city</label>
            <input id={`${uid}-q`} className="input grow" placeholder="Your city or address" autoComplete="off" autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={s.status === 'busy'}>{s.status === 'busy' ? 'Searching…' : 'Search'}</button>
          </form>
          <SearchResults s={s} home={home} onPick={(f) => void choose(f)} label="Starting point results" />
        </div>
      )}
    </div>
  )
}
