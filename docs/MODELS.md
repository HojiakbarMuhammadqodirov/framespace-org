# 3D models in the room builder

The builder is a hybrid: most furniture is built from code (`src/three/furniture`),
and a few hero pieces are real modelled `.glb` files, loaded only on capable
devices and only when that piece is placed. The code-built version of the same
piece is the loading state and the low-tier ("Simplified 3D") fallback.

## What is shipped

| File (`public/models/`) | Used by catalogue id | Source | Licence | Size |
| --- | --- | --- | --- | --- |
| `sofa-velvet.glb` | `sofa3` | *GlamVelvetSofa* — © 2021 Wayfair, LLC | CC BY 4.0 | 0.46 MB |
| `accent-chair.glb` | `armchair` | *SheenChair* — © 2020 Wayfair, LLC | CC0 1.0 | 0.58 MB |

Both come from the Khronos Group
[glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) repository.
The CC BY models require attribution wherever the site is published: keep
`public/models/CREDITS.txt` deployed, and link it from the legal/about page.
The files were modified: lights, animation and material variants removed,
meshes simplified, textures resized to 1024 px WebP, meshopt compression.

## Real furniture from Poly Haven (CC0)

34 pieces from [Poly Haven](https://polyhaven.com), all **CC0 1.0** (public
domain; no attribution required, credited anyway in `public/models/CREDITS.txt`).
The file name is the Poly Haven asset id: `https://polyhaven.com/a/<id>`.
They are registered in `src/three/furniture/assets.ts` (title, author,
measured dimensions, byte size, triangle count, yaw, code-built fallback) and
used by both the public catalog and the room builder.

Dimensions are the optimised file's bounding box in cm (W × D × H, front
facing +Z). Poly Haven authors at real scale in metres, so these are the
pieces' true sizes.

