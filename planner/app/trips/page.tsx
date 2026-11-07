import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { TripsPageClient } from "@/components/trips/TripsPageClient";
import { createClient } from "@/lib/supabase/server";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `My Trips — ${APP_NAME}`,
};

export default async function TripsPage() {
  const supabase = await createClient();

  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) redirect("/login?next=/trips");
  }

  return <TripsPageClient />;
}
