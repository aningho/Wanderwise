import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const AIRPORTS_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const OUTPUT = resolve(process.cwd(), "lib/geo/airports.json");
const KEEP_TYPES = new Set(["large_airport", "medium_airport"]);

type AirportRow = {
  iata: string;
  name: string;
  municipality: string;
  country: string;
  lat: number;
  lng: number;
  type: "large_airport" | "medium_airport";
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function columnIndex(header: string[], name: string): number {
  const index = header.indexOf(name);
  if (index < 0) throw new Error(`airports.csv is missing the ${name} column`);
  return index;
}

async function main(): Promise<void> {
  console.log(`Downloading ${AIRPORTS_URL}`);
  const response = await fetch(AIRPORTS_URL, {
    headers: { "User-Agent": "WanderWise/1.0 (+https://plannercool.vercel.app)" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`airports.csv returned HTTP ${response.status}`);

  const rows = parseCsv(await response.text());
  const header = rows[0];
  const columns = {
    type: columnIndex(header, "type"),
    name: columnIndex(header, "name"),
    lat: columnIndex(header, "latitude_deg"),
    lng: columnIndex(header, "longitude_deg"),
    country: columnIndex(header, "iso_country"),
    municipality: columnIndex(header, "municipality"),
    scheduled: columnIndex(header, "scheduled_service"),
    iata: columnIndex(header, "iata_code"),
  };

  const byIata = new Map<string, AirportRow>();
  for (const row of rows.slice(1)) {
    const type = row[columns.type];
    const iata = row[columns.iata]?.trim().toUpperCase();
    if (!iata || !KEEP_TYPES.has(type)) continue;
    if (row[columns.scheduled].trim().toLowerCase() !== "yes") continue;

    const lat = Number(row[columns.lat]);
    const lng = Number(row[columns.lng]);
    const country = row[columns.country]?.trim().toUpperCase();
    if (!country || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const airport: AirportRow = {
      iata,
      name: row[columns.name]?.trim() ?? "",
      municipality: row[columns.municipality]?.trim() ?? "",
      country,
      lat,
      lng,
      type: type as AirportRow["type"],
    };
    const existing = byIata.get(iata);
    if (!existing || (existing.type === "medium_airport" && type === "large_airport")) {
      byIata.set(iata, airport);
    }
  }

  const airports = Array.from(byIata.values()).sort((a, b) => a.iata.localeCompare(b.iata));
  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, `${JSON.stringify(airports)}\n`, "utf8");
  console.log(`Wrote ${airports.length} airports to ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
