// The store side of the marketplace: profiles, products, uploads, photo → 3D
// jobs, analytics counters and the public storefront / catalog feed.
//
//   GET    /api/business/profile                 own profile + plan + 3D allowance (store account)
//   PATCH  /api/business/profile                 name, slug, city, phone, logoUrl, brandColor, tagline, about   [storefront]
//   GET    /api/business/products                own products, every status (store account)
//   POST   /api/business/products                create                                                         [storefront]
//   GET    /api/business/products/:id            one
//   PATCH  /api/business/products/:id            update                                                         [storefront]
//   DELETE /api/business/products/:id            delete                                                         [storefront]
//   POST   /api/business/uploads                 raw image (jpeg/png/webp ≤ 10 MB) or .glb (≤ 50 MB) → { url }  [storefront]
//   POST   /api/business/products/:id/model      start photo → 3D (counts against models3d)                     [photoTo3d]
//   GET    /api/business/models/:jobId           job status; finishing it attaches the model to the product
//   GET    /api/business/analytics?days=30       daily views / placements / orders + per product               [analytics]
//   GET    /api/store/:slug                      public: the store and its published products
//   GET    /api/catalog/store-products           public: published products of every active store
//   GET    /api/catalog/store-products/:id       public: one published store product, by id or slug
//   POST   /api/events                           public, rate-limited: { type: view|placement|order, productId }
//   GET    /uploads/*                            the uploaded files
//
// Store data lives in DATA_DIR/business.json, counters in
// DATA_DIR/analytics.json, files under DATA_DIR/uploads/<storeId>/ and
// DATA_DIR/uploads/models/. Public answers use the same field shape as
// `Product` in src/features/catalog/data.ts, plus `source: 'store'`, `name`,
// `description`, `images`, `styles`, `stock`, `storeId`.

import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import express from 'express'

import { JsonStore } from './lib/jsonStore.js'
import { HttpError, asyncRoute, badRequest, rateLimit } from './lib/http.js'
import { PaywallError } from './billing.js'
import { getPlan, planHas } from './plans.js'
import { activeImageTo3d, imageTo3dProviders } from './imageTo3d.js'

// Closed enums — mirrors of src/features/catalog/data.ts (the contract).
export const CATEGORIES = ['seating', 'table', 'storage', 'bed', 'lighting', 'rug', 'textiles', 'wall-decor', 'plants', 'paint-and-finishes', 'other']
export const STYLE_KEYS = ['scandinavian', 'japandi', 'minimalist', 'midCentury', 'industrial', 'bohemian', 'modernLuxe', 'coastal']
export const ROOM_KEYS = ['living', 'bedroom', 'dining', 'kitchen', 'office', 'hallway', 'kids']
const LISTING_STATES = ['draft', 'published', 'archived']

/** Stand-in model key per category for pieces without a .glb yet (ProductViewer). */
const STAND_IN = {
  seating: 'armchair',
  table: 'coffeeTable',
  storage: 'sideboard',
  bed: 'bed',
  lighting: 'floorLamp',
  rug: 'rug',
  textiles: 'curtain',
  'wall-decor': 'wallPanel',
  plants: 'planter',
  'paint-and-finishes': 'paintSet',
  other: 'divider',
}
const NEUTRAL_PALETTE = { body: '#E6DCCB', accent: '#B9A88F', wood: '#CBB394', metal: '#9A9186', fabric: '#F2ECE1', neutral: '#FAF5EC' }

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_GLB_BYTES = 50 * 1024 * 1024
const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024
const MAX_PRODUCTS = Number(process.env.MAX_PRODUCTS_PER_STORE || 500)
const MAX_IMAGES = 8
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,47}$/
const HEX_RE = /^#[0-9a-f]{6}$/i
const PHONE_RE = /^\+?[0-9 ()-]{5,24}$/
const ID_RE = /^[A-Za-z0-9_-]{4,64}$/
const RESERVED_SLUGS = new Set(['new', 'edit', 'admin', 'api', 'business', 'store', 'stores', 'demo'])

const periodOf = (d = new Date()) => d.toISOString().slice(0, 7)
const dayOf = (d = new Date()) => d.toISOString().slice(0, 10)
const newId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x')}`

const MESSAGES = {
  uz: { models: (n) => `Bu oy uchun ${n} ta 3D model limiti tugadi. Limit 1-sanada yangilanadi.` },
  ru: { models: (n) => `Лимит ${n} 3D-моделей на этот месяц исчерпан. Он обновится 1-го числа.` },
  en: { models: (n) => `This month's ${n} 3D models are used up. The allowance resets on the 1st.` },
}

/** Recognise an upload from its first bytes — never trust the Content-Type alone. */
function sniff(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mediaType: 'image/jpeg', ext: 'jpg' }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mediaType: 'image/png', ext: 'png' }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mediaType: 'image/webp', ext: 'webp' }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'glTF') return { mediaType: 'model/gltf-binary', ext: 'glb' }
  return null
}

