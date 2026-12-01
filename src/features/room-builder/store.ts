/**
 * Editor state: one scene, a past and a future.
 *
 * History is snapshot-based rather than command-based. A scene is a few hundred
 * numbers, so cloning one costs nothing measurable, and snapshots cannot drift
 * out of sync with the model the way inverse commands do.
 *
 * Drags remember the scene at `beginDrag` but only push it onto the past once
 * the first real change lands, so dragging a sofa across the room is a single
 * undo, not four hundred, and a tap that merely selects a piece is no undo at
 * all.
 *
 * The scene (and only the scene) is persisted per room under
 * `framespace.room.<id>`. Writes are debounced and every storage call is
 * wrapped: private mode or a full quota must never take the editor down.
 */
import { create } from 'zustand'
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware'
import { DEFAULT_SURFACES, RETIRED_IDS, clampSize, entryFor, MATERIAL_KEYS, sizeOf } from './catalog'
import {
  GRID,
  PARTITION_T,
  THICKNESS_LIMITS,
  WALL_MAGNET,
  boxesOverlap,
  buildWalls,
  clamp,
  clampFixtureT,
  containPoint,
  cornersOf,
  findWall,
  itemBox,
  moveOutlineCorner,
  moveOutlineWall,
  nearestWall,
  nextId,
  normaliseRoom,
  partitionsOf,
  rebaseOutline,
  removeOutlineCorner,
  sideOf,
  snap,
  SHAPE_PRESETS,
  splitOutlineWall,
  tidy,
  wallPoint,
} from './geometry'
import { FIXTURE_TYPES, defaultVariant, fixtureDims, isFixtureKind } from './fixtures'
import { detectQuality, type QualityTier } from './quality'
import { DEFAULT_ENVIRONMENT, normaliseEnvironment, presetFor, type SceneEnvironment } from './environment'
import type {
  Corner,
  Drag,
  Fixture,
  FixtureKind,
  Partition,
  FloorKey,
  FloorPicker,
  Item,
  ItemSize,
  LightingPreset,
  MaterialKey,
  Room,
  RoomShape,
  Scene,
  Selection,
  Surfaces,
  Vec2,
  ViewMode,
  Wall,
  WallFinishKey,
  WallId,
} from './types'

const HISTORY_LIMIT = 60

/** 18 mln UZS ≈ a modest one-room refit. A real default beats an empty field. */
export const DEFAULT_BUDGET = 18_000_000

export const BUDGET_PRESETS = [9_000_000, 18_000_000, 35_000_000, 70_000_000]

function defaultSurfaces(): Surfaces {
  return { ...DEFAULT_SURFACES, wallOverrides: {} }
}

const HEX = /^#[0-9a-f]{6}$/i

/**
 * Scenes saved before wall paint, flooring and resizing existed have no
 * `surfaces` and no item sizes. They are upgraded on load rather than thrown
 * away: a room somebody spent an evening on must open after an update.
 */
export function upgradeScene(scene: Scene): Scene {
  const stored = (scene as Partial<Scene>).surfaces
  const base = defaultSurfaces()
  const surfaces: Surfaces = {
    wall: stored && HEX.test(stored.wall) ? stored.wall : base.wall,
    wallOverrides:
      stored?.wallOverrides && typeof stored.wallOverrides === 'object'
        ? { ...stored.wallOverrides }
        : {},
    floor: stored?.floor ?? base.floor,
    ceiling: stored && HEX.test(stored.ceiling) ? stored.ceiling : base.ceiling,
    wallFinish: typeof stored?.wallFinish === 'string' ? stored.wallFinish : 'paint',
    finishOverrides:
      stored?.finishOverrides && typeof stored.finishOverrides === 'object'
        ? { ...stored.finishOverrides }
        : {},
  }
  // Before walls could be edited the outline was implied by the preset; it is
  // written out now so every later edit starts from explicit corners.
  const room = normaliseRoom({ ...scene.room })
  // Before the environment panel there was only a lighting preset.
  const environment = normaliseEnvironment(
    (scene as Partial<Scene>).environment,
    (scene as Partial<Scene>).lighting ?? 'afternoon'
  )
  return {
    ...scene,
    room,
    surfaces,
    environment,
    lighting: presetFor(environment),
    // A fixture kind this build does not know (a newer save opened in an
    // older tab, say) is dropped rather than drawn as something else.
    fixtures: scene.fixtures.filter((f) => isFixtureKind(f.kind)),
    items: scene.items
      .map((item) => (RETIRED_IDS[item.catalogId] ? { ...item, catalogId: RETIRED_IDS[item.catalogId] } : item))
      .map((item) => (item.size ? { ...item, size: clampSize(item.catalogId, item.size) } : item)),
  }
}

export function initialScene(): Scene {
  const room = normaliseRoom({ ...SHAPE_PRESETS.rect })
  return {
    room,
    // A window and a door so the room is a room, not a box, on first paint.
    fixtures: [
      { id: nextId('fx'), kind: 'window', wall: 'north', t: room.width / 2 },
      { id: nextId('fx'), kind: 'door', wall: 'west', t: room.depth / 2 },
    ],
    items: [],
    surfaces: defaultSurfaces(),
    lighting: presetFor(DEFAULT_ENVIRONMENT),
    environment: { ...DEFAULT_ENVIRONMENT },
    budget: DEFAULT_BUDGET,
  }
}

/** Same content, compared cheaply. Only used until a drag has recorded. */
function sameScene(a: Scene, b: Scene): boolean {
  return (
    JSON.stringify([a.room, a.items, a.fixtures, a.surfaces]) ===
    JSON.stringify([b.room, b.items, b.fixtures, b.surfaces])
  )
}

function cloneScene(scene: Scene): Scene {
  return {
    room: {
      ...scene.room,
      corners: scene.room.corners?.map((c) => ({ ...c })),
      partitions: scene.room.partitions?.map((p) => ({ ...p, a: { ...p.a }, b: { ...p.b } })),
    },
    fixtures: scene.fixtures.map((f) => ({ ...f })),
    items: scene.items.map((i) => ({ ...i })),
    surfaces: {
      ...scene.surfaces,
      wallOverrides: { ...scene.surfaces.wallOverrides },
      finishOverrides: { ...scene.surfaces.finishOverrides },
    },
    lighting: scene.lighting,
    environment: { ...scene.environment },
    budget: scene.budget,
  }
}

