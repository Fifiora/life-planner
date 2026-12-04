import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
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

  it('shows the distance from home for a found place and offers to keep it', async () => {
    localStorage.setItem('lp.data.settings', JSON.stringify([{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }, { id: 'h3', key: 'home_name', value: 'Houston, Harris County' }]))
    vi.stubGlobal('fetch', answer([austin]))
    const { container } = renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await search('Austin')
    const card = await screen.findByLabelText('Selected place')
    expect(within(card).getByText(/From Houston, Harris County/)).toBeInTheDocument()
    expect(await within(card).findByText(/2 h 45 min \(162 mi by road\)/)).toBeInTheDocument()
    expect(within(card).getByText(/about 1 h \d\d min gate to gate \(146 mi straight line\)/)).toBeInTheDocument()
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
    expect(await screen.findByText('Nothing found for that search')).toBeInTheDocument()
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
})
