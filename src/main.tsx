import React from 'react'
import { createRoot } from 'react-dom/client'

// Order matters: the Tailwind entry and document resets first, then the
// design layers (tokens → base → components) on top.
import './index.css'
import './design/tokens.css'
import './design/base.css'
import './design/components.css'
import './design/luxury.css'

import './i18n/config'
import { initPrefs } from './store/prefs'
import { initSession } from './store/session'
import { initSync } from './store/sync'
import { Router } from './router'

initPrefs()
// Before the session answers: the engine must hear the very first "who is
// signed in" to line this device's projects up with that account.
initSync()
initSession()

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Router />
  </React.StrictMode>
)
