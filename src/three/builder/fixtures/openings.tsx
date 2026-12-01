import type { ReactElement } from 'react'
import type * as THREE from 'three'

import { useGeo } from '../../furniture/models'
import { handleFor, type FixtureFinish, type FixtureMats } from './materials'
import { Bx, Cyl, Sph, halfRing } from './parts'

/**
 * Windows, doors and cased openings, built into a real hole through the wall.
 *
 * Local frame: origin at the bottom-centre of the hole on the wall's inner
 * face; +X along the wall, +Y up, +Z into the room; the wall body is
 * -wallT ≤ z ≤ 0 and the hole is x ∈ [-w/2, w/2], y ∈ [0, h].
 */

export interface OpeningProps {
  variant: string
  w: number
  h: number
  wallT: number
  finish: FixtureFinish
  mats: FixtureMats
  glass: THREE.Material
  tier: 'high' | 'low'
}

/* ================================================================ windows */

export const WINDOW_VARIANTS = ['casement', 'single', 'triple', 'picture', 'french'] as const

interface Section {
  a: number
  b: number
  kind: 'sash' | 'fixed'
  hinge: 'l' | 'r'
  handle: boolean
}

interface GlazingProps {
  x0: number
  x1: number
  y0: number
  y1: number
  /** Room-side face of the glazing beads. */
  zFront: number
  zGlass: number
  fH: THREE.Material
  fV: THREE.Material
  mats: FixtureMats
  glass: THREE.Material
  order: number
  hi: boolean
  bead?: number
}

/** A glass unit held by glazing beads, with the black gasket line. */
function Glazing({ x0, x1, y0, y1, zFront, zGlass, fH, fV, mats, glass, order, hi, bead = 0.02 }: GlazingProps) {
  const geo = useGeo()
  const bd = Math.max(0.008, Math.min(0.022, zFront - zGlass - 0.002))
  const zb = zFront - bd
  const gk = 0.0035
  return (
    <>
      <Bx x0={x0} x1={x1} y0={y1 - bead} y1={y1} z0={zb} z1={zFront} m={fH} r={0.005} />
      <Bx x0={x0} x1={x1} y0={y0} y1={y0 + bead} z0={zb} z1={zFront} m={fH} r={0.005} />
      <Bx x0={x0} x1={x0 + bead} y0={y0 + bead} y1={y1 - bead} z0={zb} z1={zFront} m={fV} r={0.005} />
      <Bx x0={x1 - bead} x1={x1} y0={y0 + bead} y1={y1 - bead} z0={zb} z1={zFront} m={fV} r={0.005} />
      {hi && (
        <>
          <Bx x0={x0 + bead} x1={x1 - bead} y0={y1 - bead - gk} y1={y1 - bead} z0={zGlass} z1={zb + 0.004} m={mats.seal} />
          <Bx x0={x0 + bead} x1={x1 - bead} y0={y0 + bead} y1={y0 + bead + gk} z0={zGlass} z1={zb + 0.004} m={mats.seal} />
          <Bx x0={x0 + bead} x1={x0 + bead + gk} y0={y0 + bead} y1={y1 - bead} z0={zGlass} z1={zb + 0.004} m={mats.seal} />
          <Bx x0={x1 - bead - gk} x1={x1 - bead} y0={y0 + bead} y1={y1 - bead} z0={zGlass} z1={zb + 0.004} m={mats.seal} />
        </>
      )}
      <mesh
        geometry={geo.plane()}
        material={glass}
        position={[(x0 + x1) / 2, (y0 + y1) / 2, zGlass]}
        scale={[x1 - x0 - 0.004, y1 - y0 - 0.004, 1]}
        renderOrder={order}
      />
    </>
  )
}

/** uPVC / aluminium window handle: rose plate and a lever hanging down. */
function WindowHandle({ x, y, z, m }: { x: number; y: number; z: number; m: THREE.Material }) {
  return (
    <group position={[x, y, z]}>
      <Bx x0={-0.0145} x1={0.0145} y0={-0.04} y1={0.036} z0={0} z1={0.011} m={m} r={0.005} />
      <Cyl p={[0, 0, 0.018]} r={0.0095} len={0.016} axis="z" m={m} />
      <Bx x0={-0.0105} x1={0.0105} y0={-0.125} y1={0.012} z0={0.019} z1={0.035} m={m} r={0.0075} cast />
    </group>
  )
}

interface SashProps {
  x0: number
  x1: number
  y0: number
  y1: number
  zS: number
  sd: number
  sw: number
  swb: number
  hinge: 'l' | 'r'
  handle: boolean
  handleY: number
  fH: THREE.Material
  fV: THREE.Material
  hm: THREE.Material
  mats: FixtureMats
  glass: THREE.Material
  order: number
  hi: boolean
}

