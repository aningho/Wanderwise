# WanderWise

WanderWise is an AI travel planner built with **Next.js App Router + TypeScript + Tailwind CSS**.
It turns a few optional preferences into destination ideas or a complete day-by-day plan, with
budget, safety, a checklist, a map, live hotel/transport/food enrichment, and editing tools.

The app was formerly TripWise. Existing `tripwise:*` browser data is migrated to
`wanderwise:*` automatically on first load.

---

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The app works in mock mode without API keys, marked with a
“sample data” badge.

```bash
npm run build
npm run lint
npm run typecheck
npm test
```

### Environment variables

Copy `.env.example` to `.env.local` and fill in what you need:

```env
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODEL=gemini-3.6-flash
TAVILY_API_KEY=
# Optional: HasData Google SERP / Google Flights (server-only)
HASDATA_API_KEY=
MOCK_AI=false
NEXT_PUBLIC_APP_NAME=WanderWise
NEXT_PUBLIC_SITE_URL=https://wanderwise-q2pe.vercel.app

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
# Or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

The Gemini and Tavily keys are server-only. Supabase’s public URL/key are browser-safe; **never**
put a service role key in this project. `.env.local` is gitignored.

---

## Theme: restored sky-blue and violet

The app has one light theme. Dark mode remains removed.

The palette comes from the pre-monochrome commit and is controlled by CSS variables in
`app/globals.css` and Tailwind tokens in `tailwind.config.ts`:

| Token | Value | Used for |
|---|---|---|
| `--bg-from` / `--bg-via` / `--bg-to` | `#DFF2FF` → `#E9E3FF` → `#FBFAFF` | Page gradient |
| `--surface` | white glass at ~70% with blur | Cards, nav, dialogs |
| `--text` | `#0F1B4C` | Headings and body |
| `--text-muted` | `#55618A` | Helper text |
| `--primary` | `#5B4BFF` | Primary buttons, selected chips, tabs, sliders |
| `--primary-hover` | `#4F46E5` | Hover |
| `--primary-foreground` | `#FFFFFF` | Text on violet |
| `--accent-soft` | `#EDE9FF` | Tinted cards and icon tiles |
| `--ring` | `#5B4BFF` | Focus rings |

Status colors are restored too: green for success/within budget, amber for warnings and
estimates, and rose for errors. Icons accompany the colors. The hero SVG is colorful and the
Leaflet tile layer is no longer grayscale. The login, My Trips, dialogs, toasts and avatar
menu use the same palette.

---

## Routes

| Route | Purpose |
|---|---|
| `/` | Home: hero, feature strip, how it works and CTA. **No form.** |
| `/planner` | The full planner form and generation controls |
| `/discover` | Latest three destination recommendations |
| `/plan/[id]` | Full plan and live enrichment sections |
| `/trips` | Signed-out explanation, or the signed-in My Trips library |
| `/login` | Sign in only |
| `/signup` | Create account only |
| `/forgot-password`, `/reset-password` | Password recovery |
| `/auth/callback` | Supabase email-link code exchange |
| `/explore`, `/safety`, `/about` | Supporting pages |

Each page has its own metadata. `app/sitemap.ts` publishes the public pages.

---

## AI and live enrichment flow

### Base plan

```
Browser → /api/plan → Tavily research → Gemini structured JSON → zod → plan
```

Gemini has no built-in web search. Tavily research is passed in as untrusted data, and the
server replaces model-generated source URLs with Tavily’s real source list. The existing
10 requests/minute/IP limit still applies.

### Enrichment endpoints

After the quick plan appears, the result page calls four separate endpoints in parallel:

- `POST /api/enrich/hotels`
- `POST /api/enrich/transport`
- `POST /api/enrich/food`
- `POST /api/enrich/weather` (Open-Meteo, no key)

Each endpoint:

1. Builds focused queries from the request and plan.
2. Tries the priority domains in `lib/ai/sources.ts` first.
3. Falls back to the configured alternates, then general search for food.
4. Optionally uses Tavily **Extract** when snippets are too short.
5. Sends only trimmed research to Gemini with a strict JSON schema.
6. Validates every item’s `sourceUrl` against the actual Tavily result URLs.
7. Returns `found`, `estimate` or `na` values and a safe booking link.
8. Caches the result for 30 minutes and sets `maxDuration = 60` for Vercel.

