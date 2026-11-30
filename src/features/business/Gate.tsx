import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'

import { EASE } from '@/design/motion'
import { Seo } from '@/lib/seo'
import { Paywall, STORE_PLANS, formatRate, formatUsd, formatUzsApprox, openUpgrade } from '@/features/paywall'
import { useSession } from '@/store/session'
import { BusinessChromeStyles } from './chrome'

/**
 * What `/business/*` shows to anyone who cannot use it yet: a guest, a
 * consumer account, or a store account without the Store plan. One quiet
 * page: the price, what it includes, and the one next step for this visitor.
 */

const CSS = `
.bzg { min-height: 100dvh; background: var(--bg); padding-block: var(--s16) var(--s24); }
.bzg__grid { display: grid; gap: var(--s10); align-items: start; }
@media (min-width: 960px) { .bzg__grid { grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: var(--s16); } }
.bzg__eyebrow { font-family: var(--font-mono); font-size: 11px; letter-spacing: var(--tracking-mono); text-transform: uppercase; color: var(--accent-ink); }
.bzg__title { margin: var(--s4) 0 0; font-family: var(--font-display); font-size: clamp(2.2rem, 5vw, 3.6rem); line-height: 1.02; letter-spacing: -0.03em; color: var(--text-strong); font-weight: 600; }
.bzg__lead { margin: var(--s5) 0 0; max-width: 46ch; font-size: var(--step-1); line-height: 1.5; color: var(--text-muted); }
.bzg__ctas { display: flex; flex-wrap: wrap; gap: var(--s3); margin-top: var(--s8); align-items: center; }
.bzg__note { margin-top: var(--s4); font-size: var(--step--1); color: var(--text-muted); max-width: 52ch; }
.bzg__card { padding: 6px; border-radius: calc(var(--radius-xl) + 6px); background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); }
.bzg__plate { border-radius: var(--radius-xl); background: var(--bg-raised); box-shadow: inset 0 0 0 1px var(--hairline), var(--inset-hi), var(--shadow-sm); padding: var(--s8); display: grid; gap: var(--s6); }
.bzg__price { display: flex; align-items: baseline; gap: var(--s2); }
.bzg__amount { font-family: var(--font-display); font-size: var(--step-4); font-weight: 600; letter-spacing: -0.03em; color: var(--text-strong); font-variant-numeric: tabular-nums; }
.bzg__per { color: var(--text-muted); }
.bzg__approx { font-family: var(--font-mono); font-size: 11px; color: var(--text-faint); margin-top: 2px; }
.bzg__list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s3); }
.bzg__list li { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: var(--s3); align-items: start; font-size: var(--step--1); line-height: 1.5; color: var(--text); }
.bzg__tick { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--accent) 14%, transparent); color: var(--accent-ink); }
.bzg__fee { padding-top: var(--s5); border-top: 1px solid var(--hairline); font-size: var(--step--1); color: var(--text-muted); line-height: 1.5; }
.bzg__fee b { color: var(--text-strong); font-weight: 600; }
`

function Tick() {
  return (
    <span className="bzg__tick" aria-hidden="true">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    </span>
  )
}

export function BusinessGate() {
  const { t, i18n } = useTranslation()
  const reduced = useReducedMotion()
  const user = useSession((s) => s.user)
  const plan = STORE_PLANS[0]
  const lang = i18n.language
  const price = formatUsd(plan.priceUsd, lang)
  const isStore = user?.role === 'store'

  const items = [
    t('business.gate.items.storefront'),
    t('business.gate.items.models', { count: plan.models3d?.amount ?? 0 }),
    t('business.gate.items.orders'),
    t('business.gate.items.analytics'),
    t('business.gate.items.renders', { count: plan.renders.amount }),
  ]

  const rise = (delay: number) => ({
    initial: reduced ? false : ({ opacity: 0, y: 12 } as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : 0.55, ease: EASE, delay: reduced ? 0 : delay },
  })

  return (
    <div className="bzg">
      <BusinessChromeStyles />
      <style href="fs-biz-gate" precedence="medium">
        {CSS}
      </style>
      <Seo title={`${t('business.gate.title', { price })} — ${t('brand.name')}`} description={t('business.gate.lead')} path="/business" />
      <div className="fs-container bzg__grid">
        <motion.div {...rise(0)}>
          <span className="bzg__eyebrow">{t('business.gate.eyebrow')}</span>
          <h1 className="bzg__title">{t('business.gate.title', { price })}</h1>
          <p className="bzg__lead">{t('business.gate.lead')}</p>

          <div className="bzg__ctas">
            {!user && (
              <>
                <Link className="biz-btn biz-btn--primary" to="/signup?role=business">
                  {t('business.gate.ctaSignup')}
                </Link>
                <Link className="biz-btn" to="/login?next=/business">
                  {t('business.gate.ctaLogin')}
                </Link>
              </>
            )}
            {user && isStore && (
              <button
                type="button"
                className="biz-btn biz-btn--primary"
                onClick={() => openUpgrade({ reason: 'feature', feature: 'storefront', planId: 'store' })}
              >
                {t('business.gate.ctaSubscribe', { price })}
              </button>
            )}
            {user && !isStore && (
              <Link className="biz-btn biz-btn--primary" to="/signup?role=business">
                {t('business.gate.ctaStoreAccount')}
              </Link>
            )}
          </div>
          {user && !isStore && <p className="bzg__note">{t('business.gate.consumerNote', { email: user.email })}</p>}
          {user && isStore && (
            <div style={{ marginTop: 'var(--s8)', maxWidth: 520 }}>
              <Paywall feature="storefront">{null}</Paywall>
            </div>
          )}
        </motion.div>

        <motion.aside {...rise(0.08)} className="bzg__card" aria-label={t('business.gate.planLabel')}>
          <div className="bzg__plate">
            <div>
              <div className="bzg__price">
                <span className="bzg__amount">{price}</span>
                <span className="bzg__per">{t('business.gate.perMonth')}</span>
              </div>
              <div className="bzg__approx">{t('business.gate.approx', { amount: formatUzsApprox(plan.priceUsd, lang) })}</div>
            </div>
            <ul className="bzg__list">
              {items.map((item) => (
                <li key={item}>
                  <Tick />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="bzg__fee">
              <b>{t('business.gate.feeTitle', { rate: formatRate(plan.commissionRate ?? 0.02, lang) })}</b>{' '}
              {t('business.gate.feeBody')}
            </p>
          </div>
        </motion.aside>
      </div>
    </div>
  )
}
