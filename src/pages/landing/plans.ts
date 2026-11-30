/**
 * The public site's typed view of `server/plans.js` — the single source of
 * truth for prices, allowances and entitlements. Nothing here restates a
 * number: change it in plans.js and the landing, /pricing and /for-business
 * follow on the next build.
 */
import {
  CONSUMER_PLANS as RAW_CONSUMER,
  STORE_PLANS as RAW_STORE,
} from '@contract/plans.js'

export type PlanFeature =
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

export type Allowance = { amount: number; per: 'lifetime' | 'month' }

export type Plan = {
  id: string
  audience: 'consumer' | 'store'
  priceUsd: number
  interval: 'month' | null
  renders: Allowance
  models3d?: Allowance
  commissionRate?: number
  features: PlanFeature[]
}

export const CONSUMER_PLANS = RAW_CONSUMER as unknown as Plan[]
export const STORE_PLANS = RAW_STORE as unknown as Plan[]
export const STORE_PLAN: Plan = STORE_PLANS[0]

/** Consumer features in the order a shopper climbs through them. */
export const CONSUMER_FEATURE_ORDER: PlanFeature[] = [
  'photoRender',
  'relight',
  'room3d',
  'hdExport',
  'vrAr',
  'fullHouse',
]

/** Store-only features, in the order the pitch tells them. */
export const STORE_FEATURE_ORDER: PlanFeature[] = [
  'storefront',
  'photoTo3d',
  'leads',
  'analytics',
]

/** i18next language → a full locale tag for number formatting. */
const NUMBER_LOCALE: Record<string, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' }

export function numberLocale(lang: string | undefined) {
  return NUMBER_LOCALE[(lang || 'uz').slice(0, 2)] ?? 'en-US'
}

/**
 * "$49", "$1.99", "$1,000" — whole dollars lose their cents. Dollar prices
 * are written the same way in every language (the way they are quoted in
 * Uzbekistan too): Intl puts the sign after the number with a space in uz/ru
 * ("49 $", "1 000 $"), which read inconsistently next to the plan cards.
 * `lang` is kept for call-site symmetry with `formatPercent`.
 */
export function formatUsd(value: number, _lang?: string | undefined) {
  const whole = Number.isInteger(value)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(value)
}

/** 0.02 → "2%" in the visitor's locale. */
export function formatPercent(rate: number, lang: string | undefined) {
  return new Intl.NumberFormat(numberLocale(lang), {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(rate)
}

/** Where "For stores" leads: the marketing page for furniture stores. */
export const STORES_PAGE = '/for-business'
/** Where a shopper starts their one free render. */
export const FREE_RENDER_PATH = '/app/capture'

/** The interpolation values the store pitch and the FAQ copy share. */
export function planCopyValues(lang: string | undefined) {
  const pro = CONSUMER_PLANS.find((p) => p.id === 'pro')
  const premium = CONSUMER_PLANS.find((p) => p.id === 'premium')
  const rate = STORE_PLAN.commissionRate ?? 0
  return {
    price: formatUsd(STORE_PLAN.priceUsd, lang),
    rate: formatPercent(rate, lang),
    models: STORE_PLAN.models3d?.amount ?? 0,
    renders: STORE_PLAN.renders.amount,
    pro: pro ? formatUsd(pro.priceUsd, lang) : '',
    premium: premium ? formatUsd(premium.priceUsd, lang) : '',
    // A worked example of the commission on a round order value.
    order: formatUsd(1000, lang),
    fee: formatUsd(1000 * rate, lang),
  }
}
