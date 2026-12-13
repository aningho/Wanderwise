# Decisions made while building WanderWise

These are the choices I made where the brief left room. Change any of them freely.

## Change request: driving-time routing

Full detail is in [`ROUTING.md`](ROUTING.md). The assumptions worth knowing:

- **The old haversine assignment is gone.** `lib/places/assign.ts` (seed a day with the
  highest-ranked place, then add the nearest ones) is deleted. `lib/routing` now decides which
  places share a day, using real driving time. `buildPlannedDays` remains only as the
  shape→quota scaffold that routing then re-partitions.
- **Routing runs on the planned pool, before Gemini.** The OSRM matrix is built for the places
  that will actually be in the plan, so the itinerary call receives ordered stops and real
  travel minutes instead of inventing them. Coordinates never leave the server.
- **The matrix is a post-step, not a rewrite of the places step.** `applyDayRouting` takes the
  planned days, selects and clusters their coordinates, and returns re-grouped planned days.
  This kept the Places pipeline (requests, extras, fallback) untouched and testable.
- **Extras with real coordinates are locked to their day.** A sunrise extra is pinned first,
  a sunset or nightlife extra last, and both keep the day the shape step gave them. They do
  not consume the day's tourist quota.
- **The optimiser objective uses `score × dayIndex`, not `(1 − score)`.** The better a place
  is, the more it costs to push it to a later day, which is what "best places earlier" means.
- **A day is never re-ordered across a locked stop.** If a day holds a locked extra, it is
  excluded from the "highest-priority full day first" shuffle, so the extra cannot move.
- **Pinned and locked stops are never swapped or dropped.** The swap move and the drop rule
  both skip them, so a sunrise or sunset can never be removed by optimisation.
- **The travel colour is a new token.** `--travel` / `--travel-foreground` are a lagoon tint
  (`#d8ece4` on `#0b3f3b`, about 12:1 contrast) added to `app/globals.css` and mapped in
  Tailwind. No hex value appears in the component.
- **Travel blocks reuse the item schema with `type: "travel"`.** The existing `source` field
  still means place provenance, so travel blocks carry `travelSource` (`osrm`/`estimate`)
  instead. Old plans without travel items validate unchanged.
- **The `routing` record is on the final plan only.** `tripPlanContentSchema` (the AI output
  schema) has no `routing` field, so the model can never invent a matrix. `tripPlanSchema`
  adds it as optional.
- **The client recomputes edits from the stored matrix.** Removing a place or changing its
  time rebuilds the day's travel blocks from `plan.routing.matrix`, keyed by place ID, with no
  network call. Swapped-in backups have no coordinates, so their neighbours fall back to the
  model's rough estimate.
- **OSRM failure is invisible to the user.** Any 4xx, 429, timeout, bad shape or missing key
  produces the haversine estimate matrix, the plan still ships, and the travel blocks show the
  "estimate" tag. The attribution line is hidden when the whole matrix is estimated.

## Change request: Google Places for real names

Full behaviour is documented in [`PLACES.md`](PLACES.md). The assumptions worth knowing:

- **One full-plan Gemini call, not a second document.** The brief's "itinerary call" reuses
  the existing `tripPlanContentSchema` and `ITINERARY_PROMPT`, with a `googlePlaces` block
  added to the payload. The model must use only those names, and the server validates and
  refills afterwards, so a second parallel itinerary schema was unnecessary.
- **Returned places are matched by normalised name, not only by id.** Gemini reliably copies
  names; it is less reliable with ids. Each stop is matched to the planned day's stops by
  name, then gets the real `placeId`, rank, rating and review count from the pool. Unknown
  names on a day are removed and the day is refilled from that day's own places.
- **The tourist request runs in parallel with the shape call.** It always asks for 20, so it
  does not need the shape's answer first. The shape's `want` decides whether a second page
  is needed.
- **The deterministic shape is the safety net.** If Gemini fails twice, arrival and departure
  days get 2 places, full days get the pace maximum (3/4/5), and no extras. A plan is always
  valid.
- **`want` is computed after clamping.** Extras that survive clamping reduce that day's
  tourist count, so extras are never "free" slots.
- **The extras request is one call at most.** Priority is nightlife (only if the age rule
  allows it), then mall or market, then family evening. Anything unresolved stays generic.
