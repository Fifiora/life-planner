// Keeps a copy of the app on the phone so it opens with no signal.
// Pages (index.html) are always fetched fresh when online, so a new version is never held back; the cache is only the fallback.
// Built files have a hash in their name, so they are safe to reuse for ever.
const CACHE = 'lp-app-v1'
const NETWORK_WAIT_MS = 4000

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})

async function save(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return
  try {
    const cache = await caches.open(CACHE)
    await cache.put(request, response.clone())
  } catch {
    /* storage full: the app still works online */
  }
}

/** The network if it answers soon, else the saved copy. */
async function networkFirst(request) {
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), NETWORK_WAIT_MS)),
    ])
    await save(request, response)
    return response
  } catch (err) {
    const saved = (await caches.match(request)) || (await caches.match(self.registration.scope))
    if (saved) return saved
    throw err
  }
}

async function cacheFirst(request) {
  const saved = await caches.match(request)
  if (saved) return saved
  const response = await fetch(request)
  await save(request, response)
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // fonts, map tiles and the sync server go straight to the network
  if (url.pathname.endsWith('/preload.enc.json')) return // always the live copy
  const handler = request.mode === 'navigate' ? networkFirst : url.pathname.includes('/assets/') ? cacheFirst : networkFirst
  event.respondWith(handler(request).catch(() => fetch(request)))
})
