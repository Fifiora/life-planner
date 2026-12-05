import { describe, it, expect, beforeEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import Today from '../src/screens/Today'
import Travel from '../src/screens/Travel'
import TripPage from '../src/screens/TripPage'
import { getAllRows, loadSnapshot } from '../src/data/tableStore'
import { addDays, monthKeyCT, todayCT } from '../src/lib/dates'
import { renderScreen, saved, seedPlanner } from './seed'

const trip = (over: Record<string, unknown> = {}) => ({ id: 't1', place_id: 'p1', planned_month: monthKeyCT(), status: 'planned', ...over })
const setTrips = (rows: unknown[]) => localStorage.setItem('lp.data.trip_plans', JSON.stringify(rows))
const page = (route: string) => renderScreen(<Routes><Route path="/travel/trip/:id" element={<TripPage />} /></Routes>, route)

beforeEach(() => seedPlanner())

describe('Today trip countdown', () => {
  it('is hidden with nothing planned', async () => {
    renderScreen(<Today />)
    await screen.findByRole('navigation', { name: 'This week' })
    expect(screen.queryByLabelText('Next trip')).toBeNull()
  })
  it('counts down to a dated trip and links to its page', async () => {
    setTrips([trip({ start_date: addDays(todayCT(), 41), end_date: addDays(todayCT(), 43) })])
    renderScreen(<Today />)
    const card = await screen.findByLabelText('Next trip')
    expect(within(card).getByText('Austin in 41 days')).toBeInTheDocument()
    expect(within(card).getByText(/3 h drive/)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Open' })).toHaveAttribute('href', '/travel/trip/t1')
  })
  it('offers to pick a date for a month-only trip, but not in a view-only copy', async () => {
    setTrips([trip()])
    const first = renderScreen(<Today />)
    const card = await screen.findByLabelText('Next trip')
    expect(within(card).getByText('Austin this month')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Pick a date' })).toBeInTheDocument()
    first.unmount()
    loadSnapshot(getAllRows())
    renderScreen(<Today />)
    const again = await screen.findByLabelText('Next trip')
    expect(within(again).getByText('Austin this month')).toBeInTheDocument()
    expect(within(again).queryByRole('link', { name: 'Pick a date' })).toBeNull()
  })
})

describe('trip page', () => {
  it('says so when the trip is gone', async () => {
    page('/travel/trip/nope')
    expect(await screen.findByText('This trip was removed.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Travel' })).toHaveAttribute('href', '/travel')
  })
  it('saves dates and moves the month to match', async () => {
    setTrips([trip({ planned_month: '2026-12' })])
    page('/travel/trip/t1')
    await screen.findByRole('heading', { name: 'Austin' })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-01-15' } })
    fireEvent.change(screen.getByLabelText('End date (optional)'), { target: { value: '2027-01-18' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save dates' }))
    await waitFor(() => expect(saved('trip_plans')[0]).toMatchObject({ start_date: '2027-01-15', end_date: '2027-01-18', planned_month: '2027-01' }))
    expect(await screen.findByText('Jan 15 – Jan 18 · 2027')).toBeInTheDocument()
  })
  it('refuses an end date before the start', async () => {
    setTrips([trip()])
    page('/travel/trip/t1')
    await screen.findByRole('heading', { name: 'Austin' })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-01-15' } })
    fireEvent.change(screen.getByLabelText('End date (optional)'), { target: { value: '2027-01-10' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save dates' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("The end date can't be before the start date.")
    expect(saved('trip_plans')[0].start_date).toBeUndefined()
  })
  it('clears dates but keeps the month', async () => {
    setTrips([trip({ planned_month: '2027-01', start_date: '2027-01-15', end_date: '2027-01-18' })])
    page('/travel/trip/t1')
    await userEvent.click(await screen.findByRole('button', { name: 'Clear dates' }))
    await waitFor(() => expect(saved('trip_plans')[0]).toMatchObject({ start_date: null, end_date: null, planned_month: '2027-01' }))
  })
  it('shows the dates as text, without inputs, in a view-only copy', async () => {
    setTrips([trip({ planned_month: '2027-01', start_date: '2027-01-15' })])
    loadSnapshot(getAllRows())
    page('/travel/trip/t1')
    expect(await screen.findByText('Jan 15 · 2027')).toBeInTheDocument()
    expect(screen.queryByLabelText('Start date')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save dates' })).toBeNull()
  })
})

describe('Travel: planning with dates', () => {
  it('saves optional dates from the Plan sheet', async () => {
    renderScreen(<Travel />)
    const row = (await screen.findByText('Austin')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Plan Austin' })
    fireEvent.change(within(dialog).getByLabelText('Start date (optional)'), { target: { value: '2027-02-12' } })
    fireEvent.change(within(dialog).getByLabelText('End date (optional)'), { target: { value: '2027-02-14' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to plan' }))
    await waitFor(() => expect(saved('trip_plans')[0]).toMatchObject({ place_id: 'p1', planned_month: '2027-02', status: 'planned', start_date: '2027-02-12', end_date: '2027-02-14' }))
  })
  it('still saves a month-only trip with no date keys', async () => {
    renderScreen(<Travel />)
    const row = (await screen.findByText('Austin')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Plan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Plan Austin' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to plan' }))
    await waitFor(() => expect(saved('trip_plans')).toHaveLength(1))
    expect(saved('trip_plans')[0].start_date).toBeUndefined()
  })
  it('lists a dated trip with its dates and a link to its page', async () => {
    setTrips([trip({ planned_month: '2027-01', start_date: '2027-01-15', end_date: '2027-01-18' })])
    renderScreen(<Travel />)
    expect(await screen.findByText('Jan 15 – Jan 18 · 2027')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Austin' })).toHaveAttribute('href', '/travel/trip/t1')
  })
})
