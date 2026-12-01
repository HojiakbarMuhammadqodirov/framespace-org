import * as THREE from 'three'

import type { Ring } from './geometry'
import type { HomeMats } from './materials'
import { BasinMixer, BottleTrap, GlassPanel, HandShower, M, ThermoBar, useHG, type V3 } from './parts'
import type { PieceProps } from './types'

/*
 * Sanitaryware, modelled after current European ranges (Duravit ME / Starck,
 * Villeroy & Boch Subway, Roca Inspira) at their catalogue dimensions.
 *
 * Every china body is a single loft: up the outside, over the rim, down into
 * the bowl — so glaze highlights run unbroken over the edges like a casting.
 */

const clamp = THREE.MathUtils.clamp

/* =================================================================== WC */

/** Bowl opening, interior, seat and lid rings, shifted dz along Z. */
function bowlRings(dz: number): Ring[] {
  const r = (y: number, a: number, b: number, cz: number, n = 2.1): Ring => ({ y, a, b, cz: cz + dz, n, egg: 0.08 })
  return [
    r(0.4, 0.15, 0.255, 0.055, 2.4),
    r(0.3985, 0.138, 0.205, 0.095),
    r(0.392, 0.1335, 0.199, 0.095),
    r(0.372, 0.128, 0.19, 0.092),
    r(0.335, 0.115, 0.17, 0.082),
    r(0.29, 0.093, 0.134, 0.064),
    r(0.25, 0.066, 0.09, 0.04),
    r(0.222, 0.047, 0.058, 0.024),
    r(0.205, 0.03, 0.034, 0.016),
  ]
}

function seatRings(dz: number): Ring[] {
  const r = (y: number, a: number, b: number): Ring => ({ y, a, b, cz: 0.095 + dz, n: 2.2, egg: 0.08 })
  return [
    r(0.403, 0.171, 0.228),
    r(0.409, 0.178, 0.235),
    r(0.42, 0.178, 0.235),
    r(0.427, 0.172, 0.229),
    r(0.4305, 0.157, 0.213),
    r(0.4295, 0.137, 0.187),
    r(0.425, 0.121, 0.164),
    r(0.415, 0.117, 0.16),
    r(0.407, 0.121, 0.165),
    r(0.4035, 0.138, 0.188),
  ]
}

function lidRings(dz: number): Ring[] {
  const r = (y: number, a: number, b: number): Ring => ({ y, a, b, cz: 0.095 + dz, n: 2.2, egg: 0.08 })
  return [
    r(0.4325, 0.172, 0.229),
    r(0.436, 0.178, 0.235),
    r(0.444, 0.1785, 0.2355),
    r(0.4505, 0.172, 0.228),
    r(0.4555, 0.145, 0.197),
    r(0.4585, 0.095, 0.13),
    r(0.4595, 0.04, 0.055),
  ]
}

function SeatAndBowl({ mats, dz }: { mats: HomeMats; dz: number }) {
  const hg = useHG()
  return (
    <group>
      <M g={hg.loft(`wcseat${dz}`, seatRings(dz), { closed: true })} m={mats.china} />
      <M g={hg.loft(`wclid${dz}`, lidRings(dz), { capStart: true, capEnd: true })} m={mats.china} />
      {/* Soft-close hinges: chrome barrels on low posts. */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.075, 0.0, -0.128 + dz]}>
          <M g={hg.block(0.028, 0.012, 0.03, 0.005)} m={mats.chrome} p={[0, 0.405, 0]} />
          <M g={hg.cyl(0.0095, 0.0095, 0.034)} m={mats.chrome} p={[0, 0.425, 0.004]} r={[0, 0, Math.PI / 2]} />
        </group>
      ))}
    </group>
  )
}

