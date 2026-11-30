// Photo → 3D: one adapter per image-to-3D provider, chosen by
// IMAGE_TO_3D_PROVIDER (tripo | meshy | fal). Without a key for the chosen
// provider (or with none chosen) the pipeline runs in DEMO MODE: after a short
// simulated delay the job finishes with the closest existing
// `public/models/*.glb` for the product's category, flagged `demo: true`.
// Demo mode never calls the network.
//
// Adapter interface (every provider implements exactly this):
//
//   id: string
//   configured(): boolean
//   submit(images, ctx) → Promise<{ providerJobId: string, meta?: object }>
//       images: [{ buffer: Buffer, mediaType: string, file: string }] — the
//       product photos on disk, first one is the hero shot. `ctx` carries
//       `{ category, publicOrigin }`. `meta` is stored with the job and handed
//       back to poll (status URLs a provider returns at submit time, etc.).
//   poll(providerJobId, meta) → Promise<{ status: 'queued' | 'running' | 'done' | 'failed',
//                                        progress: number (0–100), glbUrl?: string, error?: string }>
//       `glbUrl` is an https URL (downloaded by business.js) or, in demo mode,
//       a site path under /models/.
//
// Provider docs (checked 2026-12):
//   Tripo  https://developers.tripo3d.ai/en/docs  — POST /v3/files (multipart
//          `file`) → data.file_token; POST /v3/generation/image-to-model
//          { input, model, texture, pbr } → data.task_id; GET /v3/tasks/:id →
//          data.status queued|running|success|failed|cancelled, data.progress,
//          data.output.model_url.
//   Meshy  https://docs.meshy.ai/en/api/image-to-3d — POST /openapi/v1/image-to-3d
//          { image_url (URL or data URI), should_texture, enable_pbr } → result;
//          GET /openapi/v1/image-to-3d/:id → status PENDING|IN_PROGRESS|SUCCEEDED|
//          FAILED|CANCELED, progress, model_urls.glb.
//   fal    https://fal.ai/docs/model-apis/model-endpoints/queue — POST
//          https://queue.fal.run/<model> (Authorization: Key …) → request_id,
//          status_url, response_url; status IN_QUEUE|IN_PROGRESS|COMPLETED;
//          result.model_mesh.url. Models: fal-ai/hunyuan3d/v2 (input_image_url),
//          fal-ai/trellis (image_url).

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

const env = (k) => String(process.env[k] || '').trim()
const PROVIDER_TIMEOUT_MS = Number(process.env.IMAGE_TO_3D_TIMEOUT_MS || 30_000)

async function http(url, init = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), PROVIDER_TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal })
    const text = await res.text()
    let body = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = { raw: text.slice(0, 300) }
    }
    if (!res.ok) {
      const err = new Error(`${new URL(url).host} answered ${res.status}: ${JSON.stringify(body).slice(0, 300)}`)
      err.status = res.status
      throw err
    }
    return body
  } finally {
    clearTimeout(timer)
  }
}

const dataUri = (img) => `data:${img.mediaType};base64,${img.buffer.toString('base64')}`
const clampPct = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)))

