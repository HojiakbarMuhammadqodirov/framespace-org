# FrameSpace

A mobile web app. You upload ONE photo of the room you already have, pick a
style, an optional budget and the light you want (time of day, weather through
the windows, warm / neutral / cool). Claude reads the room and picks real
products from the catalog that fit it; Gemini places *those exact products*
into your own photo — true to scale, with contact shadows, lit the way you
asked. The result lists every product with its price, store and an order
button. Pro and up can Relight the same result (another time of day, weather or
mood) without choosing again. (The older multi-angle `/api/render` and the 360°
view still exist; the UI path is the single photo.)

## Run it

```bash
npm install
cp .env.example .env      # optional — see Demo mode below
npm run dev
```

`npm run dev` starts both halves: the Vite frontend on **:5180** and the API on
**:8787**, with `/api` proxied across. Open <http://localhost:5180>.

Both ports can be moved without editing anything: `PORT` is the API port (read
by the server *and* by the Vite proxy, so they always agree) and `VITE_PORT` is
the dev-server port — e.g. `PORT=8797 VITE_PORT=5190 npm run dev` runs a second
copy beside the first.

To use it on your actual phone (which is the point — you need a camera), find
your machine's LAN address and open `http://<that-address>:5180` on the phone
over the same Wi-Fi. Vite is already bound to all interfaces.

> Camera capture requires a secure context. `localhost` counts; a bare LAN IP
> does not on iOS. If the camera button opens the photo library instead of the
> camera, put the dev server behind HTTPS (`ngrok http 5180`, or Vite's
> `--https` with a trusted cert) and use that URL.

### Demo mode

With no API keys set, the whole app still works end to end — capture, styles,
budget arithmetic, the results screen and the 3D view. Only the renders are
faked, as eye-level perspective SVG illustrations (floor boards, rug, soft
shadows, daylight, every placed piece of furniture) in your chosen palette, and
the design brief is written in the requested language (uz / ru / en). The
server prints `DEMO MODE` at boot so you know which you're in.

### Going live

| Key | Where to get it | What it does |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | <https://console.anthropic.com/settings/keys> | Claude reads the room, designs it, costs the furniture |
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey> | Gemini restyles each photograph |

Both go in `.env`. They never reach the browser — every model call is made by
the Node server.

Model IDs are overridable via `CLAUDE_MODEL` (default `claude-sonnet-5-5`) and
`GEMINI_IMAGE_MODEL` (default `gemini-3-pro-image-preview`). All server settings
are listed in `.env.example`.

## API

All responses are JSON. Errors are always `{ error, code?, fields? }` — never an
HTML page or a stack trace. Unknown `/api/*` routes return 404 JSON.

