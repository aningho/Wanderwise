# TripWise design notes

TripWise uses one **light, monochrome** theme: white and warm-gray surfaces, near-black text
and black as the only accent. The same glass cards, spacing, rounded corners, icons and
animations remain from the original travel-dream design.

## Theme tokens

All values live in `app/globals.css`; Tailwind maps them in `tailwind.config.ts`.

| Token | Value | Used for |
|---|---|---|
| `--bg-from` / `--bg-via` / `--bg-to` | `#FFFFFF` → `#F4F4F5` → `#E4E4E7` | Full-page gradient |
| `--surface` | white, used at ~70% with blur | Glass surfaces |
| `--border` | `#E4E4E7` | Cards and inputs |
| `--text` | `#0A0A0A` | Headings and main text |
| `--text-muted` | `#6B7280` | Helper text and placeholders |
| `--primary` | `#0A0A0A` | Buttons, active state, sliders, checkboxes |
| `--primary-hover` | `#27272A` | Hover |
| `--primary-foreground` | `#FFFFFF` | Text on black |
| `--accent-soft` | `#F4F4F5` | Active nav pill, tinted cards |
| `--ring` | `#0A0A0A` | Focus rings |

There is no dark theme, no theme provider, no `dark:` classes and no `prefers-color-scheme`
branch. `color-scheme: light` is set once on `:root`.

## Glass recipe

```
rounded-[24px]
border border-border
bg-surface/70
shadow-glass          // neutral rgba(0,0,0,0.18) at the deepest point
backdrop-blur-xl
```

`glass-soft` is the lighter version for planner cards and result sections. Icon tiles use
`bg-accent-soft` with black icons.

## Hero

- “Where to next?” stays in Plus Jakarta Sans. “next?” stays italic in `#404040`; the
  hand-drawn underline and paper plane are `#0A0A0A`; the dashed flight path is `#A1A1AA`.
- The SVG illustration at `public/hero.svg` is recolored to grayscale and the image also uses
  `grayscale contrast-[0.95]`.
- Floating badges are neutral glass with black or gray icons.
- Primary buttons are black with white text; secondary buttons are white with a gray border.

## Navbar

- Floating glass pill with logo, six links, search and account control.
- Logged out: black **Sign In** button, linking to `/login?next=<current path>`.
- Logged in: a black round avatar with the first letter of the email. The dropdown shows the
  email, **My Trips** and **Sign out**.
- Active links use a light-gray pill with black text. Mobile links collapse into a glass menu.
- There is no theme toggle.

## Planner form

- Three mode tabs, a Simple/Advanced dropdown, and six glass cards in Advanced mode.
- Selected tabs, chips, segmented controls and slider fills are black with white text.
- Sliders use a black filled track/thumb and a light-gray remaining track.
- Icon tiles are light gray with black icons.
- **Simple mode:** Trip Basics, People & Budget and the unique-trip card share a three-column
  row on desktop. The unique-trip textarea grows to fill the card, with its counter beneath the
  textarea. On tablet it spans the full width under the first two cards; on mobile it stacks.
- Helper notes use `mt-auto` so cards of unequal content lengths do not leave unexplained
  bottom gaps.
- Advanced mode remains six cards, with the unique-trip card inside Extra Options.

## Result page

- Same glass language and document-like sticky section nav.
- Changed what-if items use a dark ring/background rather than a colored highlight.
- The budget donut uses black-to-light-gray segments and a labelled legend.
- Map tiles are grayscaled with CSS; markers and the route line are black.
- Status UI is monochrome:
  - Within budget: light-gray fill, check icon.
  - Over budget: white fill with a black outline, alert icon.
  - Warnings: white/light-gray with an alert triangle.
  - Errors: filled black with white text and an alert triangle.
- Checklist progress uses a black fill and real checkboxes.

## Auth screens

- `/login`, `/forgot-password` and `/reset-password` use the same glass card and black/white
  controls.
- Sign in / Create account is a segmented black-pill control.
- Errors use `role="alert"` with an alert icon; success/notice blocks use a check or mail icon.
- “Continue as guest” returns to the planner and is visually secondary.

## Accessibility

- Visible labels for every input; hints use `aria-describedby`.
- Chips and toggles expose `aria-pressed`; error and save status regions use `aria-live`.
- Focus-visible outlines use the black ring token.
- Status colors are never the only signal: icons, bold labels and filled/outlined styles carry
  the meaning too.
- Modal dialogs use the native `<dialog>` element and Escape/backdrop close behavior.