export interface BuilderState {
  scene: Scene
  past: Scene[]
  future: Scene[]
  view: ViewMode
  selection: Selection | null
  drag: Drag | null
  quality: QualityTier
  /** Registered by the scene so HTML drop targets can hit the floor plane. */
  picker: FloorPicker | null
  /** True while the generate sheet is open. */
  generateOpen: boolean
  /** The room this scene is persisted under, once `load` has run. */
  roomId: string | null

  walls: () => Wall[]
  selectedItem: () => Item | null
  selectedFixture: () => Fixture | null

  setView: (view: ViewMode) => void
  select: (selection: Selection | null) => void
  setPicker: (picker: FloorPicker | null) => void
  setQuality: (tier: QualityTier) => void
  openGenerate: (open: boolean) => void
  /** Switches persistence to `framespace.room.<id>` and restores that scene. */
  load: (id: string) => void

  applyPreset: (shape: Exclude<RoomShape, 'custom'>) => void
  setRoom: (patch: Partial<Room>, record?: boolean) => void
  /** Live wall / corner drags: the pointer's floor point, read against `drag`. */
  dragWallTo: (p: Vec2) => void
  dragCornerTo: (p: Vec2) => void
  /** Pushes a wall out (positive) or in along its normal, one undo step. */
  moveWall: (wallId: WallId, metresOutward: number) => void
  setWallLength: (wallId: WallId, length: number, record?: boolean) => void
  setWallThickness: (wallId: WallId, thickness: number, record?: boolean) => void
  /** Cuts a wall in two at `at` metres from its start (default: the middle). */
  splitWall: (wallId: WallId, at?: number) => WallId | null
  /** Joins a wall with the one after it, removing the corner between them. */
  joinWall: (wallId: WallId) => boolean
  /** Removes the corner at the start of this wall (the wall merges backward). */
  removeCorner: (cornerId: string) => boolean
  addPartition: (at?: Vec2) => WallId
  rotatePartition: (wallId: WallId) => void
  removeWall: (wallId: WallId) => void

  addItem: (catalogId: string, at?: Vec2) => string
  moveItem: (id: string, x: number, z: number, magnet?: boolean) => void
  rotateItem: (id: string, rotation: number) => void
  /** Turns the selected piece by `step` radians, snapped to 15° — one undo step. */
  rotateSelected: (step: number) => void
  removeItem: (id: string) => void
  setItemMaterial: (id: string, material: MaterialKey) => void
  cycleItemMaterial: (id: string) => void
  duplicateSelected: () => void
  /** Stretches or shrinks a piece; clamped around its catalogue size. */
  resizeItem: (id: string, patch: Partial<ItemSize>, record?: boolean) => void
  resetItemSize: (id: string) => void

  /** Paints every wall, clearing nothing: accent walls keep their own colour. */
  setWallPaint: (hex: string) => void
  /** Paints one wall; `null` hands it back to the room colour. */
  setWallOverride: (wall: WallId, hex: string | null) => void
  setFloor: (floor: FloorKey) => void
  setCeilingPaint: (hex: string) => void

  addFixture: (kind: FixtureKind, at?: Vec2, variant?: string) => string
  moveFixtureTo: (id: string, at: Vec2) => void
  setFixtureOffset: (id: string, t: number) => void
  /** Variant, finish, size, height off the floor, hinge side. */
  updateFixture: (id: string, patch: Partial<Pick<Fixture, 'variant' | 'finish' | 'w' | 'h' | 'sill' | 'flip'>>, record?: boolean) => void
  /** Room-wide wall finish (paint, wallpaper, tile…). */
  setWallFinish: (key: WallFinishKey) => void
  /** One wall's finish; `null` hands it back to the room's. */
  setWallFinishOverride: (wall: WallId, key: WallFinishKey | null) => void

  nudge: (dx: number, dz: number) => void
  removeSelected: () => void

  setLighting: (preset: LightingPreset) => void
  /** Time, orientation, weather, mood, lamps. `record: false` for a slider drag. */
  setEnvironment: (patch: Partial<SceneEnvironment>, record?: boolean) => void
  /** Phones: the camera follows the device's orientation (walk view only). */
  lookAround: boolean
  setLookAround: (on: boolean) => void
  setBudget: (budget: number) => void

  /** Pushes an undo step without changing anything, so a run of small edits
   *  (typing into a dimension field) collapses into one. */
  snapshot: () => void
  beginDrag: (drag: Drag) => void
  endDrag: () => void

  undo: () => void
  redo: () => void
  reset: () => void
}

