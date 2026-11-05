"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  UserPlus,
} from "lucide-react";

import { authErrorMessage, emailSchema, passwordSchema } from "@/lib/auth/validation";
import { useAuth } from "@/components/auth/AuthProvider";

export function SignUpClient({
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
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [sent, setSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, nextPath, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(
      () => setCooldown((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const strength =
    password.length === 0
      ? ""
      : password.length < 8
        ? "Too short"
        : password.length < 12
          ? "Okay — 8+ characters"
          : "Strong password";

  async function createAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setError(parsedEmail.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedPassword.success) {
      setError(parsedPassword.error.issues[0]?.message ?? "Enter a valid password");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    if (!supabase) {
      setError("Supabase is not configured. Add the auth env vars and restart the dev server.");
      return;
    }

    setError("");
    setNotice("");
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: redirectTo },
      });
      if (signUpError) {
        setError(authErrorMessage(signUpError));
        return;
      }
      if (data.session) {
        router.replace(nextPath);
        router.refresh();
        return;
      }
      setSentEmail(email.trim());
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!supabase || cooldown > 0) return;
    setError("");
    setNotice("");
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: sentEmail,
      options: { emailRedirectTo: redirectTo },
    });
    if (resendError) {
      setError(authErrorMessage(resendError));
      return;
    }
    setCooldown(60);
    setNotice("Confirmation email resent. Check your inbox.");
  }

  if (sent) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
          Check your email
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Check your email. We sent a confirmation link to{" "}
          <span className="font-semibold text-ink">{sentEmail}</span>. Click it to finish creating
          your account.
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
          <button
            type="button"
            onClick={resend}
            disabled={cooldown > 0}
            className="btn-primary text-xs"
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setPassword("");
              setConfirm("");
              setError("");
              setNotice("");
            }}
            className="btn-secondary text-xs"
          >
            Use a different email
          </button>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          The built-in Supabase email sender has a low hourly limit. Add a custom SMTP provider
          before inviting real users.
        </p>
      </div>
    );
  }

  return (
    <div className="glass p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Your account</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">
        Create your WanderWise account
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Save your trips, come back to them anytime, and open them on any device.
      </p>

      {!configured ? (
        <p className="status-warning mt-4 rounded-xl px-3 py-2 text-xs leading-relaxed">
          Supabase is not configured. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> to enable accounts.
        </p>
      ) : null}

      <form onSubmit={createAccount} className="mt-5 space-y-3">
        <div>
          <label htmlFor="signup-email" className="field-label">
            Email
          </label>
          <input
            id="signup-email"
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
          <label htmlFor="signup-password" className="field-label">
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="glass-input pr-10"
              placeholder="At least 8 characters"
              aria-describedby="signup-password-hint"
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
          <p id="signup-password-hint" className="field-hint">
            Use at least 8 characters. {strength ? <span className="font-semibold text-ink">{strength}.</span> : null}
          </p>
        </div>

        <div>
          <label htmlFor="signup-confirm" className="field-label">
            Confirm password
          </label>
          <input
            id="signup-confirm"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className="glass-input"
            placeholder="Repeat your password"
          />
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

        <button type="submit" disabled={!configured || busy} className="btn-primary w-full text-xs">
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus className="h-4 w-4" aria-hidden="true" />
          )}
          Create account
        </button>
      </form>

      <div className="mt-5 border-t border-border pt-4 text-center text-[11px] text-muted">
        <p>
          Already have an account?{" "}
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="font-semibold text-ink underline-offset-2 hover:underline"
          >
            Sign in
          </Link>
        </p>
        <p className="mt-2">
          <Link
            href="/planner"
            className="inline-flex items-center gap-1 font-semibold text-ink underline-offset-2 hover:underline"
          >
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Continue without an account
          </Link>
        </p>
      </div>
    </div>
  );
}
