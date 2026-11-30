import { useTranslation } from 'react-i18next'

import { Accent } from '@/ui/Accent'
import { LoopVideo } from '@/ui/LoopVideo'
import { Reveal, RevealGroup, RevealItem } from '@/ui/Reveal'

/**
 * How it works — what a shopper does, in three steps, each shown by a short
 * silent loop recorded from the real app.
 *
 * The clips live in /videos (step-1-upload, step-2-furnish, step-3-explore,
 * each .mp4 with a .webp poster). Until they are recorded, `LoopVideo` shows
 * the drawn placeholder below — a quiet line drawing of the step, never a
 * broken player.
 */

type Step = { title: string; body: string }

const STEPS = [
  { slug: 'step-1-upload', glyph: UploadGlyph },
  { slug: 'step-2-furnish', glyph: FurnishGlyph },
  { slug: 'step-3-explore', glyph: ExploreGlyph },
] as const

const CSS = `
.hiw { padding-block: var(--section-y); }
.hiw__head { display: grid; gap: var(--s4); max-width: 40rem; }
.hiw__list {
  list-style: none;
  margin: var(--section-gap) 0 0;
  padding: 0;
  display: grid;
  gap: var(--s12);
}
@media (min-width: 900px) {
  .hiw__list { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s6); }
}
.hiw__media {
  aspect-ratio: 4 / 5;
  border-radius: 24px;
  background: var(--bg-sunken);
  box-shadow: inset 0 0 0 1px var(--hairline);
}
.hiw__ph {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background:
    radial-gradient(80% 60% at 50% 35%, color-mix(in srgb, var(--accent) 8%, transparent), transparent 70%),
    linear-gradient(180deg, var(--bg-raised), var(--bg-sunken));
  color: var(--text-muted);
}
.hiw__ph svg { width: 46%; height: auto; }
.hiw__ph-note {
  position: absolute;
  left: 0;
  right: 0;
  bottom: var(--s5);
  text-align: center;
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono);
  text-transform: uppercase;
  color: var(--text-faint);
}
.hiw__meta { display: grid; gap: var(--s2); margin-top: var(--s6); }
.hiw__num {
  font-family: var(--font-mono);
  font-size: var(--step--2);
  font-weight: 500;
  letter-spacing: var(--tracking-mono);
  color: var(--accent-ink);
}
.hiw__meta h3, .hiw__meta h4 {
  font-family: var(--font-display);
  font-size: var(--step-2);
  font-weight: 500;
  letter-spacing: var(--tracking-heading);
  line-height: 1.2;
}
.hiw__meta p { color: var(--text-muted); max-width: 34ch; }
`

export function HowItWorks({ headingLevel = 2 }: { headingLevel?: 2 | 3 } = {}) {
  const { t } = useTranslation()
  const Title = `h${headingLevel}` as 'h2' | 'h3'
  const StepTitle = `h${headingLevel + 1}` as 'h3' | 'h4'
  const raw = t('landing.steps.items', { returnObjects: true }) as unknown
  const items: Step[] = Array.isArray(raw) ? (raw as Step[]) : []

  return (
    <section className="hiw" id="how-it-works" aria-labelledby="hiw-title">
      <style href="fs-landing-hiw" precedence="medium">{CSS}</style>
      <div className="fs-container">
        <Reveal className="hiw__head">
          <span className="fs-label">{t('landing.steps.label')}</span>
          <Title id="hiw-title" className="fs-h2">
            <Accent text={t('landing.steps.title')} />
          </Title>
          <p className="fs-lead">{t('landing.steps.lead')}</p>
        </Reveal>

        <RevealGroup className="hiw__list">
          {STEPS.map((step, i) => {
            const item = items[i]
            if (!item) return null
            const Glyph = step.glyph
            return (
              <RevealItem key={step.slug}>
                <LoopVideo
                  className="hiw__media"
                  src={`/videos/${step.slug}.mp4`}
                  poster={`/videos/${step.slug}.webp`}
                  label={item.title}
                  playLabel={t('landing.steps.play')}
                  pauseLabel={t('landing.steps.pause')}
                  placeholder={
                    <div className="hiw__ph">
                      <Glyph />
                      <span className="hiw__ph-note">{t('landing.steps.pending')}</span>
                    </div>
                  }
                />
                <div className="hiw__meta">
                  <span className="hiw__num">{String(i + 1).padStart(2, '0')}</span>
                  <StepTitle>{item.title}</StepTitle>
                  <p>{item.body}</p>
                </div>
              </RevealItem>
            )
          })}
        </RevealGroup>
      </div>
    </section>
  )
}

/* Line drawings for the placeholder state. Stroke only, in currentColor, with
   one accent detail each — the same restraint as the rest of the page. */

function UploadGlyph() {
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <rect x="34" y="14" width="52" height="92" rx="9" stroke="currentColor" strokeWidth="1.5" />
      <rect x="40" y="26" width="40" height="52" rx="3" stroke="currentColor" strokeWidth="1.2" opacity=".6" />
      <path d="M40 66l12-12 10 9 7-6 11 10" stroke="currentColor" strokeWidth="1.2" opacity=".6" />
      <circle cx="60" cy="92" r="5" stroke="var(--accent)" strokeWidth="1.5" />
    </svg>
  )
}

function FurnishGlyph() {
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="M14 90 60 66l46 24" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <path d="M14 90V36l46-22v52" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <path d="M60 14l46 22v54" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <rect x="38" y="64" width="44" height="14" rx="4" stroke="currentColor" strokeWidth="1.5" />
      <rect x="38" y="54" width="44" height="12" rx="4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M42 78v6M78 78v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M84 34l6 6-6 6-6-6z" fill="var(--accent)" />
    </svg>
  )
}

function ExploreGlyph() {
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <ellipse cx="60" cy="64" rx="42" ry="14" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <path d="M38 62V40l22-10 22 10v22L60 72z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M38 40l22 10 22-10M60 50v22" stroke="currentColor" strokeWidth="1.2" opacity=".6" />
      <circle cx="98" cy="40" r="7" stroke="var(--accent)" strokeWidth="1.5" />
      <path d="M98 26v4M98 50v4M84 40h4M108 40h4" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