| Route | Body | Success |
| --- | --- | --- |
| `GET /api/health` | — | `{ ok, demoMode, providers, models, uptimeS }` |
| `GET /api/angles` | — | `{ angles, requiredAngleIds }` |
| `POST /api/auth/signup` | `{ name, email, password, accountType?: 'consumer' \| 'store', storeId? }` | 201 `{ user, plan, entitlements, usage }` + `fs_session` cookie |
| `POST /api/auth/login` | `{ email, password }` | 200 `{ user, plan, entitlements, usage }` + cookie |
| `POST /api/auth/logout` | — | 204, cookie cleared |
| `GET /api/auth/me` | — | 200 `{ user, plan, entitlements, usage }` (guests: `{ user: null, plan: null, entitlements: [], usage: null }`) |
| `GET /api/plans` | — (public) | `{ currency: 'USD', features, plans, checkout: { mode, provider } }` — straight from `server/plans.js` |
| `POST /api/billing/checkout` | `{ planId }` (session) | provider: `{ mode: 'redirect', provider, checkoutUrl, reference }`; none: `{ mode: 'manual', checkoutUrl: null, activated: true, user, plan, entitlements, usage }` |
| `POST /api/billing/cancel` | — (session) | `{ canceled: true, accessUntil, user, plan, entitlements, usage }` |
| `POST /api/billing/webhook/:provider` | the provider's raw body | `{ ok: true }` (or the provider's own reply shape) |
| `POST /api/orders` | `{ items: [{ productId, qty }], contact?: { name?, phone? }, note?, projectId?, locale? }` (session) | 201 `{ order }` — every line is priced and assigned to its store on the server; 400 `unknown_product` otherwise |
| `GET /api/orders` | — (session) | `{ orders }` — the buyer's own |
| `GET /api/business/orders` | `?period=YYYY-MM` optional (store account, Store plan) | `{ storeId, period, currency: 'UZS', orders, totals: { orders, grossUzs, commissionUzs } }` |
| `GET /api/business/commission` | `?period=YYYY-MM` (default this month; store account) | `{ storeId, period, commissionRate, orders, grossUzs, commissionUzs, subscription, status: 'accruing' \| 'due' }` |
| `GET /api/projects` | — (session) | `{ projects: Meta[], deleted: string[] }` |
| `GET /api/projects/:id` | — (session) | `{ project: Meta & { record, scene } }` |
| `PUT /api/projects/:id` | any of `{ title, roomType, style, status, createdAt, notes, budget, cover, record, scene }` | `{ project: Meta }` — upsert; omitted fields are kept |
| `DELETE /api/projects/:id` | — (session) | 204 |
| `GET /api/saved` · `PUT /api/saved` | `{ items }` | `{ items, updatedAt }` — the furniture shortlist |
| `POST /api/furnish` | `{ photo: { data, mediaType }, style, budget?: number (UZS) \| { limit, currency }, notes?, locale?, lighting: { timeOfDay: 'morning'\|'noon'\|'golden'\|'evening'\|'night', weather: 'clear'\|'overcast'\|'rain'\|'snow', mood: 'warm'\|'neutral'\|'cool' }, productIds? }` (session) | `{ renderId, render (data URL), demo, style, locale, brief: { room, design }, products: [{ id, slug, name, category, priceUzs, store: { id, name }, imageUrl, modelUrl, dimensions, inStock, placement, reason }], totalUzs, currency: 'UZS', budget: { limitUzs, withinBudget } \| null, lighting, usage, elapsedMs }` |
| `POST /api/furnish/:renderId/relight` | `{ lighting, locale? }` (session, feature `relight`) | same shape, re-rendered from the stored original; 404 `original_expired` after `FURNISH_RETENTION_HOURS` |
| `POST /api/render` | `{ photos:[{angleId,data,mediaType}], style, budget?, notes?, locale? }` (session) | `{ demoMode, style, locale, brief, renders, failures, elapsedMs, usage }` |
| `POST /api/render-scene` | the 3D builder's `ScenePayload` (`src/features/room-builder/payload.ts`, includes `locale`) (session, feature `room3d`) | same shape as `/api/render`, plus `warnings` |
| `POST /api/contact` | `{ name?, email, message }` | `{ ok: true }` |
| `GET /api/business/profile` | — (store account) | `{ profile, products, models3d: { used, total, remaining, period }, plan, imageTo3d: { provider, demo }, commissionRate }` — the profile is created on first call |
| `PATCH /api/business/profile` | any of `{ name, slug, city, phone, logoUrl, brandColor, tagline, about }` (store, `storefront`) | `{ profile }` — `slug` must be unique (`fields.slug: 'taken'`), `logoUrl` an own upload |
| `GET /api/business/products` · `GET /api/business/products/:id` | — (store account) | `{ products }` / `{ product }` — every status, with `stats: { views, placements, orders }` |
| `POST /api/business/products` | `{ name, category, dimensions: { widthCm, depthCm, heightCm, seatHeightCm? }, priceUzs, stock?, styles?, rooms?, description?, compareAtUzs?, leadTimeDays?, images?, modelUrl?, status? }` (store, `storefront`) | 201 `{ product }` — `status` defaults to `draft` |
| `PATCH /api/business/products/:id` · `DELETE …` | any product field (store, `storefront`) | `{ product }` / 204 |
| `POST /api/business/uploads` | the raw file as the body (`Content-Type: image/jpeg\|png\|webp` ≤ 10 MB, or a `.glb` ≤ 50 MB) (store, `storefront`) | 201 `{ url: '/uploads/<storeId>/<file>', bytes, mediaType }` — type checked from the bytes |
| `POST /api/business/products/:id/model` | — (store, `photoTo3d`) | 202 `{ job, product, models3d }` — 402 `models_quota_exceeded` at the monthly limit, 409 `model_processing` while one runs |
| `GET /api/business/models/:jobId` | — (store account) | `{ job: { id, status: queued\|running\|done\|failed, progress, demo, modelUrl, error }, product }` |
| `GET /api/business/analytics` | `?days=7..365` (store, `analytics`) | `{ days, series: [{ date, views, placements, orders }], totals, products }` |
| `POST /api/events` | `{ type: 'view' \| 'placement' \| 'order', productId, qty? }` (public, 60/min per IP) | 202 `{ ok, counted }` — only published store products are counted |
| `GET /api/store/:slug` | — (public) | `{ store, products }` — 404 unless the store's owner is on the Store plan |
| `GET /api/catalog/store-products` | `?category=` optional (public) | `{ items, nextCursor: null }` — published products of every active store |
| `GET /uploads/*` | — | uploaded photos and `.glb` models (`DATA_DIR/uploads`) |

