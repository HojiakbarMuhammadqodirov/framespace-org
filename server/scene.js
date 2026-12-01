// The 3D room builder's scene payload (src/features/room-builder/payload.ts,
// ScenePayload v1.0): validation, normalisation and a plain-language
// description that both Claude and the image model can work from.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { badRequest } from './lib/http.js'

export const SCENE_CATEGORIES = ['seating', 'table', 'storage', 'bed', 'lighting', 'rug', 'textiles', 'plants', 'other']
const OPENING_KINDS = ['window', 'door', 'opening', 'radiator', 'towelRail', 'airCon', 'socket', 'switch', 'thermostat', 'sconce', 'mirror', 'art', 'tv']
const LIGHTING = ['morning', 'afternoon', 'evening', 'lamps']
const SHAPES = ['rect', 'l', 'studio', 'custom']
const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/

/**
 * Forward-compatibility. The builder's payload grows optional fields over time
 * (wall colour, floor material, per-item scale …) and this server may be older
 * than the client that calls it. Fields this file does not know are therefore
 * never a reason to reject the scene: simple values are carried through onto
 * the cleaned object (bounded in count and size, so the description and the
 * demo renderer can start using them without another validation change),
 * anything nested or oversized is silently dropped.
 */
const EXTRA_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/
function extras(source, known) {
  const out = {}
  if (!source || typeof source !== 'object') return out
  let kept = 0
  for (const [key, value] of Object.entries(source)) {
    if (known.includes(key) || !EXTRA_KEY_RE.test(key) || key === '__proto__') continue
    if (kept >= 24) break
    if (typeof value === 'string' ? value.length <= 120 : typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      out[key] = typeof value === 'string' ? value.trim() : value
      kept += 1
    }
  }
  return out
}

/** The four room views a scene renders to. Yaw matches server/angles.js. */
export const SCENE_VIEWS = [
  { angleId: 'front', angleLabel: 'Front wall', wall: 'north', dir: [0, -1] },
  { angleId: 'right', angleLabel: 'Right wall', wall: 'east', dir: [1, 0] },
  { angleId: 'back', angleLabel: 'Back wall', wall: 'south', dir: [0, 1] },
  { angleId: 'left', angleLabel: 'Left wall', wall: 'west', dir: [-1, 0] },
]

/**
 * @returns {object} a cleaned copy of the payload
 * @throws HttpError 400 with a `fields` map
 */
