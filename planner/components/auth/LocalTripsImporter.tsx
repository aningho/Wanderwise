"use client";

import { useEffect, useState } from "react";
import { CloudUpload, HardDrive, X } from "lucide-react";

import { guestTripCount, importGuestTrips } from "@/lib/trips";
import { useAuth } from "@/components/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";

function promptKey(userId: string) {
  return `wanderwise:import-prompt:${userId}`;
}

export function LocalTripsImporter() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user) return;

    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem(promptKey(user.id))) return;
      } catch {
        return;
      }
      const found = guestTripCount();
      if (found > 0) {
        setCount(found);
        setOpen(true);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [user]);

  function rememberPrompt() {
    if (!user) return;
    try {
      window.localStorage.setItem(promptKey(user.id), "1");
    } catch {
      // The dialog can still be dismissed for this session.
    }
  }

  function skip() {
    rememberPrompt();
    setOpen(false);
  }

  async function importTrips() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await importGuestTrips();
      rememberPrompt();
      setOpen(false);
      window.dispatchEvent(new Event("wanderwise:trips-changed"));
      if (result.failed > 0) {
        setNotice(
          `Imported ${result.imported} trip${result.imported === 1 ? "" : "s"}. ${result.failed} could not be imported and remain on this device.`,
        );
      } else if (result.imported > 0) {
        setNotice(
          `Imported ${result.imported} trip${result.imported === 1 ? "" : "s"} to your account.`,
        );
      }
    } catch {
      setNotice("Could not import those trips. They are still on this device.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/*
        Only mount the dialog while it is open. The native <dialog> is rendered into the
        page even when closed, which leaked the "Add your local trips?" copy into the HTML
        for signed-out visitors and anyone with zero local trips.
      */}
      {open ? (
        <Modal
          open={open}
          onClose={skip}
          title="Add your local trips?"
          description="These trips were saved on this device before you signed in."
        >
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-accent-soft p-3">
            <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-ink">
              We found {count} trip{count === 1 ? "" : "s"} on this device. Add them to your account
              so they follow you to other devices?
            </p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Imported trips are removed from this browser after a successful save. If something fails,
            the remaining trips stay here.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={skip} disabled={busy} className="btn-secondary text-xs">
              Skip
            </button>
            <button
              type="button"
              onClick={importTrips}
              disabled={busy}
              className="btn-primary text-xs"
            >
              <CloudUpload className="h-4 w-4" aria-hidden="true" />
              {busy ? "Importing..." : "Import trips"}
            </button>
          </div>
        </Modal>
      ) : null}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          className="glass fixed bottom-5 right-5 z-[1000] flex max-w-sm items-start gap-2 p-3 text-xs leading-relaxed text-ink shadow-2xl"
        >
          <p>{notice}</p>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notice"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:bg-white/70 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </>
  );
}
