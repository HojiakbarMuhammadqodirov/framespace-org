import { useMemo } from 'react'
import * as THREE from 'three'

import { CATALOG, MATERIAL_HEX, type CatalogEntry, type PieceKind } from '@/features/room-builder/catalog'
import { Body, HomeMatsContext } from '@/three/builder/Furniture'
import { createHomeMats } from '@/three/furniture/home/materials'
import {
  KitContext,
  createBuilderFurnitureMats,
  createBuilderGeometries,
  createBuilderMaterials,
  type BuilderKit,
} from '@/three/builder/kit'
import { GeoCache } from '@/three/furniture/geometry'
import { fabric, lacquer, leaf, rug, shade, wood, type FurnitureMats } from '@/three/furniture/materials'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/builtin — every code-built (procedural) catalogue body at
 * its catalogue size, facing +Z, exactly as the room builder draws it:
 *
 *  - `<id>`     pieces with no `model`: this body IS the piece;
 *  - `<id>-fb`  pieces with a `model`: the body shown while the .glb streams
 *               in and on low-tier devices (compare with /dev/models).
 *
 * Each body gets the piece's own finish on the role(s) the builder paints, the
 * same way `Piece` in src/three/builder/Furniture.tsx does.
 */

/** Mirrors FINISH_ROLE in src/three/builder/Furniture.tsx (kinds not listed take a wood finish). */
const FINISH_ROLE: Partial<Record<PieceKind, Array<keyof FurnitureMats>>> = {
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
  home: ['carcass'],
  floorLamp: ['shade'],
  plant: ['leaf'],
  tvStand: ['carcass'],
  nightstand: ['carcass'],
  sideTable: ['wood'],
  pouf: ['upholstery', 'cushion'],
}

const rolesOf = (entry: CatalogEntry): Array<keyof FurnitureMats> => FINISH_ROLE[entry.kind] ?? ['wood']

function finishFor(entry: CatalogEntry): THREE.Material {
  const color = MATERIAL_HEX[entry.material]
  // Same rule as makeFinish in Furniture.tsx.
  if (entry.kind === 'home' && entry.material !== 'oak' && entry.material !== 'walnut') return lacquer(color, 'high')
  switch (rolesOf(entry)[0]) {
    case 'upholstery':
      return fabric(color, 'high', 5)
    case 'rug':
      return rug(color, 'border', 'high')
    case 'shade':
      return shade(color, '#ffd9a8')
    case 'leaf':
      return leaf(color)
    default:
      return wood(color, 'high')
  }
}

// A dev page lives for one visit: one kit, built once, never disposed.
let kit: BuilderKit | null = null
function getKit(): BuilderKit {
  if (!kit) {
    kit = {
      geo: createBuilderGeometries('high'),
      mats: createBuilderMaterials(),
      tier: 'high',
      fgeo: new GeoCache('high'),
      fmats: createBuilderFurnitureMats('high'),
    }
  }
  return kit
}

let homeMats: ReturnType<typeof createHomeMats> | null = null
const getHomeMats = () => (homeMats ??= createHomeMats('high'))

function BuiltinBody({ entry }: { entry: CatalogEntry }) {
  const k = getKit()
  const m = useMemo<FurnitureMats>(() => {
    const set = { ...k.fmats }
    const finish = finishFor(entry)
    for (const role of rolesOf(entry)) set[role] = finish
    return set
  }, [k, entry])
  return (
    <KitContext.Provider value={k}>
      <HomeMatsContext.Provider value={getHomeMats()}>
        <Body entry={entry} size={{ w: entry.w, d: entry.d, h: entry.h }} m={m} />
      </HomeMatsContext.Provider>
    </KitContext.Provider>
  )
}

const cell = (entry: CatalogEntry, fallback: boolean): Cell => ({
  key: fallback ? `${entry.id}-fb` : entry.id,
  label: fallback ? `${entry.id} · fallback for ${entry.model}` : `${entry.id} · ${entry.kind}`,
  w: entry.w,
  d: entry.d,
  h: entry.h,
  node: <BuiltinBody entry={entry} />,
  // Ceiling pieces hang as they would under a 2.6 m ceiling.
  y: entry.mount === 'ceiling' ? Math.max(0, 2.6 - entry.h) : 0,
})

const CELLS: Cell[] = [
  ...CATALOG.filter((e) => !e.model).map((e) => cell(e, false)),
  ...CATALOG.filter((e) => e.model).map((e) => cell(e, true)),
]

export default function BuiltinLineup() {
  return <Stage title="Builtin" cells={CELLS} />
}