export function validateScene(body) {
  const fields = {}
  const fail = (key, msg) => {
    if (!fields[key]) fields[key] = msg
  }
  const num = (v, key, min, max) => {
    const n = Number(v)
    if (typeof v === 'boolean' || v === null || v === '' || !Number.isFinite(n)) {
      fail(key, 'must be a number')
      return min
    }
    if (n < min || n > max) {
      fail(key, `must be between ${min} and ${max}`)
      return Math.min(max, Math.max(min, n))
    }
    return n
  }
  const str = (v, key, max, { required = true, fallback = '' } = {}) => {
    if (v === undefined || v === null || v === '') {
      if (required) fail(key, 'is required')
      return fallback
    }
    if (typeof v !== 'string') {
      fail(key, 'must be a string')
      return fallback
    }
    if (v.length > max) fail(key, `must be at most ${max} characters`)
    return v.trim().slice(0, max)
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Send the room scene as a JSON object.', { body: 'must be an object' })
  }

  // Any 1.x payload is additive over 1.0 (see `extras` above); only a new major is refused.
  if (body.version !== undefined && !/^1(\.\d{1,3}){0,2}$/.test(String(body.version))) {
    fail('version', 'unsupported version (expected "1.x")')
  }
  if (body.units !== undefined && body.units !== 'm') fail('units', 'must be "m"')

  const style = str(body.style, 'style', 64)
  const locale = str(body.locale, 'locale', 16, { required: false, fallback: 'en' })
  const notes = str(body.notes, 'notes', 2000, { required: false })

  const r = body.room
  let room = null
  if (!r || typeof r !== 'object') fail('room', 'is required')
  else {
    room = {
      ...extras(r, ['shape', 'widthM', 'depthM', 'heightM', 'floorAreaM2', 'perimeterM', 'footprint']),
      // An unknown shape name is not an error: the footprint polygon is what
      // gets drawn, the name only picks a word for the description.
      shape: SHAPES.includes(r.shape) ? r.shape : 'rect',
      widthM: num(r.widthM, 'room.widthM', 1, 40),
      depthM: num(r.depthM, 'room.depthM', 1, 40),
      heightM: num(r.heightM, 'room.heightM', 1.8, 8),
      floorAreaM2: r.floorAreaM2 === undefined ? null : num(r.floorAreaM2, 'room.floorAreaM2', 0.5, 1600),
      perimeterM: r.perimeterM === undefined ? null : num(r.perimeterM, 'room.perimeterM', 1, 400),
      footprint: [],
    }
    if (!Array.isArray(r.footprint) || r.footprint.length < 3 || r.footprint.length > 64) {
      fail('room.footprint', 'must be an array of 3–64 [x, z] points')
    } else {
      room.footprint = r.footprint.map((p, i) => {
        if (!Array.isArray(p) || p.length !== 2) {
          fail(`room.footprint[${i}]`, 'must be [x, z]')
          return [0, 0]
        }
        return [num(p[0], `room.footprint[${i}]`, -1, 41), num(p[1], `room.footprint[${i}]`, -1, 41)]
      })
    }
    if (room.floorAreaM2 == null) room.floorAreaM2 = Math.round(polygonArea(room.footprint) * 100) / 100
  }

  const walls = []
  if (body.walls !== undefined) {
    if (!Array.isArray(body.walls) || body.walls.length > 72) fail('walls', 'must be an array of at most 72 walls')
    else
      body.walls.forEach((w, i) => {
        const k = `walls[${i}]`
        if (!w || typeof w !== 'object') return fail(k, 'must be an object')
        const openings = []
        if (w.openings !== undefined && (!Array.isArray(w.openings) || w.openings.length > 24)) {
          fail(`${k}.openings`, 'must be an array of at most 24 openings')
        } else {
          ;(w.openings || []).forEach((o, j) => {
            const ok = `${k}.openings[${j}]`
            if (!o || typeof o !== 'object') return fail(ok, 'must be an object')
            // A fixture kind this server cannot draw yet is skipped, not refused.
            if (!OPENING_KINDS.includes(o.kind)) return
            openings.push({
              ...extras(o, ['kind', 'variant', 'finish', 'offsetM', 'widthM', 'heightM', 'sillM']),
              kind: o.kind,
              variant: typeof o.variant === 'string' && ID_RE.test(o.variant) ? o.variant : null,
              finish: typeof o.finish === 'string' && ID_RE.test(o.finish) ? o.finish : null,
              offsetM: num(o.offsetM, `${ok}.offsetM`, 0, 40),
              widthM: num(o.widthM, `${ok}.widthM`, 0.01, 10),
              heightM: num(o.heightM, `${ok}.heightM`, 0.01, 8),
              sillM: num(o.sillM ?? 0, `${ok}.sillM`, 0, 8),
            })
          })
        }
        walls.push({
          ...extras(w, ['id', 'lengthM', 'azimuthDeg', 'interior', 'openings', 'thicknessM', 'finish', 'color']),
          thicknessM: w.thicknessM === undefined ? null : num(w.thicknessM, `${k}.thicknessM`, 0.02, 2),
          finish: typeof w.finish === 'string' && ID_RE.test(w.finish) ? w.finish : null,
          color: typeof w.color === 'string' && /^#[0-9a-f]{6}$/i.test(w.color) ? w.color : null,
          id: typeof w.id === 'string' && ID_RE.test(w.id) ? w.id : (fail(`${k}.id`, 'must be a short id'), `w${i}`),
          lengthM: num(w.lengthM, `${k}.lengthM`, 0.05, 60),
          azimuthDeg: num(w.azimuthDeg ?? 0, `${k}.azimuthDeg`, 0, 360),
          interior: Boolean(w.interior),
          openings,
        })
      })
  }

  const items = []
  if (!Array.isArray(body.items)) fail('items', 'must be an array')
  else if (body.items.length > 200) fail('items', 'at most 200 pieces')
  else
    body.items.forEach((it, i) => {
      const k = `items[${i}]`
      if (!it || typeof it !== 'object') return fail(k, 'must be an object')
      items.push({
        ...extras(it, ['id', 'catalogId', 'category', 'widthM', 'depthM', 'heightM', 'x', 'z', 'rotationDeg', 'material', 'unitPriceUzs', 'productName', 'referenceImage']),
        id: typeof it.id === 'string' && ID_RE.test(it.id) ? it.id : (fail(`${k}.id`, 'must be a short id'), `i${i}`),
        catalogId:
          typeof it.catalogId === 'string' && ID_RE.test(it.catalogId) ? it.catalogId : (fail(`${k}.catalogId`, 'must be a short id'), 'other'),
        category: SCENE_CATEGORIES.includes(it.category) ? it.category : 'other',
        widthM: num(it.widthM, `${k}.widthM`, 0.02, 12),
        depthM: num(it.depthM, `${k}.depthM`, 0.02, 12),
        heightM: num(it.heightM, `${k}.heightM`, 0.005, 6),
        x: num(it.x, `${k}.x`, -1, 41),
        z: num(it.z, `${k}.z`, -1, 41),
        rotationDeg: num(it.rotationDeg ?? 0, `${k}.rotationDeg`, -360, 360),
        material: typeof it.material === 'string' ? it.material.slice(0, 32) : 'oak',
        unitPriceUzs: num(it.unitPriceUzs ?? 0, `${k}.unitPriceUzs`, 0, 10_000_000_000),
        // Real catalogue pieces: the product name and its packshot id (see
        // referenceImagesFor). Anything that is not a plain product id is dropped.
        productName: typeof it.productName === 'string' ? it.productName.trim().slice(0, 80) : undefined,
        productImage: productImageId(it.referenceImage),
      })
    })

  // An unknown preset falls back to daylight rather than failing the request.
  const lightingPreset = body.lighting?.preset
  const lighting = LIGHTING.includes(lightingPreset) ? lightingPreset : 'afternoon'

  const b = body.budget && typeof body.budget === 'object' ? body.budget : {}
  const limit = b.limit === undefined || b.limit === null ? 0 : num(b.limit, 'budget.limit', 0, 1e13)
  const isCurrency = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v)
  const currency = isCurrency(b.currency) ? b.currency : isCurrency(body.currency) ? body.currency : 'UZS'

  if (Object.keys(fields).length) throw badRequest('The room scene is not valid.', fields)

  const surfaces = readSurfaces(body.surfaces, walls)

  const environment = readEnvironment(body.environment, lighting)

  const top = extras(body, ['version', 'units', 'currency', 'locale', 'style', 'notes', 'room', 'walls', 'items', 'surfaces', 'lighting', 'environment', 'budget'])
  return { ...top, version: '1.0', units: 'm', locale, style, notes, room, walls, items, surfaces, lighting, environment, budget: { currency, limit } }
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** What each floor covering is, in words an image model can paint. */
const FLOOR_TEXT = {
  oak: 'straight-laid natural oak floorboards',
  ash: 'pale ash floorboards',
  walnut: 'dark walnut floorboards',
  herringbone: 'oak herringbone parquet',
  tile: 'large light-grey porcelain floor tiles',
  concrete: 'polished concrete floor',
  carpet: 'wall-to-wall beige carpet',
}

