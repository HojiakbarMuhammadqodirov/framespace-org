import type { ReactElement } from 'react'
import * as THREE from 'three'

import { BarHandle } from './bathroom'
import type { Ring } from './geometry'
import type { HomeMats } from './materials'
import { KitchenMixer, M, useHG } from './parts'
import type { PieceProps } from './types'

const clamp = THREE.MathUtils.clamp

/* ============================================================== washer */

export function Washer({ size, mats }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const front = d / 2 - 0.035
  const bodyD = d - 0.035
  const foot = 0.012
  const panelH = 0.12
  const doorY = foot + (h - foot - panelH) * 0.5 + 0.005
  const Ro = clamp(Math.min(w * 0.36, (h - panelH) * 0.29), 0.15, 0.24)
  const ringW = 0.05
  const Ri = Ro - ringW
  // Door ring: a white bezel with a rolled outer edge, axis along +Z.
  const bezel = hg.lathe('wbezel', [
    [Ro - 0.002, 0.0],
    [Ro, 0.014],
    [Ro - 0.003, 0.026],
    [Ro - 0.012, 0.03],
    [Ri + 0.006, 0.024],
    [Ri, 0.016],
    [Ri - 0.002, 0.0],
  ])
  const glassDome = hg.lathe('wglass', [
    [Ri + 0.002, 0.0],
    [Ri * 0.95, 0.008],
    [Ri * 0.6, 0.016],
    [0, 0.02],
  ])
  const gasket = hg.lathe('wgasket', [
    [Ri + 0.004, 0.0],
    [Ri - 0.012, -0.01],
    [Ri - 0.02, -0.03],
    [Ri - 0.01, -0.05],
    [Ri - 0.012, -0.06],
  ])
  return (
    <group>
      {/* Cabinet, separate top lid, recessed kick strip, feet. */}
      <M g={hg.block(w - 0.004, h - foot - 0.022, bodyD, 0.012)} m={mats.enamel} p={[0, foot + (h - foot - 0.022) / 2, -d / 2 + bodyD / 2]} />
      <M g={hg.block(w, 0.02, bodyD + 0.004, 0.006)} m={mats.enamel} p={[0, h - 0.01, -d / 2 + bodyD / 2 + 0.002]} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <M key={`${sx}${sz}`} g={hg.cyl(0.02, 0.022, foot)} m={mats.plasticDark} p={[sx * (w / 2 - 0.05), foot / 2, sz * (bodyD / 2 - 0.05) - 0.0175]} />
        )),
      )}
      {/* Control panel. */}
      <group position={[0, h - 0.022 - panelH / 2, front]}>
        <M g={hg.block(w - 0.02, panelH - 0.01, 0.006, 0.003)} m={mats.enamel} p={[0, 0, 0.003]} />
        {/* Detergent drawer with a finger pull underneath. */}
        <M g={hg.block(0.17, 0.082, 0.014, 0.004)} m={mats.plastic} p={[-w / 2 + 0.11, 0.0, 0.008]} />
        <M g={hg.block(0.07, 0.006, 0.004, 0.002)} m={mats.cavity} p={[-w / 2 + 0.11, -0.036, 0.0155]} cast={false} />
        {/* Display window with lit digits and touch keys. */}
        <M g={hg.block(0.12, 0.05, 0.004, 0.003)} m={mats.blackGlass} p={[0.035, 0.006, 0.008]} />
        {[0, 1, 2, 3].map((k) => (
          <M key={k} g={hg.block(0.011, 0.018, 0.0008, 0.0004)} m={mats.display} p={[0.0 + k * 0.016, 0.01, 0.0102]} cast={false} />
        ))}
        <M g={hg.block(0.03, 0.004, 0.0008, 0.0004)} m={mats.display} p={[0.075, 0.016, 0.0102]} cast={false} />
        {[0, 1, 2, 3].map((k) => (
          <M key={`b${k}`} g={hg.cyl(0.0065, 0.0065, 0.004, 16)} m={mats.plastic} p={[-0.0 + k * 0.025, -0.033, 0.008]} r={[Math.PI / 2, 0, 0]} />
        ))}
        {/* Programme dial in a chrome ring, with tick marks. */}
        <group position={[w / 2 - 0.1, 0, 0.006]}>
          <M g={hg.torus(0.034, 0.0035)} m={mats.chrome} p={[0, 0, 0.002]} />
          <M g={hg.cyl(0.027, 0.029, 0.022)} m={mats.plastic} p={[0, 0, 0.011]} r={[Math.PI / 2, 0, 0]} />
          <M g={hg.block(0.004, 0.02, 0.003, 0.001)} m={mats.plasticDark} p={[0, 0.01, 0.0225]} cast={false} />
          {Array.from({ length: 11 }, (_, k) => {
            const a = Math.PI * (1.25 - (k / 10) * 1.5)
            return (
              <M key={k} g={hg.block(0.002, 0.007, 0.0008, 0.0003)} m={mats.print} p={[Math.cos(a) * 0.044, Math.sin(a) * 0.044, 0.0005]} r={[0, 0, a - Math.PI / 2]} cast={false} />
            )
          })}
        </group>
      </group>
      {/* Porthole door. */}
      <group position={[0, doorY, front]} rotation={[Math.PI / 2, 0, 0]}>
        <group>
          {/* Lathe axis is Y; rotated so its +Y points out of the machine. */}
          <M g={bezel} m={mats.enamel} />
          <M g={hg.torus(Ri + 0.003, 0.0045)} m={mats.chrome} p={[0, 0.018, 0]} r={[Math.PI / 2, 0, 0]} />
          <mesh geometry={glassDome} material={mats.smoked} position={[0, 0.004, 0]} renderOrder={2} />
          <M g={gasket} m={mats.rubber} />
          <M g={hg.cyl(Ri - 0.012, Ri - 0.012, 0.2, undefined, true)} m={mats.steel} p={[0, -0.16, 0]} />
          <M g={hg.cyl(Ri - 0.012, Ri - 0.012, 0.004)} m={mats.steel} p={[0, -0.26, 0]} />
          {/* Recessed door handle on the right of the bezel. */}
          <M g={hg.block(0.022, 0.012, 0.08, 0.004)} m={mats.plasticDark} p={[Ro - 0.022, 0.024, 0]} />
        </group>
      </group>
      {/* Service flap at the bottom left. */}
      <M g={hg.block(0.12, 0.06, 0.003, 0.003)} m={mats.enamel} p={[-w / 2 + 0.1, foot + 0.06, front + 0.0015]} />
    </group>
  )
}

