import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { useMoney } from '@/features/catalog/money'
import { BusinessShell, EmptyState, Metric, Panel, formatDate, formatPercent, useSegScroll } from '@/features/business/chrome'
import { bizApi, useFetch, type AnalyticsDay } from '@/features/business/api'
import { errorText } from '@/features/business/ui'

/**
 * `/business/analytics` — counters recorded by `POST /api/events`: a view
 * when a product page opens, a placement when a visitor puts the piece into
 * their own room, an order when one is placed. Read from
 * `/api/business/analytics`.
 */

const CSS = `
.an-kpis { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); margin-bottom: var(--s6); }
.an-chart { display: grid; gap: var(--s3); }
.an-bars { display: flex; align-items: flex-end; gap: 2px; height: 180px; padding-top: var(--s2); }
.an-bar { position: relative; flex: 1 1 0; min-width: 2px; height: 100%; display: flex; align-items: flex-end; }
.an-bar__views, .an-bar__place { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 3px 3px 0 0; transform-origin: bottom center; }
.an-bar__views { background: color-mix(in srgb, var(--clay-300) 45%, transparent); }
.an-bar__place { background: var(--accent); left: 22%; right: 22%; }
.an-axis { display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 10px; color: var(--text-faint); }
.an-legend { display: flex; gap: var(--s5); font-size: var(--step--1); color: var(--text-muted); }
.an-legend span { display: inline-flex; align-items: center; gap: 6px; }
.an-legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.an-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
`

function Bars({ series, label }: { series: AnalyticsDay[]; label: string }) {
  const { i18n } = useTranslation()
  const max = Math.max(1, ...series.map((d) => d.views))
  return (
    <div className="an-chart">
      <div className="an-bars" role="img" aria-label={label}>
        {series.map((d) => (
          <div className="an-bar" key={d.date} title={`${d.date}: ${d.views} / ${d.placements}`}>
            <span className="an-bar__views" style={{ height: '100%', transform: `scaleY(${d.views / max})` }} />
            <span className="an-bar__place" style={{ height: '100%', transform: `scaleY(${d.placements / max})` }} />
          </div>
        ))}
      </div>
      <div className="an-axis">
        <span>{series[0] ? formatDate(series[0].date, i18n.language) : ''}</span>
        <span>{series.length ? formatDate(series[series.length - 1].date, i18n.language) : ''}</span>
      </div>
    </div>
  )
}

export function Analytics() {
  const { t, i18n } = useTranslation()
  const money = useMoney()
  const [days, setDays] = useState(30)
  const seg = useSegScroll(days)
  const { data, error, loading } = useFetch(() => bizApi.analytics(days), [days])

  const totals = data?.totals
  const rate = totals && totals.views ? totals.placements / totals.views : 0
  const empty = totals && totals.views + totals.placements + totals.orders === 0
  const series = useMemo(() => data?.series ?? [], [data])

  return (
    <BusinessShell
      title={t('business.analytics.title')}
      lead={t('business.analytics.lead')}
      actions={
        <div ref={seg} className="biz-seg" role="group" aria-label={t('business.analytics.range')}>
          {[7, 30, 90].map((n) => (
            <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
              {t('business.analytics.days', { count: n })}
            </button>
          ))}
        </div>
      }
    >
      <Seo title={`${t('business.analytics.title')} — ${t('brand.name')}`} description={t('business.analytics.lead')} path="/business/analytics" noindex />
      <style href="fs-biz-analytics" precedence="medium">
        {CSS}
      </style>

      {error ? (
        <EmptyState title={errorText(t, error)} />
      ) : (
        <>
          <div className="an-kpis">
            <Metric primary label={t('business.metrics.placements')} value={totals ? money.plain(totals.placements) : '–'} trend={series.length ? series.map((d) => d.placements) : undefined} />
            <Metric label={t('business.metrics.views')} value={totals ? money.plain(totals.views) : '–'} trend={series.length ? series.map((d) => d.views) : undefined} />
            <Metric label={t('business.metrics.orders')} value={totals ? money.plain(totals.orders) : '–'} trend={series.length ? series.map((d) => d.orders) : undefined} />
            <Metric label={t('business.metrics.placementRate')} value={totals ? formatPercent(rate, i18n.language) : '–'} note={t('business.analytics.rateNote')} />
          </div>

          <Panel
            title={t('business.analytics.daily')}
            aside={
              <span className="an-legend">
                <span>
                  <i style={{ background: 'color-mix(in srgb, var(--clay-300) 45%, transparent)' }} />
                  {t('business.metrics.views')}
                </span>
                <span>
                  <i style={{ background: 'var(--accent)' }} />
                  {t('business.metrics.placements')}
                </span>
              </span>
            }
          >
            {loading && !data ? (
              <span className="biz-spin" aria-hidden="true" />
            ) : empty ? (
              <EmptyState title={t('business.analytics.emptyTitle')} body={t('business.analytics.emptyBody')} />
            ) : (
              <Bars series={series} label={t('business.analytics.chartLabel', { count: days })} />
            )}
          </Panel>

          <div style={{ marginTop: 'var(--s6)' }}>
            <Panel title={t('business.analytics.byProduct')} flush>
              {data && data.products.length === 0 ? (
                <EmptyState title={t('business.analytics.noProducts')} />
              ) : (
                <div className="biz-table__scroll">
                  <table className="biz-table biz-table--stack">
                    <thead>
                      <tr>
                        <th scope="col">{t('business.products.cols.piece')}</th>
                        <th scope="col">{t('business.metrics.views')}</th>
                        <th scope="col">{t('business.metrics.placements')}</th>
                        <th scope="col">{t('business.metrics.orders')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.products ?? []).map((p) => (
                        <tr key={p.id}>
                          <td data-label={t('business.products.cols.piece')}>
                            <Link className="biz-table__name" to={`/business/products?edit=${p.id}`}>
                              {p.name}
                            </Link>
                          </td>
                          <td data-label={t('business.metrics.views')}>
                            <span className="an-num">{money.plain(p.views)}</span>
                          </td>
                          <td data-label={t('business.metrics.placements')}>
                            <span className="an-num">{money.plain(p.placements)}</span>
                          </td>
                          <td data-label={t('business.metrics.orders')}>
                            <span className="an-num">{money.plain(p.orders)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
          <p className="biz-hint" style={{ marginTop: 'var(--s4)' }}>
            {t('business.analytics.allTime')}
          </p>
        </>
      )}
    </BusinessShell>
  )
}

export default Analytics