/** An opening sash: profile, glazing, handle on the lock side, hinge knuckles. */
function Sash(p: SashProps) {
  const { x0, x1, y0, y1, zS, sd, sw, swb, fH, fV } = p
  const z0 = zS - sd
  const r = 0.007
  const hx = p.hinge === 'l' ? x0 : x1
  return (
    <>
      <Bx x0={x0} x1={x1} y0={y1 - sw} y1={y1} z0={z0} z1={zS} m={fH} r={r} cast />
      <Bx x0={x0} x1={x1} y0={y0} y1={y0 + swb} z0={z0} z1={zS} m={fH} r={r} cast />
      <Bx x0={x0} x1={x0 + sw} y0={y0 + swb - 0.01} y1={y1 - sw + 0.01} z0={z0} z1={zS - 0.0005} m={fV} r={r} cast />
      <Bx x0={x1 - sw} x1={x1} y0={y0 + swb - 0.01} y1={y1 - sw + 0.01} z0={z0} z1={zS - 0.0005} m={fV} r={r} cast />
      <Glazing
        x0={x0 + sw - 0.002}
        x1={x1 - sw + 0.002}
        y0={y0 + swb - 0.002}
        y1={y1 - sw + 0.002}
        zFront={zS - 0.005}
        zGlass={zS - sd * 0.55}
        fH={fH}
        fV={fV}
        mats={p.mats}
        glass={p.glass}
        order={p.order}
        hi={p.hi}
        bead={0.018}
      />
      {p.handle && (
        <WindowHandle x={p.hinge === 'l' ? x1 - sw / 2 : x0 + sw / 2} y={p.handleY} z={zS} m={p.hm} />
      )}
      {p.hi &&
        [y0 + 0.07, y1 - 0.07].map((y) => (
          <Cyl key={y} p={[hx + (p.hinge === 'l' ? -0.001 : 0.001), y, zS - 0.006]} r={0.0065} len={0.055} m={fV} />
        ))}
    </>
  )
}

export function WindowModel({ variant, w, h, wallT, finish, mats, glass, tier }: OpeningProps) {
  const v = (WINDOW_VARIANTS as readonly string[]).includes(variant) ? variant : 'casement'
  const hi = tier === 'high'
  const order = hi ? 1 : 0
  const fH = mats.finish[finish]
  const fV = mats.finishV[finish]
  const hm = mats.handle[handleFor(finish)]
  const french = v === 'french'

  const L = 0.012 // plaster return over the frame
  const fd = Math.min(0.07, Math.max(0.04, wallT - 0.03)) // frame depth
  const zc = -wallT / 2
  const zF = zc + fd / 2
  const zB = zc - fd / 2
  const ff = v === 'picture' ? 0.048 : 0.062 // frame face
  const ffb = french ? 0.04 : ff
  const x0 = -w / 2 + L
  const x1 = w / 2 - L
  const y0 = 0
  const y1 = h - L
  const ix0 = x0 + ff
  const ix1 = x1 - ff
  const iy0 = y0 + ffb
  const iy1 = y1 - ff
  const mw = 0.072 // mullion
  const iw = ix1 - ix0

  // Lay out sashes / fixed lights and the mullions between them.
  let secs: Section[] = []
  let mullions: number[] = []
  if (v === 'picture') {
    secs = [{ a: ix0, b: ix1, kind: 'fixed', hinge: 'l', handle: false }]
  } else if (v === 'single' || (v === 'casement' && iw < 0.75)) {
    secs = [{ a: ix0, b: ix1, kind: 'sash', hinge: 'l', handle: true }]
  } else if (v === 'triple' && iw > 1.0) {
    const third = (iw - mw * 2) / 3
    const m1 = ix0 + third + mw / 2
    const m2 = ix1 - third - mw / 2
    mullions = [m1, m2]
    secs = [
      { a: ix0, b: m1 - mw / 2, kind: 'sash', hinge: 'l', handle: true },
      { a: m1 + mw / 2, b: m2 - mw / 2, kind: 'fixed', hinge: 'l', handle: false },
      { a: m2 + mw / 2, b: ix1, kind: 'sash', hinge: 'r', handle: true },
    ]
  } else if (french) {
    secs = [
      { a: ix0, b: -0.0015, kind: 'sash', hinge: 'l', handle: false },
      { a: 0.0015, b: ix1, kind: 'sash', hinge: 'r', handle: true },
    ]
  } else {
    mullions = [0]
    secs = [
      { a: ix0, b: -mw / 2, kind: 'sash', hinge: 'l', handle: true },
      { a: mw / 2, b: ix1, kind: 'sash', hinge: 'r', handle: true },
    ]
  }

  const ov = 0.008 // sash laps over the frame rebate
  const sd = Math.min(0.074, fd + 0.004)
  const zS = zF + 0.01
  const sw = french ? 0.08 : 0.068
  const swb = french ? 0.12 : 0.068
  const board = finish === 'white' || finish === 'oak' || finish === 'walnut' ? fH : mats.board
  const sillDrop = Math.min(0.02, 0.03)
  const outZ = -wallT - 0.035

  return (
    <group>
      {/* Plastered reveal: both jambs and the head, full wall depth. */}
      <Bx x0={-w / 2} x1={-w / 2 + L} y0={0} y1={h} z0={-wallT} z1={0} m={mats.reveal} />
      <Bx x0={w / 2 - L} x1={w / 2} y0={0} y1={h} z0={-wallT} z1={0} m={mats.reveal} />
      <Bx x0={-w / 2} x1={w / 2} y0={h - L} y1={h} z0={-wallT} z1={0} m={mats.reveal} />

      {/* Outer frame. */}
      <Bx x0={x0} x1={x1} y0={y1 - ff} y1={y1} z0={zB} z1={zF} m={fH} r={0.004} cast />
      <Bx x0={x0} x1={x1} y0={y0} y1={y0 + ffb} z0={zB} z1={zF} m={fH} r={0.004} cast />
      <Bx x0={x0} x1={x0 + ff} y0={y0 + ffb} y1={y1 - ff} z0={zB} z1={zF} m={fV} r={0.004} cast />
      <Bx x0={x1 - ff} x1={x1} y0={y0 + ffb} y1={y1 - ff} z0={zB} z1={zF} m={fV} r={0.004} cast />
      {mullions.map((mx) => (
        <Bx key={mx} x0={mx - mw / 2} x1={mx + mw / 2} y0={iy0} y1={iy1} z0={zB} z1={zF} m={fV} r={0.004} cast />
      ))}

      {secs.map((s, i) =>
        s.kind === 'fixed' ? (
          <Glazing
            key={i}
            x0={s.a}
            x1={s.b}
            y0={iy0}
            y1={iy1}
            zFront={zF - 0.002}
            zGlass={zc}
            fH={fH}
            fV={fV}
            mats={mats}
            glass={glass}
            order={order}
            hi={hi}
            bead={v === 'picture' ? 0.016 : 0.02}
          />
        ) : (
          <Sash
            key={i}
            x0={french && s.hinge === 'r' ? s.a : s.a - ov}
            x1={french && s.hinge === 'l' ? s.b : s.b + ov}
            y0={iy0 - ov}
            y1={iy1 + ov}
            zS={zS}
            sd={sd}
            sw={sw}
            swb={swb}
            hinge={s.hinge}
            handle={s.handle}
            handleY={french ? Math.min(1.05, h * 0.5) : (iy0 + iy1) / 2}
            fH={fH}
            fV={fV}
            hm={hm}
            mats={mats}
            glass={glass}
            order={order}
            hi={hi}
          />
        ),
      )}
      {/* French doors: astragal over the meeting stiles. */}
      {french && <Bx x0={-0.018} x1={0.018} y0={iy0} y1={iy1} z0={zS - 0.01} z1={zS + 0.006} m={fV} r={0.004} cast />}

      {french ? (
        <>
          {/* Low threshold plate inside, aluminium sill outside. */}
          <Bx x0={-w / 2 + L} x1={w / 2 - L} y0={0} y1={0.012} z0={zF} z1={0.012} m={fH} r={0.003} />
          <Bx x0={-w / 2} x1={w / 2} y0={-0.01} y1={0.02} z0={outZ} z1={zB + 0.002} m={mats.alu} r={0.003} />
        </>
      ) : (
        <>
          {/* Interior window board, with horns past the reveal. */}
          <Bx x0={-w / 2} x1={w / 2} y0={-0.005} y1={0.026} z0={zF - 0.004} z1={0.001} m={board} r={0.002} recv />
          <Bx x0={-w / 2 - 0.035} x1={w / 2 + 0.035} y0={-0.008} y1={0.026} z0={0} z1={0.04} m={board} r={0.004} cast />
          {/* Pressed aluminium outside sill, falling away from the frame. */}
          <group position={[0, 0.026, zB + 0.004]} rotation={[-0.09, 0, 0]}>
            <Bx x0={-w / 2} x1={w / 2} y0={-0.026} y1={0} z0={outZ - zB - 0.004} z1={0} m={mats.alu} r={0.002} />
            <Bx x0={-w / 2} x1={w / 2} y0={-0.05} y1={-sillDrop} z0={outZ - zB - 0.008} z1={outZ - zB - 0.004} m={mats.alu} r={0.001} />
          </group>
        </>
      )}
    </group>
  )
}