/** Close-coupled, back-to-wall floor WC. Canonical 0.37 × 0.66 × 0.80. */
function FloorWC({ mats }: { mats: HomeMats }) {
  const hg = useHG()
  const o = (y: number, a: number, b: number, cz: number): Ring => ({ y, a, b, cz, n: 3, egg: 0.1 })
  const pan: Ring[] = [
    o(0.0, 0.148, 0.298, -0.018),
    o(0.006, 0.155, 0.306, -0.018),
    o(0.02, 0.157, 0.308, -0.018),
    o(0.17, 0.154, 0.305, -0.02),
    o(0.3, 0.171, 0.321, -0.008),
    o(0.368, 0.18, 0.328, -0.002),
    o(0.388, 0.1815, 0.3295, 0),
    o(0.397, 0.177, 0.325, 0),
    o(0.4, 0.168, 0.317, 0),
    ...bowlRings(0),
  ]
  const cisternZ = -0.33 + 0.0825
  return (
    <group>
      <M g={hg.loft('wcpan', pan, { capStart: true, capEnd: true })} m={mats.china} />
      {/* Standing water, and the dark throat of the trap beneath it. */}
      <mesh geometry={hg.cyl(1, 1, 0.001, 48)} material={mats.water} position={[0, 0.258, 0.045]} scale={[0.073, 1, 0.1]} renderOrder={2} />
      <M g={hg.cyl(1, 1, 0.001, 32)} m={mats.cavity} p={[0, 0.207, 0.012]} s={[0.026, 1, 0.028]} cast={false} />
      <SeatAndBowl mats={mats} dz={0} />
      {/* Cistern and its lid. */}
      <M g={hg.block(0.352, 0.37, 0.163, 0.03)} m={mats.china} p={[0, 0.4 + 0.185, cisternZ]} />
      <M g={hg.block(0.362, 0.032, 0.17, 0.012)} m={mats.china} p={[0, 0.8 - 0.016, cisternZ + 0.002]} />
      {/* Dual-flush push button: two half-moons in a chrome bezel. */}
      <M g={hg.torus(0.03, 0.003)} m={mats.chrome} p={[0, 0.8, cisternZ + 0.01]} r={[Math.PI / 2, 0, 0]} />
      <M g={hg.cyl(0.026, 0.026, 0.006, 40, false, 0.03, Math.PI - 0.06)} m={mats.chrome} p={[0.0015, 0.7975, cisternZ + 0.01]} />
      <M g={hg.cyl(0.026, 0.026, 0.004, 40, false, Math.PI + 0.03, Math.PI - 0.06)} m={mats.chrome} p={[-0.0015, 0.7985, cisternZ + 0.01]} />
    </group>
  )
}

/** Wall-hung pan, flat back against the boxing at z = back. Canonical pan 0.37 × 0.55. */
function WallPan({ mats }: { mats: HomeMats }) {
  const hg = useHG()
  const back = -0.175
  const o = (y: number, a: number, b: number): Ring => ({ y, a, b, cz: b + back - 0.002, n: 2.6, egg: 0.12 })
  const dz = 0.045
  const pan: Ring[] = [
    o(0.232, 0.06, 0.14),
    o(0.236, 0.11, 0.2),
    o(0.246, 0.142, 0.235),
    o(0.27, 0.165, 0.26),
    o(0.32, 0.178, 0.272),
    o(0.37, 0.182, 0.276),
    o(0.388, 0.1815, 0.2765),
    o(0.397, 0.177, 0.273),
    o(0.4, 0.168, 0.266),
    ...bowlRings(dz),
  ]
  return (
    <group>
      <M g={hg.loft('wcwallpan', pan, { capStart: true, capEnd: true })} m={mats.china} />
      <mesh geometry={hg.cyl(1, 1, 0.001, 48)} material={mats.water} position={[0, 0.258, 0.045 + dz]} scale={[0.073, 1, 0.1]} renderOrder={2} />
      <M g={hg.cyl(1, 1, 0.001, 32)} m={mats.cavity} p={[0, 0.207, 0.012 + dz]} s={[0.026, 1, 0.028]} cast={false} />
      <SeatAndBowl mats={mats} dz={dz} />
    </group>
  )
}

export function Toilet({ variant, size, mats }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  if (variant === 'wallHung') {
    // Boxing for the concealed frame cistern spans the box; the pan keeps its
    // proportions and hangs at rim height 0.40.
    const boxD = clamp(d * 0.27, 0.12, 0.25)
    const s = clamp(Math.min((d - boxD) / 0.55, w / 0.37), 0.75, 1.15)
    const panelFront = -d / 2 + boxD
    const plateY = Math.min(1.0, h - 0.12)
    return (
      <group>
        <M g={hg.block(w, h, boxD, 0.004)} m={mats.wallPanel} p={[0, h / 2, -d / 2 + boxD / 2]} />
        {/* Flush plate with dual rectangular buttons. */}
        <group position={[0, plateY, panelFront]}>
          <M g={hg.block(0.246, 0.164, 0.008, 0.003)} m={mats.chrome} p={[0, 0, 0.004]} />
          <M g={hg.block(0.13, 0.136, 0.006, 0.003)} m={mats.enamel} p={[-0.034, 0, 0.009]} />
          <M g={hg.block(0.074, 0.136, 0.006, 0.003)} m={mats.enamel} p={[0.073, 0, 0.009]} />
        </group>
        <group position={[0, 0, panelFront + 0.175 * s]} scale={s}>
          <WallPan mats={mats} />
        </group>
      </group>
    )
  }
  return (
    <group scale={[w / 0.37, h / 0.8, d / 0.66]}>
      <FloorWC mats={mats} />
    </group>
  )
}

