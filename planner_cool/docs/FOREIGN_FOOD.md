# Foreign food recommendations

## Confirmed failure

For a Singapore plan the food section is empty or thin because:

1. `lib/ai/sources.ts` restricts food searches to Zomato, Swiggy and TripAdvisor India.
2. Google Places is only queried for tourist attractions, so the pool has no restaurants.
3. `lib/ai/prompts/enrichment.ts` tells the model prices are INR and that it must not convert.
4. `lib/enrichment/fallback.ts` can only reuse names already held in the plan, and a foreign plan holds none.

The Phase 0 fixture in `tests/fixtures/foreign-food-singapore.ts` reproduces this: Tavily returns Singapore food snippets, the old model answer is empty, and the deterministic food fallback has no names to reuse.

## Verified facts (2026-12-13)

### Google Places Text Search (New)

Source: https://developers.google.com/maps/documentation/places/web-service/text-search

- Endpoint: `POST https://places.googleapis.com/v1/places:searchText`.
- Request fields used: `textQuery`, `pageSize` (1-20), `languageCode`, `regionCode`, `includedType`, `strictTypeFiltering`.
- `includedType` accepts one Table A type. `strictTypeFiltering` only applies with `includedType`.
- `regionCode` is a two-character CLDR code with a bias effect. Most values match ISO 3166-1; the UK is `gb`.
- Response `Place` fields used: `id`, `displayName`, `rating`, `userRatingCount`, `formattedAddress`, `types`, `primaryType`, `location`, `priceLevel`, `priceRange`, `businessStatus`.
- `priceLevel` enum: `PRICE_LEVEL_UNSPECIFIED`, `PRICE_LEVEL_FREE`, `PRICE_LEVEL_INEXPENSIVE`, `PRICE_LEVEL_MODERATE`, `PRICE_LEVEL_EXPENSIVE`, `PRICE_LEVEL_VERY_EXPENSIVE`.
- `priceRange` is `{ startPrice?: Money, endPrice?: Money }`. `startPrice` is inclusive; `endPrice` is exclusive and may be missing, meaning an unbounded upper range.
- `Money` is `{ currencyCode: string, units: string (int64), nanos: integer }`.
- `businessStatus` values include `OPERATIONAL`, `CLOSED_TEMPORARILY`, `CLOSED_PERMANENTLY`, `FUTURE_OPENING`.

### Billing tiers

Source: https://developers.google.com/maps/documentation/places/web-service/data-fields

- `rating`, `userRatingCount`, `priceLevel` and `priceRange` are Text Search **Enterprise** fields.
- `regularOpeningHours` is also Enterprise.
- `businessStatus`, `displayName`, `formattedAddress`, `location`, `primaryType`, `types` are Text Search Pro.
- `nextPageToken` and `places.id` are Text Search Essentials (IDs Only).
- Atmosphere fields (`servesVegetarianFood`, `servesBreakfast`, `servesLunch`, `servesDinner`, `reviews`, `delivery`, `outdoorSeating`, and the other current deny-list fields) are Text Search Enterprise + Atmosphere.
- The restaurant request therefore stays on the Enterprise SKU with `priceLevel` and `priceRange` added, and moves to Enterprise + Atmosphere only when `PLACES_FOOD_ATMOSPHERE=true`.

### Place types

Source: https://developers.google.com/maps/documentation/places/web-service/place-types

Table A names verified and used by `lib/food/categories.ts`:

`restaurant`, `cafe`, `bakery`, `breakfast_restaurant`, `brunch_restaurant`, `coffee_shop`, `coffee_stand`, `tea_house`, `dessert_restaurant`, `dessert_shop`, `ice_cream_shop`, `food_court`, `fast_food_restaurant`, `vegetarian_restaurant`, `vegan_restaurant`, `halal_restaurant`, `indian_restaurant`, `north_indian_restaurant`, `south_indian_restaurant`, `asian_restaurant`, `asian_fusion_restaurant`, `chinese_restaurant`, `japanese_restaurant`, `korean_restaurant`, `thai_restaurant`, `vietnamese_restaurant`, `malaysian_restaurant`, `indonesian_restaurant`, `singaporean_restaurant` is **not** present, `mediterranean_restaurant`, `middle_eastern_restaurant`, `lebanese_restaurant`, `turkish_restaurant`, `seafood_restaurant`, `pizza_restaurant`, `hamburger_restaurant`, `sandwich_shop`, `noodle_shop`, `ramen_restaurant`, `sushi_restaurant`, `dim_sum_restaurant`, `dumpling_restaurant`, `buffet_restaurant`, `bistro`, `bar`, `pub`, `wine_bar`, `cocktail_bar`, `juice_shop`, `snack_bar`, `market`.

