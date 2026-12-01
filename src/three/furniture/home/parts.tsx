import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

import { M, useGeo } from '../models'
import { homeGeo, type HomeGeo } from './geometry'
import type { HomeMats } from './materials'

export type V3 = [number, number, number]

export { M }

export function useHG(): HomeGeo {
  return homeGeo(useGeo())
}

/**
 * A per-piece clone of a glowing material, its emissive driven by `lit`.
 * Built once per mount and disposed on unmount.
 */
export function useGlow(src: THREE.Material, lit: number, gain: number): THREE.Material {
  const mat = useMemo(() => src.clone(), [src])
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(() => {
    const m = mat as THREE.MeshStandardMaterial
    if ('emissiveIntensity' in m) m.emissiveIntensity = Math.max(0, lit) * gain
    invalidate()
  }, [mat, lit, gain, invalidate])
  return mat
}

/* ------------------------------------------------------------------- glass */

/** A sheet of toughened glass: faint faces, green-tinted polished edges. */
export function GlassPanel({
  mats,
  w,
  h,
  t = 0.008,
  p,
  r,
  frosted = false,
}: {
  mats: HomeMats
  w: number
  h: number
  t?: number
  p: V3
  r?: V3
  frosted?: boolean
}) {
  const hg = useHG()
  const box = hg.box()
  const e = t * 1.04
  return (
    <group position={p} rotation={r}>
      <mesh geometry={box} material={frosted ? mats.frosted : mats.glass} scale={[w - e, h - e, t * 0.9]} renderOrder={2} />
      {/* Polished edges: a thin rim on all four sides reads as thickness. */}
      <mesh geometry={box} material={mats.glassEdge} position={[0, h / 2 - e / 2, 0]} scale={[w, e, t]} renderOrder={3} />
      <mesh geometry={box} material={mats.glassEdge} position={[0, -h / 2 + e / 2, 0]} scale={[w, e, t]} renderOrder={3} />
      <mesh geometry={box} material={mats.glassEdge} position={[w / 2 - e / 2, 0, 0]} scale={[e, h - 2 * e, t]} renderOrder={3} />
      <mesh geometry={box} material={mats.glassEdge} position={[-w / 2 + e / 2, 0, 0]} scale={[e, h - 2 * e, t]} renderOrder={3} />
    </group>
  )
}

/* -------------------------------------------------------------------- taps */

/** Single-lever basin mixer (deck-mounted), standing on y = 0, spout toward +Z. */
export function BasinMixer({ mats, p, h = 0.15, reach = 0.115 }: { mats: HomeMats; p: V3; h?: number; reach?: number }) {
  const hg = useHG()
  const body = hg.lathe('mixerBody', [
    [0, 0],
    [0.027, 0],
    [0.027, 0.004],
    [0.0225, 0.008],
    [0.0205, 0.016],
    [0.0195, h * 0.5],
    [0.0195, h - 0.006],
    [0.017, h],
    [0, h],
  ])
  const spout = hg.tube(
    [
      [0, h - 0.03, 0],
      [0, h - 0.028, 0.04],
      [0, h - 0.031, reach * 0.75],
      [0, h - 0.042, reach - 0.006],
      [0, h - 0.058, reach],
    ],
    0.0095,
  )
  return (
    <group position={p}>
      <M g={body} m={mats.chrome} />
      <M g={spout} m={mats.chrome} />
      <M g={hg.cyl(0.0105, 0.0105, 0.012)} m={mats.chrome} p={[0, h - 0.062, reach]} />
      <M g={hg.cyl(0.0085, 0.0085, 0.002, 16)} m={mats.cavity} p={[0, h - 0.0685, reach]} cast={false} />
      {/* Lever: a flat blade rising toward the back. */}
      <M g={hg.cyl(0.016, 0.018, 0.016)} m={mats.chrome} p={[0, h + 0.006, 0]} />
      <M g={hg.block(0.012, 0.01, 0.085, 0.004)} m={mats.chrome} p={[0, h + 0.022, -0.035]} r={[0.32, 0, 0]} />
    </group>
  )
}

