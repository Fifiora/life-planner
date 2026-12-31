import { describe, it, expect } from 'vitest'
import swSource from '../public/sw.js?raw'

type Handler = (e: { request: unknown; respondWith: (p: Promise<unknown>) => void; waitUntil?: (p: Promise<unknown>) => void }) => void

/** Runs public/sw.js against a small fake browser. */
function load(opts: { online: boolean; origin?: string }) {
  const store = new Map<string, unknown>()
  const handlers: Record<string, Handler> = {}
  const fetched: string[] = []
  const caches = {
    keys: async () => ['old-cache'],
    delete: async () => true,
    open: async () => ({ put: async (req: { url: string }, res: unknown) => void store.set(req.url, res) }),
    match: async (req: { url: string } | string) => store.get(typeof req === 'string' ? req : req.url),
  }
  const response = (body: string) => ({ ok: true, type: 'basic', body, clone() { return this } })
  const ctx = {
    self: { addEventListener: (t: string, h: Handler) => (handlers[t] = h), skipWaiting: () => undefined, clients: { claim: async () => undefined }, location: { origin: opts.origin ?? 'https://x.test' }, registration: { scope: 'https://x.test/life-planner/' } },
    caches,
    fetch: async (req: { url: string }) => { fetched.push(req.url); if (!opts.online) throw new Error('offline'); return response(`net:${req.url}`) },
    URL, setTimeout, Promise, Error,
  }
  new Function('self', 'caches', 'fetch', 'URL', 'setTimeout', swSource)(ctx.self, ctx.caches, ctx.fetch, URL, setTimeout)
  const request = (url: string, mode = 'cors', method = 'GET') => ({ url, mode, method })
  const run = async (req: ReturnType<typeof request>) => {
    let out: Promise<unknown> | null = null
    handlers.fetch({ request: req, respondWith: (p) => (out = p) })
    return out ? await out : 'passed-through'
  }
  return { run, request, store, fetched }
}

describe('the offline copy of the app', () => {
  it('serves a built file from the saved copy once it has been seen', async () => {
    const online = load({ online: true })
    const asset = online.request('https://x.test/life-planner/assets/app-abc123.js')
    expect(await online.run(asset)).toMatchObject({ body: `net:${asset.url}` })
    expect(online.store.has(asset.url)).toBe(true)
  })

  it('opens the saved page when there is no signal', async () => {
    const online = load({ online: true })
    const page = online.request('https://x.test/life-planner/', 'navigate')
    await online.run(page)
    const offline = load({ online: false })
    offline.store.set(page.url, { ok: true, body: 'saved page' })
    expect(await offline.run(page)).toMatchObject({ body: 'saved page' })
  })

  it('always asks the network first for the page, so a new version is never held back', async () => {
    const t = load({ online: true })
    const page = t.request('https://x.test/life-planner/', 'navigate')
    t.store.set(page.url, { ok: true, body: 'old page' })
    expect(await t.run(page)).toMatchObject({ body: `net:${page.url}` })
  })

  it('leaves other sites, saves and the starter-plan file alone', async () => {
    const t = load({ online: true })
    expect(await t.run(t.request('https://tile.openstreetmap.org/1/1/1.png'))).toBe('passed-through')
    expect(await t.run(t.request('https://x.test/life-planner/preload.enc.json'))).toBe('passed-through')
    expect(await t.run(t.request('https://x.test/life-planner/', 'cors', 'POST'))).toBe('passed-through')
  })
})
