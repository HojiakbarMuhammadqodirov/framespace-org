import * as THREE from 'three'

import { roundedBlock } from '../../furniture/geometry'
import { useGeo } from '../../furniture/models'
import { handleFor, plateFor, type FixtureFinish, type FixtureMats } from './materials'
import { Bx, Cyl, Sph, archPath, comb, extruded, flipped, merged, ring, roundRect, useLitMaterial } from './parts'

/**
 * Surface-mounted fixtures: radiators, towel rail, air-con, faceplates,
 * thermostat, wall lights, mirrors and TVs.
 *
 * Local frame: origin at the bottom-centre of the unit on the wall face;
 * +X along the wall, +Y up, +Z into the room. Everything sits on z ≥ 0
 * within x ∈ [-w/2, w/2], y ∈ [0, h]; radiator pipes run down to y = -0.12.
 */

export interface SurfaceProps {
  variant: string
  w: number
  h: number
  finish: FixtureFinish
  mats: FixtureMats
  lit: number
  tier: 'high' | 'low'
}

const q = (n: number) => Math.round(n * 1000)

/* ============================================================= radiators */

export const RADIATOR_VARIANTS = ['panel', 'column', 'vertical'] as const

/** Valve on the side tapping, a 15 mm pipe to the floor and a TRV head or a lockshield cap. */
function Valve({ x, y, z, side, trv, mats, hi }: { x: number; y: number; z: number; side: 1 | -1; trv: boolean; mats: FixtureMats; hi: boolean }) {
  const geo = useGeo()
  const c = mats.chrome
  const head = geo.lathe(
    `trv:${hi ? 1 : 0}`,
    hi
      ? [
          [0.001, 0],
          [0.017, 0],
          [0.02, 0.004],
          [0.0235, 0.008],
          ...Array.from({ length: 9 }, (_, i): Array<[number, number]> => [
            [0.0245, 0.012 + i * 0.0055],
            [0.0232, 0.0145 + i * 0.0055],
          ]).flat(),
          [0.0238, 0.062],
          [0.021, 0.07],
          [0.012, 0.0745],
          [0.001, 0.0755],
        ]
      : [
          [0.001, 0],
          [0.02, 0],
          [0.024, 0.01],
          [0.024, 0.062],
          [0.016, 0.074],
          [0.001, 0.0755],
        ],
  )
  return (
    <group>
      {/* Tail into the radiator tapping. */}
      <Cyl p={[x - side * 0.016, y, z]} r={0.0085} len={0.03} axis="x" m={c} />
      <Cyl p={[x - side * 0.026, y, z]} r={0.012} len={0.01} axis="x" m={c} seg={6} />
      {/* Valve body. */}
      <Cyl p={[x, y, z]} r={0.0115} len={0.04} m={c} />
      <Cyl p={[x, y - 0.024, z]} r={0.0125} len={0.01} m={c} seg={6} />
      {/* Down to the floor. */}
      <Cyl p={[x, (y - 0.03 - 0.12) / 2, z]} r={0.0075} len={y - 0.03 + 0.12} m={c} />
      {trv ? (
        <>
          <Cyl p={[x, y + 0.026, z]} r={0.015} len={0.012} m={c} />
          <mesh geometry={head} material={mats.plastic} position={[x, y + 0.032, z]} castShadow receiveShadow />
        </>
      ) : (
        <>
          <Cyl p={[x, y + 0.03, z]} r={0.0125} len={0.022} m={c} />
          <Cyl p={[x, y + 0.042, z]} r={0.0105} len={0.004} m={c} />
        </>
      )}
    </group>
  )
}

