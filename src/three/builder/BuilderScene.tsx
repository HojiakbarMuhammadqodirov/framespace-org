import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'

import { DimensionLine } from '@/ui/DimensionLine'
import { buildWalls, snap } from '@/features/room-builder/geometry'
import { findCollisions, useBuilder } from '@/features/room-builder/store'
import type { Vec2 } from '@/features/room-builder/types'
import { CameraRig } from './CameraRig'
import { DaylightRig, Precipitation, WindowShafts, WindowSky } from './Daylight'
import { LookAround } from './LookAround'
import { Fixtures } from './Fixtures'
import { Furniture } from './Furniture'
import { RoomShell } from './RoomShell'
import { GeoCache } from '../furniture/geometry'
import { disposeFurnitureMats } from '../furniture/materials'
import { FurnitureGeoContext } from '../furniture/models'
import {
  KitContext,
  createBuilderFurnitureMats,
  createBuilderGeometries,
  createBuilderMaterials,
  disposeGeometries,
  disposeMaterials,
  useKit,
  useThemeVersion,
  type BuilderKit,
} from './kit'

/**
 * The editor scene: shell, fixtures, furniture, light and the one plane that
 * turns a pointer into a floor coordinate.
 *
 * Mounted inside the shared <SceneCanvas>, which already owns WebGL detection,
 * the no-WebGL fallback, the reduced-motion flag and frameloop pausing.
 *
 * The canvas renders on demand: an idle editor draws zero frames. Anything that
 * changes the picture asks for a frame — every store change, every camera move,
 * and each running transition while it is still running.
 */

/* ------------------------------------------------------------- drag plane */

/** 15° detents: a piece square to the room without fighting for it. */
const ROTATE_STEP = Math.PI / 12

function DragPlane() {
  const drag = useBuilder((s) => s.drag)
  const room = useBuilder((s) => s.scene.room)
  const { geo } = useKit()

  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    []
  )
  useEffect(() => () => material.dispose(), [material])

  // The pointer routinely leaves the plane (and the canvas) mid-drag, so the
  // release is caught on the window, never on the mesh.
  useEffect(() => {
    if (!drag) return
    const end = () => useBuilder.getState().endDrag()
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [drag])

  if (!drag) return null

  function onMove(event: ThreeEvent<PointerEvent>) {
    const state = useBuilder.getState()
    const active = state.drag
    if (!active) return
    const p: Vec2 = { x: event.point.x, z: event.point.z }

    if (active.kind === 'item') {
      state.moveItem(active.id, p.x - active.grabX, p.z - active.grabZ)
      return
    }
    if (active.kind === 'rotate') {
      const item = state.scene.items.find((i) => i.id === active.id)
      if (!item) return
      const raw = Math.atan2(p.x - item.x, p.z - item.z)
      state.rotateItem(active.id, Math.round(raw / ROTATE_STEP) * ROTATE_STEP)
      return
    }
    if (active.kind === 'fixture') {
      state.moveFixtureTo(active.id, p)
      return
    }
    if (active.kind === 'corner') {
      state.dragCornerTo(p)
      return
    }
    state.dragWallTo(p)
  }

  const reach = Math.max(room.width, room.depth) * 3 + 24

  // Shared unit plane, scaled — a fresh geometry per pointer move during a wall
  // drag would allocate a buffer thousands of times over one gesture.
  return (
    <mesh
      geometry={geo.plane}
      material={material}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[room.width / 2, 0, room.depth / 2]}
      scale={[reach, reach, 1]}
      onPointerMove={onMove}
    />
  )
}

/* ------------------------------------------------------- dimension labels */

/**
 * Architectural dimension lines, live. They are DOM (the DimensionLine
 * component) parked at a world point, so the ticks stay hairline-crisp at any
 * zoom instead of turning into thick 3D tubes.
 */
