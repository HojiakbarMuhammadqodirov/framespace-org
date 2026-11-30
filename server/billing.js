// Plans, entitlements, the paywall and the payment-provider seam.
//
// Prices, allowances and feature lists live in plans.js (shared with the
// frontend). This module enforces them and sells them:
//
//   GET  /api/plans                       public price list + feature ids
//   POST /api/billing/checkout {planId}   start (or, without a provider, grant) a plan
//   POST /api/billing/cancel              stop renewing; access runs to planRenewsAt
//   POST /api/billing/webhook/:provider   provider → us (stubbed until a provider is wired)
//
// and exports the middleware the rest of the API gates with:
//
//   requireAccount        401 `signup_required` for guests
//   requireFeature(id)    401 for guests, 402 `upgrade_required` when the plan lacks it
//
// Paywall answers carry their machine-readable fields at the top level of the
// error body, e.g. `{ error, code: 'upgrade_required', feature: 'room3d',
// plan: 'free', upgradeTo: 'pro' }` — see `paywallErrors` (mounted in index.js
// in front of the generic error handler).
//
// No payment provider is connected yet. With no PAYMENT_PROVIDER set, checkout
// answers `{ mode: 'manual', checkoutUrl: null }` and — outside production, or
// with BILLING_DEV_AUTOACTIVATE=1 — activates the plan on the spot so every
// paid flow can be tested end to end. In production without a provider it is
// 501 `billing_not_configured`. Wiring Payme / Click / Stripe means filling in
// one adapter in `providers` below; nothing else changes.

import crypto from 'node:crypto'
import path from 'node:path'
import express from 'express'

import { JsonStore } from './lib/jsonStore.js'
import { HttpError, asyncRoute, badRequest, isProd } from './lib/http.js'
import { resolveLocale } from './i18n.js'
import { FEATURES, PLANS, cheapestPlanWith, getPlan, planHas } from './plans.js'

// ------------------------------------------------------------------ errors

/** An HttpError whose `payload` fields are sent at the top level of the body. */
export class PaywallError extends HttpError {
  constructor(status, message, code, payload = {}) {
    super(status, message, { code })
    this.payload = payload
  }
}

/** Error middleware: serialises PaywallError; everything else passes on. */
// eslint-disable-next-line no-unused-vars
export function paywallErrors(err, req, res, next) {
  if (!(err instanceof PaywallError) || res.headersSent) return next(err)
  res.status(err.status).json({ error: err.message, code: err.code, ...err.payload })
}

const PLAN_NAMES = {
  uz: { free: 'Bepul', pro: 'Pro', premium: 'Premium', store: 'Doʻkon' },
  ru: { free: 'Бесплатный', pro: 'Pro', premium: 'Premium', store: 'Магазин' },
  en: { free: 'Free', pro: 'Pro', premium: 'Premium', store: 'Store' },
}

const MESSAGES = {
  uz: {
    signup: 'Bepul renderni olish uchun hisob oching — bu bir daqiqa vaqt oladi.',
    quotaFree: 'Bepul renderingiz ishlatilgan. Davom etish uchun tarif tanlang.',
    quotaMonth: 'Bu oy tarifingizdagi renderlar tugadi. Ular 1-sanada yangilanadi.',
    quotaMonthUp: (p) => `Bu oy tarifingizdagi renderlar tugadi. Koʻproq render uchun ${p} tarifiga oʻting.`,
    upgrade: (p) => `Bu imkoniyat ${p} tarifida mavjud.`,
  },
  ru: {
    signup: 'Создайте аккаунт, чтобы получить бесплатный рендер, — это займёт минуту.',
    quotaFree: 'Бесплатный рендер уже использован. Выберите тариф, чтобы продолжить.',
    quotaMonth: 'Рендеры вашего тарифа на этот месяц закончились. Они обновятся 1-го числа.',
    quotaMonthUp: (p) => `Рендеры вашего тарифа на этот месяц закончились. Перейдите на ${p}, чтобы получить больше.`,
    upgrade: (p) => `Эта возможность входит в тариф ${p}.`,
  },
  en: {
    signup: 'Create an account to get your free render — it takes a minute.',
    quotaFree: 'Your free render has been used. Choose a plan to keep designing.',
    quotaMonth: "This month's renders on your plan are used up. They reset on the 1st.",
    quotaMonthUp: (p) => `This month's renders on your plan are used up. Move to ${p} for more.`,
    upgrade: (p) => `This is part of the ${p} plan.`,
  },
}

