import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { useMoney } from '@/features/catalog/money'
import { BusinessShell, EmptyState, Icon, Metric, Note, Panel, formatDate, formatPercent, useSegScroll } from '@/features/business/chrome'
import { bizApi, currentPeriod, useFetch } from '@/features/business/api'
import { errorText } from '@/features/business/ui'

/**
 * `/business/orders-leads` — every order placed with this store through
 * FrameSpace (`/api/business/orders`), with the commission each one carries,
 * and what is owed for the chosen month (`/api/business/commission`).
 */

const CSS = `
.ld-kpis { display: grid; gap: var(--s4); grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); margin-bottom: var(--s6); }
.ld-items { display: grid; gap: 2px; }
.ld-num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.ld-contact { display: grid; gap: 2px; }
.ld-contact a { color: var(--text-strong); text-decoration: none; display: inline-flex; gap: 6px; align-items: center; }
.ld-contact a:hover { text-decoration: underline; text-underline-offset: 3px; }
.ld-note { max-width: 36ch; color: var(--text-muted); font-size: var(--step--1); }
`

function monthsBack(n: number): string {
  const d = new Date()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() - n)
  return d.toISOString().slice(0, 7)
}

type Range = 'this' | 'last' | 'all'

export function Leads() {
  const { t, i18n } = useTranslation()
  const money = useMoney()
  const [range, setRange] = useState<Range>('this')
  const seg = useSegScroll(range)
  const period = range === 'this' ? currentPeriod() : range === 'last' ? monthsBack(1) : undefined
  const billPeriod = period ?? currentPeriod()

  const orders = useFetch(() => bizApi.orders(period), [period])
  const commission = useFetch(() => bizApi.commission(billPeriod), [billPeriod])
  const list = orders.data?.orders ?? []
  const totals = orders.data?.totals
  const c = commission.data

  const monthName = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${billPeriod}-01T00:00:00Z`))
    } catch {
      return billPeriod
    }
  }, [billPeriod, i18n.language])

  return (
    <BusinessShell title={t('business.orders.title')} lead={t('business.orders.lead')}>
      <Seo title={`${t('business.orders.title')} — ${t('brand.name')}`} description={t('business.orders.lead')} path="/business/orders-leads" noindex />
      <style href="fs-biz-leads" precedence="medium">
        {CSS}
      </style>

      <div className="ld-kpis">
        <Metric primary label={t('business.orders.kpis.orders')} value={totals ? money.plain(totals.orders) : '–'} note={range === 'all' ? t('business.orders.allTime') : monthName} />
        <Metric label={t('business.orders.kpis.gross')} value={totals ? money.compact(totals.grossUzs) : '–'} />
        <Metric
          label={t('business.orders.kpis.commission', { month: monthName })}
          value={c ? money.compact(c.commissionUzs) : '–'}
          note={c ? `${formatPercent(c.commissionRate, i18n.language, 0)} · ${t(`business.commission.status.${c.status}`)}` : undefined}
        />
      </div>

      <Panel flush>
        <div className="biz-bar">
          <div ref={seg} className="biz-seg" role="group" aria-label={t('business.orders.range')}>
            {(['this', 'last', 'all'] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {t(`business.orders.ranges.${r}`)}
              </button>
            ))}
          </div>
          <span className="biz-bar__spacer" />
          <button type="button" className="biz-btn biz-btn--ghost" onClick={() => void orders.reload()}>
            {t('business.orders.refresh')}
          </button>
        </div>

        {orders.error ? (
          <EmptyState title={errorText(t, orders.error)} />
        ) : orders.loading && !orders.data ? (
          <div style={{ padding: 'var(--s10)', display: 'grid', placeItems: 'center' }}>
            <span className="biz-spin" aria-hidden="true" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState title={t('business.orders.emptyTitle')} body={t('business.orders.emptyBody')} />
        ) : (
          <div className="biz-table__scroll">
            <table className="biz-table biz-table--stack">
              <thead>
                <tr>
                  <th scope="col">{t('business.orders.cols.date')}</th>
                  <th scope="col">{t('business.orders.cols.customer')}</th>
                  <th scope="col">{t('business.orders.cols.items')}</th>
                  <th scope="col">{t('business.orders.cols.total')}</th>
                  <th scope="col">{t('business.orders.cols.commission')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((o) => (
                  <tr key={o.id}>
                    <td data-label={t('business.orders.cols.date')}>
                      <span className="ld-num">{formatDate(o.createdAt, i18n.language, true)}</span>
                      <span className="biz-table__sub" style={{ display: 'block' }}>
                        {t(`business.orders.status.${o.status}`, { defaultValue: o.status })}
                      </span>
                    </td>
                    <td data-label={t('business.orders.cols.customer')}>
                      <span className="ld-contact">
                        <span className="biz-table__name">{o.customer.name || '—'}</span>
                        {o.customer.phone && (
                          <a href={`tel:${o.customer.phone.replace(/[^\d+]/g, '')}`}>
                            <Icon name="phone" size={13} />
                            {o.customer.phone}
                          </a>
                        )}
                        {o.customer.email && <a href={`mailto:${o.customer.email}`}>{o.customer.email}</a>}
                        {o.note && <span className="ld-note">{o.note}</span>}
                      </span>
                    </td>
                    <td data-label={t('business.orders.cols.items')}>
                      <span className="ld-items">
                        {o.items.map((it) => (
                          <span key={`${o.id}-${it.productId}`}>
                            {it.name || it.productId} <span className="biz-table__sub">× {it.qty}</span>
                          </span>
                        ))}
                      </span>
                    </td>
                    <td data-label={t('business.orders.cols.total')}>
                      <span className="ld-num">{money.price(o.subtotalUzs)}</span>
                    </td>
                    <td data-label={t('business.orders.cols.commission')}>
                      <span className="ld-num">{money.price(o.commissionUzs)}</span>
                      <span className="biz-table__sub" style={{ display: 'block' }}>
                        {formatPercent(o.commissionRate, i18n.language, 0)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div style={{ marginTop: 'var(--s6)' }}>
        <Note>{t('business.commission.note')}</Note>
      </div>
    </BusinessShell>
  )
}

export default Leads
