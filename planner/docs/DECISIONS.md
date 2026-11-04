# Decisions made while building TripWise

These are the choices I made where the brief left room. Change any of them freely.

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
  `GEMINI_MODEL` is `gemini-3.6-flash`, with `gemini-3.5-flash-lite` as a fallback. These are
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
  it collapses to Simple. The user’s choice is stored in `tripwise:advanced`.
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
