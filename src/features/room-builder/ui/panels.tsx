import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { WALL_FINISHES } from '@/three/materials/wallFinishes'

import { footprint, polygonArea, polygonPerimeter } from '../geometry'
import { FIXTURE_GROUPS, FIXTURE_TYPES } from '../fixtures'
import { metres, squareMetres, useMoneyFormat } from '../format'
import { CEILING_PAINTS, FLOORS, WALL_PAINTS } from '../catalog'
import { useBuilder } from '../store'
import type { FixtureKind, RoomShape, WallFinishKey } from '../types'
import { Cta, MOD_KEY, Panel, Pill, Readout, Segmented, Stepper } from './chrome'
import { EnvironmentPanel } from './EnvironmentPanel'

/**
 * The left rail: room dimensions, openings, light, and the keyboard card.
 * Each one is a double-bezel panel; none of them is a card in a row of three.
 */

const CSS = `
.rb-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s2) var(--s5);
  padding-top: var(--s3);
  border-top: 1px solid var(--hairline);
}
.rb-fixgrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--s2);
}
.rb-fix {
  display: grid;
  gap: var(--s2);
  min-height: 92px;
  align-content: start;
  padding: var(--s3);
  border: 1px solid var(--bezel-ring);
  border-radius: var(--radius-xl);
  background: var(--bg-sunken);
  color: var(--text);
  text-align: left;
  cursor: grab;
  transition: transform var(--d-fast) var(--ease), border-color var(--d-fast) var(--ease),
    background-color var(--d-fast) var(--ease);
}
.rb-fix:hover { border-color: var(--border-strong); background: var(--bg-raised); }
.rb-fix:active { transform: scale(0.98); cursor: grabbing; }
.rb-fix__name { font-size: var(--step--1); color: var(--text-strong); line-height: 1.25; }
.rb-fix__icon { color: var(--text-muted); display: inline-flex; }
.rb-fixsection { display: grid; gap: var(--s2); }
.rb-fixsection + .rb-fixsection { margin-top: var(--s3); }
.rb-fixsection__title {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.rb-finishgroup { display: grid; gap: 6px; }
.rb-finishgroup + .rb-finishgroup { margin-top: 6px; }
.rb-finishgroup__k { font-size: 11px; color: var(--text-muted); }
.rb-swatch--finish .rb-swatch__dot { background-size: cover !important; }
.rb-wallacts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s2); }
.rb-fix__size {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.rb-keys { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.rb-keys li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s3);
  min-height: 32px;
  font-size: 12px;
  color: var(--text-muted);
}
.rb-keys li + li { border-top: 1px solid var(--hairline); }
.rb-keys__combo { display: inline-flex; gap: 3px; flex: 0 0 auto; }
.rb-kbd {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: var(--radius-sm);
  background: var(--bg-raised);
  box-shadow: inset 0 0 0 1px var(--bezel-ring), 0 1px 0 var(--bezel-ring);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1;
  color: var(--text-strong);
}
.rb-fix:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
/* Free colour: a rainbow chip with the native picker laid invisibly over it. */
.rb-swatch--well { position: relative; display: inline-block; overflow: hidden; }
.rb-swatch--well input {
  position: absolute; inset: 0; width: 100%; height: 100%;
  opacity: 0; cursor: pointer; border: 0; padding: 0;
}
.rb-swatch--well:focus-within { outline: 2px solid var(--focus); outline-offset: 2px; }
.rb-swatch__dot--well {
  background: conic-gradient(#e2574c, #e9b44c, #7fb069, #4aa3a2, #5b7fd1, #a56cc1, #e2574c);
}
/* Floor chips hint at the lay, not just the colour. */
.rb-floor { background-blend-mode: multiply; }
.rb-floor--oak, .rb-floor--ash, .rb-floor--walnut {
  background-image: repeating-linear-gradient(0deg, rgba(0,0,0,0) 0 5px, rgba(0,0,0,.18) 5px 6px) !important;
}
.rb-floor--herringbone {
  background-image:
    repeating-linear-gradient(45deg, rgba(0,0,0,0) 0 4px, rgba(0,0,0,.2) 4px 5px),
    repeating-linear-gradient(-45deg, rgba(0,0,0,0) 0 4px, rgba(0,0,0,.12) 4px 5px) !important;
}
.rb-floor--tile {
  background-image:
    repeating-linear-gradient(0deg, rgba(0,0,0,0) 0 9px, rgba(0,0,0,.22) 9px 10px),
    repeating-linear-gradient(90deg, rgba(0,0,0,0) 0 9px, rgba(0,0,0,.22) 9px 10px) !important;
}
.rb-floor--carpet {
  background-image: radial-gradient(rgba(0,0,0,.16) 0.6px, rgba(0,0,0,0) 0.8px) !important;
  background-size: 3px 3px !important;
}
`