/**
 * The finishes the user picked in the builder (wall paint, accent walls, floor,
 * ceiling). All optional and never a reason to fail the request: a scene from
 * an older client simply has none, and the design engine then chooses them.
 */
function readSurfaces(raw, walls) {
  if (!raw || typeof raw !== 'object') return null
  const hex = (v) => (typeof v === 'string' && HEX_COLOR.test(v) ? v.toLowerCase() : null)
  const wallIds = new Set(walls.map((w) => w.id))
  const accentWalls = (Array.isArray(raw.accentWalls) ? raw.accentWalls : [])
    .slice(0, 48)
    .map((a) => ({ wall: typeof a?.wall === 'string' ? a.wall : '', color: hex(a?.color) }))
    .filter((a) => a.color && wallIds.has(a.wall))
  const surfaces = {
    wallColor: hex(raw.wallColor),
    wallFinish: typeof raw.wallFinish === 'string' && /^[A-Za-z]{1,32}$/.test(raw.wallFinish) ? raw.wallFinish : null,
    accentWalls,
    floor: typeof raw.floor === 'string' && FLOOR_TEXT[raw.floor] ? raw.floor : null,
    ceilingColor: hex(raw.ceilingColor),
  }
  return surfaces.wallColor || surfaces.floor || surfaces.ceilingColor || accentWalls.length ? surfaces : null
}

