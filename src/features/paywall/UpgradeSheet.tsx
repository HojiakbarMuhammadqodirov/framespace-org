import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { EASE, EASE_FLUID } from '@/design/motion'
import { Button } from '@/ui/Button'
import { useDateFormat } from '@/features/capture/hooks'

import { startCheckout } from './api'
import { CheckIcon, DashIcon } from './icons'
import { usePlan } from './hooks'
import {
  CONSUMER_FEATURES,
  STORE_PLANS,
  cheapestPlanWith,
  formatUsd,
  formatUzsApprox,
  getPlan,
  upgradeForRenders,
  type FeatureId,
  type PlanDef,
} from './plans'
import { usePaywallStore, type UpgradeRequest } from './store'
import { PAYWALL_CSS } from './styles'

type Phase =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'redirecting' }
  | { kind: 'done'; manual: boolean }
  | { kind: 'error'; message: string }

/** Price block: "$1.99 / month" with the soʻm figure under it. */
export function PlanPrice({ plan, align = 'end' }: { plan: PlanDef; align?: 'start' | 'end' }) {
  const { t, i18n } = useTranslation()
  if (!plan.priceUsd) {
    return (
      <div className="fsp-price">
        <span className="fsp-price__amount">{t('paywall.price.free')}</span>
      </div>
    )
  }
  return (
    <div style={{ textAlign: align === 'end' ? 'right' : 'left' }}>
      <div className="fsp-price" style={{ justifyContent: align === 'end' ? 'flex-end' : 'flex-start' }}>
        <span className="fsp-price__amount">{formatUsd(plan.priceUsd, i18n.language)}</span>
        {plan.interval && <span className="fsp-price__per">{t('paywall.price.perMonth')}</span>}
      </div>
      <div className="fsp-approx" style={{ textAlign: align === 'end' ? 'right' : 'left' }}>
        {t('paywall.price.approx', { amount: formatUzsApprox(plan.priceUsd, i18n.language) })}
      </div>
    </div>
  )
}

/** "1 free render" / "8 renders a month". */
export function useRendersLine() {
  const { t } = useTranslation()
  return (plan: PlanDef) =>
    plan.renders.per === 'lifetime'
      ? t('paywall.renders.lifetime', { count: plan.renders.amount })
      : t('paywall.renders.month', { count: plan.renders.amount })
}

