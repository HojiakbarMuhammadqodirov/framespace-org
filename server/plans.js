// FrameSpace plans — the single source of truth for pricing and entitlements.
//
// Imported by the server (enforcement) and by the frontend (pricing page,
// paywall copy), the same way `angles.js` is shared. Change a number here and
// both halves follow. Every allowance can be overridden from the environment
// so the unit economics can be tuned without a deploy of new code.
//
// Unit economics (why the caps exist): one photo render is roughly one Claude
// call (~$0.03) plus one Gemini 3 Pro image (~$0.14) ≈ $0.17. Pro at $1.99 with
// 8 renders costs ≈ $1.36 in providers; Premium at $4.99 with 20 ≈ $3.40.
// Raise the caps only together with the price.

const num = (name, fallback) => {
  const raw = typeof process !== 'undefined' ? process.env?.[name] : undefined
  const n = Number(raw)
  return raw !== undefined && Number.isFinite(n) && n >= 0 ? n : fallback
}

/** Feature flags a plan can unlock. Closed list — the paywall keys off these. */
export const FEATURES = /** @type {const} */ ([
  'photoRender', //       one photo → real furniture placed in it
  'relight', //           change time of day / weather / light on a result
  'room3d', //            see and edit the room in 3D (room builder)
  'vrAr', //              gyroscope look-around, WebXR AR placement
  'fullHouse', //         several rooms rendered as one house
  'hdExport', //          full-resolution downloads without watermark
  'storefront', //        store: public store page and catalog
  'photoTo3d', //         store: product photos → 3D models
  'leads', //             store: orders and leads inbox
  'analytics', //         store: views, placements, conversion
])

export const CONSUMER_PLANS = [
  {
    id: 'free',
    audience: 'consumer',
    priceUsd: 0,
    interval: null,
    // Lifetime, not monthly: one free photo render per account.
    renders: { amount: 1, per: 'lifetime' },
    features: ['photoRender'],
  },
  {
    id: 'pro',
    audience: 'consumer',
    priceUsd: 1.99,
    interval: 'month',
    renders: { amount: num('PRO_MONTHLY_RENDERS', 8), per: 'month' },
    features: ['photoRender', 'relight', 'room3d', 'hdExport'],
  },
  {
    id: 'premium',
    audience: 'consumer',
    priceUsd: 4.99,
    interval: 'month',
    renders: { amount: num('PREMIUM_MONTHLY_RENDERS', 20), per: 'month' },
    features: ['photoRender', 'relight', 'room3d', 'hdExport', 'vrAr', 'fullHouse'],
  },
]

export const STORE_PLANS = [
  {
    id: 'store',
    audience: 'store',
    priceUsd: 49,
    interval: 'month',
    renders: { amount: num('STORE_MONTHLY_RENDERS', 30), per: 'month' },
    models3d: { amount: num('STORE_MONTHLY_3D_MODELS', 20), per: 'month' },
    /** Share of every order placed through FrameSpace, as a fraction. */
    commissionRate: num('STORE_COMMISSION_RATE', 0.02),
    features: [
      'photoRender',
      'relight',
      'room3d',
      'hdExport',
      'vrAr',
      'fullHouse',
      'storefront',
      'photoTo3d',
      'leads',
      'analytics',
    ],
  },
]

export const PLANS = [...CONSUMER_PLANS, ...STORE_PLANS]

export const DEFAULT_PLAN_ID = 'free'

export function getPlan(id) {
  return PLANS.find((p) => p.id === id) ?? PLANS.find((p) => p.id === DEFAULT_PLAN_ID)
}

export function planHas(planId, feature) {
  return getPlan(planId).features.includes(feature)
}

/** The cheapest plan of an audience that unlocks a feature — what the paywall offers. */
export function cheapestPlanWith(feature, audience = 'consumer') {
  return PLANS.filter((p) => p.audience === audience && p.features.includes(feature)).sort(
    (a, b) => a.priceUsd - b.priceUsd,
  )[0]
}
