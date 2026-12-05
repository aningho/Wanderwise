# CR5 Notes

Notes for change request #5. Each part lists what was checked, what changed,
and any limits found while building it.

---

## Part 3 — Scroll-linked plane and dotted trail (removed)

### What was found

I searched by behaviour (`plane`, `airplane`, `journey`, `route`, `trail`,
`stroke-dasharray`, `strokeDasharray`, `motionPath`, `MotionPath`, `scrub`,
`useScroll`, fixed/absolute full-height `pointer-events-none` SVGs) and then
checked each hit.

| File | What it is | Action |
|---|---|---|
| `components/motion/ScrollProgress.tsx` | **The target.** A fixed right-edge rail (`h-[48svh]`) with an SVG dotted line (`strokeDasharray="2 9"`) and a lucide `Plane` icon translated down it on `window.scroll`. Rendered by `app/layout.tsx` on `/` and `/about`, desktop only. | **Removed** (file deleted) |
| `app/layout.tsx` | Import and usage of `ScrollProgress` | **Removed** |
| `app/globals.css` `.scroll-progress` rule inside the reduced-motion block | Hid the rail for reduced-motion users | **Removed** (the rule is now only `.steps-route, .steps-train`) |
| `components/motion/IntroLoader.tsx` + `.intro-plane` CSS | One-time CSS intro: a plane and a dashed route inside the full-screen preloader | **Kept.** It is not scroll-linked and it is not the dotted rail on the page. |
| `components/motion/HorizontalSteps.tsx` + `.steps-route` / `.steps-train` | The pinned "How it works" section: a dashed sun route and a moving **train** | **Kept.** Different section, different artwork, no plane. |
| `components/illustrations/Plane.tsx` | Static inline plane illustration used in Hero, FeatureBento, HomeCta, Statement, PostcardScene, CuriosityWall | **Kept** — static art |
| `components/layout/Navbar.tsx` lucide `Plane` | Logo/nav icon | **Kept** |
| `components/planner/GenerationOverlay.tsx` dashed SVG | Progress doodle in the generating overlay | **Kept** — not scroll-linked |
| `components/illustrations/*` dashed lines | Speed lines in AutoRickshaw, Backpacker, Train, Stamp | **Kept** — static art |

No `MotionPathPlugin` or motion-path package exists in the project, so no
plugin registration or `package.json` entry needed removing. `lucide-react`
is used everywhere else, so it stays.

### Verified

- `.scroll-progress` elements on `/` after the change: **0**. Fixed-position
  SVGs on the page: **0**.
- Static plane paths still present: **7**; marquee tracks: **2**; navbar plane
  icon: **1**; How-it-works route: **1**.
- Scrolled Home and Planner: no console errors, no page errors. The page still
  scrolls with Lenis.
- No empty gap is left behind: the rail was `position: fixed` with no layout
  box, and the layout wrapper was not changed.

---

## Part 4 — Food stops and places scale with the trip length

### What was built

- **`lib/ai/trip-targets.ts`** — `getTripTargets(request)` returns the food
  count (4 per full day, so 2 days = 8 and 3 days = 12), the per-day sight
  range for each pace, the sunrise allowance (one morning per three days,
  never on arrival day, only for suitable interests/pace) and the late-night
  allowance (adults only, one or two evenings, ending by 00:00).
- **`lib/ai/trip-validation.ts`** — `validateTripCounts(plan, targets)` counts
  per day, checks repeats and the age rule, and returns exact gap sentences.
  `repairTripContent` makes **one** model repair call, re-validates, then
  fills anything left deterministically with "local dish stop" and clearly
  marked local place entries. No business is ever invented.
- **Plan route** (`app/api/plan/route.ts`) now passes the target block to the
  prompt as both text and numbers, then runs the repair loop before returning.
- **Itinerary prompt** documents the counts, the repeat rules, the sunrise
  and late-night rules and the local-dish fallback.
- **Food enrichment** receives the same targets (via `enrichmentRequestFor`)
  and adds meal-specific searches on longer trips, aiming ~30% above the
  target. Missing meal slots are filled with a "local dish stop" marked `NA`.
- **UI**: three tags only — "Optional", "Repeat visit", "Local dish stop" —
  using the existing chip style. No layout or colour changes.

### Age rule mapping (real planner fields)

| Field | Values treated as |
|---|---|
| `health.ageGroups` | `Under 12`, `13–19` → kids; `60+` → seniors |
| `extras.withKids` | kids |
| `extras.withSeniors` | seniors |
| `interests` contains `Nightlife`, or `specialInterests` / `uniqueTrip` mentions party/bar/pub/club/friends/couple | nightlife wanted |

Kids win in a mixed group, then seniors, then adults. With kids the validator
removes any bar/pub/club and inserts a family-friendly evening.

