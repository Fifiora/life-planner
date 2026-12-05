import { useEffect, useState } from 'react'
import { useHousehold } from '../data/household'
import { useTable } from '../data/useTable'
import { newId } from '../lib/ids'
import { compressImage, journalStore, type PhotoStore } from '../lib/receipts'
import type { Place } from '../types'

export const MAX_PHOTOS = 6
/** Bigger files are refused before they are decoded, so a huge photo cannot crash a phone. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024
/** A photo larger than this after shrinking is not kept. */
export const MAX_KEPT_BYTES = 1024 * 1024

function Thumb({ store, id, alt, onRemove }: { store: PhotoStore; id: string; alt: string; onRemove?: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let made: string | null = null
    let cancelled = false
    void store.get(id).then((blob) => {
      if (!blob || cancelled || typeof URL.createObjectURL !== 'function') return
      made = URL.createObjectURL(blob)
      setUrl(made)
    }).catch(() => undefined)
    return () => {
      cancelled = true
      if (made && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(made)
    }
  }, [store, id])
  return (
    <li className="journal-photo">
      {url ? <img src={url} alt={alt} /> : <span className="muted small">{alt}</span>}
      {onRemove && <button type="button" className="icon-btn" aria-label={`Remove ${alt}`} onClick={onRemove}>✕</button>}
    </li>
  )
}

/** A note and a few photos for a place we have been. The note is shared; photos stay on the phone that took them. */
export function PlaceJournal({ place, store = journalStore, compress = (f: Blob) => compressImage(f, 1280, 0.7) }: { place: Place; store?: PhotoStore; compress?: (file: Blob) => Promise<Blob> }) {
  const { readOnly } = useHousehold()
  const places = useTable<Place>('places')
  const [text, setText] = useState(place.journal ?? '')
  const [keys, setKeys] = useState<string[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const changed = text.trim() !== (place.journal ?? '')

  useEffect(() => {
    let cancelled = false
    void store.list(place.id).then((k) => { if (!cancelled) setKeys(k) }).catch(() => undefined)
    return () => { cancelled = true }
  }, [store, place.id])

  async function addPhoto(file: File | undefined) {
    if (!file || busy) return
    setMessage(null)
    if (keys.length >= MAX_PHOTOS) return setMessage(`You can keep up to ${MAX_PHOTOS} photos for a place. Remove one first.`)
    if (file.size > MAX_FILE_BYTES) return setMessage('That photo is too large (over 15 MB). Try a smaller one.')
    setBusy(true)
    try {
      const blob = await compress(file)
      if (blob.size > MAX_KEPT_BYTES) return setMessage('That photo is still too big after shrinking, so it was not kept.')
      const key = `${place.id}/${newId()}`
      await store.put(key, blob)
      setKeys((k) => [...k, key])
      try {
        void navigator.storage?.persist?.() // ask the browser not to clear these photos when the phone is short of space
      } catch {
        /* optional */
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'The photo could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function removePhoto(key: string) {
    try {
      await store.remove(key)
      setKeys((k) => k.filter((x) => x !== key))
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'The photo could not be removed.')
    }
  }

  return (
    <div>
      {readOnly ? (
        place.journal ? <p style={{ whiteSpace: 'pre-wrap' }}>{place.journal}</p> : <p className="muted small">No note yet.</p>
      ) : (
        <>
          <label className="label" htmlFor={`journal-${place.id}`}>What we did and what we liked</label>
          <textarea id={`journal-${place.id}`} className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} style={{ padding: '0.5rem 0.75rem' }} />
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={!changed} onClick={async () => { setText(text.trim()); await places.update(place.id, { journal: text.trim() || null }) }}>Save note</button>
          </div>
        </>
      )}

      <h3 className="mt">Photos</h3>
      {keys.length === 0 ? <p className="muted small">No photos on this phone yet.</p> : (
        <ul className="journal-photos">
          {keys.map((k, i) => <Thumb key={k} store={store} id={k} alt={`Photo ${i + 1} of ${place.name}`} onRemove={readOnly ? undefined : () => removePhoto(k)} />)}
        </ul>
      )}
      {!readOnly && (
        <>
          <label className="label" htmlFor={`journal-photo-${place.id}`}>Add a photo</label>
          <input id={`journal-photo-${place.id}`} className="input" type="file" accept="image/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; try { e.target.value = '' } catch { /* some browsers refuse */ } void addPhoto(f) }} />
        </>
      )}
      {message && <p className="error small" role="alert">{message}</p>}
      <p className="muted small">Photos are shrunk and kept only on this phone: they are not shared with your partner, not in backups and not in view-only copies. Up to {MAX_PHOTOS} per place.</p>
    </div>
  )
}
