import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { STYLES } from '@/lib/styles.js'
import { cacheRecord, getRecord, newProjectId, persistRecord } from '@/features/capture/store'
import { ROOM_TYPES, type CaptureRecord, type RoomTypeId } from '@/features/capture/types'
import { useEntitlement } from '@/features/paywall/hooks'
import { LockedCard } from '@/features/paywall/Paywall'
import { handlePaywallError } from '@/features/paywall/errors'
import { RenderSceneError, renderScene } from '@/features/room-builder/api'
import { entryFor, sizeOf } from '@/features/room-builder/catalog'
import { localeOf, useMoneyFormat } from '@/features/room-builder/format'
import { fixtureDims } from '@/features/room-builder/fixtures'
import { buildWalls, findWall, footprint, wallPoint } from '@/features/room-builder/geometry'
import { useHouse, useHouses, type House, type HouseRender, type HouseRenderRoom } from '@/features/room-builder/house'
import { buildScenePayload, estimatedTotal } from '@/features/room-builder/payload'
import { HOUSE_ROOM_KINDS, type HouseRoomKind } from '@/features/room-builder/sample'
import { upgradeScene } from '@/features/room-builder/store'
import type { Scene } from '@/features/room-builder/types'
import { ChromeStyles, Cta, IconButton, Pill } from '@/features/room-builder/ui/chrome'
import { PageFallback } from '@/layouts/PageFallback'
import { readScene, writeScene, type StoredScene } from '@/store/roomScene'
import { useSession } from '@/store/session'

/**
 * `/app/house/:id` — Full house (Premium, `fullHouse`).
 *
 * Several builder rooms that belong to one home: a floor-plan overview you
 * click into (each room opens in the ordinary 3D builder, with a way back
 * here), and "Render whole house", which sends every furnished room to
 * `POST /api/render-scene` one after another in one shared style, saves each
 * as a project and shows the results together.
 *
 * `/app/house/new` mints a house with a living room, a bedroom and a kitchen.
 */

