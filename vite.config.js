import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Long-lived vendor code in its own chunks: an app deploy then re-downloads
 * only our code, and three.js stays out of every route that never renders a
 * canvas. Only node_modules is split here; route chunks are left to Rollup.
 */
const VENDOR_CHUNKS = [
  // zustand and use-sync-external-store ride with React: the entry needs them
  // (prefs store), and left alone Rollup folds them into vendor-three because
  // @react-three/fiber shares them — which made the entry import three.js.
  [
    'vendor-react',
    /[\\/]node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/,
  ],
  ['vendor-router', /[\\/]node_modules[\\/](react-router|react-router-dom)[\\/]/],
  ['vendor-motion', /[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils|motion)[\\/]/],
  ['vendor-i18n', /[\\/]node_modules[\\/](i18next|react-i18next)[\\/]/],
  ['vendor-three', /[\\/]node_modules[\\/](three|@react-three)[\\/]/],
]

function manualChunks(id) {
  // Vite's dynamic-import preload helper is shared by every lazy route; pin it
  // to a chunk the entry loads anyway, or it lands in whichever vendor chunk
  // Rollup meets first.
  if (id.includes('vite/preload-helper')) return 'vendor-react'
  if (!id.includes('node_modules')) return undefined
  for (const [name, test] of VENDOR_CHUNKS) {
    if (test.test(id)) return name
  }
  return undefined
}

// Both ports are overridable so two checkouts (or two people in one checkout)
// can run side by side: VITE_PORT moves the dev server, PORT moves the API —
// the same PORT the Express server itself reads, so the proxy always follows it.
const DEV_PORT = Number(process.env.VITE_PORT) || 5180
const API_PORT = Number(process.env.PORT) || 8787

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The shared server/client contract (angles.js). Imported, never copied —
      // see docs/API-INVENTORY.md §2.2.
      '@contract': fileURLToPath(new URL('./server', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: { manualChunks },
    },
  },
  server: {
    port: DEV_PORT,
    // Fail loudly if the port is taken instead of silently sharing it with
    // another project's dev server.
    strictPort: true,
    // Listen on all interfaces so you can open the app on your phone
    // over the same Wi-Fi (http://<your-laptop-ip>:5180).
    host: true,
    proxy: {
      '/api': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
      // Store uploads (product photos, logos, generated .glb models) — server/business.js.
      '/uploads': {
        target: `http://localhost:${API_PORT}`,
        changeOrigin: true,
      },
    },
  },
})
