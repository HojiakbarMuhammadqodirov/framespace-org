/**
 * Everything that lives ON a wall: openings cut through it (windows, doors,
 * passages) and things mounted on its face (heating, electrics, lights,
 * mirrors, a television).
 *
 * Sizes are real defaults per variant, in metres; windows, doors, openings,
 * radiators and mirrors can be resized per fixture (`Fixture.w/h/sill`).
 * Prices are UZS, mid-market Tashkent supply-and-fit, so the budget counter
 * includes the renovation and not only the furniture.
 *
 * Labels are not here: `builder.fixtures.<kind>` and
 * `builder.fixtures.variants.<kind>.<variant>` in src/i18n/sections/builder.ts.
 */
import type { Fixture, FixtureFinish, FixtureKind } from './types'

export type FixtureGroup = 'openings' | 'heating' | 'electrical' | 'lighting' | 'decor'

export interface FixtureVariant {
  w: number
  h: number
  /** Bottom of the unit above the floor. */
  sill: number
  price: number
  /**
   * A real modelled .glb (/public/models, see src/three/furniture/assets.ts)
   * drawn on capable devices instead of the code-built unit; `depth` is how
   * far it stands off the wall, metres.
   */
  model?: string
  depth?: number
}

export interface FixtureType {
  group: FixtureGroup
  /** Cuts a real hole through the wall. */
  cuts: boolean
  /** Variants in menu order; the first is the default. */
  variants: Record<string, FixtureVariant>
  finishes: FixtureFinish[]
  /** Per-variant default finish where it differs from `finishes[0]`. */
  variantFinish?: Record<string, FixtureFinish>
  /** Width / height can be changed per fixture. */
  resizable: boolean
  /** Height off the floor can be changed per fixture. */
  sillEditable: boolean
  limits?: { w: [number, number]; h: [number, number] }
  /** Gives light when the lamps are on. */
  emits?: boolean
}

const FRAMES: FixtureFinish[] = ['white', 'oak', 'walnut', 'anthracite', 'black']
const PLATES: FixtureFinish[] = ['white', 'black', 'steel', 'brass']

