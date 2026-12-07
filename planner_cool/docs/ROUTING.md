# Driving-time routing in WanderWise

This document explains how WanderWise gets driving times between the places in a plan, how
it groups and orders them, what the travel blocks in the planner mean, and what happens when
the routing server is unavailable.

## Phase 0 audit: what already existed

Audited on the `google-places` branch before any routing code was written.

| Item | Status before this change |
|---|---|
| OSRM client / any call to an OSRM server | **Missing.** No `lib/routing`, no OSRM URL anywhere. |
| Travel-time matrix (N×N) | **Missing.** Nothing computed pairwise travel time. |
| Clustering by nearness | **Partially exists, but only by haversine.** `lib/places/assign.ts` seeded each day with the highest-ranked place and then greedily added the nearest remaining places. No capacity check, no route cost, no ordering. |
| Route optimisation inside a day | **Missing.** Stops were kept in rank order. |
| Capacity check against the day's time | **Missing.** Only a count quota from the shape step was respected. |
| Travel-time blocks in the planner | **Missing.** `itineraryItemSchema` has a `travelTimeToNext` string that the model writes, but it is shown as a small line inside a place card, not as its own block, and its value is unverified. |
| Place coordinates from Google | **Present and server-only.** `PLACES_FIELD_MASK` already asks for `places.location`, and `PlacePoolItem.location` is kept on the server pool. `toPublicPlace()` strips it. Confirmed against the live data-fields page on 7 December 2026: `location` is a **Text Search Pro** field while `rating` and `userRatingCount` are **Text Search Enterprise**, so requesting it does not raise the billed tier of the existing request. |
| Mock plan travel times | **Present but cosmetic.** `lib/mock/plan.ts` writes strings such as `"15–25 min"` into `travelTimeToNext`. |

So the whole routing pipeline was missing. The haversine assignment in `lib/places/assign.ts`
was replaced by `lib/routing` (selection + clustering + ordering) in Phase 5; the old
functions and their tests were removed with it.

## The pipeline

| Step | What happens | Where |
|---|---|---|
| 1 | Gemini decides places per day and extras | `lib/places/shape.ts` (unchanged) |
| 2 | Score and select the places that will actually be in the plan, drop outliers | `lib/routing/select.ts` |
| 3 | One OSRM Table request for exactly those places (skip when N ≤ 1) | `lib/routing/osrm-client.ts` |
| 4 | Partition the places into days, order each day exactly | `lib/routing/optimizer.ts`, `lib/routing/order.ts` |
| 5 | Capacity check per day; drop the lowest-score place from an overfull day | `lib/routing/optimizer.ts` |
| 6 | Gemini itinerary call receives ordered stops and travel minutes | `app/api/plan/route.ts` |
| 7 | Build travel blocks, day totals, and re-time each day | `lib/routing/timeline.ts` |
| 8 | Return the plan with `routing`, `dayTravelMinutes` and travel items | `app/api/plan/route.ts` |

Everything runs on the server. The browser only ever receives place IDs, names, minute
values, and the `routing.source` flag.

## Why this algorithm

The trip has a fixed number of days, a fixed places-per-day quota from the shape step, a
bounded time per day, and at most 24 places.

- **A plain distance threshold cannot work.** With "cluster within 5 km" you cannot promise
  the right number of day groups or respect a day's quota.
- **"Tour first, cut into days" can jump around.** A global shortest tour optimised for total
  distance does not care that a cut point lands mid-way through a long drive, so a day can
  consist of two far-apart halves.
- **OR-Tools is too heavy.** It needs Python or a C++ service; on a Next.js serverless app
  that is a second deployment for one measure.

With 5–8 stops a day the best open path is exact in microseconds, so the only hard problem is
**which places share a day**. Capacity-aware clustering decides that well in milliseconds, and
local search improves it by evaluating the real driving cost of each day exactly.

## Selection

`lib/routing/select.ts`, weights in `lib/routing/config.ts`.

- `popularity = ln(1 + reviews) / ln(1 + maxReviews)` in the pool (0 when the pool has no
  reviews at all).
- `interest` maps the traveller's interests to Google `types` and name keywords through the
  table in `lib/routing/interests.ts`. A strong match scores 1, a weak match 0.5, no match 0,
  and every place gets 0.5 when the traveller chose no interests. Type names are the ones in
  Google's Text Search (New) "Table A" place types; `lib/routing/interests.ts` only uses
  names from that list.
- `ratingBonus = clamp((rating − 4.0) / 1.0, 0, 1)`.
- `score = 0.6 × popularity + 0.3 × interest + 0.1 × ratingBonus`.

Rules applied in order:

1. The place with the most reviews is always selected unless it is closed (`businessStatus`
   not operational).