| File (`public/models/`) | Poly Haven title | Author | W × D × H cm | Tris | Size |
| --- | --- | --- | --- | --- | --- |
| `ArmChair_01.glb` | Arm Chair 01 | Kirill Sannikov | 85 × 77 × 106 | 5,616 | 0.41 MB |
| `bar_chair_round_01.glb` | Bar Chair Round 01 | Dairon Sanchez | 48 × 49 × 75 | 14,373 | 0.52 MB |
| `ceramic_vase_01.glb` | Ceramic Vase 01 | James Ray Cock | 20 × 20 × 40 | 9,784 | 0.10 MB |
| `ClassicNightstand_01.glb` | Classic Nightstand 01 | Kirill Sannikov | 57 × 42 × 70 | 1,993 | 0.15 MB |
| `coffee_table_round_01.glb` | Coffee Table Round 01 | Ulan Cabanilla | 130 × 130 × 49 | 3,732 | 0.18 MB |
| `dining_chair_02.glb` | Dining Chair 02 | James Ray Cock | 43 × 58 × 97 | 17,011 | 0.25 MB |
| `dining_table.glb` | Dining Table | Aron Łyczek | 226 × 139 × 88 | 1,038 | 0.35 MB |
| `drawer_cabinet.glb` | Drawer Cabinet | Ulan Cabanilla | 114 × 49 × 188 | 13,543 | 0.24 MB |
| `GothicBed_01.glb` | Gothic Bed 01 | Kirill Sannikov | 149 × 204 × 153 | 18,116 | 0.38 MB |
| `hanging_industrial_lamp.glb` | Hanging Industrial Lamp | Kuutti Siitonen | 55 × 55 × 136 | 9,312 | 0.48 MB |
| `industrial_pipe_lamp.glb` | Industrial Pipe Lamp | Mateusz Sadek | 18 × 26 × 36 | 7,297 | 0.33 MB |
| `mid_century_lounge_chair.glb` | Mid Century Lounge Chair | Kuutti Siitonen | 101 × 119 × 117 | 5,800 | 0.28 MB |
| `modern_arm_chair_01.glb` | Modern Arm Chair 01 | Vibrant Nordic | 82 × 99 × 102 | 7,029 | 0.30 MB |
| `modern_ceiling_lamp_01.glb` | Modern Ceiling Lamp 01 | James Ray Cock | 43 × 43 × 95 | 5,456 | 0.15 MB |
| `modern_coffee_table_01.glb` | Modern Coffee Table 01 | Amin | 120 × 60 × 39 | 3,832 | 0.16 MB |
| `modern_coffee_table_02.glb` | Modern Coffee Table 02 | Amin | 120 × 120 × 37 | 12,749 | 0.46 MB |
| `modern_wooden_cabinet.glb` | Modern Wooden Cabinet | Patrik Pangerl | 244 × 52 × 68 | 19,869 | 0.41 MB |
| `ornate_mirror_01.glb` | Ornate Mirror 01 | James Ray Cock | 49 × 3 × 74 | 10,621 | 0.20 MB |
| `Ottoman_01.glb` | Ottoman 01 | Caspian Fortune | 88 × 62 × 62 | 4,010 | 0.30 MB |
| `painted_wooden_chair_01.glb` | Painted Wooden Chair 01 | Kuutti Siitonen | 43 × 54 × 96 | 672 | 0.19 MB |
| `painted_wooden_nightstand.glb` | Painted Wooden Nightstand | Kirill Sannikov | 50 × 51 × 62 | 468 | 0.26 MB |
| `potted_plant_01.glb` | Potted Plant 01 | Rico Cilliers | 59 × 63 × 134 | 52,866 | 0.94 MB |
| `potted_plant_02.glb` | Potted Plant 02 | Rico Cilliers | 70 × 66 × 84 | 22,133 | 0.55 MB |
| `potted_plant_04.glb` | Potted Plant 04 | James Ray Cock | 17 × 18 × 27 | 8,697 | 0.38 MB |
| `round_wooden_table_02.glb` | Round Wooden Table 02 | Ulan Cabanilla | 80 × 80 × 75 | 3,662 | 0.22 MB |
| `side_table_01.glb` | Side Table 01 | James Ray Cock | 55 × 45 × 55 | 2,542 | 0.18 MB |
| `side_table_tall_01.glb` | Side Table Tall 01 | James Ray Cock | 38 × 38 × 76 | 5,538 | 0.16 MB |
| `sofa_02.glb` | Sofa 02 | Kirill Sannikov | 181 × 82 × 71 | 2,690 | 0.16 MB |
| `sofa_03.glb` | Sofa 03 | Fran Calvente | 273 × 92 × 112 | 7,749 | 0.28 MB |
| `steel_frame_shelves_03.glb` | Steel Frame Shelves 03 | Ulan Cabanilla | 235 × 72 × 231 | 6,367 | 0.38 MB |
| `throw_pillows_01.glb` | Throw Pillows 01 | Serhii Khromov | 94 × 45 × 45 | 6,356 | 0.84 MB |
| `vintage_day_bed.glb` | Vintage Day Bed | Aron Łyczek | 197 × 86 × 113 | 2,577 | 0.44 MB |
| `wooden_display_shelves_01.glb` | Wooden Display Shelves 01 | James Ray Cock | 108 × 37 × 156 | 2,854 | 0.16 MB |
| `wooden_table_02.glb` | Wooden Table 02 | Serhii Khromov | 113 × 71 × 80 | 196 | 0.20 MB |

`modern_coffee_table_01` and `wooden_display_shelves_01` are authored sideways;
`yaw: Math.PI / 2` in the registry turns them to face +Z (the builder's
`GlbBody` reads it via `yawFor`). Total: ~13 MB of models.

### Where each piece is used

- **Public catalog** (`src/features/catalog/data.ts`): one product per model.
  `product.model` is the asset id; `real(assetId, …)` fills in `modelUrl`,
  `imageUrl`, `asset` (credit + licence), `modelBytes` and `dimensions` from
  the registry, so the page and the 3D view can never disagree.
