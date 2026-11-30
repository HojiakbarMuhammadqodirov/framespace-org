/**
 * The room's environment: time of day, which way it faces, weather, the
 * colour of the light and the interior lamps.
 *
 * Saved with the scene, sent with `POST /api/render-scene` (payload.ts) and
 * turned into words by server/scene.js, so a generated image is lit the way
 * the 3D room was. Everything here is plain numbers — the 3D rig
 * (src/three/builder/Daylight.tsx) derives its lights from `lightingFor()`,
 * and nothing in this file imports three.
 *
 * Coordinates: room-local, x grows east, z grows south, y is up (types.ts).
 * `orientation` is the compass bearing the room's own "north" wall faces, so
 * a room whose window wall (north in the plan) looks out to the south has
 * `orientation: 180`.
 */
import type { LightingPreset } from './types'

export type Weather = 'clear' | 'overcast' | 'rain' | 'snow'
export type LightMood = 'warm' | 'neutral' | 'cool'

export interface SceneEnvironment {
  /** Local time, 6–21, in quarter hours. */
  hour: number
  /** Compass bearing (deg, clockwise from north) the plan's north wall faces. */
  orientation: number
  weather: Weather
  mood: LightMood
  /** Interior lamps: 0 is off, 1 is full. */
  lamps: number
}

export const WEATHERS: Weather[] = ['clear', 'overcast', 'rain', 'snow']
export const MOODS: LightMood[] = ['warm', 'neutral', 'cool']
export const HOUR_MIN = 6
export const HOUR_MAX = 21

/** A south-facing window at two in the afternoon: the room at its best. */
export const DEFAULT_ENVIRONMENT: SceneEnvironment = {
  hour: 14,
  orientation: 180,
  weather: 'clear',
  mood: 'neutral',
  lamps: 0.7,
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)
}
export const normDeg = (deg: number) => ((deg % 360) + 360) % 360

/** Anything stored or sent becomes a valid environment; unknown keys are dropped. */
export function normaliseEnvironment(raw: unknown, fallback: LightingPreset = 'afternoon'): SceneEnvironment {
  const base = fromPreset(fallback)
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Partial<Record<keyof SceneEnvironment, unknown>>
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  return {
    hour: Math.round(clamp(num(r.hour, base.hour), HOUR_MIN, HOUR_MAX) * 4) / 4,
    orientation: Math.round(normDeg(num(r.orientation, base.orientation))),
    weather: WEATHERS.includes(r.weather as Weather) ? (r.weather as Weather) : base.weather,
    mood: MOODS.includes(r.mood as LightMood) ? (r.mood as LightMood) : base.mood,
    lamps: Math.round(clamp(num(r.lamps, base.lamps), 0, 1) * 100) / 100,
  }
}

/** Scenes saved before the environment existed only had a lighting preset. */
export function fromPreset(preset: LightingPreset): SceneEnvironment {
  switch (preset) {
    case 'morning':
      return { ...DEFAULT_ENVIRONMENT, hour: 8.5 }
    case 'evening':
      return { ...DEFAULT_ENVIRONMENT, hour: 18.75, lamps: 0.8 }
    case 'lamps':
      return { ...DEFAULT_ENVIRONMENT, hour: 21, lamps: 0.9 }
    default:
      return { ...DEFAULT_ENVIRONMENT }
  }
}

/** The legacy preset an environment reads as, for older consumers. */
export function presetFor(env: SceneEnvironment): LightingPreset {
  const { elevation } = sunAt(env.hour)
  if (elevation < -1) return 'lamps'
  if (env.hour < 11) return 'morning'
  if (elevation < 14 && env.hour > 15) return 'evening'
  return 'afternoon'
}

/* ------------------------------------------------------------------ sun */

