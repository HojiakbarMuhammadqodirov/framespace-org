/**
 * Wall finishes, drawn rather than downloaded: paint, plaster, wallpaper,
 * brick, concrete, timber and tile.
 *
 * Every finish is evaluated once per pixel into three maps — colour (sRGB),
 * a tangent-space normal map derived from a height field in real millimetres,
 * and roughness — and cached per finish and tier, exactly like the floors
 * (`floors.ts`). Wall UVs are in metres (u along the wall, v up from the
 * floor), so each finish declares the metres one repeat covers and the texture
 * repeat falls out of that: a 15 cm tile is 15 cm whatever the wall's length.
 *
 * Tintable finishes are drawn near-white / greyscale and take their colour
 * from `material.color`, so recolouring is `material.color.set(tint)` and
 * nothing is redrawn. The rest carry their own colour and set the material
 * colour to white.
 *
 * Shader stability: on the high tier every finish fills map + normalMap +
 * roughnessMap; on the low tier only map. Switching finishes on one material
 * therefore never changes the set of defined maps (no program recompile) —
 * `needsUpdate` is raised only when that set actually changes (first apply, or
 * a tier change).
 */
import * as THREE from 'three'
import type { QualityTier } from '@/features/room-builder/quality'

export type WallFinishKey =
  | 'paint'
  | 'limewash'
  | 'venetian'
  | 'stripes'
  | 'pinstripe'
  | 'damask'
  | 'botanical'
  | 'geometric'
  | 'grasscloth'
  | 'brick'
  | 'whiteBrick'
  | 'concrete'
  | 'woodSlats'
  | 'woodPanel'
  | 'wainscot'
  | 'subwayTile'
  | 'squareTile'
  | 'zellige'
  | 'marble'
  | 'mosaic'

export type WallFinishGroup = 'paint' | 'wallpaper' | 'tile' | 'natural'

export interface WallFinishInfo {
  id: WallFinishKey
  label: string
  group: WallFinishGroup
  tintable: boolean
  /** CSS colour or gradient for a UI chip. */
  swatch: string
  /** A good starting tint for tintable finishes ('#ffffff' otherwise). */
  tint: string
  /** Real-world size of one repeat / module, for captions. */
  scale: string
}

/* ------------------------------------------------------------ utilities */

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Integer hash to [0, 1): a stable random value per tile / brick / board. */
function hash(i: number, j: number, seed: number): number {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 982451653)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function smooth(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const fract = (x: number) => x - Math.floor(x)
const wrapIndex = (i: number, n: number) => ((i % n) + n) % n

/* ---------------------------------------------------------------- noise */

const latticeCache = new Map<string, Float32Array>()
function lattice(px: number, py: number, seed: number): Float32Array {
  const key = `${px}x${py}:${seed}`
  let t = latticeCache.get(key)
  if (!t) {
    t = new Float32Array(px * py)
    const r = mulberry(seed * 7919 + px * 31 + py * 17)
    for (let i = 0; i < t.length; i += 1) t[i] = r()
    latticeCache.set(key, t)
  }
  return t
}

/**
 * Tileable value-noise fBm. `cx`, `cy` are lattice cells per repeat for the
 * first octave; each octave doubles them, so the field always wraps
 * seamlessly at u, v = 0..1. Returns roughly -1..1 (mostly within ±0.6).
 */
class Noise {
  private tabs: Float32Array[] = []
  private px: number[] = []
  private py: number[] = []
  private amps: number[] = []
  constructor(cx: number, cy: number, octaves: number, seed: number, gain = 0.5) {
    let amp = 1
    let total = 0
    for (let o = 0; o < octaves; o += 1) {
      const px = Math.max(1, Math.round(cx * 2 ** o))
      const py = Math.max(1, Math.round(cy * 2 ** o))
      this.tabs.push(lattice(px, py, seed * 13 + o))
      this.px.push(px)
      this.py.push(py)
      this.amps.push(amp)
      total += amp
      amp *= gain
    }
    this.amps = this.amps.map((a) => a / total)
  }
  at(u: number, v: number): number {
    let sum = 0
    for (let o = 0; o < this.tabs.length; o += 1) {
      const px = this.px[o]
      const py = this.py[o]
      const tab = this.tabs[o]
      const x = u * px
      const y = v * py
      const xf = Math.floor(x)
      const yf = Math.floor(y)
      let fx = x - xf
      let fy = y - yf
      fx = fx * fx * (3 - 2 * fx)
      fy = fy * fy * (3 - 2 * fy)
      const x0 = wrapIndex(xf, px)
      const y0 = wrapIndex(yf, py)
      const x1 = x0 + 1 === px ? 0 : x0 + 1
      const y1 = y0 + 1 === py ? 0 : y0 + 1
      const a = tab[y0 * px + x0]
      const b = tab[y0 * px + x1]
      const c = tab[y1 * px + x0]
      const d = tab[y1 * px + x1]
      sum += this.amps[o] * ((a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1)
    }
    return sum
  }
}

/* -------------------------------------------------------------- painter */

/** Per-pixel output: r, g, b (sRGB 0..1), height (mm), roughness (0..1). */
type Out = Float32Array
/** x, y in metres within one repeat (y up from the floor); i = raster index. */
type Shader = (x: number, y: number, o: Out, i: number) => void

interface Ctx {
  W: number
  H: number
  /** Metres covered by one repeat. */
  mw: number
  mh: number
  /** Metres per pixel (horizontal). */
  px: number
  rand: () => number
  /**
   * Draws vector art into a canvas the size of the maps, in metres with y up,
   * repeated across the wrap so shapes crossing an edge reappear opposite.
   * Returns the RGBA bytes (raster order, so index with the shader's `i`).
   */
  art: (draw: (g: CanvasRenderingContext2D) => void, background?: string) => Uint8ClampedArray
}

interface Spec {
  info: Omit<WallFinishInfo, 'id'>
  /** Metres covered by one repeat. */
  w: number
  h: number
  /** High-tier pixel size of one repeat (low tier halves it). */
  pw: number
  ph: number
  /** Non-repeating vertically (wainscot): canvas spans 0..h, clamped above. */
  clampV?: boolean
  /** Scalar roughness for the low tier, where no roughness map is used. */
  roughness: number
  /** normalScale. */
  normal?: number
  /** Bake a little relief shading into the colour (always on the low tier). */
  bake?: number
  setup: (c: Ctx) => Shader
}

/* ------------------------------------------------------------- finishes */

/** Paper grain shared by the wallpapers: fine fibre noise, colour and relief. */
function paperGrain(c: Ctx, seed: number) {
  const fine = new Noise(c.mw / 0.0016, c.mh / 0.0016, 2, seed)
  const fibre = new Noise(c.mw / 0.004, c.mh / 0.0012, 2, seed + 1)
  return (u: number, v: number) => 0.6 * fine.at(u, v) + 0.4 * fibre.at(u, v)
}

/** A butt-joint roll seam at u = 0: a hairline, barely there. */
function rollSeam(x: number, mw: number) {
  const d = Math.min(x, mw - x)
  return 1 - smooth(0.0002, 0.0009, d)
}

const paint: Spec['setup'] = (c) => {
  const stipple = new Noise(c.mw / 0.003, c.mh / 0.003, 3, 3)
  const cloud = new Noise(2, 2, 3, 4)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const s = stipple.at(u, v)
    const val = 0.965 + 0.006 * cloud.at(u, v) + 0.004 * s
    o[0] = o[1] = o[2] = val
    o[3] = 0.05 * s
    o[4] = 0.93 + 0.03 * s
  }
}

const limewash: Spec['setup'] = (c) => {
  const warp = new Noise(4, 4, 3, 20)
  const big = new Noise(3, 3, 6, 21, 0.6)
  const patch = new Noise(5, 5, 3, 22)
  // Diagonal brush streaks: lattice axes along u+v and u−v stay periodic.
  const strokeA = new Noise(7, 70, 3, 23)
  const strokeB = new Noise(70, 7, 3, 24)
  const chalk = new Noise(c.mw / 0.004, c.mh / 0.004, 2, 25)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const wu = 0.08 * warp.at(u, v)
    const wv = 0.08 * warp.at(u + 0.31, v + 0.67)
    const a = strokeA.at(u + v + wu, u - v + wv)
    const b = strokeB.at(u + v + wu, u - v + wv)
    const w = smooth(-0.3, 0.3, patch.at(u, v))
    // Strokes only show where the wash is thin: in the lighter clouds.
    const cloud = big.at(u + wu, v + wv)
    const streak = mix(a, b, w) * (0.4 + 0.6 * smooth(-0.2, 0.3, cloud))
    const k = chalk.at(u, v)
    const val = 0.89 + 0.2 * cloud + 0.05 * streak + 0.015 * k
    o[0] = val * 1.005
    o[1] = val
    o[2] = val * 0.99
    o[3] = 0.04 * streak + 0.03 * k
    o[4] = 0.94 + 0.04 * k
  }
}

