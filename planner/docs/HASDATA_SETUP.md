# HasData setup

HasData supplies Google SERP data and Google Flights. It is optional: without a
key, WanderWise keeps working with Tavily and shows `NA` for what it could not
verify.

## 1. Create an account and copy the key

1. Sign in at <https://app.hasdata.com/sign-in>.
2. Open the account settings / API section.
3. Copy the API key. HasData sends it in the `x-api-key` header; never expose it
   with a `NEXT_PUBLIC_` variable.

## 2. Add it locally

Add this line to `.env.local`:

```bash
HASDATA_API_KEY=your_key_here
```

The key is server-only. Restart `npm run dev` after changing it.

## 3. Add it to Vercel

1. Open the Vercel project → Settings → Environment Variables.
2. Add `HASDATA_API_KEY` for **Production** and **Preview**.
3. Redeploy production. Environment changes do not apply to an existing deployment.

## 4. Test without spending a plan

```bash
curl --request GET -G \
  --url 'https://api.hasdata.com/scrape/google-light/serp' \
  --data-urlencode 'q=best hotels in Goa under 5000' \
  --data-urlencode 'location=Goa, India' \
  --header 'Content-Type: application/json' \
  --header "x-api-key: $HASDATA_API_KEY"
```

Then run the shape probe:

```bash
npx tsx scripts/probe-hasdata.ts
```

It prints the parsed shapes and writes trimmed samples to `docs/samples/`. The
samples never contain the API key.

## 5. Credits (confirmed from the docs)

| Endpoint | Credits per successful call |
| --- | ---: |
| Google SERP Light | 5 |
| Google SERP full | 10 |
| Google AI Overview | 10 |
| Google Flights | 15 |

Only successful requests consume credits. Free accounts have a concurrency limit
of one request at a time, so a `429` can mean “try again shortly” rather than “out
of credits”. Check the remaining balance at
<https://app.hasdata.com/dashboard> or `GET https://api.hasdata.com/user/me/usage`.

WanderWise currently makes at most one Flights call per transport enrichment and
does not call HasData on every plan. The in-memory credit logger records calls
per plan and prints them in development. Treat those numbers as a guide; the
dashboard is authoritative.

## Troubleshooting

- **401 / invalid key**: confirm the variable name is `HASDATA_API_KEY` (not a
  public variable), restart the dev server, and redeploy on Vercel.
- **429**: free accounts allow one concurrent request. Wait and retry; the app
  retries once for 429/5xx.
- **Timeout**: the app uses a 15-second timeout and one retry. If it still fails,
  the transport section falls back to Tavily/`NA`.
- **No flights**: the airport resolver has a small built-in Indian/global city
  map. Unknown cities need an IATA code; the app never guesses an airport.
- **AI Overview**: call it immediately after the SERP response. The pageToken is
  valid for about one minute.

## Unverified parsers

The HasData docs list the endpoints and parameters but do not publish complete
response examples for these calls. `lib/providers/hasdata.ts` uses tolerant
parsers and marks them unverified until `scripts/probe-hasdata.ts` has been run
against live data. Check `docs/DECISIONS.md` and the sample files.
