"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Loader2, Mail } from "lucide-react";

import { authErrorMessage, emailSchema } from "@/lib/auth/validation";
import { useAuth } from "@/components/auth/AuthProvider";

export function ForgotPasswordClient() {
  const { configured, supabase } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    if (!supabase) {
      setError("Supabase is not configured yet.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (resetError) {
        setError(authErrorMessage(resetError));
        return;
      }
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <Mail className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Check your email</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          If an account exists for {email.trim()}, we sent a password reset link. Open it on this
          device to choose a new password.
        </p>
        <Link href="/login" className="btn-primary mt-5 w-full text-xs">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="glass p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Account help</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Reset your password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Enter your email and we&apos;ll send a reset link.
      </p>

      {!configured ? (
        <p className="status-warning mt-4 rounded-xl px-3 py-2 text-xs leading-relaxed">
          Supabase is not configured. Add the auth env vars to <code>.env.local</code>.
        </p>
      ) : null}

      <form onSubmit={submit} className="mt-5 space-y-3">
        <div>
          <label htmlFor="forgot-email" className="field-label">
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="glass-input"
            placeholder="you@example.com"
          />
        </div>
        {error ? (
          <p role="alert" className="status-danger flex items-start gap-2 rounded-xl px-3 py-2 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={!configured || busy} className="btn-primary w-full text-xs">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Send reset link
        </button>
      </form>
      <p className="mt-4 text-center text-[11px] text-muted">
        <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
