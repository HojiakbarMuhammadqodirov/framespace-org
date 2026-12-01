import * as THREE from 'three'

import type { GeoCache } from '../geometry'

/**
 * Geometry builders for sanitaryware, appliances and light fittings.
 *
 * Two workhorses:
 *  - `loft`: a lathe generalised to superellipse / rounded-rectangle cross
 *    sections. A profile of rings (each with its own size, squareness and
 *    centre) is swept into one smooth, indexed surface — a WC pan going up the
 *    outside, over the rim and down into the bowl is a single mesh with
 *    seamless normals, the way a glazed casting reads.
 *  - `slab`: a rounded-rectangle plate with filleted edges and rounded-rect
 *    holes (vanity tops, worktops with a sink cut-out). Flat faces keep exact
 *    flat normals; the fillets get analytic ones.
 *
 * Everything is cached in the scene's GeoCache under a key built from the
 * rounded parameters.
 */

const q = (n: number) => Math.round(n * 1000)

export interface Ring {
  y: number
  /** Half-extent along X. */
  a: number
  /** Half-extent along Z. */
  b: number
  /** Superellipse exponent (2 = ellipse, 4+ = squircle). 'se' shape only. */
  n?: number
  /** Corner radius. 'rr' shape only. */
  r?: number
  cx?: number
  cz?: number
  /** Narrows the +Z end (egg / WC-bowl plan). 'se' shape only. */
  egg?: number
}

export type RingShape = 'se' | 'rr'

/* -------------------------------------------------------- rounded rectangle */

/** Point k (0..P) of the first quadrant of a rounded rectangle, with its
 * outward normal. Runs from (a, 0) to (0, b). */
function rrQ0(a: number, b: number, r: number, ns: number, nc: number, k: number): [number, number, number, number] {
  if (k < ns) return [a, ((b - r) * k) / ns, 1, 0]
  if (k < ns + nc) {
    const t = ((k - ns) / nc) * (Math.PI / 2)
    return [a - r + r * Math.cos(t), b - r + r * Math.sin(t), Math.cos(t), Math.sin(t)]
  }
  const kk = k - ns - nc
  return [(a - r) * (1 - kk / ns), b, 0, 1]
}

/** A closed rounded-rectangle outline, counter-clockwise from +X, as
 * [x, z, nx, nz] tuples. Same count for any size, so outlines can be lofted. */
export function rrOutline(a: number, b: number, r: number, nc: number, ns = 2): Array<[number, number, number, number]> {
  const rr = Math.max(0.0005, Math.min(r, a * 0.999, b * 0.999))
  const P = ns * 2 + nc
  const out: Array<[number, number, number, number]> = []
  for (let qd = 0; qd < 4; qd += 1) {
    for (let k = 0; k < P; k += 1) {
      const kk = qd === 1 || qd === 3 ? P - k : k
      const [x, z, nx, nz] = rrQ0(a, b, rr, ns, nc, kk)
      const sx = qd === 1 || qd === 2 ? -1 : 1
      const sz = qd === 2 || qd === 3 ? -1 : 1
      out.push([x * sx, z * sz, nx * sx, nz * sz])
    }
  }
  return out
}

function ringPoints(ring: Ring, shape: RingShape, seg: number): Array<[number, number]> {
  const cx = ring.cx ?? 0
  const cz = ring.cz ?? 0
  if (shape === 'rr') {
    const nc = Math.max(3, Math.round(seg / 8))
    return rrOutline(ring.a, ring.b, ring.r ?? 0.02, nc).map(([x, z]) => [cx + x, cz + z])
  }
  const n = ring.n ?? 2
  const egg = ring.egg ?? 0
  const ex = 2 / n
  const out: Array<[number, number]> = []
  for (let i = 0; i < seg; i += 1) {
    const t = (i / seg) * Math.PI * 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    const xn = Math.sign(c) * Math.pow(Math.abs(c), ex)
    const zn = Math.sign(s) * Math.pow(Math.abs(s), ex)
    out.push([cx + ring.a * xn * (1 - egg * zn), cz + ring.b * zn])
  }
  return out
}

export interface LoftOptions {
  shape?: RingShape
  capStart?: boolean
  capEnd?: boolean
  /** Join the last ring back to the first (a closed tube, e.g. a seat ring). */
  closed?: boolean
}

/**
 * Sweep rings into one smooth surface. Winding follows THREE.LatheGeometry:
 * walking the profile up the outside, normals face out; over the top and down
 * the inside, they face into the cavity.
 */
