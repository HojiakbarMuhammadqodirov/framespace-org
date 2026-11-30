import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { BusinessShell, Icon, Panel, SaveState } from '@/features/business/chrome'
import { ApiError, bizApi, prepareImage, useBiz, type StoreProfile } from '@/features/business/api'
import { BRAND_PRESETS } from '@/features/business/data'
import { errorText, handleBizError } from '@/features/business/ui'

/**
 * `/business/branding` — the store profile the public page and the catalog
 * show: name, address on FrameSpace, city, phone, logo and one brand colour.
 * Saved with `PATCH /api/business/profile`.
 */

const CSS = `
.br-grid { display: grid; gap: var(--s6); }
@media (min-width: 1024px) { .br-grid { grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); align-items: start; } }
.br-form { display: grid; gap: var(--s5); }
.br-row { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
.br-slug { display: flex; align-items: stretch; }
.br-slug span { display: grid; place-items: center; padding: 0 var(--s3); border-radius: var(--radius-lg) 0 0 var(--radius-lg); background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); font-family: var(--font-mono); font-size: 12px; color: var(--text-muted); white-space: nowrap; }
.br-slug input { border-top-left-radius: 0 !important; border-bottom-left-radius: 0 !important; }
.br-swatches { display: flex; flex-wrap: wrap; gap: var(--s2); align-items: center; }
.br-swatch { width: 34px; height: 34px; border-radius: 50%; border: 0; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
.br-swatch[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--bg-raised), 0 0 0 4px var(--text-strong); }
.br-color { width: 44px; height: 34px; padding: 0; border: 0; background: none; cursor: pointer; }
.br-logo { display: flex; gap: var(--s4); align-items: center; }
.br-logo__img { width: 64px; height: 64px; border-radius: 16px; object-fit: cover; background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); display: grid; place-items: center; font-family: var(--font-mono); font-weight: 600; color: var(--on-accent); }
textarea.biz-input { min-height: 110px; padding-block: var(--s3); resize: vertical; line-height: 1.5; }

.br-preview { border-radius: var(--radius-xl); overflow: hidden; background: var(--bg-raised); box-shadow: inset 0 0 0 1px var(--hairline), var(--shadow-sm); }
.br-preview__band { height: 92px; }
.br-preview__body { padding: var(--s6); display: grid; gap: var(--s3); margin-top: -48px; }
.br-preview__mark { width: 72px; height: 72px; border-radius: 18px; display: grid; place-items: center; font-family: var(--font-mono); font-weight: 600; color: #fff; box-shadow: 0 0 0 4px var(--bg-raised); object-fit: cover; }
.br-preview__name { font-family: var(--font-display); font-size: var(--step-2); font-weight: 600; letter-spacing: -0.02em; color: var(--text-strong); }
.br-preview__meta { font-size: var(--step--1); color: var(--text-muted); }
.br-preview__cta { justify-self: start; padding: 10px 16px; border-radius: var(--radius-full); color: #fff; font-weight: 600; font-size: var(--step--1); }
`

type Fields = Pick<StoreProfile, 'name' | 'slug' | 'city' | 'phone' | 'tagline' | 'about' | 'brandColor' | 'logoUrl'>

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'FS'

/** White or ink text on a brand colour, whichever reads better. */
function onColor(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  if (!Number.isFinite(n)) return '#fff'
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return l > 0.38 ? '#2A1D16' : '#FFFFFF'
}

