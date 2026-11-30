import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { z } from 'zod'

import { EASE, staggerParent, useMotionSafe } from '@/design/motion'
import { AuthFailure, useSession } from '@/store/session'
import { openUpgrade } from '@/features/paywall'
import { planCopyValues } from '@/pages/landing/plans'
import {
  ArrowCta,
  AuthScene,
  PasswordField,
  errorMotion,
  fieldReveal,
  focusFirstInvalid,
  useAuthDestination,
} from './Login'

/**
 * Sign-up. Shares the editorial split with Login (see `AuthScene` there) so
 * the two pages are one page with a different form in it.
 *
 * Creates a real account through POST /api/auth/signup (see
 * src/store/session.ts). Server errors land on the field they belong to:
 * `email_taken` under the email input, everything else above the form.
 *
 * There is no confirm-password field: on a phone it doubled the typing for
 * the one field people mistype least — the reveal toggle shows what was typed.
 *
 * Two kinds of account: a home (consumer) or a furniture store. The toggle
 * lives in the URL (`?role=business`) so a link from the store pages lands on
 * the store form. `?plan=pro|premium` opens that plan's checkout right after a
 * consumer signs up; a new store goes to /business with the Store plan offer.
 */

type Fields = {
  name: string
  email: string
  password: string
  terms: boolean
}

type Errors = Partial<Record<keyof Fields | 'form', string>>

const ROLE_CSS = `
.fsa-role { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px; border-radius: calc(var(--radius-lg) + 4px); background: var(--bg-sunken); box-shadow: inset 0 0 0 1px var(--hairline); }
.fsa-role__opt { display: grid; gap: 2px; text-align: left; padding: 10px 12px; border: 0; border-radius: var(--radius-lg); background: transparent; color: var(--text-muted); font: inherit; cursor: pointer; transition: background-color var(--d-fast) var(--ease), color var(--d-fast) var(--ease), box-shadow var(--d-fast) var(--ease); }
.fsa-role__opt[aria-checked='true'] { background: var(--bg-raised); color: var(--text-strong); box-shadow: inset 0 0 0 1px var(--hairline), var(--shadow-sm); }
.fsa-role__opt:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.fsa-role__title { font-weight: 600; font-size: var(--step--1); }
.fsa-role__sub { font-size: 12px; line-height: 1.35; color: var(--text-muted); }
`

const EMPTY: Fields = { name: '', email: '', password: '', terms: false }

/** Form order, for moving focus to the first field that needs fixing. */
const FOCUS_ORDER: Array<[keyof Fields, string]> = [
  ['name', 'signup-name'],
  ['email', 'signup-email'],
  ['password', 'signup-password'],
  ['terms', 'signup-terms'],
]

