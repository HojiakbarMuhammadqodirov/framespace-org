import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Accent } from '@/ui/Accent'
import { Reveal } from '@/ui/Reveal'

/**
 * Light and weather — the choice a shopper makes before rendering.
 *
 * The stage is one real product photograph graded in CSS: a filter on the
 * photo, a tint layer and a light layer, all cross-faded. It is labelled as an
 * illustration on the page — the product itself relights the shopper's own
 * photo — so it demonstrates the control without pretending to be a render.
 *
 * Nothing moves on its own. A sun marker travels along the arc to the chosen
 * time; under reduced motion the token durations are zero, so it jumps.
 */

type PresetKey = 'morning' | 'noon' | 'golden' | 'overcast' | 'evening'

type Preset = {
  key: PresetKey
  time: string
  /** 0 → sunrise on the left, 1 → night on the right. */
  arc: number
  filter: string
  tint: string
  tintBlend: 'multiply' | 'soft-light' | 'color'
  tintOpacity: number
  light: string
  lightOpacity: number
}

const PRESETS: Preset[] = [
  {
    key: 'morning',
    time: '07:40',
    arc: 0.14,
    filter: 'brightness(1.02) saturate(0.92) contrast(1.02)',
    tint: 'linear-gradient(105deg, #f4d7b5 0%, #e9e4f2 70%)',
    tintBlend: 'soft-light',
    tintOpacity: 0.7,
    light: 'radial-gradient(60% 70% at 8% 30%, rgba(255,226,186,.55), transparent 70%)',
    lightOpacity: 0.9,
  },
  {
    key: 'noon',
    time: '12:30',
    arc: 0.42,
    filter: 'brightness(1.06) saturate(1) contrast(1.04)',
    tint: 'linear-gradient(180deg, #ffffff, #f3efe8)',
    tintBlend: 'soft-light',
    tintOpacity: 0.35,
    light: 'radial-gradient(70% 60% at 30% 10%, rgba(255,255,255,.45), transparent 70%)',
    lightOpacity: 0.8,
  },
  {
    key: 'golden',
    time: '18:10',
    arc: 0.72,
    filter: 'brightness(0.98) saturate(1.22) contrast(1.06) sepia(0.12)',
    tint: 'linear-gradient(115deg, #f0a35e 0%, #d9774a 55%, #8a4b3a 100%)',
    tintBlend: 'soft-light',
    tintOpacity: 0.85,
    light: 'radial-gradient(55% 75% at 4% 45%, rgba(255,170,92,.6), transparent 72%)',
    lightOpacity: 1,
  },
  {
    key: 'overcast',
    time: '14:00',
    arc: 0.5,
    filter: 'brightness(0.94) saturate(0.6) contrast(0.92)',
    tint: 'linear-gradient(180deg, #c9cfd6, #b8bcc0)',
    tintBlend: 'multiply',
    tintOpacity: 0.32,
    light: 'linear-gradient(180deg, rgba(235,240,245,.35), transparent 60%)',
    lightOpacity: 0.8,
  },
  {
    key: 'evening',
    time: '21:20',
    arc: 0.94,
    filter: 'brightness(0.58) saturate(1.05) contrast(1.12)',
    tint: 'linear-gradient(180deg, #243052 0%, #3b2a2a 100%)',
    tintBlend: 'multiply',
    tintOpacity: 0.7,
    light: 'radial-gradient(40% 46% at 72% 44%, rgba(255,168,92,.7), transparent 72%)',
    lightOpacity: 1,
  },
]

