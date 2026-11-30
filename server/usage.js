// Per-account generation allowance, by plan (see plans.js).
//
//   free     — `renders.per === 'lifetime'`: ONE photo → render per account,
//              ever. Not monthly. It needs an account, so it is enforced here
//              and not by a browser counter a guest could clear.
//   paid     — `renders.per === 'month'`: the plan's monthly amount, counted
//              per calendar month (UTC), reset on the 1st.
//
// One row per user: `{ lifetime, period, month }`. `lifetime` counts every
// finished generation the account ever made (so the free render is spent once,
// even after a paid plan lapses back to free); `month` counts only the
// generations made on a monthly plan in `period`, so a free user who upgrades
// gets the paid plan's full allowance instead of one less.
//
// Demo-mode renders are canned illustrations and are never counted — unless
// COUNT_DEMO_RENDERS=1, which exists so the paywall can be exercised end to
// end without provider keys. Guests are not tracked: /api/render* answers them
// 401 `signup_required` before any work is done (index.js).

import path from 'node:path'

import { JsonStore } from './lib/jsonStore.js'
import { getPlan } from './plans.js'

export const COUNT_DEMO_RENDERS = process.env.COUNT_DEMO_RENDERS === '1'

const periodOf = (date = new Date()) => date.toISOString().slice(0, 7)

function nextMonth(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString()
}

/** Older rows were `{ period, used }` for a monthly free allowance. */
function normalise(row) {
  if (!row) return { lifetime: 0, period: null, month: 0 }
  if (row.lifetime === undefined) {
    const used = Number(row.used) || 0
    return { lifetime: used, period: row.period ?? null, month: 0 }
  }
  return { lifetime: Number(row.lifetime) || 0, period: row.period ?? null, month: Number(row.month) || 0 }
}

/**
 * `{ plan, per, used, total, remaining, period, resetsAt }` — what every auth
 * answer and every live render answer carries as `usage`. For the lifetime
 * free render `period` and `resetsAt` are null: it does not come back.
 */
export function usageView(row, planId) {
  const plan = getPlan(planId)
  const r = normalise(row)
  const total = Math.max(0, Number(plan.renders?.amount) || 0)
  if (plan.renders?.per === 'month') {
    const period = periodOf()
    const used = r.period === period ? r.month : 0
    return { plan: plan.id, per: 'month', used, total, remaining: Math.max(0, total - used), period, resetsAt: nextMonth() }
  }
  const used = r.lifetime
  return { plan: plan.id, per: 'lifetime', used, total, remaining: Math.max(0, total - used), period: null, resetsAt: null }
}

export function createUsage({ dataDir }) {
  const store = new JsonStore(path.join(dataDir, 'usage.json'), () => ({ version: 2, users: {} }))

  return {
    /** The allowance of `userId` on `planId` right now. */
    get(userId, planId) {
      return store.read((data) => usageView(data.users[userId], planId))
    },
    /** Count one finished generation on `planId` and return the new figures. */
    consume(userId, planId) {
      return store.update((data) => {
        const r = normalise(data.users[userId])
        const plan = getPlan(planId)
        r.lifetime += 1
        if (plan.renders?.per === 'month') {
          const period = periodOf()
          r.month = (r.period === period ? r.month : 0) + 1
          r.period = period
        }
        data.users[userId] = r
        data.version = 2
        return usageView(r, planId)
      })
    },
  }
}
