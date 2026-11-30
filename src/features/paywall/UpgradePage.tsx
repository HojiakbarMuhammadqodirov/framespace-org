import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { TextReveal } from '@/ui/TextReveal'
import { Button, ButtonLink } from '@/ui/Button'
import { Seo } from '@/lib/seo'
import { useSession } from '@/store/session'
import { AppNav, AppStyles, Bezel, Eyebrow, RevealBlur } from '@/pages/app/Dashboard'

import { usePlan } from './hooks'
import { CONSUMER_PLANS, STORE_PLANS, cheapestPlanWith, formatRate, formatUsd, isFeature, type PlanDef } from './plans'
import { openUpgrade } from './store'
import { PAYWALL_CSS } from './styles'
import { FeatureList, PlanPrice, useRendersLine } from './UpgradeSheet'

/**
 * /app/upgrade — the consumer plans side by side, and the store plan.
 *
 * `?feature=vrAr` names what the visitor came for: the cheapest plan with it
 * is marked recommended and its row is ringed. `?checkout=success|cancel` is
 * where a payment provider sends people back.
 */
export function UpgradePage() {
  const { t, i18n } = useTranslation()
  const [params] = useSearchParams()
  const refresh = useSession((s) => s.refresh)
  const { isGuest, planId, audience, status } = usePlan()
  const renders = useRendersLine()

  const focusParam = params.get('feature')
  const focus = isFeature(focusParam) ? focusParam : undefined
  const checkout = params.get('checkout')
  const recommended = (focus ? cheapestPlanWith(focus, 'consumer')?.id : null) ?? 'pro'
  const store = STORE_PLANS[0]
  const rate = formatRate(store.commissionRate ?? 0, i18n.language)
  const storePrice = `${formatUsd(store.priceUsd, i18n.language)}`

  // Back from a provider's payment page: the webhook may land a moment later.
  useEffect(() => {
    if (checkout !== 'success') return
    void refresh()
    const id = window.setTimeout(() => void refresh(), 4000)
    return () => window.clearTimeout(id)
  }, [checkout, refresh])

  function cta(plan: PlanDef) {
    const current = !isGuest && plan.id === planId
    if (current && status !== 'canceled') {
      return <span className="fsp-badge">{t('paywall.page.current')}</span>
    }
    if (!plan.priceUsd) return null
    if (isGuest) {
      return (
        <ButtonLink to="/signup?next=%2Fapp%2Fupgrade" variant="secondary" block>
          {t('paywall.page.signupToStart')}
        </ButtonLink>
      )
    }
    if (audience === 'store') return null
    return (
      <Button
        block
        arrow
        variant={plan.id === recommended ? 'primary' : 'secondary'}
        onClick={() => openUpgrade({ reason: 'plan', planId: plan.id, feature: focus })}
      >
        {current ? t('paywall.sheet.ctaResume') : `${t('paywall.page.choose')} ${t(`paywall.plans.${plan.id}.name`)}`}
      </Button>
    )
  }

  return (
    <>
      <AppStyles />
      <style href="fs-paywall" precedence="medium">
        {PAYWALL_CSS}
      </style>
      <Seo
        title={`${t('paywall.page.eyebrow')} — ${t('brand.name')}`}
        description={t('paywall.page.lead')}
        path="/app/upgrade"
      />

      <section className="fsd-page">
        <div className="fs-container" style={{ maxWidth: '76rem' }}>
          <AppNav />
          <RevealBlur>
            <Eyebrow>{t('paywall.page.eyebrow')}</Eyebrow>
            <TextReveal
              as="h1"
              text={t('paywall.page.title')}
              delay={0.06}
              duration={0.6}
              stagger={0.035}
              className="fs-display"
              style={{ marginTop: 'var(--s6)', maxWidth: '14ch', fontSize: 'var(--step-4)' }}
            />
            <p className="fsp-lead" style={{ fontSize: 'var(--step-1)', maxWidth: '52ch', marginTop: 'var(--s5)' }}>
              {t('paywall.page.lead')}
            </p>
          </RevealBlur>

          {checkout === 'success' && (
            <p className="fsp-notice" role="status">
              {t('paywall.page.checkoutSuccess')}
            </p>
          )}
          {checkout === 'cancel' && (
            <p className="fsp-notice" role="status">
              {t('paywall.page.checkoutCancel')}
            </p>
          )}
          {focus && !checkout && (
            <p className="fsp-notice">
              {t('paywall.page.focus', {
                feature: t(`paywall.features.${focus}.name`),
                plan: t(`paywall.plans.${recommended}.name`),
              })}
            </p>
          )}
          {audience === 'store' && <p className="fsp-notice">{t('paywall.page.storeOnlyNote')}</p>}

          <div className="fsp-grid">
            {CONSUMER_PLANS.map((plan, i) => (
              <RevealBlur key={plan.id} delay={0.04 * i}>
                <Bezel className={['fsp-card', plan.id === recommended && 'fsp-card--featured'].filter(Boolean).join(' ')}>
                  <div className="fsp-card__top">
                    <span className="fsp-plan__name">{t(`paywall.plans.${plan.id}.name`)}</span>
                    {plan.id === recommended && plan.id !== planId && (
                      <span className="fsp-badge fsp-badge--accent">{t('paywall.page.recommended')}</span>
                    )}
                  </div>
                  <p className="fsp-card__tagline">{t(`paywall.plans.${plan.id}.tagline`)}</p>
                  <div className="fsp-card__price">
                    <PlanPrice plan={plan} align="start" />
                  </div>
                  <div className="fsp-card__renders">{renders(plan)}</div>
                  <FeatureList plan={plan} focus={focus} showMissing />
                  <div className="fsp-card__foot">{cta(plan)}</div>
                </Bezel>
              </RevealBlur>
            ))}
          </div>

          <RevealBlur delay={0.04}>
            <div className="fsp-store">
              <Bezel tone="inverse">
                <div className="fsp-store__grid">
                  <div>
                    <span className="fsp-label">{t('paywall.page.storeEyebrow')}</span>
                    <h2 className="fsp-title" style={{ marginTop: 'var(--s4)' }}>
                      {t('paywall.page.storeTitle')}
                    </h2>
                    <p className="fsp-lead">{t('paywall.page.storeBody', { price: storePrice, rate })}</p>
                    <div className="fsp-price" style={{ marginTop: 'var(--s6)' }}>
                      <span className="fsp-price__amount">{storePrice}</span>
                      <span className="fsp-price__per">{t('paywall.price.perMonth')}</span>
                    </div>
                    <p className="fsp-label" style={{ marginTop: 'var(--s2)' }}>
                      {t('paywall.page.storeCommission', { rate })}
                    </p>
                    <div style={{ marginTop: 'var(--s6)', display: 'flex', gap: 'var(--s3)', flexWrap: 'wrap' }}>
                      {audience === 'store' && planId !== store.id && (
                        <Button arrow onClick={() => openUpgrade({ reason: 'plan', planId: store.id })}>
                          {t('paywall.page.storeChoose')}
                        </Button>
                      )}
                      <ButtonLink to="/business" variant={audience === 'store' && planId !== store.id ? 'secondary' : 'primary'} arrow>
                        {t('paywall.page.storeCta')}
                      </ButtonLink>
                    </div>
                  </div>
                  <div>
                    <div className="fsp-card__renders" style={{ borderColor: 'color-mix(in srgb, var(--text-inverse) 16%, transparent)' }}>
                      {renders(store)}
                    </div>
                    <FeatureList plan={store} features={['storefront', 'photoTo3d', 'leads', 'analytics', 'vrAr', 'fullHouse']} />
                  </div>
                </div>
              </Bezel>
            </div>
          </RevealBlur>

          <p className="fsp-fine">{t('paywall.page.finePrint')}</p>
        </div>
      </section>
    </>
  )
}

export default UpgradePage
