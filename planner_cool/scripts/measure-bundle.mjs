// Measures the real JS payload a route loads by fetching the built page and
// summing the bytes of every referenced script chunk in .next/static.
// Next 16 (Turbopack) no longer prints "First Load JS", so this is our proxy.
// Usage: node scripts/measure-bundle.mjs / /planner
import { statSync, existsSync } from "node:fs";
import { join } from "node:path";

const base = process.env.BASE_URL || "http://localhost:3111";
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["/"];

for (const route of routes) {
  const res = await fetch(base + route, { redirect: "manual" });
  const html = await res.text();
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+\.js)"/g)) urls.add(m[1]);
  let total = 0;
  const rows = [];
  for (const url of urls) {
    if (!url.startsWith("/_next/static/")) continue;
    const file = join(".next", url.replace(/^\/_next\//, ""));
    if (!existsSync(file)) continue;
    const size = statSync(file).size;
    total += size;
    rows.push([size, url]);
  }
  rows.sort((a, b) => b[0] - a[0]);
  console.log(`\n${route}  status=${res.status}  chunks=${rows.length}`);
  for (const [size, url] of rows) console.log(`  ${(size / 1024).toFixed(1).padStart(8)} KB  ${url}`);
  console.log(`  TOTAL: ${(total / 1024).toFixed(1)} KB`);
}
