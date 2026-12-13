# International circuits, intercity transport and Explore

Audit recorded before any behaviour change, on branch `intl-circuits`.
The audit used the code at commit `654beea` and the installed versions in `package.json`.

## Current state

| Area | Finding |
|---|---|
| Multi-city stops builder | **Does not exist.** `TripRequest` has a single `to` string and an unused `travelType: "Multi-City"` option. The planner has no stops array, no add/remove stop control and no order control. |
| How stops flow | `PlannerForm` sends one `destination: { name: to }` to `/api/plan`. `generatePlan` runs one single-city pipeline: shape, Places, OSRM/routing, one itinerary call, one combined enrichment call. |
| Flight / transport enrichment | `lib/ai/enrichment.ts` runs one combined Gemini call over Tavily research. Transport options are `CleanTransport` with `direction: "outbound" \| "return"`, `mode: Train \| Bus \| Flight`, fare and source fields. The plan and budget use the deterministic `selectBudgetOptions` pick. No live schedule or fare provider exists; values come from Tavily research or `NA`/estimates. |
| Currency | `lib/currency/rates.ts` converts through Frankfurter v2 (`/v2/rate/{currency}/{home}`), caches 12 h by default, and falls back to the committed static table with source `static` (labelled estimate). `HOME_CURRENCY=INR` by default. |
| Explore | `app/explore/page.tsx` calls `runDiscover` → `POST /api/discover`. That route runs Tavily research (2 queries) plus one Gemini call and returns exactly 3 destination cards. There is no `/api/explore`, no scope filter, no start city, no package cards and no cross-user cache specific to Explore. |
| Home cards | `app/page.tsx` renders `Hero → PostcardScene → CrossingTicker → Statement → StackedFeatures → HowItWorks → CuriosityWall → Faq → HomeCta`. The new "Trips people love" row belongs between `PostcardScene` and `CrossingTicker`, before the interest ticker. |
| Planner prefill | **Does not exist.** The store starts from `emptyTripRequest`. `/planner` reads no query parameters; there is no `applyPresetToForm`. |
| Saved trips / sign-in dialog | `lib/trips` switches between Supabase and guest sessionStorage. The "Sign in to save this trip" dialog lives in `components/plan/PlanPageClient.tsx`; the pending plan is stored in `sessionStorage` under `wanderwise:pending-save`. My Trips is `components/trips/TripsPageClient.tsx`. |
| Supabase | Tables: `public.trips` (`supabase/schema.sql`); `public.llm_usage`, `public.llm_cache`, `public.places_usage` (`supabase/llm.sql`). No `package_drafts` table. |
| Packages / presets | No `lib/presets` module and no package data exists. |
| Geo | `lib/geo/countries.ts` exists (name, aliases, ISO2, currency, symbol, cities) and is used for foreign detection. There is no `region` field, no airports table, no geocoder and no travel estimate. |
| Intercity transport | No `lib/transport`. The only intercity data is the Tavily/Gemini transport enrichment above. There is no Transitous or DB client. |
| Gemini call shape | Happy-path plan budget: one itinerary call + one combined enrichment call. `LLM_MAX_CALLS_PER_PLAN` is the combined hard cap; the gateway also allows one repair, so 3 is the normal maximum. |
| Pricing | `lib/budget/compute.ts` is deterministic. Unknown categories are `na` and the UI prints "—", never ₹0. Currency conversion is only used inside enrichment. |

## Current env defaults

| Variable | Default | Notes |
|---|---|---|
| `PLACES_MAX_REQUESTS_PER_PLAN` | `3` | 1 tourist request + up to 1 extras request + 1 spare. |
| Tavily per-plan budget | No numeric env | `queriesForPlan` builds 3 queries; combined enrichment builds grouped hotel/transport/food queries (typically 6–10 searches). Tavily results cache for 30 minutes. There is no `TAVILY_MAX_QUERIES_PER_PLAN` yet. |
| `ITINERARY_DAYS_PER_CALL` | Does not exist | The itinerary is always one call for the whole trip. Chunking will be added for long multi-stop circuits. |
| `LLM_MAX_CALLS_PER_PLAN` | `3` | Itinerary budget = maxCallsPerPlan − maxEnrichmentCalls; enrichment budget = `LLM_MAX_CALLS_PER_ENRICHMENT` (default 1). |
| `PLACES_DAILY_LIMIT` | `30` | Process-wide/Supabase-shared soft daily cap. |
| `HOME_COUNTRY` / `HOME_CURRENCY` | `IN` / `INR` | Already present in `.env.example`. |
| `CURRENCY_CACHE_SECONDS` | `43200` | Frankfurter cache. |

