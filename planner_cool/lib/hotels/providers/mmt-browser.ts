import {
  buildListingUrl,
  computeStayDates,
  isSafeMmtUrl,
  resolveCityCode,
} from "@/lib/hotels/mmt-links";
import {
  looksBlocked,
  parseMmtCardHtml,
  validateScrapedCity,
  type ScrapedHotel,
} from "@/lib/hotels/mmt-parse";
import { MMT_CARD_SELECTORS } from "@/lib/hotels/mmt-selectors";

/**
 * OPTIONAL MakeMyTrip browser provider — OFF by default.
 *
 * Turn it on with ENABLE_MMT_BROWSER=true. It needs the optional packages
 * `playwright-core` and (on serverless) `@sparticuz/chromium`; both are
 * imported dynamically inside `scrapeHotels` so normal builds and deploys
 * never require them.
 *
 * We do NOT evade bots: no stealth plugin, no proxy rotation, no captcha
 * solving, no user-agent spoofing. If MakeMyTrip shows a captcha, an
 * access-denied page, a 403/429 or simply no cards, we give up immediately
 * and let the always-on search path take over.
 *
 * A remote scraper could be plugged in later behind MMT_SCRAPER_URL without
 * changing callers: they only ever see `fetchMmtHotels(...)`.
 */

export type MmtBrowserRequest = {
  cityName: string;
  days?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  travellers?: number | null;
};

export type MmtScrapeResult = {
  hotels: ScrapedHotel[];
  listingUrl: string;
  scrapedAt: string;
};

type CacheEntry = { expiresAt: number; value: MmtScrapeResult | null };

const cache = new Map<string, CacheEntry>();
let dailyCount = { day: "", count: 0 };

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function isMmtBrowserEnabled(): boolean {
  // Explicit opt-in only: never enable by accident in production.
  return process.env.ENABLE_MMT_BROWSER === "true";
}

function timeoutMs(): number {
  return numberFromEnv("MMT_BROWSER_TIMEOUT_MS", 25_000);
}

function cacheTtlMs(): number {
  return numberFromEnv("MMT_CACHE_HOURS", 6) * 60 * 60_000;
}

function dailyLimit(): number {
  return numberFromEnv("MMT_DAILY_LIMIT", 50);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function withinDailyLimit(): boolean {
  const today = todayKey();
  if (dailyCount.day !== today) dailyCount = { day: today, count: 0 };
  return dailyCount.count < dailyLimit();
}

function recordScrape(): void {
  const today = todayKey();
  if (dailyCount.day !== today) dailyCount = { day: today, count: 0 };
  dailyCount.count += 1;
}

function cacheKeyFor(request: MmtBrowserRequest, listingUrl: string): string {
  return `${listingUrl}|${request.travellers ?? 2}`;
}

/** Test helper: clear the process-local cache and daily counter. */
export function resetMmtBrowserState(): void {
  cache.clear();
  dailyCount = { day: "", count: 0 };
}

/**
 * Run one browser search for a city. Cached per (city, dates, guests) for
 * MMT_CACHE_HOURS; at most one scrape per call; a small daily cap on top.
 */
export async function fetchMmtHotels(
  request: MmtBrowserRequest,
): Promise<MmtScrapeResult | null> {
  if (!isMmtBrowserEnabled()) return null;
  if (!resolveCityCode(request.cityName)) return null; // unknown code: never guess

  const stay = computeStayDates(request);
  const listingUrl = buildListingUrl({
    cityName: request.cityName,
    checkin: stay.checkin,
    checkout: stay.checkout,
    travellers: request.travellers,
  });
  if (!isSafeMmtUrl(listingUrl)) return null;

  const key = cacheKeyFor(request, listingUrl);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  if (!withinDailyLimit()) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[WanderWise MMT] daily browser limit reached; using search data only");
    }
    return null;
  }

  recordScrape();
  let result: MmtScrapeResult | null = null;

  try {
    result = await scrapeWithBrowser(listingUrl, request.cityName, timeoutMs());
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      const message = error instanceof Error ? error.message : "unknown error";
      console.warn(`[WanderWise MMT] browser provider failed: ${message}`);
    }
    result = null;
  }

  cache.set(key, { expiresAt: Date.now() + cacheTtlMs(), value: result });
  return result;
}

