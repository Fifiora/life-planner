import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Travel from '../src/screens/Travel'
import TripPage from '../src/screens/TripPage'
import { Route, Routes } from 'react-router-dom'
import { getAllRows, loadSnapshot } from '../src/data/tableStore'
import { createPhotoStore, createReceiptStore, journalStore, PHOTO_DBS, type PhotoStore } from '../src/lib/receipts'
import { eraseThisPhone } from '../src/lib/session'
import { PlaceJournal } from '../src/ui/PlaceJournal'
import { renderScreen, saved, seedPlanner } from './seed'

const put = (table: string, rows: unknown[]) => localStorage.setItem(`lp.data.${table}`, JSON.stringify(rows))
const austin = { id: 'p1', name: 'Austin', drive_hours: 3, rank: 1, visited: true }
const img = (size = 100) => { const f = new File(['x'], 'a.jpg', { type: 'image/jpeg' }); Object.defineProperty(f, 'size', { value: size }); return f }

function fakeStore(keys: string[] = []): PhotoStore & { put: ReturnType<typeof vi.fn> } {
  const m = new Map<string, Blob>(keys.map((k) => [k, new Blob(['x'])]))
  return {
    put: vi.fn(async (id: string, blob: Blob) => void m.set(id, blob)),
    get: async (id: string) => m.get(id) ?? null,
    remove: async (id: string) => void m.delete(id),
    list: async (prefix: string) => [...m.keys()].filter((k) => k.startsWith(`${prefix}/`)).sort(),
  }
}

const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }
beforeEach(() => {
  vi.restoreAllMocks()
  seedPlanner()
  put('places', [austin])
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  URL.createObjectURL = original.create
  URL.revokeObjectURL = original.revoke
})

describe('photo store', () => {
  it('lists only the keys under one place, and keeps receipts separate', async () => {
    const store = createPhotoStore('t1')
    const blob = new Blob(['x'])
    await store.put('p1/a', blob)
    await store.put('p1/b', blob)
    await store.put('p2/a', blob)
    await store.put('p10/a', blob)
    expect(await store.list('p1')).toEqual(['p1/a', 'p1/b'])
    await store.remove('p1/a')
    expect(await store.list('p1')).toEqual(['p1/b'])
    const receipts = createReceiptStore()
    await receipts.put('r1', blob)
    expect(await receipts.get('r1')).toBeTruthy()
    expect(await store.get('r1')).toBeNull()
  })
})