/* ================================================================ basins */

/** Pedestal / wall basin, canonical 0.55 × 0.45, rim at 0.85, back at z = -0.225. */
function BasinBowl({ mats }: { mats: HomeMats }) {
  const hg = useHG()
  const o = (y: number, a: number, b: number, cz: number, n = 3.6): Ring => ({ y, a, b, cz, n })
  const i = (y: number, a: number, b: number, cz = 0.035, n = 2.6): Ring => ({ y, a, b, cz, n })
  const rings: Ring[] = [
    o(0.7, 0.19, 0.13, -0.075, 3),
    o(0.704, 0.22, 0.163, -0.055, 3.2),
    o(0.716, 0.247, 0.195, -0.028),
    o(0.75, 0.265, 0.214, -0.01),
    o(0.81, 0.274, 0.223, -0.002),
    o(0.84, 0.275, 0.2245, 0),
    o(0.847, 0.272, 0.2215, 0),
    o(0.85, 0.264, 0.214, 0),
    i(0.85, 0.23, 0.162, 0.03, 3.2),
    i(0.849, 0.216, 0.149, 0.034, 2.8),
    i(0.842, 0.2105, 0.1435),
    i(0.82, 0.2, 0.134),
    i(0.79, 0.177, 0.116, 0.032),
    i(0.763, 0.135, 0.087, 0.028),
    i(0.745, 0.08, 0.055, 0.024, 2.2),
    i(0.739, 0.035, 0.03, 0.022, 2),
  ]
  return (
    <group>
      <M g={hg.loft('basin', rings, { capStart: true, capEnd: true })} m={mats.china} />
      {/* Click-clack waste and the overflow slot under the back rim. */}
      <M g={hg.cyl(0.02, 0.021, 0.004)} m={mats.chrome} p={[0, 0.741, 0.022]} />
      <M g={hg.cyl(1, 1, 0.004, 24)} m={mats.cavity} p={[0, 0.815, -0.101]} r={[Math.PI / 2 - 0.35, 0, 0]} s={[0.018, 1, 0.006]} cast={false} />
      <BasinMixer mats={mats} p={[0, 0.85, -0.17]} />
    </group>
  )
}

function Pedestal({ mats }: { mats: HomeMats }) {
  const hg = useHG()
  const o = (y: number, a: number, b: number): Ring => ({ y, a, b, cz: b - 0.222, n: 2.6 })
  return (
    <M
      g={hg.loft(
        'pedestal',
        [o(0, 0.096, 0.082), o(0.005, 0.102, 0.088), o(0.02, 0.1, 0.086), o(0.3, 0.084, 0.074), o(0.6, 0.09, 0.08), o(0.71, 0.1, 0.09)],
        { capStart: true },
      )}
      m={mats.china}
    />
  )
}

