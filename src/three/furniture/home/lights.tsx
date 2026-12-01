import * as THREE from 'three'

import type { HomeMats } from './materials'
import { M, useGlow, useHG } from './parts'
import type { PieceProps } from './types'

/*
 * Ceiling-hung fittings. Drawn in a box from y = 0 to y = h with the canopy
 * at y = h (the ceiling). `h` is the drop: cords stretch, shades keep their
 * proportions (uniform scale from the footprint).
 */

const clamp = THREE.MathUtils.clamp

/** Dome shade: profile drawn at height 0.54, stretched to a classic ~0.43 × diameter. */
const DOME_K = 1.6
const DOME_TOP = 0.54 * DOME_K

function Canopy({ m, h, r = 0.055, t = 0.026 }: { m: THREE.Material; h: number; r?: number; t?: number }) {
  const hg = useHG()
  return (
    <group>
      <M g={hg.cyl(r, r, t)} m={m} p={[0, h - t / 2, 0]} cast={false} />
      <M g={hg.cyl(0.008, 0.01, 0.018, 16)} m={m} p={[0, h - t - 0.009, 0]} cast={false} />
    </group>
  )
}

function Cord({ mats, x = 0, z = 0, y0, y1, r = 0.0025, m }: { mats: HomeMats; x?: number; z?: number; y0: number; y1: number; r?: number; m?: THREE.Material }) {
  const hg = useHG()
  const len = Math.max(0.001, y1 - y0)
  return <M g={hg.cyl(r, r, len, 8)} m={m ?? mats.cord} p={[x, y0 + len / 2, z]} cast={false} />
}

/** Spun-metal dome, coloured outside, white enamel inside, rolled lip. */
function Dome({ R, finish, inner, bulb, mats }: { R: number; finish: THREE.Material; inner: THREE.Material; bulb: THREE.Material; mats: HomeMats }) {
  const hg = useHG()
  const outer = hg.lathe('domeOut', [
    [0.985, 0.0],
    [1.0, 0.006],
    [0.995, 0.03],
    [0.955, 0.1],
    [0.85, 0.215],
    [0.68, 0.35],
    [0.46, 0.455],
    [0.24, 0.515],
    [0.12, 0.535],
    [0.1, 0.54],
  ])
  const inn = hg.lathe('domeIn', [
    [0.1, 0.525],
    [0.22, 0.503],
    [0.44, 0.443],
    [0.66, 0.338],
    [0.83, 0.207],
    [0.935, 0.098],
    [0.975, 0.03],
    [0.985, 0.0],
  ])
  return (
    <group>
      <group scale={[R, R * DOME_K, R]}>
        <M g={outer} m={finish} />
        <M g={inn} m={inner} cast={false} />
      </group>
      <M g={hg.cyl(0.024, 0.024, 0.06)} m={finish} p={[0, R * DOME_TOP + 0.025, 0]} />
      <M g={hg.cyl(0.017, 0.017, 0.05)} m={mats.black} p={[0, R * DOME_TOP - 0.02, 0]} cast={false} />
      <M g={hg.sphere(Math.min(0.034, R * 0.17))} m={bulb} p={[0, R * DOME_TOP - 0.075, 0]} cast={false} recv={false} />
    </group>
  )
}

function Cone({ R, finish, inner, bulb, mats }: { R: number; finish: THREE.Material; inner: THREE.Material; bulb: THREE.Material; mats: HomeMats }) {
  const hg = useHG()
  const H = 1.35
  const outer = hg.lathe('coneOut', [
    [0.985, 0],
    [1.0, 0.008],
    [0.9, 0.13],
    [0.66, 0.5],
    [0.42, 0.9],
    [0.24, 1.25],
    [0.2, H],
    [0.0, H],
  ])
  const inn = hg.lathe('coneIn', [
    [0.19, H - 0.02],
    [0.235, 1.23],
    [0.41, 0.885],
    [0.65, 0.49],
    [0.89, 0.125],
    [0.975, 0.01],
    [0.985, 0],
  ])
  return (
    <group>
      <group scale={R}>
        <M g={outer} m={finish} />
        <M g={inn} m={inner} cast={false} />
      </group>
      <M g={hg.cyl(0.015, 0.015, 0.03)} m={finish} p={[0, R * H + 0.015, 0]} />
      <M g={hg.cyl(0.016, 0.016, 0.05)} m={mats.black} p={[0, R * H - 0.04, 0]} cast={false} />
      <M g={hg.sphere(Math.min(0.03, R * 0.22))} m={bulb} p={[0, R * H - 0.09, 0]} cast={false} recv={false} />
    </group>
  )
}

