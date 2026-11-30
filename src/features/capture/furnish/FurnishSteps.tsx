/**
 * The three screens of the single-photo flow: the photo, the settings
 * (style, budget, light), and the wait. The failed state is a notice on the
 * waiting screen's slot with retry.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/ui/Chip'
import { STYLES } from '@/lib/styles.js'
import { formatUzsNumber } from '@/features/catalog/money'
import { openUpgrade, usePlan } from '@/features/paywall'

import { ArrowButton, Bezel, Eyebrow, Notice, Rise } from '../Chrome'
import { useElapsedSeconds } from '../hooks'
import { LightingControls } from './LightingControls'
import type { FurnishFlow } from './useFurnishFlow'

const CSS = `
.fs-fur { display: grid; gap: var(--s10); }
.fs-fur__head { display: grid; gap: var(--s4); justify-items: start; max-width: 40rem; }
.fs-fur__title { font-size: var(--step-4); line-height: 1.02; letter-spacing: -0.02em; max-width: 16ch; }
.fs-fur__lead { color: var(--text-muted); max-width: 46ch; }
.fs-fur__cols { display: grid; gap: var(--s8); }
@media (min-width: 1080px) {
  .fs-fur__cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--s12); align-items: start; }
  .fs-fur__cols--photo { grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.65fr); }
}
@media (max-width: 599px) {
  .fs-fur__title { font-size: var(--step-3); }
}

.fs-fur__drop {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 320px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-inner-xl, 10px);
  background: var(--bg-sunken);
  overflow: hidden;
  transition: border-color var(--d-fast) var(--ease), background-color var(--d-fast) var(--ease);
}
.fs-fur__drop[data-over='true'] { border-color: var(--accent); background: var(--bg-hover); }
.fs-fur__drop img { width: 100%; height: 100%; max-height: 62vh; object-fit: contain; display: block; background: var(--bg-sunken, #EFE8DD); }
.fs-fur__dropInner { display: grid; gap: var(--s5); justify-items: center; text-align: center; padding: var(--s10) var(--s6); }
.fs-fur__dropIcon {
  width: 56px; height: 56px; border-radius: 50%;
  display: grid; place-items: center;
  border: 1px solid var(--border-strong); color: var(--text-strong); background: var(--bg-raised);
}
.fs-fur__dropTitle { font-size: var(--step-1); color: var(--text-strong); }
.fs-fur__dropBody { color: var(--text-muted); font-size: var(--step--1); max-width: 34ch; }
.fs-fur__pickers { display: grid; gap: var(--s2); width: min(100%, 22rem); }
.fs-fur__hidden { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.fs-fur__tips { display: grid; gap: var(--s3); margin: 0; padding: 0; list-style: none; counter-reset: tip; }
.fs-fur__tips li {
  counter-increment: tip;
  display: grid; grid-template-columns: 2.2rem 1fr; gap: var(--s3);
  padding-bottom: var(--s3); border-bottom: 1px solid var(--hairline);
  color: var(--text); font-size: var(--step--1);
}
.fs-fur__tips li::before {
  content: counter(tip, decimal-leading-zero);
  font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.12em; color: var(--text-muted); padding-top: 2px;
}
.fs-fur__label {
  display: block;
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono, 0.14em);
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: var(--s3);
}
.fs-fur__stack { display: grid; gap: var(--s8); }
.fs-fur__chips { display: flex; flex-wrap: wrap; gap: var(--s2); }
.fs-fur__thumb { display: grid; grid-template-columns: 112px 1fr; gap: var(--s4); align-items: center; }
.fs-fur__thumb img { width: 112px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius); display: block; }
.fs-fur__thumb button {
  justify-self: start; min-height: var(--tap); padding: 0; border: 0; background: none;
  color: var(--text); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; font: inherit; font-size: var(--step--1);
}
.fs-fur__input {
  width: 100%; min-height: var(--tap); padding: var(--s3) var(--s4);
  background: var(--bg-sunken); border: 1px solid var(--border); border-radius: var(--radius);
  color: var(--text); font: inherit; font-size: 16px; transition: border-color var(--d-fast) var(--ease);
}
.fs-fur__input:focus { outline: none; border-color: var(--accent); }
textarea.fs-fur__input { min-height: 96px; resize: vertical; }
.fs-fur__budgetRow { display: grid; grid-template-columns: 1fr auto; gap: var(--s3); align-items: center; margin-top: var(--s3); }
.fs-fur__unit { font-family: var(--font-mono); font-size: var(--step--1); color: var(--text-muted); }
.fs-fur__cta { display: grid; gap: var(--s3); }
.fs-fur__fine { font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.06em; color: var(--text-muted); text-align: center; line-height: 1.6; }

.fs-fur__wait { display: grid; gap: var(--s8); }
.fs-fur__waitStage { position: relative; border-radius: var(--radius-inner-xl, 10px); overflow: hidden; background: #000; }
.fs-fur__waitStage img { display: block; width: 100%; max-height: 60vh; object-fit: cover; filter: saturate(0.6) brightness(0.75); }
.fs-fur__scan {
  position: absolute; inset: 0;
  background: linear-gradient(180deg, transparent 0%, rgba(255, 244, 228, 0.0) 40%, rgba(255, 244, 228, 0.35) 50%, rgba(255, 244, 228, 0) 60%, transparent 100%);
  background-size: 100% 220%;
  animation: fs-fur-scan 2.8s var(--ease) infinite;
}
@keyframes fs-fur-scan { 0% { background-position: 0 100%; } 100% { background-position: 0 -120%; } }
@media (prefers-reduced-motion: reduce) { .fs-fur__scan { animation: none; } }
.fs-fur__phases { display: grid; gap: var(--s2); margin: 0; padding: 0; list-style: none; }
.fs-fur__phases li { display: flex; gap: var(--s3); align-items: center; color: var(--text-faint); font-size: var(--step--1); transition: color var(--d-base) var(--ease); }
.fs-fur__phases li[data-state='done'] { color: var(--text-muted); }
.fs-fur__phases li[data-state='now'] { color: var(--text-strong); }
.fs-fur__dot { width: 8px; height: 8px; border-radius: 50%; border: 1px solid currentColor; flex: none; }
.fs-fur__phases li[data-state='done'] .fs-fur__dot { background: currentColor; }
.fs-fur__phases li[data-state='now'] .fs-fur__dot { background: var(--accent); border-color: var(--accent); }
.fs-fur__elapsed { font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.12em; color: var(--text-muted); text-transform: uppercase; }
`

export function FurnishStyles() {
  return (
    <style href="fs-furnish-steps" precedence="medium">
      {CSS}
    </style>
  )
}

/* ------------------------------------------------------------- 01 photo */