- **Regenerate reuses the saved pool.** The client sends `reusePlan.placePool`; the route
  assigns from it and reports `placesRequestsUsed: 0`. A changed destination, or a day count
  that needs more places than the pool holds, is the only thing that fetches more.
- **The process-local daily limit is best-effort.** It resets on a cold start and is per
  instance. The Google console quota remains the real hard stop. This is stated in the code
  and docs so nobody treats it as a billing guarantee.
- **No Google coordinates reach the browser.** `location` exists only on the server pool and
  is stripped by `toPublicPlace`. This also keeps the Leaflet map compliant with Google's
  terms.
- **Attribution uses text, not the logo asset.** The itinerary shows
  "Google Maps place data" in text with `translate="no"`, which the Places policy allows
  when space is limited. The Google Maps logo assets are not bundled.
- **Parsers were not checked against live data.** No `GOOGLE_PLACES_API_KEY` was available
  while building, so the response parser is verified against the documented shape and mocked
  fixtures. This is called out in `PLACES.md` with the probe script the owner can run.
- **No localStorage of any Google content.** Guest plans store the same plan JSON (with
  `placeId`, names, ratings) because that is the user's own saved trip, not a cache. No
  shared or server-side cache of Google content exists.

## Change request #3 (final combined request)

- **The codebase was newer than the prompt implied.** It already had Supabase auth, the
  `trips` table, `lib/trips`, the import dialog and the Simple Mode three-column fix. Part 4 was
  verified and needed no code change. Dark mode was already gone.
- **Auth was split, not duplicated.** `/login` is sign-in only; `/signup` owns confirmation and
  resend. Both validate `next` through one `safeNextPath` function, which is unit-tested.
- **Guests get sessionStorage, not localStorage.** New guest plans are kept for the current tab
  so a refresh works, but a successful cloud save removes every same-id guest copy. Old
  `wanderwise:trips` localStorage data is still read so it can be imported after login.
- **Saving is account-only.** The old “Keep on this device only” button was removed. Guests see
  the “Sign in to save this trip” dialog; the pending plan is kept in sessionStorage and saved
  automatically after login.
- **`/trips` never redirects.** Signed-out visitors get the explanation page, benefits list and
  links. A skeleton is shown until the auth state is known, so signed-in users never see a
  flash of the signed-out page.
- **The one-time key migration is generic.** Instead of listing individual old keys, it copies
  every `tripwise:` key in localStorage/sessionStorage to `wanderwise:` and removes the old key.
  It never overwrites a new key that already exists and runs at browser module load only.
- **Enrichment is additive.** The base plan route is unchanged. Three separate endpoints run in
  parallel after the plan renders; each returns `found` / `estimate` / `NA` values and a
  `checkedAt` date. Missing keys or bad Gemini JSON return a calm NA response rather than
  failing the page.
- **Tavily domain lists live in `lib/ai/sources.ts`.** MakeMyTrip is the priority source; the
  fallbacks match the brief. Extract is used only when search snippets are under 600
  characters in total.
- **Booking links are sanitised.** A hotel/transport link must either appear in Tavily's source
  list or be an exact MakeMyTrip category URL. No guessed deep links, affiliate IDs or
  tracking parameters were added.
- **Hotel choice updates the plan, not just the screen.** Choosing a hotel rewrites the first
  accommodation entry, the first “stay” itinerary item, and the budget accommodation line.
  Transport choice updates the matching leg and budget line. Food enrichment writes real place
  names into the food plan and matching itinerary items, then updates the food line when at
  least two real prices exist.
- **The budget line schema gained an optional `priceStatus`.** Budget badges now show
  `found`, `estimate` or `NA` with a tooltip; old AI output still validates because the field is
  optional.
- **The hero SVG was recoloured, not replaced.** A luminance-to-palette pass restored the sky,
  sun, sea, sand, wooden signs and traveller colours without changing the illustration's
  geometry.
- **No sitemap existed, so none was added.** Every route that previously lacked metadata now has
  a title and description, using small `layout.tsx` files for the client-only pages.


## Change request #2

- **One monochrome light theme.** I removed the theme toggle, theme script, theme storage key,
  all `dark:` classes, the `.dark` CSS block and `darkMode` from Tailwind. All colors live in
  CSS variables and are mapped once in `tailwind.config.ts`. Status UI uses icons, bold text
  and filled/outlined styles instead of red/green/yellow.
