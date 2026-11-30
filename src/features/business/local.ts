import { useCallback, useEffect, useState } from 'react'

/**
 * Per-browser conveniences for the dashboard (a remembered view, a dismissed
 * hint). Store data itself always lives on the server. Every read and write is
 * wrapped: private mode or blocked storage means "not remembered", never a crash.
 */

const NS = 'framespace.business.'

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(NS + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function writeLocal(key: string, value: unknown): boolean {
  try {
    if (value === undefined || value === null) window.localStorage.removeItem(NS + key)
    else window.localStorage.setItem(NS + key, JSON.stringify(value))
    window.dispatchEvent(new CustomEvent('fs-biz-local', { detail: key }))
    return true
  } catch {
    return false
  }
}

/** `useState` mirrored into localStorage, synced across components and tabs. */
export function useLocal<T>(key: string, fallback: T): [T, (next: T) => boolean] {
  const [value, setValue] = useState<T>(() => readLocal(key, fallback))

  useEffect(() => {
    const sync = (event: Event) => {
      const changed =
        event instanceof StorageEvent ? event.key === NS + key : (event as CustomEvent).detail === key
      if (changed) setValue(readLocal(key, fallback))
    }
    window.addEventListener('storage', sync)
    window.addEventListener('fs-biz-local', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('fs-biz-local', sync)
    }
    // `fallback` is a constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const set = useCallback(
    (next: T) => {
      setValue(next)
      return writeLocal(key, next)
    },
    [key],
  )

  return [value, set]
}
