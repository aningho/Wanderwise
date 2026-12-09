/**
 * Classify a failed Gemini call into something the gateway can act on.
 *
 * The SDK throws ApiError with `status`, and the raw Google error body is
 * either in `response` or available on the error object. Google reports:
 *  - retry hints in `RetryInfo.retryDelay` ("17s") on 429s and 503s
 *  - quota scope in GoogleRpcErrorInfo reason (e.g. RATE_LIMIT_EXCEEDED,
 *    QUOTA_EXCEEDED)
 *  - the daily reset in a retryDelay of hours, or in the message
 * The parser is defensive: every field is optional and nothing throws.
 */

export type LlmFailureKind =
  /** 429 with a short retry hint: cool this model down and try the next. */
  | "rate_limited"
  /** The daily request quota for this model is gone until the Pacific reset. */
  | "quota_exhausted"
  /** 503/500: the model is busy or broken. Cool it down briefly and fall through. */
  | "unavailable"
  /** 400: our request is wrong (bad schema, blown context). Retrying cannot help. */
  | "bad_request"
  /** 401/403: the API key is rejected. Every model will fail the same way. */
  | "auth"
  /** The request never reached Gemini, or the answer was unusable. */
  | "network"
  | "truncated"
  | "invalid_output";

export type LlmFailure = {
  kind: LlmFailureKind;
  status: number | null;
  /** When this model may be tried again, in epoch ms, or null when unknown. */
  retryAt: number | null;
  /** True when the quota is gone for the rest of the Pacific day. */
  daily: boolean;
  message: string;
};

const DAILY_HINTS = [
  /per\s*day/i,
  /daily/i,
  /day\s*limit/i,
  /PerDay/i,
  /requests?\s+per\s+day/i,
  /quota.*day/i,
];

const QUOTA_EXHAUSTED_REASONS = new Set([
  "QUOTA_EXCEEDED",
  "RATE_LIMIT_EXCEEDED",
  "DAILY_LIMIT_EXCEEDED",
]);

/** "17s", "1.5s", "120.384s" or plain milliseconds. */
export function parseRetryDelay(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    // Google sends seconds in RetryInfo; a huge number is already ms.
    return value > 10_000 ? Math.round(value) : Math.round(value * 1000);
  }
  const text = String(value).trim();
  if (!text) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h)?$/i.exec(text);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "s").toLowerCase();
  if (unit === "ms") return Math.round(amount);
  if (unit === "m") return Math.round(amount * 60_000);
  if (unit === "h") return Math.round(amount * 3_600_000);
  return Math.round(amount * 1000);
}

type ErrorShape = {
  status?: number | string;
  code?: number | string;
  message?: string;
  response?: unknown;
  error?: unknown;
  details?: unknown;
  name?: string;
};

function statusOf(error: ErrorShape): number | null {
  const raw = error.status ?? error.code;
  const value = typeof raw === "string" ? Number(raw) : raw;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function flattenError(error: unknown): Record<string, unknown> {
  if (!error || typeof error !== "object") return {};
  const shape = error as ErrorShape;
  const merged: Record<string, unknown> = { ...(shape as Record<string, unknown>) };

  // ApiError stores the parsed body in `error` (Google's JSON error object).
  if (shape.error && typeof shape.error === "object") {
    const inner = shape.error as Record<string, unknown>;
    for (const [key, value] of Object.entries(inner)) {
      if (merged[key] === undefined) merged[key] = value;
    }
    if (Array.isArray(inner.details) && merged.details === undefined) {
      merged.details = inner.details;
    }
  }

  // Some SDK paths keep the raw HTTP response instead.
  if (shape.response && typeof shape.response === "object") {
    const response = shape.response as Record<string, unknown>;
    const body = response.body ?? response.data ?? response.error;
    if (body && typeof body === "object") {
      for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
        if (merged[key] === undefined) merged[key] = value;
      }
    }
  }

  return merged;
}