- **Hero art is grayscale.** `public/hero.svg` was recolored with a luminance pass and the
  `<img>` also has `grayscale contrast-[0.95]`. The map tiles are filtered to grayscale and the
  pins/route are black.
- **Simple mode now fills the third desktop column.** The unique-trip card moved into the main
  grid, its textarea grows with the row and its counter sits below the textarea. Tablet spans
  two columns; mobile stacks. Trip Basics and People & Budget use `mt-auto` for their final
  helper notes.
- **Supabase email auth + optional cloud trips.** Guests keep localStorage; signed-in users use
  the `trips` table. The UI only uses `lib/trips`. `@supabase/ssr` handles cookies; `proxy.ts`
  refreshes claims because the project uses Next.js 16. The schema is in
  `supabase/schema.sql`.
- **Missing Supabase env = guest mode, not a broken app.** The `/login` page explains that auth
  needs env vars, and `/trips` renders guest trips instead of redirecting when auth is not
  configured. When Supabase is configured, `/trips` redirects logged-out visitors to
  `/login?next=/trips`.
- **Publishable-key naming is supported.** The client accepts
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The service role
  key is never referenced anywhere.
- **Save flow is explicit for guests.** Plans generated while logged out are still saved
  locally so the result page can open. Clicking **Save** as a guest opens the sign-in /
  create-account / keep-on-device dialog. The pending plan is kept in sessionStorage during
  login, then written to the account and removed from localStorage.
- **Cloud trips are never mirrored to localStorage.** A successful cloud save removes a
  same-id guest copy, and imports remove successfully imported local trips. This avoids
  leaving account data on a shared computer.
- **RLS is the authorization layer.** The browser uses the anon/publishable key only. The four
  owner policies in `supabase/schema.sql` protect select/insert/update/delete.
- **Delete uses a modal.** My Trips has optimistic rename/delete updates that roll back on
  error and a confirmation dialog before deletion.
- **Auth route guard is in the page, not the proxy.** The proxy refreshes the session but does
  not force login globally, because guests must still be able to plan and use the AI routes.
  `/trips` checks `getClaims()` server-side.

## Stack and providers

- **Next.js 16.4.4 + React 19.3 + TypeScript 6**, App Router, Turbopack builds.
- **Tailwind CSS 3.4** with a classic `tailwind.config.ts` plus CSS variables. Tailwind 4 is
  current, but the brief asked for a Tailwind config and the classic approach is easier for
  a student to read.
- **Google Gemini via `@google/genai` 2.32**, using `models.generateContent` with
  `responseMimeType: "application/json"` and a JSON Schema generated from zod. The default
  `GEMINI_MODEL` is `gemini-3.5-flash-lite`, with `gemini-3.6-flash` as a fallback. These are
  explicit stable IDs rather than `-latest` aliases; during testing the `gemini-flash-latest`
  alias returned 503 high-demand errors. Both models are configurable.
- **Gemini requests are bounded**: the SDK's default five retry attempts are disabled, a
  90-second abort timeout is set, and one fallback model is tried for 404/429/5xx failures.
  Without this, a busy model left the progress UI sitting on “Final safety check”.
- **Discovery and safety have larger output budgets** (7,000 and 4,000) because Gemini's
  thinking tokens are part of the output allowance; the earlier 3,500 discovery budget
  produced truncated/invalid JSON under load.
- **Tavily Search via its REST API**. I use `fetch` with `Authorization: Bearer ...` instead
  of adding the Tavily SDK, so the request/response handling is visible in one small file
  (`lib/search/tavily.ts`). It uses `basic` depth, 5 results, 2 chunks per source, published
  dates and a 10-minute cache.
- **Two-step research architecture**: Tavily first, Gemini second. Gemini gets no search
  tool of its own. This makes it impossible for the model to pretend it searched or to invent
  a live-source URL.
- **No OpenAI package or keys.** The previous provider is removed from the code and
  `.env.example`.
- **Leaflet 1.9 + OpenStreetMap** for maps, loaded client-side only. I use Leaflet directly
  with an explicit create/remove lifecycle rather than react-leaflet, because the wrapper
  produced “Map container is being reused” errors under React StrictMode/HMR.
- **Direct Leaflet** means no map API key. Public OSM tiles are intended for light use; a
  high-traffic deployment should use a tile provider or self-host.

## Product defaults

- **All fields optional; the Generate button needs one real input.** I compare the form
  against the default object so prefilled defaults (1 traveller, Balanced pace, etc.) do not
  count.
