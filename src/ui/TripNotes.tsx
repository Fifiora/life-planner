import { useState } from 'react'
import type { TripPlan } from '../types'

/** Where we are staying, and confirmation numbers. Saved with a button, so each keystroke is not a synced edit. */
export function TripNotes({ trip, readOnly, onSave }: { trip: TripPlan; readOnly: boolean; onSave: (patch: Partial<TripPlan>) => void | Promise<void> }) {
  const [stay, setStay] = useState(trip.stay ?? '')
  const [notes, setNotes] = useState(trip.notes ?? '')
  const changed = stay !== (trip.stay ?? '') || notes !== (trip.notes ?? '')

  return (
    <section className="card">
      <div className="card-head"><div className="card-title"><span className="accent-bar" style={{ background: 'var(--travel)' }} /><h2>Stay and notes</h2></div></div>
      {readOnly ? (
        <>
          {trip.stay ? <p><strong>Staying:</strong> {trip.stay}</p> : null}
          {trip.notes ? <p style={{ whiteSpace: 'pre-wrap' }}>{trip.notes}</p> : null}
          {!trip.stay && !trip.notes && <p className="muted small">Nothing here yet.</p>}
        </>
      ) : (
        <>
          <label className="label" htmlFor="trip-stay">Where we are staying</label>
          <input id="trip-stay" className="input" value={stay} onChange={(e) => setStay(e.target.value)} />
          <label className="label" htmlFor="trip-notes">Notes and confirmation numbers</label>
          <textarea id="trip-notes" className="input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ padding: '0.5rem 0.75rem' }} />
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={!changed} onClick={async () => { setStay(stay.trim()); setNotes(notes.trim()); await onSave({ stay: stay.trim() || null, notes: notes.trim() || null }) }}>Save notes</button>
          </div>
        </>
      )}
    </section>
  )
}
