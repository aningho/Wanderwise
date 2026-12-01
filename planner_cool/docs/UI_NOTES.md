# UI upgrade notes — "Soft Glass Travel"

Working branch: `design-upgrade`. Scope is **UI only**: no logic, state, validation, API, AI,
auth, storage or routing changes.

## Phase 0 — audit (baseline)

### Toolchain

| Item | Actual | Consequence |
|---|---|---|
| Next.js | 16.4.4 (Turbopack build) | App Router; `proxy.ts` instead of middleware |
| React | 19.3.1 | Server components by default |
| Tailwind | **3.4.17** | **Not v4.** Watermelon source uses v4-only syntax (`bg-linear-to-br`, `mask-*`, `@theme`, `size-13`, `dark:` variants). Every borrowed snippet is converted by hand, and each component is built and checked as it lands. |
| Motion | `framer-motion@14.9.0`, no `motion` package | Install `motion` and migrate the single `framer-motion` import (`components/home/Hero.tsx`), then remove `framer-motion` if nothing else uses it. |
| Icons | `lucide-react@1.66.0` | All Watermelon `react-icons` / `@aliimam/*` icons are replaced with lucide equivalents. |
| `cn()` | local implementation in `lib/utils.ts` | Upgraded to `clsx` + `tailwind-merge` so installed components can merge conflicting classes correctly. |
| shadcn | not set up | Add `components.json` for App Router. Never let the CLI overwrite `app/globals.css`. |
| Dark mode | none (light only) | No `.dark` blocks anywhere; strip `dark:` from anything borrowed. |

### Measured baseline

Next 16 no longer prints "First Load JS", so `scripts/measure-bundle.mjs` fetches the built page
and sums every referenced `/_next/static` chunk (raw bytes, not gzip).

| Route | Chunks | Raw JS |
|---|---|---|
| `/` | 11 | **971.5 kB** |
| `/planner` | 11 | **993.9 kB** |

Budget for Phase 3: keep the `/` increase **under ~60 kB raw**. The numbers above are the
"before" values to compare against.

### Routes that exist (restyle these only)

`/`, `/planner`, `/discover`, `/plan/[id]`, `/trips`, `/login`, `/signup`, `/forgot-password`,
`/reset-password`, `/explore`, `/safety`, `/about`, `/auth/callback`, plus the seven
`/api/*` route handlers (server-only, untouched). There is **no** hotels/transport/food page —
those are sections inside the plan result — and no separate `/results` page.

### Existing shared styles (the "one source of truth" to replace)

`app/globals.css` defines `.glass`, `.glass-soft`, `.glass-input`, `.btn-primary`,
`.btn-secondary`, `.chip`, `.chip-active`, `.field-label`, `.section-title`, `.status-*`.
Phase 1 re-points these at the new tokens so the whole site changes at once.

### Bug found: importer dialog is server-rendered

`components/auth/LocalTripsImporter.tsx` always renders `<Modal>`; the built homepage HTML
contains the full "Add your local trips?" copy even for signed-out visitors with zero trips
(verified with `fetch('/')` against `next start`). Fix in Phase 0: render the dialog markup only
while it is open. Behaviour, state and copy stay identical.

## Watermelon research

Registry verified at `https://registry.watermelon.sh/r/<name>.json`; index at
`https://raw.githubusercontent.com/WatermelonCorp/watermellon-registry/main/registry.json`
(note the repo spelling: *watermellon*). 1077 entries.

Key finding: the entries are **self-contained demo pages**, not tidy primitives. They ship a
dark `min-h-screen` canvas, hardcoded `#070707` palettes, Tailwind v4 utilities and sometimes
`react-icons`/`@aliimam/icons`. Installing them with the CLI would drop unusable demo files into
`components/ui/` and pull banned or unnecessary packages (`@aliimam/icons`, `react-icons`,
`next-themes`, `matter-js`). Per rule 6 the practical route is: read the source, keep the
interaction idea, and rebuild it inside `components/wander/` with our tokens and lucide.

Nothing was installed with the CLI, so no existing file was overwritten and no unused component
needs deleting.

### Slot decisions (one per slot)

