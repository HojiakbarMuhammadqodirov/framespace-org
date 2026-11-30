import { useMemo } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { useMoney } from '@/features/catalog/money'
import { BusinessShell, EmptyState, Icon, Metric, Note, Panel, formatPercent, relativeTime } from '@/features/business/chrome'
import { bizApi, currentPeriod, useBiz, useFetch } from '@/features/business/api'
import { ListingBadge, ModelBadge } from '@/features/business/ui'
import { formatUsd } from '@/features/paywall'

/**
 * `/business` — the store at a glance, all live: this month's orders and the
 * commission they carry, the last 30 days of views and placements, and the
 * listings that still need something before they sell.
 */

const CSS = `
.ov-kpis { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
.ov-grid { display: grid; gap: var(--s6); margin-top: var(--s6); }
@media (min-width: 960px) { .ov-grid { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); } }
.ov-rows { display: grid; }
.ov-row { display: flex; align-items: center; justify-content: space-between; gap: var(--s4); padding: var(--s3) 0; border-top: 1px solid var(--hairline); min-width: 0; }
.ov-row:first-child { border-top: 0; }
.ov-row__main { display: grid; gap: 2px; min-width: 0; }
.ov-row__title { color: var(--text-strong); font-weight: 600; text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ov-row__sub { font-size: var(--step--1); color: var(--text-muted); }
.ov-money { font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-strong); white-space: nowrap; }
.ov-bill { display: grid; gap: var(--s3); }
.ov-bill__line { display: flex; justify-content: space-between; gap: var(--s4); font-size: var(--step--1); color: var(--text-muted); }
.ov-bill__line b { font-family: var(--font-mono); font-weight: 500; color: var(--text-strong); font-variant-numeric: tabular-nums; }
.ov-bill__total { padding-top: var(--s3); border-top: 1px solid var(--hairline); font-size: var(--step-0); color: var(--text-strong); }
.ov-actions { display: flex; flex-wrap: wrap; gap: var(--s2); }
`

