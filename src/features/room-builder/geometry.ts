/**
 * Plan geometry: footprints, walls, snapping and collision.
 *
 * Pure functions only — no React, no three. The scene and the panels both read
 * from here so a dimension label and a wall mesh can never disagree.
 */
import { fixtureDims } from './fixtures'
import type { Corner, Fixture, Item, Partition, Room, RoomShape, Vec2, Wall, WallId } from './types'

/** Grid the whole editor snaps to. 10 cm is what a tape measure actually gives. */
export const GRID = 0.1
/** Default outside-wall thickness; walls grow outward from the floor edge. */
export const WALL_T = 0.12
/** A piece closer than this to a wall is treated as meant to be against it. */
export const WALL_MAGNET = 0.45

export const ROOM_LIMITS = {
  width: [2, 12] as const,
  depth: [2, 12] as const,
  height: [2.2, 4.2] as const,
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export function snap(v: number, step: number = GRID): number {
  return Math.round(v / step) * step
}

/** Kills the −0 and the 0.30000000000000004 that shows up in a label. */
export function tidy(v: number): number {
  return Math.round(v * 1000) / 1000 + 0
}

/* ------------------------------------------------------------------ shapes */

export const SHAPE_PRESETS: Record<Exclude<RoomShape, 'custom'>, Room> = {
  rect: { shape: 'rect', width: 4, depth: 3, height: 2.7, notchW: 1.4, notchD: 1.2 },
  l: { shape: 'l', width: 5.2, depth: 4.4, height: 2.8, notchW: 1.8, notchD: 1.6 },
  studio: { shape: 'studio', width: 6.2, depth: 3.6, height: 3, notchW: 1.4, notchD: 1.2 },
}

/** Interior walls are thinner than outside ones: 10 cm of stud and board. */
export const PARTITION_T = 0.1
export const THICKNESS_LIMITS = [0.06, 0.6] as const
/** A custom outline may grow past the preset steppers' 12 m. */
export const OUTLINE_MAX = 24
/** Shortest wall an edit may leave behind. */
export const MIN_WALL = 0.1

/** The studio's partition stands off the north wall at this fraction of width. */
const PARTITION_AT = 0.62

/**
 * The preset's outline, wall ids matching the names walls had before they
 * could be edited, so fixtures and accent walls saved back then still land.
 */
function presetCorners(room: Room): Corner[] {
  const { width: w, depth: d } = room
  if (room.shape === 'l') {
    const nw = clamp(room.notchW, 0.6, w - 1.2)
    const nd = clamp(room.notchD, 0.6, d - 1.2)
    return [
      { id: 'north', x: 0, z: 0 },
      { id: 'east', x: w, z: 0 },
      { id: 'notchS', x: w, z: tidy(d - nd) },
      { id: 'notchE', x: tidy(w - nw), z: tidy(d - nd) },
      { id: 'south', x: tidy(w - nw), z: d },
      { id: 'west', x: 0, z: d },
    ]
  }
  return [
    { id: 'north', x: 0, z: 0 },
    { id: 'east', x: w, z: 0 },
    { id: 'south', x: w, z: d },
    { id: 'west', x: 0, z: d },
  ]
}

function presetPartitions(room: Room): Partition[] {
  if (room.shape !== 'studio') return []
  const px = snap(room.width * PARTITION_AT)
  const pl = Math.min(1.4, room.depth * 0.45)
  return [{ id: 'partition', a: { x: px, z: 0 }, b: { x: px, z: pl } }]
}

/** The outline: stored corners, or the preset's for scenes saved before them. */
export function cornersOf(room: Room): Corner[] {
  return room.corners && room.corners.length >= 3 ? room.corners : presetCorners(room)
}

export function partitionsOf(room: Room): Partition[] {
  return room.partitions ?? presetPartitions(room)
}

const mm = (v: number) => Math.round(v * 1000) / 1000 + 0

function boundsOf(points: Vec2[]) {
  let minX = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxZ = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.z < minZ) minZ = p.z
    if (p.x > maxX) maxX = p.x
    if (p.z > maxZ) maxZ = p.z
  }
  return { minX, minZ, maxX, maxZ }
}