/**
 * @param {{ dataDir: string, auth: any, billing: { requireAccount: any, requireFeature: (f: string) => any } }} deps
 * @returns {{ router: import('express').Router, resolveProduct: (id: string) => Promise<{ storeId: string, priceUzs: number, name: string } | null>, resolveFurnishProduct: (id: string) => Promise<object | null> }}
 */
export function createBusiness({ dataDir, auth, billing }) {
  const uploadsDir = path.join(dataDir, 'uploads')
  const modelsDir = path.join(uploadsDir, 'models')
  const db = new JsonStore(path.join(dataDir, 'business.json'), () => ({ version: 1, stores: {}, products: [], jobs: [], modelUsage: {} }))
  const stats = new JsonStore(path.join(dataDir, 'analytics.json'), () => ({ version: 1, stores: {} }))
  const router = express.Router()

  const localeOf = (req) => {
    const raw = String(req.query?.locale || req.headers['accept-language'] || '').slice(0, 2).toLowerCase()
    return MESSAGES[raw] ? raw : 'uz'
  }

  // ---------------------------------------------------------------- guards
  const requireStore = asyncRoute(async (req, res, next) => {
    const user = await auth.currentUser(req)
    if (!user) throw new HttpError(401, 'Sign in first.', { code: 'unauthenticated' })
    if (user.role !== 'store' || !user.storeId) throw new HttpError(403, 'This is for store accounts.', { code: 'store_only' })
    req.user = user
    next()
  })
  const storefront = [requireStore, billing.requireFeature('storefront')]

  // ------------------------------------------------------------- profiles
  function blankProfile(user) {
    const now = new Date().toISOString()
    return {
      storeId: user.storeId,
      ownerId: user.id,
      name: user.name,
      slug: user.storeId,
      city: '',
      phone: '',
      logoUrl: null,
      brandColor: '#C6552F',
      tagline: '',
      about: '',
      createdAt: now,
      updatedAt: now,
    }
  }

  /** The store's profile, created on first touch. Call inside db.update. */
  function ensureProfile(data, user) {
    if (!data.stores[user.storeId]) data.stores[user.storeId] = blankProfile(user)
    return data.stores[user.storeId]
  }

  const publicProfile = (p) => ({
    storeId: p.storeId,
    slug: p.slug,
    name: p.name,
    city: p.city,
    phone: p.phone,
    logoUrl: p.logoUrl,
    brandColor: p.brandColor,
    tagline: p.tagline,
    about: p.about,
  })

  // Whether a store's owner currently has a plan with the storefront. Cached
  // per request batch (a public catalog call touches many stores).
  async function activeOwners(profiles) {
    const out = new Map()
    await Promise.all(
      profiles.map(async (p) => {
        const owner = await auth.getUser(p.ownerId)
        out.set(p.storeId, Boolean(owner && owner.role === 'store' && planHas(owner.plan, 'storefront')))
      })
    )
    return out
  }

  // ----------------------------------------------------------- validation
  const str = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '')
  const longStr = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const ownUpload = (storeId, url) => typeof url === 'string' && url.startsWith(`/uploads/${storeId}/`) && !url.includes('..')
  const ownModel = (storeId, url, data) =>
    ownUpload(storeId, url) ||
    (typeof url === 'string' && url.startsWith('/uploads/models/') && data.jobs.some((j) => j.storeId === storeId && j.modelUrl === url))

  function intIn(fields, key, v, min, max, { nullable } = {}) {
    if (v === undefined) return undefined
    if (v === null || v === '') {
      if (nullable) return null
      fields[key] = 'required'
      return undefined
    }
    const n = Number(v)
    if (!Number.isInteger(n) || n < min || n > max) {
      fields[key] = `whole number ${min}–${max}`
      return undefined
    }
    return n
  }

  function readProfilePatch(body, storeId, data) {
    const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
    const fields = {}
    const patch = {}
    if (b.name !== undefined) {
      const name = str(b.name, 80)
      if (name.length < 2) fields.name = '2–80 characters'
      else patch.name = name
    }
    if (b.slug !== undefined) {
      const slug = String(b.slug ?? '').trim().toLowerCase()
      if (!SLUG_RE.test(slug) || RESERVED_SLUGS.has(slug)) fields.slug = '2–48 lowercase letters, digits and dashes'
      else if (Object.values(data.stores).some((s) => s.storeId !== storeId && (s.slug === slug || s.storeId === slug))) fields.slug = 'taken'
      else patch.slug = slug
    }
    if (b.city !== undefined) patch.city = str(b.city, 80)
    if (b.phone !== undefined) {
      const phone = str(b.phone, 24)
      if (phone && !PHONE_RE.test(phone)) fields.phone = 'a phone number'
      else patch.phone = phone
    }
    if (b.logoUrl !== undefined) {
      if (b.logoUrl === null || b.logoUrl === '') patch.logoUrl = null
      else if (!ownUpload(storeId, b.logoUrl) || b.logoUrl.endsWith('.glb')) fields.logoUrl = 'an image uploaded to /api/business/uploads'
      else patch.logoUrl = b.logoUrl
    }
    if (b.brandColor !== undefined) {
      if (!HEX_RE.test(String(b.brandColor))) fields.brandColor = '#RRGGBB'
      else patch.brandColor = String(b.brandColor).toUpperCase()
    }
    if (b.tagline !== undefined) patch.tagline = str(b.tagline, 140)
    if (b.about !== undefined) patch.about = longStr(b.about, 1200)
    if (Object.keys(fields).length) throw badRequest('Check the highlighted fields.', fields)
    return patch
  }

  function readProduct(body, storeId, data, { partial }) {
    const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
    const fields = {}
    const out = {}
    const has = (k) => b[k] !== undefined

    if (!partial || has('name')) {
      const name = str(b.name, 120)
      if (name.length < 2) fields.name = '2–120 characters'
      else out.name = name
    }
    if (has('description')) out.description = longStr(b.description, 2000)
    if (!partial || has('category')) {
      if (!CATEGORIES.includes(b.category)) fields.category = `one of ${CATEGORIES.join(', ')}`
      else out.category = b.category
    }
    for (const [key, allowed] of [
      ['styles', STYLE_KEYS],
      ['rooms', ROOM_KEYS],
    ]) {
      if (!has(key)) {
        if (!partial) out[key] = []
        continue
      }
      if (!Array.isArray(b[key]) || b[key].some((v) => !allowed.includes(v))) fields[key] = `a list from ${allowed.join(', ')}`
      else out[key] = [...new Set(b[key])]
    }
    if (!partial || has('dimensions')) {
      const d = b.dimensions && typeof b.dimensions === 'object' ? b.dimensions : {}
      const dims = {}
      for (const k of ['widthCm', 'depthCm', 'heightCm']) {
        const v = intIn(fields, `dimensions.${k}`, d[k] ?? null, 1, 2000)
        if (v !== undefined) dims[k] = v
      }
      if (d.seatHeightCm !== undefined && d.seatHeightCm !== null && d.seatHeightCm !== '') {
        const v = intIn(fields, 'dimensions.seatHeightCm', d.seatHeightCm, 1, 300)
        if (v !== undefined) dims.seatHeightCm = v
      }
      out.dimensions = dims
    }
    if (!partial || has('priceUzs')) {
      const v = intIn(fields, 'priceUzs', b.priceUzs ?? null, 0, 100_000_000_000)
      if (v !== undefined) out.priceUzs = v
    }
    if (has('compareAtUzs')) {
      const v = intIn(fields, 'compareAtUzs', b.compareAtUzs, 0, 100_000_000_000, { nullable: true })
      if (v !== undefined) out.compareAtUzs = v
    }
    if (!partial || has('stock')) {
      const v = intIn(fields, 'stock', b.stock ?? 0, 0, 1_000_000)
      if (v !== undefined) out.stock = v
    }
    if (has('leadTimeDays')) {
      const v = intIn(fields, 'leadTimeDays', b.leadTimeDays, 0, 365)
      if (v !== undefined) out.leadTimeDays = v
    }
    if (has('weightKg')) {
      const v = intIn(fields, 'weightKg', b.weightKg, 0, 5000, { nullable: true })
      if (v !== undefined) out.weightKg = v
    }
    if (!partial || has('images')) {
      const imgs = b.images ?? []
      if (!Array.isArray(imgs) || imgs.length > MAX_IMAGES || imgs.some((u) => !ownUpload(storeId, u) || u.endsWith('.glb'))) {
        fields.images = `up to ${MAX_IMAGES} images uploaded to /api/business/uploads`
      } else out.images = [...new Set(imgs)]
    }
    if (has('modelUrl')) {
      if (b.modelUrl === null || b.modelUrl === '') out.modelUrl = null
      else if (!String(b.modelUrl).endsWith('.glb') || !ownModel(storeId, b.modelUrl, data)) fields.modelUrl = 'a .glb uploaded by this store'
      else out.modelUrl = b.modelUrl
    }
    if (has('status')) {
      if (!LISTING_STATES.includes(b.status)) fields.status = LISTING_STATES.join(' | ')
      else out.status = b.status
    } else if (!partial) out.status = 'draft'

    if (Object.keys(fields).length) throw badRequest('Check the highlighted fields.', fields)
    return out
  }

  // ---------------------------------------------------------- shaping
  function slugify(name, id) {
    const base = String(name)
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
    return `${base || 'piece'}-${id.slice(-6).toLowerCase()}`
  }

  /** The vendor's own view (everything). */
  const ownView = (p) => ({ ...p })

  /** The public catalog shape — `Product` from src/features/catalog/data.ts. */
  function catalogView(p, store) {
    const s = p.stats || {}
    return {
      id: p.id,
      slug: p.slug,
      nameKey: '',
      name: p.name,
      description: p.description || '',
      brand: store.name,
      vendorSlug: store.slug,
      storeId: p.storeId,
      source: 'store',
      category: p.category,
      style: p.styles?.[0] || 'minimalist',
      styles: p.styles || [],
      rooms: p.rooms || [],
      priceUzs: p.priceUzs,
      compareAtUzs: p.compareAtUzs ?? null,
      currency: 'UZS',
      model: STAND_IN[p.category] || 'armchair',
      modelUrl: p.modelStatus === 'ready' ? p.modelUrl : null,
      imageUrl: p.images?.[0] || null,
      images: p.images || [],
      asset:
        p.modelStatus === 'ready' && p.modelUrl
          ? {
              provider: p.modelSource === 'image-to-3d' ? 'image-to-3d' : 'vendor-upload',
              id: p.modelJobId || p.id,
              title: p.name,
              author: store.name,
              licence: 'vendor-owned',
              sourceUrl: null,
            }
          : null,
      modelStatus: p.modelStatus === 'ready' ? 'ready' : p.modelStatus === 'processing' ? 'processing' : 'missing',
      modelDemo: Boolean(p.modelDemo),
      modelBytes: p.modelBytes || 0,
      palette: NEUTRAL_PALETTE,
      dimensions: p.dimensions,
      weightKg: p.weightKg ?? 0,
      materialKeys: [],
      colorKey: '',
      inStock: (p.stock || 0) > 0,
      stock: p.stock || 0,
      leadTimeDays: p.leadTimeDays ?? 7,
      rating: 0,
      reviews: 0,
      placements: s.placements || 0,
      views: s.views || 0,
      orders: s.orders || 0,
      featured: false,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    }
  }

  async function withStats(products) {
    return stats.read((data) =>
      products.map((p) => ({ ...p, stats: data.stores[p.storeId]?.products?.[p.id] || { views: 0, placements: 0, orders: 0 } }))
    )
  }

  // --------------------------------------------------------- 3D allowance
  function modelAllowance(data, storeId, planId) {
    const plan = getPlan(planId)
    const total = Math.max(0, Number(plan.models3d?.amount) || 0)
    const row = data.modelUsage[storeId]
    const period = periodOf()
    const used = row?.period === period ? row.used : 0
    return { per: 'month', used, total, remaining: Math.max(0, total - used), period }
  }

  // ----------------------------------------------------------- profile
  router.get(
    '/api/business/profile',
    requireStore,
    asyncRoute(async (req, res) => {
      const user = req.user
      const answer = await db.update((data) => {
        const profile = ensureProfile(data, user)
        return {
          profile,
          products: data.products.filter((p) => p.storeId === user.storeId).length,
          models3d: modelAllowance(data, user.storeId, user.plan),
        }
      })
      res.json({
        ...answer,
        plan: { id: user.plan, status: user.planStatus, renewsAt: user.planRenewsAt, active: planHas(user.plan, 'storefront') },
        imageTo3d: { provider: activeImageTo3d().id, demo: activeImageTo3d().id === 'demo' },
        commissionRate: getPlan('store').commissionRate,
      })
    })
  )

  router.patch(
    '/api/business/profile',
    ...storefront,
    asyncRoute(async (req, res) => {
      const user = req.user
      const profile = await db.update((data) => {
        const p = ensureProfile(data, user)
        Object.assign(p, readProfilePatch(req.body, user.storeId, data), { updatedAt: new Date().toISOString() })
        return p
      })
      res.json({ profile })
    })
  )

  // ---------------------------------------------------------- products
  router.get(
    '/api/business/products',
    requireStore,
    asyncRoute(async (req, res) => {
      const own = await db.read((data) => data.products.filter((p) => p.storeId === req.user.storeId))
      res.json({ products: (await withStats(own)).map(ownView).reverse() })
    })
  )

  router.get(
    '/api/business/products/:id',
    requireStore,
    asyncRoute(async (req, res) => {
      const p = await db.read((data) => data.products.find((x) => x.id === req.params.id && x.storeId === req.user.storeId))
      if (!p) throw new HttpError(404, 'No such product.', { code: 'not_found' })
      res.json({ product: ownView((await withStats([p]))[0]) })
    })
  )

  router.post(
    '/api/business/products',
    ...storefront,
    asyncRoute(async (req, res) => {
      const user = req.user
      const product = await db.update((data) => {
        ensureProfile(data, user)
        if (data.products.filter((p) => p.storeId === user.storeId).length >= MAX_PRODUCTS) {
          throw new HttpError(409, `A store can list at most ${MAX_PRODUCTS} products.`, { code: 'product_limit' })
        }
        const input = readProduct(req.body, user.storeId, data, { partial: false })
        const id = newId('prd')
        const now = new Date().toISOString()
        const p = {
          id,
          storeId: user.storeId,
          slug: slugify(input.name, id),
          description: '',
          compareAtUzs: null,
          leadTimeDays: 7,
          weightKg: null,
          modelUrl: null,
          ...input,
          modelStatus: input.modelUrl ? 'ready' : 'missing',
          modelSource: input.modelUrl ? 'vendor-upload' : null,
          modelJobId: null,
          modelDemo: false,
          modelBytes: 0,
          createdAt: now,
          updatedAt: now,
        }
        data.products.push(p)
        return p
      })
      res.status(201).json({ product })
    })
  )

  router.patch(
    '/api/business/products/:id',
    ...storefront,
    asyncRoute(async (req, res) => {
      const user = req.user
      const product = await db.update((data) => {
        const p = data.products.find((x) => x.id === req.params.id && x.storeId === user.storeId)
        if (!p) throw new HttpError(404, 'No such product.', { code: 'not_found' })
        const input = readProduct(req.body, user.storeId, data, { partial: true })
        if (input.modelUrl !== undefined) {
          if (p.modelStatus === 'processing') throw new HttpError(409, 'A 3D model is being generated for this product.', { code: 'model_processing' })
          p.modelStatus = input.modelUrl ? 'ready' : 'missing'
          p.modelSource = input.modelUrl ? (input.modelUrl.startsWith('/uploads/models/') ? 'image-to-3d' : 'vendor-upload') : null
          if (!input.modelUrl) p.modelDemo = false
        }
        if (input.name && input.name !== p.name) p.slug = slugify(input.name, p.id)
        Object.assign(p, input, { updatedAt: new Date().toISOString() })
        return p
      })
      res.json({ product })
    })
  )

  router.delete(
    '/api/business/products/:id',
    ...storefront,
    asyncRoute(async (req, res) => {
      const removed = await db.update((data) => {
        const i = data.products.findIndex((x) => x.id === req.params.id && x.storeId === req.user.storeId)
        if (i < 0) throw new HttpError(404, 'No such product.', { code: 'not_found' })
        return data.products.splice(i, 1)[0]
      })
      // Remove its photos unless another product still uses them.
      const stillUsed = await db.read((data) => new Set(data.products.flatMap((p) => p.images || [])))
      for (const url of removed.images || []) {
        if (!stillUsed.has(url)) await fs.rm(path.join(uploadsDir, url.replace(/^\/uploads\//, '')), { force: true }).catch(() => {})
      }
      res.status(204).end()
    })
  )

  // ----------------------------------------------------------- uploads
  const uploadLimit = rateLimit({ windowMs: 10 * 60 * 1000, max: 120, name: 'uploads' })
  router.post(
    '/api/business/uploads',
    uploadLimit,
    ...storefront,
    express.raw({ type: () => true, limit: MAX_GLB_BYTES }),
    asyncRoute(async (req, res) => {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
      if (!buf.length) throw badRequest('Send the file as the request body.', { file: 'required' })
      const kind = sniff(buf)
      if (!kind) throw new HttpError(415, 'Upload a JPEG, PNG or WebP photo, or a .glb model.', { code: 'unsupported_media_type' })
      if (kind.ext !== 'glb' && buf.length > MAX_IMAGE_BYTES) {
        throw new HttpError(413, 'Photos can be at most 10 MB.', { code: 'payload_too_large' })
      }
      const dir = path.join(uploadsDir, req.user.storeId)
      await fs.mkdir(dir, { recursive: true })
      const name = `${crypto.randomBytes(12).toString('hex')}.${kind.ext}`
      await fs.writeFile(path.join(dir, name), buf, { mode: 0o644 })
      res.status(201).json({ url: `/uploads/${req.user.storeId}/${name}`, bytes: buf.length, mediaType: kind.mediaType })
    })
  )

  router.use(
    '/uploads',
    express.static(uploadsDir, {
      index: false,
      dotfiles: 'deny',
      fallthrough: false,
      maxAge: '30d',
      immutable: true,
      setHeaders(res, file) {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('Content-Security-Policy', "default-src 'none'")
        if (file.endsWith('.glb')) res.setHeader('Content-Type', 'model/gltf-binary')
      },
    })
  )

  // ------------------------------------------------------- photo → 3D
  const advancing = new Map()

  /** Move one job forward: poll its provider, and on success download + attach. */
  function advance(jobId) {
    if (advancing.has(jobId)) return advancing.get(jobId)
    const run = (async () => {
      const job = await db.read((data) => data.jobs.find((j) => j.id === jobId))
      if (!job || job.status === 'done' || job.status === 'failed') return job
      const provider = imageTo3dProviders[job.provider]
      let result
      try {
        result = await provider.poll(job.providerJobId, job.meta)
      } catch (err) {
        console.error(`[imageTo3d] poll ${job.id}:`, err?.message || err)
        // A provider hiccup is not a failure; give up only after an hour.
        if (Date.now() - Date.parse(job.createdAt) < 60 * 60 * 1000) return job
        result = { status: 'failed', progress: job.progress, error: 'provider unreachable' }
      }

      let modelUrl = null
      let modelBytes = 0
      if (result.status === 'done') {
        try {
          await fs.mkdir(modelsDir, { recursive: true })
          const target = path.join(modelsDir, `${job.id}.glb`)
          let buf
          if (result.localFile) buf = await fs.readFile(result.localFile)
          else {
            const r = await fetch(result.glbUrl)
            if (!r.ok) throw new Error(`download ${r.status}`)
            const len = Number(r.headers.get('content-length') || 0)
            if (len > MAX_DOWNLOAD_BYTES) throw new Error('model too large')
            buf = Buffer.from(await r.arrayBuffer())
          }
          if (buf.length > MAX_DOWNLOAD_BYTES || sniff(buf)?.ext !== 'glb') throw new Error('not a .glb file')
          await fs.writeFile(target, buf, { mode: 0o644 })
          modelUrl = `/uploads/models/${job.id}.glb`
          modelBytes = buf.length
        } catch (err) {
          console.error(`[imageTo3d] download ${job.id}:`, err?.message || err)
          result = { status: 'failed', progress: 100, error: 'could not download the model' }
        }
      }

      return db.update((data) => {
        const j = data.jobs.find((x) => x.id === jobId)
        if (!j || j.status === 'done' || j.status === 'failed') return j
        j.progress = Math.max(j.progress || 0, result.progress || 0)
        j.status = result.status
        j.updatedAt = new Date().toISOString()
        const p = data.products.find((x) => x.id === j.productId && x.storeId === j.storeId)
        if (result.status === 'done') {
          j.progress = 100
          j.modelUrl = modelUrl
          j.finishedAt = j.updatedAt
          if (p && p.modelJobId === j.id) {
            Object.assign(p, { modelUrl, modelStatus: 'ready', modelSource: 'image-to-3d', modelDemo: j.demo, modelBytes, updatedAt: j.updatedAt })
          }
        } else if (result.status === 'failed') {
          j.error = String(result.error || 'failed').slice(0, 200)
          j.finishedAt = j.updatedAt
          // A failed generation does not use up the allowance.
          const row = data.modelUsage[j.storeId]
          if (row && row.period === j.period && row.used > 0) row.used -= 1
          if (p && p.modelJobId === j.id) Object.assign(p, { modelStatus: p.modelUrl ? 'ready' : 'missing', updatedAt: j.updatedAt })
        }
        return j
      })
    })().finally(() => advancing.delete(jobId))
    advancing.set(jobId, run)
    return run
  }

  // Jobs finish even when nobody is watching the page.
  const ticker = setInterval(async () => {
    try {
      const open = await db.read((data) => data.jobs.filter((j) => j.status === 'queued' || j.status === 'running').map((j) => j.id))
      for (const id of open) await advance(id)
    } catch (err) {
      console.error('[imageTo3d] tick:', err?.message || err)
    }
  }, Number(process.env.IMAGE_TO_3D_POLL_MS || 5000))
  ticker.unref()

  const jobView = (j) =>
    j && {
      id: j.id,
      productId: j.productId,
      provider: j.provider,
      demo: j.demo,
      status: j.status,
      progress: j.progress,
      modelUrl: j.modelUrl || null,
      error: j.error || null,
      createdAt: j.createdAt,
      finishedAt: j.finishedAt || null,
    }

  const modelLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 40, name: '3D model requests' })
  router.post(
    '/api/business/products/:id/model',
    modelLimit,
    requireStore,
    billing.requireFeature('photoTo3d'),
    asyncRoute(async (req, res) => {
      const user = req.user
      const provider = activeImageTo3d()
      const locale = localeOf(req)

      // Reserve the allowance and mark the product before the (slow) submit.
      const reserved = await db.update((data) => {
        const p = data.products.find((x) => x.id === req.params.id && x.storeId === user.storeId)
        if (!p) throw new HttpError(404, 'No such product.', { code: 'not_found' })
        if (!p.images?.length) throw badRequest('Add at least one photo first.', { images: 'required' })
        if (p.modelStatus === 'processing') {
          const running = data.jobs.find((j) => j.id === p.modelJobId)
          throw new HttpError(409, 'A 3D model is already being generated.', { code: 'model_processing', details: { jobId: running?.id || null } })
        }
        const allowance = modelAllowance(data, user.storeId, user.plan)
        if (allowance.remaining <= 0) {
          throw new PaywallError(402, MESSAGES[locale].models(allowance.total), 'models_quota_exceeded', {
            feature: 'photoTo3d',
            plan: user.plan,
            upgradeTo: null,
            usage: allowance,
          })
        }
        const period = periodOf()
        data.modelUsage[user.storeId] = { period, used: allowance.used + 1 }
        const job = {
          id: newId('m3d'),
          storeId: user.storeId,
          productId: p.id,
          provider: provider.id,
          demo: provider.id === 'demo',
          providerJobId: null,
          meta: {},
          status: 'queued',
          progress: 0,
          period,
          createdAt: new Date().toISOString(),
        }
        data.jobs.push(job)
        p.modelStatus = 'processing'
        p.modelJobId = job.id
        return { job, images: p.images.slice(0, 4), category: p.category }
      })

      let submitted
      try {
        const images = await Promise.all(
          reserved.images.map(async (url) => {
            const file = path.join(uploadsDir, url.replace(/^\/uploads\//, ''))
            const buffer = await fs.readFile(file)
            return { buffer, mediaType: sniff(buffer)?.mediaType || 'image/jpeg', file }
          })
        )
        submitted = await provider.submit(images, { category: reserved.category })
      } catch (err) {
        console.error(`[imageTo3d] submit ${reserved.job.id}:`, err?.message || err)
        await db.update((data) => {
          const j = data.jobs.find((x) => x.id === reserved.job.id)
          if (j) Object.assign(j, { status: 'failed', error: 'submit failed', finishedAt: new Date().toISOString() })
          const row = data.modelUsage[user.storeId]
          if (row && row.used > 0) row.used -= 1
          const p = data.products.find((x) => x.id === reserved.job.productId)
          if (p && p.modelJobId === reserved.job.id) p.modelStatus = p.modelUrl ? 'ready' : 'missing'
        })
        throw new HttpError(502, 'The 3D service did not accept the photos. Try again in a minute.', { code: 'provider_error' })
      }

      const answer = await db.update((data) => {
        const j = data.jobs.find((x) => x.id === reserved.job.id)
        Object.assign(j, { providerJobId: submitted.providerJobId, meta: submitted.meta || {}, status: 'running', updatedAt: new Date().toISOString() })
        return {
          job: jobView(j),
          product: data.products.find((x) => x.id === j.productId),
          models3d: modelAllowance(data, user.storeId, user.plan),
        }
      })
      res.status(202).json(answer)
    })
  )

  router.get(
    '/api/business/models/:jobId',
    requireStore,
    asyncRoute(async (req, res) => {
      if (!ID_RE.test(req.params.jobId)) throw new HttpError(404, 'No such job.', { code: 'not_found' })
      const owned = await db.read((data) => data.jobs.some((j) => j.id === req.params.jobId && j.storeId === req.user.storeId))
      if (!owned) throw new HttpError(404, 'No such job.', { code: 'not_found' })
      const job = await advance(req.params.jobId)
      const product = await db.read((data) => data.products.find((p) => p.id === job.productId) || null)
      res.json({ job: jobView(job), product })
    })
  )

  // ---------------------------------------------------------- analytics
  const eventLimit = rateLimit({ windowMs: 60 * 1000, max: 60, name: 'events' })
  const EVENT_FIELD = { view: 'views', placement: 'placements', order: 'orders' }

  router.post(
    '/api/events',
    eventLimit,
    asyncRoute(async (req, res) => {
      const b = req.body && typeof req.body === 'object' ? req.body : {}
      const field = EVENT_FIELD[b.type]
      if (!field) throw badRequest('Unknown event.', { type: Object.keys(EVENT_FIELD).join(' | ') })
      const productId = String(b.productId ?? '')
      if (!ID_RE.test(productId)) throw badRequest('Which product?', { productId: 'required' })
      const qty = b.type === 'order' ? Math.min(99, Math.max(1, Number.parseInt(b.qty, 10) || 1)) : 1
      const product = await db.read((data) => data.products.find((p) => p.id === productId && p.status === 'published') || null)
      // Catalog pieces that are not a store's own are acknowledged and ignored.
      if (!product) return res.status(202).json({ ok: true, counted: false })
      const day = dayOf()
      await stats.update((data) => {
        const s = (data.stores[product.storeId] ||= { days: {}, products: {} })
        const d = (s.days[day] ||= { views: 0, placements: 0, orders: 0 })
        d[field] += qty
        const p = (s.products[product.id] ||= { views: 0, placements: 0, orders: 0 })
        p[field] += qty
        // Keep a year of daily rows.
        const keys = Object.keys(s.days).sort()
        for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete s.days[k]
      })
      res.status(202).json({ ok: true, counted: true })
    })
  )

  router.get(
    '/api/business/analytics',
    requireStore,
    billing.requireFeature('analytics'),
    asyncRoute(async (req, res) => {
      const days = Math.min(365, Math.max(7, Number.parseInt(req.query.days, 10) || 30))
      const storeId = req.user.storeId
      const s = await stats.read((data) => data.stores[storeId] || { days: {}, products: {} })
      const series = []
      const now = Date.now()
      for (let i = days - 1; i >= 0; i -= 1) {
        const date = dayOf(new Date(now - i * 86_400_000))
        series.push({ date, views: 0, placements: 0, orders: 0, ...(s.days[date] || {}) })
      }
      const totals = series.reduce(
        (a, d) => ({ views: a.views + d.views, placements: a.placements + d.placements, orders: a.orders + d.orders }),
        { views: 0, placements: 0, orders: 0 }
      )
      const names = await db.read((data) => new Map(data.products.filter((p) => p.storeId === storeId).map((p) => [p.id, p.name])))
      const products = Object.entries(s.products)
        .filter(([id]) => names.has(id))
        .map(([id, v]) => ({ id, name: names.get(id), ...v }))
        .sort((a, b) => b.placements - a.placements || b.views - a.views)
      res.json({ days, series, totals, products })
    })
  )

  // ------------------------------------------------------------- public
  router.get(
    '/api/store/:slug',
    asyncRoute(async (req, res) => {
      const slug = String(req.params.slug || '').toLowerCase()
      const found = await db.read((data) => {
        const store = Object.values(data.stores).find((s) => s.slug === slug) || Object.values(data.stores).find((s) => s.storeId === slug)
        return store ? { store, products: data.products.filter((p) => p.storeId === store.storeId && p.status === 'published') } : null
      })
      if (!found || !(await activeOwners([found.store])).get(found.store.storeId)) {
        throw new HttpError(404, 'No such store.', { code: 'not_found' })
      }
      res.set('Cache-Control', 'public, max-age=30')
      res.json({
        store: publicProfile(found.store),
        products: (await withStats(found.products)).map((p) => catalogView(p, found.store)).reverse(),
      })
    })
  )

  router.get(
    '/api/catalog/store-products',
    asyncRoute(async (req, res) => {
      const category = CATEGORIES.includes(req.query.category) ? req.query.category : null
      const { stores, products } = await db.read((data) => ({
        stores: Object.values(data.stores),
        products: data.products.filter((p) => p.status === 'published' && (!category || p.category === category)),
      }))
      const active = await activeOwners(stores)
      const byId = new Map(stores.map((s) => [s.storeId, s]))
      const live = products.filter((p) => active.get(p.storeId))
      res.set('Cache-Control', 'public, max-age=30')
      res.json({ items: (await withStats(live)).map((p) => catalogView(p, byId.get(p.storeId))).reverse(), nextCursor: null })
    })
  )

  router.get(
    '/api/catalog/store-products/:id',
    asyncRoute(async (req, res) => {
      const key = String(req.params.id || '')
      const found = await db.read((data) => {
        const p = data.products.find((x) => (x.id === key || x.slug === key) && x.status === 'published')
        return p ? { p, store: data.stores[p.storeId] } : null
      })
      if (!found?.store || !(await activeOwners([found.store])).get(found.store.storeId)) {
        throw new HttpError(404, 'No such product.', { code: 'not_found' })
      }
      const [withCounts] = await withStats([found.p])
      res.set('Cache-Control', 'public, max-age=30')
      res.json({ product: catalogView(withCounts, found.store) })
    })
  )

  /** For orders.js: the server's price for a published store product, or null. */
  async function resolveProduct(productId) {
    const found = await db.read((data) => {
      const p = data.products.find((x) => x.id === productId && x.status === 'published')
      return p ? { p, store: data.stores[p.storeId] } : null
    })
    if (!found?.store || !(await activeOwners([found.store])).get(found.store.storeId)) return null
    return { storeId: found.p.storeId, priceUzs: found.p.priceUzs, name: found.p.name }
  }

  /**
   * For furnish.js: a published store product in the furnishCatalog.json
   * shape, priced from this server. `imageFile` is its first photo on disk —
   * the reference shot for the render — so a piece without photos is null.
   */
  async function resolveFurnishProduct(productId) {
    const found = await db.read((data) => {
      const p = data.products.find((x) => x.id === productId && x.status === 'published')
      return p ? { p, store: data.stores[p.storeId] } : null
    })
    if (!found?.store || !(await activeOwners([found.store])).get(found.store.storeId)) return null
    const { p, store } = found
    const image = p.images?.[0]
    if (typeof image !== 'string' || !image.startsWith('/uploads/')) return null
    const imageFile = path.resolve(dataDir, image.replace(/^\/+/, ''))
    if (!imageFile.startsWith(path.resolve(uploadsDir) + path.sep)) return null
    return {
      id: p.id,
      slug: p.slug,
      asset: '',
      names: { uz: p.name, ru: p.name, en: p.name },
      color: '',
      materials: [],
      category: p.category,
      style: p.styles?.[0] || 'minimalist',
      rooms: p.rooms?.length ? p.rooms : ['living'],
      dimensions: p.dimensions,
      priceUzs: p.priceUzs,
      store: { id: p.storeId, name: store.name },
      imageUrl: image,
      imageFile,
      modelUrl: p.modelStatus === 'ready' ? p.modelUrl : null,
      inStock: (p.stock || 0) > 0,
    }
  }

  return { router, resolveProduct, resolveFurnishProduct }
}
