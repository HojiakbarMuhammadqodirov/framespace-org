// /api/furnish — the core consumer flow: ONE photo of a real room in, the same
// photo back with real catalog products placed in it, plus the shopping list.
//
//   POST /api/furnish
//     { photo: { data, mediaType }, style, budget?, notes?, locale?,
//       lighting: { timeOfDay, weather, mood }, productIds? }
//   → { renderId, render, demo, brief, products, totalUzs, budget, lighting, usage, elapsedMs }
//
//   POST /api/furnish/:renderId/relight   { lighting, locale? }     (feature 'relight', Pro+)
//   → the same shape, rendered again from the stored original photo
//
// Pipeline:
//   1. Claude (claude.js buildFurnishPlan) reads the photo and picks 3–6
//      products by id from server/furnishCatalog.json, with placements.
//      Without ANTHROPIC_API_KEY a deterministic demo picker stands in.
//   2. Prices, names and stores come from the catalog on THIS server — never
//      from the client or from the model. A budget is enforced here too.
//      `productIds` may also name published store products (business.js
//      resolveFurnishProduct): they are looked up per request, priced from
//      the store's listing, and their first photo is the reference shot.
//   3. Gemini (gemini.js renderFurnished) edits the user's photo with the
//      products' reference shots (public/products/<asset>.webp) and a prompt
//      built from the placements and the lighting settings. Without
//      GEMINI_API_KEY the demo composite (demo.js) stands in.
//   4. The original photo + plan are kept under DATA_DIR/furnish/ for
//      FURNISH_RETENTION_HOURS (default 72) so Relight can re-render it.
//
// Allowance: every furnish and every relight is one render (index.js
// checkAllowance/spendAllowance, plans.js amounts). Guests get 401
// signup_required, an exhausted allowance 402 quota_exceeded, relight on a
// plan without it 402 upgrade_required.

import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'

import { buildFurnishPlan, claudeConfigured } from './claude.js'
import { geminiConfigured, renderFurnished } from './gemini.js'
import { demoFurnishComposite, imageSize } from './demo.js'
import { FURNISH_COPY, resolveLocale, styleName } from './i18n.js'
import { HttpError, asyncRoute, badRequest } from './lib/http.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.join(here, '..', 'public')
const CATALOG = JSON.parse(fs.readFileSync(path.join(here, 'furnishCatalog.json'), 'utf8')).products
const BY_ID = new Map(CATALOG.map((p) => [p.id, p]))
const PRODUCT_ID_RE = /^[A-Za-z0-9_-]{1,80}$/

const RETENTION_MS = Number(process.env.FURNISH_RETENTION_HOURS || 72) * 3600 * 1000
const MIN_PIECES = 3
const MAX_PIECES = 6

export const LIGHTING = {
  timeOfDay: ['morning', 'noon', 'golden', 'evening', 'night'],
  weather: ['clear', 'overcast', 'rain', 'snow'],
  mood: ['warm', 'neutral', 'cool'],
}
const DEFAULT_LIGHTING = { timeOfDay: 'noon', weather: 'clear', mood: 'neutral' }

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_PHOTO_BASE64 = 12 * 1024 * 1024
const RENDER_ID_RE = /^fr_[A-Za-z0-9_-]{16,40}$/

// Rough rates to turn a non-UZS budget into soʻm. The catalog is UZS only.
const TO_UZS = { UZS: 1, USD: 12700, EUR: 13800, GBP: 16100, RUB: 138, KZT: 26.5 }

/* --------------------------------------------------------------- inputs */

const copy = (locale) => FURNISH_COPY[locale] || FURNISH_COPY.en

function readPhoto(raw, locale) {
  const C = copy(locale)
  if (!raw || typeof raw !== 'object' || typeof raw.data !== 'string' || !raw.data) {
    throw badRequest(C.photoMissing, { photo: 'required' })
  }
  let data = raw.data
  let mediaType = raw.mediaType
  const m = /^data:([^;,]+);base64,/.exec(data)
  if (m) {
    mediaType = mediaType || m[1]
    data = data.slice(m[0].length)
  }
  mediaType = String(mediaType || 'image/jpeg').toLowerCase()
  if (mediaType === 'image/jpg') mediaType = 'image/jpeg'
  if (!MEDIA_TYPES.includes(mediaType)) throw badRequest(C.photoInvalid, { 'photo.mediaType': 'unsupported' })
  if (data.length > MAX_PHOTO_BASE64) throw badRequest(C.photoLarge, { 'photo.data': 'too large' })
  if (data.length < 16 || !BASE64_RE.test(data)) throw badRequest(C.photoInvalid, { 'photo.data': 'invalid base64' })
  return { data, mediaType }
}

