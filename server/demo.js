// Demo mode. With no API keys set, the whole app still works end to end — the
// capture flow, the style picker, the budget maths, the results screen and the
// 360° view all behave exactly as they will with real keys. Only the pixels
// are fake: renders come back as perspective SVG illustrations of a furnished
// room in the palette of the style you picked, and the brief is written in the
// user's language (uz / ru / en).

import { angleById, RENDERABLE_ANGLE_IDS } from './angles.js'
import { CATALOGUE_COPY, angleLabel, money, styleName, t } from './i18n.js'
import { paletteFor } from './palettes.js'
import { mix, renderRoomSvg, shade } from './roomSvg.js'

export { paletteFor }

// Priority order: the budget walk keeps whatever still fits.
const CATALOGUE = [
  { key: 'sofa', category: 'seating', low: 620, high: 1400, qty: 1 },
  { key: 'chair', category: 'seating', low: 240, high: 620, qty: 1 },
  { key: 'coffeeTable', category: 'table', low: 130, high: 380, qty: 1 },
  { key: 'shelf', category: 'storage', low: 180, high: 520, qty: 1 },
  { key: 'rug', category: 'rug', low: 190, high: 560, qty: 1 },
  { key: 'floorLamp', category: 'lighting', low: 90, high: 260, qty: 1 },
  { key: 'pendant', category: 'lighting', low: 110, high: 340, qty: 1 },
  { key: 'curtains', category: 'textiles', low: 80, high: 240, qty: 2 },
  { key: 'prints', category: 'wall-decor', low: 60, high: 200, qty: 3 },
  { key: 'plant', category: 'plants', low: 45, high: 130, qty: 2 },
  { key: 'paint', category: 'paint-and-finishes', low: 120, high: 300, qty: 1 },
]

// Catalogue prices are USD. Demo responses convert them into the requested
// currency at rough rates and round to steps people actually see on price tags,
// so a sofa in UZS reads as millions of soʻm, not "1 010".
const USD_RATES = { USD: 1, EUR: 0.92, GBP: 0.79, UZS: 12700, RUB: 92, KZT: 480, TRY: 34, AED: 3.67, CNY: 7.2, INR: 84, JPY: 150 }
const ROUND_STEP = { UZS: 10000, RUB: 100, KZT: 1000, JPY: 100, INR: 10, TRY: 10 }

export function convertUsd(amount, currency = 'USD') {
  const code = String(currency).toUpperCase()
  const rate = USD_RATES[code] ?? 1
  const step = ROUND_STEP[code] ?? 1
  return Math.max(step, Math.round((amount * rate) / step) * step)
}

function costed(limit, currency, locale) {
  const items = []
  const keys = new Set()
  let total = 0
  for (const item of CATALOGUE) {
    const low = convertUsd(item.low, currency)
    const high = convertUsd(item.high, currency)
    const average = convertUsd((item.low + item.high) / 2, currency)
    const line = average * item.qty
    if (limit && total + line > limit) continue
    const copy = CATALOGUE_COPY[item.key]
    items.push({
      name: copy.name[locale],
      category: item.category,
      description: copy.description[locale],
      typicalPriceLow: low,
      typicalPriceHigh: high,
      averagePrice: average,
      quantity: item.qty,
      placement: copy.placement[locale],
    })
    keys.add(item.key)
    total += line
  }
  return { items, total, keys }
}

// Which catalogue pieces made the cut, per brief — the renders draw only those.
const BRIEF_KEYS = new WeakMap()