If Tavily, Gemini or the schema fails, the endpoint returns an empty `live: false` payload
with a note. The UI shows “NA” and a Retry button; it never crashes.

### Domain lists

Edit **one file**: [`lib/ai/sources.ts`](lib/ai/sources.ts).

- Hotels: open-web search plus MakeMyTrip, Booking, Agoda, Goibibo, Tripadvisor, OYO,
  Trivago, Expedia and Hostelworld; review articles from the open web are used for highlights.
- Trains: MakeMyTrip first; Ixigo, ConfirmTkt, RailYatri and IndianRail as fallbacks.
- Buses: MakeMyTrip first; RedBus and AbhiBus as fallbacks.
- Food: Zomato, Tripadvisor and Swiggy, then general food blogs.

MakeMyTrip pages are dynamic. Search snippets often omit live prices. WanderWise only uses
what Tavily returns, so hotel cards can legitimately show **NA** instead of a guessed price.
We do not scrape around logins/captchas or construct guessed MakeMyTrip deep links. The safe
fallback links are plain category pages from the same file.

### Booking links

- Specific links come from Tavily’s returned source URL.
- If there is no specific link, the UI uses the plain MakeMyTrip category page.
- All outbound links use `target="_blank"` and `rel="noopener noreferrer sponsored"`.
- WanderWise never sells tickets or takes payments.

### Tavily credit usage

A single plan can use roughly 6–12 Tavily searches across the three enrichment endpoints,
plus optional Extract credits. To lower usage:

- Reduce `MAX_RESULTS` or the query lists in `lib/ai/enrichment.ts`.
- Increase `ENRICHMENT_TAVILY_TTL_MS` in `lib/search/tavily.ts` (currently 30 minutes).
- Turn `MOCK_AI=true` for development.
- Do not press Refresh/Retry repeatedly; both search and final results are cached.

### UI choices

- Hotels: Budget / Best value / Comfort cards, star icons, rating and review count, amenities,
  2–3 pros/cons, price per night and total, source/date, Book and Choose actions. The best-value
  hotel is selected by default; choosing a hotel updates the budget table.
- Transport: a comparison table with mode, name, times, duration and fare; train fares by class;
  cheapest/fastest tags; Book and Choose actions; return options when round-trip data is found.
- Food: real places under each day/meal, area, what to order, veg/non-veg, price, Maps link and
  local must-try dishes. A button can apply an approximate food total to the budget.
- The itinerary shows the chosen hotel and food names.
- Missing values display as **NA**, never as invented data.

### Vercel duration

The enrichment routes use `export const maxDuration = 60`. Check your Vercel plan’s function
duration limit before relying on that value; Hobby projects may have a lower effective cap.
The base plan route still uses 120 seconds, as before.

---

## Supabase setup

1. Create a project at <https://supabase.com/dashboard>.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
3. Copy the project URL and anon/publishable key.
4. Add them to `.env.local` and to Vercel.
5. In **Authentication → URL Configuration**:
   - Site URL: `https://wanderwise-q2pe.vercel.app`
   - Redirect URLs: `https://wanderwise-q2pe.vercel.app/**` and
     `http://localhost:3000/**`
6. In **Authentication → Providers → Email**, keep Email enabled. You can disable “Confirm
   email” while testing.
7. Rename “TripWise” to “WanderWise” in the confirmation, magic-link and reset-password email
   templates.
8. Configure custom SMTP before real users arrive. Supabase’s built-in sender has a low hourly
   limit.

### Auth and guest behavior

- `/login` and `/signup` are separate pages; no tabs.
- Both preserve a validated `next` path (single leading `/`) and default to `/trips`.
- Sessions use `@supabase/ssr` cookies. Next.js 16 uses `proxy.ts` with `getClaims()`.
- `/trips` no longer redirects instantly. Signed-out visitors see a glass explanation page,
  benefits, Sign in / Create account buttons, and a note if legacy local trips exist.
- A signed-out visitor can generate and view a plan; it is kept in **sessionStorage** for that
  browser tab only. The Save button opens a “Sign in to save this trip” dialog with Sign in /
  Create account / Not now. There is no “keep on this device” option.
- After login the pending plan is saved to Supabase automatically and the user sees
  “Trip saved to My Trips.”