function PanelRadiator({ w, h, m, mats, hi }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; hi: boolean }) {
  const geo = useGeo()
  const bw = w - 0.11
  const z0 = 0.04
  const pt = 0.019
  const zFront = 0.14
  const top = h
  return (
    <>
      {/* Back and front panels; the front is pressed with vertical channels. */}
      <Bx x0={-bw / 2} x1={bw / 2} y0={0} y1={top} z0={z0} z1={z0 + pt} m={m} r={0.006} cast />
      <Bx x0={-bw / 2} x1={bw / 2} y0={0} y1={top} z0={zFront - pt} z1={zFront} m={m} r={0.007} cast />
      {hi && (
        <mesh
          geometry={geo.flutes(bw - 0.03, top - 0.075, 0.0165)}
          material={m}
          position={[0, top / 2, zFront - 0.0015]}
          scale={[1, 1, 0.26]}
          receiveShadow
        />
      )}
      {/* Convector fins between the panels, seen through the top grille. */}
      <Bx x0={-bw / 2 + 0.004} x1={bw / 2 - 0.004} y0={0.006} y1={top - 0.045} z0={z0 + pt} z1={zFront - pt} m={mats.dark} r={0.001} />
      <mesh
        geometry={comb(geo, bw - 0.01, 0.0085, 0.0007, 0.04, zFront - z0 - pt * 2 - 0.002)}
        material={mats.alu}
        position={[0, top - 0.028, (z0 + zFront) / 2]}
      />
      {/* Top grille: slats in the panel colour. */}
      <mesh
        geometry={comb(geo, bw - 0.012, 0.0095, 0.0035, 0.004, zFront - z0 - pt * 2 + 0.004)}
        material={m}
        position={[0, top - 0.004, (z0 + zFront) / 2]}
        receiveShadow
      />
      <Bx x0={-bw / 2} x1={bw / 2} y0={top - 0.006} y1={top - 0.002} z0={z0 + pt - 0.002} z1={z0 + pt + 0.002} m={m} r={0.001} />
      <Bx x0={-bw / 2} x1={bw / 2} y0={top - 0.006} y1={top - 0.002} z0={zFront - pt - 0.002} z1={zFront - pt + 0.002} m={m} r={0.001} />
      {/* Side covers. */}
      {[-1, 1].map((k) => (
        <Bx key={k} x0={k > 0 ? bw / 2 : -bw / 2 - 0.003} x1={k > 0 ? bw / 2 + 0.003 : -bw / 2} y0={0.004} y1={top - 0.001} z0={z0} z1={zFront} m={m} r={0.0015} />
      ))}
      <Valve x={-(bw / 2 + 0.028)} y={0.035} z={(z0 + zFront) / 2} side={-1} trv mats={mats} hi={hi} />
      <Valve x={bw / 2 + 0.028} y={0.035} z={(z0 + zFront) / 2} side={1} trv={false} mats={mats} hi={hi} />
    </>
  )
}

function ColumnRadiator({ w, h, m, mats, hi }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; hi: boolean }) {
  const geo = useGeo()
  const pitch = 0.046
  const n = Math.max(3, Math.floor((w - 0.11) / pitch))
  const bw = n * pitch
  const zs = [0.058, 0.088, 0.118]
  const hd = 0.05
  const body = merged(geo, `colrad:${n}:${q(h)}:${geo.detail}`, () => {
    const parts: THREE.BufferGeometry[] = []
    const seg = hi ? 12 : 6
    for (let i = 0; i < n; i += 1) {
      const cx = -bw / 2 + pitch * (i + 0.5)
      for (const y of [hd / 2, h - hd / 2]) {
        const b = roundedBlock(0.027, hd, 0.086, { r: 0.0125, k: hi ? 3 : 1 })
        b.translate(cx, y, 0.088)
        parts.push(b)
      }
      for (const z of zs) {
        const c = new THREE.CylinderGeometry(0.0115, 0.0115, h - hd * 1.6, seg, 1, true)
        c.translate(cx, h / 2, z)
        parts.push(c)
      }
      if (i > 0) {
        // Push nipples between sections.
        for (const y of [hd / 2, h - hd / 2]) {
          const nip = new THREE.CylinderGeometry(0.017, 0.017, pitch - 0.022, seg, 1, true)
          nip.rotateZ(Math.PI / 2)
          nip.translate(cx - pitch / 2, y, 0.088)
          parts.push(nip)
        }
      }
    }
    return parts
  })
  return (
    <>
      <mesh geometry={body} material={m} castShadow receiveShadow />
      <Valve x={-(bw / 2 + 0.028)} y={0.032} z={0.088} side={-1} trv mats={mats} hi={hi} />
      <Valve x={bw / 2 + 0.028} y={0.032} z={0.088} side={1} trv={false} mats={mats} hi={hi} />
    </>
  )
}