const msg = (locale) => MESSAGES[locale] || MESSAGES.en
const planName = (locale, id) => (PLAN_NAMES[locale] || PLAN_NAMES.en)[id] || id
const localeOf = (req) => resolveLocale(req.body?.locale ?? req.query?.locale, req.headers['accept-language'])
const audienceOf = (user) => (user?.role === 'store' ? 'store' : 'consumer')

/** 401 for a visitor without an account. */
export function signupRequired(locale, extra = {}) {
  return new PaywallError(401, msg(locale).signup, 'signup_required', { signupUrl: '/signup', ...extra })
}

/** The next plan up in the same audience that gives more renders, or null. */
export function upgradeForRenders(planId, audience = 'consumer') {
  const current = getPlan(planId)
  const amount = Number(current.renders?.amount) || 0
  return (
    PLANS.filter(
      (p) => p.audience === audience && p.priceUsd > current.priceUsd && (Number(p.renders?.amount) || 0) > amount
    ).sort((a, b) => a.priceUsd - b.priceUsd)[0] || null
  )
}

/** 402 at the end of the allowance. `usage` is usage.js's view. */
export function quotaExceeded(locale, user, usage) {
  const up = upgradeForRenders(user.plan, audienceOf(user))
  const m = msg(locale)
  const text =
    usage.per === 'lifetime' ? m.quotaFree : up ? m.quotaMonthUp(planName(locale, up.id)) : m.quotaMonth
  return new PaywallError(402, text, 'quota_exceeded', { plan: user.plan, upgradeTo: up?.id ?? null, usage })
}

/** The cheapest plan that unlocks `feature` for this kind of account. */
function upgradeForFeature(feature, user) {
  return (
    cheapestPlanWith(feature, audienceOf(user)) ||
    cheapestPlanWith(feature, 'consumer') ||
    cheapestPlanWith(feature, 'store') ||
    null
  )
}

/**
 * The fields every auth answer carries beside `user` (plugged into
 * createAuth's `extras`): the effective plan id, its feature list and the
 * render allowance.
 */
export function accountExtras(usage) {
  return async (user) => ({
    plan: user.plan,
    entitlements: getPlan(user.plan).features,
    usage: await usage.get(user.id, user.plan),
  })
}

// --------------------------------------------------------------- providers

/**
 * Payment-provider adapters. Exactly one is active: the one named by
 * PAYMENT_PROVIDER. Each adapter implements:
 *
 *   id: string
 *   configured(): boolean
 *       True when its credentials are present in the environment.
 *
 *   createCheckout({ user, plan, reference, returnUrl, cancelUrl })
 *     → Promise<{ checkoutUrl: string, providerRef?: string }>
 *       Create a hosted payment page / invoice for `plan` (price `plan.priceUsd`
 *       USD per `plan.interval`; convert to UZS for Payme / Click). `reference`
 *       is our id for this attempt — send it to the provider so it comes back
 *       in the webhook. Never activate here: activation happens on the webhook.
 *
 *   verifyWebhook(req) → Promise<boolean>
 *       Authenticate a webhook call. `req.body` is the RAW Buffer (the route is
 *       mounted behind express.raw), so signatures can be checked byte for byte.
 *       Payme: Basic auth with the merchant key. Click: md5 `sign_string`.
 *       Stripe: `Stripe-Signature` HMAC with STRIPE_WEBHOOK_SECRET.
 *
 *   parseEvent(req) → Promise<BillingEvent | null>
 *       Turn the call into one normalised event (null = acknowledge, ignore):
 *         { type: 'activated' | 'renewed' | 'canceled' | 'expired' | 'payment_failed',
 *           reference?: string,   // our checkout reference, if the provider echoes it
 *           userId?: string,      // or resolve the user from the reference
 *           planId?: string,
 *           periodEnd?: string,   // ISO end of the paid period
 *           providerRef?: string }
 *
 *   respond?(event, req) → object
 *       Optional body to answer the webhook with (Payme / Click expect their
 *       own JSON shapes). Default `{ ok: true }`.
 *
 *   cancelSubscription?({ user }) → Promise<void>
 *       Optional: stop auto-renewal at the provider.
 */
function notImplemented(name) {
  return () => {
    throw new HttpError(501, `${name} payments are not connected yet.`, { code: 'billing_not_configured' })
  }
}

