/**
 * Client for the single-photo furnish flow (server/furnish.js).
 *
 *   requestFurnish(input)            POST /api/furnish
 *   requestRelight(renderId, light)  POST /api/furnish/:renderId/relight   (Pro+: 'relight')
 *   orderProducts(items)             POST /api/orders
 *
 * Errors carry `status`, `code` and the paywall fields (`feature`,
 * `upgradeTo`) at the top level, so `handlePaywallError(err)` can open the
 * right sheet.
 */
import i18n from '@/i18n/config'

import type { FurnishProduct, FurnishResponse, Lighting } from '../types'

/** The server can take a few minutes on a retried provider call. */
export const FURNISH_TIMEOUT_MS = 240_000

export type ApiError = Error & {
  status?: number
  code?: string
  feature?: string
  upgradeTo?: string | null
}

function locale(): 'uz' | 'ru' | 'en' {
  const lang = String(i18n.language || 'uz').slice(0, 2).toLowerCase()
  return lang === 'ru' || lang === 'en' ? lang : 'uz'
}

async function post<T>(url: string, body: unknown, signal?: AbortSignal, timeoutMs = 30_000): Promise<T> {
  const controller = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const forward = () => controller.abort()
  signal?.addEventListener('abort', forward, { once: true })
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const payload = await res.json().catch(() => ({}))
    if (!res.ok) {
      const err = new Error(payload.error || `Request failed (${res.status})`) as ApiError
      err.status = res.status
      err.code = payload.code
      err.feature = payload.feature
      err.upgradeTo = payload.upgradeTo
      throw err
    }
    return payload as T
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      const out = new Error(timedOut ? 'timeout' : 'cancelled')
      out.name = timedOut ? 'TimeoutError' : 'AbortError'
      throw out
    }
    throw err
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', forward)
  }
}

export type FurnishInput = {
  photo: { data: string; mediaType: string }
  style: string
  /** Integer UZS, or null for no ceiling. */
  budgetUzs: number | null
  notes: string
  lighting: Lighting
  productIds?: string[]
}

export function requestFurnish(input: FurnishInput, signal?: AbortSignal) {
  return post<FurnishResponse>(
    '/api/furnish',
    {
      photo: input.photo,
      style: input.style,
      budget: input.budgetUzs ? { limit: input.budgetUzs, currency: 'UZS' } : null,
      notes: input.notes,
      lighting: input.lighting,
      productIds: input.productIds?.length ? input.productIds : undefined,
      locale: locale(),
    },
    signal,
    FURNISH_TIMEOUT_MS
  )
}

export function requestRelight(renderId: string, lighting: Lighting, signal?: AbortSignal) {
  return post<FurnishResponse>(
    `/api/furnish/${encodeURIComponent(renderId)}/relight`,
    { lighting, locale: locale() },
    signal,
    FURNISH_TIMEOUT_MS
  )
}

export type PlacedOrder = { order: { id: string; totalUzs: number; status: string } }

/** One order for the given products (qty 1 each), split per store by the server. */
export function orderProducts(products: FurnishProduct[], projectId?: string) {
  return post<PlacedOrder>('/api/orders', {
    items: products.map((p) => ({
      storeId: p.store.id,
      productId: p.id,
      qty: 1,
      unitPriceUzs: p.priceUzs,
      name: p.name,
    })),
    projectId,
    note: 'FrameSpace',
  })
}
