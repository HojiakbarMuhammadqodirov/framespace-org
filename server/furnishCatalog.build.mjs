// Builds server/furnishCatalog.json from the typed frontend catalog.
//
//   node server/furnishCatalog.build.mjs
//
// The public catalog lives in src/features/catalog/data.ts (TypeScript, with
// names in src/i18n/sections/catalog.ts). The server cannot import TypeScript,
// so this script bundles both with esbuild (already installed with Vite) and
// writes the subset /api/furnish needs: ids, localised names, category,
// style, rooms, true dimensions, the UZS price, the store and the product
// shot. Prices the API returns come ONLY from this file, never from a client.
// Re-run it whenever data.ts changes.

import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-catalog-'))
const entry = path.join(tmp, 'entry.ts')
const out = path.join(tmp, 'entry.mjs')

await fs.writeFile(
  entry,
  `export { PRODUCTS } from ${JSON.stringify(path.join(root, 'src/features/catalog/data.ts'))}\n` +
    `export { default as COPY } from ${JSON.stringify(path.join(root, 'src/i18n/sections/catalog.ts'))}\n`
)

await build({
  entryPoints: [entry],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
  alias: { '@': path.join(root, 'src'), '@contract': path.join(root, 'server') },
  define: { 'import.meta.env.BASE_URL': '"/"' },
  // Type-only imports of React/three vanish; anything else stays external.
  external: ['react', 'react-dom', 'three', '@react-three/*', 'framer-motion'],
})

const { PRODUCTS, COPY } = await import(pathToFileURL(out).href)
const name = (lang, key) => COPY?.[lang]?.catalog?.products?.[key]?.name || key
const blurb = (key) => COPY?.en?.catalog?.products?.[key]?.blurb || ''
const color = (key) => COPY?.en?.catalog?.colors?.[key] || key
const material = (key) => COPY?.en?.catalog?.materials?.[key] || key

const products = PRODUCTS.filter((p) => p.imageUrl).map((p) => ({
  id: p.id,
  slug: p.slug,
  asset: p.model,
  names: { uz: name('uz', p.nameKey), ru: name('ru', p.nameKey), en: name('en', p.nameKey) },
  blurb: blurb(p.nameKey),
  color: color(p.colorKey),
  materials: (p.materialKeys || []).map(material),
  category: p.category,
  style: p.style,
  rooms: p.rooms,
  dimensions: p.dimensions,
  priceUzs: p.priceUzs,
  store: { id: p.vendorSlug, name: p.brand },
  imageUrl: p.imageUrl,
  modelUrl: p.modelUrl,
  inStock: p.inStock,
}))

const file = path.join(here, 'furnishCatalog.json')
await fs.writeFile(
  file,
  JSON.stringify({ generatedFrom: 'src/features/catalog/data.ts', count: products.length, products }, null, 1) + '\n'
)
await fs.rm(tmp, { recursive: true, force: true })
console.log(`wrote ${products.length} products to ${path.relative(root, file)}`)