export function demoBrief({ photos, style, budget, notes, locale = 'uz' }) {
  const T = t(locale)
  const L = T.photo
  const palette = paletteFor(style)
  const limit = budget?.limit || 0
  const currency = budget?.currency || 'USD'
  const { items, total, keys } = costed(limit, currency, locale)

  const renderable = photos.filter((p) => RENDERABLE_ANGLE_IDS.includes(p.angleId)).slice(0, 4)

  const brief = {
    demo: true,
    room: {
      estimatedWidthM: 3.8,
      estimatedDepthM: 4.4,
      estimatedHeightM: 2.6,
      existingFeatures: L.features,
      lightingNotes: L.lightingNotes,
      confidence: 'low',
    },
    design: {
      styleName: style,
      summary: L.summary(styleName(style, locale)),
      palette: palette.map((hex, i) => ({ name: T.paletteNames[i], hex, usage: T.paletteUsage[i] })),
      materials: T.materials,
      lighting: L.lighting,
    },
    furniture: items,
    budget: {
      currency,
      limit,
      estimatedTotal: total,
      withinBudget: !limit || total <= limit,
      notes: limit ? L.budgetWithin(money(total, currency, locale), money(limit, currency, locale)) : L.budgetNone,
    },
    renderPrompts: renderable.map((p) => {
      const angle = angleById(p.angleId)
      return {
        angleId: p.angleId,
        angleLabel: angleLabel(p.angleId, locale, angle?.label),
        prompt: `Restyle this ${angle ? angle.label.toLowerCase() : p.angleId} view in a ${style} scheme.${notes ? ` User note: ${notes}` : ''}`,
      }
    }),
    usage: { inputTokens: 0, outputTokens: 0 },
  }
  BRIEF_KEYS.set(brief, keys)
  return brief
}

// ------------------------------------------------------------------ renders
// The photo flow has no geometry, so the demo draws one plausible room that
// matches the brief: a window with a radiator on the front wall, the door in a
// corner of the back wall, and the costed furniture where its placement says.

function demoScene(brief, palette, keys) {
  const W = Number(brief.room?.estimatedWidthM) || 3.8
  const D = Number(brief.room?.estimatedDepthM) || 4.4
  const RH = Number(brief.room?.estimatedHeightM) || 2.6
  const [, floor, mid, , accent] = palette
  const has = (k) => keys.has(k)
  const items = []
  const put = (k, it) => has(k) && items.push({ id: `${k}${items.length}`, ...it })
  put('rug', { catalogId: 'rug', x: 1.5, z: D / 2, rotationDeg: 90, widthM: 2.6, depthM: 1.8, heightM: 0.02, color: mix(accent, mid, 0.45) })
  put('sofa', { catalogId: 'sofa3', x: 0.5, z: D / 2, rotationDeg: 90, widthM: 2.1, depthM: 0.9, heightM: 0.82, color: mix(accent, '#efe8de', 0.35) })
  put('coffeeTable', { catalogId: 'coffeeTable', x: 1.6, z: D / 2, rotationDeg: 90, widthM: 1.1, depthM: 0.6, heightM: 0.42, color: mix(floor, '#b98d5f', 0.5) })
  put('chair', { catalogId: 'armchair', x: W - 0.9, z: 1.25, rotationDeg: 300, widthM: 0.82, depthM: 0.86, heightM: 0.78, color: shade(mid, 1.15) })
  put('floorLamp', { catalogId: 'floorLamp', x: W - 0.35, z: 1.85, rotationDeg: 0, widthM: 0.44, depthM: 0.44, heightM: 1.7, color: '#efe6d8' })
  put('shelf', { catalogId: 'shelf', x: 1.95, z: D - 0.2, rotationDeg: 180, widthM: 1.2, depthM: 0.35, heightM: 1.85, color: mix(mid, floor, 0.3) })
  if (has('plant')) {
    items.push({ id: 'plant-a', catalogId: 'plant', x: 0.45, z: 0.45, widthM: 0.6, depthM: 0.6, heightM: 1.2, color: '#6e7f63' })
    items.push({ id: 'plant-b', catalogId: 'plant', x: W - 0.4, z: 0.4, widthM: 0.5, depthM: 0.5, heightM: 0.95, color: '#7d8c62' })
  }
  return {
    room: { widthM: W, depthM: D, heightM: RH, footprint: [[0, 0], [W, 0], [W, D], [0, D]] },
    walls: [
      {
        id: 'north',
        lengthM: W,
        openings: [
          { kind: 'window', offsetM: W / 2, widthM: 1.6, heightM: 1.5, sillM: 0.8 },
          { kind: 'radiator', offsetM: W / 2, widthM: 1.0, heightM: 0.55, sillM: 0.14 },
        ],
      },
      { id: 'east', lengthM: D, openings: [] },
      { id: 'south', lengthM: W, openings: [{ kind: 'door', offsetM: W - 0.75, widthM: 0.9, heightM: 2.05, sillM: 0 }] },
      { id: 'west', lengthM: D, openings: [] },
    ],
    items,
    lighting: 'afternoon',
  }
}