/* ================================================================== doors */

export const DOOR_VARIANTS = ['panel', 'flush', 'glazed', 'double', 'sliding', 'entrance'] as const

interface Hardware {
  hm: THREE.Material
  mats: FixtureMats
}

/** Lever on a round rose, pointing toward the hinge side (local -X when s = -1). */
function Lever({ s, m, mats, keyRose = true }: { s: number; m: THREE.Material; mats: FixtureMats; keyRose?: boolean }) {
  return (
    <>
      <Cyl p={[0, 0, 0.0045]} r={0.026} len={0.009} axis="z" m={m} />
      <Cyl p={[0, 0, 0.032]} r={0.0095} len={0.046} axis="z" m={m} />
      <Sph p={[0, 0, 0.056]} r={0.0098} m={m} />
      <Cyl p={[s * 0.064, 0, 0.056]} r={0.0095} len={0.128} axis="x" m={m} cast />
      <Sph p={[s * 0.128, 0, 0.056]} r={0.0095} m={m} />
      {keyRose && (
        <>
          <Cyl p={[0, -0.09, 0.0045]} r={0.024} len={0.009} axis="z" m={m} />
          <Bx x0={-0.0022} x1={0.0022} y0={-0.1} y1={-0.087} z0={0.008} z1={0.0095} m={mats.dark} r={0.0008} />
          <Cyl p={[0, -0.085, 0.0088]} r={0.0038} len={0.0016} axis="z" m={mats.dark} />
        </>
      )}
    </>
  )
}

/** Entrance-door long plate with lever and profile cylinder (3-point lock). */
function LockPlate({ s, m, mats }: { s: number; m: THREE.Material; mats: FixtureMats }) {
  return (
    <>
      <Bx x0={-0.022} x1={0.022} y0={-0.125} y1={0.115} z0={0} z1={0.011} m={m} r={0.008} />
      <Cyl p={[0, 0, 0.032]} r={0.0105} len={0.044} axis="z" m={m} />
      <Sph p={[0, 0, 0.056]} r={0.0108} m={m} />
      <Cyl p={[s * 0.066, 0, 0.056]} r={0.0105} len={0.132} axis="x" m={m} cast />
      <Sph p={[s * 0.132, 0, 0.056]} r={0.0105} m={m} />
      <Cyl p={[0, -0.09, 0.016]} r={0.0165} len={0.012} axis="z" m={mats.handle.chrome} />
      <Bx x0={-0.0018} x1={0.0018} y0={-0.1} y1={-0.082} z0={0.021} z1={0.0225} m={mats.dark} r={0.0006} />
    </>
  )
}