/** One sentence on the chosen finishes, or '' when the user picked none. */
export function surfacesText(scene, onlyWall) {
  const s = scene.surfaces
  if (!s) return ''
  const parts = []
  const finishWord = (f) => FINISH_TEXT[f] || null
  if (s.wallFinish && finishWord(s.wallFinish)) parts.push(`walls finished in ${finishWord(s.wallFinish)}${s.wallColor ? ` (${s.wallColor})` : ''}`)
  else if (s.wallColor) parts.push(`walls painted ${s.wallColor}`)
  for (const w of scene.walls || []) {
    if (onlyWall && w.id !== onlyWall) continue
    if (w.finish && w.finish !== (s.wallFinish || 'paint') && finishWord(w.finish)) {
      parts.push(`the ${w.id} wall is finished in ${finishWord(w.finish)}`)
    }
  }
  for (const a of s.accentWalls) {
    if (onlyWall && a.wall !== onlyWall) continue
    parts.push(`the ${a.wall} wall is an accent wall painted ${a.color}`)
  }
  if (s.floor) parts.push(FLOOR_TEXT[s.floor])
  if (s.ceilingColor) parts.push(`ceiling painted ${s.ceilingColor}`)
  return parts.length ? `Finishes chosen by the user (keep exactly): ${parts.join('; ')}.` : ''
}

const FINISH_TEXT = {
  limewash: 'mottled limewash paint',
  venetian: 'polished Venetian plaster',
  stripes: 'striped wallpaper',
  pinstripe: 'pinstripe wallpaper',
  damask: 'tone-on-tone damask wallpaper',
  botanical: 'botanical leaf-print wallpaper',
  geometric: 'mid-century geometric wallpaper',
  grasscloth: 'natural grasscloth wallpaper',
  brick: 'exposed red brick',
  whiteBrick: 'white painted brick',
  concrete: 'board-formed concrete',
  woodSlats: 'vertical oak acoustic slats',
  woodPanel: 'full-height wood panelling',
  wainscot: 'painted wainscot panelling to dado height',
  subwayTile: 'white glazed metro tiles',
  squareTile: 'square glazed tiles',
  zellige: 'handmade zellige tiles',
  marble: 'large-format marble slabs',
  mosaic: 'small mosaic tiles',
}

function polygonArea(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i]
    const [x2, z2] = pts[(i + 1) % pts.length]
    a += x1 * z2 - x2 * z1
  }
  return Math.abs(a) / 2
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const facing = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]

const LIGHT_TEXT = {
  morning: 'cool, bright morning daylight',
  afternoon: 'warm afternoon daylight',
  evening: 'low golden evening light',
  lamps: 'night-time, lit only by the room lamps',
}

const pretty = (id) =>
  String(id)
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .toLowerCase()

/** Which part of the room a point sits in, in words. */
function whereIs(item, room) {
  const fx = item.x / room.widthM
  const fz = item.z / room.depthM
  const ns = fz < 0.33 ? 'north' : fz > 0.67 ? 'south' : ''
  const ew = fx < 0.33 ? 'west' : fx > 0.67 ? 'east' : ''
  return ns || ew ? `${ns}${ns && ew ? '-' : ''}${ew} side` : 'centre'
}

/** Group identical pieces into costed lines (catalogId + material). */
export function sceneLines(scene) {
  const map = new Map()
  for (const it of scene.items) {
    const key = `${it.catalogId}|${it.material}`
    const line = map.get(key)
    if (line) line.items.push(it)
    else map.set(key, { catalogId: it.catalogId, category: it.category, material: it.material, unitPrice: it.unitPriceUzs, items: [it] })
  }
  return [...map.values()]
}

