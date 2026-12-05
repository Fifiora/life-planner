import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import { renderScreen, saved, seedPlanner } from './seed'

const austin = { lat: '30.2672', lon: '-97.7431', display_name: 'Austin, Travis County, Texas, United States' }
const houston = { lat: '29.7604', lon: '-95.3698', display_name: 'Houston, Harris County, Texas, United States' }
const ROUTE = { code: 'Ok', routes: [{ duration: 9900, distance: 260000 }] }
/** Nominatim gets the rows; the OSRM road route gets a 2 h 45 min drive. */
const answer = (rows: unknown[], route: unknown = ROUTE) => vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes('router.project-osrm.org') ? route : rows) }))

beforeEach(() => {
  vi.restoreAllMocks()
  seedPlanner()
  localStorage.setItem('lp.data.places', '[]')
})

const search = async (text: string) => {
  await userEvent.type(screen.getByLabelText('Search for a place'), text)
  await userEvent.click(screen.getByRole('button', { name: 'Search' }))
}

describe('map search and starting point', () => {
  it('asks for a starting point, sets it from a search, and keeps it', async () => {
    vi.stubGlobal('fetch', answer([houston]))
    renderScreen(<Travel />)
    expect(await screen.findByTestId('home-line')).toHaveTextContent('No starting point yet')
    await search('Houston')
    const card = await screen.findByLabelText('Selected place')
    expect(within(card).getByText(/Set a starting point to see the drive and flight time/)).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Use as starting point' }))
    await waitFor(() => expect(screen.getByTestId('home-line')).toHaveTextContent('Starting point: Houston, Harris County'))
    const rows = saved('settings')
    expect(rows.find((r) => r.key === 'home_lat')?.value).toBe('29.7604')
    expect(rows.find((r) => r.key === 'home_name')?.value).toBe('Houston, Harris County')
  })

  it('keeps the road distance with the place so gas can be worked out from it', async () => {
    localStorage.setItem('lp.data.settings', JSON.stringify([{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }, { id: 'h3', key: 'home_name', value: 'Houston, Harris County' }]))
    vi.stubGlobal('fetch', answer([austin]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    const card = await screen.findByLabelText('Selected place')
    await within(card).findByText(/162 mi by road/)
    await userEvent.click(within(card).getByRole('button', { name: 'Add to wishlist' }))
    await waitFor(() => expect(saved('places')).toHaveLength(1))
    expect(saved('places')[0]).toMatchObject({ route_miles: 161.6, route_key: '29.760,-95.370|30.267,-97.743' })
  })

  it('shows the distance from home for a found place and offers to keep it', async () => {
    localStorage.setItem('lp.data.settings', JSON.stringify([{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }, { id: 'h3', key: 'home_name', value: 'Houston, Harris County' }]))
    vi.stubGlobal('fetch', answer([austin]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    const card = await screen.findByLabelText('Selected place')
    expect(within(card).getByText(/From Houston, Harris County/)).toBeInTheDocument()
    expect(await within(card).findByText(/2 h 45 min \(162 mi by road\)/)).toBeInTheDocument()
    expect(within(card).getByText(/about 55 min gate to gate \(146 mi straight line\)/)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Compare in Google Maps' })).toHaveAttribute('href', expect.stringContaining('origin=29.7604,-95.3698&destination=30.2672,-97.7431'))
    expect(container.querySelector('.map-pin.found')).not.toBeNull()
    expect(container.querySelector('.map-pin.home')).not.toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Add to wishlist' }))
    await waitFor(() => expect(saved('places')).toHaveLength(1))
    expect(saved('places')[0]).toMatchObject({ name: 'Austin', visited: false, lat: 30.2672 })
    expect(saved('places')[0].drive_hours).toBe(2.8)
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    expect(container.querySelector('.travel-map .map-pin.wish')).not.toBeNull()
    expect(await screen.findByText(/mi from Houston/)).toBeInTheDocument()
  })

  it('says when there is no road route or the route service is down, and still offers the flight time', async () => {
    localStorage.setItem('lp.data.settings', JSON.stringify([{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }, { id: 'h3', key: 'home_name', value: 'Houston, Harris County' }]))
    vi.stubGlobal('fetch', answer([austin], { code: 'NoRoute', routes: [] }))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    const card = await screen.findByLabelText('Selected place')
    expect(await within(card).findByText(/no road route/)).toBeInTheDocument()
    expect(within(card).getByText(/gate to gate/)).toBeInTheDocument()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('osrm') ? { ok: false } : { ok: true, json: async () => [austin] })))
    await userEvent.click(within(card).getByRole('button', { name: 'Clear' }))
    await userEvent.clear(screen.getByLabelText('Search for a place'))
    await search('Austin')
    expect(await within(await screen.findByLabelText('Selected place')).findByText(/not available right now/)).toBeInTheDocument()
  })

  it('records a place as been here with the date, and shows it as been on the map', async () => {
    vi.stubGlobal('fetch', answer([austin]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    await userEvent.click(within(await screen.findByLabelText('Selected place')).getByRole('button', { name: 'We have been here' }))
    await waitFor(() => expect(saved('places')).toHaveLength(1))
    expect(saved('places')[0]).toMatchObject({ visited: true })
    expect(saved('places')[0].visited_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(container.querySelector('.travel-map .map-pin.been')).not.toBeNull()
  })

  it('Going here saves the place and opens the planner for a month, then shows it as going', async () => {
    vi.stubGlobal('fetch', answer([austin]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    await userEvent.click(within(await screen.findByLabelText('Selected place')).getByRole('button', { name: 'Going here' }))
    expect(await screen.findByRole('dialog', { name: 'Plan Austin' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add to plan' }))
    await waitFor(() => expect(saved('trip_plans')).toHaveLength(1))
    expect(saved('trip_plans')[0]).toMatchObject({ place_id: saved('places')[0].id, status: 'planned' })
    expect(container.querySelector('.travel-map .map-pin.going')).not.toBeNull()
  })

  it('lets you choose between several results, and says when nothing is found or the lookup is down', async () => {
    vi.stubGlobal('fetch', answer([austin, houston]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Texas')
    const list = await screen.findByRole('list', { name: 'Search results' })
    await userEvent.click(within(list).getByRole('button', { name: /Houston/ }))
    expect(await screen.findByLabelText('Selected place')).toHaveTextContent('Houston')
    vi.stubGlobal('fetch', answer([]))
    await userEvent.clear(screen.getByLabelText('Search for a place'))
    await search('zzzz')
    expect(await screen.findByText(/Nothing found for “zzzz”/)).toBeInTheDocument()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText(/not available right now/)).toBeInTheDocument()
  })

  it('the been / going / wishlist chips hide and show those pins', async () => {
    localStorage.setItem('lp.data.places', JSON.stringify([
      { id: 'a', name: 'A', drive_hours: 1, rank: 1, visited: true, lat: 30, lng: -97 },
      { id: 'b', name: 'B', drive_hours: 1, rank: 2, visited: false, lat: 31, lng: -97 },
    ]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    expect(screen.getByRole('button', { name: /Been · 1/ })).toHaveAttribute('aria-pressed', 'true')
    expect(container.querySelectorAll('.travel-map .map-pin.been')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: /Been · 1/ }))
    expect(container.querySelectorAll('.travel-map .map-pin.been')).toHaveLength(0)
    expect(container.querySelectorAll('.travel-map .map-pin.wish')).toHaveLength(1)
  })

  const outpost = { lat: '38.57', lon: '-109.55', display_name: 'Outpost, Grand County, Utah, United States' }
  /** Nominatim answers each query from a table; OSRM gets the usual road route. */
  const byQuery = (table: Record<string, unknown[]>) => vi.fn(async (url: string) => {
    const u = String(url)
    if (u.includes('router.project-osrm.org')) return { ok: true, json: async () => ROUTE }
    return { ok: true, json: async () => table[new URL(u).searchParams.get('q') ?? ''] ?? [] }
  })
  const pointer = (el: Element, type: 'pointerDown' | 'pointerUp', x: number, y: number) => {
    const ev = createEvent[type](el, { pointerId: 1 })
    Object.defineProperty(ev, 'clientX', { value: x })
    Object.defineProperty(ev, 'clientY', { value: y })
    fireEvent(el, ev)
  }

  it('offers the closest match when the exact name is not found, and waits for a choice', async () => {
    vi.stubGlobal('fetch', byQuery({ outpost: [outpost] }))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('outpostx')
    expect(await screen.findByText(/No exact match for “outpostx”/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Search results' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    await userEvent.click(within(list).getByRole('button', { name: /Outpost, Grand County/ }))
    expect(await screen.findByLabelText('Selected place')).toHaveTextContent('Outpost')
  })

  it('offers the area when only the town is found, zooms there and lets you tap the exact spot', async () => {
    vi.stubGlobal('fetch', byQuery({ beryl: [{ lat: '37.9', lon: '-113.7', display_name: 'Beryl, Iron County, Utah, United States' }] }))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Outpost x, beryl')
    expect(await screen.findByText(/Did you mean the area “beryl”/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    await userEvent.click(within(screen.getByRole('list', { name: 'Search results' })).getByRole('button', { name: /Beryl, Iron County/ }))
    expect(screen.getByText(/Tap where Outpost x is on the map/)).toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('.map-tile')?.getAttribute('src')).toMatch(/tile\.openstreetmap\.org\/11\//))
    const map = container.querySelector('.travel-map') as Element
    pointer(map, 'pointerDown', 120, 90)
    pointer(map, 'pointerUp', 120, 90)
    expect(await screen.findByLabelText('Selected place')).toHaveTextContent('Outpost x')
  })

  it('lets you tap the map when nothing is found, and keeps the spot as a place', async () => {
    vi.stubGlobal('fetch', answer([]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('zzzz')
    expect(await screen.findByText(/Nothing found for “zzzz”/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Drop a pin on the map' }))
    expect(screen.getByText(/Tap where zzzz is on the map/)).toBeInTheDocument()
    const map = container.querySelector('.travel-map') as Element
    pointer(map, 'pointerDown', 120, 90)
    pointer(map, 'pointerUp', 120, 90)
    const card = await screen.findByLabelText('Selected place')
    expect(card).toHaveTextContent('zzzz')
    expect(screen.queryByText(/Tap where zzzz is/)).toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Add to wishlist' }))
    await waitFor(() => expect(saved('places')).toHaveLength(1))
    expect(saved('places')[0]).toMatchObject({ name: 'zzzz' })
    expect(Number.isFinite(saved('places')[0].lat)).toBe(true)
  })

  it('does not drop a pin when the map is dragged while picking, and Cancel leaves picking', async () => {
    vi.stubGlobal('fetch', answer([]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('zzzz')
    await userEvent.click(await screen.findByRole('button', { name: 'Drop a pin on the map' }))
    const map = container.querySelector('.travel-map') as Element
    pointer(map, 'pointerDown', 100, 100)
    pointer(map, 'pointerUp', 140, 100)
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    // A press on the zoom buttons is not a tap on the map either.
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    pointer(zoomIn, 'pointerDown', 100, 100)
    pointer(zoomIn, 'pointerUp', 100, 100)
    expect(screen.queryByLabelText('Selected place')).toBeNull()
    expect(screen.getByText(/Tap where zzzz is/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText(/Tap where zzzz is/)).toBeNull()
  })

  it('says so when offline and does not call the lookup', async () => {
    const f = answer([austin])
    vi.stubGlobal('fetch', f)
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    expect(await screen.findByText(/You are offline/)).toBeInTheDocument()
    expect(f).not.toHaveBeenCalled()
  })
})

describe('places that are not on the map yet', () => {
  const outpost = { lat: '38.57', lon: '-109.55', display_name: 'Outpost, Grand County, Utah, United States' }
  const byQuery = (table: Record<string, unknown[]>) => vi.fn(async (url: string) => ({ ok: true, json: async () => table[new URL(String(url)).searchParams.get('q') ?? ''] ?? [] }))
  const tripSection = () => within(screen.getByRole('heading', { name: 'Trip plan' }).closest('section') as HTMLElement)

  it('finds a typed-in trip on the map from its Trip plan row and turns it into a going pin', async () => {
    localStorage.setItem('lp.data.places', JSON.stringify([{ id: 'o', name: 'Outpostx, Utah', drive_hours: 6, rank: 1, visited: false }]))
    localStorage.setItem('lp.data.trip_plans', JSON.stringify([{ id: 't1', place_id: 'o', planned_month: '2027-01', status: 'planned' }]))
    vi.stubGlobal('fetch', byQuery({ 'Outpost, Utah': [outpost] }))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    expect(screen.getByText(/1 place isn't on the map yet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Going · 0/ })).toBeInTheDocument()
    await userEvent.click(tripSection().getByRole('button', { name: 'Find on map' }))
    const dialog = await screen.findByRole('dialog', { name: /Find Outpostx, Utah on the map/ })
    const list = await within(dialog).findByRole('list', { name: 'Matches' })
    await userEvent.click(within(list).getByRole('button', { name: /Outpost, Grand County/ }))
    await waitFor(() => expect(saved('places')[0].lat).toBeCloseTo(38.57, 2))
    expect(saved('places')[0]).toMatchObject({ id: 'o', drive_hours: 6, name: 'Outpostx, Utah' })
    expect(await screen.findByRole('button', { name: /Going · 1/ })).toBeInTheDocument()
    expect(container.querySelector('.travel-map .map-pin.going')).not.toBeNull()
    expect(screen.queryByText(/isn't on the map yet/)).toBeNull()
  })

  it('Show on map flies to a pinned trip', async () => {
    localStorage.setItem('lp.data.places', JSON.stringify([{ id: 'o', name: 'Outpost', drive_hours: 6, rank: 1, visited: false, lat: 38.57, lng: -109.55 }]))
    localStorage.setItem('lp.data.trip_plans', JSON.stringify([{ id: 't1', place_id: 'o', planned_month: '2027-01', status: 'planned' }]))
    vi.stubGlobal('fetch', byQuery({}))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(tripSection().getByRole('button', { name: 'Show on map' }))
    await waitFor(() => expect(container.querySelector('.map-tile')?.getAttribute('src')).toMatch(/tile\.openstreetmap\.org\/9\//))
  })

  it('locates several at once, saving clear matches only and remembering the ones it could not find', async () => {
    localStorage.setItem('lp.data.places', JSON.stringify([
      { id: 'a', name: 'Alpha Town', drive_hours: 2, rank: 1, visited: false },
      { id: 'b', name: 'Zzzz', drive_hours: 2, rank: 2, visited: false },
    ]))
    const f = byQuery({ 'Alpha Town': [outpost] })
    vi.stubGlobal('fetch', f)
    const { unmount } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Locate them (2)' }))
    await waitFor(() => expect(saved('places').find((p) => p.id === 'a')?.lat).toBeCloseTo(38.57, 2))
    expect(saved('places').find((p) => p.id === 'b')?.lat ?? null).toBeNull()
    expect(await screen.findByText(/could not be found/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('lp.geo.misses') ?? '{}')).toHaveProperty('b')
    expect(screen.getByRole('button', { name: /Zzzz · Wishlist · not found/ })).toBeInTheDocument()
    const calls = f.mock.calls.length
    unmount()
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    expect(screen.queryByRole('button', { name: /Locate them/ })).toBeNull()
    expect(f.mock.calls.length).toBe(calls)
  })
})
