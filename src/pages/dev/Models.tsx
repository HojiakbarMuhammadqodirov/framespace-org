import { CATALOG } from '@/features/room-builder/catalog'
import { GlbModel } from '@/three/builder/GlbBody'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/models — every builder catalogue piece that loads a real
 * .glb, at its catalogue size, facing +Z. For checking scale and orientation.
 */
const CELLS: Cell[] = CATALOG.filter((e) => e.model).map((e) => ({
  key: e.id,
  label: `${e.id} · ${e.model}`,
  w: e.w,
  d: e.d,
  h: e.h,
  node: <GlbModel name={e.model!} size={{ w: e.w, d: e.d, h: e.h }} tint={null} />,
}))

export default function ModelsLineup() {
  return <Stage title="Models" cells={CELLS} />
}
