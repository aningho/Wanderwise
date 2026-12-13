# WanderWise

WanderWise is an AI travel planner built with **Next.js App Router + TypeScript + Tailwind CSS**.
It turns a few optional preferences into destination ideas or a full day-by-day trip, with a
budget, safety notes, a checklist, a map and editable activities.

- **Google Gemini** (server-only) organises and writes the plan.
- **Tavily Search / Extract** supplies live web research, including hotels, transport and food.
- **Supabase Auth + Postgres with Row Level Security** stores trips for signed-in users.
- Guests can generate and view plans. **Saving a trip requires an account.**

The app still builds and runs without any API keys: AI calls fall back to realistic sample data,
and enrichment sections show **NA** instead of inventing details.

---

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

```bash
npm run build
npm run lint
npm run typecheck
npm test
```

Add a local `.env.local` (copy `.env.example`). `.env.local` is gitignored.

```env
GEMINI_API_KEY=...
# One ordered model chain with per-model limits. See .env.example for all knobs.
LLM_SAFETY_MARGIN=0.85
LLM_MAX_CALLS_PER_PLAN=3
LLM_USAGE_STORE=memory          # supabase in production, with the service role key
TAVILY_API_KEY=...
MOCK_AI=false
NEXT_PUBLIC_APP_NAME=WanderWise
# SUPABASE_SERVICE_ROLE_KEY=...  # shared LLM quota + cache; run supabase/llm.sql

# Real tourist places from Google Places API (New). Server-only.
GOOGLE_PLACES_API_KEY=
PLACES_FALLBACK=ai
PLACES_MAX_REQUESTS_PER_PLAN=3
PLACES_EXTRA_REQUESTS=1
PLACES_DAILY_LIMIT=30
PLACES_MIN_RATING=4.0
PLACES_MIN_REVIEWS=20
PLACES_CACHE_SECONDS=0
PLACES_POOL_CACHE_HOURS=168

# OSRM driving-time matrix (all optional). The public demo server is light-use only.
OSRM_BASE_URL=https://router.project-osrm.org
OSRM_PROFILE=driving
OSRM_USER_AGENT=WanderWise/1.0
OSRM_TIMEOUT_MS=8000
ROUTING_TIME_FACTOR=1.35
ROUTING_HOP_BUFFER_MIN=5
ROUTING_MAX_STOPS=24
ROUTING_MAX_RADIUS_KM=60
ROUTING_DAYTRIP_MINUTES=90
ROUTING_PRIORITY_WEIGHT=4
ROUTING_MAX_PASSES=30
ROUTING_OPTIMIZER_BUDGET_MS=250
ROUTING_TOTAL_BUDGET_MS=6000
ROUTING_CACHE_SECONDS=86400

NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key

# Optional: MakeMyTrip browser provider (off by default)
ENABLE_MMT_BROWSER=false
MMT_BROWSER_TIMEOUT_MS=25000
MMT_CACHE_HOURS=6
MMT_DAILY_LIMIT=50
CHROME_PATH=
```

`GEMINI_API_KEY` and `TAVILY_API_KEY` are server-only. The two Supabase values are public by
design and protected by RLS. **Never add a service role key.**

If Supabase is not configured, sign-in is disabled with a friendly message and guests can still
plan. If Tavily is missing, the hotel/transport/food sections show NA and the base plan keeps
working.

Tourist places come from **Google Places API (New)**, ranked by the number of ratings. Gemini
decides how many places each day should visit and then builds the itinerary only from the
returned places. See [`docs/PLACES.md`](docs/PLACES.md) for the request budget, fallback,
privacy/attribution decisions and the manual probe script. Without a
`GOOGLE_PLACES_API_KEY`, the plan still generates through the AI fallback.

Driving times between the chosen places come from an **OSRM Table** request. The optimiser
groups nearby places into days and orders each day to minimise driving, and the planner shows a
travel block between consecutive stops. See [`docs/ROUTING.md`](docs/ROUTING.md) for the
algorithm, the estimate fallback and the configuration. Point `OSRM_BASE_URL` at a self-hosted
or paid OSRM-compatible server for real traffic; the public demo server is light-use only.

### AI layer