export const FIXTURE_TYPES: Record<FixtureKind, FixtureType> = {
  window: {
    group: 'openings',
    cuts: true,
    variants: {
      casement: { w: 1.2, h: 1.4, sill: 0.85, price: 2_600_000 },
      single: { w: 0.6, h: 1.4, sill: 0.85, price: 1_450_000 },
      triple: { w: 1.8, h: 1.4, sill: 0.85, price: 3_700_000 },
      picture: { w: 1.8, h: 1.8, sill: 0.5, price: 4_300_000 },
      french: { w: 1.4, h: 2.2, sill: 0, price: 6_400_000 },
    },
    finishes: FRAMES,
    resizable: true,
    sillEditable: true,
    limits: { w: [0.4, 3.2], h: [0.4, 2.7] },
  },
  door: {
    group: 'openings',
    cuts: true,
    variants: {
      panel: { w: 0.9, h: 2.1, sill: 0, price: 1_900_000 },
      flush: { w: 0.9, h: 2.1, sill: 0, price: 1_650_000 },
      glazed: { w: 0.9, h: 2.1, sill: 0, price: 2_450_000 },
      double: { w: 1.5, h: 2.1, sill: 0, price: 3_900_000 },
      sliding: { w: 0.9, h: 2.1, sill: 0, price: 2_800_000 },
      entrance: { w: 0.96, h: 2.05, sill: 0, price: 4_600_000 },
    },
    finishes: FRAMES,
    variantFinish: { entrance: 'anthracite' },
    resizable: true,
    sillEditable: false,
    limits: { w: [0.6, 2.0], h: [1.9, 2.7] },
  },
  opening: {
    group: 'openings',
    cuts: true,
    variants: {
      square: { w: 0.9, h: 2.1, sill: 0, price: 650_000 },
      arch: { w: 1.0, h: 2.2, sill: 0, price: 950_000 },
    },
    finishes: ['white', 'oak', 'walnut', 'black'],
    resizable: true,
    sillEditable: false,
    limits: { w: [0.6, 3.6], h: [1.9, 3.0] },
  },
  radiator: {
    group: 'heating',
    cuts: false,
    variants: {
      panel: { w: 0.8, h: 0.5, sill: 0.15, price: 980_000 },
      column: { w: 0.9, h: 0.6, sill: 0.12, price: 1_850_000 },
      vertical: { w: 0.45, h: 1.6, sill: 0.15, price: 2_600_000 },
      steel: { w: 0.91, h: 0.6, sill: 0.12, price: 1_100_000, model: 'ob_radiator_panel', depth: 0.08 },
      aluminium: { w: 0.64, h: 0.58, sill: 0.12, price: 900_000, model: 'ob_radiator_aluminium', depth: 0.15 },
      slimColumn: { w: 0.89, h: 0.6, sill: 0.12, price: 1_800_000, model: 'ob_radiator_column', depth: 0.07 },
      castIron: { w: 0.77, h: 0.72, sill: 0.1, price: 4_500_000, model: 'ob_radiator_cast_iron', depth: 0.23 },
      vintage: { w: 0.95, h: 0.91, sill: 0.1, price: 3_500_000, model: 'ob_radiator_cast_iron_vintage', depth: 0.19 },
      designer: { w: 0.92, h: 0.61, sill: 0.15, price: 3_800_000, model: 'ob_radiator_designer', depth: 0.1 },
    },
    finishes: ['white', 'anthracite', 'black', 'chrome'],
    resizable: true,
    sillEditable: true,
    limits: { w: [0.3, 2.4], h: [0.3, 2.0] },
  },
  towelRail: {
    group: 'heating',
    cuts: false,
    variants: {
      ladder: { w: 0.5, h: 0.9, sill: 0.5, price: 1_250_000 },
      chromeTall: { w: 0.6, h: 1.28, sill: 0.15, price: 2_400_000, model: 'ob_towel_rail_chrome', depth: 0.11 },
      bronze: { w: 0.65, h: 1.36, sill: 0.15, price: 2_800_000, model: 'ob_towel_rail_bronze', depth: 0.08 },
    },
    finishes: ['chrome', 'white', 'black', 'brass'],
    resizable: false,
    sillEditable: true,
  },
  airCon: {
    group: 'heating',
    cuts: false,
    variants: {
      split: { w: 0.85, h: 0.29, sill: 2.05, price: 4_900_000 },
    },
    finishes: ['white'],
    resizable: false,
    sillEditable: true,
  },
  socket: {
    group: 'electrical',
    cuts: false,
    variants: {
      single: { w: 0.086, h: 0.086, sill: 0.3, price: 45_000 },
      double: { w: 0.157, h: 0.086, sill: 0.3, price: 80_000 },
      usb: { w: 0.086, h: 0.086, sill: 0.3, price: 160_000 },
    },
    finishes: PLATES,
    resizable: false,
    sillEditable: true,
  },
  switch: {
    group: 'electrical',
    cuts: false,
    variants: {
      single: { w: 0.086, h: 0.086, sill: 0.95, price: 40_000 },
      double: { w: 0.157, h: 0.086, sill: 0.95, price: 65_000 },
    },
    finishes: PLATES,
    resizable: false,
    sillEditable: true,
  },
  thermostat: {
    group: 'electrical',
    cuts: false,
    variants: {
      digital: { w: 0.09, h: 0.09, sill: 1.5, price: 380_000 },
    },
    finishes: ['white', 'black'],
    resizable: false,
    sillEditable: true,
  },
  sconce: {
    group: 'lighting',
    cuts: false,
    variants: {
      globe: { w: 0.15, h: 0.25, sill: 1.7, price: 460_000 },
      up: { w: 0.3, h: 0.15, sill: 1.8, price: 390_000 },
      arm: { w: 0.2, h: 0.35, sill: 1.6, price: 540_000 },
      gooseneck: { w: 0.15, h: 0.34, sill: 1.6, price: 650_000, model: 'industrial_wall_sconce', depth: 0.25 },
      bulkhead: { w: 0.27, h: 0.43, sill: 1.75, price: 450_000, model: 'industrial_wall_lamp', depth: 0.14 },
      cagedDouble: { w: 0.56, h: 0.38, sill: 1.7, price: 900_000, model: 'industrial_caged_sconce', depth: 0.33 },
      loft: { w: 0.26, h: 0.3, sill: 1.6, price: 500_000, model: 'ob_sconce_industrial', depth: 0.39 },
      classicDouble: { w: 0.42, h: 0.27, sill: 1.6, price: 900_000, model: 'ob_sconce_classic_double', depth: 0.22 },
      globeArm: { w: 0.12, h: 0.45, sill: 1.5, price: 700_000, model: 'ob_sconce_globe', depth: 0.21 },
    },
    finishes: ['brass', 'black', 'white', 'chrome'],
    resizable: false,
    sillEditable: true,
    emits: true,
  },
  mirror: {
    group: 'decor',
    cuts: false,
    variants: {
      round: { w: 0.6, h: 0.6, sill: 1.1, price: 620_000 },
      rect: { w: 0.6, h: 0.9, sill: 0.95, price: 560_000 },
      arch: { w: 0.6, h: 1.0, sill: 1.0, price: 740_000 },
    },
    finishes: ['black', 'brass', 'steel', 'oak'],
    resizable: true,
    sillEditable: true,
    limits: { w: [0.3, 1.8], h: [0.3, 2.0] },
  },
  art: {
    group: 'decor',
    cuts: false,
    variants: {
      landscape: { w: 0.6, h: 0.46, sill: 1.35, price: 900_000, model: 'fancy_picture_frame_01', depth: 0.02 },
      gilded: { w: 0.66, h: 0.77, sill: 1.2, price: 1_200_000, model: 'fancy_picture_frame_02', depth: 0.09 },
      photo: { w: 0.75, h: 0.5, sill: 1.35, price: 500_000, model: 'hanging_picture_frame_02', depth: 0.033 },
      oval: { w: 0.39, h: 0.5, sill: 1.4, price: 600_000, model: 'hanging_picture_frame_03', depth: 0.032 },
      clock: { w: 0.32, h: 0.32, sill: 1.75, price: 350_000, model: 'wall_clock', depth: 0.047 },
    },
    // The frame is part of the model.
    finishes: ['oak'],
    resizable: false,
    sillEditable: true,
  },
  tv: {
    group: 'decor',
    cuts: false,
    variants: {
      tv55: { w: 1.23, h: 0.71, sill: 1.0, price: 6_500_000 },
      tv65: { w: 1.45, h: 0.83, sill: 1.0, price: 9_900_000 },
    },
    finishes: ['black'],
    resizable: false,
    sillEditable: true,
  },
}

