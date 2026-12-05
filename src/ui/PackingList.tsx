import { useState, type FormEvent } from 'react'
import { useHousehold } from '../data/household'
import { useTable } from '../data/useTable'
import type { TripItem } from '../types'

/** What to pack for one trip. Each item is its own row, so both phones can add and tick at once. */
export function PackingList({ tripId }: { tripId: string }) {
  const { me, readOnly } = useHousehold()
  const items = useTable<TripItem>('trip_items')
  const [text, setText] = useState('')
  const mine = items.rows.filter((i) => i.trip_id === tripId)
  const ordered = [...mine.filter((i) => !i.done), ...mine.filter((i) => i.done)]
  const ticked = mine.filter((i) => i.done)

  async function add(e: FormEvent) {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    await items.insert({ trip_id: tripId, text: t, done: false, added_by: me.id })
    setText('')
  }

  return (
    <section className="card">
      <div className="card-head">
        <div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Packing list</h2></div>
        {!readOnly && ticked.length > 0 && <button type="button" className="btn btn-small edit-only" onClick={() => void Promise.all(ticked.map((i) => items.update(i.id, { done: false })))}>Uncheck all</button>}
      </div>
      {mine.length === 0 ? <p className="muted small">Nothing on the list yet.</p> : (
        <>
          <p className="muted small">{ticked.length} of {mine.length} packed</p>
          <ul className="list">
            {ordered.map((i) => (
              <li key={i.id} className="list-row">
                <input type="checkbox" className="tick" checked={i.done} disabled={readOnly} aria-label={i.text} onChange={() => items.update(i.id, { done: !i.done })} />
                <span className="grow" style={{ textDecoration: i.done ? 'line-through' : undefined, opacity: i.done ? 0.55 : 1 }}>{i.text}</span>
                {!readOnly && <button type="button" className="icon-btn" aria-label={`Remove ${i.text}`} onClick={() => items.remove(i.id)}>✕</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      {!readOnly && (
        <form onSubmit={add} noValidate className="mt">
          <label className="label" htmlFor="pack-item">Add an item</label>
          <div className="find-row">
            <input id="pack-item" className="input grow" value={text} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn btn-primary">Add</button>
          </div>
        </form>
      )}
    </section>
  )
}