/* ============================================================== kitchen */

type UnitKind = 'drawerDoor' | 'drawers' | 'sink' | 'oven'

function unitKinds(variant: string, n: number): UnitKind[] {
  const kinds: UnitKind[] = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'drawerDoor' : 'drawers'))
  const mid = Math.floor((n - 1) / 2)
  if (variant === 'sink') kinds[mid] = 'sink'
  if (variant === 'hob') kinds[mid] = 'oven'
  return kinds
}

export function Kitchen({ variant, size, mats, finish }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const topT = 0.038
  const topY = h - topT
  const plinthH = clamp(h * 0.11, 0.08, 0.15)
  const frontT = 0.019
  const frontZ = d / 2 - 0.02
  const carcD = frontZ - frontT + d / 2
  const g = 0.003
  const n = Math.max(1, Math.round(w / 0.6))
  const uw = w / n
  const kinds = unitKinds(variant, n)
  const Hc = topY - plinthH
  const drawerH = Math.min(0.145, Hc * 0.2)

  const holes: Array<{ x: number; z: number; a: number; b: number; r: number }> = []
  const sinkI = kinds.indexOf('sink')
  const ovenI = kinds.indexOf('oven')
  const ux = (i: number) => -w / 2 + uw * (i + 0.5)
  const sinkA = clamp(uw / 2 - 0.08, 0.14, 0.3)
  const sinkB = clamp(d / 2 - 0.11, 0.14, 0.21)
  const sinkZ = 0.02
  if (sinkI >= 0) holes.push({ x: ux(sinkI), z: sinkZ, a: sinkA + 0.012, b: sinkB + 0.012, r: 0.03 })
  const hobA = Math.min(0.29, uw / 2 - 0.01)
  const hobB = Math.min(0.26, d / 2 - 0.035)
  if (ovenI >= 0) holes.push({ x: ux(ovenI), z: 0.0, a: hobA + 0.001, b: hobB + 0.001, r: 0.004 })

  const fronts: ReactElement[] = []
  const front = (key: string, x: number, y0: number, fw: number, fh: number) =>
    fronts.push(<M key={key} g={hg.block(fw - g, fh - g, frontT, 0.0015)} m={finish} p={[x, y0 + fh / 2, frontZ - frontT / 2]} />)
  const hbar = (key: string, x: number, y: number, fw: number) =>
    fronts.push(<BarHandle key={key} m={mats.steel} len={fw > 0.5 ? 0.32 : fw > 0.35 ? 0.192 : 0.128} p={[x, y, frontZ]} />)
  const vbar = (key: string, x: number, y: number) => fronts.push(<BarHandle key={key} m={mats.steel} len={0.192} p={[x, y, frontZ]} vertical />)

  const door = (key: string, cx: number, y0: number, dw: number, dh: number, hingeLeft: boolean, top: number) => {
    if (dw > 0.62) {
      front(`${key}L`, cx - dw / 4, y0, dw / 2, dh)
      front(`${key}R`, cx + dw / 4, y0, dw / 2, dh)
      vbar(`${key}hL`, cx - 0.05, top - 0.14)
      vbar(`${key}hR`, cx + 0.05, top - 0.14)
    } else {
      front(key, cx, y0, dw, dh)
      vbar(`${key}h`, cx + (hingeLeft ? 1 : -1) * (dw / 2 - 0.05), top - 0.14)
    }
  }

  kinds.forEach((k, i) => {
    const cx = ux(i)
    const y0 = plinthH
    if (k === 'drawerDoor') {
      front(`d${i}`, cx, topY - drawerH, uw, drawerH)
      hbar(`dh${i}`, cx, topY - drawerH / 2, uw)
      door(`door${i}`, cx, y0, uw, Hc - drawerH, i % 4 === 0, topY - drawerH)
    } else if (k === 'drawers') {
      const rest = (Hc - drawerH) / 2
      front(`a${i}`, cx, topY - drawerH, uw, drawerH)
      front(`b${i}`, cx, y0 + rest, uw, rest)
      front(`c${i}`, cx, y0, uw, rest)
      hbar(`ah${i}`, cx, topY - drawerH / 2, uw)
      hbar(`bh${i}`, cx, y0 + rest * 2 - 0.045, uw)
      hbar(`ch${i}`, cx, y0 + rest - 0.045, uw)
    } else if (k === 'sink') {
      door(`s${i}`, cx, y0, uw, Hc, true, topY)
    } else {
      // Built-in oven (595 mm module) under the hob, a pan drawer below.
      const ovenH = Math.min(0.595, Hc - 0.1)
      const oy = topY - ovenH - 0.004
      const ow = Math.min(0.595, uw - 0.005)
      fronts.push(
        <group key={`ov${i}`} position={[cx, oy, frontZ]}>
          <M g={hg.block(ow, ovenH, 0.022, 0.003)} m={mats.steel} p={[0, ovenH / 2, -0.011]} />
          <M g={hg.block(ow - 0.004, ovenH - 0.1, 0.02, 0.003)} m={mats.blackGlass} p={[0, (ovenH - 0.1) / 2 + 0.004, 0.002]} />
          <M g={hg.block(ow * 0.62, (ovenH - 0.1) * 0.5, 0.001, 0.002)} m={mats.smoked} p={[0, (ovenH - 0.1) * 0.5, 0.0125]} cast={false} />
          <M g={hg.block(0.12, 0.028, 0.002, 0.002)} m={mats.blackGlass} p={[0, ovenH - 0.048, 0.001]} />
          {[0, 1, 2].map((k2) => (
            <M key={k2} g={hg.block(0.008, 0.013, 0.0006, 0.0003)} m={mats.display} p={[-0.015 + k2 * 0.012, ovenH - 0.048, 0.0022]} cast={false} />
          ))}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * ow * 0.3, ovenH - 0.048, 0.0]}>
              <M g={hg.cyl(0.02, 0.021, 0.022)} m={mats.steel} p={[0, 0, 0.011]} r={[Math.PI / 2, 0, 0]} />
              <M g={hg.block(0.004, 0.026, 0.006, 0.0015)} m={mats.steel} p={[0, 0, 0.024]} />
            </group>
          ))}
          <BarHandle m={mats.steel} len={ow * 0.82} p={[0, ovenH - 0.125, 0.012]} />
        </group>,
      )
      const drH = oy - y0
      if (drH > 0.06) {
        front(`od${i}`, cx, y0, uw, drH)
        hbar(`odh${i}`, cx, y0 + drH - 0.04, uw)
      }
    }
  })

  return (
    <group>
      {/* Recessed plinth and the carcass run (end panels in the finish). */}
      <M g={hg.block(w - 0.004, plinthH, 0.018, 0.002)} m={finish} p={[0, plinthH / 2, frontZ - 0.07]} />
      <M g={hg.block(w - 0.002, plinthH, 0.02, 0.001)} m={mats.cavity} p={[0, plinthH / 2, frontZ - 0.09]} cast={false} />
      <M g={hg.block(w - 0.002, Hc, carcD, 0.002)} m={finish} p={[0, plinthH + Hc / 2, -d / 2 + carcD / 2]} />
      {[-1, 1].map((s) => (
        <M key={s} g={hg.block(0.018, plinthH, carcD - 0.07, 0.001)} m={finish} p={[s * (w / 2 - 0.01), plinthH / 2, -d / 2 + (carcD - 0.07) / 2]} />
      ))}
      {fronts}
      {/* Worktop with cut-outs. */}
      <M g={hg.slab(w, d, topT, 0.003, 0.003, holes)} m={mats.worktop} p={[0, topY, 0]} />
      {sinkI >= 0 && <Sink mats={mats} x={ux(sinkI)} z={sinkZ} a={sinkA} b={sinkB} top={h} />}
      {ovenI >= 0 && <Hob mats={mats} x={ux(ovenI)} a={hobA} b={hobB} top={h} />}
    </group>
  )
}