/**
 * Settles a room: height and preset dimensions snapped and clamped, the
 * outline and partitions written out explicitly, `width`/`depth` read back
 * off the outline. A preset room is regenerated from its dimensions (wall
 * thicknesses survive by id); a custom one keeps its outline as drawn.
 *
 * Does NOT move the outline's origin — see `rebaseOutline`.
 */
export function normaliseRoom(room: Room): Room {
  const height = tidy(clamp(snap(room.height, 0.05), ROOM_LIMITS.height[0], ROOM_LIMITS.height[1]))
  const thick = new Map<string, number | undefined>()
  room.corners?.forEach((c) => thick.set(c.id, c.t))
  room.partitions?.forEach((p) => thick.set(p.id, p.t))
  const withT = <T extends { id: string; t?: number }>(x: T): T => {
    const t = thick.get(x.id)
    return t === undefined ? x : { ...x, t }
  }

  if (room.shape !== 'custom') {
    // `tidy` after `snap`: 68 × 0.1 is 6.800000000000001 in floating point, and
    // that is what ended up saved, sent to the render API and shown in a label.
    const width = tidy(clamp(snap(room.width), ROOM_LIMITS.width[0], ROOM_LIMITS.width[1]))
    const depth = tidy(clamp(snap(room.depth), ROOM_LIMITS.depth[0], ROOM_LIMITS.depth[1]))
    const base: Room = {
      ...room,
      width,
      depth,
      height,
      notchW: tidy(clamp(snap(room.notchW), 0.6, Math.max(0.6, width - 1.2))),
      notchD: tidy(clamp(snap(room.notchD), 0.6, Math.max(0.6, depth - 1.2))),
    }
    return {
      ...base,
      corners: presetCorners(base).map(withT),
      partitions: (room.partitions && room.shape === 'studio' && room.partitions.length
        ? presetPartitions(base).map((p, i) => ({ ...p, id: room.partitions![i]?.id ?? p.id }))
        : presetPartitions(base)
      ).map(withT),
    }
  }

  const corners = cornersOf(room).map((c) => ({ ...c, x: mm(c.x), z: mm(c.z) }))
  const partitions = partitionsOf(room).map((p) => ({
    ...p,
    a: { x: mm(p.a.x), z: mm(p.a.z) },
    b: { x: mm(p.b.x), z: mm(p.b.z) },
  }))
  const box = boundsOf(corners)
  return {
    ...room,
    height,
    width: tidy(box.maxX - box.minX),
    depth: tidy(box.maxZ - box.minZ),
    corners,
    partitions,
  }
}

/**
 * Moves an outline so its bounding box starts at (0, 0) again, and reports
 * the shift so the caller can carry the furniture with it — pushing the north
 * wall out must not slide every piece toward it.
 */
export function rebaseOutline(
  corners: Corner[],
  partitions: Partition[]
): { corners: Corner[]; partitions: Partition[]; shift: Vec2 } {
  const box = boundsOf(corners)
  const shift = { x: -box.minX, z: -box.minZ }
  if (Math.abs(shift.x) < 1e-9 && Math.abs(shift.z) < 1e-9) {
    return { corners, partitions, shift: { x: 0, z: 0 } }
  }
  const move = (p: Vec2) => ({ x: mm(p.x + shift.x), z: mm(p.z + shift.z) })
  return {
    corners: corners.map((c) => ({ ...c, ...move(c) })),
    partitions: partitions.map((p) => ({ ...p, a: move(p.a), b: move(p.b) })),
    shift,
  }
}

/** Closed floor outline, clockwise when read on a plan (north up). */
export function footprint(room: Room): Vec2[] {
  return cornersOf(room).map((c) => ({ x: c.x, z: c.z }))
}