const CSS = `
.hs-page { display: grid; gap: var(--s6); padding-block: var(--s8) calc(var(--s16) + env(safe-area-inset-bottom)); }
.hs-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--s4); }
.hs-head__text { display: grid; gap: var(--s3); min-width: 0; }
.hs-title {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font-family: var(--font-display);
  font-size: var(--step-3);
  font-weight: 500;
  letter-spacing: -0.015em;
  color: var(--text-strong);
  width: 100%;
  max-width: 22ch;
}
.hs-title:focus-visible { outline: 2px solid var(--focus); outline-offset: 4px; border-radius: var(--radius-sm); }
.hs-lead { margin: 0; color: var(--text-muted); max-width: 60ch; }
.hs-tools { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s2); }
.hs-select {
  min-height: 44px;
  padding: 0 var(--s4);
  border: 1px solid var(--bezel-ring);
  border-radius: var(--radius-full);
  background: var(--bg-raised);
  color: var(--text-strong);
  font: inherit;
  font-size: var(--step--1);
}
.hs-tray {
  background: var(--bezel-shell);
  border: 1px solid var(--bezel-ring);
  border-radius: var(--radius-3xl);
  padding: var(--bezel-pad);
  box-shadow: var(--shadow-raised);
}
.hs-tray__core {
  border-radius: var(--radius-inner-3xl);
  background: var(--bg-sunken);
  box-shadow: var(--inset-hi), var(--inset-lo);
  padding: var(--s5);
}
.hs-plan { width: 100%; height: auto; display: block; max-height: 60vh; }
.hs-plan__room { cursor: pointer; }
.hs-plan__room:focus-visible { outline: none; }
.hs-plan__room:focus-visible .hs-plan__floor, .hs-plan__room:hover .hs-plan__floor { fill: var(--bg-raised); }
.hs-plan__floor { fill: color-mix(in srgb, var(--bg-raised) 70%, var(--bg-sunken)); stroke: var(--text-strong); stroke-width: 0.12; transition: fill var(--d-fast) var(--ease); }
.hs-plan__item { fill: color-mix(in srgb, var(--accent) 22%, transparent); stroke: var(--accent); stroke-width: 0.025; }
.hs-plan__win { stroke: #6f9ccf; stroke-width: 0.16; }
.hs-plan__door { stroke: var(--bg-sunken); stroke-width: 0.16; }
.hs-plan__name { font-family: var(--font-ui); font-size: 0.32px; fill: var(--text-strong); }
.hs-plan__meta { font-family: var(--font-mono); font-size: 0.22px; fill: var(--text-muted); }
.hs-rooms { display: grid; gap: var(--s2); margin: 0; padding: 0; list-style: none; }
.hs-room {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--s3);
  padding: var(--s3) var(--s3) var(--s3) var(--s4);
  border: 1px solid var(--bezel-ring);
  border-radius: var(--radius-2xl);
  background: var(--bg-raised);
}
.hs-room__name {
  width: 100%;
  min-height: 36px;
  border: 0;
  background: none;
  color: var(--text-strong);
  font: inherit;
  font-size: var(--step-0);
}
.hs-room__name:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; border-radius: var(--radius-sm); }
.hs-room__meta { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; color: var(--text-muted); text-transform: uppercase; }
.hs-room__tools { display: flex; align-items: center; gap: var(--s1); }
.hs-open {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 var(--s4);
  border-radius: var(--radius-full);
  background: var(--text-strong);
  color: var(--bg);
  font-size: var(--step--1);
  text-decoration: none;
}
.hs-open:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.hs-add { display: flex; flex-wrap: wrap; gap: var(--s2); }
.hs-chip {
  min-height: 40px;
  padding: 0 var(--s4);
  border: 1px dashed var(--border-strong, var(--bezel-ring));
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--step--1);
  cursor: pointer;
}
.hs-chip:hover { background: var(--bg-raised); }
.hs-chip:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.hs-section { display: grid; gap: var(--s4); }
.hs-section__title { margin: 0; font-family: var(--font-display); font-weight: 500; font-size: var(--step-1); color: var(--text-strong); }
.hs-progress { display: grid; gap: var(--s3); }
.hs-bar { height: 4px; border-radius: var(--radius-full); background: var(--bezel-shell); overflow: hidden; }
.hs-bar > span { display: block; height: 100%; background: var(--accent); transition: width var(--d-slow) var(--ease); }
.hs-steps { display: grid; gap: var(--s1); margin: 0; padding: 0; list-style: none; }
.hs-steps li { display: flex; justify-content: space-between; gap: var(--s3); font-size: var(--step--1); color: var(--text); }
.hs-steps__state { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); }
.hs-steps__state[data-state='done'] { color: var(--ok, #4f7a4f); }
.hs-steps__state[data-state='failed'] { color: var(--err); }
.hs-steps__state[data-state='running'] { color: var(--accent); }
.hs-result { display: grid; gap: var(--s5); }
.hs-result__room { display: grid; gap: var(--s3); }
.hs-result__head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--s3); }
.hs-result__name { margin: 0; font-size: var(--step-0); font-weight: 500; color: var(--text-strong); }
.hs-result__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--s2); }
.hs-result__grid img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--radius-xl); background: var(--bezel-shell); }
.hs-note { margin: 0; font-size: var(--step--1); color: var(--text-muted); }
.hs-gate { display: grid; gap: var(--s5); max-width: 560px; padding-block: var(--s12); }
@media (prefers-reduced-motion: reduce) { .hs-bar > span, .hs-plan__floor { transition: none; } }
`

/* ---------------------------------------------------------------- helpers */

function sceneOf(roomId: string): Scene | null {
  const raw = readScene(roomId)
  return raw ? upgradeScene(raw as unknown as Scene) : null
}

const ROOM_TYPE_OF: Partial<Record<HouseRoomKind, RoomTypeId>> = {
  living: 'living',
  bedroom: 'bedroom',
  kitchen: 'kitchen',
  bathroom: 'bathroom',
  office: 'office',
  kids: 'kids',
}

/* -------------------------------------------------------------- floor plan */

