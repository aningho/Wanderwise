# WanderWise redesign — "A loud, sunny travel poster that moves"

Branch: `redesign/motion` (not pushed, not deployed).
This replaces the previous pale-blue "Soft Glass Travel" theme with a warm, poster-led
system and scroll-driven motion, while leaving product behaviour untouched.

## Dependencies added

| Package | Version | Why |
|---|---|---|
| `gsap` | 3.15.1 | ScrollTrigger, SplitText, Flip, DrawSVGPlugin |
| `@gsap/react` | 2.1.2 | `useGSAP` scoped setup/cleanup |
| `lenis` | 1.3.29 | Smooth wheel scrolling, synchronous GSAP ticker |

The existing `motion` package is retained only where it already drove UI behaviour
(header account menu, chip check animation, existing `Reveal` wrappers, yes/no controls).

## Design system

- Tokens live in `app/globals.css` as the exact hex values from the brief and are mapped
  in `tailwind.config.ts`. Legacy aliases (`primary`, `accent`, `surface`, `border`) keep
  existing components working; `text-primary` is routed to `--ember` for contrast.
- Fonts: Anton (display), DM Sans (body/UI), Caveat (handwritten accents), all via
  `next/font/google`. Price text stays in DM Sans, so `₹` renders correctly.
- Shape: 28px cards, pill buttons/chips, 14px inputs, 2px ink outlines, hard offset
  shadows, one inline SVG paper-grain tile, boarding-pass perforations and luggage-tag
  hole punches.
- Button labels roll vertically; the duplicate label is `aria-hidden`. Focus rings are
  3px ember/sun and touch controls use 44px minimum heights.
- Shared UI kit (`components/wander`) and form controls were restyled in place; the
  planner and plan section cards now use boarding-pass styling.

## Motion

`components/motion/` contains: `SmoothScroll`, `SplitReveal`, `Marquee`, `Parallax`,
`PinnedExpand`, `StackCards`, `HorizontalSteps`, `Magnetic`, `Sticker`, plus the global
`IntroLoader`, `PageTransition` and `CursorLabel`.

The scroll-linked plane and its dotted right-edge rail (`ScrollProgress`) were removed in
change request #5; see [`CR5_NOTES.md`](CR5_NOTES.md).

- Lenis runs with `autoRaf: false`; a single `gsap.ticker` drives it and
  `ScrollTrigger.update` on Lenis scroll. All listeners/triggers are cleaned up.
- `gsap.matchMedia()` separates desktop, mobile and reduced-motion paths.
- Starting states are created by JavaScript; content is visible without JavaScript, and
  the `<noscript>` rule keeps `Reveal` sections visible.
- The intro loader is compositor-only CSS, max ~1.1s, first visit per session, skippable.
- Scroll reset on route change, back/forward restoration and in-page anchors were tested.
- Print forces white/black, removes global overlays and expands all plan days.

## Home page

Nine scenes: hero with masked lines and sticker highlights; pinned postcard-to-full-bleed
expansion; velocity-reactive crossing tickers with pause; lagoon statement with scrubbed
word opacity; five sticky feature cards with one-shot demos; pinned horizontal steps with
a drawn route and train; curiosity wall with hover flood and pointer-following illustration;
static FAQ; coral closing CTA with magnetic round button and rising ink footer wordmark.

## Other pages

- Planner: segmented mode control, boarding-pass cards with numbered accents and barcodes,
  desktop section index at ≥1280px, sticky day/section jump links, mobile sticky Generate
  bar that hides while a field is focused.
- Plan results: large postcards, sticky itinerary tabs, high-contrast budget/safety panels,
  estimate/verified badges preserved, print layout verified.
- Explore/Discover: oversized type/search, sticker chips, staggered postcards, designed
  loading/empty/error states.
- My Trips: luggage-tag cards, GSAP Flip on list changes, illustrated signed-out/empty
  states, existing confirmation dialogs intact.
- Safety: emergency numbers first and huge, `tel:` links, no stickers or entrance motion.
- About: editorial layout, staggered principles, dashed step line, dark limits statement.
- Auth/404/error: same tokens and typography; 404 is "LOST? HAPPENS."

## Deliberate trade-offs

- The planner side index appears at ≥1280px so the three-column form stays readable at
  1024px. The mobile Generate bar is fixed but slides away on field focus so the on-screen
  keyboard is not covered.
- Below 640px the floating header shows the full-screen menu instead of the coral Start
  planning button; Start planning is the first action inside that menu. This keeps the pill
  usable at 320px.
- Full-page screenshots of pinned home scenes include ScrollTrigger spacer gaps; the
  viewport scene captures in `docs/after/1440/home-*.png` show the real pinned visuals.
- `public/hero.svg` was removed from use and the repository; the hero/postcard are now
  original inline SVG layers in `components/illustrations/`.

## Verification (final build)

- `npm run typecheck`, `npm run lint`, `npm test` (38 tests) and `npm run build`: pass.
- axe WCAG 2.2 AA: 0 violations on `/`, `/planner`, `/safety`, `/about` (after reveal)
  and `/plan/[id]`; 1–2 incomplete contrast checks from overlapping decorative art.
- Lighthouse (local production, idle, mobile preset):
  home performance 86 / accessibility 100; planner performance 94 / accessibility 100;
  LCP 1.1s, CLS 0, TBT 520ms / 260ms. JSON saved in `docs/after/`.
- No horizontal overflow at 320, 390, 768, 1024, 1440, 1920px on six key routes.
- No console/page errors across the route sweep.
- Bundle gzip: `/` 390.0 KB (was 326.9 KB), `/planner` 419.9 KB (was 358.8 KB).
  The increase is GSAP, Lenis and the new motion/illustration components.
- Print: 7-page PDF generated (`docs/after/plan-print.pdf`); page 1 inspected, later
  pages present, no site header/footer.

### Not tested live

Gemini/Tavily calls, Supabase signed-in trip sync and cloud rename/duplicate/delete,
real auth email delivery, and a truly offline browser were not exercised. The verification
server ran with `MOCK_AI=true`; these paths were code-reviewed only.

## Run locally

```bash
npm install
npm run dev
```

Add `.env.local` from `.env.example` for live AI/Supabase. To see the exact verification
state without API calls:

```powershell
$env:MOCK_AI="true"
npm run build
npm run start
```
