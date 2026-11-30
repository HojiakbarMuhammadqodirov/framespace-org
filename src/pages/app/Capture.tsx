/**
 * /app/capture — the core free flow.
 *
 * ONE photo of the room (camera or gallery) → style, optional budget and the
 * light (time of day, weather, mood) → FrameSpace picks real catalog products
 * that fit and places them into that photo → /app/result/:id.
 *
 * One request: `POST /api/furnish` (server/furnish.js). The older multi-angle
 * flow (`/api/render`, 4–8 photos) still exists on the server for the API but
 * is no longer the UI path.
 *
 * Entry points describe themselves in the query string: `?style=<STYLES name>`
 * preselects a look and `?product=<id or slug>` asks for that catalog piece to
 * be included. The screen is mirrored into `?step=` so the browser's back
 * button walks back one screen instead of leaving the flow.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'

import { EASE } from '@/design/motion'
import { Seo } from '@/lib/seo'
import { STYLES } from '@/lib/styles.js'
import { productName, useCatalogProduct } from '@/features/catalog/store'
import { CaptureStyles, Eyebrow, StepRail } from '@/features/capture/Chrome'
import { FailedStep, GeneratingStep, PhotoStep, SettingsStep } from '@/features/capture/furnish/FurnishSteps'
import { isFurnishStep, useFurnishFlow, type FurnishStep } from '@/features/capture/furnish/useFurnishFlow'
import type { CaptureRecord } from '@/features/capture/types'

const CSS = `
.cap-page {
  min-height: 100dvh;
  background: var(--bg);
  padding-block: var(--s16) var(--s24);
}
.cap-page__inner {
  width: 100%;
  max-width: 1180px;
  margin-inline: auto;
  padding-inline: var(--gutter);
  display: grid;
  gap: var(--s12);
}
.cap-page__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s5);
  flex-wrap: wrap;
}
.cap-page__rail { flex: 1 1 200px; max-width: 360px; }
.cap-page__step h1:focus { outline: none; }
@media (min-width: 1080px) {
  .cap-page { padding-block: var(--s24); }
}
@media (max-width: 599px) {
  .cap-page { padding-block: var(--s8) var(--s16); }
  .cap-page__inner { gap: var(--s8); }
  .cap-page__rail { max-width: none; }
}
`

const RAIL: FurnishStep[] = ['photo', 'settings', 'generating']
const ORDER: FurnishStep[] = ['photo', 'settings', 'generating', 'failed']

export function Capture() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const [params, setParams] = useSearchParams()

  // Entry parameters, read once; later URL changes are the step mirror.
  const entry = useRef<{ style: string | null; product: string | null } | null>(null)
  if (!entry.current) {
    const style = params.get('style')
    entry.current = {
      style: (STYLES as Array<{ name: string }>).some((s) => s.name === style) ? style : null,
      product: params.get('product'),
    }
  }
  // A curated piece resolves at once; a store's listing arrives from the API.
  const { product } = useCatalogProduct(entry.current.product || undefined)
  const productIds = useMemo(() => (product ? [product.id] : []), [product])
  const featured = product
    ? `${productName(product, t) || product.slug} · ${product.dimensions.widthCm}×${product.dimensions.depthCm}×${product.dimensions.heightCm} cm`
    : null

  const onComplete = useCallback(
    (record: CaptureRecord, outcome: { storageFull: boolean; evicted: number }) => {
      navigate(`/app/result/${record.id}`, {
        state: { recordId: record.id, storageFull: outcome.storageFull, evicted: outcome.evicted },
      })
    },
    [navigate]
  )

  const flow = useFurnishFlow({ initialStyle: entry.current.style, productIds, onComplete })

  /* -------------------------------------------------- step ⇄ URL mirror */

  const urlStep = params.get('step')
  useEffect(() => {
    if (urlStep === flow.step) return
    const from = isFurnishStep(urlStep) ? ORDER.indexOf(urlStep) : -1
    const to = ORDER.indexOf(flow.step)
    const next = new URLSearchParams(params)
    next.set('step', flow.step)
    setParams(next, { replace: !(from >= 0 && to > from && flow.step !== 'failed') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow.step])

  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    if (!isFurnishStep(urlStep) || urlStep === flow.step) return
    // Back during the request cancels it (the flow returns to settings).
    if (flow.step === 'generating') {
      flow.cancel()
      return
    }
    flow.goTo(urlStep)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlStep])

  /* -------------------------------------------------- scroll and focus */

  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow.step])

  const focusHeading = () => {
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[data-cap-step] h1')?.focus({ preventScroll: true })
    })
  }

  const railStep: FurnishStep = flow.step === 'failed' ? 'generating' : flow.step
  const railIndex = RAIL.indexOf(railStep) + 1
  const stepName = t(`furnish.rail.${railStep}`)

  return (
    <main className="cap-page">
      <Seo title={t('furnish.meta.title')} description={t('furnish.meta.description')} path="/app/capture" noindex />
      <CaptureStyles />
      <style href="fs-cap-page" precedence="medium">
        {CSS}
      </style>

      <div className="cap-page__inner">
        <div className="cap-page__top">
          <Eyebrow>{t('furnish.brandLine')}</Eyebrow>
          <div className="cap-page__rail">
            <StepRail
              total={RAIL.length}
              current={railIndex}
              label={`${t('capture.stepOf', { step: railIndex, total: RAIL.length })} · ${stepName}`}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={flow.step}
            className="cap-page__step"
            data-cap-step
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: EASE }}
            onAnimationComplete={focusHeading}
          >
            {flow.step === 'photo' && <PhotoStep flow={flow} />}
            {flow.step === 'settings' && <SettingsStep flow={flow} featured={featured} />}
            {flow.step === 'generating' && <GeneratingStep flow={flow} />}
            {flow.step === 'failed' && <FailedStep flow={flow} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}

export default Capture