export function PanelStyles() {
  return (
    <style href="fs-builder-panels" precedence="medium">
      {CSS}
    </style>
  )
}

/* ------------------------------------------------------------------- room */

export function RoomPanel() {
  const { t } = useTranslation()
  const room = useBuilder((s) => s.scene.room)
  const setRoom = useBuilder((s) => s.setRoom)
  const applyPreset = useBuilder((s) => s.applyPreset)
  const addPartition = useBuilder((s) => s.addPartition)
  const snapshot = useBuilder((s) => s.snapshot)

  const metrics = useMemo(() => {
    const poly = footprint(room)
    return { area: polygonArea(poly), perimeter: polygonPerimeter(poly), walls: poly.length }
  }, [room])

  const shapes: Array<{ value: Exclude<RoomShape, 'custom'>; label: string }> = [
    { value: 'rect', label: t('builder.room.shapes.rect') },
    { value: 'l', label: t('builder.room.shapes.l') },
    { value: 'studio', label: t('builder.room.shapes.studio') },
  ]
  const custom = room.shape === 'custom'
  const maxSide = custom ? 24 : 12

  return (
    <>
    <Panel
      eyebrow={t('builder.room.shape')}
      title={t('builder.room.title')}
      action={custom ? <Pill tone="quiet">{t('builder.room.shapes.custom')}</Pill> : undefined}
    >
      <Segmented
        block
        label={t('builder.room.shape')}
        options={shapes}
        // A drawn room matches no preset; picking one starts over from it.
        value={custom ? ('' as Exclude<RoomShape, 'custom'>) : room.shape as Exclude<RoomShape, 'custom'>}
        onChange={applyPreset}
      />

      <Stepper
        label={t('builder.room.width')}
        unit="m"
        value={room.width}
        min={2}
        max={maxSide}
        decimals={2}
        onBegin={snapshot}
        onChange={(value) => setRoom({ width: value }, false)}
      />
      <Stepper
        label={t('builder.room.depth')}
        unit="m"
        value={room.depth}
        min={2}
        max={maxSide}
        decimals={2}
        onBegin={snapshot}
        onChange={(value) => setRoom({ depth: value }, false)}
      />
      <Stepper
        label={t('builder.room.height')}
        unit="m"
        step={0.05}
        value={room.height}
        min={2.2}
        max={4.2}
        onBegin={snapshot}
        onChange={(value) => setRoom({ height: value }, false)}
      />

      {room.shape === 'l' && (
        <>
          <Stepper
            label={t('builder.room.notchW')}
            unit="m"
            value={room.notchW}
            decimals={2}
            min={0.6}
            max={Math.max(0.6, room.width - 1.2)}
            onBegin={snapshot}
            onChange={(value) => setRoom({ notchW: value }, false)}
          />
          <Stepper
            label={t('builder.room.notchD')}
            unit="m"
            value={room.notchD}
            decimals={2}
            min={0.6}
            max={Math.max(0.6, room.depth - 1.2)}
            onBegin={snapshot}
            onChange={(value) => setRoom({ notchD: value }, false)}
          />
        </>
      )}

      <div className="rb-metrics">
        <Readout label={t('builder.room.area')} value={`${squareMetres(metrics.area)} m²`} />
        <Readout
          label={t('builder.room.perimeter')}
          value={`${metres(metrics.perimeter)} m`}
        />
        <Readout label={t('builder.room.wallCount')} value={String(metrics.walls)} />
        <Readout label="H" value={`${metres(room.height)} m`} />
      </div>

      <Cta quiet block onClick={() => addPartition()} icon={<PartitionIcon />}>
        {t('builder.room.addPartition')}
      </Cta>
      <p className="rb-hint">{t('builder.room.wallsHint')}</p>
    </Panel>
    <SurfacePanel />
    </>
  )
}

function PartitionIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="1.2" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 2v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/* --------------------------------------------------------------- surfaces */

/**
 * A row of colour chips plus a free colour well. The well is a native colour
 * input: every platform already has a good picker, and it hands back a hex.
 */
export function PaintRow({
  label,
  value,
  paints,
  onPick,
  onBegin,
  custom = true,
}: {
  label: string
  value: string
  paints: Array<{ id: string; hex: string }>
  onPick: (hex: string) => void
  /** Called once as a colour-well drag starts, so it is one undo step. */
  onBegin?: () => void
  custom?: boolean
}) {
  const { t } = useTranslation()
  const current = value.toLowerCase()
  return (
    <div className="rb-row">
      <span className="rb-row__label">
        <span>{label}</span>
        <span>{current.toUpperCase()}</span>
      </span>
      <div className="rb-swatches">
        {paints.map((paint) => (
          <button
            key={paint.id}
            type="button"
            className="rb-swatch"
            aria-pressed={paint.hex === current}
            aria-label={`${label} ${paint.hex}`}
            title={paint.hex}
            onClick={() => onPick(paint.hex)}
          >
            <span className="rb-swatch__dot" style={{ background: paint.hex }} />
          </button>
        ))}
        {custom && (
          <label className="rb-swatch rb-swatch--well" title={t('builder.room.customColor')}>
            <span className="rb-swatch__dot rb-swatch__dot--well" />
            <input
              type="color"
              value={current}
              aria-label={`${label} — ${t('builder.room.customColor')}`}
              onPointerDown={onBegin}
              onChange={(event) => onPick(event.target.value.toLowerCase())}
            />
          </label>
        )}
      </div>
    </div>
  )
}

const FINISH_GROUPS = ['paint', 'wallpaper', 'tile', 'natural'] as const

/**
 * Wall finishes as chips, grouped: paint, wallpapers, tile, natural. A
 * finish that takes colour is tinted by the paint row below it.
 */