export const useBuilder = create<BuilderState>()(
  persist(
    (set, get) => {
      /**
       * The scene as it stood when the current drag began. It joins the past only
       * once the drag actually changes something.
       */
      let dragStart: { scene: Scene; recorded: boolean } | null = null
      /** Last keyboard nudge; a held arrow key collapses into one undo step. */
      let nudgeAt = 0
      let nudgeId = ''

      /** Applies a change to the scene, optionally recording an undo step. */
      function mutate(updater: (scene: Scene) => Scene, record = true) {
        const state = get()
        const next = updater(cloneScene(state.scene))
        set({
          scene: next,
          past: record ? [...state.past, state.scene].slice(-HISTORY_LIMIT) : state.past,
          future: record ? [] : state.future,
        })
      }

      /**
       * Continuous edits (pointer drags, typed values). Never records on its own;
       * inside a drag, the first change that really moves something pushes the
       * drag's start scene and clears the redo stack.
       */
      function mutateLive(updater: (scene: Scene) => Scene) {
        const state = get()
        const next = updater(cloneScene(state.scene))
        if (dragStart && !dragStart.recorded) {
          if (sameScene(next, state.scene)) return
          dragStart.recorded = true
          set({
            scene: next,
            past: [...state.past, dragStart.scene].slice(-HISTORY_LIMIT),
            future: [],
          })
          return
        }
        set({ scene: next })
      }

      /** Snapshot without changing anything — used before a run of small edits. */
      function record() {
        const state = get()
        // Focusing a field twice, or tapping a stepper that changes nothing,
        // must not leave empty steps on the undo stack.
        if (state.past[state.past.length - 1] === state.scene) return
        set({ past: [...state.past, state.scene].slice(-HISTORY_LIMIT), future: [] })
      }

      return {
        scene: initialScene(),
        past: [],
        future: [],
        view: 'plan',
        selection: null,
        drag: null,
        quality: detectQuality(),
        picker: null,
        generateOpen: false,
        roomId: null,

        walls: () => buildWalls(get().scene.room),
        selectedItem: () => {
          const { selection, scene } = get()
          if (selection?.kind !== 'item') return null
          return scene.items.find((i) => i.id === selection.id) ?? null
        },
        selectedFixture: () => {
          const { selection, scene } = get()
          if (selection?.kind !== 'fixture') return null
          return scene.fixtures.find((f) => f.id === selection.id) ?? null
        },

        // Look-around only makes sense standing in the room.
        setView: (view) => set({ view, lookAround: view === 'walk' ? get().lookAround : false }),
        select: (selection) => set({ selection }),
        setPicker: (picker) => set({ picker }),
        setQuality: (quality) => set({ quality }),
        openGenerate: (generateOpen) => set({ generateOpen }),

        load: (id) => {
          if (get().roomId === id) return
          dragStart = null
          nudgeAt = 0
          // Point persistence at the new key *before* touching state: any write
          // queued under the previous key would otherwise carry this room's
          // placeholder scene into it and overwrite the saved one.
          useBuilder.persist.setOptions({ name: roomKey(id) })
          void useBuilder.persist.rehydrate()
          set({ roomId: id, selection: null, drag: null })
        },

        applyPreset: (shape) =>
          mutate((scene) => {
            const room = normaliseRoom({ ...SHAPE_PRESETS[shape] })
            const walls = buildWalls(room)
            return {
              ...scene,
              room,
              // Fixtures survive a shape change by re-clamping onto their own wall;
              // a fixture whose wall no longer exists moves to the north wall.
              fixtures: scene.fixtures.map((fixture) => {
                const wall = findWall(walls, fixture.wall) ?? walls[0]
                return { ...fixture, wall: wall.id, t: clampFixtureT(fixture, wall, fixture.t, room.height) }
              }),
              // Nothing is thrown away on a shape change: every piece is pulled
              // back inside the new outline instead.
              items: scene.items.map((item) => place(item, room, false)),
            }
          }),

        setRoom: (patch, rec = true) =>
          mutate((scene) => {
            const current = scene.room
            if (current.shape === 'custom' && (patch.width !== undefined || patch.depth !== undefined)) {
              // A drawn outline has no "width" of its own to regenerate from:
              // stretch it instead, moving every corner on the far half.
              const stretched = stretchOutline(current, patch)
              if (!stretched) return scene
              return withOutline(scene, stretched.corners, stretched.partitions, { height: patch.height })
            }
            const room = normaliseRoom({ ...current, ...patch })
            return { ...scene, room, ...reflow(scene, room) }
          }, rec),

        dragWallTo: (p) => {
          const drag = get().drag
          if (drag?.kind !== 'wall') return
          const { base, origin, jogs } = drag
          const wall = findWall(buildWalls(base.room), drag.id)
          if (!wall) return
          if (wall.interior) {
            // A partition moves freely, on the grid.
            const dx = snap(p.x - origin.x)
            const dz = snap(p.z - origin.z)
            mutateLive(() => movePartition(base, wall.id, dx, dz))
            return
          }
          const outward = snap((p.x - origin.x) * wall.nx + (p.z - origin.z) * wall.nz)
          const next = pushWall(base, wall, outward, jogs)
          if (next) mutateLive(() => next)
        },

        dragCornerTo: (p) => {
          const drag = get().drag
          if (drag?.kind !== 'corner') return
          const { base } = drag
          const at = { x: snap(p.x), z: snap(p.z) }
          if (drag.end) {
            const parts = partitionsOf(base.room)
            const room = base.room
            const fitted = { x: clamp(at.x, 0, room.width), z: clamp(at.z, 0, room.depth) }
            const updated = parts.map((part) => {
              if (part.id !== drag.id) return part
              const moved = { ...part, [drag.end!]: fitted }
              return Math.hypot(moved.a.x - moved.b.x, moved.a.z - moved.b.z) < 0.3 ? part : moved
            })
            mutateLive(() => withOutline(base, cornersOf(base.room), updated))
            return
          }
          const corners = cornersOf(base.room)
          const k = corners.findIndex((c) => c.id === drag.id)
          if (k < 0) return
          const moved = moveOutlineCorner(corners, k, at)
          if (moved) mutateLive(() => withOutline(base, moved, partitionsOf(base.room)))
        },

        moveWall: (wallId, metresOutward) => {
          const { scene } = get()
          const wall = findWall(buildWalls(scene.room), wallId)
          if (!wall) return
          if (wall.interior) {
            mutate((s2) => movePartition(s2, wallId, wall.nx * metresOutward, wall.nz * metresOutward))
            return
          }
          const next = pushWall(scene, wall, metresOutward, [nextId('w'), nextId('w')])
          if (next) mutate(() => next)
        },

        setWallLength: (wallId, length, rec = true) => {
          const { scene } = get()
          const walls = buildWalls(scene.room)
          const wall = findWall(walls, wallId)
          if (!wall) return
          const target = clamp(tidy(length), 0.3, 24)
          const delta = target - wall.length
          if (Math.abs(delta) < 0.0005) return
          if (wall.interior) {
            mutate((s2) => {
              const parts = partitionsOf(s2.room).map((part) =>
                part.id === wallId
                  ? { ...part, b: { x: part.a.x + wall.dx * target, z: part.a.z + wall.dz * target } }
                  : part
              )
              return withOutline(s2, cornersOf(s2.room), parts)
            }, rec)
            return
          }
          // Lengthen by moving the next wall along; if that one runs parallel
          // (nothing to push), move the previous wall back instead.
          const outline = walls.filter((w) => !w.interior)
          const n = outline.length
          const next = outline[(wall.index + 1) % n]
          const prev = outline[(wall.index - 1 + n) % n]
          const viaNext = wall.dx * next.nx + wall.dz * next.nz
          const viaPrev = -(wall.dx * prev.nx + wall.dz * prev.nz)
          const result =
            Math.abs(viaNext) > 0.2
              ? pushWall(scene, next, delta * viaNext, [nextId('w'), nextId('w')])
              : Math.abs(viaPrev) > 0.2
                ? pushWall(scene, prev, delta * viaPrev, [nextId('w'), nextId('w')])
                : null
          if (result) mutate(() => result, rec)
        },

        setWallThickness: (wallId, thickness, rec = true) => {
          const t = tidy(clamp(thickness, THICKNESS_LIMITS[0], THICKNESS_LIMITS[1]))
          mutate((scene) => {
            const corners = cornersOf(scene.room).map((c) => (c.id === wallId ? { ...c, t } : c))
            const partitions = partitionsOf(scene.room).map((p) => (p.id === wallId ? { ...p, t } : p))
            // Thickness never changes the floor, so a preset stays a preset.
            const room = normaliseRoom({ ...scene.room, corners, partitions })
            return { ...scene, room }
          }, rec)
        },

        splitWall: (wallId, at) => {
          const { scene } = get()
          const walls = buildWalls(scene.room)
          const wall = findWall(walls, wallId)
          if (!wall) return null
          const cut = at ?? snap(wall.length / 2, 0.05)
          const newId = nextId(wall.interior ? 'pt' : 'w')
          let ok = false
          mutate((s2) => {
            let next: Scene
            if (wall.interior) {
              if (cut < 0.2 || cut > wall.length - 0.2) return s2
              const point = wallPoint(wall, cut)
              const parts = partitionsOf(s2.room).flatMap((part) =>
                part.id === wallId
                  ? [
                      { ...part, b: point },
                      { id: newId, a: point, b: part.b, t: part.t },
                    ]
                  : [part]
              )
              next = withOutline(s2, cornersOf(s2.room), parts)
            } else {
              const corners = splitOutlineWall(cornersOf(s2.room), wall.index, cut, newId)
              if (!corners) return s2
              next = withOutline(s2, corners, partitionsOf(s2.room))
            }
            ok = true
            // Fixtures past the cut belong to the new half, measured from it.
            const fixtures = next.fixtures.map((f) =>
              f.wall === wallId && f.t > cut ? { ...f, wall: newId, t: f.t - cut } : f
            )
            const surfaces = copyWallLook(next.surfaces, wallId, newId)
            return { ...next, fixtures: refit(fixtures, next.room), surfaces }
          })
          return ok ? newId : null
        },

        joinWall: (wallId) => {
          const { scene } = get()
          const walls = buildWalls(scene.room)
          const wall = findWall(walls, wallId)
          if (!wall || wall.interior) return false
          const corners = cornersOf(scene.room)
          const n = corners.length
          const k = (wall.index + 1) % n
          const gone = corners[k].id
          const merged = removeOutlineCorner(corners, k)
          if (!merged) return false
          // Corner k is removed: the wall that started there is absorbed. With
          // k = 0 the joined wall now starts at the old last corner.
          mutate((s2) => {
            const next = withOutline(s2, merged, partitionsOf(s2.room))
            return { ...next, fixtures: reattach(s2, next, [gone]) }
          })
          return true
        },

        removeCorner: (cornerId) => {
          const { scene } = get()
          const corners = cornersOf(scene.room)
          const k = corners.findIndex((c) => c.id === cornerId)
          if (k < 0) return false
          const merged = removeOutlineCorner(corners, k)
          if (!merged) return false
          mutate((s2) => {
            const next = withOutline(s2, merged, partitionsOf(s2.room))
            return { ...next, fixtures: reattach(s2, next, [cornerId]) }
          })
          return true
        },

        addPartition: (at) => {
          const { scene } = get()
          const id = nextId('pt')
          const centre = at ?? { x: scene.room.width / 2, z: scene.room.depth / 2 }
          const half = Math.min(1, scene.room.depth / 3)
          const x = snap(clamp(centre.x, 0.3, scene.room.width - 0.3))
          const z0 = snap(clamp(centre.z - half, 0, scene.room.depth))
          const z1 = snap(clamp(centre.z + half, 0, scene.room.depth))
          mutate((s2) =>
            withOutline(s2, cornersOf(s2.room), [
              ...partitionsOf(s2.room),
              { id, a: { x, z: z0 }, b: { x, z: z1 }, t: PARTITION_T },
            ])
          )
          set({ selection: { kind: 'wall', id } })
          return id
        },

        rotatePartition: (wallId) =>
          mutate((scene) => {
            const parts = partitionsOf(scene.room).map((part) => {
              if (part.id !== wallId) return part
              const cx = (part.a.x + part.b.x) / 2
              const cz = (part.a.z + part.b.z) / 2
              const hx = (part.b.x - part.a.x) / 2
              const hz = (part.b.z - part.a.z) / 2
              const fit = (p: Vec2) => ({
                x: tidy(clamp(snap(p.x), 0, scene.room.width)),
                z: tidy(clamp(snap(p.z), 0, scene.room.depth)),
              })
              return { ...part, a: fit({ x: cx + hz, z: cz - hx }), b: fit({ x: cx - hz, z: cz + hx }) }
            })
            return withOutline(scene, cornersOf(scene.room), parts)
          }),

        removeWall: (wallId) => {
          const { scene, selection } = get()
          if (!partitionsOf(scene.room).some((p) => p.id === wallId)) return
          mutate((s2) => {
            const next = withOutline(
              s2,
              cornersOf(s2.room),
              partitionsOf(s2.room).filter((p) => p.id !== wallId)
            )
            return { ...next, fixtures: next.fixtures.filter((f) => f.wall !== wallId) }
          })
          if (selection?.kind === 'wall' && selection.id === wallId) set({ selection: null })
        },

        addItem: (catalogId, at) => {
          const { scene } = get()
          const entry = entryFor(catalogId)
          const id = nextId('it')
          const base: Item = {
            id,
            catalogId,
            x: at?.x ?? scene.room.width / 2,
            z: at?.z ?? scene.room.depth / 2,
            rotation: 0,
            material: entry.material,
          }
          // A drop lands where it was dropped; a tap looks for the nearest free
          // floor so ten taps do not stack ten pieces on one spot.
          const placed = at
            ? place(base, scene.room, true)
            : freeSpot(place(base, scene.room, false), scene)
          mutate((next) => ({ ...next, items: [...next.items, placed] }))
          set({ selection: { kind: 'item', id } })
          return id
        },

        moveItem: (id, x, z, magnet = true) =>
          mutateLive((scene) => ({
            ...scene,
            items: scene.items.map((item) =>
              item.id === id ? place({ ...item, x, z }, scene.room, magnet) : item
            ),
          })),

        rotateItem: (id, rotation) =>
          mutateLive((scene) => ({
            ...scene,
            items: scene.items.map((item) =>
              item.id === id ? place({ ...item, rotation }, scene.room, false) : item
            ),
          })),

        rotateSelected: (step) => {
          const item = get().selectedItem()
          if (!item) return
          const detent = Math.PI / 12
          const rotation = Math.round((item.rotation + step) / detent) * detent
          mutate((scene) => ({
            ...scene,
            items: scene.items.map((i) =>
              i.id === item.id ? place({ ...i, rotation }, scene.room, false) : i
            ),
          }))
        },

        removeItem: (id) => {
          const { selection } = get()
          mutate((scene) => ({ ...scene, items: scene.items.filter((i) => i.id !== id) }))
          if (selection?.kind === 'item' && selection.id === id) set({ selection: null })
        },

        setItemMaterial: (id, material) =>
          mutate((scene) => ({
            ...scene,
            items: scene.items.map((item) => (item.id === id ? { ...item, material } : item)),
          })),

        cycleItemMaterial: (id) =>
          mutate((scene) => ({
            ...scene,
            items: scene.items.map((item) => {
              if (item.id !== id) return item
              const at = MATERIAL_KEYS.indexOf(item.material)
              return { ...item, material: MATERIAL_KEYS[(at + 1) % MATERIAL_KEYS.length] }
            }),
          })),

        duplicateSelected: () => {
          const item = get().selectedItem()
          if (!item) return
          const id = nextId('it')
          mutate((scene) => ({
            ...scene,
            items: [
              ...scene.items,
              freeSpot(
                place({ ...item, id, x: item.x + 0.4, z: item.z + 0.4 }, scene.room, false),
                scene
              ),
            ],
          }))
          set({ selection: { kind: 'item', id } })
        },

        resizeItem: (id, patch, rec = true) =>
          mutate((scene) => ({
            ...scene,
            items: scene.items.map((item) => {
              if (item.id !== id) return item
              const size = clampSize(item.catalogId, { ...sizeOf(item), ...patch })
              // A bigger footprint may now poke through a wall: pull it back in.
              return place({ ...item, size }, scene.room, false)
            }),
          }), rec),

        resetItemSize: (id) =>
          mutate((scene) => ({
            ...scene,
            items: scene.items.map((item) => {
              if (item.id !== id || !item.size) return item
              const { size: _dropped, ...rest } = item
              return place(rest, scene.room, false)
            }),
          })),

        setWallPaint: (hex) => {
          if (!HEX.test(hex) || get().scene.surfaces.wall === hex) return
          mutate((scene) => ({ ...scene, surfaces: { ...scene.surfaces, wall: hex } }))
        },

        setWallOverride: (wall, hex) => {
          if (hex !== null && !HEX.test(hex)) return
          mutate((scene) => {
            const wallOverrides = { ...scene.surfaces.wallOverrides }
            if (hex === null) delete wallOverrides[wall]
            else wallOverrides[wall] = hex
            return { ...scene, surfaces: { ...scene.surfaces, wallOverrides } }
          })
        },

        setFloor: (floor) => {
          if (get().scene.surfaces.floor === floor) return
          mutate((scene) => ({ ...scene, surfaces: { ...scene.surfaces, floor } }))
        },

        setCeilingPaint: (hex) => {
          if (!HEX.test(hex) || get().scene.surfaces.ceiling === hex) return
          mutate((scene) => ({ ...scene, surfaces: { ...scene.surfaces, ceiling: hex } }))
        },

        addFixture: (kind, at, variant) => {
          const { scene } = get()
          const walls = buildWalls(scene.room)
          // A tap (no drop point) lands on the longest outside wall.
          const longest = walls
            .filter((w) => !w.interior)
            .reduce((best, w) => (w.length > best.length ? w : best), walls[0])
          const target = at ? nearestWall(walls, at) : { wall: longest, t: longest.length / 2 }
          const id = nextId('fx')
          const type = FIXTURE_TYPES[kind]
          const fixture: Fixture = {
            id,
            kind,
            wall: target.wall.id,
            t: 0,
            ...(variant && type.variants[variant] && variant !== defaultVariant(kind) ? { variant } : {}),
          }
          fixture.t = clampFixtureT(fixture, target.wall, target.t, scene.room.height)
          mutate((next) => ({ ...next, fixtures: [...next.fixtures, fixture] }))
          set({ selection: { kind: 'fixture', id } })
          return id
        },

        moveFixtureTo: (id, at) =>
          mutateLive((scene) => {
            const walls = buildWalls(scene.room)
            return {
              ...scene,
              fixtures: scene.fixtures.map((fixture) => {
                if (fixture.id !== id) return fixture
                const hit = nearestWall(walls, at)
                return {
                  ...fixture,
                  wall: hit.wall.id,
                  t: clampFixtureT(fixture, hit.wall, hit.t, scene.room.height),
                }
              }),
            }
          }),

        setFixtureOffset: (id, t) =>
          mutate((scene) => {
            const walls = buildWalls(scene.room)
            return {
              ...scene,
              fixtures: scene.fixtures.map((fixture) => {
                if (fixture.id !== id) return fixture
                const wall = findWall(walls, fixture.wall)
                return wall ? { ...fixture, t: clampFixtureT(fixture, wall, t, scene.room.height) } : fixture
              }),
            }
          }, false),

        updateFixture: (id, patch, rec = true) =>
          mutate((scene) => {
            const walls = buildWalls(scene.room)
            return {
              ...scene,
              fixtures: scene.fixtures.map((fixture) => {
                if (fixture.id !== id) return fixture
                let next: Fixture = { ...fixture, ...patch }
                if (patch.variant && patch.variant !== fixture.variant) {
                  // A new variant starts at its own size, not the old one's.
                  const { w: _w, h: _h, sill: _s, ...rest } = next
                  next = rest
                  if (patch.variant === defaultVariant(fixture.kind)) delete next.variant
                }
                // Store sizes as they will be drawn, so a field shows the truth.
                const wall = findWall(walls, next.wall)
                const dims = fixtureDims(next, scene.room.height, wall?.length)
                if (patch.w !== undefined) next.w = dims.w
                if (patch.h !== undefined) next.h = dims.h
                if (patch.sill !== undefined) next.sill = dims.sill
                return wall ? { ...next, t: clampFixtureT(next, wall, next.t, scene.room.height) } : next
              }),
            }
          }, rec),

        setWallFinish: (key) => {
          if (get().scene.surfaces.wallFinish === key) return
          mutate((scene) => ({ ...scene, surfaces: { ...scene.surfaces, wallFinish: key } }))
        },

        setWallFinishOverride: (wall, key) =>
          mutate((scene) => {
            const finishOverrides = { ...scene.surfaces.finishOverrides }
            if (key === null) delete finishOverrides[wall]
            else finishOverrides[wall] = key
            return { ...scene, surfaces: { ...scene.surfaces, finishOverrides } }
          }),

        nudge: (dx, dz) => {
          const { selection, scene } = get()
          if (!selection) return
          if (selection.kind === 'item') {
            const item = scene.items.find((i) => i.id === selection.id)
            if (!item) return
            const now = Date.now()
            const repeat = nudgeId === item.id && now - nudgeAt < 700
            nudgeAt = now
            nudgeId = item.id
            mutate((next) => ({
              ...next,
              items: next.items.map((i) =>
                i.id === item.id ? place({ ...i, x: i.x + dx, z: i.z + dz }, next.room, false) : i
              ),
            }), !repeat)
            return
          }
          if (selection.kind === 'wall') {
            // Arrow keys push the selected wall along its normal (or slide a
            // partition), one grid step at a time.
            const wall = findWall(buildWalls(scene.room), selection.id)
            if (!wall) return
            if (wall.interior) {
              mutate((next) => movePartition(next, wall.id, dx, dz))
              return
            }
            const outward = dx * wall.nx + dz * wall.nz
            if (Math.abs(outward) < 1e-6) return
            const next = pushWall(scene, wall, snap(outward), [nextId('w'), nextId('w')])
            if (next) mutate(() => next)
            return
          }
          if (selection.kind === 'fixture') {
            mutate((next) => {
              const walls = buildWalls(next.room)
              return {
                ...next,
                fixtures: next.fixtures.map((fixture) => {
                  if (fixture.id !== selection.id) return fixture
                  const wall = findWall(walls, fixture.wall)
                  if (!wall) return fixture
                  // Along-wall travel: whichever arrow points along this wall wins.
                  const along = dx * wall.dx + dz * wall.dz
                  return { ...fixture, t: clampFixtureT(fixture, wall, fixture.t + along, next.room.height) }
                }),
              }
            })
          }
        },

        removeSelected: () => {
          const { selection } = get()
          if (!selection) return
          // Outside walls are part of the room; only partitions can go.
          if (selection.kind === 'wall') {
            get().removeWall(selection.id)
            return
          }
          mutate((scene) => ({
            ...scene,
            items: scene.items.filter((i) => selection.kind !== 'item' || i.id !== selection.id),
            fixtures: scene.fixtures.filter(
              (f) => selection.kind !== 'fixture' || f.id !== selection.id
            ),
          }))
          set({ selection: null })
        },

        setLighting: (lighting) =>
          mutate((scene) => {
            // A preset is a starting point for the environment, keeping the
            // room's orientation, weather and mood.
            const base = normaliseEnvironment(undefined, lighting)
            const environment = { ...scene.environment, hour: base.hour, lamps: base.lamps }
            return { ...scene, environment, lighting: presetFor(environment) }
          }),
        setEnvironment: (patch, record = true) =>
          mutate((scene) => {
            const environment = normaliseEnvironment({ ...scene.environment, ...patch })
            return { ...scene, environment, lighting: presetFor(environment) }
          }, record),
        lookAround: false,
        setLookAround: (lookAround) => set({ lookAround }),
        setBudget: (budget) =>
          mutate((scene) => ({ ...scene, budget: Math.max(0, Math.round(budget)) })),

        snapshot: () => record(),
        beginDrag: (drag) => {
          dragStart = { scene: get().scene, recorded: false }
          set({ drag })
        },
        endDrag: () => {
          const { drag, scene } = get()
          if (!drag) return
          const moved = dragStart?.recorded ?? false
          dragStart = null
          // Land the piece on the grid only once the pointer is up: snapping mid-drag
          // makes the piece stutter under the finger. A press that never moved the
          // piece leaves it exactly where it was.
          if (moved && drag.kind === 'item') {
            set({
              scene: {
                ...scene,
                items: scene.items.map((item) =>
                  item.id === drag.id
                    ? place({ ...item, x: snap(item.x), z: snap(item.z) }, scene.room, true)
                    : item
                ),
              },
            })
          }
          set({ drag: null })
        },

        undo: () => {
          const { past, future, scene } = get()
          if (!past.length) return
          set({
            scene: past[past.length - 1],
            past: past.slice(0, -1),
            future: [scene, ...future].slice(0, HISTORY_LIMIT),
            selection: null,
          })
        },

        redo: () => {
          const { past, future, scene } = get()
          if (!future.length) return
          set({
            scene: future[0],
            past: [...past, scene].slice(-HISTORY_LIMIT),
            future: future.slice(1),
            selection: null,
          })
        },

        // Starting over is undoable: it is one keystroke away from losing an hour
        // of work, so it goes on the history stack like everything else.
        reset: () => {
          record()
          dragStart = null
          set({ scene: initialScene(), selection: null, drag: null })
        },
      }
    },
    {
      name: roomKey('draft'),
      storage: createSafeStorage<PersistedBuilder>(),
      partialize: (state): PersistedBuilder => ({ scene: state.scene }),
      // A room with nothing stored starts fresh rather than inheriting the
      // previous room's scene; history never crosses rooms.
      merge: (persisted, current) => {
        const stored = (persisted as Partial<PersistedBuilder> | undefined)?.scene
        return {
          ...current,
          scene: isScene(stored) ? upgradeScene(stored) : initialScene(),
          past: [],
          future: [],
          selection: null,
          drag: null,
        }
      },
      // `load(id)` picks the key; hydrating the placeholder would be wasted work.
      skipHydration: true,
      version: 1,
    }
  )
)