/** Integrated ceramic vanity top with n bowls and a drawer unit in `finish`. */
function Vanity({ size, mats, finish, double }: { size: PieceProps['size']; mats: HomeMats; finish: THREE.Material; double: boolean }) {
  const hg = useHG()
  const { w, d, h } = size
  const topT = 0.034
  const rb = 0.008
  const topY = h - topT
  const n = double ? 2 : 1
  const cell = w / n
  const a = clamp(cell / 2 - 0.085, 0.12, 0.27)
  const b = clamp(d / 2 - 0.115, 0.1, 0.17)
  const bz = d / 2 - 0.045 - b
  const rr = Math.min(0.09, b * 0.75)
  const holes = Array.from({ length: n }, (_, k) => ({ x: -w / 2 + cell * (k + 0.5), z: bz, a, b, r: rr }))
  const bowl = (dy: number, da: number, db: number, dr: number): Ring => ({
    y: h - rb - dy,
    a: Math.max(0.03, a - da),
    b: Math.max(0.025, b - db),
    r: Math.max(0.02, rr - dr),
  })
  const bowlRings: Ring[] = [
    bowl(0, 0, 0, 0),
    bowl(0.012, 0.002, 0.002, 0),
    bowl(0.05, 0.012, 0.01, 0.004),
    bowl(0.085, 0.045, 0.03, 0.012),
    bowl(0.108, 0.1, 0.062, 0.025),
    bowl(0.118, a * 0.6, b * 0.6, rr * 0.4),
    bowl(0.12, a - 0.035, b - 0.03, rr),
  ]
  const unitH = 0.5
  const unitY = topY - unitH
  const frontT = 0.018
  const carcD = d - 0.025 - frontT
  const g = 0.003
  return (
    <group>
      <M g={hg.slab(w, d, topT, 0.012, rb, holes)} m={mats.china} p={[0, topY, 0]} />
      {holes.map((hl, k) => (
        <group key={k} position={[hl.x, 0, hl.z]}>
          <M g={hg.loft(`vbowl`, bowlRings, { shape: 'rr', capEnd: true })} m={mats.china} />
          <M g={hg.cyl(0.02, 0.021, 0.004)} m={mats.chrome} p={[0, h - rb - 0.118, 0]} />
          <BasinMixer mats={mats} p={[0, h, -b - 0.055]} h={0.16} reach={0.12} />
        </group>
      ))}
      {/* Wall-hung drawer unit. */}
      <M g={hg.block(w - 0.004, unitH - 0.002, carcD, 0.002)} m={finish} p={[0, unitY + unitH / 2, -d / 2 + carcD / 2]} />
      {holes.map((hl, k) =>
        [
          [unitY + unitH - 0.19, 0.19],
          [unitY, unitH - 0.19],
        ].map(([y0, fh], j) => (
          <group key={`${k}${j}`}>
            <M
              g={hg.block(cell - g, fh - g, frontT, 0.0025)}
              m={finish}
              p={[hl.x, y0 + fh / 2, -d / 2 + carcD + frontT / 2]}
            />
            <BarHandle m={mats.steel} len={Math.min(0.32, cell * 0.45)} p={[hl.x, y0 + fh - 0.045, -d / 2 + carcD + frontT]} />
          </group>
        )),
      )}
    </group>
  )
}

/** Slim brushed bar handle on two posts, lying along X, standing off +Z from p. */
export function BarHandle({ m, len, p, vertical = false }: { m: THREE.Material; len: number; p: V3; vertical?: boolean }) {
  const hg = useHG()
  const post = len > 0.2 ? len / 2 - 0.03 : len / 2 - 0.016
  return (
    <group position={p} rotation={[0, 0, vertical ? Math.PI / 2 : 0]}>
      <M g={hg.cyl(0.0055, 0.0055, len, 16)} m={m} p={[0, 0, 0.03]} r={[0, 0, Math.PI / 2]} />
      {[-1, 1].map((s) => (
        <M key={s} g={hg.cyl(0.0045, 0.0045, 0.03, 12)} m={m} p={[s * post, 0, 0.015]} r={[Math.PI / 2, 0, 0]} />
      ))}
    </group>
  )
}

export function Basin({ variant, size, mats, finish }: PieceProps) {
  const { w, d, h } = size
  if (variant === 'vanity' || variant === 'vanityDouble') {
    return <Vanity size={size} mats={mats} finish={finish} double={variant === 'vanityDouble'} />
  }
  const sx = w / 0.55
  const sz = d / 0.45
  const sy = h / 0.85
  if (variant === 'wall') {
    return (
      <group>
        <group scale={[sx, sy, sz]}>
          <BasinBowl mats={mats} />
        </group>
        <BottleTrap mats={mats} x={0} y0={0.74 * sy} z={0.022 * sz} zWall={-d / 2} />
      </group>
    )
  }
  return (
    <group scale={[sx, sy, sz]}>
      <BasinBowl mats={mats} />
      <Pedestal mats={mats} />
    </group>
  )
}

/* ================================================================== baths */

