#!/usr/bin/env node
/**
 * Records the three "How it works" loops on the landing page from the REAL app
 * and encodes them into public/videos/:
 *
 *   step-1-upload.mp4  / .webp   one room photo → style, budget, light
 *   step-2-furnish.mp4 / .webp   generating → before/after slider → products + prices
 *   step-3-explore.mp4 / .webp   3D builder: orbit, morning → night, rain
 *
 * NO MONEY IS SPENT. The script starts its own API server and Vite dev server
 * with every provider key blanked (ANTHROPIC_API_KEY, GEMINI_API_KEY,
 * TRIPO_API_KEY, MESHY_API_KEY, FAL_KEY) and DOTENV_CONFIG_PATH=/dev/null, so
 * `.env` is never read. It refuses to record unless GET /api/health reports
 * demoMode: true with no provider configured. Renders are therefore the honest
 * demo composite (tagged "Demo preview" in the image itself). Data goes to a
 * throwaway DATA_DIR in the OS temp folder.
 *
 * Requirements (none are project dependencies — keep them out of package.json):
 *   - playwright (+ `npx playwright install chromium`)
 *   - ffmpeg with libx264 + libwebp (the `ffmpeg-static` npm package works)
 *   Install both in any scratch folder and point TOOLS_DIR at it:
 *     mkdir /tmp/rec && cd /tmp/rec && npm i playwright ffmpeg-static && npx playwright install chromium
 *
 * Usage (from the repo root):
 *   TOOLS_DIR=/tmp/rec node scripts/record-videos.mjs                 # all three, English
 *   TOOLS_DIR=/tmp/rec node scripts/record-videos.mjs --lang=ru       # Russian UI
 *   TOOLS_DIR=/tmp/rec node scripts/record-videos.mjs --lang=uz --out=public/videos/uz
 *   TOOLS_DIR=/tmp/rec node scripts/record-videos.mjs --only=3        # just the builder clip
 *
 * Options / env:
 *   --lang=en|ru|uz     UI language (?lang=). Default en. Controls are found by
 *                       structure, not text, so any language records the same way.
 *                       Write each language to its own --out folder; the landing
 *                       only reads public/videos/ today (one set for all languages).
 *   --out=DIR           output folder (default public/videos)
 *   --only=1,2,3        which clips
 *   --keep              keep raw frames + cut points (printed path) for inspection
 *   --reencode=DIR      re-encode from a --keep run's folder, no recording
 *   --crf=N             x264 quality (default 26)
 *   PHOTO=path.jpg      the room photo to upload (default: downloads the
 *                       Unsplash photo credited in public/videos/CREDITS.txt)
 *   FFMPEG=path         ffmpeg binary (default: ffmpeg-static in TOOLS_DIR, then PATH)
 *   PORT / VITE_PORT    ports for the servers it starts (default 8818 / 5198)
 *
 * Capture: Chrome DevTools screencast (JPEG q92, device pixels) of a 4:5
 * "phone" viewport — 432×540 @2x for steps 1–2, 520×650 @1.66x for step 3 so
 * the 3D viewport and the time slider fit on one screen — assembled at 30 fps
 * and closed into a seamless loop with a 0.5 s crossfade from the end back to
 * the start. Taps and drags are drawn as a translucent touch dot (like iOS
 * "Show touches"); nothing else is added to the page.
 *
 * Two things are staged, both disclosed:
 *   - POST /api/furnish is held for ~2.2 s before it goes to the server, so the
 *     real "Generating" screen is readable (a live render takes 30–60 s; the
 *     demo answers in ~0.3 s).
 *   - The builder clip starts from the app's own furnished sample room
 *     (src/features/room-builder/sample.ts) loaded through the dev-only
 *     window.__fsBuilder hook, at 07:30 with a 30 M budget — instead of
 *     dragging seven pieces in on camera.
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=')
    return [k, v ?? true]
  })
)
const LANG = String(args.lang || 'en')
const OUT = path.resolve(ROOT, String(args.out || 'public/videos'))
const ONLY = new Set(String(args.only || '1,2,3').split(',').map(Number))
const PORT = Number(process.env.PORT_REC || process.env.PORT || 8818)
const VITE_PORT = Number(process.env.VITE_PORT || 5198)
const BASE = `http://localhost:${VITE_PORT}`
const TOOLS_DIR = process.env.TOOLS_DIR ? path.resolve(process.env.TOOLS_DIR) : ROOT
const toolsRequire = createRequire(path.join(TOOLS_DIR, 'noop.js'))
const { chromium } = toolsRequire('playwright')
const FFMPEG =
  process.env.FFMPEG ||
  (() => {
    try {
      return toolsRequire('ffmpeg-static')
    } catch {
      return 'ffmpeg'
    }
  })()

const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-rec-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log('[rec]', ...a)

/* ------------------------------------------------------------ labels (i18n) */