function Sink({ mats, x, z, a, b, top }: { mats: HomeMats; x: number; z: number; a: number; b: number; top: number }) {
  const hg = useHG()
  const depth = 0.18
  const R = (y: number, aa: number, bb: number, r: number): Ring => ({ y: top + y, a: aa, b: bb, r })
  const fl = 0.035
  const rings: Ring[] = [
    R(-0.0005, a + fl, b + fl, 0.035),
    R(0.0025, a + fl - 0.002, b + fl - 0.002, 0.034),
    R(0.0035, a + fl - 0.008, b + fl - 0.008, 0.03),
    R(0.0035, a + 0.008, b + 0.008, 0.028),
    R(0.0015, a + 0.001, b + 0.001, 0.026),
    R(-0.006, a, b, 0.025),
    R(-depth + 0.01, a - 0.004, b - 0.004, 0.022),
    R(-depth + 0.001, a - 0.012, b - 0.012, 0.016),
    R(-depth, a - 0.02, b - 0.02, 0.012),
  ]
  return (
    <group>
      <M g={hg.loft('sink', rings, { shape: 'rr', capEnd: true })} m={mats.steel} p={[x, 0, z]} />
      <M g={hg.cyl(0.042, 0.044, 0.006)} m={mats.steel} p={[x, top - depth + 0.003, z]} />
      <M g={hg.torus(0.03, 0.002)} m={mats.cavity} p={[x, top - depth + 0.0062, z]} r={[Math.PI / 2, 0, 0]} cast={false} />
      <KitchenMixer mats={mats} m={mats.steel} p={[x, top, z - b - fl - 0.012]} reach={Math.min(0.24, b + fl)} />
    </group>
  )
}

