import { CATALOG } from '@/features/room-builder/catalog'
import {
  isRealModelId,
  productImageUrl,
  realModel,
  realModelSourceUrl,
  realModelUrl,
  type RealModelId,
} from '@/three/furniture/assets'
import type { ProductModelKey, ProductPalette } from '@/three/ProductViewer'

/**
 * The public catalog, as typed local data.
 *
 * ## There is no catalog API
 *
 * `server/` exposes four routes and none of them is a catalog:
 * `GET /api/health`, `GET /api/angles`, `POST /api/render`, `POST /api/contact`.
 * There is no product table, no model storage and no search index, so nothing
 * on `/catalog` is live and the UI says so on the page rather than pretending.
 *
 * ## What replaces this module
 *
 * | export                | endpoint that should replace it                                        |
 * | --------------------- | ---------------------------------------------------------------------- |
 * | `PRODUCTS` (list)     | `GET /api/catalog/products?category=&style=&room=&minUzs=&maxUzs=&sort=&cursor=` |
 * | `getProduct(id)`      | `GET /api/catalog/products/:id`                                        |
 * | `relatedProducts(id)` | `GET /api/catalog/products/:id/related`                                |
 * | `CATEGORIES`          | `GET /api/catalog/facets` (counts come from the same response)          |
 * | `PRICE_BOUNDS`        | `GET /api/catalog/facets` → `price.{min,max}`                           |
 *
 * The shapes below are what those responses should return verbatim — the same
 * field names, the same units, the same closed enums — so swapping the import
 * for a fetch is the only change the components need. Filtering and sorting
 * live in `./filters` precisely so they can move to the query string later.
 *
 * ## Every product is a real model
 *
 * Each row is a real, modelled piece of furniture: a CC0 asset from Poly
 * Haven, optimised into `/public/models/<asset>.glb` (true to size, so
 * `dimensions` are measured, not invented) with a clean product shot in
 * `/public/products/<asset>.webp`. The asset registry is
 * `src/three/furniture/assets.ts`; sources and licences are in
 * docs/MODELS.md and `/public/models/CREDITS.txt`.
 *
 * Prices are realistic Tashkent retail for comparable pieces; ratings, views
 * and placements are demo numbers. The stores are fictional demo stores —
 * they do not stand for any real company.
 *
 * `imageUrl` is the reference image for AI placement: send it with the room
 * photo so the image model inserts THIS piece, at `dimensions`, rather than
 * inventing one. `modelUrl` is what the 3D viewers load. A store's own
 * upload (or an image-to-3D result) fills the same fields with
 * `asset.provider` set accordingly — see docs/MODELS.md.
 *
 * Units and conventions:
 * - money is **integer UZS**, never a float and never a formatted string;
 * - dimensions are **centimetres**, weight is **kilograms**;
 * - `createdAt` / `updatedAt` are ISO-8601 UTC;
 * - display names and blurbs are **i18n keys**, not prose. A real endpoint
 *   returns them already localised from `Accept-Language`; keeping them in
 *   `src/i18n/sections/catalog.ts` means the demo honours the same rule the
 *   rest of the app follows — every visible string goes through `t()`.
 */

/* ------------------------------------------------------------------- enums */

/**
 * The closed enum from the render contract — `brief.furniture[].category` in
 * `POST /api/render` (docs/API-INVENTORY.md §3, `server/claude.js`). The
 * catalog reuses it verbatim so an AI-generated shopping list can be resolved
 * against real stock without a mapping table.
 */
export const CATEGORIES = [
  'seating',
  'table',
  'storage',
  'bed',
  'lighting',
  'rug',
  'textiles',
  'wall-decor',
  'plants',
  'paint-and-finishes',
  'other',
] as const

export type ProductCategory = (typeof CATEGORIES)[number]

/** Mirrors the eight style names in `src/lib/styles.js`, which are contract. */
export const STYLE_KEYS = [
  'scandinavian',
  'japandi',
  'minimalist',
  'midCentury',
  'industrial',
  'bohemian',
  'modernLuxe',
  'coastal',
] as const

export type ProductStyle = (typeof STYLE_KEYS)[number]

export const ROOM_KEYS = [
  'living',
  'bedroom',
  'dining',
  'kitchen',
  'office',
  'hallway',
  'kids',
] as const

export type RoomType = (typeof ROOM_KEYS)[number]

export const SORT_KEYS = [
  'featured',
  'priceAsc',
  'priceDesc',
  'newest',
  'placements',
] as const

export type SortKey = (typeof SORT_KEYS)[number]

/** Pipeline state of the piece's 3D asset. Drives the badge on every card. */
export type ModelStatus = 'ready' | 'processing' | 'missing'

/* ------------------------------------------------------------------ shapes */

export interface ProductDimensions {
  widthCm: number
  depthCm: number
  heightCm: number
  /** Seating and beds only. */
  seatHeightCm?: number
}

