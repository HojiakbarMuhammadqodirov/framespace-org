import type { ReactElement } from 'react'
import type * as THREE from 'three'

import type { FixtureFinish, FixtureMats } from './materials'
import { DoorModel, OpeningModel, WindowModel, DOOR_VARIANTS, OPENING_VARIANTS, WINDOW_VARIANTS } from './openings'
import {
  AirConModel,
  MirrorModel,
  RadiatorModel,
  SconceModel,
  SocketModel,
  SwitchModel,
  ThermostatModel,
  TowelRailModel,
  TvModel,
  MIRROR_VARIANTS,
  RADIATOR_VARIANTS,
  SCONCE_VARIANTS,
  SOCKET_VARIANTS,
  SWITCH_VARIANTS,
  TV_VARIANTS,
} from './surface'

/**
 * Architectural fixtures for the room builder, procedurally modelled to real
 * proportions.
 *
 * Local frame (metres): origin at the bottom-centre of the unit on the wall's
 * inner face plane; +X along the wall, +Y up, +Z into the room. The wall body
 * occupies -wallT ≤ z ≤ 0. For window / door / opening the caller cuts the
 * hole x ∈ [-w/2, w/2], y ∈ [0, h] (arch: semicircular top of radius w/2
 * ending at y = h); these models line the reveal and trim both faces.
 * Surface kinds sit on z ≥ 0.
 *
 * Must render inside FurnitureGeoContext (geometry comes from its GeoCache).
 */

export type { FixtureFinish, FixtureMats } from './materials'
export { createFixtureMats, disposeFixtureMats, FIXTURE_FINISHES } from './materials'

export interface FixtureModelProps {
  kind: string
  variant: string
  w: number
  h: number
  wallT: number
  finish: FixtureFinish
  mats: FixtureMats
  /** The builder's window-pane material (stencil sky). Used for window panes only. */
  glass: THREE.Material
  /** 0..1 lamp level: emissive glow only. */
  lit: number
  tier: 'high' | 'low'
}

export interface FixtureSpec {
  w: number
  h: number
  sill: number
}

/** Variants per kind, default first. */
export const FIXTURE_VARIANTS: Record<string, readonly string[]> = {
  window: WINDOW_VARIANTS,
  door: DOOR_VARIANTS,
  opening: OPENING_VARIANTS,
  radiator: RADIATOR_VARIANTS,
  towelRail: ['ladder'],
  airCon: ['split'],
  socket: SOCKET_VARIANTS,
  switch: SWITCH_VARIANTS,
  thermostat: ['digital'],
  sconce: SCONCE_VARIANTS,
  mirror: MIRROR_VARIANTS,
  tv: TV_VARIANTS,
}

/** Default size and sill height per kind:variant (falls back to the kind's default). */
export const FIXTURE_DEFAULTS: Record<string, FixtureSpec> = {
  'window:casement': { w: 1.2, h: 1.4, sill: 0.85 },
  'window:single': { w: 0.6, h: 1.4, sill: 0.85 },
  'window:triple': { w: 1.8, h: 1.4, sill: 0.85 },
  'window:picture': { w: 1.8, h: 1.8, sill: 0.5 },
  'window:french': { w: 1.4, h: 2.2, sill: 0 },
  'door:panel': { w: 0.9, h: 2.1, sill: 0 },
  'door:flush': { w: 0.9, h: 2.1, sill: 0 },
  'door:glazed': { w: 0.9, h: 2.1, sill: 0 },
  'door:double': { w: 1.5, h: 2.1, sill: 0 },
  'door:sliding': { w: 0.9, h: 2.1, sill: 0 },
  'door:entrance': { w: 0.96, h: 2.05, sill: 0 },
  'opening:square': { w: 0.9, h: 2.1, sill: 0 },
  'opening:arch': { w: 1.0, h: 2.2, sill: 0 },
  'radiator:panel': { w: 0.8, h: 0.5, sill: 0.15 },
  'radiator:column': { w: 0.9, h: 0.6, sill: 0.12 },
  'radiator:vertical': { w: 0.45, h: 1.6, sill: 0.15 },
  'towelRail:ladder': { w: 0.5, h: 0.9, sill: 0.5 },
  'airCon:split': { w: 0.85, h: 0.29, sill: 2.05 },
  'socket:single': { w: 0.086, h: 0.086, sill: 0.3 },
  'socket:double': { w: 0.157, h: 0.086, sill: 0.3 },
  'socket:usb': { w: 0.086, h: 0.086, sill: 0.3 },
  'switch:single': { w: 0.086, h: 0.086, sill: 0.95 },
  'switch:double': { w: 0.157, h: 0.086, sill: 0.95 },
  'thermostat:digital': { w: 0.09, h: 0.09, sill: 1.5 },
  'sconce:globe': { w: 0.15, h: 0.25, sill: 1.7 },
  'sconce:up': { w: 0.3, h: 0.15, sill: 1.8 },
  'sconce:arm': { w: 0.2, h: 0.35, sill: 1.6 },
  'mirror:round': { w: 0.6, h: 0.6, sill: 1.1 },
  'mirror:rect': { w: 0.6, h: 0.9, sill: 0.95 },
  'mirror:arch': { w: 0.6, h: 1.0, sill: 1.0 },
  'tv:tv55': { w: 1.23, h: 0.71, sill: 1.0 },
  'tv:tv65': { w: 1.45, h: 0.83, sill: 1.0 },
}

