import { GlbModel } from '@/three/builder/GlbBody'

import { Stage, type Cell } from './Stage'

/**
 * Dev lineup: /dev/incoming-ph — Poly Haven models being vetted before they
 * are registered in assets.ts. Each row: id, natural size in metres as
 * authored (x, z, y), and the quarter-turns that bring its front to +Z.
 * GlbModel only applies yaw for registered ids, so the turn is applied here.
 */
const PIECES: [id: string, x: number, z: number, y: number, quarterTurns: number][] = [
  ['Sofa_01', 1.571, 0.658, 0.797, 0],
  ['CoffeeTable_01', 1.540, 0.973, 0.523, 0],
  ['ClassicConsole_01', 1.543, 0.589, 0.949, 0],
  ['GothicCabinet_01', 1.719, 1.015, 2.361, 0],
  ['GothicCommode_01', 1.201, 0.581, 1.212, 0],
  ['WoodenTable_01', 1.800, 0.657, 0.549, 0],
  ['WoodenTable_03', 1.327, 0.575, 0.830, 0],
  ['GreenChair_01', 0.673, 0.664, 1.059, 0],
  ['round_wooden_table_01', 1.050, 1.050, 0.754, 0],
  ['small_wooden_table_01', 0.916, 0.440, 0.533, 0],
  ['painted_wooden_cabinet_02', 0.778, 0.547, 2.003, 0],
  ['painted_wooden_sofa', 1.912, 0.614, 0.999, 0],
  ['painted_wooden_table', 1.876, 0.887, 0.748, 0],
  ['painted_wooden_bench', 0.839, 0.357, 0.640, 0],
  ['painted_wooden_chair_02', 0.512, 0.530, 1.011, 0],
  ['vintage_cabinet_01', 2.022, 0.670, 2.235, 0],
  ['vintage_wooden_drawer_01', 1.715, 0.909, 1.091, 0],
  ['chinese_armchair', 0.611, 0.568, 1.143, 0],
  ['chinese_sofa', 2.285, 0.969, 0.860, 0],
  ['chinese_cabinet', 0.909, 0.393, 2.068, 0],
  ['chinese_commode', 2.021, 0.526, 0.909, 0],
  ['chinese_console_table', 1.720, 0.339, 0.661, 0],
  ['chinese_tea_table', 0.841, 0.836, 0.499, 0],
  ['chinese_stool', 0.431, 0.365, 0.454, 0],
  ['chinese_screen_panels', 1.294, 0.377, 1.603, 0],
  ['gallinera_chair', 0.581, 0.604, 1.034, 0],
  ['gallinera_table', 0.830, 0.518, 0.488, 0],
  ['industrial_coffee_table', 0.778, 0.758, 0.638, 0],
  ['gothic_coffee_table', 1.443, 1.443, 0.559, 0],
  ['metal_office_desk', 2.000, 0.947, 0.787, 0],
  ['desk_lamp_arm_01', 0.202, 0.614, 0.893, 2],
  ['steel_frame_shelves_01', 1.097, 0.502, 2.141, 0],
  ['steel_frame_shelves_02', 0.593, 0.502, 2.142, 0],
  ['metal_stool_01', 0.352, 0.355, 0.883, 0],
  ['metal_stool_02', 0.448, 0.473, 0.458, 0],
  ['standing_picture_frame_01', 0.100, 0.201, 0.250, 3],
  ['standing_picture_frame_02', 0.102, 0.217, 0.266, 3],
  ['Chandelier_01', 0.746, 0.816, 0.798, 0],
  ['Chandelier_02', 0.679, 0.619, 0.848, 0],
  ['Chandelier_03', 0.780, 0.785, 1.041, 0],
  ['chinese_chandelier', 0.878, 0.879, 0.748, 0],
  ['lantern_chandelier_01', 0.579, 0.575, 0.878, 0],
  ['ceiling_fan', 1.463, 1.463, 0.516, 0],
  ['industrial_wall_sconce', 0.150, 0.252, 0.342, 0],
  ['industrial_wall_lamp', 0.273, 0.140, 0.430, 0],
  ['industrial_caged_sconce', 0.556, 0.327, 0.382, 0],
  ['caged_hanging_light', 1.162, 0.315, 0.750, 0],
  ['scandinavian_masonry_heater', 1.168, 1.335, 2.360, 0],
  ['fancy_picture_frame_01', 0.603, 0.020, 0.464, 0],
  ['fancy_picture_frame_02', 0.661, 0.089, 0.771, 0],
  ['hanging_picture_frame_01', 0.594, 0.016, 0.841, 0],
  ['hanging_picture_frame_02', 0.752, 0.033, 0.500, 0],
  ['hanging_picture_frame_03', 0.385, 0.032, 0.502, 0],
  ['wall_clock', 0.320, 0.047, 0.320, 0],
  ['book_encyclopedia_set_01', 0.551, 0.163, 0.237, 0],
  ['ceramic_vase_02', 0.218, 0.218, 0.309, 0],
  ['ceramic_vase_03', 0.112, 0.112, 0.414, 0],
  ['ceramic_vase_04', 0.181, 0.181, 0.342, 0],
  ['antique_ceramic_vase_01', 0.255, 0.255, 0.440, 0],
  ['brass_vase_01', 0.227, 0.227, 0.692, 0],
  ['brass_vase_02', 0.210, 0.210, 0.529, 0],
  ['brass_vase_03', 0.083, 0.083, 0.200, 0],
  ['brass_vase_04', 0.082, 0.061, 0.170, 0],
  ['mantel_clock_01', 0.342, 0.126, 0.160, 0],
  ['vintage_grandfather_clock_01', 0.626, 0.427, 2.191, 0],
  ['alarm_clock_01', 0.132, 0.067, 0.174, 0],
  ['wicker_basket_01', 0.383, 0.295, 0.117, 0],
  ['wicker_basket_02', 0.347, 0.254, 0.200, 0],
  ['marble_bust_01', 0.272, 0.300, 0.515, 0],
  ['horse_statue_01', 0.163, 0.108, 0.220, 0],
  ['carved_wooden_elephant', 0.109, 0.058, 0.096, 0],
]

const CELLS: Cell[] = PIECES.map(([id, x, z, y, q]) => {
  const odd = q % 2 === 1
  // Small decor is blown up for the preview only, so its face is readable.
  const k = Math.max(x, y, z) < 0.7 ? 0.9 / Math.max(x, y, z) : 1
  const real = `${Math.round((odd ? z : x) * 100)}×${Math.round((odd ? x : z) * 100)}×${Math.round(y * 100)} cm real`
  return {
    key: id,
    label: `${id}${q ? ` · yaw ${q}π/2` : ''}${k > 1 ? ` · ${real}, shown ×${k.toFixed(1)}` : ''}`,
    w: (odd ? z : x) * k,
    d: (odd ? x : z) * k,
    h: y * k,
    node: (
      <group rotation={[0, (q * Math.PI) / 2, 0]}>
        <GlbModel name={id} size={{ w: x * k, d: z * k, h: y * k }} tint={null} />
      </group>
    ),
  }
})

export default function IncomingPHLineup() {
  return <Stage title="IncomingPH" cells={CELLS} />
}