function makeWall(id: WallId, a: Vec2, b: Vec2, thickness: number, index: number): Wall {
  const vx = b.x - a.x
  const vz = b.z - a.z
  const length = Math.hypot(vx, vz) || 0.0001
  const dx = vx / length
  const dz = vz / length
  return {
    id,
    a,
    b,
    mid: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
    dx,
    dz,
    // Clockwise on the plan, the floor is on the right of a → b; outward is left.
    nx: dz,
    nz: -dx,
    length,
    // Three's Y rotation turns +X toward −Z, hence the negated z component.
    angle: Math.atan2(-vz, vx),
    thickness,
    interior: index < 0,
    index,
  }
}

/** Every wall: the outline's, in order, then the partitions. */
export function buildWalls(room: Room): Wall[] {
  const corners = cornersOf(room)
  const n = corners.length
  const out: Wall[] = corners.map((c, i) => {
    const next = corners[(i + 1) % n]
    return makeWall(c.id, { x: c.x, z: c.z }, { x: next.x, z: next.z }, c.t ?? WALL_T, i)
  })
  for (const p of partitionsOf(room)) out.push(makeWall(p.id, p.a, p.b, p.t ?? PARTITION_T, -1))
  return out
}

export function findWall(walls: Wall[], id: WallId): Wall | undefined {
  return walls.find((wall) => wall.id === id)
}

/** Point on a wall, `t` metres from its `a` end. */
export function wallPoint(wall: Wall, t: number): Vec2 {
  return { x: wall.a.x + wall.dx * t, z: wall.a.z + wall.dz * t }
}

/** Nearest wall to a floor point, with the clamped offset along it. */
export function nearestWall(walls: Wall[], p: Vec2): { wall: Wall; t: number; distance: number } {
  let best = { wall: walls[0], t: 0, distance: Infinity }
  for (const wall of walls) {
    const raw = (p.x - wall.a.x) * wall.dx + (p.z - wall.a.z) * wall.dz
    const t = clamp(raw, 0, wall.length)
    const at = wallPoint(wall, t)
    // A partition has thickness on both sides of its line.
    const distance = Math.max(0, Math.hypot(p.x - at.x, p.z - at.z) - (wall.interior ? wall.thickness / 2 : 0))
    if (distance < best.distance) best = { wall, t, distance }
  }
  return best
}

/** The side of a wall a point is on: +1 the inner (room) side, −1 the other. */
export function sideOf(wall: Wall, p: Vec2): 1 | -1 {
  return (p.x - wall.a.x) * wall.nx + (p.z - wall.a.z) * wall.nz > 0 ? -1 : 1
}

/* --------------------------------------------------------- outline edits */

function cross(ax: number, az: number, bx: number, bz: number) {
  return ax * bz - az * bx
}

function unit(a: Vec2, b: Vec2): Vec2 {
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9
  return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
}

/** Where the line p + s·d meets the line q + u·e, or null when parallel. */
function meet(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const den = cross(d.x, d.z, e.x, e.z)
  if (Math.abs(den) < 1e-6) return null
  const s = cross(q.x - p.x, q.z - p.z, e.x, e.z) / den
  return { x: p.x + d.x * s, z: p.z + d.z * s }
}

/** Shoelace sum: positive for this editor's (clockwise-on-plan) winding. */
export function signedArea(poly: Vec2[]): number {
  let sum = 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    sum += a.x * b.z - b.x * a.z
  }
  return sum / 2
}

function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(b.x - a.x, b.z - a.z, c.x - a.x, c.z - a.z)
  const d2 = cross(b.x - a.x, b.z - a.z, d.x - a.x, d.z - a.z)
  const d3 = cross(d.x - c.x, d.z - c.z, a.x - c.x, a.z - c.z)
  const d4 = cross(d.x - c.x, d.z - c.z, b.x - c.x, b.z - c.z)
  const eps = 1e-9
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true
  }
  // Touching counts: two walls meeting mid-span would pinch the room in two.
  const on = (p: Vec2, q: Vec2, r: Vec2) =>
    Math.abs(cross(q.x - p.x, q.z - p.z, r.x - p.x, r.z - p.z)) < 1e-6 &&
    Math.min(p.x, q.x) - 1e-6 <= r.x && r.x <= Math.max(p.x, q.x) + 1e-6 &&
    Math.min(p.z, q.z) - 1e-6 <= r.z && r.z <= Math.max(p.z, q.z) + 1e-6
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)
}

