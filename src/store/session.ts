/**
 * Session state — backed by the real auth API in server/.
 *
 *   POST /api/auth/signup  {name, email, password} → 201 {user}
 *   POST /api/auth/login   {email, password}       → 200 {user}
 *   POST /api/auth/logout                          → 204
 *   GET  /api/auth/me                              → 200 {user} (user is null for guests)
 *
 * Every answer also carries `plan` (the effective plan id), `entitlements`
 * (the plan's feature ids, see server/plans.js) and `usage` (the render
 * allowance) — kept here as `entitlements` and `credits`/`usage`. The paywall
 * (src/features/paywall) reads them; billing answers (checkout / cancel) have
 * the same shape and go through `applyAccount`.
 *
 * The session itself lives in an httpOnly cookie that JavaScript never sees.
 * What is persisted here is only a cached copy of the public user record (so
 * the UI does not flash "signed out" on reload), the last known allowance and
 * the guest counter. `/api/auth/me` is called once on start-up and is the
 * source of truth: `user: null` clears the cached user.
 *
 * The allowance (`credits`) is the server's number for a signed-in account —
 * it arrives as `usage` beside `user` in every auth answer and in every live
 * render answer (server/usage.js). Free is ONE render per account, for life;
 * paid plans reset monthly. Guests get no render at all: the free one needs an
 * account, and the server answers a guest's render 401 `signup_required`.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { DEFAULT_PLAN_ID, PLANS, getPlan } from '@contract/plans.js'

import { runBeforeLogout } from './syncBus'

/** A plan id from server/plans.js. */
export type Plan = 'free' | 'pro' | 'premium' | 'store'
export type AccountRole = 'consumer' | 'store'
/** `planStatus` as the server reports it (server/auth.js resolvePlan). */
export type PlanStatus = 'active' | 'canceled' | 'past_due' | 'expired'

export type SessionUser = {
  id: string
  name: string
  email: string
  role: AccountRole
  plan: Plan
  planStatus: PlanStatus
  /** ISO end of the paid period (null on free). */
  planRenewsAt: string | null
  /** Store accounts only: the id orders and the catalog point at. */
  storeId?: string | null
  createdAt: string
}

/** Renders on the current allowance. */
export type Credits = { used: number; total: number }

/** `usage` as the server reports it (server/usage.js). */
export type ServerUsage = {
  used: number
  total: number
  plan?: Plan
  /** 'lifetime' for the free render, 'month' for paid plans. */
  per?: 'lifetime' | 'month'
  remaining?: number
  period?: string | null
  resetsAt?: string | null
}

function creditsFrom(usage: unknown, fallback: Credits): Credits {
  const u = usage as Partial<ServerUsage> | null | undefined
  if (!u || typeof u.used !== 'number' || typeof u.total !== 'number') return fallback
  return { used: Math.max(0, u.used), total: Math.max(0, u.total) }
}

function usageFrom(usage: unknown): ServerUsage | null {
  const u = usage as Partial<ServerUsage> | null | undefined
  if (!u || typeof u.used !== 'number' || typeof u.total !== 'number') return null
  return u as ServerUsage
}

const isPlan = (v: unknown): v is Plan => PLANS.some((p) => p.id === v)

/** Renders each plan includes (lifetime for free, monthly otherwise). */
export const PLAN_CREDITS = Object.fromEntries(PLANS.map((p) => [p.id, p.renders.amount])) as Record<Plan, number>

/**
 * Renders without an account: none. The free render needs an account so the
 * server can enforce "one per person". Kept as an export (0) for the screens
 * that still compute `GUEST_FREE_GENERATIONS - used`.
 */
export const GUEST_FREE_GENERATIONS = 0

/**
 * i18n keys under `app.auth.errors`. `noAccount` / `wrongPassword` are kept for
 * compatibility — the server answers both with `invalid_credentials`.
 */
export type AuthErrorCode =
  | 'emailTaken'
  | 'noAccount'
  | 'wrongPassword'
  | 'invalidCredentials'
  | 'validation'
  | 'rateLimited'
  | 'network'
  | 'unknown'

/** Thrown by signUp/logIn. `code` is an i18n key under `app.auth.errors`. */
export class AuthFailure extends Error {
  code: AuthErrorCode
  /** The server's own message, when it sent one (shown for `validation`). */
  detail?: string
  constructor(code: AuthErrorCode, detail?: string) {
    super(detail || code)
    this.name = 'AuthFailure'
    this.code = code
    this.detail = detail
  }
}

type ApiUser = {
  id: string
  name: string
  email: string
  createdAt?: string
  role?: AccountRole
  plan?: Plan
  planStatus?: PlanStatus
  planRenewsAt?: string | null
  storeId?: string | null
}

/** Every auth answer (and checkout / cancel): `{ user, plan, entitlements, usage }`. */
export type AccountPayload = {
  user?: ApiUser | null
  plan?: Plan | null
  entitlements?: string[]
  usage?: ServerUsage | null
}