// ------------------------------------------------------------------ Tripo
const tripo = {
  id: 'tripo',
  configured: () => Boolean(env('TRIPO_API_KEY')),
  base: () => env('TRIPO_API_BASE') || 'https://openapi.tripo3d.ai/v3',
  headers: () => ({ Authorization: `Bearer ${env('TRIPO_API_KEY')}` }),
  async submit(images) {
    const hero = images[0]
    const form = new FormData()
    form.append('file', new Blob([hero.buffer], { type: hero.mediaType }), path.basename(hero.file))
    const up = await http(`${this.base()}/files`, { method: 'POST', headers: this.headers(), body: form })
    const token = up?.data?.file_token
    if (!token) throw new Error('Tripo upload returned no file_token')
    const created = await http(`${this.base()}/generation/image-to-model`, {
      method: 'POST',
      headers: { ...this.headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: token,
        model: env('TRIPO_MODEL') || 'v3.1-20260211',
        texture: true,
        pbr: true,
        texture_quality: 'standard',
      }),
    })
    const taskId = created?.data?.task_id
    if (!taskId) throw new Error('Tripo returned no task_id')
    return { providerJobId: String(taskId) }
  },
  async poll(taskId) {
    const body = await http(`${this.base()}/tasks/${encodeURIComponent(taskId)}`, { headers: this.headers() })
    const d = body?.data || {}
    const s = String(d.status || '').toLowerCase()
    if (s === 'success') {
      const glbUrl = d.output?.model_url || d.output?.pbr_model || d.output?.model
      return glbUrl ? { status: 'done', progress: 100, glbUrl } : { status: 'failed', progress: 100, error: 'no model in output' }
    }
    if (['failed', 'cancelled', 'banned', 'expired'].includes(s)) return { status: 'failed', progress: clampPct(d.progress), error: s }
    return { status: s === 'queued' ? 'queued' : 'running', progress: clampPct(d.progress) }
  },
}

// ------------------------------------------------------------------ Meshy
const meshy = {
  id: 'meshy',
  configured: () => Boolean(env('MESHY_API_KEY')),
  base: () => env('MESHY_API_BASE') || 'https://api.meshy.ai/openapi/v1',
  headers: () => ({ Authorization: `Bearer ${env('MESHY_API_KEY')}`, 'Content-Type': 'application/json' }),
  async submit(images) {
    const body = await http(`${this.base()}/image-to-3d`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ image_url: dataUri(images[0]), should_texture: true, enable_pbr: true }),
    })
    if (!body?.result) throw new Error('Meshy returned no task id')
    return { providerJobId: String(body.result) }
  },
  async poll(taskId) {
    const d = await http(`${this.base()}/image-to-3d/${encodeURIComponent(taskId)}`, { headers: this.headers() })
    const s = String(d?.status || '').toUpperCase()
    if (s === 'SUCCEEDED') {
      const glbUrl = d.model_urls?.glb
      return glbUrl ? { status: 'done', progress: 100, glbUrl } : { status: 'failed', progress: 100, error: 'no glb in model_urls' }
    }
    if (s === 'FAILED' || s === 'CANCELED') return { status: 'failed', progress: clampPct(d.progress), error: d.task_error?.message || s }
    return { status: s === 'PENDING' ? 'queued' : 'running', progress: clampPct(d.progress) }
  },
}

// -------------------------------------------------------------------- fal
const fal = {
  id: 'fal',
  configured: () => Boolean(env('FAL_KEY')),
  model: () => env('FAL_IMAGE_TO_3D_MODEL') || 'fal-ai/hunyuan3d/v2',
  headers: () => ({ Authorization: `Key ${env('FAL_KEY')}`, 'Content-Type': 'application/json' }),
  async submit(images) {
    const model = this.model()
    const imageKey = /trellis/i.test(model) ? 'image_url' : 'input_image_url'
    const input = { [imageKey]: dataUri(images[0]) }
    if (!/trellis/i.test(model)) input.textured_mesh = true
    const body = await http(`https://queue.fal.run/${model}`, { method: 'POST', headers: this.headers(), body: JSON.stringify(input) })
    if (!body?.request_id) throw new Error('fal returned no request_id')
    // Status/result URLs use owner/app only — keep the ones fal hands back.
    const appBase = `https://queue.fal.run/${model.split('/').slice(0, 2).join('/')}/requests/${body.request_id}`
    return {
      providerJobId: String(body.request_id),
      meta: { statusUrl: body.status_url || `${appBase}/status`, responseUrl: body.response_url || appBase },
    }
  },
  async poll(requestId, meta = {}) {
    const st = await http(meta.statusUrl, { headers: this.headers() })
    const s = String(st?.status || '').toUpperCase()
    if (s === 'COMPLETED') {
      if (st.error) return { status: 'failed', progress: 100, error: String(st.error) }
      const out = await http(meta.responseUrl, { headers: this.headers() })
      const glbUrl = out?.model_mesh?.url || out?.model_glb?.url
      return glbUrl ? { status: 'done', progress: 100, glbUrl } : { status: 'failed', progress: 100, error: 'no model_mesh in result' }
    }
    // fal reports no percentage: a queued job is 5%, a running one 50%.
    return { status: s === 'IN_QUEUE' ? 'queued' : 'running', progress: s === 'IN_QUEUE' ? 5 : 50 }
  },
}