// Controls are found by structure (order inside their group), never by their
// visible text, so the same script records every language.

/* ----------------------------------------------------------------- servers */

const children = []
function start(cmd, argv, env, name) {
  const child = spawn(cmd, argv, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const file = fs.createWriteStream(path.join(WORK, `${name}.log`))
  child.stdout.pipe(file)
  child.stderr.pipe(file)
  children.push(child)
  child.on('exit', (code, signal) => {
    if (stopping) return
    console.error(`[rec] ${name} stopped unexpectedly (${signal || code}); logs in ${WORK}`)
    process.exit(1)
  })
  return child
}
let stopping = false
function stopAll() {
  stopping = true
  for (const c of children) if (c.exitCode === null) c.kill('SIGTERM')
}
process.on('exit', stopAll)
process.on('SIGINT', () => process.exit(130))

async function startServers() {
  const env = {
    ...process.env,
    // Never let a real key through: blank every provider and skip .env entirely.
    DOTENV_CONFIG_PATH: '/dev/null',
    ANTHROPIC_API_KEY: '',
    GEMINI_API_KEY: '',
    TRIPO_API_KEY: '',
    MESHY_API_KEY: '',
    FAL_KEY: '',
    IMAGE_TO_3D_PROVIDER: '',
    PAYMENT_PROVIDER: '',
    NODE_ENV: 'development',
    DATA_DIR: path.join(WORK, 'data'),
    PORT: String(PORT),
    VITE_PORT: String(VITE_PORT),
  }
  start(process.execPath, ['server/index.js'], env, 'server')
  start(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(VITE_PORT), '--strictPort'], env, 'vite')
  for (let i = 0; i < 60; i++) {
    await sleep(500)
    try {
      const health = await (await fetch(`${BASE}/api/health`)).json()
      if (health.demoMode !== true || health.providers?.claude || health.providers?.gemini) {
        throw new Error(`refusing to record: server is not in demo mode ${JSON.stringify(health)}`)
      }
      log('servers up, demoMode', health.demoMode)
      return
    } catch (e) {
      if (String(e.message).startsWith('refusing')) throw e
    }
  }
  throw new Error(`servers did not start; logs in ${WORK}`)
}

/* ------------------------------------------------------------ room photo */

async function roomPhoto() {
  if (process.env.PHOTO) return path.resolve(process.env.PHOTO)
  // Lisa Anna, Unsplash License — https://unsplash.com/photos/7ebJDMqjElU
  const url = 'https://images.unsplash.com/photo-1733839205511-a8a1c3fdcfc7?fm=jpg&q=85&w=1600&fit=crop'
  const file = path.join(WORK, 'room.jpg')
  fs.writeFileSync(file, Buffer.from(await (await fetch(url)).arrayBuffer()))
  return file
}

/* ---------------------------------------------------------------- browser */

// A touch dot while the "finger" is down, and a soft ripple on release.
const TOUCH_SCRIPT = `
(() => {
  const css = '::-webkit-scrollbar{display:none!important}html{scrollbar-width:none!important}' +
    '.__touch{position:fixed;z-index:2147483647;pointer-events:none;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;' +
    'background:rgba(30,22,18,.28);box-shadow:0 0 0 2px rgba(255,255,255,.85),0 2px 10px rgba(0,0,0,.25);' +
    'transform:scale(.6);opacity:0;transition:transform .14s ease-out,opacity .14s ease-out}' +
    '.__touch.on{transform:scale(1);opacity:1}.__touch.off{transform:scale(1.5);opacity:0;transition:transform .35s ease-out,opacity .35s ease-out}'
  const add = () => {
    const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s)
    // One dot, reused: shown on press, follows the drag, ripples out on release.
    const dot = document.createElement('div'); dot.className = '__touch'; document.documentElement.appendChild(dot)
    let down = false
    const place = (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px' }
    const press = (e) => { down = true; place(e); dot.className = '__touch on' }
    const release = () => { if (!down) return; down = false; dot.className = '__touch off' }
    // Playwright's mouse always emits these, whatever the page does with pointer capture.
    addEventListener('pointerdown', press, true)
    addEventListener('pointermove', (e) => { if (down) place(e) }, true)
    addEventListener('mousedown', press, true)
    addEventListener('mousemove', (e) => { if (down) place(e) }, true)
    addEventListener('mouseup', release, true)
    addEventListener('pointerup', release, true)
    addEventListener('pointercancel', release, true)
  }
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add)
})()
`