/** Where a product's 3D asset and product shot come from, and under which licence. */
export interface ProductAsset {
  /**
   * `polyhaven` / `khronos`: a curated open asset shipped in /public/models.
   * `vendor-upload`: a .glb the store uploaded. `image-to-3d`: generated from
   * the store's photos by an image-to-3D API.
   */
  provider: 'polyhaven' | 'khronos' | 'vendor-upload' | 'image-to-3d'
  /** Provider-side id; for Poly Haven also the file name in /public/models. */
  id: string
  title: string
  author: string
  licence: 'CC0-1.0' | 'CC-BY-4.0' | 'vendor-owned'
  sourceUrl: string | null
}

export interface Product {
  id: string
  /** URL segment. `/catalog/:id` accepts either this or `id`. */
  slug: string
  /** i18n key suffix under `catalog.products.<nameKey>`. */
  nameKey: string
  brand: string
  vendorSlug: string
  category: ProductCategory
  style: ProductStyle
  rooms: RoomType[]
  /** Integer UZS. */
  priceUzs: number
  /** Integer UZS, or null when the piece has never been discounted. */
  compareAtUzs: number | null
  currency: 'UZS'
  /**
   * What `ProductViewer` draws: a real-model id (loads `modelUrl`) or, for a
   * piece with no model yet, a code-built stand-in key.
   */
  model: ProductModelKey
  /** `/models/<asset>.glb`: meshopt + WebP, true to size, front facing +Z. Null without a model. */
  modelUrl: string | null
  /**
   * `/products/<asset>.webp`: 800 px shot of the whole piece on white. The
   * reference image for AI placement into a user's photo. Null without one.
   */
  imageUrl: string | null
  /** Provenance and licence of the model and image. */
  asset: ProductAsset | null
  modelStatus: ModelStatus
  /** Byte size the eventual `.glb` is budgeted at — shown in the vendor table. */
  modelBytes: number
  palette: ProductPalette
  dimensions: ProductDimensions
  weightKg: number
  /** i18n key suffixes under `catalog.materials.*`. */
  materialKeys: string[]
  /** i18n key suffix under `catalog.colors.*`. */
  colorKey: string
  inStock: boolean
  leadTimeDays: number
  rating: number
  reviews: number
  /** Times a visitor dropped this piece into their own room. The metric. */
  placements: number
  views: number
  /** Gets a wider cell in the bento grid. */
  featured: boolean
  createdAt: string
  /**
   * Where the row comes from. Absent on the curated catalog below; `'store'`
   * on a store's own listing from `GET /api/catalog/store-products`, which
   * carries its name and description as plain text (not i18n keys) and its
   * own photos. See `./store.ts`.
   */
  source?: 'catalog' | 'store'
  name?: string
  description?: string
  images?: string[]
  storeId?: string
}

/* ---------------------------------------------------------------- palettes */

/* Palettes are raw material for the WebGL scene, the same way `ROOM_STYLES` in
   HeroRoom.tsx is: they describe a physical product's finish, not the UI, so
   they are hex here and never leak into CSS. */
const P = {
  clayLinen: {
    body: '#C2714B',
    accent: '#8E4A2E',
    wood: '#8A6244',
    metal: '#8E8579',
    fabric: '#E4D9CB',
    neutral: '#F0E7DA',
  },
  paleOak: {
    body: '#E6DCCB',
    accent: '#B9A88F',
    wood: '#CBB394',
    metal: '#9A9186',
    fabric: '#F2ECE1',
    neutral: '#FAF5EC',
  },
  deepClay: {
    body: '#6B4A35',
    accent: '#A9603F',
    wood: '#4A3529',
    metal: '#7A5A2E',
    fabric: '#C9B49A',
    neutral: '#E9DFD0',
  },
  walnut: {
    body: '#7A5136',
    accent: '#C6552F',
    wood: '#5A3A27',
    metal: '#8E8579',
    fabric: '#D8CBBA',
    neutral: '#EFE8DD',
  },
  stone: {
    body: '#D5CEC2',
    accent: '#8E8579',
    wood: '#A98F72',
    metal: '#6F6A63',
    fabric: '#EDE6DB',
    neutral: '#F6F1E9',
  },
  sage: {
    body: '#7E8C6E',
    accent: '#5C6E55',
    wood: '#A67B5B',
    metal: '#8E8579',
    fabric: '#DDE1D3',
    neutral: '#F1F0E7',
  },
  indigo: {
    body: '#4E5A6B',
    accent: '#C6552F',
    wood: '#6B4A35',
    metal: '#B0A99C',
    fabric: '#CED6DF',
    neutral: '#EDEFF2',
  },
  brass: {
    body: '#B4832A',
    accent: '#8A6214',
    wood: '#6B4A35',
    metal: '#C8A24E',
    fabric: '#E4D9CB',
    neutral: '#FBF1DC',
  },
  ecru: {
    body: '#EFE8DD',
    accent: '#C6552F',
    wood: '#C9B49A',
    metal: '#9A9186',
    fabric: '#F6F1E9',
    neutral: '#FFFDF7',
  },
  terracotta: {
    body: '#A8452F',
    accent: '#E4D9CB',
    wood: '#6B4A35',
    metal: '#8E8579',
    fabric: '#C08A63',
    neutral: '#F2E2CB',
  },
} satisfies Record<string, ProductPalette>

