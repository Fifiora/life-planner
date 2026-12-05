import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import { renderScreen, saved, seedPlanner } from './seed'

const houston = { geometry: { coordinates: [-95.37, 29.76] }, properties: { name: 'Houston', state: 'Texas', country: 'United States' } }
const houstonMo = { geometry: { coordinates: [-91.96, 37.33] }, properties: { name: 'Houston', state: 'Missouri', country: 'United States' } }

/** Photon answers searches with `features` and the reverse lookup with `reverse`; everything else is empty. */
const stub = (features: unknown[], reverse: unknown[] = []) => vi.fn(async (url: string) => {
  const u = String(url)
  if (u.includes('photon.komoot.io/reverse')) return { ok: true, json: async () => ({ features: reverse }) }
  if (u.includes('photon.komoot.io')) return { ok: true, json: async () => ({ features }) }
  return { ok: true, json: async () => [] }
})

const setLocation = (geo: unknown) => Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true })

describe('setting the starting point', () => {
  beforeEach(() => { seedPlanner() })
  afterEach(() => { setLocation(undefined) })

  it('uses where you are in one tap, naming the town', async () => {
    setLocation({ getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 29.76043, longitude: -95.36981 } }) })
    vi.stubGlobal('fetch', stub([], [{ properties: { city: 'Houston', state: 'Texas' } }]))
    renderScreen(<Travel />)
    expect(await screen.findByTestId('home-line')).toHaveTextContent('No starting point yet')
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
    await waitFor(() => expect(screen.getByTestId('home-line')).toHaveTextContent('Starting point: Houston, Texas'))
    const get = (k: string) => saved('settings').find((r) => r.key === k)?.value
    expect(get('home_name')).toBe('Houston, Texas')
    expect(Number(get('home_lat'))).toBeCloseTo(29.76, 3)
    expect(get('home_lat')).toBe('29.76') // rounded to about 100 m
  })

  it('falls back to a plain label when the town name cannot be had', async () => {
    setLocation({ getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 30.1, longitude: -97.2 } }) })
    vi.stubGlobal('fetch', stub([], []))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
    await waitFor(() => expect(screen.getByTestId('home-line')).toHaveTextContent('Starting point: My location'))
  })

  it('explains when location is blocked and leaves the starting point alone', async () => {
    setLocation({ getCurrentPosition: (_ok: unknown, bad: (e: { code: number }) => void) => bad({ code: 1 }) })
    vi.stubGlobal('fetch', stub([]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(await screen.findByText(/Location is blocked for this site/)).toBeInTheDocument()
    expect(screen.getByTestId('home-line')).toHaveTextContent('No starting point yet')
  })

  it('says so when the browser cannot share a location', async () => {
    setLocation(undefined)
    vi.stubGlobal('fetch', stub([]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(await screen.findByText(/cannot share your location/)).toBeInTheDocument()
  })

  it('lets you type a city, see suggestions, and click one to set it', async () => {
    vi.stubGlobal('fetch', stub([houston, houstonMo]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Type a city' }))
    await userEvent.type(screen.getByLabelText('Starting city'), 'Houston')
    const list = await screen.findByRole('list', { name: 'Starting point results' }, { timeout: 3000 })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.click(within(list).getByRole('button', { name: /Houston, Texas/ }))
    await waitFor(() => expect(screen.getByTestId('home-line')).toHaveTextContent('Starting point: Houston, Texas'))
    expect(screen.queryByLabelText('Starting city')).toBeNull() // the search closes itself
  })

  it('sets a single clear match straight away on Search, and offers Change afterwards', async () => {
    vi.stubGlobal('fetch', stub([houston]))
    renderScreen(<Travel />)
    await screen.findByTestId('home-line')
    await userEvent.click(screen.getByRole('button', { name: 'Type a city' }))
    const input = screen.getByLabelText('Starting city')
    await userEvent.type(input, 'Houston')
    await userEvent.click(within(input.closest('form') as HTMLElement).getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(screen.getByTestId('home-line')).toHaveTextContent('Starting point: Houston, Texas'))
    expect(screen.getByRole('button', { name: 'Change' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Type a city' })).toBeNull()
  })

  it('keeps the card quiet once set: just the line and Change, with the tools tucked away', async () => {
    localStorage.setItem('lp.data.settings', JSON.stringify([
      { id: 'a', key: 'home_name', value: 'Houston, Texas' }, { id: 'b', key: 'home_lat', value: '29.76' }, { id: 'c', key: 'home_lng', value: '-95.37' },
    ]))
    vi.stubGlobal('fetch', stub([]))
    renderScreen(<Travel />)
    expect(await screen.findByTestId('home-line')).toHaveTextContent('Starting point: Houston, Texas')
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull()
    expect(screen.queryByLabelText('Starting city')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeInTheDocument()
    expect(screen.getByLabelText('Starting city')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull()
  })
})
