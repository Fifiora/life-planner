import { describe, it, expect, beforeEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import { journalStore } from '../src/lib/receipts'
import { renderScreen, saved, seedPlanner } from './seed'

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const austin = { id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: false }
const denver = { id: 'p2', name: 'Denver', drive_hours: 9, rank: 2, visited: false }

beforeEach(() => {
  vi.restoreAllMocks()
  seedPlanner()
  put('places', [austin, denver])
  put('trip_plans', [{ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned' }, { id: 't2', place_id: 'p2', planned_month: '2027-02', status: 'planned' }])
  put('trip_items', [{ id: 'i1', trip_id: 't1', text: 'Sunscreen', done: false, added_by: 'a' }])
  put('trip_costs', [{ id: 'c1', trip_id: 't1', label: 'Hotel', amount: 100, added_by: 'a' }])
  vi.spyOn(journalStore, 'list').mockResolvedValue([])
})

const row = async (name: string) => (await screen.findAllByText(name)).map((e) => e.closest('li') as HTMLElement).find((li) => within(li).queryByRole('button', { name: `Remove ${name}` }))!

describe('removing a place to go', () => {
  it('asks first, and keeping it changes nothing', async () => {
    renderScreen(<Travel />)
    const li = await row('Austin')
    await userEvent.click(within(li).getByRole('button', { name: 'Remove Austin' }))
    await userEvent.click(within(li).getByRole('button', { name: 'Keep' }))
    expect(saved('places').map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('removes the place and its trip, packing and costs, but not other places', async () => {
    renderScreen(<Travel />)
    const li = await row('Austin')
    await userEvent.click(within(li).getByRole('button', { name: 'Remove Austin' }))
    await userEvent.click(within(li).getByRole('button', { name: 'Yes, remove Austin' }))
    await waitFor(() => expect(saved('places').map((p) => p.id)).toEqual(['p2']))
    expect(saved('trip_plans').map((t) => t.id)).toEqual(['t2'])
    expect(saved('trip_items')).toHaveLength(0)
    expect(saved('trip_costs')).toHaveLength(0)
  })
})
