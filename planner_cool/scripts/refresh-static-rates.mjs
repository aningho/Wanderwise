import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENCIES = [
  "INR", "SGD", "THB", "AED", "MYR", "IDR", "LKR", "NPR", "MVR", "JPY",
  "EUR", "GBP", "USD", "VND", "KRW", "AUD", "CHF", "TRY", "QAR", "SAR",
  "OMR", "BHD", "KWD", "BTN", "BDT", "MMK", "KHR", "PHP", "TWD", "HKD",
  "NZD", "CAD", "EGP", "ZAR", "KES", "MUR", "SCR", "BRL", "MXN", "ARS",
  "PEN", "CLP", "COP", "NOK", "SEK", "DKK", "PLN", "CZK", "HUF", "ILS",
  "JOD", "MAD", "TND", "FJD", "BND", "KZT", "UZS", "GEL", "AMD", "AZN",
  "RUB", "UAH", "RON", "BGN", "ISK", "ALL", "RSD", "BAM", "MKD", "MDL",
];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "lib", "currency", "static-rates.json");

async function fetchRate(currency) {
  if (currency === "INR") return { rate: 1, date: new Date().toISOString().slice(0, 10) };
  const url = `https://api.frankfurter.dev/v2/rate/${currency}/INR`;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    if (typeof payload.rate !== "number" || payload.rate <= 0) return null;
    return { rate: payload.rate, date: payload.date };
  } catch {
    return null;
  }
}

async function main() {
  const rates = {};
  const dates = [];
  const missing = [];

  for (let index = 0; index < CURRENCIES.length; index += 8) {
    const batch = CURRENCIES.slice(index, index + 8);
    const results = await Promise.all(
      batch.map(async (currency) => ({ currency, result: await fetchRate(currency) })),
    );
    for (const { currency, result } of results) {
      if (!result) {
        missing.push(currency);
        continue;
      }
      rates[currency] = Number(result.rate.toFixed(6));
      if (result.date) dates.push(result.date);
    }
  }

  dates.sort();
  const asOf = dates.at(-1) ?? new Date().toISOString().slice(0, 10);
  await writeFile(
    output,
    `${JSON.stringify({ asOf, source: "frankfurter", rates }, null, 2)}\n`,
    "utf8",
  );
  console.log(`Wrote ${Object.keys(rates).length} rates to ${output}`);
  if (missing.length) console.log(`Unsupported: ${missing.join(", ")}`);
}

main();