/**
 * A usable floor outline: at least a triangle, wound the editor's way, no
 * wall shorter than 10 cm, no two walls crossing or touching, and a floor
 * that fits on a building plot.
 */
export function validOutline(corners: Vec2[]): boolean {
  const n = corners.length
  if (n < 3) return false
  if (signedArea(corners) < 1) return false
  const box = boundsOf(corners)
  if (box.maxX - box.minX > OUTLINE_MAX || box.maxZ - box.minZ > OUTLINE_MAX) return false
  for (let i = 0; i < n; i += 1) {
    const a = corners[i]
    const b = corners[(i + 1) % n]
    if (Math.hypot(b.x - a.x, b.z - a.z) < MIN_WALL - 1e-6) return false
  }
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      // Neighbours share a corner by design.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue
      if (segmentsCross(corners[i], corners[(i + 1) % n], corners[j], corners[(j + 1) % n])) return false
    }
  }
  return true
}

/**
 * Pushes outline wall `i` out (positive `s`) or in along its normal.
 *
 * Each end slides along its neighbouring wall, the way a wall moves on a
 * real plan: a square room stays square, an angled neighbour keeps its angle.
 * Where the neighbour runs straight on from this wall (after a split) there
 * is nothing to slide along, so a short return wall is created there instead
 * — that is how one half of a split wall becomes a bay or an alcove.
 * `jogIds` name those return walls, so repeated calls during one drag keep
 * the same ids. Returns null if the move would break the outline.
 */
export function moveOutlineWall(corners: Corner[], i: number, s: number, jogIds: [string, string]): Corner[] | null {
  const n = corners.length
  if (Math.abs(s) < 1e-9) return corners
  const at = (k: number) => corners[((k % n) + n) % n]
  const A = at(i)
  const B = at(i + 1)
  const u = unit(A, B)
  const N = { x: u.z, z: -u.x }
  const off = { x: A.x + N.x * s, z: A.z + N.z * s }
  const prevU = unit(at(i - 1), A)
  const nextU = unit(B, at(i + 2))

  const out: Corner[] = []
  for (let k = 0; k < n; k += 1) {
    const c = corners[k]
    if (k === i) {
      const slide = Math.abs(cross(prevU.x, prevU.z, u.x, u.z)) > 1e-3 ? meet(at(i - 1), prevU, off, u) : null
      if (slide) out.push({ ...c, x: slide.x, z: slide.z })
      else {
        // Straight on: keep the old corner for the neighbour and add a return.
        out.push({ id: jogIds[0], x: c.x, z: c.z, t: c.t })
        out.push({ ...c, x: c.x + N.x * s, z: c.z + N.z * s })
      }
      continue
    }
    if (k === (i + 1) % n) {
      const slide = Math.abs(cross(u.x, u.z, nextU.x, nextU.z)) > 1e-3 ? meet(at(i + 2), nextU, off, u) : null
      if (slide) out.push({ ...c, x: slide.x, z: slide.z })
      else {
        // The moved end starts the return wall; the old corner keeps the
        // neighbour's identity (and its windows).
        out.push({ id: jogIds[1], x: c.x + N.x * s, z: c.z + N.z * s, t: A.t })
        out.push({ ...c })
      }
      continue
    }
    out.push(c)
  }
  // The wrap-around case: inserting before index 0 is handled by order above,
  // but if i + 1 wrapped to 0 the first push happened at k = 0 — fine either way.
  return validOutline(out) ? out : null
}

/** Moves one corner of the outline. Null if that would break it. */
export function moveOutlineCorner(corners: Corner[], k: number, p: Vec2): Corner[] | null {
  const out = corners.map((c, i) => (i === k ? { ...c, x: p.x, z: p.z } : c))
  return validOutline(out) ? out : null
}

