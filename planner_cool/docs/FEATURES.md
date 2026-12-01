# WanderWise feature checklist (pre-redesign audit)

Recorded on branch `redesign/motion` before any visual changes. This is the regression
contract for the redesign: every row below must still work after the visual pass.

## Baseline (2026-11-30)

| Check | Result |
|---|---|
| Stack | Next.js 16.4.4 (App Router, Turbopack), React 19.3.1, TypeScript 6.0.3 |
| Styling | Tailwind CSS 3.4.17 + CSS variables; one light theme |
| Components | Local `components/wander` kit + local `components/ui` controls; lucide icons |
| State | Zustand planner store; React state for results; Supabase auth context |
| Motion | `motion` (Framer Motion successor) used by Hero, Navbar, Reveal, FormControls |
| Data | Gemini (`@google/genai`) + Tavily on server routes; Supabase Auth/Postgres/RLS |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, no warnings |
| `npm test` | Pass: 9 files, 38 tests |
| `npm run build` | Pass |
| Env | `.env.local` has Gemini, Tavily and Supabase values set; screenshots were taken with `MOCK_AI=true` |
| Before screenshots | `docs/before/1440/*.png`, `docs/before/390/*.png` |

No known baseline failures. There is no streaming UI (the overlay waits for a complete
response); no dedicated offline screen (network errors surface as inline messages).

## Global shell

| Feature / state | Implementation |
|---|---|
| Header nav: Home, Explore, Planner, My Trips, Safety, About | `components/layout/Navbar.tsx` |
| Active route via `usePathname`, `aria-current="page"` | `components/layout/Navbar.tsx` |
| Sign In link preserves `?next=` | `components/layout/Navbar.tsx`, `app/login/page.tsx` |
| Signed-in avatar menu: email, My Trips, Sign out | `components/layout/Navbar.tsx`, `components/auth/AuthProvider.tsx` |
| Auth loading skeleton | `components/auth/AuthProvider.tsx`, `components/layout/Navbar.tsx` |
| Mobile menu, focus trap, Escape close, close on navigation | `components/layout/Navbar.tsx` |
| Footer links, emergency card, privacy line, copyright | `components/layout/Footer.tsx` |
| Local legacy-trip importer dialog | `components/auth/LocalTripsImporter.tsx`, `lib/storageMigration.ts` |
| AuthProvider + planner store stay mounted across navigation | `app/layout.tsx`, `store/planner.ts` |
| Page titles / descriptions | per-page `metadata` / layout files |
| Theme colour | `app/layout.tsx` viewport |
| Reduced motion | `app/globals.css`, `useReducedMotion` in components |

## `/` — Home

| Feature / state | Implementation |
|---|---|
| Hero: eyebrow, "Where to next?", paragraph | `components/home/Hero.tsx` |
| Start planning, Explore ideas buttons | `components/home/Hero.tsx` |
| Four highlights: Smart Planning, Budget Friendly, Safety First, 100% Personalized | `components/home/Hero.tsx` |
| Hero illustration and pointer parallax | `components/home/Hero.tsx`, `public/hero.svg` |
| Decorative sample plan card, labelled "Sample, not real data" | `components/home/SamplePlanCard.tsx` |
| Interest ticker, pause on hover, reduced-motion static list | `components/home/IdeasStrip.tsx` |
| Five feature blocks with Sample/Illustration labels | `components/home/FeatureBento.tsx` |
| Three-step "How it works" | `components/home/HowItWorks.tsx` |
| Closing CTA | `components/home/HomeCta.tsx` |

New sections in the redesign (FAQ, curiosity wall, statement, stacked cards, pinned postcard,
horizontal steps, crossing tickers) must use only facts and copy already present in the app or
short decorative labels; they add no product behaviour.

## `/planner` — Planner

