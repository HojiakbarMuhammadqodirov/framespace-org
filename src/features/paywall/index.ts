/**
 * Paywall — plans, entitlements and the upgrade sheet.
 *
 * Prices, allowances and feature ids come from server/plans.js (re-exported
 * typed from ./plans). The server enforces every paid feature on its own
 * (billing.requireFeature → 402 `upgrade_required`); everything here is the
 * presentation of that rule, never the rule itself.
 *
 * Feature ids: photoRender · relight · room3d · vrAr · fullHouse · hdExport
 * (consumer) and storefront · photoTo3d · leads · analytics (store).
 *
 * Gate a piece of UI — locked card (or `variant="pill"`, or your own
 * `fallback`) when the plan lacks the feature:
 *
 *   import { Paywall } from '@/features/paywall'
 *   <Paywall feature="vrAr"><ArMode /></Paywall>
 *
 * Gate an action — runs it when allowed, otherwise opens the upgrade sheet
 * and runs it once the plan is active:
 *
 *   const guard = useRequireFeature('fullHouse')
 *   <button onClick={() => guard(() => addRoom())}>Add a room</button>
 *
 * Read the plan:
 *
 *   const { allowed, upgradeTo } = useEntitlement('room3d')
 *   const { planId, plan, rendersLeft, usage, isGuest } = usePlan()
 *
 * Turn an API error into the right sheet (401 signup_required, 402
 * quota_exceeded, 402 upgrade_required) — returns false for anything else:
 *
 *   catch (err) { if (!handlePaywallError(err, { feature: 'room3d' })) showError(err) }
 *
 * Open the sheet directly: `openUpgrade({ reason: 'feature', feature: 'vrAr' })`.
 * The sheet is mounted once by <UpgradeHost /> in src/router.tsx; the plan
 * comparison lives at /app/upgrade (`?feature=vrAr` highlights a feature).
 */
export { Paywall, LockedCard, LockedPill } from './Paywall'
export { usePlan, useEntitlement, useRequireFeature, useRenderUpgrade } from './hooks'
export type { PlanState, Entitlement } from './hooks'
export { openUpgrade, closeUpgrade, usePaywallStore } from './store'
export type { UpgradeRequest, UpgradeReason } from './store'
export { handlePaywallError, paywallCodeOf } from './errors'
export type { PaywallCode } from './errors'
export { startCheckout, cancelSubscription } from './api'
export type { CheckoutResult } from './api'
export { UpgradeHost } from './UpgradeHost'
export {
  FEATURES,
  PLANS,
  CONSUMER_PLANS,
  STORE_PLANS,
  CONSUMER_FEATURES,
  getPlan,
  cheapestPlanWith,
  upgradeForRenders,
  isFeature,
  isPlanId,
  formatUsd,
  formatUzsApprox,
  formatRate,
} from './plans'
export type { FeatureId, PlanId, PlanDef, Audience } from './plans'
