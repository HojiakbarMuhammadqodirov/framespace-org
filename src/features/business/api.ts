import { useCallback, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import type { ProductCategory, ProductStyle, RoomType } from '@/features/catalog/data'

/**
 * The store side's API client (server/business.js + server/orders.js).
 *
 * Every call is same-origin with the session cookie. Errors come back as
 * `ApiError` carrying the server's `code`, `fields` and top-level paywall
 * fields, so a form can put a message under the right input and a 402 can
 * open the right sheet.
 */

/* ------------------------------------------------------------------ types */

export type ListingState = 'draft' | 'published' | 'archived'
export type ModelState = 'missing' | 'processing' | 'ready' | 'failed'

export interface StoreProfile {
  storeId: string
  slug: string
  name: string
  city: string
  phone: string
  logoUrl: string | null
  /** #RRGGBB */
  brandColor: string
  tagline: string
  about: string
  createdAt?: string
  updatedAt?: string
}

export interface Allowance {
  per: 'month'
  used: number
  total: number
  remaining: number
  period: string
}

export interface ProfileAnswer {
  profile: StoreProfile
  products: number
  models3d: Allowance
  plan: { id: string; status: string | null; renewsAt: string | null; active: boolean }
  imageTo3d: { provider: string; demo: boolean }
  commissionRate: number
}

export interface Dimensions {
  widthCm: number
  depthCm: number
  heightCm: number
  seatHeightCm?: number
}

export interface StoreProduct {
  id: string
  storeId: string
  slug: string
  name: string
  description: string
  category: ProductCategory
  styles: ProductStyle[]
  rooms: RoomType[]
  dimensions: Dimensions
  priceUzs: number
  compareAtUzs: number | null
  stock: number
  leadTimeDays: number
  weightKg: number | null
  images: string[]
  modelUrl: string | null
  modelStatus: ModelState
  modelSource: 'image-to-3d' | 'vendor-upload' | null
  modelJobId: string | null
  modelDemo: boolean
  modelBytes: number
  status: ListingState
  createdAt: string
  updatedAt: string
  stats?: { views: number; placements: number; orders: number }
}

export type ProductInput = Partial<
  Pick<
    StoreProduct,
    | 'name'
    | 'description'
    | 'category'
    | 'styles'
    | 'rooms'
    | 'dimensions'
    | 'priceUzs'
    | 'compareAtUzs'
    | 'stock'
    | 'leadTimeDays'
    | 'images'
    | 'modelUrl'
    | 'status'
  >
>

export interface ModelJob {
  id: string
  productId: string
  provider: string
  demo: boolean
  status: 'queued' | 'running' | 'done' | 'failed'
  progress: number
  modelUrl: string | null
  error: string | null
  createdAt: string
  finishedAt: string | null
}

export interface OrderItem {
  storeId: string
  productId: string
  qty: number
  unitPriceUzs: number
  lineTotalUzs: number
  name?: string
}

export interface StoreOrder {
  id: string
  createdAt: string
  status: string
  customer: { name?: string; email?: string; phone?: string | null }
  note: string
  projectId: string | null
  items: OrderItem[]
  subtotalUzs: number
  commissionRate: number
  commissionUzs: number
}

export interface OrdersAnswer {
  storeId: string
  period: string | null
  orders: StoreOrder[]
  totals: { orders: number; grossUzs: number; commissionUzs: number }
}

export interface CommissionAnswer {
  storeId: string
  period: string
  commissionRate: number
  orders: number
  grossUzs: number
  commissionUzs: number
  subscription: { planId: string; priceUsd: number; interval: string; active: boolean }
  status: 'accruing' | 'due'
}

export interface AnalyticsDay {
  date: string
  views: number
  placements: number
  orders: number
}

export interface AnalyticsAnswer {
  days: number
  series: AnalyticsDay[]
  totals: { views: number; placements: number; orders: number }
  products: Array<{ id: string; name: string; views: number; placements: number; orders: number }>
}

/** `GET /api/store/:slug` and `/api/catalog/store-products` rows: the catalog `Product` shape plus store fields. */
export interface PublicStoreProduct {
  id: string
  slug: string
  name: string
  description: string
  brand: string
  vendorSlug: string
  storeId: string
  source: 'store'
  category: ProductCategory
  style: ProductStyle
  styles: ProductStyle[]
  rooms: RoomType[]
  priceUzs: number
  compareAtUzs: number | null
  modelUrl: string | null
  imageUrl: string | null
  images: string[]
  modelStatus: 'ready' | 'processing' | 'missing'
  modelDemo: boolean
  dimensions: Dimensions
  inStock: boolean
  stock: number
  leadTimeDays: number
  views: number
  placements: number
}

export interface PublicStore {
  store: Omit<StoreProfile, 'createdAt' | 'updatedAt'>
  products: PublicStoreProduct[]
}

/* ------------------------------------------------------------------ fetch */

export class ApiError extends Error {
  status: number
  code?: string
  fields?: Record<string, string>
  payload: Record<string, unknown>
  constructor(status: number, body: Record<string, unknown>) {
    super(typeof body.error === 'string' ? body.error : `HTTP ${status}`)
    this.status = status
    this.code = typeof body.code === 'string' ? body.code : undefined
    this.fields = (body.fields as Record<string, string>) || undefined
    this.payload = body
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  let res: Response
  try {
    res = await fetch(path, { credentials: 'include', ...init, headers })
  } catch {
    throw new ApiError(0, { error: 'network', code: 'network' })
  }
  if (res.status === 204) return undefined as T
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw new ApiError(res.status, body)
  return body as T
}

const json = (method: string, body?: unknown): RequestInit => ({ method, body: JSON.stringify(body ?? {}) })

export const bizApi = {
  profile: () => request<ProfileAnswer>('/api/business/profile'),
  saveProfile: (patch: Partial<StoreProfile>) => request<{ profile: StoreProfile }>('/api/business/profile', json('PATCH', patch)),
  products: () => request<{ products: StoreProduct[] }>('/api/business/products'),
  createProduct: (input: ProductInput) => request<{ product: StoreProduct }>('/api/business/products', json('POST', input)),
  updateProduct: (id: string, input: ProductInput) =>
    request<{ product: StoreProduct }>(`/api/business/products/${encodeURIComponent(id)}`, json('PATCH', input)),
  deleteProduct: (id: string) => request<void>(`/api/business/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  upload: (file: Blob) =>
    request<{ url: string; bytes: number; mediaType: string }>('/api/business/uploads', {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    }),
  startModel: (productId: string) =>
    request<{ job: ModelJob; product: StoreProduct; models3d: Allowance }>(
      `/api/business/products/${encodeURIComponent(productId)}/model`,
      json('POST'),
    ),
  modelJob: (jobId: string) => request<{ job: ModelJob; product: StoreProduct | null }>(`/api/business/models/${encodeURIComponent(jobId)}`),
  orders: (period?: string) => request<OrdersAnswer>(`/api/business/orders${period ? `?period=${period}` : ''}`),
  commission: (period?: string) => request<CommissionAnswer>(`/api/business/commission${period ? `?period=${period}` : ''}`),
  analytics: (days = 30) => request<AnalyticsAnswer>(`/api/business/analytics?days=${days}`),
  store: (slug: string) => request<PublicStore>(`/api/store/${encodeURIComponent(slug)}`),
}

/** Fire-and-forget analytics counter (`POST /api/events`). Never throws. */
export function trackEvent(type: 'view' | 'placement' | 'order', productId: string, qty?: number) {
  try {
    void fetch('/api/events', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, productId, ...(qty ? { qty } : {}) }),
    }).catch(() => {})
  } catch {
    /* counters are best effort */
  }
}

/* ------------------------------------------------------------------ state */

type BizState = {
  profile: ProfileAnswer | null
  products: StoreProduct[] | null
  error: ApiError | null
  loading: boolean
  load: (force?: boolean) => Promise<void>
  setProfile: (profile: StoreProfile) => void
  upsertProduct: (product: StoreProduct) => void
  removeProduct: (id: string) => void
  setAllowance: (models3d: Allowance) => void
  reset: () => void
}

let inflight: Promise<void> | null = null

/** Profile + products, shared by every `/business/*` page and the shell. */
export const useBiz = create<BizState>()((set, get) => ({
  profile: null,
  products: null,
  error: null,
  loading: false,
  async load(force = false) {
    if (inflight) return inflight
    if (!force && get().profile && get().products) return
    set({ loading: true })
    inflight = (async () => {
      try {
        const [profile, { products }] = await Promise.all([bizApi.profile(), bizApi.products()])
        set({ profile, products, error: null })
      } catch (err) {
        set({ error: err instanceof ApiError ? err : new ApiError(0, { error: 'network' }) })
      } finally {
        set({ loading: false })
        inflight = null
      }
    })()
    return inflight
  },
  setProfile: (profile) => set((s) => (s.profile ? { profile: { ...s.profile, profile } } : {})),
  upsertProduct: (product) =>
    set((s) => {
      const list = s.products ?? []
      const i = list.findIndex((p) => p.id === product.id)
      const merged = i >= 0 ? { ...list[i], ...product, stats: product.stats ?? list[i].stats } : product
      return { products: i >= 0 ? list.map((p, j) => (j === i ? merged : p)) : [merged, ...list] }
    }),
  removeProduct: (id) => set((s) => ({ products: (s.products ?? []).filter((p) => p.id !== id) })),
  setAllowance: (models3d) => set((s) => (s.profile ? { profile: { ...s.profile, models3d } } : {})),
  reset: () => set({ profile: null, products: null, error: null }),
}))

/** Load once per mount of the area; re-load when the account or plan changes. */
export function useBizData(key: string) {
  const state = useBiz()
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (!key) return
    const force = last.current !== null && last.current !== key
    if (force) useBiz.getState().reset()
    last.current = key
    void useBiz.getState().load(force)
  }, [key])
  return state
}

/** A one-off GET with loading / error state and a reload. */
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await run())
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, { error: 'network' }))
    } finally {
      setLoading(false)
    }
  }, [run])
  useEffect(() => {
    void reload()
  }, [reload])
  return { data, error, loading, reload }
}

/** "2026-12" for this month (UTC, the same clock the server bills on). */
export const currentPeriod = () => new Date().toISOString().slice(0, 7)

/** Shrink a photo in the browser before upload: long side ≤ 2048 px, JPEG/WebP kept under 10 MB. */
export async function prepareImage(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file
  if (file.size < 2.5 * 1024 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}