| Slot | Reviewed | Decision | Why |
|---|---|---|---|
| Hero eyebrow pill | `announcement-1` … `announcement-9` | **Own `Eyebrow` + pulsing dot** | 1–5 are full-width banners with `react-icons`; 6 is a cookie bar; 7–9 are stacked banners. None is a small inline pill. Keep the existing pill, restyle it. |
| CTA buttons | `animated-button`, `animate-button`, `button-03`, `button-08` | **Own `Button`** | `button-03` (lucide) has the arrow-slides-on-hover and loading-spinner patterns we want. Rebuild those + shine sweep in `wander/Button`; 01–07 need `@aliimam/icons`. |
| Badges / status chips | `badge-01`, `badge-04` | **Own `Chip` / `StatusChip`** | `badge-04` is a light secondary-tag row — the right look. `badge-03` imports `react-router-dom` (banned). |
| Feature bento | `bento-3`, `bento-5`, `bento-6`, `bento-7` | **Own 12-col bento** | All four are dark, full-page demos with large inline SVG scenes. `bento-7` contributes the soft-depth/glow card treatment; layout is ours. Avoid `bento-4` (matter-js), `bento-11` (recharts), `bento-2` (number-flow). |
| Sample plan / timeline card | `activities-card` | **Pattern only** in the hero sample card and plan day headers | Spring expand + inset-shadow icon tile is the useful idea. |
| Sliders | `adaptive-slider`, `adaptive-slider-base` | **Own `RangeControl` styling** | Watermelon layers a motion fill over a hidden native range. Our control already uses a native range that keeps stored values identical — restyle only, no markup change to value handling. |
| Accordions | `accordion-multiselect`, `animated-accordion`, `accordion-03…05` | **Not used** | All require `@radix-ui/react-accordion` (new dependency) and our planner/days use `<details>`/sections. No accordion slot exists in the existing UI. |
| Avatars | `avatar-group` | **Not used** | Needs `@floating-ui/react`; the app has one avatar in the navbar. |
| Dialogs | `alert-dialog`, `alert-dialog-01…03` | **Keep native `<dialog>`** | Existing `Modal` and `GenerationOverlay` already handle focus, Escape and scroll lock. Restyle only. Avoids the `radix-ui` dependency. |
| Breadcrumbs | `breadcrumb-1…8` | **Not used** | The app has no breadcrumb UI. Do not add features. |
| Auth layouts | `auth-01…06` | **Not used** | Existing auth pages already carry the glass language; restyled with tokens in Phase 5. |
| Marquee | `marquee` | **Adapted** | Simple CSS-keyframe approach; converted from `animate-marquee` utilities to our own keyframes and reduced-motion rules. |
| Skeleton | `skeleton` | **Adapted** | Their version is a plain pulse; we add the shimmer from our tokens. |
| Toast | none found | **Own `Toast`-style notice** | Keep existing notice markup, restyle. |
| Navbar / hero / footer / tabs / stepper | registry blocks reviewed | **Own components** | The registry blocks are marketing demos with different copy and structure. Our navbar keeps its links, auth wiring and active state. |

## Phase log

| Phase | Status | Commit |
|---|---|---|
| 0 audit + dialog fix | complete | `Design Phase 0: audit and dialog fix` |
| 1 foundation | complete | `Design Phase 1: design tokens and shared UI kit` |
| 2 shell | complete | `Design Phase 2: navbar, footer and feedback UI` |
| 3 home | complete | `Design Phase 3: hero, ideas strip and bento grid` |
| 4 planner | complete | `Design Phase 4: planner controls and mode tabs` |
| 5 remaining pages | complete | `Design Phase 5: supporting pages and loading states` |

## Phase 5 — supporting pages and loading states

Scope was limited to pages that already exist. No new routes or sections were added.

- New shared `PageHeader` in `components/wander`: icon tile, eyebrow, `clamp()` H1, description
  and an optional action slot, all inside one glass panel.
- **About** now uses `PageHeader` plus `Reveal`-staggered glass cards with `IconTile`; the copy,
  order and links are unchanged.
- **Explore** and **Safety** headers use the shared eyebrow/title/sub-title scale.
- **Trips**, **plan result**, **enrichment** and **discover** loading states now use the shimmer
  `Skeleton` instead of `animate-pulse` blocks.
- **Login / signup / password pages** needed no structural change: they already inherit the pill
  buttons, `rounded-xl` inputs and glass card through the shared classes, verified visually.

### Verified surfaces

Home, Planner, About, Explore, Safety, Trips (signed out), Login, the 404 page and a real
generated `/plan/[id]` (seeded into sessionStorage so the guest path could be inspected)
were all rendered and checked at desktop and 375 px. The result page's day tabs, activity
timeline, price/status chips and transport table all pick up the tokens correctly through the
existing classes.

### Final checks

