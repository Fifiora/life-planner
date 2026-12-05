import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import Settings from '../src/screens/Settings'
import Travel from '../src/screens/Travel'
import TripPage from '../src/screens/TripPage'
import { getAllRows, loadSnapshot } from '../src/data/tableStore'
import { renderScreen, saved, seedPlanner } from './seed'

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const trip = (over: Record<string, unknown> = {}) => ({ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned', ...over })
const page = () => renderScreen(<Routes><Route path="/travel/trip/:id" element={<TripPage />} /></Routes>, '/travel/trip/t1')
const budget = async () => (await screen.findByRole('heading', { name: 'Budget' })).closest('section') as HTMLElement

beforeEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  seedPlanner()
  put('trip_plans', [trip()])
})

describe('Settings: gas for trips', () => {
  it('saves miles per gallon and gas price under fixed ids, and refuses nonsense', async () => {
    renderScreen(<Settings />)
    const card = (await screen.findByRole('heading', { name: 'Gas for trips' })).closest('section') as HTMLElement
    await userEvent.type(within(card).getByLabelText('Car miles per gallon'), '0')
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }))
    expect(saved('settings').find((r) => r.key === 'fuel_mpg')).toBeUndefined()
    await userEvent.clear(within(card).getByLabelText('Car miles per gallon'))
    await userEvent.type(within(card).getByLabelText('Car miles per gallon'), '30')
    await userEvent.type(within(card).getByLabelText('Gas price per gallon ($)'), '3.45')
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saved('settings').find((r) => r.key === 'fuel_mpg')).toEqual({ id: 'setting-fuel_mpg', key: 'fuel_mpg', value: '30' }))
    expect(saved('settings').find((r) => r.key === 'fuel_price')).toMatchObject({ id: 'setting-fuel_price', value: '3.45' })
  })
})

describe('gas on the place list', () => {
  beforeEach(() => put('trip_plans', []))
  it('shows a round-trip gas guess for each place, using the default mpg and price', async () => {
    renderScreen(<Travel />)
    const row = (await screen.findByText('Austin')).closest('li') as HTMLElement
    expect(within(row).getByText(/~\$40 gas round trip/)).toBeInTheDocument()
  })
  it('follows the saved settings', async () => {
    put('settings', [{ id: 's1', key: 'savings_target', value: '10000' }, { id: 's2', key: 'fuel_mpg', value: '50' }])
    renderScreen(<Travel />)
    const row = (await screen.findByText('Austin')).closest('li') as HTMLElement
    expect(within(row).getByText(/~\$20 gas round trip/)).toBeInTheDocument()
  })
})

