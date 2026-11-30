import { useTranslation } from 'react-i18next'

import { Accent } from '@/ui/Accent'
import { ButtonLink } from '@/ui/Button'
import { Reveal, RevealGroup, RevealItem } from '@/ui/Reveal'
import { STORES_PAGE, STORE_FEATURE_ORDER, planCopyValues } from './plans'

/**
 * For stores — the economics and what the fee buys.
 *
 * The only dark surface on the page, so the business case reads as its own
 * room. Left: the price as the headline, the commission right under it, and
 * a worked example so "2%" turns into a real number. Right: the four things
 * a store gets, as a quiet numbered list. Every figure comes from
 * server/plans.js through `planCopyValues`.
 */

type Item = { title: string; body: string }

const CSS = `
.fsb { padding-block: var(--section-y); }
.fsb__panel {
  position: relative;
  overflow: hidden;
  border-radius: 36px;
  padding: clamp(2rem, 1rem + 5vw, 5.5rem) clamp(1.25rem, 0.5rem + 4vw, 5rem);
  box-shadow: var(--shadow-float);
}
.fsb__panel::before {
  content: '';
  position: absolute;
  inset: -30% auto auto -20%;
  width: 70%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 65%);
  pointer-events: none;
}
.fsb__grid { position: relative; display: grid; gap: var(--s16); }
@media (min-width: 960px) {
  .fsb__grid { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: clamp(3rem, 6vw, 7rem); }
}
.fsb__lead-col { display: grid; gap: var(--s5); align-content: start; }
.fsb__title { font-size: var(--step-4); max-width: 13ch; }
:lang(ru) .fsb__title { max-width: 15ch; }
.fsb__example {
  margin-top: var(--s6);
  padding: var(--s5) var(--s6);
  border-radius: 20px;
  background: color-mix(in srgb, var(--text) 6%, transparent);
  box-shadow: inset 0 0 0 1px var(--hairline);
  display: grid;
  gap: var(--s2);
}
.fsb__example-label {
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono);
  text-transform: uppercase;
  color: var(--accent-ink);
}
.fsb__example p { color: var(--text); font-size: var(--step-1); line-height: 1.45; }
.fsb__ctas { display: flex; flex-wrap: wrap; gap: var(--s3); margin-top: var(--s6); }

.fsb__list { display: grid; }
.fsb__item {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr);
  gap: var(--s4);
  padding-block: var(--s6);
  border-top: 1px solid var(--hairline);
}
.fsb__item:last-child { border-bottom: 1px solid var(--hairline); }
.fsb__num {
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono);
  color: var(--accent-ink);
  padding-top: 0.35em;
}
.fsb__item h3, .fsb__item h4 {
  font-size: var(--step-2);
  font-weight: 500;
  letter-spacing: var(--tracking-heading);
  color: var(--text-strong);
}
.fsb__item p { margin-top: var(--s2); color: var(--text-muted); max-width: 44ch; }
.fsb__included { margin-top: var(--s6); color: var(--text-muted); font-size: var(--step--1); }
`

export function ForBusiness({ headingLevel = 2 }: { headingLevel?: 2 | 3 } = {}) {
  const { t, i18n } = useTranslation()
  const Title = `h${headingLevel}` as 'h2' | 'h3'
  const ItemTitle = `h${headingLevel + 1}` as 'h3' | 'h4'
  const values = planCopyValues(i18n.language)

  return (
    <section className="fsb" id="for-stores" aria-labelledby="fsb-title">
      <style href="fs-landing-stores" precedence="medium">{CSS}</style>
      <div className="fs-container">
        <div className="fsb__panel" data-surface="inverse">
          <div className="fsb__grid">
            <Reveal className="fsb__lead-col">
              <span className="fs-label">{t('landing.stores.label')}</span>
              <Title id="fsb-title" className="fs-h2 fsb__title">
                <Accent text={t('landing.stores.title', values)} />
              </Title>
              <p className="fs-lead" style={{ maxWidth: '40ch' }}>
                {t('landing.stores.lead', values)}
              </p>

              <div className="fsb__example">
                <span className="fsb__example-label">{t('landing.stores.exampleLabel')}</span>
                <p>{t('landing.stores.example', values)}</p>
              </div>

              <div className="fsb__ctas">
                <ButtonLink to={STORES_PAGE} size="lg" arrow>
                  {t('landing.stores.cta')}
                </ButtonLink>
                <ButtonLink to="/contact?topic=business" size="lg" variant="secondary">
                  {t('landing.stores.contact')}
                </ButtonLink>
              </div>
            </Reveal>

            <div>
              <RevealGroup className="fsb__list">
                  {STORE_FEATURE_ORDER.map((key, i) => {
                    const item = t(`landing.stores.items.${key}`, {
                      ...values,
                      returnObjects: true,
                    }) as unknown as Item
                    return (
                      <RevealItem key={key} className="fsb__item">
                          <span className="fsb__num" aria-hidden="true">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <div>
                            <ItemTitle>{item?.title}</ItemTitle>
                            <p>{item?.body}</p>
                          </div>
                      </RevealItem>
                    )
                  })}
              </RevealGroup>
              <p className="fsb__included">{t('landing.stores.included', values)}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