function BuiltBath({ size, mats }: { size: PieceProps['size']; mats: HomeMats }) {
  const hg = useHG()
  const { w, d, h } = size
  const rim = clamp(h - 0.2, 0.38, 0.62)
  const A = w / 2
  const B = d / 2
  const ai = A - 0.07
  const bi = B - 0.065
  const R = (y: number, a: number, b: number, r: number, cx = 0): Ring => ({ y, a, b, r, cx })
  const bottomY = Math.max(0.08, rim - 0.46)
  const depth = rim - bottomY
  const rings: Ring[] = [
    R(0, A - 0.025, B - 0.025, 0.01),
    R(0.045, A - 0.025, B - 0.025, 0.01),
    R(0.045, A - 0.009, B - 0.009, 0.01),
    R(0.048, A - 0.008, B - 0.008, 0.01),
    R(rim - 0.032, A - 0.008, B - 0.008, 0.01),
    R(rim - 0.03, A - 0.001, B - 0.001, 0.012),
    R(rim - 0.026, A, B, 0.012),
    R(rim - 0.006, A, B, 0.012),
    R(rim - 0.001, A - 0.004, B - 0.004, 0.012),
    R(rim, A - 0.012, B - 0.012, 0.014),
    R(rim, ai + 0.012, bi + 0.012, 0.2),
    R(rim - 0.002, ai + 0.002, bi + 0.002, 0.19),
    R(rim - 0.014, ai, bi, 0.19),
    R(rim - depth * 0.3, ai - 0.045, bi - 0.012, 0.18, 0.03),
    R(rim - depth * 0.62, ai - 0.13, bi - 0.035, 0.16, 0.075),
    R(bottomY + 0.035, ai - 0.21, bi - 0.065, 0.13, 0.1),
    R(bottomY + 0.006, ai - 0.245, bi - 0.078, 0.11, 0.11),
    R(bottomY, ai - 0.265, bi - 0.085, 0.09, 0.11),
  ]
  const plugX = 0.11 + (ai - 0.265) - 0.09
  const mixX = A - 0.34
  const wallZ = -B
  const barY = rim + 0.12
  return (
    <group>
      <M g={hg.loft(`bathbuilt`, rings, { shape: 'rr', capStart: true, capEnd: true })} m={mats.acrylic} />
      {/* Panel joint line, a whisker under the rim. */}
      <M g={hg.cyl(0.024, 0.024, 0.003)} m={mats.chrome} p={[plugX, bottomY + 0.0015, 0]} />
      <M g={hg.cyl(0.028, 0.028, 0.007)} m={mats.chrome} p={[ai - 0.012, rim - 0.1, 0]} r={[0, 0, Math.PI / 2]} />
      {/* Wall-mounted thermostatic bath/shower mixer, spout and hand shower. */}
      <ThermoBar mats={mats} p={[mixX, barY, wallZ]} w={0.3} />
      <M
        g={hg.tube(
          [
            [mixX, barY - 0.03, wallZ + 0.065],
            [mixX, barY - 0.05, wallZ + 0.11],
            [mixX, barY - 0.06, wallZ + 0.17],
            [mixX, barY - 0.09, wallZ + 0.19],
          ],
          0.012,
        )}
        m={mats.chrome}
      />
      <HandShower mats={mats} p={[mixX + 0.11, barY + 0.035, wallZ + 0.065]} r={[0, 0, Math.PI / 2]} />
      <M
        g={hg.tube(
          [
            [mixX, barY - 0.045, wallZ + 0.065],
            [mixX + 0.01, rim + 0.01, wallZ + 0.11],
            [mixX + 0.12, rim - 0.05, wallZ + 0.14],
            [mixX + 0.25, rim + 0.0, wallZ + 0.1],
            [mixX + 0.11, barY + 0.035, wallZ + 0.065],
          ].map(([x, y, z]) => [x, y, z] as [number, number, number]),
          0.0065,
        )}
        m={mats.chrome}
      />
    </group>
  )
}

