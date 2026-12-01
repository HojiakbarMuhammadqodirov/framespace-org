import { Suspense, createContext, useContext, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'

import {
  MATERIAL_HEX,
  entryFor,
  sizeOf,
  type CatalogEntry,
  type PieceKind,
} from '@/features/room-builder/catalog'
import { useBuilder } from '@/features/room-builder/store'
import type { Item, ItemSize } from '@/features/room-builder/types'
import { useLightingRig } from './Daylight'
import { armDrag } from './dragIntent'
import { GlbModel, ModelBoundary } from './GlbBody'
import { useKit } from './kit'
import {
  fabric,
  lacquer,
  leaf,
  rug,
  shade,
  syncSheen,
  wood,
  type FurnitureMats,
  type Tier,
} from '../furniture/materials'
import { disposeMaterialDeep } from '../materials/maps'
import { createHomeMats, disposeHomeMats, type HomeMats } from '../furniture/home/materials'
import { HomeBody } from '../furniture/home/models'
import {
  Armchair,
  Bed,
  Bookshelf,
  CoffeeTable,
  Desk,
  DiningChair,
  DiningTable,
  FloorLamp,
  Plant,
  Rug,
  M,
  Sideboard,
  Sofa,

  Wardrobe,
  useGeo,
} from '../furniture/models'

/**
 * Catalogue pieces, built from the shared procedural furniture library
 * (`src/three/furniture`) at each entry's real dimensions.
 *
 * Every piece owns exactly one material — its finish — so a finish change is
 * a colour cross-fade rather than a cut, the same lerp idiom HeroRoom uses.
 * Which part of the piece the finish paints depends on the kind (upholstery
 * on a sofa, boards on a table, foliage on a plant); every other role comes
 * from the kit's shared set. Models stay inside their catalogue footprint, so
 * the collision boxes and wall snapping in the store remain truthful.
 *
 * Local axes: +Z is the direction the piece faces, +X is its width.
 */

const LERP_MS = 320

type FinishRole = keyof FurnitureMats

/** Which furniture role the item's finish paints, per kind. */
const FINISH_ROLE: Record<PieceKind, FinishRole[]> = {
  sofa: ['upholstery', 'cushion'],
  armchair: ['upholstery', 'cushion'],
  bed: ['upholstery'],
  chair: ['wood'],
  lowTable: ['wood'],
  diningTable: ['wood'],
  desk: ['wood'],
  wardrobe: ['carcass'],
  shelf: ['carcass'],
  sideboard: ['carcass'],
  rug: ['rug'],
  floorLamp: ['shade'],
  plant: ['leaf'],
  tvStand: ['carcass'],
  nightstand: ['carcass'],
  sideTable: ['wood'],
  pouf: ['upholstery', 'cushion'],
  // Cabinet fronts, a pendant's shade: whatever the home model takes `finish` for.
  home: ['carcass'],
}

const CASE_GOODS = new Set<PieceKind>(['wardrobe', 'shelf', 'sideboard', 'tvStand', 'nightstand'])

function makeFinish(kind: PieceKind, color: string, tier: Tier): THREE.MeshStandardMaterial {
  // Cabinet fronts and lamp shades are painted, not oiled timber.
  // Painted where the colour is a paint; oak and walnut stay timber.
  if (kind === 'home') {
    const timber = color === MATERIAL_HEX.oak || color === MATERIAL_HEX.walnut
    return timber ? wood(color, tier, [3, 3]) : lacquer(color, tier)
  }
  switch (FINISH_ROLE[kind][0]) {
    case 'upholstery':
      return fabric(color, tier, 5)
    case 'rug':
      return rug(color, 'border', tier)
    case 'shade':
      return shade(color, '#ffd9a8')
    case 'leaf':
      return leaf(color)
    default:
      // Case goods show many boards: tile the grain so a 2 m door is not one stripe.
      return wood(color, tier, CASE_GOODS.has(kind) ? [3, 3] : [2, 1])
  }
}

function useFinish(item: Item, kind: PieceKind) {
  const tier = useBuilder((s) => s.quality)
  const material = useMemo(
    () => makeFinish(kind, MATERIAL_HEX[item.material], tier),
    // Built once per piece (and tier) and then lerped; rebuilding it on a
    // finish change would recompile a shader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, tier]
  )
  const anim = useRef({ t: 1, from: new THREE.Color(), to: new THREE.Color() })
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const target = new THREE.Color(MATERIAL_HEX[item.material])
    if (material.color.equals(target)) return
    anim.current = { t: 0, from: material.color.clone(), to: target }
    invalidate()
  }, [item.material, material, invalidate])

  useEffect(() => () => disposeMaterialDeep(material), [material])

  useFrame((_, delta) => {
    const a = anim.current
    if (a.t >= 1) return
    a.t = Math.min(1, a.t + (Math.min(delta, 1 / 30) * 1000) / LERP_MS)
    const e = 1 - Math.pow(1 - a.t, 3)
    material.color.copy(a.from).lerp(a.to, e)
    syncSheen(material)
    // Demand-rendered canvas: the cross-fade asks for frames until it lands.
    if (a.t < 1) invalidate()
  })

  return material
}