function Hob({ mats, x, a, b, top }: { mats: HomeMats; x: number; a: number; b: number; top: number }) {
  const hg = useHG()
  const zones: Array<[number, number, number]> = [
    [-a * 0.48, -b * 0.42, 0.095],
    [-a * 0.48, b * 0.36, 0.08],
    [a * 0.48, -b * 0.42, 0.08],
    [a * 0.48, b * 0.36, 0.1],
  ]
  return (
    <group position={[x, 0, 0]}>
      <M g={hg.slab(a * 2, b * 2, 0.006, 0.004, 0.002)} m={mats.blackGlass} p={[0, top - 0.006, 0]} />
      {zones.map(([zx, zz, r], k) => (
        <group key={k} position={[zx, top + 0.0003, zz]} rotation={[Math.PI / 2, 0, 0]}>
          <M g={hg.torus(r, 0.0012)} m={mats.print} cast={false} />
          <M g={hg.torus(r * 0.55, 0.0008)} m={mats.print} cast={false} />
        </group>
      ))}
      {/* Touch slider strip along the front edge. */}
      <M g={hg.block(a * 0.9, 0.0006, 0.012, 0.0003)} m={mats.print} p={[0, top + 0.0003, b - 0.03]} cast={false} />
      {[-1, 1].map((s) => (
        <M key={s} g={hg.cyl(0.006, 0.006, 0.0006, 16)} m={mats.print} p={[s * a * 0.6, top + 0.0003, b - 0.03]} cast={false} />
      ))}
    </group>
  )
}

