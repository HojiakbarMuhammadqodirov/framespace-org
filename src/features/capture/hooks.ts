/**
 * Small hooks the /app pages share: an elapsed-time counter for the honest
 * waiting screen, date formatting, and the keyboard model of a radio group.
 */
import { useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

/* ------------------------------------------------------------- elapsed */

/** Seconds since `active` became true. The waiting screen counts honestly. */
export function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!active) {
      setSeconds(0)
      return undefined
    }
    const started = Date.now()
    const id = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    return () => window.clearInterval(id)
  }, [active])
  return seconds
}

/* ---------------------------------------------------------------- dates */

/** Locale-aware short date. Uzbek asks for the Latin script explicitly. */
export function useDateFormat() {
  const { i18n } = useTranslation()
  return useMemo(() => {
    const tag = i18n.language === 'uz' ? 'uz-Latn-UZ' : i18n.language
    return (iso: string) => {
      try {
        return new Intl.DateTimeFormat(tag, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }).format(new Date(iso))
      } catch {
        return iso.slice(0, 10)
      }
    }
  }, [i18n.language])
}

/* ---------------------------------------------------------- radio group */

/**
 * The WAI-ARIA radio group keyboard model: one tab stop (the checked option),
 * arrows move *and* select, Home/End jump to the ends. Spread the returned
 * props onto each `role="radio"` button.
 */
export function radioProps<T>(
  options: readonly T[],
  value: T,
  index: number,
  onChange: (next: T) => void
) {
  const checked = options[index] === value
  const hasChecked = options.includes(value)
  return {
    role: 'radio' as const,
    'aria-checked': checked,
    tabIndex: checked || (!hasChecked && index === 0) ? 0 : -1,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const last = options.length - 1
      let next = -1
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = last
      if (next < 0) return
      event.preventDefault()
      onChange(options[next])
      const group = event.currentTarget.parentElement
      const target = group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]
      target?.focus()
    },
  }
}