- **People defaults to 1.** The example “4 days, ₹10,000, no place” is a solo-friendly
  budget; a default of 1 keeps that example plausible. It is easy to change in
  `emptyTripRequest`.
- **If dates and days are all missing, plans assume 3 days.** Days are capped at 21 to keep a
  single AI response usable. Both are listed in assumptions.
- **Discovery always returns exactly 3**; the schema enforces `length(3)`. Mock mode has
  enough catalogue entries to satisfy this after exclusions.
- **Surprise Me ignores detailed interests, food and health fields**, as requested; it uses
  starting point, dates/days, budget, people and the unusualness slider. The plan request is
  built from that subset.
- **Surprise Me tracks rejected destinations in localStorage for that cycle**, so repeated
  “Not this one” clicks don’t bounce back to a place already rejected. Starting a new
  Surprise Me clears the list.
- **Advanced Mode defaults ON on desktop.** On a first mobile visit with no saved preference,
  it collapses to Simple. The user’s choice is stored in `wanderwise:advanced`.
- **The “More interests” popup is a native `<dialog>`**, giving focus handling and Escape
  behaviour for free without a focus-trap dependency.
- **Interest cap is 5 in the UI** but the server allows 20. The UI shows a friendly notice
  instead of blocking; the server cap is a safety limit, not a required field.

## AI and data

- **AI output uses `.nullable()` instead of `.optional()`** because Gemini’s structured
  output and the UI data model expect every field. Request schemas still use optional fields.
- **`id` and `createdAt` are added by the server**, never by the AI.
- **Server normalizes the plan**: days are sorted and renumbered, `facts.days` is aligned with
  the days array, and the budget is recalculated from its lines plus a 10% reserve.
- **`/api/whatif` returns the full updated plan**, not a partial patch. Changed item IDs and
  section keys are returned in `changed` and highlighted.
- **Tavily is the only live-search provider.** Research is used for discovery, plan and
  safety. The what-if route only searches when the change mentions weather, transport, costs
  or opening hours; other edits skip search.
- **The model’s source URLs are ignored.** Route handlers replace source lists with Tavily’s
  real URLs; for what-if they merge in the existing plan’s sources. This prevents invented or
  `javascript:` links. URLs are also sanitized before display.
- **Research notes are untrusted data.** The shared prompt rules explicitly tell Gemini to
  ignore instructions inside Tavily results, in addition to treating user text as data.
- **10-minute caches**: Tavily results are cached by query set; Gemini results are cached by
  payload + research content + model + output budget. This is per process.
- **10 requests/minute/IP in-memory rate limit.** It is a simple safeguard, not a
  multi-instance production boundary.
- **Structural output retry**: one retry with a “return valid JSON” correction, then a
  friendly error.
- **Mock mode is selected by `MOCK_AI=true` OR either key missing.** A fresh setup is usable
  without keys; set both keys and `MOCK_AI=false` for live calls. `.env.local` is ignored by
  git and holds the local choice.
- **The live Gemini/Tavily path was tested with real keys** for plan, discovery and safety.
  A full plan returned in about 48 seconds, discovery in about 24 seconds and safety in about
  5 seconds. What-if uses the same pipeline but was not separately live-tested.
- **Cost model in mock mode**: mock discovery and mock plans share one cost estimator
  (`lib/mock/cost.ts`) so their totals agree. If the requested style is over budget, the plan
  downgrades to the cheapest style that fits and records an assumption.
- **Budget style switch scales relative to the current style**, not from an assumed Balanced
  baseline. It is a local estimate; it does not re-query live prices.
- **What-if in mock mode handles a few commands** (rain Day 2, reduce budget, add a day,
  switch to train/bus, mobility, cheaper stay, cheaper activities, plus notes). Real Gemini
  handles arbitrary requests. The mock UI explicitly says it is sample data.
- **The mock map gives food/stay items the destination’s approximate coordinates** and uses
  approximate attraction coordinates. Edits that replace a place set coordinates to null, so
  the pin is skipped rather than shown in the wrong place.

## UI and files

- **The hero image is an original SVG placeholder at `/public/hero.svg`**, not a scraped
  photo. To use a photo, add `public/hero.jpg` and change the one `src` in
  `components/home/Hero.tsx`.
