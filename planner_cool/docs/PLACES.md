# Google Places in WanderWise

This document explains how WanderWise uses Google Places API (New) to supply **real
tourist place names** for a plan, how requests are budgeted, and what happens when
Google is unavailable. Nothing here is a secret: the key stays on the server.

## Why this exists

Before this change, Gemini invented the tourist places in a plan. That produced
convincing-sounding but unverifiable names. Now:

1. **Gemini decides the shape** of the trip: how many tourist places each day should
   visit, and whether a day should include a non-tourist extra (sunrise, sunset,
   mall, market, nightlife, family night). Gemini never sees or writes place names in
   this step.
2. **Google Places Text Search (New)** returns real places for
   `top tourist attractions in {destination}`, ranked by **number of ratings**
   (`userRatingCount`, the "most visited" signal).
3. **Gemini writes the itinerary** using only the returned places, and the server
   validates that every tourist stop references a real place from the pool.

## The flow, step by step

| Step | What happens | Where |
|---|---|---|
| 1 | Normalise the request (destination, days, pace, age groups, interests, nightlife wish, free text). | `app/api/plan/route.ts` |
| 2 | In parallel: Gemini shape call and Google tourist request #1 (`pageSize: 20`). | `lib/places/shape.ts`, `lib/places/build-plan.ts` |
| 3 | Clean the Google results: drop closed, non-tourist and duplicate places; rank by ratings. | `lib/places/clean.ts` |
| 4 | Clamp the shape in code and compute `want`. | `lib/places/shape.ts`, `lib/places/request-plan.ts` |
| 5 | Resolve extras from the pool, or note which need one optional extras request. | `lib/places/extras.ts` |
| 6 | One optional extras request for a real mall, market or bar name. | `lib/places/build-plan.ts` |
| 7 | A second tourist page only if the cleaned pool is still smaller than `want`. | `lib/places/build-plan.ts` |
| 8 | Assign the most-rated places first, grouped by distance. | `lib/places/assign.ts` |
| 9 | Gemini itinerary call with only the assigned places; validate, repair once, refill deterministically. | `app/api/plan/route.ts`, `lib/places/plan-places.ts` |
| 10 | Return the plan with `placePool`, `placeSources`, `placesRequestsUsed` and `placesFallback`. | `app/api/plan/route.ts` |

A plan whose destination is not chosen yet still uses the existing Discover flow.
Google is only called **after** a destination is final.

## Request budget

Google bills **per request**, not per result. Asking for 20 results costs the same
as asking for 10, so the first request always uses `pageSize: 20`.

| Rule | Detail |
|---|---|
| Wanted places | `want` = the sum of the tourist places Gemini chose for all days. |
| Safety buffer | `buffer` = clamp(ceil(want × 0.25), 2, 6). |
| Typical plan | `want` 16 + buffer 4 = 20, which fits in **one** request. |
| Extra page | A second tourist request only if the cleaned pool is smaller than `want`. |
| Extras request | At most one request for mall, market or nightlife names. |
| Per-plan cap | `PLACES_MAX_REQUESTS_PER_PLAN` (default 3): 1 tourist + 1 extras + 1 spare. |
| Daily soft cap | `PLACES_DAILY_LIMIT` (default 30) requests per UTC day, per server process. |

Each plan logs one line on the server:

```
[places] requests=1 pool=19 used=16 fallback=no
```

## The Google request

`lib/places/google-client.ts` sends one `POST https://places.googleapis.com/v1/places:searchText`:

- Headers: `Content-Type: application/json`, `X-Goog-Api-Key` (from
  `GOOGLE_PLACES_API_KEY`) and `X-Goog-FieldMask`.
- Body: `textQuery`, `pageSize: 20`, `languageCode: "en"`, `regionCode: "IN"` for
  India, and `pageToken` for a second page.
- The field mask is exactly:

  ```
  places.id, places.displayName, places.rating, places.userRatingCount,
  places.formattedAddress, places.types, places.primaryType, places.location,
  places.businessStatus, places.regularOpeningHours, nextPageToken
  ```

  These fields stay inside the **Text Search Enterprise** tier, which rating and
  rating count already require, so the cost per request does not rise. Atmosphere-tier
  fields are listed in `DENIED_FIELD_FIELDS`, and a unit test fails if the mask ever
  contains one.

### Error and quota protection

| Case | Behaviour |
|---|---|
| Network error or HTTP 5xx | Retry exactly once, then give up and use the fallback. |
| HTTP 400, 401, 403, 404 | No retry. Typed error, then the fallback. |
| HTTP 429 or quota message | **No retry.** The provider is paused for 10 minutes in this process. |
| Missing key | Google is never called; the AI fallback runs. |
| Daily soft limit reached | Google is skipped; the AI fallback runs. |
| Identical in-flight query | Two simultaneous calls share one Google request (coalescing, not a cache). |

### Caching

Google's terms allow caching **place IDs** only. WanderWise does not cache place
names, ratings or addresses on disk, in Supabase or in a long-lived memory cache.
`PLACES_CACHE_SECONDS` defaults to `0` (off). Only the in-flight coalescing above
reuses a call, and it ends as soon as the request finishes.

## Cleaning, dedupe and ranking

`lib/places/clean.ts` does the work in this order:

1. Drop items without an id or display name, and permanently or temporarily closed places.
2. Dedupe by place ID.
3. Dedupe by normalised name: lowercase, remove punctuation and diacritics,
   collapse spaces, remove filler words (`the`, `a`, `of`, `and`) and alias words
   (`fort`, `palace`, `temple`, `museum`) for comparison. Two places are duplicates
   if their names are equal, one contains the other, their token overlap is at least
   0.8, or they are fuzzy variants ("Amber Fort" and "Amer Fort"). A child and parent
   with the same address prefix also collide. The more-rated one is always kept.