/** Height the body sits at. Kept for callers that size things off the legs. */
export function legHeight(entry: CatalogEntry): number {
  switch (entry.kind) {
    case 'sofa':
      return 0.14
    case 'armchair':
      return 0.2
    case 'chair':
      return 0.42
    case 'sideboard':
      return 0.14
    default:
      return entry.h - 0.06
  }
}

/* ------------------------------------------------------------------ bodies */

function FloorLampPiece({ h, m }: { h: number; m: FurnitureMats }) {
  // The environment panel's lamp switch and dimmer, weighed against daylight.
  const rig = useLightingRig()
  const on = rig.lamps > 0.02
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    // The finish is this piece's own material, so the glow is per lamp.
    const shadeMat = m.shade as THREE.MeshStandardMaterial
    shadeMat.emissiveIntensity = on ? 0.25 + rig.lamps * 0.9 : 0
    invalidate()
  }, [m.shade, on, rig.lamps, invalidate])
  return <FloorLamp m={m} h={h} lit={on} intensity={2 + rig.lamps * 9} />
}

/** A round pedestal table: turned top, slim stem, weighted foot. */
function SideTable({ m, size }: { m: FurnitureMats; size: ItemSize }) {
  const geo = useGeo()
  const r = Math.min(size.w, size.d) / 2
  return (
    <group scale={[size.w / (r * 2), 1, size.d / (r * 2)]}>
      <M g={geo.cyl(r, r * 0.97, 0.03)} m={m.wood} p={[0, size.h - 0.015, 0]} />
      <M g={geo.cyl(0.018, 0.018, size.h - 0.04)} m={m.metal} p={[0, size.h / 2, 0]} />
      <M g={geo.cyl(r * 0.5, r * 0.56, 0.018)} m={m.metal} p={[0, 0.009, 0]} />
    </group>
  )
}

function Pouf({ m, size }: { m: FurnitureMats; size: ItemSize }) {
  const geo = useGeo()
  const r = Math.min(0.06, size.h * 0.18)
  return (
    <group>
      <M g={geo.block(size.w, size.h - 0.02, size.d, r, 0.012)} m={m.upholstery} p={[0, (size.h - 0.02) / 2 + 0.02, 0]} />
      {/* A piped seam just under the top edge. */}
      <M g={geo.block(size.w + 0.004, 0.01, size.d + 0.004, r)} m={m.cushion} p={[0, size.h - 0.04, 0]} cast={false} />
    </group>
  )
}

/** Low media unit with a television on its stand. */
function TvStand({ m, size }: { m: FurnitureMats; size: ItemSize }) {
  const geo = useGeo()
  const { mats } = useKit()
  const standH = Math.min(0.5, size.h * 0.42)
  const tvH = Math.max(0.2, size.h - standH - 0.05)
  const tvW = Math.min(size.w * 0.86, tvH * (16 / 9))
  const screenH = tvW * (9 / 16)
  return (
    <group>
      <Sideboard m={m} w={size.w} d={size.d} h={standH} legH={0.1} decor={false} />
      <M g={geo.block(tvW * 0.34, 0.012, size.d * 0.42, 0.004)} m={m.metal} p={[0, standH + 0.006, 0]} />
      <M g={geo.block(0.05, 0.05, 0.03, 0.004)} m={m.metal} p={[0, standH + 0.03, -0.01]} />
      <M g={geo.block(tvW, screenH, 0.028, 0.006)} m={mats.screen} p={[0, standH + 0.05 + screenH / 2, 0]} />
      <M g={geo.block(tvW - 0.016, screenH - 0.016, 0.004, 0.002)} m={mats.screen} p={[0, standH + 0.05 + screenH / 2, 0.015]} cast={false} />
    </group>
  )
}