- `npm run build` and `npm run lint` pass.
- axe-core: **0 violations** on the home page and the planner.
- No horizontal scroll at 375, 768, 1280 or 1536 px.
- No `dark:` classes exist anywhere in `app/` or `components/`.
- Only `motion/react` is used for animation; `framer-motion` is uninstalled.
- No banned package was added: no `next-themes`, `react-router-dom`, `@hugeicons/*`,
  `@aliimam/*`, `matter-js`, `wavesurfer.js`, `@dnd-kit/*`, `tunnel-rat`, `recharts` or
  `@number-flow/react`.
- Nothing from the Watermelon registry was installed with the CLI, so no existing file was
  overwritten and there is no unused demo component to delete.

### Known limitations

- The brief's Phase 3 table is cut off mid-row at the "Save & Share" card, and phases 4–5 are
  not specified beyond the planner and the shell. The bento grid is complete for all five
  features; later work applied the token system to the pages that exist rather than inventing
  new screens.
- `adapt`-style sliders and accordions from Watermelon were deliberately not adopted: the app's
  sliders already keep native semantics, and there is no accordion slot in the existing UI.


## Phase 4 — planner

All planner logic, handlers, validation and payloads are untouched. The work is in
`components/ui/FormControls.tsx`, `components/planner/PlannerForm.tsx`,
`components/planner/TripBasicsCard.tsx` and the page header.

- Inputs are `h-11` / `rounded-xl` and share one focus treatment.
- `ChipGroup` now renders the shared `Chip`, so selection gets the spring check animation and
  keeps `aria-pressed` and the max-selection notice.
- `YesNo` uses a sliding violet pill (`layoutId`) with a plain fallback under reduced motion.
- Mode tabs use the same sliding-pill idea and keep `aria-pressed` and the existing
  `handleTab` call.
- `RangeControl` keeps the native range input visible and focusable. Watermelon's
  `adaptive-slider` hides the input under a motion overlay; we only restyle the track, so
  keyboard and screen-reader behaviour is unchanged and stored values are identical.

### Bugs found and fixed while checking

1. The number stepper's input collapsed to ~50 px inside the three-column card because the
   two separate buttons plus native spinners squeezed it. Both buttons and the field are now
   one pill and the native spinners are hidden (`.no-spinner`); typing and arrow keys still work.
2. "From" and "To" sat side by side in a narrow card, so the "(Optional) we'll suggest!"
   placeholder was cut off. They are stacked with a divider row carrying the swap button.
3. At 375 px the third mode tab was clipped under the Advanced control. The tabs now wrap onto
   their own full-width row below `sm`.

### Checks

Build and lint pass. axe-core: 0 violations. No horizontal scroll at 375, 768, 1280 or 1536 px.
Interaction re-tested after the restyle: two clicks on "Increase number of people" changed the
value 1 → 3, and selecting "Flight" set `aria-pressed="true"`, so state still flows through the
existing store.


## Phase 3 — home page

Structure is now `Hero → IdeasStrip → FeatureBento → HowItWorks → HomeCta`. All original
copy is unchanged; the "Why WanderWise" and "How it works" content moved into their own
components (`FeatureBento`, `HowItWorks`), and `FeatureStrip` was removed.

**Hero.** Two columns on desktop, stacked on mobile. Glass eyebrow pill with a pulsing dot.
The underline under "next?" draws itself with a `pathLength` animation, and a paper plane
loops slowly along a dashed path. Trust chips stagger in. The illustration is a `next/image`
with `priority` and fixed width/height, so there is no layout shift.

Parallax is bounded to 8 px, driven by `pointerType === "mouse"` only, and disabled with
reduced motion. The two floating badges and the decorative sample plan card only appear in
the two-column layout (`lg` and up): in the stacked layout they would sit on top of the
artwork. The sample card is `aria-hidden` and labelled "Sample, not real data".

`SamplePlanCard` is loaded with `next/dynamic`, so its animation code is not in the hero's
first paint.

**Ideas strip.** CSS-keyframe marquee of interest labels only. It pauses on hover and becomes
a static wrapped row under reduced motion.

**Bento grid.** 12 columns on desktop (7+5, then 4+4+4), 2 on tablet, 1 on mobile. Each card
keeps its original title and text and adds one `aria-hidden` illustration: a mini timeline,
a stacked budget bar with a "Within budget" `StatusChip`, a pulsing shield with alert rows,
dietary chips, and a small avatar/copy/share cluster.

### Checks

Build and lint pass. Production console is clean. axe-core: 0 violations.
No horizontal scroll at 375, 768, 1280 or 1536 px.
`overflow-x-clip` on the hero contains its glow; the marquee is contained by
`overflow-hidden` (verified: track 2107 px inside a 375 px viewport).

