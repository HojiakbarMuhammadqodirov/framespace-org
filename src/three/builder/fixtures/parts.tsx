import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { GeoCache } from '../../furniture/geometry'
import { useGeo } from '../../furniture/models'

/**
 * Small building blocks shared by the fixture models: boxes given by their
 * extents, cylinders along an axis, cached extrusions and merged combs.
 * Everything pulls its geometry from the scene's GeoCache.
 */

export type V3 = [number, number, number]

const q = (n: number) => Math.round(n * 10000)

interface BxProps {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
  m: THREE.Material
  /** Edge radius (clamped by the block builder). */
  r?: number
  cast?: boolean
  recv?: boolean
  rot?: V3
  renderOrder?: number
}

/** A rounded box given by its min/max extents. */
export function Bx({ x0, x1, y0, y1, z0, z1, m, r = 0.002, cast = false, recv = true, rot, renderOrder }: BxProps) {
  const geo = useGeo()
  const w = x1 - x0
  const h = y1 - y0
  const d = z1 - z0
  if (w < 0.0004 || h < 0.0004 || d < 0.0004) return null
  return (
    <mesh
      geometry={geo.block(w, h, d, Math.min(r, w / 2, h / 2, d / 2))}
      material={m}
      position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]}
      rotation={rot}
      castShadow={cast}
      receiveShadow={recv}
      renderOrder={renderOrder}
    />
  )
}

const AXIS_ROT: Record<'x' | 'y' | 'z', V3> = {
  x: [0, 0, Math.PI / 2],
  y: [0, 0, 0],
  z: [Math.PI / 2, 0, 0],
}

interface CylProps {
  p: V3
  r: number
  r2?: number
  len: number
  axis?: 'x' | 'y' | 'z'
  m: THREE.Material
  cast?: boolean
  /** Radial segments override (e.g. 6 for a hex nut). */
  seg?: number
}

/** A capped cylinder centred on `p`, running along `axis`. */
export function Cyl({ p, r, r2, len, axis = 'y', m, cast = false, seg }: CylProps) {
  const geo = useGeo()
  if (len <= 0.0002) return null
  const g = seg
    ? geo.get(`fxcyl:${q(r)}:${q(r2 ?? r)}:${q(len)}:${seg}`, () => new THREE.CylinderGeometry(r, r2 ?? r, len, seg))
    : geo.cyl(r, r2 ?? r, len)
  return <mesh geometry={g} material={m} position={p} rotation={AXIS_ROT[axis]} castShadow={cast} receiveShadow />
}

export function Sph({ p, r, m, s }: { p: V3; r: number; m: THREE.Material; s?: V3 }) {
  const geo = useGeo()
  return <mesh geometry={geo.sphere(r)} material={m} position={p} scale={s} receiveShadow />
}

/* ------------------------------------------------------------------ shapes */

/** Trace a rounded rectangle (centred on cx, cy) into a shape or hole path. */
export function roundRect(path: THREE.Path, w: number, h: number, r: number, cx = 0, cy = 0, hole = false) {
  const rr = Math.max(0.0001, Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5))
  const x0 = cx - w / 2
  const x1 = cx + w / 2
  const y0 = cy - h / 2
  const y1 = cy + h / 2
  if (!hole) {
    path.moveTo(x0 + rr, y0)
    path.lineTo(x1 - rr, y0)
    path.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false)
    path.lineTo(x1, y1 - rr)
    path.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false)
    path.lineTo(x0 + rr, y1)
    path.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false)
    path.lineTo(x0, y0 + rr)
    path.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false)
  } else {
    // Holes run the other way round.
    path.moveTo(x0 + rr, y0)
    path.absarc(x0 + rr, y0 + rr, rr, Math.PI * 1.5, Math.PI, true)
    path.lineTo(x0, y1 - rr)
    path.absarc(x0 + rr, y1 - rr, rr, Math.PI, Math.PI / 2, true)
    path.lineTo(x1 - rr, y1)
    path.absarc(x1 - rr, y1 - rr, rr, Math.PI / 2, 0, true)
    path.lineTo(x1, y0 + rr)
    path.absarc(x1 - rr, y0 + rr, rr, 0, -Math.PI / 2, true)
    path.lineTo(x0 + rr, y0)
  }
  return path
}

/** Rectangle with a semicircular top (arched mirror / arched opening outline). */
export function archPath(path: THREE.Path, w: number, h: number, hole = false) {
  const r = w / 2
  const yc = Math.max(0, h - r)
  if (!hole) {
    path.moveTo(-r, 0)
    path.lineTo(r, 0)
    path.lineTo(r, yc)
    path.absarc(0, yc, r, 0, Math.PI, false)
    path.lineTo(-r, 0)
  } else {
    path.moveTo(-r, 0)
    path.lineTo(-r, yc)
    path.absarc(0, yc, r, Math.PI, 0, true)
    path.lineTo(r, 0)
    path.lineTo(-r, 0)
  }
  return path
}

