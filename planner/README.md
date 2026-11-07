# TripWise

TripWise is an AI travel planner built with **Next.js App Router + TypeScript + Tailwind CSS**.
It turns a few optional preferences into destination ideas or a full day-by-day plan, with a
budget, safety notes, a checklist, a map and editable activities.

The app uses **Google Gemini** (server-only) for generation and **Tavily Search** for live
research. It still works without API keys by falling back to realistic sample data.

Cloud accounts use **Supabase Auth + Postgres with Row Level Security**. Guests can plan
without signing in; signed-in users can save trips across devices.

---

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

Without Gemini/Tavily keys, or with `MOCK_AI=true`, the app runs in mock mode and marks results
with a “sample data” badge.

```bash
npm run build
npm run lint
npm run typecheck
npm test
```

### Gemini and Tavily (AI layer)

Create `.env.local` and fill in:

```env
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.6-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
TAVILY_API_KEY=...
MOCK_AI=false
NEXT_PUBLIC_APP_NAME=TripWise
```

Both keys are server-only and are never bundled into the browser. Gemini generates structured
JSON; Tavily supplies trimmed research first. Gemini has no web-search tool of its own, and the
server replaces model-generated URLs with Tavily sources.

If Gemini is busy, the app tries the fallback model once, disables SDK auto-retries, and has a
90-second hard timeout so the progress UI cannot hang forever.

---

## Supabase setup (email login + cloud trips)

### 1. Create a project

1. Create a project at <https://supabase.com/dashboard>.
2. Open **Project Settings → API** (or the **Connect** dialog).
3. Copy the **Project URL** and the **anon key**. Newer dashboards may call it a
   **publishable key**; both names work in this project.
4. **Never copy the service role key into this app.** The browser only receives the public
   anon/publishable key. Authorization is enforced by RLS.

### 2. Create the database

Open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and
run it. It creates the `trips` table, an index, the four owner-only RLS policies, and an
`updated_at` trigger.

### 3. Configure env vars

Add to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
# Or, if the dashboard uses the newer name:
# NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Restart `npm run dev`. Both values are public by design and protected by RLS. Do not add a
`SUPABASE_SERVICE_ROLE_KEY` anywhere.

### 4. Configure email auth

In Supabase:

- **Authentication → URL Configuration**
  - Site URL: `https://wanderwise-five-sandy.vercel.app`
  - Redirect URLs: `https://wanderwise-five-sandy.vercel.app/**` and
    `http://localhost:3000/**`
- **Authentication → Providers → Email**
  - Keep **Email** enabled.
  - For local testing you can turn **Confirm email** off. For real users, leave it on and
    configure SMTP (see the warning below).
- Optional: customize the confirmation and recovery email templates. Links must be allowed by
  the redirect URL list above.

### Auth flow

| Route | Purpose |
|---|---|
| `/login` | Email/password sign in and create account tabs, plus “Email me a magic link” |
| `/forgot-password` | Send a password recovery link |
| `/reset-password` | Choose a new password after the recovery link is exchanged |
| `/auth/callback` | Server-side Supabase code exchange; validates `next` before redirect |
| `/trips` | Requires login when Supabase is configured; otherwise guest trips remain available |

- Sessions use cookie-based SSR via `@supabase/ssr`.
- Next.js 16 uses `proxy.ts` (not `middleware.ts`); `lib/supabase/proxy.ts` refreshes the
  session with `getClaims()`.
- The navbar updates immediately through `onAuthStateChange`; logged-in users see an avatar
  menu with their email, My Trips and Sign out.
- `next` redirects only allow same-site paths starting with `/` and not `//`.
- The `/api/*` AI routes are unchanged and still work for guests and signed-in users with the
  existing rate limit.

### Guest and cloud trips

The UI only talks to [`lib/trips`](lib/trips):

- **Guest:** localStorage, same keys as before (`tripwise:trips` and per-trip checklist keys).
  Guest plans still generate and open normally.
- **Signed in:** the `trips` table through the browser Supabase client. RLS prevents reading
  or changing another account’s rows.
- `getTrip` falls back to a local guest trip when the URL is a local trip that has not been
  imported yet.
- Saving a cloud trip removes any same-id guest copy from localStorage.
- Edits and checklist changes are debounced by about one second and show Saving / Saved /
  Not saved. Failed saves keep the on-screen state.
- A guest clicking **Save** gets a dialog: sign in, create an account, or keep the trip on this
  device. The pending plan is kept in `sessionStorage` while logging in, then saved to the
  account when the user returns.
- On first login, if local guest trips exist, TripWise offers to import them. Successful
  imports are removed from localStorage; failures stay there and are reported.
- `/trips` has loading skeletons, an empty state, optimistic rename/delete with rollback, a
  delete confirmation dialog, duplicate, and cloud/local source labels.

### RLS test

1. Create two test accounts, **A** and **B**.
2. Sign in as A and save a trip. Copy its `/plan/<uuid>` URL.
3. In a second browser profile (or after signing out), sign in as B.
4. Open A’s URL. The cloud lookup returns no row and TripWise shows **Trip not found**.
5. In the browser console as B, run:

```js
const { data } = await supabase.from("trips").select("*").eq("id", "A_TRIP_ID");
console.log(data); // []
```