export function readLighting(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const [key, allowed] of Object.entries(LIGHTING)) {
    const value = src[key] ?? DEFAULT_LIGHTING[key]
    if (!allowed.includes(value)) {
      throw badRequest(`lighting.${key} must be one of: ${allowed.join(', ')}.`, { [`lighting.${key}`]: 'invalid' })
    }
    out[key] = value
  }
  return out
}

function readBudget(raw) {
  if (raw === undefined || raw === null || raw === '' || raw === 0) return null
  const limit = typeof raw === 'object' ? Number(raw.limit) : Number(raw)
  const currency = typeof raw === 'object' && typeof raw.currency === 'string' ? raw.currency.toUpperCase() : 'UZS'
  if (!limit) return null
  if (!Number.isFinite(limit) || limit < 0 || limit > 1e13) throw badRequest('That budget is not a sensible number.', { budget: 'invalid' })
  const rate = TO_UZS[currency]
  if (!rate) throw badRequest('Budgets are in UZS.', { 'budget.currency': 'unsupported' })
  return Math.round(limit * rate)
}

/** "Mid-century modern" / "midCentury" / "modern-luxe" → catalog style key. */
function styleKeyOf(style) {
  const k = String(style || '').toLowerCase().replace(/[^a-z]/g, '')
  if (k.startsWith('midcentury')) return 'midCentury'
  if (k.startsWith('modernlux')) return 'modernLuxe'
  if (k === 'boho') return 'bohemian'
  return ['scandinavian', 'japandi', 'minimalist', 'industrial', 'bohemian', 'coastal'].find((s) => s === k) || null
}

function readRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the photo and settings as a JSON object.', { body: 'must be an object' })
  }
  const locale = resolveLocale(body.locale)
  const photo = readPhoto(body.photo, locale)
  const style = typeof body.style === 'string' ? body.style.trim() : ''
  if (!style || style.length > 64) throw badRequest('Pick a design style first.', { style: 'required' })
  const notes = typeof body.notes === 'string' ? body.notes.trim() : ''
  if (notes.length > 1000) throw badRequest('Keep your note under 1000 characters.', { notes: 'at most 1000 characters' })
  // Shape only here; whether an id is a real product is settled by `lookupFor`.
  const productIds = Array.isArray(body.productIds)
    ? [...new Set(body.productIds.filter((id) => typeof id === 'string' && PRODUCT_ID_RE.test(id)))].slice(0, MAX_PIECES)
    : []
  return { photo, style, styleKey: styleKeyOf(style), notes, budgetUzs: readBudget(body.budget), lighting: readLighting(body.lighting), productIds }
}

/* ---------------------------------------------------------- the choice */

const DEMO_SLOTS = [
  { slot: 'main', categories: ['seating'], minWidthCm: 120, anchorX: 0.42, anchorY: 0.8 },
  { slot: 'front', categories: ['table'], maxHeightCm: 60, anchorX: 0.47, anchorY: 0.93 },
  { slot: 'left', categories: ['lighting', 'storage'], anchorX: 0.13, anchorY: 0.78 },
  { slot: 'corner', categories: ['plants'], anchorX: 0.87, anchorY: 0.84 },
  { slot: 'right', categories: ['seating', 'storage', 'table'], maxWidthCm: 110, anchorX: 0.73, anchorY: 0.76 },
]

