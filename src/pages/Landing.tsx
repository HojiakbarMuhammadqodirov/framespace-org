import { useTranslation } from 'react-i18next'

import { Seo, faqJsonLd, softwareJsonLd } from '@/lib/seo'
import { ButtonLink } from '@/ui/Button'
import { Accent } from '@/ui/Accent'
import { Reveal } from '@/ui/Reveal'
import { Hero } from './landing/Hero'
import { HowItWorks } from './landing/HowItWorks'
import { LightShowcase } from './landing/LightShowcase'
import { ForBusiness } from './landing/ForBusiness'
import { Pricing } from './landing/Pricing'
import { Faq, useFaqItems } from './landing/Faq'
import { FREE_RENDER_PATH, STORES_PAGE } from './landing/plans'

/**
 * The landing, B2B first: furniture stores are the audience, their shoppers
 * the proof.
 *
 *   Hero (live 3D)  →  How it works (3 looping clips)  →  Light and weather
 *   →  For stores (the economics)  →  Pricing  →  FAQ  →  Closing
 *
 * Every price on the page is read from server/plans.js.
 */

const CSS = `
.fs-closing { padding-block: var(--s8) var(--section-y); }
.fs-closing__inner {
  display: grid;
  justify-items: center;
  gap: var(--s6);
  text-align: center;
  padding-block: var(--section-gap);
  border-top: 1px solid var(--hairline);
}
.fs-closing__title {
  font-size: var(--step-5);
  max-width: 14ch;
  text-wrap: balance;
}
:lang(ru) .fs-closing__title { max-width: 17ch; }
.fs-closing__ctas {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--s3);
  margin-top: var(--s2);
}
`

/** The last beat: one sentence and the same two doors the hero opened. */
function ClosingBand() {
  const { t } = useTranslation()

  return (
    <section className="fs-closing" aria-labelledby="fs-closing-title">
      <div className="fs-container">
        <Reveal className="fs-closing__inner">
          <h2 id="fs-closing-title" className="fs-h2 fs-closing__title">
            <Accent text={t('landing.closing.title')} />
          </h2>
          <p className="fs-lead" style={{ maxWidth: '40ch' }}>
            {t('landing.closing.lead')}
          </p>
          <div className="fs-closing__ctas">
            <ButtonLink to={STORES_PAGE} size="lg" arrow>
              {t('landing.hero.ctaStores')}
            </ButtonLink>
            <ButtonLink to={FREE_RENDER_PATH} size="lg" variant="secondary">
              {t('landing.hero.ctaTry')}
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

export default function Landing() {
  const { t } = useTranslation()
  const faqItems = useFaqItems()
  const description = t('landing.hero.lead')

  return (
    <>
      <Seo
        title={`${t('brand.name')} — ${t('brand.tagline')}`}
        description={description}
        path="/"
        jsonLd={[softwareJsonLd(description), faqJsonLd(faqItems)]}
      />
      <style href="fs-landing" precedence="medium">
        {CSS}
      </style>

      <Hero />
      <HowItWorks />
      <LightShowcase />
      <ForBusiness />
      <Pricing />
      <Faq />
      <ClosingBand />
    </>
  )
}
