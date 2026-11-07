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

function strengthHint(password: string): string {
  if (!password) return "Use at least 8 characters.";
  if (password.length < 8) return "Too short — use at least 8 characters.";
  if (password.length >= 12 && /[a-zA-Z]/.test(password) && /\d/.test(password)) {
    return "Strong password.";
  }
  return "Okay password. A longer one with numbers is safer.";
}

export function SignupClient({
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
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [confirming, setConfirming] = useState(false);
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

  function validate(): boolean {
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setError(parsedEmail.error.issues[0]?.message ?? "Enter a valid email");
      return false;
    }
    const parsedPassword = passwordSchema.safeParse(password);
    if (!parsedPassword.success) {
      setError(parsedPassword.error.issues[0]?.message ?? "Enter a valid password");
      return false;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return false;
    }
    return true;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !validate()) return;
    if (!supabase) {
      setError("Account creation is not configured on this deployment.");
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
      setConfirming(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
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
      setError(authErrorMessage(resendError));
      return;
    }
    setResendCooldown(60);
    setNotice("Confirmation email resent. Check your inbox.");
  }

  if (confirming) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-primary">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Check your email</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent a confirmation link to{" "}
          <span className="font-semibold text-ink">{sentEmail}</span>. Click it to finish creating
          your account.
        </p>

        {error ? (
          <p
            role="alert"
            aria-live="assertive"
            className="status-danger mt-4 flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        {notice ? (
          <p
            role="status"
            aria-live="polite"
            className="status-success mt-4 rounded-xl px-3 py-2 text-xs"
          >
            {notice}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={resendConfirmation}
            disabled={resendCooldown > 0}
            className="btn-secondary text-xs"
          >
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend email"}
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirming(false);
              setError("");
              setNotice("");
              setPassword("");
              setConfirm("");
            }}
            className="btn-primary text-xs"
          >
            Use a different email
          </button>
        </div>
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
          Account creation is not available right now because Supabase is not configured. You can
          still plan a trip as a guest.
        </p>
      ) : null}

      <form onSubmit={submit} className="mt-5 space-y-3">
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
              className="glass-input pr-11"
              placeholder="At least 8 characters"
              aria-describedby="signup-password-hint"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p id="signup-password-hint" className="field-hint">
            {strengthHint(password)}
          </p>
        </div>

        <div>
          <label htmlFor="signup-confirm" className="field-label">
            Confirm password
          </label>
          <div className="relative">
            <input
              id="signup-confirm"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className="glass-input pr-11"
              placeholder="Repeat your password"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((value) => !value)}
              aria-label={showConfirm ? "Hide password confirmation" : "Show password confirmation"}
              aria-pressed={showConfirm}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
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

        <button
          type="submit"
          disabled={!configured || busy}
          className="btn-primary w-full text-xs"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus className="h-4 w-4" aria-hidden="true" />
          )}
          Create account
        </button>
      </form>

      <p className="mt-5 border-t border-border pt-4 text-center text-[11px] text-muted">
        Already have an account?{" "}
        <Link
          href={`/login?next=${encodeURIComponent(nextPath)}`}
          className="font-semibold text-primary underline-offset-2 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