/** Panel order: what a person looks for first. */
export const FIXTURE_GROUPS: Array<{ group: FixtureGroup; kinds: FixtureKind[] }> = [
  { group: 'openings', kinds: ['window', 'door', 'opening'] },
  { group: 'heating', kinds: ['radiator', 'towelRail', 'airCon'] },
  { group: 'electrical', kinds: ['socket', 'switch', 'thermostat'] },
  { group: 'lighting', kinds: ['sconce'] },
  { group: 'decor', kinds: ['mirror', 'art', 'tv'] },
]

export const FIXTURE_KINDS = Object.keys(FIXTURE_TYPES) as FixtureKind[]

export function isFixtureKind(value: unknown): value is FixtureKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(FIXTURE_TYPES, value)
}

export function defaultVariant(kind: FixtureKind): string {
  return Object.keys(FIXTURE_TYPES[kind].variants)[0]
}

/** The fixture's variant, falling back to the kind's default for an unknown one. */
export function variantOf(fixture: Pick<Fixture, 'kind' | 'variant'>): string {
  const type = FIXTURE_TYPES[fixture.kind]
  return fixture.variant && type.variants[fixture.variant] ? fixture.variant : defaultVariant(fixture.kind)
}

export function finishOf(fixture: Pick<Fixture, 'kind' | 'variant' | 'finish'>): FixtureFinish {
  const type = FIXTURE_TYPES[fixture.kind]
  if (fixture.finish && type.finishes.includes(fixture.finish)) return fixture.finish
  return type.variantFinish?.[variantOf(fixture)] ?? type.finishes[0]
}