/** Without Claude: style first, then what still fits the budget. */
function demoPlan({ styleKey, budgetUzs, productIds, locale, style }, byId = BY_ID) {
  const C = copy(locale)
  const picked = []
  let total = 0
  const fits = (p) => !budgetUzs || total + p.priceUzs <= budgetUzs
  for (const id of productIds) {
    const p = byId.get(id)
    picked.push({ productId: id, placement: C.placements.requested, imagePlacement: 'in the largest free floor area', anchorX: 0.5, anchorY: 0.82, reason: C.reason })
    total += p.priceUzs
  }
  const score = (p) => (p.style === styleKey ? 4 : 0) + (p.rooms.includes('living') ? 1 : 0) + (p.inStock ? 0.5 : 0)
  for (const slot of DEMO_SLOTS) {
    if (picked.length >= 5) break
    const best = CATALOG.filter(
      (p) =>
        slot.categories.includes(p.category) &&
        !picked.some((x) => x.productId === p.id) &&
        (!slot.minWidthCm || p.dimensions.widthCm >= slot.minWidthCm) &&
        (!slot.maxWidthCm || p.dimensions.widthCm <= slot.maxWidthCm) &&
        (!slot.maxHeightCm || p.dimensions.heightCm <= slot.maxHeightCm) &&
        fits(p)
    ).sort((a, b) => score(b) - score(a) || a.priceUzs - b.priceUzs)[0]
    if (!best) continue
    picked.push({
      productId: best.id,
      placement: C.placements[slot.slot],
      imagePlacement: C.placements[slot.slot],
      anchorX: slot.anchorX,
      anchorY: slot.anchorY,
      reason: C.reason,
    })
    total += best.priceUzs
  }
  // Requested pieces were laid in first at a generic spot: spread them out.
  picked.forEach((s, i) => {
    if (s.placement === C.placements.requested) s.anchorX = 0.3 + 0.4 * (i / Math.max(1, productIds.length))
  })
  const shownStyle = styleName(style, locale)
  return {
    demo: true,
    room: { roomType: 'living', estimatedWidthM: 3.8, estimatedDepthM: 4.4, estimatedHeightM: 2.7, existingFeatures: C.features, existingFurniture: [], lightingNotes: C.lightingNotes, freeFloor: '' },
    design: { styleName: shownStyle, summary: C.summary(shownStyle, picked.length) },
    selections: picked,
    sceneNotes: '',
  }
}

const clamp01 = (n, fallback) => (Number.isFinite(Number(n)) ? Math.max(0, Math.min(1, Number(n))) : fallback)

/**
 * Keep only real catalog ids, once each; add any piece the shopper asked
 * for; cap at six; and drop the dearest optional pieces until the budget holds.
 */
function settleSelections(plan, { productIds, budgetUzs, locale }, byId = BY_ID) {
  const C = copy(locale)
  const seen = new Set()
  let list = (Array.isArray(plan.selections) ? plan.selections : []).filter((s) => {
    if (!s || !byId.has(s.productId) || seen.has(s.productId)) return false
    seen.add(s.productId)
    return true
  })
  for (const id of productIds) {
    if (seen.has(id)) continue
    seen.add(id)
    list.unshift({ productId: id, placement: C.placements.requested, imagePlacement: 'in the largest free floor area, not blocking doors or windows', anchorX: 0.5, anchorY: 0.82, reason: C.reason })
  }
  list = list.slice(0, MAX_PIECES).map((s) => ({
    productId: s.productId,
    placement: String(s.placement || '').slice(0, 300),
    imagePlacement: String(s.imagePlacement || s.placement || '').slice(0, 600),
    anchorX: clamp01(s.anchorX, 0.5),
    anchorY: clamp01(s.anchorY, 0.8),
    reason: String(s.reason || '').slice(0, 300),
  }))
  const totalOf = (l) => l.reduce((sum, s) => sum + byId.get(s.productId).priceUzs, 0)
  if (budgetUzs) {
    while (list.length > 1 && totalOf(list) > budgetUzs) {
      const optional = list.filter((s) => !productIds.includes(s.productId))
      if (!optional.length) break
      const dearest = optional.reduce((a, b) => (byId.get(a.productId).priceUzs >= byId.get(b.productId).priceUzs ? a : b))
      list = list.filter((s) => s !== dearest)
    }
  }
  return list
}

/* -------------------------------------------------------- the picture */

const refCache = new Map()

/** The media type from the file's magic bytes (store uploads are jpeg, png or webp). */
function sniffImageType(buf) {
  if (buf.length > 3 && buf.readUInt32BE(0) === 0x89504e47) return 'image/png'
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg'
  return 'image/webp'
}

/**
 * A product's reference shot, base64 + pixel size: public/products for the
 * curated catalog, the store's first upload (`imageFile`) for a store product.
 */