export function Overview() {
  const { t, i18n } = useTranslation()
  const money = useMoney()
  const { profile: answer, products } = useBiz()
  const period = currentPeriod()

  const orders = useFetch(() => bizApi.orders(period), [period])
  const commission = useFetch(() => bizApi.commission(period), [period])
  const analytics = useFetch(() => bizApi.analytics(30), [])

  const published = products?.filter((p) => p.status === 'published').length ?? 0
  const attention = useMemo(
    () =>
      (products ?? [])
        .filter((p) => p.status !== 'archived' && (!p.images.length || p.modelStatus !== 'ready' || p.status === 'draft'))
        .slice(0, 5),
    [products],
  )
  const series = analytics.data?.series ?? []
  const totals = analytics.data?.totals
  const placementRate = totals && totals.views ? totals.placements / totals.views : 0
  const c = commission.data

  return (
    <BusinessShell
      title={t('business.overview.greeting', { name: answer?.profile.name ?? '' })}
      lead={t('business.overview.lead')}
      actions={
        <div className="ov-actions">
          <Link className="biz-btn biz-btn--primary" to="/business/products#new">
            <Icon name="plus" size={16} />
            {t('business.products.add')}
          </Link>
          {answer && (
            <Link className="biz-btn" to={`/store/${answer.profile.slug}`}>
              {t('business.overview.viewStore')}
              <Icon name="external" size={14} />
            </Link>
          )}
        </div>
      }
    >
      <Seo title={`${t('business.overview.title')} — ${t('brand.name')}`} description={t('business.meta.description')} path="/business" noindex />
      <style href="fs-biz-overview" precedence="medium">
        {CSS}
      </style>

      <div className="ov-kpis">
        <Metric
          primary
          label={t('business.metrics.placements')}
          value={totals ? money.plain(totals.placements) : '–'}
          note={t('business.overview.last30')}
          trend={series.length ? series.map((d) => d.placements) : undefined}
        />
        <Metric
          label={t('business.metrics.views')}
          value={totals ? money.plain(totals.views) : '–'}
          note={totals ? t('business.overview.placementRate', { rate: formatPercent(placementRate, i18n.language) }) : undefined}
          trend={series.length ? series.map((d) => d.views) : undefined}
        />
        <Metric label={t('business.metrics.ordersMonth')} value={c ? money.plain(c.orders) : '–'} note={c ? money.compact(c.grossUzs) : undefined} />
        <Metric label={t('business.metrics.published')} value={products ? `${published} / ${products.length}` : '–'} />
      </div>

      <div className="ov-grid">
        <Panel
          title={t('business.overview.recentOrders')}
          aside={
            <Link className="biz-btn biz-btn--ghost" to="/business/orders-leads">
              {t('business.overview.allOrders')}
            </Link>
          }
        >
          {orders.data && orders.data.orders.length === 0 ? (
            <EmptyState title={t('business.orders.emptyTitle')} body={t('business.orders.emptyBody')} />
          ) : (
            <div className="ov-rows">
              {(orders.data?.orders ?? []).slice(0, 5).map((o) => (
                <div className="ov-row" key={o.id}>
                  <div className="ov-row__main">
                    <span className="ov-row__title">{o.customer.name || o.customer.email}</span>
                    <span className="ov-row__sub">
                      {o.items.map((it) => it.name || it.productId).join(', ')} · {relativeTime(o.createdAt, i18n.language)}
                    </span>
                  </div>
                  <span className="ov-money">{money.price(o.subtotalUzs)}</span>
                </div>
              ))}
              {orders.loading && !orders.data && <span className="biz-spin" aria-hidden="true" />}
            </div>
          )}
        </Panel>

        <Panel title={t('business.commission.title')} sub={t('business.commission.sub', { period })}>
          {c ? (
            <div className="ov-bill">
              <div className="ov-bill__line">
                <span>{t('business.commission.gross', { count: c.orders })}</span>
                <b>{money.price(c.grossUzs)}</b>
              </div>
              <div className="ov-bill__line">
                <span>{t('business.commission.rate', { rate: formatPercent(c.commissionRate, i18n.language, 0) })}</span>
                <b>{money.price(c.commissionUzs)}</b>
              </div>
              <div className="ov-bill__line">
                <span>{t('business.commission.subscription')}</span>
                <b>{`${formatUsd(c.subscription.priceUsd, i18n.language)} ${t('business.commission.perMonth')}`}</b>
              </div>
              <div className="ov-bill__line ov-bill__total">
                <span>{t(`business.commission.status.${c.status}`)}</span>
                <b>{money.price(c.commissionUzs)}</b>
              </div>
              <Note>{t('business.commission.note')}</Note>
            </div>
          ) : (
            <span className="biz-spin" aria-hidden="true" />
          )}
        </Panel>

        <Panel title={t('business.overview.attention')} sub={t('business.overview.attentionSub')}>
          {products && attention.length === 0 ? (
            <EmptyState
              title={products.length ? t('business.overview.allGood') : t('business.products.emptyTitle')}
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
            <div className="ov-rows">
              {attention.map((p) => (
                <div className="ov-row" key={p.id}>
                  <div className="ov-row__main">
                    <Link className="ov-row__title" to={`/business/products?edit=${p.id}`}>
                      {p.name}
                    </Link>
                    <span className="ov-row__sub">
                      {!p.images.length ? t('business.overview.needsPhotos') : p.modelStatus !== 'ready' ? t('business.overview.needsModel') : t('business.overview.needsPublish')}
                    </span>
                  </div>
                  <span style={{ display: 'flex', gap: 'var(--s2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <ListingBadge status={p.status} t={t} />
                    <ModelBadge product={p} t={t} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title={t('business.overview.models')} sub={answer?.imageTo3d.demo ? t('business.model.demoNote') : undefined}>
          {answer ? (
            <div className="ov-bill">
              <div className="ov-bill__line">
                <span>{t('business.overview.quota.used', { used: answer.models3d.used, total: answer.models3d.total })}</span>
                <b>{answer.models3d.remaining}</b>
              </div>
              <div className="biz-meter" role="meter" aria-valuemin={0} aria-valuemax={answer.models3d.total} aria-valuenow={answer.models3d.used} aria-label={t('business.overview.quota.title')}>
                <span style={{ transform: `scaleX(${answer.models3d.total ? Math.min(1, answer.models3d.used / answer.models3d.total) : 0})` }} />
              </div>
              <p className="ov-row__sub" style={{ margin: 0 }}>
                {t('business.overview.quota.resets')}
              </p>
            </div>
          ) : (
            <span className="biz-spin" aria-hidden="true" />
          )}
        </Panel>
      </div>
    </BusinessShell>
  )
}

export default Overview