Gemini generates structured JSON; Tavily supplies trimmed research first. Gemini has no search
tool of its own, and route handlers replace model-generated URLs with Tavily's real sources. You
can change the model and query builders in `.env.local`, `lib/ai/research.ts`,
`lib/ai/enrichment.ts` and `lib/ai/sources.ts`.

If Gemini is busy, the app tries the fallback model once, disables SDK auto-retries, and has a
90-second hard timeout so the progress UI cannot hang forever.

---

## Supabase setup

### 1. Create a project

1. Create a project at <https://supabase.com/dashboard>.
2. Open **Project Settings → API** (or the **Connect** dialog).
3. Copy the **Project URL** and the **anon key**. Newer dashboards may call it a
   **publishable key**; both `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` work.
4. Do not copy the service role key into this app.

### 2. Create the database

Open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and run
it. It creates the `trips` table, an index, four owner-only RLS policies and an `updated_at`
trigger.

### 3. Configure auth URLs

In Supabase → **Authentication → URL Configuration**:

- **Site URL**: `https://plannercool.vercel.app`
- **Redirect URLs**:
  - `https://plannercool.vercel.app/**`
  - `http://localhost:3000/**`

In **Authentication → Providers → Email**, keep Email enabled. You can turn **Confirm email**
off while testing; leave it on for real users.

In **Authentication → Email Templates**, rename any old app name to **WanderWise** in the
confirmation, magic-link and reset-password emails.

### 4. Add the values to Vercel

Vercel → Project → Settings → Environment Variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `GEMINI_API_KEY`, `TAVILY_API_KEY`, `GEMINI_MODEL`, `MOCK_AI=false`

Then redeploy.

> Supabase's built-in email sender has a low hourly limit. Before real users arrive, add a
> custom SMTP provider (Resend, Postmark, SendGrid, Amazon SES, etc.) under
> **Authentication → SMTP Settings**.

### Auth flow

| Route | Purpose |
|---|---|
| `/login` | Email/password sign in, plus “Email me a sign-in link instead” |
| `/signup` | Email/password account creation with confirmation screen |
| `/forgot-password` | Send a password recovery link |
| `/reset-password` | Choose a new password after the recovery link is exchanged |
| `/auth/callback` | Server-side Supabase code exchange; validates `next` before redirect |
| `/trips` | Signed-in trip library; signed-out explanation page |

- Sessions use cookie-based SSR via `@supabase/ssr`.
- Next.js 16 uses `proxy.ts` (not `middleware.ts`); `lib/supabase/proxy.ts` refreshes the
  session with `getClaims()`.
- The navbar updates immediately through `onAuthStateChange`; logged-in users see an avatar
  menu with their email, My Trips and Sign out.