/** Stainless bar pull on two standoffs. */
function BarPull({ m, len = 0.6 }: { m: THREE.Material; len?: number }) {
  return (
    <>
      {[-1, 1].map((k) => (
        <Cyl key={k} p={[0, (k * len * 0.8) / 2, 0.024]} r={0.008} len={0.048} axis="z" m={m} />
      ))}
      <Cyl p={[0, 0, 0.056]} r={0.0125} len={len} m={m} cast />
    </>
  )
}

type LeafStyle = 'panel' | 'shaker' | 'flush' | 'glazed' | 'entrance'

interface LeafProps extends Hardware {
  style: LeafStyle
  x0: number
  x1: number
  y0: number
  y1: number
  zf: number
  t: number
  hinge: 'l' | 'r'
  fH: THREE.Material
  fV: THREE.Material
  hi: boolean
  /** Absolute height of the handle above the floor (leaf frame y). */
  handleY: number
  handle: boolean
}

/** Recessed panel with mouldings on both faces (raised field when `raised`). */
function Panel({ x0, x1, y0, y1, zc, t, fH, fV, hi, raised }: {
  x0: number
  x1: number
  y0: number
  y1: number
  zc: number
  t: number
  fH: THREE.Material
  fV: THREE.Material
  hi: boolean
  raised: boolean
}) {
  const pt = Math.max(0.01, t * 0.4)
  const mo = 0.012
  const md = Math.min(0.009, t / 2 - pt / 2 - 0.002)
  const faces = hi ? [1, -1] : [1]
  return (
    <>
      <Bx x0={x0} x1={x1} y0={y0} y1={y1} z0={zc - pt / 2} z1={zc + pt / 2} m={fV} r={0.003} />
      {raised &&
        faces.map((f) => (
          <Bx
            key={`f${f}`}
            x0={x0 + 0.04}
            x1={x1 - 0.04}
            y0={y0 + 0.04}
            y1={y1 - 0.04}
            z0={f > 0 ? zc + pt / 2 - 0.002 : zc - pt / 2 - 0.006}
            z1={f > 0 ? zc + pt / 2 + 0.006 : zc - pt / 2 + 0.002}
            m={fV}
            r={0.006}
            cast={f > 0}
          />
        ))}
      {hi &&
        md > 0.003 &&
        faces.map((f) => {
          const za = f > 0 ? zc + pt / 2 : zc - pt / 2 - md
          const zb = za + md
          return (
            <group key={`m${f}`}>
              <Bx x0={x0} x1={x1} y0={y1 - mo} y1={y1} z0={za} z1={zb} m={fH} r={0.005} />
              <Bx x0={x0} x1={x1} y0={y0} y1={y0 + mo} z0={za} z1={zb} m={fH} r={0.005} />
              <Bx x0={x0} x1={x0 + mo} y0={y0 + mo} y1={y1 - mo} z0={za} z1={zb} m={fV} r={0.005} />
              <Bx x0={x1 - mo} x1={x1} y0={y0 + mo} y1={y1 - mo} z0={za} z1={zb} m={fV} r={0.005} />
            </group>
          )
        })}
    </>
  )
}