function mapCode(status: number, code?: string): AuthErrorCode {
  switch (code) {
    case 'email_taken':
      return 'emailTaken'
    case 'invalid_credentials':
      return 'invalidCredentials'
    case 'validation':
      return 'validation'
    case 'rate_limited':
      return 'rateLimited'
  }
  if (status === 409) return 'emailTaken'
  if (status === 401) return 'invalidCredentials'
  if (status === 429) return 'rateLimited'
  if (status === 400) return 'validation'
  return 'unknown'
}

async function authRequest(
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<AccountPayload | null> {
  let res: Response
  try {
    res = await fetch(`/api/auth/${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new AuthFailure('network')
  }
  if (res.status === 204) return null
  const payload = (await res.json().catch(() => ({}))) as AccountPayload & {
    error?: string
    code?: string
  }
  if (!res.ok) throw new AuthFailure(mapCode(res.status, payload.code), payload.error)
  return payload
}

function toUser(api: ApiUser, plan: Plan = DEFAULT_PLAN_ID as Plan): SessionUser {
  return {
    id: api.id,
    name: api.name,
    email: api.email,
    role: api.role === 'store' ? 'store' : 'consumer',
    plan: isPlan(api.plan) ? api.plan : plan,
    planStatus: api.planStatus ?? 'active',
    planRenewsAt: api.planRenewsAt ?? null,
    ...(api.role === 'store' ? { storeId: api.storeId ?? null } : {}),
    createdAt: api.createdAt ?? new Date().toISOString(),
  }
}

/** The state an auth / billing answer produces (null user = signed out). */
function accountState(payload: AccountPayload | null | undefined, prev: Pick<SessionState, 'credits' | 'user'>) {
  const api = payload?.user
  if (!api) {
    return { user: null, entitlements: [] as string[], usage: null, credits: { used: 0, total: 0 } }
  }
  const user = toUser(api, prev.user?.plan)
  const entitlements = Array.isArray(payload?.entitlements)
    ? payload.entitlements.filter((f): f is string => typeof f === 'string')
    : [...getPlan(user.plan).features]
  const usage = usageFrom(payload?.usage)
  return {
    user,
    entitlements,
    usage,
    credits: creditsFrom(usage, { used: 0, total: PLAN_CREDITS[user.plan] ?? 0 }),
  }
}

export type Credentials = { email: string; password: string }
export type Registration = Credentials & { name: string; accountType?: AccountRole; storeId?: string }

export type SessionStatus = 'unknown' | 'checking' | 'ready'

type SessionState = {
  user: SessionUser | null
  credits: Credits
  /** Feature ids the account's plan unlocks (server/plans.js FEATURES). */
  entitlements: string[]
  /** The server's full allowance view, when it sent one. */
  usage: ServerUsage | null
  /** Generations a signed-out visitor has already spent on this device. */
  guestGenerationsUsed: number
  /** True while an auth request is in flight. */
  pending: boolean
  /** Whether `/api/auth/me` has answered since the page loaded. */
  status: SessionStatus

  /** Asks the server who is signed in. Safe to call repeatedly. */
  refresh: () => Promise<SessionUser | null>
  signUp: (input: Registration) => Promise<SessionUser>
  logIn: (input: Credentials) => Promise<SessionUser>
  logOut: () => Promise<void>
  /**
   * Records that a render was spent. Pass the `usage` a live render answer
   * carried and the account's figures are taken from the server as they are;
   * without it (guests, or an older server) the local counter moves by one.
   * Returns false when nothing was left.
   */
  consumeGeneration: (usage?: ServerUsage | null) => boolean
  /** Renders left: plan credits when signed in, the guest allowance when not. */
  generationsLeft: () => number
  /** Take a `{ user, plan, entitlements, usage }` answer (checkout, cancel) as the truth. */
  applyAccount: (payload: AccountPayload) => void
  /** Signs out and wipes every local counter. Settings → danger row. */
  forgetEverything: () => Promise<void>
}

let inflightRefresh: Promise<SessionUser | null> | null = null

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,
      credits: { used: 0, total: GUEST_FREE_GENERATIONS },
      entitlements: [],
      usage: null,
      guestGenerationsUsed: 0,
      pending: false,
      status: 'unknown',

      refresh: () => {
        if (inflightRefresh) return inflightRefresh
        set({ status: 'checking' })
        inflightRefresh = (async () => {
          try {
            const payload = await authRequest('me', 'GET')
            const next = accountState(payload, get())
            set({ ...next, status: 'ready' })
            return next.user
          } catch (err) {
            // 401 → definitely signed out. A network failure keeps the cached
            // user so an offline reload does not log anybody out.
            if (err instanceof AuthFailure && err.code !== 'network') set({ user: null, entitlements: [], usage: null })
            set({ status: 'ready' })
            return get().user
          } finally {
            inflightRefresh = null
          }
        })()
        return inflightRefresh
      },

      signUp: async ({ name, email, password, accountType, storeId }) => {
        set({ pending: true })
        try {
          const payload = await authRequest('signup', 'POST', {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
            ...(accountType ? { accountType } : {}),
            ...(storeId ? { storeId } : {}),
          })
          if (!payload?.user) throw new AuthFailure('unknown')
          // A new account starts with its plan's allowance (the free render).
          const next = accountState(payload, { user: null, credits: get().credits })
          set({ ...next, status: 'ready' })
          return next.user as SessionUser
        } finally {
          set({ pending: false })
        }
      },

      logIn: async ({ email, password }) => {
        set({ pending: true })
        try {
          const payload = await authRequest('login', 'POST', {
            email: email.trim().toLowerCase(),
            password,
          })
          if (!payload?.user) throw new AuthFailure('unknown')
          // The server's figures for THIS account. The fallback (an older
          // server that sends none) starts clean rather than inheriting
          // whatever the previous account on this browser had spent.
          const next = accountState(payload, { user: null, credits: get().credits })
          set({ ...next, status: 'ready' })
          return next.user as SessionUser
        } finally {
          set({ pending: false })
        }
      },

      logOut: async () => {
        // Anything not yet mirrored to the account goes up while the cookie
        // is still valid — after this the device copy is wiped (sync.ts), so
        // this is the last chance for an edit made seconds ago.
        if (get().user) await runBeforeLogout()
        set({ user: null, entitlements: [], usage: null, credits: { used: 0, total: GUEST_FREE_GENERATIONS } })
        try {
          await authRequest('logout', 'POST')
        } catch {
          // Already signed out locally; nothing useful to tell the visitor.
        }
      },

      consumeGeneration: (usage) => {
        const { user, credits, guestGenerationsUsed } = get()
        if (user) {
          if (usage && typeof usage.used === 'number' && typeof usage.total === 'number') {
            set({ credits: creditsFrom(usage, credits), usage: usageFrom(usage) })
            return true
          }
          if (credits.used >= credits.total) return false
          set({ credits: { ...credits, used: credits.used + 1 } })
          return true
        }
        if (guestGenerationsUsed >= GUEST_FREE_GENERATIONS) return false
        set({ guestGenerationsUsed: guestGenerationsUsed + 1 })
        return true
      },

      generationsLeft: () => {
        const { user, credits, guestGenerationsUsed } = get()
        if (user) return Math.max(0, credits.total - credits.used)
        return Math.max(0, GUEST_FREE_GENERATIONS - guestGenerationsUsed)
      },

      applyAccount: (payload) => {
        if (!payload?.user) return
        set({ ...accountState(payload, get()), status: 'ready' })
      },

      forgetEverything: async () => {
        await get().logOut()
        set({
          user: null,
          entitlements: [],
          usage: null,
          credits: { used: 0, total: GUEST_FREE_GENERATIONS },
          guestGenerationsUsed: 0,
        })
      },
    }),
    {
      name: 'framespace.session.v2',
      // `pending` and `status` are request state — never persist them.
      partialize: (state) => ({
        user: state.user,
        credits: state.credits,
        entitlements: state.entitlements,
        usage: state.usage,
        guestGenerationsUsed: state.guestGenerationsUsed,
      }),
      // A user cached by an older build has no role / plan status, and its
      // plan may be the retired 'studio'. /api/auth/me corrects it on load.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SessionState>
        const user = p.user
          ? {
              ...p.user,
              role: p.user.role === 'store' ? ('store' as const) : ('consumer' as const),
              plan: isPlan(p.user.plan) ? p.user.plan : ('free' as Plan),
              planStatus: p.user.planStatus ?? ('active' as const),
              planRenewsAt: p.user.planRenewsAt ?? null,
            }
          : null
        return {
          ...current,
          ...p,
          user,
          entitlements: Array.isArray(p.entitlements) ? p.entitlements : user ? [...getPlan(user.plan).features] : [],
          usage: p.usage ?? null,
        }
      },
    }
  )
)

// Ask the server who is signed in as soon as anything imports the session.
// Also drop the old localStorage "account registry" from the scaffolding era.
if (typeof window !== 'undefined') {
  try {
    const legacy = window.localStorage.getItem('framespace.session.v1')
    if (legacy) {
      // Carry the guest allowance and credit counters across; drop the rest.
      const old = JSON.parse(legacy)?.state ?? {}
      useSession.setState((s) => ({
        guestGenerationsUsed: Math.max(s.guestGenerationsUsed, Number(old.guestGenerationsUsed) || 0),
        credits: old.credits && typeof old.credits.used === 'number' ? old.credits : s.credits,
      }))
      window.localStorage.removeItem('framespace.session.v1')
    }
  } catch {
    /* storage blocked — nothing to clean */
  }
  queueMicrotask(() => {
    void useSession.getState().refresh()
  })
}

/** Call once at start-up (idempotent). Exported for main.tsx / layouts. */
export function initSession() {
  return useSession.getState().refresh()
}

/** True when the visitor still has their one free render (brief §4). */
export function useGuestAllowance() {
  const user = useSession((s) => s.user)
  const used = useSession((s) => s.guestGenerationsUsed)
  return { isGuest: !user, left: Math.max(0, GUEST_FREE_GENERATIONS - used) }
}
