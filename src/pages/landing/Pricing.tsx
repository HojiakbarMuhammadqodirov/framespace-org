import { useTranslation } from 'react-i18next'

import { Accent } from '@/ui/Accent'
import { ButtonLink } from '@/ui/Button'
import { Reveal, RevealGroup, RevealItem } from '@/ui/Reveal'
import {
  CONSUMER_FEATURE_ORDER,
  CONSUMER_PLANS,
  FREE_RENDER_PATH,
  STORE_FEATURE_ORDER,
  STORE_PLAN,
  formatPercent,
  formatUsd,
  type Plan,
} from './plans'

/**
 * Pricing — the store plan first and widest, the three shopper plans under
 * it. Prices, allowances and feature lists are read from server/plans.js;
 * only the names, descriptions and feature labels are copy.
 *
 * Shopper cards list every consumer feature and mark the ones the plan does
 * not include, so the step from Free to Pro to Premium is visible at a glance
 * instead of being inferred from three lists of different lengths.
 */

const CTA_PATH: Record<string, string> = {
  store: '/signup?role=business',
  free: FREE_RENDER_PATH,
  pro: '/signup?plan=pro',
  premium: '/signup?plan=premium',
}

const CSS = `
.fsp { padding-block: var(--section-y); }
.fsp__head { display: grid; gap: var(--s4); max-width: 44rem; margin-bottom: var(--section-gap); }
.fsp__kicker {
  display: block;
  margin-bottom: var(--s4);
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono);
  text-transform: uppercase;
  color: var(--text-muted);
}

/* ---- store plan -------------------------------------------------------- */
.fsp__store {
  display: grid;
  gap: var(--s8);
  padding: clamp(1.5rem, 1rem + 2.5vw, 3rem);
  border-radius: 28px;
  background: var(--bg-raised);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent), var(--shadow-raised);
}
@media (min-width: 900px) {
  .fsp__store { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: var(--s16); align-items: start; }
}
.fsp__name { font-size: var(--step-2); font-weight: 500; letter-spacing: var(--tracking-heading); }
.fsp__price {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 var(--s2);
  margin-top: var(--s4);
  color: var(--text-strong);
}
.fsp__amount {
  font-size: var(--step-5);
  font-weight: 500;
  line-height: 1;
  letter-spacing: var(--tracking-display);
  font-variant-numeric: tabular-nums;
}
.fsp__per { color: var(--text-muted); font-size: var(--step-0); }
.fsp__commission { margin-top: var(--s2); color: var(--accent-ink); font-weight: 500; }
.fsp__desc { margin-top: var(--s4); color: var(--text-muted); max-width: 36ch; }
.fsp__cta { margin-top: var(--s6); }

.fsp__feats { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--s3); }
@media (min-width: 560px) { .fsp__store .fsp__feats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s3) var(--s8); } }
.fsp__feat { display: flex; align-items: flex-start; gap: var(--s3); font-size: var(--step--1); line-height: 1.45; color: var(--text); }
.fsp__feat svg { flex: none; margin-top: 2px; color: var(--accent-ink); }
.fsp__feat[data-off='true'] { color: var(--text-faint); }
.fsp__feat[data-off='true'] svg { color: var(--text-faint); }
.fsp__allow {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2);
  margin-bottom: var(--s5);
}
.fsp__pill {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 var(--s3);
  border-radius: var(--radius-full);
  background: var(--bg-sunken);
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

/* ---- shopper plans ----------------------------------------------------- */
.fsp__shop { margin-top: var(--section-gap); }
.fsp__cards { display: grid; gap: var(--s4); }
@media (min-width: 900px) { .fsp__cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.fsp__card {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--s5);
  padding: var(--s8) var(--s6);
  border-radius: 24px;
  box-shadow: inset 0 0 0 1px var(--hairline);
}
.fsp__card .fsp__amount { font-size: var(--step-4); }
.fsp__card .fsp__desc { margin-top: 0; }
.fsp__card .fsp__feats { flex: 1; }
.fsp__note { margin-top: var(--s8); font-size: var(--step--1); color: var(--text-muted); }
`