export interface FixtureDims {
  w: number
  h: number
  sill: number
}

/**
 * The size a fixture is drawn and cut at: its own if resized, else its
 * variant's — fitted under the ceiling (an air conditioner at 2.05 m in a
 * 2.2 m room drops to fit) and inside its wall.
 */
export function fixtureDims(
  fixture: Pick<Fixture, 'kind' | 'variant' | 'w' | 'h' | 'sill'>,
  roomHeight = 2.7,
  wallLength = Infinity
): FixtureDims {
  const type = FIXTURE_TYPES[fixture.kind]
  const base = type.variants[variantOf(fixture)]
  const lim = type.limits
  let w = type.resizable && Number.isFinite(fixture.w) ? fixture.w! : base.w
  let h = type.resizable && Number.isFinite(fixture.h) ? fixture.h! : base.h
  if (lim) {
    w = Math.min(lim.w[1], Math.max(lim.w[0], w))
    h = Math.min(lim.h[1], Math.max(lim.h[0], h))
  }
  // Openings leave a lintel; everything else a hand's width under the ceiling.
  const headroom = type.cuts ? 0.1 : 0.03
  h = Math.min(h, roomHeight - headroom)
  w = Math.min(w, Math.max(0.05, wallLength - 0.12))
  let sill = type.sillEditable && Number.isFinite(fixture.sill) ? fixture.sill! : base.sill
  sill = Math.max(0, Math.min(sill, roomHeight - headroom - h))
  return { w: round(w), h: round(h), sill: round(sill) }
}

/** The .glb a fixture variant draws on capable devices, if it has one. */
export function fixtureModel(fixture: Pick<Fixture, 'kind' | 'variant'>): { model: string; depth: number } | null {
  const v = FIXTURE_TYPES[fixture.kind].variants[variantOf(fixture)]
  return v.model ? { model: v.model, depth: v.depth ?? 0.05 } : null
}

export function fixturePrice(fixture: Pick<Fixture, 'kind' | 'variant'>): number {
  return FIXTURE_TYPES[fixture.kind].variants[variantOf(fixture)].price
}

/** Holes the wall mesh cuts: rectangles, or a rectangle with a round head. */
export interface WallHole {
  /** Centre offset along the wall from `a`. */
  t: number
  w: number
  sill: number
  h: number
  arch: boolean
}

export function holeOf(fixture: Fixture, roomHeight: number, wallLength: number): WallHole | null {
  if (!FIXTURE_TYPES[fixture.kind].cuts) return null
  const d = fixtureDims(fixture, roomHeight, wallLength)
  return {
    t: fixture.t,
    w: d.w,
    sill: d.sill,
    h: d.h,
    arch: fixture.kind === 'opening' && variantOf(fixture) === 'arch',
  }
}

/** Reaches the floor, so the skirting board stops either side of it. */
export function breaksSkirting(fixture: Fixture, roomHeight: number): boolean {
  return FIXTURE_TYPES[fixture.kind].cuts && fixtureDims(fixture, roomHeight).sill < 0.09
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000
}