const venetian: Spec['setup'] = (c) => {
  const warp = new Noise(3, 3, 4, 31)
  const body = new Noise(4, 4, 5, 32)
  const sweep = new Noise(6, 6, 3, 33)
  const fine = new Noise(c.mw / 0.003, c.mh / 0.003, 2, 34)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const wu = warp.at(u, v)
    const wv = warp.at(u + 0.5, v + 0.3)
    const t = body.at(u + 0.35 * wu, v + 0.35 * wv)
    // Trowel sweeps: sharp-edged layers where the warped field crosses bands.
    const layer = fract(t * 4 + 0.5 * sweep.at(u, v))
    const edge = smooth(0.0, 0.12, layer) * (1 - smooth(0.9, 1, layer))
    const burnish = clamp01(0.5 + t * 1.4)
    const val = 0.86 + 0.1 * burnish - 0.012 * (1 - edge) + 0.008 * fine.at(u, v)
    o[0] = val * 1.004
    o[1] = val
    o[2] = val * 0.992
    o[3] = 0.03 * edge + 0.01 * fine.at(u, v)
    o[4] = 0.22 + 0.2 * (1 - burnish) + 0.05 * (1 - edge)
  }
}

/** Regency stripe: a satin band and a matt ground, with pinlines. */
function stripeSetup(bands: Array<[from: number, to: number, value: number, rough: number]>, unit: number) {
  return (c: Ctx): Shader => {
    const grain = paperGrain(c, 41)
    const moire = new Noise(c.mw / 0.02, c.mh / 0.002, 2, 42)
    return (x, y, o) => {
      const u = x / c.mw
      const v = y / c.mh
      const lx = fract(x / unit) * unit
      let val = 0.95
      let rough = 0.86
      // Coverage-weighted so hairlines stay soft rather than aliased.
      for (const [a, b, value, r] of bands) {
        const cover = clamp01((Math.min(b, lx + c.px / 2) - Math.max(a, lx - c.px / 2)) / c.px)
        if (cover > 0) {
          val = mix(val, value, cover)
          rough = mix(rough, r, cover)
        }
      }
      const satin = rough < 0.7 ? moire.at(u, v) : 0
      const g = grain(u, v)
      val += 0.012 * g + 0.012 * satin - 0.05 * rollSeam(x, c.mw)
      o[0] = o[1] = o[2] = val
      o[0] *= 1.006
      o[3] = 0.03 * g + 0.04 * rollSeam(x, c.mw)
      o[4] = rough + 0.06 * satin + 0.02 * g
    }
  }
}

const stripes = stripeSetup(
  [
    [0, 0.064, 0.8, 0.5],
    [0.0705, 0.0725, 0.72, 0.6],
    [0.1255, 0.1275, 0.72, 0.6],
  ],
  0.1325,
)

const pinstripe = stripeSetup(
  [
    [0, 0.0011, 0.64, 0.7],
    [0.003, 0.0036, 0.8, 0.75],
  ],
  0.0265,
)

/** A damask motif, symmetric about its vertical axis, in unit coordinates. */
function damaskMotif(g: CanvasRenderingContext2D) {
  const leaf = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    const dx = x1 - x0
    const dy = y1 - y0
    const nx = -dy
    const ny = dx
    g.beginPath()
    g.moveTo(x0, y0)
    g.bezierCurveTo(
      x0 + dx * 0.25 + nx * w * 2.2,
      y0 + dy * 0.25 + ny * w * 2.2,
      x0 + dx * 0.75 + nx * w * 1.2,
      y0 + dy * 0.75 + ny * w * 1.2,
      x1,
      y1,
    )
    g.bezierCurveTo(
      x0 + dx * 0.7 - nx * w * 0.5,
      y0 + dy * 0.7 - ny * w * 0.5,
      x0 + dx * 0.3 - nx * w * 0.9,
      y0 + dy * 0.3 - ny * w * 0.9,
      x0,
      y0,
    )
    g.fill()
    // A fine midrib left in the ground colour, as woven damask has.
    g.save()
    g.globalCompositeOperation = 'destination-out'
    g.lineWidth = 0.014
    g.beginPath()
    g.moveTo(x0 + dx * 0.12, y0 + dy * 0.12)
    g.quadraticCurveTo(x0 + dx * 0.5 + nx * w * 0.8, y0 + dy * 0.5 + ny * w * 0.8, x0 + dx * 0.88, y0 + dy * 0.88)
    g.stroke()
    g.restore()
  }
  const half = () => {
    // Flame / pineapple body.
    g.beginPath()
    g.moveTo(0, 0.66)
    g.bezierCurveTo(0.1, 0.52, 0.34, 0.3, 0.32, -0.04)
    g.bezierCurveTo(0.3, -0.32, 0.14, -0.46, 0, -0.52)
    g.lineTo(0, 0.66)
    g.fill()
    // Leaves sweeping out from the base and the shoulders.
    leaf(0.04, -0.5, 0.66, -0.78, 0.1)
    leaf(0.08, -0.42, 0.8, -0.12, 0.13)
    leaf(0.28, 0.08, 0.74, 0.5, 0.09)
    leaf(0.1, 0.56, 0.42, 0.96, 0.07)
    leaf(0.02, 0.62, 0.16, 1.0, 0.05)
    leaf(0.02, -0.5, 0.08, -1.0, 0.05)
    // Scroll and seed dots.
    g.lineWidth = 0.035
    g.beginPath()
    g.arc(0.6, 0.12, 0.1, Math.PI * 0.9, Math.PI * 2.6)
    g.stroke()
    for (const [dx, dy, r] of [
      [0.86, 0.62, 0.035],
      [0.92, -0.42, 0.03],
      [0.5, -0.95, 0.03],
      [0.62, 0.86, 0.028],
    ]) {
      g.beginPath()
      g.arc(dx, dy, r, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.save()
  half()
  g.scale(-1, 1)
  half()
  g.restore()
  // Open the flame: a cut-out with a core left standing.
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.moveTo(0, 0.48)
  g.bezierCurveTo(0.1, 0.36, 0.22, 0.2, 0.21, -0.02)
  g.bezierCurveTo(0.2, -0.22, 0.1, -0.33, 0, -0.38)
  g.bezierCurveTo(-0.1, -0.33, -0.2, -0.22, -0.21, -0.02)
  g.bezierCurveTo(-0.22, 0.2, -0.1, 0.36, 0, 0.48)
  g.fill()
  g.restore()
  g.beginPath()
  g.moveTo(0, 0.3)
  g.bezierCurveTo(0.09, 0.16, 0.12, -0.1, 0, -0.24)
  g.bezierCurveTo(-0.12, -0.1, -0.09, 0.16, 0, 0.3)
  g.fill()
  // Seed rows inside the opening.
  for (const [dx, dy] of [
    [0.15, 0.22],
    [0.17, 0.05],
    [0.16, -0.12],
    [0.1, -0.26],
  ]) {
    for (const sx of [-1, 1]) {
      g.beginPath()
      g.arc(sx * dx, dy, 0.018, 0, Math.PI * 2)
      g.fill()
    }
  }
  // Hatched band across the flame's shoulders.
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.lineWidth = 0.01
  for (let k = -4; k <= 4; k += 1) {
    g.beginPath()
    g.moveTo(-0.32, -0.42 + k * 0.012)
    g.quadraticCurveTo(0, -0.5 + k * 0.012, 0.32, -0.42 + k * 0.012)
    if (k % 2 === 0) g.stroke()
  }
  g.restore()
}

function smallMotif(g: CanvasRenderingContext2D) {
  for (let k = 0; k < 4; k += 1) {
    g.save()
    g.rotate((k * Math.PI) / 2)
    g.beginPath()
    g.moveTo(0, 0.1)
    g.bezierCurveTo(0.3, 0.35, 0.18, 0.8, 0, 1)
    g.bezierCurveTo(-0.18, 0.8, -0.3, 0.35, 0, 0.1)
    g.fill()
    g.restore()
  }
  g.beginPath()
  g.arc(0, 0, 0.16, 0, Math.PI * 2)
  g.fill()
}

const damask: Spec['setup'] = (c) => {
  const mask = c.art((g) => {
    g.fillStyle = '#fff'
    g.strokeStyle = '#fff'
    const place = (x: number, y: number, sx: number, sy: number, fn: (g: CanvasRenderingContext2D) => void) => {
      g.save()
      g.translate(x, y)
      g.scale(sx, sy)
      fn(g)
      g.restore()
    }
    place(0, 0, 0.15, 0.19, damaskMotif)
    place(c.mw / 2, c.mh / 2, 0.15, 0.19, damaskMotif)
    place(c.mw / 2, 0, 0.045, 0.045, smallMotif)
    place(0, c.mh / 2, 0.045, 0.045, smallMotif)
  }, 'rgba(0,0,0,0)')
  const grain = paperGrain(c, 51)
  const sheen = new Noise(c.mw / 0.03, c.mh / 0.003, 2, 52)
  return (x, y, o, i) => {
    const u = x / c.mw
    const v = y / c.mh
    const m = mask[i * 4 + 3] / 255
    const g = grain(u, v)
    const val = mix(0.95, 0.83, m) + 0.012 * g - 0.04 * rollSeam(x, c.mw)
    o[0] = val * 1.006
    o[1] = val
    o[2] = val * 0.99
    o[3] = 0.06 * m + 0.03 * g
    o[4] = mix(0.88, 0.42, m) + 0.06 * m * sheen.at(u, v)
  }
}

const botanical: Spec['setup'] = (c) => {
  const rand = mulberry(61)
  const inks = ['#2f5a3c', '#3f6f4a', '#5b8a60', '#7ea57b', '#a7c3a0', '#56786e']
  const leafPath = (g: CanvasRenderingContext2D, L: number, w: number) => {
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(L * 0.25, w, L * 0.7, w * 0.9, L, 0)
    g.bezierCurveTo(L * 0.7, -w * 0.9, L * 0.25, -w, 0, 0)
  }
  const leaf = (g: CanvasRenderingContext2D, L: number, w: number, ink: string, veins: number) => {
    leafPath(g, L, w)
    g.fillStyle = ink
    g.fill()
    g.save()
    leafPath(g, L, w)
    g.clip()
    g.strokeStyle = 'rgba(235,240,225,0.55)'
    g.lineWidth = L * 0.012
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(L, 0)
    g.stroke()
    g.lineWidth = L * 0.006
    for (let k = 1; k <= veins; k += 1) {
      const t = (k / (veins + 1)) * L
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(t, 0)
        g.quadraticCurveTo(t + w * 0.4, s * w * 0.5, t + w * 0.9, s * w)
        g.stroke()
      }
    }
    g.restore()
  }
  type Item = { x: number; y: number; a: number; s: number; kind: number; ink: string }
  const items: Item[] = []
  // Jittered grid so the print covers evenly without visible rows: large
  // fronds first (back layer), sprigs and ferns over the top.
  const n = 4
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      items.push({
        x: ((i + 0.5 + (j % 2) * 0.5 + (rand() - 0.5) * 0.6) / n) * c.mw,
        y: ((j + 0.5 + (rand() - 0.5) * 0.6) / n) * c.mh,
        a: Math.PI * 0.5 + (rand() - 0.5) * 2.6,
        s: 0.55 + rand() * 0.45,
        kind: 0,
        ink: inks[Math.floor(rand() * 3)],
      })
    }
  }
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      items.push({
        x: ((i + (j % 2) * 0.5 + (rand() - 0.5) * 0.5) / n) * c.mw,
        y: ((j + (rand() - 0.5) * 0.5) / n) * c.mh,
        a: rand() * Math.PI * 2,
        s: 0.6 + rand() * 0.5,
        kind: 1 + Math.floor(rand() * 2),
        ink: inks[2 + Math.floor(rand() * 4)],
      })
    }
  }
  const pic = c.art((g) => {
    g.globalCompositeOperation = 'multiply'
    for (const it of items) {
      g.save()
      g.translate(it.x, it.y)
      g.rotate(it.a)
      g.scale(it.s, it.s)
      if (it.kind === 0) {
        // Broad tropical leaf on a short stalk.
        g.strokeStyle = it.ink
        g.lineWidth = 0.003
        g.beginPath()
        g.moveTo(-0.03, 0)
        g.lineTo(0, 0)
        g.stroke()
        leaf(g, 0.17, 0.05, it.ink, 7)
      } else if (it.kind === 1) {
        // Eucalyptus sprig: round leaves along a curved stem.
        g.strokeStyle = it.ink
        g.lineWidth = 0.0018
        g.beginPath()
        g.moveTo(0, 0)
        g.quadraticCurveTo(0.06, 0.02, 0.13, 0)
        g.stroke()
        for (let k = 0; k < 7; k += 1) {
          const t = 0.015 + k * 0.017
          const side = k % 2 ? 1 : -1
          g.save()
          g.translate(t, 0.01 * Math.sin((t / 0.13) * Math.PI))
          g.rotate(side * 0.9)
          leaf(g, 0.03 - k * 0.0015, 0.014 - k * 0.0007, it.ink, 0)
          g.restore()
        }
      } else {
        // Fern: narrow leaflets along a tapering rachis.
        g.strokeStyle = it.ink
        g.lineWidth = 0.0015
        g.beginPath()
        g.moveTo(0, 0)
        g.quadraticCurveTo(0.08, -0.015, 0.16, 0.01)
        g.stroke()
        for (let k = 0; k < 13; k += 1) {
          const t = 0.012 + k * 0.011
          const len = 0.035 * (1 - k / 15)
          for (const side of [-1, 1]) {
            g.save()
            g.translate(t, -0.008 * Math.sin((t / 0.16) * Math.PI))
            g.rotate(side * 1.0)
            leaf(g, len, len * 0.22, it.ink, 0)
            g.restore()
          }
        }
      }
      g.restore()
    }
  }, '#f2efe6')
  const grain = paperGrain(c, 62)
  const registration = new Noise(c.mw / 0.006, c.mh / 0.006, 2, 63)
  return (x, y, o, i) => {
    const u = x / c.mw
    const v = y / c.mh
    const r = pic[i * 4] / 255
    const gg = pic[i * 4 + 1] / 255
    const b = pic[i * 4 + 2] / 255
    const ink = clamp01((0.94 - (r + gg + b) / 3) * 2)
    const g = grain(u, v)
    // Screen-printed ink is never perfectly flat.
    const k = 1 + 0.04 * ink * registration.at(u, v) + 0.012 * g - 0.04 * rollSeam(x, c.mw)
    o[0] = r * k
    o[1] = gg * k
    o[2] = b * k
    o[3] = 0.03 * g + 0.03 * ink
    o[4] = mix(0.86, 0.7, ink) + 0.02 * g
  }
}