export function Branding() {
  const { t } = useTranslation()
  const uid = useId()
  const answer = useBiz((s) => s.profile)
  const setProfile = useBiz((s) => s.setProfile)
  const [f, setF] = useState<Fields | null>(null)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'dirty'>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (answer && !f) {
      const p = answer.profile
      setF({ name: p.name, slug: p.slug, city: p.city, phone: p.phone, tagline: p.tagline, about: p.about, brandColor: p.brandColor, logoUrl: p.logoUrl })
    }
  }, [answer, f])

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setF((prev) => (prev ? { ...prev, [k]: v } : prev))
    setState('dirty')
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setMessage(null)
    try {
      const { url } = await bizApi.upload(await prepareImage(file))
      set('logoUrl', url)
    } catch (err) {
      if (!handleBizError(err, 'storefront')) setMessage(errorText(t, err))
    } finally {
      setUploading(false)
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!f) return
    setState('saving')
    setMessage(null)
    setFieldErrors({})
    try {
      const { profile } = await bizApi.saveProfile(f)
      setProfile(profile)
      setState('saved')
    } catch (err) {
      setState('error')
      if (err instanceof ApiError && err.fields) setFieldErrors(err.fields)
      if (err instanceof ApiError && err.fields?.slug === 'taken') setMessage(t('business.branding.slugTaken'))
      else if (!handleBizError(err, 'storefront')) setMessage(errorText(t, err))
    }
  }

  const color = f?.brandColor ?? '#C6552F'
  const ink = onColor(color)

  return (
    <BusinessShell title={t('business.branding.title')} lead={t('business.branding.lead')}>
      <Seo title={`${t('business.branding.title')} — ${t('brand.name')}`} description={t('business.branding.lead')} path="/business/branding" noindex />
      <style href="fs-biz-branding" precedence="medium">
        {CSS}
      </style>

      {!f ? (
        <span className="biz-spin" aria-hidden="true" />
      ) : (
        <div className="br-grid">
          <Panel title={t('business.branding.profile')}>
            <form className="br-form" onSubmit={save} noValidate>
              <div className="br-logo">
                {f.logoUrl ? (
                  <img className="br-logo__img" src={f.logoUrl} alt={t('business.branding.logo')} />
                ) : (
                  <span className="br-logo__img" style={{ background: color, color: ink }} aria-hidden="true">
                    {initials(f.name)}
                  </span>
                )}
                <div style={{ display: 'flex', gap: 'var(--s2)', flexWrap: 'wrap' }}>
                  <label className="biz-btn" style={{ position: 'relative', overflow: 'hidden' }}>
                    <Icon name="upload" size={15} />
                    {uploading ? t('business.branding.uploading') : t('business.branding.uploadLogo')}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                      onChange={(e) => {
                        void uploadLogo(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </label>
                  {f.logoUrl && (
                    <button type="button" className="biz-btn biz-btn--ghost" onClick={() => set('logoUrl', null)}>
                      {t('business.branding.removeLogo')}
                    </button>
                  )}
                </div>
              </div>

              <label className="biz-field" htmlFor={`${uid}-name`}>
                <span className="biz-label">{t('business.branding.name')}</span>
                <input id={`${uid}-name`} className="biz-input" value={f.name} maxLength={80} aria-invalid={fieldErrors.name ? true : undefined} onChange={(e) => set('name', e.target.value)} />
              </label>

              <label className="biz-field" htmlFor={`${uid}-slug`}>
                <span className="biz-label">{t('business.branding.slug')}</span>
                <span className="br-slug">
                  <span>/store/</span>
                  <input
                    id={`${uid}-slug`}
                    className="biz-input"
                    value={f.slug}
                    maxLength={48}
                    aria-invalid={fieldErrors.slug ? true : undefined}
                    onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  />
                </span>
                <span className="biz-hint">{t('business.branding.slugHint')}</span>
              </label>

              <div className="br-row">
                <label className="biz-field" htmlFor={`${uid}-city`}>
                  <span className="biz-label">{t('business.branding.city')}</span>
                  <input id={`${uid}-city`} className="biz-input" value={f.city} maxLength={80} onChange={(e) => set('city', e.target.value)} />
                </label>
                <label className="biz-field" htmlFor={`${uid}-phone`}>
                  <span className="biz-label">{t('business.branding.phone')}</span>
                  <input
                    id={`${uid}-phone`}
                    className="biz-input"
                    type="tel"
                    inputMode="tel"
                    placeholder="+998 90 123 45 67"
                    value={f.phone}
                    maxLength={24}
                    aria-invalid={fieldErrors.phone ? true : undefined}
                    onChange={(e) => set('phone', e.target.value)}
                  />
                </label>
              </div>

              <label className="biz-field" htmlFor={`${uid}-tagline`}>
                <span className="biz-label">{t('business.branding.tagline')}</span>
                <input id={`${uid}-tagline`} className="biz-input" value={f.tagline} maxLength={140} onChange={(e) => set('tagline', e.target.value)} />
              </label>

              <label className="biz-field" htmlFor={`${uid}-about`}>
                <span className="biz-label">{t('business.branding.about')}</span>
                <textarea id={`${uid}-about`} className="biz-input" value={f.about} maxLength={1200} onChange={(e) => set('about', e.target.value)} />
              </label>

              <fieldset className="biz-field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="biz-label" style={{ marginBottom: 6 }}>
                  {t('business.branding.color')}
                </legend>
                <div className="br-swatches">
                  {BRAND_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="br-swatch"
                      style={{ background: p.color }}
                      aria-pressed={color.toUpperCase() === p.color.toUpperCase()}
                      aria-label={t(`business.branding.presets.${p.id}`)}
                      title={t(`business.branding.presets.${p.id}`)}
                      onClick={() => set('brandColor', p.color)}
                    />
                  ))}
                  <input className="br-color" type="color" value={color} aria-label={t('business.branding.custom')} onChange={(e) => set('brandColor', e.target.value.toUpperCase())} />
                  <span className="biz-hint" style={{ fontFamily: 'var(--font-mono)' }}>
                    {color.toUpperCase()}
                  </span>
                </div>
              </fieldset>

              {message && (
                <p className="biz-error" role="alert">
                  {message}
                </p>
              )}

              <div style={{ display: 'flex', gap: 'var(--s3)', alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="submit" className="biz-btn biz-btn--primary" disabled={state === 'saving' || uploading}>
                  {t('business.branding.save')}
                </button>
                <SaveState state={state}>
                  {state === 'saving' ? t('business.save.saving') : state === 'saved' ? t('business.save.saved') : state === 'dirty' ? t('business.save.dirty') : null}
                </SaveState>
              </div>
            </form>
          </Panel>

          <Panel title={t('business.branding.preview')} sub={t('business.branding.previewSub')}>
            <div className="br-preview">
              <div className="br-preview__band" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 60%, #F6F1E9))` }} />
              <div className="br-preview__body">
                {f.logoUrl ? (
                  <img className="br-preview__mark" src={f.logoUrl} alt="" />
                ) : (
                  <span className="br-preview__mark" style={{ background: color, color: ink }}>
                    {initials(f.name)}
                  </span>
                )}
                <span className="br-preview__name">{f.name || '—'}</span>
                {f.tagline && <span className="br-preview__meta">{f.tagline}</span>}
                <span className="br-preview__meta">{[f.city, f.phone].filter(Boolean).join(' · ')}</span>
                <span className="br-preview__cta" style={{ background: color, color: ink }}>
                  {t('business.store.contact')}
                </span>
              </div>
            </div>
            {answer && (
              <Link className="biz-btn biz-btn--ghost" style={{ marginTop: 'var(--s4)' }} to={`/store/${answer.profile.slug}`}>
                {t('business.overview.viewStore')}
                <Icon name="external" size={14} />
              </Link>
            )}
          </Panel>
        </div>
      )}
    </BusinessShell>
  )
}

export default Branding
