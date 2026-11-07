import type { Metadata } from "next";

import { SignUpClient } from "@/components/auth/SignUpClient";
import { safeNextPath } from "@/lib/auth/validation";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Create account — ${APP_NAME}`,
  description: "Create a free WanderWise account to save trips across devices.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16">
      <SignUpClient
        nextPath={safeNextPath(params.next, "/trips")}
        initialError={params.error || ""}
      />
    </main>
  );
}
