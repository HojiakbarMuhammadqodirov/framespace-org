import { useEffect, useMemo } from 'react'

import { lacquer } from '@/three/furniture/materials'
import {
  HOME_CEILING,
  HOME_DEFAULTS,
  HomeBody,
  createHomeMats,
  disposeHomeMats,
  type HomeKind,
} from '@/three/furniture/home/models'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/items — every procedural bathroom / kitchen / lighting
 * piece at its default size. Extra params: ?lit=0..1 (lamp level),
 * ?finish=hex (sample finish), ?ceil=1 (draw a ceiling slab over lights),
 * ?tier=low.
 */
const CEILING_Y = 2.6

export default function ItemsLineup() {
  const q = new URLSearchParams(window.location.search)
  const lit = Number(q.get('lit') ?? 0.7)
  const tier = q.get('tier') === 'low' ? 'low' : 'high'
  const finishHex = `#${q.get('finish') ?? 'e9e3d8'}`
  const ceil = q.get('ceil') === '1'
  // ?under=1 turns ceiling pieces upside down so the downward camera sees their undersides.
  const under = q.get('under') === '1'
  // ?size=w,d,h overrides every cell's size (resize checks).
  const force = q.get('size')?.split(',').map(Number)

  const mats = useMemo(() => createHomeMats(tier), [tier])
  const finish = useMemo(() => lacquer(finishHex, tier), [finishHex, tier])
  useEffect(() => () => disposeHomeMats(mats), [mats])
  useEffect(() => () => finish.dispose(), [finish])

  const cells: Cell[] = []
  for (const kind of Object.keys(HOME_DEFAULTS) as HomeKind[]) {
    for (const [variant, base] of Object.entries(HOME_DEFAULTS[kind])) {
      const size = force && force.length === 3 ? { w: force[0], d: force[1], h: force[2] } : base
      const ceiling = HOME_CEILING[kind]
      cells.push({
        key: `${kind}-${variant}`,
        label: `${kind} · ${variant}`,
        w: size.w,
        d: size.d,
        h: ceiling ? CEILING_Y : size.h,
        y: ceiling ? (under ? 1.2 + size.h : CEILING_Y - size.h) : 0,
        node: (
          <group rotation={ceiling && under ? [Math.PI, 0, 0] : [0, 0, 0]}>
            <HomeBody kind={kind} variant={variant} size={size} finish={finish} mats={mats} lit={lit} tier={tier} />
            {ceiling && ceil && (
              <mesh position={[0, size.h + 0.02, 0]}>
                <boxGeometry args={[size.w + 0.6, 0.04, size.d + 0.6]} />
                <meshStandardMaterial color="#f4f1ec" roughness={0.95} />
              </mesh>
            )}
          </group>
        ),
      })
    }
  }
  return <Stage title="Items" cells={cells} />
}