`food` and `establishment` are Table B response-only types. They are accepted as classification hints but never used as `includedType` filters.

### Maps URLs

Source: https://developers.google.com/maps/documentation/urls/get-started

- Search URL: `https://www.google.com/maps/search/?api=1&query=...`.
- `api=1` is required.
- `query_place_id` only works together with `query`.
- `utm_source` and `utm_campaign` are optional.
- No API key is needed and opening the link does not incur Maps Platform usage.
- Storing URLs built from Places data is subject to the Maps Platform caching terms; place IDs may be stored indefinitely.

### Frankfurter

Source: https://frankfurter.dev/

- Public API: `https://api.frankfurter.dev`.
- No API key.
- v2 rate endpoint: `GET /v2/rate/{base}/{quote}`.
- Example response: `{"date":"2026-12-13","base":"SGD","quote":"INR","rate":71.37}`.
- v2 rates endpoint: `GET /v2/rates?base=usd&quotes=inr,sgd`.
- The v1 API remains available but v2 is current.
- The service reports 219 currencies and other assets from 112 sources.
- Verified supported currencies include SGD, THB, MYR, IDR, AED, JPY, KRW, VND, LKR, NPR, MVR, USD, GBP and EUR.
- Rates are reference rates, not live market quotes; caching is allowed.
- No conversion endpoint; multiply by `rate`.

## Decisions

- `HOME_COUNTRY` defaults to `IN`; `HOME_CURRENCY` defaults to `INR`.
- Foreign food Places requests use the Text Search Enterprise field mask with `priceLevel` and `priceRange`. Atmosphere fields stay off by default.
- Google food names, ratings, addresses and coordinates are merged in memory after the Gemini call. They are never put in the Gemini payload or `llm_cache`.
- The Gemini combined answer contains only Tavily-extracted candidates and general `mustTry` dishes. Day and slot allocation happens in code.
- Foreign Tavily food searches use open-web queries first; at most one query uses the global domain list.
- Prices keep the local currency and are converted with Frankfurter or the static fallback. Static rates are labelled `estimate`.
- Local dish stops are generic dish plus area/city suggestions. They never carry a business name.
- Old saved trips with the previous per-day food shape remain readable by the loose plan schema and the UI.

## Phase log

- Phase 0: audit complete, docs written, Singapore fixture added.
- Phase 0 failure: the pre-change engine returns no reusable food names for Singapore because the fallback only reads existing names.
- Phase 1: `lib/geo/countries.ts`, `resolveDestinationCountry`, `lib/currency/rates.ts`, generated `static-rates.json` and tests.
- Phase 2: `lib/food/categories.ts`, `lib/places/food.ts`, food queries, food field mask, deny-list split and tests.
- Phase 3: `lib/search/food-sources.ts`; India keeps its plan, foreign and unknown destinations use open web first plus one global-domain query.
- Phase 4: extract-only food schema and prompt, snippet validation, `for_two` conversion, ISO currency validation, cache boundary test and `PROMPT_VERSION=2026-12-13.2`.
- Phase 5: `lib/food/allocate.ts`, `lib/food/cost-index.ts`, progressive budget estimate and allocation tests.
- Phase 6: pipeline country resolution, parallel food Places request, wait rule, `enrichment:food` allocation, telemetry and Singapore end-to-end test.
- Phase 7: local-plus-INR food prices, price-level chips, Google rating/Maps links, tags, source dates, foreign note and Google attribution.

## Implementation summary

### Country and currency

`resolveDestinationCountry` checks the explicit country, then well-known cities, then the most common last address segment from the attraction pool. It returns the ISO2 code, local currency, confidence and `isForeign`.

`getRateToInr` calls Frankfurter v2 with a 6 s timeout, one retry on network or 5xx and no retry on 4xx. Successful rates are cached in memory for `CURRENCY_CACHE_SECONDS`. A failure or unsupported currency falls back to `lib/currency/static-rates.json`, labelled `static`/`estimate`. `scripts/refresh-static-rates.mjs` regenerates that file from live Frankfurter.