function Check({ off }: { off?: boolean }) {
  return off ? (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 8h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Pricing({
  headingLevel = 2,
  hideHeading = false,
}: {
  headingLevel?: 2 | 3
  /** The page already has its own hero: skip this section's head. */
  hideHeading?: boolean
} = {}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const Title = `h${headingLevel}` as 'h2' | 'h3'
  const PlanTitle = `h${headingLevel + 1}` as 'h3' | 'h4'

  // A free plan says so in words — "$0" under "Free" reads like a typo.
  const price = (plan: Plan) => (plan.priceUsd > 0 ? formatUsd(plan.priceUsd, lang) : t('landing.pricing.free'))

  const allowance = (plan: Plan) =>
    plan.renders.per === 'lifetime'
      ? t('landing.pricing.rendersOnce', { count: plan.renders.amount })
      : t('landing.pricing.rendersMonth', { count: plan.renders.amount })

  return (
    <section
      className="fsp"
      id="pricing"
      aria-labelledby={hideHeading ? undefined : 'fsp-title'}
      aria-label={hideHeading ? t('landing.pricing.label') : undefined}
      style={hideHeading ? { paddingTop: 0 } : undefined}
    >
      <style href="fs-landing-pricing" precedence="medium">{CSS}</style>
      <div className="fs-container">
        {!hideHeading && (
          <Reveal className="fsp__head">
            <span className="fs-label">{t('landing.pricing.label')}</span>
            <Title id="fsp-title" className="fs-h2">
              <Accent text={t('landing.pricing.title')} />
            </Title>
            <p className="fs-lead">{t('landing.pricing.lead')}</p>
          </Reveal>
        )}

        <Reveal>
          <span className="fsp__kicker">{t('landing.pricing.storeKicker')}</span>
          <article className="fsp__store" aria-labelledby="fsp-plan-store">
            <div>
              <PlanTitle id="fsp-plan-store" className="fsp__name">
                {t('landing.pricing.plans.store.name')}
              </PlanTitle>
              <p className="fsp__price">
                <span className="fsp__amount">{price(STORE_PLAN)}</span>
                <span className="fsp__per">{t('landing.pricing.perMonth')}</span>
              </p>
              <p className="fsp__commission">
                {t('landing.pricing.commission', {
                  rate: formatPercent(STORE_PLAN.commissionRate ?? 0, lang),
                })}
              </p>
              <p className="fsp__desc">{t('landing.pricing.plans.store.desc')}</p>
              <ButtonLink className="fsp__cta" to={CTA_PATH.store} size="lg" arrow>
                {t('landing.pricing.plans.store.cta')}
              </ButtonLink>
            </div>
            <div>
              <div className="fsp__allow">
                <span className="fsp__pill">{allowance(STORE_PLAN)}</span>
                {STORE_PLAN.models3d && (
                  <span className="fsp__pill">
                    {t('landing.pricing.models', { count: STORE_PLAN.models3d.amount })}
                  </span>
                )}
              </div>
              <ul className="fsp__feats">
                {[...STORE_FEATURE_ORDER, ...CONSUMER_FEATURE_ORDER]
                  .filter((f) => STORE_PLAN.features.includes(f))
                  .map((f) => (
                    <li key={f} className="fsp__feat">
                      <Check />
                      {t(`landing.pricing.features.${f}`)}
                    </li>
                  ))}
              </ul>
            </div>
          </article>
        </Reveal>

        <div className="fsp__shop">
          <Reveal>
            <span className="fsp__kicker">{t('landing.pricing.shopperKicker')}</span>
          </Reveal>
          <RevealGroup className="fsp__cards">
            {CONSUMER_PLANS.map((plan) => (
              <RevealItem key={plan.id}>
                <article className="fsp__card" aria-labelledby={`fsp-plan-${plan.id}`}>
                  <div>
                    <PlanTitle id={`fsp-plan-${plan.id}`} className="fsp__name">
                      {t(`landing.pricing.plans.${plan.id}.name`)}
                    </PlanTitle>
                    <p className="fsp__price">
                      <span className="fsp__amount">{price(plan)}</span>
                      {plan.interval === 'month' && (
                        <span className="fsp__per">{t('landing.pricing.perMonth')}</span>
                      )}
                    </p>
                  </div>
                  <p className="fsp__desc">{t(`landing.pricing.plans.${plan.id}.desc`)}</p>
                  <div className="fsp__allow" style={{ marginBottom: 0 }}>
                    <span className="fsp__pill">{allowance(plan)}</span>
                  </div>
                  <ul className="fsp__feats">
                    {CONSUMER_FEATURE_ORDER.map((f) => {
                      const off = !plan.features.includes(f)
                      return (
                        <li key={f} className="fsp__feat" data-off={off}>
                          <Check off={off} />
                          <span>
                            {off && <span className="sr-only">{t('landing.pricing.notIncluded')} </span>}
                            {t(`landing.pricing.features.${f}`)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  <ButtonLink
                    to={CTA_PATH[plan.id] ?? FREE_RENDER_PATH}
                    variant={plan.id === 'free' ? 'primary' : 'secondary'}
                    block
                    arrow={plan.id === 'free'}
                  >
                    {t(`landing.pricing.plans.${plan.id}.cta`)}
                  </ButtonLink>
                </article>
              </RevealItem>
            ))}
          </RevealGroup>
          <p className="fsp__note">{t('landing.pricing.note')}</p>
        </div>
      </div>
    </section>
  )
}