const geometric: Spec['setup'] = (c) => {
  const n = 4
  const cell = c.mw / n
  const pic = c.art((g) => {
    for (let j = 0; j < n; j += 1) {
      for (let i = 0; i < n; i += 1) {
        const flip = hash(i, j, 71) < 0.5
        const x0 = i * cell
        const y0 = j * cell
        const corners = flip
          ? [
              [x0, y0],
              [x0 + cell, y0 + cell],
            ]
          : [
              [x0 + cell, y0],
              [x0, y0 + cell],
            ]
        g.save()
        g.beginPath()
        g.rect(x0, y0, cell, cell)
        g.clip()
        for (const [cx, cy] of corners) {
          for (const [r, tone] of [
            [0.5, '#9a9a9a'],
            [0.4, '#f3f3f3'],
            [0.3, '#c4c4c4'],
            [0.14, '#f3f3f3'],
          ] as const) {
            g.fillStyle = tone
            g.beginPath()
            g.arc(cx, cy, r * cell, 0, Math.PI * 2)
            g.fill()
          }
        }
        // A seed dot where the arcs leave the cell free.
        g.fillStyle = '#9a9a9a'
        const [ox, oy] = flip ? [x0 + cell, y0] : [x0, y0]
        g.beginPath()
        g.arc(ox, oy, cell * 0.08, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
  }, '#f3f3f3')
  const grain = paperGrain(c, 72)
  return (x, y, o, i) => {
    const u = x / c.mw
    const v = y / c.mh
    const p = pic[i * 4] / 255
    const ink = clamp01((0.95 - p) * 2)
    const g = grain(u, v)
    const val = p + 0.012 * g - 0.04 * rollSeam(x, c.mw)
    o[0] = val * 1.006
    o[1] = val
    o[2] = val * 0.99
    o[3] = 0.03 * g + 0.04 * ink
    o[4] = mix(0.85, 0.66, ink) + 0.02 * g
  }
}

const grasscloth: Spec['setup'] = (c) => {
  // Strands across the panel: random thickness, tone and the odd gap.
  const rand = mulberry(81)
  const H = c.H
  const strandOf = new Int32Array(H)
  const profile = new Float32Array(H)
  const tones: number[] = []
  const gaps: boolean[] = []
  let r = 0
  while (r < H) {
    const t = Math.max(2, Math.round((0.0007 + rand() * 0.0022) / (c.mh / H)))
    const id = tones.length
    tones.push(rand())
    gaps.push(rand() < 0.025)
    for (let k = 0; k < t && r < H; k += 1, r += 1) {
      strandOf[r] = id
      profile[r] = Math.sqrt(Math.max(0, 1 - ((2 * (k + 0.5)) / t - 1) ** 2))
    }
  }
  const nS = tones.length
  const along = new Noise(30, nS, 3, 82)
  const slub = new Noise(8, nS, 2, 83)
  const shade = new Noise(3, 2, 3, 84)
  const W = c.W
  return (x, y, o, i) => {
    const u = x / c.mw
    const v = y / c.mh
    const row = Math.floor(i / W)
    const s = strandOf[row]
    const sv = (s + 0.5) / nS
    const t = tones[s]
    // Natural sisal / seagrass: mostly straw, some darker and greener reeds.
    const base = t < 0.1 ? 0.6 : t < 0.45 ? 0.8 : 0.9
    const green = t > 0.92 ? 1 : 0
    const streak = along.at(u, sv)
    const thick = slub.at(u, sv)
    const prof = profile[row]
    let val = base * (1 + 0.22 * streak + 0.06 * shade.at(u, v)) * (0.72 + 0.28 * prof)
    if (gaps[s]) val *= 0.75
    // Cotton warp threads holding the strands, every 12 mm.
    const wx = fract(x / 0.012) * 0.012
    const warp = clamp01(1 - Math.abs(wx - 0.006) / Math.max(0.0005, c.px))
    val *= 1 - 0.12 * rollSeam(x, c.mw)
    o[0] = mix(val * (0.95 - 0.06 * green), 0.85, warp * 0.3)
    o[1] = mix(val * 0.82, 0.83, warp * 0.3)
    o[2] = mix(val * (0.6 - 0.03 * green), 0.78, warp * 0.3)
    o[3] = (gaps[s] ? 0 : 0.35 + 0.15 * thick) * prof + 0.05 * warp
    o[4] = 0.8 - 0.1 * prof
  }
}

/** Stretcher-bond brick, 215 × 65 mm with 10 mm joints. */
function brickSetup(painted: boolean) {
  return (c: Ctx): Shader => {
    const MW = 0.225
    const MH = 0.075
    const J = 0.01
    const cols = Math.round(c.mw / MW)
    const big = new Noise(3, 3, 4, 91)
    const mid = new Noise(c.mw / 0.05, c.mh / 0.05, 3, 92)
    const fine = new Noise(c.mw / 0.004, c.mh / 0.004, 2, 93)
    const edge = new Noise(c.mw / 0.025, c.mh / 0.025, 3, 94)
    const pits = new Noise(c.mw / 0.004, c.mh / 0.004, 2, 95)
    const palette = [
      [0.55, 0.29, 0.21],
      [0.6, 0.34, 0.24],
      [0.5, 0.27, 0.2],
      [0.58, 0.31, 0.22],
      [0.66, 0.45, 0.33],
      [0.4, 0.23, 0.19],
    ]
    return (x, y, o) => {
      const u = x / c.mw
      const v = y / c.mh
      const row = Math.floor(y / MH)
      const sx = x + (row % 2) * MW * 0.5
      const col = Math.floor(sx / MW)
      const lx = sx - col * MW
      const ly = y - row * MH
      const id = wrapIndex(col, cols)
      const hb = hash(id, row, 7)
      const hc = hash(id, row, 8)
      const wob = 0.004 * edge.at(u, v) + 0.0007 * fine.at(u, v)
      const d = Math.min(lx - J / 2, MW - J / 2 - lx, ly - J / 2, MH - J / 2 - ly) + wob
      const f = fine.at(u, v)
      if (d < 0) {
        // Mortar: sandy, recessed, shadowed tight against the arris.
        const ao = 1 - smooth(-0.004, 0, d)
        const sand = fine.at(u * 2.3, v * 2.3)
        if (painted) {
          const val = 0.84 + 0.03 * f - 0.08 * (1 - ao)
          o[0] = o[1] = o[2] = val
        } else {
          const val = 0.9 + 0.1 * f + 0.08 * sand - 0.25 * (1 - ao)
          o[0] = 0.64 * val
          o[1] = 0.61 * val
          o[2] = 0.56 * val
        }
        o[3] = 2 + 0.5 * f + 0.3 * sand
        o[4] = 0.96
        return
      }
      // Paint rounds the arrises off.
      const arris = smooth(0, painted ? 0.006 : 0.003, d)
      const m = mid.at(u + hb, v + hc)
      const pit = smooth(0.4, 0.5, pits.at(u, v))
      const face = 0.6 * m + 0.3 * f
      if (painted) {
        const val = 0.93 + 0.025 * (hb - 0.5) + 0.02 * f + 0.01 * big.at(u, v) - 0.08 * pit - 0.05 * (1 - arris)
        o[0] = o[1] = o[2] = val
        o[4] = 0.72 + 0.1 * pit
      } else {
        const p = palette[Math.min(palette.length - 1, Math.floor(hb * hb * palette.length * 1.04))]
        // Fire flash: one end of a brick darker than the other.
        const flash = 1 - 0.18 * hc * smooth(0.06, 0.2, hc > 0.5 ? lx : MW - lx)
        const speck = smooth(0.4, 0.55, fine.at(u * 3.1, v * 3.1))
        const k = (1 + 0.22 * m + 0.05 * f + 0.08 * big.at(u, v)) * flash * (1 - 0.3 * pit)
        o[0] = mix(p[0] * k, 0.78, speck * 0.35)
        o[1] = mix(p[1] * k, 0.62, speck * 0.35)
        o[2] = mix(p[2] * k, 0.5, speck * 0.35)
        const darkArris = 0.82 + 0.18 * arris
        o[0] *= darkArris
        o[1] *= darkArris
        o[2] *= darkArris
        o[4] = 0.86 + 0.08 * pit
      }
      o[3] = 2 + 9 * Math.sqrt(arris) + 0.6 * face - 1.2 * pit
    }
  }
}

const concrete: Spec['setup'] = (c) => {
  const PW = 1.8
  const PH = 0.9
  const holesX = [0.15, 0.9, 1.65]
  const holesY = [0.15, 0.75]
  const big = new Noise(4, 4, 5, 101)
  const mid = new Noise(c.mw / 0.06, c.mh / 0.06, 3, 102)
  const fine = new Noise(c.mw / 0.003, c.mh / 0.003, 2, 103)
  const board = new Noise(6, c.mh / 0.004, 3, 104)
  const bug = new Noise(c.mw / 0.005, c.mh / 0.005, 1, 105)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const row = Math.floor(y / PH)
    const ly = y - row * PH
    const ptone = (hash(0, row, 9) - 0.5) * 0.05
    const b = big.at(u, v)
    const f = fine.at(u, v)
    let val = 0.66 + ptone + 0.09 * b + 0.035 * mid.at(u, v) + 0.02 * f + 0.012 * board.at(u, v)
    let h = 0.25 * b + 0.04 * f
    let rough = 0.72 - 0.08 * b + 0.04 * f
    // Bug holes: air pockets trapped against the formwork.
    const bh = bug.at(u, v)
    const pit = smooth(0.8, 0.88, bh)
    val -= 0.2 * pit
    h -= 1.2 * pit
    // Formwork panel joints with a faint fin.
    const dj = Math.min(x, PW - x, ly, PH - ly)
    const joint = 1 - smooth(0.0006, 0.0016, dj)
    const fin = Math.exp(-(((dj - 0.0025) / 0.0015) ** 2))
    val = val * (1 - 0.3 * joint) + 0.03 * fin
    h += -0.4 * joint + 0.15 * fin
    // Tie holes: a recessed plug in a shallow cone imprint.
    let best = 1
    let lx = 0
    let lyy = 0
    for (const hx of holesX) {
      for (const hy of holesY) {
        const dd = Math.hypot(x - hx, ly - hy)
        if (dd < best) {
          best = dd
          lx = x - hx
          lyy = ly - hy
        }
      }
    }
    if (best < 0.03) {
      const cone = 1 - smooth(0.012, 0.0155, best)
      const lip = Math.exp(-(((best - 0.0158) / 0.0012) ** 2))
      // Light falls from above: the plug's upper rim shades it.
      const rim = cone * clamp01(0.5 + (lyy / 0.014) * 0.5)
      val = val * (1 - 0.32 * cone) - 0.06 * rim * (1 - smooth(0, 0.004, 0.014 - best)) + 0.03 * lip
      h += -9 * cone + 0.2 * lip
      rough = mix(rough, 0.9, cone)
      void lx
    }
    o[0] = val * 1.005
    o[1] = val
    o[2] = val * 0.975
    o[3] = h
    o[4] = rough
  }
}

/** Long streaky figure along y (rift/quarter-sawn), and pores. */
function woodFigure(c: Ctx, seed: number, streakMm: number) {
  const streak = new Noise(c.mw / (streakMm / 1000), 3, 4, seed, 0.55)
  const warp = new Noise(c.mw / 0.06, 2, 2, seed + 1)
  const pores = new Noise(c.mw / 0.0009, c.mh / 0.012, 1, seed + 2)
  const fleck = new Noise(c.mw / 0.004, c.mh / 0.012, 1, seed + 3)
  return (u: number, v: number, offset: number) => {
    const w = warp.at(u + offset, v)
    const g = streak.at(u + offset + 0.004 * w, v + offset)
    const lines = 1 - smooth(0.0, 0.12, Math.abs(fract(g * 7 + offset * 13) - 0.5))
    const pore = smooth(0.25, 0.45, pores.at(u + offset, v))
    const ray = smooth(0.42, 0.55, fleck.at(u + offset, v))
    return { g, lines, pore, ray }
  }
}

const woodSlats: Spec['setup'] = (c) => {
  const PITCH = 0.04
  const SLAT = 0.027
  const n = Math.round(c.mw / PITCH)
  const fig = woodFigure(c, 111, 3.5)
  const felt = new Noise(c.mw / 0.0015, c.mh / 0.0015, 2, 112)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const k = Math.floor(x / PITCH)
    const lx = x - k * PITCH
    if (lx > SLAT) {
      // Acoustic felt in the gap, darkest where the slats shade it.
      const e = Math.min(lx - SLAT, PITCH - lx)
      const val = 0.05 + 0.012 * felt.at(u, v) + 0.03 * smooth(0, 0.006, e)
      o[0] = o[1] = o[2] = val
      o[3] = 0.1 * felt.at(u, v)
      o[4] = 1
      return
    }
    const id = wrapIndex(k, n)
    const hk = hash(id, 0, 113)
    const tone = 0.92 + 0.14 * (hk - 0.5)
    const w = fig(u, v, hk * 7.31)
    let val = tone * (1 + 0.14 * w.g) * (1 - 0.13 * w.lines) * (1 - 0.12 * w.pore) * (1 + 0.05 * w.ray)
    const e = Math.min(lx, SLAT - lx)
    const round = smooth(0, 0.0016, e)
    val *= 0.78 + 0.22 * round
    o[0] = 0.76 * val
    o[1] = 0.58 * val
    o[2] = 0.4 * val
    o[3] = 14 + 6 * Math.sqrt(round) + 0.04 * w.g - 0.03 * w.pore
    o[4] = 0.55 + 0.1 * w.pore
  }
}

const woodPanel: Spec['setup'] = (c) => {
  const BOARD = 0.14
  const n = Math.round(c.mw / BOARD)
  const fig = woodFigure(c, 121, 5)
  const cloud = new Noise(c.mw / 0.2, 3, 3, 122)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const k = Math.floor(x / BOARD)
    const lx = x - k * BOARD
    const id = wrapIndex(k, n)
    const hk = hash(id, 0, 123)
    const w = fig(u, v, hk * 5.17)
    const tone = 0.9 + 0.2 * (hk - 0.5)
    // Sapwood: the odd board carries a paler streak along one side.
    const sap = hk > 0.85 ? 0.45 * (1 - smooth(0.004, 0.014, Math.abs(lx - (hk > 0.92 ? 0.012 : 0.128)))) : 0
    let val = tone * (1 + 0.16 * w.g + 0.06 * cloud.at(u, v)) * (1 - 0.16 * w.lines) * (1 - 0.1 * w.pore)
    const e = Math.min(lx, BOARD - lx)
    const groove = 1 - smooth(0.0004, 0.0024, e)
    val *= 1 - 0.55 * groove
    o[0] = mix(0.43 * val, 0.66 * val, sap)
    o[1] = mix(0.29 * val, 0.52 * val, sap)
    o[2] = mix(0.19 * val, 0.36 * val, sap)
    o[3] = 10 - 3 * groove + 0.04 * w.g - 0.03 * w.pore
    o[4] = 0.5 + 0.12 * w.pore + 0.2 * groove
  }
}

