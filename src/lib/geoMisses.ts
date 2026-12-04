/** Places the map could not find, remembered on this device only (not synced) so a batch lookup does not keep retrying them. */
const KEY = 'lp.geo.misses'
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000
type Misses = Record<string, { name: string; at: number }>

function read(): Misses {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return v && typeof v === 'object' ? (v as Misses) : {}
  } catch {
    return {}
  }
}

export function recordMiss(id: string, name: string, now = Date.now()) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: { name, at: now } })) } catch { /* storage full or blocked: forgetting a miss is harmless */ }
}

/** A miss counts until the place is renamed or 30 days pass. */
export function isMiss(id: string, name: string, now = Date.now()): boolean {
  const m = read()[id]
  return !!m && m.name === name && now - m.at < THIRTY_DAYS
}
