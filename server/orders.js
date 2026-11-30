// The orders ledger: what consumers buy from stores through FrameSpace, and
// the commission each store owes for it.
//
//   POST /api/orders                        a signed-in buyer places an order
//   GET  /api/orders                        the buyer's own orders
//   GET  /api/business/orders[?period=]     a store's orders + commission (store plan)
//   GET  /api/business/commission?period=   a store's commission for one month
//
// Money is integer UZS throughout — never floats, never another currency. An
// order spanning several stores is split per store at write time: each store
// line keeps its own subtotal, the commission rate in force at that moment and
// `commissionUzs = round(subtotal × rate)`, so a later rate change never
// rewrites history. Nothing is charged here: status starts 'pending' and the
// store fulfils and collects payment itself (payment capture comes with the
// payment provider, see billing.js).
//
// Prices are never taken from the client. Every line is priced here: catalog
// pieces from server/furnishCatalog.json (generated from the catalog), store
// products through `resolveProduct` (server/business.js — published pieces
// only). The line's store comes from the same record. An unknown product is a
// 400 `unknown_product`; a `unitPriceUzs` in the request is ignored.

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'

import { JsonStore } from './lib/jsonStore.js'
import { HttpError, asyncRoute, badRequest, rateLimit } from './lib/http.js'
import { getPlan } from './plans.js'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const MAX_ITEMS = 50
const MAX_QTY = 99

/** Catalog pieces by id, read once. Missing file = no catalog pieces orderable. */
const CATALOG = (() => {
  const map = new Map()
  try {
    const file = new URL('./furnishCatalog.json', import.meta.url)
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    for (const p of data.products || []) {
      if (!p?.id || !Number.isInteger(p.priceUzs) || !p.store?.id) continue
      map.set(p.id, { storeId: p.store.id, priceUzs: p.priceUzs, names: p.names || {} })
    }
  } catch (err) {
    console.warn('[orders] furnishCatalog.json unreadable — only store products can be ordered:', err?.message || err)
  }
  return map
})()

/** The store commission rate in force now (plans.js, STORE_COMMISSION_RATE). */
export const commissionRate = () => Number(getPlan('store').commissionRate) || 0

export const commissionOf = (subtotalUzs, rate = commissionRate()) => Math.round(subtotalUzs * rate)

const periodOf = (iso) => String(iso).slice(0, 7)
const currentPeriod = () => new Date().toISOString().slice(0, 7)

/**
 * Validate the request and price every line on the server.
 * `resolveProduct(id)` → `{ storeId, priceUzs, name } | null` for store products.
 */
async function readOrder(body, { resolveProduct, locale }) {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const items = b.items
  if (!Array.isArray(items) || items.length === 0) throw badRequest('Add at least one item.', { items: 'required' })
  if (items.length > MAX_ITEMS) throw badRequest(`At most ${MAX_ITEMS} items per order.`, { items: `at most ${MAX_ITEMS}` })

  const clean = []
  for (const [i, it] of items.entries()) {
    const f = (k) => `items[${i}].${k}`
    if (!it || typeof it !== 'object') throw badRequest(`Item ${i + 1} is not valid.`, { [`items[${i}]`]: 'must be an object' })
    const productId = String(it.productId ?? '').trim()
    const qty = Number(it.qty)
    if (!ID_RE.test(productId)) throw badRequest(`Item ${i + 1} has no valid product.`, { [f('productId')]: 'invalid' })
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      throw badRequest(`Quantity must be a whole number from 1 to ${MAX_QTY}.`, { [f('qty')]: `1–${MAX_QTY}` })
    }
    let known = null
    const fromCatalog = CATALOG.get(productId)
    if (fromCatalog) {
      known = {
        storeId: fromCatalog.storeId,
        priceUzs: fromCatalog.priceUzs,
        name: fromCatalog.names[locale] || fromCatalog.names.en || fromCatalog.names.uz || productId,
      }
    } else if (resolveProduct) {
      known = await resolveProduct(productId)
    }
    if (!known) {
      throw new HttpError(400, `Item ${i + 1} is not a product we sell.`, { code: 'unknown_product', fields: { [f('productId')]: 'unknown' } })
    }
    clean.push({
      storeId: known.storeId,
      productId,
      qty,
      unitPriceUzs: known.priceUzs,
      lineTotalUzs: qty * known.priceUzs,
      ...(known.name ? { name: String(known.name).slice(0, 160) } : {}),
    })
  }

  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const contact = b.contact && typeof b.contact === 'object' ? b.contact : {}
  return {
    items: clean,
    note: str(b.note, 1000),
    contact: { name: str(contact.name, 120), phone: str(contact.phone, 40) },
    projectId: typeof b.projectId === 'string' && ID_RE.test(b.projectId) ? b.projectId : null,
  }
}

function readPeriod(query, { required } = {}) {
  const raw = query?.period
  if (raw === undefined || raw === '') {
    if (required) return currentPeriod()
    return null
  }
  if (typeof raw !== 'string' || !PERIOD_RE.test(raw)) throw badRequest('Use a period like 2026-12.', { period: 'YYYY-MM' })
  return raw
}

