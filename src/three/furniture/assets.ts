import type { PrimitiveModelKey } from '../ProductViewer'

/**
 * The real, modelled furniture shipped in `public/models/`.
 *
 * Every entry here is a CC0 asset from Poly Haven (https://polyhaven.com),
 * downloaded at 1k, merged into one `.glb` with WebP textures (≤1024 px) and
 * meshopt geometry (see docs/MODELS.md for the exact command). The id is the
 * Poly Haven asset id and the file name, so any piece can be traced back to
 * its source page: `https://polyhaven.com/a/<id>`.
 *
 * Who reads this:
 * - `ProductViewer` loads the `.glb` for a catalog product whose `model` is
 *   one of these ids, framed by `dims`;
 * - the room builder (`src/three/builder/GlbBody.tsx`) takes `yaw` from here;
 * - `src/features/catalog/data.ts` derives `modelUrl`, `imageUrl` and the
 *   credit line from it.
 *
 * `dims` are the bounding box of the optimised file in centimetres, measured
 * after `yaw` (w = left–right seen from the front, d = front–back, h = up).
 * Poly Haven models are authored at real-world scale in metres, so these are
 * the piece's true dimensions. Every model faces +Z after `yaw`.
 */

export interface RealModelSpec {
  /** The asset's title on Poly Haven. */
  title: string
  author: string
  /** Bounding box in cm, after `yaw`. */
  dims: { w: number; d: number; h: number }
  /** Size of the optimised `.glb`. */
  bytes: number
  tris: number
  /** The code-built stand-in shown while the file streams in (and if it fails). */
  fallback: PrimitiveModelKey
  /** Turn (radians) that brings the model's front round to +Z. */
  yaw?: number
  /** Hangs from the ceiling (pendants): not placeable on the builder floor. */
  hangs?: boolean
}

