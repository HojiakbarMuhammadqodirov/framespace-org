import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  COMPASS,
  HOUR_MAX,
  HOUR_MIN,
  MOODS,
  WEATHERS,
  compassBearing,
  compassPoint,
  formatHour,
  normDeg,
  sunAt,
  trueBearing,
  type CompassPoint,
  type LightMood,
  type Weather,
} from '../environment'
import { wallAzimuth } from '../geometry'
import { useBuilder } from '../store'
import { Panel, Segmented } from './chrome'

/**
 * Light & weather: time of day, which way the windows face, weather, the
 * colour of the light and the interior lamps. Saved with the scene and sent
 * with "Generate design", so the images are lit like the room on screen.
 *
 * A slider drag is one undo step: the scene is snapshotted when the pointer
 * (or a key) goes down, and the drag itself writes without recording.
 */

const CSS = `
.rb-env { display: grid; gap: var(--s5); }
.rb-env__row { display: grid; gap: var(--s2); }
.rb-env__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s3);
}
.rb-env__label {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: var(--tracking-mono, 0.08em);
  text-transform: uppercase;
  color: var(--text-muted);
}
.rb-env__value {
  font-family: var(--font-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--text-strong);
}
.rb-env__range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 28px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.rb-env__range:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; border-radius: var(--radius-full); }
.rb-env__range::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--rb-track, var(--bezel-shell));
  box-shadow: inset 0 0 0 1px var(--bezel-ring);
}
.rb-env__range::-moz-range-track {
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--rb-track, var(--bezel-shell));
  box-shadow: inset 0 0 0 1px var(--bezel-ring);
}
.rb-env__range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 20px;
  height: 20px;
  margin-top: -7px;
  border-radius: 50%;
  background: var(--bg-raised);
  border: 1px solid var(--bezel-ring);
  box-shadow: var(--shadow-ambient), var(--inset-hi);
}
.rb-env__range::-moz-range-thumb {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-raised);
  border: 1px solid var(--bezel-ring);
  box-shadow: var(--shadow-ambient);
}
.rb-env__range:disabled { opacity: 0.4; cursor: default; }
.rb-env__ticks {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
  padding-inline: 4px;
}
.rb-env__sky {
  --rb-track: linear-gradient(90deg, #4f5f86 0%, #e8b48c 7%, #cfe0f0 22%, #dbe8f5 50%, #f2c79e 82%, #c77b5a 90%, #2b3552 100%);
}
.rb-env__compass {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  align-items: center;
  gap: var(--s4);
}
.rb-dial {
  position: relative;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  background: var(--bg-sunken);
  box-shadow: inset 0 0 0 1px var(--bezel-ring), var(--inset-hi);
}
.rb-dial__pt {
  position: absolute;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 9px;
  cursor: pointer;
  transition: background-color var(--d-fast) var(--ease), color var(--d-fast) var(--ease);
}
.rb-dial__pt:hover { color: var(--text-strong); }
.rb-dial__pt[aria-pressed='true'] { background: var(--text-strong); color: var(--bg); }
.rb-dial__pt:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
.rb-dial__sun {
  position: absolute;
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border-radius: 50%;
  background: #f0a24f;
  box-shadow: 0 0 0 3px color-mix(in srgb, #f0a24f 25%, transparent);
  pointer-events: none;
  transition: left var(--d-base) var(--ease), top var(--d-base) var(--ease), opacity var(--d-base) var(--ease);
}
.rb-dial__room {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 30px;
  height: 24px;
  margin: -12px 0 0 -15px;
  border: 1px solid var(--text-muted);
  border-radius: 3px;
  pointer-events: none;
  transition: transform var(--d-base) var(--ease);
}
.rb-dial__room::before {
  content: '';
  position: absolute;
  left: 50%;
  top: -2px;
  width: 12px;
  height: 3px;
  margin-left: -6px;
  background: var(--accent);
  border-radius: 2px;
}
.rb-env__note { margin: 0; font-size: 12px; line-height: 1.45; color: var(--text-muted); }
.rb-env__lamps { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: var(--s3); }
.rb-switch {
  position: relative;
  width: 44px;
  height: 26px;
  border: 0;
  border-radius: var(--radius-full);
  background: var(--bezel-shell);
  box-shadow: inset 0 0 0 1px var(--bezel-ring);
  cursor: pointer;
  transition: background-color var(--d-fast) var(--ease);
}
.rb-switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--bg-raised);
  box-shadow: var(--shadow-ambient);
  transition: transform var(--d-fast) var(--ease);
}
.rb-switch[aria-checked='true'] { background: var(--accent); }
.rb-switch[aria-checked='true']::after { transform: translateX(18px); }
.rb-switch:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
  .rb-dial__sun, .rb-dial__room, .rb-switch, .rb-switch::after { transition: none; }
}
`

/** Point on the dial for a compass bearing, as % of the dial. North is up. */
function onDial(bearing: number, r: number): { left: string; top: string } {
  const a = (bearing * Math.PI) / 180
  return { left: `${50 + Math.sin(a) * r}%`, top: `${50 - Math.cos(a) * r}%` }
}