/* ----------------------------------------------------------------- vendors */

/**
 * Fictional demo stores. They exist so the store page, the seller link and the
 * vendor filter have something to show; none of them is a real company.
 */
const VENDORS = {
  atelier: { brand: 'Demo Atelier', vendorSlug: 'demo-atelier' },
  workshop: { brand: 'Demo Woodworks', vendorSlug: 'demo-woodworks' },
  light: { brand: 'Demo Light & Green', vendorSlug: 'demo-light-green' },
} as const

/* ---------------------------------------------------------------- the list */

type RealFields =
  | 'model'
  | 'modelUrl'
  | 'imageUrl'
  | 'asset'
  | 'modelStatus'
  | 'modelBytes'
  | 'dimensions'
  | 'currency'

type RealInput = Omit<Product, RealFields> & { seatHeightCm?: number }

/**
 * A catalog row for a real model: everything that follows from the asset
 * (urls, credit, byte size, measured dimensions) is filled in from the
 * registry, so the numbers on the page and the model in the viewer agree.
 */
function real(assetId: RealModelId, input: RealInput): Product {
  const spec = realModel(assetId)
  const { seatHeightCm, ...rest } = input
  return {
    ...rest,
    currency: 'UZS',
    model: assetId,
    modelUrl: realModelUrl(assetId),
    imageUrl: productImageUrl(assetId),
    asset: {
      provider: 'polyhaven',
      id: assetId,
      title: spec.title,
      author: spec.author,
      licence: 'CC0-1.0',
      sourceUrl: realModelSourceUrl(assetId),
    },
    modelStatus: 'ready',
    modelBytes: spec.bytes,
    dimensions: {
      widthCm: Math.round(spec.dims.w),
      depthCm: Math.round(spec.dims.d),
      heightCm: Math.round(spec.dims.h),
      ...(seatHeightCm ? { seatHeightCm } : {}),
    },
  }
}

