import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, fireEvent, screen } from '@testing-library/react'
import Finance from '../src/screens/Finance'
import { monthLabel } from '../src/lib/format'
import { renderScreen, seedPlanner } from './seed'

beforeEach(() => { seedPlanner(); vi.useFakeTimers({ toFake: ['Date'] }) })
afterEach(() => vi.useRealTimers())

describe('Finance left open over a month-end', () => {
  it('moves to the new month when the app is opened again', async () => {
    vi.setSystemTime(new Date('2027-01-31T20:00:00-06:00'))
    renderScreen(<Finance />)
    expect(await screen.findByText(monthLabel('2027-01'))).toBeInTheDocument()
    vi.setSystemTime(new Date('2027-02-01T09:00:00-06:00'))
    act(() => { fireEvent(document, new Event('visibilitychange')) })
    expect(await screen.findByText(monthLabel('2027-02'))).toBeInTheDocument()
  })
})
