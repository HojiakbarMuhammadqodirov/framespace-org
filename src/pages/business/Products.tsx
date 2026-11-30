import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { Seo } from '@/lib/seo'
import { cn } from '@/lib/cn'
import { EASE } from '@/design/motion'
import { useMoney } from '@/features/catalog/money'
import { CATEGORIES, ROOM_KEYS, STYLE_KEYS, type ProductCategory, type ProductStyle, type RoomType } from '@/features/catalog/data'
import { BusinessShell, EmptyState, Icon, Note, Panel, SaveState, formatDate, useSegScroll } from '@/features/business/chrome'
import {
  ApiError,
  bizApi,
  prepareImage,
  useBiz,
  type ListingState,
  type ModelJob,
  type ProductInput,
  type StoreProduct,
} from '@/features/business/api'
import { UPLOAD_RULES } from '@/features/business/data'
import { ListingBadge, ModelBadge, errorText, handleBizError } from '@/features/business/ui'

const GlbPreview = lazy(() => import('@/features/business/GlbPreview'))

/**
 * `/business/products` — the store's listings, live from
 * `/api/business/products`, and the editor: photos (drag and drop, uploaded
 * as they land), the details the catalog filters on, and "Generate 3D model",
 * which sends the photos to the image-to-3D pipeline and shows the result in
 * an orbitable preview when it is ready.
 *
 * `?edit=<id>` opens a listing, `#new` a blank one.
 */

const CSS = `
.pr-table-img { width: 52px; height: 52px; border-radius: 12px; object-fit: cover; background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); flex: 0 0 auto; }
.pr-piece { display: flex; align-items: center; gap: var(--s3); min-width: 220px; }
.pr-piece__text { display: grid; gap: 2px; min-width: 0; }
.pr-piece__name { color: var(--text-strong); font-weight: 600; text-decoration: none; background: none; border: 0; padding: 0; text-align: left; cursor: pointer; font: inherit; }
.pr-piece__name:hover { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--hairline); }
.pr-badges { display: flex; gap: var(--s2); flex-wrap: wrap; }
.pr-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }

.pr-editor { display: grid; gap: var(--s8); }
@media (min-width: 1024px) { .pr-editor { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.pr-form { display: grid; gap: var(--s5); align-content: start; }
.pr-row { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); }
.pr-chips { display: flex; flex-wrap: wrap; gap: var(--s2); }
.pr-chip { min-height: 34px; padding: 0 var(--s3); border-radius: var(--radius-full); border: 1px solid var(--hairline); background: var(--bg-raised); color: var(--text-muted); font: inherit; font-size: var(--step--1); cursor: pointer; transition: background-color var(--d-fast) var(--ease), color var(--d-fast) var(--ease), border-color var(--d-fast) var(--ease); }
.pr-chip[aria-pressed='true'] { background: var(--text-strong); color: var(--bg); border-color: var(--text-strong); }
.pr-chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
textarea.biz-input { min-height: 96px; padding-block: var(--s3); resize: vertical; line-height: 1.5; }

.pr-drop { position: relative; display: grid; place-items: center; gap: var(--s2); min-height: 148px; padding: var(--s6); border-radius: var(--radius-xl); border: 1.5px dashed color-mix(in srgb, var(--text-muted) 35%, transparent); background: var(--bg-sunken); text-align: center; color: var(--text-muted); cursor: pointer; transition: border-color var(--d-fast) var(--ease), background-color var(--d-fast) var(--ease); }
.pr-drop:hover, .pr-drop--over { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 6%, var(--bg-sunken)); }
.pr-drop:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.pr-drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.pr-drop b { color: var(--text-strong); font-weight: 600; }
.pr-drop small { font-family: var(--font-mono); font-size: 11px; letter-spacing: var(--tracking-mono); }
.pr-shots { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--s3); }
.pr-shot { position: relative; aspect-ratio: 1; border-radius: var(--radius-lg); overflow: hidden; background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); }
.pr-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
.pr-shot__cover { position: absolute; left: 6px; top: 6px; padding: 2px 6px; border-radius: var(--radius-full); background: var(--bg-raised); font-family: var(--font-mono); font-size: 9px; letter-spacing: var(--tracking-mono); text-transform: uppercase; color: var(--text-strong); }
.pr-shot__tools { position: absolute; right: 4px; bottom: 4px; display: flex; gap: 4px; }
.pr-shot__tools button { width: 26px; height: 26px; display: grid; place-items: center; border-radius: 50%; border: 0; background: color-mix(in srgb, var(--bg-raised) 92%, transparent); color: var(--text-strong); cursor: pointer; box-shadow: var(--shadow-sm); }
.pr-shot--busy { display: grid; place-items: center; }

.pr-stage { position: relative; aspect-ratio: 4 / 3; border-radius: var(--radius-xl); overflow: hidden; background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); }
.pr-stage__empty { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: var(--s3); padding: var(--s6); text-align: center; color: var(--text-muted); font-size: var(--step--1); }
.pr-stage__empty svg { color: var(--clay-300); }
.pr-progress { display: grid; gap: var(--s2); width: min(280px, 80%); }
.pr-progress__bar { height: 4px; border-radius: var(--radius-full); background: color-mix(in srgb, var(--text-muted) 18%, transparent); overflow: hidden; }
.pr-progress__bar span { display: block; height: 100%; background: var(--accent); transform-origin: left center; transition: transform 600ms var(--ease); }
.pr-progress__label { display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 11px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.pr-model-actions { display: flex; flex-wrap: wrap; gap: var(--s2); align-items: center; }
.pr-foot { display: flex; flex-wrap: wrap; gap: var(--s3); align-items: center; padding-top: var(--s5); border-top: 1px solid var(--hairline); }
.pr-foot__spacer { flex: 1 1 auto; }
.pr-danger { color: var(--err); }
`