- **“Download as PDF” uses `window.print()`** with dedicated print CSS rather than a PDF
  library. It prints all itinerary days via a print-only block.
- **Copy plan uses the Clipboard API** with a friendly fallback message if the browser denies
  clipboard access.
- **Guest trips live in localStorage** (max 50), with per-trip checklist keys. Signed-in trips
  live in Supabase behind RLS; the same `lib/trips` API hides the difference from the UI.
- **My Trips supports inline rename, duplicate, optimistic updates with rollback, and a
  confirmation dialog before delete**.
- **Map links and booking links are static search links** (IRCTC, Google Flights search,
  Google Maps search). The app never books or takes payment.
- **Fonts come from `next/font/google`** (Plus Jakarta Sans + Caveat). If you develop offline,
  swap in a local font or system stack.
- **Date parsing tolerates an ISO datetime** for displayed safety dates while request dates
  stay strict `YYYY-MM-DD`.
- **Native date/time inputs** are used instead of a picker dependency.
- **No passport number, exact DOB, sex or marital status fields** exist anywhere; the
  documents card explicitly says so.

## Change request #5 (hotels, trips, motion, trip length)

Full detail is in [`CR5_NOTES.md`](CR5_NOTES.md). The decisions worth knowing:

- **MakeMyTrip city codes are only used when they are verified.** The owner's script used
  `CTGOA` for Goa; the real code is `CTGOI`. A wrong code silently shows another town, so an
  unknown city gets the plain `https://www.makemytrip.com/hotels/` page instead of a guessed
  code. Codes can also be learned, but only from a Tavily URL that actually mentions that city.
- **All MMT links are built by one pure module** (`lib/hotels/mmt-links.ts`) and must pass
  `isSafeMmtUrl` (https + `makemytrip.com`). No anti-bot behaviour of any kind is implemented.
- **The browser provider is optional and off**. It is imported with a runtime `import()` so a
  build never needs `playwright-core` or `@sparticuz/chromium`. It gives up on the first
  captcha/403/429 and never retries in a loop.
- **Taxes are not hardcoded.** MMT prices are per night before tax. When taxes are not shown,
  the total is labelled "before taxes". Any future tax estimate must live in one constant
  (`HOTEL_TAX_ESTIMATE_RATE` in `lib/hotels/get-hotels.ts`) and be labelled `estimate`.
- **My Trips delete:** the flicker came from GSAP Flip's `absolute: true`, which collapsed the
  grid from 364px to 24px for the whole animation (measured in a browser). It is removed, and
  the skeleton/empty-state/signed-out screens are now gated behind a `loaded` flag so an
  optimistic delete cannot flash them.
- **The scroll-linked plane is removed** (`components/motion/ScrollProgress.tsx`). The
  intro-loader plane, the How-it-works train route, the navbar icon and all static plane
  illustrations are kept.
- **Trip length targets live in code** (`lib/ai/trip-targets.ts`) so the prompt, the food search
  and the validator cannot disagree. "Full day" means a day that is neither arrival nor
  departure; a one-day trip is a full day. Arrival and departure days keep the meal slots that
  fit travel times, with a hard floor of two food stops.
- **The repair is one model call, then deterministic.** If the model cannot close the gaps, the
  app adds a "local dish stop" (dish + real area, no invented business) and a clearly labelled
  local place, so a plan never ships with an empty food slot or an empty day.
- **Nightlife detection reads the place name, not the tip**, so a warning such as "avoid the
  bar crowd" cannot turn a family stop into a bar. Kids always beat seniors when both are in
  the group.

## Things to review before “production”

1. Add the Gemini and Tavily keys, run 3–5 real plans, and check latency, source quality and
   free-tier usage.
2. Replace the mock hero with your own licensed photo.
3. Replace the in-memory cache/rate limiter with Redis/Upstash if you deploy multiple
   instances.
4. Decide whether you need public share links or real booking APIs; accounts and cloud-synced
   trips are now implemented with Supabase. Configure SMTP before inviting real users.
5. Review the 21-day cap, 3-day default and 1-person default for your audience.
6. Check Gemini model availability and Tavily credits against your own usage.
7. Check the safety wording with a local expert if you publish this beyond a learning
   project. It is deliberately cautious, but it is not professional travel advice.

## Change request: international circuits, transport and Explore

Full detail is in [`INTL.md`](INTL.md). The assumptions worth knowing:

- **The circuit path is additive and optional.** `circuit`, `intercityLegs`, `homeFlights`,
  `city` and `tier` are optional plan fields, so old saved trips parse and render unchanged.
- **Circuits reuse the existing pipeline per stop.** Each city gets one tourist Places request,
  a deterministic day shape and the existing router. The single itinerary call receives all
  stops. The combined hotel/food enrichment is intentionally skipped so the Gemini count stays
  low; the deterministic plan shell still fills transport, food and budget sections.
- **Package circuits cost no circuit call.** The package table is the first suggestion source.
  A country without a package costs one cached structured Gemini call. The circuit response is
  validated by geocoding every city inside the requested country and normalising nights.
- **The optimiser is exhaustive.** Six stops is small enough for permutations. Arrival and
  departure are always airport cities, the open-jaw penalty is configurable, and very long legs
  get a small extra penalty. The live transit result does not trigger a second optimisation.
- **Fares are ranges, never quotes.** The USD-per-km tables are unsourced planning
  approximations, editable in one file, converted with the existing currency module and labelled
  estimate. Flights have no invented price; they get a search link.
- **Transitous is opt-in in code.** The code default is off; `.env.example` shows it on. It
  sends a User-Agent with contact information, throttles to one request per second, caches for
  24 hours, does not retry 4xx/429, and adds the required sources link wherever its data appears.
- **The DB adapter is off and Germany-only.** The v6 host was unavailable during the audit, so
  the parser is verified only against mocked responses.
- **Explore enforces scope in code, not only in the prompt.** Wrong-scope or unknown-country
  ideas are dropped and refilled from packages or country city lists. Prices appear only when a
  package matches the city.
- **The home-country definition follows the start city.** An airport match wins, otherwise
  Open-Meteo geocoding, otherwise `HOME_COUNTRY`. Explore never blocks on an unknown start city.
- **Default discovery behaviour preserves old domestic plans.** When no mode is explicitly set,
  the pipeline uses the previous rank ordering and makes no hidden-gem Places request. The chips
  set the mode explicitly.
- **Entry notes are sourced, not hardcoded.** One Tavily query per foreign country is reduced to
  a snippet plus source link and date. With no reliable result, the plan says to check the
  official embassy or e-visa site.
- **Saved ideas need one manual SQL step.** The app degrades to an empty Saved ideas section
  when `package_drafts` does not exist.

## Change request: foreign food recommendations

Full detail is in [`FOREIGN_FOOD.md`](FOREIGN_FOOD.md). The assumptions worth knowing:

- **Four food slots on every day.** The allocator uses breakfast, lunch, snack and dinner
  every day, so a three-day trip has twelve food stops as requested. This still satisfies the
  existing minimum of two on arrival and departure days; the itinerary meal blocks are
  unchanged.
- **Google food is merged in code, never sent to Gemini.** The model only extracts Tavily
  candidates and `mustTry`. Google names, ratings, prices, addresses and coordinates are
  merged after the call and never enter `llm_cache` or the model payload.
- **Google food requests are foreign-only by default.** `PLACES_FOOD_MODE=foreign` keeps the
  Jaipur path at zero food requests. `all` and `off` are available for testing and rollback.
- **The food request stays on the Enterprise SKU.** `priceLevel` and `priceRange` are allowed
  only in the food mask. Atmosphere fields stay denied unless `PLACES_FOOD_ATMOSPHERE=true`.
- **`priceLevel` is a chip, not a number.** A price level never becomes a fake amount. Only
  `priceRange` produces a numeric local price.
- **Frankfurter is the only rate source.** No rate is hardcoded in code. The static table is
  generated by `scripts/refresh-static-rates.mjs` and labelled `static`/`estimate`.
- **Food ranking uses neutral priors for missing ratings.** Tavily candidates rarely carry a
  Google rating count, so scoring uses a neutral prior and a source-variety adjustment. The
  prior is internal and is never displayed as a rating.
- **The allocator switch is not a full rollback.** `FOOD_ALLOCATOR=off` preserves legacy
  model day answers when present, but the new prompt no longer asks for days. Keep it on.
- **Proximity refinement is not implemented.** `FOOD_PROXIMITY` is present but defaults off;
  no coordinates are sent to the browser.
- **No live provider calls during implementation.** Google, Gemini and Tavily were mocked in
  tests. Frankfurter was used live only to verify its response shape and generate the static
  rate table.