export function fixtureDefaults(kind: string, variant?: string): FixtureSpec | undefined {
  const vs = FIXTURE_VARIANTS[kind]
  if (!vs) return undefined
  const v = variant && vs.includes(variant) ? variant : vs[0]
  return FIXTURE_DEFAULTS[`${kind}:${v}`]
}

/**
 * Smallest sizes the models look right at. Surface kinds are clamped up to
 * these; for window / door / opening the caller should clamp (the hole is
 * cut at the requested size). Arched openings also need h ≥ w/2 + 0.3.
 */
export const FIXTURE_MIN: Record<string, { w: number; h: number }> = {
  window: { w: 0.4, h: 0.4 },
  door: { w: 0.6, h: 1.8 },
  opening: { w: 0.5, h: 1.2 },
  radiator: { w: 0.3, h: 0.2 },
  towelRail: { w: 0.3, h: 0.5 },
  airCon: { w: 0.6, h: 0.22 },
  socket: { w: 0.086, h: 0.086 },
  switch: { w: 0.086, h: 0.086 },
  thermostat: { w: 0.07, h: 0.07 },
  sconce: { w: 0.1, h: 0.12 },
  mirror: { w: 0.2, h: 0.2 },
  tv: { w: 0.6, h: 0.35 },
}

export function FixtureModel(props: FixtureModelProps): ReactElement {
  const { kind, variant, wallT, finish, mats, glass, lit, tier } = props
  // Holes are cut by the caller at exactly w × h, so openings are never resized
  // here; surface-mounted pieces are clamped to the smallest size they draw well at.
  const hole = kind === 'window' || kind === 'door' || kind === 'opening'
  const min = (!hole && FIXTURE_MIN[kind]) || { w: 0.02, h: 0.02 }
  const w = Math.max(min.w, props.w)
  const h = Math.max(min.h, props.h)
  const t = Math.min(0.5, Math.max(0.06, wallT))
  const open = { variant, w, h, wallT: t, finish, mats, glass, tier }
  const surf = { variant, w, h, finish, mats, lit, tier }
  switch (kind) {
    case 'window':
      return <WindowModel {...open} />
    case 'door':
      return <DoorModel {...open} />
    case 'opening':
      return <OpeningModel {...open} />
    case 'radiator':
      return <RadiatorModel {...surf} />
    case 'towelRail':
      return <TowelRailModel {...surf} />
    case 'airCon':
      return <AirConModel {...surf} />
    case 'socket':
      return <SocketModel {...surf} />
    case 'switch':
      return <SwitchModel {...surf} />
    case 'thermostat':
      return <ThermostatModel {...surf} />
    case 'sconce':
      return <SconceModel {...surf} />
    case 'mirror':
      return <MirrorModel {...surf} />
    case 'tv':
      return <TvModel {...surf} />
    default:
      return <group />
  }
}

export default FixtureModel
