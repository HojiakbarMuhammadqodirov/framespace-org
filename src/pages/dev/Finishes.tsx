import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

import type { QualityTier } from '@/features/room-builder/quality'
import { WALL_FINISHES, applyWallFinish, type WallFinishKey } from '@/three/materials/wallFinishes'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/finishes — every wall finish on a 1.6 × 2.6 m slab whose
 * UVs are in metres (u along, v up from the floor), the same convention as
 * the builder's walls. `?tier=low` previews the low tier.
 */
const W = 1.6
const H = 2.6
const D = 0.1

/** A box standing on the floor with metre UVs on every face. */
function slabGeometry(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  g.translate(0, h / 2, 0)
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const uv = g.attributes.uv
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) + w / 2
    const y = pos.getY(i)
    const z = pos.getZ(i) + d / 2
    const nx = nor.getX(i)
    const nz = nor.getZ(i)
    if (Math.abs(nz) > 0.5) uv.setXY(i, nz > 0 ? x : w - x, y)
    else if (Math.abs(nx) > 0.5) uv.setXY(i, nx > 0 ? d - z : z, y)
    else uv.setXY(i, x, z)
  }
  uv.needsUpdate = true
  return g
}

function tierParam(): QualityTier {
  const q = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  return q.get('tier') === 'low' ? 'low' : 'high'
}

/**
 * `?dist=1.2` moves the camera that many metres in front of the slab, at eye
 * height, for close-up checks (use with `?only=<id>&cols=1`).
 */
function CloseUp() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as {
    target: THREE.Vector3
    update: () => void
  } | null
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const dist = Number(q.get('dist'))
    if (!dist) return
    const eye = Number(q.get('eye') ?? 1.3)
    const look = Number(q.get('look') ?? eye)
    camera.position.set(Number(q.get('x') ?? 0), eye, D / 2 + dist)
    if (controls) {
      controls.target.set(0, look, 0)
      controls.update()
    } else camera.lookAt(0, look, 0)
  }, [camera, controls])
  return null
}

function Slab({ id, tint }: { id: WallFinishKey; tint: string }) {
  const geometry = useMemo(() => slabGeometry(W, H, D), [])
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial()
    applyWallFinish(m, id, tint, tierParam())
    return m
  }, [id, tint])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )
  return (
    <group>
      <CloseUp />
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
      {/* Skirting board, as the room builder draws it. */}
      <mesh position={[0, 0.04, D / 2 + 0.009]} castShadow receiveShadow>
        <boxGeometry args={[W, 0.08, 0.018]} />
        <meshStandardMaterial color="#efeae2" roughness={0.5} />
      </mesh>
    </group>
  )
}

const CELLS: Cell[] = WALL_FINISHES.map((f) => ({
  key: f.id,
  label: `${f.id} · ${f.scale}`,
  w: W,
  d: D,
  h: H,
  node: <Slab id={f.id} tint={f.tint} />,
}))

export default function FinishesLineup() {
  return <Stage title="Finishes" cells={CELLS} />
}