### Verified with a real Gemini call

- A 2-day Goa trip returned 7 of the 8 target food stops (arrival day 3, full
  day 4) with distinct places.
- A 2-day trip with "Under 12" + "with kids" and Nightlife selected returned
  zero bars, pubs or clubs, and 3 food + 3 sights per day.

### Assumptions

- "Full day" means a day that is neither the arrival nor the departure day.
  A one-day trip is treated as a full day.
- Arrival and departure days have no fixed food count: they keep the slots
  that fit, with a hard floor of two.
- Sunrise/late-night items are recognised by their place name and start/end
  times (a sunrise item starts at or before 06:30; a late-night item ends at
  or after 23:00). Tip text is not used for nightlife detection, so a warning
  like "avoid the bar crowd" cannot flag a family stop.
- The mock plan (used with no API keys) is unchanged sample data. The targets
  apply to the real AI path; the mock already shows NA/estimate labels.

---

### What was checked

The audit read `app/trips/page.tsx`, `components/trips/TripsPageClient.tsx`,
`components/ui/Modal.tsx`, `lib/trips/*` (index, cloud, guest, types),
`components/auth/AuthProvider.tsx` and `components/wander/Reveal.tsx`.

Working through the likely causes from the request:

| Likely cause | Found here? | Why |
|---|---|---|
| List cleared/refetched, skeleton/empty/signed-out flash | Partly | `setLoading(true)` ran on every load, and the list re-render briefly had zero cards. The grid was also collapsed by the flip (below), so the page under it jumped. |
| `router.refresh()` / revalidation | No | The trips page never calls `router.refresh()` and has no Suspense boundary. |
| Auth state returning to "loading" | No | `AuthProvider` only sets `loading` on the first `getUser()`; `onAuthStateChange` keeps the last user. The page did, however, gate on `authLoading` unconditionally. |
| Missing exit transition / unstable keys | No | Keys are `trip.id` and the card list already used a Flip animation. The flip itself was the problem. |
| Dialog body-scroll lock shifts layout | Yes | The modal sets `overflow: hidden`, removing the scrollbar and shifting the page ~15px. |
| Reveal animations restarting | No | The trips grid uses no `Reveal` wrapper; `Reveal` already has `viewport={{ once: true }}`. ST is used by the global smooth-scroll, so one debounced refresh is still added. |
| Error rollback resetting the whole list | Yes | `confirmDelete` captured `previous = trips` and assigned the whole array back on failure. |

### The real cause (measured)

`Flip.from(state, { absolute: true })` makes GSAP set `position: absolute` on
the remaining cards **immediately**, before the tween runs. That removes them
from the grid flow, so the grid has almost no height for the whole 0.45s
animation. The empty state and footer are painted underneath, then snap back.

Measured in a real browser with an isolated GSAP harness (4 cards, delete one):

```
absolute: true   grid height 364px → 24px   (collapsed, cards absolute)
absolute: false  grid height 364px → 364px  (stable, cards static)
```

That 340px collapse is the "looks broken for about a second, then fixes
itself" symptom.

### What changed

- **`components/trips/TripsPageClient.tsx`**
  - Removed `absolute: true` from the Flip and shortened it to 0.35s, so the
    layout height stays stable while the cards slide.
  - Added a `loaded` flag. The skeleton shows only before the first load
    (`shouldShowAuthSkeleton`), and the empty state only when
    `shouldShowEmptyState(loaded, trips)` is true, so an optimistic delete can
    never flash either one.
  - The `wanderwise:trips-changed` listener now reloads **quietly** (keeps
    cards on screen) instead of resetting to the skeleton.
  - Delete keeps the removed card's index and, on failure, restores only that
    card at its old position (`restoreTripLocally`) instead of the whole list.
  - Added one debounced `ScrollTrigger.refresh()` after the list height
    changes.
- **`lib/trips/list-state.ts`** (new): the pure list helpers above, so the
  behaviour is unit-tested without Supabase.
- **`app/globals.css`**: `scrollbar-gutter: stable` on `html`, so opening the
  delete dialog no longer shifts the page.
- **`tests/trips-list-state.test.ts`** (new): first / middle / last / only
  delete, rollback position, no-mutation and the skeleton/empty-state gates.

### Verified

- Build, lint and all tests pass.
- Browser checks at 1440×900 and 390×844: no console errors, no page errors,
  no horizontal overflow, `scrollbar-gutter` is `stable`.
- The fix was confirmed against the real GSAP build, not assumed.

### Limit

I did not sign in to the owner's live Supabase project to click through a
real delete (that would mean creating an account on their project). The state
logic is unit-tested and the layout behaviour was measured directly in the
browser instead.