function FreestandingBath({ size, mats }: { size: PieceProps['size']; mats: HomeMats }) {
  const hg = useHG()
  const { w, d, h } = size
  const mixer = h > 0.8
  const L = mixer ? w - 0.17 : w
  const cx = mixer ? -(w - L) / 2 : 0
  const A = L / 2
  const B = d / 2
  const rim = mixer ? clamp(h - 0.33, 0.45, 0.63) : h
  const E = (y: number, a: number, b: number): Ring => ({ y, a, b, n: 2.35 })
  const k = rim / 0.6
  const rings: Ring[] = [
    E(0, A - 0.2, B - 0.14),
    E(0.018, A - 0.2, B - 0.14),
    E(0.024, A - 0.15, B - 0.105),
    E(0.06 * k, A - 0.105, B - 0.075),
    E(0.2 * k, A - 0.05, B - 0.032),
    E(0.42 * k, A - 0.014, B - 0.009),
    E(rim - 0.012, A, B),
    E(rim - 0.003, A - 0.002, B - 0.002),
    E(rim, A - 0.009, B - 0.009),
    E(rim - 0.001, A - 0.017, B - 0.017),
    E(rim - 0.008, A - 0.021, B - 0.021),
    E(rim - 0.05, A - 0.035, B - 0.034),
    E(0.38 * k, A - 0.085, B - 0.068),
    E(0.2 * k, A - 0.16, B - 0.12),
    E(0.1 * k, A - 0.23, B - 0.16),
    E(0.075 * k, A - 0.27, B - 0.18),
    E(0.07 * k, A - 0.3, B - 0.19),
  ]
  const x0 = w / 2 - 0.06
  return (
    <group>
      <group position={[cx, 0, 0]}>
        <M g={hg.loft('bathfree', rings, { capStart: true, capEnd: true })} m={mats.acrylic} />
        <M g={hg.cyl(0.024, 0.024, 0.003)} m={mats.chrome} p={[0, 0.07 * k + 0.0015, 0]} />
      </group>
      {mixer && (
        <group>
          <M g={hg.cyl(0.04, 0.042, 0.012)} m={mats.chrome} p={[x0, 0.006, 0]} />
          <M g={hg.cyl(0.0175, 0.0175, h - 0.08)} m={mats.chrome} p={[x0, (h - 0.08) / 2 + 0.01, 0]} />
          <M g={hg.cyl(0.021, 0.021, 0.07)} m={mats.chrome} p={[x0, h - 0.085, 0]} />
          <M
            g={hg.tube(
              [
                [x0, h - 0.09, 0],
                [x0, h - 0.035, 0],
                [x0 - 0.06, h - 0.012, 0],
                [x0 - 0.17, h - 0.03, 0],
                [x0 - 0.215, h - 0.085, 0],
                [x0 - 0.22, h - 0.11, 0],
              ],
              0.0125,
            )}
            m={mats.chrome}
          />
          <M g={hg.cyl(0.013, 0.013, 0.014)} m={mats.chrome} p={[x0 - 0.22, h - 0.118, 0]} />
          {/* Lever and the hand-shower cradle on the column. */}
          <M g={hg.block(0.012, 0.01, 0.07, 0.004)} m={mats.chrome} p={[x0 + 0.01, h - 0.06, 0.035]} r={[0.25, 0, 0]} />
          <M g={hg.block(0.03, 0.03, 0.04, 0.008)} m={mats.chrome} p={[x0, h - 0.42, 0.025]} />
          <HandShower mats={mats} p={[x0, h - 0.5, 0.045]} />
        </group>
      )}
    </group>
  )
}

export function Bathtub({ variant, size, mats }: PieceProps) {
  return variant === 'freestanding' ? <FreestandingBath size={size} mats={mats} /> : <BuiltBath size={size} mats={mats} />
}

/* ================================================================ showers */

function Tray({ w, d, mats }: { w: number; d: number; mats: HomeMats }) {
  const hg = useHG()
  const R = (y: number, a: number, b: number, r: number): Ring => ({ y, a, b, r })
  const t = 0.035
  const rings: Ring[] = [
    R(0, w / 2 - 0.002, d / 2 - 0.002, 0.006),
    R(t - 0.006, w / 2, d / 2, 0.006),
    R(t - 0.001, w / 2 - 0.003, d / 2 - 0.003, 0.006),
    R(t, w / 2 - 0.009, d / 2 - 0.009, 0.008),
    R(t - 0.0005, w / 2 - 0.05, d / 2 - 0.05, 0.03),
    R(t - 0.0065, 0.1, 0.1, 0.1),
    R(t - 0.0075, 0.075, 0.075, 0.075),
  ]
  return (
    <group>
      <M g={hg.loft('tray', rings, { shape: 'rr', capStart: true, capEnd: true })} m={mats.resin} />
      <M g={hg.cyl(0.06, 0.062, 0.003)} m={mats.chrome} p={[0, t - 0.0065, 0]} />
      <M g={hg.torus(0.045, 0.0012)} m={mats.cavity} p={[0, t - 0.0048, 0]} r={[Math.PI / 2, 0, 0]} cast={false} />
    </group>
  )
}