function Nightstand({ m, size }: { m: FurnitureMats; size: ItemSize }) {
  // No lamp on top: it would stand outside the piece's box and its price.
  return <Sideboard m={m} w={size.w} d={size.d} h={size.h} legH={0.12} decor={false} />
}

/** One bathroom / kitchen / lighting material set per scene (see Furniture). */
export const HomeMatsContext = createContext<HomeMats | null>(null)

/** A bathroom, kitchen or ceiling-light piece (src/three/furniture/home). */
function HomePiece({ entry, size, m }: { entry: CatalogEntry; size: ItemSize; m: FurnitureMats }) {
  const mats = useContext(HomeMatsContext)
  const { tier } = useKit()
  const rig = useLightingRig()
  if (!mats || !entry.home) return null
  return (
    <HomeBody
      kind={entry.home}
      variant={entry.variant ?? ''}
      size={size}
      finish={m.carcass}
      mats={mats}
      lit={entry.emits ? rig.lamps : 0}
      tier={tier}
    />
  )
}

export function Body({ entry, size, m }: { entry: CatalogEntry; size: ItemSize; m: FurnitureMats }) {
  const { w, d, h } = size
  switch (entry.kind) {
    case 'home':
      return <HomePiece entry={entry} size={size} m={m} />
    case 'sofa':
      return <Sofa m={m} w={w} d={d} h={h} seats={w < 1.85 ? 2 : 3} />
    case 'armchair':
      return <Armchair m={m} w={w} d={d} h={h} />
    case 'lowTable':
      return <CoffeeTable m={m} w={w} d={d} h={h} />
    case 'diningTable':
      return <DiningTable m={m} w={w} d={d} h={h} />
    case 'desk':
      return <Desk m={m} w={w} d={d} h={h} />
    case 'chair':
      return <DiningChair m={m} w={w} d={d} h={h} />
    case 'bed':
      return <Bed m={m} w={w} d={d} h={h} />
    case 'wardrobe':
      return <Wardrobe m={m} w={w} d={d} h={h} />
    case 'shelf':
      return <Bookshelf m={m} w={w} d={d} h={h} />
    case 'sideboard':
      // Decor only on the code-built piece; a real model's stand-in stays bare.
      return <Sideboard m={m} w={w} d={d} h={h} decor={!entry.model} />
    case 'rug':
      return <Rug m={m} w={w} d={d} fringe={false} />
    case 'floorLamp':
      return <FloorLampPiece h={h} m={m} />
    case 'tvStand':
      return <TvStand m={m} size={size} />
    case 'nightstand':
      return <Nightstand m={m} size={size} />
    case 'sideTable':
      return <SideTable m={m} size={size} />
    case 'pouf':
      return <Pouf m={m} size={size} />
    default:
      return <Plant m={m} h={h} w={w} kind={entry.variant === 'palm' ? 'palm' : entry.variant === 'bush' ? 'bush' : 'fiddle'} />
  }
}

/* ------------------------------------------------------------------ piece */

function RotateHandle({ item, depth }: { item: Item; depth: number }) {
  const { geo, mats } = useKit()
  const reach = depth / 2 + 0.3
  return (
    <group
      position={[0, 0.02, reach]}
      onPointerDown={(event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation()
        armDrag(event, () => useBuilder.getState().beginDrag({ kind: 'rotate', id: item.id }))
      }}
    >
      <mesh geometry={geo.ring} material={mats.handle} rotation={[-Math.PI / 2, 0, 0]} scale={0.34} />
      {/* An invisible disc gives the ring a 44px-equivalent grab area. */}
      <mesh
        geometry={geo.cyl}
        rotation={[0, 0, 0]}
        scale={[0.34, 0.04, 0.34]}
        visible={false}
        userData={{ hit: true }}
      />
    </group>
  )
}

/** Decoration (shade, outlines) must never take a press meant for the piece. */
const noRaycast = () => null