const wainscot: Spec['setup'] = (c) => {
  const RAIL_LOW = 0.16
  const PANEL_TOP = 0.7
  const CHAIR_LOW = 0.86
  const CHAIR_TOP = 0.95
  const STILE = 0.045
  const brush = new Noise(c.mw / 0.004, c.mh / 0.02, 2, 131)
  const brushV = new Noise(c.mw / 0.02, c.mh / 0.004, 2, 132)
  const wall = new Noise(c.mw / 0.003, c.mh / 0.003, 2, 133)
  return (x, y, o) => {
    const u = x / c.mw
    const v = y / c.mh
    const ds = Math.min(x, c.mw - x)
    if (y >= CHAIR_TOP) {
      const s = wall.at(u, v)
      const contact = 1 - smooth(0, 0.025, y - CHAIR_TOP)
      const val = 0.955 + 0.004 * s - 0.05 * contact
      o[0] = o[1] = o[2] = val
      o[3] = 0.05 * s
      o[4] = 0.92
      return
    }
    let h = 18
    let val = 0.94
    if (y >= CHAIR_LOW) {
      // Chair rail: a rounded torus between two small fillets.
      const s = (y - CHAIR_LOW) / (CHAIR_TOP - CHAIR_LOW)
      const torus = Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2))
      const bead = Math.exp(-(((s - 0.88) / 0.05) ** 2))
      h = 22 + 14 * torus + 3 * bead
      val += 0.004 * brush.at(u, v)
    } else if (y >= RAIL_LOW && y <= PANEL_TOP && ds >= STILE) {
      // Recessed panel framed by a small ovolo moulding.
      const dp = Math.min(y - RAIL_LOW, PANEL_TOP - y, ds - STILE)
      const fall = 1 - smooth(0, 0.016, dp)
      const ovolo = Math.exp(-(((dp - 0.005) / 0.0035) ** 2))
      h = 11 + 7 * fall + 3 * ovolo
      // Corner occlusion where the moulding meets the field.
      val -= 0.035 * Math.exp(-(((dp - 0.016) / 0.005) ** 2))
      val += 0.003 * brushV.at(u, v)
    } else {
      // Rails brushed along x, stiles along y.
      const stile = ds < STILE && y > RAIL_LOW && y < PANEL_TOP + 0.1
      val += 0.005 * (stile ? brushV.at(u, v) : brush.at(u, v))
      // Under the chair rail it is in shade.
      val -= 0.05 * (1 - smooth(0, 0.03, CHAIR_LOW - y))
    }
    o[0] = o[1] = o[2] = val
    o[3] = h
    o[4] = 0.42
  }
}