/** Cuts wall `i` in two at `at` metres from its start; the new half gets `newId`. */
export function splitOutlineWall(corners: Corner[], i: number, at: number, newId: string): Corner[] | null {
  const n = corners.length
  const A = corners[i]
  const B = corners[(i + 1) % n]
  const length = Math.hypot(B.x - A.x, B.z - A.z)
  if (at < MIN_WALL || at > length - MIN_WALL) return null
  const u = unit(A, B)
  const out = [...corners]
  out.splice(i + 1, 0, { id: newId, x: mm(A.x + u.x * at), z: mm(A.z + u.z * at), t: A.t })
  return out
}

/** Removes corner `k`: the walls either side become one. Null if invalid. */
export function removeOutlineCorner(corners: Corner[], k: number): Corner[] | null {
  if (corners.length <= 3) return null
  const out = corners.filter((_, i) => i !== k)
  return validOutline(out) ? out : null
}

/* ---------------------------------------------------------------- fixtures */

/** Keeps a fixture wholly on its wall, snapped to the grid. */
export function clampFixtureT(fixture: Fixture, wall: Wall, t: number, roomHeight = 2.7): number {
  const half = fixtureDims(fixture, roomHeight, wall.length).w / 2 + 0.06
  if (wall.length <= half * 2) return wall.length / 2
  return clamp(snap(t, 0.05), half, wall.length - half)
}

/* --------------------------------------------------------------- collision */

export interface Box2 {
  x: number
  z: number
  w: number
  d: number
  rotation: number
}

/**
 * Corners in the same handedness three.js uses for a Y rotation: local +X maps
 * to (cos, −sin) and local +Z to (sin, cos). Getting this backwards puts the
 * collision box at the mirror of the drawn piece, which only shows up at angles
 * that are not multiples of 90°.
 */
export function boxCorners(box: Box2): Vec2[] {
  const c = Math.cos(box.rotation)
  const s = Math.sin(box.rotation)
  const hw = box.w / 2
  const hd = box.d / 2
  return [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, lz]) => ({
    x: box.x + lx * c + lz * s,
    z: box.z - lx * s + lz * c,
  }))
}

function project(points: Vec2[], ax: number, az: number) {
  let min = Infinity
  let max = -Infinity
  for (const p of points) {
    const v = p.x * ax + p.z * az
    if (v < min) min = v
    if (v > max) max = v
  }
  return { min, max }
}

/**
 * Separating-axis test on two rotated footprints. A 2 cm slack stops two pieces
 * pushed deliberately flush against each other from screaming about it.
 */
export function boxesOverlap(a: Box2, b: Box2, slack = 0.02): boolean {
  const ca = boxCorners(a)
  const cb = boxCorners(b)
  const axes = [
    { x: Math.cos(a.rotation), z: -Math.sin(a.rotation) },
    { x: Math.sin(a.rotation), z: Math.cos(a.rotation) },
    { x: Math.cos(b.rotation), z: -Math.sin(b.rotation) },
    { x: Math.sin(b.rotation), z: Math.cos(b.rotation) },
  ]
  for (const axis of axes) {
    const pa = project(ca, axis.x, axis.z)
    const pb = project(cb, axis.x, axis.z)
    if (pa.max - slack <= pb.min || pb.max - slack <= pa.min) return false
  }
  return true
}

export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    const hit =
      a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z || 1e-9) + a.x
    if (hit) inside = !inside
  }
  return inside
}

/* ----------------------------------------------------------------- metrics */

export function polygonArea(poly: Vec2[]): number {
  let sum = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += (poly[j].x + poly[i].x) * (poly[j].z - poly[i].z)
  }
  return Math.abs(sum / 2)
}

export function polygonPerimeter(poly: Vec2[]): number {
  let sum = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    sum += Math.hypot(poly[i].x - poly[j].x, poly[i].z - poly[j].z)
  }
  return sum
}