- Guests can still Copy and Download PDF.
- Legacy `tripwise:*` localStorage keys are migrated to `wanderwise:*` on first load. Legacy
  local trips are offered for import after login.
- Cloud trips are removed from browser storage after a successful save.

### RLS test

1. Save a trip as user A and copy the `/plan/<uuid>` URL.
2. Sign in as user B in another browser profile.
3. Open A’s URL: it shows **Trip not found**.
4. As B, run:
   ```js
   const { data } = await supabase.from("trips").select("*").eq("id", "A_TRIP_ID");
   console.log(data); // []
   ```

---

## Project structure

```
app/
  api/                     plan, discover, safety, whatif and enrich/* routes
  auth/callback/           Supabase code exchange
  planner/                 planner page
  login/, signup/          separate auth pages
  plan/[id]/               result page
  trips/                   My Trips gate
components/
  auth/                    AuthProvider, sign-in, sign-up, legacy import
  plan/                    result sections, enrichment UI, map, budget
  home/, layout/, planner/, discover/, trips/, ui/
lib/
  ai/                      Gemini, Tavily orchestration, sources, enrichment
  search/                  Tavily Search + Extract REST client
  supabase/                browser, server and proxy clients
  trips/                   cloud, session and legacy-local storage modules
  schemas/                 zod plan, request and enrichment schemas
  storageMigration.ts      one-time tripwise → wanderwise key migration
supabase/schema.sql        trips table, RLS policies, updated_at trigger
proxy.ts                   Next 16 session refresh
```

---

## Privacy and security

- RLS on `trips` permits each signed-in user to read/write only their own rows.
- No service role key is used anywhere.
- `.env.local` is gitignored.
- AI and Tavily keys are read only in server routes.
- Guest plans use sessionStorage, not localStorage.
- Sources are sanitized and item source URLs are checked against the actual Tavily results.
- No affiliate or tracking IDs are added; `NEXT_PUBLIC_AFFILIATE_*` is intentionally unused.
- Prices and availability are not guaranteed. The UI labels live values, estimates and NA.

---

## Manual steps checklist

- [ ] Add `GEMINI_API_KEY` and `TAVILY_API_KEY` in Vercel Project Settings → Environment
      Variables, then redeploy. Keep `MOCK_AI=false` for live data.
- [ ] Create a Supabase project and run `supabase/schema.sql`.
- [ ] Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) in Vercel and `.env.local`.
- [ ] Set Supabase **Site URL** to `https://wanderwise-q2pe.vercel.app` and add redirect URLs
      `https://wanderwise-q2pe.vercel.app/**` and `http://localhost:3000/**`.
- [ ] Rename “TripWise” to “WanderWise” in the Supabase confirmation, magic-link and
      reset-password email templates.
- [ ] Confirm the Email provider is enabled. Re-enable email confirmation for production.
- [ ] Add custom SMTP before real users; the built-in sender has a low hourly limit.
- [ ] Redeploy; verify `/`, `/planner`, `/login`, `/signup`, `/trips` and a plan URL.
- [ ] Test RLS with two accounts.
- [ ] Monitor Tavily credits and Vercel function duration; adjust result counts/cache if needed.
- [ ] Optional: replace `public/hero.svg` with a licensed photo and update the one `src` in
      `components/home/Hero.tsx`.

---

## Change request #4: providers, multi-city, strict budget and weather

### HasData (optional, server-only)

`HASDATA_API_KEY` is used by `lib/providers/hasdata.ts` with the `x-api-key` header. It is
never public. Confirmed costs from the HasData docs:

| Endpoint | Credits per successful call |
|---|---:|
| Google SERP Light | 5 |
| Google SERP full | 10 |
| Google AI Overview | 10 |
| Google Flights | 15 |

Transport enrichment makes at most **one** HasData Flights call per generated plan, only when a
flight mode is relevant, the key is set, both airport codes resolve, and the result is not
cached. Flights are cached for **60 minutes**. A small in-memory counter logs credits per plan
in development. See [`docs/HASDATA_SETUP.md`](docs/HASDATA_SETUP.md).

**Parser status:** HasData’s docs list parameters but not complete response examples. The SERP
and Flights parsers are tolerant and **unverified against live data** until
`npx tsx scripts/probe-hasdata.ts` is run with a real key. The app still works with Tavily only.

