import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { TextReveal } from '@/ui/TextReveal'
import { RevealGroup, RevealItem } from '@/ui/Reveal'
import { Seo } from '@/lib/seo'
import { LANGUAGES } from '@/i18n/config'
import { usePrefs, type Currency, type Theme } from '@/store/prefs'
import { useProjects, useSaved } from '@/store/projects'
import { useSession } from '@/store/session'
import { confirmSignOut, eraseDevice } from '@/store/sync'
import { radioProps, useDateFormat } from '@/features/capture/hooks'
import { UZS_PER_USD, localeTagOf } from '@/features/capture/money'
import { formatMoney } from '@/lib/styles.js'
import { cancelSubscription, openUpgrade, usePlan } from '@/features/paywall'
import { AppNav, AppStyles, ArrowCta, Bezel, Eyebrow, RevealBlur } from './Dashboard'

/**
 * /app/settings — language, currency, theme, account, local data.
 *
 * The first three are NOT duplicated here: they read and write the existing
 * `usePrefs` store, which already owns i18n switching, the <html data-theme>
 * attribute and the theme-color meta tag.
 *
 * The account section reads the server-backed session (/api/auth/me). "Log
 * out" ends the cookie session and — because a signed-in account's projects
 * are kept on the server (src/store/sync.ts) — takes them off this browser.
 * "Erase everything" is about THIS BROWSER only: for a guest it deletes the
 * projects (there is no other copy); for an account it signs out and clears
 * the device, and the account keeps everything. It never deletes from the
 * account.
 */

const CSS = `
.fsg-row {
  display: grid;
  gap: var(--s4);
  padding-block: var(--s6);
  border-top: 1px solid var(--hairline);
  align-items: start;
}
.fsg-rowwrap:first-child .fsg-row { border-top: 0; padding-top: 0; }
@media (min-width: 720px) {
  .fsg-row { grid-template-columns: minmax(0, 18rem) minmax(0, 1fr); gap: var(--s8); align-items: center; }
  .fsg-row__control { justify-self: end; }
}
.fsg-row__label {
  font-family: var(--font-display);
  font-size: var(--step-1);
  color: var(--text-strong);
  line-height: var(--lh-tight);
}
.fsg-row__hint { margin-top: var(--s1); color: var(--text-muted); font-size: var(--step--1); }
.fsg-row__value {
  font-family: var(--font-mono);
  font-size: var(--step--1);
  letter-spacing: 0.06em;
  color: var(--text-strong);
  overflow-wrap: anywhere;
}
.fsg-set { display: flex; gap: var(--s2); flex-wrap: wrap; }
@media (min-width: 720px) { .fsg-set { justify-content: flex-end; } }
.fsg-row__note {
  margin-top: var(--s3);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
@media (min-width: 720px) { .fsg-row__note { text-align: right; } }
.fsg-count {
  font-family: var(--font-display);
  font-size: var(--step-2);
  line-height: 1;
  color: var(--text-strong);
  font-variant-numeric: lining-nums tabular-nums;
}
.fsg-section { margin-top: var(--s12); }
.fsg-danger { color: var(--err); }
.fsg-danger .fsd-cta__orb { background: color-mix(in srgb, var(--err) 14%, transparent); }
`

function Row({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="fsg-row">
      <div>
        <div className="fsg-row__label">{label}</div>
        {hint && <div className="fsg-row__hint">{hint}</div>}
      </div>
      <div className="fsg-row__control">{children}</div>
    </div>
  )
}

/**
 * The account's plan: name, renewal or end date, renders left, and the way to
 * change it — upgrade (free), change or cancel (paid), resume (cancelled).
 * Cancelling keeps the plan until the end of the paid period (billing.js).
 */