/** Degrees clockwise from north, for the serialised payload. */
export function wallAzimuth(wall: Wall): number {
  const deg = (Math.atan2(wall.nx, -wall.nz) * 180) / Math.PI
  return Math.round((deg + 360) % 360)
}

/* ------------------------------------------------------------------- misc */

let seq = 0
export function nextId(prefix: string): string {
  seq += 1
  return `${prefix}-${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function itemBox(item: Item, size: { w: number; d: number }): Box2 {
  return { x: item.x, z: item.z, w: size.w, d: size.d, rotation: item.rotation }
}

/* ------------------------------------------------------------- containment */

/** Half extents of a rotated footprint's axis-aligned bounding box. */
export function halfExtents(size: { w: number; d: number }, rotation: number) {
  const c = Math.abs(Math.cos(rotation))
  const s = Math.abs(Math.sin(rotation))
  return {
    hx: (c * size.w + s * size.d) / 2,
    hz: (s * size.w + c * size.d) / 2,
  }
}

function boxInside(box: Vec2[], poly: Vec2[]): boolean {
  for (const p of box) if (!pointInPolygon(p, poly)) return false
  // A corner of the room poking into the piece (an L's inside corner).
  for (const p of poly) if (pointInPolygon(p, box) && !box.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1e-4)) return false
  for (let i = 0; i < box.length; i += 1) {
    const a = box[i]
    const b = box[(i + 1) % box.length]
    for (let j = 0; j < poly.length; j += 1) {
      const c = poly[j]
      const d = poly[(j + 1) % poly.length]
      const d1 = cross(b.x - a.x, b.z - a.z, c.x - a.x, c.z - a.z)
      const d2 = cross(b.x - a.x, b.z - a.z, d.x - a.x, d.z - a.z)
      const d3 = cross(d.x - c.x, d.z - c.z, a.x - c.x, a.z - c.z)
      const d4 = cross(d.x - c.x, d.z - c.z, b.x - c.x, b.z - c.z)
      if (d1 * d2 < -1e-9 && d3 * d4 < -1e-9) return false
    }
  }
  return true
}

/**
 * Pulls a piece's whole footprint (not just its centre) inside the room's
 * outline, whatever its shape. A piece bigger than the room is centred on
 * that axis rather than flung against one wall.
 */
export function containPoint(
  x: number,
  z: number,
  size: { w: number; d: number },
  rotation: number,
  room: Room
): Vec2 {
  const { hx, hz } = halfExtents(size, rotation)
  const fit = (v: number, half: number, extent: number) =>
    half * 2 >= extent ? extent / 2 : clamp(v, half, extent - half)
  const nx = fit(x, hx, room.width)
  const nz = fit(z, hz, room.depth)
  const poly = footprint(room)
  const corners = (px: number, pz: number) =>
    boxCorners({ x: px, z: pz, w: Math.max(0.01, size.w - 0.004), d: Math.max(0.01, size.d - 0.004), rotation })
  if (poly.length === 4 && poly.every((p) => (p.x === 0 || Math.abs(p.x - room.width) < 1e-6) && (p.z === 0 || Math.abs(p.z - room.depth) < 1e-6))) {
    // A plain rectangle: the bounding box is the room.
    return { x: nx, z: nz }
  }
  if (boxInside(corners(nx, nz), poly)) return { x: nx, z: nz }
  // Nearest place it does fit, on widening rings of 5 cm steps.
  const step = 0.05
  for (let ring = 1; ring <= 100; ring += 1) {
    let best: Vec2 | null = null
    let bestD = Infinity
    for (let i = -ring; i <= ring; i += 1) {
      for (const [dx, dz] of [
        [i, -ring],
        [i, ring],
        [-ring, i],
        [ring, i],
      ]) {
        const px = nx + dx * step
        const pz = nz + dz * step
        const dist = Math.hypot(px - x, pz - z)
        if (dist >= bestD) continue
        if (boxInside(corners(px, pz), poly)) {
          best = { x: px, z: pz }
          bestD = dist
        }
      }
    }
    if (best) return best
  }
  return { x: nx, z: nz }
}
