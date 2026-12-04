import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TravelMap } from '../src/ui/TravelMap'
import { FlightForm } from '../src/ui/FlightForm'
import { PlaceForm } from '../src/ui/PlaceForm'
import Travel from '../src/screens/Travel'
import { renderScreen, saved, seedPlanner } from './seed'

const hit = (lat: string, lon: string, name: string) => ({ ok: true, json: async () => [{ lat, lon, display_name: name }] })

beforeEach(() => { vi.restoreAllMocks() })

describe('TravelMap', () => {
  it('says so when there is nothing to show, and draws no tiles', () => {
    const { container } = render(<TravelMap pins={[]} arcs={[]} />)
    expect(screen.getByRole('img', { name: /0 places and 0 flights/ })).toBeInTheDocument()
    expect(screen.getByText(/Pin a place or add a flight/)).toBeInTheDocument()
    expect(container.querySelectorAll('.map-pin')).toHaveLength(0)
  })
  it('shows a labelled pin, two airport dots for a flight, and OpenStreetMap tiles with credit', () => {
    const { container } = render(
      <TravelMap pins={[{ id: 'p', label: 'Austin', lat: 30.27, lng: -97.74, kind: 'place' }]} arcs={[{ id: 'f', label: 'a to b', from: { lat: 29.98, lng: -95.34 }, to: { lat: 30.2, lng: -97.67 } }]} />,
    )
    expect(screen.getByText('Austin')).toBeInTheDocument()
    expect(container.querySelectorAll('.map-pin.airport')).toHaveLength(2)
    expect(container.querySelectorAll('.map-arcs path')).toHaveLength(1)
    const tiles = [...container.querySelectorAll('img.map-tile')] as HTMLImageElement[]
    expect(tiles.length).toBeGreaterThan(0)
    expect(tiles[0].src).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/)
    expect(screen.getByText(/OpenStreetMap contributors/)).toBeInTheDocument()
  })
  it('zooms with the buttons and goes back with Fit', async () => {
    const { container } = render(<TravelMap pins={[{ id: 'p', label: 'A', lat: 30, lng: -97, kind: 'place' }]} arcs={[]} />)
    const zoomOf = () => Number((container.querySelector('img.map-tile') as HTMLImageElement).src.split('/').slice(-3)[0])
    const start = zoomOf()
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(zoomOf()).toBe(start + 1)
    await userEvent.click(screen.getByRole('button', { name: 'Show everything' }))
    expect(zoomOf()).toBe(start)
  })
})

describe('PlaceForm pin', () => {
  it('pins the typed name and saves the coordinates', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => hit('30.27', '-97.74', 'Austin, Texas, United States')))
    const onSave = vi.fn()
    render(<PlaceForm onSave={onSave} />)
    await userEvent.type(screen.getByLabelText('Name'), 'Austin')
    await userEvent.type(screen.getByLabelText('Drive hours'), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Find on map' }))
    expect(await screen.findByText('Pinned: Austin, Texas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ lat: 30.27, lng: -97.74 }))
  })
  it('asks for a name first and does not call the service', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    render(<PlaceForm onSave={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Find on map' }))
    expect(screen.getByText('Type the name first')).toBeInTheDocument()
    expect(f).not.toHaveBeenCalled()
  })
})

describe('FlightForm', () => {
  it('needs both ends and a date, rejects a return before the departure, and saves the pinned ends', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('IAH') ? hit('29.98', '-95.34', 'Bush Airport, Houston') : hit('51.47', '-0.45', 'Heathrow Airport, London'))))
    const onSave = vi.fn()
    render(<FlightForm places={[]} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Say where from and where to')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('From (city or airport)'), 'IAH')
    await userEvent.type(screen.getByLabelText('To (city or airport)'), 'LHR')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Pick the departure date')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Departs'), '2027-03-10')
    await userEvent.type(screen.getByLabelText('Returns (optional)'), '2027-03-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('The return date is before the departure')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Returns (optional)'))
    await userEvent.click(screen.getByRole('button', { name: 'Pin from' }))
    await screen.findByText(/From pinned/)
    await userEvent.click(screen.getByRole('button', { name: 'Pin to' }))
    await screen.findByText(/To pinned/)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ from_name: 'IAH', to_name: 'LHR', from_lat: 29.98, to_lng: -0.45, depart_date: '2027-03-10', return_date: null }))
  })
})

describe('Travel screen', () => {
  it('starts with no flights, saves one, lists it, and shows pins and arcs for what is pinned', async () => {
    seedPlanner()
    localStorage.setItem('lp.data.places', JSON.stringify([{ id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: false, lat: 30.27, lng: -97.74 }, { id: 'p2', name: 'Unpinned', drive_hours: 2, rank: 2, visited: false }]))
    localStorage.setItem('lp.data.flights', JSON.stringify([
      { id: 'f1', from_name: 'Houston', to_name: 'London', from_lat: 29.98, from_lng: -95.34, to_lat: 51.47, to_lng: -0.45, depart_date: '2099-03-10', airline: 'BA', flight_number: '196', cost: 640, confirmation: 'ABC123' },
      { id: 'f2', from_name: 'Dallas', to_name: 'Miami', depart_date: '2020-01-05' },
    ]))
    const { container } = renderScreen(<Travel />)
    expect(await screen.findByText('Houston to London')).toBeInTheDocument()
    expect(screen.getByText(/BA 196/)).toBeInTheDocument()
    expect(screen.getByText(/Confirmation ABC123/)).toBeInTheDocument()
    expect(screen.getByText('Past flights')).toBeInTheDocument()
    expect(screen.getByText('Dallas to Miami')).toBeInTheDocument()
    expect(container.querySelectorAll('.map-arcs path')).toHaveLength(1)
    expect(container.querySelector('.travel-map .map-pin b')?.textContent).toBe('Austin')
    expect(container.querySelectorAll('.travel-map .map-pin.place')).toHaveLength(1)
  })
  it('adds a flight from the + button', async () => {
    seedPlanner()
    renderScreen(<Travel />)
    expect(await screen.findByText('No flights yet')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add flight' }))
    await userEvent.type(screen.getByLabelText('From (city or airport)'), 'Houston')
    await userEvent.type(screen.getByLabelText('To (city or airport)'), 'Lagos')
    await userEvent.type(screen.getByLabelText('Departs'), '2099-06-01')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saved('flights')).toHaveLength(1))
    expect(saved('flights')[0]).toMatchObject({ from_name: 'Houston', to_name: 'Lagos', depart_date: '2099-06-01', from_lat: null })
    expect(await screen.findByText('Houston to Lagos')).toBeInTheDocument()
  })
})