// Dev only: lets a console or a browser test drive the editor directly.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __fsBuilder?: typeof useBuilder }).__fsBuilder = useBuilder
}

/* ------------------------------------------------------------- persistence */

interface PersistedBuilder {
  scene: Scene
}

function roomKey(id: string): string {
  return `framespace.room.${id}`
}

function isScene(value: unknown): value is Scene {
  if (!value || typeof value !== 'object') return false
  const scene = value as Partial<Scene>
  return (
    !!scene.room &&
    typeof scene.room === 'object' &&
    Array.isArray(scene.items) &&
    Array.isArray(scene.fixtures) &&
    typeof scene.budget === 'number'
  )
}

/** When the last write actually reached storage. Drives the quiet "Saved" pill. */
export const useBuilderSaved = create<{ savedAt: number }>(() => ({ savedAt: 0 }))

const WRITE_DEBOUNCE_MS = 600

/**
 * localStorage behind a debounce and a try/catch. Persist calls `setItem` on
 * every state change (selection, view, drags); only a changed scene, settled
 * for a moment, is written.
 */
function createSafeStorage<S>(): PersistStorage<S> {
  const pending = new Map<string, ReturnType<typeof setTimeout>>()
  const written = new Map<string, string>()

  return {
    getItem: (name) => {
      let value: string | null = null
      try {
        value = window.localStorage.getItem(name)
      } catch {
        return null
      }
      if (value === null) return null
      written.set(name, value)
      try {
        return JSON.parse(value) as StorageValue<S>
      } catch {
        return null
      }
    },
    setItem: (name, stored) => {
      const value = JSON.stringify(stored)
      const timer = pending.get(name)
      if (timer) clearTimeout(timer)
      pending.set(
        name,
        setTimeout(() => {
          pending.delete(name)
          if (written.get(name) === value) return
          // The very first write of a brand-new room is just its starting
          // scene; announcing "Saved" before any edit would be noise.
          const quiet = !written.has(name)
          try {
            window.localStorage.setItem(name, value)
            written.set(name, value)
            if (!quiet) useBuilderSaved.setState({ savedAt: Date.now() })
          } catch {
            // Quota or private mode: keep editing, just without the safety net.
          }
        }, WRITE_DEBOUNCE_MS)
      )
    },
    removeItem: (name) => {
      try {
        window.localStorage.removeItem(name)
      } catch {
        /* ignore */
      }
    },
  }
}