/** Collect every detail object Google may have nested anywhere in the payload. */
function detailsOf(error: Record<string, unknown>): Record<string, unknown>[] {
  const details = error.details;
  if (Array.isArray(details)) {
    return details.filter(
      (entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object",
    );
  }
  return [];
}

function retryDelayFrom(details: Record<string, unknown>[]): number | null {
  for (const detail of details) {
    const type = String(detail["@type"] ?? detail.type ?? "");
    if (type.includes("RetryInfo") || detail.retryDelay !== undefined) {
      const parsed = parseRetryDelay(detail.retryDelay);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function quotaReasonFrom(details: Record<string, unknown>[]): string | null {
  for (const detail of details) {
    const type = String(detail["@type"] ?? detail.type ?? "");
    if (type.includes("QuotaFailure") || detail.violations !== undefined) {
      const violations = detail.violations;
      if (Array.isArray(violations)) {
        const first = violations[0] as Record<string, unknown> | undefined;
        const reason = first?.quotaId ?? first?.reason ?? null;
        if (reason !== null) return String(reason);
      }
    }
    if (detail.reason !== undefined && typeof detail.reason === "string") {
      return detail.reason;
    }
  }
  return null;
}

function looksDaily(message: string): boolean {
  return DAILY_HINTS.some((pattern) => pattern.test(message));
}

/**
 * The human message can sit in `message`, in `error.message`, or in a nested
 * response body, and some SDK paths stringify the error object. Check every
 * place a real message could be before falling back to a JSON dump.
 */
function messageOf(error: unknown): string {
  if (error instanceof Error && typeof error.message === "string" && error.message.trim()) {
    return error.message.slice(0, 400);
  }
  if (error && typeof error === "object") {
    const row = error as Record<string, unknown>;
    const candidates = [
      row.message,
      (row.error as Record<string, unknown> | undefined)?.message,
      (row.response as Record<string, unknown> | undefined)?.statusText,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) return candidate.slice(0, 400);
    }
    try {
      return JSON.stringify(error).slice(0, 400);
    } catch {
      return "unknown error";
    }
  }
  return String(error).slice(0, 400);
}

/**
 * Turn an SDK error into a decision. `now` is passed for deterministic tests.
 */
export function classifyLlmError(error: unknown, now = Date.now()): LlmFailure {
  const message = messageOf(error);

  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      return { kind: "network", status: null, retryAt: null, daily: false, message };
    }
  }

  const shape = error && typeof error === "object" ? (error as ErrorShape) : {};
  const flat = flattenError(error);
  const status = statusOf(shape);
  const details = detailsOf(flat);
  const quotaReason = quotaReasonFrom(details);
  const retryDelay = retryDelayFrom(details);
  const retryAfterHeader = parseRetryDelay(flat.retryAfter ?? flat["retry-after"] ?? null);

  const daily =
    (quotaReason ? QUOTA_EXHAUSTED_REASONS.has(quotaReason) && looksDaily(message) : false) ||
    looksDaily(message) ||
    (retryDelay !== null && retryDelay >= 60 * 60_000);

  if (status === 401 || status === 403) {
    return { kind: "auth", status, retryAt: null, daily: false, message };
  }

  if (status === 429) {
    if (daily) {
      return { kind: "quota_exhausted", status, retryAt: null, daily: true, message };
    }
    const delay = retryDelay ?? retryAfterHeader;
    return {
      kind: "rate_limited",
      status,
      retryAt: delay !== null ? now + delay : null,
      daily: false,
      message,
    };
  }

  if (status === 503 || status === 500 || status === 502 || status === 504) {
    // A 503 with a long hint means the model is disabled for the day.
    if (daily) {
      return { kind: "quota_exhausted", status, retryAt: null, daily: true, message };
    }
    return {
      kind: "unavailable",
      status,
      retryAt: retryDelay !== null ? now + retryDelay : now + 15_000,
      daily: false,
      message,
    };
  }

  if (status === 400) {
    return {
      kind: "bad_request",
      status,
      retryAt: null,
      daily: false,
      message,
    };
  }

  if (/network|fetch failed|ECONNRESET|ENOTFOUND|socket hang up/i.test(message)) {
    return { kind: "network", status, retryAt: now + 5_000, daily: false, message };
  }

  return { kind: "network", status, retryAt: now + 5_000, daily: false, message };
}
