import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TabBar } from '../src/ui/TabBar'

describe('Settings in the navigation bar', () => {
  it('is the last link in the bar, after the seven areas', () => {
    render(<MemoryRouter><TabBar /></MemoryRouter>)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(8)
    expect(links[7]).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  })
  it('is left out on a view-only copy', () => {
    render(<MemoryRouter><TabBar showSettings={false} /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(7)
  })
})

describe('More menu on a phone', () => {
  it('opens and closes, and keeps every area as a link', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    render(<MemoryRouter><TabBar /></MemoryRouter>)
    const more = screen.getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    for (const n of ['Study', 'Travel', 'Food', 'Finance']) expect(screen.getByRole('link', { name: n })).toBeInTheDocument()
    await userEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(screen.getByRole('link', { name: 'Travel' }))
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'false')
  })
})