function VerticalRadiator({ w, h, m, mats, hi }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; hi: boolean }) {
  const geo = useGeo()
  const bw = w - 0.11
  const pitch = 0.078
  const n = Math.max(2, Math.round(bw / pitch))
  const tw = (bw - (n - 1) * 0.012) / n
  const body = merged(geo, `vrad:${q(bw)}:${q(h)}:${n}:${geo.detail}`, () => {
    const parts: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i += 1) {
      const cx = -bw / 2 + tw / 2 + i * (tw + 0.012)
      const t = roundedBlock(tw, h - 0.01, 0.026, { r: 0.0125, k: hi ? 4 : 2 })
      t.translate(cx, h / 2, 0.075)
      parts.push(t)
    }
    for (const y of [0.06, h - 0.06]) {
      const c = new THREE.CylinderGeometry(0.016, 0.016, bw - 0.01, hi ? 16 : 8)
      c.rotateZ(Math.PI / 2)
      c.translate(0, y, 0.048)
      parts.push(c)
    }
    return parts
  })
  return (
    <>
      <mesh geometry={body} material={m} castShadow receiveShadow />
      {[0.25, 0.85].map((f) => (
        <Bx key={f} x0={-0.02} x1={0.02} y0={h * f - 0.012} y1={h * f + 0.012} z0={0} z1={0.04} m={m} r={0.004} />
      ))}
      <Valve x={-(bw / 2 + 0.028)} y={0.06} z={0.048} side={-1} trv mats={mats} hi={hi} />
      <Valve x={bw / 2 + 0.028} y={0.06} z={0.048} side={1} trv={false} mats={mats} hi={hi} />
    </>
  )
}

export function RadiatorModel({ variant, w, h, finish, mats, tier }: SurfaceProps) {
  const m = mats.finish[finish]
  const hi = tier === 'high'
  const ww = Math.max(0.3, w)
  const hh = Math.max(0.2, h)
  if (variant === 'column') return <ColumnRadiator w={ww} h={hh} m={m} mats={mats} hi={hi} />
  if (variant === 'vertical') return <VerticalRadiator w={ww} h={hh} m={m} mats={mats} hi={hi} />
  return <PanelRadiator w={ww} h={hh} m={m} mats={mats} hi={hi} />
}

/* ============================================================ towel rail */

