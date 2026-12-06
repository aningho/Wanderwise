import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.rating",
  "places.userRatingCount",
  "places.formattedAddress",
  "places.types",
  "places.primaryType",
  "places.location",
  "places.businessStatus",
  "places.regularOpeningHours",
  "nextPageToken",
].join(",");

function loadEnvFile(): void {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const value = match[2].trim().replace(/^(['"])(.*)\1$/, "$2");
      if (!process.env[match[1]]) process.env[match[1]] = value;
    }
  }
}

async function main(): Promise<void> {
  loadEnvFile();
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    console.error("GOOGLE_PLACES_API_KEY is not set. Add it to .env.local first.");
    process.exitCode = 1;
    return;
  }

  const query = process.argv.slice(2).join(" ").trim() || "top tourist attractions in Jaipur";
  console.log(`Query: ${query}`);
  console.log(`Field mask: ${FIELD_MASK}`);
  console.log("This probe makes exactly one Google request.");

  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({ textQuery: query, pageSize: 20, languageCode: "en", regionCode: "IN" }),
    signal: AbortSignal.timeout(15_000),
  });

  const body = await response.text();
  console.log(`HTTP ${response.status}`);
  if (!response.ok) {
    console.log(body.slice(0, 800));
    process.exitCode = 1;
    return;
  }

  const payload = JSON.parse(body) as {
    places?: unknown[];
    nextPageToken?: string;
  };
  const places = (payload.places ?? []) as Array<{
    id?: string;
    displayName?: { text?: string };
    rating?: number;
    userRatingCount?: number;
    businessStatus?: string;
    types?: string[];
    primaryType?: string;
  }>;

  console.log(`Places returned: ${places.length}`);
  console.log(`nextPageToken: ${payload.nextPageToken ? "present" : "absent"}`);
  console.log("Fields present on the first place:", Object.keys(places[0] ?? {}).join(", ") || "none");
  for (const place of places.slice(0, 10)) {
    console.log(
      [
        place.id ?? "(no id)",
        place.displayName?.text ?? "(no name)",
        `rating=${place.rating ?? "-"}`,
        `count=${place.userRatingCount ?? "-"}`,
        place.businessStatus ?? "-",
        place.primaryType ?? "-",
      ].join(" | "),
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