interface TileHit {
  inside: boolean
  /** Distance to the tile's edge in metres (after wobble), < 0 in the joint. */
  d: number
  lx: number
  ly: number
  h1: number
  h2: number
  h3: number
  u: number
  v: number
}

interface TileOpts {
  tw: number
  th: number
  joint: number
  /** Row offset as a fraction of tile width (0.5 = running bond). */
  offset: number
  /** Cushion edge radius, metres. */
  edge: number
  /** Face height above the joint, mm. */
  relief: number
  /** Edge irregularity, metres. */
  wobble: number
  /** Per-tile warp / tilt, mm. */
  wave: number
  seed: number
  gloss: number
  paint: (o: Out, t: TileHit) => void
}

function tileSetup(t: TileOpts) {
  return (c: Ctx): Shader => {
    const cols = Math.round(c.mw / t.tw)
    const edgeN = new Noise(c.mw / 0.01, c.mh / 0.01, 2, t.seed)
    const surf = new Noise(c.mw / 0.04, c.mh / 0.04, 3, t.seed + 1)
    const grain = new Noise(c.mw / 0.0012, c.mh / 0.0012, 1, t.seed + 2)
    const hit: TileHit = { inside: false, d: 0, lx: 0, ly: 0, h1: 0, h2: 0, h3: 0, u: 0, v: 0 }
    return (x, y, o) => {
      const u = x / c.mw
      const v = y / c.mh
      const row = Math.floor(y / t.th)
      const sx = x + fract(row * t.offset) * t.tw
      const col = Math.floor(sx / t.tw)
      const lx = sx - col * t.tw
      const ly = y - row * t.th
      const id = wrapIndex(col, cols)
      hit.h1 = hash(id, row, t.seed)
      hit.h2 = hash(id, row, t.seed + 1)
      hit.h3 = hash(id, row, t.seed + 2)
      const wob = t.wobble * edgeN.at(u, v)
      const d = Math.min(lx - t.joint / 2, t.tw - t.joint / 2 - lx, ly - t.joint / 2, t.th - t.joint / 2 - ly) + wob
      hit.d = d
      hit.lx = lx
      hit.ly = ly
      hit.u = u
      hit.v = v
      hit.inside = d > 0
      if (!hit.inside) {
        o[3] = 0.15 * grain.at(u, v)
        o[4] = 0.92
      } else {
        const e = clamp01(d / t.edge)
        const r = t.edge * 1000
        const cushion = t.relief - r + r * Math.sqrt(1 - (1 - e) * (1 - e))
        const px = lx / t.tw - 0.5
        const py = ly / t.th - 0.5
        const tilt = (hit.h1 - 0.5) * px * 2 + (hit.h2 - 0.5) * py * 2
        const pillow = (1 - 4 * px * px) * (1 - 4 * py * py) * (hit.h3 - 0.3)
        o[3] = cushion + t.wave * (tilt + pillow + 0.5 * surf.at(u, v))
        o[4] = t.gloss
      }
      t.paint(o, hit)
    }
  }
}

const groutGrey = (o: Out, val: number) => {
  o[0] = val
  o[1] = val * 0.995
  o[2] = val * 0.98
}