export function TowelRailModel({ w, h, finish, mats, tier }: SurfaceProps) {
  const geo = useGeo()
  const hi = tier === 'high'
  const m = finish === 'white' || finish === 'black' || finish === 'anthracite' || finish === 'brass' ? mats.finish[finish] : mats.chrome
  const xv = w / 2 - 0.016
  const z = 0.055
  const rails: number[] = []
  // Grouped rungs: tighter at the bottom, room to hang a towel above.
  const groups = [0.12, 0.12 + (h - 0.2) * 0.42, 0.12 + (h - 0.2) * 0.78]
  for (const g of groups) for (let i = 0; i < 3; i += 1) if (g + i * 0.05 < h - 0.04) rails.push(g + i * 0.05)
  rails.push(h - 0.025)
  const body = merged(geo, `towel:${q(w)}:${q(h)}:${geo.detail}`, () => {
    const seg = hi ? 16 : 8
    const parts: THREE.BufferGeometry[] = []
    for (const k of [-1, 1]) {
      const v = new THREE.CylinderGeometry(0.0125, 0.0125, h - 0.04, seg)
      v.translate(k * xv, 0.02 + (h - 0.04) / 2, z)
      parts.push(v)
      const cap = new THREE.SphereGeometry(0.0125, seg, seg / 2, 0, Math.PI * 2, 0, Math.PI / 2)
      cap.translate(k * xv, h - 0.02, z)
      parts.push(cap)
    }
    for (const y of rails) {
      const r = new THREE.CylinderGeometry(0.011, 0.011, xv * 2, seg, 1, true)
      r.rotateZ(Math.PI / 2)
      r.translate(0, y, z)
      parts.push(r)
    }
    return parts
  })
  return (
    <>
      <mesh geometry={body} material={m} castShadow receiveShadow />
      {[-1, 1].map((k) =>
        [h * 0.22, h * 0.86].map((y) => (
          <group key={`${k}${y}`}>
            <Cyl p={[k * xv, y, z / 2]} r={0.006} len={z} axis="z" m={m} />
            <Cyl p={[k * xv, y, 0.004]} r={0.019} len={0.008} axis="z" m={m} />
          </group>
        )),
      )}
      {[-1, 1].map((k) => (
        <group key={`v${k}`}>
          <Cyl p={[k * xv, 0.012, z]} r={0.0115} len={0.024} m={mats.chrome} seg={6} />
          <Cyl p={[k * xv, -0.012, z]} r={0.0125} len={0.026} m={mats.chrome} />
          <Cyl p={[k * xv, -0.07, z]} r={0.0075} len={0.1} m={mats.chrome} />
        </group>
      ))}
    </>
  )
}

/* ================================================================ air-con */

export function AirConModel({ w, h, mats, tier }: SurfaceProps) {
  const geo = useGeo()
  const hi = tier === 'high'
  const d = 0.205
  const p = mats.plastic
  return (
    <>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={0} z1={d} m={p} r={0.032} cast />
      {/* Front panel lid, a hair proud of the body. */}
      <Bx x0={-w / 2 + 0.008} x1={w / 2 - 0.008} y0={h * 0.3} y1={h - 0.016} z0={d - 0.02} z1={d + 0.003} m={p} r={0.012} />
      {/* Outlet slot on the underside, vanes inside, and the closed flap. */}
      <Bx x0={-w / 2 + 0.05} x1={w / 2 - 0.05} y0={-0.0012} y1={0.004} z0={d - 0.085} z1={d - 0.022} m={mats.dark} r={0.002} />
      {hi && <mesh geometry={comb(geo, w - 0.12, 0.05, 0.003, 0.004, 0.05)} material={p} position={[0, 0.0005, d - 0.055]} />}
      <group position={[0, -0.002, d - 0.03]} rotation={[-0.12, 0, 0]}>
        <Bx x0={-w / 2 + 0.055} x1={w / 2 - 0.055} y0={-0.004} y1={0.0015} z0={-0.04} z1={0.018} m={p} r={0.002} />
      </group>
      {/* Intake slots on the top. */}
      {Array.from({ length: 9 }, (_, i) => (
        <Bx key={`s${i}`} x0={-w / 2 + 0.05} x1={w / 2 - 0.05} y0={h - 0.0015} y1={h + 0.0004} z0={0.04 + i * 0.014} z1={0.044 + i * 0.014} m={mats.dark} r={0.0008} />
      ))}
      {/* Display. */}
      <mesh geometry={geo.plane()} material={mats.acDisplay} position={[w / 2 - 0.11, h * 0.47, d + 0.0034]} scale={[0.034, 0.019, 1]} />
      <Cyl p={[w / 2 - 0.075, h * 0.47, d + 0.0034]} r={0.0016} len={0.001} axis="z" m={mats.acDisplay} />
    </>
  )
}

/* ============================================================ faceplates */

export const SOCKET_VARIANTS = ['single', 'double', 'usb'] as const
export const SWITCH_VARIANTS = ['single', 'double'] as const

const INSERT = 0.053

