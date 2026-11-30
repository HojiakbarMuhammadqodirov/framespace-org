/**
 * Billing calls (server/billing.js). Answers that change the account carry
 * the same `{ user, plan, entitlements, usage }` as /api/auth/me and are fed
 * straight into the session, so every gate re-renders unlocked at once.
 */
import { useSession, type AccountPayload } from '@/store/session'

import type { PlanId } from './plans'

export type CheckoutResult =
  | { kind: 'activated'; manual: boolean }
  | { kind: 'redirect'; url: string }
  | { kind: 'signup' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message?: string; code?: string }

async function call(path: string, body?: unknown) {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  const payload = (await res.json().catch(() => ({}))) as AccountPayload & {
    error?: string
    code?: string
    mode?: 'manual' | 'redirect'
    checkoutUrl?: string | null
    activated?: boolean
    accessUntil?: string | null
  }
  return { res, payload }
}

/** Start paying for a plan. Without a provider (dev) the plan is active on return. */
export async function startCheckout(planId: PlanId): Promise<CheckoutResult> {
  try {
    const { res, payload } = await call('/api/billing/checkout', { planId })
    if (res.ok) {
      if (payload.mode === 'redirect' && payload.checkoutUrl) {
        window.location.assign(payload.checkoutUrl)
        return { kind: 'redirect', url: payload.checkoutUrl }
      }
      useSession.getState().applyAccount(payload)
      return { kind: 'activated', manual: payload.mode === 'manual' }
    }
    if (res.status === 401) return { kind: 'signup' }
    if (res.status === 501 || payload.code === 'billing_not_configured') return { kind: 'unavailable' }
    if (payload.code === 'already_subscribed') {
      await useSession.getState().refresh()
      return { kind: 'activated', manual: false }
    }
    return { kind: 'error', message: payload.error, code: payload.code }
  } catch {
    return { kind: 'error' }
  }
}

/** Stop renewing. The plan keeps working until `planRenewsAt`. */
export async function cancelSubscription(): Promise<{ ok: boolean; accessUntil?: string | null }> {
  try {
    const { res, payload } = await call('/api/billing/cancel')
    if (!res.ok) return { ok: false }
    useSession.getState().applyAccount(payload)
    return { ok: true, accessUntil: payload.accessUntil ?? null }
  } catch {
    return { ok: false }
  }
}
