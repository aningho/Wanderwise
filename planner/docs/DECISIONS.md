# Decisions made while building WanderWise

These are the choices I made where the brief left room. Change any of them freely.

## Change request #3 (current)

- **Restored the pre-monochrome palette from git history (`43459ca`).** The sky/lavender page
  gradient, indigo/violet primaries, violet shadows, colorful hero SVG, violet map markers,
  restored budget-chart shades and green/amber/rose status colors are back. Dark mode stays
  removed: no toggle, no theme script, no `darkMode` and no `dark:` classes.
- **New components use the same palette.** Login/signup, My Trips, dialogs, toasts and the
  avatar menu all use the CSS/Tailwind tokens rather than monochrome styles.
- **Enrichment is split out of plan generation.** `/api/enrich/hotels`,
  `/api/enrich/transport` and `/api/enrich/food` run in parallel after the plan appears, each
  with `maxDuration = 60`. This keeps the existing quick-plan path intact and avoids one slow
  request.
- **Tavily is the only source of live details.** The server builds focused queries, tries
  MakeMyTrip first where configured, falls back to the domain lists in `lib/ai/sources.ts`,
  optionally uses Tavily Extract, and validates every returned item's `sourceUrl` against the
  actual Tavily result URLs. Gemini only organizes the supplied text. Items with no verifiable
  source are dropped and the section shows NA / Retry.
- **Booking links are real source URLs or plain category pages.** I did not guess MakeMyTrip
  deep-link parameters. If no verified deep link exists, the Book button uses the plain
  MakeMyTrip hotels/trains/buses/flights page. No affiliate IDs are added.
- **Enrichment caching is 30 minutes.** Search and final enrichment results are cached; this
  reduces Tavily/Gemini credit use. A plan can still use roughly 6–12 searches across the three
  sections, plus optional Extract credits. Reduce query counts/results or lengthen the cache if
  needed.
- **Live data can be missing.** MakeMyTrip is dynamic and Tavily snippets may have no current
  price. The UI intentionally shows NA and the previous approximate plan estimate rather than
  inventing a hotel, fare or rating.
- **Home and Planner are separate routes.** `/` is hero/marketing only; `/planner` contains the
  form. Planner links use `/planner`, not `/#planner`. Form state persists in the Zustand store
  across client navigation and is reset only by Clear form or after a plan is generated/saved.
- **The WanderWise rename covered 60 occurrences in 30 files.** `package.json` is now
  `wanderwise`, `NEXT_PUBLIC_APP_NAME` defaults to WanderWise, and all prompts/docs/UI changed.
  The two remaining old-name references are intentionally inside the one-time storage migration.
- **Storage keys migrated once.** `lib/storageMigration.ts` copies every old `tripwise:*`
  localStorage/sessionStorage key to `wanderwise:*`, then removes the old key. It runs before
  app storage helpers read data and from AuthProvider/importer.
- **Sign in and sign up are separate routes.** `/login` and `/signup` default `next` to `/trips`
  and preserve a validated same-site `next` when cross-linking. The tabbed page is gone.
- **My Trips no longer redirects signed-out users.** It shows an explanation and benefits, plus
  a legacy-local-trips note. A skeleton hides the explanation while the auth session loads.
- **New guest plans use sessionStorage, not localStorage.** They are viewable in the tab and
  survive refresh, but saving to My Trips requires an account. The save dialog has Sign in /
  Create account / Not now; there is no keep-on-device option. Legacy local trips are read only
  for import after login.
- **The pending plan is completed after auth.** The plan is stored in sessionStorage while the
  user signs in/up, then saved to Supabase and removed from session storage. The default post-auth
  destination is `/trips`, while the save dialog returns to the plan.
- **Hotel/transport choices update the budget; food can be applied as an approximate estimate.**
  The selected hotel defaults to the best-value card and replaces the accommodation line.
  Transport choice replaces the transport line (doubled for round trips). Food uses an explicit
  average-price button because “per dish” and “for two” prices are not directly comparable.
- **Itinerary link-up is read-only.** The day view shows the chosen hotel and food place names;
  it does not rewrite the generated itinerary text.

## Change request #2

- **Monochrome theme was later reverted in #3.** The sky-blue/lavender palette returned; dark
  mode remains removed. See the current decisions above.
- **Hero art and map tiles were restored to color in #3.** The grayscale filter is gone.
- **Simple mode now fills the third desktop column.** The unique-trip card moved into the main
  grid, its textarea grows with the row and its counter sits below the textarea. Tablet spans
  two columns; mobile stacks. Trip Basics and People & Budget use `mt-auto` for their final
  helper notes.