function useFrame(w: number, h: number, gangs: number) {
  const geo = useGeo()
  const pitch = 0.071
  return extruded(
    geo,
    `plate:${q(w)}:${q(h)}:${gangs}`,
    () => {
      const s = roundRect(new THREE.Shape(), w - 0.002, h - 0.002, 0.008) as THREE.Shape
      for (let i = 0; i < gangs; i += 1) {
        const cx = (i - (gangs - 1) / 2) * pitch
        s.holes.push(roundRect(new THREE.Path(), INSERT + 0.004, INSERT + 0.004, 0.004, cx, 0, true))
      }
      return s
    },
    { depth: 0.0088, bevel: 0.0012 },
  )
}

function SchukoInsert({ m, mats, hi }: { m: THREE.Material; mats: FixtureMats; hi: boolean }) {
  const geo = useGeo()
  const R = 0.0195
  const insert = extruded(
    geo,
    'schuko',
    () => {
      const s = roundRect(new THREE.Shape(), INSERT - 0.0016, INSERT - 0.0016, 0.0035) as THREE.Shape
      const hole = new THREE.Path()
      hole.absarc(0, 0, R + 0.0008, 0, Math.PI * 2, true)
      s.holes.push(hole)
      return s
    },
    { depth: 0.0105, bevel: 0.0008 },
  )
  const disc = geo.get('fxdisc:schuko', () => new THREE.CircleGeometry(R + 0.001, hi ? 40 : 20))
  const pin = geo.get('fxdisc:pin', () => new THREE.CircleGeometry(0.0025, 12))
  return (
    <>
      <mesh geometry={insert} material={m} receiveShadow />
      <mesh geometry={disc} material={m} position={[0, 0, 0.0012]} receiveShadow />
      {[-1, 1].map((k) => (
        <mesh key={k} geometry={pin} material={mats.dark} position={[k * 0.00995, 0, 0.0014]} />
      ))}
      {/* Earth clips at top and bottom of the recess. */}
      {[-1, 1].map((k) => (
        <Bx key={`e${k}`} x0={-0.0045} x1={0.0045} y0={k > 0 ? R - 0.0016 : -R} y1={k > 0 ? R : -R + 0.0016} z0={0.0015} z1={0.0085} m={mats.handle.steel} r={0.0005} />
      ))}
    </>
  )
}

function PlainInsert({ m }: { m: THREE.Material }) {
  const geo = useGeo()
  const g = extruded(geo, 'plaininsert', () => roundRect(new THREE.Shape(), INSERT - 0.0016, INSERT - 0.0016, 0.0035) as THREE.Shape, {
    depth: 0.0102,
    bevel: 0.0008,
  })
  return <mesh geometry={g} material={m} receiveShadow />
}

export function SocketModel({ variant, w, h, finish, mats, tier }: SurfaceProps) {
  const hi = tier === 'high'
  const v = (SOCKET_VARIANTS as readonly string[]).includes(variant) ? variant : 'single'
  const gangs = v === 'double' ? Math.max(2, Math.round(w / 0.075)) : Math.max(1, Math.round(w / 0.075))
  const fw = Math.max(w, 0.086 + (gangs - 1) * 0.071)
  const m = mats.plate[plateFor(finish)]
  const frame = useFrame(fw, h, gangs)
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={frame} material={m} castShadow receiveShadow />
      {Array.from({ length: gangs }, (_, i) => {
        const cx = (i - (gangs - 1) / 2) * 0.071
        return (
          <group key={i} position={[cx, 0, 0]}>
            {v === 'usb' && i === gangs - 1 && gangs === 1 ? (
              <>
                <PlainInsert m={m} />
                {/* USB-A over USB-C, with a charge LED. */}
                <Bx x0={-0.0068} x1={0.0068} y0={0.0055} y1={0.0115} z0={0.009} z1={0.0107} m={mats.dark} r={0.0006} />
                <Bx x0={-0.0055} x1={0.0055} y0={0.0081} y1={0.0098} z0={0.0101} z1={0.0108} m={mats.handle.steel} r={0.0002} />
                <Bx x0={-0.0052} x1={0.0052} y0={-0.0122} y1={-0.0082} z0={0.009} z1={0.0107} m={mats.dark} r={0.0018} />
                <Cyl p={[0, -0.019, 0.0105]} r={0.0011} len={0.0008} axis="z" m={mats.acDisplay} />
              </>
            ) : (
              <SchukoInsert m={m} mats={mats} hi={hi} />
            )}
          </group>
        )
      })}
    </group>
  )
}