2. Outliers: the median latitude and longitude of the candidates is the city centre. A place
   farther than `ROUTING_MAX_RADIUS_KM` (default 60) is dropped unless it is one of the top 3
   by review count, in which case it is kept and may become a day trip.
3. A soft cap keeps no more than about 40% of the chosen places on the same primary type,
   unless the pool has no alternative.
4. Hard cap `ROUTING_MAX_STOPS` (default 24).
5. Extras that resolved to a real Google place (a sunrise point, a mall, a bar) count towards
   N; generic extras have no coordinates and do not.
6. N = 0 or 1 skips the OSRM call entirely.

## The OSRM request

`lib/routing/osrm-client.ts`, server only.

```
GET {OSRM_BASE_URL}/table/v1/{OSRM_PROFILE}/{lon},{lat};{lon},{lat};...?annotations=duration
```

- Coordinates are **longitude first**, because OSRM follows GeoJSON order. A unit test locks
  this; getting it wrong puts every place in the wrong country.
- `durations[i][j]` is the travel time from the i-th to the j-th input coordinate, in seconds,
  and can be `null` when no route exists. The matrix can be asymmetric.
- `OSRM_BASE_URL` defaults to `https://router.project-osrm.org` and is the only value that has
  to change to move to a self-hosted or paid OSRM-compatible server. `OSRM_PROFILE` defaults
  to `driving`, `OSRM_USER_AGENT` to `WanderWise/1.0`.
- A small in-process limiter allows one OSRM request per second per server instance and queues
  the rest. **HTTP 429 is never retried.** A network error or a 5xx is retried once; a 4xx is
  not retried at all.
- `OSRM_TIMEOUT_MS` (default 8000) bounds the request. The whole routing step is capped by
  `ROUTING_TOTAL_BUDGET_MS` (default 6000), after which the estimate matrix is used.
- Identical in-flight requests (same sorted place IDs) are coalesced, so a double click shares
  one call.
- Results are cached **in memory only**, keyed by the sorted Google place IDs plus the
  profile, for `ROUTING_CACHE_SECONDS` (default 86400). Nothing is written to disk, Supabase
  or localStorage. No Google content is cached beyond the place IDs and the durations OSRM
  returned.

### Matrix post-processing

`lib/routing/matrix.ts`:

1. Seconds become minutes.
2. Every `null`, `NaN` or negative cell is replaced by the estimate and flagged in
   `estimatedCells`.
3. The diagonal is 0.
4. `T[i][j] = ceil(seconds / 60 × ROUTING_TIME_FACTOR) + ROUTING_HOP_BUFFER_MIN`, where the
   factor defaults to 1.35 (OSRM times are free-flow, no traffic) and the buffer to 5 minutes
   per hop for parking and walking to the entrance. `T` stays asymmetric and drives the route
   cost.
5. `S[i][j] = (T[i][j] + T[j][i]) / 2` is the symmetric matrix used for clustering.
6. Validation: the matrix must be square, N×N, and finite. Otherwise the whole estimate matrix
   replaces it.

### Estimate fallback

Used when OSRM fails, times out, is rate-limited, or for a null cell:

```
minutes = haversineKm × 1.4 ÷ 30 × 60      (40 km/h road speed, 1.4 detour factor)
minutes = ceil(minutes × ROUTING_TIME_FACTOR) + ROUTING_HOP_BUFFER_MIN
```

The matrix then reports `source: "estimate"`, or `"mixed"` when only some cells were estimated.
The flag travels to the UI so travel blocks can show an "estimate" tag.

## The optimiser

`lib/routing/optimizer.ts`.

### Visit duration and day capacity

`lib/routing/config.ts` maps a primary type or name keyword to a visit length: fort or palace
120, museum or gallery 90, temple or place of worship 45, viewpoint 45, park or garden 90,
beach 90, zoo or amusement park 150, market 60, mall 90, everything else 75 minutes.

`availableMinutes(day)` = the day window for the pace minus meals minus rest. The project's
existing pace windows and meal rules are reused where they exist (`lib/ai/trip-targets.ts`
decides meal counts; the visit targets there are counts, not minutes, so the minute windows
come from the table below). Relaxed 09:00–20:30 with 60 minutes of rest, Balanced 08:30–21:30
with 30, Packed 07:30–22:30 with 0. Meals are 210 minutes a day (breakfast 45, lunch 60, tea
30, dinner 75). Arrival and departure days start or end at the real transport time when it is
known and are shortened accordingly.

### Step A — initial grouping

Days are sorted by quota, largest first. The first seed is the highest-score place; each next
seed is the farthest-point among the top `2 × days` places by score (largest minimum `S`
distance to the seeds already chosen). Then, until every place is assigned, the pair (place,
day with free quota) with the smallest average `S` distance to that day's current places is
taken, tie-broken by higher score. Pinned places (sunrise first, sunset or nightlife last) join
a day by the same cost rule but do not need to be that day's seed.