/* ----------------------------------------------------------------- helpers */

/**
 * Keeps a piece inside the room, and — for pieces that want a wall — rotates it
 * to face into the room with its back flush once it is close enough.
 */
function place(item: Item, room: Room, magnet: boolean): Item {
  const entry = entryFor(item.catalogId)
  const size = sizeOf(item)
  let { x, z, rotation } = item

  if (magnet && entry.hugsWall && entry.mount !== 'ceiling') {
    const walls = buildWalls(room)
    const hit = nearestWall(walls, { x, z })
    if (hit.distance < WALL_MAGNET) {
      const wall = hit.wall
      // Outward normal of the face the piece stands against. A partition has
      // two faces: the one on the piece's side.
      let nx = wall.nx
      let nz = wall.nz
      let face = 0
      if (wall.interior) {
        if (sideOf(wall, { x, z }) === -1) {
          nx = -nx
          nz = -nz
        }
        face = wall.thickness / 2
      }
      // Face the inward normal: the back of the piece ends up on the wall.
      rotation = Math.atan2(-nx, -nz)
      const t = clamp(hit.t, size.w / 2, Math.max(size.w / 2, wall.length - size.w / 2))
      const on = wallPoint(wall, t)
      const back = size.d / 2 + 0.01 + face
      x = on.x - nx * back
      z = on.z - nz * back
    }
  }

  // The whole footprint stays inside the room's outline.
  const inside = containPoint(x, z, size, rotation, room)
  return { ...item, rotation, x: inside.x, z: inside.z }
}