function viewFor(angleId, scene) {
  const { widthM: W, depthM: D } = scene.room
  switch (angleId) {
    case 'right':
      return { dir: [1, 0] }
    case 'back':
      return { dir: [0, 1] }
    case 'left':
      return { dir: [-1, 0] }
    case 'corner':
      return { pos: [W - 0.3, D - 0.3], dir: [-(W - 0.6), -(D - 0.6)] }
    case 'window':
      return { pos: [W / 2, D * 0.62], dir: [0, -1] }
    default:
      return { dir: [0, -1] }
  }
}

export function demoRenders({ brief, style }) {
  const palette = paletteFor(style)
  const keys = BRIEF_KEYS.get(brief) || new Set(CATALOGUE.map((c) => c.key))
  const scene = demoScene(brief, palette, keys)
  const options = { curtains: keys.has('curtains'), art: keys.has('prints'), pendant: keys.has('pendant') ? [scene.room.widthM / 2, scene.room.depthM / 2] : null }
  return {
    renders: brief.renderPrompts.map((rp) => ({
      angleId: rp.angleId,
      angleLabel: rp.angleLabel,
      prompt: rp.prompt,
      image: renderRoomSvg(scene, viewFor(rp.angleId, scene), palette, options),
    })),
    failures: [],
  }
}

// ------------------------------------------------------------- /api/furnish
// Without GEMINI_API_KEY the furnish flow still answers with the user's own
// photo: the chosen product shots are laid into it as an SVG composite — sized
// from their real dimensions and a rough floor perspective, blended with
// `multiply` so their white studio background drops out, grounded with a soft
// contact shadow — and the chosen light is laid over the whole frame as a
// tint. Nothing is rasterised on the server (no image library is installed);
// the browser draws the SVG. The response is flagged `demo: true`.

/** Pixel size of a JPEG / PNG / WebP / GIF from its header, or null. */
export function imageSize(buf) {
  if (!buf || buf.length < 30) return null
  // PNG
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  // GIF
  if (buf.toString('ascii', 0, 3) === 'GIF') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) }
  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16)
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }
    }
    if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 }
    return null
  }
  // JPEG: walk the markers to the first start-of-frame.
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1
        continue
      }
      const marker = buf[i + 1]
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
      }
      i += 2 + buf.readUInt16BE(i + 2)
    }
  }
  return null
}

const LIGHT_TINT = {
  morning: { color: '#cfe0ff', opacity: 0.14, dark: 0 },
  noon: { color: '#ffffff', opacity: 0, dark: 0 },
  golden: { color: '#ffb35c', opacity: 0.26, dark: 0.05 },
  evening: { color: '#3b4a8c', opacity: 0.3, dark: 0.25 },
  night: { color: '#141b3a', opacity: 0.45, dark: 0.45 },
}
const WEATHER_TINT = {
  clear: { color: '#ffffff', opacity: 0 },
  overcast: { color: '#9aa3ad', opacity: 0.18 },
  rain: { color: '#5e6f80', opacity: 0.24 },
  snow: { color: '#e8f1ff', opacity: 0.2 },
}
const MOOD_TINT = { warm: '#ffb070', neutral: '#ffffff', cool: '#9cc4ff' }

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])

/**
 * @param {object} input
 * @param {{data:string, mediaType:string, width:number, height:number}} input.photo
 * @param {Array<{data:string, mediaType:string, width:number, height:number, widthCm:number, anchorX:number, anchorY:number, glow?:boolean, hangs?:boolean}>} input.pieces
 * @param {{timeOfDay:string, weather:string, mood:string}} input.lighting
 * @param {string} input.label  corner tag, e.g. "Demo preview"
 * @returns {string} data:image/svg+xml;base64 URL
 */