### Step B — local search

Objective, minimised:

```
total = Σ dayRouteMinutes(day)
      + ROUTING_PRIORITY_WEIGHT × Σ (priority(place) × dayIndex(place))
      + 1000 × Σ max(0, dayTimeUsed − availableMinutes)
```

The only move is swapping two places from different days, which cannot change a day's quota.
It is first-improvement; it stops after a pass with no improving move, at
`ROUTING_MAX_PASSES` (30), or when `ROUTING_OPTIMIZER_BUDGET_MS` (250) runs out. Day route
costs are memoised by the sorted place IDs plus pins.

### Step C — exact order inside a day

The cost of an order is `Σ T[stop k][stop k+1]` on the **asymmetric** matrix. Up to 8 stops
are ordered with Held–Karp dynamic programming (exact); more than 8 use nearest neighbour and
then 2-opt and Or-opt, recomputing the whole changed route (required when the matrix is
asymmetric). A `"first"` pin must be the first stop and a `"last"` pin the last; only the
middle is optimised when both exist. There is no hotel anchor: the function takes an optional
anchor index for later, but nothing passes one today.

### Step D — opening hours (soft)

When hours are known, the day is simulated from its start time. If a stop would be reached
after it closes (or with less than its visit time before closing), the other orders are tried
(all permutations at 7 stops or fewer) and the cheapest order that fits is chosen. If nothing
fits, the cheapest order stays and the stop carries `hoursConflict`, which tells the itinerary
call to say "check opening hours". Unknown hours change nothing.

### Step E — day-trip outliers

A place more than `ROUTING_DAYTRIP_MINUTES` (90) of driving from the rest of its day moves to
the day with the fewest other places, or becomes a single-stop day. If no day can take it, it
becomes a backup.

### Step F — time check and dropping

After ordering, a day whose visit time plus route time exceeds `availableMinutes` loses its
**lowest-score** place (never a pinned stop, never the rank-1 place); the day is re-ordered and
the check repeats. Dropped places become backups. A day left empty takes the best backup
within 40 minutes of its route, otherwise it stays light.

### Day order

Full days may be reordered so the day with the highest total priority comes first. Arrival and
departure days keep their positions.

## Gemini integration

For each day the itinerary call receives the ordered stops (id, name, visit minutes, opening
hours if known, extra kind) and the travel minutes between consecutive stops. The prompt says
the order and the travel minutes are already optimised, must not be changed unless
`hoursConflict` is set, and that the model must not invent coordinates, distances or travel
times. After the call, in code:

1. Each day's tourist stops are matched back to the provided order and restored if the model
   reordered them.
2. Any travel duration the model wrote is overwritten with the matrix value.
3. The whole day is re-timed from its start time.

If the output breaks these rules twice, the day is built from the deterministic timeline with
short template text, so a plan is always valid.

Meal stops and generic extras have no coordinates; a transition touching one keeps the model's
rough estimate and marks the block `source: "estimate"`.

## Travel blocks and re-timing

`lib/routing/timeline.ts` inserts, between two consecutive items that both have coordinates:

```
{ type: "travel", fromId, toId, minutes, mode: "drive", source: "osrm" | "estimate" }
```

Each day is re-timed sequentially from its start time: arrive = previous end + travel, end =
arrive + visit. A visit that arrives before opening waits until it opens. If the day then runs
past its window, the drop rule runs and the day is re-timed. `dayTravelMinutes` is the sum of
the day's travel blocks. No travel block is added for hotel check-in or inter-city legs, which
already have their own transport blocks.

## Plan data

The plan gains optional fields so old saved trips still validate and render unchanged:

- `routing: { source, timeFactor, matrix: { ids, minutes }, generatedAt }`, keyed by place ID
  only — never coordinates.
- `dayTravelMinutes` per day.
- `orderIndex` per item.
- `type: "travel"` items with `fromId`, `toId`, `minutes`, `mode: "drive"`, `source`.

Removing a place, reordering a day and moving a place to another day all recompute from the
stored matrix: no new OSRM call.

## Known limits

- **Swapping in a backup place has no coordinates.** Backups come from the public plan and are
  deliberately coordinate-free. A swap therefore makes no API call; the neighbouring travel
  blocks become `source: "estimate"` using the model's rough value, or are hidden when there is
  none. The day is not re-optimised, because the new place is not in the stored matrix.
- **The public OSRM demo server is for light use only**, with no uptime guarantee and no
  production traffic allowance. Point `OSRM_BASE_URL` at a self-hosted or paid
  OSRM-compatible server before real traffic.
