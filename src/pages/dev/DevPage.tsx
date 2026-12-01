import { Suspense, lazy } from 'react'
import { useParams } from 'react-router'

/** Dev-only model lineups (see ./Stage.tsx). Never routed in production. */
const PAGES = {
  fixtures: lazy(() => import('./Fixtures')),
  items: lazy(() => import('./Items')),
  finishes: lazy(() => import('./Finishes')),
  models: lazy(() => import('./Models')),
  'incoming-ph': lazy(() => import('./IncomingPH')),
  'incoming-obj': lazy(() => import('./IncomingOBJ')),
  builtin: lazy(() => import('./Builtin')),
} as const

export default function DevPage() {
  const { page = 'models' } = useParams()
  const Page = PAGES[page as keyof typeof PAGES]
  if (!Page) return <p style={{ padding: 24 }}>Unknown dev page. Try: {Object.keys(PAGES).join(', ')}</p>
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  )
}