### Caching and provider caps

| Data | Cache | Cap per plan |
|---|---:|---:|
| Tavily research | 30 min | Existing query caps (at most 3 queries per research call) |
| Hotels / food | 30 min | 3 queries + optional Extract |
| Flights / trains | 60 min | 1 HasData Flights call; Tavily transport research |
| Weather | 6 hours | One Open-Meteo geocode + forecast |
| HasData SERP / AI Overview helpers | 30 min where cached | Not called by the current UI flow |

Independent enrichment requests run in parallel. Expensive sections load after the main plan;
they do not block the initial itinerary. Failed providers become `NA`/an empty result, never a
crash.

### Weather

Open-Meteo is free and needs no key. The itinerary shows a per-day chip with high/low °C, rain
chance, sunrise and sunset when the dates are inside its 16-day window. Outside that window the
result says so instead of inventing a forecast. The day timeline labels Morning, Afternoon,
Evening and Night, and shows opening hours/ticket price when the plan supplies them. The
itinerary prompt asks Gemini for the four blocks and a sunrise activity on suitable trips.

Weather is currently **presentation + prompt guidance**, not a full TypeScript re-planner. The
What-if flow does not yet automatically consume the weather facts, and there is no complete
`validateItinerary` correction loop.

### Strict budget

The form has a Strict Budget toggle in both Simple and Advanced modes. `lib/budgetEngine.ts`
contains `calculateBudget` and `autoFixBudget`; unit tests cover over/exact/impossible budgets,
per-person targets and three-round auto-fix. Strict display uses a **5%** reserve and zero
shopping unless explicitly requested. The result page shows the “Strict budget ✓” progress bar
and an over-budget message with two quick-fix actions.

The auto-fix helper is tested but is **not automatically applied** to the live plan yet. Discover
and Surprise Me do not yet filter destinations by minimum feasible cost.

### Multi-city and multi-country

The planner has a stops builder in both modes: 2–6 stops, city/country/nights, reorder buttons,
and “Let WanderWise choose the best order”. Duplicate adjacent stops and too many nights are
validated; too few days produce a gentle warning. One-way and round-trip semantics are passed to
the prompt. The result page shows a route overview from the saved stops.

The current plan generator still uses one structured Gemini call with the stop list rather than
the requested skeleton + parallel per-city calls. Intercity legs are prompted but not guaranteed
in every response. The “Other trips you could do in the same time” endpoint/section and live
currency/visa research are **not implemented in this pass**.

### Transport comparison

The Transport section now has Train/Flight/Bus summary cards, a mode switch, per-person and group
fares, cheapest/fastest labels, a selected-option line and the existing booking/status labels.
Train and flight data still come from one transport endpoint rather than separate lazy endpoints;
multi-city legs are not yet an accordion.

### Simple mode default

`/planner` now starts in **Simple** mode for everyone. The choice is stored under
`wanderwise:formMode:v2`; the old `wanderwise:advanced` key is intentionally ignored once, so an
old “Advanced” preference is reset.

### Manual verification for change request #4

- [ ] Create a HasData account, copy the key, add `HASDATA_API_KEY` to `.env.local` and to Vercel
      (Production and Preview), then redeploy.
- [ ] Run `npx tsx scripts/probe-hasdata.ts`; check the printed shapes and the credit balance.
- [ ] Tell me how many credits one real plan used; the in-memory log is only a guide.
- [ ] Confirm `TAVILY_API_KEY`, the Gemini key and the model names are still set in Vercel.
- [ ] Test a 3-stop Multi-City trip in Simple mode; open a hotel card and confirm the “Also check
      on” links, then check the route overview.
- [ ] Test a multi-country trip; verify visa/currency text is clearly marked as an estimate or NA.
- [ ] Test Strict Budget on with a very low budget; check the 5% reserve, progress bar and the
      over-budget message.
- [ ] Test a trip with a weather chip and a sunrise/sunset time; confirm the dates are inside the
      16-day window or the UI says typical/unavailable.
- [ ] Test the Train/Flight/Bus switch and choose one option; verify the budget updates.
- [ ] Test a rainy-day What-if and confirm it does not crash (full weather-aware re-planning is
      still a known gap).