export function demoFurnishComposite({ photo, pieces, lighting, label }) {
  const W = photo.width || 1280
  const H = photo.height || 960
  // Visible floor width (cm) at a given height in the frame: far = wide.
  const visibleCm = (y) => 440 - Math.max(0, Math.min(1, (y - 0.55) / 0.45)) * 190
  const parts = []
  parts.push(`<image href="data:${photo.mediaType};base64,${photo.data}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`)

  const light = LIGHT_TINT[lighting.timeOfDay] || LIGHT_TINT.noon
  const weather = WEATHER_TINT[lighting.weather] || WEATHER_TINT.clear
  const mood = MOOD_TINT[lighting.mood] || MOOD_TINT.neutral

  // Far pieces first, so nearer ones overlap them.
  const sorted = [...pieces].sort((a, b) => a.anchorY - b.anchorY)
  for (const p of sorted) {
    const y = Math.max(0.35, Math.min(0.97, p.anchorY))
    const x = Math.max(0.08, Math.min(0.92, p.anchorX))
    // Product shots fill ~88% of their frame.
    const w = Math.max(W * 0.06, Math.min(W * 0.62, ((p.widthCm / visibleCm(y)) * W) / 0.88))
    const h = w * ((p.height || 1) / (p.width || 1))
    const left = x * W - w / 2
    const bottom = p.hangs ? H * 0.42 : y * H + h * 0.05
    const top = bottom - h
    if (!p.hangs) {
      parts.push(
        `<ellipse cx="${(x * W).toFixed(1)}" cy="${(y * H).toFixed(1)}" rx="${(w * 0.42).toFixed(1)}" ry="${(w * 0.06).toFixed(1)}" fill="url(#fs-shadow)"/>`
      )
    }
    parts.push(
      `<image href="data:${p.mediaType};base64,${p.data}" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet" style="mix-blend-mode:multiply"/>`
    )
  }

  const overlay = []
  if (weather.opacity) overlay.push(`<rect width="${W}" height="${H}" fill="${weather.color}" opacity="${weather.opacity}" style="mix-blend-mode:multiply"/>`)
  if (light.opacity) overlay.push(`<rect width="${W}" height="${H}" fill="${light.color}" opacity="${light.opacity}" style="mix-blend-mode:${light.dark ? 'multiply' : 'soft-light'}"/>`)
  if (light.dark) overlay.push(`<rect width="${W}" height="${H}" fill="url(#fs-vignette)" opacity="${light.dark}"/>`)
  if (lighting.mood !== 'neutral') overlay.push(`<rect width="${W}" height="${H}" fill="${mood}" opacity="0.16" style="mix-blend-mode:soft-light"/>`)
  if (lighting.timeOfDay === 'evening' || lighting.timeOfDay === 'night') {
    // Lamps on: warm pools near the furniture.
    for (const p of sorted.slice(0, 3)) {
      overlay.push(
        `<circle cx="${(p.anchorX * W).toFixed(1)}" cy="${(Math.max(0.3, p.anchorY - 0.18) * H).toFixed(1)}" r="${(W * 0.22).toFixed(1)}" fill="url(#fs-glow)" style="mix-blend-mode:screen"/>`
      )
    }
  }

  const tag = label
    ? `<g transform="translate(${W - 24} ${H - 24})"><rect x="${-(label.length * 9 + 28)}" y="-34" width="${label.length * 9 + 28}" height="34" rx="17" fill="#000" opacity="0.55"/><text x="${-(label.length * 9 + 28) / 2}" y="-12" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="14" letter-spacing="1.5" fill="#fff">${esc(label)}</text></g>`
    : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><radialGradient id="fs-shadow"><stop offset="0" stop-color="#000" stop-opacity="0.42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient><radialGradient id="fs-vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient><radialGradient id="fs-glow"><stop offset="0" stop-color="#ffcf8a" stop-opacity="0.45"/><stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient></defs>${parts.join('')}${overlay.join('')}${tag}</svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}