export function PhotoStep({ flow }: { flow: FurnishFlow }) {
  const { t } = useTranslation()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    void flow.pickFile(event.dataTransfer.files?.[0])
  }

  return (
    <div className="fs-fur">
      <FurnishStyles />
      <Rise className="fs-fur__head">
        <Eyebrow>{t('furnish.photo.eyebrow')}</Eyebrow>
        <h1 className="fs-fur__title" tabIndex={-1}>
          {t('furnish.photo.title')}
        </h1>
        <p className="fs-fur__lead">{t('furnish.photo.lead')}</p>
      </Rise>

      <div className="fs-fur__cols fs-fur__cols--photo">
        <Rise>
          <Bezel>
            <div
              className="fs-fur__drop"
              data-over={over}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              {flow.photo ? (
                <img src={flow.photo.dataUrl} alt={t('furnish.photo.previewAlt')} />
              ) : (
                <div className="fs-fur__dropInner">
                  <span className="fs-fur__dropIcon" aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
                      <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4Z" />
                      <circle cx="12" cy="13.2" r="3.4" />
                    </svg>
                  </span>
                  <span className="fs-fur__dropTitle">{t('furnish.photo.dropTitle')}</span>
                  <span className="fs-fur__dropBody">{t('furnish.photo.dropBody')}</span>
                </div>
              )}
            </div>
          </Bezel>
        </Rise>

        <Rise delay={0.05} className="fs-fur__stack">
          <div className="fs-fur__pickers">
            {flow.photo ? (
              <>
                <ArrowButton onClick={() => flow.goTo('settings')}>{t('furnish.photo.continue')}</ArrowButton>
                <ArrowButton quiet glyph="back" onClick={() => gallery.current?.click()}>
                  {t('furnish.photo.replace')}
                </ArrowButton>
              </>
            ) : (
              <>
                <ArrowButton glyph="plus" onClick={() => camera.current?.click()} disabled={flow.reading} aria-busy={flow.reading}>
                  {flow.reading ? t('furnish.photo.reading') : t('furnish.photo.camera')}
                </ArrowButton>
                <ArrowButton quiet onClick={() => gallery.current?.click()} disabled={flow.reading}>
                  {t('furnish.photo.upload')}
                </ArrowButton>
              </>
            )}
            <input
              ref={camera}
              className="fs-fur__hidden"
              type="file"
              accept="image/*"
              capture="environment"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void flow.pickFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
            <input
              ref={gallery}
              className="fs-fur__hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              tabIndex={-1}
              aria-hidden="true"
              data-testid="furnish-upload"
              onChange={(event) => {
                void flow.pickFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </div>
          {flow.error?.kind === 'photo' && (
            <Notice tone="err" title={t('furnish.errors.photo')} onDismiss={flow.dismissError} dismissLabel={t('nav.close')} />
          )}
          <div>
            <span className="fs-fur__label">{t('furnish.photo.tipsTitle')}</span>
            <ol className="fs-fur__tips">
              <li>{t('furnish.photo.tips.corner')}</li>
              <li>{t('furnish.photo.tips.landscape')}</li>
              <li>{t('furnish.photo.tips.floor')}</li>
              <li>{t('furnish.photo.tips.light')}</li>
            </ol>
          </div>
        </Rise>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------- 02 settings */

const BUDGETS = [null, 10_000_000, 25_000_000, 50_000_000] as const

export function SettingsStep({ flow, featured }: { flow: FurnishFlow; featured?: string | null }) {
  const { t, i18n } = useTranslation()
  const { isGuest, rendersLeft, ready, plan } = usePlan()
  const [custom, setCustom] = useState(
    flow.budgetUzs && !BUDGETS.includes(flow.budgetUzs as (typeof BUDGETS)[number]) ? String(Math.round(flow.budgetUzs / 1_000_000)) : ''
  )
  const mln = t('catalog.currency.million')
  const som = t('catalog.currency.uzs')

  const run = () => {
    if (isGuest) {
      openUpgrade({ reason: 'signup', feature: 'photoRender', onUnlocked: () => void flow.generate() })
      return
    }
    void flow.generate()
  }

  return (
    <div className="fs-fur">
      <FurnishStyles />
      <Rise className="fs-fur__head">
        <Eyebrow>{t('furnish.settings.eyebrow')}</Eyebrow>
        <h1 className="fs-fur__title" tabIndex={-1}>
          {t('furnish.settings.title')}
        </h1>
        <p className="fs-fur__lead">{t('furnish.settings.lead')}</p>
      </Rise>

      <div className="fs-fur__cols">
        <Rise className="fs-fur__stack">
          {flow.photo && (
            <div className="fs-fur__thumb">
              <img src={flow.photo.dataUrl} alt={t('furnish.photo.previewAlt')} />
              <button type="button" onClick={() => flow.goTo('photo')}>
                {t('furnish.settings.changePhoto')}
              </button>
            </div>
          )}

          <div>
            <span className="fs-fur__label" id="fs-fur-style">
              {t('furnish.settings.style')}
            </span>
            <div className="fs-fur__chips" role="group" aria-labelledby="fs-fur-style">
              {(STYLES as Array<{ name: string; swatch: string[] }>).map((s) => (
                <Chip key={s.name} selected={flow.style === s.name} swatch={s.swatch} onClick={() => flow.setStyle(s.name)}>
                  {t(`styles.${s.name}`, { defaultValue: s.name })}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <span className="fs-fur__label" id="fs-fur-budget">
              {t('furnish.settings.budget')}
            </span>
            <div className="fs-fur__chips" role="group" aria-labelledby="fs-fur-budget">
              {BUDGETS.map((value) => (
                <Chip
                  key={String(value)}
                  selected={flow.budgetUzs === value && !custom}
                  onClick={() => {
                    setCustom('')
                    flow.setBudget(value)
                  }}
                >
                  {value ? t('furnish.settings.upTo', { amount: `${formatUzsNumber(value / 1_000_000, i18n.language)} ${mln}` }) : t('furnish.settings.noLimit')}
                </Chip>
              ))}
            </div>
            <div className="fs-fur__budgetRow">
              <input
                className="fs-fur__input"
                inputMode="numeric"
                placeholder={t('furnish.settings.customBudget')}
                aria-label={t('furnish.settings.customBudget')}
                value={custom}
                onChange={(event) => {
                  const digits = event.target.value.replace(/[^\d]/g, '').slice(0, 5)
                  setCustom(digits)
                  flow.setBudget(digits ? Number(digits) * 1_000_000 : null)
                }}
              />
              <span className="fs-fur__unit">
                {mln} {som}
              </span>
            </div>
          </div>

          <div>
            <label className="fs-fur__label" htmlFor="fs-fur-notes">
              {t('furnish.settings.notes')}
            </label>
            <textarea
              id="fs-fur-notes"
              className="fs-fur__input"
              maxLength={1000}
              placeholder={t('furnish.settings.notesPlaceholder')}
              value={flow.notes}
              onChange={(event) => flow.setNotes(event.target.value)}
            />
          </div>
          {featured && <Notice title={t('furnish.settings.featured')}>{featured}</Notice>}
        </Rise>

        <Rise delay={0.05} className="fs-fur__stack">
          <Bezel>
            <div className="fs-fur__stack">
              <div>
                <span className="fs-fur__label">{t('furnish.light.title')}</span>
                <p className="fs-fur__lead" style={{ fontSize: 'var(--step--1)' }}>
                  {t('furnish.light.lead')}
                </p>
              </div>
              <LightingControls value={flow.lighting} onChange={flow.setLighting} />
            </div>
          </Bezel>

          <div className="fs-fur__cta">
            <ArrowButton onClick={run} disabled={!flow.photo}>
              {isGuest ? t('furnish.settings.ctaGuest') : t('furnish.settings.cta')}
            </ArrowButton>
            {ready && (
              <p className="fs-fur__fine">
                {isGuest
                  ? t('furnish.settings.guestNote')
                  : plan.renders.per === 'lifetime'
                    ? t('furnish.settings.freeLeft', { count: rendersLeft })
                    : t('furnish.settings.monthLeft', { count: rendersLeft })}
              </p>
            )}
          </div>
        </Rise>
      </div>
    </div>
  )
}

/* --------------------------------------------------------- 03 generating */

const PHASES = ['read', 'choose', 'place', 'light'] as const

export function GeneratingStep({ flow }: { flow: FurnishFlow }) {
  const { t } = useTranslation()
  const seconds = useElapsedSeconds(true)
  // Rough pacing of the real pipeline: Claude ~15 s, Gemini ~20-40 s.
  const phase = seconds < 6 ? 0 : seconds < 16 ? 1 : seconds < 34 ? 2 : 3

  return (
    <div className="fs-fur fs-fur__wait" aria-live="polite">
      <FurnishStyles />
      <Rise className="fs-fur__head">
        <Eyebrow>{t('furnish.generating.eyebrow')}</Eyebrow>
        <h1 className="fs-fur__title" tabIndex={-1}>
          {t('furnish.generating.title')}
        </h1>
        <p className="fs-fur__lead">{t('furnish.generating.lead')}</p>
      </Rise>
      <div className="fs-fur__cols fs-fur__cols--photo">
        <Bezel>
          <div className="fs-fur__waitStage">
            {flow.photo && <img src={flow.photo.dataUrl} alt="" />}
            <span className="fs-fur__scan" aria-hidden="true" />
          </div>
        </Bezel>
        <div className="fs-fur__stack">
          <ol className="fs-fur__phases">
            {PHASES.map((key, i) => (
              <li key={key} data-state={i < phase ? 'done' : i === phase ? 'now' : 'next'}>
                <span className="fs-fur__dot" aria-hidden="true" />
                {t(`furnish.generating.phases.${key}`)}
              </li>
            ))}
          </ol>
          <span className="fs-fur__elapsed">{t('furnish.generating.elapsed', { s: seconds })}</span>
          <ArrowButton quiet glyph="back" onClick={flow.cancel}>
            {t('furnish.generating.cancel')}
          </ArrowButton>
        </div>
      </div>
    </div>
  )
}

export function FailedStep({ flow }: { flow: FurnishFlow }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const kind = flow.error?.kind || 'failed'
  return (
    <div className="fs-fur">
      <FurnishStyles />
      <Rise className="fs-fur__head">
        <Eyebrow>{t('furnish.failed.eyebrow')}</Eyebrow>
        <h1 className="fs-fur__title" ref={heading} tabIndex={-1}>
          {t(`furnish.failed.${kind === 'photo' ? 'failed' : kind}`)}
        </h1>
        {flow.error?.detail && <p className="fs-fur__lead">{flow.error.detail}</p>}
      </Rise>
      <div className="fs-fur__pickers" style={{ display: 'grid', gap: 'var(--s2)', maxWidth: '22rem' }}>
        <ArrowButton onClick={() => void flow.generate()}>{t('furnish.failed.retry')}</ArrowButton>
        <ArrowButton quiet glyph="back" onClick={() => flow.goTo('settings')}>
          {t('furnish.failed.back')}
        </ArrowButton>
        <ArrowButton quiet onClick={() => navigate('/app')}>
          {t('nav.dashboard')}
        </ArrowButton>
      </div>
    </div>
  )
}