4. Keep malls, bars and clubs out of the tourist pool (they remain extras candidates).
5. Apply the quality filter (`PLACES_MIN_RATING` 4.0, `PLACES_MIN_REVIEWS` 20). If
   that leaves fewer than `want`, relax reviews to 5, then rating to 3.6, before
   asking for another page.
6. Sort by `userRatingCount` descending, tie-break by rating, and assign rank 1..N.

## Assigning places to days

`lib/places/assign.ts` takes the top `want` places. For each day it seeds the
highest-ranked unassigned place, then adds the nearest unassigned places by
haversine distance until that day's quota is filled. Day 1 always contains the most
rated place. Leftovers become `placePool` backups. Swaps use those backups first.

## Extras

| Extra | How it is resolved |
|---|---|
| `sunrise`, `sunset` | From the pool: the best place that suits it (viewpoint, point, lake, beach, hill, ghat, fort, dam, park). The place leaves the tourist pool. Otherwise a clearly generic slot. |
| `mall`, `market`, `night_market` | From the pool first. If none fits, one extras request (`famous shopping malls and night markets in …`). Otherwise a generic slot. |
| `nightlife` | Only when the age rule allows it. Extras request (`popular bars and pubs in …`), else generic. Every nightlife item shows "Entry needs ID. Legal drinking age differs by state." |
| `family_night` | A generic family evening (night market, light show, cultural show). |

A generic slot carries no business name and no price, for example
"Evening at a popular local mall or market (ask your hotel for the nearest)".

The age rule is enforced twice: in the shape prompt and again in code. A bar or club
returned by Google for a kids or seniors trip is removed and replaced with a
`family_night` generic slot.

## Fallback

`PLACES_FALLBACK` (default `ai`):

| Trigger | Behaviour |
|---|---|
| No key, soft daily limit, provider paused, Google error, zero results | `ai`: the old AI/Tavily path fills only the missing places, marked `source: "ai"`. |
| Same triggers with `PLACES_FALLBACK=none` | No old-path fill. The plan stays valid with the places that exist. |
| Any fallback | The plan records `placesFallback` (`none`, `partial`, `full`) and shows an existing-style note. |

The app never crashes and never shows a blank itinerary.

## Reuse (no wasted requests)

Regenerate, What-if, the budget-style switch, swap and remove **reuse the plan's own
`placePool`**:

- Regenerate sends the saved pool and the plan route assigns from it with **zero**
  Google requests.
- What-if and the budget switch only call Gemini or change local numbers.
- Swap offers an unused backup from the same trip.
- Only a changed destination, or a day count that needs more places than the pool
  holds, triggers a new Google request, and then only for the missing amount.

Saved trips store each place's `placeId`, so a reopened plan keeps its pool.

## Environment variables

| Name | Default | Meaning |
|---|---|---|
| `GOOGLE_PLACES_API_KEY` | — | **Server-only** key. Never prefix with `NEXT_PUBLIC_`. |
| `PLACES_MAX_REQUESTS_PER_PLAN` | `3` | Hard cap of Google requests for one plan. |
| `PLACES_EXTRA_REQUESTS` | `1` | Cap of requests used for non-tourist extras. |
| `PLACES_DAILY_LIMIT` | `30` | Process-local soft cap per UTC day. The console quota is the real stop. |
| `PLACES_FALLBACK` | `ai` | `ai` fills missing places the old way; `none` does not. |
| `PLACES_MIN_RATING` | `4.0` | Quality filter for tourist places. |
| `PLACES_MIN_REVIEWS` | `20` | Quality filter for tourist places. |
| `PLACES_CACHE_SECONDS` | `0` | Optional short in-memory cache. `0` disables it. |

## Probing the live response

`scripts/probe-places.ts` makes **one** request and prints the real response shape.
It reads `GOOGLE_PLACES_API_KEY` from your shell or from `.env.local`, so no extra
setup is needed. Nothing runs it automatically.

```bash
node --experimental-strip-types scripts/probe-places.ts "top tourist attractions in Jaipur"
```

Expected output on a healthy key: `HTTP 200`, about 20 places, `nextPageToken:
present`, then one line per place with its id, name, rating and review count.

### Verification status

The parser and cleaning rules have been checked against **one live request**
("top tourist attractions in Jaipur", 6 December 2026): 20 places returned, every
field in the mask present, 16 usable tourist places after cleaning, ranked by review
count, no duplicates. A full plan with the live key used **1 Google request** and
returned 3 real stops (Amber Palace, 175k ratings; Hawa Mahal, 170k; Nahargarh Fort,
79k). Regenerating from the saved pool used **0** requests. The live response is not
committed to the repository, because Google's terms do not allow storing place names,
ratings or addresses outside the request.

## Google terms decisions

- **No content caching.** Only place IDs may be stored. No place names, ratings or
  addresses are cached on disk, in Supabase or in a long-lived memory cache.
- **No Google places on the Leaflet map.** The Leaflet map is an OpenStreetMap map,
  and Google's terms do not allow Google Places data on a non-Google map. Google
  places therefore carry no coordinates in the browser, and the map section hides
  itself when it would have nothing left to show.
- **Attribution.** When Places results are shown without a Google Map, the policy
  asks for the Google Maps attribution near the content. The itinerary shows
  "Google Maps place data" under the list, with `translate="no"` so browsers do not
  translate the mark. Ratings and review counts come from Google Places as returned.
- **Other Google fields** (reviews, editorial summaries, delivery flags and similar
  Atmosphere fields) are never requested.
