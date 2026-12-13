"use client";

import { useEffect } from "react";

import { flushPendingDraft } from "@/lib/drafts";
import { useAuth } from "@/components/auth/AuthProvider";

export function PendingDraftSaver() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    void flushPendingDraft().catch(() => undefined);
  }, [user]);

  return null;
}