**Bundle (`/`), measured by `scripts/measure-gzip.mjs` against a worktree at the Phase 0
commit:**

| Metric | Before | After | Change |
|---|---|---|---|
| gzip | 291.9 kB | 326.9 kB | **+35.0 kB** |
| raw | 971.5 kB | 1071.0 kB | +99.5 kB |

Next 16 no longer prints "First Load JS", which is a gzipped figure, so the gzip row is the
comparable number. +35.0 kB is inside the ~60 kB budget. `/planner` went from 293.3 kB to
358.8 kB gzipped, mostly the shared planner/enrichment code that the planner already loaded.


## Phase 1 — foundation

- `components.json` added for the App Router (`app/globals.css` is never written by the CLI).
- Installed `motion`, `clsx`, `tailwind-merge`, `class-variance-authority`; removed
  `framer-motion` after migrating the only import (`Hero.tsx` → `motion/react`).
- Tokens live in `app/globals.css` (`:root`) and are mapped once in `tailwind.config.ts`.
  The shadcn variables (`--background`, `--card`, `--primary`, `--radius`, `--destructive`, …)
  now point at WanderWise values, so borrowed components inherit the palette. There is no
  `.dark` block.
- `cn()` now uses `clsx` + `tailwind-merge`, so installed components can override our classes.
- `components/wander/` holds the shared kit: `Aurora`, `GlassCard`, `Reveal`, `Button` /
  `ButtonLink`, `Chip`, `IconTile`, `SectionHeading`, `GradientText`, `FloatingBadge`,
  `StatusChip`, `Skeleton`, `Eyebrow`. Everything is exported from `components/wander/index.ts`.
- The old `.glass`, `.btn-primary`, `.chip`, … classes were re-pointed at the same tokens, so
  untouched pages immediately pick up the new look while phases roll out.
- `components/layout/Background.tsx` was replaced by the `Aurora` component.

### Checks

The temporary kit page (`/ui-test-temp`) was rendered at 1280 px and 375 px, then deleted.
`npm run build` and `npm run lint` pass. No console errors. No horizontal overflow at 375 px.
axe-core reported **0 violations**; its 46 "incomplete" contrast notes are unmeasurable
translucent/backdrop-blur backgrounds, so the pairs were checked numerically instead:

| Pair | Ratio |
|---|---|
| ink `#0F1B4C` on white | 16.39 |
| muted `#5B6483` on white | 5.84 |
| primary `#4F46E5` on white | 6.29 |
| primary on lavender `#EEE9FF` | 5.31 |
| white on primary | 6.29 |
| emerald-700 / amber-700 / rose-700 / sky-700 on their soft tints | 5.21 / 4.84 / 5.72 / 5.57 |

All clear WCAG AA (4.5:1).

### Found for Phase 2

At 375 px the navbar "Sign In" button is 48 px tall because the label wraps onto two lines.
Fix it as part of the shell work, not by shrinking the text below a readable size.

## Phase 2 — global shell

**Navbar.** Floating glass pill, `top-4`, max width 1152 px. On scroll it adds a stronger
shadow/blur and shrinks padding only, so nothing below shifts. The active link is a violet pill
that slides between links via a shared `layoutId`. Sign In uses the gradient button. The account
dropdown fades and scales, closes on outside click and Escape. Mobile gets a glass sheet with
44 px tap targets, a focus trap, Escape to close, and it closes on route change.

The 375 px Sign In wrap from Phase 1 is fixed with `whitespace-nowrap` and a non-shrinking icon.

**Footer.** Four-column glass card: brand + tagline, Explore links, Plan safely links, and an
emergency card ("Emergency in India 112 · Ambulance 108"). Stacks to two columns on tablet and
one on mobile. Links sit in labelled `<nav>` elements.

**Feedback UI.** `Modal` and `GenerationOverlay` are restyled onto the tokens; their focus,
Escape and scroll-lock logic is unchanged. `TripsPageClient` loading states use the shimmer
`Skeleton`. New `app/not-found.tsx` ("This page took a wrong turn" + Start planning) and
`app/error.tsx` (Retry + Back home).

### Checks

Build and lint pass. No console errors. axe-core: 0 violations on `/` and on the kit.
Mobile menu verified with keyboard: opens, focus stays inside, Escape closes it.



### Note on the brief

The request text stops mid-cell at the "Save & Share" bento card. The bento grid, hero and the
rest of Phase 3 are implemented as specified up to that point; later phases apply the same token
system to the pages that exist rather than inventing new sections.
