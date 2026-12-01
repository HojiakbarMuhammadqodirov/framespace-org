import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import { getOutsideViewTexture } from '@/three/materials/floors'
import {
  FixtureModel,
  FIXTURE_VARIANTS,
  createFixtureMats,
  disposeFixtureMats,
  fixtureDefaults,
  type FixtureFinish,
  type FixtureMats,
} from '@/three/builder/fixtures/models'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/fixtures — every fixture kind × variant on a piece of wall.
 * Windows, doors and openings get a real hole through an extruded wall (what
 * the builder does), so the reveal lining can be checked; the rest sit on a
 * plain slab. The last rows try other finishes and wall thicknesses.
 */

const HOLE_KINDS = new Set(['window', 'door', 'opening'])

const TIER: 'high' | 'low' =
  new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('tier') === 'low' ? 'low' : 'high'

let shared: { mats: FixtureMats; glass: THREE.Material; wall: THREE.Material; users: number } | null = null

function useShared() {
  const s = useMemo(() => {
    if (!shared) {
      const glass = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
      glass.map = getOutsideViewTexture()
      shared = {
        mats: createFixtureMats(TIER),
        glass,
        wall: new THREE.MeshStandardMaterial({ color: '#ece6dc', roughness: 0.95 }),
        users: 0,
      }
    }
    return shared
  }, [])
  useEffect(() => {
    s.users += 1
    return () => {
      s.users -= 1
      if (s.users === 0 && shared === s) {
        disposeFixtureMats(s.mats)
        s.wall.dispose()
        shared = null
      }
    }
  }, [s])
  return s
}

interface Spec {
  key: string
  kind: string
  variant: string
  finish: FixtureFinish
  wallT?: number
  w?: number
  h?: number
  sill?: number
}

function WallPiece({ kind, variant, w, h, sill, wallT, W, H, m }: {
  kind: string
  variant: string
  w: number
  h: number
  sill: number
  wallT: number
  W: number
  H: number
  m: THREE.Material
}) {
  const geo = useMemo(() => {
    if (!HOLE_KINDS.has(kind)) return null
    const s = new THREE.Shape()
    s.moveTo(-W / 2, 0)
    s.lineTo(W / 2, 0)
    s.lineTo(W / 2, H)
    s.lineTo(-W / 2, H)
    s.lineTo(-W / 2, 0)
    const hole = new THREE.Path()
    const y0 = sill
    if (kind === 'opening' && variant === 'arch') {
      const r = w / 2
      const yc = y0 + h - r
      hole.moveTo(-r, y0 + 0.0001)
      hole.lineTo(-r, yc)
      hole.absarc(0, yc, r, Math.PI, 0, true)
      hole.lineTo(r, y0 + 0.0001)
      hole.lineTo(-r, y0 + 0.0001)
    } else {
      hole.moveTo(-w / 2, y0 + 0.0001)
      hole.lineTo(-w / 2, y0 + h)
      hole.lineTo(w / 2, y0 + h)
      hole.lineTo(w / 2, y0 + 0.0001)
      hole.lineTo(-w / 2, y0 + 0.0001)
    }
    s.holes.push(hole)
    const g = new THREE.ExtrudeGeometry(s, { depth: wallT, bevelEnabled: false, curveSegments: 48 })
    g.translate(0, 0, -wallT)
    return g
  }, [kind, variant, w, h, sill, wallT, W, H])
  useEffect(() => () => geo?.dispose(), [geo])
  if (geo) return <mesh geometry={geo} material={m} castShadow receiveShadow />
  return (
    <mesh position={[0, H / 2, -wallT / 2]} material={m} receiveShadow castShadow>
      <boxGeometry args={[W, H, wallT]} />
    </mesh>
  )
}

function FixtureCell({ spec, w, h, sill, wallT, W, H }: { spec: Spec; w: number; h: number; sill: number; wallT: number; W: number; H: number }) {
  const s = useShared()
  const lit = spec.kind === 'sconce' ? 0.9 : 0
  return (
    <group position={[0, 0, wallT / 2]}>
      <WallPiece kind={spec.kind} variant={spec.variant} w={w} h={h} sill={sill} wallT={wallT} W={W} H={H} m={s.wall} />
      <group position={[0, sill, 0]}>
        <FixtureModel
          kind={spec.kind}
          variant={spec.variant}
          w={w}
          h={h}
          wallT={wallT}
          finish={spec.finish}
          mats={s.mats}
          glass={s.glass}
          lit={lit}
          tier={TIER}
        />
      </group>
    </group>
  )
}

