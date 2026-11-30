/**
 * Time of day · weather through the windows · light mood.
 *
 * Three segmented controls (radio groups), each option with a small visual
 * swatch so the choice reads at a glance. Used before the first render and in
 * the Relight panel on the result page. Arrow keys move within a group.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { LightMood, Lighting, TimeOfDay, Weather } from '../types'

export const TIMES: TimeOfDay[] = ['morning', 'noon', 'golden', 'evening', 'night']
export const WEATHERS: Weather[] = ['clear', 'overcast', 'rain', 'snow']
export const MOODS: LightMood[] = ['warm', 'neutral', 'cool']
export const DEFAULT_LIGHTING: Lighting = { timeOfDay: 'noon', weather: 'clear', mood: 'neutral' }

export function isLighting(value: unknown): value is Lighting {
  const v = value as Lighting
  return Boolean(v && TIMES.includes(v.timeOfDay) && WEATHERS.includes(v.weather) && MOODS.includes(v.mood))
}

const CSS = `
.fs-light { display: grid; gap: var(--s6); }
.fs-light__group { display: grid; gap: var(--s3); border: 0; margin: 0; padding: 0; min-width: 0; }
.fs-light__legend {
  font-family: var(--font-mono);
  font-size: var(--step--2);
  letter-spacing: var(--tracking-mono, 0.14em);
  text-transform: uppercase;
  color: var(--text-muted);
  padding: 0;
}
.fs-light__seg {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--bg-sunken);
}
.fs-light__opt {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 6px;
  min-height: 64px;
  min-width: 0;
  padding: var(--s2) 4px;
  border: 0;
  border-radius: calc(var(--radius-xl) - 3px);
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: var(--step--2);
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  transition: background-color var(--d-fast) var(--ease), color var(--d-fast) var(--ease),
    box-shadow var(--d-fast) var(--ease);
}
.fs-light__opt span:last-child { overflow-wrap: anywhere; }
.fs-light__opt:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
@media (hover: hover) and (pointer: fine) {
  .fs-light__opt:hover { color: var(--text-strong); }
}
.fs-light__opt[aria-checked='true'] {
  background: var(--bg-raised);
  color: var(--text-strong);
  box-shadow: 0 1px 2px rgba(42, 29, 22, 0.08), 0 0 0 1px var(--border-strong);
}
.fs-light__opt[disabled] { cursor: default; opacity: 0.55; }
.fs-light__sw {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 0 1px rgba(42, 29, 22, 0.14);
}
.fs-light__sw svg { display: block; }
@media (max-width: 420px) {
  .fs-light__opt { min-height: 58px; font-size: 11px; }
  .fs-light__sw { width: 22px; height: 22px; }
}
@media (prefers-reduced-motion: reduce) {
  .fs-light__opt { transition: none; }
}
`

const TIME_SWATCH: Record<TimeOfDay, string> = {
  morning: 'linear-gradient(160deg, #dbe8ff 0%, #fbe7c8 100%)',
  noon: 'radial-gradient(circle at 50% 40%, #ffffff 0%, #d8ecff 70%)',
  golden: 'linear-gradient(170deg, #ffd27a 0%, #e57a3b 100%)',
  evening: 'linear-gradient(180deg, #2f3d7a 0%, #c2704a 100%)',
  night: 'radial-gradient(circle at 70% 30%, #e9e4c9 0 9%, #1a2147 11% 100%)',
}

const MOOD_SWATCH: Record<LightMood, string> = {
  warm: 'radial-gradient(circle at 40% 35%, #fff3df 0%, #f5b46a 100%)',
  neutral: 'radial-gradient(circle at 40% 35%, #ffffff 0%, #e6e2da 100%)',
  cool: 'radial-gradient(circle at 40% 35%, #f4f9ff 0%, #9cc2f2 100%)',
}

function WeatherGlyph({ kind }: { kind: Weather }) {
  const common = { width: 18, height: 18, viewBox: '0 0 18 18', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' as const }
  if (kind === 'clear') {
    return (
      <svg {...common} aria-hidden="true">
        <circle cx="9" cy="9" r="3.2" />
        <path d="M9 1.8v1.8M9 14.4v1.8M1.8 9h1.8M14.4 9h1.8M3.9 3.9l1.3 1.3M12.8 12.8l1.3 1.3M3.9 14.1l1.3-1.3M12.8 5.2l1.3-1.3" />
      </svg>
    )
  }
  const cloud = <path d="M5.2 12.2h7.6a2.9 2.9 0 0 0 .2-5.8 4 4 0 0 0-7.6 1A2.4 2.4 0 0 0 5.2 12.2Z" />
  if (kind === 'overcast') return <svg {...common} aria-hidden="true">{cloud}</svg>
  if (kind === 'rain') {
    return (
      <svg {...common} aria-hidden="true">
        <g transform="translate(0 -2)">{cloud}</g>
        <path d="M6.5 13.2l-0.8 2M9.5 13.2l-0.8 2M12.5 13.2l-0.8 2" />
      </svg>
    )
  }
  return (
    <svg {...common} aria-hidden="true">
      <g transform="translate(0 -2)">{cloud}</g>
      <circle cx="6.2" cy="14.4" r="0.5" fill="currentColor" />
      <circle cx="9" cy="15.6" r="0.5" fill="currentColor" />
      <circle cx="11.8" cy="14.4" r="0.5" fill="currentColor" />
    </svg>
  )
}

const WEATHER_BG: Record<Weather, string> = {
  clear: '#fff4d9',
  overcast: '#e4e6ea',
  rain: '#d5dde6',
  snow: '#f3f7fd',
}
const WEATHER_INK: Record<Weather, string> = {
  clear: '#c27a1f',
  overcast: '#6c727b',
  rain: '#4f6a85',
  snow: '#7a95b8',
}

function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
  label,
  swatch,
  disabled,
}: {
  legend: string
  options: T[]
  value: T
  onChange: (value: T) => void
  label: (value: T) => string
  swatch: (value: T) => ReactNode
  disabled?: boolean
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const onKey = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next])
    refs.current[next]?.focus()
  }
  return (
    <fieldset className="fs-light__group">
      <legend className="fs-light__legend">{legend}</legend>
      <div className="fs-light__seg" role="radiogroup" aria-label={legend}>
        {options.map((option, i) => (
          <button
            key={option}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={option === value}
            tabIndex={option === value ? 0 : -1}
            className="fs-light__opt"
            disabled={disabled}
            onClick={() => onChange(option)}
            onKeyDown={(event) => onKey(event, i)}
          >
            {swatch(option)}
            <span>{label(option)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function LightingControls({
  value,
  onChange,
  disabled,
}: {
  value: Lighting
  onChange: (next: Lighting) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="fs-light">
      <style href="fs-light" precedence="medium">
        {CSS}
      </style>
      <Segmented
        legend={t('furnish.light.time')}
        options={TIMES}
        value={value.timeOfDay}
        disabled={disabled}
        onChange={(timeOfDay) => onChange({ ...value, timeOfDay })}
        label={(v) => t(`furnish.light.times.${v}`)}
        swatch={(v) => <span className="fs-light__sw" style={{ background: TIME_SWATCH[v] }} aria-hidden="true" />}
      />
      <Segmented
        legend={t('furnish.light.weather')}
        options={WEATHERS}
        value={value.weather}
        disabled={disabled}
        onChange={(weather) => onChange({ ...value, weather })}
        label={(v) => t(`furnish.light.weathers.${v}`)}
        swatch={(v) => (
          <span className="fs-light__sw" style={{ background: WEATHER_BG[v], color: WEATHER_INK[v] }} aria-hidden="true">
            <WeatherGlyph kind={v} />
          </span>
        )}
      />
      <Segmented
        legend={t('furnish.light.mood')}
        options={MOODS}
        value={value.mood}
        disabled={disabled}
        onChange={(mood) => onChange({ ...value, mood })}
        label={(v) => t(`furnish.light.moods.${v}`)}
        swatch={(v) => <span className="fs-light__sw" style={{ background: MOOD_SWATCH[v] }} aria-hidden="true" />}
      />
    </div>
  )
}

/** "Golden hour · Rain · Warm" for a result's meta line. */
export function useLightingLabel() {
  const { t } = useTranslation()
  return (lighting: Lighting | undefined | null) =>
    lighting
      ? [
          t(`furnish.light.times.${lighting.timeOfDay}`),
          t(`furnish.light.weathers.${lighting.weather}`),
          t(`furnish.light.moods.${lighting.mood}`),
        ].join(' · ')
      : ''
}