function stubAdapter(id, name, envKeys) {
  return {
    id,
    configured: () => envKeys.every((k) => Boolean(process.env[k])),
    createCheckout: notImplemented(name),
    verifyWebhook: notImplemented(name),
    parseEvent: notImplemented(name),
  }
}

export const providers = {
  payme: stubAdapter('payme', 'Payme', ['PAYME_MERCHANT_ID', 'PAYME_SECRET_KEY']),
  click: stubAdapter('click', 'Click', ['CLICK_SERVICE_ID', 'CLICK_MERCHANT_ID', 'CLICK_SECRET_KEY']),
  stripe: stubAdapter('stripe', 'Stripe', ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']),
}

const PROVIDER_ID = String(process.env.PAYMENT_PROVIDER || '').trim().toLowerCase() || null
const DEV_AUTOACTIVATE =
  process.env.BILLING_DEV_AUTOACTIVATE === '1' || (process.env.BILLING_DEV_AUTOACTIVATE !== '0' && !isProd)

function activeProvider() {
  return PROVIDER_ID ? providers[PROVIDER_ID] || null : null
}

/** Same day next month (clamped), as ISO. */
function addMonth(from = new Date()) {
  const d = new Date(from)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + 1)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return d.toISOString()
}

// ------------------------------------------------------------------ module

/**
 * @param {{ auth: ReturnType<import('./auth.js').createAuth>, dataDir: string }} deps
 */