const SPECS: Spec[] = []
for (const [kind, variants] of Object.entries(FIXTURE_VARIANTS)) {
  for (const variant of variants) {
    const finish: FixtureFinish =
      kind === 'tv' ? 'black' : kind === 'sconce' ? 'brass' : kind === 'mirror' ? 'brass' : kind === 'door' && variant === 'entrance' ? 'anthracite' : kind === 'door' && variant === 'sliding' ? 'oak' : kind === 'towelRail' ? 'chrome' : 'white'
    SPECS.push({ key: `${kind}-${variant}`, kind, variant, finish })
  }
}
// Finishes and wall thicknesses.
SPECS.push(
  { key: 'f-window-oak', kind: 'window', variant: 'casement', finish: 'oak', wallT: 0.36 },
  { key: 'f-window-anth', kind: 'window', variant: 'triple', finish: 'anthracite', wallT: 0.45 },
  { key: 'f-window-thin', kind: 'window', variant: 'single', finish: 'black', wallT: 0.1 },
  { key: 'f-door-walnut', kind: 'door', variant: 'panel', finish: 'walnut', wallT: 0.12 },
  { key: 'f-door-oak', kind: 'door', variant: 'flush', finish: 'oak' },
  { key: 'f-door-black', kind: 'door', variant: 'glazed', finish: 'black', wallT: 0.3 },
  { key: 'f-open-oak', kind: 'opening', variant: 'arch', finish: 'oak', wallT: 0.4 },
  { key: 'f-rad-anth', kind: 'radiator', variant: 'vertical', finish: 'anthracite' },
  { key: 'f-rad-black', kind: 'radiator', variant: 'column', finish: 'black' },
  { key: 'f-mirror-chrome', kind: 'mirror', variant: 'round', finish: 'black' },
  { key: 'f-sconce-white', kind: 'sconce', variant: 'arm', finish: 'black' },
  { key: 'f-sockets', kind: 'socket', variant: 'double', finish: 'black' },
  { key: 'f-socket-steel', kind: 'socket', variant: 'single', finish: 'steel' },
  { key: 'f-switch-brass', kind: 'switch', variant: 'double', finish: 'brass' },
  { key: 'f-thermo-black', kind: 'thermostat', variant: 'digital', finish: 'black' },
  { key: 'f-mirror-oak', kind: 'mirror', variant: 'arch', finish: 'oak' },
)

// ?zoom=N scales each piece up about its own centre (camera unchanged): close-ups.
const ZOOM = Math.max(1, Number(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('zoom')) || 1)

const CELLS: Cell[] = SPECS.map((spec) => {
  const d = fixtureDefaults(spec.kind, spec.variant) ?? { w: 0.5, h: 0.5, sill: 0.5 }
  const w = spec.w ?? d.w
  const h = spec.h ?? d.h
  const sill = spec.sill ?? d.sill
  const wallT = spec.wallT ?? 0.2
  const small = w < 0.2 && h < 0.2
  // Small pieces get a small wall at their own height so close-ups frame well.
  const W = small ? 0.5 : Math.max(w + 0.5, 1.0)
  const H = small ? sill + h + 0.25 : Math.max(sill + h + 0.35, 1.2)
  return {
    key: spec.key,
    label: `${spec.kind} · ${spec.variant} · ${spec.finish}${spec.wallT ? ` · wall ${Math.round(spec.wallT * 100)}` : ''}`,
    w: W,
    d: wallT + 0.3,
    h: H,
    node:
      ZOOM > 1 ? (
        <group position={[0, Math.max(H * 0.36, ZOOM * (h / 2 + 0.06)) - ZOOM * (sill + h / 2), 0]} scale={ZOOM}>
          <FixtureCell spec={spec} w={w} h={h} sill={sill} wallT={wallT} W={W} H={H} />
        </group>
      ) : (
        <FixtureCell spec={spec} w={w} h={h} sill={sill} wallT={wallT} W={W} H={H} />
      ),
  }
})

export default function FixturesLineup() {
  return <Stage title="Fixtures" cells={CELLS} />
}
