import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Join class names and let later Tailwind classes win over earlier ones.
 * Components copied from shadcn-style registries expect this behaviour.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Remove empty strings, empty arrays and undefined values before API calls. */
export function stripEmpty<T>(input: T): T {
  if (Array.isArray(input)) {
    const cleaned = input.map((item) => stripEmpty(item)).filter((item) => item !== undefined);
    return cleaned as T;
  }

  if (input && typeof input === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      const cleaned = stripEmpty(value);
      if (cleaned === undefined) continue;
      if (typeof cleaned === "string" && cleaned.trim() === "") continue;
      if (Array.isArray(cleaned) && cleaned.length === 0) continue;
      if (cleaned && typeof cleaned === "object" && !Array.isArray(cleaned)) {
        if (Object.keys(cleaned as Record<string, unknown>).length === 0) continue;
      }
      result[key] = cleaned;
    }
    return result as T;
  }

  return input;
}

export function hasAnyInput(input: unknown): boolean {
  if (input === null || input === undefined) return false;
  if (typeof input === "string") return input.trim().length > 0;
  if (typeof input === "number") return Number.isFinite(input);
  if (typeof input === "boolean") return input;
  if (Array.isArray(input)) return input.some((item) => hasAnyInput(item));
  if (typeof input === "object") {
    return Object.values(input as Record<string, unknown>).some((value) => hasAnyInput(value));
  }
  return false;
}

export function titleForPlan(destination: string, days: number): string {
  return `${destination} · ${days} day${days === 1 ? "" : "s"}`;
}

export function safeJsonParse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "Generation cancelled.";
    return error.message;
  }
  return "Something went wrong. Please try again.";
}