export function SwitchModel({ variant, w, h, finish, mats }: SurfaceProps) {
  const v = (SWITCH_VARIANTS as readonly string[]).includes(variant) ? variant : 'single'
  const gangs = v === 'double' ? Math.max(2, Math.round(w / 0.075)) : Math.max(1, Math.round(w / 0.075))
  const fw = Math.max(w, 0.086 + (gangs - 1) * 0.071)
  const m = mats.plate[plateFor(finish)]
  const frame = useFrame(fw, h, gangs)
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={frame} material={m} castShadow receiveShadow />
      {Array.from({ length: gangs }, (_, i) => {
        const cx = (i - (gangs - 1) / 2) * 0.071
        return (
          <group key={i} position={[cx, 0, 0]}>
            <PlainInsert m={m} />
            <group position={[0, 0, 0.0112]} rotation={[i % 2 ? -0.05 : 0.05, 0, 0]}>
              <Bx x0={-0.0225} x1={0.0225} y0={-0.0225} y1={0.0225} z0={-0.002} z1={0.0045} m={m} r={0.0025} cast />
            </group>
          </group>
        )
      })}
    </group>
  )
}

export function ThermostatModel({ w, h, finish, mats }: SurfaceProps) {
  const geo = useGeo()
  const m = mats.plate[plateFor(finish)]
  const dy0 = h * 0.36
  const dy1 = h - 0.011
  return (
    <>
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={0} z1={0.017} m={m} r={0.007} cast />
      <Bx x0={-w / 2 + 0.008} x1={w / 2 - 0.008} y0={dy0} y1={dy1} z0={0.015} z1={0.0182} m={mats.screen} r={0.003} />
      <mesh geometry={geo.plane()} material={mats.thermoDisplay} position={[0, (dy0 + dy1) / 2, 0.0184]} scale={[0.05, 0.028, 1]} />
      {[-1, 0, 1].map((k) => (
        <Cyl key={k} p={[k * 0.02, h * 0.19, 0.0172]} r={0.0045} len={0.0015} axis="z" m={m} />
      ))}
    </>
  )
}

/* ================================================================ sconces */

export const SCONCE_VARIANTS = ['globe', 'up', 'arm'] as const

function GlobeSconce({ w, h, m, mats, lit }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; lit: number }) {
  const geo = useGeo()
  const opal = useLitMaterial(mats.opal, lit * 2.4)
  const R = Math.min(w / 2, h * 0.32) * 0.98
  const py = Math.min(0.075, h - R * 2 - 0.01)
  const zc = Math.max(R + 0.01, 0.1)
  const cy = h - R
  const cupTop = cy - R * 0.82
  return (
    <>
      <Cyl p={[0, py, 0.006]} r={0.05} len={0.012} axis="z" m={m} cast />
      <Cyl p={[0, py, 0.0135]} r={0.034} len={0.003} axis="z" m={m} />
      <Cyl p={[0, py, (0.012 + zc) / 2]} r={0.0065} len={zc - 0.012} axis="z" m={m} cast />
      <Sph p={[0, py, zc]} r={0.0068} m={m} />
      <Cyl p={[0, (py + cupTop - 0.03) / 2, zc]} r={0.0065} len={cupTop - 0.03 - py} m={m} />
      <Cyl p={[0, cupTop - 0.015, zc]} r={0.024} r2={0.015} len={0.03} m={m} cast />
      <mesh geometry={geo.sphere(R)} material={opal} position={[0, cy, zc]} castShadow />
    </>
  )
}