/** Opal globe on a short collar; origin at the globe's bottom. */
function Globe({ R, opal, collar }: { R: number; opal: THREE.Material; collar: THREE.Material }) {
  const hg = useHG()
  return (
    <group>
      <M g={hg.sphere(R)} m={opal} p={[0, R, 0]} cast={false} />
      <M g={hg.cyl(R * 0.24, R * 0.27, Math.max(0.02, R * 0.2))} m={collar} p={[0, 2 * R - R * 0.02 + Math.max(0.02, R * 0.2) / 2, 0]} />
    </group>
  )
}

export function Pendant({ variant, size, finish, mats, lit }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const opal = useGlow(mats.opal, lit, 1.6)
  const bulb = useGlow(mats.bulb, lit, 3)
  const inner = useGlow(mats.shadeInner, lit, 0.7)
  const led = useGlow(mats.led, lit, 2)
  const top = h - 0.026 - 0.018

  if (variant === 'globe') {
    const R = clamp(Math.min(w, d) / 2, 0.05, (h - 0.12) / 2.3)
    const collarTop = 2 * R + Math.max(0.02, R * 0.2)
    return (
      <group>
        <Canopy m={mats.brass} h={h} />
        <Cord mats={mats} y0={collarTop} y1={top} />
        <Globe R={R} opal={opal} collar={mats.brass} />
      </group>
    )
  }
  if (variant === 'cluster') {
    const s = clamp(Math.min(w, d) / 0.5, 0.4, 2)
    const gr = 0.075 * s
    const ring = 0.12 * s
    const span = Math.max(0, h - 0.12 - 2 * gr - 0.03)
    const drops = [0, Math.min(0.17 * s, span * 0.5), Math.min(0.32 * s, span)]
    return (
      <group>
        <M g={hg.cyl(0.15 * s, 0.15 * s, 0.025)} m={mats.brass} p={[0, h - 0.0125, 0]} cast={false} />
        {drops.map((y0, k) => {
          const a = Math.PI / 2 + (k * Math.PI * 2) / 3
          const x = Math.cos(a) * ring
          const z = Math.sin(a) * ring
          const collarTop = y0 + 2 * gr + Math.max(0.02, gr * 0.2)
          return (
            <group key={k}>
              <Cord mats={mats} x={x} z={z} y0={collarTop} y1={h - 0.025} />
              <group position={[x, y0, z]}>
                <Globe R={gr} opal={opal} collar={mats.brass} />
              </group>
            </group>
          )
        })}
      </group>
    )
  }
  if (variant === 'linear') {
    const L = w
    const bd = clamp(d, 0.03, 0.12)
    const barH = 0.048
    const wx = Math.max(0.05, L / 2 - 0.12)
    return (
      <group>
        <M g={hg.block(L, barH, bd, 0.006)} m={finish} p={[0, 0.004 + barH / 2, 0]} />
        <M g={hg.block(L - 0.016, 0.006, bd - 0.012, 0.002)} m={led} p={[0, 0.004, 0]} cast={false} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Cord mats={mats} x={s * wx} y0={0.004 + barH} y1={h - 0.02} r={0.0008} m={mats.steel} />
            <M g={hg.cyl(0.035, 0.035, 0.02)} m={finish} p={[s * wx, h - 0.01, 0]} cast={false} />
          </group>
        ))}
      </group>
    )
  }
  if (variant === 'cone') {
    const R = clamp(Math.min(w, d) / 2, 0.05, (h - 0.12) / 1.45)
    return (
      <group>
        <Canopy m={finish} h={h} />
        <Cord mats={mats} y0={R * 1.35 + 0.03} y1={top} />
        <Cone R={R} finish={finish} inner={inner} bulb={bulb} mats={mats} />
      </group>
    )
  }
  // dome
  const R = clamp(Math.min(w, d) / 2, 0.08, (h - 0.14) / (DOME_TOP + 0.06))
  return (
    <group>
      <Canopy m={finish} h={h} />
      <Cord mats={mats} y0={R * DOME_TOP + 0.055} y1={top} />
      <Dome R={R} finish={finish} inner={inner} bulb={bulb} mats={mats} />
    </group>
  )
}

