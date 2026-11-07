/**
 * Run with: npx tsx scripts/probe-hasdata.ts
 * Requires HASDATA_API_KEY in .env.local or the shell.
 *
 * This script deliberately uses raw fetch instead of importing
 * lib/providers/hasdata.ts, because that provider is marked `server-only` and
 * must not be loaded by a plain Node process. It prints the real response
 * shapes and writes trimmed samples to docs/samples/ without the API key.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://api.hasdata.com";

function loadEnvLocal() {
  const path = join(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

function trim(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[trimmed]";
  if (Array.isArray(value)) return value.slice(0, 3).map((item) => trim(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 20)
        .map(([key, item]) => [key, trim(item, depth + 1)]),
    );
  }
  if (typeof value === "string") return value.slice(0, 1200);
  return value;
}

async function getJson(path: string, params: Record<string, string>) {
  const url = new URL(path, BASE);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-api-key": process.env.HASDATA_API_KEY ?? "",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

function findPageToken(value: unknown, depth = 0): string | null {
  if (depth > 5 || !value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const direct = record.pageToken ?? record.page_token;
  if (typeof direct === "string") return direct;
  for (const item of Object.values(record)) {
    if (Array.isArray(item)) {
      for (const entry of item) {
        const found = findPageToken(entry, depth + 1);
        if (found) return found;
      }
    } else {
      const found = findPageToken(item, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

async function main() {
  loadEnvLocal();
  if (!process.env.HASDATA_API_KEY) {
    console.log(
      "HASDATA_API_KEY is not set. Add it to .env.local, then run this script again. No request was made.",
    );
    return;
  }

  const samplesDir = join(process.cwd(), "docs", "samples");
  mkdirSync(samplesDir, { recursive: true });

  const serp = await getJson("/scrape/google-light/serp", {
    q: "best hotels in Goa under 5000 per night",
    location: "Goa, India",
    gl: "in",
    hl: "en",
  });
  writeFileSync(join(samplesDir, "serp-light.json"), JSON.stringify(trim(serp), null, 2));
  console.log("SERP Light shape:", Object.keys(serp as Record<string, unknown>));
  console.log("SERP Light estimated credits: 5");

  const pageToken = findPageToken(serp);
  if (pageToken) {
    const overview = await getJson("/scrape/google/ai-overview", { pageToken });
    writeFileSync(join(samplesDir, "ai-overview.json"), JSON.stringify(trim(overview), null, 2));
    console.log("AI Overview shape:", Object.keys(overview as Record<string, unknown>));
    console.log("AI Overview estimated credits: 10 (pageToken valid about 1 minute)");
  } else {
    console.log("No aiOverview pageToken in this SERP response; AI Overview was not called.");
  }

  const flights = await getJson("/scrape/google/flights", {
    departureId: "DEL",
    arrivalId: "GOI",
    outboundDate: "2026-12-10",
    returnDate: "2026-12-14",
    type: "roundTrip",
    currency: "INR",
  });
  writeFileSync(join(samplesDir, "flights.json"), JSON.stringify(trim(flights), null, 2));
  console.log("Flights shape:", Object.keys(flights as Record<string, unknown>));
  console.log("Flights estimated credits: 15");
  console.log("Total estimated credits in this probe: 5 + 10 + 15 = 30");
}

main().catch((error) => {
  console.error("Probe failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