export function createBilling({ auth, dataDir }) {
  if (PROVIDER_ID && !providers[PROVIDER_ID]) {
    console.warn(`[billing] PAYMENT_PROVIDER="${PROVIDER_ID}" has no adapter — checkout will answer 501.`)
  }

  // An append-only log of every checkout, activation and cancellation, so a
  // provider dispute or a support question can be answered later.
  const ledger = new JsonStore(path.join(dataDir, 'billing.json'), () => ({ version: 1, events: [] }))
  const record = (event) =>
    ledger
      .update((data) => {
        data.events.push({ at: new Date().toISOString(), ...event })
      })
      .catch((err) => console.error('[billing] ledger:', err?.message || err))

  // --------------------------------------------------------- middleware
  const requireAccount = asyncRoute(async (req, res, next) => {
    const user = await auth.currentUser(req)
    if (!user) throw signupRequired(localeOf(req))
    req.user = user
    next()
  })

  /** Gate a route on a plan feature (an id from plans.js FEATURES). */
  function requireFeature(feature) {
    if (!FEATURES.includes(feature)) throw new Error(`requireFeature: unknown feature "${feature}"`)
    return asyncRoute(async (req, res, next) => {
      const locale = localeOf(req)
      const user = await auth.currentUser(req)
      const up = upgradeForFeature(feature, user)
      if (!user) throw signupRequired(locale, { feature, upgradeTo: up?.id ?? null })
      if (planHas(user.plan, feature)) {
        req.user = user
        return next()
      }
      throw new PaywallError(402, msg(locale).upgrade(planName(locale, up?.id)), 'upgrade_required', {
        feature,
        plan: user.plan,
        upgradeTo: up?.id ?? null,
      })
    })
  }

  // ---------------------------------------------------- plan transitions
  async function activate(userId, planId, extra = {}) {
    const renewsAt = extra.periodEnd || addMonth()
    const user = await auth.updatePlan(userId, {
      plan: planId,
      planStatus: 'active',
      planRenewsAt: renewsAt,
      billing: { provider: extra.provider || 'manual', providerRef: extra.providerRef || null, since: new Date().toISOString() },
    })
    await record({ type: 'activated', userId, planId, renewsAt, provider: extra.provider || 'manual', reference: extra.reference || null })
    return user
  }

  /** Apply one normalised provider event (see the adapter interface). */
  async function applyEvent(event, providerId) {
    let userId = event.userId
    if (!userId && event.reference) {
      userId = await ledger.read((data) => data.events.find((e) => e.reference === event.reference && e.userId)?.userId)
    }
    if (!userId) return null
    switch (event.type) {
      case 'activated':
      case 'renewed': {
        const planId = event.planId || (await auth.getUser(userId))?.plan
        return activate(userId, planId, { ...event, provider: providerId })
      }
      case 'canceled':
        await record({ type: 'canceled', userId, provider: providerId })
        return auth.updatePlan(userId, { planStatus: 'canceled' })
      case 'payment_failed':
        await record({ type: 'payment_failed', userId, provider: providerId })
        return auth.updatePlan(userId, { planStatus: 'past_due' })
      case 'expired':
        await record({ type: 'expired', userId, provider: providerId })
        return auth.updatePlan(userId, { plan: 'free', planStatus: 'active', planRenewsAt: null })
      default:
        return null
    }
  }

  // -------------------------------------------------------------- routes
  const router = express.Router()

  router.get('/plans', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300')
    const provider = activeProvider()
    res.json({
      currency: 'USD',
      features: FEATURES,
      plans: PLANS,
      checkout: provider ? { mode: 'redirect', provider: provider.id } : { mode: 'manual', provider: null },
    })
  })

  router.post(
    '/billing/checkout',
    requireAccount,
    asyncRoute(async (req, res) => {
      const user = req.user
      const planId = req.body?.planId
      const plan = PLANS.find((p) => p.id === planId)
      if (!plan) throw badRequest('Choose a plan.', { planId: `one of ${PLANS.map((p) => p.id).join(', ')}` })
      if (!plan.priceUsd) {
        throw new HttpError(400, 'The free plan needs no checkout — cancel the paid plan instead.', { code: 'free_plan' })
      }
      if (plan.audience !== audienceOf(user)) {
        throw new HttpError(400, plan.audience === 'store' ? 'The store plan is for store accounts.' : 'Store accounts use the store plan.', {
          code: 'wrong_audience',
          details: { audience: audienceOf(user), planAudience: plan.audience },
        })
      }
      if (user.plan === plan.id && user.planStatus === 'active') {
        throw new HttpError(409, 'You are already on this plan.', { code: 'already_subscribed' })
      }

      const reference = `chk_${crypto.randomBytes(9).toString('base64url')}`
      const provider = activeProvider()

      if (provider) {
        if (!provider.configured()) {
          throw new HttpError(501, 'Payments are not configured yet.', { code: 'billing_not_configured' })
        }
        const origin = `${req.protocol}://${req.get('host')}`
        const session = await provider.createCheckout({
          user,
          plan,
          reference,
          returnUrl: `${origin}/app/upgrade?checkout=success&plan=${plan.id}`,
          cancelUrl: `${origin}/app/upgrade?checkout=cancel&plan=${plan.id}`,
        })
        await record({ type: 'checkout', userId: user.id, planId: plan.id, provider: provider.id, reference, providerRef: session.providerRef || null })
        return res.json({ mode: 'redirect', provider: provider.id, checkoutUrl: session.checkoutUrl, reference })
      }

      if (!DEV_AUTOACTIVATE) {
        throw new HttpError(501, 'Payments are not available yet. Please try again soon.', { code: 'billing_not_configured' })
      }

      const updated = await activate(user.id, plan.id, { reference, provider: 'manual' })
      res.json({ mode: 'manual', checkoutUrl: null, activated: true, reference, ...(await auth.accountAnswer(updated)) })
    })
  )

  router.post(
    '/billing/cancel',
    requireAccount,
    asyncRoute(async (req, res) => {
      const user = req.user
      if (user.plan === 'free') throw new HttpError(409, 'There is no paid plan to cancel.', { code: 'nothing_to_cancel' })
      const provider = activeProvider()
      if (provider?.cancelSubscription) await provider.cancelSubscription({ user })
      const updated = await auth.updatePlan(user.id, { planStatus: 'canceled' })
      await record({ type: 'canceled', userId: user.id, planId: user.plan, provider: provider?.id || 'manual' })
      res.json({ canceled: true, accessUntil: updated.planRenewsAt, ...(await auth.accountAnswer(updated)) })
    })
  )

  router.post(
    '/billing/webhook/:provider',
    asyncRoute(async (req, res) => {
      const provider = providers[req.params.provider]
      if (!provider) throw new HttpError(404, 'Unknown payment provider.', { code: 'not_found' })
      if (!provider.configured()) {
        throw new HttpError(501, `${provider.id} is not configured.`, { code: 'billing_not_configured' })
      }
      if (!(await provider.verifyWebhook(req))) {
        throw new HttpError(401, 'Webhook signature is not valid.', { code: 'invalid_signature' })
      }
      const event = await provider.parseEvent(req)
      if (event) await applyEvent(event, provider.id)
      res.json(provider.respond ? provider.respond(event, req) : { ok: true })
    })
  )

  return { router, requireAccount, requireFeature, applyEvent }
}
