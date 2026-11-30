import { isRealModelId, realModel, realModelUrl, type RealModelId } from '@/three/furniture/assets'

/**
 * What can be placed in AR.
 *
 * The real pieces are CC0 Poly Haven models from the catalogue
 * (src/three/furniture/assets.ts, docs/MODELS.md): `glb` is the optimised
 * file the builder also loads, and `size` is its measured box, so what
 * stands in your room is the true size of the piece. While the file streams
 * in (or if it fails) the placeholder geometry stands in its footprint.
 *
 * There are no USDZ files yet, so iOS AR Quick Look still has nothing to
 * hand over (`usdz: null`); ModeAugmented says so plainly.
 */
export interface LiveModel {
  id: string
  /** i18n key under `live.ar.items.*`. */
  labelKey: string
  /** Metres: width (x), height (y), depth (z). Drives the placeholder. */
  size: [number, number, number]
  /** Loaded by WebXR / <model-viewer>. Null until the catalog ships one. */
  glb: string | null
  /** iOS AR Quick Look. Null until the catalog ships one. */
  usdz: string | null
  /** Which placeholder to build when `glb` is null (and while it loads). */
  placeholder: 'seat' | 'table' | 'lamp'
  /** The model registry id behind `glb`, when it is a catalogue model. */
  model?: RealModelId
}

/** A catalogue model, sized from its measured box (cm → m). */
function real(id: string, labelKey: string, model: RealModelId, placeholder: LiveModel['placeholder']): LiveModel {
  const { w, h, d } = realModel(model).dims
  return {
    id,
    labelKey,
    size: [w / 100, h / 100, d / 100],
    glb: isRealModelId(model) ? realModelUrl(model) : null,
    usdz: null,
    placeholder,
    model,
  }
}

export const LIVE_MODELS: LiveModel[] = [
  real('sofa', 'live.ar.items.sofa', 'sofa_02', 'seat'),
  real('chair', 'live.ar.items.chair', 'modern_arm_chair_01', 'seat'),
  real('table', 'live.ar.items.table', 'modern_coffee_table_01', 'table'),
  real('plant', 'live.ar.items.plant', 'potted_plant_02', 'lamp'),
  // No CC0 floor lamp yet: the placeholder is the piece.
  { id: 'lamp', labelKey: 'live.ar.items.lamp', size: [0.34, 1.55, 0.34], glb: null, usdz: null, placeholder: 'lamp' },
]

export function modelById(id: string): LiveModel | undefined {
  return LIVE_MODELS.find((m) => m.id === id)
}

/** True once at least one item has a real asset for the platform in question. */
export function hasAssets(kind: 'glb' | 'usdz'): boolean {
  return LIVE_MODELS.some((m) => m[kind] != null)
}
