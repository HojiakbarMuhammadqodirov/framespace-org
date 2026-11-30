/**
 * Typed view of server/plans.js — the single source of truth for prices,
 * allowances and feature ids. Never copy a number out of it.
 */
import {
  CONSUMER_PLANS as RAW_CONSUMER,
  FEATURES as RAW_FEATURES,
  PLANS as RAW_PLANS,
  STORE_PLANS as RAW_STORE,
  cheapestPlanWith as rawCheapest,
  getPlan as rawGetPlan,
} from '@contract/plans.js'

import { UZS_PER_USD } from '@/features/room-builder/format'

export type FeatureId =
  | 'photoRender'
  | 'relight'
  | 'room3d'
  | 'vrAr'
  | 'fullHouse'
  | 'hdExport'
  | 'storefront'
  | 'photoTo3d'
  | 'leads'
  | 'analytics'

export type PlanId = 'free' | 'pro' | 'premium' | 'store'
export type Audience = 'consumer' | 'store'

export type PlanDef = {
  id: PlanId
  audience: Audience
  priceUsd: number
  interval: 'month' | null
  renders: { amount: number; per: 'lifetime' | 'month' }
  models3d?: { amount: number; per: 'month' }
  commissionRate?: number
  features: FeatureId[]
}

export const FEATURES = RAW_FEATURES as unknown as readonly FeatureId[]
export const PLANS = RAW_PLANS as unknown as PlanDef[]
export const CONSUMER_PLANS = RAW_CONSUMER as unknown as PlanDef[]
export const STORE_PLANS = RAW_STORE as unknown as PlanDef[]
/** Consumer features, in the order the comparison lists them. */
export const CONSUMER_FEATURES: FeatureId[] = ['photoRender', 'relight', 'room3d', 'hdExport', 'vrAr', 'fullHouse']

export const getPlan = (id: string | null | undefined): PlanDef => rawGetPlan(id) as unknown as PlanDef

export function isFeature(value: unknown): value is FeatureId {
  return typeof value === 'string' && (FEATURES as readonly string[]).includes(value)
}

export function isPlanId(value: unknown): value is PlanId {
  return PLANS.some((p) => p.id === value)
}

/** The cheapest plan that unlocks `feature`, preferring the account's audience. */
export function cheapestPlanWith(feature: FeatureId, audience: Audience = 'consumer'): PlanDef | null {
  return ((rawCheapest(feature, audience) ||
    rawCheapest(feature, 'consumer') ||
    rawCheapest(feature, 'store')) as unknown as PlanDef) ?? null
}

/** The next plan up (same audience) that gives more renders, or null — mirrors server/billing.js. */
export function upgradeForRenders(planId: PlanId, audience: Audience = 'consumer'): PlanDef | null {
  const current = getPlan(planId)
  return (
    PLANS.filter(
      (p) => p.audience === audience && p.priceUsd > current.priceUsd && p.renders.amount > current.renders.amount
    ).sort((a, b) => a.priceUsd - b.priceUsd)[0] ?? null
  )
}

function tagOf(lang: string) {
  const code = (lang || 'uz').slice(0, 2)
  return code === 'ru' ? 'ru-RU' : code === 'en' ? 'en-US' : 'uz-Latn-UZ'
}

/** "$1.99", "$49" — written the same in every language (see landing/plans.ts). */
export function formatUsd(amount: number, _lang?: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

/** The same price in soʻm at the app's reference rate, rounded to 500. */
export function formatUzsApprox(amountUsd: number, lang: string) {
  const uzs = Math.round((amountUsd * UZS_PER_USD) / 500) * 500
  const n = new Intl.NumberFormat(tagOf(lang), { maximumFractionDigits: 0 }).format(uzs)
  const code = (lang || 'uz').slice(0, 2)
  return `${n} ${code === 'ru' ? 'сум' : code === 'en' ? 'UZS' : 'soʻm'}`
}

/** "2%" from a fraction. */
export function formatRate(rate: number, lang: string) {
  return new Intl.NumberFormat(tagOf(lang), { style: 'percent', maximumFractionDigits: 1 }).format(rate)
}
