import type { ReactElement } from 'react'

import { Fridge, Kitchen, Washer } from './appliances'
import { Basin, Bathtub, Shower, Toilet } from './bathroom'
import { CeilingLight, Pendant } from './lights'
import type { HomeBodyProps, HomeKind, PieceProps } from './types'

/**
 * Procedural bathroom, kitchen and lighting pieces.
 *
 * Frame (same as all furniture): metres; origin on the floor at the footprint
 * centre; the user-facing side is +Z; the back (z = -d/2) stands against the
 * wall. Ceiling kinds (pendant, ceilingLight) draw from y = 0 up to y = h,
 * canopy at y = h, and are placed so y = h meets the ceiling.
 */

export type { HomeBodyProps, HomeKind } from './types'
export type { HomeMats } from './materials'
export { createHomeMats, disposeHomeMats } from './materials'

type Size = { w: number; d: number; h: number }

/** Real default sizes per kind + variant (first variant is the default). */
export const HOME_DEFAULTS: Record<HomeKind, Record<string, Size>> = {
  toilet: {
    floor: { w: 0.37, d: 0.66, h: 0.8 },
    wallHung: { w: 0.55, d: 0.75, h: 1.12 },
  },
  basin: {
    pedestal: { w: 0.55, d: 0.45, h: 0.85 },
    vanity: { w: 0.8, d: 0.48, h: 0.85 },
    vanityDouble: { w: 1.4, d: 0.48, h: 0.85 },
    wall: { w: 0.5, d: 0.4, h: 0.85 },
  },
  bathtub: {
    // h includes the wall mixer above the rim (rim at h - 0.20).
    built: { w: 1.7, d: 0.75, h: 0.78 },
    // w includes the floor-standing mixer beside the tub; h is the mixer's height (rim ≈ 0.60).
    freestanding: { w: 1.78, d: 0.8, h: 0.93 },
  },
  shower: {
    enclosure: { w: 0.9, d: 0.9, h: 2.0 },
    walkIn: { w: 1.2, d: 0.9, h: 2.0 },
  },
  washer: {
    front: { w: 0.6, d: 0.6, h: 0.85 },
  },
  kitchen: {
    base: { w: 0.6, d: 0.6, h: 0.9 },
    sink: { w: 0.8, d: 0.6, h: 0.9 },
    hob: { w: 0.6, d: 0.6, h: 0.9 },
  },
  fridge: {
    freestanding: { w: 0.6, d: 0.66, h: 1.86 },
    steel: { w: 0.6, d: 0.66, h: 1.86 },
  },
  pendant: {
    dome: { w: 0.4, d: 0.4, h: 0.9 },
    globe: { w: 0.3, d: 0.3, h: 0.9 },
    cluster: { w: 0.5, d: 0.5, h: 1.0 },
    linear: { w: 1.2, d: 0.08, h: 0.9 },
    cone: { w: 0.25, d: 0.25, h: 0.9 },
  },
  ceilingLight: {
    flush: { w: 0.4, d: 0.4, h: 0.12 },
    spots: { w: 0.8, d: 0.1, h: 0.15 },
    panel: { w: 0.6, d: 0.6, h: 0.05 },
  },
}

/** Which kinds take the user's finish colour (others ignore `finish`). */
export const HOME_TINTABLE: Record<HomeKind, boolean> = {
  toilet: false,
  basin: true, // vanity carcass and drawer fronts (pedestal / wall ignore it)
  bathtub: false,
  shower: false,
  washer: false,
  kitchen: true, // doors, drawers, plinth, end panels
  fridge: true, // 'freestanding' body and doors; 'steel' ignores it
  pendant: true, // shade (dome, cone), bar and canopies (linear)
  ceilingLight: true, // drum, spot bar and heads, panel frame
}

/** Kinds that hang from the ceiling (y = h touches the ceiling). */
export const HOME_CEILING: Record<HomeKind, boolean> = {
  toilet: false,
  basin: false,
  bathtub: false,
  shower: false,
  washer: false,
  kitchen: false,
  fridge: false,
  pendant: true,
  ceilingLight: true,
}

export function homeVariant(kind: HomeKind, variant: string): string {
  const all = HOME_DEFAULTS[kind]
  return variant in all ? variant : Object.keys(all)[0]
}

export function HomeBody({ kind, variant, size, finish, mats, lit, tier }: HomeBodyProps): ReactElement {
  const p: PieceProps = { variant: homeVariant(kind, variant), size, finish, mats, lit, tier }
  switch (kind) {
    case 'toilet':
      return <Toilet {...p} />
    case 'basin':
      return <Basin {...p} />
    case 'bathtub':
      return <Bathtub {...p} />
    case 'shower':
      return <Shower {...p} />
    case 'washer':
      return <Washer {...p} />
    case 'kitchen':
      return <Kitchen {...p} />
    case 'fridge':
      return <Fridge {...p} />
    case 'pendant':
      return <Pendant {...p} />
    case 'ceilingLight':
      return <CeilingLight {...p} />
    default:
      return <group />
  }
}