**Language.** Both render routes take `locale` (`uz` | `ru` | `en`); without it
the server uses the first supported language in `Accept-Language`, then `uz`.
The response echoes the resolved `locale`. Every user-facing string in the brief
(summary, palette names and usage, materials, lighting, features, furniture
names, descriptions and placements, budget notes, `angleLabel`) and the
provider warnings come back in that language — from Claude when it is
configured, from `server/i18n.js` in demo mode. Image prompts stay in English.

`user` is `{ id, name, email, createdAt, role, plan, planStatus, planRenewsAt }`
(plus `storeId` for store accounts). `plan` is the effective plan id;
`planStatus` is `active`, `canceled` (paid until `planRenewsAt`), `past_due`
or `expired` (the period ended — the account reads as free). `entitlements` is
the plan's feature list. Error codes: `validation` (400, with a `fields` map),
`invalid_json` (400), `invalid_credentials` (401), `unauthenticated` (401),
`signup_required` (401, guest on a route that needs an account),
`invalid_signature` (401, webhook), `quota_exceeded` (402), `upgrade_required`
(402), `store_only` (403), `email_taken` / `store_id_taken` (409),
`already_subscribed` / `nothing_to_cancel` (409), `free_plan` /
`wrong_audience` (400, checkout), `project_limit` (409), `payload_too_large`
(413), `rate_limited` (429, with `Retry-After`), `billing_not_configured` (501),
`provider_error` (502/422), `provider_busy` (503), `provider_timeout` /
`timeout` (504), `not_found` (404).

**Paywall answers** put their fields at the top level of the error body:

```
401 { error, code: 'signup_required', signupUrl: '/signup', feature?, upgradeTo? }
402 { error, code: 'quota_exceeded', plan, upgradeTo, usage }      // upgradeTo: null on the top plan
402 { error, code: 'upgrade_required', feature, plan, upgradeTo }
```

`upgradeTo` is a plan id — for a feature, `cheapestPlanWith(feature)` in the
account's audience; for renders, the next plan up with a larger allowance. Any
route can be gated with `billing.requireFeature('<feature>')` (server/billing.js).

**Projects belong to the account.** The browser keeps the working copy (the
`framespace.projects.v1` archive, the capture slice, one
`framespace.room.<id>` scene per 3D room, the shortlist) and guests use only
that. For a signed-in account `src/store/sync.ts` mirrors every change to
`/api/projects` and `/api/saved`, lists projects made on other devices and
downloads one when it is opened, adopts what a guest made before signing up,
and wipes the device copy on sign-out. On the server each user gets
`DATA_DIR/projects/<userId>/index.json` (one metadata row per project, the
shortlist, delete tombstones) plus one `p_<projectId>.json` per project (design
brief, renders as data URLs, builder scene). Limits: `MAX_PROJECTS_PER_USER`
(default 200), 24 MB per project.

**Plans.** `server/plans.js` is the single source of truth (the frontend
imports it as `@contract/plans.js`):

| Plan | Price | Renders | Adds |
| --- | --- | --- | --- |
| `free` | $0 | **1 per account, lifetime** | photo → render |
| `pro` | $1.99 / month | 8 a month (`PRO_MONTHLY_RENDERS`) | relight, 3D room, HD export |
| `premium` | $4.99 / month | 20 a month (`PREMIUM_MONTHLY_RENDERS`) | + VR/AR, whole home |
| `store` | $49 / month + 2% of every order (`STORE_COMMISSION_RATE`) | 30 a month | everything + storefront, photo → 3D, orders, analytics |