describe('PlaceJournal', () => {
  it('keeps a shrunk photo under the place and shows it', async () => {
    const store = fakeStore()
    const small = new Blob(['tiny'])
    const compress = vi.fn(async () => small)
    renderScreen(<PlaceJournal place={austin} store={store} compress={compress} />)
    await userEvent.upload(screen.getByLabelText('Add a photo'), img())
    await waitFor(() => expect(store.put).toHaveBeenCalledTimes(1))
    expect(store.put.mock.calls[0][0]).toMatch(/^p1\/.+/)
    expect(store.put.mock.calls[0][1]).toBe(small)
    expect(await screen.findByRole('img', { name: 'Photo 1 of Austin' })).toHaveAttribute('src', 'blob:photo')
  })

  it('lists photos already kept and removes one', async () => {
    const store = fakeStore(['p1/a', 'p1/b', 'p2/other'])
    renderScreen(<PlaceJournal place={austin} store={store} compress={async (b) => b} />)
    expect(await screen.findByRole('img', { name: 'Photo 2 of Austin' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Photo 3 of Austin' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Photo 1 of Austin' }))
    await waitFor(() => expect(screen.queryByRole('img', { name: 'Photo 2 of Austin' })).toBeNull())
    expect(await store.list('p1')).toEqual(['p1/b'])
  })

  it('refuses a 7th photo', async () => {
    const store = fakeStore(['p1/1', 'p1/2', 'p1/3', 'p1/4', 'p1/5', 'p1/6'])
    renderScreen(<PlaceJournal place={austin} store={store} compress={async (b) => b} />)
    await screen.findByRole('img', { name: 'Photo 6 of Austin' })
    await userEvent.upload(screen.getByLabelText('Add a photo'), img())
    expect(await screen.findByRole('alert')).toHaveTextContent('up to 6 photos')
    expect(store.put).not.toHaveBeenCalled()
  })

  it('refuses a 16 MB file before trying to shrink it', async () => {
    const store = fakeStore()
    const compress = vi.fn(async (b: Blob) => b)
    renderScreen(<PlaceJournal place={austin} store={store} compress={compress} />)
    await userEvent.upload(screen.getByLabelText('Add a photo'), img(16 * 1024 * 1024))
    expect(await screen.findByRole('alert')).toHaveTextContent('over 15 MB')
    expect(compress).not.toHaveBeenCalled()
    expect(store.put).not.toHaveBeenCalled()
  })

  it('does not keep a photo that is still over 1 MB after shrinking', async () => {
    const store = fakeStore()
    const big = new Blob([new Uint8Array(1024 * 1024 + 1)])
    renderScreen(<PlaceJournal place={austin} store={store} compress={async () => big} />)
    await userEvent.upload(screen.getByLabelText('Add a photo'), img())
    expect(await screen.findByRole('alert')).toHaveTextContent('still too big')
    expect(store.put).not.toHaveBeenCalled()
  })

  it('says so when the phone cannot save the photo', async () => {
    const store = fakeStore()
    store.put.mockRejectedValueOnce(new Error('The photo could not be saved (is the phone full?).'))
    renderScreen(<PlaceJournal place={austin} store={store} compress={async (b) => b} />)
    await userEvent.upload(screen.getByLabelText('Add a photo'), img())
    expect(await screen.findByRole('alert')).toHaveTextContent('is the phone full?')
    expect(screen.queryByRole('img', { name: /Photo 1/ })).toBeNull()
  })

  it('saves the note with the place, only when it changed', async () => {
    renderScreen(<PlaceJournal place={austin} store={fakeStore()} compress={async (b) => b} />)
    const save = screen.getByRole('button', { name: 'Save note' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('What we did and what we liked'), { target: { value: ' Great tacos ' } })
    await userEvent.click(save)
    await waitFor(() => expect(saved('places').find((p) => p.id === 'p1')?.journal).toBe('Great tacos'))
  })

  it('shows the note as text, with no inputs, in a view-only copy', async () => {
    put('places', [{ ...austin, journal: 'Great tacos' }])
    loadSnapshot(getAllRows())
    renderScreen(<PlaceJournal place={{ ...austin, journal: 'Great tacos' }} store={fakeStore()} compress={async (b) => b} />)
    expect(await screen.findByText('Great tacos')).toBeInTheDocument()
    expect(screen.queryByLabelText('Add a photo')).toBeNull()
    expect(screen.queryByLabelText('What we did and what we liked')).toBeNull()
  })
})

describe('Journal in Travel and on the trip page', () => {
  it('is offered for a visited place only', async () => {
    put('places', [austin, { id: 'p2', name: 'Denver', drive_hours: 9, rank: 2, visited: false }])
    put('trip_plans', [])
    renderScreen(<Travel />)
    const visited = (await screen.findByText('Austin')).closest('li') as HTMLElement
    const notYet = screen.getByText('Denver').closest('li') as HTMLElement
    expect(within(visited).getByRole('button', { name: 'Journal' })).toBeInTheDocument()
    expect(within(notYet).queryByRole('button', { name: 'Journal' })).toBeNull()
    await userEvent.click(within(visited).getByRole('button', { name: 'Journal' }))
    expect(await screen.findByRole('dialog', { name: 'Journal: Austin' })).toBeInTheDocument()
  })

  it('removes a place\'s photos when the place is deleted', async () => {
    put('trip_plans', [])
    const list = vi.spyOn(journalStore, 'list').mockResolvedValue(['p1/a', 'p1/b'])
    const remove = vi.spyOn(journalStore, 'remove').mockResolvedValue(undefined)
    renderScreen(<Travel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Austin' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit place' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2))
    expect(list).toHaveBeenCalledWith('p1')
    expect(remove).toHaveBeenCalledWith('p1/a')
    expect(saved('places').find((p) => p.id === 'p1')).toBeUndefined()
  })

  const tripPage = () => renderScreen(<Routes><Route path="/travel/trip/:id" element={<TripPage />} /></Routes>, '/travel/trip/t1')
  it('shows a journal on the page of a finished trip', async () => {
    put('trip_plans', [{ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'done' }])
    tripPage()
    expect(await screen.findByRole('heading', { name: 'Journal' })).toBeInTheDocument()
    expect(screen.getByLabelText('Add a photo')).toBeInTheDocument()
  })

  it('does not show one on a trip that is still planned', async () => {
    put('trip_plans', [{ id: 't1', place_id: 'p1', planned_month: '2027-01', status: 'planned' }])
    tripPage()
    await screen.findByRole('heading', { name: 'Austin' })
    expect(screen.queryByRole('heading', { name: 'Journal' })).toBeNull()
  })
})

describe('erase this phone', () => {
  it('also deletes the receipt and journal photo databases', () => {
    const idb = { deleteDatabase: vi.fn() }
    eraseThisPhone(localStorage, sessionStorage, idb as unknown as IDBFactory)
    expect(PHOTO_DBS).toEqual(['lp-receipts', 'lp-journal'])
    expect(idb.deleteDatabase.mock.calls.map((c) => c[0])).toEqual(['lp-receipts', 'lp-journal'])
  })
})
