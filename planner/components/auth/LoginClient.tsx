"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Loader2, Mail, Sparkles } from "lucide-react";

import { emailSchema, passwordSchema, authErrorMessage } from "@/lib/auth/validation";
import { useAuth } from "@/components/auth/AuthProvider";

type Mode = "signin" | "signup";
type Busy = "signin" | "signup" | "magic" | null;
type SentKind = "confirm" | "magic" | null;

export function LoginClient({
  nextPath,
  initialError = "",
  initialMode = "signin",
}: {
  nextPath: string;
  initialError?: string;
  initialMode?: Mode;
}) {
  const router = useRouter();
  const { user, loading, configured, supabase } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState(initialError);
  const [sentKind, setSentKind] = useState<SentKind>(null);
  const [sentEmail, setSentEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, nextPath, router]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  function cleanError(message: string) {
    setError(message);
    setNotice("");
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
    setSentKind(null);
  }

  function validate(): boolean {
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      cleanError(parsedEmail.error.issues[0]?.message ?? "Enter a valid email");
      return false;
    }
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedPassword.success) {
      cleanError(parsedPassword.error.issues[0]?.message ?? "Enter a valid password");
      return false;
    }
    return true;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !validate()) return;
    if (!supabase) {
      cleanError("Supabase is not configured. Add the auth env vars and restart the dev server.");
      return;
    }

    setError("");
    setNotice("");
    setBusy(mode);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

    try {
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (signUpError) {
          cleanError(authErrorMessage(signUpError));
          return;
        }
        if (data.session) {
          router.replace(nextPath);
          router.refresh();
          return;
        }
        setSentEmail(email.trim());
        setSentKind("confirm");
      } else {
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
      }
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
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: redirectTo },
      });
      if (otpError) {
        cleanError(authErrorMessage(otpError));
        return;
      }
      setSentEmail(email.trim());
      setSentKind("magic");
    } catch (caught) {
      cleanError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function resendConfirmation() {
    if (!supabase || resendCooldown > 0) return;
    setError("");
    setNotice("");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: sentEmail,
      options: { emailRedirectTo: redirectTo },
    });
    if (resendError) {
      cleanError(authErrorMessage(resendError));
      return;
    }
    setResendCooldown(60);
    setNotice("Confirmation email resent. Check your inbox.");
  }

  if (sentKind) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
          {sentKind === "confirm" ? "Check your email to confirm" : "Check your email for a magic link"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent a link to <span className="font-semibold text-ink">{sentEmail}</span>. Open it on
          this device to finish signing in.
        </p>
        {error ? (
          <p role="alert" className="status-danger mt-4 flex items-start gap-2 rounded-xl px-3 py-2 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" aria-live="polite" className="status-success mt-4 rounded-xl px-3 py-2 text-xs">
            {notice}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          {sentKind === "confirm" ? (
            <button
              type="button"
              onClick={resendConfirmation}
              disabled={resendCooldown > 0}
              className="btn-secondary text-xs"
            >
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend email"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setSentKind(null);
              setError("");
              setNotice("");
            }}
            className="btn-primary text-xs"
          >
            Back to sign in
          </button>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          The built-in Supabase email service has a low hourly limit. If nothing arrives, wait a
          little and try again.
        </p>
      </div>
    );
  }

  return (
    <div className="glass p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your account</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">
        {mode === "signin" ? "Welcome back" : "Create your account"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {mode === "signin"
          ? "Sign in to keep your trips in sync across devices."
          : "Create an account to save trips to the cloud. Guests can still plan without one."}
      </p>

      {!configured ? (
        <p className="status-warning mt-4 rounded-xl px-3 py-2 text-xs leading-relaxed">
          Supabase is not configured. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> to enable login.
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label="Account mode"
        className="mt-5 inline-flex w-full rounded-xl border border-border bg-white/55 p-1"
      >
        {(
          [
            { value: "signin", label: "Sign in" },
            { value: "signup", label: "Create account" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={mode === tab.value}
            onClick={() => switchMode(tab.value)}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              mode === tab.value ? "bg-primary text-primary-foreground shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-5 space-y-3">
        <div>
          <label htmlFor="auth-email" className="field-label">
            Email
          </label>
          <input
            id="auth-email"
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
            <label htmlFor="auth-password" className="field-label">
              Password
            </label>
            {mode === "signin" ? (
              <Link
                href="/forgot-password"
                className="mb-1.5 text-[10px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                Forgot password?
              </Link>
            ) : null}
          </div>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="glass-input"
            placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
            aria-describedby="auth-password-hint"
          />
          <p id="auth-password-hint" className="field-hint">
            Passwords must be at least 8 characters.
          </p>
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
          {busy === mode ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      {mode === "signin" ? (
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
            Email me a magic link
          </button>
        </div>
      ) : null}

      <p className="mt-4 text-center text-[11px] text-muted">
        <Link href="/" className="inline-flex items-center gap-1 font-semibold text-ink underline-offset-2 hover:underline">
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          Continue as guest
        </Link>
      </p>
    </div>
  );
}
