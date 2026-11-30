import { z } from "zod";

export const emailSchema = z.string().trim().min(1, "Enter your email").email("Enter a valid email");
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password is too long");

/** Only allow same-site paths. Blocks open redirects like //evil.example. */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}

type AuthErrorLike = {
  message?: string;
  status?: number;
  code?: string;
};

export function authErrorMessage(error: AuthErrorLike | null): string {
  if (!error) return "Something went wrong. Please try again.";
  const message = error.message || "";
  const lower = message.toLowerCase();

  if (lower.includes("invalid login credentials")) {
    return "That email/password combination is incorrect.";
  }
  if (lower.includes("email not confirmed")) {
    return "Check your inbox and confirm your email before signing in.";
  }
  if (lower.includes("user already registered")) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (lower.includes("password should be at least") || lower.includes("password is too short")) {
    return "Password must be at least 8 characters.";
  }
  if (lower.includes("rate limit") || lower.includes("too many") || error.status === 429) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Could not reach the server. Check your connection and try again.";
  }
  if (lower.includes("invalid email") || lower.includes("email address")) {
    return "Enter a valid email address.";
  }
  if (lower.includes("link is invalid") || lower.includes("token has expired")) {
    return "That email link is invalid or has expired. Request a new one.";
  }
  return message || "Something went wrong. Please try again.";
}
