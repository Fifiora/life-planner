import { describe, it, expect, beforeEach } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Finance from '../src/screens/Finance'
import { todayCT } from '../src/lib/dates'
import { shiftMonthKey } from '../src/lib/format'
import { renderScreen, saved, seedPlanner } from './seed'

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const month = () => todayCT().slice(0, 7)
const payoff = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, amount: 500, category: 'debt', kind: 'one_time', due_month: shiftMonthKey(month(), -1), paid: false, ...extra })

beforeEach(() => {
  seedPlanner()
  put('bills', [])
})

const openBills = async () => { renderScreen(<Finance />); await userEvent.click(await screen.findByRole('tab', { name: 'Bills' })) }

describe('payoffs that were already cleared', () => {
  it('are not listed again in a later month', async () => {
    put('bills', [
      payoff('p1', 'Old card', { paid: true, paid_month: shiftMonthKey(month(), -2), due_month: shiftMonthKey(month(), -2) }),
      payoff('p2', 'Still owed'),
    ])
    await openBills()
    expect(await screen.findByText('Still owed')).toBeInTheDocument()
    expect(screen.queryByText('Old card')).toBeNull()
  })

  it('are listed in the month they were cleared, and stay listed there when cleared early', async () => {
    put('bills', [payoff('p1', 'Cleared now', { paid: true, paid_month: month(), due_month: shiftMonthKey(month(), 2) })])
    await openBills()
    expect(await screen.findByText('Cleared now')).toBeInTheDocument()
  })

  it('remember the month when marked paid, and forget it when un-marked', async () => {
    put('bills', [payoff('p1', 'Card')])
    await openBills()
    await userEvent.click(await screen.findByRole('button', { name: 'Mark paid' }))
    await vi_waitFor(() => expect(saved('bills')[0]).toMatchObject({ paid: true, paid_month: month() }))
    await userEvent.click(screen.getByRole('button', { name: 'Paid ✓' }))
    await vi_waitFor(() => expect(saved('bills')[0]).toMatchObject({ paid: false, paid_month: null }))
  })
})

describe('ending a monthly bill', () => {
  it('"Paid off: stop after this month" sets the end month, and "Bring it back" clears it', async () => {
    put('bills', [{ id: 'b1', name: 'Phone loan', amount: 80, category: 'debt', kind: 'recurring', due_month: null, paid: false }])
    await openBills()
    await userEvent.click(await screen.findByRole('button', { name: 'Phone loan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit bill' })
    await userEvent.click(within(dialog).getByRole('button', { name: /Paid off: stop after/ }))
    await vi_waitFor(() => expect(saved('bills')[0].end_month).toBe(month()))
    expect(await screen.findByText(/ends after/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Phone loan' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Bring it back' }))
    await vi_waitFor(() => expect(saved('bills')[0].end_month).toBeNull())
  })
})

import { waitFor as vi_waitFor } from '@testing-library/react'