function PlanCard() {
  const { t } = useTranslation()
  const format = useDateFormat()
  const { planId, plan, status, renewsAt, usage, rendersLeft } = usePlan()
  const credits = useSession((s) => s.credits)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const paid = plan.priceUsd > 0
  const date = renewsAt ? format(renewsAt) : ''
  const lifetime = (usage?.per ?? plan.renders.per) === 'lifetime'

  async function cancel() {
    setBusy(true)
    const result = await cancelSubscription()
    setBusy(false)
    setConfirming(false)
    setNote(
      result.ok
        ? { tone: 'ok', text: t('paywall.settings.canceled', { date: result.accessUntil ? format(result.accessUntil) : date }) }
        : { tone: 'err', text: t('paywall.settings.cancelFailed') }
    )
  }

  const statusLine = !paid
    ? t('paywall.settings.freeHint')
    : status === 'canceled'
      ? t('paywall.settings.endsOn', { date })
      : status === 'past_due'
        ? t('paywall.settings.pastDue')
        : date
          ? t('paywall.settings.renews', { date })
          : ''

  return (
    <>
      <Row label={t('paywall.settings.plan')} hint={statusLine}>
        <span className="fsd-badge">
          <span
            className="fsd-badge__dot"
            style={{ background: paid ? (status === 'active' ? 'var(--ok)' : 'var(--warn)') : 'var(--text-faint)' }}
            aria-hidden="true"
          />
          {t(`paywall.plans.${planId}.name`)}
        </span>
      </Row>
      <div className="fsg-rowwrap">
        <Row
          label={t('paywall.settings.renders')}
          hint={lifetime ? t('paywall.meter.ofLifetime') : t('paywall.meter.ofMonth', { total: credits.total })}
        >
          <span className="fsg-count">
            {rendersLeft}
            <span style={{ color: 'var(--text-muted)', fontSize: 'var(--step-0)' }}> / {credits.total}</span>
          </span>
        </Row>
      </div>
      <div className="fsg-rowwrap">
        <div className="fsg-row" style={{ gridTemplateColumns: '1fr' }}>
          <div style={{ display: 'flex', gap: 'var(--s3)', flexWrap: 'wrap', alignItems: 'center' }}>
            {!paid && <ArrowCta to="/app/upgrade">{t('paywall.settings.upgrade')}</ArrowCta>}
            {paid && status === 'canceled' && (
              <ArrowCta onClick={() => openUpgrade({ reason: 'plan', planId })}>{t('paywall.settings.resume')}</ArrowCta>
            )}
            {paid && (
              <ArrowCta variant="quiet" to="/app/upgrade">
                {t('paywall.settings.change')}
              </ArrowCta>
            )}
            {paid && status !== 'canceled' && !confirming && (
              <button type="button" className="fs-chip" onClick={() => setConfirming(true)}>
                {t('paywall.settings.cancel')}
              </button>
            )}
          </div>
          {confirming && (
            <div style={{ display: 'flex', gap: 'var(--s3)', alignItems: 'center', flexWrap: 'wrap' }}>
              <span role="alert" style={{ fontSize: 'var(--step--1)', color: 'var(--text-strong)' }}>
                {t('paywall.settings.cancelConfirm', { date })}
              </span>
              <ArrowCta variant="quiet" className="fsg-danger" onClick={() => void cancel()}>
                {busy ? '…' : t('paywall.settings.cancelYes')}
              </ArrowCta>
              <button type="button" className="fs-chip" onClick={() => setConfirming(false)}>
                {t('paywall.settings.keep')}
              </button>
            </div>
          )}
          {note && (
            <p role="status" style={{ fontSize: 'var(--step--1)', color: note.tone === 'ok' ? 'var(--ok)' : 'var(--err)' }}>
              {note.text}
            </p>
          )}
        </div>
      </div>
    </>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  name,
}: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  name: string
}) {
  return (
    <div className="fsg-set" role="radiogroup" aria-label={name}>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          className="fs-chip"
          data-selected={option.value === value}
          {...radioProps(
            options.map((o) => o.value),
            value,
            index,
            onChange
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Settings() {
  const { t } = useTranslation()
  const format = useDateFormat()

  const lang = usePrefs((s) => s.lang)
  const setLang = usePrefs((s) => s.setLang)
  const currency = usePrefs((s) => s.currency)
  const setCurrency = usePrefs((s) => s.setCurrency)
  const theme = usePrefs((s) => s.theme)
  const setTheme = usePrefs((s) => s.setTheme)

  const user = useSession((s) => s.user)
  const logOut = useSession((s) => s.logOut)
  const forgetEverything = useSession((s) => s.forgetEverything)

  const projects = useProjects((s) => s.projects)
  const hydrate = useProjects((s) => s.hydrate)
  const savedItems = useSaved((s) => s.items)

  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  async function eraseEverything() {
    setConfirming(false)
    // Signed in: this uploads anything still pending, ends the session and
    // resets the local counters. (Going through `remove()` per project — as
    // this used to — would now delete them from the account as well.)
    await forgetEverything()
    // Projects, capture slices, half-finished captures, builder plans and the
    // shortlist: everything this browser holds.
    eraseDevice()
  }

  return (
    <>
      <AppStyles />
      <style href="fs-app-settings" precedence="medium">
        {CSS}
      </style>
      <Seo
        title={`${t('app.settings.eyebrow')} — ${t('brand.name')}`}
        description={t('app.settings.lead')}
        path="/app/settings"
      />

      <section className="fsd-page">
        <div className="fs-container" style={{ maxWidth: '58rem' }}>
          <AppNav />
          <RevealBlur>
            <Eyebrow>{t('app.settings.eyebrow')}</Eyebrow>
            <TextReveal
              as="h1"
              text={t('app.settings.title')}
              delay={0.06}
              duration={0.6}
              stagger={0.035}
              className="fs-display"
              style={{ marginTop: 'var(--s6)', maxWidth: '12ch', fontSize: 'var(--step-4)' }}
            />
            <p className="fs-lead" style={{ marginTop: 'var(--s6)', maxWidth: '44ch' }}>
              {t('app.settings.lead')}
            </p>
          </RevealBlur>

          {/* ---- appearance --------------------------------------- */}
          <RevealBlur delay={0.04}>
            <div className="fsg-section" style={{ marginTop: 'var(--s16)' }}>
              <span className="fs-label" style={{ marginBottom: 'var(--s5)', display: 'block' }}>
                {t('app.settings.sections.appearance')}
              </span>
              <Bezel>
                <RevealGroup>
                  <RevealItem className="fsg-rowwrap">
                    <Row label={t('app.settings.rows.language')} hint={t('app.settings.rows.languageHint')}>
                      <Segmented
                        name={t('app.settings.rows.language')}
                        value={lang}
                        onChange={setLang}
                        options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
                      />
                    </Row>
                  </RevealItem>

                  <RevealItem className="fsg-rowwrap">
                    <Row label={t('app.settings.rows.currency')} hint={t('app.settings.rows.currencyHint')}>
                      <Segmented<Currency>
                        name={t('app.settings.rows.currency')}
                        value={currency}
                        onChange={setCurrency}
                        options={[
                          { value: 'UZS', label: t('app.settings.rows.currencyUzs') },
                          { value: 'USD', label: t('app.settings.rows.currencyUsd') },
                        ]}
                      />
                      <p className="fsg-row__note">
                        {t('app.settings.rows.currencyRate', {
                          rate: formatMoney(UZS_PER_USD, 'UZS', localeTagOf(lang)),
                        })}
                      </p>
                    </Row>
                  </RevealItem>

                  <RevealItem className="fsg-rowwrap">
                    <Row label={t('app.settings.rows.theme')} hint={t('app.settings.rows.themeHint')}>
                      <Segmented<Theme>
                        name={t('app.settings.rows.theme')}
                        value={theme}
                        onChange={setTheme}
                        options={[
                          { value: 'light', label: t('common.themeLight') },
                          { value: 'dark', label: t('common.themeDark') },
                        ]}
                      />
                    </Row>
                  </RevealItem>
                </RevealGroup>
              </Bezel>
            </div>
          </RevealBlur>

          {/* ---- account ------------------------------------------ */}
          <RevealBlur delay={0.04}>
            <div className="fsg-section">
              <span className="fs-label" style={{ marginBottom: 'var(--s5)', display: 'block' }}>
                {t('app.settings.sections.account')}
              </span>
              <Bezel>
                {user ? (
                  <RevealGroup>
                    <RevealItem className="fsg-rowwrap">
                      <Row label={t('app.settings.rows.name')}>
                        <span className="fsg-row__value">{user.name}</span>
                      </Row>
                    </RevealItem>
                    <RevealItem className="fsg-rowwrap">
                      <Row label={t('app.settings.rows.email')}>
                        <span className="fsg-row__value">{user.email}</span>
                      </Row>
                    </RevealItem>
                    <RevealItem className="fsg-rowwrap">
                      <PlanCard />
                    </RevealItem>
                    <RevealItem className="fsg-rowwrap">
                      <Row label={t('app.settings.rows.member')}>
                        <span className="fsg-row__value">{format(user.createdAt)}</span>
                      </Row>
                    </RevealItem>
                    <RevealItem className="fsg-rowwrap">
                      <Row label={t('app.settings.logout')}>
                        <ArrowCta
                          variant="quiet"
                          onClick={async () => {
                            if (await confirmSignOut((count) => t('app.settings.logoutUnsynced', { count }))) await logOut()
                          }}
                        >
                          {t('app.settings.logout')}
                        </ArrowCta>
                      </Row>
                    </RevealItem>
                  </RevealGroup>
                ) : (
                  <>
                    <h2 style={{ fontSize: 'var(--step-2)' }}>{t('app.settings.guest.title')}</h2>
                    <p
                      style={{
                        marginTop: 'var(--s4)',
                        color: 'var(--text-muted)',
                        maxWidth: '44ch',
                      }}
                    >
                      {t('app.settings.guest.body')}
                    </p>
                    <div
                      style={{
                        marginTop: 'var(--s6)',
                        display: 'flex',
                        gap: 'var(--s4)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <ArrowCta to="/signup">{t('nav.signup')}</ArrowCta>
                      <ArrowCta variant="quiet" to="/login">
                        {t('nav.login')}
                      </ArrowCta>
                    </div>
                  </>
                )}

                <hr className="fs-rule" style={{ marginTop: 'var(--s6)' }} />
                <p
                  style={{
                    marginTop: 'var(--s5)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    lineHeight: 1.7,
                    letterSpacing: '0.06em',
                    color: 'var(--text-muted)',
                  }}
                >
                  {t('app.auth.notice')}
                </p>
              </Bezel>
            </div>
          </RevealBlur>

          {/* ---- local data --------------------------------------- */}
          <RevealBlur delay={0.04}>
            <div className="fsg-section">
              <span className="fs-label" style={{ marginBottom: 'var(--s5)', display: 'block' }}>
                {t('app.settings.sections.data')}
              </span>
              <Bezel tone="sunken">
                <RevealGroup>
                  <RevealItem className="fsg-rowwrap">
                    <Row
                      label={
                        user
                          ? t('app.settings.data.projectsAccount', { count: projects.length })
                          : t('app.settings.data.projects', { count: projects.length })
                      }
                    >
                      <span className="fsg-count">{projects.length}</span>
                    </Row>
                  </RevealItem>
                  <RevealItem className="fsg-rowwrap">
                    <Row label={t('app.settings.data.saved', { count: savedItems.length })}>
                      <span className="fsg-count">{savedItems.length}</span>
                    </Row>
                  </RevealItem>
                  <RevealItem className="fsg-rowwrap">
                    <Row
                      label={t('app.settings.data.forget')}
                      hint={user ? t('app.settings.data.forgetHintAccount') : t('app.settings.data.forgetHint')}
                    >
                      {confirming ? (
                        <div style={{ display: 'flex', gap: 'var(--s3)', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span role="alert" style={{ fontSize: 'var(--step--1)', color: 'var(--err)' }}>
                            {t('app.settings.data.confirm')}
                          </span>
                          <ArrowCta variant="quiet" className="fsg-danger" onClick={() => void eraseEverything()}>
                            {t('app.settings.data.forget')}
                          </ArrowCta>
                          <button
                            type="button"
                            className="fs-chip"
                            onClick={() => setConfirming(false)}
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      ) : (
                        <ArrowCta variant="quiet" className="fsg-danger" onClick={() => setConfirming(true)}>
                          {t('app.settings.data.forget')}
                        </ArrowCta>
                      )}
                    </Row>
                  </RevealItem>
                </RevealGroup>
              </Bezel>
            </div>
          </RevealBlur>
        </div>
      </section>
    </>
  )
}

export default Settings