async function referenceOf(product) {
  const key = `${product.id}|${product.imageUrl}`
  if (refCache.has(key)) return refCache.get(key)
  const file = product.imageFile || path.join(PUBLIC_DIR, product.imageUrl.replace(/^\/+/, ''))
  const buf = await fsp.readFile(file)
  const size = imageSize(buf) || { width: 800, height: 800 }
  const ref = { data: buf.toString('base64'), mediaType: sniffImageType(buf), ...size }
  // Store photos can be replaced under the same product; keep the cache small.
  if (refCache.size > 200) refCache.delete(refCache.keys().next().value)
  refCache.set(key, ref)
  return ref
}

const LIGHT_TEXT = {
  timeOfDay: {
    morning: 'Early morning: soft, low-angle fresh sunlight entering through the windows, gentle long shadows, slightly cool bright sky outside.',
    noon: 'Midday: bright, high daylight, crisp short shadows, the room evenly and clearly lit.',
    golden: 'Golden hour: low warm sun raking through the windows, long amber light patches across the floor and walls, long soft shadows.',
    evening: 'Evening blue hour: deep blue dusk outside the windows, the interior lamps and ceiling lights switched on, warm pools of artificial light.',
    night: 'Night: dark sky outside with faint reflections in the window glass, the room lit only by its lamps and ceiling lights, cosy contrast.',
  },
  weather: {
    clear: 'Clear sky visible through the windows.',
    overcast: 'Overcast sky outside: soft, diffuse, almost shadowless daylight.',
    rain: 'Rain outside: raindrops and streaks on the window glass, a wet grey view, muted cool daylight.',
    snow: 'Snow outside: snow-covered view through the windows, bright cold diffuse light bouncing in.',
  },
  mood: {
    warm: 'Warm white balance, about 2700 K: cosy, honey-toned light.',
    neutral: 'Neutral white balance, about 4000 K: true-to-life colours.',
    cool: 'Cool white balance, about 5500 K: crisp, airy, slightly blue light.',
  },
}

export function lightingPrompt(lighting) {
  return [LIGHT_TEXT.timeOfDay[lighting.timeOfDay], LIGHT_TEXT.weather[lighting.weather], LIGHT_TEXT.mood[lighting.mood]].join(' ')
}

const pct = (n) => `${Math.round(n * 100)}%`

function furnishPrompt({ selections, plan, style, lighting, byId }) {
  const lines = selections.map((s, i) => {
    const p = byId.get(s.productId)
    const d = p.dimensions
    return `${i + 1}. ${p.names.en} — reference image ${i + 1}. Real size ${d.widthCm} cm wide × ${d.depthCm} cm deep × ${d.heightCm} cm high. ${s.imagePlacement} (its centre about ${pct(s.anchorX)} from the left edge, its base about ${pct(s.anchorY)} down the frame).`
  })
  return [
    `Furnish this room photograph with exactly these ${selections.length} products, one of each, each exactly as shown in its reference image:`,
    ...lines,
    plan.room?.freeFloor ? `Free space in the room: ${plan.room.freeFloor}` : '',
    plan.sceneNotes ? `Also: ${plan.sceneNotes}` : '',
    `Overall style: ${style}. Furniture already in the photo stays as it is unless a listed product takes its place.`,
    `Lighting of the final photo — re-light the whole scene consistently (window light, the view outside, lamp glow, and the shadows of every piece): ${lightingPrompt(lighting)}`,
  ]
    .filter(Boolean)
    .join('\n')
}

async function paint({ photo, selections, plan, style, lighting, locale, label, byId = BY_ID }) {
  const products = selections.map((s) => byId.get(s.productId))
  const refs = await Promise.all(products.map(referenceOf))
  if (geminiConfigured()) {
    const image = await renderFurnished({
      photo,
      prompt: furnishPrompt({ selections, plan, style, lighting, byId }),
      referenceImages: products.map((p, i) => ({
        data: refs[i].data,
        mediaType: refs[i].mediaType,
        label: `${p.names.en}, ${p.dimensions.widthCm}×${p.dimensions.depthCm}×${p.dimensions.heightCm} cm`,
      })),
      label,
    })
    return { render: `data:${image.mediaType};base64,${image.data}`, demo: false }
  }
  const size = imageSize(Buffer.from(photo.data.slice(0, 200_000), 'base64')) || { width: 1280, height: 960 }
  return {
    render: demoFurnishComposite({
      photo: { ...photo, ...size },
      pieces: selections.map((s, i) => ({
        ...refs[i],
        widthCm: products[i].dimensions.widthCm,
        anchorX: s.anchorX,
        anchorY: s.anchorY,
        hangs: products[i].category === 'lighting' && /hanging|ceiling|pendant/i.test(products[i].asset || ''),
      })),
      lighting,
      label: { uz: 'Namunaviy koʻrinish', ru: 'Демо-превью', en: 'Demo preview' }[locale] || 'Demo preview',
    }),
    demo: true,
  }
}

