import type { LiveLocation } from '../types'
import { distanceKm, type LatLng } from './geo'

/** A phone that has not reported for this long is treated as gone. */
export const LIVE_MAX_AGE_MS = 15 * 60 * 1000
/** A new fix is sent when the phone moved this far (metres), at most this often... */
const MOVE_METERS = 25
const MIN_GAP_MS = 15_000
/** ...or at least this often, so a phone standing still stays "live". */
const HEARTBEAT_MS = 2 * 60 * 1000

export const SHARING_KEY = 'lp.loc.on'
export const DEVICE_KEY = 'lp.loc.device'

export const validFix = (p: { lat: number; lng: number }) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180

export const isLive = (r: Pick<LiveLocation, 'at' | 'lat' | 'lng'>, now: number) =>
  Number.isFinite(r.at) && now - r.at >= -60_000 && now - r.at <= LIVE_MAX_AGE_MS && validFix(r)

/** Should a new position be written, given the last one that was? Keeps sync traffic and battery use low. */
export function shouldPublish(last: { at: number; lat: number; lng: number } | null, next: { at: number; lat: number; lng: number }): boolean {
  if (!validFix(next)) return false
  if (!last) return true
  const gap = next.at - last.at
  if (gap >= HEARTBEAT_MS) return true
  if (gap < MIN_GAP_MS) return false
  return distanceKm(last as LatLng, next as LatLng) * 1000 >= MOVE_METERS
}

export function ageLabel(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 90) return 'just now'
  return `${Math.round(s / 60)} min ago`
}