/**
 * Nearest spot to `item` where it overlaps nothing, searched on a widening
 * ring of grid points. Falls back to where it was if the room is full.
 */
const FREE_GAP = 0.06

function freeSpot(item: Item, scene: Scene): Item {
  const entry = entryFor(item.catalogId)
  if (entry.kind === 'rug') return item
  const mount = entry.mount ?? 'floor'
  const others = scene.items
    .filter((other) => {
      const e = entryFor(other.catalogId)
      return other.id !== item.id && e.kind !== 'rug' && (e.mount ?? 'floor') === mount
    })
    .map((other) => itemBox(other, sizeOf(other)))
  const size = sizeOf(item)
  // A NEGATIVE slack: the new piece must stand clear of its neighbours by a
  // few centimetres. The old positive value let it land 4 cm inside one, which
  // the collision check (2 cm) then flagged the moment the piece appeared.
  const clear = (candidate: Item) =>
    !others.some((box) => boxesOverlap(itemBox(candidate, size), box, -FREE_GAP))
  if (clear(item)) return item
  // As it stands first; then turned a quarter — a bed that will not fit
  // across the last free strip of floor usually fits along it.
  for (const turned of [item, { ...item, rotation: item.rotation + Math.PI / 2 }]) {
    const found = searchRings(turned, scene.room, clear)
    if (found) return found
  }
  return item
}

