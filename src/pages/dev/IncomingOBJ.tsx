import { Stage, type Cell } from './Stage'
import { GlbModel } from '@/three/builder/GlbBody'

/**
 * Dev lineup for the open-licence (Objaverse / Sketchfab, CC0 and CC-BY 4.0)
 * bathroom, heating, lighting and furniture models: public/models/ob_*.glb.
 * Each file is already in metres with its front facing +Z (yaw baked in), so
 * a cell is the model at its true size. `yaw` is for checking alternatives.
 * Wall-mounted pieces are lifted by `y` to their usual mounting height.
 */
interface Piece {
  key: string
  label: string
  /** True size in metres (W × D × H), front facing +Z. */
  w: number
  d: number
  h: number
  y?: number
  yaw?: number
}

const PIECES: Piece[] = [
  { key: 'ob_toilet_close_coupled', label: "Close-coupled toilet", w: 0.406, d: 0.66, h: 0.679 },
  { key: 'ob_toilet_classic', label: "Classic two-piece toilet", w: 0.436, d: 0.765, h: 0.78 },
  { key: 'ob_toilet_wall_hung', label: "Wall-hung toilet", w: 0.375, d: 0.528, h: 0.379, y: 0.04 },
  { key: 'ob_basin_pedestal', label: "Pedestal washbasin", w: 0.656, d: 0.566, h: 0.85 },
  { key: 'ob_basin_wall', label: "Wall basin, semi-pedestal", w: 0.6, d: 0.449, h: 0.445, y: 0.42 },
  { key: 'ob_vanity_oak', label: "Vanity unit, oak", w: 0.649, d: 0.635, h: 0.85 },
  { key: 'ob_vanity_marble', label: "Vanity, marble top", w: 0.82, d: 0.512, h: 0.92 },
  { key: 'ob_vanity_shaker', label: "Shaker vanity, white", w: 0.647, d: 0.419, h: 1.008 },
  { key: 'ob_bathtub_clawfoot', label: "Clawfoot bath", w: 1.748, d: 0.776, h: 0.779 },
  { key: 'ob_bathtub_freestanding', label: "Freestanding bath", w: 1.7, d: 0.8, h: 0.57 },
  { key: 'ob_bathtub_builtin', label: "Built-in bath", w: 1.65, d: 0.825, h: 0.55 },
  { key: 'ob_shower_cabin', label: "Shower cabin", w: 1.239, d: 0.996, h: 2.15 },
  { key: 'ob_shower_enclosure', label: "Glass shower enclosure", w: 0.988, d: 1.061, h: 2 },
  { key: 'ob_shower_tray', label: "Shower tray 90", w: 0.9, d: 0.9, h: 0.045 },
  { key: 'ob_radiator_panel', label: "Steel panel radiator", w: 0.913, d: 0.076, h: 0.6, y: 0.12 },
  { key: 'ob_radiator_aluminium', label: "Aluminium sectional radiator", w: 0.64, d: 0.147, h: 0.58, y: 0.12 },
  { key: 'ob_radiator_column', label: "Steel column radiator", w: 0.893, d: 0.074, h: 0.6, y: 0.12 },
  { key: 'ob_radiator_cast_iron', label: "Cast-iron column radiator (Terma)", w: 0.769, d: 0.228, h: 0.721 },
  { key: 'ob_radiator_cast_iron_vintage', label: "Vintage cast-iron radiator", w: 0.946, d: 0.192, h: 0.91 },
  { key: 'ob_radiator_designer', label: "Designer radiator (Terma Nemo)", w: 0.919, d: 0.103, h: 0.607, y: 0.15 },
  { key: 'ob_towel_rail_chrome', label: "Heated towel rail (Terma Dexter)", w: 0.603, d: 0.111, h: 1.276, y: 0.15 },
  { key: 'ob_towel_rail_bronze', label: "Heated towel rail (Terma Bone)", w: 0.647, d: 0.084, h: 1.356, y: 0.15 },
  { key: 'ob_aircon_split', label: "Split AC indoor unit", w: 0.92, d: 0.261, h: 0.345, y: 2 },
  { key: 'ob_aircon_split_classic', label: "Split AC indoor unit, classic", w: 0.9, d: 0.229, h: 0.333, y: 2 },
  { key: 'ob_pendant_dome', label: "Pendant, black dome", w: 0.515, d: 0.515, h: 0.939, y: 1.6 },
  { key: 'ob_pendant_rings', label: "Ring chandelier", w: 0.8, d: 0.8, h: 0.583, y: 1.8 },
  { key: 'ob_pendant_triple', label: "Triple pendant cluster", w: 0.378, d: 0.376, h: 1, y: 1.4 },
  { key: 'ob_ceiling_flush', label: "Flush ceiling light", w: 0.45, d: 0.45, h: 0.065, y: 2.3 },
  { key: 'ob_ceiling_globes', label: "Semi-flush globe ceiling light", w: 0.474, d: 0.491, h: 0.191, y: 2.2 },
  { key: 'ob_sconce_industrial', label: "Industrial wall sconce", w: 0.256, d: 0.394, h: 0.3, y: 1.6 },
  { key: 'ob_sconce_classic_double', label: "Classic double wall light", w: 0.42, d: 0.216, h: 0.274, y: 1.6 },
  { key: 'ob_sconce_globe', label: "Brass globe sconce", w: 0.118, d: 0.209, h: 0.45, y: 1.5 },
  { key: 'ob_floor_lamp_tripod_spot', label: "Tripod spot floor lamp", w: 0.667, d: 0.733, h: 1.6 },
  { key: 'ob_floor_lamp_tripod_wood', label: "Wooden tripod floor lamp", w: 0.725, d: 0.548, h: 1.5 },
  { key: 'ob_floor_lamp_drum', label: "Drum-shade tripod floor lamp", w: 0.56, d: 0.56, h: 1.55 },
  { key: 'ob_table_lamp_ceramic', label: "Ceramic table lamp", w: 0.298, d: 0.298, h: 0.5 },
  { key: 'ob_table_lamp_drum', label: "Drum-shade table lamp", w: 0.362, d: 0.359, h: 0.5 },
  { key: 'ob_fridge_french_door', label: "French-door fridge-freezer", w: 0.96, d: 0.621, h: 1.818 },
  { key: 'ob_cooker_gas', label: "Freestanding gas cooker", w: 0.489, d: 0.572, h: 0.85 },
  { key: 'ob_kitchen_sink_granite', label: "Granite inset sink with drainer", w: 0.78, d: 0.5, h: 0.588, y: 0.3 },
  { key: 'ob_kitchen_sink_belfast', label: "Ceramic kitchen sink with tap", w: 0.542, d: 0.488, h: 0.536, y: 0.3 },
  { key: 'ob_kitchen_sink_concrete', label: "Concrete sink with drainer", w: 1, d: 0.603, h: 0.63, y: 0.3 },
  { key: 'ob_bed_double_striped', label: "Double bed, striped throw", w: 2.115, d: 2.138, h: 0.82 },
  { key: 'ob_bed_double_linen', label: "Double bed, white linen", w: 2.157, d: 2.499, h: 0.898 },
  { key: 'ob_bed_single', label: "Single bed", w: 0.94, d: 2, h: 0.447 },
  { key: 'ob_wardrobe_dark', label: "Wardrobe, dark wenge", w: 1.341, d: 0.791, h: 1.964 },
  { key: 'ob_wardrobe_oak_white', label: "Wardrobe, grey oak and white", w: 1.253, d: 0.97, h: 2 },
  { key: 'ob_sofa_3seat_grey', label: "3-seat sofa, grey", w: 2, d: 0.839, h: 0.659 },
  { key: 'ob_sofa_2seat_charcoal', label: "2-seat sofa, charcoal", w: 1.684, d: 0.821, h: 0.8 },
  { key: 'ob_sofa_midcentury', label: "Mid-century sofa", w: 2, d: 0.924, h: 0.854 },
  { key: 'ob_tv_65', label: "65-inch flat TV", w: 1.45, d: 0.224, h: 0.874, y: 0.55 },
  { key: 'ob_tv_stand_oak_legs', label: "TV stand, oak on legs", w: 1.8, d: 0.4, h: 0.535 },
  { key: 'ob_tv_stand_white_oak', label: "TV stand, white and oak", w: 2.1, d: 0.433, h: 0.435 },
  { key: 'ob_sideboard_walnut', label: "Sideboard, walnut", w: 1.547, d: 0.4, h: 0.5 },
  { key: 'ob_desk_walnut', label: "Desk, walnut", w: 1.825, d: 0.804, h: 0.731 },
  { key: 'ob_washer', label: "Washing machine, front-loader", w: 0.587, d: 0.551, h: 0.85 },
  { key: 'ob_washer_compact', label: "Washing machine, simple", w: 0.61, d: 0.641, h: 0.85 },
]

const CELLS: Cell[] = PIECES.map((p) => ({
  key: p.key,
  label: p.label,
  w: p.w,
  d: p.d,
  h: p.h,
  y: p.y,
  node: (
    <group rotation={[0, p.yaw ?? 0, 0]}>
      <GlbModel name={p.key} size={{ w: p.w, d: p.d, h: p.h }} tint={null} />
    </group>
  ),
}))

export default function IncomingOBJLineup() {
  return <Stage title="IncomingOBJ" cells={CELLS} />
}
