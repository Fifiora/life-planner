import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import Settings from '../src/screens/Settings'
import { googleSearch, searchPlaces } from '../src/lib/geo'
import { renderScreen, saved, seedPlanner } from './seed'

const place = { displayName: { text: 'Outpost X' }, formattedAddress: '123 Main St, Beryl, UT 84714, USA', location: { latitude: 37.9, longitude: -113.7 } }
const osm = { lat: '30.2672', lon: '-97.7431', display_name: 'Austin, Travis County, Texas, United States' }

/** Google answers with `places`; OpenStreetMap with `rows`; every call is recorded. */
const stub = (places: unknown[], rows: unknown[] = [], googleOk = true) => vi.fn(async (url: string, _init?: RequestInit) => {
  const u = String(url)
  if (u.includes('googleapis.com')) return googleOk ? { ok: true, json: async () => ({ places }) } : { ok: false, json: async () => ({}) }
  if (u.includes('router.project-osrm.org')) return { ok: true, json: async () => ({ code: 'NoRoute', routes: [] }) }
  return { ok: true, json: async () => rows }
})
const urls = (f: ReturnType<typeof stub>) => f.mock.calls.map((c) => String(c[0]))

describe('Google place search', () => {
  it('posts the query with the key, a field mask and a bias near home, and reads the places', async () => {
    const f = stub([place, { displayName: { text: 'No spot' } }])
    const r = await googleSearch('Outpost X Beryl', 'KEY', { lat: 29.7, lng: -95.3 }, f as unknown as typeof fetch)
    const [url, init] = f.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://places.googleapis.com/v1/places:searchText')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ 'X-Goog-Api-Key': 'KEY', 'X-Goog-FieldMask': expect.stringContaining('places.location') })
    const body = JSON.parse(String(init.body))
    expect(body.textQuery).toBe('Outpost X Beryl')
    expect(body.locationBias.circle.center).toEqual({ latitude: 29.7, longitude: -95.3 })
    expect(r).toEqual([{ lat: 37.9, lng: -113.7, label: 'Outpost X', full: 'Outpost X, 123 Main St, Beryl, UT 84714, USA' }])
  })

  it('is used first when a key is saved, and OpenStreetMap is not asked', async () => {
    const f = stub([place], [osm])
    const r = await searchPlaces('Outpost X Beryl', { googleKey: 'KEY', fetcher: f as unknown as typeof fetch })
    expect(r).toMatchObject({ via: 'google', exact: true })
    expect(urls(f).some((u) => u.includes('nominatim'))).toBe(false)
  })

  it('falls back to OpenStreetMap and says so when Google does not accept the key', async () => {
    const f = stub([], [osm], false)
    const r = await searchPlaces('Austin', { googleKey: 'BAD', fetcher: f as unknown as typeof fetch })
    expect(r.via).toBe('osm')
    expect(r.googleError).toMatch(/Settings/)
    expect(r.hits).toHaveLength(1)
  })

  it('suggestions while typing never ask OpenStreetMap', async () => {
    const f = stub([], [osm])
    const r = await searchPlaces('Austin', { googleKey: 'KEY', googleOnly: true, fetcher: f as unknown as typeof fetch })
    expect(r.hits).toEqual([])
    expect(urls(f).some((u) => u.includes('nominatim'))).toBe(false)
  })
})

describe('Travel search with a Google key', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    seedPlanner()
    localStorage.setItem('lp.data.places', '[]')
  })
  const withKey = () => localStorage.setItem('lp.data.settings', JSON.stringify([{ id: 'g1', key: 'google_places_key', value: 'KEY' }]))

  it('finds a venue on Search and selects it without asking OpenStreetMap', async () => {
    withKey()
    const f = stub([place])
    vi.stubGlobal('fetch', f)
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.type(screen.getByLabelText('Search for a place'), 'Outpost X Beryl Utah')
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByLabelText('Selected place')).toHaveTextContent('Outpost X')
    expect(urls(f).some((u) => u.includes('nominatim'))).toBe(false)
    const googleCall = f.mock.calls.find((c) => String(c[0]).includes('googleapis'))
    expect((googleCall?.[1] as RequestInit).headers).toMatchObject({ 'X-Goog-Api-Key': 'KEY' })
  })

  it('suggests places as you type, then selects the one you click', async () => {
    withKey()
    const f = stub([place, { ...place, displayName: { text: 'Outpost X Cafe' } }])
    vi.stubGlobal('fetch', f)
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.type(screen.getByLabelText('Search for a place'), 'Outpost X')
    const list = await screen.findByRole('list', { name: 'Search results' }, { timeout: 3000 })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    await userEvent.click(within(list).getByRole('button', { name: /Outpost X Cafe/ }))
    expect(await screen.findByLabelText('Selected place')).toHaveTextContent('Outpost X Cafe')
    expect(urls(f).some((u) => u.includes('nominatim'))).toBe(false)
  })

  it('without a key it says results come from OpenStreetMap and points to Settings', async () => {
    vi.stubGlobal('fetch', stub([]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    expect(screen.getByText(/Results come from OpenStreetMap/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#/settings')
  })
})

describe('Settings Google key', () => {
  it('saves the key with the planner settings, and Remove clears it', async () => {
    seedPlanner()
    renderScreen(<Settings />)
    await userEvent.type(await screen.findByLabelText('Google Maps key'), '  abc123  ')
    await userEvent.click(screen.getByRole('button', { name: 'Save key' }))
    await waitFor(() => expect(saved('settings').find((r) => r.key === 'google_places_key')?.value).toBe('abc123'))
    await userEvent.click(await screen.findByRole('button', { name: 'Remove key' }))
    await waitFor(() => expect(saved('settings').find((r) => r.key === 'google_places_key')?.value).toBe(''))
  })
})
