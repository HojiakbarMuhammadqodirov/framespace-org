import { useCallback } from 'react'

import { useSession, type ServerUsage } from '@/store/session'

import {
  cheapestPlanWith,
  getPlan,
  upgradeForRenders,
  type Audience,
  type FeatureId,
  type PlanDef,
  type PlanId,
} from './plans'
import { openUpgrade } from './store'

export type PlanState = {
  /** False until /api/auth/me has answered, unless a cached account exists. */
  ready: boolean
  isGuest: boolean
  audience: Audience
  planId: PlanId
  plan: PlanDef
  status: 'active' | 'canceled' | 'past_due' | 'expired' | null
  renewsAt: string | null
  /** Feature ids this account may use (empty for guests). */
  features: string[]
  usage: ServerUsage | null
  /** Renders left on the current allowance (0 for guests). */
  rendersLeft: number
}

/** The signed-in account's plan, entitlements and allowance. */
export function usePlan(): PlanState {
  const user = useSession((s) => s.user)
  const status = useSession((s) => s.status)
  const entitlements = useSession((s) => s.entitlements)
  const usage = useSession((s) => s.usage)
  const credits = useSession((s) => s.credits)

  const planId = (user?.plan ?? 'free') as PlanId
  return {
    ready: status === 'ready' || Boolean(user),
    isGuest: !user,
    audience: user?.role === 'store' ? 'store' : 'consumer',
    planId,
    plan: getPlan(planId),
    status: user?.planStatus ?? null,
    renewsAt: user?.planRenewsAt ?? null,
    features: user ? entitlements : [],
    usage: user ? usage : null,
    rendersLeft: user ? Math.max(0, credits.total - credits.used) : 0,
  }
}

export type Entitlement = {
  allowed: boolean
  ready: boolean
  /** Why it is locked: no account, or the plan lacks it. */
  reason: 'signup' | 'upgrade' | null
  /** The cheapest plan that unlocks it for this kind of account. */
  upgradeTo: PlanDef | null
}

/** Whether the current account may use `feature`. */
export function useEntitlement(feature: FeatureId): Entitlement {
  const { ready, isGuest, features, audience } = usePlan()
  const allowed = !isGuest && features.includes(feature)
  return {
    allowed,
    ready,
    reason: allowed ? null : isGuest ? 'signup' : 'upgrade',
    upgradeTo: allowed ? null : cheapestPlanWith(feature, audience),
  }
}

/**
 * Wrap an action so it runs only when `feature` is unlocked; otherwise the
 * upgrade sheet opens (and runs the action once the plan is active).
 *
 *   const guard = useRequireFeature('vrAr')
 *   <button onClick={() => guard(startAr)}>AR</button>
 */
export function useRequireFeature(feature: FeatureId) {
  const { allowed, reason } = useEntitlement(feature)
  return useCallback(
    (action?: () => void) => {
      if (allowed) {
        action?.()
        return true
      }
      openUpgrade({ reason: reason === 'signup' ? 'signup' : 'feature', feature, onUnlocked: action })
      return false
    },
    [allowed, reason, feature]
  )
}

/** The plan to offer when the render allowance runs out. */
export function useRenderUpgrade(): PlanDef | null {
  const { planId, audience } = usePlan()
  return upgradeForRenders(planId, audience)
}