- **Supabase email auth + optional cloud trips.** The UI only uses `lib/trips`.
  `@supabase/ssr` handles cookies; `proxy.ts` refreshes claims because the project uses Next.js
  16. The schema is in `supabase/schema.sql`. New guest plans use sessionStorage; signed-in
  trips use the table.
- **Missing Supabase env = guest planning still works.** Auth screens explain that env vars are
  missing. `/trips` always shows the signed-out explanation instead of redirecting; with Supabase
  configured, signing in fills it with cloud trips.
- **Publishable-key naming is supported.** The client accepts
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The service role
  key is never referenced anywhere.
- **Save flow requires an account.** Plans generated while logged out are kept in
  sessionStorage so the result page can open in that tab. Clicking **Save** opens Sign in /
  Create account / Not now; there is no keep-on-device option. The pending plan is kept in
  sessionStorage during login, then written to the account and removed from browser storage.
- **Cloud trips are never mirrored to localStorage.** A successful cloud save removes same-id
  session and legacy-local copies, and imports remove successfully imported local trips. This
  avoids leaving account data on a shared computer.
- **RLS is the authorization layer.** The browser uses the anon/publishable key only. The four
  owner policies in `supabase/schema.sql` protect select/insert/update/delete.
- **Delete uses a modal.** My Trips has optimistic rename/delete updates that roll back on
  error and a confirmation dialog before deletion.
- **Auth routing is client-aware, not a global redirect.** The proxy refreshes the session but
  does not force login globally, because guests must still plan and use the AI routes. `/trips`
  is a client gate with a skeleton while the session loads, then either the explanation page or
  the cloud library.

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
- **New guest trips live in sessionStorage** for the current tab, max 10. Legacy localStorage
  trips are retained only for the one-time import prompt. Signed-in trips live in Supabase behind
  RLS; the same `lib/trips` API hides the difference from the UI.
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

## Change request #4 decisions and known limits

- **HasData AI Overview costs 10 credits**, not 5 as the earlier rough guide suggested; the
  official docs confirm 10. SERP Light is 5, SERP full 10 and Flights 15.
- **HasData parsers are unverified against live data.** The docs do not publish complete
  response examples for SERP, AI Overview or Flights. `lib/providers/hasdata.ts` parses
  tolerantly, and `scripts/probe-hasdata.ts` is the verification step. Until it is run with a
  real key, treat flight output as best-effort and keep Tavily as the fallback. There was no
  key in this workspace, so no live probe was possible.
- **HasData is now used in hotels, trains, flights and quick facts.** Hotel and train enrichment
  add one SERP Light call to the Tavily research; transport adds one Google Flights call when
  both IATA codes resolve; the quick-facts card uses SERP + AI Overview only when a pageToken is
  returned. All remain optional and fall back to Tavily/NA.
- **Hotel research is open-web + travel-site in parallel.** The old “MakeMyTrip first” rule is
  gone. Results are merged by URL, hotels are de-duplicated by name+area, cheapest usable price
  sorts first, and “Also check on” links are derived only from other real search result URLs.
- **Multi-city is limited to 6 stops.** The form, request/plan schemas, route overview and prompt
  support stops and legs. Generation is now two rounds: a route skeleton, then parallel per-city
  day calls plus one non-itinerary meta call. If a city/meta call fails, the route falls back to
  the legacy single structured call. Stops are geocoded for the numbered Leaflet route.
  Multi-country visa notes remain research-dependent; Frankfurter supplies dated INR rates.
- **Strict budget is code-calculated and unit-tested**, with a 5% reserve and zero shopping in
  strict mode. The live plan automatically tries cheaper food, hotel and transport choices (three
  rounds). Discover/Surprise filter out over-cap destinations, What-if shows a strict warning, and
  the over-budget panel offers all three actions.
- **Weather uses Open-Meteo plus a search-based typical fallback.** The cache is 6 hours. Dates
  outside its 16-day window use Tavily + Gemini to extract typical monthly values and are labelled
  “Typical weather, not a forecast”. The TypeScript `validateItinerary` checker sends one targeted
  Gemini day correction for hard errors; remaining warnings stay visible.
- **Transport comparison cards and mode switching are live**, and the whole provider bundle is
  viewport-lazy. Train and flight still share one transport endpoint, so separate lazy skeletons
  and the per-leg multi-city accordion remain pending. Car is omitted because no provider car-fare
  source is integrated.
- **Simple mode resets once via `wanderwise:formMode:v2`.** The old `wanderwise:advanced` value
  is deliberately ignored, then the new choice is remembered.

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
