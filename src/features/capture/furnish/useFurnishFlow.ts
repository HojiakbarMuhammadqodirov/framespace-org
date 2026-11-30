/**
 * The single-photo flow: photo → style, budget and light → generating → result.
 *
 * One request (`POST /api/furnish`). The photo is held in memory for the
 * session only (module scope, so the back button and a remount keep it); the
 * finished result is persisted as an ordinary capture record whose
 * `result.furnish` carries the products, so the dashboard, account sync and
 * the result page treat it like any other project.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { handlePaywallError } from '@/features/paywall'
import { useSession } from '@/store/session'

import { prepareCapture, type PreparedImage } from '../contract'
import { shrinkForStorage } from '../frame'
import { newProjectId, persistRecord } from '../store'
import type { CaptureRecord, FurnishResponse, Lighting, RoomTypeId } from '../types'
import { requestFurnish, type ApiError } from './api'
import { DEFAULT_LIGHTING } from './LightingControls'

export type FurnishStep = 'photo' | 'settings' | 'generating' | 'failed'
export const FURNISH_STEPS: FurnishStep[] = ['photo', 'settings', 'generating', 'failed']
export const isFurnishStep = (v: unknown): v is FurnishStep => FURNISH_STEPS.includes(v as FurnishStep)

export type FurnishError = { kind: 'offline' | 'timeout' | 'failed' | 'photo'; detail?: string }

type Memory = {
  photo: PreparedImage | null
  style: string
  budgetUzs: number | null
  notes: string
  lighting: Lighting
}

// Survives remounts within the tab; never written to disk.
const memory: Memory = { photo: null, style: '', budgetUzs: null, notes: '', lighting: DEFAULT_LIGHTING }

const ROOM_TYPES: RoomTypeId[] = ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'kids', 'terrace']

/** The record the result page, dashboard and sync read. */
export async function recordFromFurnish(
  response: FurnishResponse,
  input: { style: string; notes: string; budgetUzs: number | null; before: string; roomName?: string }
): Promise<CaptureRecord> {
  const { render, usage, ...furnish } = response
  void usage
  const roomType = ROOM_TYPES.includes(response.brief.room?.roomType as RoomTypeId)
    ? (response.brief.room?.roomType as RoomTypeId)
    : 'living'
  return {
    id: newProjectId(),
    createdAt: new Date().toISOString(),
    roomName: input.roomName || '',
    roomType,
    style: input.style,
    notes: input.notes,
    budget: input.budgetUzs ? { limit: input.budgetUzs, currency: 'UZS' } : null,
    capture: { anchorHeading: null, source: 'none', shots: [] },
    before: { front: input.before },
    result: {
      furnish,
      demoMode: response.demo,
      style: response.style,
      elapsedMs: response.elapsedMs,
      brief: {
        room: response.brief.room,
        design: response.brief.design,
        furniture: response.products.map((p) => ({
          name: p.name,
          category: p.category,
          averagePrice: p.priceUzs,
          quantity: 1,
          placement: p.placement,
        })),
        budget: {
          currency: 'UZS',
          limit: response.budget?.limitUzs || 0,
          estimatedTotal: response.totalUzs,
          withinBudget: response.budget ? response.budget.withinBudget : true,
        },
      },
      renders: [{ angleId: 'front', angleLabel: response.brief.design?.styleName, image: render }],
    },
  }
}

export function useFurnishFlow({
  initialStyle,
  productIds,
  onComplete,
}: {
  initialStyle: string | null
  productIds: string[]
  onComplete: (record: CaptureRecord, outcome: { storageFull: boolean; evicted: number }) => void
}) {
  const { t } = useTranslation()
  const [step, setStep] = useState<FurnishStep>(memory.photo ? 'settings' : 'photo')
  const [photo, setPhotoState] = useState<PreparedImage | null>(memory.photo)
  const [style, setStyleState] = useState(initialStyle || memory.style || 'Scandinavian')
  const [budgetUzs, setBudgetState] = useState<number | null>(memory.budgetUzs)
  const [notes, setNotesState] = useState(memory.notes)
  const [lighting, setLightingState] = useState<Lighting>(memory.lighting)
  const [error, setError] = useState<FurnishError | null>(null)
  const [reading, setReading] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])

  const setStyle = (v: string) => setStyleState((memory.style = v))
  const setBudget = (v: number | null) => setBudgetState((memory.budgetUzs = v))
  const setNotes = (v: string) => setNotesState((memory.notes = v))
  const setLighting = (v: Lighting) => setLightingState((memory.lighting = v))

  const pickFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
      setError({ kind: 'photo' })
      return
    }
    setReading(true)
    setError(null)
    try {
      const prepared = await prepareCapture(file)
      memory.photo = prepared
      setPhotoState(prepared)
    } catch {
      setError({ kind: 'photo' })
    } finally {
      setReading(false)
    }
  }, [])

  const clearPhoto = useCallback(() => {
    memory.photo = null
    setPhotoState(null)
    setStep('photo')
  }, [])

  const goTo = useCallback(
    (next: FurnishStep) => {
      if (next !== 'photo' && !memory.photo) return setStep('photo')
      if (next === 'generating') return
      setError(null)
      setStep(next)
    },
    []
  )

  const generate = useCallback(async () => {
    const current = memory.photo
    if (!current) return setStep('photo')
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError({ kind: 'offline' })
      setStep('failed')
      return
    }
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setError(null)
    setStartedAt(Date.now())
    setStep('generating')
    try {
      const response = await requestFurnish(
        {
          photo: { data: current.base64, mediaType: current.mediaType },
          style: memory.style || style,
          budgetUzs: memory.budgetUzs,
          notes: memory.notes,
          lighting: memory.lighting,
          productIds,
        },
        controller.signal
      )
      if (response.usage) useSession.getState().consumeGeneration(response.usage)
      const before = await shrinkForStorage(current.dataUrl, 1152, 0.8)
      const record = await recordFromFurnish(response, {
        style: memory.style || style,
        notes: memory.notes,
        budgetUzs: memory.budgetUzs,
        before,
      })
      let storageFull = false
      let evicted = 0
      try {
        evicted = (await persistRecord(record)).evicted
      } catch {
        storageFull = true
      }
      memory.photo = null
      onComplete(record, { storageFull, evicted })
    } catch (err) {
      const e = err as ApiError
      if (e?.name === 'AbortError') {
        setStep('settings')
        return
      }
      // Sign-up, allowance and plan answers open the upgrade sheet; once the
      // account or plan is there, the same request runs again.
      if (handlePaywallError(err, { feature: 'photoRender', onUnlocked: () => void generate() })) {
        setStep('settings')
        return
      }
      setError(
        e?.name === 'TimeoutError'
          ? { kind: 'timeout' }
          : { kind: 'failed', detail: e?.message || t('furnish.errors.failed') }
      )
      setStep('failed')
    } finally {
      if (abort.current === controller) abort.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onComplete, productIds, style, t])

  const cancel = useCallback(() => {
    abort.current?.abort()
  }, [])

  return {
    step,
    goTo,
    photo,
    pickFile,
    clearPhoto,
    reading,
    style,
    setStyle,
    budgetUzs,
    setBudget,
    notes,
    setNotes,
    lighting,
    setLighting,
    error,
    dismissError: () => setError(null),
    generate,
    cancel,
    startedAt,
  }
}

export type FurnishFlow = ReturnType<typeof useFurnishFlow>