export interface ExtrudeOpts {
  depth: number
  bevel?: number
  curve?: number
}

/**
 * A cached extrusion: shape in XY, extruded from z = 0 to z = depth (+ any
 * bevel, which is folded back inside so the back stays on z = 0).
 */
export function extruded(geo: GeoCache, key: string, shape: () => THREE.Shape, { depth, bevel = 0, curve }: ExtrudeOpts) {
  const hi = geo.detail === 'high'
  const segs = curve ?? (hi ? 32 : 12)
  return geo.get(`fxext:${key}:${q(depth)}:${q(bevel)}:${segs}`, () => {
    const g = new THREE.ExtrudeGeometry(shape(), {
      depth: Math.max(0.0002, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: hi ? 3 : 1,
      curveSegments: segs,
    })
    g.translate(0, 0, bevel)
    g.computeVertexNormals()
    return g
  })
}

/** Half annulus (upper half), extruded along Z: arched linings and architraves. */
export function halfRing(geo: GeoCache, rIn: number, rOut: number, depth: number) {
  return extruded(
    geo,
    `hring:${q(rIn)}:${q(rOut)}`,
    () => {
      const s = new THREE.Shape()
      s.moveTo(rOut, 0)
      s.absarc(0, 0, rOut, 0, Math.PI, false)
      s.lineTo(-rIn, 0)
      s.absarc(0, 0, rIn, Math.PI, 0, true)
      s.lineTo(rOut, 0)
      return s
    },
    { depth, curve: geo.detail === 'high' ? 48 : 16 },
  )
}

/** Full annulus, extruded along Z. */
export function ring(geo: GeoCache, rIn: number, rOut: number, depth: number, bevel = 0) {
  return extruded(
    geo,
    `ring:${q(rIn)}:${q(rOut)}`,
    () => {
      const s = new THREE.Shape()
      s.absarc(0, 0, rOut, 0, Math.PI * 2, false)
      const h = new THREE.Path()
      h.absarc(0, 0, rIn, 0, Math.PI * 2, true)
      s.holes.push(h)
      return s
    },
    { depth, bevel, curve: geo.detail === 'high' ? 64 : 24 },
  )
}

/**
 * A row of identical boxes merged into one draw: grille slats, convector fins.
 * Bars are `bw` (X) × `bh` (Y) × `bd` (Z), spread along X at `pitch`,
 * centred on the origin.
 */
export function comb(geo: GeoCache, span: number, pitch: number, bw: number, bh: number, bd: number) {
  return geo.get(`comb:${q(span)}:${q(pitch)}:${q(bw)}:${q(bh)}:${q(bd)}`, () => {
    const n = Math.max(1, Math.floor(span / pitch))
    const start = -((n - 1) * pitch) / 2
    const parts: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i += 1) {
      const g = new THREE.BoxGeometry(bw, bh, bd)
      g.translate(start + i * pitch, 0, 0)
      parts.push(g)
    }
    const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
    parts.forEach((p) => p.dispose())
    return merged
  })
}

/** Merge a list of (geometry, matrix) parts once and cache the result. */
export function merged(geo: GeoCache, key: string, build: () => THREE.BufferGeometry[]) {
  return geo.get(`fxmerge:${key}`, () => {
    const parts = build().map((g) => (g.index ? g.toNonIndexed() : g))
    for (const p of parts) {
      // Keep the attribute sets identical across parts.
      if (!p.getAttribute('uv')) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.getAttribute('position').count) * 2), 2))
      for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(name)) p.deleteAttribute(name)
    }
    const out = mergeGeometries(parts, false) ?? new THREE.BufferGeometry()
    parts.forEach((p) => p.dispose())
    out.computeBoundingSphere()
    return out
  })
}

/** Flip a geometry inside-out (normals and winding), for the inner skin of a bowl. */
export function flipped(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.clone()
  const idx = g.getIndex()
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1)
      idx.setX(i + 1, idx.getX(i + 2))
      idx.setX(i + 2, a)
    }
    idx.needsUpdate = true
  }
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined
  if (n) {
    for (let i = 0; i < n.count; i += 1) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
    n.needsUpdate = true
  }
  return g
}

/**
 * A per-lamp clone of a shared emissive material, so each light can glow at
 * its own level. Disposed with the lamp; textures stay shared.
 */
export function useLitMaterial(base: THREE.Material, intensity: number): THREE.Material {
  const mat = useMemo(() => base.clone(), [base])
  useEffect(() => () => mat.dispose(), [mat])
  useLayoutEffect(() => {
    const m = mat as THREE.MeshStandardMaterial
    if ('emissiveIntensity' in m) m.emissiveIntensity = intensity
  }, [mat, intensity])
  return mat
}