/**
 * Sun position for an hour of the day: a mid-latitude (Tashkent, ~41°N)
 * equinox-to-summer day, simplified — rises about 6:00 in the east-north-east,
 * stands highest (62°) due south at 13:00, sets about 20:15 west-north-west.
 * Exact ephemeris is not the point; a believable arc across the room is.
 */
export function sunAt(hour: number): { azimuth: number; elevation: number } {
  const rise = 5.85
  const set = 20.25
  const noon = (rise + set) / 2
  const azimuth = normDeg(180 + (hour - noon) * 15.5)
  const t = (hour - rise) / (set - rise)
  // Below the horizon it keeps sinking (~12° an hour), which is what turns
  // dusk into night.
  const elevation =
    t >= 0 && t <= 1 ? 62 * Math.sin(Math.PI * t) : -Math.min(25, (t < 0 ? rise - hour : hour - set) * 12)
  return { azimuth, elevation }
}

/** Unit vector TOWARD the sun in room-local coordinates (y up). */
export function sunDirection(env: SceneEnvironment): [number, number, number] {
  const { azimuth, elevation } = sunAt(env.hour)
  const local = ((azimuth - env.orientation) * Math.PI) / 180
  const e = (Math.max(elevation, -6) * Math.PI) / 180
  return [Math.sin(local) * Math.cos(e), Math.sin(e), -Math.cos(local) * Math.cos(e)]
}

/** Compass bearing of a wall's outward face, given its plan azimuth. */
export function trueBearing(localAzimuth: number, env: SceneEnvironment): number {
  return normDeg(localAzimuth + env.orientation)
}

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export type CompassPoint = (typeof COMPASS)[number]

export function compassPoint(bearing: number): CompassPoint {
  return COMPASS[Math.round(normDeg(bearing) / 45) % 8]
}

export function compassBearing(point: CompassPoint): number {
  return COMPASS.indexOf(point) * 45
}