/** `GET /api/catalog/products` → `{ items: Product[], nextCursor: string | null }`. */
export const PRODUCTS: Product[] = [
  real('sofa_02', {
    id: 'fs-sofa-bahor',
    slug: 'bahor-charm-chesterfild-divan',
    nameKey: 'sofaBahor',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'modernLuxe',
    rooms: ['living'],
    priceUzs: 8_900_000,
    compareAtUzs: 10_400_000,
    palette: P.deepClay,
    seatHeightCm: 44,
    weightKg: 58,
    materialKeys: ['leather', 'walnut', 'foam'],
    colorKey: 'black',
    inStock: true,
    leadTimeDays: 14,
    rating: 4.7,
    reviews: 128,
    placements: 3421,
    views: 41_200,
    featured: true,
    createdAt: '2026-02-11T09:00:00Z',
  }),
  real('sofa_03', {
    id: 'fs-sofa-registon',
    slug: 'registon-viktoriancha-divan',
    nameKey: 'sofaRegiston',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'modernLuxe',
    rooms: ['living'],
    priceUzs: 14_500_000,
    compareAtUzs: null,
    palette: P.walnut,
    seatHeightCm: 46,
    weightKg: 96,
    materialKeys: ['leather', 'walnut', 'cotton'],
    colorKey: 'brown',
    inStock: true,
    leadTimeDays: 28,
    rating: 4.9,
    reviews: 41,
    placements: 2764,
    views: 38_900,
    featured: true,
    createdAt: '2026-01-19T09:00:00Z',
  }),
  real('modern_arm_chair_01', {
    id: 'fs-chair-chinor',
    slug: 'chinor-eman-kreslo',
    nameKey: 'chairChinor',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'scandinavian',
    rooms: ['living', 'office'],
    priceUzs: 4_200_000,
    compareAtUzs: null,
    palette: P.paleOak,
    seatHeightCm: 42,
    weightKg: 16,
    materialKeys: ['oak', 'leather', 'foam'],
    colorKey: 'black',
    inStock: true,
    leadTimeDays: 7,
    rating: 4.5,
    reviews: 64,
    placements: 1980,
    views: 22_700,
    featured: false,
    createdAt: '2026-03-02T09:00:00Z',
  }),
  real('mid_century_lounge_chair', {
    id: 'fs-chair-samo',
    slug: 'samo-aylanma-kreslo',
    nameKey: 'chairSamo',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'midCentury',
    rooms: ['living', 'office'],
    priceUzs: 7_800_000,
    compareAtUzs: 8_600_000,
    palette: P.clayLinen,
    seatHeightCm: 45,
    weightKg: 27,
    materialKeys: ['leather', 'walnut', 'steel'],
    colorKey: 'brown',
    inStock: true,
    leadTimeDays: 12,
    rating: 4.8,
    reviews: 77,
    placements: 2655,
    views: 30_100,
    featured: true,
    createdAt: '2026-03-18T09:00:00Z',
  }),
  real('ArmChair_01', {
    id: 'fs-chair-saroy',
    slug: 'saroy-klassik-kreslo',
    nameKey: 'chairSaroy',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'modernLuxe',
    rooms: ['living', 'bedroom'],
    priceUzs: 5_600_000,
    compareAtUzs: null,
    palette: P.stone,
    seatHeightCm: 45,
    weightKg: 21,
    materialKeys: ['walnut', 'linen', 'foam'],
    colorKey: 'stone',
    inStock: true,
    leadTimeDays: 18,
    rating: 4.6,
    reviews: 33,
    placements: 1210,
    views: 14_800,
    featured: false,
    createdAt: '2026-02-27T09:00:00Z',
  }),
  real('Ottoman_01', {
    id: 'fs-ottoman-tosh',
    slug: 'tosh-charm-puf',
    nameKey: 'ottomanTosh',
    ...VENDORS.atelier,
    category: 'seating',
    style: 'midCentury',
    rooms: ['living'],
    priceUzs: 2_300_000,
    compareAtUzs: null,
    palette: P.deepClay,
    weightKg: 19,
    materialKeys: ['leather', 'foam'],
    colorKey: 'brown',
    inStock: true,
    leadTimeDays: 9,
    rating: 4.4,
    reviews: 51,
    placements: 1325,
    views: 13_900,
    featured: false,
    createdAt: '2026-04-04T09:00:00Z',
  }),
  real('dining_chair_02', {
    id: 'fs-chair-oqshom',
    slug: 'oqshom-ovqat-stuli',
    nameKey: 'chairOqshom',
    ...VENDORS.workshop,
    category: 'seating',
    style: 'modernLuxe',
    rooms: ['dining'],
    priceUzs: 1_450_000,
    compareAtUzs: null,
    palette: P.deepClay,
    seatHeightCm: 47,
    weightKg: 8,
    materialKeys: ['leather', 'walnut', 'foam'],
    colorKey: 'brown',
    inStock: true,
    leadTimeDays: 10,
    rating: 4.5,
    reviews: 92,
    placements: 1764,
    views: 19_300,
    featured: false,
    createdAt: '2026-03-09T09:00:00Z',
  }),
  real('painted_wooden_chair_01', {
    id: 'fs-chair-qishloq',
    slug: 'qishloq-oq-stul',
    nameKey: 'chairQishloq',
    ...VENDORS.workshop,
    category: 'seating',
    style: 'coastal',
    rooms: ['dining', 'kitchen'],
    priceUzs: 680_000,
    compareAtUzs: 790_000,
    palette: P.ecru,
    seatHeightCm: 46,
    weightKg: 5,
    materialKeys: ['pine'],
    colorKey: 'white',
    inStock: true,
    leadTimeDays: 5,
    rating: 4.3,
    reviews: 140,
    placements: 1488,
    views: 16_200,
    featured: false,
    createdAt: '2026-04-12T09:00:00Z',
  }),
  real('bar_chair_round_01', {
    id: 'fs-stool-chorraha',
    slug: 'chorraha-bar-kursisi',
    nameKey: 'stoolChorraha',
    ...VENDORS.workshop,
    category: 'seating',
    style: 'industrial',
    rooms: ['kitchen', 'dining'],
    priceUzs: 890_000,
    compareAtUzs: null,
    palette: P.walnut,
    seatHeightCm: 75,
    weightKg: 6,
    materialKeys: ['walnut'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 6,
    rating: 4.4,
    reviews: 58,
    placements: 940,
    views: 10_400,
    featured: false,
    createdAt: '2026-04-20T09:00:00Z',
  }),
  real('coffee_table_round_01', {
    id: 'fs-table-marmar',
    slug: 'marmar-dumaloq-jurnal-stoli',
    nameKey: 'tableMarmar',
    ...VENDORS.workshop,
    category: 'table',
    style: 'minimalist',
    rooms: ['living'],
    priceUzs: 4_700_000,
    compareAtUzs: null,
    palette: P.stone,
    weightKg: 38,
    materialKeys: ['marble', 'steel'],
    colorKey: 'white',
    inStock: true,
    leadTimeDays: 10,
    rating: 4.6,
    reviews: 52,
    placements: 1408,
    views: 18_300,
    featured: false,
    createdAt: '2026-03-14T09:00:00Z',
  }),
  real('modern_coffee_table_01', {
    id: 'fs-table-sahro',
    slug: 'sahro-tosh-jurnal-stoli',
    nameKey: 'tableSahro',
    ...VENDORS.workshop,
    category: 'table',
    style: 'japandi',
    rooms: ['living'],
    priceUzs: 3_400_000,
    compareAtUzs: null,
    palette: P.paleOak,
    weightKg: 29,
    materialKeys: ['stone', 'oak'],
    colorKey: 'stone',
    inStock: true,
    leadTimeDays: 12,
    rating: 4.5,
    reviews: 37,
    placements: 1190,
    views: 14_100,
    featured: false,
    createdAt: '2026-03-28T09:00:00Z',
  }),
  real('modern_coffee_table_02', {
    id: 'fs-table-girih',
    slug: 'girih-naqshli-jurnal-stoli',
    nameKey: 'tableGirih',
    ...VENDORS.workshop,
    category: 'table',
    style: 'modernLuxe',
    rooms: ['living'],
    priceUzs: 5_900_000,
    compareAtUzs: 6_700_000,
    palette: P.walnut,
    weightKg: 44,
    materialKeys: ['walnut', 'stone'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 21,
    rating: 4.8,
    reviews: 29,
    placements: 2240,
    views: 27_600,
    featured: true,
    createdAt: '2026-02-15T09:00:00Z',
  }),
  real('side_table_01', {
    id: 'fs-table-yonbosh',
    slug: 'yonbosh-eman-stolcha',
    nameKey: 'sideTableYonbosh',
    ...VENDORS.workshop,
    category: 'table',
    style: 'scandinavian',
    rooms: ['living', 'bedroom'],
    priceUzs: 950_000,
    compareAtUzs: null,
    palette: P.paleOak,
    weightKg: 7,
    materialKeys: ['oak'],
    colorKey: 'sand',
    inStock: true,
    leadTimeDays: 4,
    rating: 4.4,
    reviews: 88,
    placements: 1102,
    views: 12_700,
    featured: false,
    createdAt: '2026-04-06T09:00:00Z',
  }),
  real('side_table_tall_01', {
    id: 'fs-table-minora',
    slug: 'minora-baland-stolcha',
    nameKey: 'tableMinora',
    ...VENDORS.workshop,
    category: 'table',
    style: 'midCentury',
    rooms: ['living', 'hallway'],
    priceUzs: 1_100_000,
    compareAtUzs: null,
    palette: P.walnut,
    weightKg: 5,
    materialKeys: ['walnut', 'brass'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 6,
    rating: 4.3,
    reviews: 24,
    placements: 610,
    views: 8_100,
    featured: false,
    createdAt: '2026-04-15T09:00:00Z',
  }),
  real('round_wooden_table_02', {
    id: 'fs-table-davra',
    slug: 'davra-dumaloq-stol',
    nameKey: 'tableDavra',
    ...VENDORS.workshop,
    category: 'table',
    style: 'industrial',
    rooms: ['dining', 'kitchen'],
    priceUzs: 2_600_000,
    compareAtUzs: null,
    palette: P.deepClay,
    weightKg: 24,
    materialKeys: ['walnut', 'steel'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 14,
    rating: 4.5,
    reviews: 46,
    placements: 1260,
    views: 15_400,
    featured: false,
    createdAt: '2026-03-04T09:00:00Z',
  }),
  real('wooden_table_02', {
    id: 'fs-desk-ustoz',
    slug: 'ustoz-yozuv-stoli',
    nameKey: 'deskUstoz',
    ...VENDORS.workshop,
    category: 'table',
    style: 'scandinavian',
    rooms: ['office', 'kids'],
    priceUzs: 1_900_000,
    compareAtUzs: null,
    palette: P.walnut,
    weightKg: 21,
    materialKeys: ['oak'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 8,
    rating: 4.4,
    reviews: 67,
    placements: 1350,
    views: 16_800,
    featured: false,
    createdAt: '2026-02-21T09:00:00Z',
  }),
  real('dining_table', {
    id: 'fs-table-dasturxon',
    slug: 'dasturxon-ovqat-stoli',
    nameKey: 'tableDasturxon',
    ...VENDORS.workshop,
    category: 'table',
    style: 'bohemian',
    rooms: ['dining', 'kitchen'],
    priceUzs: 6_200_000,
    compareAtUzs: 6_900_000,
    palette: P.walnut,
    weightKg: 52,
    materialKeys: ['oak', 'cotton'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 21,
    rating: 4.6,
    reviews: 87,
    placements: 2210,
    views: 26_400,
    featured: true,
    createdAt: '2026-02-24T09:00:00Z',
  }),
  real('wooden_display_shelves_01', {
    id: 'fs-shelf-toq',
    slug: 'toq-katakli-javon',
    nameKey: 'shelfToq',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'scandinavian',
    rooms: ['living', 'kids', 'office'],
    priceUzs: 2_400_000,
    compareAtUzs: null,
    palette: P.paleOak,
    weightKg: 34,
    materialKeys: ['pine', 'cotton'],
    colorKey: 'sand',
    inStock: true,
    leadTimeDays: 10,
    rating: 4.6,
    reviews: 39,
    placements: 1642,
    views: 15_900,
    featured: false,
    createdAt: '2026-02-05T09:00:00Z',
  }),
  real('drawer_cabinet', {
    id: 'fs-shelf-qator',
    slug: 'qator-tortmali-javon',
    nameKey: 'shelfQator',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'industrial',
    rooms: ['office', 'living'],
    priceUzs: 4_300_000,
    compareAtUzs: null,
    palette: P.paleOak,
    weightKg: 48,
    materialKeys: ['oak', 'steel'],
    colorKey: 'sand',
    inStock: true,
    leadTimeDays: 16,
    rating: 4.5,
    reviews: 26,
    placements: 980,
    views: 11_200,
    featured: false,
    createdAt: '2026-03-22T09:00:00Z',
  }),
  real('modern_wooden_cabinet', {
    id: 'fs-sideboard-sandiq',
    slug: 'sandiq-reykali-komod',
    nameKey: 'sideboardSandiq',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'midCentury',
    rooms: ['living', 'dining'],
    priceUzs: 9_800_000,
    compareAtUzs: 11_200_000,
    palette: P.walnut,
    weightKg: 74,
    materialKeys: ['walnut', 'oak', 'steel'],
    colorKey: 'walnut',
    inStock: false,
    leadTimeDays: 35,
    rating: 4.8,
    reviews: 23,
    placements: 1120,
    views: 12_600,
    featured: true,
    createdAt: '2026-01-08T09:00:00Z',
  }),
  real('steel_frame_shelves_03', {
    id: 'fs-shelf-kitobxon',
    slug: 'kitobxon-polat-stellaj',
    nameKey: 'shelfKitobxon',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'industrial',
    rooms: ['office', 'living'],
    priceUzs: 7_200_000,
    compareAtUzs: null,
    palette: P.walnut,
    weightKg: 86,
    materialKeys: ['steel', 'oak'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 24,
    rating: 4.6,
    reviews: 18,
    placements: 720,
    views: 9_400,
    featured: false,
    createdAt: '2026-04-01T09:00:00Z',
  }),
  real('ClassicNightstand_01', {
    id: 'fs-nightstand-oy',
    slug: 'oy-oymakor-tumba',
    nameKey: 'nightstandOy',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'modernLuxe',
    rooms: ['bedroom'],
    priceUzs: 1_700_000,
    compareAtUzs: null,
    palette: P.deepClay,
    weightKg: 14,
    materialKeys: ['walnut'],
    colorKey: 'brown',
    inStock: true,
    leadTimeDays: 12,
    rating: 4.5,
    reviews: 31,
    placements: 870,
    views: 9_900,
    featured: false,
    createdAt: '2026-03-16T09:00:00Z',
  }),
  real('painted_wooden_nightstand', {
    id: 'fs-nightstand-moviy',
    slug: 'moviy-yotoq-tumbasi',
    nameKey: 'nightstandMoviy',
    ...VENDORS.workshop,
    category: 'storage',
    style: 'coastal',
    rooms: ['bedroom', 'kids'],
    priceUzs: 1_150_000,
    compareAtUzs: null,
    palette: P.indigo,
    weightKg: 11,
    materialKeys: ['pine', 'lacquer'],
    colorKey: 'indigo',
    inStock: true,
    leadTimeDays: 7,
    rating: 4.4,
    reviews: 44,
    placements: 1015,
    views: 11_600,
    featured: false,
    createdAt: '2026-04-08T09:00:00Z',
  }),
  real('GothicBed_01', {
    id: 'fs-bed-osoyish',
    slug: 'osoyish-tort-ustunli-karavot',
    nameKey: 'bedOsoyish',
    ...VENDORS.atelier,
    category: 'bed',
    style: 'modernLuxe',
    rooms: ['bedroom'],
    priceUzs: 16_500_000,
    compareAtUzs: null,
    palette: P.walnut,
    seatHeightCm: 58,
    weightKg: 120,
    materialKeys: ['walnut', 'linen'],
    colorKey: 'walnut',
    inStock: true,
    leadTimeDays: 30,
    rating: 4.8,
    reviews: 96,
    placements: 3010,
    views: 34_800,
    featured: true,
    createdAt: '2026-02-18T09:00:00Z',
  }),
  real('vintage_day_bed', {
    id: 'fs-bed-ipak',
    slug: 'ipak-kunduzgi-sori',
    nameKey: 'bedIpak',
    ...VENDORS.atelier,
    category: 'bed',
    style: 'bohemian',
    rooms: ['living', 'bedroom'],
    priceUzs: 6_900_000,
    compareAtUzs: null,
    palette: P.clayLinen,
    seatHeightCm: 45,
    weightKg: 48,
    materialKeys: ['oak', 'cotton', 'foam'],
    colorKey: 'ecru',
    inStock: true,
    leadTimeDays: 18,
    rating: 4.7,
    reviews: 31,
    placements: 1486,
    views: 17_400,
    featured: false,
    createdAt: '2026-03-06T09:00:00Z',
  }),
  real('modern_ceiling_lamp_01', {
    id: 'fs-lamp-quyosh',
    slug: 'quyosh-shar-osma-chiroq',
    nameKey: 'lampQuyosh',
    ...VENDORS.light,
    category: 'lighting',
    style: 'minimalist',
    rooms: ['dining', 'kitchen'],
    priceUzs: 1_250_000,
    compareAtUzs: null,
    palette: P.ecru,
    weightKg: 2.4,
    materialKeys: ['glass', 'steel'],
    colorKey: 'white',
    inStock: true,
    leadTimeDays: 5,
    rating: 4.5,
    reviews: 142,
    placements: 2890,
    views: 29_100,
    featured: false,
    createdAt: '2026-03-21T09:00:00Z',
  }),
  real('hanging_industrial_lamp', {
    id: 'fs-lamp-ustaxona',
    slug: 'ustaxona-osma-chiroq',
    nameKey: 'lampUstaxona',
    ...VENDORS.light,
    category: 'lighting',
    style: 'industrial',
    rooms: ['kitchen', 'dining', 'hallway'],
    priceUzs: 1_650_000,
    compareAtUzs: null,
    palette: P.sage,
    weightKg: 4.8,
    materialKeys: ['iron', 'glass'],
    colorKey: 'sage',
    inStock: true,
    leadTimeDays: 6,
    rating: 4.4,
    reviews: 61,
    placements: 1320,
    views: 14_700,
    featured: false,
    createdAt: '2026-04-11T09:00:00Z',
  }),
  real('industrial_pipe_lamp', {
    id: 'fs-lamp-shamol',
    slug: 'shamol-stol-chirogi',
    nameKey: 'lampShamol',
    ...VENDORS.light,
    category: 'lighting',
    style: 'industrial',
    rooms: ['office', 'bedroom'],
    priceUzs: 890_000,
    compareAtUzs: 990_000,
    palette: P.indigo,
    weightKg: 2.1,
    materialKeys: ['iron', 'glass'],
    colorKey: 'black',
    inStock: true,
    leadTimeDays: 4,
    rating: 4.6,
    reviews: 74,
    placements: 2115,
    views: 21_500,
    featured: false,
    createdAt: '2026-03-11T09:00:00Z',
  }),
  real('potted_plant_02', {
    id: 'fs-planter-bog',
    slug: 'bog-sopol-tuvakdagi-gul',
    nameKey: 'planterBog',
    ...VENDORS.light,
    category: 'plants',
    style: 'bohemian',
    rooms: ['living', 'office'],
    priceUzs: 480_000,
    compareAtUzs: 560_000,
    palette: P.terracotta,
    weightKg: 9.5,
    materialKeys: ['livePlant', 'terracotta'],
    colorKey: 'terracotta',
    inStock: true,
    leadTimeDays: 3,
    rating: 4.4,
    reviews: 203,
    placements: 1876,
    views: 24_800,
    featured: false,
    createdAt: '2026-04-02T09:00:00Z',
  }),
  real('potted_plant_01', {
    id: 'fs-plant-chinor',
    slug: 'chinor-katta-xonaki-gul',
    nameKey: 'plantChinor',
    ...VENDORS.light,
    category: 'plants',
    style: 'minimalist',
    rooms: ['living', 'hallway'],
    priceUzs: 650_000,
    compareAtUzs: null,
    palette: P.sage,
    weightKg: 14,
    materialKeys: ['livePlant', 'terracotta'],
    colorKey: 'sage',
    inStock: true,
    leadTimeDays: 3,
    rating: 4.5,
    reviews: 118,
    placements: 1542,
    views: 19_000,
    featured: false,
    createdAt: '2026-04-18T09:00:00Z',
  }),
  real('potted_plant_04', {
    id: 'fs-plant-tikan',
    slug: 'tikan-sukkulent',
    nameKey: 'plantTikan',
    ...VENDORS.light,
    category: 'plants',
    style: 'minimalist',
    rooms: ['office', 'kitchen'],
    priceUzs: 120_000,
    compareAtUzs: null,
    palette: P.stone,
    weightKg: 0.8,
    materialKeys: ['livePlant', 'ceramic'],
    colorKey: 'sage',
    inStock: true,
    leadTimeDays: 2,
    rating: 4.6,
    reviews: 260,
    placements: 905,
    views: 12_300,
    featured: false,
    createdAt: '2026-04-22T09:00:00Z',
  }),
  real('ceramic_vase_01', {
    id: 'fs-vase-loy',
    slug: 'loy-sopol-guldon',
    nameKey: 'vaseLoy',
    ...VENDORS.light,
    category: 'other',
    style: 'minimalist',
    rooms: ['living', 'bedroom', 'hallway'],
    priceUzs: 380_000,
    compareAtUzs: null,
    palette: P.ecru,
    weightKg: 1.6,
    materialKeys: ['ceramic'],
    colorKey: 'white',
    inStock: true,
    leadTimeDays: 3,
    rating: 4.3,
    reviews: 97,
    placements: 742,
    views: 9_600,
    featured: false,
    createdAt: '2026-04-09T09:00:00Z',
  }),
  real('throw_pillows_01', {
    id: 'fs-cushions-olov',
    slug: 'olov-yostiqchalar',
    nameKey: 'cushionsOlov',
    ...VENDORS.atelier,
    category: 'textiles',
    style: 'bohemian',
    rooms: ['living', 'bedroom'],
    priceUzs: 420_000,
    compareAtUzs: null,
    palette: P.terracotta,
    weightKg: 1.4,
    materialKeys: ['cotton'],
    colorKey: 'terracotta',
    inStock: true,
    leadTimeDays: 4,
    rating: 4.5,
    reviews: 112,
    placements: 1042,
    views: 14_100,
    featured: false,
    createdAt: '2026-03-25T09:00:00Z',
  }),
  real('ornate_mirror_01', {
    id: 'fs-mirror-ganch',
    slug: 'ganch-oymakor-oyna',
    nameKey: 'mirrorGanch',
    ...VENDORS.light,
    category: 'wall-decor',
    style: 'modernLuxe',
    rooms: ['hallway', 'living'],
    priceUzs: 2_900_000,
    compareAtUzs: null,
    palette: P.brass,
    weightKg: 9,
    materialKeys: ['glass', 'brass'],
    colorKey: 'brass',
    inStock: true,
    leadTimeDays: 12,
    rating: 4.8,
    reviews: 17,
    placements: 624,
    views: 8_900,
    featured: false,
    createdAt: '2026-02-01T09:00:00Z',
  }),

]

/* ----------------------------------------------------------------- derived */

/** `GET /api/catalog/facets` → `price: { minUzs, maxUzs }`. */
export const PRICE_BOUNDS = {
  minUzs: PRODUCTS.reduce((min, p) => Math.min(min, p.priceUzs), Infinity),
  maxUzs: PRODUCTS.reduce((max, p) => Math.max(max, p.priceUzs), 0),
}

/** Facet counts, as `GET /api/catalog/facets` would return them. */
export function categoryCounts(source: Product[] = PRODUCTS): Record<ProductCategory, number> {
  const out = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<ProductCategory, number>
  for (const product of source) if (product.category in out) out[product.category] += 1
  return out
}

/** `GET /api/catalog/products/:id` — accepts the id or the slug. */
export function getProduct(idOrSlug: string | undefined): Product | undefined {
  if (!idOrSlug) return undefined
  return PRODUCTS.find((p) => p.id === idOrSlug || p.slug === idOrSlug)
}

/** `GET /api/catalog/products/:id/related` — same style first, then category. */
export function relatedProducts(id: string, limit = 3): Product[] {
  const product = getProduct(id)
  if (!product) return PRODUCTS.slice(0, limit)
  const score = (other: Product) =>
    (other.style === product.style ? 2 : 0) + (other.category === product.category ? 1 : 0)
  return PRODUCTS.filter((p) => p.id !== product.id)
    .sort((a, b) => score(b) - score(a) || b.placements - a.placements)
    .slice(0, limit)
}

/** Every product a given vendor lists — the business dashboard's product set. */
export function productsByVendor(vendorSlug: string): Product[] {
  return PRODUCTS.filter((p) => p.vendorSlug === vendorSlug)
}

/* ---------------------------------------------------------------- finishes */

/** Every finish the stand-in models can be shown in. i18n: `catalog.finishes.<key>`. */
export const FINISHES = P
export type FinishKey = keyof typeof P

const FINISH_ORDER = Object.keys(P) as FinishKey[]

/**
 * The finishes a piece is offered in: its own first, then three neighbours on
 * the palette wheel. Deterministic per product, so a shared link and a reload
 * show the same choice. A real `GET /api/catalog/products/:id` returns
 * `variants[]` instead.
 */
export function finishesFor(product: Product, limit = 4): Array<{ key: FinishKey; palette: ProductPalette }> {
  const own = FINISH_ORDER.find((key) => P[key] === product.palette) ?? FINISH_ORDER[0]
  // A real model's finish is in its textures: there is nothing to recolour.
  if (isRealModelId(product.model)) return [{ key: own, palette: P[own] }]
  const seed = product.id.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  const rest = FINISH_ORDER.filter((key) => key !== own)
  const picks: FinishKey[] = [own]
  for (let i = 0; picks.length < Math.min(limit, FINISH_ORDER.length); i += 1) {
    const key = rest[(seed + i * 3) % rest.length]
    if (!picks.includes(key)) picks.push(key)
  }
  return picks.map((key) => ({ key, palette: P[key] }))
}

/* ------------------------------------------------------------ room builder */

/**
 * Which piece in the 3D room builder (`features/room-builder/catalog.ts`)
 * places this product. A real model maps to the builder entry that loads the
 * same `.glb`, so the piece in the room is this exact product at its real
 * size. Pieces the builder cannot stand on the floor (pendants, wall mirrors,
 * vases, cushions) fall back to the photo flow.
 */
const BUILDER_PIECE: Partial<Record<string, string>> = {
  sofa: 'sofa3',
  armchair: 'armchair',
  diningTable: 'diningTable',
  coffeeTable: 'coffeeTable',
  shelf: 'shelf',
  sideboard: 'sideboard',
  bed: 'bed',
  floorLamp: 'floorLamp',
  rug: 'rug',
  planter: 'plant',
}

const BUILDER_BY_MODEL = new Map(
  CATALOG.filter((entry) => entry.model).map((entry) => [entry.model as string, entry.id]),
)

export function builderPieceFor(product: Product): string | null {
  if (isRealModelId(product.model)) return BUILDER_BY_MODEL.get(product.model) ?? null
  return BUILDER_PIECE[product.model] ?? null
}

/**
 * The reference image for placing a product into a photo with the image
 * model: an absolute URL when `origin` is given (a server fetches it), else
 * the site-relative path. Null when the product has no image.
 */
export function referenceImageFor(product: Product, origin?: string): string | null {
  if (!product.imageUrl) return null
  return origin ? new URL(product.imageUrl, origin).toString() : product.imageUrl
}