export function describeScene(scene) {
  const { room } = scene
  const lines = []
  lines.push(
    `Room: ${shapeWord(room, scene)}, ${room.widthM} m east–west × ${room.depthM} m north–south overall, ceiling ${room.heightM} m, floor area ${room.floorAreaM2} m².${room.shape === 'custom' ? ` Floor outline (metres, x east, z south): ${room.footprint.map(([x, z]) => `(${x}, ${z})`).join(' ')}.` : ''}`
  )
  for (const w of scene.walls) {
    if (!w.openings.length) continue
    const ops = w.openings
      // Sockets and switches are too small to matter in a render.
      .filter((o) => o.kind !== 'socket' && o.kind !== 'switch' && o.kind !== 'thermostat')
      .map((o) => `${openingWord(o)} ${o.widthM}×${o.heightM} m at ${o.offsetM} m along the wall${o.sillM > 0.05 ? `, ${o.sillM} m off the floor` : ''}`)
    if (ops.length) lines.push(`Wall "${w.id}" (faces ${facing(trueAzimuth(scene, w.azimuthDeg))}, ${w.lengthM} m${w.interior ? ', interior partition' : ''}): ${ops.join('; ')}.`)
  }
  if (scene.items.length) {
    lines.push('Furniture placed by the user (positions are fixed; describe them, do not move them):')
    for (const it of scene.items) {
      lines.push(
        `- ${pretty(it.catalogId)} (${it.category}), ${it.widthM}×${it.depthM}×${it.heightM} m, ${it.material} finish, ${whereIs(it, room)} of the room, rotated ${Math.round(it.rotationDeg)}°.`
      )
    }
  } else {
    lines.push('The room is empty: no furniture has been placed yet.')
  }
  const finishes = surfacesText(scene)
  if (finishes) lines.push(finishes)
  lines.push(`Lighting: ${environmentText(scene)}`)
  const refs = scene.items.filter((it) => it.productName)
  if (refs.length) {
    lines.push(
      `Real catalogue products (a reference photo of each is attached to the image request; reproduce them exactly — shape, proportions, materials, colour): ${[
        ...new Set(refs.map((it) => it.productName)),
      ].join('; ')}.`
    )
  }
  return lines.join('\n')
}

/** Prompt for a text-to-image model: one camera view of the scene. */
export function viewPrompt(scene, view, design) {
  const { room } = scene
  const visible = scene.items
    .filter((it) => {
      // Rough frustum test: in front of a camera standing against the opposite wall.
      const [dx, dz] = view.dir
      const cx = room.widthM / 2 - dx * (room.widthM / 2 - 0.3)
      const cz = room.depthM / 2 - dz * (room.depthM / 2 - 0.3)
      return (it.x - cx) * dx + (it.z - cz) * dz > 0.3
    })
    .map((it) => `${it.productName ? `the "${it.productName}" (see its reference photo)` : `${it.material} ${pretty(it.catalogId)}`} on the ${whereIs(it, room)}`)
  const wall = viewWall(scene, view)
  const openings =
    wall?.openings
      .filter((o) => !['socket', 'switch', 'thermostat'].includes(o.kind))
      .map((o) => openingWord(o)) || []
  return [
    `Photorealistic interior photograph of a ${design?.styleName || scene.style} room, eye-level camera standing against the opposite wall looking at the ${view.wall} wall of the plan (compass ${facing(trueAzimuth(scene, wallAzimuthOf(scene, view)))}), 24mm lens.`,
    `The room is ${room.widthM} m wide, ${room.depthM} m deep, ${room.heightM} m high.`,
    openings.length ? `The wall straight ahead has: ${openings.join(', ')}.` : 'The wall straight ahead is solid.',
    visible.length ? `Visible furniture: ${visible.join('; ')}.` : 'Little furniture is visible from here.',
    design?.palette?.length ? `Palette: ${design.palette.map((p) => `${p.name} ${p.hex}`).join(', ')}.` : '',
    design?.materials?.length ? `Materials: ${design.materials.join(', ')}.` : '',
    surfacesText(scene, view.wall),
    `Lighting: ${environmentText(scene, view)}`,
    'No people, no text, no watermark.',
  ]
    .filter(Boolean)
    .join(' ')
}