/** `14:30` */
export function formatHour(hour: number): string {
  const h = Math.floor(hour)
  const m = Math.round((hour - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/* ------------------------------------------------------------- lighting */

export type HdriKey = 'day' | 'overcast' | 'sunset' | 'night'
export type SkyKind = 'physical' | 'dome'

/** Every number the 3D rig needs, derived from the environment. */
export interface LightingRig {
  /** 0 at night → 1 in full daylight (sky brightness, not the sun's). */
  daylight: number
  /** Sun elevation in degrees. */
  elevation: number
  sun: { color: string; intensity: number }
  sky: { color: string; ground: string; intensity: number }
  /** Image-based light. */
  env: { key: HdriKey; intensity: number }
  exposure: number
  /** How strongly the interior lamps read (already includes the dimmer). */
  lamps: number
  lampColor: string
  /** What the windows show. */
  window: {
    kind: SkyKind
    zenith: string
    horizon: string
    turbidity: number
    rayleigh: number
    /** Multiplies the physical sky so dusk is not a white sheet. */
    brightness: number
    /** Warms the physical sky toward golden hour (the model alone stays pale). */
    tint: string
  }
  /** The beam through the window is worth drawing. */
  shafts: boolean
  precipitation: 'rain' | 'snow' | null
}

/** Mix two #rrggbb colours. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const k = clamp(t, 0, 1)
  const ch = (shift: number) => {
    const x = (pa >> shift) & 255
    const y = (pb >> shift) & 255
    return Math.round(x + (y - x) * k)
  }
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}

/** Multiply two #rrggbb colours (a filter over a light). */
function tint(a: string, filter: string): string {
  const pa = parseInt(a.slice(1), 16)
  const pf = parseInt(filter.slice(1), 16)
  const ch = (shift: number) => Math.round((((pa >> shift) & 255) * ((pf >> shift) & 255)) / 255)
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}

/** Colour-temperature filter per mood. Subtle: the room's paint must stay true. */
const MOOD_FILTER: Record<LightMood, string> = {
  warm: '#ffead6',
  neutral: '#ffffff',
  cool: '#e6eeff',
}

const LAMP_COLOR: Record<LightMood, string> = {
  // ~2400 K, ~2700 K, ~3500 K
  warm: '#ffb46b',
  neutral: '#ffc98f',
  cool: '#ffe4c4',
}

export function lightingFor(env: SceneEnvironment): LightingRig {
  const { elevation } = sunAt(env.hour)
  const weather = env.weather
  const cloudy = weather !== 'clear'

  // Sky brightness: civil twilight is already fairly bright, full night is not.
  const daylight = smooth(-7, 14, elevation)
  // The sun itself: nothing below the horizon, ramps in over the first degrees.
  const sunUp = smooth(-1, 9, elevation)
  const golden = 1 - smooth(4, 24, elevation)

  const sunColor = mixHex('#fff1dc', '#ff9448', golden)
  const sunScale = weather === 'clear' ? 1 : weather === 'snow' ? 0.1 : weather === 'overcast' ? 0.07 : 0.04
  // Direct sun is several times the sky's light indoors: that contrast is
  // what makes a sunlit patch on the floor read as sun.
  const sunIntensity = 6.5 * sunUp * sunScale

  let skyColor = mixHex('#dfe8f5', '#f2c7a2', golden * sunUp)
  if (cloudy) skyColor = mixHex(skyColor, weather === 'snow' ? '#e9eef5' : '#d3d8de', 0.8)
  skyColor = mixHex('#2b3552', skyColor, daylight)
  const skyIntensity =
    (0.2 + 1.05 * daylight) *
    (weather === 'rain' ? 0.62 : weather === 'overcast' ? 0.82 : weather === 'snow' ? 0.95 : 1)

  const filter = MOOD_FILTER[env.mood]
  const ground = mixHex('#3a3028', '#e2d3bf', daylight)

  const envKey: HdriKey =
    elevation < -3 ? 'night' : cloudy ? 'overcast' : elevation < 12 ? 'sunset' : 'day'
  const envIntensity = envKey === 'night' ? 0.16 : (0.2 + 0.32 * daylight) * (weather === 'rain' ? 0.8 : 1)

  // The dimmer, and lamps matter less while the room is full of daylight.
  const lamps = env.lamps * (1 - 0.78 * daylight)

  // Windows: the physical sky when clear and the sun is up, a dome otherwise.
  const zenith = cloudy
    ? mixHex('#1f2532', weather === 'snow' ? '#c9d2dd' : weather === 'rain' ? '#7d8691' : '#a9b2bc', daylight)
    : mixHex('#0d1424', '#3f6fb3', daylight)
  const horizon = cloudy
    ? mixHex('#2c3240', weather === 'snow' ? '#eef1f4' : weather === 'rain' ? '#a3aab1' : '#d2d6da', daylight)
    : mixHex('#1c2438', mixHex('#cfe0f2', '#ffb27a', golden), daylight)

  return {
    daylight,
    elevation,
    sun: { color: tint(sunColor, filter), intensity: sunIntensity },
    sky: { color: tint(skyColor, filter), ground: tint(ground, filter), intensity: skyIntensity },
    env: { key: envKey, intensity: envIntensity },
    // A little eye adaptation: dusk and night are lifted, not crushed.
    exposure: 1.08 + 0.4 * (1 - daylight) + (cloudy ? 0.15 : 0),
    lamps,
    lampColor: LAMP_COLOR[env.mood],
    window: {
      kind: !cloudy && elevation > -2 ? 'physical' : 'dome',
      zenith,
      horizon,
      turbidity: 4 + 6 * golden,
      rayleigh: 0.8 + 2.2 * golden,
      // The physical sky model is tuned for an exposure of ~0.5.
      brightness: 0.3 + 0.28 * smooth(-2, 10, elevation),
      tint: mixHex('#ffffff', '#ffb98a', golden * 0.9),
    },
    shafts: !cloudy && sunUp > 0.15,
    precipitation: weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : null,
  }
}
