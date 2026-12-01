import type { TFunction } from 'i18next'

import { wallAzimuth } from '../geometry'
import type { Wall } from '../types'

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const

/** Which way a wall faces on the plan (its outward normal), 8 points. */
export function wallFacing(wall: Wall): (typeof POINTS)[number] {
  return POINTS[Math.round(wallAzimuth(wall) / 45) % 8]
}

/**
 * A wall's name as a person would say it: "North wall", or "North wall 2"
 * once a split leaves two walls facing north; partitions are "Interior wall"
 * in the order they were added. Names come from the plan, never from ids, so
 * they stay meaningful after any edit.
 */
export function wallName(t: TFunction, wall: Wall, walls: Wall[]): string {
  if (wall.interior) {
    const parts = walls.filter((w) => w.interior)
    const n = parts.findIndex((w) => w.id === wall.id) + 1
    return parts.length > 1 ? t('builder.walls.interiorN', { n }) : t('builder.walls.interior')
  }
  const facing = wallFacing(wall)
  const same = walls.filter((w) => !w.interior && wallFacing(w) === facing)
  const base = t(`builder.walls.facing.${facing}`)
  if (same.length < 2) return base
  return `${base} ${same.findIndex((w) => w.id === wall.id) + 1}`
}