### Places food

Foreign trips start one Google Text Search for food after the attraction pool is ready. The request uses `pageSize: 20`, `languageCode: "en"`, the destination `regionCode`, and exactly:

`places.id,places.displayName,places.rating,places.userRatingCount,places.formattedAddress,places.types,places.primaryType,places.location,places.priceLevel,places.priceRange,places.businessStatus`

A second request runs only when the cleaned pool is below `ceil(4 × foodDays × 1.3)`, the per-plan cap allows it and the client is still connected. `priceRange` becomes a `found` per-person numeric range. `priceLevel` alone stays a chip with no numeric price. Food coordinates remain server-only and are stripped before events or saved payloads.

### Tavily

India keeps the old Zomato, Swiggy and TripAdvisor-India plan. Foreign and unknown destinations run the same number of food queries without domain restrictions, with at most one query using `GLOBAL_FOOD_DOMAINS`. Dietary preferences add vegetarian/Indian-vegetarian or halal wording. Cache and 8 s timeouts are unchanged.

### Gemini and cache

The combined Gemini answer now contains only Tavily-extracted `candidates` and general `mustTry` dishes. Each candidate must cite a `sourceIndex` and its name must appear in that snippet. Invalid sources, names, currencies and values are dropped. `for_two` prices are divided by two. The prompt keeps prices in the source currency and never converts them.

Google candidates are merged in code after the model call. They are not in the prompt and not in `cacheInput`. The cached payload therefore contains no Google restaurant names, ratings, addresses or coordinates. `PROMPT_VERSION` is bumped so older cache entries are not reused.

### Allocation

`allocateFood` applies to every destination. It creates four slots per day (breakfast, lunch, snack, dinner), satisfying the 12-stop Singapore acceptance and the minimum-two rule. It scores candidates by popularity, rating, dietary fit, price fit, source reliability and source/cuisine variety. A place can appear at most twice in the trip, never twice in a day and never in back-to-back slots. A repeat carries the existing "Repeat visit" tag.

If no real candidate fits, the slot becomes a local dish stop: `Try {dish} for {slot} in {city}` with a Maps search link, `source: "general"`, no place id and no business name. A slot is never empty.

### Budget

Food prices are stored as local amount, INR amount and status. The food budget uses the median converted per-person price when at least three found prices exist. Otherwise it uses the editable `MEAL_COST_INDEX` in INR, labelled as a country estimate; strict budget style uses the upper end. Unknown prices display as `NA`.

## Call counts for a Singapore plan

| Path | Gemini | Tavily | Places |
|---|---|---|---|
| Before | 2 | One food/hotel/transport pass; food results empty | 1 attraction request |
| After | 2 (1 itinerary + 1 enrichment) | Same one pass, same query count | 1 attraction + 1 food request |
| Domestic Jaipur | 2 | Same one pass | 1 attraction request, 0 food |
| Identical cached trip | 0 | 0 network | The food search still runs once; attraction/food may be 0 when pools are cached |
| Degraded (no model) | 0 | One pass | 1 attraction + 1 food request; Google or dish stops fill food |

## Owner steps

1. Run `node scripts/refresh-static-rates.mjs` occasionally and commit the updated `static-rates.json`.
2. Check the Google Cloud quota for the Text Search Enterprise SKU. A foreign plan now uses about two requests: attractions and food.
3. Keep `PLACES_FOOD_ATMOSPHERE=false` unless you accept the Enterprise + Atmosphere SKU.
4. Keep `PROMPT_VERSION=2026-12-13.2` (or omit it so the new default applies).
5. Set `HOME_COUNTRY` and `HOME_CURRENCY` if the product is not India-based.
6. Redeploy.

## Unverified and follow-ups

- No live Google Places, Gemini or Tavily calls were made while implementing. Frankfurter was called live to verify its shape and generate the static table.
- Production streaming and Places quota behaviour remain unverified.
- `FOOD_PROXIMITY` is not implemented; it is optional and defaults off.
- `FOOD_ALLOCATOR=off` keeps legacy model day answers when they exist, but the new prompt no longer asks for days, so the switch is not a full rollback. Leave it on.
- Hotel and transport prompts still contain India-centric wording in places. This is recorded as a follow-up and not expanded here.
- Restaurant coverage in Singapore depends on Google Places and Tavily result quality. The code never invents a missing place.