## External providers to add (documentation checked before coding)

- **OurAirports**: the public domain CSV is published at
  `https://davidmegginson.github.io/ourairports-data/airports.csv` and documented at
  `https://ourairports.com/data/`. Columns used: `type`, `name`, `latitude_deg`,
  `longitude_deg`, `iso_country`, `municipality`, `scheduled_service`, `iata_code`.
  The generated `lib/geo/airports.json` is server-only.
- **Open-Meteo geocoding**: `https://geocoding-api.open-meteo.com/v1/search` with `name`,
  `count`, `language`, `countryCode`; results carry `latitude`, `longitude`, `country_code`,
  `name`, `country`. Licensed non-commercial, location data from GeoNames (CC BY 4.0);
  attribution will be added to the footer attribution line.
- **Transitous**: community-run, non-commercial, best-effort. MOTIS 2 endpoint
  `https://api.transitous.org/api/`; the plan endpoint takes `fromPlace`/`toPlace` as
  `lat,lng`, `time` as ISO date-time, `numItineraries`; an itinerary has `duration` (seconds),
  `transfers`, `legs[]` with `mode`, `agencyName`, `routeShortName`. A descriptive
  `User-Agent` is required and the sources page must be linked. Enabled only when
  `TRANSITOUS_ENABLED=true`, with one request per leg and a 24 h cache.
- **DB v6 REST**: the old backend is discontinued and the service currently returns an error
  page (HTTP 525 during this audit), with no uptime guarantee. The adapter stays **off** by
  default (`TRANSPORT_DB_PRICES=false`), is Germany-only, is tested with mocked responses and
  never retries on 4xx/429.

## Decisions already implied by the existing code

- The new circuit work is additive. Old saved trips have no circuit, intercity legs or
  discovery mode, so every new plan field will be optional.
- Google Places content (names, ratings, addresses, coordinates, reviews) stays server-only
  and is never cached, sent to Gemini or drawn on the Leaflet map. City coordinates from the
  airports table or Open-Meteo may be plotted.
- Package budgets are editable indicative defaults, not quotes.
- The exploration path must stay at 0 Google and 0 Tavily calls, with one Gemini call per
  uncached query and the existing shared LLM cache.

## What was built

| Area | Implementation |
|---|---|
| Geo data | `lib/geo/airports.json` (3,244 scheduled large/medium airports with an IATA code), pure airport helpers, Open-Meteo/GeoNames city geocoding with a seven-day in-memory cache, country regions, footer attribution. |
| Packages | 22 seeded packages with editable indicative budgets and extra-day rates, pure pricing, preset URL validation, Home row, customise dialog, planner prefill and banner. |
| Saved ideas | `supabase/package_drafts.sql`, `lib/drafts`, guest queue in sessionStorage, automatic save after sign-in, My Trips "Saved ideas" section. |
| Explore | `/api/explore`, one cached Gemini call, code-enforced scope counts, package and country fallbacks, airport-based travel estimates, start-city and scope persistence, 0 Google and 0 Tavily calls. |
| Transport | Estimator with editable fare tables, mode eligibility, minimum fares and INR conversion; Transitous MOTIS client with User-Agent, one-request-per-second throttle, 24 h cache and 4xx no-retry; optional Germany-only DB adapter; links; orchestrator; probe; leg UI. |
| Circuit | Package-first suggestion, one cached Gemini suggestion otherwise, geocode validation, nights normalisation, airport-aware brute-force order, open-jaw penalty, transfer-day capacity, per-city Places, one itinerary call, optional hidden-gem request, city labels, route strip and intercity blocks. |
| Discovery mix | Famous / Balanced / Hidden gems chips, gem scoring from rating and review count, 40th-percentile gem tagging, one optional extra Places request per stop, tiers in the itinerary payload and UI tags. |
| Budget and entry | Intercity and home-flight budget lines, upper range under a strict budget, NA never treated as free, one Tavily visa query per foreign country, source and date in the documents checklist, six-month passport reminder. |