/** Thermostatic bar + riser with overhead head + hand shower on a slider, on the back wall. */
function ShowerSet({ mats, x, wallZ, h, rain }: { mats: HomeMats; x: number; wallZ: number; h: number; rain: boolean }) {
  const hg = useHG()
  const barY = 1.1
  const topY = Math.min(h - 0.12, 1.95)
  const rx = x + 0.11
  const slideY = Math.min(1.55, topY - 0.25)
  return (
    <group>
      <ThermoBar mats={mats} p={[x, barY, wallZ]} w={0.3} />
      {!rain && (
        <>
          {/* Riser pipe from the bar's right outlet to the overhead arm. */}
          <M g={hg.cyl(0.011, 0.011, topY - barY - 0.03)} m={mats.chrome} p={[rx, (topY + barY + 0.03) / 2, wallZ + 0.065]} />
          <M g={hg.block(0.03, 0.06, 0.07, 0.01)} m={mats.chrome} p={[rx, topY - 0.25, wallZ + 0.035]} />
          <M g={hg.tube([[rx, topY - 0.02, wallZ + 0.065], [rx, topY, wallZ + 0.1], [rx, topY + 0.004, wallZ + 0.3]], 0.011)} m={mats.chrome} />
          <group position={[rx, topY - 0.014, wallZ + 0.38]}>
            <M g={hg.cyl(0.125, 0.12, 0.012)} m={mats.chrome} />
            <M g={hg.cyl(0.11, 0.11, 0.001)} m={mats.rubber} p={[0, -0.0062, 0]} cast={false} />
          </group>
          {/* Slider with the hand shower. */}
          <M g={hg.block(0.04, 0.05, 0.04, 0.008)} m={mats.chrome} p={[rx, slideY, wallZ + 0.085]} />
        </>
      )}
      <HandShower mats={mats} p={rain ? [x + 0.25, 1.32, wallZ + 0.03] : [rx, slideY - 0.1, wallZ + 0.105]} r={[-0.18, 0, 0]} />
      {rain && <M g={hg.block(0.04, 0.05, 0.03, 0.008)} m={mats.chrome} p={[x + 0.25, 1.42, wallZ + 0.015]} />}
      {/* Shower hose: a loose loop from the bar outlet up to the handle. */}
      <M
        g={hg.tube(
          rain
            ? [
                [x, barY - 0.045, wallZ + 0.065],
                [x + 0.03, barY - 0.35, wallZ + 0.1],
                [x + 0.16, barY - 0.42, wallZ + 0.1],
                [x + 0.25, barY - 0.2, wallZ + 0.06],
                [x + 0.25, 1.32, wallZ + 0.03],
              ]
            : [
                [x, barY - 0.045, wallZ + 0.065],
                [x + 0.02, barY - 0.4, wallZ + 0.12],
                [rx + 0.04, barY - 0.45, wallZ + 0.14],
                [rx + 0.03, barY - 0.1, wallZ + 0.13],
                [rx, slideY - 0.1, wallZ + 0.11],
              ],
          0.0065,
        )}
        m={mats.chrome}
      />
      {rain && (
        <>
          <M g={hg.cyl(0.03, 0.03, 0.01)} m={mats.chrome} p={[x, topY, wallZ + 0.005]} r={[Math.PI / 2, 0, 0]} />
          <M g={hg.cyl(0.011, 0.011, 0.37)} m={mats.chrome} p={[x, topY, wallZ + 0.185]} r={[Math.PI / 2, 0, 0]} />
          <group position={[x, topY - 0.012, wallZ + 0.42]}>
            <M g={hg.block(0.3, 0.008, 0.3, 0.003)} m={mats.chrome} />
            <M g={hg.block(0.28, 0.001, 0.28, 0.0005)} m={mats.rubber} p={[0, -0.0042, 0]} cast={false} />
          </group>
        </>
      )}
    </group>
  )
}

