import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'

import { GRID, cornersOf, footprint, nextId, partitionsOf } from '@/features/room-builder/geometry'
import { breaksSkirting, fixtureDims, holeOf, type WallHole } from '@/features/room-builder/fixtures'
import { useBuilder } from '@/features/room-builder/store'
import type { Fixture, Wall } from '@/features/room-builder/types'
import { DRAG_THRESHOLD_PX, armDrag } from './dragIntent'
import { useKit } from './kit'
import { applyFloor } from '../materials/floors'
import { applyWallFinish, isWallFinishKey } from '../materials/wallFinishes'

/**
 * Floor, walls and the setting-out grid.
 *
 * Every wall is a real solid: its elevation (length × ceiling height) with
 * the windows, doors and passages on it cut clean through, extruded to the
 * wall's own thickness. Outside walls grow outward from the floor edge, so a
 * thicker wall never steals floor; partitions stand centred on their line.
 * Corners are closed with a mitred post, so two walls of different
 * thicknesses still meet in one crisp edge.
 *
 * Walls standing between the camera and the room drop out on their own each
 * frame (with everything hung on them — see `wallHidden`), which is what lets
 * you orbit a closed box without ever seeing the back of one.
 *
 * In plan, every wall carries a grip pill and a wide invisible grab strip
 * (the wall itself is 12 cm, narrower than a fingertip), every corner a round
 * handle, and every partition a handle at each end.
 */

/**
 * Walls the camera is currently behind, refreshed every drawn frame before
 * anything hung on a wall reads it (RoomShell mounts before Fixtures).
 */
export const wallHidden = new Set<string>()

/** Swaps a derived geometry and disposes the one it replaces. */
function useDisposable<T extends THREE.BufferGeometry>(geometry: T): T {
  const previous = useRef<T | null>(null)
  if (previous.current && previous.current !== geometry) previous.current.dispose()
  previous.current = geometry
  useEffect(() => () => previous.current?.dispose(), [])
  return geometry
}

/** Floor outline as a flat shape; shared by the floor and the ceiling. */
function useFootprintGeometry() {
  const room = useBuilder((s) => s.scene.room)
  return useDisposable(
    useMemo(() => {
      const poly = footprint(room)
      const shape = new THREE.Shape()
      // Shapes are built in XY and laid down with a −90° X rotation, which maps
      // (x, y) → (x, −y) in world Z. Negating here puts the plan back the right
      // way round instead of mirrored.
      poly.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, -p.z) : shape.lineTo(p.x, -p.z)))
      shape.closePath()
      return new THREE.ShapeGeometry(shape)
    }, [room])
  )
}

/**
 * The lid. It exists only while the camera is below it: from above (plan, or
 * an orbit looking down) it would hide the room, from inside it is what makes
 * the space read as a room rather than a stage set.
 */
function Ceiling() {
  const { mats } = useKit()
  const height = useBuilder((s) => s.scene.room.height)
  const paint = useBuilder((s) => s.scene.surfaces.ceiling)
  const geometry = useFootprintGeometry()
  const mesh = useRef<THREE.Mesh>(null)
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    mats.ceiling.color.set(paint)
    invalidate()
  }, [mats, paint, invalidate])

  useFrame(({ camera }) => {
    if (mesh.current) mesh.current.visible = camera.position.y < height - 0.02
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={mats.ceiling}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, height, 0]}
      receiveShadow
    />
  )
}

