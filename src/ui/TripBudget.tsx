import { useState, type FormEvent } from 'react'
import { useHousehold } from '../data/household'
import { useSettings } from '../data/useSettings'
import { useTable } from '../data/useTable'
import { fuelPrefs, routeKey, SOURCE_NOTE } from '../lib/fuel'
import { driveRoute, miles, type LatLng } from '../lib/geo'
import { money, shortDate } from '../lib/format'
import { tripBudget } from '../lib/tripBudget'
import type { Flight, Place, TripCost, TripPlan } from '../types'

/** What the trip costs: gas, the flights logged for it, and extras added by hand. */
export function TripBudget({ trip, place, home, onDrive }: { trip: TripPlan; place: Place | undefined; home: LatLng | null; onDrive: (drive: boolean) => void | Promise<void> }) {
  const { me, readOnly } = useHousehold()
  const flights = useTable<Flight>('flights')
  const costs = useTable<TripCost>('trip_costs')
  const places = useTable<Place>('places')
  const settings = useSettings()
  const prefs = fuelPrefs(settings.get)
  const b = tripBudget(trip, place, flights.rows, costs.rows, home, prefs)
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function addCost(e: FormEvent) {
    e.preventDefault()
    const n = Number(amount)
    if (!label.trim()) return setError('Say what it is for.')
    if (amount.trim() === '' || !Number.isFinite(n) || n <= 0) return setError('Enter an amount above zero.')
    setError(null)
    await costs.insert({ trip_id: trip.id, label: label.trim(), amount: Math.round(n * 100) / 100, added_by: me.id })
    setLabel('')
    setAmount('')
  }

  async function getRoad() {
    if (!home || !place || place.lat == null || place.lng == null || busy) return
    setBusy(true)
    setNote(null)
    try {
      const r = await driveRoute(home, { lat: place.lat, lng: place.lng })
      if (!r) setNote('No road route was found to that place.')
      else await places.update(place.id, { route_miles: Math.round(r.miles * 10) / 10, route_key: routeKey(home, { lat: place.lat, lng: place.lng }) })
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The route service is not available right now')
    } finally {
      setBusy(false)
    }
  }

  const canRoad = !readOnly && home && place && place.lat != null && place.lng != null && b.fuel?.source !== 'road'

  return (
    <section className="card">
      <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Budget</h2></div></div>

      <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <input type="checkbox" className="tick" checked={b.driving} disabled={readOnly} onChange={(e) => onDrive(e.target.checked)} /> We're driving
      </label>
      {b.driving && (b.fuel ? (
        <p>
          Gas, round trip: <strong>~{money(b.fuel.cost)}</strong>
          <span className="muted small block-text">{miles(b.fuel.miles)} each way, {SOURCE_NOTE[b.fuel.source]} · {prefs.mpg} mpg at {money(prefs.price)} a gallon</span>
        </p>
      ) : <p className="muted small">Add a drive time or pin the place on the map to estimate gas.</p>)}
      {canRoad && <p className="small"><button type="button" className="plain-btn" disabled={busy} onClick={getRoad}>{busy ? 'Looking up the road distance…' : 'Get the road distance'}</button></p>}
      {note && <p className="muted small" role="status">{note}</p>}

      {b.flights.length > 0 && (
        <>
          <h3 className="mt">Flights</h3>
          <ul className="list">
            {b.flights.map((f) => (
              <li key={f.id} className="list-row">
                <span className="grow">{f.from_name} to {f.to_name}<span className="muted small block-text">{shortDate(f.depart_date)}{f.airline ? ` · ${f.airline}` : ''}</span></span>
                <span>{f.cost ? money(f.cost) : <span className="muted small">no cost logged</span>}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt">Other costs</h3>
      {b.extras.length === 0 ? <p className="muted small">{readOnly ? 'No other costs added.' : 'Hotel, food, tickets: add what you expect to spend.'}</p> : (
        <ul className="list">
          {b.extras.map((c) => (
            <li key={c.id} className="list-row">
              <span className="grow">{c.label}</span>
              <span>{money(c.amount)}</span>
              {!readOnly && <button type="button" className="icon-btn" aria-label={`Remove ${c.label}`} onClick={() => costs.remove(c.id)}>✕</button>}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <form onSubmit={addCost} noValidate className="mt">
          <div className="row2">
            <div>
              <label className="label" htmlFor="cost-label">What for</label>
              <input id="cost-label" className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="cost-amount">Amount ($)</label>
              <input id="cost-amount" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          {error && <p className="error small" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary block mt">Add cost</button>
        </form>
      )}

      <p className="mt"><strong>Total: ~{money(b.total)}</strong></p>
      {place?.est_cost ? <p className="muted small">You noted about {money(place.est_cost)} for this place.</p> : null}
    </section>
  )
}