// One browser per clip: the screencast captures the window, so the window
// must be exactly the phone viewport.
async function launch({ width, height }) {
  return chromium.launch({
    channel: 'chromium',
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${width},${height}`],
  })
}

async function newContext(browser, { width, height }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 864 / width,
    baseURL: BASE,
    locale: LANG === 'en' ? 'en-US' : LANG,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    hasTouch: false,
  })
  await ctx.addInitScript(TOUCH_SCRIPT)
  const email = `recording-${Date.now()}@example.com`
  const res = await ctx.request.post('/api/auth/signup', {
    data: { email, password: 'Recording-2026!', name: 'Dilnoza' },
  })
  if (!res.ok()) throw new Error(`signup failed ${res.status()}`)
  return ctx
}

/** CDP screencast → JPEGs on disk with their real timestamps. */
async function startCapture(ctx, page, name) {
  const dir = path.join(WORK, name)
  fs.mkdirSync(dir, { recursive: true })
  const frames = []
  const cdp = await ctx.newCDPSession(page)
  const { width } = page.viewportSize()
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    if (Math.round(metadata.deviceWidth) !== width) {
      cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      return
    }
    const file = path.join(dir, `${String(frames.length).padStart(6, '0')}.jpg`)
    fs.writeFileSync(file, Buffer.from(data, 'base64'))
    frames.push({ t: metadata.timestamp, file })
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 864, maxHeight: 1080, everyNthFrame: 1 })
  // Screencast timestamps are wall-clock seconds; marks use the same clock.
  return {
    dir,
    frames,
    mark: () => Date.now() / 1000,
    stop: async () => {
      await cdp.send('Page.stopScreencast').catch(() => {})
      await sleep(200)
    },
  }
}

/* ---------------------------------------------------- human-paced input */

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const pos = { x: 0, y: 0 }

async function moveTo(page, x, y, ms = 450) {
  // Time-based, so a busy GPU drops intermediate points instead of slowing the gesture.
  const from = { ...pos }
  const t0 = Date.now()
  for (;;) {
    const raw = Math.min(1, (Date.now() - t0) / ms)
    const k = easeInOut(raw)
    await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k)
    if (raw >= 1) break
    await sleep(12)
  }
  pos.x = x
  pos.y = y
}

async function center(locator) {
  await locator.waitFor({ state: 'visible' })
  const b = await locator.boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b }
}

/** Brings an element on screen (below the fixed header) if it is not. */
async function ensureVisible(page, locator) {
  await locator.waitFor({ state: 'visible' })
  const b = await locator.boundingBox()
  const h = page.viewportSize().height
  if (b.y < 84 || b.y + b.height > h - 4) {
    const y = await page.evaluate(() => window.scrollY)
    await scrollToY(page, y + b.y + b.height / 2 - (h + 70) / 2, 700)
    await sleep(200)
  }
}

async function tap(page, locator, { before = 120, after = 500 } = {}) {
  await ensureVisible(page, locator)
  const c = await center(locator)
  await moveTo(page, c.x, c.y, 320)
  await sleep(before)
  await page.mouse.down()
  await sleep(110)
  await page.mouse.up()
  await sleep(after)
}

async function drag(page, from, to, ms, { hold = 150 } = {}) {
  await moveTo(page, from.x, from.y, 300)
  await page.mouse.down()
  await sleep(hold)
  await moveTo(page, to.x, to.y, ms)
  await sleep(hold)
  await page.mouse.up()
}

/** Smooth, eased page scroll to an absolute Y. */
async function scrollToY(page, y, ms = 900) {
  await page.evaluate(
    ([target, dur]) =>
      new Promise((done) => {
        const from = window.scrollY
        const max = document.documentElement.scrollHeight - innerHeight
        const to = Math.max(0, Math.min(max, target))
        const t0 = performance.now()
        const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
        const step = (now) => {
          const k = Math.min(1, (now - t0) / dur)
          window.scrollTo(0, from + (to - from) * ease(k))
          if (k < 1) requestAnimationFrame(step)
          else done()
        }
        requestAnimationFrame(step)
      }),
    [y, ms]
  )
}

/** Scroll so the element's top sits at `at` px from the viewport top. */
async function scrollEl(page, locator, at, ms) {
  await locator.waitFor({ state: 'attached' })
  const top = await locator.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
  await scrollToY(page, top - at, ms)
}

/* ------------------------------------------------------------- encoding */

/** Container duration in seconds, read from ffmpeg's own banner. */
function duration(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-nostdin', '-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('exit', () => {
      const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(err)
      m ? resolve(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) : reject(new Error(`no duration for ${file}`))
    })
  })
}

function ff(argv) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...argv], { stdio: ['ignore', 'inherit', 'inherit'] })
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))))
  })
}

/**
 * Frames between two marks → a seamless 30 fps H.264 loop: the last
 * `fade` seconds crossfade into the first `fade`, so the loop point is a
 * dissolve, not a jump. Output length is (end - start - fade).
 */
async function encode(cap, { start, end, out, posterAt, fade = 0.5 }) {
  const frames = cap.frames
  fs.writeFileSync(path.join(cap.dir, `${path.basename(out, '.mp4')}.json`), JSON.stringify({ start, end, posterAt, fade, frames }))
  const list = []
  for (let i = 0; i < frames.length; i++) {
    const a = Math.max(frames[i].t, start)
    const b = Math.min(i + 1 < frames.length ? frames[i + 1].t : end, end)
    if (b > a) list.push({ file: frames[i].file, d: b - a })
  }
  if (!list.length) throw new Error(`no frames for ${out}`)
  const concat = path.join(cap.dir, 'list.txt')
  fs.writeFileSync(
    concat,
    'ffconcat version 1.0\n' +
      list.map((f) => `file '${f.file}'\nduration ${f.d.toFixed(4)}`).join('\n') +
      `\nfile '${list[list.length - 1].file}'\n`
  )
  // Pass 1: the cut, at a constant 30 fps, near-lossless.
  const linear = path.join(cap.dir, `${path.basename(out, '.mp4')}-linear.mp4`)
  await ff([
    '-f', 'concat', '-safe', '0', '-i', concat,
    '-vf', 'fps=30,scale=864:1080:flags=lanczos,setsar=1,format=yuv420p',
    '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', linear,
  ])
  // Close the loop: the last `fade` s dissolve into the first `fade` s, so the
  // loop point is a dissolve, not a jump. Done in short separate steps — a
  // single xfade graph over the whole clip stalls in ffmpeg 6.
  const D = await duration(linear)
  const seam = path.join(cap.dir, 'seam.mp4')
  await ff([
    '-ss', (D - fade).toFixed(3), '-i', linear, '-t', String(fade), '-i', linear,
    '-filter_complex', `[0:v]setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=${fade}:offset=0[v]`,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', seam,
  ])
  await ff([
    '-ss', String(fade), '-t', (D - 2 * fade).toFixed(3), '-i', linear, '-i', seam,
    '-filter_complex', '[0:v]setpts=PTS-STARTPTS[a];[1:v]setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0,fps=30,format=yuv420p[v]',
    '-map', '[v]', '-an',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', String(args.crf || 26),
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out,
  ])
  // Poster: the source JPEG nearest the chosen moment, straight to WebP.
  const at = start + posterAt
  const frame = frames.reduce((best, f) => (f.t <= at && f.t > best.t ? f : best), frames[0])
  await ff(['-i', frame.file, '-vf', 'scale=864:1080:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', out.replace(/\.mp4$/, '.webp')])
  log('wrote', path.relative(ROOT, out), `${(fs.statSync(out).size / 1e6).toFixed(2)} MB`, `${(D - fade).toFixed(1)} s`)
}

/* ---------------------------------------------------------------- clips */

const q = `lang=${LANG}&tier=high`

async function recordUploadAndFurnish(photo) {
  const browser = await launch({ width: 432, height: 540 })
  const ctx = await newContext(browser, { width: 432, height: 540 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => log('pageerror', e.message))
  // Hold the request a moment so the real waiting screen can be read.
  await page.route('**/api/furnish', async (route) => {
    if (route.request().method() === 'POST') await sleep(2200)
    await route.continue()
  })
  await page.goto(`/app/capture?${q}`)
  const pickers = page.locator('.fs-fur__pickers button')
  await pickers.nth(1).waitFor()
  // Warm the dev server's transform cache for the result route, so the clip
  // does not show a blank chunk-loading frame a production build never would.
  await page.evaluate(() => import('/src/pages/app/Result.tsx').catch(() => {}))
  await sleep(1800)
  pos.x = 300
  pos.y = 300
  await page.mouse.move(pos.x, pos.y)

  const cap = await startCapture(ctx, page, 'furnish')
  await sleep(300)
  const s1 = cap.mark()
  await sleep(900)
  // 01 — photo
  await scrollToY(page, 300, 700) // drop zone + both buttons
  await sleep(150)
  const chooser = page.waitForEvent('filechooser')
  await tap(page, pickers.nth(1), { after: 0 }) // "Upload from gallery"
  await (await chooser).setFiles(photo)
  await page.locator('.fs-fur__drop img').waitFor()
  await sleep(250)
  await scrollEl(page, page.locator('.fs-fur__drop'), 66, 600) // the photo, with Continue under it
  await sleep(800)
  await tap(page, pickers.nth(0), { after: 450 }) // "Continue"

  // 02 — style, budget, light
  await page.locator('.fs-fur__chips').first().waitFor()
  await scrollEl(page, page.locator('.fs-fur__thumb'), 84, 700)
  await sleep(150)
  await tap(page, page.locator('[aria-labelledby="fs-fur-style"] button').nth(1), { after: 380 }) // Japandi
  await tap(page, page.locator('[aria-labelledby="fs-fur-budget"] button').nth(2), { after: 380 }) // up to 25 M
  await scrollEl(page, page.locator('.fs-light'), 72, 800)
  await sleep(150)
  const group = (i) => page.locator('.fs-light__group').nth(i).getByRole('radio')
  await tap(page, group(0).nth(2), { after: 380 }) // golden hour
  await tap(page, group(1).nth(3), { after: 380 }) // snow (the photo's window is snowy)
  await tap(page, group(2).nth(0), { after: 380 }) // warm
  const cta = page.locator('.fs-fur__cta button')
  await ensureVisible(page, cta)
  await sleep(700)
  const e1 = cap.mark()

  // 03 — generating → result
  const s2 = cap.mark() - 0.3
  await tap(page, cta, { after: 0 })
  await page.waitForURL(/\/app\/result\//, { timeout: 60_000 })
  await page.locator('.fs-ba').waitFor()
  await page.locator('.fs-ba img').last().evaluate((img) => img.decode?.().catch(() => {}))
  await sleep(600)
  await scrollEl(page, page.locator('.fs-ba'), 84, 700)
  await sleep(250)
  const ba = await page.locator('.fs-ba').boundingBox()
  const y = ba.y + ba.height * 0.55
  await drag(page, { x: ba.x + ba.width * 0.5, y }, { x: ba.x + ba.width * 0.86, y }, 900)
  await sleep(150)
  await drag(page, { x: ba.x + ba.width * 0.86, y }, { x: ba.x + ba.width * 0.12, y }, 1300)
  await sleep(150)
  await drag(page, { x: ba.x + ba.width * 0.12, y }, { x: ba.x + ba.width * 0.5, y }, 700)
  await sleep(350)
  const p2 = cap.mark() // poster: the split view, finger lifted
  await scrollEl(page, page.locator('.fs-res__list'), 64, 1000)
  await sleep(700)
  await scrollToY(page, (await page.evaluate(() => window.scrollY)) + 240, 900)
  await sleep(900)
  const e2 = cap.mark()
  await sleep(300)
  await cap.stop()

  if (ONLY.has(1)) await encode(cap, { start: s1, end: e1, out: path.join(OUT, 'step-1-upload.mp4'), posterAt: e1 - s1 - 0.2 })
  if (ONLY.has(2)) await encode(cap, { start: s2, end: e2, out: path.join(OUT, 'step-2-furnish.mp4'), posterAt: p2 - s2 })
  await browser.close()
}

async function recordExplore() {
  const browser = await launch({ width: 520, height: 650 })
  const ctx = await newContext(browser, { width: 520, height: 650 })
  const r = await ctx.request.post('/api/billing/checkout', { data: { planId: 'premium' } })
  if (!r.ok()) throw new Error(`premium checkout failed ${r.status()}`)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => log('pageerror', e.message))
  await page.goto(`/app/room/new?${q}`)
  await page.waitForURL(/\/app\/room\/(?!new)/)
  await page.waitForFunction(() => window.__fsBuilder?.getState().roomId)
  await sleep(1500) // let the room finish loading before replacing its scene
  for (let attempt = 0; attempt < 5; attempt++) {
    await page.evaluate(async () => {
      const m = await import('/src/features/room-builder/sample.ts')
      const scene = m.sampleScene()
      scene.budget = 30_000_000
      scene.environment = { ...scene.environment, hour: 7.5, weather: 'clear' }
      window.__fsBuilder.setState({ scene, past: [], future: [] })
    })
    await sleep(1200)
    if ((await page.evaluate(() => window.__fsBuilder.getState().scene.items.length)) > 0) break
  }
  await page.getByRole('button', { name: /^3D$/ }).first().click()
  await page.locator('.rb-sheet__tab').nth(3).click() // Light
  // Dismiss the gesture hint so it does not cover the room.
  if (await page.locator('.rb-tip button').count()) await page.locator('.rb-tip button').click()
  const core = page.locator('.rb-view__core')
  await scrollEl(page, core, 76, 10)
  await sleep(4500) // models, HDRI and shadows settle
  pos.x = 400
  pos.y = 300
  await page.mouse.move(pos.x, pos.y)

  const cap = await startCapture(ctx, page, 'explore')
  await sleep(300)
  const s = cap.mark()
  await sleep(500)
  const cb = await core.boundingBox()
  const cx = cb.x + cb.width * 0.5
  const cy = cb.y + cb.height * 0.55
  // Pinch-free zoom: a few wheel notches over the room.
  await moveTo(page, cx, cy, 300)
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -60)
    await sleep(90)
  }
  await sleep(250)
  await drag(page, { x: cx + 40, y: cy }, { x: cx - 70, y: cy + 4 }, 1500)
  await sleep(250)

  // Morning → night, with the room still in view above the slider.
  const slider = page.locator('#rb-env-hour')
  const sTop = await slider.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
  await scrollToY(page, sTop + 34 - 650, 700)
  await sleep(150)
  const sb = await slider.boundingBox()
  const [min, max, val] = await slider.evaluate((el) => [Number(el.min), Number(el.max), Number(el.value)])
  const xAt = (v) => sb.x + 9 + ((v - min) / (max - min)) * (sb.width - 18)
  await drag(page, { x: xAt(val), y: sb.y + sb.height / 2 }, { x: xAt(Math.min(max, 21.5)), y: sb.y + sb.height / 2 }, 2600, { hold: 200 })
  await sleep(700)

  // Weather → rain.
  const rain = page.locator('.rb-env__row').nth(2).getByRole('button').nth(2) // clear, overcast, RAIN, snow
  await scrollEl(page, rain, 380, 600)
  await tap(page, rain, { before: 80, after: 300 })
  await scrollEl(page, core, 76, 700)
  await sleep(200)
  await drag(page, { x: cx - 60, y: cy }, { x: cx + 70, y: cy - 6 }, 1900)
  await sleep(1000)
  const e = cap.mark()
  await sleep(300)
  await cap.stop()
  if (ONLY.has(3)) await encode(cap, { start: s, end: e, out: path.join(OUT, 'step-3-explore.mp4'), posterAt: e - s - 0.3 })
  await browser.close()
}

/* ------------------------------------------------------------------ main */

try {
  fs.mkdirSync(OUT, { recursive: true })
  if (args.reencode) {
    // Re-cut from a --keep run without recording again: --reencode=<work dir>.
    for (const sub of fs.readdirSync(String(args.reencode))) {
      const dir = path.join(String(args.reencode), sub)
      if (!fs.statSync(dir).isDirectory()) continue
      for (const j of fs.readdirSync(dir).filter((n) => /^step-.*\.json$/.test(n))) {
        const m = JSON.parse(fs.readFileSync(path.join(dir, j), 'utf8'))
        await encode({ dir, frames: m.frames }, { ...m, out: path.join(OUT, j.replace(/\.json$/, '.mp4')) })
      }
    }
    process.exit(0)
  }
  await startServers()
  const photo = await roomPhoto()
  if (ONLY.has(1) || ONLY.has(2)) await recordUploadAndFurnish(photo)
  if (ONLY.has(3)) await recordExplore()
  log('done', args.keep ? `raw frames kept in ${WORK}` : '')
} catch (e) {
  console.error('[rec] failed:', e.message, `\n[rec] logs: ${WORK}`)
  process.exitCode = 1
} finally {
  stopAll()
  if (!args.keep && !process.exitCode) fs.rmSync(WORK, { recursive: true, force: true })
}
