import { useCallback, useEffect, useRef, useState } from 'react'
import { useHousehold } from '../data/household'
import { useTable } from '../data/useTable'
import { DEVICE_KEY, SHARING_KEY, ageLabel, isLive, shouldPublish, validFix } from '../lib/liveLocation'
import { newId } from '../lib/ids'
import type { LiveLocation } from '../types'
import type { MapPin } from './TravelMap'

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id) { id = newId(); localStorage.setItem(DEVICE_KEY, id) }
    return id
  } catch {
    return 'this-phone'
  }
}
const wasOn = () => { try { return localStorage.getItem(SHARING_KEY) === '1' } catch { return false } }

/**
 * Live location for the map. Off by default and per phone. While it is on and this screen is open, the phone's
 * position is saved as one row that syncs (encrypted) to the other phone, which shows it as a dot.
 * Switching it off deletes the row. A web page cannot track in the background, so it only updates while open.
 */
export function useLiveLocation() {
  const { members, me, readOnly } = useHousehold()
  const rows = useTable<LiveLocation>('live_locations')
  const [on, setOn] = useState(() => !readOnly && wasOn())
  const [note, setNote] = useState<string | null>(null)
  const [mine, setMine] = useState<{ lat: number; lng: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const last = useRef<{ at: number; lat: number; lng: number } | null>(null)
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  const id = `loc-${deviceId()}`

  const publish = useCallback(async (p: { at: number; lat: number; lng: number }) => {
    const exists = rowsRef.current.rows.some((r) => r.id === id)
    const values = { member_id: me.id, lat: p.lat, lng: p.lng, at: p.at }
    if (exists) await rowsRef.current.update(id, values)
    else await rowsRef.current.insert({ id, ...values })
  }, [id, me.id])

  useEffect(() => {
    if (!on || readOnly) return
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setNote('This browser cannot share your location.'); setOn(false); return }
    setNote(null)
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const p = { at: Date.now(), lat: pos.coords.latitude, lng: pos.coords.longitude }
        if (!validFix(p)) return
        setMine({ lat: p.lat, lng: p.lng })
        if (!shouldPublish(last.current, p)) return
        last.current = p
        void publish(p)
      },
      (err) => {
        setNote(err.code === 1 ? 'Location is blocked for this page. Allow it in the browser settings, then switch this on again.' : 'Could not get your location right now.')
        if (err.code === 1) { setOn(false); try { localStorage.removeItem(SHARING_KEY) } catch { /* ignore */ } }
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    )
    return () => navigator.geolocation.clearWatch(watch)
  }, [on, readOnly, publish])

  // Keep "x min ago" and the 15-minute cut-off moving.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const toggle = useCallback(async () => {
    if (readOnly) return
    if (on) {
      try { localStorage.removeItem(SHARING_KEY) } catch { /* ignore */ }
      setOn(false)
      setMine(null)
      last.current = null
      if (rowsRef.current.rows.some((r) => r.id === id)) await rowsRef.current.remove(id)
    } else {
      try { localStorage.setItem(SHARING_KEY, '1') } catch { /* ignore */ }
      setOn(true)
    }
  }, [on, readOnly, id])

  const nameOf = (memberId: string) => members.find((m) => m.id === memberId)?.display_name ?? 'Someone'
  const others = rows.rows.filter((r) => r.id !== id && isLive(r, now))
  const pins: MapPin[] = [
    ...(on && mine ? [{ id: 'live-me', label: 'You', lat: mine.lat, lng: mine.lng, kind: 'live' as const }] : []),
    ...others.map((r) => ({ id: r.id, label: `${nameOf(r.member_id)} · ${ageLabel(now - r.at)}`, lat: r.lat, lng: r.lng, kind: 'live' as const })),
  ]
  return { on, note, pins, toggle, readOnly, sharingNames: others.map((r) => nameOf(r.member_id)) }
}

export function LiveLocationSwitch({ live }: { live: ReturnType<typeof useLiveLocation> }) {
  if (live.readOnly) return null
  return (
    <div className="live-location">
      <button type="button" className={`legend-chip${live.on ? ' on' : ''}`} role="switch" aria-checked={live.on} onClick={() => void live.toggle()}>
        <span className="map-pin live"><i /></span>Share my live location
      </button>
      <p className="muted small">
        {live.on
          ? 'On. Your partner sees your dot while this page is open on your phone. Switch it off and it disappears.'
          : 'Off. Turn it on and your partner can see where you are on this map while this page is open.'}
        {live.sharingNames.length > 0 ? ` Showing ${live.sharingNames.join(' and ')}.` : ''}
      </p>
      {live.note && <p role="status" className="muted small">{live.note}</p>}
    </div>
  )
}
