/**
 * Turn a paywall answer from the API into the upgrade sheet.
 *
 *   401 signup_required   → sign-up sheet
 *   402 quota_exceeded    → the next plan with more renders ({ plan, upgradeTo })
 *   402 upgrade_required  → the plan that unlocks the feature ({ feature, upgradeTo })
 *
 * Works with errors thrown by src/lib/api.js and room-builder/api.ts (they
 * carry `status` and `code`) and with a raw response body.
 */
import { useSession } from '@/store/session'

import { isFeature, isPlanId, type FeatureId } from './plans'
import { openUpgrade } from './store'

export type PaywallCode = 'signup_required' | 'quota_exceeded' | 'upgrade_required'

type Errorish = {
  status?: number
  code?: string
  feature?: string
  upgradeTo?: string | null
  payload?: { feature?: string; upgradeTo?: string | null }
}

export function paywallCodeOf(err: unknown): PaywallCode | null {
  const e = (err ?? {}) as Errorish
  if (e.code === 'signup_required' || e.code === 'quota_exceeded' || e.code === 'upgrade_required') return e.code
  if (e.status === 402) return 'quota_exceeded'
  return null
}

/**
 * Open the right sheet for a paywall error. Returns true when it was one (so
 * the caller can skip its own error screen), false for anything else.
 */
export function handlePaywallError(err: unknown, opts: { feature?: FeatureId; onUnlocked?: () => void } = {}) {
  const code = paywallCodeOf(err)
  if (!code) return false
  const e = (err ?? {}) as Errorish
  const feature = [e.feature, e.payload?.feature, opts.feature].find(isFeature)
  const upgradeTo = [e.upgradeTo, e.payload?.upgradeTo].find(isPlanId) ?? null
  if (code === 'quota_exceeded') void useSession.getState().refresh()
  openUpgrade({
    reason: code === 'signup_required' ? 'signup' : code === 'quota_exceeded' ? 'quota' : 'feature',
    feature,
    planId: upgradeTo,
    onUnlocked: opts.onUnlocked,
  })
  return true
}