/** One store's view of an order: only its own lines, never other stores'. */
function storeView(order, line) {
  return {
    id: order.id,
    createdAt: order.createdAt,
    status: line.status,
    customer: order.customer,
    note: order.note,
    projectId: order.projectId,
    items: line.items,
    subtotalUzs: line.subtotalUzs,
    commissionRate: line.commissionRate,
    commissionUzs: line.commissionUzs,
  }
}

function summarise(lines) {
  return lines.reduce(
    (acc, l) => {
      acc.orders += 1
      acc.grossUzs += l.subtotalUzs
      acc.commissionUzs += l.commissionUzs
      return acc
    },
    { orders: 0, grossUzs: 0, commissionUzs: 0 }
  )
}

/**
 * @param {{ dataDir: string, auth: any, billing: { requireAccount: any, requireFeature: (f: string) => any },
 *           resolveProduct?: (productId: string) => Promise<{ storeId: string, priceUzs: number, name?: string } | null> }} deps
 */
export function createOrders({ dataDir, auth, billing, resolveProduct }) {
  const store = new JsonStore(path.join(dataDir, 'orders.json'), () => ({ version: 1, orders: [] }))
  const router = express.Router()
  const orderLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 30, name: 'orders' })

  const requireStore = asyncRoute(async (req, res, next) => {
    const user = req.user || (await auth.currentUser(req))
    if (!user) throw new HttpError(401, 'Sign in first.', { code: 'unauthenticated' })
    if (user.role !== 'store' || !user.storeId) {
      throw new HttpError(403, 'This is for store accounts.', { code: 'store_only' })
    }
    req.user = user
    next()
  })

  router.post(
    '/orders',
    orderLimit,
    billing.requireAccount,
    asyncRoute(async (req, res) => {
      const locale = String(req.body?.locale || req.headers['accept-language'] || 'uz').slice(0, 2).toLowerCase()
      const input = await readOrder(req.body, { resolveProduct, locale })
      const rate = commissionRate()
      const byStore = new Map()
      for (const item of input.items) {
        if (!byStore.has(item.storeId)) byStore.set(item.storeId, [])
        byStore.get(item.storeId).push(item)
      }
      const stores = [...byStore].map(([storeId, items]) => {
        const subtotalUzs = items.reduce((s, it) => s + it.lineTotalUzs, 0)
        return { storeId, items, subtotalUzs, commissionRate: rate, commissionUzs: commissionOf(subtotalUzs, rate), status: 'pending' }
      })
      const order = {
        id: `ord_${crypto.randomBytes(8).toString('base64url')}`,
        createdAt: new Date().toISOString(),
        status: 'pending',
        currency: 'UZS',
        buyerId: req.user.id,
        customer: { name: input.contact.name || req.user.name, email: req.user.email, phone: input.contact.phone || null },
        note: input.note,
        projectId: input.projectId,
        stores,
        totalUzs: stores.reduce((s, l) => s + l.subtotalUzs, 0),
        commissionUzs: stores.reduce((s, l) => s + l.commissionUzs, 0),
      }
      await store.update((data) => {
        data.orders.push(order)
      })
      res.status(201).json({ order })
    })
  )

  router.get(
    '/orders',
    billing.requireAccount,
    asyncRoute(async (req, res) => {
      const orders = await store.read((data) => data.orders.filter((o) => o.buyerId === req.user.id).reverse())
      res.json({ orders })
    })
  )

  // The orders inbox is a store-plan feature ('leads'); the commission
  // statement is not — a store always sees what it owes.
  router.get(
    '/business/orders',
    requireStore,
    billing.requireFeature('leads'),
    asyncRoute(async (req, res) => {
      const period = readPeriod(req.query)
      const storeId = req.user.storeId
      const orders = await store.read((data) =>
        data.orders
          .filter((o) => !period || periodOf(o.createdAt) === period)
          .flatMap((o) => o.stores.filter((l) => l.storeId === storeId).map((l) => storeView(o, l)))
          .reverse()
      )
      res.json({ storeId, period, currency: 'UZS', orders, totals: summarise(orders) })
    })
  )

  router.get(
    '/business/commission',
    requireStore,
    asyncRoute(async (req, res) => {
      const period = readPeriod(req.query, { required: true })
      const storeId = req.user.storeId
      const lines = await store.read((data) =>
        data.orders
          .filter((o) => periodOf(o.createdAt) === period)
          .flatMap((o) => o.stores.filter((l) => l.storeId === storeId))
      )
      const totals = summarise(lines)
      const plan = getPlan('store')
      res.json({
        storeId,
        period,
        currency: 'UZS',
        commissionRate: commissionRate(),
        ...totals,
        subscription: { planId: plan.id, priceUsd: plan.priceUsd, interval: plan.interval, active: req.user.plan === plan.id },
        status: period < currentPeriod() ? 'due' : 'accruing',
      })
    })
  )

  return { router }
}