const subwayTile = tileSetup({
  tw: 0.15,
  th: 0.075,
  joint: 0.002,
  offset: 0.5,
  edge: 0.003,
  relief: 7,
  wobble: 0.00012,
  wave: 0.8,
  seed: 141,
  gloss: 0.1,
  paint: (o, t) => {
    if (!t.inside) return groutGrey(o, 0.8 - 0.1 * (1 - smooth(-0.001, 0, t.d)))
    const val = 0.955 + 0.03 * (t.h1 - 0.5) - 0.05 * (1 - smooth(0, 0.0025, t.d))
    o[0] = val
    o[1] = val
    o[2] = val * 0.995
  },
})

const squareTile = tileSetup({
  tw: 0.1,
  th: 0.1,
  joint: 0.002,
  offset: 0,
  edge: 0.0018,
  relief: 7,
  wobble: 0.0001,
  wave: 0.6,
  seed: 151,
  gloss: 0.12,
  paint: (o, t) => {
    if (!t.inside) return groutGrey(o, 0.78 - 0.1 * (1 - smooth(-0.001, 0, t.d)))
    const val = 0.95 + 0.025 * (t.h1 - 0.5) - 0.04 * (1 - smooth(0, 0.0018, t.d))
    o[0] = val
    o[1] = val
    o[2] = val
  },
})

const zelligeGlaze = new Map<string, Noise>()
const zellige = tileSetup({
  tw: 0.1,
  th: 0.1,
  joint: 0.0016,
  offset: 0,
  edge: 0.0035,
  relief: 8,
  wobble: 0.0016,
  wave: 1.1,
  seed: 161,
  gloss: 0.07,
  paint: (o, t) => {
    if (!t.inside) return groutGrey(o, 0.82)
    let glaze = zelligeGlaze.get('n')
    if (!glaze) {
      glaze = new Noise(10, 10, 4, 165)
      zelligeGlaze.set('n', glaze)
    }
    const g = glaze.at(t.u + t.h1, t.v + t.h2)
    // Hand-dipped: strong tile-to-tile value swing, glaze pooled at the rims.
    const base = 0.74 + 0.26 * t.h1 - 0.1 * (t.h2 > 0.85 ? 1 : 0)
    const pool = Math.exp(-((t.d / 0.005) ** 2))
    let val = base * (1 + 0.14 * g) * (1 - 0.1 * pool)
    // A chipped corner shows pale biscuit.
    if (t.h3 > 0.8) {
      const cx = t.h2 > 0.5 ? 0 : 0.1
      const cy = t.h1 > 0.5 ? 0 : 0.1
      const dc = Math.hypot(t.lx - cx, t.ly - cy)
      const chip = 1 - smooth(0.004, 0.006, dc + 0.002 * g)
      val = mix(val, 1.05, chip * 0.8)
      o[3] -= 2.5 * chip
      o[4] = mix(o[4], 0.8, chip)
    }
    o[0] = val
    o[1] = val
    o[2] = val
    o[3] += 0.5 * g
  },
})

const mosaicPalette = [0.98, 0.98, 0.9, 0.84, 0.76, 0.66, 0.58]
const mosaicGlass = new Map<string, Noise>()
const mosaic = tileSetup({
  tw: 0.025,
  th: 0.025,
  joint: 0.002,
  offset: 0,
  edge: 0.0012,
  relief: 4,
  wobble: 0.00008,
  wave: 0.15,
  seed: 171,
  gloss: 0.05,
  paint: (o, t) => {
    if (!t.inside) return groutGrey(o, 0.86)
    let glass = mosaicGlass.get('n')
    if (!glass) {
      glass = new Noise(120, 120, 2, 175)
      mosaicGlass.set('n', glass)
    }
    const base = mosaicPalette[Math.floor(t.h1 * mosaicPalette.length)]
    const s = glass.at(t.u, t.v)
    const val = base * (1 + 0.07 * s) - 0.06 * (1 - smooth(0, 0.0012, t.d))
    o[0] = val
    o[1] = val
    o[2] = val
    o[4] = 0.05 + 0.04 * Math.abs(s)
  },
})

const marble: Spec['setup'] = (c) => {
  const SW = 0.6
  const SH = 1.2
  const J = 0.0015
  const turb = new Noise(2, 2, 4, 181, 0.5)
  const turb2 = new Noise(3, 3, 4, 182, 0.5)
  const fade = new Noise(2, 2, 3, 183)
  const width = new Noise(6, 6, 2, 187)
  const cloud = new Noise(6, 6, 4, 184)
  const fine = new Noise(60, 60, 2, 185)
  const jag = new Noise(24, 24, 3, 188, 0.6)
  /** Distance (in t units) to the nearest integer: 0 on a vein's centreline. */
  const line = (t: number) => {
    const f = fract(t)
    return Math.min(f, 1 - f)
  }
  return (x, y, o) => {
    const sc = Math.floor(x / SW)
    const sr = Math.floor(y / SH)
    const lx = x - sc * SW
    const ly = y - sr * SH
    const s = hash(sc, sr, 186)
    // Slab-local coordinates (metres) on an arbitrary patch of a large field.
    const p = lx + s * 3.7
    const q = ly + s * 5.3
    const angle = 0.9 + 0.5 * s
    const along = p * Math.cos(angle) + q * Math.sin(angle)
    // Classic turbulent marble: a warped ramp, veins where it hits integers.
    const w1 = turb.at(p * 0.5, q * 0.5)
    const j = jag.at(p * 0.5, q * 0.5)
    const t1 = along * 2.3 + 1.1 * w1 + 0.07 * j
    const wv = 0.016 + 0.05 * clamp01(0.5 + 1.5 * width.at(p, q))
    const strength = 0.35 + 0.65 * smooth(-0.2, 0.2, fade.at(p * 0.3, q * 0.3))
    const d1 = line(t1)
    const vein = Math.exp(-((d1 / wv) ** 2)) * strength
    const halo = Math.exp(-((d1 / (wv * 3 + 0.03)) ** 2)) * strength
    const w2 = turb2.at(p * 0.7, q * 0.7)
    const t2 = (q * Math.cos(angle) - p * Math.sin(angle)) * 2.4 + 1.2 * w2 + 0.05 * j
    const vein2 = Math.exp(-((line(t2) / 0.01) ** 2)) * smooth(-0.1, 0.3, fade.at(p * 0.3 + 0.5, q * 0.3))
    const cl = cloud.at(p * 0.5, q * 0.5)
    const f = fine.at(p, q)
    let r = 0.955 + 0.018 * cl + 0.006 * f
    let g = 0.95 + 0.018 * cl + 0.006 * f
    let bl = 0.935 + 0.018 * cl + 0.006 * f
    // Soft warm-grey cloud around each vein, then the vein itself.
    r = mix(r, 0.83, halo * 0.35)
    g = mix(g, 0.79, halo * 0.35)
    bl = mix(bl, 0.73, halo * 0.35)
    const core = vein * (0.7 + 0.3 * smooth(-0.3, 0.3, cl))
    r = mix(r, 0.44, core * 0.85)
    g = mix(g, 0.43, core * 0.85)
    bl = mix(bl, 0.42, core * 0.85)
    r = mix(r, 0.6, vein2 * 0.55)
    g = mix(g, 0.59, vein2 * 0.55)
    bl = mix(bl, 0.58, vein2 * 0.55)
    // Hairline cracks branching between the main veins.
    const t3 = (p * 0.6 + q) * 4.2 + 2.0 * w2 + 0.6 * w1 + 0.08 * j
    const hair = Math.exp(-((line(t3) / 0.012) ** 2)) * smooth(0.0, 0.35, fade.at(p * 0.5 + 0.2, q * 0.5 + 0.7))
    r = mix(r, 0.7, hair * 0.45)
    g = mix(g, 0.69, hair * 0.45)
    bl = mix(bl, 0.68, hair * 0.45)
    const dj = Math.min(lx, SW - lx, ly, SH - ly)
    const joint = 1 - smooth(J * 0.35, J * 0.65, dj)
    r = mix(r, 0.85, joint)
    g = mix(g, 0.84, joint)
    bl = mix(bl, 0.82, joint)
    o[0] = r
    o[1] = g
    o[2] = bl
    o[3] = 6 - 0.6 * joint + 0.01 * cl
    o[4] = mix(0.06 + 0.04 * vein + 0.01 * f, 0.6, joint)
  }
}

/* ---------------------------------------------------------------- table */