function Leaf(p: LeafProps) {
  const geo = useGeo()
  const { style, x0, x1, y0, y1, zf, t, fH, fV, hi, mats, hm } = p
  const zb = zf - t
  const zc = zf - t / 2
  const lw = x1 - x0
  const cx = (x0 + x1) / 2
  // Lock side is opposite the hinge; on the front face the lever points to the hinge.
  const lockX = p.hinge === 'l' ? x1 - 0.065 : x0 + 0.065
  const sFront = p.hinge === 'l' ? -1 : 1
  const hingeX = p.hinge === 'l' ? x0 - 0.0015 : x1 + 0.0015
  const parts: ReactElement[] = []

  if (style === 'flush' || style === 'entrance') {
    parts.push(<Bx key="slab" x0={x0} x1={x1} y0={y0} y1={y1} z0={zb} z1={zf} m={fV} r={style === 'entrance' ? 0.004 : 0.0025} cast />)
    if (style === 'entrance') {
      // Pressed-steel look: a deep inset field and four horizontal grooves, both faces.
      const gx0 = x0 + 0.12
      const gx1 = x1 - 0.12
      for (const f of hi ? [1, -1] : [1]) {
        const z0 = f > 0 ? zf - 0.0004 : zb - 0.0006
        const z1 = f > 0 ? zf + 0.0006 : zb + 0.0004
        for (let i = 0; i < 4; i += 1) {
          const gy = y0 + 0.55 + i * ((y1 - y0 - 0.95) / 3)
          parts.push(<Bx key={`g${f}${i}`} x0={gx0} x1={gx1} y0={gy} y1={gy + 0.006} z0={z0} z1={z1} m={mats.dark} r={0.001} />)
        }
      }
      // Door viewer.
      parts.push(<Cyl key="peep" p={[cx, 1.5, zf + 0.004]} r={0.011} len={0.008} axis="z" m={hm} />)
      parts.push(<Cyl key="peep2" p={[cx, 1.5, zf + 0.0085]} r={0.0055} len={0.001} axis="z" m={mats.dark} />)
    }
  } else {
    const sw = style === 'glazed' ? 0.105 : 0.115
    const tr = sw
    const br = style === 'shaker' ? 0.2 : 0.21
    const lr = style === 'glazed' ? 0.14 : 0.18
    const lc = Math.min(y1 - 0.5, style === 'glazed' ? 1.03 : 0.98)
    const mu = 0.1
    const pr = 0.003
    parts.push(<Bx key="sl" x0={x0} x1={x0 + sw} y0={y0} y1={y1} z0={zb} z1={zf} m={fV} r={pr} cast />)
    parts.push(<Bx key="sr" x0={x1 - sw} x1={x1} y0={y0} y1={y1} z0={zb} z1={zf} m={fV} r={pr} cast />)
    parts.push(<Bx key="rt" x0={x0 + sw} x1={x1 - sw} y0={y1 - tr} y1={y1} z0={zb} z1={zf} m={fH} r={pr} cast />)
    parts.push(<Bx key="rb" x0={x0 + sw} x1={x1 - sw} y0={y0} y1={y0 + br} z0={zb} z1={zf} m={fH} r={pr} cast />)
    parts.push(<Bx key="rl" x0={x0 + sw} x1={x1 - sw} y0={lc - lr / 2} y1={lc + lr / 2} z0={zb} z1={zf} m={fH} r={pr} cast />)
    const ax0 = x0 + sw
    const ax1 = x1 - sw
    const upper = [lc + lr / 2, y1 - tr] as const
    const lower = [y0 + br, lc - lr / 2] as const
    const twoCols = style === 'panel' && lw > 0.6
    if (twoCols) {
      parts.push(<Bx key="mu1" x0={cx - mu / 2} x1={cx + mu / 2} y0={upper[0]} y1={upper[1]} z0={zb} z1={zf} m={fV} r={pr} />)
      parts.push(<Bx key="mu2" x0={cx - mu / 2} x1={cx + mu / 2} y0={lower[0]} y1={lower[1]} z0={zb} z1={zf} m={fV} r={pr} />)
    }
    const cols: Array<[number, number]> = twoCols
      ? [
          [ax0, cx - mu / 2],
          [cx + mu / 2, ax1],
        ]
      : [[ax0, ax1]]
    const raised = style === 'panel'
    for (const [a, b] of cols) {
      parts.push(<Panel key={`pl${a}`} x0={a} x1={b} y0={lower[0]} y1={lower[1]} zc={zc} t={t} fH={fH} fV={fV} hi={hi} raised={raised} />)
      if (style !== 'glazed') {
        parts.push(<Panel key={`pu${a}`} x0={a} x1={b} y0={upper[0]} y1={upper[1]} zc={zc} t={t} fH={fH} fV={fV} hi={hi} raised={raised} />)
      }
    }
    if (style === 'glazed') {
      // Six lites in the upper frame, glazing bars and square beads both faces.
      const gb = 0.03
      const gx = [ax0, ax1]
      const gy = [upper[0], upper[1]]
      const ch = (gy[1] - gy[0] - gb * 2) / 3
      const bt = t * 0.7
      parts.push(<Bx key="gv" x0={cx - gb / 2} x1={cx + gb / 2} y0={gy[0]} y1={gy[1]} z0={zc - bt / 2} z1={zc + bt / 2} m={fV} r={0.004} cast />)
      for (let k = 1; k <= 2; k += 1) {
        const yy = gy[0] + k * ch + (k - 0.5) * gb
        parts.push(<Bx key={`gh${k}`} x0={gx[0]} x1={gx[1]} y0={yy - gb / 2} y1={yy + gb / 2} z0={zc - bt / 2} z1={zc + bt / 2} m={fH} r={0.004} cast />)
      }
      parts.push(
        <mesh key="glass" geometry={geo.plane()} material={mats.clearGlass} position={[cx, (gy[0] + gy[1]) / 2, zc]} scale={[gx[1] - gx[0], gy[1] - gy[0], 1]} />,
      )
      // Beads around the whole glazed field.
      for (const f of [1, -1]) {
        const za = f > 0 ? zc + 0.003 : zc - 0.013
        const zb2 = za + 0.01
        parts.push(<Bx key={`bt${f}`} x0={gx[0]} x1={gx[1]} y0={gy[1] - 0.012} y1={gy[1]} z0={za} z1={zb2} m={fH} r={0.003} />)
        parts.push(<Bx key={`bb${f}`} x0={gx[0]} x1={gx[1]} y0={gy[0]} y1={gy[0] + 0.012} z0={za} z1={zb2} m={fH} r={0.003} />)
        parts.push(<Bx key={`bl${f}`} x0={gx[0]} x1={gx[0] + 0.012} y0={gy[0]} y1={gy[1]} z0={za} z1={zb2} m={fV} r={0.003} />)
        parts.push(<Bx key={`br${f}`} x0={gx[1] - 0.012} x1={gx[1]} y0={gy[0]} y1={gy[1]} z0={za} z1={zb2} m={fV} r={0.003} />)
      }
    }
  }

  // Hinges: lift-off barrels on the front edge (none on the flush leaf).
  if (style !== 'flush') {
    const heavy = style === 'entrance'
    const ys = heavy ? [0.25, (y0 + y1) / 2 + 0.1, y1 - 0.25] : [0.24, y1 - 0.22]
    const r = heavy ? 0.011 : 0.0075
    const len = heavy ? 0.12 : 0.1
    ys.forEach((y) =>
      parts.push(
        <group key={`h${y}`}>
          <Cyl p={[hingeX, y, zf - 0.002]} r={r} len={len} m={hm} />
          <Cyl p={[hingeX, y + len / 2 + 0.005, zf - 0.002]} r={r * 0.7} len={0.01} m={hm} />
          <Cyl p={[hingeX, y - len / 2 - 0.005, zf - 0.002]} r={r * 0.7} len={0.01} m={hm} />
        </group>,
      ),
    )
  }

  if (p.handle) {
    const hy = p.handleY
    // Front face; then the same set on the back face, turned round.
    const set = (s: number) =>
      style === 'flush' ? (
        <BarPull m={hm} />
      ) : style === 'entrance' ? (
        <LockPlate s={s} m={hm} mats={mats} />
      ) : (
        <Lever s={s} m={hm} mats={mats} keyRose={style !== 'glazed'} />
      )
    const lx = style === 'flush' ? (p.hinge === 'l' ? x1 - 0.075 : x0 + 0.075) : lockX
    parts.push(
      <group key="hf" position={[lx, hy, zf]}>
        {set(sFront)}
      </group>,
    )
    parts.push(
      <group key="hb" position={[lx, hy, zb]} rotation={[0, Math.PI, 0]}>
        {set(-sFront)}
      </group>,
    )
  }
  return <>{parts}</>
}