/** The feature list of a plan; `focus` is ringed in accent. */
export function FeatureList({
  plan,
  focus,
  features,
  showMissing,
}: {
  plan: PlanDef
  focus?: FeatureId
  features?: FeatureId[]
  showMissing?: boolean
}) {
  const { t } = useTranslation()
  const ids = features ?? (plan.audience === 'store' ? plan.features : CONSUMER_FEATURES)
  return (
    <ul className="fsp-list">
      {ids.map((id) => {
        const on = plan.features.includes(id)
        if (!on && !showMissing) return null
        return (
          <li
            key={id}
            className={['fsp-list__item', id === focus && on && 'fsp-list__item--focus', !on && 'fsp-list__item--off']
              .filter(Boolean)
              .join(' ')}
          >
            <span className="fsp-list__mark">{on ? <CheckIcon /> : <DashIcon />}</span>
            <span>
              <span className="fsp-list__name">
                {t(`paywall.features.${id}.name`)}
                <span className="fs-sr-only" style={srOnly}>
                  {' — '}
                  {on ? t('paywall.page.included') : t('paywall.page.notIncluded')}
                </span>
              </span>
              <span className="fsp-list__body">{t(`paywall.features.${id}.body`)}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const srOnly = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const

/** Which plan a request should offer, given the account. */
function offerFor(request: UpgradeRequest, planId: PlanDef['id'], audience: 'consumer' | 'store'): PlanDef | null {
  if (request.planId) return getPlan(request.planId)
  if (request.reason === 'quota') return upgradeForRenders(planId, audience)
  if (request.feature) return cheapestPlanWith(request.feature, audience)
  if (request.reason === 'signup') return getPlan('free')
  return audience === 'store' ? STORE_PLANS[0] : upgradeForRenders(planId, audience)
}

function SheetBody({ request, onClose }: { request: UpgradeRequest; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const formatDate = useDateFormat()
  const titleId = useId()
  const { isGuest, planId, audience, status, usage } = usePlan()
  const renders = useRendersLine()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })

  const offer = offerFor(request, planId, audience)
  const planName = offer ? t(`paywall.plans.${offer.id}.name`) : ''
  const featureName = request.feature ? t(`paywall.features.${request.feature}.name`) : ''
  const signup = isGuest || request.reason === 'signup'
  const resume = !signup && offer?.id === planId && status === 'canceled'
  const wrongAudience = !signup && offer && offer.audience !== audience && offer.priceUsd > 0

  const here = location.pathname + location.search
  const goAuth = (path: '/signup' | '/login') => {
    onClose()
    navigate(`${path}?next=${encodeURIComponent(here)}`)
  }

  async function checkout() {
    if (!offer || phase.kind === 'working') return
    setPhase({ kind: 'working' })
    const result = await startCheckout(offer.id)
    switch (result.kind) {
      case 'activated':
        setPhase({ kind: 'done', manual: result.manual })
        request.onUnlocked?.()
        return
      case 'redirect':
        setPhase({ kind: 'redirecting' })
        return
      case 'signup':
        goAuth('/signup')
        return
      case 'unavailable':
        setPhase({ kind: 'error', message: t('paywall.sheet.unavailable') })
        return
      default:
        setPhase({
          kind: 'error',
          message: result.code === 'wrong_audience' ? t('paywall.sheet.storeOnly') : t('paywall.sheet.error'),
        })
    }
  }

  if (phase.kind === 'done' && offer) {
    return (
      <>
        <span className="fsp-success" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6.2 5 8.6l4.5-5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h2 id={titleId} className="fsp-title" role="status">
          {t('paywall.sheet.successTitle', { plan: planName })}
        </h2>
        <p className="fsp-lead">{t('paywall.sheet.successBody')}</p>
        <div className="fsp-actions">
          <Button block arrow onClick={onClose}>
            {t('paywall.sheet.continue')}
          </Button>
        </div>
        {phase.manual && <p className="fsp-note">{t('paywall.sheet.manualNote')}</p>}
      </>
    )
  }

  // Top of the line: renders are used and there is nothing bigger to sell.
  if (!signup && !offer) {
    return (
      <>
        <span className="fsp-eyebrow">
          <span className="fsp-eyebrow__dot" aria-hidden="true" />
          {t('paywall.sheet.eyebrow')}
        </span>
        <h2 id={titleId} className="fsp-title">
          {t('paywall.sheet.titleMaxed')}
        </h2>
        {usage?.resetsAt && <p className="fsp-lead">{t('paywall.sheet.leadMaxed', { date: formatDate(usage.resetsAt) })}</p>}
        <div className="fsp-actions">
          <Button block variant="secondary" onClick={onClose}>
            {t('paywall.sheet.close')}
          </Button>
        </div>
      </>
    )
  }

  const title = signup
    ? t('paywall.sheet.titleSignup')
    : request.reason === 'quota'
      ? t('paywall.sheet.titleQuota', { plan: planName })
      : request.feature
        ? t('paywall.sheet.titleFeature', { feature: featureName, plan: planName })
        : t('paywall.sheet.titlePlan', { plan: planName })

  const lead = signup
    ? t('paywall.sheet.leadSignup')
    : request.reason === 'quota'
      ? planId === 'free'
        ? t('paywall.sheet.leadQuotaFree')
        : t('paywall.sheet.leadQuotaMonth')
      : request.feature
        ? t('paywall.sheet.leadFeature', { plan: planName })
        : t('paywall.sheet.leadPlan')

  const shown = signup ? getPlan('free') : offer!
  const busy = phase.kind === 'working' || phase.kind === 'redirecting'

  return (
    <>
      <span className="fsp-eyebrow">
        <span className="fsp-eyebrow__dot" aria-hidden="true" />
        {request.feature ? featureName : t('paywall.sheet.eyebrow')}
      </span>
      <h2 id={titleId} className="fsp-title">
        {title}
      </h2>
      <p className="fsp-lead">{lead}</p>

      <div className="fsp-plan">
        <div className="fsp-plan__head">
          <div>
            <span className="fsp-label">{t('paywall.sheet.eyebrow')}</span>
            <div className="fsp-plan__name" style={{ marginTop: 'var(--s2)' }}>
              {t(`paywall.plans.${shown.id}.name`)}
            </div>
          </div>
          <PlanPrice plan={shown} />
        </div>
        <div className="fsp-card__renders" style={{ marginTop: 'var(--s4)' }}>
          {renders(shown)}
        </div>
        <span className="fsp-label" style={{ marginTop: 'var(--s4)' }}>
          {t('paywall.sheet.includes')}
        </span>
        <FeatureList plan={shown} focus={request.feature} />
      </div>

      {phase.kind === 'error' && (
        <p className="fsp-alert" role="alert">
          {phase.message}
        </p>
      )}
      {wrongAudience && (
        <p className="fsp-alert" role="alert">
          {t('paywall.sheet.storeOnly')}
        </p>
      )}

      <div className="fsp-actions">
        {signup ? (
          <>
            <Button block arrow onClick={() => goAuth('/signup')}>
              {t('paywall.sheet.ctaSignup')}
            </Button>
            <div className="fsp-actions__row">
              <button type="button" className="fsp-link" onClick={() => goAuth('/login')}>
                {t('paywall.sheet.login')}
              </button>
              <button
                type="button"
                className="fsp-link"
                onClick={() => {
                  onClose()
                  navigate('/app/upgrade')
                }}
              >
                {t('paywall.sheet.compare')}
              </button>
            </div>
          </>
        ) : (
          <>
            <Button block arrow onClick={() => void checkout()} disabled={busy || Boolean(wrongAudience)} aria-busy={busy}>
              {phase.kind === 'working'
                ? t('paywall.sheet.working')
                : phase.kind === 'redirecting'
                  ? t('paywall.sheet.redirecting')
                  : resume
                    ? t('paywall.sheet.ctaResume')
                    : t('paywall.sheet.cta', { plan: planName })}
            </Button>
            {location.pathname !== '/app/upgrade' && (
              <div className="fsp-actions__row">
                <button
                  type="button"
                  className="fsp-link"
                  onClick={() => {
                    onClose()
                    navigate(`/app/upgrade${request.feature ? `?feature=${request.feature}` : ''}`)
                  }}
                >
                  {t('paywall.sheet.compare')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {!signup && <p className="fsp-note">{t('paywall.sheet.cancelNote')}</p>}
    </>
  )
}

/**
 * The upgrade sheet: bottom sheet on phones, centred dialog from 720px. Shows
 * the cheapest plan that unlocks what was asked for — name, price, allowance
 * and what it includes — and checks out in place.
 */
export function UpgradeSheet() {
  const { t } = useTranslation()
  const request = usePaywallStore((s) => s.request)
  const seq = usePaywallStore((s) => s.seq)
  const close = usePaywallStore((s) => s.close)
  const reduced = useReducedMotion()
  const dialogRef = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const open = Boolean(request)

  useEffect(() => {
    if (!open) return
    returnFocus.current = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const id = window.requestAnimationFrame(() => dialogRef.current?.focus())
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      // Keep Tab inside the dialog.
      const nodes = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])'
      )
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.cancelAnimationFrame(id)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      returnFocus.current?.focus?.()
    }
  }, [open, close])

  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 720px)').matches
  const enter = reduced
    ? { opacity: 1 }
    : desktop
      ? { opacity: 1, x: '-50%', y: '-50%', scale: 1 }
      : { opacity: 1, y: 0 }
  const from = reduced
    ? { opacity: 0 }
    : desktop
      ? { opacity: 0, x: '-50%', y: '-46%', scale: 0.98 }
      : { opacity: 1, y: '100%' }

  return (
    <>
      <style href="fs-paywall" precedence="medium">
        {PAYWALL_CSS}
      </style>
      <AnimatePresence>
        {request && (
          <motion.div
            key="scrim"
            className="fsp-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE }}
            onClick={close}
            aria-hidden="true"
          />
        )}
        {request && (
          <motion.div
            key={`sheet-${seq}`}
            ref={dialogRef}
            className="fsp-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t('paywall.sheet.eyebrow')}
            tabIndex={-1}
            initial={from}
            animate={enter}
            exit={from}
            transition={{ duration: reduced ? 0.15 : 0.5, ease: EASE_FLUID }}
          >
            <div className="fsp-grip" aria-hidden="true" />
            <div className="fsp-dialog__core">
              <button type="button" className="fsp-close" onClick={close} aria-label={t('paywall.sheet.close')}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
              <SheetBody request={request} onClose={close} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export default UpgradeSheet
