/**
 * Scene → render request.
 *
 * The body `POST /api/render-scene` receives (see `./api.ts`). It describes the
 * drawn room in metres and the placed catalogue pieces, so the server can write
 * a design brief and renders without any photographs.
 */
import { isRealModelId, realModel } from '@/three/furniture/assets'

import { CATALOG, entryFor, referenceImageFor, sizeOf } from './catalog'
import { compassPoint, sunAt, trueBearing } from './environment'
import { finishOf, fixtureDims, fixturePrice, variantOf } from './fixtures'
import {
  buildWalls,
  footprint,
  polygonArea,
  polygonPerimeter,
  tidy,
  wallAzimuth,
} from './geometry'
import type { Scene } from './types'

/** The route this payload is sent to. */
export const SCENE_ENDPOINT = 'POST /api/render-scene'

export interface ScenePayload {
  version: '1.0'
  units: 'm'
  currency: 'UZS'
  locale: string
  style: string
  room: {
    shape: Scene['room']['shape']
    widthM: number
    depthM: number
    heightM: number
    floorAreaM2: number
    perimeterM: number
    footprint: Array<[number, number]>
  }
  walls: Array<{
    id: string
    lengthM: number
    azimuthDeg: number
    interior: boolean
    thicknessM: number
    /** Wall finish (paint, a wallpaper, tile…) and its colour. */
    finish: string
    color: string
    openings: Array<{
      kind: string
      variant: string
      finish: string
      offsetM: number
      widthM: number
      heightM: number
      sillM: number
    }>
  }>
  items: Array<{
    id: string
    catalogId: string
    category: string
    widthM: number
    depthM: number
    heightM: number
    x: number
    z: number
    rotationDeg: number
    material: string
    unitPriceUzs: number
    /**
     * Real catalogue pieces only: the product's own name and its packshot on
     * white (`/products/<id>.webp`, site-relative). The server reads the file
     * from disk and hands it to the image model as a reference, so it paints
     * this exact piece rather than "a sofa".
     */
    productName?: string
    referenceImage?: string
  }>
  /** Wall paint (hex, with per-wall accents), floor covering and ceiling colour. */
  surfaces: {
    wallColor: string
    /** Room-wide wall finish; per-wall ones are on `walls[].finish`. */
    wallFinish: string
    accentWalls: Array<{ wall: string; color: string }>
    floor: string
    ceilingColor: string
  }
  lighting: { preset: Scene['lighting'] }
  /**
   * The environment panel, verbatim plus what it means: the server writes the
   * prompt's light from this, so the images are lit like the 3D room.
   */
  environment: {
    hour: number
    /** Compass bearing the plan's north wall faces. */
    orientationDeg: number
    weather: Scene['environment']['weather']
    mood: Scene['environment']['mood']
    /** 0 = off, 1 = full. */
    lamps: number
    sunAzimuthDeg: number
    sunElevationDeg: number
    /** Compass point each window looks out to, e.g. ["S", "W"]. */
    windowsFace: string[]
  }
  budget: { currency: 'UZS'; limit: number; estimatedTotal: number; withinBudget: boolean }
  notes: string
}

/** Furniture plus everything fitted to the walls (windows, doors, radiators…). */
export function estimatedTotal(scene: Scene): number {
  return (
    scene.items.reduce((sum, item) => sum + entryFor(item.catalogId).price, 0) +
    scene.fixtures.reduce((sum, fixture) => sum + fixturePrice(fixture), 0)
  )
}

/**
 * The body. Angles are degrees clockwise from north so a server-side prompt
 * writer can say "the window faces east" without re-deriving trigonometry.
 */
