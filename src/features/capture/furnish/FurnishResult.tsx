/**
 * The result of the single-photo flow: before/after, the products that were
 * placed (with store, price and an order button), the total, Relight (Pro+)
 * and the way into 3D / VR.
 *
 * Rendered by src/pages/app/Result.tsx when the record carries
 * `result.furnish`; everything else (builder projects, legacy multi-angle
 * renders) keeps the original layout.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'

import { BeforeAfter } from '@/ui/BeforeAfter'
import { useMoney } from '@/features/catalog/money'
import { handlePaywallError, useEntitlement, useRequireFeature } from '@/features/paywall'
import { useSession } from '@/store/session'

import { ArrowButton, Bezel, Eyebrow, Notice, Rise } from '../Chrome'
import { downloadDataUrl, extensionOf } from '../frame'
import { useDateFormat } from '../hooks'
import { listRecords, persistRecord } from '../store'
import type { CaptureRecord, FurnishProduct, Lighting } from '../types'
import { orderProducts, requestRelight, type ApiError } from './api'
import { DEFAULT_LIGHTING, LightingControls, isLighting, useLightingLabel } from './LightingControls'
import { recordFromFurnish } from './useFurnishFlow'

const CSS = `
.fs-res { min-height: 100dvh; background: var(--bg); padding-block: var(--s16) var(--s24); }
.fs-res__inner { width: 100%; max-width: 1180px; margin-inline: auto; padding-inline: var(--gutter); display: grid; gap: var(--s12); }
.fs-res__head { display: grid; gap: var(--s4); justify-items: start; }
.fs-res__title { font-size: var(--step-4); line-height: 1.02; letter-spacing: -0.02em; max-width: 18ch; }
.fs-res__meta {
  display: flex; flex-wrap: wrap; gap: var(--s2) var(--s5);
  font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.14em; text-transform: uppercase; color: var(--text-muted);
}
.fs-res__demo { color: var(--accent-ink); }
.fs-res__lead { display: grid; gap: var(--s8); }
@media (min-width: 1080px) {
  .fs-res__lead { grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.6fr); gap: var(--s10); align-items: start; }
  .fs-res__aside { position: sticky; top: calc(var(--header-h, 72px) + var(--s6)); }
}
.fs-res__stage .fs-ba { aspect-ratio: var(--fs-ar, 16 / 10); border-radius: var(--radius-inner-xl, 10px); }
.fs-res__stage .fs-ba__layer img { object-fit: cover; }
.fs-res__tag {
  position: absolute; top: var(--s3);
  padding: 4px 10px; border-radius: var(--radius-full);
  background: rgba(20, 14, 10, 0.58); color: #fff;
  font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase;
  pointer-events: none;
}
.fs-res__tag--l { left: var(--s3); }
.fs-res__tag--r { right: var(--s3); }
.fs-res__summary { color: var(--text-muted); max-width: 60ch; margin-top: var(--s5); }
.fs-res__variants { display: flex; flex-wrap: wrap; gap: var(--s2); margin-top: var(--s5); align-items: center; }
.fs-res__chip {
  min-height: 36px; padding: 0 var(--s3);
  border: 1px solid var(--border); border-radius: var(--radius-full); background: transparent;
  color: var(--text-muted); font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; cursor: pointer;
}
.fs-res__chip[aria-pressed='true'] { background: var(--text-strong); border-color: var(--text-strong); color: var(--bg); }
.fs-res__k { font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.14em; text-transform: uppercase; color: var(--text-muted); }
.fs-res__total { font-family: var(--font-display); font-size: var(--step-3); line-height: 1.05; letter-spacing: -0.01em; color: var(--text-strong); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.fs-res__sub { color: var(--text-muted); font-size: var(--step--1); }
.fs-res__stack { display: grid; gap: var(--s4); }
.fs-res__links { display: grid; gap: 0; }
.fs-res__link {
  display: flex; justify-content: space-between; align-items: center; gap: var(--s3);
  min-height: var(--tap); padding: var(--s2) 0; border: 0; border-bottom: 1px solid var(--hairline);
  background: none; color: var(--text); font: inherit; font-size: var(--step--1); text-align: left; cursor: pointer;
}
.fs-res__link:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.fs-res__lock { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent-ink); }

.fs-res__section { display: grid; gap: var(--s6); }
.fs-res__h2 { font-size: var(--step-2); letter-spacing: -0.01em; }
.fs-res__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.fs-res__item {
  display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: var(--s4) var(--s5);
  padding-block: var(--s5); border-bottom: 1px solid var(--hairline); align-items: center;
}
.fs-res__item:first-child { border-top: 1px solid var(--hairline); }
.fs-res__thumb { width: 88px; aspect-ratio: 1; border-radius: var(--radius); background: #fff; display: grid; place-items: center; overflow: hidden; border: 1px solid var(--hairline); }
.fs-res__thumb img { width: 92%; height: 92%; object-fit: contain; }
.fs-res__body { display: grid; gap: 4px; min-width: 0; }
.fs-res__name { color: var(--text-strong); font-size: var(--step-0); }
.fs-res__name a { color: inherit; text-decoration: none; }
.fs-res__name a:hover { text-decoration: underline; text-underline-offset: 3px; }
.fs-res__store { font-family: var(--font-mono); font-size: var(--step--2); letter-spacing: 0.08em; color: var(--text-muted); }
.fs-res__place { color: var(--text-muted); font-size: var(--step--1); }
.fs-res__buy { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: var(--s4); flex-wrap: wrap; }
.fs-res__price { font-variant-numeric: tabular-nums; color: var(--text-strong); font-size: var(--step-1); }
.fs-res__order {
  min-height: var(--tap); padding: 0 var(--s5); border-radius: var(--radius-full);
  border: 1px solid var(--text-strong); background: transparent; color: var(--text-strong);
  font: inherit; font-size: var(--step--1); cursor: pointer;
  transition: background-color var(--d-fast) var(--ease), color var(--d-fast) var(--ease);
}
.fs-res__order:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) { .fs-res__order:not([disabled]):hover { background: var(--text-strong); color: var(--bg); } }
.fs-res__order[disabled] { cursor: default; opacity: 0.7; }
.fs-res__order[data-done='true'] { border-color: var(--ok); color: var(--ok); opacity: 1; }
@media (min-width: 720px) {
  .fs-res__item { grid-template-columns: 104px minmax(0, 1fr) auto; }
  .fs-res__thumb { width: 104px; }
  .fs-res__buy { grid-column: auto; flex-direction: column; align-items: flex-end; justify-content: center; }
}
.fs-res__grid { display: grid; gap: var(--s8); }
@media (min-width: 1080px) { .fs-res__grid { grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr); gap: var(--s10); align-items: start; } }
.fs-res__tags { display: flex; flex-wrap: wrap; gap: var(--s2); }
.fs-res__tags span { padding: 4px 10px; border: 1px solid var(--border); border-radius: var(--radius-full); font-size: var(--step--2); color: var(--text-muted); }
@media (max-width: 599px) {
  .fs-res { padding-block: var(--s8) var(--s16); }
  .fs-res__title { font-size: var(--step-3); }
}
`

type OrderState = { status: 'idle' | 'busy' | 'done' | 'error'; orderId?: string; message?: string }

export function FurnishResult({
  record,
  onOpen,
  notices,
}: {
  record: CaptureRecord
  /** Show another record (a relit version) — the page owns the URL. */
  onOpen: (id: string) => void
  /** Storage notices from the page. */
  notices?: React.ReactNode
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const money = useMoney()
  const formatDate = useDateFormat()
  const lightingLabel = useLightingLabel()
  const signedIn = useSession((s) => Boolean(s.user))
  const furnish = record.result.furnish!
  const render = record.result.renders?.[0]
  const before = record.before?.front
  const [ar, setAr] = useState<string | null>(null)

  const [orders, setOrders] = useState<Record<string, OrderState>>({})
  const [orderAll, setOrderAll] = useState<OrderState>({ status: 'idle' })
  const [lighting, setLighting] = useState<Lighting>(isLighting(furnish.lighting) ? furnish.lighting : DEFAULT_LIGHTING)
  const [relight, setRelight] = useState<{ status: 'idle' | 'busy' | 'error'; message?: string }>({ status: 'idle' })

  const guardRelight = useRequireFeature('relight')
  const relightAllowed = useEntitlement('relight').allowed
  const guardVr = useRequireFeature('vrAr')
  const vrAllowed = useEntitlement('vrAr').allowed
  const guard3d = useRequireFeature('room3d')
  const room3dAllowed = useEntitlement('room3d').allowed

  // Every light version of this same photo, oldest first.
  const versions = useMemo(
    () =>
      listRecords()
        .filter((r) => r.result.furnish?.renderId === furnish.renderId)
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)),
    [furnish.renderId, record.id]
  )

  const styleLabel = furnish.brief.design?.styleName || t(`styles.${record.style}`, { defaultValue: record.style })
  const stores = new Set(furnish.products.map((p) => p.store.id)).size

  async function placeOrder(items: FurnishProduct[], key: string | null) {
    const set = (state: OrderState) =>
      key ? setOrders((o) => ({ ...o, [key]: state })) : setOrderAll(state)
    set({ status: 'busy' })
    try {
      const { order } = await orderProducts(items, record.id)
      set({ status: 'done', orderId: order.id })
      if (!key) setOrders(Object.fromEntries(items.map((p) => [p.id, { status: 'done', orderId: order.id }])))
    } catch (err) {
      if (handlePaywallError(err, { onUnlocked: () => void placeOrder(items, key) })) return set({ status: 'idle' })
      set({ status: 'error', message: (err as Error)?.message })
    }
  }

  async function runRelight() {
    setRelight({ status: 'busy' })
    try {
      const response = await requestRelight(furnish.renderId, lighting)
      if (response.usage) useSession.getState().consumeGeneration(response.usage)
      const next = await recordFromFurnish(response, {
        style: record.style,
        notes: record.notes,
        budgetUzs: record.budget?.limit || null,
        before: before || '',
        roomName: record.roomName,
      })
      try {
        await persistRecord(next)
      } catch {
        // Kept in memory for this session; the page still opens it.
      }
      setRelight({ status: 'idle' })
      onOpen(next.id)
    } catch (err) {
      const e = err as ApiError
      if (handlePaywallError(err, { feature: 'relight', onUnlocked: () => void runRelight() })) {
        setRelight({ status: 'idle' })
        return
      }
      setRelight({
        status: 'error',
        message: e?.code === 'original_expired' ? t('furnish.result.relightExpired') : e?.message || t('furnish.errors.failed'),
      })
    }
  }

  const orderLabel = (state: OrderState | undefined) =>
    state?.status === 'busy'
      ? t('furnish.result.ordering')
      : state?.status === 'done'
        ? t('furnish.result.ordered')
        : t('furnish.result.order')

  return (
    <main className="fs-res">
      <style href="fs-furnish-result" precedence="medium">
        {CSS}
      </style>
      <div className="fs-res__inner">
        <Rise className="fs-res__head">
          <Eyebrow>{t('furnish.result.eyebrow')}</Eyebrow>
          <h1 className="fs-res__title">{styleLabel}</h1>
          <div className="fs-res__meta">
            <span>{lightingLabel(furnish.lighting)}</span>
            <span>{formatDate(record.createdAt)}</span>
            <span>{t('furnish.result.pieces', { count: furnish.products.length })}</span>
            {furnish.demo && <span className="fs-res__demo">{t('furnish.result.demo')}</span>}
          </div>
        </Rise>

        <div className="fs-res__lead">
          <Rise className="fs-res__stage">
            <Bezel tight bare>
              <div style={{ ['--fs-ar' as string]: ar || undefined } as React.CSSProperties}>
                {before && render ? (
                  <BeforeAfter
                    labelBefore={t('result.stage.before')}
                    labelAfter={t('result.stage.after')}
                    before={
                      <>
                        <img
                          src={before}
                          alt={t('result.stage.before')}
                          onLoad={(event) => {
                            const img = event.currentTarget
                            if (img.naturalWidth && img.naturalHeight) setAr(`${img.naturalWidth} / ${img.naturalHeight}`)
                          }}
                        />
                        <span className="fs-res__tag fs-res__tag--l">{t('result.stage.before')}</span>
                      </>
                    }
                    after={
                      <>
                        <img src={render.image} alt={t('furnish.result.afterAlt', { style: styleLabel })} />
                        <span className="fs-res__tag fs-res__tag--r">{t('result.stage.after')}</span>
                      </>
                    }
                  />
                ) : render ? (
                  <img src={render.image} alt={t('furnish.result.afterAlt', { style: styleLabel })} style={{ width: '100%', display: 'block' }} />
                ) : null}
              </div>
            </Bezel>
            {furnish.brief.design?.summary && <p className="fs-res__summary">{furnish.brief.design.summary}</p>}
            {versions.length > 1 && (
              <div className="fs-res__variants">
                <span className="fs-res__k">{t('furnish.result.versions')}</span>
                {versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className="fs-res__chip"
                    aria-pressed={v.id === record.id}
                    onClick={() => v.id !== record.id && onOpen(v.id)}
                  >
                    {lightingLabel(v.result.furnish?.lighting)}
                  </button>
                ))}
              </div>
            )}
          </Rise>

          <Rise delay={0.05} className="fs-res__aside">
            <Bezel>
              <div className="fs-res__stack">
                <span className="fs-res__k">{t('furnish.result.total')}</span>
                <span className="fs-res__total">{money.price(furnish.totalUzs)}</span>
                <span className="fs-res__sub">
                  {t('furnish.result.totalSub', { count: furnish.products.length, stores })}
                  {furnish.budget
                    ? ` · ${furnish.budget.withinBudget ? t('furnish.result.withinBudget', { amount: money.compact(furnish.budget.limitUzs) }) : t('furnish.result.overBudget', { amount: money.compact(furnish.budget.limitUzs) })}`
                    : ''}
                </span>
                <ArrowButton
                  onClick={() => void placeOrder(furnish.products, null)}
                  disabled={orderAll.status === 'busy' || orderAll.status === 'done'}
                  glyph={orderAll.status === 'done' ? 'check' : 'arrow'}
                >
                  {orderAll.status === 'done' ? t('furnish.result.orderedAll') : orderAll.status === 'busy' ? t('furnish.result.ordering') : t('furnish.result.orderAll')}
                </ArrowButton>
                {orderAll.status === 'done' && (
                  <Notice title={t('furnish.result.orderPlaced')}>{t('furnish.result.orderPlacedBody', { id: orderAll.orderId })}</Notice>
                )}
                {orderAll.status === 'error' && <Notice tone="err" title={t('furnish.result.orderFailed')}>{orderAll.message}</Notice>}

                <div className="fs-res__links">
                  <button type="button" className="fs-res__link" onClick={() => guardVr(() => navigate(`/app/projects/${record.id}/live`))}>
                    <span>{t('furnish.result.see3d')}</span>
                    {vrAllowed ? <span className="fs-res__k">→</span> : <span className="fs-res__lock">Premium</span>}
                  </button>
                  <button type="button" className="fs-res__link" onClick={() => guard3d(() => navigate(`/app/room/${record.id}`))}>
                    <span>{t('furnish.result.builder')}</span>
                    {room3dAllowed ? <span className="fs-res__k">→</span> : <span className="fs-res__lock">Pro</span>}
                  </button>
                  {render && (
                    <button
                      type="button"
                      className="fs-res__link"
                      onClick={() => downloadDataUrl(render.image, `framespace-${record.id}.${extensionOf(render.image)}`)}
                    >
                      <span>{t('furnish.result.download')}</span>
                      <span className="fs-res__k">↓</span>
                    </button>
                  )}
                  <button type="button" className="fs-res__link" onClick={() => navigate('/app/capture')}>
                    <span>{t('furnish.result.another')}</span>
                    <span className="fs-res__k">+</span>
                  </button>
                </div>
                <p className="fs-res__sub" style={{ fontSize: 'var(--step--2)' }}>
                  {signedIn ? t('result.actions.accountNote') : t('result.actions.localNote')}
                </p>
                {notices}
              </div>
            </Bezel>
          </Rise>
        </div>

        <div className="fs-res__grid">
          <Rise className="fs-res__section">
            <div className="fs-res__head">
              <Eyebrow>{t('furnish.result.productsEyebrow')}</Eyebrow>
              <h2 className="fs-res__h2">{t('furnish.result.productsTitle')}</h2>
            </div>
            <ul className="fs-res__list">
              {furnish.products.map((p) => {
                const state = orders[p.id]
                return (
                  <li key={p.id} className="fs-res__item">
                    <span className="fs-res__thumb">
                      <img src={p.imageUrl} alt="" loading="lazy" />
                    </span>
                    <div className="fs-res__body">
                      <span className="fs-res__name">
                        <a href={`/catalog/${p.slug}`} onClick={(event) => {
                          event.preventDefault()
                          navigate(`/catalog/${p.slug}`)
                        }}>
                          {p.name}
                        </a>
                      </span>
                      <span className="fs-res__store">
                        {p.store.name} · {p.dimensions.widthCm}×{p.dimensions.depthCm}×{p.dimensions.heightCm} cm
                        {p.inStock ? '' : ` · ${t('furnish.result.toOrder')}`}
                      </span>
                      {p.placement && <span className="fs-res__place">{p.placement}</span>}
                    </div>
                    <div className="fs-res__buy">
                      <span className="fs-res__price">{money.price(p.priceUzs)}</span>
                      <button
                        type="button"
                        className="fs-res__order"
                        data-done={state?.status === 'done'}
                        disabled={state?.status === 'busy' || state?.status === 'done'}
                        onClick={() => void placeOrder([p], p.id)}
                      >
                        {orderLabel(state)}
                      </button>
                    </div>
                    {state?.status === 'error' && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <Notice tone="err" title={t('furnish.result.orderFailed')}>{state.message}</Notice>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </Rise>

          <Rise delay={0.05} className="fs-res__section">
            <Bezel>
              <div className="fs-res__stack">
                <Eyebrow>{t('furnish.result.relightEyebrow')}</Eyebrow>
                <h2 className="fs-res__h2">{t('furnish.result.relightTitle')}</h2>
                <p className="fs-res__sub">{t('furnish.result.relightLead')}</p>
                <LightingControls value={lighting} onChange={setLighting} disabled={relight.status === 'busy'} />
                <ArrowButton
                  onClick={() => guardRelight(() => void runRelight())}
                  disabled={relight.status === 'busy'}
                  aria-busy={relight.status === 'busy'}
                >
                  {relight.status === 'busy'
                    ? t('furnish.result.relighting')
                    : relightAllowed
                      ? t('furnish.result.relight')
                      : t('furnish.result.relightLocked')}
                </ArrowButton>
                <p className="fs-res__sub" style={{ fontSize: 'var(--step--2)' }}>
                  {t('furnish.result.relightNote')}
                </p>
                {relight.status === 'error' && <Notice tone="err" title={t('furnish.result.relightFailed')}>{relight.message}</Notice>}
              </div>
            </Bezel>

            {(furnish.brief.room?.existingFeatures?.length || furnish.brief.room?.lightingNotes) && (
              <div className="fs-res__stack" style={{ marginTop: 'var(--s6)' }}>
                <span className="fs-res__k">{t('furnish.result.roomRead')}</span>
                {furnish.brief.room?.lightingNotes && <p className="fs-res__sub">{furnish.brief.room.lightingNotes}</p>}
                {furnish.brief.room?.existingFeatures?.length ? (
                  <div className="fs-res__tags">
                    {furnish.brief.room.existingFeatures.map((f) => (
                      <span key={f}>{f}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </Rise>
        </div>
      </div>
    </main>
  )
}
