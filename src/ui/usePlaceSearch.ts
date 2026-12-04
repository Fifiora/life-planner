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
  /** The list came from typing (suggestions), so it is shown even with one match. */
  suggest: boolean
  /** Google could not answer, so OpenStreetMap was used. */
  googleError: string | null
  /** While a later try runs: the wording being tried. */
  trying: string | null
  message: string | null
  run: (q: string, opts?: { quiet?: boolean }) => Promise<{ hits: Found[]; exact: boolean }>
  reset: () => void
}

/** One place-search flow shared by the map search box and the "Find on map" sheet. */
export function usePlaceSearch(near: LatLng | null, googleKey: string | null = null): PlaceSearch {
  const [state, setState] = useState<{ status: SearchStatus; hits: Found[]; typed: string; used: string; exact: boolean; area: boolean; suggest: boolean; googleError: string | null; trying: string | null; message: string | null }>({ status: 'idle', hits: [], typed: '', used: '', exact: true, area: false, suggest: false, googleError: null, trying: null, message: null })
  const latest = useRef(0)

  const run = useCallback(async (raw: string, runOpts: { quiet?: boolean } = {}) => {
    const typed = raw.trim()
    const mine = ++latest.current
    const quiet = !!runOpts.quiet
    const base = { hits: [] as Found[], typed, used: typed, exact: true, area: false, suggest: quiet, googleError: null as string | null, trying: null, message: null }
    if (!typed) { setState({ ...base, status: 'idle', message: quiet ? null : 'Type a place to search for' }); return { hits: [], exact: true } }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!quiet) setState({ ...base, status: 'offline', message: 'You are offline. Map search needs a connection.' })
      return { hits: [], exact: true }
    }
    if (!quiet) setState({ ...base, status: 'busy' })
    try {
      const r = await searchPlaces(typed, { near, googleKey, suggestOnly: quiet, onTry: (q) => { if (mine === latest.current) setState((s) => ({ ...s, trying: q })) } })
      if (mine !== latest.current) return { hits: [], exact: true } // an older search must not select anything
      setState({ ...base, status: r.hits.length ? 'found' : quiet ? 'idle' : 'empty', hits: r.hits, used: r.usedQuery, exact: r.exact, area: r.area, googleError: quiet ? null : r.googleError ?? null })
      return { hits: r.hits, exact: r.exact }
    } catch (err) {
      if (mine === latest.current) setState({ ...base, status: quiet ? 'idle' : 'error', message: quiet ? null : err instanceof Error ? err.message : 'The map lookup is not available right now' })
      return { hits: [], exact: true }
    }
  }, [near?.lat, near?.lng, googleKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => { latest.current++; setState({ status: 'idle', hits: [], typed: '', used: '', exact: true, area: false, suggest: false, googleError: null, trying: null, message: null }) }, [])
  return { ...state, run, reset }
}