export function loftGeometry(rings: Ring[], seg: number, opts: LoftOptions = {}): THREE.BufferGeometry {
  const shape = opts.shape ?? 'se'
  const pts = rings.map((r) => ringPoints(r, shape, seg))
  const N = pts[0].length
  const R = rings.length
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let i = 0; i < R; i += 1) {
    for (let j = 0; j < N; j += 1) {
      const [x, z] = pts[i][j]
      positions.push(x, rings[i].y, z)
      uvs.push(j / N, i / Math.max(1, R - 1))
    }
  }
  const id = (i: number, j: number) => (i % R) * N + (j % N)
  const last = opts.closed ? R : R - 1
  for (let i = 0; i < last; i += 1) {
    for (let j = 0; j < N; j += 1) {
      const a = id(i, j)
      const b = id(i + 1, j)
      const c = id(i, j + 1)
      const d = id(i + 1, j + 1)
      indices.push(a, b, c, c, b, d)
    }
  }
  const cap = (ri: number, start: boolean) => {
    const ring = rings[ri]
    const ci = positions.length / 3
    positions.push(ring.cx ?? 0, ring.y, ring.cz ?? 0)
    uvs.push(0.5, start ? 0 : 1)
    for (let j = 0; j < N; j += 1) {
      if (start) indices.push(ci, id(ri, j), id(ri, j + 1))
      else indices.push(ci, id(ri, j + 1), id(ri, j))
    }
  }
  if (opts.capStart) cap(0, true)
  if (opts.capEnd) cap(R - 1, false)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/* -------------------------------------------------------------------- slab */

export interface Hole {
  x: number
  z: number
  a: number
  b: number
  r: number
}

/**
 * A plate of thickness t, bottom at y = 0, plan a rounded rectangle w × d
 * (corner radius r) with a fillet rb on its top and bottom edges. Holes are
 * rounded rectangles whose top edge is filleted and whose wall stops at
 * y = t - rb, where a bowl loft is meant to take over.
 */
export function slabGeometry(w: number, d: number, t: number, r: number, rb: number, holes: Hole[], nc: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const fil = Math.max(2, Math.round(nc / 2))
  const rbb = Math.min(rb, t / 2 - 1e-4)

  type Contour = { pts: Array<[number, number, number, number]>; hole: boolean }
  const contours: Contour[] = [{ pts: rrOutline(w / 2, d / 2, r, nc, 1), hole: false }]
  for (const h of holes) {
    contours.push({
      pts: rrOutline(h.a, h.b, h.r, nc, 1).map(([x, z, nx, nz]) => [h.x + x, h.z + z, -nx, -nz]),
      hole: true,
    })
  }

  const v = new THREE.Vector3()
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const pushTri = (a: number, b: number, c: number, want: THREE.Vector3) => {
    const A = v.fromArray(positions, a * 3).clone()
    e1.fromArray(positions, b * 3).sub(A)
    e2.fromArray(positions, c * 3).sub(A)
    const n = e1.cross(e2)
    if (n.dot(want) < 0) indices.push(a, c, b)
    else indices.push(a, b, c)
  }

  // Edge strips.
  for (const c of contours) {
    const prof: Array<[number, number, number, number]> = [] // off, y, nr, ny
    for (let k = 0; k <= fil; k += 1) {
      const p = (k / fil) * (Math.PI / 2)
      prof.push([-rbb + rbb * Math.sin(p), t - rbb + rbb * Math.cos(p), Math.sin(p), Math.cos(p)])
    }
    if (!c.hole) {
      for (let k = 0; k <= fil; k += 1) {
        const p = Math.PI / 2 + (k / fil) * (Math.PI / 2)
        prof.push([-rbb + rbb * Math.sin(p), rbb + rbb * Math.cos(p), Math.sin(p), Math.cos(p)])
      }
    }
    const base = positions.length / 3
    const M = c.pts.length
    for (const [x, z, nx, nz] of c.pts) {
      for (const [off, y, nr, ny] of prof) {
        positions.push(x + nx * off, y, z + nz * off)
        normals.push(nx * nr, ny, nz * nr)
      }
    }
    const K = prof.length
    for (let j = 0; j < M; j += 1) {
      const [, , nx, nz] = c.pts[j]
      for (let k = 0; k < K - 1; k += 1) {
        const a = base + j * K + k
        const b = base + ((j + 1) % M) * K + k
        const want = new THREE.Vector3(nx * prof[k][2], prof[k][3], nz * prof[k][2])
        if (Math.abs(prof[k][3]) > 0.999) want.set(nx, 0, nz).multiplyScalar(0.01).add(new THREE.Vector3(0, prof[k][3], 0))
        pushTri(a, b, a + 1, want)
        pushTri(a + 1, b, b + 1, want)
      }
    }
  }

  // Flat caps, triangulated from the same contour points.
  const capAt = (y: number, up: boolean) => {
    const off = (c: Contour) => (c.hole && !up ? 0 : -rbb)
    const rings2 = contours.map((c) =>
      c.pts.map(([x, z, nx, nz]) => new THREE.Vector2(x + nx * off(c), z + nz * off(c))),
    )
    const outer = rings2[0]
    const hs = rings2.slice(1)
    if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse()
    hs.forEach((h) => {
      if (!THREE.ShapeUtils.isClockWise(h)) h.reverse()
    })
    const faces = THREE.ShapeUtils.triangulateShape(outer, hs)
    const base = positions.length / 3
    const all = [outer, ...hs].flat()
    for (const p of all) {
      positions.push(p.x, y, p.y)
      normals.push(0, up ? 1 : -1, 0)
    }
    const want = new THREE.Vector3(0, up ? 1 : -1, 0)
    for (const f of faces) pushTri(base + f[0], base + f[1], base + f[2], want)
  }
  capAt(t, true)
  capAt(0, false)

  const uvs: number[] = []
  for (let i = 0; i < positions.length; i += 3) uvs.push(positions[i] / w + 0.5, positions[i + 2] / d + 0.5)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeBoundingSphere()
  return g
}