describe('trip budget', () => {
  it('shows gas for a driving trip, with where the figure came from', async () => {
    page()
    const card = await budget()
    expect(within(card).getByRole('checkbox', { name: "We're driving" })).toBeChecked()
    expect(within(card).getByText('~$40')).toBeInTheDocument()
    expect(within(card).getByText(/165 mi each way, a rough guess from the drive hours · 25 mpg at \$3 a gallon/)).toBeInTheDocument()
    expect(within(card).getByText('Total: ~$40')).toBeInTheDocument()
  })
  it('drops gas from the total when driving is turned off, and remembers it', async () => {
    page()
    const card = await budget()
    await userEvent.click(within(card).getByRole('checkbox', { name: "We're driving" }))
    await waitFor(() => expect(saved('trip_plans')[0].drive).toBe(false))
    expect(within(card).getByText('Total: ~$0')).toBeInTheDocument()
    expect(within(card).queryByText(/Gas, round trip/)).toBeNull()
  })
  it('starts with driving off when a flight is logged for the trip, and totals its cost', async () => {
    put('flights', [{ id: 'f1', from_name: 'Houston', to_name: 'Austin', depart_date: '2027-01-10', airline: 'Southwest', place_id: 'p1', cost: 240 }])
    page()
    const card = await budget()
    expect(within(card).getByRole('checkbox', { name: "We're driving" })).not.toBeChecked()
    expect(within(card).getByText('Houston to Austin')).toBeInTheDocument()
    expect(within(card).getByText('$240')).toBeInTheDocument()
    expect(within(card).getByText('Total: ~$240')).toBeInTheDocument()
  })
  it('adds and removes an extra cost and adds it to the total', async () => {
    page()
    const card = await budget()
    await userEvent.type(within(card).getByLabelText('What for'), 'Hotel')
    await userEvent.type(within(card).getByLabelText('Amount ($)'), '180')
    await userEvent.click(within(card).getByRole('button', { name: 'Add cost' }))
    await waitFor(() => expect(saved('trip_costs')[0]).toMatchObject({ trip_id: 't1', label: 'Hotel', amount: 180, added_by: 'a' }))
    expect(await within(card).findByText('Total: ~$220')).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Remove Hotel' }))
    await waitFor(() => expect(saved('trip_costs')).toHaveLength(0))
  })
  it('asks for a label and a positive amount', async () => {
    page()
    const card = await budget()
    await userEvent.click(within(card).getByRole('button', { name: 'Add cost' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent('Say what it is for.')
    await userEvent.type(within(card).getByLabelText('What for'), 'Food')
    await userEvent.type(within(card).getByLabelText('Amount ($)'), '-5')
    await userEvent.click(within(card).getByRole('button', { name: 'Add cost' }))
    expect(await within(card).findByRole('alert')).toHaveTextContent('Enter an amount above zero.')
    expect(saved('trip_costs')).toHaveLength(0)
  })
  it('does not count another trip\'s costs', async () => {
    put('trip_costs', [{ id: 'c9', trip_id: 'other', label: 'Elsewhere', amount: 999, added_by: 'a' }])
    page()
    const card = await budget()
    expect(within(card).queryByText('Elsewhere')).toBeNull()
    expect(within(card).getByText('Total: ~$40')).toBeInTheDocument()
  })
  it('still shows the budget, without add or remove controls, in a view-only copy', async () => {
    put('trip_costs', [{ id: 'c1', trip_id: 't1', label: 'Hotel', amount: 180, added_by: 'a' }])
    loadSnapshot(getAllRows())
    page()
    const card = await budget()
    expect(within(card).getByText('Hotel')).toBeInTheDocument()
    expect(within(card).getByRole('checkbox', { name: "We're driving" })).toBeDisabled()
    expect(within(card).queryByRole('button', { name: 'Add cost' })).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Remove Hotel' })).toBeNull()
  })
  it('gets the road distance for a pinned place and saves it with its start and pin', async () => {
    put('places', [{ id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: false, lat: 30.2672, lng: -97.7431 }])
    put('settings', [{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }, { id: 'h3', key: 'home_name', value: 'Houston' }])
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ code: 'Ok', routes: [{ duration: 9900, distance: 260000 }] }) })))
    page()
    const card = await budget()
    expect(within(card).getByText(/estimated from the map/)).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Get the road distance' }))
    await waitFor(() => expect(saved('places')[0]).toMatchObject({ route_miles: 161.6, route_key: '29.760,-95.370|30.267,-97.743' }))
    expect(await within(card).findByText(/162 mi each way, by road/)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Get the road distance' })).toBeNull()
  })
  it('says so when the route service fails', async () => {
    put('places', [{ id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: false, lat: 30.2672, lng: -97.7431 }])
    put('settings', [{ id: 'h1', key: 'home_lat', value: '29.7604' }, { id: 'h2', key: 'home_lng', value: '-95.3698' }])
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
    page()
    const card = await budget()
    await userEvent.click(within(card).getByRole('button', { name: 'Get the road distance' }))
    expect(await within(card).findByRole('status')).toHaveTextContent('The driving route is not available right now')
    expect(saved('places')[0].route_miles).toBeUndefined()
  })
})