interface Laid {
  roomId: string
  label: string
  scene: Scene
  ox: number
  oz: number
}

/** Rooms side by side, wrapping into rows about as wide as the longest pair. */
function layOut(entries: Array<{ roomId: string; label: string; scene: Scene }>) {
  const GAP = 0.7
  const total = entries.reduce((s, e) => s + e.scene.room.width + GAP, 0)
  const rowMax = Math.max(8, Math.min(total, Math.sqrt(total) * 4.2))
  const laid: Laid[] = []
  let x = 0
  let z = 0
  let rowDepth = 0
  let width = 0
  for (const e of entries) {
    if (x > 0 && x + e.scene.room.width > rowMax) {
      x = 0
      z += rowDepth + GAP + 0.6
      rowDepth = 0
    }
    laid.push({ ...e, ox: x, oz: z })
    x += e.scene.room.width + GAP
    width = Math.max(width, x - GAP)
    rowDepth = Math.max(rowDepth, e.scene.room.depth)
  }
  return { laid, width, depth: z + rowDepth + 0.6 }
}

function FloorPlan({ house, onOpen }: { house: House; onOpen: (roomId: string) => void }) {
  const { t } = useTranslation()
  const entries = house.rooms
    .map((r) => {
      const scene = sceneOf(r.id)
      return scene ? { roomId: r.id, label: r.name || t(`builder.house.kinds.${r.kind}`), scene } : null
    })
    .filter((e): e is NonNullable<typeof e> => Boolean(e))
  const { laid, width, depth } = layOut(entries)
  if (!laid.length) return <p className="hs-note">{t('builder.house.empty')}</p>
  const pad = 0.4
  return (
    <svg
      className="hs-plan"
      viewBox={`${-pad} ${-pad} ${width + pad * 2} ${depth + pad * 2}`}
      role="group"
      aria-label={t('builder.house.planLabel')}
    >
      {laid.map(({ roomId, label, scene, ox, oz }) => {
        const poly = footprint(scene.room)
        const walls = buildWalls(scene.room)
        return (
          <g
            key={roomId}
            className="hs-plan__room"
            transform={`translate(${ox} ${oz})`}
            role="link"
            tabIndex={0}
            aria-label={t('builder.house.openRoom', { name: label })}
            onClick={() => onOpen(roomId)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpen(roomId)
              }
            }}
          >
            <polygon className="hs-plan__floor" points={poly.map((p) => `${p.x},${p.z}`).join(' ')} />
            {scene.items.map((item) => {
              const size = sizeOf(item)
              const deg = (-item.rotation * 180) / Math.PI
              return (
                <rect
                  key={item.id}
                  className="hs-plan__item"
                  x={-size.w / 2}
                  y={-size.d / 2}
                  width={size.w}
                  height={size.d}
                  rx={entryFor(item.catalogId).kind === 'rug' ? 0.02 : 0.05}
                  transform={`translate(${item.x} ${item.z}) rotate(${deg})`}
                />
              )
            })}
            {scene.fixtures
              .filter((f) => f.kind === 'window' || f.kind === 'door' || f.kind === 'opening')
              .map((f) => {
                const wall = findWall(walls, f.wall)
                if (!wall) return null
                const half = fixtureDims(f, scene.room.height, wall.length).w / 2
                const a = wallPoint(wall, f.t - half)
                const b = wallPoint(wall, f.t + half)
                return (
                  <line
                    key={f.id}
                    className={f.kind === 'window' ? 'hs-plan__win' : 'hs-plan__door'}
                    x1={a.x}
                    y1={a.z}
                    x2={b.x}
                    y2={b.z}
                  />
                )
              })}
            <text className="hs-plan__name" x={0.25} y={scene.room.depth + 0.42}>
              {label}
            </text>
            <text className="hs-plan__meta" x={scene.room.width - 0.05} y={scene.room.depth + 0.42} textAnchor="end">
              {`${scene.room.width.toFixed(1)}×${scene.room.depth.toFixed(1)} M · ${scene.items.length}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* -------------------------------------------------------------------- page */

type StepState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped'

export function HousePage() {
  const { id } = useParams<{ id?: string }>()
  const { allowed, ready } = useEntitlement('fullHouse')
  const house = useHouse(id)
  const { t } = useTranslation()

  if (!ready) return <PageFallback />
  if (!allowed) {
    return (
      <div className="fs-container hs-gate">
        <style href="fs-house" precedence="medium">
          {CSS}
        </style>
        <ChromeStyles />
        <Seo title={t('builder.house.seoTitle')} description={t('builder.house.lead')} path="/app/house" noindex />
        <Pill>{t('builder.house.eyebrow')}</Pill>
        <h1 className="hs-title">{t('builder.house.gateTitle')}</h1>
        <p className="hs-lead">{t('builder.house.lead')}</p>
        <LockedCard feature="fullHouse" />
      </div>
    )
  }
  if (!house) return <Navigate to="/app/house/new" replace />
  return <HouseEditor house={house} />
}

function HouseEditor({ house }: { house: House }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const fmt = useMoneyFormat()
  const actions = useHouses.getState()
  const [steps, setSteps] = useState<Record<string, StepState>>({})
  const [running, setRunning] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const open = (roomId: string) => navigate(`/app/room/${roomId}?house=${house.id}`)

  const scenes = useMemo(
    () => new Map(house.rooms.map((r) => [r.id, sceneOf(r.id)])),
    // Re-read whenever the house changes (a room was added) — and on every
    // visit, since the page remounts when you come back from a room.
    [house]
  )
  const total = house.rooms.reduce((sum, r) => {
    const scene = scenes.get(r.id)
    return sum + (scene ? estimatedTotal(scene) : 0)
  }, 0)

  async function renderHouse() {
    if (running) return
    const all = house.rooms.map((room) => ({ room, scene: scenes.get(room.id) ?? null }))
    const toSend = all.filter((e) => e.scene && e.scene.items.length > 0)
    if (!toSend.length) {
      setNote(t('builder.house.nothingToRender'))
      return
    }
    if (useSession.getState().generationsLeft() < toSend.length) {
      setNote(t('builder.house.fewCredits', { n: toSend.length, left: useSession.getState().generationsLeft() }))
    } else {
      setNote(null)
    }

    const controller = new AbortController()
    abortRef.current = controller
    setRunning(true)
    setSteps(Object.fromEntries(all.map((e) => [e.room.id, e.scene?.items.length ? 'waiting' : 'skipped'])))
    const out: HouseRenderRoom[] = []
    const names = all.map((e) => e.room.name || t(`builder.house.kinds.${e.room.kind}`))
    const locale = localeOf(fmt.lang)

    for (const { room, scene } of all) {
      if (!scene || scene.items.length === 0) {
        out.push({ roomId: room.id, projectId: null, skipped: true })
        continue
      }
      setSteps((s) => ({ ...s, [room.id]: 'running' }))
      const name = room.name || t(`builder.house.kinds.${room.kind}`)
      const base = buildScenePayload(scene, locale, house.style)
      const payload = {
        ...base,
        notes: [
          `Room: ${name}`,
          `Room type: ${room.kind}`,
          `Part of one house, "${house.title}", designed together (${names.join(', ')}). Keep one consistent design language across every room: the same ${house.style} style, palette, materials, joinery and light quality, so the rooms read as one home.`,
          base.notes,
        ].join('\n'),
      }
      try {
        const result = await renderScene(payload, { signal: controller.signal })
        if (!result.demoMode) useSession.getState().consumeGeneration(result.usage)
        const roomType = ROOM_TYPE_OF[room.kind] ?? 'living'
        const record: CaptureRecord = {
          id: newProjectId(),
          createdAt: new Date().toISOString(),
          roomName: `${house.title} · ${name}`,
          roomType: (ROOM_TYPES as string[]).includes(roomType) ? roomType : 'living',
          style: house.style,
          notes: '',
          budget: { limit: scene.budget, currency: 'UZS' },
          capture: { anchorHeading: null, source: 'none', shots: [] },
          before: {},
          result,
        }
        cacheRecord(record)
        writeScene(record.id, scene as unknown as StoredScene)
        try {
          await persistRecord(record)
        } catch {
          /* storage full: the record stays cached for this visit */
        }
        out.push({ roomId: room.id, projectId: record.id })
        setSteps((s) => ({ ...s, [room.id]: 'done' }))
      } catch (error) {
        if (error instanceof RenderSceneError && error.kind === 'aborted') break
        setSteps((s) => ({ ...s, [room.id]: 'failed' }))
        out.push({ roomId: room.id, projectId: null, error: error instanceof Error ? error.message : String(error) })
        // Signup, upgrade or an empty allowance: the sheet explains; stop here.
        if (handlePaywallError(error, { feature: 'room3d' })) break
      }
    }

    const render: HouseRender = { at: new Date().toISOString(), style: house.style, rooms: out }
    actions.setLastRender(house.id, render)
    abortRef.current = null
    setRunning(false)
  }

  const order = house.rooms.map((r) => r.id)
  const doneCount = Object.values(steps).filter((s) => s === 'done' || s === 'failed' || s === 'skipped').length
  const lastRender = house.lastRender

  return (
    <div className="fs-container hs-page">
      <style href="fs-house" precedence="medium">
        {CSS}
      </style>
      <ChromeStyles />
      <Seo title={t('builder.house.seoTitle')} description={t('builder.house.lead')} path={`/app/house/${house.id}`} noindex />

      <header className="hs-head">
        <div className="hs-head__text">
          <div>
            <Pill>{t('builder.house.eyebrow')}</Pill>
          </div>
          <input
            className="hs-title"
            aria-label={t('builder.house.titleLabel')}
            value={house.title}
            onChange={(e) => actions.rename(house.id, e.target.value)}
          />
          <p className="hs-lead">{t('builder.house.lead')}</p>
        </div>
        <div className="hs-tools">
          <select
            className="hs-select"
            aria-label={t('builder.house.style')}
            value={house.style}
            onChange={(e) => actions.setStyle(house.id, e.target.value)}
          >
            {STYLES.map((s) => (
              <option key={s.name} value={s.name}>
                {t(`styles.${s.name}`, { defaultValue: s.name })}
              </option>
            ))}
          </select>
          <Cta onClick={() => void (running ? abortRef.current?.abort() : renderHouse())}>
            {running ? t('builder.house.cancel') : t('builder.house.render')}
          </Cta>
        </div>
      </header>

      <section className="hs-tray" aria-label={t('builder.house.planLabel')}>
        <div className="hs-tray__core">
          <FloorPlan house={house} onOpen={open} />
        </div>
      </section>

      <section className="hs-section">
        <div className="hs-result__head">
          <h2 className="hs-section__title">{t('builder.house.rooms', { n: house.rooms.length })}</h2>
          <span className="hs-room__meta">{t('builder.house.total', { sum: fmt.short(total) })}</span>
        </div>
        <ul className="hs-rooms">
          {house.rooms.map((room, i) => {
            const scene = scenes.get(room.id)
            return (
              <li key={room.id} className="hs-room">
                <div>
                  <input
                    className="hs-room__name"
                    value={room.name}
                    placeholder={t(`builder.house.kinds.${room.kind}`)}
                    aria-label={t('builder.house.roomName')}
                    onChange={(e) => actions.renameRoom(house.id, room.id, e.target.value)}
                  />
                  <div className="hs-room__meta">
                    {t(`builder.house.kinds.${room.kind}`)}
                    {scene ? ` · ${scene.room.width.toFixed(1)}×${scene.room.depth.toFixed(1)} M · ` : ' · '}
                    {t('builder.house.pieces', { count: scene?.items.length ?? 0 })}
                  </div>
                </div>
                <div className="hs-room__tools">
                  <IconButton label={t('builder.house.moveUp')} disabled={i === 0} onClick={() => actions.moveRoom(house.id, room.id, -1)}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <path d="M6 9.5v-7M3 5.5l3-3 3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </IconButton>
                  <IconButton
                    label={t('builder.house.removeRoom')}
                    danger
                    tipEnd
                    onClick={() => actions.removeRoom(house.id, room.id)}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                      <path d="M3 3l6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </IconButton>
                  <Link className="hs-open" to={`/app/room/${room.id}?house=${house.id}`}>
                    {t('builder.house.openIn3d')}
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
        <div className="hs-add" role="group" aria-label={t('builder.house.addRoom')}>
          {HOUSE_ROOM_KINDS.map((kind) => (
            <button key={kind} type="button" className="hs-chip" onClick={() => actions.addRoom(house.id, kind)}>
              + {t(`builder.house.kinds.${kind}`)}
            </button>
          ))}
        </div>
      </section>

      {note && (
        <p className="hs-note" role="status">
          {note}
        </p>
      )}

      {(running || Object.keys(steps).length > 0) && (
        <section className="hs-section hs-progress" aria-live="polite">
          <h2 className="hs-section__title">{t('builder.house.progressTitle')}</h2>
          <div className="hs-bar" aria-hidden="true">
            <span style={{ width: `${(doneCount / Math.max(1, order.length)) * 100}%` }} />
          </div>
          <ol className="hs-steps">
            {house.rooms.map((room) => (
              <li key={room.id}>
                <span>{room.name || t(`builder.house.kinds.${room.kind}`)}</span>
                <span className="hs-steps__state" data-state={steps[room.id] ?? 'waiting'}>
                  {t(`builder.house.state.${steps[room.id] ?? 'waiting'}`)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {lastRender && !running && <HouseResult house={house} render={lastRender} />}
    </div>
  )
}

function HouseResult({ house, render }: { house: House; render: HouseRender }) {
  const { t, i18n } = useTranslation()
  const rooms = render.rooms.filter((r) => r.projectId)
  if (!rooms.length) return null
  return (
    <section className="hs-section">
      <div className="hs-result__head">
        <h2 className="hs-section__title">{t('builder.house.resultTitle')}</h2>
        <span className="hs-room__meta">
          {new Date(render.at).toLocaleString(i18n.language)} · {t(`styles.${render.style}`, { defaultValue: render.style })}
        </span>
      </div>
      <div className="hs-result">
        {rooms.map((r) => {
          const record = getRecord(r.projectId ?? undefined)
          const room = house.rooms.find((x) => x.id === r.roomId)
          const name = room ? room.name || t(`builder.house.kinds.${room.kind}`) : record?.roomName
          const images = record?.result?.renders ?? []
          return (
            <article key={r.roomId} className="hs-result__room">
              <div className="hs-result__head">
                <h3 className="hs-result__name">{name}</h3>
                <Link className="hs-open" to={`/app/result/${r.projectId}`}>
                  {t('builder.house.openResult')}
                </Link>
              </div>
              {images.length > 0 ? (
                <div className="hs-result__grid">
                  {images.map((img) => (
                    <img key={img.angleId} src={img.image} alt={`${name} · ${img.angleLabel ?? img.angleId}`} loading="lazy" />
                  ))}
                </div>
              ) : (
                <p className="hs-note">{t('builder.house.resultMissing')}</p>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

const minted = new Map<string, string>()

/** `/app/house/new`: a house with the three rooms nearly every home has. */
export function NewHouseRedirect() {
  const { t } = useTranslation()
  const location = useLocation()
  const { allowed, ready } = useEntitlement('fullHouse')
  const [target, setTarget] = useState<string | null>(null)
  useEffect(() => {
    if (!ready || !allowed) return
    // One house per visit to /new, even when StrictMode runs this twice.
    let id = minted.get(location.key)
    if (!id) {
      const store = useHouses.getState()
      const house = store.create(t('builder.house.defaultTitle'))
      ;(['living', 'bedroom', 'kitchen'] as HouseRoomKind[]).forEach((kind) => store.addRoom(house.id, kind))
      id = house.id
      minted.set(location.key, id)
    }
    setTarget(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, allowed, location.key])
  if (ready && !allowed) return <HousePage />
  if (!target) return <PageFallback />
  return <Navigate to={`/app/house/${target}`} replace />
}

export default HousePage
