import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Logo } from '@/ui/Logo'
import { Reveal } from '@/ui/Reveal'
import { FREE_RENDER_PATH, STORES_PAGE } from './plans'

/**
 * The footer: the mark and one line on the left, four quiet link columns on
 * the right (stores first, then shoppers, company, legal), and a mono bar
 * under a hairline.
 *
 * Each column's <nav> carries `.fs-nav` so the "dim the siblings on hover"
 * behaviour in components.css applies, and the links carry `.fs-navlink` for
 * the underline that draws itself in.
 */

type Column = {
  heading: string
  links: Array<{ to: string; label: string }>
}

const CSS = `
.fs-foot {
  padding-block: var(--section-y) var(--s10);
  border-top: 1px solid var(--hairline);
}
.fs-foot__grid {
  display: grid;
  gap: var(--s10) var(--s6);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.fs-foot__brand { grid-column: 1 / -1; }
.fs-foot__tagline {
  margin-top: var(--s5);
  font-size: var(--step-2);
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: var(--tracking-heading);
  color: var(--text-strong);
  max-width: 18ch;
}
.fs-foot__list { list-style: none; margin: var(--s3) 0 0; padding: 0; }
.fs-foot__col .fs-navlink {
  display: flex;
  align-items: center;
  min-height: 40px;
  font-size: var(--step--1);
}
@media (pointer: coarse) { .fs-foot__col .fs-navlink { min-height: var(--tap); } }
.fs-foot__bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s3) var(--s6);
  justify-content: space-between;
  margin-top: var(--section-gap);
  padding-top: var(--s6);
  border-top: 1px solid var(--hairline);
  font-family: var(--font-mono);
  font-size: var(--step--2);
  font-weight: 500;
  letter-spacing: var(--tracking-mono);
  text-transform: uppercase;
  color: var(--text-muted);
}
@media (min-width: 900px) {
  .fs-foot__grid { grid-template-columns: minmax(0, 4fr) repeat(4, minmax(0, 2fr)); }
  .fs-foot__brand { grid-column: auto; }
}
`

export function Footer() {
  const { t } = useTranslation()

  const columns: Column[] = [
    {
      heading: t('landing.footer.stores'),
      links: [
        { to: STORES_PAGE, label: t('nav.forBusiness') },
        { to: '/pricing', label: t('nav.pricing') },
        { to: '/signup?role=business', label: t('landing.footer.signupStore') },
      ],
    },
    {
      heading: t('landing.footer.shoppers'),
      links: [
        { to: FREE_RENDER_PATH, label: t('landing.hero.ctaTry') },
        { to: '/how-it-works', label: t('nav.howItWorks') },
        { to: '/catalog', label: t('nav.catalog') },
        { to: '/styles', label: t('nav.styles') },
        { to: '/gallery', label: t('nav.gallery') },
      ],
    },
    {
      heading: t('landing.footer.company'),
      links: [
        { to: '/about', label: t('nav.about') },
        { to: '/contact', label: t('nav.contact') },
        { to: '/faq', label: t('nav.faq') },
      ],
    },
    {
      heading: t('landing.footer.legal'),
      links: [
        { to: '/legal/terms', label: t('landing.footer.terms') },
        { to: '/legal/privacy', label: t('landing.footer.privacy') },
      ],
    },
  ]

  return (
    <footer className="fs-foot">
      <style href="fs-landing-footer" precedence="medium">{CSS}</style>

      <div className="fs-container">
        <Reveal className="fs-foot__grid">
          <div className="fs-foot__brand">
            <Logo size={32} />
            <p className="fs-foot__tagline">{t('landing.footer.tagline')}</p>
          </div>

          {columns.map((column) => (
            <nav key={column.heading} className="fs-nav fs-foot__col" aria-label={column.heading}>
              <span className="fs-label">{column.heading}</span>
              <ul className="fs-foot__list">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <Link className="fs-navlink" to={link.to}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </Reveal>

        <div className="fs-foot__bar">
          <span>
            © {new Date().getFullYear()} FrameSpace. {t('landing.footer.rights')}
          </span>
          <span>{t('landing.footer.madeIn')}</span>
        </div>
      </div>
    </footer>
  )
}