function Piece({ item, colliding, light }: { item: Item; colliding: boolean; light: boolean }) {
  const { geo, mats, fmats, tier } = useKit()
  const roomHeight = useBuilder((s) => s.scene.room.height)
  const rig = useLightingRig()
  const entry = entryFor(item.catalogId)
  const size = useMemo(() => sizeOf(item), [item])
  const material = useFinish(item, entry.kind)
  const m = useMemo<FurnitureMats>(() => {
    const set = { ...fmats }
    for (const role of FINISH_ROLE[entry.kind]) set[role] = material
    return set
  }, [fmats, material, entry.kind])
  const selected = useBuilder((s) => s.selection?.kind === 'item' && s.selection.id === item.id)

  function onDown(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation()
    const state = useBuilder.getState()
    state.select({ kind: 'item', id: item.id })
    // The grab offset is taken now, at the press, so the piece does not jump
    // by the threshold distance when the drag finally starts.
    const grabX = event.point.x - item.x
    const grabZ = event.point.z - item.z
    armDrag(event, () =>
      useBuilder.getState().beginDrag({ kind: 'item', id: item.id, grabX, grabZ })
    )
  }

  const body = <Body entry={entry} size={size} m={m} />
  // A ceiling piece hangs: its box's top touches the ceiling.
  const lift = entry.mount === 'ceiling' ? Math.max(0, roomHeight - size.h) : 0

  return (
    <group position={[item.x, lift, item.z]} rotation={[0, item.rotation, 0]} onPointerDown={onDown}>
      {entry.model && tier === 'high' ? (
        // The code-built body shows until the model has streamed in, and stays
        // for good if it never does.
        <ModelBoundary fallback={body}>
          <Suspense fallback={body}>
            <GlbModel
              name={entry.model}
              size={size}
              tint={entry.tintable === false ? null : MATERIAL_HEX[item.material]}
            />
          </Suspense>
        </ModelBoundary>
      ) : (
        body
      )}
      {light && rig.lamps > 0.02 && (
        // Real light from a ceiling lamp, just under its shade. No shadow map:
        // a dozen shadow-casting point lights would sink a phone.
        <pointLight
          position={[0, entry.mount === 'ceiling' ? Math.min(0.12, size.h * 0.3) : size.h * 0.85, 0]}
          color="#ffd6a8"
          intensity={1 + rig.lamps * 5}
          distance={6}
          decay={2}
        />
      )}
      {/* Grounding: without a pool of shade underneath, furniture hovers. It
          sits just above rug height so pieces ground on a rug as well. */}
      {entry.kind !== 'rug' && entry.mount !== 'ceiling' && (
        <mesh
          geometry={geo.plane}
          material={mats.contact}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.026, 0]}
          scale={[size.w * 1.5 + 0.1, size.d * 1.5 + 0.1, 1]}
          renderOrder={1}
          raycast={noRaycast}
        />
      )}
      {(selected || colliding) && (
        <lineSegments
          // Lines are picked with a 1 m tolerance by default, so this outline
          // used to win the press on its own piece: the grab point landed on
          // an edge up to half a sofa away and the piece jumped as the drag
          // began. An outline is a drawing, not a target.
          raycast={noRaycast}
          geometry={geo.edges}
          material={colliding ? mats.collide : mats.select}
          position={[0, size.h / 2 + 0.01, 0]}
          scale={[size.w + 0.04, size.h + 0.02, size.d + 0.04]}
        />
      )}
      {selected && (
        // On the floor even for a hanging lamp, where the plan can reach it.
        <group position={[0, -lift, 0]}>
          <RotateHandle item={item} depth={size.d} />
        </group>
      )}
    </group>
  )
}

/** At most this many ceiling lamps cast real light; the rest just glow. */
const MAX_CEILING_LIGHTS = 6

export function Furniture({ collisions }: { collisions: Set<string> }) {
  const items = useBuilder((s) => s.scene.items)
  const tier = useBuilder((s) => s.quality)
  const homeMats = useMemo(() => createHomeMats(tier), [tier])
  useEffect(() => () => disposeHomeMats(homeMats), [homeMats])
  let lights = 0
  return (
    <HomeMatsContext.Provider value={homeMats}>
      <group>
        {items.map((item) => {
          const entry = entryFor(item.catalogId)
          // Ceiling lamps, and modelled floor lamps (the code-built one lights itself).
          const light = Boolean(entry.emits && (entry.mount === 'ceiling' || entry.model) && lights++ < MAX_CEILING_LIGHTS)
          return <Piece key={item.id} item={item} colliding={collisions.has(item.id)} light={light} />
        })}
      </group>
    </HomeMatsContext.Provider>
  )
}

export default Furniture