/* --------------------------------------------------------------- the cache */

const ringKey = (r: Ring) =>
  [r.y, r.a, r.b, r.n ?? 2, r.r ?? 0, r.cx ?? 0, r.cz ?? 0, r.egg ?? 0].map(q).join(',')

/** Cached builders, layered on the scene's GeoCache. */
export class HomeGeo {
  constructor(readonly g: GeoCache) {}

  get high() {
    return this.g.detail === 'high'
  }

  /** Ring segment count for lofts, by tier. */
  get seg() {
    return this.high ? 72 : 32
  }

  loft(name: string, rings: Ring[], opts: LoftOptions = {}) {
    const key = `hloft:${name}:${opts.shape ?? 'se'}:${opts.capStart ? 1 : 0}${opts.capEnd ? 1 : 0}${opts.closed ? 1 : 0}:${rings.map(ringKey).join('|')}`
    return this.g.get(key, () => loftGeometry(rings, this.seg, opts))
  }

  slab(w: number, d: number, t: number, r: number, rb: number, holes: Hole[] = []) {
    const hk = holes.map((h) => [h.x, h.z, h.a, h.b, h.r].map(q).join(',')).join('|')
    return this.g.get(`hslab:${q(w)}:${q(d)}:${q(t)}:${q(r)}:${q(rb)}:${hk}`, () =>
      slabGeometry(w, d, t, r, rb, holes, this.high ? 10 : 5),
    )
  }

  /** A tube along a smooth curve through the given points. */
  tube(points: Array<[number, number, number]>, radius: number, closed = false, tension = 0.5) {
    const key = `htube:${q(radius)}:${closed ? 1 : 0}:${q(tension)}:${points.map((p) => p.map(q).join(',')).join('|')}`
    return this.g.get(key, () => {
      const curve = new THREE.CatmullRomCurve3(
        points.map((p) => new THREE.Vector3(...p)),
        closed,
        'catmullrom',
        tension,
      )
      return new THREE.TubeGeometry(curve, this.high ? 48 : 20, radius, this.high ? 14 : 8, closed)
    })
  }

  /** A lathe from [radius, y] points; smooth unless the profile doubles a point. */
  lathe(name: string, profile: Array<[number, number]>, segments?: number) {
    return this.g.get(`hlathe:${name}:${profile.map((p) => p.map(q).join(',')).join('|')}`, () => {
      const g = new THREE.LatheGeometry(
        profile.map(([x, y]) => new THREE.Vector2(x, y)),
        segments ?? (this.high ? 56 : 20),
      )
      g.computeVertexNormals()
      return g
    })
  }

  cyl(rTop: number, rBottom: number, h: number, radial?: number, open = false, thetaStart = 0, thetaLength = Math.PI * 2) {
    const rs = radial ?? (this.high ? 40 : 16)
    return this.g.get(`hcyl:${q(rTop)}:${q(rBottom)}:${q(h)}:${rs}:${open}:${q(thetaStart)}:${q(thetaLength)}`, () =>
      new THREE.CylinderGeometry(rTop, rBottom, h, rs, 1, open, thetaStart, thetaLength),
    )
  }

  sphere(r: number, phiLen = Math.PI * 2, thetaLen = Math.PI) {
    return this.g.get(`hsph:${q(r)}:${q(phiLen)}:${q(thetaLen)}`, () =>
      new THREE.SphereGeometry(r, this.high ? 40 : 18, this.high ? 28 : 12, 0, phiLen, 0, thetaLen),
    )
  }

  torus(r: number, tube: number, arc = Math.PI * 2) {
    return this.g.get(`htor:${q(r)}:${q(tube)}:${q(arc)}`, () =>
      new THREE.TorusGeometry(r, tube, this.high ? 12 : 6, this.high ? 64 : 24, arc),
    )
  }

  block(w: number, h: number, d: number, r = 0.004) {
    return this.g.block(w, h, d, r)
  }

  box() {
    return this.g.box()
  }
}

const homeGeoCache = new WeakMap<GeoCache, HomeGeo>()
export function homeGeo(g: GeoCache): HomeGeo {
  let h = homeGeoCache.get(g)
  if (!h) {
    h = new HomeGeo(g)
    homeGeoCache.set(g, h)
  }
  return h
}