export function Shower({ variant, size, mats }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const t = 0.035
  const gh = Math.min(2.0, h - t - 0.02)
  const gy = t + 0.002 + gh / 2
  const inset = 0.03
  const fz = d / 2 - inset
  if (variant === 'walkIn') {
    const pw = clamp(w - 0.35, 0.5, 1.0)
    const x1 = w / 2
    const x0 = x1 - pw
    return (
      <group>
        <Tray w={w} d={d} mats={mats} />
        <GlassPanel mats={mats} w={pw} h={gh} p={[x0 + pw / 2, gy, fz]} />
        {/* Wall profile and the stabiliser bar back to the wall. */}
        <M g={hg.block(0.022, gh, 0.03, 0.002)} m={mats.chrome} p={[x1 - 0.011, gy, fz]} />
        <M g={hg.cyl(0.0095, 0.0095, d - inset - 0.01)} m={mats.chrome} p={[x0 + 0.06, t + gh - 0.06, -inset / 2]} r={[Math.PI / 2, 0, 0]} />
        <M g={hg.block(0.04, 0.05, 0.03, 0.006)} m={mats.chrome} p={[x0 + 0.06, t + gh - 0.06, fz - 0.012]} />
        <M g={hg.cyl(0.025, 0.025, 0.012)} m={mats.chrome} p={[x0 + 0.06, t + gh - 0.06, -d / 2 + 0.006]} r={[Math.PI / 2, 0, 0]} />
        <ShowerSet mats={mats} x={-w / 2 + 0.38} wallZ={-d / 2} h={h} rain />
      </group>
    )
  }
  // Corner enclosure: walls at back and left; glass on the front and right.
  const doorW = clamp(w * 0.55, 0.45, 0.7)
  const fixedW = w - inset - doorW - 0.012
  const sx = w / 2 - inset
  return (
    <group>
      <Tray w={w} d={d} mats={mats} />
      {/* Side fixed panel. */}
      <GlassPanel mats={mats} w={d - inset} h={gh} p={[sx, gy, -inset / 2]} r={[0, Math.PI / 2, 0]} />
      <M g={hg.block(0.03, gh, 0.022, 0.002)} m={mats.chrome} p={[sx, gy, -d / 2 + 0.011]} />
      {/* Front fixed panel, glass-to-glass hinges, door. */}
      <GlassPanel mats={mats} w={fixedW} h={gh} p={[sx - fixedW / 2, gy, fz]} />
      {[0.25, gh - 0.25].map((yy) => (
        <M key={`c${yy}`} g={hg.block(0.03, 0.05, 0.03, 0.004)} m={mats.chrome} p={[sx - 0.01, t + yy, fz - 0.01]} />
      ))}
      <GlassPanel mats={mats} w={doorW} h={gh - 0.006} p={[-w / 2 + 0.012 + doorW / 2, gy + 0.003, fz]} />
      {[0.28, gh - 0.28].map((yy) => (
        <group key={yy} position={[sx - fixedW - 0.006, t + yy, fz]}>
          <M g={hg.block(0.085, 0.055, 0.024, 0.004)} m={mats.chrome} />
          <M g={hg.cyl(0.008, 0.008, 0.064)} m={mats.chrome} />
        </group>
      ))}
      {/* Wall profile on the closing side, with its magnetic seal. */}
      <M g={hg.block(0.012, gh, 0.03, 0.002)} m={mats.chrome} p={[-w / 2 + 0.006, gy, fz]} />
      {/* Pull handle, both faces. */}
      {[1, -1].map((s) => (
        <group key={`h${s}`} position={[-w / 2 + 0.09, t + 1.05, fz + s * 0.004]}>
          <M g={hg.cyl(0.0095, 0.0095, 0.32)} m={mats.chrome} p={[0, 0, s * 0.045]} />
          {[-1, 1].map((e) => (
            <M key={e} g={hg.cyl(0.006, 0.006, 0.045)} m={mats.chrome} p={[0, e * 0.12, s * 0.0225]} r={[Math.PI / 2, 0, 0]} />
          ))}
        </group>
      ))}
      {/* Drip seal along the door bottom. */}
      <mesh geometry={hg.box()} material={mats.frosted} position={[-w / 2 + 0.012 + doorW / 2, t + 0.012, fz + 0.006]} scale={[doorW - 0.01, 0.018, 0.004]} />
      <ShowerSet mats={mats} x={-w / 2 + Math.min(0.32, w * 0.35)} wallZ={-d / 2} h={h} rain={false} />
    </group>
  )
}