function UpSconce({ w, h, m, mats, lit, hi }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; lit: number; hi: boolean }) {
  const geo = useGeo()
  const inner = useLitMaterial(mats.opal, lit * 1.6)
  const R = w / 2
  const seg = hi ? 40 : 16
  const outer = geo.get(`fxbowl:${seg}`, () => new THREE.SphereGeometry(1, seg, seg / 2, 0, Math.PI, Math.PI / 2, Math.PI / 2))
  const inside = geo.get(`fxbowlin:${seg}`, () => flipped(outer))
  const sy = (h - 0.01) / R
  return (
    <>
      <mesh geometry={outer} material={m} position={[0, h, 0]} scale={[R, sy * R, R]} castShadow receiveShadow />
      <mesh geometry={inside} material={inner} position={[0, h, 0]} scale={[R * 0.985, sy * R * 0.97, R * 0.985]} />
      <mesh geometry={geo.torus(R, 0.0035, Math.PI)} material={m} position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} />
    </>
  )
}

function ArmSconce({ w, h, m, mats, lit }: { w: number; h: number; m: THREE.Material; mats: FixtureMats; lit: number }) {
  const geo = useGeo()
  const shade = useLitMaterial(mats.shade, lit * 0.9)
  const bulb = useLitMaterial(mats.bulb, lit * 3)
  const armY = h - 0.06
  const reach = 0.3
  const rb = Math.min(0.095, w / 2 - 0.004)
  const rt = rb * 0.66
  const sh = Math.min(0.14, h * 0.42)
  const sTop = armY - 0.045
  return (
    <>
      <Bx x0={-0.032} x1={0.032} y0={h - 0.15} y1={h - 0.01} z0={0} z1={0.012} m={m} r={0.005} cast />
      <Cyl p={[0, armY, 0.026]} r={0.012} len={0.05} m={m} cast />
      <Cyl p={[0, armY, (0.026 + reach) / 2]} r={0.0055} len={reach - 0.026} axis="z" m={m} cast />
      <Sph p={[0, armY, reach]} r={0.0075} m={m} />
      <Cyl p={[0, armY - 0.02, reach]} r={0.0055} len={0.04} m={m} />
      <Cyl p={[0, sTop - 0.012, reach]} r={0.013} len={0.026} m={m} />
      <mesh geometry={geo.cyl(rt, rb, sh, true)} material={shade} position={[0, sTop - sh / 2, reach]} castShadow />
      <mesh geometry={geo.torus(rt, 0.0018)} material={m} position={[0, sTop, reach]} rotation={[Math.PI / 2, 0, 0]} />
      <Sph p={[0, sTop - 0.05, reach]} r={0.026} m={bulb} />
    </>
  )
}

export function SconceModel({ variant, w, h, finish, mats, lit, tier }: SurfaceProps) {
  const m = mats.finish[finish]
  const l = THREE.MathUtils.clamp(lit, 0, 1)
  if (variant === 'up') return <UpSconce w={w} h={h} m={m} mats={mats} lit={l} hi={tier === 'high'} />
  if (variant === 'arm') return <ArmSconce w={w} h={h} m={m} mats={mats} lit={l} />
  return <GlobeSconce w={w} h={h} m={m} mats={mats} lit={l} />
}

/* ================================================================= mirror */

export const MIRROR_VARIANTS = ['round', 'rect', 'arch'] as const

