// Gemini does the seeing half: it takes one real photograph of the room plus
// the prompt Claude wrote for that exact camera position, and returns the same
// room restyled — same walls, same windows, same perspective, new everything
// else. For 3D builder scenes there is no photograph, so it generates from the
// scene description instead (text-to-image).
//
// Exports
//
//   renderAngle({ photo, prompt, angleId?, referenceImages? })      edit one room photo
//   renderSceneView({ prompt, angleId?, referenceImages? })         one 3D-builder view
//   renderAll({ jobs })        jobs: [{ angleId, angleLabel, prompt, photo, referenceImages? }]
//   renderSceneAll({ jobs })   jobs: [{ angleId, angleLabel, prompt, referenceImages? }]
//   renderFurnished({ photo, prompt, referenceImages, label? })     /api/furnish (server/furnish.js)
//
// `referenceImages` (optional everywhere, default none):
//
//   [{ data: '<base64, no data: prefix>', mediaType: 'image/webp', label: 'Bahor sofa, 181×82×71 cm' }]
//
// Product shots the image model must reproduce *exactly* — e.g. the catalog's
// `/public/products/<asset>.webp` (one piece on white). They are sent after the
// main photo, each preceded by a text part "Reference image N: <label>", so
// a prompt can refer to them by number ("place the sofa from reference image
// 1 against the left wall"). Gemini 3 Pro Image accepts up to 14 input
// images; more than MAX_REFERENCES are dropped. Read the file yourself:
//
//   const data = (await fs.readFile('public/products/sofa_02.webp')).toString('base64')
//   renderSceneView({ prompt, referenceImages: [{ data, mediaType: 'image/webp', label: 'Sofa' }] })

import { GoogleGenAI } from '@google/genai'
import { withRetry, withTimeout } from './lib/retry.js'

export const GEMINI_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3-pro-image-preview'
const MODEL = GEMINI_MODEL
const ATTEMPT_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 120_000)
const RETRIES = Number(process.env.GEMINI_MAX_RETRIES ?? 2)
/** Gemini 3 Pro Image takes up to 14 images in; one is the room photo. */
export const MAX_REFERENCES = 10

let client = null
function getClient() {
  if (!process.env.GEMINI_API_KEY) return null
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  return client
}

export function geminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY)
}

// Appended to every prompt Claude writes. These are the constraints that make
// the output read as "your room, redecorated" instead of "a room".
const GEOMETRY_GUARD = [
  'This is a photograph of a real room being redecorated.',
  'Keep the camera position, lens perspective, and framing exactly as they are.',
  'Keep the room geometry unchanged: wall positions, ceiling height, and the size and position of every window and door.',
  'Keep the direction and quality of the daylight consistent with the original photograph.',
  'Do not add windows, doors, or walls that are not in the photograph.',
  'Photorealistic interior photography, natural depth of field, no text, no watermark, no people.',
].join(' ')

const SCENE_GUARD = [
  'Render exactly the room described: its proportions, the openings on the wall ahead, and only the furniture listed, where it is listed.',
  'Photorealistic interior photography, 4:3 landscape, natural depth of field, no text, no watermark, no people.',
].join(' ')

function findImagePart(response) {
  const parts = response?.candidates?.[0]?.content?.parts || []
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data
    if (inline?.data) {
      return {
        data: inline.data,
        mediaType: inline.mimeType || inline.mime_type || 'image/png',
      }
    }
  }
  return null
}

async function generateOnce({ ai, parts, config, label }) {
  const response = await withRetry(
    () =>
      withTimeout(
        ai.models.generateContent({
          model: MODEL,
          contents: [{ role: 'user', parts }],
          ...(config ? { config } : {}),
        }),
        ATTEMPT_TIMEOUT_MS,
        label
      ),
    { retries: RETRIES, label }
  )
  return findImagePart(response)
}

async function generateImage(parts, label) {
  const ai = getClient()
  if (!ai) throw new Error('GEMINI_API_KEY is not set')

  let image = await generateOnce({ ai, parts, label })
  // Some image model versions only emit an image when the modality is asked
  // for explicitly. Retry once that way before giving up.
  if (!image) {
    image = await generateOnce({ ai, parts, label, config: { responseModalities: ['TEXT', 'IMAGE'] } })
  }
  if (!image) throw new Error('Gemini returned no image for this angle.')
  return image
}