| Feature / state | Implementation |
|---|---|
| Modes: Plan a Trip, Discover Destinations, Surprise Me | `components/planner/PlannerForm.tsx`, `store/planner.ts` |
| Advanced / Simple toggle, stored preference, mobile default | `components/planner/PlannerForm.tsx`, `store/planner.ts`, `lib/storage.ts` |
| Clear form | `components/planner/PlannerForm.tsx`, `store/planner.ts` |
| Trip Basics: From, To, swap, dates, days, travel type | `components/planner/TripBasicsCard.tsx` |
| Any two of start date / end date / days fills the third | `components/planner/TripBasicsCard.tsx`, `lib/dates.ts` |
| End-before-start warning | `components/planner/TripBasicsCard.tsx`, `components/planner/PlannerForm.tsx` |
| People & Budget: stepper, budget, basis, over/zero warning | `components/planner/PeopleBudgetCard.tsx` |
| Travel mode and local transport multi-selects, "No preference" exclusive | `components/planner/PeopleBudgetCard.tsx`, `store/planner.ts` |
| Interests multi-select capped at 5 with notice | `components/planner/InterestsCard.tsx`, `store/planner.ts` |
| "More interests" native dialog | `components/planner/InterestsCard.tsx`, `components/ui/Modal.tsx` |
| Travel pace / adventure sliders | `components/planner/InterestsCard.tsx`, `components/ui/FormControls.tsx` |
| Accommodation, food preference, special interests | `components/planner/InterestsCard.tsx` |
| Health & safety: allergies, diet, medical, age groups, swimming, insurance | `components/planner/HealthSafetyCard.tsx` |
| Travel documents: passport holder/validity, visa, nationality, expiry warning, no passport-number statement | `components/planner/DocumentsCard.tsx`, `lib/dates.ts` |
| Extra options toggles | `components/planner/ExtraOptionsCard.tsx` |
| Unique-trip textarea + 500-character counter | `components/planner/ExtraOptionsCard.tsx`, `components/ui/FormControls.tsx` |
| 500-character counters on free text | `components/ui/FormControls.tsx` |
| Generate disabled until one real input; button label changes per mode | `components/planner/PlannerForm.tsx`, `lib/tripInput.ts` |
| Submit behaviour per mode (plan / discover / surprise) | `components/planner/PlannerForm.tsx`, `lib/client/flows.ts` |
| Loading overlay with real step labels, cancel, Escape, scroll lock | `components/planner/GenerationOverlay.tsx`, `lib/constants.ts` |
| Error and cancel messages; inputs preserved | `components/planner/PlannerForm.tsx` |
| Privacy statement above Generate | `components/planner/PlannerForm.tsx` |
| Sticky mobile Generate bar (new) calls the same submit handler and disabled state | `components/planner/PlannerForm.tsx` |
| Form state survives leaving and returning | `app/layout.tsx` (providers not remounted), `store/planner.ts` |

## `/discover` — Destination comparison

| Feature / state | Implementation |
|---|---|
| Client-only render | `app/discover/page.tsx`, `components/discover/DiscoverPageClient.tsx` |
| No handoff empty state | `components/discover/DiscoverPageClient.tsx` |
| Three recommendation cards: score, cost, travel, weather, activities, safety, documents, breakdown | `components/discover/DestinationCard.tsx` |
| Assumptions and sources | `components/discover/DiscoverPageClient.tsx` |
| Search again (refresh) | `components/discover/DiscoverPageClient.tsx` |
| Choose destination → generate plan → save → navigate | `components/discover/DiscoverPageClient.tsx`, `lib/client/api.ts`, `lib/trips` |
| Choosing spinner per card and disabled peers | `components/discover/DestinationCard.tsx` |
| Loading overlay, cancel, error | `components/discover/DiscoverPageClient.tsx`, `components/planner/GenerationOverlay.tsx` |
| Zero recommendations fallback | `components/discover/DiscoverPageClient.tsx` |
| Mock-mode "Sample data" label | `components/discover/DiscoverPageClient.tsx` |

## `/explore` — Curiosity search

| Feature / state | Implementation |
|---|---|
| Search field, max 300 chars | `app/explore/page.tsx` |
| Suggestion chips (old libraries, scuba diving, street food, railway history, birdwatching) | `app/explore/page.tsx` |
| Find places; disabled while empty/loading | `app/explore/page.tsx` |
| Loading overlay, cancel, error | `app/explore/page.tsx`, `components/planner/GenerationOverlay.tsx` |
| Three result cards | `components/discover/DestinationCard.tsx` |
| Empty-result fallback | `app/explore/page.tsx` |
| Assumptions + sources + guidance disclaimer | `app/explore/page.tsx`, `components/plan/PlanSection.tsx` |
| Handoff to planner ("Build a full trip") | `app/explore/page.tsx` |

