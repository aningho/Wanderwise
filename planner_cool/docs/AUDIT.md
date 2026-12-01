# Audit — final combined change request

Recorded before any code changes on branch `final-changes`.

## Starting state

- `npm run build`: passes.
- `npm run lint`: passes with no warnings.
- `npm test`: 6 files, 28 tests, all passing.
- Local storage keys and UI copy still used the old TripWise name (renamed in Part 1).
- Theme was monochrome black/white. Dark mode was already removed.

## Feature audit

| Feature | Status | Notes / work needed |
|---|---|---|
| Rename to WanderWise | Was missing (done in Part 1) | `package.json`, `APP_NAME`, UI copy, prompts, docs, localStorage keys and event names all used TripWise. A client-only migration of old keys was added. |
| Blue / lavender / violet theme | Was missing (done in Part 2) | `app/globals.css`, Tailwind shadow tokens, background blobs, hero colors, map filter and budget chart were monochrome. |
| Dark mode removed | Already done | No theme provider, toggle, `dark:` classes or `prefers-color-scheme` in source. Keep it that way. |
| Separate Home / Planner pages | Was missing (done in Part 3) | `/` rendered `Hero + PlannerForm + FeatureStrip`; there was no `/planner` route and nav linked to `/#planner`. |
| Simple Mode 3-column layout | Already done — verified in Part 4 | Unique-trip card is the third desktop column (`lg:col-span-1`), the wrapper spans two columns on tablet, uses `h-full`/`flex-1`, and helper notes use `mt-auto`. No code change needed. |
| Supabase auth | Partly there | `@supabase/ssr` clients, callback route, session refresh and login form exist. Login and signup share tabs on `/login`; `/signup` is missing. Password show/hide and signup confirm-password are missing. |
| Trips storage | Partly there | `lib/trips` already switches between Supabase and guest storage, with RLS schema, import dialog, rename/duplicate/delete and auto-save. Guests still save new trips to localStorage and are offered a “keep on this device” option. `/trips` redirects signed-out users instead of explaining. Needs sessionStorage guest plans and the sign-in save dialog. |
| Tavily enrichment | Missing | Tavily is used only for base plan/discovery/safety research. No hotel/transport/food schemas, endpoints, domain allow-lists or UI. |

## Final status

| Feature | Final status |
|---|---|
| Rename to WanderWise | Done. 29 source files, `package.json`, `.env.example`, docs and storage keys renamed. A client-only migration copies `tripwise:` keys to `wanderwise:` and removes the old keys. |
| Blue / lavender / violet theme | Done. CSS variables, Tailwind shadows, background, hero SVG, map, budget chart and status colours updated. |
| Dark mode removed | Verified already done; no `dark:` classes, theme provider or `prefers-color-scheme` in source. |
| Separate Home / Planner pages | Done. `/` is the marketing/home page; `/planner` owns the form. Navbar and every planner link use `/planner`. |
| Simple Mode 3-column layout | Verified already correct; no code change was required. |
| Supabase auth | Done. Separate `/login` and `/signup`, password show/hide, confirm password, magic link, friendly errors, safe `next` validation and tests. |
| Trips storage | Done. Cloud trips for signed-in users, sessionStorage for new guest plans, sign-in-to-save dialog, signed-out explanation page, import dialog for old local trips. |
| Tavily enrichment | Done. New hotel, transport and food schemas, endpoints, domain allow-lists, 30-minute cache, Extract fallback, parallel loading UI with retry and budget updates. |

## Decisions taken from this audit

- Skip dark-mode removal (already complete) and Simple Mode reconstruction (already complete).
- Reuse the existing Supabase auth and trips infrastructure instead of rebuilding it.
- Keep the existing base plan generation untouched; enrichment is additive.
