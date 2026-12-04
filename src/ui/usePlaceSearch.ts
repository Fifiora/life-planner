import { useCallback, useRef, useState } from 'react'
import { searchPlaces, type Found, type LatLng } from '../lib/geo'

export type SearchStatus = 'idle' | 'busy' | 'found' | 'empty' | 'error' | 'offline'

export interface PlaceSearch {
  status: SearchStatus
  hits: Found[]
  /** What was typed, and what was actually searched when the first try found nothing. */
  typed: string
  used: string
  exact: boolean
  /** The hits are an area (the town after the comma), not the place itself. */
  area: boolean
  /** While a later try runs: the wording being tried. */
  trying: string | null
  message: string | null
  run: (q: string) => Promise<{ hits: Found[]; exact: boolean }>
  reset: () => void
}

/** One place-search flow shared by the map search box and the "Find on map" sheet. */
export function usePlaceSearch(near: LatLng | null): PlaceSearch {
  const [state, setState] = useState<{ status: SearchStatus; hits: Found[]; typed: string; used: string; exact: boolean; area: boolean; trying: string | null; message: string | null }>({ status: 'idle', hits: [], typed: '', used: '', exact: true, area: false, trying: null, message: null })
  const latest = useRef(0)

  const run = useCallback(async (raw: string) => {
    const typed = raw.trim()
    const mine = ++latest.current
    const base = { hits: [] as Found[], typed, used: typed, exact: true, area: false, trying: null, message: null }
    if (!typed) { setState({ ...base, status: 'idle', message: 'Type a place to search for' }); return { hits: [], exact: true } }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setState({ ...base, status: 'offline', message: 'You are offline. Map search needs a connection.' }); return { hits: [], exact: true } }
    setState({ ...base, status: 'busy' })
    try {
      const r = await searchPlaces(typed, { near, onTry: (q) => { if (mine === latest.current) setState((s) => ({ ...s, trying: q })) } })
      if (mine !== latest.current) return { hits: [], exact: true } // an older search must not select anything
      setState({ ...base, status: r.hits.length ? 'found' : 'empty', hits: r.hits, used: r.usedQuery, exact: r.exact, area: r.area })
      return { hits: r.hits, exact: r.exact }
    } catch (err) {
      if (mine === latest.current) setState({ ...base, status: 'error', message: err instanceof Error ? err.message : 'The map lookup is not available right now' })
      return { hits: [], exact: true }
    }
  }, [near?.lat, near?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => { latest.current++; setState({ status: 'idle', hits: [], typed: '', used: '', exact: true, area: false, trying: null, message: null }) }, [])
  return { ...state, run, reset }
}
