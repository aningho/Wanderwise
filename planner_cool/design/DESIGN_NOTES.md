# WanderWise design notes

> **Superseded.** These notes describe the earlier "Soft Glass Travel" theme. The current
> "loud, sunny travel poster" redesign is documented in
> [`docs/REDESIGN_NOTES.md`](../docs/REDESIGN_NOTES.md).

WanderWise uses one **light sky-blue, lavender and violet glass** theme. There is no dark
mode, no toggle and no `prefers-color-scheme` branch. `color-scheme: light` is set once.

## Theme tokens

All values live in `app/globals.css`; Tailwind maps them once in `tailwind.config.ts`.

| Token | Value | Used for |
|---|---|---|
| `--bg-from` / `--bg-via` / `--bg-to` | `#DCEBFF` → `#E9E4FF` → `#FAF9FF` | Page background gradient |
| `--surface` | white, used at ~70% with blur | Glass cards |
| `--border` | `#DCE0F5` | Cards and inputs |
| `--text` | `#0F1B4C` (dark navy) | Main text |
| `--text-muted` | `#64748B` (slate) | Helper text and placeholders |
| `--primary` | `#4F46E5` | Primary buttons, active tabs/chips, sliders, checkboxes |
| `--primary-hover` | `#6D4AFF` | Hover state |
| `--primary-foreground` | `#FFFFFF` | Text on violet controls |
| `--accent-soft` | `#EEE9FF` | Active nav pill, tinted cards, icon tiles |
| `--ring` | `#6D4AFF` | Focus rings |

Shadows are violet-tinted: `shadow-glass` is `rgba(79,70,229,.28)` and `shadow-soft` is
`rgba(109,74,255,.18)`.

## Glass recipe

```
rounded-[24px]
border border-white/70
bg-surface/70
shadow-glass
backdrop-blur-xl
```

`glass-soft` is the lighter version for planner cards and result sections. Icon tiles use
`bg-accent-soft` with violet icons.

## Background

`components/layout/Background.tsx` draws fixed, blurred sky-blue and lavender cloud shapes
over the body gradient. The navbar and cards sit on top with white translucent glass.

## Hero

- “Where to next?” is dark navy. “next?” is violet italic in Caveat with a violet underline
  and dashed paper-plane flight path.
- The hero SVG (`public/hero.svg`) is the original illustration recoloured for this theme:
  light blue sky, yellow sun, blue sea, warm sand cliff, wooden signposts, and a traveller
  with a violet jacket and mustard backpack. The old grayscale filter was removed.
- Floating badges use glass surfaces, violet icons and dark navy text.
- Primary buttons are violet; secondary buttons are white glass with a violet-tinted border.

## Navbar

- Floating glass pill with logo, six links, search and account control.
- Logged out: violet **Sign In** button linking to `/login?next=<current path>`.
- Logged in: a violet round avatar with the first letter of the email. The dropdown shows the
  email, **My Trips** and **Sign out**.
- Active links use a light violet pill with dark navy text. Mobile links collapse into a glass
  menu. The nav highlights the route from `usePathname`.
- There is no theme toggle.

## Planner form

- `/planner` has a compact header, three mode tabs, a Simple/Advanced dropdown and the form.
- Selected tabs, chips, segmented controls and slider fills are violet with white text.
- Sliders use a violet filled track/thumb and a light lavender remaining track.
- Icon tiles are light lavender with violet icons.
- **Simple mode:** Trip Basics, People & Budget and the unique-trip card share a three-column
  row on desktop (`items-stretch`). The unique-trip textarea grows to fill the card (`flex-1`),
  with its counter under the textarea. On tablet it spans the full width under the first two
  cards; on mobile it stacks.
- Helper notes use `mt-auto` so cards of unequal content lengths do not leave unexplained
  bottom gaps. Advanced mode is unchanged apart from this tidy-up.

## Result page

- Same glass language and document-like sticky section nav.
- Changed what-if items use a violet ring/background.
- The budget donut uses blue-to-violet segments (`#4F46E5`, `#6D4AFF`, `#3B82F6`, `#8B5CF6`,
  `#60A5FA`, `#A78BFA`, `#C4B5FD`) with a labelled legend.
- Map tiles are full colour; markers are violet and the route line is indigo.
- Status colours are semantic:
  - Within budget / found prices: emerald.
  - Estimates and warnings: violet and amber.
  - Errors and unsafe actions: red.
- Price badges show `found`, `estimate` or `NA`, with a tooltip explaining each.
- Hotel, transport and food cards use the same violet glass palette.

## Auth screens

- `/login` and `/signup` are separate pages with no tab switcher. Each links to the other and
  preserves the `next` parameter.
- `/forgot-password` and `/reset-password` use the same glass card.
- Errors use `role="alert"` with an alert icon; success/notice blocks use a check or mail icon.
- “Continue without an account” is visually secondary.

## Accessibility

- Visible labels for every input; hints use `aria-describedby`.
- Chips and toggles expose `aria-pressed`; error and save status regions use `aria-live`.
- Focus-visible outlines use the violet ring token.
- Status colours are never the only signal: icons and bold labels carry the meaning too.
- Modal dialogs use the native `<dialog>` element and Escape/backdrop close behaviour.
