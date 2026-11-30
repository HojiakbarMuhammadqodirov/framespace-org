import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { EASE } from '@/design/motion'
import { useMoney } from '@/features/catalog/money'
import { CATEGORIES, type ProductCategory } from '@/features/catalog/data'
import { ApiError, bizApi, trackEvent, useFetch, type PublicStoreProduct } from '@/features/business/api'
import { getStore } from '@/features/business/data'
import { BusinessChromeStyles } from '@/features/business/chrome'
import { handlePaywallError } from '@/features/paywall'
import { useSession } from '@/store/session'
import type { ProductModelKey } from '@/three/ProductViewer'

const ProductViewer = lazy(() => import('@/three/ProductViewer'))

/** The code-built piece shown while a store's .glb streams in (same map as server/business.js). */
const STAND_IN: Record<ProductCategory, ProductModelKey> = {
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

/**
 * `/store/:slug` — a store's public page, live from `GET /api/store/:slug`:
 * its name, colour and contact, and every published piece. A piece opens in
 * a sheet with its 3D model (when there is one) and an order form that posts
 * to `/api/orders`; opening it counts a view, ordering counts an order.
 *
 * The catalog's fictional demo vendors have no server record; for them the
 * page lists their catalog pieces and links to `/catalog/:id`.
 */

const CSS = `
.sp { min-height: 100dvh; background: var(--bg); padding-bottom: var(--s24); }
.sp__band { height: 180px; }
@media (min-width: 900px) { .sp__band { height: 240px; } }
.sp__head { display: grid; gap: var(--s5); margin-top: -64px; }
.sp__mark { width: 112px; height: 112px; border-radius: 28px; display: grid; place-items: center; font-family: var(--font-mono); font-size: 22px; font-weight: 600; box-shadow: 0 0 0 6px var(--bg), var(--shadow-sm); object-fit: cover; background: var(--bg-raised); }
.sp__name { margin: 0; font-family: var(--font-display); font-weight: 600; font-size: clamp(2.2rem, 1.4rem + 3.6vw, 4.2rem); line-height: 1; letter-spacing: -0.035em; color: var(--text-strong); overflow-wrap: anywhere; }
.sp__tagline { margin: 0; max-width: 52ch; font-size: var(--step-1); line-height: 1.5; color: var(--text-muted); }
.sp__meta { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; font-size: var(--step--1); color: var(--text-muted); }
.sp__meta a { color: var(--text-strong); text-decoration: none; font-weight: 600; }
.sp__about { max-width: 64ch; color: var(--text); line-height: 1.6; white-space: pre-line; margin: 0; }
.sp__tools { display: flex; gap: var(--s2); overflow-x: auto; scrollbar-width: none; padding: 2px; margin: var(--s12) 0 var(--s6); }
.sp__tools::-webkit-scrollbar { display: none; }
.sp__chip { flex: 0 0 auto; min-height: 38px; padding: 0 var(--s4); border-radius: var(--radius-full); border: 1px solid var(--hairline); background: var(--bg-raised); color: var(--text-muted); font: inherit; font-size: var(--step--1); cursor: pointer; }
.sp__chip[aria-pressed='true'] { background: var(--text-strong); color: var(--bg); border-color: var(--text-strong); }
.sp__grid { display: grid; gap: var(--s5); grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
.sp-card { display: grid; gap: var(--s3); text-align: left; padding: 6px 6px var(--s4); border: 0; border-radius: calc(var(--radius-xl) + 6px); background: var(--bg-raised); box-shadow: inset 0 0 0 1px var(--hairline); cursor: pointer; font: inherit; color: inherit; text-decoration: none; transition: transform var(--d-base) var(--ease), box-shadow var(--d-base) var(--ease); }
.sp-card:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 1px var(--hairline), var(--shadow-md); }
.sp-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.sp-card__img { aspect-ratio: 1; border-radius: var(--radius-xl); overflow: hidden; background: var(--bg-sunken); position: relative; }
.sp-card__img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sp-card__3d { position: absolute; left: 8px; top: 8px; padding: 3px 8px; border-radius: var(--radius-full); background: color-mix(in srgb, var(--bg-raised) 90%, transparent); font-family: var(--font-mono); font-size: 10px; letter-spacing: var(--tracking-mono); text-transform: uppercase; color: var(--text-strong); }
.sp-card__text { display: grid; gap: 4px; padding: 0 var(--s3); }
.sp-card__name { font-weight: 600; color: var(--text-strong); }
.sp-card__price { font-family: var(--font-mono); font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.sp-empty { padding: var(--s16) 0; text-align: center; color: var(--text-muted); }

.sp-sheet { position: fixed; inset: 0; z-index: 80; display: grid; place-items: end center; background: color-mix(in srgb, #1b120d 45%, transparent); }
@media (min-width: 900px) { .sp-sheet { place-items: center; padding: var(--s8); } }
.sp-sheet__card { width: min(1040px, 100%); max-height: 92dvh; overflow: auto; background: var(--bg); border-radius: var(--radius-xl) var(--radius-xl) 0 0; box-shadow: var(--shadow-lg); display: grid; }
@media (min-width: 900px) { .sp-sheet__card { border-radius: var(--radius-xl); grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); } }
.sp-sheet__stage { position: relative; aspect-ratio: 1; background: var(--bg-sunken); min-height: 280px; }
.sp-sheet__stage img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sp-sheet__thumbs { position: absolute; left: var(--s3); bottom: var(--s3); display: flex; gap: 6px; }
.sp-sheet__thumbs button { width: 44px; height: 44px; padding: 0; border-radius: 10px; overflow: hidden; border: 2px solid transparent; cursor: pointer; background: var(--bg-raised); }
.sp-sheet__thumbs button[aria-pressed='true'] { border-color: var(--text-strong); }
.sp-sheet__thumbs img { width: 100%; height: 100%; object-fit: cover; }
.sp-sheet__body { padding: var(--s8); display: grid; gap: var(--s4); align-content: start; }
.sp-sheet__close { justify-self: end; width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--bg-sunken); cursor: pointer; display: grid; place-items: center; color: var(--text-strong); }
.sp-sheet__name { margin: 0; font-family: var(--font-display); font-size: var(--step-3); font-weight: 600; letter-spacing: -0.02em; color: var(--text-strong); line-height: 1.1; }
.sp-sheet__price { font-family: var(--font-mono); font-size: var(--step-1); color: var(--text-strong); font-variant-numeric: tabular-nums; }
.sp-sheet__desc { margin: 0; color: var(--text); line-height: 1.6; white-space: pre-line; }
.sp-spec { display: grid; grid-template-columns: auto 1fr; gap: 6px var(--s4); margin: 0; font-size: var(--step--1); }
.sp-spec dt { color: var(--text-muted); }
.sp-spec dd { margin: 0; color: var(--text-strong); font-variant-numeric: tabular-nums; }
.sp-form { display: grid; gap: var(--s3); padding-top: var(--s4); border-top: 1px solid var(--hairline); }
.sp-form__row { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: var(--s3); }
.sp-input { min-height: 44px; padding: 0 var(--s3); border-radius: var(--radius-lg); border: 1px solid var(--hairline); background: var(--bg-raised); color: var(--text-strong); font: inherit; }
textarea.sp-input { min-height: 72px; padding-block: var(--s2); resize: vertical; }
.sp-btn { min-height: 48px; padding: 0 var(--s6); border-radius: var(--radius-full); border: 0; font: inherit; font-weight: 600; cursor: pointer; }
.sp-btn:disabled { opacity: 0.6; cursor: default; }
.sp-ok { padding: var(--s4); border-radius: var(--radius-lg); background: color-mix(in srgb, var(--ok) 12%, var(--bg-raised)); color: var(--text-strong); }
.sp-err { color: var(--err); font-size: var(--step--1); margin: 0; }
`

/** White or ink text on a brand colour, whichever reads better. */
function onColor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  if (!Number.isFinite(n)) return '#fff'
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.38 ? '#2A1D16' : '#FFFFFF'
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'FS'

/* ------------------------------------------------------------ the sheet */

function ProductSheet({ product, color, ink, onClose }: { product: PublicStoreProduct; color: string; ink: string; onClose: () => void }) {
  const { t } = useTranslation()
  const money = useMoney()
  const reduced = useReducedMotion()
  const user = useSession((s) => s.user)
  const [shot, setShot] = useState<'3d' | number>(product.modelUrl ? '3d' : 0)
  const [qty, setQty] = useState(1)
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    trackEvent('view', product.id)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [product.id, onClose])

  async function order(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setState('sending')
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: product.id, qty }],
          contact: { phone: phone.trim() },
          note: note.trim(),
        }),
      })
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
      if (!res.ok) throw new ApiError(res.status, body)
      trackEvent('order', product.id, qty)
      setState('done')
    } catch (err) {
      setState('idle')
      if (err instanceof ApiError && err.code === 'signup_required') {
        handlePaywallError({ status: 401, code: 'signup_required' })
        return
      }
      setError(t('business.store.orderFailed'))
    }
  }

  const d = product.dimensions
  return (
    <motion.div
      className="sp-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sp-sheet-name"
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        className="sp-sheet__card"
        initial={reduced ? false : { y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduced ? { opacity: 0 } : { y: 16, opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.4, ease: EASE }}
      >
        <div className="sp-sheet__stage">
          {shot === '3d' && product.modelUrl ? (
            <Suspense fallback={null}>
              <ProductViewer
                src={product.modelUrl}
                sizeCm={{ w: product.dimensions.widthCm, d: product.dimensions.depthCm, h: product.dimensions.heightCm }}
                model={STAND_IN[product.category] ?? 'armchair'}
                palette={NEUTRAL_PALETTE}
                interactive
                spin={!reduced}
                spinSpeed={0.22}
                style={{ width: '100%', height: '100%' }}
                label={t('business.model.previewLabel', { name: product.name })}
                fallback={product.imageUrl ? <img src={product.imageUrl} alt="" /> : undefined}
              />
            </Suspense>
          ) : product.images[typeof shot === 'number' ? shot : 0] ? (
            <img src={product.images[typeof shot === 'number' ? shot : 0]} alt={product.name} />
          ) : null}
          {(product.images.length > 1 || product.modelUrl) && (
            <div className="sp-sheet__thumbs">
              {product.modelUrl && (
                <button type="button" aria-pressed={shot === '3d'} onClick={() => setShot('3d')} aria-label={t('business.store.view3d')} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600 }}>
                  3D
                </button>
              )}
              {product.images.map((url, i) => (
                <button key={url} type="button" aria-pressed={shot === i} onClick={() => setShot(i)} aria-label={t('business.products.photos.alt', { n: i + 1 })}>
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="sp-sheet__body">
          <button type="button" className="sp-sheet__close" onClick={onClose} aria-label={t('business.products.close')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
          </button>
          <h2 id="sp-sheet-name" className="sp-sheet__name">
            {product.name}
          </h2>
          <span className="sp-sheet__price">{money.price(product.priceUzs)}</span>
          {product.description && <p className="sp-sheet__desc">{product.description}</p>}
          <dl className="sp-spec">
            <dt>{t('business.products.fields.dimensions')}</dt>
            <dd>
              {d.widthCm} × {d.depthCm} × {d.heightCm} {t('business.products.cm')}
            </dd>
            <dt>{t('business.products.fields.category')}</dt>
            <dd>{t(`catalog.categories.${product.category}`)}</dd>
            <dt>{t('business.store.availability')}</dt>
            <dd>{product.inStock ? t('business.store.inStock', { count: product.stock }) : t('business.store.leadTime', { count: product.leadTimeDays })}</dd>
          </dl>
          {product.modelDemo && product.modelUrl && <p className="sp-err" style={{ color: 'var(--text-muted)' }}>{t('business.store.demoModel')}</p>}

          {state === 'done' ? (
            <p className="sp-ok" role="status">
              {t('business.store.orderSent')}
            </p>
          ) : (
            <form className="sp-form" onSubmit={order}>
              <div className="sp-form__row">
                <label style={{ display: 'grid', gap: 4 }}>
                  <span className="sp-spec" style={{ display: 'block' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t('business.store.qty')}</span>
                  </span>
                  <input className="sp-input" type="number" min={1} max={99} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} />
                </label>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: 'var(--step--1)' }}>{t('business.store.phone')}</span>
                  <input className="sp-input" type="tel" inputMode="tel" placeholder="+998 90 123 45 67" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} />
                </label>
              </div>
              <textarea className="sp-input" placeholder={t('business.store.notePlaceholder')} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} aria-label={t('business.store.notePlaceholder')} />
              {error && (
                <p className="sp-err" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="sp-btn" style={{ background: color, color: ink }} disabled={state === 'sending'}>
                {user ? t('business.store.order', { total: money.price(product.priceUzs * qty) }) : t('business.store.orderSignup')}
              </button>
              <span style={{ fontSize: 'var(--step--1)', color: 'var(--text-muted)' }}>{t('business.store.orderNote')}</span>
            </form>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

/* ------------------------------------------------------------------ page */

export function StorePage() {
  const { slug = '' } = useParams()
  const { t } = useTranslation()
  const money = useMoney()
  const reduced = useReducedMotion()
  const { data, error, loading } = useFetch(() => bizApi.store(slug), [slug])
  const demo = useMemo(() => (error?.status === 404 ? getStore(slug) : null), [error, slug])
  const [category, setCategory] = useState<ProductCategory | 'all'>('all')
  const [open, setOpen] = useState<PublicStoreProduct | null>(null)
  const close = useCallback(() => setOpen(null), [])

  const products = data?.products ?? []
  const present = useMemo(() => CATEGORIES.filter((c) => products.some((p) => p.category === c)), [products])
  const shown = category === 'all' ? products : products.filter((p) => p.category === category)

  if (loading && !data) {
    return (
      <div className="sp" style={{ display: 'grid', placeItems: 'center' }}>
        <BusinessChromeStyles />
        <style href="fs-store-page" precedence="medium">
          {CSS}
        </style>
        <span className="biz-spin" aria-hidden="true" />
      </div>
    )
  }

  // A fictional demo vendor from the static catalog.
  if (!data && demo) {
    return (
      <div className="sp">
        <style href="fs-store-page" precedence="medium">
          {CSS}
        </style>
        <Seo title={`${demo.name} — ${t('brand.name')}`} description={t('business.store.demoVendor')} path={`/store/${slug}`} />
        <div className="sp__band" style={{ background: 'linear-gradient(135deg, var(--clay-300), var(--bg-sunken))' }} />
        <div className="fs-container">
          <div className="sp__head">
            <span className="sp__mark" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }} aria-hidden="true">
              {initials(demo.name)}
            </span>
            <h1 className="sp__name">{demo.name}</h1>
            <p className="sp__tagline">{t('business.store.demoVendor')}</p>
          </div>
          <div className="sp__grid" style={{ marginTop: 'var(--s12)' }}>
            {demo.products.map((p) => (
              <Link key={p.id} className="sp-card" to={`/catalog/${p.slug}`}>
                <span className="sp-card__img">{p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" />}</span>
                <span className="sp-card__text">
                  <span className="sp-card__name">{t(`catalog.products.${p.nameKey}.name`)}</span>
                  <span className="sp-card__price">{money.price(p.priceUzs)}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="sp">
        <style href="fs-store-page" precedence="medium">
          {CSS}
        </style>
        <Seo title={`${t('business.store.notFound')} — ${t('brand.name')}`} description={t('business.store.notFoundBody')} path={`/store/${slug}`} noindex />
        <div className="fs-container sp-empty">
          <h1 className="sp__name" style={{ fontSize: 'var(--step-4)' }}>
            {t('business.store.notFound')}
          </h1>
          <p>{t('business.store.notFoundBody')}</p>
          <Link to="/catalog">{t('business.store.toCatalog')}</Link>
        </div>
      </div>
    )
  }

  const { store } = data
  const color = store.brandColor || '#C6552F'
  const ink = onColor(color)

  return (
    <div className="sp">
      <style href="fs-store-page" precedence="medium">
        {CSS}
      </style>
      <Seo title={`${store.name} — ${t('brand.name')}`} description={store.tagline || t('business.store.metaDescription', { name: store.name })} path={`/store/${store.slug}`} image={products[0]?.imageUrl ?? undefined} />

      <div className="sp__band" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 55%, #F6F1E9))` }} />
      <div className="fs-container">
        <motion.div className="sp__head" initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.5, ease: EASE }}>
          {store.logoUrl ? (
            <img className="sp__mark" src={store.logoUrl} alt={store.name} />
          ) : (
            <span className="sp__mark" style={{ background: color, color: ink }} aria-hidden="true">
              {initials(store.name)}
            </span>
          )}
          <h1 className="sp__name">{store.name}</h1>
          {store.tagline && <p className="sp__tagline">{store.tagline}</p>}
          <div className="sp__meta">
            {store.city && <span>{store.city}</span>}
            {store.phone && (
              <a href={`tel:${store.phone.replace(/[^\d+]/g, '')}`} style={{ color: 'var(--text-strong)' }}>
                {store.phone}
              </a>
            )}
            <span>{t('business.store.pieces', { count: products.length })}</span>
          </div>
          {store.about && <p className="sp__about">{store.about}</p>}
        </motion.div>

        {present.length > 1 && (
          <div className="sp__tools" role="group" aria-label={t('business.store.filter')}>
            <button type="button" className="sp__chip" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
              {t('business.products.all')}
            </button>
            {present.map((c) => (
              <button key={c} type="button" className="sp__chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                {t(`catalog.categories.${c}`)}
              </button>
            ))}
          </div>
        )}

        {shown.length === 0 ? (
          <p className="sp-empty">{t('business.store.empty')}</p>
        ) : (
          <div className="sp__grid" style={{ marginTop: present.length > 1 ? 0 : 'var(--s12)' }}>
            {shown.map((p) => (
              <button key={p.id} type="button" className="sp-card" onClick={() => setOpen(p)}>
                <span className="sp-card__img">
                  {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" />}
                  {p.modelUrl && <span className="sp-card__3d">3D</span>}
                </span>
                <span className="sp-card__text">
                  <span className="sp-card__name">{p.name}</span>
                  <span className="sp-card__price">{money.price(p.priceUzs)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>{open && <ProductSheet key={open.id} product={open} color={color} ink={ink} onClose={close} />}</AnimatePresence>
    </div>
  )
}

export default StorePage