type BrowserLike = {
  newPage: () => Promise<PageLike>;
  close: () => Promise<void>;
};

type PageLike = {
  goto: (
    url: string,
    options?: Record<string, unknown>,
  ) => Promise<{ status?: () => number } | null>;
  waitForSelector: (selector: string, options?: Record<string, unknown>) => Promise<unknown>;
  /** Run a function in the page. The first argument is passed as `arg`. */
  evaluate: <T>(fn: ((arg: string[]) => T) | (() => T), arg?: string[]) => Promise<T>;
  close: () => Promise<void>;
};

/**
 * Import an optional package without letting the bundler resolve it.
 * Next/Turbopack fails the build when a dynamic import names a package that
 * is not installed, so the module name is built at runtime instead. A missing
 * package simply throws and the caller treats the provider as off.
 */
async function importOptional<T>(packageName: string): Promise<T> {
  const dynamicImport = new Function(
    "name",
    "return import(name)",
  ) as (name: string) => Promise<T>;
  return dynamicImport(packageName);
}

async function launchBrowser(): Promise<{ browser: BrowserLike }> {
  // Lazy, optional imports: normal builds and deploys never need them.
  const playwright = await importOptional<{
    chromium: {
      launch: (options?: {
        executablePath?: string;
        headless?: boolean;
        args?: string[];
      }) => Promise<unknown>;
    };
  }>("playwright-core");

  let executablePath: string | undefined = process.env.CHROME_PATH || undefined;
  if (!executablePath) {
    try {
      const chromium = await importOptional<{
        default: { executablePath: () => Promise<string> };
      }>("@sparticuz/chromium");
      executablePath = await chromium.default.executablePath();
    } catch {
      // Locally installed Playwright/Chrome will be used instead.
      executablePath = undefined;
    }
  }

  const browser = await playwright.chromium.launch({
    executablePath,
    headless: true,
    // @sparticuz/chromium needs these flags on serverless; harmless locally.
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--single-process"],
  });

  return { browser: browser as BrowserLike };
}

async function scrapeWithBrowser(
  listingUrl: string,
  cityName: string,
  totalTimeoutMs: number,
): Promise<MmtScrapeResult | null> {
  const deadline = Date.now() + totalTimeoutMs;
  const remaining = () => Math.max(1000, deadline - Date.now());

  let launched: { browser: BrowserLike } | null = null;
  try {
    launched = await launchBrowser();
    const page = await launched.browser.newPage();

    const response = await page.goto(listingUrl, {
      waitUntil: "domcontentloaded",
      timeout: remaining(),
    });
    const status = response?.status?.() ?? 200;

    const firstCard = MMT_CARD_SELECTORS[0];
    let sawCards = false;
    try {
      await page.waitForSelector(firstCard, { timeout: Math.min(remaining(), 10_000) });
      sawCards = true;
    } catch {
      sawCards = false;
    }

    // Read the page HTML either way so blocked pages can be detected.
    const html = await page.evaluate(() => document.documentElement.outerHTML);
    if (looksBlocked(html, status)) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[WanderWise MMT] blocked by MakeMyTrip; falling back to search data");
      }
      return null;
    }
    if (!sawCards) return null;

    // Load a few more rows, then read every card from the DOM.
    for (let i = 0; i < 3; i += 1) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (Date.now() > deadline) break;
    }

    const cardHtml = await page.evaluate((selectors) => {
      for (const selector of selectors) {
        const nodes = Array.from(document.querySelectorAll(selector));
        if (nodes.length) return nodes.map((node) => node.outerHTML);
      }
      return [];
    }, MMT_CARD_SELECTORS as unknown as string[]);

    const hotels = cardHtml
      .map((html) => parseMmtCardHtml(html))
      .filter((hotel): hotel is ScrapedHotel => hotel !== null);

    if (!hotels.length) return null;
    if (!validateScrapedCity(hotels, cityName)) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[WanderWise MMT] scraped hotels look like another city; discarding");
      }
      return null;
    }

    return { hotels, listingUrl, scrapedAt: new Date().toISOString() };
  } finally {
    // Always close the browser, even when the scrape throws.
    if (launched) {
      await launched.browser.close().catch(() => {});
    }
  }
}
