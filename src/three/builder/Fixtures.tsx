import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'

import { FIXTURE_TYPES, finishOf, fixtureDims, fixtureModel, variantOf } from '@/features/room-builder/fixtures'
import { findWall, wallPoint } from '@/features/room-builder/geometry'
import { useBuilder } from '@/features/room-builder/store'
import type { Fixture, Wall } from '@/features/room-builder/types'
import { armDrag } from './dragIntent'
import { useLightingRig } from './Daylight'
import { createFixtureMats, disposeFixtureMats, FixtureModel } from './fixtures/models'
import { GlbModel, ModelBoundary } from './GlbBody'
import { useKit } from './kit'
import { wallHidden } from './RoomShell'

/**
 * Everything hung on or set into a wall: windows, doors and passages (the
 * wall itself cuts their hole — RoomShell), radiators, sockets and switches,
 * sconces, mirrors, a television.
 *
 * Each fixture is drawn in its wall's frame: origin on the wall's inner face
 * at the bottom-centre of the unit, +X along the wall, +Z into the room. The
 * models live in ./fixtures; this file places them, hides them with their
 * wall, lights the sconces and makes them draggable.
 */

interface Placed {
  fixture: Fixture
  wall: Wall
  x: number
  z: number
  w: number
  h: number
  sill: number
}

function usePlacedFixtures(walls: Wall[]): Placed[] {
  const fixtures = useBuilder((s) => s.scene.fixtures)
  const height = useBuilder((s) => s.scene.room.height)
  return useMemo(
    () =>
      fixtures.flatMap((fixture) => {
        const wall = findWall(walls, fixture.wall)
        if (!wall) return []
        const dims = fixtureDims(fixture, height, wall.length)
        const at = wallPoint(wall, fixture.t)
        // A partition's face is half its thickness off its line.
        const face = wall.interior ? wall.thickness / 2 : 0
        return [
          {
            fixture,
            wall,
            x: at.x - wall.nx * face,
            z: at.z - wall.nz * face,
            ...dims,
          },
        ]
      }),
    [fixtures, walls, height]
  )
}

function onGrab(id: string) {
  return (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    const state = useBuilder.getState()
    state.select({ kind: 'fixture', id })
    armDrag(event, () => useBuilder.getState().beginDrag({ kind: 'fixture', id }))
  }
}

const noRaycast = () => null

/** At most this many sconces cast real light; the rest just glow. */
const MAX_LIGHTS = 6

type FixtureMats = ReturnType<typeof createFixtureMats>

function Unit({ p, lightIndex, fmats }: { p: Placed; lightIndex: number; fmats: FixtureMats }) {
  const { geo, mats, tier } = useKit()
  const rig = useLightingRig()
  const selected = useBuilder((s) => s.selection?.kind === 'fixture' && s.selection.id === p.fixture.id)
  const group = useRef<THREE.Group>(null)
  const { fixture, wall } = p
  const type = FIXTURE_TYPES[fixture.kind]

  useFrame(() => {
    if (group.current) group.current.visible = !wallHidden.has(wall.id)
  })

  const lit = type.emits ? rig.lamps : 0
  const depth = type.cuts ? wall.thickness : 0.12
  const glb = fixtureModel(fixture)
  // Wall art has no code-built model of its own: a framed mirror stands in.
  const stand = (
    <FixtureModel
      kind={fixture.kind === 'art' ? 'mirror' : fixture.kind}
      variant={fixture.kind === 'art' ? 'rect' : variantOf(fixture)}
      w={p.w}
      h={p.h}
      wallT={wall.thickness}
      finish={fixture.kind === 'art' ? 'oak' : finishOf(fixture)}
      mats={fmats}
      glass={tier === 'high' ? mats.glassMask : mats.glass}
      lit={lit}
      tier={tier}
    />
  )

  return (
    <group
      ref={group}
      position={[p.x, p.sill, p.z]}
      rotation={[0, wall.angle, 0]}
      onPointerDown={onGrab(fixture.id)}
    >
      <group scale={[fixture.flip ? -1 : 1, 1, 1]}>
        {glb && tier === 'high' ? (
          // The modelled sconce / picture; the code-built one while it loads.
          <ModelBoundary fallback={stand}>
            <Suspense fallback={stand}>
              <group position={[0, 0, glb.depth / 2]}>
                <GlbModel name={glb.model} size={{ w: p.w, h: p.h, d: glb.depth }} tint={null} />
              </group>
            </Suspense>
          </ModelBoundary>
        ) : (
          stand
        )}
      </group>
      {lit > 0.02 && lightIndex < MAX_LIGHTS && (
        <pointLight
          position={[0, p.h * 0.6, 0.18]}
          color="#ffd2a1"
          intensity={0.6 + lit * 2.2}
          distance={4.5}
          decay={2}
        />
      )}
      {selected && (
        <lineSegments
          // Not a pointer target: see the note on the furniture outline.
          raycast={noRaycast}
          geometry={geo.edges}
          material={mats.select}
          position={[0, p.h / 2, type.cuts ? -depth / 2 + 0.04 : 0.06]}
          scale={[p.w + 0.12, p.h + 0.12, type.cuts ? depth + 0.1 : 0.14]}
        />
      )}
    </group>
  )
}

const WHITE = new THREE.Color('#ffffff')

export function Fixtures({ walls }: { walls: Wall[] }) {
  const { mats, tier } = useKit()
  const fmats = useMemo(() => createFixtureMats(tier), [tier])
  useEffect(() => () => disposeFixtureMats(fmats), [fmats])
  const placed = usePlacedFixtures(walls)
  const rig = useLightingRig()
  const invalidate = useThree((state) => state.invalidate)

  // Low tier: the painted view through the glass follows the sky's colour.
  useEffect(() => {
    mats.glass.color.set(rig.window.horizon).lerp(WHITE, 0.45 * rig.daylight)
    invalidate()
  }, [mats, rig, invalidate])

  let lights = 0
  return (
    <group>
      {placed.map((p) => {
        const index = FIXTURE_TYPES[p.fixture.kind].emits ? lights++ : MAX_LIGHTS
        return <Unit key={p.fixture.id} p={p} lightIndex={index} fmats={fmats} />
      })}
    </group>
  )
}

export default Fixtures