export function Signup() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const destination = useAuthDestination()
  const signUp = useSession((s) => s.signUp)
  const pending = useSession((s) => s.pending)
  const [params, setParams] = useSearchParams()
  const isStore = params.get('role') === 'business'
  const wantedPlan = params.get('plan')
  const planAfter = !isStore && (wantedPlan === 'pro' || wantedPlan === 'premium') ? wantedPlan : null

  function setRole(store: boolean) {
    const next = new URLSearchParams(params)
    if (store) next.set('role', 'business')
    else next.delete('role')
    setParams(next, { replace: true })
  }

  const [values, setValues] = useState<Fields>(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const reduced = useReducedMotion()
  const stagger = useMotionSafe(staggerParent)
  const field = useMotionSafe(fieldReveal)

  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(2, { message: t('app.auth.errors.nameShort') }),
          email: z.email({ message: t('app.auth.errors.emailInvalid') }),
          password: z
            .string()
            .min(8, { message: t('app.auth.errors.passwordShort') })
            .regex(/[0-9]/, { message: t('app.auth.errors.passwordWeak') }),
          terms: z.boolean().refine((v) => v === true, {
            message: t('app.auth.errors.terms'),
          }),
        }),
    [t]
  )

  function collect(next: Fields): Errors {
    const result = schema.safeParse(next)
    if (result.success) return {}
    const out: Errors = {}
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof Fields
      if (key && !out[key]) out[key] = issue.message
    }
    return out
  }

  /**
   * Re-validate everything, but only surface a message for a field the user
   * has already left once.
   */
  function apply(next: Fields, seen: Record<string, boolean>) {
    const found = collect(next)
    const out: Errors = {}
    for (const key of Object.keys(found) as Array<keyof Fields>) {
      if (seen[key]) out[key] = found[key]
    }
    setErrors(out)
  }

  function set<K extends keyof Fields>(key: K, value: Fields[K]) {
    const next = { ...values, [key]: value }
    setValues(next)
    apply(next, touched)
  }

  function blur(key: keyof Fields) {
    const seen = { ...touched, [key]: true }
    setTouched(seen)
    apply(values, seen)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    const found = collect(values)
    setTouched({ name: true, email: true, password: true, terms: true })
    if (Object.keys(found).length) {
      setErrors(found)
      focusFirstInvalid(FOCUS_ORDER, found)
      return
    }
    setErrors({})
    try {
      await signUp({
        name: values.name,
        email: values.email,
        password: values.password,
        accountType: isStore ? 'store' : 'consumer',
      })
      if (isStore) {
        navigate('/business', { replace: true })
        openUpgrade({ reason: 'feature', feature: 'storefront', planId: 'store' })
        return
      }
      navigate(destination, { replace: true })
      if (planAfter) openUpgrade({ reason: 'plan', planId: planAfter })
    } catch (err) {
      const code = err instanceof AuthFailure ? err.code : 'unknown'
      if (code === 'emailTaken') {
        setErrors({ email: t('app.auth.errors.emailTaken') })
        document.getElementById('signup-email')?.focus()
        return
      }
      const detail = err instanceof AuthFailure && code === 'validation' ? err.detail : undefined
      setErrors({ form: detail || t(`app.auth.errors.${code}`) })
    }
  }

  return (
    <AuthScene mode="signup">
      <style href="fs-auth-role" precedence="medium">{ROLE_CSS}</style>
      <motion.form
        className="fsa-stack"
        onSubmit={submit}
        noValidate
        variants={stagger}
        initial="hidden"
        animate="visible"
      >
        <motion.h2 variants={field} style={{ fontSize: 'var(--step-2)' }}>
          {isStore ? t('business.auth.submitStore') : t('app.auth.signup.submit')}
        </motion.h2>

        <motion.div variants={field} className="fsa-role" role="radiogroup" aria-label={t('business.auth.roleLabel')}>
          {([false, true] as const).map((store) => (
            <button
              key={String(store)}
              type="button"
              role="radio"
              aria-checked={isStore === store}
              className="fsa-role__opt"
              disabled={pending}
              onClick={() => setRole(store)}
            >
              <span className="fsa-role__title">{store ? t('business.auth.roleStore') : t('business.auth.roleHome')}</span>
              <span className="fsa-role__sub">{store ? t('business.auth.roleStoreSub') : t('business.auth.roleHomeSub')}</span>
            </button>
          ))}
        </motion.div>
        {planAfter && (
          <motion.p variants={field} className="fsa-note" style={{ margin: 0 }}>
            {t('business.auth.planAfter', { plan: planAfter === 'pro' ? 'Pro' : 'Premium' })}
          </motion.p>
        )}

        <AnimatePresence initial={false}>
          {errors.form && (
            <motion.p
              className="fsa-alert"
              role="alert"
              key="form-error"
              initial={reduced ? false : errorMotion.initial}
              animate={errorMotion.animate}
              exit={reduced ? { opacity: 0 } : errorMotion.exit}
              transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
            >
              <span aria-hidden="true">—</span>
              {errors.form}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.div className="fs-field fsa-field" variants={field} layout="position">
          <label className="fs-field__label" htmlFor="signup-name">
            {isStore ? t('business.auth.storeName') : t('app.auth.fields.name')}
          </label>
          <input
            id="signup-name"
            className="fs-input"
            type="text"
            autoComplete="name"
            readOnly={pending}
            placeholder={isStore ? t('business.auth.storeNamePlaceholder') : t('app.auth.fields.namePlaceholder')}
            value={values.name}
            aria-label={isStore ? t('business.auth.storeName') : t('app.auth.fields.name')}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'signup-name-error' : undefined}
            onChange={(e) => set('name', e.target.value)}
            onBlur={() => blur('name')}
          />
          <AnimatePresence initial={false} mode="popLayout">
            {errors.name && (
              <motion.p
                className="fs-field__error"
                id="signup-name-error"
                role="alert"
                key="error"
                initial={reduced ? false : errorMotion.initial}
                animate={errorMotion.animate}
                exit={reduced ? { opacity: 0 } : errorMotion.exit}
                transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
              >
                {errors.name}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.div className="fs-field fsa-field" variants={field} layout="position">
          <label className="fs-field__label" htmlFor="signup-email">
            {t('app.auth.fields.email')}
          </label>
          <input
            id="signup-email"
            className="fs-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            readOnly={pending}
            placeholder={t('app.auth.fields.emailPlaceholder')}
            value={values.email}
            aria-label={t('app.auth.fields.email')}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'signup-email-error' : undefined}
            onChange={(e) => set('email', e.target.value)}
            onBlur={() => blur('email')}
          />
          <AnimatePresence initial={false} mode="popLayout">
            {errors.email && (
              <motion.p
                className="fs-field__error"
                id="signup-email-error"
                role="alert"
                key="error"
                initial={reduced ? false : errorMotion.initial}
                animate={errorMotion.animate}
                exit={reduced ? { opacity: 0 } : errorMotion.exit}
                transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
              >
                {errors.email}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.div variants={field}>
          <PasswordField
            id="signup-password"
            label={t('app.auth.fields.password')}
            value={values.password}
            onChange={(v) => set('password', v)}
            onBlur={() => blur('password')}
            error={errors.password}
            hint={t('app.auth.hints.password')}
            autoComplete="new-password"
            readOnly={pending}
            placeholder={t('app.auth.fields.passwordPlaceholder')}
          />
        </motion.div>

        <motion.div className="fs-field" variants={field} layout="position">
          <label className="fsa-check" htmlFor="signup-terms">
            <input
              id="signup-terms"
              type="checkbox"
              checked={values.terms}
              disabled={pending}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? 'signup-terms-error' : undefined}
              onChange={(e) => set('terms', e.target.checked)}
              onBlur={() => blur('terms')}
            />
            <span>{t('app.auth.terms')}</span>
          </label>
          {/* Outside the label, so tapping it reads the terms instead of ticking the box. */}
          <Link className="fsa-terms" to="/legal/terms" target="_blank" rel="noopener">
            {t('app.auth.termsLink', { defaultValue: 'Foydalanish shartlarini o‘qish' })}
          </Link>
          <AnimatePresence initial={false} mode="popLayout">
            {errors.terms && (
              <motion.p
                className="fs-field__error"
                id="signup-terms-error"
                role="alert"
                key="error"
                initial={reduced ? false : errorMotion.initial}
                animate={errorMotion.animate}
                exit={reduced ? { opacity: 0 } : errorMotion.exit}
                transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
              >
                {errors.terms}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        {/* The button stays mounted while pending; the skeleton shimmer plays
            inside it (see ArrowCta) so focus and layout never jump. */}
        <motion.div variants={field}>
          <ArrowCta type="submit" busy={pending}>
            {pending ? `${t('app.auth.loading')}…` : isStore ? t('business.auth.submitStore') : t('app.auth.signup.submit')}
          </ArrowCta>
          <span className="fsa-sr" role="status">
            {pending ? t('app.auth.loading') : ''}
          </span>
        </motion.div>

        <motion.div variants={field}>
          <hr className="fs-rule" />
          <p className="fsa-note">{isStore ? t('business.auth.storeNotice', planCopyValues(i18n.language)) : t('business.auth.freeRender')}</p>
          <p className="fsa-note" style={{ marginTop: 'var(--s2)' }}>{t('app.auth.notice')}</p>
        </motion.div>
      </motion.form>
    </AuthScene>
  )
}

export default Signup
