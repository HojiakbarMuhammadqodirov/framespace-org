import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'

import { PRODUCTS, getProduct, type Product } from './data'

/**
 * The marketplace half of the catalog: what stores publish themselves.
 *
 * `GET /api/catalog/store-products` answers in the same `Product` shape as
 * `./data` plus `source: 'store'`, a plain-text `name` / `description`, the
 * store's own `images` and its `storeId`. The curated rows in `./data` always
 * show; store rows are added when the API answers and silently skipped when
 * it does not, so the page never goes empty because the server is down.
 */

export function isStoreProduct(product: Product): boolean {
  return product.source === 'store'
}

/** The display name: plain text for a store's listing, an i18n key otherwise. */
export function productName(product: Product, t: TFunction): string {
  return isStoreProduct(product) ? product.name || product.slug : t(`catalog.products.${product.nameKey}.name`)
}

/** The short description under the name. */
export function productBlurb(product: Product, t: TFunction): string {
  return isStoreProduct(product) ? product.description || '' : t(`catalog.products.${product.nameKey}.blurb`)
}

/** Fill whatever a store row may leave out, so the components can trust the shape. */
function normalise(row: Partial<Product> & { id: string }): Product {
  return {
    slug: row.id,
    nameKey: '',
    brand: '',
    vendorSlug: '',
    category: 'other',
    style: 'minimalist',
    rooms: [],
    priceUzs: 0,
    compareAtUzs: null,
    currency: 'UZS',
    model: 'armchair',
    modelUrl: null,
    imageUrl: null,
    asset: null,
    modelStatus: 'missing',
    modelBytes: 0,
    palette: PRODUCTS[0].palette,
    weightKg: 0,
    materialKeys: [],
    colorKey: '',
    inStock: false,
    leadTimeDays: 7,
    rating: 0,
    reviews: 0,
    placements: 0,
    views: 0,
    featured: false,
    createdAt: new Date(0).toISOString(),
    images: [],
    ...row,
    dimensions: {
      widthCm: Number(row.dimensions?.widthCm) || 0,
      depthCm: Number(row.dimensions?.depthCm) || 0,
      heightCm: Number(row.dimensions?.heightCm) || 0,
    },
    source: 'store',
  } as Product
}

let listCache: Promise<Product[]> | null = null

/** Every published store product, or `[]` when the API is unreachable. Cached per page load. */
export function fetchStoreProducts(): Promise<Product[]> {
  listCache ??= fetch('/api/catalog/store-products', { credentials: 'include' })
    .then((res) => (res.ok ? res.json() : { items: [] }))
    .then((body: { items?: unknown }) =>
      Array.isArray(body.items)
        ? body.items
            .filter((row): row is Product => Boolean(row && typeof row === 'object' && typeof (row as Product).id === 'string'))
            .map(normalise)
        : [],
    )
    .catch(() => {
      listCache = null // try again on the next visit
      return []
    })
  return listCache
}

/** One store product by id or slug, or null (unknown, unpublished, or the API is down). */
export async function fetchStoreProduct(idOrSlug: string): Promise<Product | null> {
  const listed = (await (listCache ?? Promise.resolve([] as Product[]))).find(
    (p) => p.id === idOrSlug || p.slug === idOrSlug,
  )
  if (listed) return listed
  try {
    const res = await fetch(`/api/catalog/store-products/${encodeURIComponent(idOrSlug)}`, { credentials: 'include' })
    if (!res.ok) return null
    const body = (await res.json()) as { product?: Product }
    return body.product && typeof body.product.id === 'string' ? normalise(body.product) : null
  } catch {
    return null
  }
}

/** The curated catalog followed by every store's listings. */
export function useCatalogProducts(): { products: Product[]; storeCount: number; loading: boolean } {
  const [store, setStore] = useState<Product[] | null>(null)
  useEffect(() => {
    let live = true
    void fetchStoreProducts().then((rows) => {
      if (live) setStore(rows)
    })
    return () => {
      live = false
    }
  }, [])
  const rows = store ?? []
  return {
    products: rows.length ? [...PRODUCTS, ...rows] : PRODUCTS,
    storeCount: rows.length,
    loading: store === null,
  }
}

type Lookup = { status: 'loading' | 'ready' | 'missing'; product: Product | null }

/** `/catalog/:id`: a curated piece synchronously, else a store's listing from the API. */
export function useCatalogProduct(idOrSlug: string | undefined): Lookup {
  const local = getProduct(idOrSlug)
  const [remote, setRemote] = useState<{ key: string; product: Product | null } | null>(null)
  useEffect(() => {
    if (local || !idOrSlug) return
    let live = true
    void fetchStoreProduct(idOrSlug).then((product) => {
      if (live) setRemote({ key: idOrSlug, product })
    })
    return () => {
      live = false
    }
  }, [idOrSlug, local])
  if (local) return { status: 'ready', product: local }
  if (!idOrSlug) return { status: 'missing', product: null }
  if (!remote || remote.key !== idOrSlug) return { status: 'loading', product: null }
  return remote.product ? { status: 'ready', product: remote.product } : { status: 'missing', product: null }
}

/** Same style first, then same category, then most placed — from any pool. */
export function relatedFrom(product: Product, pool: Product[], limit = 3): Product[] {
  const score = (other: Product) =>
    (other.style === product.style ? 2 : 0) + (other.category === product.category ? 1 : 0)
  return pool
    .filter((p) => p.id !== product.id)
    .sort((a, b) => score(b) - score(a) || b.placements - a.placements)
    .slice(0, limit)
}

/** Fire-and-forget `POST /api/events` for a store product. Never throws. */
export function trackStoreView(product: Product): void {
  if (!isStoreProduct(product)) return
  try {
    void fetch('/api/events', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'view', productId: product.id, storeId: product.storeId }),
    }).catch(() => {})
  } catch {
    /* counters are best effort */
  }
}