function searchRings(item: Item, room: Room, clear: (candidate: Item) => boolean): Item | null {
  const step = 0.2
  for (let ring = 0; ring <= 30; ring += 1) {
    for (let i = -ring; i <= ring; i += 1) {
      for (const [dx, dz] of [
        [i, -ring],
        [i, ring],
        [-ring, i],
        [ring, i],
      ]) {
        const moved = place({ ...item, x: item.x + dx * step, z: item.z + dz * step }, room, false)
        if (clear(moved)) return moved
      }
    }
  }
  return null
}

/** After the room changes shape, pull everything back inside it. */
function reflow(scene: Scene, room: Room): Pick<Scene, 'items' | 'fixtures'> {
  return {
    items: scene.items.map((item) => place(item, room, false)),
    fixtures: refit(scene.fixtures, room),
  }
}

/** Fixtures re-clamped onto their walls; one whose wall is gone moves to the first. */
function refit(fixtures: Fixture[], room: Room): Fixture[] {
  const walls = buildWalls(room)
  return fixtures.map((fixture) => {
    const wall = findWall(walls, fixture.wall) ?? walls[0]
    return { ...fixture, wall: wall.id, t: clampFixtureT(fixture, wall, fixture.t, room.height) }
  })
}

/**
 * An edited outline, applied: re-based so its box starts at (0, 0) (the
 * furniture shifted by the same amount, so nothing slides), the room marked
 * custom, everything re-fitted inside it.
 */
