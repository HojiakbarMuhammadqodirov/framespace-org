/**
 * The room-builder scene model (brief §7).
 *
 * Everything is metres, in a single room-local coordinate system whose origin
 * sits at the room's minimum corner: x grows east, z grows south, y is up.
 * Keeping the origin at a corner (rather than the centre) means dragging the
 * east wall changes `width` and nothing else moves — a centred origin makes
 * every wall drag translate the whole room, which reads as a bug.
 */

export interface Vec2 {
  x: number
  z: number
}

/**
 * `rect`, `l` and `studio` are the starting presets; the first edit that a
 * preset cannot describe (a wall split, a corner dragged off square, a wall
 * pushed out into a bay) turns the room `custom`, and from then on the
 * outline in `corners` is the whole truth.
 */
export type RoomShape = 'rect' | 'l' | 'studio' | 'custom'

/**
 * One corner of the floor outline. The wall that STARTS at this corner (runs
 * to the next corner) carries the corner's `id` as its wall id and the
 * corner's `t` as its thickness, so a wall keeps its identity — and its
 * windows, paint and wallpaper — while the outline around it changes.
 */
export interface Corner {
  id: string
  x: number
  z: number
  /** Thickness of the wall starting here, metres. Absent = WALL_T. */
  t?: number
}

/** A free-standing interior wall (a partition), drawn centred on a → b. */
export interface Partition {
  id: string
  a: Vec2
  b: Vec2
  /** Thickness, metres. Absent = PARTITION_T. */
  t?: number
}

export interface Room {
  shape: RoomShape
  /** East–west extent of the outline's bounding box. */
  width: number
  /** North–south extent of the outline's bounding box. */
  depth: number
  /** Floor to ceiling. */
  height: number
  /** L-shape preset only: the bite taken out of the south-east corner. */
  notchW: number
  notchD: number
  /**
   * The floor outline, clockwise on the plan (east, then south): wall i runs
   * from corner i to corner i + 1. The bounding box always starts at (0, 0).
   * Absent on scenes saved before walls could be edited: derived from the
   * preset by `cornersOf`.
   */
  corners?: Corner[]
  /** Interior walls. Absent = the preset's (the studio has one). */
  partitions?: Partition[]
}

/**
 * Wall ids are corner (or partition) ids. Rooms that started as a preset keep
 * the old names — 'north', 'east', 'south', 'west', 'notchS', 'notchE',
 * 'partition' — so saved fixtures and accent walls still find their wall.
 */
export type WallId = string

export interface Wall {
  id: WallId
  a: Vec2
  b: Vec2
  mid: Vec2
  /** Unit vector a → b. */
  dx: number
  dz: number
  /** Unit outward normal (points away from the floor area). For a partition:
   *  the side its fixtures face away from. */
  nx: number
  nz: number
  length: number
  /** Rotation about Y that aligns a box's local +X with a → b (local +Z then
   *  points into the room, along −n). */
  angle: number
  /** Metres. Outline walls grow outward from the floor edge; partitions are
   *  centred on their line. */
  thickness: number
  /** A partition standing inside the floor area rather than enclosing it. */
  interior: boolean
  /** Index into `room.corners` (wall i runs corner i → i + 1), −1 for partitions. */
  index: number
}

export type FixtureKind =
  | 'window'
  | 'door'
  | 'opening'
  | 'radiator'
  | 'towelRail'
  | 'airCon'
  | 'socket'
  | 'switch'
  | 'thermostat'
  | 'sconce'
  | 'mirror'
  | 'art'
  | 'tv'

/** Frame, leaf or faceplate finish of a fixture. Labels are translated. */
export type FixtureFinish =
  | 'white'
  | 'oak'
  | 'walnut'
  | 'black'
  | 'anthracite'
  | 'steel'
  | 'brass'
  | 'chrome'

export interface Fixture {
  id: string
  kind: FixtureKind
  wall: WallId
  /** Centre offset in metres measured from the wall's `a` end. */
  t: number
  /** Model variant (casement, panel, column…). Absent = the kind's default. */
  variant?: string
  /** Custom size and height off the floor, metres. Absent = the variant's. */
  w?: number
  h?: number
  sill?: number
  finish?: FixtureFinish
  /** Doors: hinges on the other side (mirrors the leaf and handle). */
  flip?: boolean
}

