import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { startup } from './data/startup'
import { resumeSync } from './data/syncRuntime'
import { migrateOwnData } from './lib/migrate'
import { migrateLocalPin } from './lib/pinStore'
import { startAccent } from './lib/accent'
import { startTheme } from './lib/theme'
import './index.css'

async function main() {
  startTheme()
  startAccent()
  // Ask the browser not to clear this site's saved data when space is tight (ignored if unsupported).
  void navigator.storage?.persist?.()
  migrateOwnData()
  const boot = await startup(window.location.hash)
  if (boot.mode === 'own') {
    resumeSync()
    void migrateLocalPin() // a phone already paired that still has its own PIN shares it
  }
  if (boot.fromLink) {
    // Move the shared data out of the address bar; it is remembered on this phone.
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/')
  }
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <HashRouter>
        <App boot={boot} />
      </HashRouter>
    </React.StrictMode>,
  )
}

// Keep a copy of the app on the phone so it still opens with no signal (not while developing).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined)
  })
}

main().catch((err) => {
  // Never leave a blank page: say what happened and offer a reload.
  console.error(err)
  const root = document.getElementById('root')
  if (!root) return
  root.innerHTML = '<div class="app"><div class="card"><h2>The planner could not start</h2><p>Your saved data is still on this phone. Check your connection and reload.</p><button type="button" class="btn btn-primary" onclick="location.reload()">Reload</button></div></div>'
})