describe('packing list', () => {
  const packing = async () => (await screen.findByRole('heading', { name: 'Packing list' })).closest('section') as HTMLElement
  it('adds an item as its own row, ticks it, and unchecks all', async () => {
    page()
    const card = await packing()
    expect(within(card).getByText('Nothing on the list yet.')).toBeInTheDocument()
    await userEvent.type(within(card).getByLabelText('Add an item'), 'Charger')
    await userEvent.click(within(card).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(saved('trip_items')).toHaveLength(1))
    expect(saved('trip_items')[0]).toMatchObject({ trip_id: 't1', text: 'Charger', done: false, added_by: 'a' })
    await userEvent.type(within(card).getByLabelText('Add an item'), 'Sunscreen')
    await userEvent.click(within(card).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(saved('trip_items')).toHaveLength(2))
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Charger' }))
    await waitFor(() => expect(saved('trip_items').find((i) => i.text === 'Charger')?.done).toBe(true))
    expect(saved('trip_items').find((i) => i.text === 'Sunscreen')?.done).toBe(false)
    expect(within(card).getByText('1 of 2 packed')).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Uncheck all' }))
    await waitFor(() => expect(saved('trip_items').every((i) => i.done === false)).toBe(true))
  })
  it('lists only this trip\'s items, and removes one', async () => {
    put('trip_items', [
      { id: 'i1', trip_id: 't1', text: 'Charger', done: false, added_by: 'a' },
      { id: 'i2', trip_id: 'gone', text: 'Ghost item', done: false, added_by: 'a' },
    ])
    page()
    const card = await packing()
    expect(within(card).getByText('Charger')).toBeInTheDocument()
    expect(within(card).queryByText('Ghost item')).toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Remove Charger' }))
    await waitFor(() => expect(saved('trip_items').map((i) => i.id)).toEqual(['i2']))
  })
  it('does not add an empty item', async () => {
    page()
    const card = await packing()
    await userEvent.click(within(card).getByRole('button', { name: 'Add' }))
    expect(saved('trip_items')).toHaveLength(0)
  })
  it('is read-only in a view-only copy', async () => {
    put('trip_items', [{ id: 'i1', trip_id: 't1', text: 'Charger', done: false, added_by: 'a' }])
    loadSnapshot(getAllRows())
    page()
    const card = await packing()
    expect(within(card).getByRole('checkbox', { name: 'Charger' })).toBeDisabled()
    expect(within(card).queryByLabelText('Add an item')).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Remove Charger' })).toBeNull()
  })
})

describe('trip notes', () => {
  it('saves where we are staying only when Save is pressed', async () => {
    page()
    const card = (await screen.findByRole('heading', { name: 'Stay and notes' })).closest('section') as HTMLElement
    const save = within(card).getByRole('button', { name: 'Save notes' })
    expect(save).toBeDisabled()
    fireEvent.change(within(card).getByLabelText('Where we are staying'), { target: { value: '  Hilton Austin ' } })
    fireEvent.change(within(card).getByLabelText('Notes and confirmation numbers'), { target: { value: 'Conf ABC123' } })
    expect(saved('trip_plans')[0].stay).toBeUndefined()
    await userEvent.click(save)
    await waitFor(() => expect(saved('trip_plans')[0]).toMatchObject({ stay: 'Hilton Austin', notes: 'Conf ABC123' }))
  })
  it('shows saved notes as text in a view-only copy', async () => {
    put('trip_plans', [trip({ stay: 'Hilton Austin', notes: 'Conf ABC123' })])
    loadSnapshot(getAllRows())
    page()
    expect(await screen.findByText('Hilton Austin')).toBeInTheDocument()
    expect(screen.getByText('Conf ABC123')).toBeInTheDocument()
    expect(screen.queryByLabelText('Where we are staying')).toBeNull()
  })
})

describe('removing a trip', () => {
  it('also removes its packing items and costs, and leaves other trips alone', async () => {
    put('trip_plans', [trip(), trip({ id: 't2', place_id: 'p2' })])
    put('trip_items', [{ id: 'i1', trip_id: 't1', text: 'Charger', done: false, added_by: 'a' }, { id: 'i2', trip_id: 't2', text: 'Hat', done: false, added_by: 'a' }])
    put('trip_costs', [{ id: 'c1', trip_id: 't1', label: 'Hotel', amount: 100, added_by: 'a' }, { id: 'c2', trip_id: 't2', label: 'Food', amount: 50, added_by: 'a' }])
    renderScreen(<Travel />)
    const austin = (await screen.findByRole('link', { name: 'Austin' })).closest('li') as HTMLElement
    await userEvent.click(within(austin).getByRole('button', { name: 'Remove trip' }))
    await waitFor(() => expect(saved('trip_plans').map((t) => t.id)).toEqual(['t2']))
    expect(saved('trip_items').map((i) => i.id)).toEqual(['i2'])
    expect(saved('trip_costs').map((c) => c.id)).toEqual(['c2'])
  })
})