function DimensionLabels() {
  const room = useBuilder((s) => s.scene.room)
  const view = useBuilder((s) => s.view)
  const walls = useMemo(() => buildWalls(room), [room])

  if (view !== 'plan') return null

  return (
    <group>
      {walls
        .filter((wall) => !wall.interior)
        .map((wall) => (
          <Html
            key={wall.id}
            position={[
              wall.mid.x + wall.nx * (wall.thickness + 0.38),
              0.02,
              wall.mid.z + wall.nz * (wall.thickness + 0.38),
            ]}
            center
            zIndexRange={[20, 0]}
            style={{ pointerEvents: 'none', width: 128 }}
          >
            <DimensionLine value={snap(wall.length, 0.01)} />
          </Html>
        ))}
    </group>
  )
}

/* ------------------------------------------------------------------ scene */

function Registrar() {
  const { camera, size, gl } = useThree()
  const setPicker = useBuilder((s) => s.setPicker)

  // Dev only: lets a browser test aim at things above the floor.
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __fsCamera?: THREE.Camera }).__fsCamera = camera
  }, [camera])

  // Lets an HTML drop target ask where on the floor the pointer is.
  useEffect(() => {
    const raycaster = new THREE.Raycaster()
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const hit = new THREE.Vector3()
    const ndc = new THREE.Vector2()

    setPicker((clientX, clientY) => {
      const rect = gl.domElement.getBoundingClientRect()
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)
      return raycaster.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null
    })
    return () => setPicker(null)
  }, [camera, gl, setPicker, size.width, size.height])

  return null
}

/**
 * Preview mode (a plan without the 3D builder): the room can be orbited and
 * lit, but nothing in it can be picked, dragged or selected.
 */
function ReadOnly() {
  const setEvents = useThree((state) => state.setEvents)
  useEffect(() => {
    setEvents({ enabled: false })
    return () => setEvents({ enabled: true })
  }, [setEvents])
  return null
}

export function BuilderScene({ readOnly = false }: { readOnly?: boolean } = {}) {
  const tier = useBuilder((s) => s.quality)
  const items = useBuilder((s) => s.scene.items)
  const collisions = useMemo(() => findCollisions(items), [items])
  const invalidate = useThree((state) => state.invalidate)
  const theme = useThemeVersion()

  // Any edit, selection or drag changes the picture: one frame per change.
  useEffect(() => useBuilder.subscribe(() => invalidate()), [invalidate])

  const geo = useMemo(() => createBuilderGeometries(tier), [tier])
  // Tokens are re-resolved when the theme flips, so the room follows the page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const mats = useMemo(() => createBuilderMaterials(), [theme])
  useEffect(() => () => disposeGeometries(geo), [geo])
  useEffect(() => () => disposeMaterials(mats), [mats])

  const fgeo = useMemo(() => new GeoCache(tier), [tier])
  const fmats = useMemo(() => createBuilderFurnitureMats(tier), [tier])
  useEffect(() => () => fgeo.dispose(), [fgeo])
  useEffect(() => () => disposeFurnitureMats(fmats), [fmats])

  const kit = useMemo<BuilderKit>(
    () => ({ geo, mats, tier, fgeo, fmats }),
    [geo, mats, tier, fgeo, fmats]
  )

  const room = useBuilder((s) => s.scene.room)
  const wallList = useMemo(() => buildWalls(room), [room])

  return (
    <KitContext.Provider value={kit}>
      <FurnitureGeoContext.Provider value={fgeo}>
      {readOnly && <ReadOnly />}
      <CameraRig />
      <LookAround />
      <Registrar />
      <DaylightRig />
      <RoomShell walls={wallList} />
      <Fixtures walls={wallList} />
      <Furniture collisions={collisions} />
      {tier === 'high' && (
        <>
          <WindowSky />
          <WindowShafts />
          <Precipitation />
        </>
      )}
      <DimensionLabels />
      {!readOnly && <DragPlane />}
      </FurnitureGeoContext.Provider>
    </KitContext.Provider>
  )
}

export default BuilderScene