- `next` redirects only allow same-site paths starting with a single `/` (not `//` or `/\`).
  The check lives in `lib/auth/validation.ts` and is unit-tested.
- After sign-in, users land on the `next` page (default `/trips`).

### Trips storage

The UI only talks to [`lib/trips`](lib/trips):

- **Signed in:** the `trips` table through the Supabase browser client. RLS prevents reading or
  changing another account's rows.
- **Guest:** a freshly generated plan is kept in **sessionStorage** for the current tab only, so
  a refresh keeps it. New guest trips are **never written to localStorage**.
- Clicking **Save to My Trips** as a guest opens a sign-in dialog. The pending plan is kept in
  sessionStorage while signing in, then saved to the account automatically with the toast
  “Trip saved to My Trips.”
- Old guest trips from earlier versions remain in localStorage and are offered for import on
  the first login (`wanderwise:trips` after the one-time `tripwise:` migration).
- Edits and checklist changes are debounced by about one second and show Saving / Saved /
  Not saved. Failed cloud saves keep the on-screen state.
- `/trips` signed out explains the benefits and links to sign in or create an account. It does
  not redirect.
- `/trips` has loading skeletons, an empty state, optimistic rename/delete with rollback, a
  delete confirmation dialog, duplicate, and cloud source labels.

### RLS test

1. Create two test accounts, **A** and **B**.
2. Sign in as A and save a trip. Copy its `/plan/<uuid>` URL.
3. In a second browser profile (or after signing out), sign in as B.
4. Open A's URL. The cloud lookup returns no row and WanderWise shows **Trip not found**.
5. In the browser console as B:

```js
const { data } = await supabase.from("trips").select("*").eq("id", "A_TRIP_ID");
console.log(data); // []
```

The four policies in `supabase/schema.sql` make this work.

---

## Live hotel, transport and food details

Enrichment is **lazy and combined**. Nothing is loaded when a plan renders; the traveller taps
"Load live details", and one request fills all three sections.

| Endpoint | What it finds |
|---|---|
| `POST /api/enrich/all` | All three sections from **one** Gemini call (what the UI uses) |
| `POST /api/enrich/hotels` | 3 hotel options (Budget / Best value / Comfort) with stars, rating, price and review highlights |
| `POST /api/enrich/transport` | Train, bus and flight options with names, times, fares and booking links |
| `POST /api/enrich/food` | Real restaurants and street-food places per meal, plus a “local must-try” strip |

The three per-section endpoints stay for deep links and single-card retries. They share the same
combined model call, so a retry of one card costs one request, not three.

Each section:

1. Builds focused Tavily queries and searches the priority domains first.
2. Falls back to secondary domains, then a general search.
3. Calls Tavily Extract when search snippets are too short.
4. Gives the retrieved text, **grouped by section**, to Gemini with a strict JSON schema.
5. Validates the output with zod. Invalid JSON escalates once to the next model, then the
   section falls back to **NA**.
6. Uses the existing per-IP rate limit and `export const maxDuration = 60`.

Tavily results are cached for **30 minutes** (normalised query key). MakeMyTrip is the priority
source for hotels, trains, buses and flights; see `lib/ai/sources.ts` to edit every domain list
in one place. Hotel/transport/food names and prices are never invented — unknown values show
**NA**, and every price block says when it was checked.

**Vercel note:** the enrich routes declare `maxDuration = 60`. This fits Vercel Pro's 60-second
function limit; on Hobby the plan is capped at 60 seconds too, but free-tier latency can still
time out. If you deploy with a lower limit, reduce queries/results in `lib/ai/enrichment.ts`.

**Tavily credits:** each plan can use up to roughly 6–10 searches (2 hotel + up to 6 transport +
2 food) plus extracts. To lower usage, reduce `maxResults`, shorten the query lists in
`lib/ai/enrichment.ts`, or raise the cache TTL.

Booking buttons only use a URL returned by Tavily or a safe MakeMyTrip category page
(`/hotels/`, `/railways/`, `/bus-tickets/`, `/flights/`). No affiliate IDs or fabricated deep
links are used. WanderWise does not sell tickets.

### MakeMyTrip hotel links and prices

Hotel cards link straight to MakeMyTrip. The always-on part uses only pure functions and the
existing Tavily research, so it works on Vercel with no extra services:

- Each hotel card shows a per-night price and a stay total. MakeMyTrip quotes the room price
  **before taxes**; when the source shows taxes and fees they are listed, otherwise the total
  says "before taxes".
- The button is **Book on MakeMyTrip** when a real hotel page or hotel id was found, and
  **Search on MakeMyTrip** otherwise. Every link is checked to be an `https` URL on
  `makemytrip.com` before it is shown.
- City codes are **never guessed**. Only codes seen in real MakeMyTrip URLs are used, plus
  codes learned from a URL that Tavily returns for that city. An unknown city falls back to the
  plain hotels page. The seeded codes are Goa `CTGOI`, Dubai `CTDUB`, Shimla `CTSLV` and
  Sonmarg `CTXSQ`; add more in `lib/hotels/mmt-city-codes.ts`.
- Unknown prices stay **NA**. `found`, `estimate` and `na` labels, the source name and the
  "checked on" date are kept exactly as before.

### Optional: MakeMyTrip browser provider (OFF by default)

The app can also read the MakeMyTrip listing page with a real browser. **This is off by
default**, may be blocked by MakeMyTrip, and is not reliable on Vercel (serverless is a poor
place to run Chromium). The app builds and runs normally without it.

```env
# .env.local — all optional
ENABLE_MMT_BROWSER=true
MMT_BROWSER_TIMEOUT_MS=25000
MMT_CACHE_HOURS=6
MMT_DAILY_LIMIT=50
CHROME_PATH=
```

To try it locally:

```bash
npm install --no-save playwright-core
npx playwright install chromium            # downloads a local Chromium
# or point at a browser you already have:
# CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
```

Then set `ENABLE_MMT_BROWSER=true` and watch the server logs for
`[WanderWise MMT]` lines. The provider:

- makes **at most one** browser search per request and caches the city result for
  `MMT_CACHE_HOURS`;
- has a small daily cap (`MMT_DAILY_LIMIT`);
- stops immediately on a captcha, an access-denied page, a 403/429 or no cards, and falls back
  to the search-based data;
- discards a whole result set when more than half of the hotels clearly belong to another town
  (that is what a wrong city code looks like);
- does **not** use stealth plugins, proxies, captcha solving or user-agent spoofing.

Selectors live in `lib/hotels/mmt-selectors.ts`. They are unverified starting points from the
owner's script; MakeMyTrip changes class names often, so update that one file if the scraper
stops finding cards. See [`docs/CR5_NOTES.md`](docs/CR5_NOTES.md) for what was verified.

### Food and place counts

`lib/ai/trip-targets.ts` decides how much a plan should contain: 4 food stops per full day
(2 days = 8, 3 days = 12), 2–3 / 3–4 / 4–5 places per day for Relaxed / Balanced / Packed, at
most one sunrise slot per three days, and nightlife only for adults who asked for it. The
targets go into the plan prompt and the food search. `lib/ai/trip-validation.ts` checks the
result, makes one repair call, then fills any remaining gap with a clearly-labelled local dish
or local place entry. Details and assumptions are in [`docs/CR5_NOTES.md`](docs/CR5_NOTES.md).

---

## International circuits, packages and Explore

A **country** in the To field (or two or more stops) builds a multi-city circuit. A saved
package circuit costs **0 circuit calls**; another country costs **one** structured Gemini call,
validated and cached across users. The itinerary is still one text call. Intercity options come
from the deterministic estimator and, when enabled, Transitous live schedules. Explore uses one
Gemini call per uncached query, **0 Google Places** calls and **0 Tavily** calls.

### Manual setup

1. **Airports data.** Run `npx tsx scripts/build-airports.ts` once. It downloads the public
   OurAirports CSV and writes `lib/geo/airports.json` (server-only). Commit the output if it
   changed.
2. **Saved package ideas.** Run [`supabase/package_drafts.sql`](supabase/package_drafts.sql)
   once in the Supabase SQL Editor. Without it, My Trips simply shows no Saved ideas.
3. **Transport coverage.** Run `npx tsx scripts/probe-transport.ts` once and read
   [`docs/TRANSPORT_COVERAGE.md`](docs/TRANSPORT_COVERAGE.md). It records only what was observed.
4. **Transitous policy.** Keep WanderWise non-commercial while Transitous is enabled, keep a
   contact email on the About page, and set `TRANSIT_USER_AGENT` with that contact. Transitous is
   community-run and may stop serving a consumer at any time; `TRANSITOUS_ENABLED=false` returns
   the app to estimator-only durations.
5. **DB price adapter.** `TRANSPORT_DB_PRICES=true` is Germany-only, off by default and
   best-effort. The old v6 backend has no uptime guarantee.

### Env vars (all optional)

```env
HOME_COUNTRY=IN
TRANSITOUS_ENABLED=true
TRANSIT_USER_AGENT=WanderWise/1.0 (+https://plannercool.vercel.app)
TRANSIT_CACHE_SECONDS=86400
TRANSPORT_DB_PRICES=false
INTERCITY_MAX_REQUESTS_PER_PLAN=6
AIRPORT_MAX_KM=70
OPEN_JAW_PENALTY_MINUTES=90
INTL_PLACES_MAX_REQUESTS_PER_PLAN=8
INTL_TAVILY_MAX_QUERIES_PER_PLAN=14
LLM_CACHE_TTL_EXPLORE_HOURS=24
```

### Package data

All package cards come from [`lib/presets/packages.ts`](lib/presets/packages.ts). To add one,
append a `TravelPackage` with a unique `id`, scope, country, indicative starting budget, stops
whose nights sum to `baseDays - 1`, three highlights, two gem themes and optional add-ons.
Prices are **indicative defaults**, not quotes; edit them freely. The drawer's factors and
rounding live in [`lib/presets/pricing.ts`](lib/presets/pricing.ts).

Explore lives in `app/explore/page.tsx` and `/api/explore`; its scope rules and fallbacks are in
`lib/explore/`. Intercity transport lives in `lib/transport/` and the circuit planner in
`lib/circuit/`. See [`docs/INTL.md`](docs/INTL.md) for the audit, caps, provider notes and known
limitations.

## Theme: sunny travel poster (light only)

> **Updated redesign.** The UI now uses the warm "loud, sunny travel poster" system:
> paper `#FBF3E7`, ink `#17211F`, coral `#FF5A1F`, sun `#FFC43D`, lagoon `#0E5A55`,
> sky `#CFE6FF`, with Anton / DM Sans / Caveat and GSAP + Lenis motion. See
> [`docs/REDESIGN_NOTES.md`](docs/REDESIGN_NOTES.md) for the full system and verification.
> The historical glass-theme notes below are kept for context.

There is **one light theme only**. `color-scheme: light` is set on `:root`; there is no
dark mode or theme toggle. All colors are controlled by CSS variables in `app/globals.css`
and mapped to Tailwind in `tailwind.config.ts`.

| Token | Value | Used for |
|---|---|---|
| `--paper` | `#FBF3E7` | Page background |
| `--card` | `#FFFDF8` | Cards, forms |
| `--ink` | `#17211F` | Text, outlines, dark sections |
| `--muted` | `#55605C` | Secondary text |
| `--coral` | `#FF5A1F` | Primary buttons and colour blocks |
| `--ember` | `#B83A0B` | Coral-family text and links on light backgrounds |
| `--lagoon` | `#0E5A55` | Deep section blocks |
| `--sun` | `#FFC43D` | Stickers, highlights, selected states |
| `--sky` | `#CFE6FF` | Soft blocks |
| `--success` / `--warning` / `--danger` | `#1F6B3A` / `#7A4B00` / `#A81E1E` | Status text, always paired with icons/labels |

The hero, postcard, stamps, signpost and supporting art are original inline SVGs in
`components/illustrations/`. Map tiles stay full colour; pins are sun and the route line is
ember. The budget chart uses coral, sun, lagoon and sky. There is no glass blur or gradient
text in the current system.

---

## Routes

| Route | Purpose |
|---|---|
| `/` | Home: hero, feature strip, how it works and call to action (no form) |
| `/planner` | Planner form with the three mode tabs and Simple/Advanced control |
| `/discover` | Three destination recommendations |
| `/plan/[id]` | Full plan; cloud UUID or guest session id |
| `/trips` | My Trips (explanation when signed out) |
| `/login`, `/signup` | Separate sign-in and create-account pages |
| `/forgot-password`, `/reset-password` | Password recovery |
| `/auth/callback` | Supabase email-link code exchange |
| `/explore`, `/safety`, `/about` | Supporting pages |
| `POST /api/discover`, `/api/plan`, `/api/whatif`, `/api/safety` | AI routes (server-only) |
| `POST /api/plan/enhance` | Rewrite a degraded plan's text; reuses places and travel, no Places/OSRM calls |
| `POST /api/enrich/all` | All three live sections in one call |
| `POST /api/enrich/hotels`, `/api/enrich/transport`, `/api/enrich/food` | Tavily enrichment (one section) |
| `GET /api/admin/llm-usage` | Today's quota per model (Bearer `ADMIN_API_TOKEN`) |

---

## The LLM gateway

Every Gemini call in the app goes through **`lib/llm/gateway.ts`**. Nothing else imports
`@google/genai` or calls the endpoint directly. The gateway owns:

- **One config-driven model chain** (`lib/config/llm-models.ts`, overridable with
  `LLM_MODEL_CHAIN`). Slot 1 is the workhorse; slot 2 is only used to escalate an answer that
  failed validation.
- **Quota tracking** per model: rolling RPM, TPM and RPD, with a safety margin, reserved before
  each call and corrected with the real `usageMetadata` afterwards. A 429 puts that model in
  cooldown until its own `retryDelay`; a daily-exhaustion error parks it until Pacific midnight.
  State lives in Supabase (`supabase/llm.sql`) so instances share it.
- **Caching**: an in-memory LRU plus a shared `llm_cache` table, keyed by task, prompt version
  and model-independent input. A hit costs no quota.
- **In-flight coalescing**, so two identical concurrent requests share one network call.
- **Graceful degradation**: when no model can answer, `callLLM` returns `degraded: true` and the
  caller uses `lib/itinerary/template-writer.ts`. A plan is still returned, with a
  `degraded` flag and an "Enhance descriptions" action.

A fresh plan is **one** text call: the trip shape is deterministic
(`lib/itinerary/shape-deterministic.ts`), and the prompt asks only for a day title, a summary and
one or two sentences per stop. Places, order, times and travel minutes are computed by the
routing layer and injected afterwards.

---

## Project structure

```
app/
  api/                     server-only AI and enrichment route handlers
  auth/callback/           Supabase code exchange
  login, signup, forgot-password, reset-password
  planner/                 dedicated planner page
  plan/[id]/               result page
  trips/                   My Trips client
components/
  auth/                    AuthProvider, sign-in, sign-up, importer
  home, layout, planner, plan, discover, trips, ui
lib/
  ai/                      prompts, research orchestration, enrichment, sources
  llm/                     the Gemini gateway: quota, cache, budget, queue, errors
  config/llm-models.ts     the model chain and its limits (single source of truth)
  itinerary/               deterministic shape, compact input, template writer, degraded plan
  places/                  Google Places client, pool building, shape, usage caps
  routing/                 OSRM matrix, optimiser, timeline and final ordering
  search/                  Tavily REST client (search + extract)
  supabase/                browser, server, service-role and proxy clients
  trips/                   guest/session and cloud storage module
  schemas/, mock/, client/
supabase/schema.sql        trips table, RLS policies and trigger
supabase/llm.sql           LLM quota + cache tables and atomic RPCs; Places daily cap
docs/AUDIT.md              starting audit and final status
docs/DECISIONS.md          decisions and trade-offs
docs/AI_NOTES.md           how Gemini and Tavily work together
design/DESIGN_NOTES.md     historical glass-theme notes (superseded)
docs/REDESIGN_NOTES.md     current sunny-poster design and verification
components/motion/         Lenis + GSAP motion primitives
components/illustrations/  original inline SVG artwork
proxy.ts                   Next.js 16 session refresh
```

---

## Privacy and security

- The browser only uses the Supabase URL and anon/publishable key. No service role key exists
  in this repository.
- RLS on `public.trips` allows each signed-in user to select, insert, update and delete only
  their own rows.
- `.env.local` is gitignored. Gemini and Tavily keys are read only by server route handlers.
- Guest plans are kept in sessionStorage for the current tab, not in persistent localStorage.
  Cloud trips are removed from localStorage after a successful cloud save, which matters on
  shared computers.
- Free text is capped and treated as data in prompts; Tavily notes are treated as untrusted
  data too.
- Booking links are search/partner links only. WanderWise never books or takes payments.
- Model-generated source URLs are replaced by Tavily's sanitized sources.
- The in-memory AI rate limit is 10 requests/minute/IP. Use Redis/Upstash for multi-instance
  deployments.

---

## Manual steps checklist

- [ ] Create a Supabase project and run `supabase/schema.sql`.
- [ ] Copy the project URL and anon/publishable key into `.env.local`.
- [ ] Supabase → Authentication → URL Configuration:
      Site URL `https://plannercool.vercel.app`; redirect URLs
      `https://plannercool.vercel.app/**` and `http://localhost:3000/**`.
- [ ] Supabase → Authentication → Providers → Email: confirm Email is enabled.
- [ ] Supabase → Authentication → Email Templates: rename the old app name to WanderWise.
- [ ] Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel, confirm
      `GEMINI_API_KEY` and `TAVILY_API_KEY`, then redeploy.
- [ ] Add a custom SMTP provider before real users arrive.
- [ ] Watch Tavily credit usage; reduce queries/results or raise the cache TTL if needed.
- [ ] Test: sign up and confirm email, sign in, generate a plan as a guest and try Save, sign in
      and see it saved, open My Trips signed out and signed in, and load hotel/transport/food
      with and without a Tavily key.
- [ ] Test RLS with two accounts (see above).
