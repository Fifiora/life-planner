/** Where receipt photos live: this phone's own browser database (they are too big for the planner data). */
export interface ReceiptStore {
  put(id: string, blob: Blob): Promise<void>
  get(id: string): Promise<Blob | null>
  remove(id: string): Promise<void>
}

export const RECEIPT_DB = 'lp-receipts'
export const JOURNAL_DB = 'lp-journal'
/** Every photo database this app makes, so "erase this phone" can remove them all. */
export const PHOTO_DBS = [RECEIPT_DB, JOURNAL_DB] as const
const STORE = 'photos'

/** A receipt store plus listing by key prefix (the journal keeps photos under `placeId/photoId`). */
export interface PhotoStore extends ReceiptStore {
  /** Keys that start with `prefix/`, in order. */
  list(prefix: string): Promise<string[]>
}

function memoryStore(): PhotoStore {
  const photos = new Map<string, Blob>()
  return {
    put: async (id, blob) => void photos.set(id, blob),
    get: async (id) => photos.get(id) ?? null,
    remove: async (id) => void photos.delete(id),
    list: async (prefix) => [...photos.keys()].filter((k) => k.startsWith(`${prefix}/`)).sort(),
  }
}

/** IndexedDB when the browser has it, otherwise photos are kept only until the page closes. */
export function createPhotoStore(dbName: string): PhotoStore {
  if (typeof indexedDB === 'undefined') return memoryStore()
  let opened: Promise<IDBDatabase> | null = null

  function open(): Promise<IDBDatabase> {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('The photo storage could not be opened.'))
    }).catch((err) => {
      opened = null
      throw err
    })
    return opened
  }

  /** Resolves only once the transaction has really been saved (a full phone aborts it after the request "succeeds"). */
  function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode)
          let result: T
          const req = work(tx.objectStore(STORE))
          req.onsuccess = () => {
            result = req.result
          }
          tx.oncomplete = () => resolve(result)
          tx.onabort = () => reject(tx.error ?? new Error('The photo could not be saved (is the phone full?).'))
          tx.onerror = () => reject(tx.error ?? new Error('The photo could not be saved.'))
        }),
    )
  }

  return {
    put: async (id, blob) => void (await run('readwrite', (s) => s.put(blob, id))),
    get: async (id) => ((await run('readonly', (s) => s.get(id))) as Blob | undefined) ?? null,
    remove: async (id) => void (await run('readwrite', (s) => s.delete(id))),
    list: async (prefix) => (await run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(`${prefix}/`, `${prefix}/\uffff`)))).map(String),
  }
}

export const createReceiptStore = (): PhotoStore => createPhotoStore(RECEIPT_DB)
export const receiptStore: ReceiptStore = createReceiptStore()

/** Photos for visited places. They stay on the phone that took them: they are not synced, backed up or in shared copies. */
export const journalStore: PhotoStore = createPhotoStore(JOURNAL_DB)

/** After expenses were replaced (a restore), forget the photos whose expense no longer exists. */
export async function removeOrphanPhotos(before: Record<string, unknown>[], after: Record<string, unknown>[], store: ReceiptStore = receiptStore): Promise<void> {
  const keep = new Set(after.map((e) => e.receipt_id).filter((id): id is string => typeof id === 'string'))
  const gone = before.map((e) => e.receipt_id).filter((id): id is string => typeof id === 'string' && !keep.has(id))
  await Promise.all(gone.map((id) => store.remove(id).catch(() => undefined)))
}

/** Shrinks a photo (longest side 1200px, JPEG) so many receipts fit on a phone. Returns the original if the browser can't. */
export async function compressImage(file: Blob, maxSide = 1200, quality = 0.7): Promise<Blob> {
  try {
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    return out ?? file
  } catch {
    return file
  }
}