/** Architrave legs + head on one face. `dir` = +1 room face, -1 back face. */
function Architrave({ w, h, z, dir, aw, at, fH, fV, band, arch }: {
  w: number
  h: number
  z: number
  dir: 1 | -1
  aw: number
  at: number
  fH: THREE.Material
  fV: THREE.Material
  band: boolean
  arch?: boolean
}) {
  const geo = useGeo()
  const qd = 0.008
  const z0 = dir > 0 ? z : z - at
  const z1 = z0 + at
  const bz0 = dir > 0 ? z : z - at - 0.006
  const bz1 = bz0 + at + 0.006
  const xi = w / 2 - qd
  const yc = arch ? Math.max(0, h - w / 2) : h - qd
  const bw = 0.016
  return (
    <>
      <Bx x0={-xi - aw} x1={-xi} y0={0} y1={yc} z0={z0} z1={z1} m={fV} r={0.005} cast />
      <Bx x0={xi} x1={xi + aw} y0={0} y1={yc} z0={z0} z1={z1} m={fV} r={0.005} cast />
      {band && (
        <>
          <Bx x0={-xi - aw} x1={-xi - aw + bw} y0={0} y1={yc + (arch ? 0 : aw)} z0={bz0} z1={bz1} m={fV} r={0.004} />
          <Bx x0={xi + aw - bw} x1={xi + aw} y0={0} y1={yc + (arch ? 0 : aw)} z0={bz0} z1={bz1} m={fV} r={0.004} />
        </>
      )}
      {arch ? (
        <>
          <mesh geometry={halfRing(geo, xi, xi + aw, at)} material={fH} position={[0, yc, z0]} castShadow receiveShadow />
          {band && (
            <mesh geometry={halfRing(geo, xi + aw - bw, xi + aw, at + 0.006)} material={fH} position={[0, yc, bz0]} receiveShadow />
          )}
        </>
      ) : (
        <>
          <Bx x0={-xi - aw} x1={xi + aw} y0={yc} y1={yc + aw} z0={z0} z1={z1} m={fH} r={0.005} cast />
          {band && <Bx x0={-xi - aw} x1={xi + aw} y0={yc + aw - bw} y1={yc + aw} z0={bz0} z1={bz1} m={fH} r={0.004} />}
        </>
      )}
    </>
  )
}

/** Timber (or steel) lining over both jambs and the head, full wall depth. */
function Lining({ w, h, wallT, lt, fH, fV }: { w: number; h: number; wallT: number; lt: number; fH: THREE.Material; fV: THREE.Material }) {
  return (
    <>
      <Bx x0={-w / 2} x1={-w / 2 + lt} y0={0} y1={h} z0={-wallT} z1={0} m={fV} r={0.0015} />
      <Bx x0={w / 2 - lt} x1={w / 2} y0={0} y1={h} z0={-wallT} z1={0} m={fV} r={0.0015} />
      <Bx x0={-w / 2 + lt} x1={w / 2 - lt} y0={h - lt} y1={h} z0={-wallT} z1={0} m={fH} r={0.0015} />
    </>
  )
}

