import { PHOTO_DBS } from './receipts'
/** Reload the page (a separate function so tests can replace it). */
export const reloadApp = () => window.location.reload()

/** Forget who is using this phone and lock it. All saved data stays. The next start screen says it is logged out. */
export function logOut(local: Storage = localStorage, session: Storage = sessionStorage): void {
  local.removeItem('lp.me')
  local.setItem('lp.loggedout', '1')
  session.removeItem('lp.unlocked')
}

/** Remove everything the planner saved on this phone (and nothing else). */
/** Callers must stopSyncing() first, or an emptied phone could be read as "everything was deleted" and sent to the shared copy. */
export function eraseThisPhone(local: Storage = localStorage, session: Storage = sessionStorage, idb: Pick<IDBFactory, 'deleteDatabase'> | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB): void {
  for (const store of [local, session]) {
    for (const key of Object.keys(store)) if (key.startsWith('lp.')) store.removeItem(key)
  }
  // Receipt and journal photos live in their own databases on this phone.
  for (const name of PHOTO_DBS) {
    try {
      idb?.deleteDatabase(name)
    } catch {
      /* nothing more can be done */
    }
  }
}
