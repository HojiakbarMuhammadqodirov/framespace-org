/**
 * The one upgrade sheet the app shows. Anything can ask for it — a gate, a
 * 402 handler, a button — and <UpgradeHost /> (mounted once in the router)
 * renders it. Kept apart from the sheet itself so asking costs no bundle.
 */
import { create } from 'zustand'

import type { FeatureId, PlanId } from './plans'

export type UpgradeReason =
  /** a locked feature was touched */
  | 'feature'
  /** the render allowance is used up (402 quota_exceeded) */
  | 'quota'
  /** a guest tried something that needs an account (401 signup_required) */
  | 'signup'
  /** a plan was picked on /app/upgrade */
  | 'plan'

export type UpgradeRequest = {
  reason: UpgradeReason
  feature?: FeatureId
  /** The plan to offer. Omitted: the cheapest that unlocks `feature`, or the next one up. */
  planId?: PlanId | null
  /** Called once the plan is active (manual checkout), so the caller can carry on. */
  onUnlocked?: () => void
}

type PaywallState = {
  request: UpgradeRequest | null
  /** Bumped on every open so the host can tell a new request from a re-render. */
  seq: number
  open: (request: UpgradeRequest) => void
  close: () => void
}

export const usePaywallStore = create<PaywallState>()((set) => ({
  request: null,
  seq: 0,
  open: (request) => set((s) => ({ request, seq: s.seq + 1 })),
  close: () => set({ request: null }),
}))

/** Open the upgrade sheet from anywhere (event handlers, error handlers). */
export function openUpgrade(request: UpgradeRequest) {
  usePaywallStore.getState().open(request)
}

export function closeUpgrade() {
  usePaywallStore.getState().close()
}