function withOutline(
  scene: Scene,
  corners: Corner[],
  partitions: Partition[],
  extra: Partial<Room> = {}
): Scene {
  const rebased = rebaseOutline(corners, partitions)
  const { x: sx, z: sz } = rebased.shift
  const patch = Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined))
  const room = normaliseRoom({
    ...scene.room,
    ...patch,
    shape: 'custom',
    corners: rebased.corners,
    partitions: rebased.partitions,
  })
  const items = sx || sz ? scene.items.map((i) => ({ ...i, x: i.x + sx, z: i.z + sz })) : scene.items
  return { ...scene, room, ...reflow({ ...scene, items }, room) }
}

/** `base` with outline wall `wall` pushed `outward` metres, or null if invalid. */
function pushWall(base: Scene, wall: Wall, outward: number, jogs: [string, string]): Scene | null {
  if (Math.abs(outward) < 1e-9) return base
  const moved = moveOutlineWall(cornersOf(base.room), wall.index, outward, jogs)
  if (!moved) return null
  const next = withOutline(base, moved, partitionsOf(base.room))
  // A new return wall inherits the look of the wall it was pulled out of.
  let surfaces = next.surfaces
  for (const id of jogs) {
    if (next.room.corners?.some((c) => c.id === id)) surfaces = copyWallLook(surfaces, wall.id, id)
  }
  return { ...next, surfaces }
}

function movePartition(scene: Scene, id: WallId, dx: number, dz: number): Scene {
  const room = scene.room
  const parts = partitionsOf(room).map((part) => {
    if (part.id !== id) return part
    // Kept inside the room's box, whole.
    const minX = Math.min(part.a.x, part.b.x)
    const maxX = Math.max(part.a.x, part.b.x)
    const minZ = Math.min(part.a.z, part.b.z)
    const maxZ = Math.max(part.a.z, part.b.z)
    const mx = clamp(dx, -minX, room.width - maxX)
    const mz = clamp(dz, -minZ, room.depth - maxZ)
    return {
      ...part,
      a: { x: tidy(part.a.x + mx), z: tidy(part.a.z + mz) },
      b: { x: tidy(part.b.x + mx), z: tidy(part.b.z + mz) },
    }
  })
  return withOutline(scene, cornersOf(room), parts)
}

/** Width / depth typed into a custom room: the far half of the outline moves. */
function stretchOutline(room: Room, patch: Partial<Room>): { corners: Corner[]; partitions: Partition[] } | null {
  const dw = patch.width !== undefined ? clamp(snap(patch.width), 1, 24) - room.width : 0
  const dd = patch.depth !== undefined ? clamp(snap(patch.depth), 1, 24) - room.depth : 0
  if (!dw && !dd) return { corners: cornersOf(room), partitions: partitionsOf(room) }
  const halfW = room.width / 2
  const halfD = room.depth / 2
  const shift = (p: Vec2): Vec2 => ({
    x: tidy(p.x > halfW + 1e-6 ? p.x + dw : p.x),
    z: tidy(p.z > halfD + 1e-6 ? p.z + dd : p.z),
  })
  const corners = cornersOf(room).map((c) => ({ ...c, ...shift(c) }))
  // Shrinking can fold walls through each other; refuse rather than mangle.
  const ok = corners.length >= 3 && moveOutlineCorner(corners, 0, corners[0]) !== null
  if (!ok) return null
  return {
    corners,
    partitions: partitionsOf(room).map((p) => ({ ...p, a: shift(p.a), b: shift(p.b) })),
  }
}

/** The paint and finish of wall `from`, given to wall `to` as well. */
function copyWallLook(surfaces: Surfaces, from: WallId, to: WallId): Surfaces {
  const paint = surfaces.wallOverrides[from]
  const finish = surfaces.finishOverrides?.[from]
  if (!paint && !finish) return surfaces
  return {
    ...surfaces,
    wallOverrides: paint ? { ...surfaces.wallOverrides, [to]: paint } : surfaces.wallOverrides,
    finishOverrides: finish ? { ...surfaces.finishOverrides, [to]: finish } : surfaces.finishOverrides,
  }
}

/**
 * After walls were merged away, each fixture on a vanished wall is hung on
 * whichever wall of the new outline passes nearest its old position.
 */
function reattach(before: Scene, after: Scene, goneIds: string[]): Fixture[] {
  const oldWalls = buildWalls(before.room)
  const newWalls = buildWalls(after.room).filter((w) => !w.interior)
  const delta = rebaseDelta(before.room, after.room)
  return refit(
    after.fixtures.map((f) => {
      const old = goneIds.includes(f.wall) ? findWall(oldWalls, f.wall) : undefined
      if (!old) return f
      // The outline may have been re-based: compare in the new coordinates.
      const world = wallPoint(old, f.t)
      const hit = nearestWall(newWalls, { x: world.x + delta.x, z: world.z + delta.z })
      return { ...f, wall: hit.wall.id, t: hit.t }
    }),
    after.room
  )
}

/** How far a shared corner moved between two outlines (the re-base shift). */
function rebaseDelta(before: Room, after: Room): Vec2 {
  const a = cornersOf(before)
  const b = cornersOf(after)
  for (const c of b) {
    const old = a.find((o) => o.id === c.id)
    if (old) return { x: c.x - old.x, z: c.z - old.z }
  }
  return { x: 0, z: 0 }
}

/** Ids of every piece that overlaps another. Recomputed from the item list. */
export function findCollisions(items: Item[]): Set<string> {
  const hits = new Set<string>()
  const boxes = items.map((item) => {
    const entry = entryFor(item.catalogId)
    return { item, entry, box: itemBox(item, sizeOf(item)) }
  })
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      // A rug is meant to have furniture standing on it, and so is a plant in a
      // corner beside a shelf — flat pieces never raise a collision. Nor does a
      // ceiling light over a table.
      if (boxes[i].entry.kind === 'rug' || boxes[j].entry.kind === 'rug') continue
      if ((boxes[i].entry.mount ?? 'floor') !== (boxes[j].entry.mount ?? 'floor')) continue
      if (boxesOverlap(boxes[i].box, boxes[j].box)) {
        hits.add(boxes[i].item.id)
        hits.add(boxes[j].item.id)
      }
    }
  }
  return hits
}

export const NUDGE_STEP = GRID
