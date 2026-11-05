# WanderWise design notes

WanderWise uses one **light sky-blue and violet** theme. The glass cards, spacing, rounded
corners, icons and animations are the original travel-dream design; the palette was restored
from the pre-monochrome commit. Dark mode remains removed.

## Theme tokens

All values live in `app/globals.css`; Tailwind maps them in `tailwind.config.ts`.

| Token | Value | Used for |
|---|---|---|
| `--bg-from` / `--bg-via` / `--bg-to` | `#DFF2FF` → `#E9E3FF` → `#FBFAFF` | Full-page gradient |
| `--surface` | white, used at ~70% with blur | Glass surfaces |
| `--border` | soft lavender-gray | Table/input separators |
| `--text` | `#0F1B4C` | Headings and main text |
| `--text-muted` | `#55618A` | Helper text and placeholders |
| `--primary` | `#5B4BFF` | Buttons, active state, sliders, checkboxes |
| `--primary-hover` | `#4F46E5` | Hover |
| `--primary-foreground` | `#FFFFFF` | Text on violet |
| `--accent-soft` | `#EDE9FF` | Active nav pill, tinted cards |
| `--ring` | `#5B4BFF` | Focus rings |

Status colors: emerald for success/within budget, amber for warnings/estimates, rose for
errors. Icons and labels always accompany color.

## Glass recipe

```
rounded-[24px]
border border-white/70
bg-white/70
shadow-glass          // violet-tinted shadow
backdrop-blur-xl
```

`glass-soft` is the lighter version for planner cards and result sections. Icon tiles use
`bg-accent-soft` with violet icons.

## Hero

- “Where to next?” stays in Plus Jakarta Sans. “next?” is italic violet with a hand-drawn
  underline, paper plane and dashed flight path.
- The colorful SVG at `public/hero.svg` is the original sky/sun/sea illustration. It is not
  grayscaled.
- Floating badges are neutral glass with violet/emerald icons.
- Primary buttons are violet with white text; secondary buttons are white glass with a border.

## Home and planner

- `/` is marketing-only: hero, four badges, feature strip, three “How it works” steps and a
  bottom CTA. There is no form.
- `/planner` has a compact header and the full planner form.
- The navbar’s Planner link goes to `/planner`; there is no scroll-to-section link.
- Form state is held by Zustand and survives client navigation to Explore/Safety and back.
  It resets after a plan is generated and saved, or when the user chooses Clear form.

## Planner form

- Three mode tabs, a Simple/Advanced dropdown, and six glass cards in Advanced mode.
- Selected tabs, chips, segmented controls and sliders use violet.
- **Simple mode:** Trip Basics, People & Budget and the unique-trip card share a three-column
  row on desktop. The textarea grows and its counter sits beneath it. Tablet spans two columns;
  mobile stacks.
- Helper notes use `mt-auto` to avoid unexplained bottom gaps.
- Advanced mode keeps the six cards plus the unique-trip card inside Extra Options.

## Result page

- Same glass language and document-like sticky section nav.
- Changed what-if items use violet highlights.
- The budget donut uses the original blue/violet/green/amber/rose shades, with a labelled legend.
- Leaflet tiles are colorful; markers and the route line are violet.
- Hotel/transport/food enrichment sections use loading skeletons, NA empty states and Retry
  buttons. Live prices are visually separated from estimates.
- Status UI uses green, amber and rose with icons; it never relies on color alone.
- Checklist progress uses emerald and real checkboxes.

## Auth screens

- `/login` and `/signup` are separate glass cards; no tab switcher.
- Primary actions are violet. Password show/hide controls, strength hint, error `role="alert"`
  regions and confirmation/resend states match the same styles.
- `/trips` shows a signed-out explanation with a locked bookmark, benefits and sign-in/create
  buttons; it does not redirect immediately.
- The guest plan banner is amber glass. Saving requires an account.

## Accessibility

- Visible labels for every input; hints use `aria-describedby`.
- Chips/toggles expose `aria-pressed`; errors and save status use `aria-live`.
- Focus-visible outlines use the violet ring token.
- Status colors are never the only signal.
- Modal dialogs use the native `<dialog>` element and Escape/backdrop close behavior.
- Signed-out My Trips and auth pages show a skeleton while the session is loading.
