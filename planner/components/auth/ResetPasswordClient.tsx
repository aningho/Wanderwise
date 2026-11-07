"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, LockKeyhole } from "lucide-react";

import { authErrorMessage, passwordSchema } from "@/lib/auth/validation";
import { useAuth } from "@/components/auth/AuthProvider";

export function ResetPasswordClient() {
  const router = useRouter();
  const { user, loading, supabase } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => setChecking(false), 0);
    return () => window.clearTimeout(timer);
  }, [loading]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid password");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    if (!supabase || !user) {
      setError("This reset link is no longer valid. Request a new one.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(authErrorMessage(updateError));
        return;
      }
      setDone(true);
      window.setTimeout(() => {
        router.push("/trips");
        router.refresh();
      }, 1200);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (checking || loading) {
    return (
      <div className="glass grid min-h-56 place-items-center p-6">
        <Loader2 className="h-6 w-6 animate-spin text-muted" aria-label="Checking reset link" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <LockKeyhole className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">
          This reset link is invalid or expired
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Request a fresh password reset email and open the link on this device.
        </p>
        <Link href="/forgot-password" className="btn-primary mt-5 w-full text-xs">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="glass p-6 sm:p-8">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-ink">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink">Password updated</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Taking you to your trips…
        </p>
        <Link href="/trips" className="btn-primary mt-5 w-full text-xs">
          Open My Trips
        </Link>
      </div>
    );
  }

  return (
    <div className="glass p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Account help</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        You are signed in through the recovery link. Set a new password for {user.email}.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <div>
          <label htmlFor="new-password" className="field-label">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="glass-input"
            placeholder="At least 8 characters"
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="field-label">
            Confirm password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className="glass-input"
            placeholder="Repeat your new password"
          />
        </div>
        {error ? (
          <p role="alert" className="status-danger flex items-start gap-2 rounded-xl px-3 py-2 text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={busy} className="btn-primary w-full text-xs">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Update password
        </button>
      </form>
    </div>
  );
}