## Caps and call counts

- `INTL_PLACES_MAX_REQUESTS_PER_PLAN` defaults to 8. A France circuit makes at most 3
  tourist requests plus up to 3 hidden-gem requests, then one itinerary call. It does not make a
  separate enrichment call, so the Gemini count is 1 (preset) or 2 (new country), below the cap.
- Tavily on a circuit is at most the one entry-requirements query. `INTL_TAVILY_MAX_QUERIES_PER_PLAN`
  is documented for future per-stop enrichment; current circuit code never approaches it.
- Transitous is capped by `INTERCITY_MAX_REQUESTS_PER_PLAN` (6). The France preset has 2 legs, so
  at most 2 provider requests.
- OSRM is one matrix attempt per city that has places (up to 3 for the France example), using the
  existing one-request-per-second limiter.
- Explore is one Gemini call per uncached query and 0 Google/0 Tavily calls. The shared cache key
  is `explore:v1:{normalized query}:{scope}:{homeCountry}` with a 24-hour TTL.

## Known limitations and decisions

- **The circuit path does not run the combined enrichment call.** It reuses the deterministic
  plan shell for hotels, transport and food so the Gemini count stays low and the plan always
  ships. The acceptance criteria do not depend on live hotel or restaurant enrichment, but this
  is a deliberate reduction from the Part 5.5 design. The per-city hotel and food enrichment can
  be added later without changing the circuit data shape.
- **Itinerary chunking is not implemented.** The repository never had `ITINERARY_DAYS_PER_CALL`
  and the existing gateway already bounds output and salvages truncated JSON. A circuit uses one
  itinerary call; very long circuits (many stops and places) may degrade to template text.
- **Real transit durations do not re-run the optimiser.** The optimiser uses estimator minutes.
  Transitous upgrades the displayed chosen leg, but the city order is not recomputed when a real
  duration differs by more than 40%. This avoids a second provider round; the trade-off is that
  an unusual live delay cannot reorder the circuit.
- **Home flights are NA with search links.** No flight fare provider is configured, so both
  directions are honest NA values with Google Flights links. The open-jaw note is shown when the
  arrival and departure cities differ.
- **No circuit map.** The route overview is text and chips. City coordinates are not plotted, so
  no Google coordinate ever reaches the browser. The existing Leaflet map remains single-city.
- **DB v6 REST documentation was unavailable.** The host returned HTTP 525 during the audit. The
  adapter is off by default, Germany-only, mocked in tests and never retried on 4xx/429.
- **Open-Meteo is non-commercial.** Its attribution is in the footer. The owner must review the
  current terms before any commercial deployment.
- **The default discovery mode is backward compatible.** When no mode is present (old saved
  request or a domestic plan that never touched the chips), the pipeline uses the previous
  popularity/rank ordering and does not make the extra hidden-gem request. Choosing Balanced or
  Hidden gems explicitly enables the new scoring.
- **Saved trips remain backward compatible.** `circuit`, `intercityLegs`, `homeFlights`, `city`
  and `tier` are all optional, so old plans parse and render unchanged.

## Observed transport coverage

`scripts/probe-transport.ts` was run once on 2026-12-13. It observed train data for Paris–Lyon,
Rome–Florence, Zurich–Geneva, Berlin–Munich, Barcelona–Madrid, Seoul–Busan, Tokyo–Kyoto and no
usable data for Bangkok–Chiang Mai and Hanoi–Da Nang. The exact table is in
[`TRANSPORT_COVERAGE.md`](TRANSPORT_COVERAGE.md). No wider coverage is claimed.

## Phase log

| Phase | Status |
|---|---|
| 0 Audit | Done (this file). |
| 1 Geo data and geocoding | Done. |
| 2 Package data and pricing | Done. |
| 3 Package UI, drafts and My Trips | Done. |
| 4 Explore API and page | Done. |
| 5 Transport estimator, providers and UI block | Done. |
| 6 Circuit planner and stream integration | Done, with the two limitations above (no combined enrichment, no re-optimise after live durations). |
| 7 Discovery mix | Done. |
| 8 Budget, entry notes, env, docs and QA | Done. |
