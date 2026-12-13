import { useEffect, useRef, useState } from 'react'
import { useTable } from '../data/useTable'
import { monthKeyCT, todayCT } from '../lib/dates'
import { money, monthLabel } from '../lib/format'
import { tripRhythm } from '../lib/trips'
import { sortPlaces, tierFor } from '../lib/travel'
import type { Flight, Place, TripCost, TripItem, TripPlan } from '../types'
import { EmptyState } from '../ui/EmptyState'
import { PageHead } from '../ui/PageHead'
import { PlaceForm } from '../ui/PlaceForm'
import { Sheet } from '../ui/Sheet'
import { TripTimeline } from '../ui/TripTimeline'
import { Icon } from '../ui/Icon'
import { FlightForm } from '../ui/FlightForm'
import { TravelMap, type MapArc, type MapPin } from '../ui/TravelMap'
import { MapSearch, type Home } from '../ui/MapSearch'
import { distanceKm, duration, flightMinutes, miles, milesBetween, searchPlaces, type Found, type LatLng } from '../lib/geo'
import { KIND_LABEL, placePins, unpinnedPlaces, type PinKind } from '../lib/mapPins'
import { isMiss, recordMiss } from '../lib/geoMisses'
import { PinPlaceSheet } from '../ui/PinPlaceSheet'
import { PlaceJournal } from '../ui/PlaceJournal'
import { journalStore } from '../lib/receipts'
import { HomePicker } from '../ui/HomePicker'
import { UnpinnedPlaces } from '../ui/UnpinnedPlaces'
import { newId } from '../lib/ids'
import { useSettings } from '../data/useSettings'
import { isDate } from '../lib/calendar'
import { fuelFor, fuelPrefs, routeKey } from '../lib/fuel'
import { LiveLocationSwitch, useLiveLocation } from '../ui/LiveLocation'