## `/plan/[id]` — Generated plan

| Feature / state | Implementation |
|---|---|
| Guest/cloud lookup by id | `app/plan/[id]/page.tsx`, `components/plan/PlanPageClient.tsx`, `lib/trips` |
| Loading state | `components/plan/PlanPageClient.tsx` |
| Not-found / load error | `components/plan/PlanPageClient.tsx` |
| Guest banner + sign-in link | `components/plan/PlanView.tsx` |
| Save button: guest dialog or immediate save | `components/plan/PlanPageClient.tsx` |
| Sign-in-to-save pending flow (sessionStorage) | `components/plan/PlanPageClient.tsx` |
| Autosave with Saving / Saved / Not saved + error | `components/plan/PlanPageClient.tsx`, `components/plan/PlanView.tsx` |
| Regenerate plan | `components/plan/PlanView.tsx`, `lib/client/api.ts` |
| Share menu: copy text, print/PDF, booking links | `components/plan/PlanView.tsx`, `lib/format.ts` |
| Surprise "Not this one" (excludes current) | `components/plan/PlanView.tsx`, `lib/storage.ts` |
| Summary facts, why-this-trip, mock label | `components/plan/PlanView.tsx` |
| Section index / mobile horizontal index / anchors | `components/plan/PlanView.tsx` |
| Assumptions | `components/plan/PlanView.tsx`, `components/plan/PlanSection.tsx` |
| What-if quick changes + free text, cancel, error, applied summary, changed highlights | `components/plan/WhatIfPanel.tsx`, `components/plan/PlanView.tsx` |
| Day tabs, edit times, remove item, swap alternative, map-pin sync | `components/plan/DaySection.tsx` |
| Empty day fallback | `components/plan/DaySection.tsx` |
| Hotels: loading / error / retry / empty / choose / budget update | `components/plan/EnrichmentSections.tsx` |
| Transport: loading / error / retry / empty / choose / budget update / local transport | `components/plan/EnrichmentSections.tsx` |
| Food: loading / error / retry / empty / live places / must-try / allergy disclaimer | `components/plan/EnrichmentSections.tsx` |
| Budget chart, table, found/estimate/NA badges, status, style switch, cut-cost what-ifs | `components/plan/BudgetSection.tsx`, `components/plan/PlanSection.tsx`, `lib/budget.ts` |
| Safety sections + emergency `tel:` links + sources + disclaimer | `components/plan/SafetySection.tsx` |
| Preparation checklist progress + autosave | `components/plan/Checklist.tsx` |
| Backup plans | `components/plan/PlanView.tsx` |
| Map, approximate-pin label, no-coordinate fallback | `components/plan/PlanMap.tsx` |
| Booking search links + no-payment statement | `components/plan/PlanView.tsx` |
| Sources and last-checked dates | `components/plan/PlanView.tsx`, `components/plan/PlanSection.tsx` |
| Print/PDF all days expanded, no chrome | `app/globals.css`, `components/plan/DaySection.tsx` |
| Toast | `components/plan/PlanPageClient.tsx` |

## `/trips` — My Trips

| Feature / state | Implementation |
|---|---|
| Auth check + skeleton | `components/trips/TripsPageClient.tsx`, `components/auth/AuthProvider.tsx` |
| Signed out explanation, benefits, sign in / create account | `components/trips/TripsPageClient.tsx` |
| Supabase not configured message | `components/trips/TripsPageClient.tsx` |
| Signed-in empty state | `components/trips/TripsPageClient.tsx` |
| Saved trip cards: source, dates, length, budget status, mock label | `components/trips/TripsPageClient.tsx` |
| Open plan | `components/trips/TripsPageClient.tsx` |
| Inline rename with save/cancel, optimistic rollback | `components/trips/TripsPageClient.tsx`, `lib/trips` |
| Duplicate | `components/trips/TripsPageClient.tsx`, `lib/trips` |
| Delete with confirmation modal, optimistic rollback | `components/trips/TripsPageClient.tsx`, `components/ui/Modal.tsx` |
| Error and success notices | `components/trips/TripsPageClient.tsx` |
| Old device trips count | `components/trips/TripsPageClient.tsx`, `lib/trips/guest.ts` |
| Group estimate + within/over/unset label | `components/trips/TripsPageClient.tsx`, `lib/budget.ts` |