export function EnvironmentPanel() {
  const { t } = useTranslation()
  const env = useBuilder((s) => s.scene.environment)
  const fixtures = useBuilder((s) => s.scene.fixtures)
  const room = useBuilder((s) => s.scene.room)
  const walls = useBuilder((s) => s.walls)
  const setEnvironment = useBuilder((s) => s.setEnvironment)
  const snapshot = useBuilder((s) => s.snapshot)

  // The wall the "windows face" control turns: the first window's, else north.
  const mainWall = useMemo(() => {
    const list = walls()
    const win = fixtures.find((f) => f.kind === 'window')
    return list.find((w) => w.id === win?.wall) ?? list.find((w) => w.id === 'north') ?? list[0]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walls, fixtures, room])
  const hasWindow = fixtures.some((f) => f.kind === 'window')
  const localAz = mainWall ? wallAzimuth(mainWall) : 0
  const faces = compassPoint(trueBearing(localAz, env))
  const sun = sunAt(env.hour)
  const sunUp = sun.elevation > 0

  const setFacing = (point: CompassPoint) =>
    setEnvironment({ orientation: normDeg(compassBearing(point) - localAz) })

  const grab = () => snapshot()

  return (
    <Panel eyebrow={t('builder.env.eyebrow')} title={t('builder.env.title')}>
      <style href="fs-builder-env" precedence="medium">
        {CSS}
      </style>
      <div className="rb-env">
        <div className="rb-env__row">
          <div className="rb-env__head">
            <label className="rb-env__label" htmlFor="rb-env-hour">
              {t('builder.env.time')}
            </label>
            <span className="rb-env__value" aria-live="polite">
              {formatHour(env.hour)} ·{' '}
              {sunUp
                ? t('builder.env.sunAt', {
                    dir: t(`builder.env.compass.${compassPoint(sun.azimuth)}`),
                    deg: Math.round(sun.elevation),
                  })
                : t('builder.env.sunDown')}
            </span>
          </div>
          <input
            id="rb-env-hour"
            className="rb-env__range rb-env__sky"
            type="range"
            min={HOUR_MIN}
            max={HOUR_MAX}
            step={0.25}
            value={env.hour}
            aria-valuetext={formatHour(env.hour)}
            onPointerDown={grab}
            onKeyDown={grab}
            onChange={(e) => setEnvironment({ hour: Number(e.target.value) }, false)}
          />
          <div className="rb-env__ticks" aria-hidden="true">
            {[6, 9, 12, 15, 18, 21].map((h) => (
              <span key={h}>{String(h).padStart(2, '0')}</span>
            ))}
          </div>
        </div>

        <div className="rb-env__row">
          <span className="rb-env__label">
            {hasWindow ? t('builder.env.windowsFace') : t('builder.env.northWallFaces')}
          </span>
          <div className="rb-env__compass">
            <div className="rb-dial" role="group" aria-label={t('builder.env.windowsFace')}>
              {/* The room, turned to its orientation; the accent tick is the window wall. */}
              <span
                className="rb-dial__room"
                style={{ transform: `rotate(${trueBearing(localAz, env)}deg)` }}
                aria-hidden="true"
              />
              <span
                className="rb-dial__sun"
                style={{ ...onDial(sun.azimuth, 30), opacity: sunUp ? 1 : 0.2 }}
                aria-hidden="true"
              />
              {COMPASS.map((point) => (
                <button
                  key={point}
                  type="button"
                  className="rb-dial__pt"
                  style={onDial(compassBearing(point), 40)}
                  aria-pressed={point === faces}
                  aria-label={t(`builder.env.compass.${point}`)}
                  title={t(`builder.env.compass.${point}`)}
                  onClick={() => setFacing(point)}
                >
                  {t(`builder.env.compassShort.${point}`)}
                </button>
              ))}
            </div>
            <p className="rb-env__note">
              {t('builder.env.facingNote', { dir: t(`builder.env.compass.${faces}`).toLowerCase() })}
            </p>
          </div>
        </div>

        <div className="rb-env__row">
          <span className="rb-env__label">{t('builder.env.weather')}</span>
          <Segmented<Weather>
            block
            label={t('builder.env.weather')}
            value={env.weather}
            onChange={(weather) => setEnvironment({ weather })}
            options={WEATHERS.map((w) => ({ value: w, label: t(`builder.env.weathers.${w}`) }))}
          />
        </div>

        <div className="rb-env__row">
          <span className="rb-env__label">{t('builder.env.mood')}</span>
          <Segmented<LightMood>
            block
            label={t('builder.env.mood')}
            value={env.mood}
            onChange={(mood) => setEnvironment({ mood })}
            options={MOODS.map((m) => ({ value: m, label: t(`builder.env.moods.${m}`) }))}
          />
        </div>

        <div className="rb-env__row">
          <div className="rb-env__head">
            <label className="rb-env__label" htmlFor="rb-env-lamps">
              {t('builder.env.lamps')}
            </label>
            <span className="rb-env__value">
              {env.lamps > 0 ? `${Math.round(env.lamps * 100)}%` : t('builder.env.off')}
            </span>
          </div>
          <div className="rb-env__lamps">
            <button
              type="button"
              role="switch"
              className="rb-switch"
              aria-checked={env.lamps > 0}
              aria-label={t('builder.env.lampsSwitch')}
              onClick={() => setEnvironment({ lamps: env.lamps > 0 ? 0 : 0.8 })}
            />
            <input
              id="rb-env-lamps"
              className="rb-env__range"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={env.lamps}
              aria-valuetext={`${Math.round(env.lamps * 100)}%`}
              onPointerDown={grab}
              onKeyDown={grab}
              onChange={(e) => setEnvironment({ lamps: Number(e.target.value) }, false)}
            />
          </div>
        </div>
      </div>
    </Panel>
  )
}