export default function Travel() {
  const places = useTable<Place>('places')
  const trips = useTable<TripPlan>('trip_plans')
  const flights = useTable<Flight>('flights')
  const tripItems = useTable<TripItem>('trip_items')
  const tripCosts = useTable<TripCost>('trip_costs')
  const settings = useSettings()
  const live = useLiveLocation()
  const [found, setFound] = useState<Found | null>(null)
  const [focus, setFocus] = useState<{ lat: number; lng: number; n: number; zoom?: number } | null>(null)
  const [picking, setPicking] = useState<{ label: string; place: Place | null } | null>(null)
  const [dropped, setDropped] = useState<{ found: Found; n: number } | null>(null)
  const [pinning, setPinning] = useState<Place | null>(null)
  const [locateNote, setLocateNote] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const bump = useRef(0)
  const mapRef = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const [show, setShow] = useState<Record<PinKind, boolean>>({ been: true, going: true, wish: true })
  const [addingFlight, setAddingFlight] = useState(false)
  const [editingFlight, setEditingFlight] = useState<Flight | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Place | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [planning, setPlanning] = useState<Place | null>(null)
  const [journaling, setJournaling] = useState<Place | null>(null)
  const [month, setMonth] = useState(monthKeyCT())
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const sorted = sortPlaces(places.rows)
  const rhythm = tripRhythm(trips.rows, places.rows, todayCT())
  const monthly = sorted.filter((p) => tierFor(p.drive_hours) === 'monthly')
  const quarterly = sorted.filter((p) => tierFor(p.drive_hours) === 'quarterly')
  const thisMonth = trips.rows.filter((t) => t.planned_month === monthKeyCT() && t.status === 'planned')

  const today = todayCT()
  const upcomingFlights = flights.rows.filter((f) => (f.return_date ?? f.depart_date) >= today).sort((a, b) => a.depart_date.localeCompare(b.depart_date))
  const pastFlights = flights.rows.filter((f) => (f.return_date ?? f.depart_date) < today).sort((a, b) => b.depart_date.localeCompare(a.depart_date))
  const hLat = Number(settings.get('home_lat'))
  const hLng = Number(settings.get('home_lng'))
  const home: Home | null = settings.get('home_lat') && settings.get('home_lng') && Number.isFinite(hLat) && Number.isFinite(hLng) ? { lat: hLat, lng: hLng, label: settings.get('home_name') || 'Home' } : null
  const placesNow = useRef(places.rows)
  placesNow.current = places.rows
  const googleKey = settings.get('google_places_key')?.trim() || null
  const prefs = fuelPrefs(settings.get)
  const allPins = placePins(places.rows, trips.rows)
  const unpinned = unpinnedPlaces(places.rows, trips.rows)
  const toLocate = unpinned.filter((u) => !isMiss(u.place.id, u.place.name))
  const count = (k: PinKind) => allPins.filter((p) => p.kind === k).length
  const pins: MapPin[] = [
    ...allPins.filter((p) => show[p.kind]),
    ...(home ? [{ id: 'home', label: home.label, lat: home.lat, lng: home.lng, kind: 'home' as const }] : []),
    ...live.pins,
    ...(found ? [{ id: 'found', label: found.label, lat: found.lat, lng: found.lng, kind: 'found' as const }] : []),
  ]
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
            {km ? ` · ${Math.round(km * 0.621371).toLocaleString()} mi · about ${duration(flightMinutes(km * 0.621371))}` : ''}
          </span>
          {(forPlace || f.confirmation) && <span className="muted small block-text">{[forPlace ? `For ${forPlace}` : null, f.confirmation ? `Confirmation ${f.confirmation}` : null].filter(Boolean).join(' · ')}</span>}
          {f.notes && <span className="muted small block-text">{f.notes}</span>}
        </span>
      </li>
    )
  }

  async function setHome(f: Found) {
    await settings.set('home_name', f.label)
    await settings.set('home_lat', String(f.lat))
    await settings.set('home_lng', String(f.lng))
  }

  const flyTo = (at: LatLng, zoom?: number) => setFocus({ lat: at.lat, lng: at.lng, n: ++bump.current, zoom })
  const scrollToMap = () => mapRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })

  /** Tap-the-map mode: for a place that is already saved, or for a search that found nothing. */
  function startPick(label: string, place: Place | null) {
    setPinning(null)
    setPicking({ label, place })
    scrollToMap()
  }

  async function onMapPick(at: LatLng) {
    const pk = picking
    if (!pk) return
    setPicking(null)
    if (pk.place) {
      await places.update(pk.place.id, { lat: at.lat, lng: at.lng })
      flyTo(at)
    } else {
      setDropped({ found: { lat: at.lat, lng: at.lng, label: pk.label, full: `Placed by hand near ${at.lat.toFixed(3)}, ${at.lng.toFixed(3)}` }, n: ++bump.current })
    }
  }

  async function pinFromSearch(place: Place, f: Found) {
    setPinning(null)
    await places.update(place.id, { lat: f.lat, lng: f.lng })
    flyTo(f)
    scrollToMap()
  }

  /** Look up several unpinned places, one at a time and only when asked. Only clear single matches are saved. */
  async function locateAll() {
    if (busy.current) return
    busy.current = true
    setLocating(true)
    const batch = toLocate.slice(0, 10).map((u) => u.place)
    const pinnedNames: string[] = []
    let several = 0, missed = 0
    try {
      for (let i = 0; i < batch.length; i++) {
        if (!alive.current) return
        setLocateNote(`Locating ${i + 1} of ${batch.length}…`)
        const p = batch[i]
        const r = await searchPlaces(p.name, { near: home, fuzzy: false, googleKey })
        if (!alive.current) return
        const live = placesNow.current.find((x) => x.id === p.id)
        if (!live || (live.lat != null && live.lng != null)) continue // pinned meanwhile, for example from the other phone
        if (r.hits.length === 0) { recordMiss(p.id, p.name); missed++ }
        else if (r.hits.length === 1 || r.via === 'google') { await places.update(p.id, { lat: r.hits[0].lat, lng: r.hits[0].lng }); pinnedNames.push(`${p.name} (${r.hits[0].label})`) }
        else several++
      }
      setLocateNote([pinnedNames.length ? `Pinned ${pinnedNames.join('; ')}. Check they look right.` : null, several ? `${several} had several matches: use Find on map to choose.` : null, missed ? `${missed} could not be found: use Find on map to try another name or tap the map.` : null].filter(Boolean).join(' '))
    } catch (err) {
      setLocateNote(err instanceof Error ? err.message : 'The map lookup is not available right now')
    } finally {
      busy.current = false
      if (alive.current) setLocating(false)
    }
  }

  async function addFromFound(f: Found, kind: 'wish' | 'been' | 'going', driveHours: number, roadMiles?: number | null) {
    const place: Place = { id: newId(), name: f.label.split(',')[0], drive_hours: driveHours, rank: 99, visited: kind === 'been', visited_on: kind === 'been' ? todayCT() : null, notes: null, est_cost: null, lat: f.lat, lng: f.lng, ...(home && roadMiles ? { route_miles: Math.round(roadMiles * 10) / 10, route_key: routeKey(home, f) } : {}) }
    await places.insert(place)
    setFound(null)
    if (kind === 'going') { setPlanning(place); setMonth(monthKeyCT()); setStartDate(''); setEndDate('') }
  }

  /** Removing a trip also removes its packing items and costs. */
  async function removeTrip(t: TripPlan) {
    await Promise.all([
      ...tripItems.rows.filter((i) => i.trip_id === t.id).map((i) => tripItems.remove(i.id)),
      ...tripCosts.rows.filter((c) => c.trip_id === t.id).map((c) => tripCosts.remove(c.id)),
    ])
    await trips.remove(t.id)
  }

  /** Removing a place also removes its trips (with their packing and costs) and its journal photos. Flights stay: they are real bookings. */
  async function removePlace(p: Place) {
    for (const t of trips.rows.filter((x) => x.place_id === p.id)) await removeTrip(t)
    await places.remove(p.id)
    setRemoving(null)
    setEditing(null)
    void journalStore.list(p.id).then((keys) => Promise.all(keys.map((k) => journalStore.remove(k)))).catch(() => undefined)
  }

  async function toggleTrip(t: TripPlan) {
    const done = t.status !== 'done'
    await trips.update(t.id, { status: done ? 'done' : 'planned' })
    await places.update(t.place_id, { visited: done, ...(done ? { visited_on: todayCT() } : {}) })
  }

  const renderPlace = (p: Place) => (
    <li key={p.id} className="list-row">
      <span className="pill">#{p.rank}</span>
      <span className="grow">
        <button type="button" className="plain-btn" onClick={() => setEditing(p)}>
          <strong style={{ textDecoration: p.visited ? 'line-through' : undefined }}>{p.name}</strong>
        </button>
        <span className="muted small block-text">{p.drive_hours} h drive{p.est_cost ? ` · ~${money(p.est_cost)}` : ''}{home && p.lat != null && p.lng != null ? ` · ${miles(milesBetween(home, { lat: p.lat, lng: p.lng }))} from ${home.label.split(',')[0]}, flight about ${duration(flightMinutes(milesBetween(home, { lat: p.lat, lng: p.lng })))}` : ''}{(() => { const f = fuelFor(p, home, prefs); return f ? ` · ~${money(f.cost)} gas round trip` : '' })()}{p.visited ? ` · visited${p.visited_on ? ` ${monthLabel(p.visited_on.slice(0, 7))}` : ''}` : ''}</span>
        {p.notes && <span className="muted small block-text">{p.notes}</span>}
        {(p.lat == null || p.lng == null) && <span className="muted small block-text">Not on the map yet · <button type="button" className="plain-btn small" onClick={() => setPinning(p)}>Find on map</button></span>}
      </span>
      {p.visited && <button type="button" className="btn btn-small" onClick={() => setJournaling(p)}>Journal</button>}
      <button type="button" className="btn btn-small" onClick={() => { setPlanning(p); setMonth(monthKeyCT()); setStartDate(''); setEndDate('') }}>Plan</button>
      {removing === p.id ? (
        <>
          <button type="button" className="btn btn-small btn-danger" onClick={() => void removePlace(p)}>Yes, remove {p.name}</button>
          <button type="button" className="btn btn-small" onClick={() => setRemoving(null)}>Keep</button>
        </>
      ) : (
        <button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p.id)}>✕</button>
      )}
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
        <HomePicker home={home} googleKey={googleKey} onSet={async (f) => { await setHome(f); flyTo(f, 7) }} />
        <MapSearch
          home={home}
          googleKey={googleKey}
          onSelect={(f) => { setFound(f); if (f) flyTo(f) }}
          onSetHome={setHome}
          onAdd={addFromFound}
          onDropPin={(label) => startPick(label, null)}
          onArea={(area, label) => { flyTo(area, 11); startPick(label, null) }}
          dropped={dropped}
        />
        <div className="legend" role="group" aria-label="Show on the map">
          {(['been', 'going', 'wish'] as const).map((k) => (
            <button key={k} type="button" className={`legend-chip${show[k] ? ' on' : ''}`} aria-pressed={show[k]} onClick={() => setShow((v) => ({ ...v, [k]: !v[k] }))}>
              <span className={`map-pin ${k}`}><i /></span>{KIND_LABEL[k]} · {count(k)}
            </button>
          ))}
          <span className="legend-chip static"><span className="map-pin home"><i /></span>Starting point</span>
          <span className="legend-chip static"><span className="map-dash" />Flight</span>
        </div>
        <LiveLocationSwitch live={live} />
        <UnpinnedPlaces items={unpinned} missed={(p) => isMiss(p.id, p.name)} note={locateNote} locating={locating} canLocateAll={toLocate.length > 1} locateCount={toLocate.length} onFind={setPinning} onLocateAll={locateAll} />
        {picking && (
          <div className="pick-banner" role="status">
            <span>Tap where {picking.label} is on the map.</span>
            <button type="button" className="btn btn-small" onClick={() => setPicking(null)}>Cancel</button>
          </div>
        )}
        <div ref={mapRef}>
          <TravelMap pins={pins} arcs={arcs} focus={focus} picking={picking !== null} onPick={onMapPick} />
        </div>
        <p className="muted small">
          Drag to move, use + and − to zoom. {googleKey ? 'Search uses Google Maps.' : <>Search uses free OpenStreetMap data and suggests places as you type; add a Google key in <a href="#/settings">Settings</a> for Google Maps results.</>}
        </p>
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
        <TripTimeline trips={trips.rows} places={places.rows} onToggleDone={toggleTrip} onRemove={removeTrip} onShow={(p) => { const kind = allPins.find((x) => x.id === p.id)?.kind; if (kind) setShow((v) => ({ ...v, [kind]: true })); if (p.lat != null && p.lng != null) flyTo({ lat: p.lat, lng: p.lng }); scrollToMap() }} onLocate={setPinning} />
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
        <FlightForm places={places.rows} home={home} onSave={async (v) => { await flights.insert(v); setAddingFlight(false) }} />
      </Sheet>
      <Sheet open={editingFlight !== null} onClose={() => setEditingFlight(null)} title="Edit flight">
        {editingFlight && (
          <FlightForm
            key={editingFlight.id}
            initial={editingFlight}
            places={places.rows}
            home={home}
            onSave={async (v) => { await flights.update(editingFlight.id, v); setEditingFlight(null) }}
            onDelete={async () => { await flights.remove(editingFlight.id); setEditingFlight(null) }}
          />
        )}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a place">
        <PlaceForm googleKey={googleKey} onSave={async (v) => { await places.insert(v); setAdding(false) }} />
      </Sheet>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Edit place">
        {editing && (
          <PlaceForm
            key={editing.id}
            initial={editing}
            googleKey={googleKey}
            onSave={async (v) => { await places.update(editing.id, v); setEditing(null) }}
            onDelete={() => void removePlace(editing)}
          />
        )}
      </Sheet>
      <Sheet open={journaling !== null} onClose={() => setJournaling(null)} title={`Journal: ${journaling?.name ?? 'place'}`}>
        {journaling && <PlaceJournal key={journaling.id} place={places.rows.find((p) => p.id === journaling.id) ?? journaling} />}
      </Sheet>
      <Sheet open={pinning !== null} onClose={() => setPinning(null)} title={`Find ${pinning?.name ?? 'place'} on the map`}>
        {pinning && <PinPlaceSheet key={pinning.id} place={pinning} home={home} googleKey={googleKey} onPin={(f) => pinFromSearch(pinning, f)} onDrop={() => startPick(pinning.name, pinning)} onArea={(area) => { flyTo(area, 11); startPick(pinning.name, pinning) }} />}
      </Sheet>
      <Sheet open={planning !== null} onClose={() => setPlanning(null)} title={`Plan ${planning?.name ?? 'trip'}`}>
        <label className="label" htmlFor="trip-month">Month</label>
        <input id="trip-month" className="input" type="month" value={startDate && isDate(startDate) ? startDate.slice(0, 7) : month} disabled={isDate(startDate)} onChange={(e) => setMonth(e.target.value)} />
        <label className="label" htmlFor="plan-start">Start date (optional)</label>
        <input id="plan-start" className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <label className="label" htmlFor="plan-end">End date (optional)</label>
        <input id="plan-end" className="input" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
        {endDate && !startDate && <p className="error small">Add a start date, or clear the end date.</p>}
        {endDate && startDate && endDate < startDate && <p className="error small">The end date can't be before the start date.</p>}
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!month || (Boolean(endDate) && (!startDate || endDate < startDate))}
            onClick={async () => {
              if (planning && month) {
                const dated = isDate(startDate)
                await trips.insert({
                  place_id: planning.id,
                  planned_month: dated ? startDate.slice(0, 7) : month,
                  status: 'planned',
                  ...(dated ? { start_date: startDate, ...(isDate(endDate) ? { end_date: endDate } : {}) } : {}),
                })
              }
              setPlanning(null)
            }}
          >Add to plan</button>
        </div>
      </Sheet>
    </div>
  )
}
