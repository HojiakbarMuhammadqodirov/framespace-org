import * as THREE from 'three'

import { metal, wood, fabric, type Tier } from '../../furniture/materials'
import { disposeMaterialDeep } from '../../materials/maps'

/**
 * Materials for the architectural fixtures (windows, doors, radiators,
 * faceplates, wall lights, mirrors, TVs). One set per scene; every model
 * paints itself from it, so a room with twenty sockets compiles each shader
 * once.
 *
 * Wood finishes come in two grain directions: `finish` runs the figure along
 * X (rails, heads, sills), `finishV` along Y (stiles, jambs, leaves).
 */

export type FixtureFinish = 'white' | 'oak' | 'walnut' | 'black' | 'anthracite' | 'steel' | 'brass' | 'chrome'

export const FIXTURE_FINISHES: FixtureFinish[] = ['white', 'oak', 'walnut', 'black', 'anthracite', 'steel', 'brass', 'chrome']

export type PlateFinish = 'white' | 'black' | 'steel' | 'brass'
export type HandleFinish = 'steel' | 'black' | 'brass' | 'chrome'

export interface FixtureMats {
  /** Frame / leaf / body by finish, grain along X. */
  finish: Record<FixtureFinish, THREE.Material>
  /** Same finishes, grain along Y (identical object for non-wood finishes). */
  finishV: Record<FixtureFinish, THREE.Material>
  /** Door and window hardware. */
  handle: Record<HandleFinish, THREE.Material>
  /** Switch / socket faceplates. */
  plate: Record<PlateFinish, THREE.Material>
  /** Plastered window reveal. Callers may recolour it to match the wall. */
  reveal: THREE.Material
  /** Window board for metal / dark frames: pale reconstituted stone. */
  board: THREE.Material
  /** Pressed aluminium: outside sills, door thresholds. */
  alu: THREE.Material
  /** EPDM gaskets and seals. */
  seal: THREE.Material
  /** Shadowy cavities: pin holes, slots, convector fins, keyholes. */
  dark: THREE.Material
  /** Clear float glass for glazed door lites (not the window sky glass). */
  clearGlass: THREE.Material
  mirror: THREE.Material
  /** Polished chrome for valves, pipes, towel rails. */
  chrome: THREE.Material
  /** Satin white plastic: TRV heads, air-con, thermostat. */
  plastic: THREE.Material
  /** Opal glass globe; models clone it per lamp to drive the glow. */
  opal: THREE.Material
  /** Lamp-shade linen; cloned per lamp. */
  shade: THREE.Material
  /** Lamp bulb; cloned per lamp. */
  bulb: THREE.Material
  /** Black powder-coated steel: barn-door track. */
  iron: THREE.Material
  screen: THREE.Material
  tvBody: THREE.Material
  /** Little lit displays. */
  thermoDisplay: THREE.Material
  acDisplay: THREE.Material
}

function rotateGrain(mat: THREE.Material): THREE.Material {
  const m = mat as THREE.MeshStandardMaterial
  for (const tex of [m.map, m.roughnessMap]) {
    if (!tex) continue
    tex.center.set(0.5, 0.5)
    tex.rotation = Math.PI / 2
  }
  return mat
}

function std(color: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function polished(color: string, roughness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 })
}

