import type * as THREE from 'three'

import type { HomeMats } from './materials'

export type HomeKind =
  | 'toilet'
  | 'basin'
  | 'bathtub'
  | 'shower'
  | 'washer'
  | 'kitchen'
  | 'fridge'
  | 'pendant'
  | 'ceilingLight'

export interface HomeSize {
  w: number
  d: number
  h: number
}

export interface HomeBodyProps {
  kind: HomeKind
  /** Unknown → the kind's default variant. */
  variant: string
  /** Metres; the piece fills (and stays inside) this box. */
  size: HomeSize
  /** The piece's own finish (cabinet fronts, vanity carcass, shade colour…). */
  finish: THREE.Material
  mats: HomeMats
  /** 0..1 lamp level → emissive glow of bulbs and diffusers. */
  lit: number
  tier: 'high' | 'low'
}

/** What every per-kind model receives. */
export interface PieceProps {
  variant: string
  size: HomeSize
  finish: THREE.Material
  mats: HomeMats
  lit: number
  tier: 'high' | 'low'
}