/* ------------------------------------------------------------ environment */

const WEATHERS = ['clear', 'overcast', 'rain', 'snow']
const MOODS = ['warm', 'neutral', 'cool']
const PRESET_HOUR = { morning: 8.5, afternoon: 14, evening: 18.75, lamps: 21 }

/**
 * The builder's environment panel (time, orientation, weather, light mood,
 * lamps). Optional and never a reason to refuse the scene: an older client
 * sends only `lighting.preset`, which is turned into an equivalent hour.
 */
function readEnvironment(raw, preset) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const n = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  const hour = n(r.hour, PRESET_HOUR[preset] ?? 14, 0, 24)
  const sun = sunAt(hour)
  return {
    hour,
    orientationDeg: ((n(r.orientationDeg, 180, -720, 720) % 360) + 360) % 360,
    weather: WEATHERS.includes(r.weather) ? r.weather : 'clear',
    mood: MOODS.includes(r.mood) ? r.mood : 'neutral',
    lamps: n(r.lamps, preset === 'lamps' || preset === 'evening' ? 0.8 : 0.7, 0, 1),
    sunAzimuthDeg: n(r.sunAzimuthDeg, sun.azimuth, 0, 360),
    sunElevationDeg: n(r.sunElevationDeg, sun.elevation, -90, 90),
    windowsFace: Array.isArray(r.windowsFace)
      ? r.windowsFace.filter((p) => typeof p === 'string' && /^(N|NE|E|SE|S|SW|W|NW)$/.test(p)).slice(0, 8)
      : [],
  }
}

/** Same simplified sun as the client (src/features/room-builder/environment.ts). */
function sunAt(hour) {
  const rise = 5.85
  const set = 20.25
  const noon = (rise + set) / 2
  const azimuth = (((180 + (hour - noon) * 15.5) % 360) + 360) % 360
  const t = (hour - rise) / (set - rise)
  const elevation = t >= 0 && t <= 1 ? 62 * Math.sin(Math.PI * t) : -Math.min(25, (t < 0 ? rise - hour : hour - set) * 12)
  return { azimuth, elevation }
}

const POINT_WORD = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' }

function wallAzimuthOf(scene, view) {
  const wall = viewWall(scene, view)
  if (wall) return wall.azimuthDeg
  const [dx, dz] = view.dir
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360
}

/**
 * The wall a view looks at: the one named in the view (preset rooms), else —
 * for a room whose walls were redrawn — the longest outside wall facing that
 * way.
 */
function viewWall(scene, view) {
  const named = scene.walls.find((w) => w.id === view.wall)
  if (named) return named
  const [dx, dz] = view.dir
  const want = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360
  const near = scene.walls.filter((w) => {
    if (w.interior) return false
    const diff = Math.abs(((w.azimuthDeg - want + 540) % 360) - 180)
    return diff <= 30
  })
  return near.sort((a, b) => b.lengthM - a.lengthM)[0]
}

const OPENING_WORD = {
  window: { casement: 'two-casement window', single: 'single casement window', triple: 'three-pane window', picture: 'large fixed picture window', french: 'floor-to-ceiling French window' },
  door: { panel: 'panelled door', flush: 'flush modern door', glazed: 'glazed door', double: 'double doors', sliding: 'sliding barn door', entrance: 'steel front door' },
  opening: { square: 'open doorway (no door)', arch: 'arched opening' },
  radiator: { panel: 'white steel panel radiator', column: 'column radiator', vertical: 'tall vertical radiator' },
  towelRail: { ladder: 'heated ladder towel rail' },
  airCon: { split: 'wall-mounted split air conditioner' },
  sconce: { globe: 'globe wall light', up: 'uplighter wall light', arm: 'swing-arm wall light', gooseneck: 'black gooseneck wall sconce', bulkhead: 'caged bulkhead wall light', cagedDouble: 'double caged pipe wall sconce' },
  art: { landscape: 'gilt-framed landscape painting', gilded: 'gold-framed oil painting', photo: 'framed sepia photograph', oval: 'oval carved frame with a print', clock: 'chrome station wall clock' },
  mirror: { round: 'round mirror', rect: 'rectangular mirror', arch: 'arched mirror' },
  tv: { tv55: 'wall-mounted 55-inch television', tv65: 'wall-mounted 65-inch television' },
}