## `/safety` — Safety

| Feature / state | Implementation |
|---|---|
| Emergency numbers 112, 108, 100, 101 as `tel:` links, first and immediate | `app/safety/page.tsx` |
| Destination + optional dates lookup | `app/safety/page.tsx`, `lib/client/api.ts` |
| Empty destination error | `app/safety/page.tsx` |
| End-before-start notice | `app/safety/page.tsx` |
| Loading, cancel, error | `app/safety/page.tsx` |
| Report: overview, weather, advisories, health, laws, emergency numbers, last updated, sources | `app/safety/page.tsx` |
| Mock-mode sample label | `app/safety/page.tsx` |
| Advisory guide steps + disclaimers | `app/safety/page.tsx` |
| Build-a-plan link | `app/safety/page.tsx` |

## `/about`

| Feature / state | Implementation |
|---|---|
| Page header and intro | `app/about/page.tsx` |
| Six principle cards | `app/about/page.tsx` |
| Four "How it works" steps | `app/about/page.tsx` |
| Plan a trip / Safety links | `app/about/page.tsx` |
| Limits statement ("not a travel agency or a safety authority") | `app/about/page.tsx` |

## Auth routes

| Feature / state | Implementation |
|---|---|
| `/login`: email/password, show/hide, magic link, busy, errors, configured/not configured | `app/login/page.tsx`, `components/auth/LoginClient.tsx` |
| Magic-link sent state | `components/auth/LoginClient.tsx` |
| Redirect already-signed-in user to safe `next` | `components/auth/LoginClient.tsx`, `lib/auth/validation.ts` |
| `/signup`: email, password, confirm, strength hint, busy, errors | `app/signup/page.tsx`, `components/auth/SignupClient.tsx` |
| Signup confirmation state + resend cooldown | `components/auth/SignupClient.tsx` |
| `/forgot-password`: send recovery link, errors, disabled when unconfigured | `components/auth/ForgotPasswordClient.tsx` |
| `/reset-password`: new password, confirm, errors, success | `components/auth/ResetPasswordClient.tsx` |
| `/auth/callback` code exchange and safe redirect | `app/auth/callback/route.ts`, `lib/auth/validation.ts` |
| "Continue without an account" | `components/auth/LoginClient.tsx` |

## Error and not-found

| Feature / state | Implementation |
|---|---|
| 404 page with Start planning / Back home | `app/not-found.tsx` |
| Route error boundary: Retry / Back home | `app/error.tsx` |

## API routes (must not change behaviour)

`app/api/plan/route.ts`, `app/api/discover/route.ts`, `app/api/whatif/route.ts`,
`app/api/safety/route.ts`, `app/api/enrich/hotels/route.ts`,
`app/api/enrich/transport/route.ts`, `app/api/enrich/food/route.ts`,
`app/auth/callback/route.ts`. No edits planned. Shared server logic lives in `lib/ai`,
`lib/search`, `lib/schemas`, `lib/supabase`, `lib/trips`, `lib/rateLimit`.

## Design-integrity checks

- [ ] No API route, server action, prompt, schema, DB, auth, storage-key or env-name change.
- [ ] No route, field, option, default, limit, button, link or warning removed or renamed.
- [ ] Planner answers survive navigation (store provider stays mounted).
- [ ] Emergency numbers, estimate/verified labels, allergy disclaimer, passport-number statement
      and "not a travel agency or a safety authority" remain.
- [ ] No invented testimonials, ratings, prices or partners; sample visuals stay labelled.
- [ ] Existing copy is preserved; new decorative labels only.
- [x] Hooks, handlers, names, ids, aria attributes and test selectors remain in mixed components.

## Post-redesign verification (final build)