export function CeilingLight({ variant, size, finish, mats, lit }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const opal = useGlow(mats.opal, lit, 1.6)
  const led = useGlow(mats.led, lit, 2.2)

  if (variant === 'spots') {
    const barH = Math.min(0.035, h * 0.3)
    const bd = clamp(d * 0.6, 0.04, 0.08)
    const R = clamp(Math.min(d / 2 - 0.01, 0.035), 0.02, 0.05)
    const len = R * 2.6
    const pivotY = h - barH - 0.028
    const n = w > 0.5 ? 3 : w > 0.3 ? 2 : 1
    const aims: Array<[number, number]> = [
      [0.32, -0.25],
      [-0.15, 0.1],
      [0.25, 0.3],
    ]
    return (
      <group>
        <M g={hg.block(w, barH, bd, 0.005)} m={finish} p={[0, h - barH / 2, 0]} />
        {Array.from({ length: n }, (_, k) => {
          const x = n === 1 ? 0 : -w / 2 + 0.07 + ((w - 0.14) * k) / (n - 1)
          const [ax, az] = aims[k % 3]
          return (
            <group key={k} position={[x, pivotY, 0]}>
              {/* Stem and yoke. */}
              <M g={hg.cyl(0.006, 0.006, 0.02, 12)} m={finish} p={[0, 0.018, 0]} />
              <group rotation={[0, az, 0]}>
                {[-1, 1].map((s) => (
                  <M key={s} g={hg.block(0.004, 0.034, 0.014, 0.0015)} m={finish} p={[s * (R + 0.004), -0.002, 0]} />
                ))}
                <M g={hg.block(2 * R + 0.012, 0.004, 0.014, 0.0015)} m={finish} p={[0, 0.014, 0]} />
                <group rotation={[ax, 0, 0]}>
                  <M g={hg.cyl(R, R * 0.96, len)} m={finish} p={[0, -len * 0.18, 0]} />
                  <M g={hg.torus(R * 0.82, R * 0.08)} m={mats.chrome} p={[0, -len * 0.68 - 0.0005, 0]} r={[Math.PI / 2, 0, 0]} cast={false} />
                  <M g={hg.cyl(R * 0.75, R * 0.75, 0.002)} m={led} p={[0, -len * 0.68 - 0.0012, 0]} cast={false} />
                </group>
              </group>
            </group>
          )
        })}
      </group>
    )
  }
  if (variant === 'panel') {
    const rim = 0.012
    const lip = Math.min(0.008, h * 0.3)
    return (
      <group>
        <M g={hg.block(w, h - lip, d, 0.004)} m={finish} p={[0, lip + (h - lip) / 2, 0]} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <M g={hg.block(w, lip, rim, 0.002)} m={finish} p={[0, lip / 2, s * (d / 2 - rim / 2)]} />
            <M g={hg.block(rim, lip, d - 2 * rim, 0.002)} m={finish} p={[s * (w / 2 - rim / 2), lip / 2, 0]} />
          </group>
        ))}
        <M g={hg.block(w - 2 * rim, 0.002, d - 2 * rim, 0.0005)} m={led} p={[0, lip * 0.45, 0]} cast={false} />
      </group>
    )
  }
  // flush drum
  const R = Math.min(w, d) / 2
  return (
    <group scale={[w / (2 * R), 1, d / (2 * R)]}>
      <M g={hg.cyl(R - 0.002, R - 0.002, 0.012)} m={finish} p={[0, h - 0.006, 0]} />
      <M g={hg.cyl(R, R, h - 0.012 - 0.004, undefined, true)} m={finish} p={[0, 0.004 + (h - 0.016) / 2, 0]} />
      <M g={hg.torus(R, 0.0028)} m={finish} p={[0, 0.004, 0]} r={[Math.PI / 2, 0, 0]} />
      <M g={hg.torus(R, 0.0028)} m={finish} p={[0, h - 0.012, 0]} r={[Math.PI / 2, 0, 0]} />
      <M g={hg.cyl(R - 0.004, R - 0.004, 0.004)} m={opal} p={[0, 0.016, 0]} cast={false} />
    </group>
  )
}
