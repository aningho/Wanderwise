// Measures gzipped JS a route actually loads. Next 16 no longer prints
// "First Load JS", so this reproduces the same idea: sum gzip sizes of every
// /_next/static script the built page references.
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const base = (process.env.BASE_URL || "http://localhost:3111").trim().replace(/\/+$/, "");
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["/"];

for (const route of routes) {
  const res = await fetch(`${base}/${route.replace(/^\/+/, "")}`);
  const html = await res.text();
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+\.js)"/g)) urls.add(m[1]);

  let raw = 0;
  let gz = 0;
  let count = 0;
  for (const url of urls) {
    if (!url.startsWith("/_next/static/")) continue;
    const file = join(".next", url.replace(/^\/_next\//, ""));
    if (!existsSync(file)) continue;
    const buf = readFileSync(file);
    raw += buf.length;
    gz += gzipSync(buf).length;
    count += 1;
  }
  console.log(`${route.padEnd(10)} chunks=${count}  raw=${(raw / 1024).toFixed(1)} KB  gzip=${(gz / 1024).toFixed(1)} KB`);
}