Tested in a real Chrome session via `agent-browser` against `next start` with
`MOCK_AI=true`. Screenshots are in `docs/after/1440` and `docs/after/390`.

| Area | Result | Evidence / notes |
|---|---|---|
| Lint / typecheck / unit tests / production build | Pass | ESLint clean, `tsc --noEmit` clean, 9 files / 38 tests, build succeeds |
| `/` hero, highlights, ticker, five features, steps, curiosity, FAQ, CTA | Pass | Desktop + mobile screenshots; hero CTAs visible at 390x700 and 1366x650 |
| `/planner` all modes, fields, counters, unique trip | Pass | Visual + interaction session |
| Planner state across client navigation | Pass | Filled "Munnar" + dates, visited About, returned: values intact |
| Any two of start/end/days fills the third | Pass | 10 Dec + 14 Dec produced 5 days in the days field |
| Interest cap and More interests dialog | Pass | Sixth interest blocked; live notice "Choose up to 5. Remove one first." |
| Clear form and mode switching | Pass | Fields reset; Discover/Surprise notes and button labels update |
| Mobile sticky Generate bar | Pass | Enabled with one detail; slides out while an input is focused |
| `/explore` empty + results + sources (mock) | Pass | Three postcards rendered from mock mode |
| `/discover` empty + results + choose handoff (mock) | Pass | Three compared places, assumptions and sources |
| Generated plan (guest, mock) | Pass | Header, facts, itinerary, transport, stay, food, budget, safety, checklist, backups, map, sources |
| Save dialog, copy, print trigger, checklist, what-if | Pass | Dialog opens/Escape closes; copy notice appears; `window.print()` called; checklist 1/8; quick what-if applied |
| Day tabs, edit, remove, swap | Pass | Tabs, time editor and remove/swap controls render and keep handlers |
| `/trips` signed out | Pass | Illustrated explanation, sign-in/create buttons, device-trip notice path |
| `/trips` signed in / cloud rename/duplicate/delete | Not tested live | No test Supabase account was used; UI code and Flip path remain intact |
| `/safety` emergency numbers, tel links, guide, disclaimer | Pass | All four `tel:` links; emergency numbers first; no entrance animation |
| Safety destination lookup | Pass (mock UI) | Mock lookup rendered report; live Tavily/Gemini safety call not run |
| `/about` all principles, steps, limits, links | Pass | All six cards staggered, limits block, links |
| Auth screens / signed-in flows | UI pass; live auth not tested | Sign-in, signup, magic link, reset UI reviewed; no credentials used |
| 404 | Pass | "LOST? HAPPENS." + signpost |
| Error boundary | Not triggered | Code reviewed; no forced runtime failure |
| Reduced motion | Pass | 0 pin-spacers, no loader, static marquee, vertical steps, no scroll progress |
| No horizontal overflow | Pass | 320, 390, 768, 1024, 1440 and 1920 px on home, planner, safety, about, explore, trips |
| Console / hydration errors | Pass | No page errors or console errors across all static routes |
| Route scroll reset + back/forward | Pass | Planner opened at 0; Back restored home at ~4992px |
| In-page anchors | Pass | `#budget` updates hash and scrolls the section under the header offset |
| Keyboard focus in horizontal steps | Pass | Focusing panel 3 moved the page to the pinned section |
| axe-core WCAG 2.2 AA | Pass | 0 violations on `/`, `/planner`, `/safety`, `/about` (settled), `/plan/[id]`; 1–2 incomplete contrast checks from overlapping decorative art |
| Lighthouse (local production, idle) | Home 86 / 100, planner 94 / 100 | LCP 1.1s, CLS 0, TBT 520 / 260 ms |
| Print | Pass | 7-page PDF, black on white, no header/footer; page 1 inspected, later pages present |
| Bundle (gzip) | Home 390.0 KB, planner 419.9 KB | Baseline documented in `docs/UI_NOTES.md`: 326.9 / 358.8 KB |

Not tested live: Gemini/Tavily API calls, Supabase cloud trip sync and authenticated
rename/duplicate/delete, real password-reset email delivery, and a truly offline browser.
The UI paths for those states were reviewed and left unchanged.