// For /api/furnish: the user's photo stays the photo; only the listed
// products are added, and the light follows the settings the user chose.
const FURNISH_GUARD = [
  'The first image is a photograph of a real room. Edit THIS photograph; do not generate a new room.',
  'Keep the camera position, lens, perspective, framing and aspect ratio exactly as they are.',
  'Keep the architecture unchanged: walls, floor, ceiling, every window and door, radiators, sockets and built-ins stay exactly where and how they are.',
  'Each reference image shows one real product on a white background. Reproduce each referenced product exactly — its shape, proportions, materials, colour and details — never a look-alike, and never add furniture that is not referenced.',
  'Place every product at its true real-world size relative to the room (use the door height of about 2 m and the ceiling height as scale) and in correct perspective with the floor plane.',
  'Ground every piece physically: soft contact shadows where it meets the floor or wall, occlusion where it sits behind other objects, and reflections on glossy floors.',
  'Photorealistic interior photography, natural depth of field, no text, no watermark, no people.',
].join(' ')

/** Text + inline parts for the reference images, numbered from 1. */
function referenceParts(referenceImages) {
  const list = Array.isArray(referenceImages) ? referenceImages.filter((r) => r && r.data).slice(0, MAX_REFERENCES) : []
  const parts = []
  list.forEach((ref, i) => {
    parts.push({ text: `Reference image ${i + 1}: ${ref.label || 'product'}` })
    parts.push({ inlineData: { mimeType: ref.mediaType || 'image/png', data: ref.data } })
  })
  return parts
}

/**
 * Restyle one photograph. `referenceImages` (optional) are product shots the
 * edit must reproduce — see the top of this file.
 * @returns {Promise<{data:string, mediaType:string}>} base64 image
 */
export function renderAngle({ photo, prompt, angleId = 'angle', referenceImages }) {
  return generateImage(
    [
      { inlineData: { mimeType: photo.mediaType || 'image/jpeg', data: photo.data } },
      ...referenceParts(referenceImages),
      { text: `${prompt}\n\n${GEOMETRY_GUARD}` },
    ],
    `gemini:${angleId}`
  )
}

/**
 * Generate one view of a 3D builder scene from text (plus, optionally, the
 * product shots of the pieces placed in it).
 */
export function renderSceneView({ prompt, angleId = 'view', referenceImages }) {
  return generateImage(
    [...referenceParts(referenceImages), { text: `${prompt}\n\n${SCENE_GUARD}` }],
    `gemini-scene:${angleId}`
  )
}

/**
 * /api/furnish: put these exact products into the user's photo, lit the way
 * they asked. The prompt (server/furnish.js) refers to the products by their
 * reference-image number.
 */
export function renderFurnished({ photo, prompt, referenceImages, label = 'furnish' }) {
  return generateImage(
    [
      { text: 'Room photograph:' },
      { inlineData: { mimeType: photo.mediaType || 'image/jpeg', data: photo.data } },
      ...referenceParts(referenceImages),
      { text: `${prompt}\n\n${FURNISH_GUARD}` },
    ],
    `gemini:${label}`
  )
}

async function settleAll(jobs, run) {
  const settled = await Promise.allSettled(
    jobs.map(async (job) => {
      const image = await run(job)
      return {
        angleId: job.angleId,
        angleLabel: job.angleLabel,
        prompt: job.prompt,
        image: `data:${image.mediaType};base64,${image.data}`,
      }
    })
  )
  const renders = []
  const failures = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') renders.push(result.value)
    else {
      console.warn(`[gemini] ${jobs[i].angleId} failed:`, result.reason?.message || result.reason)
      failures.push({ angleId: jobs[i].angleId, error: publicMessage(result.reason) })
    }
  })
  return { renders, failures }
}

/** Provider errors can carry raw JSON payloads; keep what reaches users short. */
function publicMessage(err) {
  const status = Number(err?.status || 0)
  if (status === 429) return 'The image service is busy right now.'
  if (status === 504 || /timed out/i.test(err?.message || '')) return 'The image took too long to generate.'
  if (status >= 500) return 'The image service had a problem.'
  let msg = String(err?.message || err || 'Image generation failed.')
  try {
    msg = JSON.parse(msg)?.error?.message || msg
  } catch {
    // not a JSON payload
  }
  if (status === 401 || status === 403 || /api key/i.test(msg)) return 'The image service is not configured correctly.'
  return msg.length > 200 ? `${msg.slice(0, 197)}...` : msg
}

/**
 * Restyle every angle in parallel. A failure on one angle does not lose the
 * others; it is reported in `failures`.
 */
export function renderAll({ jobs }) {
  return settleAll(jobs, (job) =>
    renderAngle({ photo: job.photo, prompt: job.prompt, angleId: job.angleId, referenceImages: job.referenceImages })
  )
}

export function renderSceneAll({ jobs }) {
  return settleAll(jobs, (job) =>
    renderSceneView({ prompt: job.prompt, angleId: job.angleId, referenceImages: job.referenceImages })
  )
}

export { publicMessage as geminiPublicMessage }
