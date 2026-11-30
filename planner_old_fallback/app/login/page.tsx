import type { Metadata } from "next";

import { LoginClient } from "@/components/auth/LoginClient";
import { safeNextPath } from "@/lib/auth/validation";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Sign in · ${APP_NAME}`,
  description: "Sign in to WanderWise to see your saved trips and continue planning.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <LoginClient
        nextPath={safeNextPath(params.next, "/trips")}
        initialError={params.error || ""}
      />
    </main>
  );
}