const CSS = `
.lux { padding-block: var(--section-y); }
.lux__head { display: grid; gap: var(--s4); }
@media (min-width: 960px) {
  .lux__head { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); align-items: end; gap: var(--s16); }
}
.lux__frame { position: relative; margin-top: var(--section-gap); }
.lux__stage {
  position: relative;
  aspect-ratio: 4 / 3;
  border-radius: 28px;
  overflow: hidden;
  isolation: isolate;
  background: #d8cfc2;
  box-shadow: var(--shadow-float);
}
@media (min-width: 768px) { .lux__stage { aspect-ratio: 16 / 9; border-radius: 36px; } }
.lux__photo, .lux__tint, .lux__light {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.lux__photo {
  object-fit: cover;
  /* The photo's bottom-right corner carries a generator mark; the crop and
     a slight scale keep it out of frame at every aspect ratio. */
  object-position: 50% 40%;
  transform: scale(1.15);
  transform-origin: 0% 40%;
  transition: filter 900ms var(--ease-fluid);
}
.lux__tint, .lux__light { pointer-events: none; transition: opacity 900ms var(--ease-fluid), background 900ms var(--ease-fluid); }
.lux__light { mix-blend-mode: screen; }

.lux__hud {
  position: absolute;
  z-index: 2;
  left: var(--s4);
  right: var(--s4);
  bottom: var(--s4);
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--s3);
}
@media (min-width: 768px) { .lux__hud { left: var(--s6); right: var(--s6); bottom: var(--s6); } }

.lux__seg {
  display: flex;
  gap: 2px;
  padding: 4px;
  border-radius: var(--radius-full);
  background: rgba(246, 241, 233, 0.78);
  backdrop-filter: blur(18px) saturate(1.4);
  -webkit-backdrop-filter: blur(18px) saturate(1.4);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.5), 0 10px 28px -10px rgba(20,13,9,.45);
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.lux__seg::-webkit-scrollbar { display: none; }
.lux__opt {
  flex: 0 0 auto;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: #4a3529;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--d-base) var(--ease-fluid), color var(--d-base) var(--ease-fluid);
}
@media (pointer: coarse) { .lux__opt { min-height: 44px; } }
.lux__opt:hover { background: rgba(255,255,255,.7); }
.lux__opt[aria-pressed='true'] { background: #2a1d16; color: #f6f1e9; }

.lux__clock {
  display: grid;
  justify-items: end;
  gap: 6px;
  color: #f6f1e9;
  text-shadow: 0 1px 12px rgba(20,13,9,.45);
}
.lux__time {
  font-family: var(--font-mono);
  font-size: clamp(1.25rem, 1rem + 1vw, 2rem);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}
.lux__arc { width: 120px; height: 34px; overflow: visible; }
.lux__sun { transition: transform 900ms var(--ease-fluid), fill 900ms var(--ease-fluid); }

.lux__note {
  margin-top: var(--s4);
  font-size: var(--step--1);
  color: var(--text-muted);
}
@media (max-width: 559px) {
  .lux__clock { display: none; }
  .lux__hud { position: static; margin-top: var(--s3); justify-content: center; }
  .lux__seg { flex-wrap: wrap; justify-content: center; border-radius: 22px; background: var(--bg-raised); box-shadow: inset 0 0 0 1px var(--hairline); }
  .lux__opt { color: var(--text); }
  .lux__opt[aria-pressed='true'] { background: var(--text-strong); color: var(--bg); }
}
`

/** A point on the sun's arc, in the 120×34 viewBox. */
function arcPoint(t: number) {
  const x = 6 + t * 108
  const y = 30 - Math.sin(t * Math.PI) * 26
  return { x, y }
}

export function LightShowcase({ headingLevel = 2 }: { headingLevel?: 2 | 3 } = {}) {
  const { t } = useTranslation()
  const [key, setKey] = useState<PresetKey>('golden')
  const preset = PRESETS.find((p) => p.key === key) ?? PRESETS[0]
  const sun = arcPoint(preset.arc)
  const Title = `h${headingLevel}` as 'h2' | 'h3'

  return (
    <section className="lux" aria-labelledby="lux-title">
      <style href="fs-landing-light" precedence="medium">{CSS}</style>
      <div className="fs-container">
        <Reveal className="lux__head">
          <div style={{ display: 'grid', gap: 'var(--s4)' }}>
            <span className="fs-label">{t('landing.light.label')}</span>
            <Title id="lux-title" className="fs-h2">
              <Accent text={t('landing.light.title')} />
            </Title>
          </div>
          <p className="fs-lead">{t('landing.light.lead')}</p>
        </Reveal>

        <Reveal>
          <figure style={{ margin: 0 }}>
            <div className="lux__frame">
            <div className="lux__stage">
              <img
                className="lux__photo"
                src="/hero-poster.webp"
                alt=""
                loading="lazy"
                decoding="async"
                style={{ filter: preset.filter }}
              />
              <div
                className="lux__tint"
                aria-hidden="true"
                style={{ background: preset.tint, mixBlendMode: preset.tintBlend, opacity: preset.tintOpacity }}
              />
              <div
                className="lux__light"
                aria-hidden="true"
                style={{ background: preset.light, opacity: preset.lightOpacity }}
              />
            </div>

              <div className="lux__hud">
                <div className="lux__seg" role="group" aria-label={t('landing.light.group')}>
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className="lux__opt"
                      aria-pressed={p.key === key}
                      onClick={() => setKey(p.key)}
                    >
                      {t(`landing.light.presets.${p.key}`)}
                    </button>
                  ))}
                </div>

                <div className="lux__clock" aria-hidden="true">
                  <svg className="lux__arc" viewBox="0 0 120 34">
                    <path
                      d="M6 30 Q60 -22 114 30"
                      fill="none"
                      stroke="rgba(246,241,233,.55)"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                    />
                    <circle
                      className="lux__sun"
                      r="4.5"
                      cx="0"
                      cy="0"
                      style={{ transform: `translate(${sun.x}px, ${sun.y}px)` }}
                      fill={preset.key === 'evening' ? '#f6f1e9' : '#f2a65e'}
                    />
                  </svg>
                  <span className="lux__time">{preset.time}</span>
                </div>
              </div>
            </div>
            <figcaption className="lux__note">{t('landing.light.note')}</figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  )
}