// ------------------------------------------------------------------- demo
const DEMO_MS = Number(process.env.IMAGE_TO_3D_DEMO_MS || 8000)

/** Keywords in a public/models file name that fit each catalog category. */
const CATEGORY_WORDS = {
  seating: ['sofa', 'armchair', 'arm_chair', 'chair', 'lounge', 'ottoman', 'day_bed', 'stool', 'bench'],
  table: ['coffee_table', 'table'],
  storage: ['cabinet', 'shelves', 'shelf', 'drawer', 'nightstand', 'sideboard', 'wardrobe', 'dresser'],
  bed: ['bed'],
  lighting: ['lamp', 'light', 'chandelier'],
  rug: ['rug', 'carpet'],
  textiles: ['pillow', 'cushion', 'throw', 'curtain'],
  'wall-decor': ['mirror', 'frame', 'clock'],
  plants: ['plant', 'potted', 'pot'],
  'paint-and-finishes': ['vase'],
  other: ['vase', 'ottoman'],
}

function modelDirs() {
  return [path.join(here, '..', 'public', 'models'), path.join(here, '..', 'dist', 'models')]
}

/** The closest shipped .glb for a category, by file name. Re-read each time: the set changes. */
export function pickDemoModel(category) {
  for (const dir of modelDirs()) {
    let files = []
    try {
      files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.glb'))
    } catch {
      continue
    }
    if (!files.length) continue
    const words = CATEGORY_WORDS[category] || CATEGORY_WORDS.other
    for (const w of words) {
      const hit = files.filter((f) => f.toLowerCase().includes(w)).sort()[0]
      if (hit) return { file: path.join(dir, hit), url: `/models/${hit}` }
    }
    const any = files.sort()[0]
    return { file: path.join(dir, any), url: `/models/${any}` }
  }
  return null
}

const demo = {
  id: 'demo',
  configured: () => true,
  async submit(images, ctx = {}) {
    return { providerJobId: `demo_${crypto.randomBytes(6).toString('hex')}`, meta: { startedAt: Date.now(), category: ctx.category || 'other' } }
  },
  async poll(id, meta = {}) {
    const elapsed = Date.now() - Number(meta.startedAt || 0)
    if (elapsed < DEMO_MS) {
      // An ease-out curve, so it reads like a real job: quick start, slow finish.
      const x = Math.max(0, elapsed / DEMO_MS)
      return { status: elapsed < 600 ? 'queued' : 'running', progress: clampPct(100 * (1 - (1 - x) ** 2) * 0.97) }
    }
    const picked = pickDemoModel(meta.category)
    if (!picked) return { status: 'failed', progress: 100, error: 'no demo models in public/models' }
    return { status: 'done', progress: 100, glbUrl: picked.url, localFile: picked.file }
  },
}

export const imageTo3dProviders = { tripo, meshy, fal, demo }

/** The adapter in force: the configured provider, else demo. */
export function activeImageTo3d() {
  const wanted = env('IMAGE_TO_3D_PROVIDER').toLowerCase()
  const chosen = imageTo3dProviders[wanted]
  if (chosen && chosen.id !== 'demo' && chosen.configured()) return chosen
  if (wanted && wanted !== 'demo' && !chosen) console.warn(`[imageTo3d] unknown IMAGE_TO_3D_PROVIDER "${wanted}" — demo mode`)
  return demo
}