- **Room builder** (`src/features/room-builder/catalog.ts`, the "real" block):
  27 placeable entries with `model: '<id>'`, `tintable: false`, `w/d/h` = the
  measured dimensions in metres. Not in the builder (they cannot stand on the
  floor or are too small): the two pendants, the pipe table lamp, the
  succulent, the vase, the throw pillows and the wall mirror.
- **ProductViewer** (`src/three/ProductViewer.tsx`): any product whose `model`
  is a registry id loads `/models/<id>.glb` (meshopt, no CDN decoder), framed
  by its measured box. The code-built `fallback` is stretched to that box and
  shown while loading / if the file fails. The detail stage lights it with the
  studio HDRI below plus `ContactShadows`; cards use the baked Lightformer rig.

### Product images — the AI reference

`public/products/<id>.webp`: 800 px wide (height ≤ 800), the whole object
centred on pure white with padding. Made from Poly Haven's own CC0 thumbnail
render (`https://cdn.polyhaven.com/asset_img/thumbs/<id>.png?width=1000&height=1000`),
trimmed, padded and flattened (alpha removed, so every image model reads it).
These are the reference images to send to the image model so it places THIS
piece into the user's photo:

- catalog: `product.imageUrl` (site-relative), or
  `referenceImageFor(product, origin)` for an absolute URL a server can fetch;
  pair it with `product.dimensions` (cm) and `product.asset.title`;
- builder: `referenceImageFor(entry)` in `room-builder/catalog.ts` (null for
  code-built pieces), with the entry's `w/d/h` (m).

### HDRIs — `public/hdri/` (Poly Haven, CC0, 1k `.hdr`, ~1.5 MB each)

| File | Key in `HDRI` (`assets.ts`) | Intended use |
| --- | --- | --- |
| `photo_studio_loft_hall.hdr` | `day` | Bright sunny daylight interior (default daytime) |
| `lythwood_room.hdr` | `overcast` | Overcast window light, soft, low contrast |
| `kiara_interior.hdr` | `sunset` | Golden hour / sunset, warm low sun through windows |
| `fireplace.hdr` | `night` | Night, warm interior lamps and fire |
| `studio_small_08.hdr` | `studio` | Neutral softbox studio — ProductViewer detail stage |

Use `hdriUrl('day' | 'overcast' | 'sunset' | 'night' | 'studio')` with drei's
`<Environment files={…} />`.

## Adding a model

1. Get a `.glb` with a licence that allows commercial use (CC0 from Poly Haven
   is the easiest). Never take models or photos from a store's website.
   For Poly Haven: `GET https://api.polyhaven.com/files/<id>` → download
   `gltf["1k"].gltf.url` and every file in its `include` map, keeping the
   relative paths; the product shot is the thumbnail URL above. Front of the piece should face +Z; if it does not, add a
   quarter-turn for it in `YAW` in `src/three/builder/GlbBody.tsx`.
2. Optimise it — target under ~1.5 MB:
   ```bash
   npx @gltf-transform/cli optimize in.gltf public/models/<name>.glb \
     --texture-compress webp --texture-size 1024 --compress meshopt
   # dense foliage: add --simplify-ratio 0.3 --simplify-error 0.004
   ```
   Use **meshopt**, not Draco: the meshopt decoder is bundled, Draco's would be
   fetched from a third-party CDN at runtime.
3. For a Poly Haven model, add it to `REAL_MODELS` in
   `src/three/furniture/assets.ts` (measure the box after optimising, e.g.
   with `gltf-transform inspect`), then add a `real('<id>', {…})` row to
   `PRODUCTS` and its name/blurb in `src/i18n/sections/catalog.ts`.
4. Point a builder catalogue entry at it in `src/features/room-builder/catalog.ts`:
   `model: '<name>'`, and set the entry's `w` / `d` / `h` to the real piece's
   dimensions in metres — the model is scaled to fit them.