function openingWord(o) {
  const word = OPENING_WORD[o.kind]?.[o.variant] ?? o.kind
  return o.finish && !['white', 'black'].includes(o.finish) && ['window', 'door', 'opening'].includes(o.kind)
    ? `${o.finish} ${word}`
    : word
}

function shapeWord(room, scene) {
  if (room.shape === 'l') return 'L-shaped'
  if (room.shape === 'studio') return 'studio'
  if (room.shape === 'custom') {
    const n = scene.walls.filter((w) => !w.interior).length
    return n === 4 ? 'rectangular' : `${n}-walled irregular`
  }
  return 'rectangular'
}

function trueAzimuth(scene, localDeg) {
  return (((localDeg + (scene.environment?.orientationDeg ?? 0)) % 360) + 360) % 360
}

function clock(hour) {
  const h = Math.floor(hour)
  const m = Math.round((hour - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * The light, in words an image model follows: time and sun height, where the
 * sun stands relative to the windows (and this view), weather, colour
 * temperature and the lamps. Falls back to the legacy preset sentence.
 */
export function environmentText(scene, view) {
  const env = scene.environment
  if (!env) return `${LIGHT_TEXT[scene.lighting]}.`
  const el = env.sunElevationDeg
  const parts = []
  const when =
    el < -4
      ? 'night'
      : el < 0
        ? env.hour < 12
          ? 'dawn twilight, before sunrise'
          : 'blue-hour dusk just after sunset'
        : el < 10
          ? env.hour < 12
            ? 'early morning, the sun just above the horizon'
            : 'golden hour, the sun low on the horizon'
          : el < 30
            ? env.hour < 12
              ? 'morning'
              : 'late afternoon'
            : 'midday, the sun high'
  parts.push(`${clock(env.hour)} local time — ${when}.`)

  const sunPoint = facing(env.sunAzimuthDeg)
  const windows = env.windowsFace.map((p) => POINT_WORD[p])
  if (windows.length) parts.push(`The windows face ${windows.join(' and ')}.`)

  if (el > 0) {
    if (env.weather === 'clear') {
      const sunny = env.windowsFace.some((p) => {
        const d = Math.abs(((POINT_INDEX[p] * 45 - env.sunAzimuthDeg + 540) % 360) - 180)
        return d < 80
      })
      parts.push(
        sunny
          ? `Clear sky; the sun is in the ${sunPoint} at ${Math.round(el)}° and shines straight in through the windows, casting crisp ${el < 15 ? 'long, warm' : 'well-defined'} patches of sunlight and window-frame shadows across the floor.`
          : `Clear sky; the sun is in the ${sunPoint} at ${Math.round(el)}°, not shining into these windows, so the room is lit by soft, bright indirect daylight from the sky.`
      )
    } else if (env.weather === 'overcast') {
      parts.push('Overcast grey sky: soft, diffuse, shadowless daylight, slightly cool, low contrast.')
    } else if (env.weather === 'rain') {
      parts.push('Rainy day: heavy grey sky, raindrops and streaks visible on the window glass and falling outside, subdued cool daylight, the room feels cosy.')
    } else {
      parts.push('Snowy day: bright white overcast light, snow falling outside the windows and snow on the ground outside, cool soft daylight bouncing in.')
    }
  } else {
    parts.push(
      env.weather === 'rain'
        ? 'Dark outside, rain on the window glass.'
        : env.weather === 'snow'
          ? 'Dark outside, snow falling past the windows, lit faintly.'
          : el < -4
            ? 'Dark night sky outside the windows.'
            : 'Deep blue sky outside the windows.'
    )
  }

  const temp = env.mood === 'warm' ? 'warm (about 2700 K)' : env.mood === 'cool' ? 'cool, crisp (about 4500 K)' : 'neutral white (about 3500 K)'
  if (env.lamps <= 0.02) {
    parts.push(el < 0 ? 'All interior lamps are switched off; only faint light from outside.' : 'Interior lamps are switched off.')
  } else {
    const level = env.lamps > 0.75 ? 'fully on' : env.lamps > 0.4 ? 'on, dimmed to about half' : 'on, dimmed low'
    parts.push(
      el < 4
        ? `Interior lamps are ${level}, giving ${temp} pools of lamplight that are the main light source.`
        : `Interior lamps are ${level}, ${temp}, secondary to the daylight.`
    )
  }
  parts.push(`Overall colour temperature of the image: ${env.mood === 'warm' ? 'warm' : env.mood === 'cool' ? 'cool' : 'neutral, true to the paint colours'}.`)
  if (view) parts.push(`The camera looks toward the ${facing(trueAzimuth(scene, wallAzimuthOf(scene, view)))}.`)
  return parts.join(' ')
}

const POINT_INDEX = { N: 0, NE: 1, E: 2, SE: 3, S: 4, SW: 5, W: 6, NW: 7 }

/* ------------------------------------------------------- reference images */

const PUBLIC_PRODUCTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'products')
const PRODUCT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/
/** Gemini takes up to ~14 reference images; a room rarely needs more than this. */
const MAX_REFERENCES = 8

/**
 * `/products/<id>.webp` (from the client's `referenceImage`) → `<id>`, or
 * undefined. Only the bare id survives, so no client string ever reaches the
 * file system as a path.
 */
function productImageId(value) {
  if (typeof value !== 'string' || value.length > 200) return undefined
  const m = /(?:^|\/)products\/([^/]+)\.webp$/.exec(value)
  return m && PRODUCT_ID_RE.test(m[1]) ? m[1] : undefined
}

const referenceCache = new Map()

function readProductImage(id) {
  if (referenceCache.has(id)) return referenceCache.get(id)
  let data = null
  try {
    const file = path.join(PUBLIC_PRODUCTS, `${id}.webp`)
    // Belt and braces: the id regex already excludes separators and dots.
    if (path.dirname(file) === PUBLIC_PRODUCTS) data = fs.readFileSync(file).toString('base64')
  } catch {
    data = null
  }
  referenceCache.set(id, data)
  return data
}

/**
 * Packshots of the real products placed in the scene, for the image model:
 * `[{ data: <base64>, mediaType: 'image/webp', label }]`, one per distinct
 * product, at most MAX_REFERENCES. Pass `view` to keep only the pieces that
 * view can see (the rest cannot be in the picture anyway).
 */
export function referenceImagesFor(scene, view) {
  const out = []
  const seen = new Set()
  const items = view ? scene.items.filter((it) => visibleFrom(scene, view, it)) : scene.items
  for (const it of items) {
    if (!it.productImage || seen.has(it.productImage)) continue
    seen.add(it.productImage)
    const data = readProductImage(it.productImage)
    if (!data) continue
    out.push({
      data,
      mediaType: 'image/webp',
      label: `Reference photo of the real product "${it.productName || pretty(it.catalogId)}" (${it.widthM}×${it.depthM}×${it.heightM} m). Place exactly this piece.`,
    })
    if (out.length >= MAX_REFERENCES) break
  }
  return out
}

function visibleFrom(scene, view, it) {
  const { room } = scene
  const [dx, dz] = view.dir
  const cx = room.widthM / 2 - dx * (room.widthM / 2 - 0.3)
  const cz = room.depthM / 2 - dz * (room.depthM / 2 - 0.3)
  return (it.x - cx) * dx + (it.z - cz) * dz > 0.3
}

/**
 * The image jobs for a scene: each view's prompt plus the reference photos
 * of the real products that view shows. Use this instead of mapping
 * `brief.renderPrompts` by hand, so the references are never forgotten:
 *
 *   const jobs = sceneJobs(scene, brief.renderPrompts)
 *   await renderSceneAll({ jobs })
 */
export function sceneJobs(scene, renderPrompts) {
  return renderPrompts.map((rp) => {
    const view = SCENE_VIEWS.find((v) => v.angleId === rp.angleId)
    const referenceImages = referenceImagesFor(scene, view)
    return referenceImages.length ? { ...rp, referenceImages } : { ...rp }
  })
}