const SPECS: Record<WallFinishKey, Spec> = {
  paint: {
    info: {
      label: 'Matt paint',
      group: 'paint',
      tintable: true,
      swatch: '#ece7de',
      tint: '#ece7de',
      scale: 'plain',
    },
    w: 0.5,
    h: 0.5,
    pw: 256,
    ph: 256,
    roughness: 0.93,
    setup: paint,
  },
  limewash: {
    info: {
      label: 'Limewash',
      group: 'paint',
      tintable: true,
      swatch: 'radial-gradient(circle at 30% 30%, #e4dccd, #c9bba5)',
      tint: '#d8ccb8',
      scale: '2.4 m repeat',
    },
    w: 2.4,
    h: 2.4,
    pw: 768,
    ph: 768,
    roughness: 0.95,
    setup: limewash,
  },
  venetian: {
    info: {
      label: 'Venetian plaster',
      group: 'paint',
      tintable: true,
      swatch: 'linear-gradient(135deg, #d9d3c8, #c4bcae 60%, #dcd6cb)',
      tint: '#cfc6b8',
      scale: '2.4 m repeat',
    },
    w: 2.4,
    h: 2.4,
    pw: 768,
    ph: 768,
    roughness: 0.32,
    setup: venetian,
  },
  stripes: {
    info: {
      label: 'Regency stripe',
      group: 'wallpaper',
      tintable: true,
      swatch: 'repeating-linear-gradient(90deg, #b9c6b2 0 6px, #e6ebe2 6px 12px)',
      tint: '#c3cfbd',
      scale: '13.25 cm stripe, 53 cm roll',
    },
    w: 0.53,
    h: 0.53,
    pw: 1024,
    ph: 1024,
    roughness: 0.7,
    setup: stripes,
  },
  pinstripe: {
    info: {
      label: 'Pinstripe',
      group: 'wallpaper',
      tintable: true,
      swatch: 'repeating-linear-gradient(90deg, #8f97a6 0 1px, #e5e8ee 1px 6px)',
      tint: '#d7dce6',
      scale: '26.5 mm pitch, 53 cm roll',
    },
    w: 0.53,
    h: 0.53,
    pw: 1024,
    ph: 1024,
    roughness: 0.84,
    setup: pinstripe,
  },
  damask: {
    info: {
      label: 'Damask',
      group: 'wallpaper',
      tintable: true,
      swatch: 'radial-gradient(ellipse at 50% 50%, #a69479 0 35%, #c9b99f 36%)',
      tint: '#bcae94',
      scale: '53 × 64 cm half-drop',
    },
    w: 0.53,
    h: 0.64,
    pw: 848,
    ph: 1024,
    roughness: 0.75,
    setup: damask,
  },
  botanical: {
    info: {
      label: 'Botanical',
      group: 'wallpaper',
      tintable: true,
      swatch: 'radial-gradient(circle at 35% 40%, #4d7a4b 0 22%, transparent 23%), radial-gradient(circle at 70% 70%, #7ea57b 0 18%, #f2efe6 19%)',
      tint: '#ffffff',
      scale: '53 × 53 cm repeat',
    },
    w: 0.53,
    h: 0.53,
    pw: 1024,
    ph: 1024,
    roughness: 0.82,
    setup: botanical,
  },
  geometric: {
    info: {
      label: 'Mid-century arcs',
      group: 'wallpaper',
      tintable: true,
      swatch: 'radial-gradient(circle at 0 0, #b88a3c 0 40%, #f0e3c8 41% 52%, #d8b874 53% 64%, #f0e3c8 65%)',
      tint: '#e0b45c',
      scale: '13.25 cm cells, 53 cm repeat',
    },
    w: 0.53,
    h: 0.53,
    pw: 1024,
    ph: 1024,
    roughness: 0.8,
    setup: geometric,
  },
  grasscloth: {
    info: {
      label: 'Grasscloth',
      group: 'wallpaper',
      tintable: true,
      swatch: 'repeating-linear-gradient(0deg, #d8c9ab 0 2px, #c4b391 2px 3px, #e0d3b8 3px 5px)',
      tint: '#ffffff',
      scale: '91 cm panels',
    },
    w: 0.91,
    h: 0.455,
    pw: 1024,
    ph: 1024,
    roughness: 0.78,
    setup: grasscloth,
  },
  brick: {
    info: {
      label: 'Exposed brick',
      group: 'natural',
      tintable: false,
      swatch: 'repeating-linear-gradient(0deg, #9a4a33 0 6px, #b8aea0 6px 7px)',
      tint: '#ffffff',
      scale: '215 × 65 mm, 10 mm joints',
    },
    w: 1.35,
    h: 1.2,
    pw: 1024,
    ph: 910,
    roughness: 0.88,
    normal: 1,
    setup: brickSetup(false),
  },
  whiteBrick: {
    info: {
      label: 'Painted brick',
      group: 'natural',
      tintable: true,
      swatch: 'repeating-linear-gradient(0deg, #f1efe9 0 6px, #d6d3cc 6px 7px)',
      tint: '#f1eee8',
      scale: '215 × 65 mm, 10 mm joints',
    },
    w: 1.35,
    h: 1.2,
    pw: 1024,
    ph: 910,
    roughness: 0.78,
    normal: 1,
    setup: brickSetup(true),
  },
  concrete: {
    info: {
      label: 'Board-formed concrete',
      group: 'natural',
      tintable: false,
      swatch: 'radial-gradient(circle at 30% 40%, #3f3f3d 0 4%, #a8a6a0 5%)',
      tint: '#ffffff',
      scale: '1.8 × 0.9 m formwork, 6 tie holes',
    },
    w: 1.8,
    h: 1.8,
    pw: 1024,
    ph: 1024,
    roughness: 0.74,
    setup: concrete,
  },
  woodSlats: {
    info: {
      label: 'Oak slats',
      group: 'natural',
      tintable: false,
      swatch: 'repeating-linear-gradient(90deg, #b48a5e 0 7px, #1a1a1a 7px 10px)',
      tint: '#ffffff',
      scale: '27 mm slats, 13 mm gaps',
    },
    w: 0.64,
    h: 2.4,
    pw: 512,
    ph: 1024,
    roughness: 0.6,
    normal: 1,
    setup: woodSlats,
  },
  woodPanel: {
    info: {
      label: 'Walnut panelling',
      group: 'natural',
      tintable: false,
      swatch: 'repeating-linear-gradient(90deg, #6e4a32 0 14px, #3a2619 14px 15px)',
      tint: '#ffffff',
      scale: '140 mm boards, V-groove',
    },
    w: 0.84,
    h: 2.4,
    pw: 512,
    ph: 1024,
    roughness: 0.55,
    setup: woodPanel,
  },
  wainscot: {
    info: {
      label: 'Panelled dado',
      group: 'paint',
      tintable: true,
      swatch: 'linear-gradient(0deg, #9fb09f 0 45%, #8d9e8d 45% 50%, #b2c2b1 50%)',
      tint: '#a9b8a7',
      scale: '0.95 m dado, 60 cm panels',
    },
    w: 0.6,
    h: 3,
    pw: 256,
    ph: 1024,
    clampV: true,
    roughness: 0.6,
    bake: 0.6,
    setup: wainscot,
  },
  subwayTile: {
    info: {
      label: 'Metro tile',
      group: 'tile',
      tintable: true,
      swatch: 'repeating-linear-gradient(0deg, #f6f6f3 0 5px, #c9c6bf 5px 6px)',
      tint: '#ffffff',
      scale: '150 × 75 mm, 2 mm grout',
    },
    w: 0.6,
    h: 0.6,
    pw: 1024,
    ph: 1024,
    roughness: 0.25,
    normal: 1,
    setup: subwayTile,
  },
  squareTile: {
    info: {
      label: 'Square tile',
      group: 'tile',
      tintable: true,
      swatch: 'repeating-linear-gradient(0deg, transparent 0 9px, #c2c0ba 9px 10px), repeating-linear-gradient(90deg, #f1f2f0 0 9px, #c2c0ba 9px 10px)',
      tint: '#e3ebec',
      scale: '100 × 100 mm, 2 mm grout',
    },
    w: 0.6,
    h: 0.6,
    pw: 1024,
    ph: 1024,
    roughness: 0.25,
    normal: 1,
    setup: squareTile,
  },
  zellige: {
    info: {
      label: 'Zellige',
      group: 'tile',
      tintable: true,
      swatch: 'linear-gradient(135deg, #3c7a72, #5c9a90 40%, #2f665f 70%, #4b8a81)',
      tint: '#3f7d75',
      scale: '100 × 100 mm, handmade',
    },
    w: 0.8,
    h: 0.8,
    pw: 1024,
    ph: 1024,
    roughness: 0.2,
    normal: 1,
    setup: zellige,
  },
  marble: {
    info: {
      label: 'Calacatta marble',
      group: 'tile',
      tintable: false,
      swatch: 'linear-gradient(120deg, #f3f1ec 0 40%, #8d8a86 42%, #e9e2d6 45%, #f4f2ee 70%)',
      tint: '#ffffff',
      scale: '600 × 1200 mm slabs',
    },
    w: 1.2,
    h: 2.4,
    pw: 512,
    ph: 1024,
    roughness: 0.1,
    setup: marble,
  },
  mosaic: {
    info: {
      label: 'Glass mosaic',
      group: 'tile',
      tintable: true,
      swatch: 'repeating-linear-gradient(0deg, transparent 0 4px, #e0e0dc 4px 5px), repeating-linear-gradient(90deg, #9fcbd6 0 4px, #e0e0dc 4px 5px)',
      tint: '#8fc3cf',
      scale: '23 × 23 mm, 2 mm grout',
    },
    w: 0.6,
    h: 0.6,
    pw: 1024,
    ph: 1024,
    roughness: 0.15,
    normal: 1,
    setup: mosaic,
  },
}

