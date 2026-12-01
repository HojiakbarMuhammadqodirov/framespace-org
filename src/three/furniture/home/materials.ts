import * as THREE from 'three'

import { disposeMaterialDeep } from '../../materials/maps'
import { getMetalScratchMap } from '../../materials/procedural'

/**
 * The shared material set for bathroom, kitchen and lighting pieces.
 *
 * One set per scene (and tier). Every piece paints itself from these, plus the
 * one `finish` material the caller owns. Glowing parts (bulbs, diffusers) are
 * cloned per piece from `bulb` / `opal` / `led` so each lamp dims on its own.
 */
export type HomeTier = 'high' | 'low'

export interface HomeMats {
  /** Glazed vitreous china: toilets, basins. */
  china: THREE.Material
  /** Sanitary acrylic: baths, bath panels. */
  acrylic: THREE.Material
  /** Stone-resin shower tray: satin, slightly textured. */
  resin: THREE.Material
  /** Polished chrome: taps, shower sets, flush buttons. */
  chrome: THREE.Material
  /** Brushed stainless: sinks, handles, appliance fronts. */
  steel: THREE.Material
  /** Satin black metal: spotlights, bars, cords' fittings. */
  black: THREE.Material
  /** Satin brass: canopies, globe collars. */
  brass: THREE.Material
  /** Clear 8 mm safety glass (faces) and its green-tinted edge. */
  glass: THREE.Material
  glassEdge: THREE.Material
  /** Satin / frosted glass. */
  frosted: THREE.Material
  /** Smoked tinted glass: washer porthole, oven door. */
  smoked: THREE.Material
  /** Black ceramic glass: induction hob, oven fascia, displays. */
  blackGlass: THREE.Material
  /** Gloss appliance enamel (white goods). */
  enamel: THREE.Material
  /** Light-grey ABS plastic: detergent drawer, seals' trims. */
  plastic: THREE.Material
  /** Dark plastic: kick grilles, feet, switch rockers. */
  plasticDark: THREE.Material
  /** Grey EPDM door gasket. */
  rubber: THREE.Material
  /** Still water in a WC pan. */
  water: THREE.Material
  /** Quartz worktop. */
  worktop: THREE.Material
  /** Painted boxing / wall panel around a concealed cistern. */
  wallPanel: THREE.Material
  /** Opal (milk) glass, unlit; cloned per lamp for the glow. */
  opal: THREE.Material
  /** Bulb glass, unlit; cloned per lamp for the glow. */
  bulb: THREE.Material
  /** LED strip / panel face, unlit; cloned per lamp for the glow. */
  led: THREE.Material
  /** White enamel inside a metal shade. */
  shadeInner: THREE.Material
  /** Black fabric flex. */
  cord: THREE.Material
  /** Screen-printed markings (hob zones). */
  print: THREE.Material
  /** Lit digits on displays. */
  display: THREE.Material
  /** A dark cavity: oven interior, overflow holes, drains. */
  cavity: THREE.Material
}

function physical(tier: HomeTier, p: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial {
  if (tier === 'high') return new THREE.MeshPhysicalMaterial(p)
  const { clearcoat: _c, clearcoatRoughness: _cr, sheen: _s, ...rest } = p
  void _c
  void _cr
  void _s
  return new THREE.MeshStandardMaterial(rest as THREE.MeshStandardMaterialParameters)
}

export function createHomeMats(tier: HomeTier): HomeMats {
  const steel = new THREE.MeshStandardMaterial({ color: '#c4c7c9', metalness: 0.7, roughness: 0.34, envMapIntensity: 1.4 })
  steel.roughnessMap = getMetalScratchMap(3, 3)

  const glass =
    tier === 'high'
      ? new THREE.MeshPhysicalMaterial({
          color: '#eef6f3',
          metalness: 0,
          roughness: 0.03,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          specularIntensity: 1,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshStandardMaterial({
          color: '#eef6f3',
          roughness: 0.05,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
          side: THREE.DoubleSide,
        })

  return {
    china: physical(tier, { color: '#f8f8f5', roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 }),
    acrylic: physical(tier, { color: '#f7f7f4', roughness: 0.2, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.07 }),
    resin: physical(tier, { color: '#f1f0ec', roughness: 0.55, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.4 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#eef0f2', metalness: 0.95, roughness: 0.1, envMapIntensity: 1.7 }),
    steel,
    black: new THREE.MeshStandardMaterial({ color: '#1d1d1f', metalness: 0.55, roughness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c9a66b', metalness: 1, roughness: 0.32 }),
    glass,
    glassEdge: new THREE.MeshStandardMaterial({
      color: '#7fb3a2',
      roughness: 0.1,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    frosted: new THREE.MeshStandardMaterial({
      color: '#f4f6f5',
      roughness: 0.6,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    smoked: physical(tier, {
      color: '#2a2e31',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    }),
    blackGlass: physical(tier, { color: '#0c0c0d', roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 }),
    enamel: physical(tier, { color: '#f4f4f2', roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    plastic: new THREE.MeshStandardMaterial({ color: '#dcdcda', roughness: 0.45 }),
    plasticDark: new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#56595c', roughness: 0.85 }),
    water: new THREE.MeshPhysicalMaterial({
      color: '#d6e6e8',
      roughness: 0.02,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    worktop: physical(tier, { color: '#e6e3dd', roughness: 0.32, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.2 }),
    wallPanel: new THREE.MeshStandardMaterial({ color: '#efebe4', roughness: 0.9 }),
    opal: new THREE.MeshStandardMaterial({
      color: '#f5f3ef',
      roughness: 0.35,
      emissive: new THREE.Color('#fff1dc'),
      emissiveIntensity: 0,
    }),
    bulb: new THREE.MeshStandardMaterial({
      color: '#fbf6ec',
      roughness: 0.15,
      emissive: new THREE.Color('#ffd7a3'),
      emissiveIntensity: 0,
    }),
    led: new THREE.MeshStandardMaterial({
      color: '#f6f6f3',
      roughness: 0.4,
      emissive: new THREE.Color('#fff4e4'),
      emissiveIntensity: 0,
    }),
    shadeInner: new THREE.MeshStandardMaterial({
      color: '#f4f2ee',
      roughness: 0.6,
      emissive: new THREE.Color('#ffe2b8'),
      emissiveIntensity: 0,
      side: THREE.DoubleSide,
    }),
    cord: new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.85 }),
    print: new THREE.MeshStandardMaterial({ color: '#77797c', roughness: 0.3 }),
    display: new THREE.MeshStandardMaterial({
      color: '#0d0f10',
      emissive: new THREE.Color('#bfe6ff'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
    cavity: new THREE.MeshStandardMaterial({ color: '#18191a', roughness: 0.8 }),
  }
}

export function disposeHomeMats(m: HomeMats): void {
  const seen = new Set<THREE.Material>()
  for (const mat of Object.values(m) as THREE.Material[]) {
    if (!mat || seen.has(mat)) continue
    seen.add(mat)
    disposeMaterialDeep(mat)
  }
}