The four policies in `supabase/schema.sql` are what make this work. RLS is enabled on
`public.trips`.

> Supabase’s built-in email sender has a low hourly limit. Before real users arrive, add a
> custom SMTP provider (Resend, Postmark, SendGrid, Amazon SES, etc.) under
> **Authentication → SMTP Settings**.

---

## Theme: monochrome black and white

There is **one light theme only**. The old light/dark toggle, theme script, theme store and
`dark:` classes are removed. `color-scheme: light` is set on `:root`.

All colors are controlled by CSS variables in `app/globals.css` and mapped to Tailwind in
`tailwind.config.ts`.

| Token | Value | Used for |
|---|---|---|
| `--bg-from` / `--bg-via` / `--bg-to` | `#FFFFFF` → `#F4F4F5` → `#E4E4E7` | Page background gradient |
| `--surface` | white, used at ~70% with blur | Glass cards |
| `--border` | `#E4E4E7` | Cards and inputs |
| `--text` | `#0A0A0A` | Main text |
| `--text-muted` | `#6B7280` | Helper text and placeholders |
| `--primary` | `#0A0A0A` | Buttons, active tabs/chips, sliders, checkboxes |
| `--primary-hover` | `#27272A` | Hover state |
| `--primary-foreground` | `#FFFFFF` | Text on black controls |
| `--accent-soft` | `#F4F4F5` | Active nav pill, tinted cards |
| `--ring` | `#0A0A0A` | Focus rings |

- The hero SVG is recolored to grayscale and the image also uses `grayscale contrast-[0.95]`.
- Leaflet tiles use `filter: grayscale(1)`; pins and the route are black.
- The budget donut uses black-to-gray shades with a labelled legend.
- Status UI is monochrome and uses icons + bold text + filled/outlined styles rather than
  red/green/yellow.
- Favicon (`app/icon.svg`), `theme-color`, selection, scrollbar and print styles are neutral.

---

## Routes

| Route | Purpose |
|---|---|
| `/` | Hero, planner and feature strip |
| `/discover` | Three destination recommendations |
| `/plan/[id]` | Full plan; cloud UUID or guest local id |
| `/trips` | My Trips (login required when Supabase is configured) |
| `/login`, `/forgot-password`, `/reset-password` | Email auth screens |
| `/auth/callback` | Supabase email-link code exchange |
| `/explore`, `/safety`, `/about` | Supporting pages |
| `POST /api/discover`, `/api/plan`, `/api/whatif`, `/api/safety` | AI routes (server-only) |

---

## Project structure

```
app/
  api/                     server-only AI route handlers
  auth/callback/           Supabase code exchange
  login, forgot-password, reset-password
  plan/[id]/               result page
  trips/                   server auth guard + My Trips client
components/
  auth/                    AuthProvider, login forms, local-trip importer
  home, layout, planner, plan, discover, trips, ui
lib/
  ai/                      Gemini + Tavily orchestration, prompts, schemas
  search/                  Tavily REST client
  supabase/                browser, server and proxy clients
  trips/                   guest/cloud storage module
  schemas/, mock/, client/
supabase/schema.sql        database, RLS policies and trigger
docs/DECISIONS.md          decisions and trade-offs
design/DESIGN_NOTES.md     monochrome design notes
public/hero.svg            grayscale placeholder illustration
proxy.ts                   Next.js 16 session refresh
```

---

## Privacy and security

- The browser only uses the Supabase URL and anon/publishable key. No service role key exists
  in this repository.
- RLS on `public.trips` allows each signed-in user to select, insert, update and delete only
  their own rows.
- `.env.local` is gitignored. Gemini and Tavily keys are read only by server route handlers.
- Free text is capped and treated as data in prompts; Tavily notes are treated as untrusted
  data too.
- Booking links are search links only. TripWise never books or takes payments.
- Model-generated source URLs are replaced by Tavily’s sanitized sources.
- Guest trips are device-local. Cloud trips are removed from localStorage after a successful
  cloud save, which matters on shared computers.
- The app’s in-memory AI rate limit is still 10 requests/minute/IP.

---

## Manual steps checklist

- [ ] Create a Supabase project.
- [ ] Run `supabase/schema.sql` in the SQL Editor.
- [ ] Copy the project URL and anon/publishable key into `.env.local`.
- [ ] In Supabase → Authentication → URL Configuration, set the Site URL to
      `https://wanderwise-five-sandy.vercel.app` and add redirect URLs
      `https://wanderwise-five-sandy.vercel.app/**` and `http://localhost:3000/**`.
- [ ] In Authentication → Providers → Email, confirm Email is enabled. You can turn off
      “Confirm email” while testing; turn it back on for production.
- [ ] Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) in **Vercel → Project → Settings →
      Environment Variables**, then redeploy.
- [ ] Add a custom SMTP provider before real users arrive: Supabase’s built-in sender has a
      low hourly limit.
- [ ] Test: create A and B accounts, save a trip as A, open its URL as B, and confirm “Trip
      not found”.
- [ ] Add `GEMINI_API_KEY` and `TAVILY_API_KEY` if you want live AI. Set `MOCK_AI=false`.
- [ ] Optional: replace `/public/hero.svg` with a licensed photo and update the single `src` in
      `components/home/Hero.tsx`.
