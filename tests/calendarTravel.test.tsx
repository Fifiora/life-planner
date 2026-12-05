import { describe, it, expect, beforeEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Calendar from '../src/screens/Calendar'
import { getAllRows, loadSnapshot } from '../src/data/tableStore'
import { addDays, todayCT } from '../src/lib/dates'
import { renderScreen, seedPlanner } from './seed'

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const trip = (over: Record<string, unknown> = {}) => ({ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned', ...over })
const flight = (over: Record<string, unknown> = {}) => ({ id: 'f1', from_name: 'Houston', to_name: 'Denver', depart_date: '2027-01-20', return_date: '2027-01-25', place_id: 'p2', ...over })
const cell = (container: HTMLElement, date: string) => container.querySelector(`[data-date="${date}"]`) as HTMLElement
const hasTravelDot = (el: HTMLElement) => el.querySelector('[data-marker="travel"]') !== null

beforeEach(() => seedPlanner())

describe('Calendar: trips and flights', () => {
  it('marks every day of a dated trip, counts it, and leaves other days alone', () => {
    put('trip_plans', [trip({ start_date: '2027-01-15', end_date: '2027-01-17' })])
    const { container } = renderScreen(<Calendar initialDate="2027-01-10" />)
    for (const d of ['2027-01-15', '2027-01-16', '2027-01-17']) {
      expect(hasTravelDot(cell(container, d))).toBe(true)
      expect(cell(container, d).getAttribute('aria-label')).toMatch(/, 1 event$/)
    }
    expect(hasTravelDot(cell(container, '2027-01-14'))).toBe(false)
    expect(hasTravelDot(cell(container, '2027-01-18'))).toBe(false)
  })

  it('opens a day with a link to the trip and no edit controls', async () => {
    put('trip_plans', [trip({ start_date: '2027-01-15', end_date: '2027-01-17' })])
    const { container } = renderScreen(<Calendar initialDate="2027-01-10" />)
    await userEvent.click(cell(container, '2027-01-16'))
    const dialog = await screen.findByRole('dialog', { name: 'Day details' })
    expect(within(dialog).getByText('Travel')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Austin trip' })).toHaveAttribute('href', '/travel/trip/t1')
    expect(within(dialog).queryByRole('button', { name: /^Edit Austin trip/ })).toBeNull()
  })

  it('marks the days a flight leaves and comes back', async () => {
    put('flights', [flight()])
    const { container } = renderScreen(<Calendar initialDate="2027-01-10" />)
    expect(hasTravelDot(cell(container, '2027-01-20'))).toBe(true)
    expect(hasTravelDot(cell(container, '2027-01-25'))).toBe(true)
    expect(hasTravelDot(cell(container, '2027-01-22'))).toBe(false)
    await userEvent.click(cell(container, '2027-01-25'))
    const dialog = await screen.findByRole('dialog', { name: 'Day details' })
    expect(within(dialog).getByRole('link', { name: 'Flight to Houston' })).toHaveAttribute('href', '/travel')
  })

  it('lists a trip with no dates above the grid, and does not mark any day for it', () => {
    put('trip_plans', [trip()])
    const { container } = renderScreen(<Calendar initialDate="2027-01-10" />)
    const strip = screen.getByRole('region', { name: 'Trips without dates in January 2027' })
    expect(within(strip).getByRole('link', { name: 'Austin' })).toHaveAttribute('href', '/travel/trip/t1')
    expect(container.querySelectorAll('[data-marker="travel"]')).toHaveLength(0)
  })

  it('does not list an undated trip under a different month', () => {
    put('trip_plans', [trip({ planned_month: '2027-02' })])
    renderScreen(<Calendar initialDate="2027-01-10" />)
    expect(screen.queryByRole('region', { name: /Trips without dates/ })).toBeNull()
  })

  it('shows a day that only has a flight in the agenda', async () => {
    const day = addDays(todayCT(), 3)
    put('flights', [flight({ depart_date: day, return_date: null })])
    renderScreen(<Calendar />)
    await userEvent.click(screen.getByRole('button', { name: 'Agenda view' }))
    expect(await screen.findByRole('link', { name: 'Flight to Denver' })).toHaveAttribute('href', '/travel')
  })

  it('still shows travel in a view-only copy', async () => {
    put('trip_plans', [trip({ start_date: '2027-01-15', end_date: '2027-01-17' })])
    loadSnapshot(getAllRows())
    const { container } = renderScreen(<Calendar initialDate="2027-01-10" />)
    expect(hasTravelDot(cell(container, '2027-01-16'))).toBe(true)
    await userEvent.click(cell(container, '2027-01-16'))
    expect(within(await screen.findByRole('dialog', { name: 'Day details' })).getByRole('link', { name: 'Austin trip' })).toBeInTheDocument()
  })
})
