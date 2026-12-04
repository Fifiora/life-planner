import { useId, useState, type FormEvent } from 'react'
import type { Flight, Place } from '../types'
import { airportQuery, findPlace } from '../lib/geo'

export type FlightValues = Omit<Flight, 'id'>
type Spot = { lat: number; lng: number } | null

export function FlightForm({ initial, places, home, onSave, onDelete }: { initial?: Partial<Flight>; places: Place[]; home?: { lat: number; lng: number; label: string } | null; onSave: (v: FlightValues) => void; onDelete?: () => void }) {
  const uid = useId()
  const [from, setFrom] = useState(initial?.from_name ?? (initial ? '' : home?.label.split(',')[0] ?? ''))
  const [to, setTo] = useState(initial?.to_name ?? '')
  const [fromSpot, setFromSpot] = useState<Spot>(initial?.from_lat != null && initial?.from_lng != null ? { lat: initial.from_lat, lng: initial.from_lng } : !initial && home ? { lat: home.lat, lng: home.lng } : null)
  const [toSpot, setToSpot] = useState<Spot>(initial?.to_lat != null && initial?.to_lng != null ? { lat: initial.to_lat, lng: initial.to_lng } : null)
  const [depart, setDepart] = useState(initial?.depart_date ?? '')
  const [back, setBack] = useState(initial?.return_date ?? '')
  const [airline, setAirline] = useState(initial?.airline ?? '')
  const [number, setNumber] = useState(initial?.flight_number ?? '')
  const [conf, setConf] = useState(initial?.confirmation ?? '')
  const [cost, setCost] = useState(initial?.cost != null ? String(initial.cost) : '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [placeId, setPlaceId] = useState(initial?.place_id ?? '')
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  async function locate(which: 'from' | 'to') {
    const text = which === 'from' ? from : to
    if (!text.trim()) return setNote(`Type the ${which === 'from' ? 'departure' : 'arrival'} city or airport first`)
    setBusy(true)
    setNote(null)
    try {
      const hit = await findPlace(airportQuery(text))
      if (!hit) return setNote(`Nothing found for ${text.trim()}`)
      ;(which === 'from' ? setFromSpot : setToSpot)({ lat: hit.lat, lng: hit.lng })
      setNote(`${which === 'from' ? 'From' : 'To'} pinned: ${hit.label}`)
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The map lookup is not available right now')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!from.trim() || !to.trim()) return setError('Say where from and where to')
    if (!depart) return setError('Pick the departure date')
    if (back && back < depart) return setError('The return date is before the departure')
    const c = cost.trim() === '' ? null : Number(cost)
    if (c !== null && !(Number.isFinite(c) && c >= 0)) return setError('Cost must be 0 or more')
    setError(null)
    onSave({
      from_name: from.trim(), to_name: to.trim(),
      from_lat: fromSpot?.lat ?? null, from_lng: fromSpot?.lng ?? null, to_lat: toSpot?.lat ?? null, to_lng: toSpot?.lng ?? null,
      depart_date: depart, return_date: back || null, airline: airline.trim() || null, flight_number: number.trim() || null,
      confirmation: conf.trim() || null, cost: c, notes: notes.trim() || null, place_id: placeId || null,
    })
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="row2">
        <div>
          <label className="label" htmlFor={`${uid}-from`}>From (city or airport)</label>
          <input id={`${uid}-from`} className="input" value={from} onChange={(e) => { setFrom(e.target.value); setFromSpot(null) }} />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-to`}>To (city or airport)</label>
          <input id={`${uid}-to`} className="input" value={to} onChange={(e) => { setTo(e.target.value); setToSpot(null) }} />
        </div>
      </div>
      <div className="find-row">
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => locate('from')}>{fromSpot ? 'Re-pin from' : 'Pin from'}</button>
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => locate('to')}>{toSpot ? 'Re-pin to' : 'Pin to'}</button>
        <span className="muted small" role="status">{note ?? (fromSpot && toSpot ? 'Both ends are on the map' : 'Pin both ends to draw the flight on the map')}</span>
      </div>

      <div className="row2">
        <div>
          <label className="label" htmlFor={`${uid}-depart`}>Departs</label>
          <input id={`${uid}-depart`} className="input" type="date" value={depart} onChange={(e) => setDepart(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-back`}>Returns (optional)</label>
          <input id={`${uid}-back`} className="input" type="date" value={back} onChange={(e) => setBack(e.target.value)} />
        </div>
      </div>
      <div className="row2">
        <div>
          <label className="label" htmlFor={`${uid}-airline`}>Airline</label>
          <input id={`${uid}-airline`} className="input" value={airline} onChange={(e) => setAirline(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-number`}>Flight number</label>
          <input id={`${uid}-number`} className="input" value={number} onChange={(e) => setNumber(e.target.value)} />
        </div>
      </div>
      <div className="row2">
        <div>
          <label className="label" htmlFor={`${uid}-conf`}>Confirmation code</label>
          <input id={`${uid}-conf`} className="input" value={conf} onChange={(e) => setConf(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-cost`}>Total cost ($)</label>
          <input id={`${uid}-cost`} className="input" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </div>
      </div>
      <label className="label" htmlFor={`${uid}-place`}>For which place (optional)</label>
      <select id={`${uid}-place`} className="input" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
        <option value="">None</option>
        {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <label className="label" htmlFor={`${uid}-notes`}>Notes</label>
      <input id={`${uid}-notes`} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />

      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className="btn btn-primary">Save</button>
        {onDelete && !confirming && <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>Delete</button>}
        {onDelete && confirming && (
          <>
            <button type="button" className="btn btn-danger" onClick={onDelete}>Yes, delete</button>
            <button type="button" className="btn" onClick={() => setConfirming(false)}>Cancel</button>
          </>
        )}
      </div>
    </form>
  )
}
