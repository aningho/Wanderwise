# HasData response samples

These files are created/updated by `scripts/probe-hasdata.ts` when a real
`HASDATA_API_KEY` is configured. They are trimmed and must never contain the key.

Until the probe has been run against live data, the parsers in
`lib/providers/hasdata.ts` are **unverified against live data**. The placeholder
`*.unverified.json` files describe that state; they are not real API responses.
