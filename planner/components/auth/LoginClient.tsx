"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Sparkles,
} from "lucide-react";

import { authErrorMessage, emailSchema, passwordSchema } from "@/lib/auth/validation";
import { useAuth } from "@/components/auth/AuthProvider";

export function LoginClient({
  nextPath,
  initialError = "",
}: {
  nextPath: string;
  initialError?: string;
}) {
  const router = useRouter();
  const { user, loading, configured, supabase } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<"password" | "magic" | null>(null);
  const [error, setError] = useState(initialError);
  const [magicSent, setMagicSent] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, nextPath, router]);

  function cleanError(message: string) {
    setError(message);
  }

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      cleanError(parsedEmail.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedPassword.success) {
      cleanError(parsedPassword.error.issues[0]?.message ?? "Enter a valid password");
      return;
    }
    if (!supabase) {
      cleanError("Supabase is not configured. Add the auth env vars and restart the dev server.");
      return;
    }

    setError("");
    setBusy("password");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        cleanError(authErrorMessage(signInError));
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch (caught) {
      cleanError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function sendMagicLink() {
    if (busy) return;
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      cleanError(parsedEmail.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    if (!supabase) {
      cleanError("Supabase is not configured. Add the auth env vars and restart the dev server.");
      return;
    }

    setError("");
    setBusy("magic");
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: redirectTo },
      });
      if (otpError) {
        cleanError(authErrorMessage(otpError));
        return;
      }
      setMagicSent(true);
    } catch (caught) {
      cleanError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (magicSent) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Check your email</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent a sign-in link to <span className="font-semibold text-ink">{email.trim()}</span>.
          Open it on this device to finish signing in.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => setMagicSent(false)} className="btn-primary text-xs">
            Use a different email
          </button>
          <Link href="/planner" className="btn-secondary text-xs">
            Continue without an account
          </Link>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          The built-in Supabase email sender has a low hourly limit. If nothing arrives, wait a
          little and try again.
        </p>
      </div>
    );
  }

  return (
    <div className="glass p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your account</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Sign in to see your saved trips and pick up where you left off.
      </p>

      {!configured ? (
        <p className="status-warning mt-4 rounded-xl px-3 py-2 text-xs leading-relaxed">
          Supabase is not configured. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> to enable login.
        </p>
      ) : null}

      <form onSubmit={signIn} className="mt-5 space-y-3">
        <div>
          <label htmlFor="signin-email" className="field-label">
            Email
          </label>
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="glass-input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="signin-password" className="field-label">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="mb-1.5 text-[10px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="signin-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="glass-input pr-10"
              placeholder="Your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((show) => !show)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-white/70 hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            aria-live="assertive"
            className="status-danger flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}

        <button type="submit" disabled={!configured || busy !== null} className="btn-primary w-full text-xs">
          {busy === "password" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          Sign in
        </button>
      </form>

      <div className="mt-3">
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <button
          type="button"
          onClick={sendMagicLink}
          disabled={!configured || busy !== null}
          className="btn-secondary mt-3 w-full text-xs"
        >
          {busy === "magic" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="h-4 w-4" aria-hidden="true" />
          )}
          Email me a sign-in link instead
        </button>
      </div>

      <div className="mt-5 space-y-2 border-t border-border pt-4 text-center text-[11px] text-muted">
        <p>
          New to WanderWise?{" "}
          <Link
            href={`/signup?next=${encodeURIComponent(nextPath)}`}
            className="font-semibold text-ink underline-offset-2 hover:underline"
          >
            Create an account
          </Link>
        </p>
        <p>
          <Link href="/planner" className="inline-flex items-center gap-1 font-semibold text-ink underline-offset-2 hover:underline">
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Continue without an account
          </Link>
        </p>
      </div>
    </div>
  );
}