export const REAL_MODELS = {
  ArmChair_01: {
    title: 'Arm Chair 01',
    author: 'Kirill Sannikov',
    dims: { w: 84.8, d: 76.6, h: 106.5 },
    bytes: 425480,
    tris: 5616,
    fallback: 'armchair',
  },
  bar_chair_round_01: {
    title: 'Bar Chair Round 01',
    author: 'Dairon Sanchez',
    dims: { w: 48.3, d: 48.6, h: 75.1 },
    bytes: 546312,
    tris: 14373,
    fallback: 'armchair',
  },
  ceramic_vase_01: {
    title: 'Ceramic Vase 01',
    author: 'James Ray Cock',
    dims: { w: 20.4, d: 20.4, h: 40 },
    bytes: 102108,
    tris: 9784,
    fallback: 'planter',
  },
  ClassicNightstand_01: {
    title: 'Classic Nightstand 01',
    author: 'Kirill Sannikov',
    dims: { w: 56.8, d: 42.4, h: 70 },
    bytes: 161996,
    tris: 1993,
    fallback: 'sideboard',
  },
  coffee_table_round_01: {
    title: 'Coffee Table Round 01',
    author: 'Ulan Cabanilla',
    dims: { w: 130.1, d: 130.1, h: 49.1 },
    bytes: 192504,
    tris: 3732,
    fallback: 'coffeeTable',
  },
  dining_chair_02: {
    title: 'Dining Chair 02',
    author: 'James Ray Cock',
    dims: { w: 43.4, d: 57.6, h: 97.3 },
    bytes: 265040,
    tris: 17011,
    fallback: 'armchair',
  },
  dining_table: {
    title: 'Dining Table',
    author: 'Aron Łyczek',
    dims: { w: 225.6, d: 139, h: 87.7 },
    bytes: 370348,
    tris: 1038,
    fallback: 'diningTable',
  },
  drawer_cabinet: {
    title: 'Drawer Cabinet',
    author: 'Ulan Cabanilla',
    dims: { w: 114.1, d: 48.8, h: 188.1 },
    bytes: 247792,
    tris: 13543,
    fallback: 'shelf',
  },
  GothicBed_01: {
    title: 'Gothic Bed 01',
    author: 'Kirill Sannikov',
    dims: { w: 149.4, d: 204, h: 153.4 },
    bytes: 401800,
    tris: 18116,
    fallback: 'bed',
  },
  hanging_industrial_lamp: {
    title: 'Hanging Industrial Lamp',
    author: 'Kuutti Siitonen',
    dims: { w: 55, d: 55, h: 135.5 },
    bytes: 503316,
    tris: 9312,
    fallback: 'pendant',
    hangs: true,
  },
  industrial_pipe_lamp: {
    title: 'Industrial Pipe Lamp',
    author: 'Mateusz Sadek',
    dims: { w: 18.3, d: 26.2, h: 36.4 },
    bytes: 346068,
    tris: 7297,
    fallback: 'floorLamp',
  },
  mid_century_lounge_chair: {
    title: 'Mid Century Lounge Chair',
    author: 'Kuutti Siitonen',
    dims: { w: 100.9, d: 119, h: 116.9 },
    bytes: 292748,
    tris: 5800,
    fallback: 'armchair',
  },
  modern_arm_chair_01: {
    title: 'Modern Arm Chair 01',
    author: 'Vibrant Nordic',
    dims: { w: 82, d: 98.7, h: 102.3 },
    bytes: 315264,
    tris: 7029,
    fallback: 'armchair',
  },
  modern_ceiling_lamp_01: {
    title: 'Modern Ceiling Lamp 01',
    author: 'James Ray Cock',
    dims: { w: 43.2, d: 43.2, h: 95.2 },
    bytes: 157440,
    tris: 5456,
    fallback: 'pendant',
    hangs: true,
  },
  modern_coffee_table_01: {
    title: 'Modern Coffee Table 01',
    author: 'Amin',
    dims: { w: 120.2, d: 60, h: 39 },
    bytes: 168436,
    tris: 3832,
    fallback: 'coffeeTable',
    yaw: Math.PI / 2,
  },
  modern_coffee_table_02: {
    title: 'Modern Coffee Table 02',
    author: 'Amin',
    dims: { w: 119.9, d: 120, h: 36.9 },
    bytes: 477740,
    tris: 12749,
    fallback: 'coffeeTable',
  },
  modern_wooden_cabinet: {
    title: 'Modern Wooden Cabinet',
    author: 'Patrik Pangerl',
    dims: { w: 244, d: 52, h: 68 },
    bytes: 425932,
    tris: 19869,
    fallback: 'sideboard',
  },
  ornate_mirror_01: {
    title: 'Ornate Mirror 01',
    author: 'James Ray Cock',
    dims: { w: 48.7, d: 2.6, h: 74.4 },
    bytes: 212304,
    tris: 10621,
    fallback: 'wallPanel',
  },
  Ottoman_01: {
    title: 'Ottoman 01',
    author: 'Caspian Fortune',
    dims: { w: 88.5, d: 62.1, h: 62.4 },
    bytes: 318428,
    tris: 4010,
    fallback: 'armchair',
  },
  painted_wooden_chair_01: {
    title: 'Painted Wooden Chair 01',
    author: 'Kuutti Siitonen',
    dims: { w: 43.2, d: 54, h: 95.6 },
    bytes: 201096,
    tris: 672,
    fallback: 'armchair',
  },
  painted_wooden_nightstand: {
    title: 'Painted Wooden Nightstand',
    author: 'Kirill Sannikov',
    dims: { w: 50.5, d: 50.9, h: 61.6 },
    bytes: 274116,
    tris: 468,
    fallback: 'sideboard',
  },
  potted_plant_01: {
    title: 'Potted Plant 01',
    author: 'Rico Cilliers',
    dims: { w: 58.7, d: 63.4, h: 133.5 },
    bytes: 987776,
    tris: 52866,
    fallback: 'planter',
  },
  potted_plant_02: {
    title: 'Potted Plant 02',
    author: 'Rico Cilliers',
    dims: { w: 70.1, d: 65.7, h: 84.1 },
    bytes: 573448,
    tris: 22133,
    fallback: 'planter',
  },
  potted_plant_04: {
    title: 'Potted Plant 04',
    author: 'James Ray Cock',
    dims: { w: 16.8, d: 18.5, h: 26.7 },
    bytes: 399032,
    tris: 8697,
    fallback: 'planter',
  },
  round_wooden_table_02: {
    title: 'Round Wooden Table 02',
    author: 'Ulan Cabanilla',
    dims: { w: 79.6, d: 79.6, h: 74.6 },
    bytes: 229728,
    tris: 3662,
    fallback: 'diningTable',
  },
  side_table_01: {
    title: 'Side Table 01',
    author: 'James Ray Cock',
    dims: { w: 55, d: 45, h: 55.1 },
    bytes: 188956,
    tris: 2542,
    fallback: 'coffeeTable',
  },
  side_table_tall_01: {
    title: 'Side Table Tall 01',
    author: 'James Ray Cock',
    dims: { w: 38.4, d: 38.4, h: 76.1 },
    bytes: 163324,
    tris: 5538,
    fallback: 'coffeeTable',
  },
  sofa_02: {
    title: 'Sofa 02',
    author: 'Kirill Sannikov',
    dims: { w: 180.7, d: 81.8, h: 71 },
    bytes: 169024,
    tris: 2690,
    fallback: 'sofa',
  },
  sofa_03: {
    title: 'Sofa 03',
    author: 'Fran Calvente',
    dims: { w: 273.1, d: 92.5, h: 111.8 },
    bytes: 296620,
    tris: 7749,
    fallback: 'sofa',
  },
  steel_frame_shelves_03: {
    title: 'Steel Frame Shelves 03',
    author: 'Ulan Cabanilla',
    dims: { w: 235.1, d: 72.1, h: 231.2 },
    bytes: 395020,
    tris: 6367,
    fallback: 'shelf',
  },
  throw_pillows_01: {
    title: 'Throw Pillows 01',
    author: 'Serhii Khromov',
    dims: { w: 94, d: 45.2, h: 45 },
    bytes: 885056,
    tris: 6356,
    fallback: 'curtain',
  },
  vintage_day_bed: {
    title: 'Vintage Day Bed',
    author: 'Aron Łyczek',
    dims: { w: 197.3, d: 85.5, h: 112.7 },
    bytes: 458992,
    tris: 2577,
    fallback: 'sofa',
  },
  wooden_display_shelves_01: {
    title: 'Wooden Display Shelves 01',
    author: 'James Ray Cock',
    dims: { w: 107.8, d: 37.1, h: 155.6 },
    bytes: 169284,
    tris: 2854,
    fallback: 'shelf',
    yaw: Math.PI / 2,
  },
  wooden_table_02: {
    title: 'Wooden Table 02',
    author: 'Serhii Khromov',
    dims: { w: 113.4, d: 70.6, h: 80 },
    bytes: 209288,
    tris: 196,
    fallback: 'diningTable',
  },
} satisfies Record<string, RealModelSpec>