export function DoorModel({ variant, w, h, wallT, finish, mats, tier }: OpeningProps) {
  const v = (DOOR_VARIANTS as readonly string[]).includes(variant) ? variant : 'panel'
  const hi = tier === 'high'
  const fH = mats.finish[finish]
  const fV = mats.finishV[finish]
  const hm = mats.handle[handleFor(finish)]
  const entrance = v === 'entrance'
  const flush = v === 'flush'
  const lt = entrance ? 0.028 : 0.022
  const aw = flush ? 0.055 : entrance ? 0.05 : 0.07
  const at = flush ? 0.012 : entrance ? 0.012 : 0.018
  const band = hi && !flush && !entrance
  const ox0 = -w / 2 + lt
  const ox1 = w / 2 - lt
  const oy1 = h - lt
  const t = entrance ? 0.068 : 0.04
  const zf = -0.004
  const zb = zf - t
  const stopD = Math.min(0.03, wallT - t - 0.012)
  const gap = 0.003
  const ly0 = entrance ? 0.024 : 0.009
  const ly1 = oy1 - gap
  const handleY = Math.min(1.05, h * 0.5)
  const hw = { hm, mats }

  let leaves: ReactElement | null = null
  if (v === 'double') {
    leaves = (
      <>
        <Leaf {...hw} style="shaker" x0={ox0 + gap} x1={-0.0015} y0={ly0} y1={ly1} zf={zf} t={t} hinge="l" fH={fH} fV={fV} hi={hi} handleY={handleY} handle />
        <Leaf {...hw} style="shaker" x0={0.0015} x1={ox1 - gap} y0={ly0} y1={ly1} zf={zf} t={t} hinge="r" fH={fH} fV={fV} hi={hi} handleY={handleY} handle />
      </>
    )
  } else if (v !== 'sliding') {
    const style: LeafStyle = v === 'flush' ? 'flush' : v === 'glazed' ? 'glazed' : v === 'entrance' ? 'entrance' : 'panel'
    leaves = (
      <Leaf {...hw} style={style} x0={ox0 + gap} x1={ox1 - gap} y0={ly0} y1={ly1} zf={zf} t={t} hinge="l" fH={fH} fV={fV} hi={hi} handleY={handleY} handle />
    )
  }

  return (
    <group>
      <Lining w={w} h={h} wallT={wallT} lt={lt} fH={fH} fV={fV} />
      <Architrave w={w} h={h} z={0} dir={1} aw={aw} at={at} fH={fH} fV={fV} band={band} />
      <Architrave w={w} h={h} z={-wallT} dir={-1} aw={aw} at={at} fH={fH} fV={fV} band={band} />

      {v !== 'sliding' && stopD > 0.004 && (
        <>
          <Bx x0={ox0} x1={ox0 + 0.012} y0={0} y1={oy1} z0={zb - stopD} z1={zb - 0.0005} m={fV} r={0.002} />
          <Bx x0={ox1 - 0.012} x1={ox1} y0={0} y1={oy1} z0={zb - stopD} z1={zb - 0.0005} m={fV} r={0.002} />
          <Bx x0={ox0} x1={ox1} y0={oy1 - 0.012} y1={oy1} z0={zb - stopD} z1={zb - 0.0005} m={fH} r={0.002} />
          {/* Rubber seal line in the rebate. */}
          {hi && (
            <>
              <Bx x0={ox0 + 0.012} x1={ox0 + 0.016} y0={0.01} y1={oy1 - 0.012} z0={zb - 0.004} z1={zb - 0.0004} m={mats.seal} />
              <Bx x0={ox1 - 0.016} x1={ox1 - 0.012} y0={0.01} y1={oy1 - 0.012} z0={zb - 0.004} z1={zb - 0.0004} m={mats.seal} />
              <Bx x0={ox0 + 0.012} x1={ox1 - 0.012} y0={oy1 - 0.016} y1={oy1 - 0.012} z0={zb - 0.004} z1={zb - 0.0004} m={mats.seal} />
            </>
          )}
        </>
      )}

      {entrance && (
        <>
          <Bx x0={ox0} x1={ox1} y0={-0.004} y1={0.02} z0={-wallT - 0.01} z1={0.006} m={mats.alu} r={0.004} cast />
          <Bx x0={ox0} x1={ox1} y0={0.02} y1={0.024} z0={zb - 0.012} z1={zb - 0.002} m={mats.seal} r={0.001} />
        </>
      )}

      {leaves}

      {v === 'sliding' && <BarnDoor w={w} h={h} fH={fH} fV={fV} mats={mats} hi={hi} />}
    </group>
  )
}