export function MirrorModel({ variant, w, h, finish, mats }: SurfaceProps) {
  const geo = useGeo()
  const fH = mats.finish[finish]
  const fV = mats.finishV[finish]
  const fd = 0.024
  if (variant === 'rect' || variant === 'arch') {
    if (variant === 'rect') {
      const fw = 0.016
      return (
        <>
          <Bx x0={-w / 2} x1={w / 2} y0={h - fw} y1={h} z0={0} z1={fd} m={fH} r={0.004} cast />
          <Bx x0={-w / 2} x1={w / 2} y0={0} y1={fw} z0={0} z1={fd} m={fH} r={0.004} cast />
          <Bx x0={-w / 2} x1={-w / 2 + fw} y0={fw} y1={h - fw} z0={0} z1={fd} m={fV} r={0.004} cast />
          <Bx x0={w / 2 - fw} x1={w / 2} y0={fw} y1={h - fw} z0={0} z1={fd} m={fV} r={0.004} cast />
          <Bx x0={-w / 2 + 0.004} x1={w / 2 - 0.004} y0={0.004} y1={h - 0.004} z0={0.004} z1={0.016} m={mats.dark} r={0.001} />
          <mesh geometry={geo.plane()} material={mats.mirror} position={[0, h / 2, 0.0162]} scale={[w - fw * 2 + 0.004, h - fw * 2 + 0.004, 1]} />
        </>
      )
    }
    const fw = 0.018
    const frame = extruded(
      geo,
      `march:${q(w)}:${q(h)}`,
      () => {
        const s = archPath(new THREE.Shape(), w, h) as THREE.Shape
        // Inner outline, offset by the frame width.
        s.holes.push(translated(archPath(new THREE.Path(), w - fw * 2, h - fw * 2, true), 0, fw))
        return s
      },
      { depth: fd, bevel: 0.003 },
    )
    const glass = geo.get(`fxmarchg:${q(w)}:${q(h)}`, () => {
      const g = new THREE.ShapeGeometry(archPath(new THREE.Shape(), w - fw * 2 + 0.006, h - fw * 2 + 0.006) as THREE.Shape, 40)
      g.translate(0, fw - 0.003, 0)
      return g
    })
    return (
      <>
        <mesh geometry={frame} material={fH} castShadow receiveShadow />
        <mesh geometry={glass} material={mats.mirror} position={[0, 0, 0.016]} />
        <mesh geometry={glass} material={mats.dark} position={[0, 0, 0.004]} />
      </>
    )
  }
  const R = Math.min(w, h) / 2
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={ring(geo, R - 0.012, R, fd, 0.002)} material={fH} castShadow receiveShadow />
      <mesh geometry={geo.get(`fxdisc:${q(R)}`, () => new THREE.CircleGeometry(R - 0.008, 64))} material={mats.mirror} position={[0, 0, 0.016]} />
      <mesh geometry={geo.get(`fxdisc:${q(R)}`, () => new THREE.CircleGeometry(R - 0.008, 64))} material={mats.dark} position={[0, 0, 0.004]} />
    </group>
  )
}

/** Copy a path shifted by (dx, dy) — sampled, which is plenty for a hole outline. */
function translated(path: THREE.Path, dx: number, dy: number): THREE.Path {
  const pts = path.getPoints(48)
  const out = new THREE.Path()
  pts.forEach((p, i) => (i === 0 ? out.moveTo(p.x + dx, p.y + dy) : out.lineTo(p.x + dx, p.y + dy)))
  return out
}

/* ===================================================================== tv */

export const TV_VARIANTS = ['tv55', 'tv65'] as const

export function TvModel({ w, h, mats }: SurfaceProps) {
  const geo = useGeo()
  const z0 = 0.046
  const pt = 0.011
  return (
    <>
      {/* Wall bracket and the electronics hump behind the panel. */}
      <Bx x0={-0.2} x1={0.2} y0={h * 0.3} y1={h * 0.7} z0={0} z1={0.014} m={mats.iron} r={0.004} />
      <Bx x0={-w * 0.3} x1={w * 0.3} y0={h * 0.18} y1={h * 0.78} z0={0.012} z1={z0 + 0.002} m={mats.tvBody} r={0.012} cast />
      <Bx x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={z0} z1={z0 + pt} m={mats.tvBody} r={0.0045} cast />
      <mesh geometry={geo.plane()} material={mats.screen} position={[0, h / 2 + 0.002, z0 + pt + 0.0003]} scale={[w - 0.012, h - 0.016, 1]} />
      <Bx x0={-0.02} x1={0.02} y0={-0.004} y1={0.005} z0={z0 + 0.002} z1={z0 + pt} m={mats.tvBody} r={0.002} />
      <Cyl p={[0.03, 0.0035, z0 + pt + 0.0003]} r={0.0012} len={0.0005} axis="z" m={mats.acDisplay} />
    </>
  )
}
