# TripWise design notes

The finished look is a soft “travel dream” glass interface. The point is to feel airy and
optimistic while keeping the form readable.

## Theme tokens

The palette lives in two places so it is easy to change:

- `app/globals.css` — CSS variables for light/dark colours and the page gradient.
- `tailwind.config.ts` — maps those variables to Tailwind utilities (`ink`, `muted`,
  `accent`, `accent-soft`, `surface`).

| Token | Light | Dark | Used for |
|---|---|---|---|
| Accent | `#5B4BFF` / `#4F46E5` | `#9080FF` | Tabs, buttons, selected chips, sliders |
| Ink | `#0F1B4C`-ish navy | near-white | Headings and primary text |
| Muted | blue-grey | lavender-grey | Supporting text |
| Page | sky blue → lavender → white | deep navy gradient | Full-page background |
| Glass | white 70% + blur | white 8–10% + blur | Cards, navbar, modal |

Primary accent is violet/indigo. Keep saturated violet for actions; do not use it for large
body-text areas.

## Glass recipe

```
rounded-[24px]
border border-white/70
bg-white/70
backdrop-blur-xl
shadow-glass  (a soft violet-tinted shadow)
dark:border-white/10 dark:bg-white/[0.08]
```

`glass-soft` is the lighter version used inside the planner and the result page sections.
The hero image is framed in a `glass` card with a 20px inner radius.

## Type and voice

- Body/UI: **Plus Jakarta Sans** via `next/font/google` (`--font-jakarta`).
- The word **“next?”** uses **Caveat** (`--font-caveat`) in italic violet, with a hand-drawn
  underline and a dashed flight path/paper-plane accent.
- Voice: calm, direct, a little warm. The interface explains assumptions instead of hiding
  them. Buttons are actions (“Generate My Travel Plan”), not vague labels.

## Hero

- “Where to next?” headline, subtext, four pill badges, and a right-side illustration.
- The current illustration is a custom SVG at `public/hero.svg`: a traveller with a backpack,
  a Greek-island-style sea view and a wooden signpost reading Explore / Discover / Travel /
  Repeat. It is original and free to replace.
- **To use a photo:** put it in `public/` (for example `public/hero.jpg`) and change the `src`
  in `components/home/Hero.tsx`. Add a descriptive `alt`. Do not scrape a copyrighted image.
- The planner card overlaps the bottom of the hero using negative margin (`-mt-20`).
- Small floating glass cards (“Advisories checked”, “Budget-first ideas”) add depth without
  covering the illustration.

## Navbar

- A floating glass pill: logo/paper plane + “TripWise”, six links, search, sun/moon theme
  toggle, violet “Sign In” placeholder.
- Active links use a light-violet pill. On mobile, links collapse into a glass menu.
- Theme starts from the OS preference. The toggle writes `tripwise:theme` to localStorage and
  flips the `dark` class on `<html>`. An inline script in `app/layout.tsx` applies the saved
  theme before paint to avoid a flash.

## Planner form

- Outer glass container with three mode tabs and an Advanced/Simple `<details>` menu.
- Six glass sub-cards: Trip Basics, People & Budget, Interests & Preferences, Health & Safety,
  Travel Documents, Extra Options.
- Chips are small glass pills; selected chips are violet with a check. The local transport
  row sits under Travel Mode using the same chip system. Accommodation is intentionally
  **Any / Hostel / Budget Hotel / Hotel / Homestay / Resort / Luxury**.
- Sliders use the native range input with the accent colour; values are shown in a small
  violet pill.
- The unique-trip card is violet-tinted to stand out.
- Desktop (`lg`) is three columns, tablet two, mobile one. The mode tabs scroll horizontally
  on mobile; the Simple mode shows Trip Basics + People & Budget + the unique-trip box.
- Default Advanced = ON on desktop. On a first mobile visit it collapses to Simple; the
  user’s choice is remembered in `tripwise:advanced`.

## Result page

- Same glass language, but more document-like: a sticky section nav on desktop and a
  horizontally scrolling chip nav on mobile.
- Itinerary items use a timeline and type icons; the edit panel is inline and quiet.
- Changed what-if items get a violet ring/background.
- Budget uses a simple SVG donut (no chart dependency). Costs are always labelled `verified`
  or `est.`; the total includes a 10% emergency reserve.
- Safety advice and sources are visually separated; phone numbers are `tel:` links.
- The map is Leaflet + OpenStreetMap, marked “Approximate locations”. Missing coordinates
  are skipped safely.
- Print styles hide the nav, controls and what-if panel, and render all itinerary days. The
  “Download as PDF” action uses the browser’s print dialog.

## Accessibility

- Every input has a visible label; hints are connected with `aria-describedby`.
- Chips and Yes/No buttons expose `aria-pressed`; chip groups use `role="group"` with a label.
- Mode tabs use `aria-pressed`; day tabs use tab roles and an accessible panel.
- The generation overlay uses `role="dialog"`, `aria-modal`, `aria-live` progress text and a
  keyboard-focusable Cancel button; Escape cancels.
- The checklist uses real checkboxes; the progress count is announced.
- Focus-visible outlines use the accent colour. Contrast is checked in both themes.
- If you change the accent, re-check contrast on white glass and dark glass.

## Responsive checks

- 1440 px: three-column planner, hero text/image split.
- 1024 px: three-column planner (optional), sticky result nav.
- 768–1023 px: two-column planner.
- 390 px: single column, scrollable tabs, stacked hero, mobile menu.