/** Barn door hung on a flat-bar track on the room face, slid closed. */
function BarnDoor({ w, h, fH, fV, mats, hi }: { w: number; h: number; fH: THREE.Material; fV: THREE.Material; mats: FixtureMats; hi: boolean }) {
  const W = w + 0.1
  const x0 = -W / 2
  const x1 = W / 2
  const y0 = 0.012
  const y1 = h + 0.03
  const z0 = 0.028
  const z1 = 0.068
  const sw = 0.13
  const tr = 0.13
  const br = 0.18
  const ix0 = x0 + sw
  const ix1 = x1 - sw
  const n = Math.max(2, Math.round((ix1 - ix0) / 0.13))
  const pw = (ix1 - ix0) / n
  const iron = mats.iron
  const tx = w / 2 + 0.115
  const ty0 = h + 0.032
  const ty1 = h + 0.072
  const wr = 0.021
  const wy = ty1 + wr
  return (
    <>
      <Bx x0={x0} x1={x0 + sw} y0={y0} y1={y1} z0={z0} z1={z1} m={fV} r={0.003} cast />
      <Bx x0={x1 - sw} x1={x1} y0={y0} y1={y1} z0={z0} z1={z1} m={fV} r={0.003} cast />
      <Bx x0={ix0} x1={ix1} y0={y1 - tr} y1={y1} z0={z0} z1={z1} m={fH} r={0.003} cast />
      <Bx x0={ix0} x1={ix1} y0={y0} y1={y0 + br} z0={z0} z1={z1} m={fH} r={0.003} cast />
      {/* Tongue-and-groove boards, set back from the frame face. */}
      {Array.from({ length: n }, (_, i) => (
        <Bx
          key={i}
          x0={ix0 + i * pw}
          x1={ix0 + (i + 1) * pw}
          y0={y0 + br}
          y1={y1 - tr}
          z0={z0 + 0.004}
          z1={z1 - 0.006}
          m={fV}
          r={0.0035}
          cast
        />
      ))}
      {/* Diagonal brace on the room face. */}
      {hi && (() => {
        const bw = ix1 - ix0
        const bh = y1 - tr - (y0 + br)
        const len = Math.hypot(bw, bh) - 0.06
        const ang = Math.atan2(bh, bw)
        return (
          <group position={[(ix0 + ix1) / 2, (y0 + br + y1 - tr) / 2, z1 - 0.003]} rotation={[0, 0, ang]}>
            <Bx x0={-len / 2} x1={len / 2} y0={-0.055} y1={0.055} z0={-0.006} z1={0.003} m={fH} r={0.003} cast />
          </group>
        )
      })()}

      {/* Track with stand-off spacers and end stops. */}
      <Bx x0={-tx} x1={tx} y0={ty0} y1={ty1} z0={0.012} z1={0.022} m={iron} r={0.002} cast />
      {[-1, -0.33, 0.33, 1].map((k) => (
        <Cyl key={k} p={[k * (tx - 0.05), (ty0 + ty1) / 2, 0.006]} r={0.011} len={0.012} axis="z" m={iron} />
      ))}
      {[-1, 1].map((k) => (
        <Bx key={`st${k}`} x0={k * (tx - 0.02) - 0.012} x1={k * (tx - 0.02) + 0.012} y0={ty1} y1={ty1 + 0.018} z0={0.01} z1={0.026} m={iron} r={0.003} />
      ))}
      {/* Hangers: strap on the leaf, axle, wheel riding on the bar. */}
      {[-1, 1].map((k) => {
        const hx = k * (W / 2 - 0.17)
        return (
          <group key={`hg${k}`}>
            <Bx x0={hx - 0.021} x1={hx + 0.021} y0={h - 0.12} y1={wy + 0.012} z0={z1} z1={z1 + 0.006} m={iron} r={0.004} cast />
            <Cyl p={[hx, h - 0.09, z1 + 0.008]} r={0.008} len={0.006} axis="z" m={iron} />
            <Cyl p={[hx, h - 0.02, z1 + 0.008]} r={0.008} len={0.006} axis="z" m={iron} />
            <Cyl p={[hx, wy, (0.017 + z1 + 0.006) / 2]} r={0.006} len={z1 + 0.006 - 0.017} axis="z" m={iron} />
            <Cyl p={[hx, wy, 0.017]} r={wr} len={0.014} axis="z" m={iron} cast />
            <Cyl p={[hx, wy, z1 + 0.009]} r={0.009} len={0.006} axis="z" m={iron} />
          </group>
        )
      })}
      {/* Flat-bar pull on the lock edge. */}
      <group position={[x1 - 0.065, 1.0, z1]}>
        <Bx x0={-0.012} x1={0.012} y0={-0.2} y1={0.2} z0={0.035} z1={0.042} m={iron} r={0.003} cast />
        <Bx x0={-0.012} x1={0.012} y0={0.17} y1={0.2} z0={0} z1={0.042} m={iron} r={0.003} />
        <Bx x0={-0.012} x1={0.012} y0={-0.2} y1={-0.17} z0={0} z1={0.042} m={iron} r={0.003} />
      </group>
      {/* Floor guide. */}
      <Bx x0={w / 2 + 0.06} x1={w / 2 + 0.1} y0={0} y1={0.035} z0={0.018} z1={0.078} m={iron} r={0.003} />
    </>
  )
}

/* ============================================================== openings */

export const OPENING_VARIANTS = ['square', 'arch'] as const

export function OpeningModel({ variant, w, h, wallT, finish, mats, tier }: OpeningProps) {
  const geo = useGeo()
  const arch = variant === 'arch'
  const fH = mats.finish[finish]
  const fV = mats.finishV[finish]
  const lt = 0.02
  const aw = 0.07
  const at = 0.018
  const band = tier === 'high'
  if (!arch) {
    return (
      <group>
        <Lining w={w} h={h} wallT={wallT} lt={lt} fH={fH} fV={fV} />
        <Architrave w={w} h={h} z={0} dir={1} aw={aw} at={at} fH={fH} fV={fV} band={band} />
        <Architrave w={w} h={h} z={-wallT} dir={-1} aw={aw} at={at} fH={fH} fV={fV} band={band} />
      </group>
    )
  }
  const r = w / 2
  const yc = Math.max(0, h - r)
  return (
    <group>
      <Bx x0={-r} x1={-r + lt} y0={0} y1={yc} z0={-wallT} z1={0} m={fV} r={0.0015} />
      <Bx x0={r - lt} x1={r} y0={0} y1={yc} z0={-wallT} z1={0} m={fV} r={0.0015} />
      <mesh geometry={halfRing(geo, r - lt, r + 0.001, wallT)} material={fH} position={[0, yc, -wallT]} receiveShadow />
      <Architrave w={w} h={h} z={0} dir={1} aw={aw} at={at} fH={fH} fV={fV} band={band} arch />
      <Architrave w={w} h={h} z={-wallT} dir={-1} aw={aw} at={at} fH={fH} fV={fV} band={band} arch />
    </group>
  )
}
