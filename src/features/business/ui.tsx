import type { TFunction } from 'i18next'

import { handlePaywallError, type FeatureId } from '@/features/paywall'

import { ApiError, type ModelState, type StoreProduct } from './api'
import { Pill, type Tone } from './chrome'

/** The user-facing message for a failed call. */
export function errorText(t: TFunction, err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return t('business.errors.network')
    if (err.code === 'models_quota_exceeded') return err.message
    if (err.code === 'validation') return t('business.errors.validation')
    if (err.status === 413) return t('business.errors.tooBig')
    if (err.status === 415) return t('business.errors.type')
    if (err.status === 429) return t('business.errors.rateLimited')
    if (err.status === 404) return t('business.errors.notFound')
    if (err.status >= 500) return t('business.errors.server')
  }
  return t('business.errors.generic')
}

/**
 * A paywall answer opens the upgrade sheet (and returns true). The 3D
 * allowance has its own code — it is not the render allowance, so it is never
 * sent to the render sheet.
 */
export function handleBizError(err: unknown, feature: FeatureId): boolean {
  if (err instanceof ApiError && err.code === 'models_quota_exceeded') return false
  if (err instanceof ApiError && (err.code === 'upgrade_required' || err.code === 'signup_required')) {
    return handlePaywallError({ status: err.status, code: err.code, ...err.payload }, { feature })
  }
  return false
}

const MODEL_TONE: Record<ModelState, Tone> = { ready: 'ok', processing: 'accent', missing: 'muted', failed: 'err' }

export function ModelBadge({ product, t }: { product: Pick<StoreProduct, 'modelStatus' | 'modelDemo'>; t: TFunction }) {
  return (
    <Pill tone={MODEL_TONE[product.modelStatus] ?? 'muted'}>
      {t(`business.model.${product.modelStatus}`)}
      {product.modelStatus === 'ready' && product.modelDemo ? ` · ${t('business.model.demoShort')}` : ''}
    </Pill>
  )
}

const LISTING_TONE: Record<string, Tone> = { published: 'ok', draft: 'warn', archived: 'muted' }

export function ListingBadge({ status, t }: { status: string; t: TFunction }) {
  return <Pill tone={LISTING_TONE[status] ?? 'muted'}>{t(`business.listing.${status}`)}</Pill>
}
