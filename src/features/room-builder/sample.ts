/**
 * Starter scenes: the furnished room shown to a plan without the 3D builder
 * (read-only preview), and the empty room a house starts each room kind from.
 */
import { DEFAULT_ENVIRONMENT, presetFor } from './environment'
import { entryFor } from './catalog'
import { nextId } from './geometry'
import { initialScene } from './store'
import type { Item, Room, Scene } from './types'

function piece(catalogId: string, x: number, z: number, rotation = 0): Item {
  return { id: nextId('it'), catalogId, x, z, rotation, material: entryFor(catalogId).material }
}

/** A furnished living room in late-afternoon sun, all real CC0 models. */
export function sampleScene(): Scene {
  const base = initialScene()
  const room: Room = { ...base.room, width: 5, depth: 4.2, height: 2.8 }
  const environment = { ...DEFAULT_ENVIRONMENT, hour: 16.5, orientation: 200 }
  return {
    ...base,
    room,
    fixtures: [
      { id: nextId('fx'), kind: 'window', wall: 'north', t: 2.5 },
      { id: nextId('fx'), kind: 'door', wall: 'west', t: 3.2 },
      { id: nextId('fx'), kind: 'radiator', wall: 'north', t: 2.5 },
    ],
    items: [
      piece('rug', 2.5, 2.45),
      piece('sofaChesterfield', 2.5, 3.7, Math.PI),
      piece('coffeeTableMarble', 2.5, 2.4),
      piece('loungeChair', 4.2, 1.9, -Math.PI / 2),
      piece('plantLarge', 0.55, 0.6),
      piece('floorLamp', 0.45, 3.75),
      piece('sideTableOak', 4.35, 3.75),
    ],
    environment,
    lighting: presetFor(environment),
  }
}

export type HouseRoomKind = 'living' | 'bedroom' | 'kitchen' | 'dining' | 'kids' | 'office' | 'bathroom' | 'hall'

export const HOUSE_ROOM_KINDS: HouseRoomKind[] = ['living', 'bedroom', 'kitchen', 'dining', 'kids', 'office', 'bathroom', 'hall']

/** Typical footprints (m) so a new house does not start as identical boxes. */
const KIND_SIZE: Record<HouseRoomKind, [number, number]> = {
  living: [5, 4.2],
  bedroom: [4, 3.6],
  kitchen: [3.6, 3],
  dining: [4, 3.4],
  kids: [3.6, 3.2],
  office: [3.2, 3],
  bathroom: [2.6, 2.2],
  hall: [4.4, 1.8],
}

/** An empty room of a kind, sharing the house's environment. */
export function starterScene(kind: HouseRoomKind, environment?: Scene['environment']): Scene {
  const base = initialScene()
  const [width, depth] = KIND_SIZE[kind]
  const room: Room = { ...base.room, width, depth }
  const env = environment ? { ...environment } : base.environment
  return {
    ...base,
    room,
    fixtures: [
      { id: nextId('fx'), kind: 'window', wall: 'north', t: width / 2 },
      { id: nextId('fx'), kind: 'door', wall: 'west', t: depth / 2 },
    ],
    environment: env,
    lighting: presetFor(env),
  }
}