export type RealModelId = keyof typeof REAL_MODELS

export const REAL_MODEL_IDS = Object.keys(REAL_MODELS) as RealModelId[]

export function isRealModelId(value: unknown): value is RealModelId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(REAL_MODELS, value)
}

export function realModel(id: RealModelId): RealModelSpec {
  return REAL_MODELS[id]
}

const BASE = import.meta.env.BASE_URL

/** `/models/<id>.glb` — the optimised model. */
export function realModelUrl(id: RealModelId): string {
  return `${BASE}models/${id}.glb`
}

/**
 * `/products/<id>.webp` — an 800 px product shot of the whole piece on white
 * (Poly Haven's own CC0 render, trimmed and padded). This is the reference
 * image sent to the image model so it places this exact piece in a photo.
 */
export function productImageUrl(id: RealModelId): string {
  return `${BASE}products/${id}.webp`
}

/** The Poly Haven page for the asset. */
export function realModelSourceUrl(id: RealModelId): string {
  return `https://polyhaven.com/a/${id}`
}

/** One-line credit, as printed in public/models/CREDITS.txt. */
export function realModelCredit(id: RealModelId): string {
  const spec: RealModelSpec = REAL_MODELS[id]
  return `“${spec.title}” by ${spec.author}, Poly Haven, CC0 1.0`
}

/** Poly Haven HDRIs in /public/hdri (1k, CC0), by intended use. */
export const HDRI = {
  /** Bright, sunny interior — default daytime. */
  day: 'photo_studio_loft_hall',
  /** Overcast window light, soft and low contrast. */
  overcast: 'lythwood_room',
  /** Low sun through windows, warm — golden hour / sunset. */
  sunset: 'kiara_interior',
  /** Night, warm artificial lamps and fire. */
  night: 'fireplace',
  /** Neutral softbox studio — product shots. */
  studio: 'studio_small_08',
} as const

export type HdriKey = keyof typeof HDRI

export function hdriUrl(key: HdriKey): string {
  return `${BASE}hdri/${HDRI[key]}.hdr`
}