**Allowance.** Every render — `/api/furnish`, each relight, and `/api/render*` —
counts against the same allowance. Every render needs an account: a guest's `/api/render*` is
answered 401 `signup_required` before the body is read, so the one free render
is enforced on the server, not by a browser counter. Free accounts get one
render for life; paid plans their monthly amount per calendar month (UTC),
reset on the 1st. Counted in `DATA_DIR/usage.json` (`{ lifetime, period, month }`
per user — the free render is spent once, even after a paid plan lapses; a
free user who upgrades gets the paid plan's full month) and reported as
`usage: { plan, per: 'lifetime' | 'month', used, total, remaining, period, resetsAt }`
in every auth answer and every counted render answer. At the limit
`/api/render*` answers 402 `quota_exceeded` before any provider is called;
renders in flight are reserved, so parallel requests cannot overspend.
Demo-mode renders and results made only of fallback drawings are never counted
(`COUNT_DEMO_RENDERS=1` counts demo renders, to test the paywall without keys).
`/api/render-scene` also needs the `room3d` feature (Pro and up) — 402
`upgrade_required` otherwise, in demo mode too.

**Billing.** No payment provider is connected yet. Without `PAYMENT_PROVIDER`,
checkout answers `mode: 'manual'` and — outside production, or with
`BILLING_DEV_AUTOACTIVATE=1` — activates the plan at once for a month so every
paid flow can be tested end to end; in production it is 501
`billing_not_configured`. Cancel keeps the plan until `planRenewsAt`; a paid
plan whose period ended without renewal reads as free (3-day grace while
`active`/`past_due`). Plugging in Payme, Click or Stripe means filling one
adapter in `providers` in `server/billing.js` (`createCheckout`,
`verifyWebhook`, `parseEvent`, optional `respond` / `cancelSubscription`);
the webhook route receives the raw body for signature checks and activation
happens there. Every checkout / activation / cancel is appended to
`DATA_DIR/billing.json`.

**Orders and commission.** `POST /api/orders` records what a signed-in buyer
orders from stores. Money is integer UZS. An order spanning several stores is
split per store, each line keeping its subtotal, the commission rate in force
and `commissionUzs = round(subtotal × rate)`. Nothing is charged: status is
`pending`. Store accounts (`accountType: 'store'` at sign-up, which assigns a
`storeId`) read their orders at `/api/business/orders` (needs the Store plan's
`leads` feature) and what they owe at `/api/business/commission`. Stored in
`DATA_DIR/orders.json`. Prices are never taken from the request: catalog
pieces are priced from `server/furnishCatalog.json`, store products from the
store's published listing (server/business.js); an unknown product is 400
`unknown_product`.

**Stores.** A store account (sign-up with `accountType: 'store'`) gets a
profile and a product list in `DATA_DIR/business.json`; writes need the Store
plan (`storefront`). Photos and models are stored under `DATA_DIR/uploads/`
and served at `/uploads/…` (the type is checked from the file's bytes; photos
≤ 10 MB). Published products of stores whose owner is on the Store plan appear
at `/api/store/:slug` and `/api/catalog/store-products` in the catalog
`Product` shape (plus `source: 'store'`, `name`, `description`, `images`,
`styles`, `stock`, `storeId`; `nameKey` is empty — use `name`). Analytics
counters (`POST /api/events`) live in `DATA_DIR/analytics.json`.

**Photo → 3D.** `server/imageTo3d.js` has one adapter per provider —
`submit(images) → jobId`, `poll(jobId) → { status, progress, glbUrl? }` — for
Tripo (`TRIPO_API_KEY`), Meshy (`MESHY_API_KEY`) and fal.ai Hunyuan3D / TRELLIS
(`FAL_KEY`), chosen by `IMAGE_TO_3D_PROVIDER`. Without a key it runs in demo
mode: the job finishes after a few seconds with the closest
`public/models/*.glb` for the category, flagged `demo: true`. A finished model
is downloaded to `DATA_DIR/uploads/models/<jobId>.glb` and attached to the
product (`modelStatus: 'ready'`). Jobs are polled in the background, so they
finish even if nobody watches. Each job counts against the Store plan's
`models3d` monthly allowance (`STORE_MONTHLY_3D_MODELS`, default 20); a failed
job gives its slot back.

**Accounts.** Stored in `server/data/auth.json` (override with `DATA_DIR`;
git-ignored), written atomically. Passwords are hashed with scrypt and a
per-user salt; sessions are random 256-bit tokens kept in an httpOnly,
SameSite=Lax cookie (Secure in production) and stored server-side only as a
SHA-256 hash, valid for 30 days. Sign-up and sign-in are rate-limited per IP and
per email.

**Hardening.** Per-route body limits (30 MB for `/api/render*`, 1 MB elsewhere),
a per-IP limit on `/api/render*` (`RENDER_RATE_LIMIT` per 10 min), request
deadlines, security headers, one log line per API request, retries with
exponential backoff on provider 429/5xx, and graceful shutdown on SIGINT/SIGTERM.
CORS is off unless `CORS_ORIGINS` is set (dev uses the Vite proxy).

**3D builder renders.** `/api/render-scene` keeps the user's furniture and
catalogue prices as the costed list. With a Claude key, Claude writes the
design, product descriptions and one text-to-image prompt per wall view; with a
Gemini key each view is generated from that prompt. Any view that fails is
replaced by a perspective drawing of the actual scene (`render.fallback: true`,
also listed in `failures`). In demo mode every view is that drawing: the real
footprint, windows, doors and furniture, in the style's palette and lighting.

## The 3D room builder

`/app/room/:id` — draw a room, furnish it, then generate a design from it.

- **Three views**: Plan (top-down, drag walls to resize), 3D (orbit from
  outside) and Inside (eye level, under the ceiling).
- **Room finishes**: wall paint (presets or any colour), an accent colour per
  wall (select a wall), seven floor coverings, ceiling colour.
- **Furniture**: 23 catalogue pieces. Every piece can be moved, rotated,
  resized (width / depth / height), re-finished, duplicated and deleted; undo
  and redo cover all of it. The scene saves itself per room.
- **Realistic vs simplified 3D**: capable devices load real modelled furniture
  (`public/models/*.glb`), drawn floor textures, soft shadows and a lit ceiling.
  Weak GPUs get the code-built versions with shadows off. The pill in the
  viewport switches between them; `?tier=high` / `?tier=low` forces one.
- Model sources, licences and how to add more: [docs/MODELS.md](docs/MODELS.md).

## Production build

```bash
npm run build
npm start        # Express serves ./dist and the API on one port
```

## How the pipeline works

The core flow — `POST /api/furnish` (`server/furnish.js`):

```
1 photo (downscaled to 1280px on-device) + style + budget? + lighting
      │
      ▼
Claude  ─ reads the room: type, size, free floor and walls, what stays,
          where the light comes from          (claude.js buildFurnishPlan)
        ─ picks 3–6 products BY ID from server/furnishCatalog.json
          (schema enum: it cannot invent one), with exact placements
      │
      ▼
Server  ─ keeps only real ids, adds requested productIds, caps at 6
        ─ prices from the catalog file only; drops the dearest optional
          piece until the budget holds
        ─ stores the original photo + plan (DATA_DIR/furnish/, 72 h)
      │
      ▼
Gemini  ─ ONE image edit: the user's photo + each product's reference shot
          (public/products/<asset>.webp, numbered) + a prompt with real
          dimensions, positions and the lighting settings
          (gemini.js renderFurnished)
      │
      ▼
Result  ─ before/after, products with store / price / Order (POST /api/orders),
          total, Relight (Pro+: same photo + plan, new light, Gemini only),
          See in 3D / VR (Premium), Edit in the 3D builder (Pro)
```

Without keys: no Claude → a deterministic style/budget picker; no Gemini →
the photo comes back as an SVG composite with the product shots laid in at
their real size and the light as a tint, flagged `demo: true`.

`server/furnishCatalog.json` is generated from `src/features/catalog/data.ts`
(+ names from `src/i18n/sections/catalog.ts`): run
`node server/furnishCatalog.build.mjs` after changing the catalog.

**Cost per render with real keys** (list prices): Claude (the
`CLAUDE_MODEL`, one photo + a ~3k-token catalog, effort `medium`) ≈ $0.02–0.06
depending on the model; Gemini 3 Pro Image, one 1K/2K output ≈ $0.134 plus
~$0.001 per input image (photo + up to 6 references). ≈ **$0.16–0.20 per
furnish**, ≈ **$0.14 per relight** (no Claude call).

The legacy multi-angle `/api/render`:

```
photos (4–8 angles, downscaled to 1280px on-device)
      │
      ▼
Claude  ─ reads every angle, cross-references the walls
        ─ estimates dimensions, lists what cannot move
        ─ designs palette / materials / lighting
        ─ costs furniture at average retail, under your ceiling
        ─ writes one image-edit prompt per angle
      │
      ▼
Gemini  ─ edits each original photograph with its prompt
        ─ 4 renders, run in parallel
      │
      ▼
Browser ─ stitches the renders into an equirectangular panorama
        ─ three.js sphere, drag or gyroscope to look around
```

**On the budget.** Claude is instructed to price every item at the midpoint of
its typical retail range and keep the list under your ceiling. The server does
not take that on trust: `estimatedTotal` shown in the app is recomputed from the
line items server-side, so the number you see always matches the list you see.
These are planning figures, not live listings.

**On the 3D view.** It is an approximation and the code says so. Four
perspective photographs are not a spherical capture — each render is placed in
the 90° sector it was shot from, cross-faded into its neighbours, with ceiling
and floor filled from the colours at the top and bottom of each image. It reads
convincingly as standing in the room and turning around. It is not
photogrammetry, and a true walk-through would need a different capture method.

## Layout

```
server/
  index.js      Express app: routes, validation, budget recomputation, lifecycle
  auth.js       accounts + sessions (scrypt, httpOnly cookie, JSON store)
  projects.js   per-account projects, builder scenes and shortlist (JSON files)
  plans.js      plans, prices, allowances, feature ids (shared with the frontend)
  usage.js      per-account render allowance by plan (lifetime free / monthly paid)
  billing.js    /api/plans, checkout, cancel, webhooks, requireFeature, provider adapters
  orders.js     orders ledger and per-store commission
  scene.js      3D builder scene validation and plain-language description
  sceneDemo.js  scene brief without keys (renders via roomSvg.js)
  roomSvg.js    demo renderer: one-point-perspective SVG room illustrations
  i18n.js       uz / ru / en copy for demo briefs and warnings, locale resolution
  palettes.js   per-style colour palettes
  claude.js     design briefs — vision + structured outputs (photos and scenes)
  gemini.js     image-to-image restyling and text-to-image scene views (+ referenceImages)
  furnish.js    /api/furnish + relight: one photo → catalog products placed in it
  furnishCatalog.json / .build.mjs   server-side catalog (prices) generated from src/features/catalog
  angles.js     the capture plan (shared with the frontend)
  demo.js       key-free fallback so the app is always clickable
  lib/          http helpers (errors, rate limit, headers, logging),
                retry/backoff, atomic JSON store
src/
  App.jsx       screen state machine
  components/   TabBar (4 tabs + the camera circle), header, icons
  screens/      Landing, Capture, StylePicker, Rendering, Result,
                Panorama, News, Archive, Contact
  lib/          image downscaling, API client, localStorage archive,
                equirectangular stitching
```

`server/angles.js` is the single source of truth for the capture plan — the
frontend imports it directly rather than keeping its own copy, so adding an
angle is a one-line change that both halves pick up.

## Known limits

- A guest's projects live only in `localStorage`: per-device and capped by the
  browser's storage quota (the app evicts the oldest project rather than
  failing the save). A signed-in account's projects are also kept on the
  server, so an evicted one is still listed and re-downloaded when opened.
- Accounts, sessions, projects, the allowance counter and contact messages live
  in JSON files under `server/data/` (`DATA_DIR`) — fine for one process; move
  to a database before scaling out. **`DATA_DIR` must be a persistent disk**:
  on a host with an ephemeral filesystem every deploy would erase the accounts
  and their projects. Rate limits are in-memory per process for the same reason.
- Sync is last-write-wins per project slice (card fields / result / 3D plan).
  Two devices editing the same room at the same moment keep whichever saved
  last; there is no merge.
- A result's link opens for its owner (signed in) or, for a guest, in that
  browser only. There are no public share links; "Share" sends the image.
- Contact messages append to `server/data/messages.json`. Point it at email or
  a ticketing tool before you take real traffic.
- News content is authored in `src/screens/News.jsx`. Swap the array for a feed
  when you have one — the screen only cares about the shape.
