import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useEntitlement } from './hooks'
import { formatUsd, type FeatureId } from './plans'
import { openUpgrade } from './store'
import { LockIcon } from './icons'
import { PAYWALL_CSS } from './styles'

type PaywallProps = {
  feature: FeatureId
  children: ReactNode
  /** What to show when locked. Default: a locked card that opens the upgrade sheet. */
  fallback?: ReactNode
  /** Locked look: a full card (default) or a small pill button. */
  variant?: 'card' | 'pill'
  /** Shown until the session is known (default nothing). */
  pending?: ReactNode
  className?: string
}

/**
 * Render `children` only when the account's plan includes `feature`.
 *
 *   <Paywall feature="vrAr"><ArScene /></Paywall>
 *   <Paywall feature="room3d" variant="pill"><OpenIn3dButton /></Paywall>
 *
 * This is presentation only — the server enforces every paid feature itself
 * (billing.requireFeature). Never treat a hidden child as security.
 */
export function Paywall({ feature, children, fallback, variant = 'card', pending = null, className }: PaywallProps) {
  const { allowed, ready } = useEntitlement(feature)
  if (allowed) return <>{children}</>
  if (!ready) return <>{pending}</>
  if (fallback !== undefined) return <>{fallback}</>
  return variant === 'pill' ? <LockedPill feature={feature} /> : <LockedCard feature={feature} className={className} />
}

/** The default locked state: what the feature is, which plan has it, and a way in. */
export function LockedCard({ feature, className }: { feature: FeatureId; className?: string }) {
  const { t, i18n } = useTranslation()
  const { reason, upgradeTo } = useEntitlement(feature)
  const open = () => openUpgrade({ reason: reason === 'signup' ? 'signup' : 'feature', feature })
  return (
    <div className={['fsp-gate', className].filter(Boolean).join(' ')}>
      <style href="fs-paywall" precedence="medium">
        {PAYWALL_CSS}
      </style>
      <div className="fsp-gate__core">
        <span className="fsp-gate__lock">
          <LockIcon size={18} />
        </span>
        <div>
          <div className="fsp-gate__name">{t(`paywall.features.${feature}.name`)}</div>
          <p className="fsp-gate__body" style={{ marginTop: 'var(--s2)' }}>
            {t(`paywall.features.${feature}.body`)}
          </p>
        </div>
        {upgradeTo && (
          <span className="fsp-gate__from">
            {t('paywall.gate.from', {
              plan: t(`paywall.plans.${upgradeTo.id}.name`),
              price: `${formatUsd(upgradeTo.priceUsd, i18n.language)} ${t('paywall.price.perMonth')}`,
            })}
          </span>
        )}
        <button type="button" className="fsp-pill-btn" onClick={open}>
          <LockIcon size={13} />
          {reason === 'signup' ? t('paywall.gate.signup') : t('paywall.gate.unlock')}
        </button>
      </div>
    </div>
  )
}

/** A compact locked control: "[lock] Room in 3D · Pro". */
export function LockedPill({ feature }: { feature: FeatureId }) {
  const { t } = useTranslation()
  const { reason, upgradeTo } = useEntitlement(feature)
  return (
    <>
      <style href="fs-paywall" precedence="medium">
        {PAYWALL_CSS}
      </style>
      <button
        type="button"
        className="fsp-pill-btn"
        onClick={() => openUpgrade({ reason: reason === 'signup' ? 'signup' : 'feature', feature })}
      >
        <LockIcon size={13} />
        {t(`paywall.features.${feature}.name`)}
        {upgradeTo && <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>· {t(`paywall.plans.${upgradeTo.id}.name`)}</span>}
      </button>
    </>
  )
}