export function FinishRow({
  label,
  value,
  onPick,
}: {
  label: string
  value: string
  onPick: (key: WallFinishKey) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="rb-row">
      <span className="rb-row__label">
        <span>{label}</span>
        <span>{t(`builder.finishes.${value}`, { defaultValue: value })}</span>
      </span>
      {FINISH_GROUPS.map((group) => {
        const list = WALL_FINISHES.filter((f) => f.group === group)
        if (!list.length) return null
        return (
          <div key={group} className="rb-finishgroup">
            <span className="rb-finishgroup__k">{t(`builder.finishes.groups.${group}`)}</span>
            <div className="rb-swatches">
              {list.map((finish) => (
                <button
                  key={finish.id}
                  type="button"
                  className="rb-swatch rb-swatch--finish"
                  aria-pressed={finish.id === value}
                  aria-label={t(`builder.finishes.${finish.id}`, { defaultValue: finish.label })}
                  title={`${t(`builder.finishes.${finish.id}`, { defaultValue: finish.label })} · ${finish.scale}`}
                  onClick={() => onPick(finish.id)}
                >
                  <span className="rb-swatch__dot" style={{ background: finish.swatch }} />
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function SurfacePanel() {
  const { t } = useTranslation()
  const surfaces = useBuilder((s) => s.scene.surfaces)
  const setWallPaint = useBuilder((s) => s.setWallPaint)
  const setWallFinish = useBuilder((s) => s.setWallFinish)
  const setFloor = useBuilder((s) => s.setFloor)
  const setCeilingPaint = useBuilder((s) => s.setCeilingPaint)
  const finish = surfaces.wallFinish ?? 'paint'
  const tintable = WALL_FINISHES.find((f) => f.id === finish)?.tintable ?? true

  return (
    <Panel eyebrow={t('builder.room.surfaces')} title={t('builder.room.surfaces')}>
      <FinishRow label={t('builder.room.wallFinish')} value={finish} onPick={setWallFinish} />
      {tintable && (
        <PaintRow
          label={finish === 'paint' ? t('builder.room.wallPaint') : t('builder.room.wallColour')}
          value={surfaces.wall}
          paints={WALL_PAINTS}
          onPick={setWallPaint}
        />
      )}
      <div className="rb-row">
        <span className="rb-row__label">
          <span>{t('builder.room.floor')}</span>
          <span>{t(`builder.room.floors.${surfaces.floor}`)}</span>
        </span>
        <div className="rb-swatches">
          {FLOORS.map((floor) => (
            <button
              key={floor.id}
              type="button"
              className="rb-swatch"
              aria-pressed={floor.id === surfaces.floor}
              aria-label={t(`builder.room.floors.${floor.id}`)}
              title={t(`builder.room.floors.${floor.id}`)}
              onClick={() => setFloor(floor.id)}
            >
              <span className={`rb-swatch__dot rb-floor rb-floor--${floor.id}`} style={{ background: floor.hex }} />
            </button>
          ))}
        </div>
      </div>
      <PaintRow
        label={t('builder.room.ceiling')}
        value={surfaces.ceiling}
        paints={CEILING_PAINTS}
        onPick={setCeilingPaint}
        custom={false}
      />
    </Panel>
  )
}

/* --------------------------------------------------------------- fixtures */

/** Line icons per fixture kind, so a long list scans by shape. */
export function FixtureIcon({ kind }: { kind: FixtureKind }) {
  const p = { stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' }
  const body = (() => {
    switch (kind) {
      case 'window':
        return (<><rect x="4" y="3" width="16" height="17" rx="1" {...p} /><path d="M12 3v17M4 10h16M3 20h18" {...p} /></>)
      case 'door':
        return (<><path d="M5 21V3h14v18M3 21h18" {...p} /><circle cx="15.5" cy="12.5" r="0.9" fill="currentColor" /></>)
      case 'opening':
        return (<path d="M4 21V9a8 8 0 0 1 16 0v12M2 21h20" {...p} />)
      case 'radiator':
        return (<><path d="M5 6v12M9 6v12M13 6v12M17 6v12" {...p} /><path d="M3.5 9h17M3.5 15h17" {...p} /></>)
      case 'towelRail':
        return (<><path d="M7 3v18M17 3v18M7 7h10M7 11h10M7 15h10M7 19h10" {...p} /></>)
      case 'airCon':
        return (<><rect x="3" y="6" width="18" height="7" rx="2" {...p} /><path d="M6 16c1 1 1 2 0 3M12 16c1 1 1 2 0 3M18 16c1 1 1 2 0 3" {...p} /></>)
      case 'socket':
        return (<><rect x="5" y="5" width="14" height="14" rx="3" {...p} /><circle cx="12" cy="12" r="3.6" {...p} /><circle cx="10.6" cy="12" r="0.7" fill="currentColor" /><circle cx="13.4" cy="12" r="0.7" fill="currentColor" /></>)
      case 'switch':
        return (<><rect x="5" y="5" width="14" height="14" rx="3" {...p} /><rect x="9.5" y="8" width="5" height="8" rx="1" {...p} /></>)
      case 'thermostat':
        return (<><rect x="6" y="5" width="12" height="14" rx="2" {...p} /><path d="M9 10h6M9 13h3" {...p} /></>)
      case 'sconce':
        return (<><path d="M5 9v6M5 12h5" {...p} /><circle cx="14" cy="12" r="4" {...p} /><path d="M19.5 7.5l1.5-1.5M19.5 16.5l1.5 1.5M20.5 12h2" {...p} /></>)
      case 'mirror':
        return (<><ellipse cx="12" cy="12" rx="7" ry="8.5" {...p} /><path d="M9 9l3-3M9.5 12.5l5-5" {...p} /></>)
      case 'art':
        return (<><rect x="4" y="4" width="16" height="16" rx="1" {...p} /><path d="M6.5 17l4-5 3 3.5 2-2 2 3.5" {...p} /><circle cx="15" cy="8.5" r="1.3" {...p} /></>)
      case 'tv':
        return (<><rect x="2.5" y="5" width="19" height="12" rx="1" {...p} /><path d="M9 20h6" {...p} /></>)
    }
  })()
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      {body}
    </svg>
  )
}

export function FixturePanel() {
  const { t } = useTranslation()
  const fmt = useMoneyFormat()
  const addFixture = useBuilder((s) => s.addFixture)

  return (
    <Panel eyebrow={t('builder.fixtures.title')} title={t('builder.fixtures.title')}>
      {FIXTURE_GROUPS.map(({ group, kinds }) => (
        <div key={group} className="rb-fixsection">
          <h4 className="rb-fixsection__title">{t(`builder.fixtures.groups.${group}`)}</h4>
          <div className="rb-fixgrid">
            {kinds.flatMap((kind) =>
              Object.entries(FIXTURE_TYPES[kind].variants).map(([variant, size]) => (
                <button
                  key={`${kind}:${variant}`}
                  type="button"
                  className="rb-fix"
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData('application/x-framespace-fixture', `${kind}:${variant}`)
                    event.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => addFixture(kind, undefined, variant)}
                >
                  <span className="rb-fix__icon">
                    <FixtureIcon kind={kind} />
                  </span>
                  <span className="rb-fix__name">{t(`builder.fixtures.variants.${kind}.${variant}`)}</span>
                  <span className="rb-fix__size">
                    {size.w < 0.2 ? `${Math.round(size.w * 100)} × ${Math.round(size.h * 100)} cm` : `${metres(size.w)} × ${metres(size.h)} m`}
                    {' · '}
                    {fmt.short(size.price)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ))}
      <p className="rb-hint">{t('builder.fixtures.hint')}</p>
    </Panel>
  )
}

/* ------------------------------------------------------------------ light */


/** Light is now the full environment panel (time, orientation, weather, mood, lamps). */
export function LightPanel() {
  return <EnvironmentPanel />
}

/* ------------------------------------------------------------------- keys */

export function KeysPanel() {
  const { t } = useTranslation()
  const tier = useBuilder((s) => s.quality)

  const rows: Array<{ key: string; combo: string[] }> = [
    { key: 'delete', combo: ['Del'] },
    { key: 'nudge', combo: ['←', '↑', '→', '↓'] },
    { key: 'nudgeFar', combo: ['⇧', '←↑→↓'] },
    { key: 'rotate', combo: ['R'] },
    { key: 'duplicate', combo: [MOD_KEY, 'D'] },
    { key: 'undo', combo: [MOD_KEY, 'Z'] },
    { key: 'redo', combo: [MOD_KEY, '⇧', 'Z'] },
    { key: 'deselect', combo: ['Esc'] },
  ]

  return (
    <Panel
      eyebrow={t('builder.keys.title')}
      action={tier === 'low' ? <Pill tone="warn">{t('builder.quality.low')}</Pill> : undefined}
    >
      <ul className="rb-keys">
        {rows.map((row) => (
          <li key={row.key}>
            <span>{t(`builder.shortcuts.${row.key}`)}</span>
            <span className="rb-keys__combo">
              {row.combo.map((k) => (
                <kbd className="rb-kbd" key={k}>
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {tier === 'low' && <p className="rb-hint">{t('builder.quality.hint')}</p>}
    </Panel>
  )
}
