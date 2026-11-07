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

type Busy = "signin" | "magic" | null;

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
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState(initialError);
  const [sentMagic, setSentMagic] = useState(false);
  const [sentEmail, setSentEmail] = useState("");

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, nextPath, router]);

  function cleanError(message: string) {
    setError(message);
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
      cleanError("Sign-in is not configured on this deployment. You can still plan as a guest.");
      return;
    }

    setError("");
    setBusy("signin");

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
      cleanError("Sign-in is not configured on this deployment. You can still plan as a guest.");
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
      setSentMagic(true);
    } catch (caught) {
      cleanError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (sentMagic) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-primary">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
          Check your email for a sign-in link
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          We sent a sign-in link to <span className="font-semibold text-ink">{sentEmail}</span>. Open
          it on this device to continue.
        </p>
        <button
          type="button"
          onClick={() => setSentMagic(false)}
          className="btn-primary mt-5 w-full text-xs"
        >
          Back to sign in
        </button>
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
          Sign-in is not available right now because Supabase is not configured. You can still plan
          a trip as a guest.
        </p>
      ) : null}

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
            <Link
              href="/forgot-password"
              className="mb-1.5 text-[10px] font-semibold text-muted underline-offset-2 hover:text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="glass-input pr-11"
              placeholder="Your password"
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
          disabled={!configured || busy !== null}
          className="btn-primary w-full text-xs"
        >
          {busy === "signin" ? (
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
            <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
          Email me a sign-in link instead
        </button>
      </div>

      <div className="mt-5 space-y-2 border-t border-border pt-4 text-center text-[11px] text-muted">
        <p>
          New to WanderWise?{" "}
          <Link
            href={`/signup?next=${encodeURIComponent(nextPath)}`}
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Create an account
          </Link>
        </p>
        <p>
          <Link
            href="/"
            className="inline-flex items-center gap-1 font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            Continue without an account
          </Link>
        </p>
      </div>
    </div>
  );
}