function FloorPlate() {
  const { mats, tier } = useKit()
  const covering = useBuilder((s) => s.scene.surfaces.floor)
  const invalidate = useThree((state) => state.invalidate)
  const geometry = useFootprintGeometry()

  // Same material, new maps: changing the floor never recompiles a shader.
  useEffect(() => {
    applyFloor(mats.floor, covering, tier)
    invalidate()
  }, [mats, covering, tier, invalidate])

  return (
    <mesh
      geometry={geometry}
      material={mats.floor}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
      onClick={(event: ThreeEvent<MouseEvent>) => {
        // Empty floor is the deselect target, the way it is in every editor —
        // but only for a tap. An orbit or a pan that ends over the floor is a
        // camera move, not a request to drop the selection.
        if (event.delta > DRAG_THRESHOLD_PX) return
        if (useBuilder.getState().drag) return
        // Click bubbles through everything under the pointer, so make sure the
        // floor really was the nearest thing hit (hidden walls do not count).
        const nearest = event.intersections.find(
          (hit) => hit.object.visible || hit.object.userData.hit
        )
        if (nearest && nearest.object !== event.object) return
        useBuilder.getState().select(null)
      }}
    />
  )
}

function SettingOutGrid() {
  const room = useBuilder((s) => s.scene.room)
  const view = useBuilder((s) => s.view)

  const geometry = useDisposable(
    useMemo(() => {
      const points: number[] = []
      const step = GRID * 5 // 50 cm — a tape measure, not graph paper
      for (let x = 0; x <= room.width + 1e-6; x += step) points.push(x, 0, 0, x, 0, room.depth)
      for (let z = 0; z <= room.depth + 1e-6; z += step) points.push(0, 0, z, room.width, 0, z)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      return geo
    }, [room.width, room.depth])
  )

  const material = useMemo(
    () => new THREE.LineBasicMaterial({ color: '#a67b5b', transparent: true, opacity: 0.22 }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  return (
    <lineSegments
      // Grid lines would otherwise be "hit" from up to a metre away and stand
      // between a tap and the floor, so tapping empty floor failed to deselect.
      raycast={() => null}
      geometry={geometry}
      material={material}
      position={[0, 0.006, 0]}
      visible={view === 'plan'}
    />
  )
}

/* ------------------------------------------------------------ wall solids */

/** Half-width of the plan-view grab strip: 0.6 m in all, a fingertip at any zoom. */
const STRIP = 0.6

/** Skirting board: 8 cm of painted timber where the wall meets the floor. */
const SKIRT_H = 0.08
const SKIRT_T = 0.014

/**
 * The wall's elevation, holes cut, extruded through its thickness. Local
 * frame: x along the wall from `a`, y up, z through it (0 → thickness).
 * Holes that reach the floor are notches in the outline rather than holes —
 * a hole touching the boundary is not a valid polygon to triangulate.
 */
function buildWallGeometry(length: number, height: number, thickness: number, holes: WallHole[]) {
  const fitted: Array<WallHole & { x0: number; x1: number; y0: number; y1: number }> = []
  for (const hole of [...holes].sort((a, b) => a.t - b.t)) {
    const x0 = Math.max(0.03, hole.t - hole.w / 2)
    const x1 = Math.min(length - 0.03, hole.t + hole.w / 2)
    const y0 = hole.sill < 0.005 ? 0 : hole.sill
    const y1 = Math.min(height - 0.03, hole.sill + hole.h)
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue
    // Two openings overlapping would not triangulate: the later one waits.
    if (fitted.some((f) => x0 < f.x1 + 0.02 && x1 > f.x0 - 0.02 && y0 < f.y1 + 0.02 && y1 > f.y0 - 0.02)) continue
    fitted.push({ ...hole, x0, x1, y0, y1 })
  }

  const top = (path: THREE.Path | THREE.Shape, h: (typeof fitted)[number], rising: boolean) => {
    // From the hole's left jamb top across to the right (rising = going up the
    // left side first) — a round head when it is an arch.
    const r = (h.x1 - h.x0) / 2
    if (h.arch && h.y1 - r > h.y0 + 0.05) {
      if (rising) {
        path.lineTo(h.x0, h.y1 - r)
        path.absarc(h.x0 + r, h.y1 - r, r, Math.PI, 0, true)
      } else {
        path.lineTo(h.x1, h.y1 - r)
        path.absarc(h.x0 + r, h.y1 - r, r, 0, Math.PI, false)
      }
    } else if (rising) {
      path.lineTo(h.x0, h.y1)
      path.lineTo(h.x1, h.y1)
    } else {
      path.lineTo(h.x1, h.y1)
      path.lineTo(h.x0, h.y1)
    }
  }

  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  for (const h of fitted.filter((f) => f.y0 === 0)) {
    shape.lineTo(h.x0, 0)
    top(shape, h, true)
    shape.lineTo(h.x1, 0)
  }
  shape.lineTo(length, 0)
  shape.lineTo(length, height)
  shape.lineTo(0, height)
  shape.closePath()
  for (const h of fitted.filter((f) => f.y0 > 0)) {
    const path = new THREE.Path()
    path.moveTo(h.x0, h.y0)
    path.lineTo(h.x1, h.y0)
    top(path, h, false)
    path.closePath()
    shape.holes.push(path)
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 18,
  })
}

/** Stretches of a wall's skirting: the whole length minus doorways. */
function skirtRuns(wall: Wall, fixtures: Fixture[], height: number): Array<[number, number]> {
  const gaps = fixtures
    .filter((f) => f.wall === wall.id && breaksSkirting(f, height))
    .map((f) => {
      const w = fixtureDims(f, height, wall.length).w
      // The door lining and architrave take a few centimetres either side.
      return [f.t - w / 2 - 0.07, f.t + w / 2 + 0.07] as [number, number]
    })
    .sort((a, b) => a[0] - b[0])
  const runs: Array<[number, number]> = []
  let from = 0
  for (const [g0, g1] of gaps) {
    if (g0 > from + 0.02) runs.push([from, g0])
    from = Math.max(from, g1)
  }
  if (wall.length > from + 0.02) runs.push([from, wall.length])
  return runs
}

type Register = (key: string, objects: THREE.Object3D[] | null) => void

function WallSolid({
  wall,
  paint,
  register,
}: {
  wall: Wall
  paint: THREE.Material
  register: Register
}) {
  const { geo, mats } = useKit()
  const view = useBuilder((s) => s.view)
  const selected = useBuilder((s) => s.selection?.kind === 'wall' && s.selection.id === wall.id)
  const height = useBuilder((s) => s.scene.room.height)
  const fixtures = useBuilder((s) => s.scene.fixtures)
  const solid = useRef<THREE.Mesh | null>(null)
  const skirts = useRef<THREE.Group | null>(null)

  const mine = useMemo(() => fixtures.filter((f) => f.wall === wall.id), [fixtures, wall.id])
  const holeKey = useMemo(
    () =>
      JSON.stringify(
        mine.map((f) => holeOf(f, height, wall.length)).filter(Boolean)
      ),
    [mine, height, wall.length]
  )
  const geometry = useDisposable(
    useMemo(
      () =>
        buildWallGeometry(wall.length, height, wall.thickness, JSON.parse(holeKey) as WallHole[]),
      [wall.length, height, wall.thickness, holeKey]
    )
  )
  const runs = useMemo(() => skirtRuns(wall, mine, height), [wall, mine, height])

  useEffect(() => {
    register(wall.id, [solid.current, skirts.current].filter(Boolean) as THREE.Object3D[])
    return () => register(wall.id, null)
  }, [register, wall.id])

  const plan = view === 'plan'
  // In plan, Z runs up the screen: a wall lying along X moves up and down.
  const cursor = wall.interior ? 'move' : Math.abs(wall.dx) > Math.abs(wall.dz) ? 'ns-resize' : 'ew-resize'
  useEffect(() => () => void (document.body.style.cursor = ''), [])

  function onDown(event: ThreeEvent<PointerEvent>) {
    // A wall hidden because the camera stands behind it is not a target; let
    // the press fall through to whatever is visible underneath.
    if (solid.current && !solid.current.visible) return
    event.stopPropagation()
    const state = useBuilder.getState()
    state.select({ kind: 'wall', id: wall.id })
    if (state.view !== 'plan') return
    const origin = { x: event.point.x, z: event.point.z }
    armDrag(event, () => {
      const now = useBuilder.getState()
      now.beginDrag({ kind: 'wall', id: wall.id, origin, base: now.scene, jogs: [nextId('w'), nextId('w')] })
    })
  }

  function onSplit(event: ThreeEvent<MouseEvent>) {
    if (useBuilder.getState().view !== 'plan') return
    event.stopPropagation()
    const along = (event.point.x - wall.a.x) * wall.dx + (event.point.z - wall.a.z) * wall.dz
    const id = useBuilder.getState().splitWall(wall.id, Math.round(along / 0.05) * 0.05)
    if (id) useBuilder.getState().select({ kind: 'wall', id: wall.id })
  }

  // Outline walls: inner face on the floor edge, body outward. Partitions:
  // centred on their line.
  const zOff = wall.interior ? -wall.thickness / 2 : -wall.thickness
  const faces = wall.interior ? [1, -1] : [1]
  const hover = plan
    ? {
        onPointerOver: () => void (document.body.style.cursor = cursor),
        onPointerOut: () => void (document.body.style.cursor = ''),
      }
    : {}

  return (
    <group position={[wall.a.x, 0, wall.a.z]} rotation={[0, wall.angle, 0]}>
      <mesh
        ref={solid}
        geometry={geometry}
        material={selected && plan ? mats.handle : paint}
        position={[0, 0, zOff]}
        // Exterior walls block the sun through shadow-only casters cut with
        // their windows (Daylight.tsx); the solid would stop blocking whenever
        // the editor hides it.
        castShadow={wall.interior}
        receiveShadow
        onPointerDown={onDown}
        onDoubleClick={onSplit}
        {...hover}
      />
      <group ref={skirts} visible={!plan}>
        {faces.map((side) =>
          runs.map(([r0, r1], i) => (
            <mesh
              key={`${side}:${i}`}
              geometry={geo.box}
              material={mats.skirting}
              position={[
                (r0 + r1) / 2,
                SKIRT_H / 2,
                side * ((wall.interior ? wall.thickness / 2 : 0) + SKIRT_T / 2),
              ]}
              scale={[r1 - r0, SKIRT_H, SKIRT_T]}
              receiveShadow
              raycast={() => null}
            />
          ))
        )}
      </group>
      {plan && (
        <>
          {/* Invisible grab strip, so a thumb does not have to land on 12 cm of
              wall. Outside walls: from the inner face outward, never into the
              room, where it would steal taps from pieces against it. */}
          <mesh
            geometry={geo.box}
            position={[
              wall.length / 2,
              height / 2,
              wall.interior ? 0 : -STRIP / 2,
            ]}
            scale={[wall.length, height, wall.interior ? Math.max(wall.thickness, 0.3) : STRIP]}
            visible={false}
            userData={{ hit: true }}
            onPointerDown={onDown}
            onDoubleClick={onSplit}
            {...hover}
          />
          {/* Grip pill at the midpoint: the visible promise that this pulls. */}
          <mesh
            geometry={geo.box}
            material={mats.handle}
            position={[wall.length / 2, height + 0.02, zOff + wall.thickness / 2]}
            scale={[Math.min(0.6, wall.length * 0.3), 0.04, Math.max(0.08, wall.thickness * 1.3)]}
            raycast={() => null}
          />
        </>
      )}
    </group>
  )
}

/**
 * Outside corners, closed. Each wall is a straight slab from its own corner
 * to the next, so at a convex corner the two slabs leave a wedge open on the
 * outside; this fills it to the mitre point where the outer faces meet. Inside
 * (reflex) corners need nothing: the slabs overlap behind the wall.
 */
function CornerPosts({ walls, paintFor, register }: { walls: Wall[]; paintFor: (wall: Wall) => THREE.Material; register: Register }) {
  const height = useBuilder((s) => s.scene.room.height)
  const outline = useMemo(() => walls.filter((w) => !w.interior), [walls])
  const posts = useMemo(() => {
    const n = outline.length
    const out: Array<{ key: string; prev: Wall; cur: Wall; geometry: THREE.BufferGeometry }> = []
    for (let i = 0; i < n; i += 1) {
      const prev = outline[(i - 1 + n) % n]
      const cur = outline[i]
      const turn = prev.dx * cur.dz - prev.dz * cur.dx
      if (turn <= 1e-4) continue
      const c = cur.a
      const p1 = { x: c.x + prev.nx * prev.thickness, z: c.z + prev.nz * prev.thickness }
      const p2 = { x: c.x + cur.nx * cur.thickness, z: c.z + cur.nz * cur.thickness }
      // Outer lines: p1 + s·prevDir and p2 + u·curDir.
      const den = prev.dx * cur.dz - prev.dz * cur.dx
      const s = ((p2.x - p1.x) * cur.dz - (p2.z - p1.z) * cur.dx) / den
      const m = { x: p1.x + prev.dx * s, z: p1.z + prev.dz * s }
      const far = Math.hypot(m.x - c.x, m.z - c.z) > 3 * Math.max(prev.thickness, cur.thickness)
      const pts = far ? [c, p1, p2] : [c, p1, m, p2]
      const shape = new THREE.Shape()
      pts.forEach((p, k) => (k === 0 ? shape.moveTo(p.x, -p.z) : shape.lineTo(p.x, -p.z)))
      shape.closePath()
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
      out.push({ key: cur.id, prev, cur, geometry })
    }
    return out
  }, [outline, height])
  useEffect(() => () => posts.forEach((p) => p.geometry.dispose()), [posts])

  return (
    <group>
      {posts.map((post) => (
        <mesh
          key={post.key}
          ref={(mesh) => register(`post:${post.key}`, mesh ? [mesh] : null)}
          userData={{ post: [post.prev.id, post.cur.id] }}
          geometry={post.geometry}
          material={paintFor(post.cur)}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          raycast={() => null}
        />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------ plan handles */

/** A round handle on a corner of the outline or the end of a partition. */
function CornerHandle({ id, end, x, z }: { id: string; end?: 'a' | 'b'; x: number; z: number }) {
  const { geo, mats } = useKit()
  const height = useBuilder((s) => s.scene.room.height)
  const active = useBuilder((s) => s.drag?.kind === 'corner' && s.drag.id === id && s.drag.end === end)
  return (
    <group position={[x, height + 0.03, z]}>
      <mesh
        geometry={geo.cyl}
        material={mats.handle}
        scale={[active ? 0.26 : 0.2, 0.03, active ? 0.26 : 0.2]}
        raycast={() => null}
      />
      <mesh geometry={geo.cyl} material={mats.trim} scale={[0.1, 0.04, 0.1]} position={[0, 0.005, 0]} raycast={() => null} />
      {/* A fingertip-sized target. */}
      <mesh
        geometry={geo.cyl}
        scale={[0.42, 0.08, 0.42]}
        visible={false}
        userData={{ hit: true }}
        onPointerDown={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation()
          armDrag(event, () => {
            const now = useBuilder.getState()
            now.beginDrag({ kind: 'corner', id, end, base: now.scene })
          })
        }}
        onDoubleClick={(event: ThreeEvent<MouseEvent>) => {
          // Double-tap a corner to take it out: the walls either side join.
          if (end) return
          event.stopPropagation()
          useBuilder.getState().removeCorner(id)
        }}
        onPointerOver={() => void (document.body.style.cursor = 'grab')}
        onPointerOut={() => void (document.body.style.cursor = '')}
      />
    </group>
  )
}

function PlanHandles() {
  const view = useBuilder((s) => s.view)
  const room = useBuilder((s) => s.scene.room)
  if (view !== 'plan') return null
  return (
    <group>
      {cornersOf(room).map((c) => (
        <CornerHandle key={c.id} id={c.id} x={c.x} z={c.z} />
      ))}
      {partitionsOf(room).flatMap((p) => [
        <CornerHandle key={`${p.id}:a`} id={p.id} end="a" x={p.a.x} z={p.a.z} />,
        <CornerHandle key={`${p.id}:b`} id={p.id} end="b" x={p.b.x} z={p.b.z} />,
      ])}
    </group>
  )
}

/* ------------------------------------------------------------------ shell */

/** The material a wall is drawn in: its finish (paint, wallpaper, tile…) and colour. */
function useWallMaterials() {
  const { tier } = useKit()
  const surfaces = useBuilder((s) => s.scene.surfaces)
  const invalidate = useThree((state) => state.invalidate)
  const store = useRef(new Map<string, THREE.MeshStandardMaterial>())

  const lookOf = useCallback(
    (wall: Wall) => {
      const wanted = surfaces.finishOverrides?.[wall.id] ?? surfaces.wallFinish ?? 'paint'
      // A finish this build does not know (an older tab) draws as paint.
      const finish = isWallFinishKey(wanted) ? wanted : 'paint'
      const tint = surfaces.wallOverrides[wall.id] ?? surfaces.wall
      return { finish, tint, key: `${finish}|${tint}|${tier}` }
    },
    [surfaces, tier]
  )

  const materialFor = useCallback(
    (wall: Wall) => {
      const { finish, tint, key } = lookOf(wall)
      let material = store.current.get(key)
      if (!material) {
        material = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.96 })
        applyWallFinish(material, finish, tint, tier)
        store.current.set(key, material)
      }
      return material
    },
    [lookOf, tier]
  )

  useEffect(() => {
    // Drop looks no wall wears any more (a colour picker drag makes dozens).
    const room = useBuilder.getState().scene.room
    const inUse = new Set(
      [...cornersOf(room).map((c) => c.id), ...partitionsOf(room).map((p) => p.id)].map(
        (id) => lookOf({ id } as Wall).key
      )
    )
    for (const [key, material] of store.current) {
      if (!inUse.has(key)) {
        material.dispose()
        store.current.delete(key)
      }
    }
    invalidate()
  }, [lookOf, invalidate])
  useEffect(() => {
    const map = store.current
    return () => {
      map.forEach((material) => material.dispose())
      map.clear()
    }
  }, [])

  return materialFor
}

export function RoomShell({ walls }: { walls: Wall[] }) {
  const objects = useRef(new Map<string, THREE.Object3D[]>())
  const register = useCallback<Register>((key, list) => {
    if (list) objects.current.set(key, list)
    else objects.current.delete(key)
  }, [])

  // One pass for every wall, only on frames that are drawn anyway (the canvas
  // renders on demand). Positive dot = the camera stands outside this wall
  // looking in, so it would occlude the room: hide it, and the far walls keep
  // the space readable.
  useFrame(({ camera }) => {
    wallHidden.clear()
    for (const wall of walls) {
      if (wall.interior) continue
      const outside =
        (camera.position.x - wall.mid.x) * wall.nx + (camera.position.z - wall.mid.z) * wall.nz
      if (outside >= 0.05) wallHidden.add(wall.id)
    }
    for (const [key, list] of objects.current) {
      let visible: boolean
      if (key.startsWith('post:')) {
        const [a, b] = (list[0].userData.post as [string, string]) ?? []
        visible = !(wallHidden.has(a) && wallHidden.has(b))
      } else {
        visible = !wallHidden.has(key)
      }
      for (const object of list) {
        // The skirting group also hides in plan, independently.
        if (object.type === 'Group') object.visible = visible && useBuilder.getState().view !== 'plan'
        else object.visible = visible
      }
    }
  })

  const materialFor = useWallMaterials()

  return (
    <group>
      <FloorPlate />
      <Ceiling />
      <SettingOutGrid />
      {walls.map((wall) => (
        <WallSolid key={wall.id} wall={wall} paint={materialFor(wall)} register={register} />
      ))}
      <CornerPosts walls={walls} paintFor={materialFor} register={register} />
      <PlanHandles />
    </group>
  )
}

export default RoomShell