5. If the upholstery should follow the Finish swatches, add a regex matching
   that material's name to `TINTABLE` in `GlbBody.tsx`; otherwise set
   `tintable: false` on the entry so the inspector hides the swatches.
6. Add its row to the table above and to `public/models/CREDITS.txt`.

Still code-built and without a CC0 match: rugs, curtains, wardrobe, floor lamp.

## A store-uploaded or image-to-3D model

Store uploads plug into the same `Product` shape; nothing in the viewers
changes:

1. The store uploads photos (and optionally a `.glb`). Photos go to an
   image-to-3D API; its result, or the uploaded `.glb`, is run through the
   same `gltf-transform optimize … --compress meshopt --texture-compress webp
   --texture-size 1024` step server-side, then normalised: metres, Y up,
   front +Z, origin on the floor. The bounding box is measured and compared to
   the store's stated W × D × H — a store-entered size wins and the model is
   scaled to it.
2. The row is published with `model: <asset id>`, `modelUrl` (its storage
   URL), `imageUrl` (the store's best packshot on white — the Gemini
   reference), `dimensions` from step 1, `modelStatus` going
   `processing → ready`, and `asset: { provider: 'vendor-upload' |
   'image-to-3d', id, title, author: <store>, licence: 'vendor-owned',
   sourceUrl: null }`.
3. Client side, register the id in the model registry from the API
   response (same fields as `RealModelSpec`, with the URL instead of the
   `/models/` convention) and `ProductViewer` / the builder load it exactly
   like the Poly Haven pieces.

## Second batch (December 2026)

### More Poly Haven (CC0)
46 more Poly Haven assets are registered in `assets.ts` (second-batch block):
period and modern furniture, chandeliers, a ceiling fan, wall sconces,
framed pictures and a wall clock. Several were rescaled to real seat/top
heights or had doors closed and vertex colours stripped — see the per-model
notes kept with the batch. Credits are in `public/models/CREDITS.txt`.

### Sketchfab via Objaverse 1.0 (CC BY 4.0)
47 `ob_*.glb` models (bathroom, radiators, towel rails, lighting, kitchen,
wardrobes, beds, sofas, media units, desk) come from Sketchfab, found through
the Objaverse 1.0 index on Hugging Face. Only CC BY 4.0 / CC0 objects were
taken; every one is CC BY, so **keep `public/models/CREDITS.txt` deployed** —
it carries title, author, Sketchfab URL and the list of changes. Units are
metres and the front is baked to +Z (`yaw` 0). Registry entries carry
`licence` and `sourceUrl`, and `realModelCredit()` prints the right line.
Two models used the legacy spec-gloss extension and were converted with
`gltf-transform metalrough`. Models showing a brand logo were not taken.

### Procedural pieces
- Bathroom / kitchen / ceiling lights: `src/three/furniture/home/` (catalogue
  `kind: 'home'`). Their card pictures `public/products/home-<id>.webp` are
  renders of the procedural model: `/dev/builtin?packshot=1&only=<id>`,
  screenshotted, trimmed and padded on white at 800 px.
- Wall fixtures (windows, doors, openings, radiators, sockets, switches,
  sconces, mirrors, TV): `src/three/builder/fixtures/`. A fixture variant
  may name a `.glb` (`model`, `depth` in `room-builder/fixtures.ts`), drawn on
  capable devices with the procedural unit as fallback.
- Wall finishes (paint, wallpapers, tile, brick, concrete, wood):
  `src/three/materials/wallFinishes.ts`, canvas-generated, metre UVs.

### Dev lineups (dev server only)
`/dev/models`, `/dev/builtin`, `/dev/items`, `/dev/fixtures`, `/dev/finishes`,
`/dev/incoming-ph`, `/dev/incoming-obj` — `?only=a,b&view=front|top|iso&cols=N&wall=1`.
