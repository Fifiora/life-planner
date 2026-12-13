import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_ZOOM, MIN_ZOOM, TILE, arcPath, fitView, project, unproject, type LatLng } from '../lib/geo'

export interface MapPin extends LatLng { id: string; label: string; kind: 'been' | 'going' | 'wish' | 'home' | 'found' | 'live' }
export interface MapArc { id: string; from: LatLng; to: LatLng; label: string }

/** A small pan-and-zoom map made of OpenStreetMap tile images, with pins and flight arcs on top. */
export function TravelMap({ pins, arcs, height = 340, focus, picking = false, onPick }: { pins: MapPin[]; arcs: MapArc[]; height?: number; focus?: { lat: number; lng: number; n: number; zoom?: number } | null; picking?: boolean; onPick?: (at: LatLng) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const points = useMemo(() => [...pins, ...arcs.flatMap((a) => [a.from, a.to])], [pins, arcs])
  const fit = useMemo(() => fitView(points, width, height), [points, width, height])
  const [view, setView] = useState<{ center: LatLng; zoom: number } | null>(null)
  const current = view ?? fit
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 640))
    ro.observe(el)
    setWidth(el.clientWidth || 640)
    return () => ro.disconnect()
  }, [])

  // Searching for a place flies the map to it.
  useEffect(() => {
    if (focus) setView({ center: { lat: focus.lat, lng: focus.lng }, zoom: focus.zoom ?? 9 })
  }, [focus?.n]) // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = current.zoom
  const c = project(current.center, zoom)
  const left = c.x - width / 2
  const top = c.y - height / 2
  const world = TILE * 2 ** zoom
  const n = 2 ** zoom

  const tiles: { key: string; x: number; y: number; src: string }[] = []
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      const wrapped = ((tx % n) + n) % n
      tiles.push({ key: `${zoom}/${tx}/${ty}`, x: tx * TILE - left, y: ty * TILE - top, src: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png` })
    }
  }

  /** Screen position of a point, taking the copy of the world nearest the centre. */
  const at = (p: LatLng, nearX = c.x) => {
    const q = project(p, zoom)
    let x = q.x
    while (x - nearX > world / 2) x -= world
    while (nearX - x > world / 2) x += world
    return { x: x - left, y: q.y - top }
  }

  const zoomBy = (d: number) => setView({ center: current.center, zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + d)) })
  const reset = () => setView(null)

  return (
    <div className="travel-map-wrap">
      <div
        ref={box}
        className={`travel-map${picking ? ' picking' : ''}`}
        style={{ height }}
        role="img"
        aria-label={`Map with ${pins.length} ${pins.length === 1 ? 'place' : 'places'} and ${arcs.length} ${arcs.length === 1 ? 'flight' : 'flights'}`}
        onPointerDown={(e) => {
          // Presses on the zoom buttons, a second finger and right clicks are not map taps or drags.
          if ((e.target as HTMLElement).closest?.('.map-controls') || e.isPrimary === false || (e.button ?? 0) !== 0) return
          drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y }
          down.current = { x: e.clientX, y: e.clientY }
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          setView({ center: unproject(d.cx - (e.clientX - d.x), d.cy - (e.clientY - d.y), zoom), zoom })
        }}
        onPointerUp={(e) => {
          drag.current = null
          const d = down.current
          down.current = null
          // A tap (not a drag, and not on the zoom buttons) while picking drops a pin where the finger landed.
          if (!picking || !onPick || !d || (e.target as HTMLElement).closest?.('.map-controls')) return
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return
          const rect = e.currentTarget.getBoundingClientRect()
          const at = unproject(left + (e.clientX - rect.left), top + (e.clientY - rect.top), zoom)
          if (Number.isFinite(at.lat) && Number.isFinite(at.lng)) onPick({ lat: at.lat, lng: ((((at.lng + 180) % 360) + 360) % 360) - 180 })
        }}
        onPointerCancel={() => { drag.current = null; down.current = null }}
      >
        {tiles.map((t) => (
          <img key={t.key} className="map-tile" src={t.src} alt="" draggable={false} loading="lazy" style={{ left: t.x, top: t.y, width: TILE, height: TILE }} />
        ))}
        <svg className="map-arcs" width={width} height={height} aria-hidden>
          {arcs.map((a) => {
            const from = at(a.from)
            const to = at(a.to, from.x + left)
            return <path key={a.id} d={arcPath(from, to)} />
          })}
        </svg>
        {pins.map((p) => {
          const s = at(p)
          return <span key={p.id} className={`map-pin ${p.kind}`} style={{ left: s.x, top: s.y }} title={p.label}><i /><b>{p.label}</b></span>
        })}
        {arcs.flatMap((a) => [a.from, a.to].map((p, i) => {
          const s = at(p)
          return <span key={`${a.id}-${i}`} className="map-pin airport" style={{ left: s.x, top: s.y }}><i /></span>
        }))}
        <div className="map-controls">
          <button type="button" className="btn btn-small" aria-label="Zoom in" onClick={() => zoomBy(1)}>+</button>
          <button type="button" className="btn btn-small" aria-label="Zoom out" onClick={() => zoomBy(-1)}>−</button>
          <button type="button" className="btn btn-small" aria-label="Show everything" onClick={reset}>Fit</button>
        </div>
        <span className="map-credit">© OpenStreetMap contributors</span>
      </div>
      {points.length === 0 && <p className="muted small">Pin a place or add a flight and it shows up here.</p>}
    </div>
  )
}