/* =============================================================== fridge */

export function Fridge({ variant, size, mats, finish }: PieceProps) {
  const hg = useHG()
  const { w, d, h } = size
  const steel = variant === 'steel'
  const doorMat = steel ? mats.steel : finish
  const sideMat = steel ? mats.steel : finish
  const kick = 0.03
  const doorT = 0.055
  const bodyD = d - doorT - 0.005
  const front = -d / 2 + bodyD
  const freezerH = clamp((h - kick) * 0.38, 0.4, 0.8)
  const gap = 0.004
  const handleW = 0.028
  const doorW = w - 0.004 - handleW
  const fridgeH = h - kick - freezerH - gap
  const doors: Array<[number, number]> = [
    [kick, freezerH],
    [kick + freezerH + gap, fridgeH],
  ]
  return (
    <group>
      <M g={hg.block(w - 0.004, h - kick - 0.004, bodyD, 0.008)} m={sideMat} p={[0, kick + (h - kick - 0.004) / 2, -d / 2 + bodyD / 2]} />
      <M g={hg.block(w - 0.06, kick, 0.02, 0.002)} m={mats.plasticDark} p={[0, kick / 2, front - 0.03]} />
      {[-1, 1].map((s) => (
        <M key={s} g={hg.cyl(0.018, 0.02, kick)} m={mats.plasticDark} p={[s * (w / 2 - 0.05), kick / 2, front - 0.06]} />
      ))}
      {doors.map(([y0, dh], k) => (
        <group key={k}>
          <M g={hg.block(doorW, dh - 0.002, doorT, 0.01)} m={doorMat} p={[-w / 2 + 0.002 + doorW / 2, y0 + dh / 2, front + doorT / 2]} />
          {/* Integrated vertical grip: a recessed channel on the opening edge. */}
          <M g={hg.block(handleW, dh - 0.002, doorT - 0.018, 0.004)} m={doorMat} p={[w / 2 - 0.002 - handleW / 2, y0 + dh / 2, front + (doorT - 0.018) / 2]} />
          <M g={hg.block(handleW * 0.6, dh - 0.03, 0.004, 0.002)} m={mats.cavity} p={[w / 2 - 0.004 - handleW / 2, y0 + dh / 2, front + doorT - 0.02]} cast={false} />
          <M g={hg.block(0.006, dh - 0.002, doorT - 0.004, 0.002)} m={mats.steel} p={[w / 2 - handleW - 0.002, y0 + dh / 2, front + doorT / 2 - 0.001]} />
        </group>
      ))}
      {/* Dark shadow line between the two doors. */}
      <M g={hg.block(w - 0.01, gap + 0.002, 0.01, 0.001)} m={mats.cavity} p={[0, kick + freezerH + gap / 2, front + 0.004]} cast={false} />
      {/* Small display on the fridge door. */}
      <M g={hg.block(0.07, 0.022, 0.002, 0.002)} m={mats.blackGlass} p={[w / 2 - handleW - 0.07, h - 0.09, front + doorT + 0.001]} />
    </group>
  )
}