/** A small LCD readout drawn once into a canvas. */
function displayTexture(text: string, sub: string, fg: string, bg: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 72
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = fg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 38px system-ui, sans-serif'
  ctx.fillText(text, 64, 32)
  ctx.font = '500 13px system-ui, sans-serif'
  ctx.globalAlpha = 0.7
  ctx.fillText(sub, 64, 60)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function createFixtureMats(tier: Tier): FixtureMats {
  const white = tier === 'high'
    ? new THREE.MeshPhysicalMaterial({ color: '#f3f1ec', roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.4 })
    : std('#f3f1ec', 0.45)
  const black = std('#1d1e20', 0.55, 0.15)
  const anthracite = std('#3a3f44', 0.5, 0.2)
  const steel = metal('#c3c5c7')
  const brass = metal('#c19c5c')
  const chrome = polished('#f2f4f6', 0.12)

  const finish: Record<FixtureFinish, THREE.Material> = {
    white,
    oak: wood('#c79f71', tier),
    walnut: wood('#5f402c', tier),
    black,
    anthracite,
    steel,
    brass,
    chrome,
  }
  const finishV: Record<FixtureFinish, THREE.Material> = {
    ...finish,
    oak: rotateGrain(wood('#c79f71', tier)),
    walnut: rotateGrain(wood('#5f402c', tier)),
  }

  const handleSteel = metal('#cfd1d3')
  const handleBlack = std('#18191b', 0.45, 0.4)
  const handleBrass = metal('#c9a25e')

  const plateWhite = tier === 'high'
    ? new THREE.MeshPhysicalMaterial({ color: '#f6f5f1', roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.25 })
    : std('#f6f5f1', 0.35)

  const clearGlass = new THREE.MeshPhysicalMaterial({
    color: '#dce8e6',
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.4,
  })

  const opal = std('#f7f4ee', 0.3)
  opal.emissive = new THREE.Color('#ffe3bd')
  opal.emissiveIntensity = 0

  const shade = fabric('#efe8dc', tier, 3) as THREE.MeshStandardMaterial
  shade.side = THREE.DoubleSide
  shade.emissive = new THREE.Color('#ffd7a3')
  shade.emissiveIntensity = 0

  const bulb = std('#f4efe6', 0.2)
  bulb.emissive = new THREE.Color('#fff1d6')
  bulb.emissiveIntensity = 0

  const thermoDisplay = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  thermoDisplay.map = displayTexture('21.5°', 'HEAT  AUTO', '#f2f6f8', '#15191c')
  const acDisplay = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  acDisplay.map = displayTexture('24', '', '#d9f1ff', '#0d0f11')

  const screen = tier === 'high'
    ? new THREE.MeshPhysicalMaterial({ color: '#050607', roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 })
    : std('#060708', 0.15, 0.2)

  return {
    finish,
    finishV,
    handle: { steel: handleSteel, black: handleBlack, brass: handleBrass, chrome },
    plate: { white: plateWhite, black: std('#1c1c1e', 0.4, 0.05), steel: metal('#bfc2c4'), brass: metal('#c39f62') },
    reveal: std('#f1ece4', 0.95),
    board: std('#ebe8e2', 0.38),
    alu: std('#a9adb1', 0.42, 0.75),
    seal: std('#141516', 0.85),
    dark: std('#0c0c0d', 0.9),
    clearGlass,
    mirror: new THREE.MeshStandardMaterial({ color: '#e6ecec', roughness: 0.03, metalness: 0.88 }),
    chrome,
    plastic: std('#f5f4f0', 0.35),
    opal,
    shade,
    bulb,
    iron: std('#1a1b1c', 0.6, 0.5),
    screen,
    tvBody: std('#232427', 0.4, 0.6),
    thermoDisplay,
    acDisplay,
  }
}

export function disposeFixtureMats(m: FixtureMats) {
  const seen = new Set<THREE.Material>()
  const visit = (mat: THREE.Material) => {
    if (seen.has(mat)) return
    seen.add(mat)
    disposeMaterialDeep(mat)
  }
  for (const value of Object.values(m)) {
    if (value instanceof THREE.Material) visit(value)
    else Object.values(value as Record<string, THREE.Material>).forEach(visit)
  }
}

/** Faceplate family for a frame finish. */
export function plateFor(f: FixtureFinish): PlateFinish {
  if (f === 'black' || f === 'anthracite') return 'black'
  if (f === 'steel' || f === 'chrome') return 'steel'
  if (f === 'brass') return 'brass'
  return 'white'
}

/** Hardware family for a frame finish. */
export function handleFor(f: FixtureFinish): HandleFinish {
  if (f === 'black' || f === 'anthracite') return 'black'
  if (f === 'brass') return 'brass'
  if (f === 'chrome') return 'chrome'
  return 'steel'
}