type Draft = {
  name: string
  description: string
  category: ProductCategory | ''
  styles: ProductStyle[]
  rooms: RoomType[]
  widthCm: string
  depthCm: string
  heightCm: string
  priceUzs: string
  compareAtUzs: string
  stock: string
  leadTimeDays: string
  status: ListingState
  images: string[]
}

const BLANK: Draft = {
  name: '',
  description: '',
  category: '',
  styles: [],
  rooms: [],
  widthCm: '',
  depthCm: '',
  heightCm: '',
  priceUzs: '',
  compareAtUzs: '',
  stock: '1',
  leadTimeDays: '7',
  status: 'draft',
  images: [],
}

function toDraft(p: StoreProduct): Draft {
  return {
    name: p.name,
    description: p.description,
    category: p.category,
    styles: p.styles,
    rooms: p.rooms,
    widthCm: String(p.dimensions.widthCm ?? ''),
    depthCm: String(p.dimensions.depthCm ?? ''),
    heightCm: String(p.dimensions.heightCm ?? ''),
    priceUzs: String(p.priceUzs),
    compareAtUzs: p.compareAtUzs === null ? '' : String(p.compareAtUzs),
    stock: String(p.stock),
    leadTimeDays: String(p.leadTimeDays),
    status: p.status,
    images: p.images,
  }
}

const digits = (v: string) => v.replace(/[^\d]/g, '')

type FieldKey = 'name' | 'category' | 'dimensions' | 'priceUzs' | 'stock' | 'images' | 'compareAtUzs' | 'leadTimeDays'

function validate(d: Draft): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {}
  if (d.name.trim().length < 2) out.name = 'name'
  if (!d.category) out.category = 'category'
  const dims = [d.widthCm, d.depthCm, d.heightCm].map(Number)
  if (dims.some((n) => !Number.isInteger(n) || n < 1 || n > 2000)) out.dimensions = 'dimensions'
  if (d.priceUzs === '' || !Number.isInteger(Number(d.priceUzs))) out.priceUzs = 'price'
  if (d.stock === '' || !Number.isInteger(Number(d.stock))) out.stock = 'stock'
  if (d.status === 'published' && d.images.length === 0) out.images = 'publishImages'
  return out
}