/* ------------------------------------------------------------- answer */

function answer({ id, record, render, demo, usage, startedAt, byId = BY_ID }) {
  const { plan, selections, locale, budgetUzs, lighting } = record
  const products = selections.map((s) => {
    const p = byId.get(s.productId)
    return {
      id: p.id,
      slug: p.slug,
      name: p.names[locale] || p.names.en,
      category: p.category,
      priceUzs: p.priceUzs,
      store: p.store,
      imageUrl: p.imageUrl,
      modelUrl: p.modelUrl,
      dimensions: p.dimensions,
      inStock: p.inStock,
      placement: s.placement,
      reason: s.reason,
    }
  })
  const totalUzs = products.reduce((sum, p) => sum + p.priceUzs, 0)
  return {
    renderId: id,
    render,
    demo,
    style: record.style,
    locale,
    brief: { room: plan.room, design: plan.design },
    products,
    totalUzs,
    currency: 'UZS',
    budget: budgetUzs ? { limitUzs: budgetUzs, withinBudget: totalUzs <= budgetUzs } : null,
    lighting,
    usage,
    elapsedMs: Date.now() - startedAt,
  }
}

/* ------------------------------------------------------------- storage */

function createOriginals(dataDir) {
  const dir = path.join(dataDir, 'furnish')
  const fileOf = (id) => path.join(dir, `${id}.json`)

  async function sweep() {
    let names = []
    try {
      names = await fsp.readdir(dir)
    } catch {
      return
    }
    const cutoff = Date.now() - RETENTION_MS
    await Promise.all(
      names
        .filter((n) => n.endsWith('.json'))
        .map(async (n) => {
          const file = path.join(dir, n)
          const st = await fsp.stat(file).catch(() => null)
          if (st && st.mtimeMs < cutoff) await fsp.rm(file, { force: true })
        })
    )
  }
  sweep()
  setInterval(sweep, 60 * 60 * 1000).unref()

  return {
    async save(id, record) {
      await fsp.mkdir(dir, { recursive: true })
      const tmp = `${fileOf(id)}.${process.pid}.tmp`
      await fsp.writeFile(tmp, JSON.stringify(record))
      await fsp.rename(tmp, fileOf(id))
    },
    async load(id) {
      try {
        const st = await fsp.stat(fileOf(id))
        if (st.mtimeMs < Date.now() - RETENTION_MS) return null
        return JSON.parse(await fsp.readFile(fileOf(id), 'utf8'))
      } catch {
        return null
      }
    },
  }
}

/* -------------------------------------------------------------- router */

/**
 * @param {object} deps
 * @param {string} deps.dataDir
 * @param {object} deps.billing   createBilling() — requireAccount / requireFeature
 * @param {object} deps.render    index.js render plumbing: { limiter, timeoutMs,
 *   timeout, checkAllowance, releaseAllowance, spendAllowance, providerFailure }
 * @param {(id: string) => Promise<object|null>} [deps.resolveStoreProduct]
 *   business.js resolveFurnishProduct: a published store product in the
 *   furnishCatalog.json shape (plus `imageFile`), or null.
 */