/** Gooseneck kitchen mixer with side lever, standing on y = 0. */
export function KitchenMixer({ mats, m, p, h = 0.36, reach = 0.22 }: { mats: HomeMats; m: THREE.Material; p: V3; h?: number; reach?: number }) {
  const hg = useHG()
  const bodyH = 0.17
  const body = hg.lathe('kmixBody', [
    [0, 0],
    [0.031, 0],
    [0.031, 0.006],
    [0.026, 0.012],
    [0.025, bodyH - 0.01],
    [0.021, bodyH],
    [0, bodyH],
  ])
  const top = h - 0.035
  const neck = hg.tube(
    [
      [0, bodyH - 0.01, 0],
      [0, top - 0.06, 0],
      [0, top - 0.012, reach * 0.12],
      [0, top, reach * 0.45],
      [0, top - 0.018, reach * 0.82],
      [0, top - 0.07, reach],
      [0, top - 0.11, reach],
    ],
    0.0135,
    false,
    0.5,
  )
  return (
    <group position={p}>
      <M g={body} m={m} />
      <M g={neck} m={m} />
      <M g={hg.cyl(0.0145, 0.0145, 0.03)} m={m} p={[0, top - 0.12, reach]} />
      <M g={hg.cyl(0.011, 0.011, 0.002, 16)} m={mats.cavity} p={[0, top - 0.1355, reach]} cast={false} />
      {/* Side lever. */}
      <M g={hg.cyl(0.012, 0.012, 0.02)} m={m} p={[0.03, bodyH - 0.045, 0]} r={[0, 0, Math.PI / 2]} />
      <M g={hg.block(0.012, 0.075, 0.01, 0.004)} m={m} p={[0.042, bodyH - 0.01, 0]} r={[0, 0, -0.15]} />
    </group>
  )
}

/** Chrome bottle trap: tail from the waste at y0 down, bottle, arm to the wall at zWall. */
export function BottleTrap({ mats, x, y0, z, zWall }: { mats: HomeMats; x: number; y0: number; z: number; zWall: number }) {
  const hg = useHG()
  const bottle = hg.lathe('bottle', [
    [0, 0],
    [0.022, 0],
    [0.031, 0.008],
    [0.033, 0.02],
    [0.033, 0.11],
    [0.028, 0.122],
    [0.018, 0.13],
    [0, 0.13],
  ])
  const yb = y0 - 0.25
  const armY = yb + 0.08
  const armLen = z - zWall
  return (
    <group>
      <M g={hg.cyl(0.016, 0.016, y0 - (yb + 0.12))} m={mats.chrome} p={[x, (y0 + yb + 0.12) / 2, z]} />
      <M g={hg.cyl(0.024, 0.024, 0.02)} m={mats.chrome} p={[x, yb + 0.13, z]} />
      <M g={bottle} m={mats.chrome} p={[x, yb, z]} />
      <M g={hg.cyl(0.016, 0.016, armLen)} m={mats.chrome} p={[x, armY, zWall + armLen / 2]} r={[Math.PI / 2, 0, 0]} />
      <M g={hg.cyl(0.035, 0.035, 0.008)} m={mats.chrome} p={[x, armY, zWall + 0.004]} r={[Math.PI / 2, 0, 0]} />
    </group>
  )
}

/** Hand shower: round head on a slim handle, head facing +Z when upright. */
export function HandShower({ mats, p, r }: { mats: HomeMats; p: V3; r?: V3 }) {
  const hg = useHG()
  const handle = hg.lathe('hsHandle', [
    [0, 0],
    [0.011, 0],
    [0.013, 0.03],
    [0.015, 0.15],
    [0.02, 0.18],
    [0, 0.18],
  ])
  return (
    <group position={p} rotation={r}>
      <M g={handle} m={mats.chrome} />
      <group position={[0, 0.215, 0.008]} rotation={[Math.PI / 2, 0, 0]}>
        <M g={hg.cyl(0.05, 0.045, 0.022)} m={mats.chrome} />
        <M g={hg.cyl(0.04, 0.04, 0.002)} m={mats.rubber} p={[0, 0.0115, 0]} cast={false} />
      </group>
    </group>
  )
}

/** Wall-mounted thermostatic bar mixer centred on p, sticking out +Z. */
export function ThermoBar({ mats, p, w = 0.3 }: { mats: HomeMats; p: V3; w?: number }) {
  const hg = useHG()
  return (
    <group position={p}>
      {[-1, 1].map((s) => (
        <M key={s} g={hg.cyl(0.024, 0.024, 0.05)} m={mats.chrome} p={[s * (w / 2 - 0.06), 0, 0.025]} r={[Math.PI / 2, 0, 0]} />
      ))}
      <M g={hg.cyl(0.026, 0.026, w - 0.1)} m={mats.chrome} p={[0, 0, 0.065]} r={[0, 0, Math.PI / 2]} />
      {[-1, 1].map((s) => (
        <group key={`k${s}`} position={[s * (w / 2 - 0.025), 0, 0.065]} rotation={[0, 0, Math.PI / 2]}>
          <M g={hg.cyl(0.03, 0.03, 0.05)} m={mats.chrome} />
          <M g={hg.cyl(0.0305, 0.0305, 0.004)} m={s < 0 ? mats.print : mats.chrome} p={[0, s * 0.012, 0]} />
        </group>
      ))}
      {/* Outlet underneath for the hose. */}
      <M g={hg.cyl(0.011, 0.011, 0.025)} m={mats.chrome} p={[0, -0.035, 0.065]} />
    </group>
  )
}
