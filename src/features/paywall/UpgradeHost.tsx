import { Suspense, lazy, useEffect, useState } from 'react'

import { ensureSections } from '@/i18n/config'

import { usePaywallStore } from './store'

// The sheet and its copy load on first use, so mounting the host costs the
// entry bundle nothing but this file and the tiny store.
const LazySheet = lazy(() => Promise.all([import('./UpgradeSheet'), ensureSections()]).then(([m]) => ({ default: m.UpgradeSheet })))

/** Mount once (src/router.tsx). Renders whatever `openUpgrade()` asked for. */
export function UpgradeHost() {
  const requested = usePaywallStore((s) => s.request !== null)
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (requested) setArmed(true)
  }, [requested])
  if (!armed && !requested) return null
  return (
    <Suspense fallback={null}>
      <LazySheet />
    </Suspense>
  )
}