export function createFurnish({ dataDir, billing, render, resolveStoreProduct }) {
  const router = express.Router()

  /**
   * The catalog for one request: the curated pieces plus whichever of `ids`
   * are published store products. Unknown ids are dropped, never trusted.
   */
  async function lookupFor(ids) {
    const extras = new Map()
    if (resolveStoreProduct) {
      await Promise.all(
        ids
          .filter((id) => !BY_ID.has(id))
          .map(async (id) => {
            const p = await resolveStoreProduct(id).catch(() => null)
            if (p) extras.set(id, p)
          })
      )
    }
    const byId = extras.size ? new Map([...BY_ID, ...extras]) : BY_ID
    return { byId, extras: [...extras.values()], known: ids.filter((id) => byId.has(id)) }
  }
  const originals = createOriginals(dataDir)
  const { limiter, timeout, timeoutMs, checkAllowance, releaseAllowance, spendAllowance, providerFailure } = render

  const withAllowance = (fn) => async (req, res) => {
    try {
      return await fn(req, res)
    } finally {
      releaseAllowance(req.allowanceUser)
    }
  }

  router.post(
    '/furnish',
    limiter,
    timeout(timeoutMs),
    billing.requireAccount,
    asyncRoute(
      withAllowance(async (req, res) => {
        const raw = readRequest(req.body)
        const { byId, extras, known } = await lookupFor(raw.productIds)
        const input = { ...raw, productIds: known }
        const locale = resolveLocale(req.body.locale, req.headers['accept-language'])
        const account = (req.allowanceUser = await checkAllowance(req, locale))
        const startedAt = Date.now()

        // 1. Claude reads the room and picks the products.
        let plan
        try {
          plan = claudeConfigured()
            ? await buildFurnishPlan({
                photo: input.photo,
                catalog: extras.length ? [...CATALOG, ...extras] : CATALOG,
                style: input.style,
                budgetUzs: input.budgetUzs,
                notes: input.notes,
                mustInclude: input.productIds,
                locale,
              })
            : demoPlan({ ...input, locale }, byId)
        } catch (err) {
          throw providerFailure(err, 'furnish:plan', locale)
        }
        if (req.timedOut) return
        const selections = settleSelections(plan, { productIds: input.productIds, budgetUzs: input.budgetUzs, locale }, byId)
        if (!selections.length) throw new HttpError(422, copy(locale).noImage, { code: 'nothing_fits' })
        if (selections.length < MIN_PIECES) console.warn(`[furnish] only ${selections.length} piece(s) fit`)

        // 2. Gemini puts them into the photo.
        let painted
        try {
          painted = await paint({ photo: input.photo, selections, plan, style: input.style, lighting: input.lighting, locale, label: 'furnish', byId })
        } catch (err) {
          throw providerFailure(err, 'furnish:render', locale)
        }
        if (req.timedOut) return

        const id = `fr_${crypto.randomBytes(12).toString('base64url')}`
        const record = {
          userId: account?.id || req.user?.id,
          createdAt: new Date().toISOString(),
          photo: input.photo,
          style: input.style,
          budgetUzs: input.budgetUzs,
          notes: input.notes,
          locale,
          lighting: input.lighting,
          plan: { room: plan.room, design: plan.design, sceneNotes: plan.sceneNotes || '' },
          selections,
        }
        try {
          await originals.save(id, record)
        } catch (err) {
          // Relight will not be available for this result; the result itself is fine.
          console.error('[furnish] could not store the original photo:', err?.message || err)
        }

        const usage = await spendAllowance(req, res, account)
        if (req.timedOut) return
        res.json(answer({ id, record, render: painted.render, demo: painted.demo || Boolean(plan.demo), usage, startedAt, byId }))
      })
    )
  )

  router.post(
    '/furnish/:renderId/relight',
    limiter,
    timeout(timeoutMs),
    billing.requireFeature('relight'),
    asyncRoute(
      withAllowance(async (req, res) => {
        const locale = resolveLocale(req.body?.locale, req.headers['accept-language'])
        const id = String(req.params.renderId || '')
        const lighting = readLighting(req.body?.lighting)
        const stored = RENDER_ID_RE.test(id) ? await originals.load(id) : null
        if (!stored || stored.userId !== req.user.id) {
          throw new HttpError(404, copy(locale).expired, { code: 'original_expired' })
        }
        const account = (req.allowanceUser = await checkAllowance(req, locale))
        const startedAt = Date.now()
        const record = { ...stored, lighting, locale: stored.locale || locale }
        // Store pieces are looked up again: a piece unpublished since then drops out.
        const { byId } = await lookupFor(record.selections.map((s) => s.productId))
        const selections = record.selections.filter((s) => byId.has(s.productId))

        let painted
        try {
          painted = await paint({ photo: record.photo, selections, plan: record.plan, style: record.style, lighting, locale: record.locale, label: 'relight', byId })
        } catch (err) {
          throw providerFailure(err, 'furnish:relight', locale)
        }
        if (req.timedOut) return
        const usage = await spendAllowance(req, res, account)
        if (req.timedOut) return
        res.json(answer({ id, record: { ...record, selections }, render: painted.render, demo: painted.demo, usage, startedAt, byId }))
      })
    )
  )

  return { router }
}

export { CATALOG as FURNISH_CATALOG }
