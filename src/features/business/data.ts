import { PRODUCTS, type Product } from '@/features/catalog/data'

/**
 * Static helpers for the store side. Everything a store owns — its profile,
 * products, orders and numbers — comes from the API (`./api.ts`); nothing in
 * the dashboard is sample data any more.
 *
 * What is left here:
 * - `BRAND_PRESETS`: the colour swatches offered on /business/branding;
 * - `UPLOAD_RULES`: the limits the server enforces, mirrored for the form;
 * - `getStore(slug)`: the catalog's fictional demo vendors ("Demo Atelier",
 *   "Demo Woodworks", "Demo Light & Green"), so a seller link on a demo
 *   catalog piece still opens a store page. They stand for no real company.
 */

export const BRAND_PRESETS: Array<{ id: string; color: string }> = [
  { id: 'clay', color: '#C6552F' },
  { id: 'forest', color: '#3F5147' },
  { id: 'brass', color: '#B4832A' },
  { id: 'indigo', color: '#4E5A6B' },
  { id: 'plum', color: '#6B3F5A' },
  { id: 'ink', color: '#2A1D16' },
]

/** Mirrors server/business.js. */
export const UPLOAD_RULES = {
  images: { types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * 1024 * 1024, maxCount: 8 },
  price: { minUzs: 0, maxUzs: 100_000_000_000 },
  dimensions: { minCm: 1, maxCm: 2000 },
} as const

export interface StorePayload {
  slug: string
  name: string
  products: Product[]
}

/** A catalog demo vendor by slug, or null. Real stores come from `GET /api/store/:slug`. */
export function getStore(slug: string | undefined): StorePayload | null {
  if (!slug) return null
  const products = PRODUCTS.filter((p) => p.vendorSlug === slug)
  if (!products.length) return null
  return { slug, name: products[0].brand, products }
}
