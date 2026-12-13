import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import { buildExport } from '../src/lib/export'
import { trimForSharing } from '../src/lib/snapshot'
import { LIVE_MAX_AGE_MS, ageLabel, isLive, shouldPublish } from '../src/lib/liveLocation'
import { LiveLocationProvider } from '../src/ui/LiveLocation'
import { renderScreen, saved, seedPlanner } from './seed'

const renderTravel = () => renderScreen(<LiveLocationProvider><Travel /></LiveLocationProvider>)

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const fix = (at: number, lat = 30, lng = -97) => ({ at, lat, lng })

describe('when to send a new position', () => {
  it('sends the first one, then waits for movement or a heartbeat', () => {
    expect(shouldPublish(null, fix(0))).toBe(true)
    expect(shouldPublish(fix(0), fix(5_000, 31))).toBe(false) // too soon, even if far
    expect(shouldPublish(fix(0), fix(20_000, 30.00001))).toBe(false) // a metre or so
    expect(shouldPublish(fix(0), fix(20_000, 30.01))).toBe(true) // about a kilometre
    expect(shouldPublish(fix(0), fix(121_000))).toBe(true) // standing still, heartbeat
  })
  it('never sends a nonsense position', () => {
    expect(shouldPublish(null, fix(0, 95))).toBe(false)
    expect(shouldPublish(null, fix(0, NaN))).toBe(false)
  })
  it('treats a position as live for 15 minutes', () => {
    const now = 10_000_000
    expect(isLive(fix(now - 60_000), now)).toBe(true)
    expect(isLive(fix(now - LIVE_MAX_AGE_MS - 1), now)).toBe(false)
    expect(isLive(fix(now + 5 * 60_000), now)).toBe(false)
    expect(ageLabel(30_000)).toBe('just now')
    expect(ageLabel(5 * 60_000)).toBe('5 min ago')
  })
})

describe('where someone is is never written to a file or a link', () => {
  const rows = { live_locations: [{ id: 'loc-1', member_id: 'a', lat: 30, lng: -97, at: 1 }], places: [{ id: 'p1' }] }
  it('is left out of a backup', () => {
    const out = JSON.parse(buildExport(rows))
    expect(out.live_locations).toBeUndefined()
    expect(out.places).toHaveLength(1)
  })
  it('is left out of a view-only copy', () => {
    expect(trimForSharing(rows, '2026-12-01').live_locations).toEqual([])
  })
})

describe('the live location switch', () => {
  let watchCb: ((p: unknown) => void) | null
  beforeEach(() => {
    seedPlanner()
    put('places', [])
    put('trip_plans', [])
    watchCb = null
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: vi.fn((ok: (p: unknown) => void) => { watchCb = ok; return 7 }),
        clearWatch: vi.fn(),
      },
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('is on by default and starts watching', async () => {
    renderTravel()
    const sw = await screen.findByRole('switch', { name: /Share my live location/ })
    expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(navigator.geolocation.watchPosition).toHaveBeenCalled()
  })

  it('stays off once this phone switched it off', async () => {
    localStorage.setItem('lp.loc.on', '0')
    renderTravel()
    expect(await screen.findByRole('switch', { name: /Share my live location/ })).toHaveAttribute('aria-checked', 'false')
    expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled()
  })

  it('goes off, and stays off, if the browser blocks location', async () => {
    ;(navigator.geolocation.watchPosition as ReturnType<typeof vi.fn>).mockImplementation((_ok: unknown, bad: (e: { code: number }) => void) => { bad({ code: 1 }); return 3 })
    renderTravel()
    await waitFor(() => expect(screen.getByRole('switch', { name: /Share my live location/ })).toHaveAttribute('aria-checked', 'false'))
    expect(localStorage.getItem('lp.loc.on')).toBe('0')
    expect(screen.getByText(/Location is blocked for this page/)).toBeInTheDocument()
  })

  it('saves this phone\'s position while on, and deletes it when switched off', async () => {
    renderTravel()
    await waitFor(() => expect(watchCb).not.toBeNull())
    act(() => watchCb!({ coords: { latitude: 30.27, longitude: -97.74 } }))
    await waitFor(() => expect(saved('live_locations')).toHaveLength(1))
    expect(saved('live_locations')[0]).toMatchObject({ member_id: 'a', lat: 30.27, lng: -97.74 })
    await userEvent.click(screen.getByRole('switch', { name: /Share my live location/ }))
    await waitFor(() => expect(saved('live_locations')).toHaveLength(0))
    expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(7)
  })

  it('shows the other phone\'s dot, but not one that has gone quiet', async () => {
    put('live_locations', [
      { id: 'loc-other', member_id: 'b', lat: 29.76, lng: -95.37, at: Date.now() - 2 * 60_000 },
      { id: 'loc-old', member_id: 'b', lat: 40, lng: -100, at: Date.now() - 60 * 60_000 },
    ])
    renderTravel()
    expect(await screen.findByText(/Ben · 2 min ago/)).toBeInTheDocument()
    expect(screen.getAllByText(/Ben ·/)).toHaveLength(1)
    expect(screen.getByText(/Showing Ben/)).toBeInTheDocument()
  })
})