export function buildScenePayload(scene: Scene, locale: string, style: string): ScenePayload {
  const walls = buildWalls(scene.room)
  const poly = footprint(scene.room)
  const total = estimatedTotal(scene)

  return {
    version: '1.0',
    units: 'm',
    currency: 'UZS',
    locale,
    style,
    room: {
      shape: scene.room.shape,
      widthM: tidy(scene.room.width),
      depthM: tidy(scene.room.depth),
      heightM: tidy(scene.room.height),
      floorAreaM2: tidy(polygonArea(poly)),
      perimeterM: tidy(polygonPerimeter(poly)),
      footprint: poly.map((p) => [tidy(p.x), tidy(p.z)] as [number, number]),
    },
    walls: walls.map((wall) => ({
      id: wall.id,
      lengthM: tidy(wall.length),
      azimuthDeg: wallAzimuth(wall),
      interior: wall.interior,
      thicknessM: tidy(wall.thickness),
      finish: scene.surfaces.finishOverrides?.[wall.id] ?? scene.surfaces.wallFinish ?? 'paint',
      color: scene.surfaces.wallOverrides[wall.id] ?? scene.surfaces.wall,
      openings: scene.fixtures
        .filter((fixture) => fixture.wall === wall.id)
        .sort((a, b) => a.t - b.t)
        .map((fixture) => {
          const dims = fixtureDims(fixture, scene.room.height, wall.length)
          return {
            kind: fixture.kind,
            variant: variantOf(fixture),
            finish: finishOf(fixture),
            offsetM: tidy(fixture.t),
            widthM: dims.w,
            heightM: dims.h,
            sillM: dims.sill,
          }
        }),
    })),
    items: scene.items.map((item) => {
      const entry = entryFor(item.catalogId)
      const size = sizeOf(item)
      const reference = referenceImageFor(entry)
      const real = entry.model && isRealModelId(entry.model) ? realModel(entry.model) : null
      return {
        id: item.id,
        catalogId: entry.id,
        category: entry.apiCategory,
        widthM: size.w,
        depthM: size.d,
        heightM: size.h,
        x: tidy(item.x),
        z: tidy(item.z),
        rotationDeg: Math.round(((item.rotation * 180) / Math.PI + 360) % 360),
        material: item.material,
        unitPriceUzs: entry.price,
        ...(real && reference ? { productName: real.title, referenceImage: reference } : {}),
      }
    }),
    surfaces: {
      wallColor: scene.surfaces.wall,
      wallFinish: scene.surfaces.wallFinish ?? 'paint',
      accentWalls: Object.entries(scene.surfaces.wallOverrides)
        .filter(([wall]) => walls.some((w) => w.id === wall))
        .map(([wall, color]) => ({ wall, color: color as string })),
      floor: scene.surfaces.floor,
      ceilingColor: scene.surfaces.ceiling,
    },
    lighting: { preset: scene.lighting },
    environment: environmentPayload(scene, walls),
    budget: {
      currency: 'UZS',
      limit: scene.budget,
      estimatedTotal: total,
      withinBudget: total <= scene.budget,
    },
    notes: `Built in the FrameSpace 3D room builder. ${scene.items.length} of ${CATALOG.length} catalogue pieces placed.`,
  }
}

function environmentPayload(scene: Scene, walls: ReturnType<typeof buildWalls>): ScenePayload['environment'] {
  const env = scene.environment
  const sun = sunAt(env.hour)
  const windowsFace = [
    ...new Set(
      scene.fixtures
        .filter((f) => f.kind === 'window')
        .map((f) => walls.find((w) => w.id === f.wall))
        .filter((w): w is NonNullable<typeof w> => Boolean(w))
        .map((w) => compassPoint(trueBearing(wallAzimuth(w), env)))
    ),
  ]
  return {
    hour: env.hour,
    orientationDeg: env.orientation,
    weather: env.weather,
    mood: env.mood,
    lamps: env.lamps,
    sunAzimuthDeg: Math.round(sun.azimuth),
    sunElevationDeg: Math.round(sun.elevation),
    windowsFace,
  }
}

/** Dev-only: prints the body that is about to be sent. */
export function logScenePayload(payload: ScenePayload): ScenePayload {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug(`[FrameSpace] ${SCENE_ENDPOINT}`, payload)
  }
  return payload
}