- **Opening hours are soft.** They are shown in `regularOpeningHours.weekdayDescriptions` as
  prose, so only times the parser can read are used; anything unparsed is treated as unknown.
- **Coordinates are approximate.** The travel minutes are estimates and the UI says `≈`.

## Environment variables

| Name | Default | Meaning |
|---|---|---|
| `OSRM_BASE_URL` | `https://router.project-osrm.org` | Table API host; swap it for your own server |
| `OSRM_PROFILE` | `driving` | OSRM profile |
| `OSRM_USER_AGENT` | `WanderWise/1.0` | Honest identifying User-Agent |
| `OSRM_TIMEOUT_MS` | `8000` | Per-request timeout |
| `ROUTING_TIME_FACTOR` | `1.35` | Free-flow to traffic adjustment |
| `ROUTING_HOP_BUFFER_MIN` | `5` | Parking and entrance walking per hop |
| `ROUTING_MAX_STOPS` | `24` | Hard cap on places in the matrix |
| `ROUTING_MAX_RADIUS_KM` | `60` | Outlier distance from the median centre |
| `ROUTING_DAYTRIP_MINUTES` | `90` | A place farther than this from its day is a day trip |
| `ROUTING_PRIORITY_WEIGHT` | `4` | Minutes of driving worth one day-index of priority |
| `ROUTING_MAX_PASSES` | `30` | Local-search pass cap |
| `ROUTING_OPTIMIZER_BUDGET_MS` | `250` | Optimiser CPU budget |
| `ROUTING_TOTAL_BUDGET_MS` | `6000` | Whole routing budget before the estimate matrix is used |
| `ROUTING_CACHE_SECONDS` | `86400` | In-memory matrix cache TTL |

## Verification status

- OSRM Table API behaviour (longitude-first coordinates, seconds, `null` cells, asymmetric
  matrices, `sources`/`destinations`) is taken from the official OSRM v5.24 API documentation.
- Google `location` billing is taken from the live Place Data Fields (New) page.
- The live OSRM demo server was **not** called during development or in tests. Every client
  test mocks `fetch`. The owner should run one real plan and check the `[routing]` log line
  before relying on live values.

## Benchmark

`scripts/bench-routing.ts` builds random synthetic matrices and times the optimiser on a normal
laptop (`npx tsx scripts/bench-routing.ts`, nothing runs it automatically):

```
n= 8 days=2  optimiser=   3.6 ms  stops= 8  travelTotal= 115 min
n= 8 days=4  optimiser=   1.0 ms  stops= 8  travelTotal=  51 min
n= 8 days=6  optimiser=   0.7 ms  stops= 8  travelTotal=  22 min
n=16 days=2  optimiser=  17.0 ms  stops=10  travelTotal= 124 min
n=16 days=4  optimiser=   3.5 ms  stops=16  travelTotal= 168 min
n=16 days=6  optimiser=   3.2 ms  stops=16  travelTotal= 118 min
n=24 days=2  optimiser= 151.5 ms  stops= 9  travelTotal= 123 min
n=24 days=4  optimiser=  30.9 ms  stops=19  travelTotal= 209 min
n=24 days=6  optimiser=  18.3 ms  stops=24  travelTotal= 222 min
```

Worst case 152 ms, well inside the 250 ms target. In the plan route the optimiser normally
runs much shorter: the test suite shows `optMs` of 0–3 ms for 8-place trips.

## Swap-with-backup limitation

Backups come from the public `placePool`, which has no coordinates (they are stripped on the
server). Swapping one in therefore cannot use the stored matrix:

- **No API call is made.** The app does not know the new place's coordinates, so it cannot ask
  OSRM about it.
- The travel blocks around the swapped stop are rebuilt as `source: "estimate"` from the
  model's rough `travelTimeToNext` text, or hidden when there is none.
- The rest of the day keeps its routed blocks, and the day is re-timed.

Removing a place, reordering within a day and moving a place to another day all keep their
coordinates in the server pool for that request, so they recompute from the stored matrix with
**zero** network calls.

## Things that could not be verified

- **Live OSRM responses.** No request was made to `router.project-osrm.org` during this work.
  The parser follows the documented response exactly and is covered by mocked tests.
- **Live Gemini behaviour with the ordered-stop prompt.** The prompt, order restoration,
  travel-minute overwrite and re-timing are all enforced in code after the call, so a model
  that ignores the order cannot break the plan; the live wording itself was not exercised.
- **Opening-hours prose.** Google returns `weekdayDescriptions` as human text such as
  "Monday: 9:00 AM – 5:00 PM". Only the ranges the parser reads are used; anything else is
  treated as unknown, and hours are always a soft rule.
- **OSRM demo limits.** The public server's own per-IP and per-second limits were not
  measured; the client already serialises to one request per second and never retries a 429.