export const WALL_FINISHES: WallFinishInfo[] = (Object.keys(SPECS) as WallFinishKey[]).map((id) => ({
  id,
  ...SPECS[id].info,
}))

export function isWallFinishKey(key: string): key is WallFinishKey {
  return key in SPECS
}

/* ---------------------------------------------------------------- build */

export interface WallFinishTextures {
  map: THREE.CanvasTexture
  /** High tier only. */
  normalMap: THREE.CanvasTexture | null
  roughnessMap: THREE.CanvasTexture | null
  roughness: number
  normalScale: number
}

const cache = new Map<string, WallFinishTextures>()

function prepare(texture: THREE.CanvasTexture, spec: Spec, srgb: boolean) {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = spec.clampV ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
  texture.repeat.set(1 / spec.w, 1 / spec.h)
  texture.anisotropy = 8
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.needsUpdate = true
}

function build(key: WallFinishKey, tier: QualityTier): WallFinishTextures | null {
  if (typeof document === 'undefined') return null
  const spec = SPECS[key]
  const scale = tier === 'high' ? 1 : 0.5
  const W = Math.max(8, Math.round(spec.pw * scale))
  const H = Math.max(8, Math.round(spec.ph * scale))
  const canvas = (fill?: string) => {
    const el = document.createElement('canvas')
    el.width = W
    el.height = H
    const g = el.getContext('2d', { willReadFrequently: true })
    if (g && fill) {
      g.fillStyle = fill
      g.fillRect(0, 0, W, H)
    }
    return { el, g }
  }

  const ctx: Ctx = {
    W,
    H,
    mw: spec.w,
    mh: spec.h,
    px: spec.w / W,
    rand: mulberry(key.length * 7919 + 13),
    art: (draw, background = '#ffffff') => {
      const { g } = canvas(background)
      if (!g) return new Uint8ClampedArray(W * H * 4)
      const sx = W / spec.w
      const sy = H / spec.h
      const offsets = spec.clampV ? [0] : [-1, 0, 1]
      for (const ox of [-1, 0, 1]) {
        for (const oy of offsets) {
          // Metres, y up: v = 0 is the bottom row once the texture flips.
          g.setTransform(sx, 0, 0, -sy, ox * W, H - oy * H)
          g.save()
          draw(g)
          g.restore()
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0)
      return g.getImageData(0, 0, W, H).data
    },
  }
  const shader = spec.setup(ctx)

  const colour = new ImageData(W, H)
  const heights = new Float32Array(W * H)
  const rough = new Uint8ClampedArray(W * H)
  const o = new Float32Array(5)
  for (let r = 0; r < H; r += 1) {
    const y = spec.h * (1 - (r + 0.5) / H)
    for (let c = 0; c < W; c += 1) {
      const i = r * W + c
      o[0] = o[1] = o[2] = 1
      o[3] = 0
      o[4] = 0.9
      shader(spec.w * ((c + 0.5) / W), y, o, i)
      colour.data[i * 4] = o[0] * 255
      colour.data[i * 4 + 1] = o[1] * 255
      colour.data[i * 4 + 2] = o[2] * 255
      colour.data[i * 4 + 3] = 255
      heights[i] = o[3]
      rough[i] = clamp01(o[4]) * 255
    }
  }
  latticeCache.clear()

  // Normals from height (mm) over real pixel spacing (mm).
  const dx = (spec.w * 1000) / W
  const dy = (spec.h * 1000) / H
  const normal = new ImageData(W, H)
  const bake = (spec.bake ?? 0) * (tier === 'high' ? 0.4 : 1)
  // Soft key light from above and slightly right, for baked relief.
  const L = new THREE.Vector3(0.25, 0.75, 0.6).normalize()
  for (let r = 0; r < H; r += 1) {
    const up = spec.clampV ? Math.max(0, r - 1) : (r - 1 + H) % H
    const down = spec.clampV ? Math.min(H - 1, r + 1) : (r + 1) % H
    for (let c = 0; c < W; c += 1) {
      const left = (c - 1 + W) % W
      const right = (c + 1) % W
      const i = r * W + c
      const hx = (heights[r * W + right] - heights[r * W + left]) / (2 * dx)
      // Canvas rows run downward; v runs up.
      const hy = (heights[up * W + c] - heights[down * W + c]) / (2 * dy)
      const inv = 1 / Math.sqrt(hx * hx + hy * hy + 1)
      const nx = -hx * inv
      const ny = -hy * inv
      const nz = inv
      normal.data[i * 4] = (nx * 0.5 + 0.5) * 255
      normal.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255
      normal.data[i * 4 + 2] = (nz * 0.5 + 0.5) * 255
      normal.data[i * 4 + 3] = 255
      if (bake > 0) {
        const lit = 1 + bake * (nx * L.x + ny * L.y + nz * L.z - L.z)
        colour.data[i * 4] *= lit
        colour.data[i * 4 + 1] *= lit
        colour.data[i * 4 + 2] *= lit
      }
    }
  }

  const toTexture = (img: ImageData, srgb: boolean) => {
    const { el, g } = canvas()
    g?.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(el)
    prepare(t, spec, srgb)
    return t
  }

  const map = toTexture(colour, true)
  let normalMap: THREE.CanvasTexture | null = null
  let roughnessMap: THREE.CanvasTexture | null = null
  if (tier === 'high') {
    normalMap = toTexture(normal, false)
    const ri = new ImageData(W, H)
    for (let i = 0; i < W * H; i += 1) {
      ri.data[i * 4] = ri.data[i * 4 + 1] = ri.data[i * 4 + 2] = rough[i]
      ri.data[i * 4 + 3] = 255
    }
    roughnessMap = toTexture(ri, false)
  }
  return { map, normalMap, roughnessMap, roughness: spec.roughness, normalScale: spec.normal ?? 1 }
}

/** Cached per finish and tier; never dispose what this returns. */
export function getWallFinishTextures(key: WallFinishKey, tier: QualityTier): WallFinishTextures | null {
  const k = SPECS[key] ? key : 'paint'
  const id = `${k}:${tier}`
  const hit = cache.get(id)
  if (hit) return hit
  const made = build(k, tier)
  if (made) cache.set(id, made)
  return made
}

/**
 * Points a wall material at a finish. High tier: map + normalMap +
 * roughnessMap, always all three; low tier: map only. The program is
 * recompiled only when that set of maps changes (first use, tier switch).
 * Tintable finishes take `tint` as the material colour; the rest use white.
 */
export function applyWallFinish(
  material: THREE.MeshStandardMaterial,
  key: WallFinishKey,
  tint: string,
  tier: QualityTier,
) {
  const t = getWallFinishTextures(key, tier)
  const spec = SPECS[key] ?? SPECS.paint
  material.color.set(spec.info.tintable ? tint : '#ffffff')
  if (!t) return
  const before = `${!!material.map}${!!material.normalMap}${!!material.roughnessMap}${!!material.bumpMap}`
  material.map = t.map
  material.normalMap = t.normalMap
  material.normalScale.set(t.normalScale, t.normalScale)
  material.roughnessMap = t.roughnessMap
  material.bumpMap = null
  // With a roughness map the map carries absolute values.
  material.roughness = t.roughnessMap ? 1 : t.roughness
  material.metalness = 0
  const after = `${!!material.map}${!!material.normalMap}${!!material.roughnessMap}${!!material.bumpMap}`
  if (before !== after) material.needsUpdate = true
}

/** Recolours a material already carrying a finish (no texture work). */
export function tintWallFinish(material: THREE.MeshStandardMaterial, key: WallFinishKey, tint: string) {
  material.color.set(SPECS[key]?.info.tintable ? tint : '#ffffff')
}

/**
 * Builds finishes ahead of use, one per idle slot, so the first pick in a
 * menu does not hitch (high tier costs ~0.1–0.35 s per finish, once).
 */
export function prewarmWallFinishes(keys: WallFinishKey[], tier: QualityTier) {
  if (typeof window === 'undefined') return
  const queue = [...keys]
  const idle =
    (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback ??
    ((cb: () => void) => window.setTimeout(cb, 50))
  const step = () => {
    const key = queue.shift()
    if (!key) return
    getWallFinishTextures(key, tier)
    idle(step)
  }
  idle(step)
}

/** Frees every cached finish texture (e.g. leaving the editor). */
export function disposeWallFinishCache() {
  for (const t of cache.values()) {
    t.map.dispose()
    t.normalMap?.dispose()
    t.roughnessMap?.dispose()
  }
  cache.clear()
  latticeCache.clear()
  zelligeGlaze.clear()
  mosaicGlass.clear()
}