/** Finish applied to a placed piece. Labels are translated, values are not. */
export type MaterialKey =
  | 'oak'
  | 'walnut'
  | 'ink'
  | 'linen'
  | 'sand'
  | 'clay'
  | 'olive'
  | 'terracotta'

export interface Item {
  id: string
  catalogId: string
  /** Centre of the footprint, room-local metres. */
  x: number
  z: number
  /** Yaw in radians. 0 faces south (+z), matching a piece against the north wall. */
  rotation: number
  material: MaterialKey
  /**
   * Custom dimensions in metres, set when the piece has been resized in the
   * inspector. Absent = the catalogue's own size. Always read a piece's size
   * through `sizeOf(item)` (catalog.ts), never straight off the entry.
   */
  size?: ItemSize
}

export interface ItemSize {
  w: number
  d: number
  h: number
}

/** Floor coverings the room panel offers. Labels are translated, keys are not. */
export type FloorKey =
  | 'oak'
  | 'walnut'
  | 'herringbone'
  | 'ash'
  | 'tile'
  | 'concrete'
  | 'carpet'

/**
 * The room's own finishes: what the walls, floor and ceiling are made of.
 * Wall paint is one colour for the room plus optional per-wall overrides, so
 * an accent wall is one tap rather than a second paint system.
 */
export interface Surfaces {
  /** Hex paint colour for every wall without an override. Also tints a
   *  tintable wallpaper or tile. */
  wall: string
  /** Accent walls: wall id → hex. */
  wallOverrides: Partial<Record<WallId, string>>
  /** Room-wide wall finish: paint, a wallpaper, tile… Absent = paint. */
  wallFinish?: WallFinishKey
  /** Per-wall finish: wall id → finish. */
  finishOverrides?: Partial<Record<WallId, WallFinishKey>>
  floor: FloorKey
  /** Hex ceiling colour. */
  ceiling: string
}

/** Wall finishes (src/three/materials/wallFinishes.ts). Kept loose here so the
 *  data model does not import three.js. */
export type WallFinishKey = string

export type LightingPreset = 'morning' | 'afternoon' | 'evening' | 'lamps'

export type { SceneEnvironment, Weather, LightMood } from './environment'
import type { SceneEnvironment } from './environment'

export interface Scene {
  room: Room
  fixtures: Fixture[]
  items: Item[]
  /** Wall paint, flooring and ceiling. */
  surfaces: Surfaces
  /**
   * The coarse preset older code and servers understand. Kept in step with
   * `environment` (see `presetFor`), never edited on its own any more.
   */
  lighting: LightingPreset
  /** Time of day, which way the room faces, weather, light colour, lamps. */
  environment: SceneEnvironment
  /** Chosen budget ceiling, UZS. */
  budget: number
}

export type SelectionKind = 'item' | 'fixture' | 'wall'

export interface Selection {
  kind: SelectionKind
  id: string
}

/**
 * `plan` is straight overhead, `perspective` orbits the room from outside, and
 * `walk` stands the camera inside at eye level under the ceiling — the view a
 * person in the room would actually have.
 */
export type ViewMode = 'plan' | 'perspective' | 'walk'

/** What the pointer is currently pushing around. */
export type Drag =
  | { kind: 'item'; id: string; grabX: number; grabZ: number }
  | { kind: 'rotate'; id: string }
  | { kind: 'fixture'; id: string }
  /** `base` is the scene as it stood when the drag started: every move during
   *  the drag is computed from it, never from the previous frame, so a wall
   *  drag cannot accumulate rounding into a drift. */
  | { kind: 'wall'; id: WallId; origin: Vec2; base: Scene; jogs: [string, string] }
  /** A corner of the outline, or one end of a partition (`end`). */
  | { kind: 'corner'; id: string; end?: 'a' | 'b'; base: Scene }

/** Screen point → floor point, registered by the scene for HTML drop targets. */
export type FloorPicker = (clientX: number, clientY: number) => Vec2 | null