/* ------------------------------------------------------------- 3D panel */

function ModelPanel({ product }: { product: StoreProduct }) {
  const { t } = useTranslation()
  const upsert = useBiz((s) => s.upsertProduct)
  const setAllowance = useBiz((s) => s.setAllowance)
  const answer = useBiz((s) => s.profile)
  const [job, setJob] = useState<ModelJob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [uploading, setUploading] = useState(false)
  const timer = useRef<number | null>(null)

  const poll = useCallback(
    (jobId: string) => {
      const tick = async () => {
        try {
          const { job: next, product: updated } = await bizApi.modelJob(jobId)
          setJob(next)
          if (updated) upsert(updated)
          if (next.status === 'done' || next.status === 'failed') {
            if (next.status === 'failed') setError(t('business.model.failedMsg'))
            void useBiz.getState().load(true)
            return
          }
        } catch {
          /* transient: keep polling */
        }
        timer.current = window.setTimeout(tick, 1500)
      }
      void tick()
    },
    [t, upsert],
  )

  // Resume a job that is still running (page reload, coming back later).
  useEffect(() => {
    if (product.modelStatus === 'processing' && product.modelJobId && !job) poll(product.modelJobId)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id])

  async function generate() {
    setError(null)
    setStarting(true)
    try {
      const answer = await bizApi.startModel(product.id)
      setJob(answer.job)
      upsert(answer.product)
      setAllowance(answer.models3d)
      poll(answer.job.id)
    } catch (err) {
      if (!handleBizError(err, 'photoTo3d')) setError(errorText(t, err))
    } finally {
      setStarting(false)
    }
  }

  async function uploadGlb(file: File | undefined) {
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const { url } = await bizApi.upload(new Blob([file], { type: 'model/gltf-binary' }))
      const { product: updated } = await bizApi.updateProduct(product.id, { modelUrl: url })
      upsert(updated)
    } catch (err) {
      if (!handleBizError(err, 'storefront')) setError(errorText(t, err))
    } finally {
      setUploading(false)
    }
  }

  const processing = product.modelStatus === 'processing' || job?.status === 'queued' || job?.status === 'running'
  const progress = job?.progress ?? 0
  const ready = product.modelStatus === 'ready' && product.modelUrl
  const remaining = answer?.models3d.remaining ?? 0

  return (
    <div className="pr-form">
      <div className="pr-stage">
        {ready ? (
          <Suspense fallback={<div className="pr-stage__empty"><span className="biz-spin" aria-hidden="true" /></div>}>
            <GlbPreview
              url={product.modelUrl as string}
              label={t('business.model.previewLabel', { name: product.name })}
              fallback={<div className="pr-stage__empty">{t('business.model.previewFailed')}</div>}
            />
          </Suspense>
        ) : (
          <div className="pr-stage__empty">
            <Icon name="cube" size={36} />
            {processing ? (
              <div className="pr-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={t('business.model.generating')}>
                <span style={{ color: 'var(--text-strong)', fontWeight: 600 }}>{t('business.model.generating')}</span>
                <div className="pr-progress__bar">
                  <span style={{ transform: `scaleX(${Math.max(0.03, progress / 100)})` }} />
                </div>
                <div className="pr-progress__label">
                  <span>{t(`business.model.stage.${job?.status ?? 'running'}`)}</span>
                  <span>{progress}%</span>
                </div>
              </div>
            ) : (
              <span>{product.images.length ? t('business.model.emptyReady') : t('business.model.emptyNoPhotos')}</span>
            )}
          </div>
        )}
      </div>

      {ready && product.modelDemo && <Note>{t('business.model.demoResult')}</Note>}
      {!ready && answer?.imageTo3d.demo && <Note>{t('business.model.demoNote')}</Note>}
      {error && (
        <p className="biz-error" role="alert">
          {error}
        </p>
      )}

      <div className="pr-model-actions">
        <button type="button" className="biz-btn biz-btn--primary" onClick={generate} disabled={processing || starting || !product.images.length}>
          <Icon name="cube" size={16} />
          {ready ? t('business.model.regenerate') : t('business.model.generate')}
        </button>
        <label className="biz-btn" style={{ position: 'relative', overflow: 'hidden' }} aria-disabled={processing || uploading}>
          <Icon name="upload" size={16} />
          {uploading ? t('business.model.uploading') : t('business.model.uploadGlb')}
          <input
            type="file"
            accept=".glb,model/gltf-binary"
            disabled={processing || uploading}
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
            onChange={(e) => {
              void uploadGlb(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <span className="biz-hint">{t('business.model.left', { count: remaining })}</span>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- editor */

function Editor({ product, onClose }: { product: StoreProduct | null; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const uid = useId()
  const navigate = useNavigate()
  const upsert = useBiz((s) => s.upsertProduct)
  const remove = useBiz((s) => s.removeProduct)
  const [draft, setDraft] = useState<Draft>(() => (product ? toDraft(product) : BLANK))
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'dirty'>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [shown, setShown] = useState<Partial<Record<FieldKey, string>>>({})
  const [busy, setBusy] = useState(0)
  const [over, setOver] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    setDraft(product ? toDraft(product) : BLANK)
    setState('idle')
    setShown({})
    setMessage(null)
    // Only when switching to another listing — not on every upstream refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setState('dirty')
  }
  const toggle = <T extends string>(key: 'styles' | 'rooms', value: T) =>
    setDraft((d) => {
      const list = d[key] as string[]
      setState('dirty')
      return { ...d, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] }
    })

  async function addFiles(files: FileList | File[] | null) {
    if (!files) return
    setMessage(null)
    const list = Array.from(files)
    const room = UPLOAD_RULES.images.maxCount - draft.images.length
    if (list.length > room) setMessage(t('business.products.photos.tooMany', { count: UPLOAD_RULES.images.maxCount }))
    for (const file of list.slice(0, Math.max(0, room))) {
      if (!(UPLOAD_RULES.images.types as readonly string[]).includes(file.type)) {
        setMessage(t('business.errors.type'))
        continue
      }
      setBusy((n) => n + 1)
      try {
        const blob = await prepareImage(file)
        if (blob.size > UPLOAD_RULES.images.maxBytes) {
          setMessage(t('business.errors.tooBig'))
          continue
        }
        const { url } = await bizApi.upload(blob)
        setDraft((d) => ({ ...d, images: [...d.images, url].slice(0, UPLOAD_RULES.images.maxCount) }))
        setState('dirty')
      } catch (err) {
        if (!handleBizError(err, 'storefront')) setMessage(errorText(t, err))
      } finally {
        setBusy((n) => n - 1)
      }
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void addFiles(e.dataTransfer.files)
  }

  async function save(e?: FormEvent, nextStatus?: ListingState) {
    e?.preventDefault()
    const d = nextStatus ? { ...draft, status: nextStatus } : draft
    const found = validate(d)
    setShown(found)
    if (Object.keys(found).length) {
      setState('error')
      setMessage(found.images ? t('business.products.errors.publishImages') : t('business.errors.validation'))
      return
    }
    const input: ProductInput = {
      name: d.name.trim(),
      description: d.description.trim(),
      category: d.category as ProductCategory,
      styles: d.styles,
      rooms: d.rooms,
      dimensions: { widthCm: Number(d.widthCm), depthCm: Number(d.depthCm), heightCm: Number(d.heightCm) },
      priceUzs: Number(d.priceUzs),
      compareAtUzs: d.compareAtUzs === '' ? null : Number(d.compareAtUzs),
      stock: Number(d.stock),
      leadTimeDays: Number(d.leadTimeDays || 0),
      status: d.status,
      images: d.images,
    }
    setState('saving')
    setMessage(null)
    try {
      const { product: saved } = product ? await bizApi.updateProduct(product.id, input) : await bizApi.createProduct(input)
      upsert(saved)
      setDraft(toDraft(saved))
      setState('saved')
      if (!product) navigate(`/business/products?edit=${saved.id}`, { replace: true })
    } catch (err) {
      setState('error')
      if (err instanceof ApiError && err.fields) {
        const map: Partial<Record<FieldKey, string>> = {}
        for (const key of Object.keys(err.fields)) {
          const k = (key.startsWith('dimensions') ? 'dimensions' : key) as FieldKey
          map[k] = err.fields[key]
        }
        setShown(map)
      }
      if (!handleBizError(err, 'storefront')) setMessage(errorText(t, err))
    }
  }

  async function destroy() {
    if (!product) return
    try {
      await bizApi.deleteProduct(product.id)
      remove(product.id)
      onClose()
    } catch (err) {
      if (!handleBizError(err, 'storefront')) setMessage(errorText(t, err))
    }
  }

  const inv = (k: FieldKey) => (shown[k] ? true : undefined)
  const label = (k: string) => t(`business.products.fields.${k}`)

  return (
    <Panel
      id="editor"
      title={product ? product.name : t('business.products.newTitle')}
      sub={product ? t('business.products.updated', { date: formatDate(product.updatedAt, i18n.language) }) : t('business.products.newSub')}
      aside={
        <button type="button" className="biz-btn biz-btn--icon biz-btn--ghost" onClick={onClose} aria-label={t('business.products.close')}>
          <Icon name="close" size={16} />
        </button>
      }
    >
      <div className="pr-editor">
        <form className="pr-form" onSubmit={(e) => save(e)} noValidate>
          {/* photos */}
          <div className="biz-field">
            <span className="biz-label">{label('photos')}</span>
            <div
              className={cn('pr-drop', over && 'pr-drop--over')}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
              aria-invalid={inv('images')}
            >
              <Icon name="upload" size={22} />
              <span>
                <b>{t('business.products.photos.drop')}</b> {t('business.products.photos.or')}
              </span>
              <small>{t('business.products.photos.rules', { count: UPLOAD_RULES.images.maxCount })}</small>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                aria-label={t('business.products.photos.drop')}
                onChange={(e) => {
                  void addFiles(e.target.files)
                  e.target.value = ''
                }}
              />
            </div>
            {(draft.images.length > 0 || busy > 0) && (
              <div className="pr-shots" style={{ marginTop: 'var(--s3)' }}>
                {draft.images.map((url, i) => (
                  <div className="pr-shot" key={url}>
                    <img src={url} alt={t('business.products.photos.alt', { n: i + 1 })} loading="lazy" />
                    {i === 0 && <span className="pr-shot__cover">{t('business.products.photos.cover')}</span>}
                    <div className="pr-shot__tools">
                      {i > 0 && (
                        <button
                          type="button"
                          aria-label={t('business.products.photos.makeCover')}
                          title={t('business.products.photos.makeCover')}
                          onClick={() => set('images', [url, ...draft.images.filter((u) => u !== url)])}
                        >
                          <Icon name="check" size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t('business.products.photos.remove')}
                        title={t('business.products.photos.remove')}
                        onClick={() => set('images', draft.images.filter((u) => u !== url))}
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </div>
                  </div>
                ))}
                {Array.from({ length: busy }, (_, i) => (
                  <div className="pr-shot pr-shot--busy" key={`busy-${i}`}>
                    <span className="biz-spin" aria-hidden="true" />
                  </div>
                ))}
              </div>
            )}
            <span className="biz-hint">{t('business.products.photos.hint')}</span>
          </div>

          <label className="biz-field" htmlFor={`${uid}-name`}>
            <span className="biz-label">{label('name')}</span>
            <input id={`${uid}-name`} className="biz-input" value={draft.name} maxLength={120} aria-invalid={inv('name')} onChange={(e) => set('name', e.target.value)} />
          </label>

          <label className="biz-field" htmlFor={`${uid}-desc`}>
            <span className="biz-label">{label('description')}</span>
            <textarea id={`${uid}-desc`} className="biz-input" value={draft.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} />
          </label>

          <div className="pr-row">
            <label className="biz-field" htmlFor={`${uid}-cat`}>
              <span className="biz-label">{label('category')}</span>
              <select id={`${uid}-cat`} className="biz-input" value={draft.category} aria-invalid={inv('category')} onChange={(e) => set('category', e.target.value as ProductCategory)}>
                <option value="">{t('business.products.choose')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`catalog.categories.${c}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="biz-field" htmlFor={`${uid}-status`}>
              <span className="biz-label">{label('status')}</span>
              <select id={`${uid}-status`} className="biz-input" value={draft.status} onChange={(e) => set('status', e.target.value as ListingState)}>
                {(['draft', 'published', 'archived'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`business.listing.${s}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="biz-field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="biz-label" style={{ marginBottom: 6 }}>
              {label('styles')}
            </legend>
            <div className="pr-chips">
              {STYLE_KEYS.map((s) => (
                <button type="button" key={s} className="pr-chip" aria-pressed={draft.styles.includes(s)} onClick={() => toggle('styles', s)}>
                  {t(`catalog.styles.${s}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="biz-field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="biz-label" style={{ marginBottom: 6 }}>
              {label('rooms')}
            </legend>
            <div className="pr-chips">
              {ROOM_KEYS.map((r) => (
                <button type="button" key={r} className="pr-chip" aria-pressed={draft.rooms.includes(r)} onClick={() => toggle('rooms', r)}>
                  {t(`catalog.rooms.${r}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="biz-field" style={{ border: 0, padding: 0, margin: 0 }} aria-invalid={inv('dimensions')}>
            <legend className="biz-label" style={{ marginBottom: 6 }}>
              {label('dimensions')}
            </legend>
            <div className="pr-row">
              {(['widthCm', 'depthCm', 'heightCm'] as const).map((k) => (
                <label className="biz-field" key={k} htmlFor={`${uid}-${k}`}>
                  <span className="biz-hint">{label(k)}</span>
                  <input
                    id={`${uid}-${k}`}
                    className="biz-input"
                    inputMode="numeric"
                    value={draft[k]}
                    aria-invalid={inv('dimensions')}
                    onChange={(e) => set(k, digits(e.target.value).slice(0, 4))}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <div className="pr-row">
            <label className="biz-field" htmlFor={`${uid}-price`}>
              <span className="biz-label">{label('price')}</span>
              <input id={`${uid}-price`} className="biz-input" inputMode="numeric" value={draft.priceUzs} aria-invalid={inv('priceUzs')} onChange={(e) => set('priceUzs', digits(e.target.value).slice(0, 12))} />
            </label>
            <label className="biz-field" htmlFor={`${uid}-compare`}>
              <span className="biz-label">{label('compareAt')}</span>
              <input id={`${uid}-compare`} className="biz-input" inputMode="numeric" value={draft.compareAtUzs} aria-invalid={inv('compareAtUzs')} onChange={(e) => set('compareAtUzs', digits(e.target.value).slice(0, 12))} />
            </label>
          </div>
          <div className="pr-row">
            <label className="biz-field" htmlFor={`${uid}-stock`}>
              <span className="biz-label">{label('stock')}</span>
              <input id={`${uid}-stock`} className="biz-input" inputMode="numeric" value={draft.stock} aria-invalid={inv('stock')} onChange={(e) => set('stock', digits(e.target.value).slice(0, 7))} />
            </label>
            <label className="biz-field" htmlFor={`${uid}-lead`}>
              <span className="biz-label">{label('leadTime')}</span>
              <input id={`${uid}-lead`} className="biz-input" inputMode="numeric" value={draft.leadTimeDays} aria-invalid={inv('leadTimeDays')} onChange={(e) => set('leadTimeDays', digits(e.target.value).slice(0, 3))} />
            </label>
          </div>

          {message && (
            <p className="biz-error" role="alert">
              {message}
            </p>
          )}

          <div className="pr-foot">
            <button type="submit" className="biz-btn biz-btn--primary" disabled={state === 'saving' || busy > 0}>
              {product ? t('business.products.save') : t('business.products.create')}
            </button>
            {draft.status !== 'published' && (
              <button type="button" className="biz-btn" disabled={state === 'saving' || busy > 0} onClick={() => save(undefined, 'published')}>
                {t('business.products.saveAndPublish')}
              </button>
            )}
            <SaveState state={state}>
              {state === 'saving' ? t('business.save.saving') : state === 'saved' ? t('business.save.saved') : state === 'dirty' ? t('business.save.dirty') : null}
            </SaveState>
            <span className="pr-foot__spacer" />
            {product &&
              (confirmDelete ? (
                <>
                  <button type="button" className="biz-btn pr-danger" onClick={destroy}>
                    {t('business.products.confirmDelete')}
                  </button>
                  <button type="button" className="biz-btn biz-btn--ghost" onClick={() => setConfirmDelete(false)}>
                    {t('business.products.cancel')}
                  </button>
                </>
              ) : (
                <button type="button" className="biz-btn biz-btn--ghost pr-danger" onClick={() => setConfirmDelete(true)}>
                  {t('business.products.delete')}
                </button>
              ))}
          </div>
        </form>

        <div className="pr-form">
          <span className="biz-label">{t('business.model.title')}</span>
          {product ? (
            <ModelPanel product={product} />
          ) : (
            <div className="pr-stage">
              <div className="pr-stage__empty">
                <Icon name="cube" size={36} />
                <span>{t('business.model.saveFirst')}</span>
              </div>
            </div>
          )}
          {product && product.status === 'published' && (
            <Link className="biz-btn biz-btn--ghost" to={`/store/${useBiz.getState().profile?.profile.slug ?? product.storeId}`} style={{ justifySelf: 'start' }}>
              {t('business.products.viewInStore')}
              <Icon name="external" size={14} />
            </Link>
          )}
        </div>
      </div>
    </Panel>
  )
}

/* ----------------------------------------------------------------- page */

type Filter = 'all' | ListingState

export function Products() {
  const { t, i18n } = useTranslation()
  const money = useMoney()
  const reduced = useReducedMotion()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { products, error } = useBiz()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const seg = useSegScroll(filter)

  const editId = params.get('edit')
  const creating = location.hash === '#new'
  const editing = useMemo(() => (editId ? (products ?? []).find((p) => p.id === editId) ?? null : null), [editId, products])
  const open = creating || Boolean(editing)

  useEffect(() => {
    if (open) document.getElementById('editor')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }, [open, editId, reduced])

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: 0, draft: 0, published: 0, archived: 0 }
    for (const p of products ?? []) {
      out.all += 1
      out[p.status] += 1
    }
    return out
  }, [products])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (products ?? []).filter((p) => (filter === 'all' || p.status === filter) && (!q || p.name.toLowerCase().includes(q)))
  }, [products, filter, query])

  const close = () => navigate('/business/products', { replace: true })

  return (
    <BusinessShell
      title={t('business.products.title')}
      lead={t('business.products.lead')}
      actions={
        <Link className="biz-btn biz-btn--primary" to="/business/products#new">
          <Icon name="plus" size={16} />
          {t('business.products.add')}
        </Link>
      }
    >
      <Seo title={`${t('business.products.title')} — ${t('brand.name')}`} description={t('business.products.lead')} path="/business/products" noindex />
      <style href="fs-biz-products" precedence="medium">
        {CSS}
      </style>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key={editing?.id ?? 'new'}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reduced ? 0 : 0.35, ease: EASE }}
            style={{ marginBottom: 'var(--s6)' }}
          >
            <Editor product={editing} onClose={close} />
          </motion.div>
        )}
      </AnimatePresence>

      <Panel flush>
        <div className="biz-bar">
          <input
            className="biz-input"
            type="search"
            value={query}
            placeholder={t('business.products.search')}
            aria-label={t('business.products.search')}
            onChange={(e) => setQuery(e.target.value)}
            style={{ maxWidth: 260 }}
          />
          <div ref={seg} className="biz-seg" role="group" aria-label={t('business.products.filter')}>
            {(['all', 'published', 'draft', 'archived'] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === 'all' ? t('business.products.all') : t(`business.listing.${f}`)}
                <span className="biz-seg__n">{counts[f]}</span>
              </button>
            ))}
          </div>
        </div>

        {error && !products ? (
          <EmptyState title={errorText(t, error)} />
        ) : !products ? (
          <div style={{ padding: 'var(--s10)', display: 'grid', placeItems: 'center' }}>
            <span className="biz-spin" aria-hidden="true" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={products.length ? t('business.products.noMatch') : t('business.products.emptyTitle')}
            body={products.length ? undefined : t('business.products.emptyBody')}
            action={
              products.length ? undefined : (
                <Link className="biz-btn biz-btn--primary" to="/business/products#new">
                  {t('business.products.add')}
                </Link>
              )
            }
          />
        ) : (
          <div className="biz-table__scroll">
            <table className="biz-table biz-table--stack">
              <thead>
                <tr>
                  <th scope="col">{t('business.products.cols.piece')}</th>
                  <th scope="col">{t('business.products.cols.price')}</th>
                  <th scope="col">{t('business.products.cols.stock')}</th>
                  <th scope="col">{t('business.products.cols.state')}</th>
                  <th scope="col">{t('business.products.cols.activity')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} aria-current={p.id === editId ? 'true' : undefined}>
                    <td data-label={t('business.products.cols.piece')}>
                      <div className="pr-piece">
                        {p.images[0] ? <img className="pr-table-img" src={p.images[0]} alt="" loading="lazy" /> : <span className="pr-table-img" aria-hidden="true" />}
                        <span className="pr-piece__text">
                          <button type="button" className="pr-piece__name" onClick={() => navigate(`/business/products?edit=${p.id}`)}>
                            {p.name}
                          </button>
                          <span className="biz-table__sub">
                            {t(`catalog.categories.${p.category}`)} · {p.dimensions.widthCm}×{p.dimensions.depthCm}×{p.dimensions.heightCm} {t('business.products.cm')}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td data-label={t('business.products.cols.price')}>
                      <span className="pr-num">{money.price(p.priceUzs)}</span>
                    </td>
                    <td data-label={t('business.products.cols.stock')}>
                      <span className="pr-num" style={{ color: p.stock ? undefined : 'var(--err)' }}>
                        {p.stock}
                      </span>
                    </td>
                    <td data-label={t('business.products.cols.state')}>
                      <span className="pr-badges">
                        <ListingBadge status={p.status} t={t} />
                        <ModelBadge product={p} t={t} />
                      </span>
                    </td>
                    <td data-label={t('business.products.cols.activity')}>
                      <span className="biz-table__sub pr-num">
                        {t('business.products.activity', {
                          views: (p.stats?.views ?? 0).toLocaleString(i18n.language),
                          placements: (p.stats?.placements ?? 0).toLocaleString(i18n.language),
                        })}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </BusinessShell>
  )
}

export default Products
